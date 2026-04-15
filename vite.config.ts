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

// 客户端消息类型
interface NfcClientMessage {
  event: string;
  payload?: unknown;
}

// UDP socket 缓存，防止重复创建
let udpSocket: dgram.Socket | null = null;

/**
 * 获取本机局域网 IPv4 地址
 * 优先返回非内部、非回环的首个 IPv4 地址
 */
function getLanIp(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const ifaceList = interfaces[name];
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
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
    // 允许接收广播
    udpSocket!.setBroadcast(true);
  });

  udpSocket.on('message', (msg, rinfo) => {
    const message = msg.toString();
    console.log(`[NFC UDP] 收到来自 ${rinfo.address}:${rinfo.port} 的消息: ${message}`);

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
 * 在 Vite server 上挂载 WebSocket + UDP 发现服务
 */
function setupNfcServer(server: ViteDevServer | PreviewServer): void {
  const httpServer = server.httpServer;
  if (!httpServer) {
    console.warn('[NFC Server] httpServer 不可用，跳过 NFC 服务挂载');
    return;
  }

  const wsClients = new Set<WebSocket>();

  // 创建 WebSocket server，挂载到指定 path
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws, request) => {
    console.log('[NFC WS] 客户端已连接', request?.url ?? '');
    wsClients.add(ws);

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
