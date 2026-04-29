import { eventBus, type PaperOpenData } from './EventBus.js';
import { NfcBridgeUI } from './NfcBridgeUI.js';
import type { WsMessage } from '../../nfc-bridge/types.js';
import { generateRoomId } from '../../nfc-bridge/utils.js';

/**
 * NFC 桥接客户端
 *
 * 职责：通过 WebSocket 连接到 NFC Bridge Server，
 * 接收手机端发送的 NFC 数据并触发对应事件
 */
const RELAY_URL = 'http://150.158.174.16:5178';

export class NfcBridge {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private roomId: string | null = null;
  private ui = new NfcBridgeUI();

  /**
   * 建立 WebSocket 连接
   */
  connect(): void {
    // 通过 preload 暴露的 window.electronAPI 检测 Electron 环境
    const isElectron = typeof (window as any).electronAPI !== 'undefined';
    if (isElectron) {
      console.log('[NfcBridge] 检测到 Electron 桌面版，直连 Relay Server');
      this.connectToRelay();
      return;
    }

    const wsUrl = `ws://${window.location.host}/nfc-bridge`;
    console.log('[NfcBridge] 正在连接:', wsUrl);

    try {
      this.ws = new WebSocket(wsUrl);
    } catch (err) {
      console.error('[NfcBridge] 创建 WebSocket 失败:', err);
      return;
    }

    this.setupWsHandlers();
  }

  /**
   * Electron 桌面版直连 Relay Server
   */
  private connectToRelay(): void {
    this.roomId = generateRoomId();
    console.log(`[NfcBridge] 生成 roomId: ${this.roomId}`);

    // 显示配对信息
    this.ui.showRelayInfo(this.roomId);
    this.ui.showPairButton();

    // 启动心跳
    this.startRelayHeartbeat();

    // 连接 Relay WebSocket
    const wsUrl = `${RELAY_URL.replace(/^http/, 'ws')}/ws?role=bridge&roomId=${this.roomId}`;
    console.log('[NfcBridge] 正在连接 Relay WS:', wsUrl);

    try {
      this.ws = new WebSocket(wsUrl);
    } catch (err) {
      console.error('[NfcBridge] 创建 Relay WebSocket 失败:', err);
      return;
    }

    this.setupWsHandlers();
  }

  /**
   * 设置 WebSocket 事件处理器
   */
  private setupWsHandlers(): void {
    if (!this.ws) return;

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
   * 向 Relay Server 发送心跳
   */
  private startRelayHeartbeat(): void {
    if (!this.roomId) return;

    const sendHeartbeat = async () => {
      try {
        const res = await fetch(`${RELAY_URL}/heartbeat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId: this.roomId }),
        });
        if (!res.ok) {
          console.error('[NfcBridge] 心跳注册失败，状态码:', res.status);
        }
      } catch (e) {
        console.error('[NfcBridge] 心跳注册异常:', e);
      }
    };

    sendHeartbeat();
    this.heartbeatTimer = window.setInterval(sendHeartbeat, 10_000);
    console.log(`[NfcBridge] 心跳已启动，roomId=${this.roomId}`);
  }

  /**
   * 处理服务器消息
   */
  private async handleMessage(data: string): Promise<void> {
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
      case 'relay:info': {
        const p = payload as { roomId: string } | undefined;
        if (p) this.ui.showRelayInfo(p.roomId);
        break;
      }

      case 'client:hello':
      case 'client:connected': {
        console.log('[NfcBridge] 收到 client 连接消息，准备隐藏配对提示');
        this.ui.hide();
        break;
      }

      case 'nfc:list-papers': {
        const papers = await this.loadPaperList();
        this.ws?.send(JSON.stringify({
          type: 'nfc:paper-list',
          payload: { papers },
        }));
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
   * 加载文献列表（供手机端查询）
   */
  private async loadPaperList(): Promise<{ id: string; title: string }[]> {
    try {
      const response = await fetch('./data/paper-main.json');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as { papers?: { id: string; title: string }[] };
      return (data.papers ?? []).map((p) => ({ id: p.id, title: p.title }));
    } catch (err) {
      console.error('[NfcBridge] 加载文献列表失败:', err);
      return [];
    }
  }

  /**
   * 从独立文献文件中查找文献
   */
  private async findPaperById(paperId: string): Promise<PaperOpenData['paper'] | null> {
    try {
      // 优先加载新格式 paper-{id}.json
      const response = await fetch(`./data/papers/paper-${paperId}.json`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json() as PaperOpenData['paper'];
    } catch (err) {
      console.error('[NfcBridge] 加载文献文件失败:', err);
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
      const isElectron = typeof (window as any).electronAPI !== 'undefined';
      if (isElectron) {
        this.connectToRelay();
      } else {
        this.connect();
      }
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
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.roomId = null;
    this.ui.hide();
  }
}
