/**
 * 研究笔记系统类型定义
 * 
 * 笔记系统用于呼出和显示研究笔记卡片
 * 通过食指伸出+拖拽手势操作
 */

import { Z_LAYER_PANEL_CLOSE_ZONE, Z_LAYER_PANEL_NOTE, Z_LAYER_TOOL_PULL_HANDLE } from '../src/config/index.js';
import { BlankState } from '../paper/types.js';

/**
 * 笔记系统状态
 */
export enum NoteState {
  /** 完全关闭 */
  CLOSED = 'closed',
  /** 准备就绪 - 食指伸出，显示PullHandle */
  READY = 'ready',
  /** 正在拖拽 - 食指向左拖动中 */
  PULLING = 'pulling',
  /** 完全打开 */
  OPEN = 'open',
  /** 正在关闭 */
  CLOSING = 'closing'
}

/**
 * PullHandle配置
 */
export interface PullHandleConfig {
  /** 原点大小(px) */
  originSize: number;
  /** 可拖拽球大小(px) */
  ballSize: number;
  /** 完全打开所需拖拽距离(px) */
  pullThreshold: number;
  /** z-index层级 */
  zIndex: number;
}

/**
 * 拖拽位置信息
 */
export interface PullPosition {
  /** 原点坐标 */
  origin: { x: number; y: number };
  /** 当前拖拽球坐标 */
  current: { x: number; y: number };
  /** 拖拽进度 (0-1) */
  progress: number;
}

/**
 * 笔记面板配置
 */
export interface NotePanelConfig {
  /** 面板宽度 (屏幕百分比) */
  width: number;
  /** 面板圆角大小 */
  borderRadius: number;
  /** z-index层级 */
  zIndex: number;
}

/**
 * 关闭区配置
 */
export interface CloseZoneConfig {
  /** 关闭区宽度(px) */
  width: number;
  /** 背景透明度 */
  opacity: number;
  /** z-index层级 */
  zIndex: number;
}

/**
 * 默认PullHandle配置
 */
export const DEFAULT_PULL_HANDLE_CONFIG: PullHandleConfig = {
  originSize: 80,
  ballSize: 50,
  pullThreshold: 250,
  zIndex: Z_LAYER_TOOL_PULL_HANDLE
};

/**
 * 默认笔记面板配置
 */
export const DEFAULT_NOTE_PANEL_CONFIG: NotePanelConfig = {
  width: 33, // 屏幕右侧1/3
  borderRadius: 16,
  zIndex: Z_LAYER_PANEL_NOTE
};

/**
 * 默认关闭区配置
 */
export const DEFAULT_CLOSE_ZONE_CONFIG: CloseZoneConfig = {
  width: 80,
  opacity: 0.15,
  zIndex: Z_LAYER_PANEL_CLOSE_ZONE
};

/**
 * 文献标签数据
 */
export interface TabData {
  /** 标签唯一ID */
  id: string;
  /** 标签显示文字 */
  label: string;
  /** 图标字符 */
  icon?: string;
  /** 完成进度 (0-100) */
  progress: number;
  /** 是否为首页标签 */
  isHome?: boolean;
  /** 所需等级，用于侧边栏分组 */
  requiredLevel?: number;
}

/**
 * 文献详细进度数据
 */
export interface PaperProgressDetails {
  /** 各填空状态 */
  blankStates: Record<string, BlankState>;
  /** 各填空答案 */
  blankAnswers: Record<string, number | boolean>;
  /** 内容区滚动位置 */
  scrollTop: number;
}

/**
 * 文献进度数据
 */
export interface PaperProgress {
  /** 文献ID */
  paperId: string;
  /** 完成百分比 */
  percentage: number;
  /** 详细进度 */
  details: PaperProgressDetails;
  /** 保存时间戳 */
  timestamp: number;
}

/**
 * 会话状态数据
 */
export interface PaperSession {
  /** 最后查看的文献ID */
  lastPaperId: string | null;
  /** 最后访问时间 */
  lastAccessed: number;
}
