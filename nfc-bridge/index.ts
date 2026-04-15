/**
 * NFC Bridge 统一入口
 * 被 vite.config.ts 调用，创建 Vite 插件
 */

import type { Plugin } from 'vite';
import type { ViteDevServer, PreviewServer } from 'vite';
import { NfcBridgeServer } from './server.js';
import { NfcRelayClient } from './relay-client.js';
import { generateRoomId } from './utils.js';
import type { NfcBridgeOptions, WsMessage } from './types.js';

const NFC_WS_PATH = '/nfc-bridge';

/**
 * 创建 NFC Bridge Vite 插件
 */
export function createNfcBridgePlugin(options: NfcBridgeOptions = {}): Plugin {
  let bridgeServer: NfcBridgeServer | null = null;
  let relayClient: NfcRelayClient | null = null;

  function setup(server: ViteDevServer | PreviewServer): void {
    const httpServer = server.httpServer;
    if (!httpServer) {
      console.warn('[NFC Server] httpServer 不可用，跳过 NFC 服务挂载');
      return;
    }

    const roomId = generateRoomId();

    bridgeServer = new NfcBridgeServer(options);
    bridgeServer.attach(httpServer, NFC_WS_PATH);

    // 连接建立后立即向浏览器推送配对码信息
    bridgeServer.getWss().on('connection', (ws) => {
      bridgeServer!.send(ws, {
        type: 'relay:info',
        payload: { roomId },
      });
    });

    const startServices = () => {
      relayClient = new NfcRelayClient(roomId, options, async (data) => {
        // 先尝试让服务端处理 Relay 来源的请求（如 nfc:list-papers）
        const handled = await bridgeServer?.handleRelayMessage(data, (msg) => {
          relayClient?.send(JSON.stringify(msg));
        });
        // 如果服务端未处理，则作为事件广播给浏览器
        if (!handled) {
          bridgeServer?.broadcastToBrowsers(JSON.parse(data) as WsMessage);
        }
      });
      relayClient.start();

      console.log(`[NFC Server] 已启动，roomId=${roomId}`);
    };

    if (httpServer.listening) {
      startServices();
    } else {
      httpServer.once('listening', startServices);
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
      relayClient?.stop();
    },
  };
}

export * from './types.js';
export * from './utils.js';
export { NfcBridgeServer } from './server.js';
export { NfcRelayClient } from './relay-client.js';
