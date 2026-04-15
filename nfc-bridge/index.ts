/**
 * NFC Bridge 统一入口
 * 被 vite.config.ts 调用，创建 Vite 插件
 */

import type { Plugin } from 'vite';
import type { ViteDevServer, PreviewServer } from 'vite';
import { NfcBridgeServer } from './server.js';
import { NfcDiscoveryService } from './discovery.js';
import { NfcRelayClient } from './relay-client.js';
import { generateRoomId, getLanIp } from './utils.js';
import type { NfcBridgeOptions, WsMessage } from './types.js';

const NFC_WS_PATH = '/nfc-bridge';

/**
 * 创建 NFC Bridge Vite 插件
 */
export function createNfcBridgePlugin(options: NfcBridgeOptions = {}): Plugin {
  let bridgeServer: NfcBridgeServer | null = null;
  let discoveryService: NfcDiscoveryService | null = null;
  let relayClient: NfcRelayClient | null = null;

  function setup(server: ViteDevServer | PreviewServer): void {
    const httpServer = server.httpServer;
    if (!httpServer) {
      console.warn('[NFC Server] httpServer 不可用，跳过 NFC 服务挂载');
      return;
    }

    const roomId = generateRoomId();
    const lanIp = getLanIp();
    const configuredPort = (server as ViteDevServer).config?.server?.port ?? options.wsPort ?? 5175;

    bridgeServer = new NfcBridgeServer(options);
    bridgeServer.attach(httpServer, NFC_WS_PATH);

    // 用闭包保存实际端口，在 listening 事件后更新
    let actualPort = configuredPort;

    // 连接建立后立即向浏览器推送配对码信息
    bridgeServer.getWss().on('connection', (ws) => {
      bridgeServer!.send(ws, {
        type: 'relay:info',
        payload: { roomId, ip: lanIp, port: actualPort },
      });
    });

    const startServices = (port: number) => {
      actualPort = port;

      discoveryService = new NfcDiscoveryService({ udpPort: options.udpPort, wsPort: port });
      discoveryService.start(bridgeServer.getClients());

      relayClient = new NfcRelayClient(roomId, { ...options, wsPort: port }, (data) => {
        // Relay 收到手机消息后，转发给本地 WebSocket 客户端
        bridgeServer?.broadcastToBrowsers(JSON.parse(data) as WsMessage);
      });
      relayClient.start();

      console.log(`[NFC Server] 已启动，roomId=${roomId} port=${port}`);
    };

    if (httpServer.listening) {
      const addr = httpServer.address();
      const port = addr && typeof addr === 'object' ? addr.port : configuredPort;
      startServices(port);
    } else {
      httpServer.once('listening', () => {
        const addr = httpServer.address();
        const port = addr && typeof addr === 'object' ? addr.port : configuredPort;
        startServices(port);
      });
    }
  }

  return {
    name: 'nfc-bridge-server',
    configureServer(server) {
      setup(server);
    },
    configurePreviewServer(server) {
      setup(server);
    },
    closeBundle() {
      discoveryService?.stop();
      relayClient?.stop();
    },
  };
}

export * from './types.js';
export * from './utils.js';
export { NfcBridgeServer } from './server.js';
export { NfcDiscoveryService } from './discovery.js';
export { NfcRelayClient } from './relay-client.js';
