/**
 * 工具系统类型定义
 * 对应设计文档决策 3, 4, 9, 11-13
 */

import type { HandType } from '@/hand/types';

// ============================================================================
// 常量定义
// ============================================================================

/** 轮盘配置 - 对应决策 10 */
export const WHEEL_CONFIG = {
  /** 扇形角度（度） */
  SECTOR_ANGLE: 120,
  /** 展开动画时间（毫秒） */
  EXPAND_DURATION: 500,
  /** 收缩动画时间（毫秒） */
  COLLAPSE_DURATION: 200,
  /** 背景颜色 - #1E272E 50%透明 */
  BACKGROUND_COLOR: 'rgba(30, 39, 46, 0.5)',
  /** 边框光晕颜色 - #00CEC9 */
  BORDER_GLOW_COLOR: '#00CEC9',
  /** 选中颜色 - #E67E22 橙色 */
  SELECTED_COLOR: '#E67E22',
  /** 选中放大比例 */
  SELECTED_SCALE: 1.2,
} as const;

/** 营造尺配置 - 对应决策 4, 13 */
export const RULER_CONFIG = {
  /** EMA 平滑系数 */
  EMA_ALPHA: 0.3,
  /** 1米 = 3.33 营造尺 */
  METER_TO_CHISO: 3.33,
} as const;

/** 相机配置 - 对应决策 11 */
export const CAMERA_CONFIG = {
  /** 取景框跟随速度 */
  FOLLOW_SPEED: 0.1,
  /** 闪光动画时间（毫秒） */
  FLASH_DURATION: 200,
} as const;

/** 罗盘配置 - 对应决策 12 */
export const COMPASS_CONFIG = {
  /** 罗盘底色 - 红色 */
  BACKGROUND_COLOR: 0xc0392b,
  /** 文字颜色 - 金色 */
  TEXT_COLOR: '#ffd700',
} as const;

// ============================================================================
// 枚举类型
// ============================================================================

/** 工具类型 - 对应决策 3 */
export enum ToolType {
  /** 营造尺 - 双端点测量工具 */
  CHISEL_RULER = 'CHISEL_RULER',
  /** 相机 - 拍照记录工具 */
  CAMERA = 'CAMERA',
  /** 罗盘 - 方位测量工具 */
  COMPASS = 'COMPASS',
  /** 无工具 */
  NONE = 'NONE',
}

/** 工具端点状态 - 对应决策 4 */
export enum EndpointState {
  /** 空闲 - 未锁定 */
  IDLE = 'IDLE',
  /** 锁定 - 被捏合锁定位置 */
  LOCKED = 'LOCKED',
  /** 移动中 - 捏合状态下移动 */
  MOVING = 'MOVING',
}

/** 二十四山方位 - 对应决策 12 */
export enum FengShuiDirection {
  // 四正
  ZI = '子',
  WU = '午',
  MAO = '卯',
  YOU = '酉',
  // 四维
  QIAN = '乾',
  KUN = '坤',
  GEN = '艮',
  XUN = '巽',
  // 八干
  JIA = '甲',
  YI = '乙',
  BING = '丙',
  DING = '丁',
  GENG = '庚',
  XIN = '辛',
  REN = '壬',
  GUI = '癸',
  // 四墓
  CHEN = '辰',
  XU = '戌',
  CHOU = '丑',
  WEI = '未',
  // 四长生
  YIN = '寅',
  SHEN = '申',
  SI = '巳',
  HAI = '亥',
}

// ============================================================================
// 接口类型
// ============================================================================

/** 工具基础接口 */
export interface Tool {
  /** 工具类型 */
  type: ToolType;
  /** 工具所属手部 */
  handType: HandType;
  /** 工具是否激活 */
  isActive: boolean;
  /** 召唤动画进度 (0-1) */
  spawnProgress: number;
}

/** 营造尺工具状态 - 对应决策 4 */
export interface ChiselRulerState extends Tool {
  type: ToolType.CHISEL_RULER;
  /** 端点1状态 */
  endpoint1: EndpointState;
  /** 端点2状态 */
  endpoint2: EndpointState;
  /** 端点1位置（Three.js 世界坐标） */
  position1: { x: number; y: number; z: number };
  /** 端点2位置（Three.js 世界坐标） */
  position2: { x: number; y: number; z: number };
  /** XY平面距离（米） */
  distanceXY: number;
  /** 营造尺距离 */
  distanceChiso: number;
}

/** 相机工具状态 - 对应决策 11 */
export interface CameraState extends Tool {
  type: ToolType.CAMERA;
  /** 取景框位置（跟随手掌） */
  viewfinderPosition: { x: number; y: number; z: number };
  /** 当前方位（罗盘方向） */
  direction: string;
  /** 当前角度（度） */
  angle: number;
  /** 拍照计数 */
  photoCount: number;
}

/** 罗盘工具状态 - 对应决策 12 */
export interface CompassState extends Tool {
  type: ToolType.COMPASS;
  /** 罗盘角度（0-360） */
  angle: number;
  /** 二十四山方位 */
  direction: FengShuiDirection;
  /** 方位描述（如"子山午向"） */
  description: string;
}

/** 工具联合类型 */
export type ToolState = ChiselRulerState | CameraState | CompassState | { type: ToolType.NONE };

/** 工具切换结果 - 对应决策 9 */
export interface ToolSwitchResult {
  /** 新工具 */
  newTool: ToolState;
  /** 旧工具数据（保存到研究笔记） */
  savedData: {
    toolType: ToolType;
    timestamp: number;
    data: unknown;
  } | null;
}

/** 轮盘工具项 */
export interface WheelItem {
  /** 工具类型 */
  type: ToolType;
  /** 显示名称 */
  label: string;
  /** 图标（可选） */
  icon?: string;
  /** 扇形起始角度（弧度） */
  startAngle: number;
  /** 扇形结束角度（弧度） */
  endAngle: number;
}

/** 轮盘状态 */
export interface WheelState {
  /** 是否显示 */
  isVisible: boolean;
  /** 工具列表 */
  items: WheelItem[];
  /** 当前选中的工具索引 */
  selectedIndex: number;
  /** 动画进度 (0-1) */
  animationProgress: number;
  /** 中心位置（屏幕坐标） */
  centerPosition: { x: number; y: number };
}
