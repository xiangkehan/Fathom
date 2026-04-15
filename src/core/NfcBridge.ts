import { eventBus, type PaperOpenData } from './EventBus.js';
import { NfcBridgeUI } from './NfcBridgeUI.js';
import type { WsMessage } from '../../nfc-bridge/types.js';

/**
 * NFC 桥接客户端
 *
 * 职责：通过 WebSocket 连接到 NFC Bridge Server，
 * 接收手机端发送的 NFC 数据并触发对应事件
 */
export class NfcBridge {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private ui = new NfcBridgeUI();

  /**
   * 建立 WebSocket 连接
   */
  connect(): void {
    const wsUrl = `ws://${window.location.host}/nfc-bridge`;
    console.log('[NfcBridge] 正在连接:', wsUrl);

    try {
      this.ws = new WebSocket(wsUrl);
    } catch (err) {
      console.error('[NfcBridge] 创建 WebSocket 失败:', err);
      return;
    }

    this.ws.onopen = () => {
      console.log('[NfcBridge] WebSocket 连接成功');
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    };

    this.ws.onmessage = (event) => {
      console.log('[NfcBridge] 收到原始消息:', event.data);
      this.handleMessage(event.data);
    };

    this.ws.onclose = () => {
      console.warn('[NfcBridge] WebSocket 已断开，3秒后尝试重连...');
      this.scheduleReconnect();
    };

    this.ws.onerror = (err) => {
      console.error('[NfcBridge] WebSocket 错误:', err);
    };
  }

  /**
   * 处理服务器消息
   */
  private handleMessage(data: string): void {
    let message: WsMessage;
    try {
      message = JSON.parse(data) as WsMessage;
    } catch {
      console.warn('[NfcBridge] 收到非 JSON 消息:', data);
      return;
    }

    const { type, payload } = message;
    console.log('[NfcBridge] 解析 type:', type);

    switch (type) {
      case 'server:ip': {
        const p = payload as { ip: string; port: number } | undefined;
        if (p) this.ui.showIp(p.ip, p.port);
        break;
      }

      case 'relay:info': {
        const p = payload as { roomId: string; ip: string; port: number } | undefined;
        if (p) this.ui.showRelayInfo(p.roomId, p.ip, p.port);
        break;
      }

      case 'client:connected': {
        console.log('[NfcBridge] 收到 client:connected，准备隐藏配对提示');
        this.ui.hide();
        break;
      }

      case 'nfc:discovered': {
        const p = payload as Record<string, unknown> | undefined;
        if (p?.type === 'paper') {
          const paperId = String(p.id);
          console.log('[NfcBridge] 触发打开文献:', paperId);
          this.openPaperById(paperId);
        } else {
          console.log('[NfcBridge] 未知 payload 类型');
        }
        break;
      }

      default:
        console.log('[NfcBridge] 未处理的消息类型:', type);
    }
  }

  /**
   * 根据 paperId 打开文献
   */
  private async openPaperById(paperId: string): Promise<void> {
    const paper = await this.findPaperById(paperId);
    if (paper) {
      eventBus.emit('paper:open', { paper });
      eventBus.emit('nfc:paper:opened', { paperId });
      console.log('[NfcBridge] 已触发 paper:open', paperId);
    } else {
      console.warn('[NfcBridge] 未找到对应文献:', paperId);
    }
  }

  /**
   * 从 papers.json 中查找文献
   */
  private async findPaperById(paperId: string): Promise<PaperOpenData['paper'] | null> {
    try {
      const response = await fetch('./data/papers.json');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as { researchPapers?: PaperOpenData['paper'][] };
      const list = data.researchPapers ?? [];
      return list.find((p) => String(p.id) === paperId) ?? null;
    } catch (err) {
      console.error('[NfcBridge] 加载 papers.json 失败:', err);
      return null;
    }
  }

  /**
   * 定时重连
   */
  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3000);
  }

  /**
   * 主动断开连接
   */
  disconnect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.ui.hide();
  }
}
