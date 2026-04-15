import { eventBus, type PaperOpenData } from './EventBus.js';
import { NfcBridgeUI } from './NfcBridgeUI.js';

/**
 * NFC 桥接客户端
 *
 * 职责：通过 WebSocket 连接到 Vite 内嵌的 NFC Bridge Server，
 * 接收手机端发送的 NFC 数据并触发对应事件
 */
export class NfcBridge {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private ui = new NfcBridgeUI();
  private paperCache: Map<string, PaperOpenData['paper']> | null = null;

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
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(data);
    } catch {
      console.warn('[NfcBridge] 收到非 JSON 消息:', data);
      return;
    }

    const type = (message.type ?? message.event) as string | undefined;
    console.log('[NfcBridge] 解析 type/event=', type);

    if (type === 'server:ip') {
      const ip = message.ip as string;
      const port = message.port as number;
      this.ui.showIp(ip, port);
      return;
    }

    if (type === 'relay:info') {
      const roomId = message.roomId as string;
      const ip = message.ip as string;
      const port = message.port as number;
      this.ui.showRelayInfo(roomId, ip, port);
      return;
    }

    if (type === 'client:connected') {
      console.log('[NfcBridge] 收到 client:connected，准备隐藏配对提示');
      this.ui.hide();
      return;
    }

    if (type === 'nfc:discovered') {
      const payload = message.payload as Record<string, unknown> | undefined;
      if (payload?.type === 'paper') {
        const paperId = String(payload.id);
        console.log('[NfcBridge] 触发打开文献:', paperId);
        this.openPaperById(paperId);
      } else {
        console.log('[NfcBridge] 未知 payload 类型');
      }
      return;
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
   * 从 papers.json 缓存中查找文献
   */
  private async findPaperById(paperId: string): Promise<PaperOpenData['paper'] | null> {
    if (!this.paperCache) {
      try {
        const response = await fetch('./data/papers.json');
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = (await response.json()) as { researchPapers?: PaperOpenData['paper'][] };
        const list = data.researchPapers ?? [];
        this.paperCache = new Map(list.map((p) => [String(p.id), p]));
      } catch (err) {
        console.error('[NfcBridge] 加载 papers.json 失败:', err);
        return null;
      }
    }

    return this.paperCache.get(paperId) ?? null;
  }

  /**
   * scheduled reconnect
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
