/**
 * 手势提示系统类型定义
 */

import type { Emitter } from 'mitt';
import type { Events } from '../../core/EventBus.js';

/** 提示系统布局状态 */
export enum LayoutState {
  IDLE = 'idle',
  CENTER = 'center',
  SINKING = 'sinking',
  CORNER = 'corner'
}

/** 功能类型 */
export enum FeatureType {
  INTRO = 'intro',
  OPEN_NOTES = 'open_notes',
  CLOSE_NOTES = 'close_notes',
  SELECT_NOTES = 'select_notes',
  MEASUREMENT = 'measurement',
  SKETCH = 'sketch',
  CAMERA = 'camera'
}

/** 单功能的提示状态 */
export interface FeatureHintState {
  /** 本会话是否已展示过中央醒目提示 */
  hasShownCenter: boolean;
  /** 当前功能是否处于活跃期 */
  isActive: boolean;
  /** SVG/WebM 循环播放次数 */
  loopCount: number;
  /** 最大停留超时计时器 ID */
  maxTimeoutId: number | null;
}

/** 提示内容配置项 */
export interface HintContent {
  /** 动画资源路径（支持 SVG / WebM） */
  mediaSrc: string;
  /** 媒体类型 */
  mediaType: 'svg' | 'video';
  /** 醒目提示标题 */
  title: string;
  /** 醒目提示副标题/说明 */
  subtitle: string;
  /** 左下角轻量提示文字 */
  cornerText: string;
  /** 是否支持下沉到左下角 */
  supportSink: boolean;
  /** 中央提示最大停留时长 (ms) */
  maxDisplayMs: number;
  /** 最少停留时长 (ms)，防止过早下沉 */
  minDisplayMs: number;
  /** SVG 动画实际播放时长 (ms)，播完一遍后自动下沉 */
  animationDurationMs: number;
}

/** 构造参数 */
export interface GestureHintOptions {
  eventBus: Emitter<Events>;
  /** 左下角容器，默认接管 #gesture-status */
  cornerContainer?: HTMLElement;
  /** z-index */
  zIndex?: number;
}

export type { Emitter, Events };
