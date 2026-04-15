/**
 * NFC Bridge Relay 客户端
 * 负责向 Relay 服务器注册心跳，并建立 WebSocket 中继连接
 */

import type { WebSocket } from 'ws';
import WebSocketClient from 'ws';
import { getLanIp } from './utils.js';
import type { NfcBridgeOptions, RelayHeartbeatBody } from './types.js';

export class NfcRelayClient {
  private relayUrl: string;
  private wsPort: number;
  private roomId: string;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private relayWs: WebSocket | null = null;
  private onRelayMessage: ((data: string) => void) | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(
    roomId: string,
    options: Pick<NfcBridgeOptions, 'relayUrl' | 'wsPort'>,
    onRelayMessage?: (data: string) => void
  ) {
    this.roomId = roomId;
    this.relayUrl = options.relayUrl ?? 'http://150.158.174.16:5178';
    this.wsPort = options.wsPort ?? 5175;
    this.onRelayMessage = onRelayMessage ?? null;
  }

  /**
   * 启动 Relay 心跳注册和 WS 中继连接
   */
  start(): void {
    if (this.heartbeatTimer) {
      console.log('[NFC Relay] 心跳注册已在运行');
      return;
    }

    this.startHeartbeat();
    this.connectRelayWebSocket();
  }

  /**
   * 停止 Relay 客户端
   */
  stop(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.relayWs) {
      this.relayWs.close();
      this.relayWs = null;
    }
    this.reconnectAttempts = 0;
    console.log('[NFC Relay] 已停止');
  }

  private startHeartbeat(): void {
    const sendHeartbeat = async () => {
      const lanIp = getLanIp();
      const body: RelayHeartbeatBody = {
        roomId: this.roomId,
        lanIp,
        port: this.wsPort,
      };

      try {
        const res = await fetch(`${this.relayUrl}/heartbeat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          console.error('[NFC Relay] 心跳注册失败，状态码:', res.status);
        } else {
          console.log(`[NFC Relay] 心跳注册成功 roomId=${this.roomId} lanIp=${lanIp}`);
        }
      } catch (e) {
        console.error('[NFC Relay] 心跳注册异常:', e);
      }
    };

    sendHeartbeat();
    this.heartbeatTimer = setInterval(sendHeartbeat, 10_000);
    console.log(`[NFC Relay] 心跳注册已启动，roomId=${this.roomId}`);
  }

  private connectRelayWebSocket(): void {
    const wsUrl = `${this.relayUrl.replace(/^http/, 'ws')}/ws?role=bridge&roomId=${this.roomId}`;
    console.log('[NFC Relay] 正在连接 Relay WS:', wsUrl);

    const ws = new WebSocketClient(wsUrl);
    this.relayWs = ws;

    ws.on('open', () => {
      console.log('[NFC Relay] WS 中继连接成功');
      this.reconnectAttempts = 0;
    });

    ws.on('message', (data) => {
      const text = data.toString();
      console.log('[NFC Relay] 收到中继消息:', text);
      this.onRelayMessage?.(text);
    });

    ws.on('close', () => {
      this.relayWs = null;
      if (this.reconnectTimer) return;
      const delay = Math.min(3000 * 2 ** this.reconnectAttempts, 60000);
      this.reconnectAttempts++;
      console.warn(`[NFC Relay] WS 中继连接断开，${delay}ms后重连...`);
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.connectRelayWebSocket();
      }, delay);
    });

    ws.on('error', (err) => {
      console.error('[NFC Relay] WS 中继连接错误:', err);
    });
  }

  /**
   * 向 Relay 发送消息（转发给手机）
   */
  send(data: string): void {
    if (this.relayWs?.readyState === 1) {
      this.relayWs.send(data);
    }
  }
}
