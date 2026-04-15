/**
 * NFC Bridge 统一消息协议类型定义
 */

/** WebSocket 消息结构 */
export interface WsMessage {
  type: WsMessageType;
  payload?: unknown;
}

/** 消息类型枚举 */
export type WsMessageType =
  | 'client:hello'
  | 'client:connected'
  | 'nfc:discovered'
  | 'nfc:list-papers'
  | 'nfc:paper-list'
  | 'server:ip'
  | 'relay:info';

/** NFC Bridge 插件配置选项 */
export interface NfcBridgeOptions {
  /** Relay 服务器基础 URL */
  relayUrl?: string;
  /** WebSocket 服务端口 */
  wsPort?: number;
  /** UDP 发现服务端口 */
  udpPort?: number;
  /** papers.json 所在目录，默认当前工作目录 */
  dataDir?: string;
}

/** Relay 心跳请求体 */
export interface RelayHeartbeatBody {
  roomId: string;
  lanIp: string;
  port: number;
}

/** Relay 发现响应体 */
export interface RelayDiscoverResponse {
  lanIp: string;
  port: number;
  relayAvailable?: boolean;
}

/** 论文条目 */
export interface PaperItem {
  id: string;
  title: string;
}

/** papers.json 结构 */
export interface PapersJson {
  researchPapers?: PaperItem[];
}
