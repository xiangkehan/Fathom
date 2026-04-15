/**
 * NFC Bridge UDP 发现服务
 * 监听指定端口，回复手机的 fathom-find 广播
 */

import dgram from 'dgram';
import type { WebSocket } from 'ws';
import { getLanIp } from './utils.js';
import type { NfcBridgeOptions } from './types.js';

export class NfcDiscoveryService {
  private socket: dgram.Socket | null = null;
  private udpPort: number;
  private wsPort: number;

  constructor(options: Pick<NfcBridgeOptions, 'udpPort' | 'wsPort'>) {
    this.udpPort = options.udpPort ?? 5176;
    this.wsPort = options.wsPort ?? 5175;
  }

  /**
   * 启动 UDP 发现服务
   */
  start(wsClients: Set<WebSocket>): void {
    if (this.socket) {
      console.log('[NFC UDP] 发现服务已在运行');
      return;
    }

    this.socket = dgram.createSocket('udp4');

    this.socket.on('listening', () => {
      const address = this.socket!.address();
      console.log(`[NFC UDP] 发现服务监听 ${address.address}:${address.port}`);
      try {
        this.socket!.setBroadcast(true);
        console.log('[NFC UDP] setBroadcast(true) 已启用');
      } catch (e) {
        console.error('[NFC UDP] setBroadcast(true) 失败:', e);
      }
    });

    this.socket.on('message', (msg, rinfo) => {
      const message = msg.toString();
      if (!message.includes('fathom-find')) {
        return;
      }

      const lanIp = getLanIp();
      const port = this.wsPort;

      // 向所有 WebSocket 浏览器客户端广播 IP 信息
      const broadcast = JSON.stringify({ type: 'server:ip', payload: { ip: lanIp, port } });
      wsClients.forEach((client) => {
        if (client.readyState === 1) {
          client.send(broadcast);
        }
      });

      // 直接 UDP 单播回复手机
      const response = JSON.stringify({ type: 'server:hello', ip: lanIp, port });
      this.socket!.send(response, rinfo.port, rinfo.address, (err) => {
        if (err) console.error('[NFC UDP] 回包失败:', err);
      });
    });

    this.socket.on('error', (err) => {
      console.error('[NFC UDP] 错误:', err.message);
    });

    this.socket.bind(this.udpPort);
  }

  /**
   * 停止 UDP 发现服务
   */
  stop(): void {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
      console.log('[NFC UDP] 发现服务已停止');
    }
  }
}
