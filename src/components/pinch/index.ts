/**
 * 捏合指示器模块
 * 
 * 提供捏合手势的视觉反馈，包含拖尾和脉动效果
 */

export { PinchIndicator } from './PinchIndicator.js';
export { PinchPulse } from './PinchPulse.js';
export { PinchTrail } from './PinchTrail.js';
export { DEFAULT_PINCH_CONFIG } from './config.js';

export type {
  PinchIndicatorConfig,
  TrailConfig,
  PulseConfig,
  IndicatorConfig,
  TrailPoint,
  PinchEffect
} from './types.js';
