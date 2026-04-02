/**
 * 工具系统配置
 * 
 * 工具列表、轮盘配置等常量
 */

import { ToolType, Tool, ToolWheelConfig } from './types.js';

/**
 * 工具列表配置
 */
export const TOOLS: Tool[] = [
  {
    type: ToolType.RULER,
    config: {
      name: '营造尺',
      icon: '📏',
      color: '#3498db',  // 蓝色
      description: '测量建筑尺寸'
    }
  },
  {
    type: ToolType.CAMERA,
    config: {
      name: '相机',
      icon: '📷',
      color: '#e74c3c',  // 红色
      description: '拍摄建筑照片'
    }
  },
  {
    type: ToolType.COMPASS,
    config: {
      name: '罗盘',
      icon: '🧭',
      color: '#f39c12',  // 橙色
      description: '测量方位角度'
    }
  },
  {
    type: ToolType.SKETCH,
    config: {
      name: '素描',
      icon: '✏️',
      color: '#8b5cf6',  // 紫色
      description: '描摹建筑图像'
    }
  }
];

/**
 * 默认轮盘配置
 */
export const DEFAULT_WHEEL_CONFIG: ToolWheelConfig = {
  radius: 120,           // 轮盘半径
  sectorAngle: 90,       // 每个工具扇区90度（4个工具正好360度）
  innerRadius: 40,       // 内圆半径
  highlightColor: 'rgba(255, 255, 255, 0.3)',
  backgroundColor: 'rgba(0, 0, 0, 0.8)',
  textColor: '#ffffff'
};

/**
 * 营造尺换算常量
 * 
 * 1 营造尺 = 32 cm = 320 mm
 * 1 营造尺 = 10 营造寸
 * 1 营造寸 = 10 营造分
 */
export const YINGZAO_UNITS = {
  /** 1 营造尺对应的像素（需要根据实际场景校准） */
  CHI_TO_PIXEL: 100,     // 假设100像素=1尺，实际应根据场景调整
  /** 1 尺 = 10 寸 */
  CUN_PER_CHI: 10,
  /** 1 寸 = 10 分 */
  FEN_PER_CUN: 10,
  /** 1 尺 = 32 cm */
  CHI_TO_CM: 32
};

/**
 * 方位文字映射
 */
export const DIRECTIONS = [
  { angle: 0, name: '北', symbol: 'N' },
  { angle: 45, name: '东北', symbol: 'NE' },
  { angle: 90, name: '东', symbol: 'E' },
  { angle: 135, name: '东南', symbol: 'SE' },
  { angle: 180, name: '南', symbol: 'S' },
  { angle: 225, name: '西南', symbol: 'SW' },
  { angle: 270, name: '西', symbol: 'W' },
  { angle: 315, name: '西北', symbol: 'NW' }
];

/**
 * 状态转换防抖时间（ms）
 */
export const STATE_DEBOUNCE_MS = 100;

/**
 * 轮盘呼出最小持续时间（ms）
 */
export const WHEEL_OPEN_DURATION = 500;

/**
 * 工具切换冷却时间（ms）
 */
export const TOOL_SWITCH_COOLDOWN = 300;

/**
 * 轮盘确认防抖时间（ms）
 * 
 * 轮盘呼出后，在此时间内握拳不会确认选择
 * 给用户充足时间移动选择
 */
export const WHEEL_CONFIRM_DEBOUNCE = 1000;

/**
 * 工具关闭防抖时间（ms）
 * 
 * 工具激活后，在此时间内握拳不会关闭工具
 * 防止误触
 */
export const TOOL_CLOSE_DEBOUNCE = 500;
