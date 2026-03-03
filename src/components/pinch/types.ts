/**
 * 捏合指示器类型定义
 */

import type { HandGestureState, Landmark } from '../../../gesture/types.js';

/**
 * 拖尾点数据结构
 */
export interface TrailPoint {
  x: number;
  y: number;
  timestamp: number;
  strength: number;
}

/**
 * 捏合效果接口（所有效果的基类）
 */
export interface PinchEffect {
  update(gesture: HandGestureState, now: number): void;
  render(ctx: CanvasRenderingContext2D, color: string): void;
  dispose(): void;
}

/**
 * 拖尾配置
 */
export interface TrailConfig {
  enabled: boolean;
  maxLength: number;
  fadeDuration: number;
  sampleInterval: number;
}

/**
 * 脉动配置
 */
export interface PulseConfig {
  enabled: boolean;
  frequency: number;
  amplitude: number;
}

/**
 * 指示点配置
 */
export interface IndicatorConfig {
  baseRadius: number;
  strengthBonus: number;
  colors: {
    LEFT: string;
    RIGHT: string;
    DEFAULT: string;
  };
}

/**
 * 捏合指示器完整配置
 */
export interface PinchIndicatorConfig {
  trail: TrailConfig;
  pulse: PulseConfig;
  indicator: IndicatorConfig;
}

/**
 * 屏幕坐标点
 */
export interface ScreenPoint {
  x: number;
  y: number;
}
