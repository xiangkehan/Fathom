/**
 * 捏合指示器配置
 */

import { HAND_COLORS } from '../../../hand/config.js';
import type { PinchIndicatorConfig } from './types.js';

/**
 * 捏合指示器默认配置
 */
export const DEFAULT_PINCH_CONFIG: PinchIndicatorConfig = {
  trail: {
    enabled: true,
    maxLength: 8,           // 最多 8 个轨迹点
    fadeDuration: 300,      // 300ms 淡出
    sampleInterval: 50      // 50ms 采样间隔
  },
  pulse: {
    enabled: true,
    frequency: 1.5,         // 1.5Hz 脉动频率
    amplitude: 0.15         // ±15% 幅度
  },
  indicator: {
    baseRadius: 12,         // 基础半径 12px
    strengthBonus: 8,       // 强度加成 8px (最大 20px)
    colors: HAND_COLORS     // 复用手部颜色配置
  }
};
