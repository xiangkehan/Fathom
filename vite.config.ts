import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite';
import path from 'path';
import { WebSocketServer, type WebSocket } from 'ws';
import dgram from 'dgram';
import os from 'os';
import fs from 'fs/promises';
import pathNode from 'path';

// NFC Bridge 路径常量
const NFC_WS_PATH = '/nfc-bridge';
const NFC_UDP_PORT = 5176;
const NFC_UDP_BEACON_PORT = 5177;

// Relay 服务配置
const RELAY_BASE_URL = 'http://150.158.174.16:5178';

// 客户端消息类型
interface NfcClientMessage {
  event: string;
  payload?: unknown;
}

// UDP socket 缓存，防止重复创建
let udpSocket: dgram.Socket | null = null;
let beaconSocket: dgram.Socket | null = null;
let beaconInterval: NodeJS.Timeout | null = null;

/**
 * 获取本机局域网 IPv4 地址
 * 优先返回非内部、非回环的首个 IPv4 地址
 */
function getLanIp(): string {
  const interfaces = os.networkInterfaces();
  const candidates: { name: string; address: string }[] = [];
  for (const name of Object.keys(interfaces)) {
    const ifaceList = interfaces[name];
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4') {
        candidates.push({ name, address: iface.address });
      }
    }
  }
  console.log('[NFC UDP] 本机所有 IPv4 接口:', candidates.map((c) => `${c.name}=${c.address}`).join(', '));

  // 优先尝试无线网卡
  const wireless = candidates.find((c) => /wlan|wi-fi|wireless/i.test(c.name));
  if (wireless) {
    console.log('[NFC UDP] 选中无线接口 IP:', wireless.address);
    return wireless.address;
  }

  // 排除常见虚拟网卡
  const physical = candidates.find((c) => !/vmware|virtualbox|hyper-v|vEthernet/i.test(c.name) && !c.address.startsWith('127.'));
  if (physical) {
    console.log('[NFC UDP] 选中物理接口 IP:', physical.address);
    return physical.address;
  }

  // 兜底
  const first = candidates.find((c) => !c.address.startsWith('127.'));
  if (first) {
    console.log('[NFC UDP] 选中首个非回环 IP:', first.address);
    return first.address;
  }
  return '127.0.0.1';
}

/**
 * 生成 6 位字母数字配对码（排除易混淆字符）
 */
function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

let relayInterval: NodeJS.Timeout | null = null;

/**
 * 启动 Relay 心跳注册：定时向远端信令服务器上报本机 IP 和 roomId
 */
function startRelayHeartbeat(roomId: string): void {
  if (relayInterval) {
    console.log('[NFC Relay] 心跳注册已在运行');
    return;
  }

  const sendHeartbeat = async () => {
    const lanIp = getLanIp();
    try {
      const res = await fetch(`${RELAY_BASE_URL}/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, lanIp, port: 5175 }),
      });
      if (!res.ok) {
        console.error('[NFC Relay] 心跳注册失败，状态码:', res.status);
      } else {
        console.log(`[NFC Relay] 心跳注册成功 roomId=${roomId} lanIp=${lanIp}`);
      }
    } catch (e) {
      console.error('[NFC Relay] 心跳注册异常:', e);
    }
  };

  sendHeartbeat();
  relayInterval = setInterval(sendHeartbeat, 10_000);
  console.log(`[NFC Relay] 心跳注册已启动，roomId=${roomId}`);
}

/**
 * 启动 UDP 广播监听服务
 * 手机通过发送 UDP 广播到此端口，触发服务器向浏览器推送本机 IP
 */
function startUdpDiscovery(wsClients: Set<WebSocket>): void {
  if (udpSocket) {
    console.log('[NFC UDP] 发现服务已在运行');
    return;
  }

  udpSocket = dgram.createSocket('udp4');

  udpSocket.on('listening', () => {
    const address = udpSocket!.address();
    console.log(`[NFC UDP] 发现服务监听 ${address.address}:${address.port}`);
    try {
      udpSocket!.setBroadcast(true);
      console.log('[NFC UDP] setBroadcast(true) 已启用');
    } catch (e) {
      console.error('[NFC UDP] setBroadcast(true) 失败:', e);
    }
  });

  udpSocket.on('message', (msg, rinfo) => {
    const message = msg.toString();
    console.log(`[NFC UDP] 收到来自 ${rinfo.address}:${rinfo.port} (family=${rinfo.family}, size=${msg.length}) 的消息: ${message}`);

    if (message.includes('fathom-find')) {
      const lanIp = getLanIp();
      const response = JSON.stringify({
        type: 'server:ip',
        ip: lanIp,
        port: 5175,
      });

      // 向所有 WebSocket 浏览器客户端广播 IP 信息
      wsClients.forEach((client) => {
        if (client.readyState === 1) {
          client.send(response);
        }
      });

      // 新增：直接 UDP 单播回复手机
      const udpResponse = JSON.stringify({ type: 'server:hello', ip: lanIp, port: 5175 });
      udpSocket!.send(udpResponse, rinfo.port, rinfo.address, (err) => {
        if (err) console.error('[NFC UDP] 回包失败:', err);
        else console.log(`[NFC UDP] 已回包给 ${rinfo.address}:${rinfo.port}`);
      });
    }
  });

  udpSocket.on('error', (err) => {
    console.error('[NFC UDP] 错误:', err.message);
  });

  udpSocket.bind(NFC_UDP_PORT);
}

/**
 * 启动反向发现 Beacon：电脑定时向手机热点固定 IP 发送 UDP 单播，并广播到 5177
 * 手机端监听 5177 端口即可自动发现电脑 IP
 */
function startReverseBeacon(): void {
  if (beaconSocket) {
    console.log('[NFC Beacon] 反向发现已在运行');
    return;
  }

  beaconSocket = dgram.createSocket('udp4');

  beaconSocket.on('error', (err) => {
    console.error('[NFC Beacon] 错误:', err.message);
  });

  beaconSocket.on('listening', () => {
    try {
      beaconSocket!.setBroadcast(true);
      console.log('[NFC Beacon] setBroadcast(true) 已启用');
    } catch (e) {
      console.error('[NFC Beacon] setBroadcast(true) 失败:', e);
    }
  });

  // 绑定到任意可用端口
  beaconSocket.bind(0);

  // 常见 Android 热点子网，.1 通常为手机自身 IP
  const hotspots = [
    { subnet: '192.168.43', ip: '192.168.43.1' },
    { subnet: '192.168.173', ip: '192.168.173.1' },
    { subnet: '192.168.1', ip: '192.168.1.1' },
  ];

  beaconInterval = setInterval(() => {
    const lanIp = getLanIp();
    const message = `fathom-here:${lanIp}:5175`;
    const buf = Buffer.from(message);

    // 若本机 IP 属于某个热点子网，则向该子网的 .1 发送单播
    hotspots.forEach((h) => {
      if (lanIp.startsWith(h.subnet + '.')) {
        beaconSocket!.send(buf, NFC_UDP_BEACON_PORT, h.ip, (err) => {
          if (err) {
            console.error(`[NFC Beacon] 单播到 ${h.ip}:${NFC_UDP_BEACON_PORT} 失败:`, err.message);
          } else {
            console.log(`[NFC Beacon] 已单播到 ${h.ip}:${NFC_UDP_BEACON_PORT} -> ${message}`);
          }
        });
      }
    });

    // 同时广播到 255.255.255.255:5177 作为兜底
    beaconSocket!.send(buf, NFC_UDP_BEACON_PORT, '255.255.255.255', (err) => {
      if (err) {
        console.error('[NFC Beacon] 广播失败:', err.message);
      } else {
        console.log(`[NFC Beacon] 已广播 255.255.255.255:${NFC_UDP_BEACON_PORT} -> ${message}`);
      }
    });

    // 阶段2：向常见热点子网的定向广播地址(5176)发送，供手机原发现端口接收
    const directedBroadcasts = ['192.168.43.255', '192.168.173.255', '192.168.1.255'];
    directedBroadcasts.forEach((addr) => {
      beaconSocket!.send(buf, NFC_UDP_PORT, addr, (err) => {
        if (err) {
          console.error(`[NFC Beacon] 定向广播到 ${addr}:5176 失败:`, err.message);
        } else {
          console.log(`[NFC Beacon] 已定向广播 ${addr}:5176 -> ${message}`);
        }
      });
    });
  }, 2000);

  console.log('[NFC Beacon] 反向发现已启动，每 2 秒发送一次');
}

/**
 * 在 Vite server 上挂载 WebSocket + UDP 发现服务
 */
function setupNfcServer(server: ViteDevServer | PreviewServer): void {
  const httpServer = server.httpServer;
  if (!httpServer) {
    console.warn('[NFC Server] httpServer 不可用，跳过 NFC 服务挂载');
    return;
  }

  const wsClients = new Set<WebSocket>();
  const roomId = generateRoomId();

  // 启动 Relay 心跳注册
  startRelayHeartbeat(roomId);

  // 创建 WebSocket server，挂载到指定 path
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws, request) => {
    console.log('[NFC WS] 客户端已连接', request?.url ?? '');
    wsClients.add(ws);

    // 连接建立后立即推送配对码信息
    const lanIp = getLanIp();
    ws.send(JSON.stringify({ type: 'relay:info', roomId, ip: lanIp, port: 5175 }));

    ws.on('message', async (data) => {
      const rawText = data.toString();
      console.log('[NFC WS] 收到消息:', rawText);

      let message: NfcClientMessage;
      try {
        message = JSON.parse(rawText) as NfcClientMessage;
      } catch {
        console.warn('[NFC WS] 收到非 JSON 消息:', rawText);
        return;
      }

      console.log('[NFC WS] 解析 event:', message.event);

      if (message.event === 'client:hello') {
        console.log('[NFC WS] 收到 client:hello，当前浏览器客户端数:', wsClients.size - 1);
        let sent = 0;
        const response = JSON.stringify({ type: 'client:connected' });
        wsClients.forEach((client) => {
          if (client !== ws && client.readyState === 1) {
            client.send(response);
            sent++;
          }
        });
        console.log(`[NFC WS] 转发 client:connected 给 ${sent} 个浏览器客户端`);
        // 同时再次推送 relay 信息，确保浏览器端能显示配对码
        ws.send(JSON.stringify({ type: 'relay:info', roomId, ip: lanIp, port: 5175 }));
        return;
      }

      if (message.event === 'nfc:discovered') {
        let sent = 0;
        wsClients.forEach((client) => {
          if (client !== ws && client.readyState === 1) {
            client.send(rawText);
            sent++;
          }
        });
        console.log(`[NFC WS] 转发 nfc:discovered 给 ${sent} 个浏览器客户端`);
        return;
      }

      if (message.event === 'nfc:list-papers') {
        try {
          const papersPath = pathNode.resolve(__dirname, 'data', 'papers.json');
          const raw = await fs.readFile(papersPath, 'utf-8');
          const json = JSON.parse(raw) as { researchPapers?: Array<{ id: string; title: string }> };
          const papers = (json.researchPapers ?? []).map((p) => ({ id: p.id, title: p.title }));
          ws.send(JSON.stringify({ event: 'nfc:paper-list', payload: { papers } }));
        } catch (err) {
          console.error('[NFC WS] 读取 papers.json 失败:', err);
          ws.send(JSON.stringify({ event: 'nfc:paper-list', payload: { papers: [], error: '读取失败' } }));
        }
      }
    });

    ws.on('close', () => {
      console.log('[NFC WS] 客户端已断开');
      wsClients.delete(ws);
    });

    ws.on('error', (err) => {
      console.error('[NFC WS] 客户端错误:', err);
    });
  });

  // 监听 HTTP upgrade 事件，只处理 /nfc-bridge 路径
  httpServer.on('upgrade', (request, socket, head) => {
    if (request.url === NFC_WS_PATH) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  // 启动 UDP 发现服务
  startUdpDiscovery(wsClients);
  // 启动反向发现 Beacon
  startReverseBeacon();
}

export default defineConfig({
  server: {
    host: true,
    port: 5175,
    open: true,
    fs: {
      allow: ['..', './node_modules/@mediapipe']
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  },
  resolve: {
    alias: {
      '@mediapipe': path.resolve(__dirname, 'node_modules/@mediapipe')
    }
  },
  plugins: [
    {
      name: 'nfc-bridge-server',
      configureServer(server) {
        setupNfcServer(server);
      },
      configurePreviewServer(server) {
        setupNfcServer(server);
      }
    }
  ]
});
