/**
 * 手部追踪系统类型定义
 * 对应设计文档决策 5-7, 16
 */

import type { Landmark } from '@/utils/coords';

// ============================================================================
// 常量定义
// ============================================================================

/** 手势检测参数 - 对应决策 6-7 */
export const GESTURE_CONFIG = {
  /** 捏合触发阈值（米）- 决策6 */
  PINCH_THRESHOLD: 0.05,
  /** 捏合释放阈值（米）- 决策6 */
  PINCH_RELEASE: 0.08,
  /** 捏合持续时间（毫秒）- 决策6 */
  PINCH_DURATION: 100,
  /** 握拳触发距离（米）- 决策7 */
  FIST_DISTANCE: 0.15,
  /** 握拳持续时间（毫秒）- 决策7 */
  FIST_DURATION: 300,
  /** 置信度最低要求 - 决策7 */
  CONFIDENCE_MIN: 0.7,
} as const;

/** 手部模型尺寸 - 更大、更可见 */
export const HAND_MODEL_CONFIG = {
  /** 指尖球体半径（米）- 2.5cm */
  FINGERTIP_RADIUS: 0.025,
  /** 指关节球体半径（米）- 1.8cm */
  KNUCKLE_RADIUS: 0.018,
  /** 掌关节球体半径（米）- 1.5cm */
  PALM_RADIUS: 0.015,
  /** 腕关节球体半径（米）- 2.0cm */
  WRIST_RADIUS: 0.020,
  /** 骨骼胶囊体半径（米）- 0.4cm */
  BONE_RADIUS: 0.004,
  /** 关节球体宽度分段 - 优化圆润度 */
  JOINT_WIDTH_SEGMENTS: 32,
  /** 关节球体高度分段 */
  JOINT_HEIGHT_SEGMENTS: 24,
  /** 胶囊体径向分段 */
  BONE_RADIAL_SEGMENTS: 16,
  /** 胶囊体长度分段 */
  BONE_LENGTH_SEGMENTS: 4,
} as const;

/** 手掌轮廓关节索引 - 用于绘制边缘线 */
export const PALM_JOINT_INDICES: readonly number[] = [0, 5, 9, 13, 17] as const;

/** 边缘光颜色 - 对应决策 5 */
export const GLOW_COLORS = {
  /** 正常状态 - 青色 */
  normal: 0x00d4ff,
  /** 悬停状态 - 橙色 */
  hover: 0xff9f43,
  /** 捏合状态 - 绿色 */
  pinch: 0x4caf50,
  /** 召唤状态 - 金色 */
  summon: 0xffd700,
} as const;

/** 手部材质颜色 - 米白色硅胶 */
export const HAND_MATERIAL_COLOR = 0xf5f5dc;

/** 追踪丢失参数 - 对应决策 8 */
export const TRACKING_LOSS_CONFIG = {
  /** 淡出时间（毫秒） */
  FADE_OUT_DURATION: 1000,
  /** 淡入时间（毫秒） */
  FADE_IN_DURATION: 500,
  /** 丢失判定帧数阈值 */
  LOST_FRAME_THRESHOLD: 10,
} as const;

// ============================================================================
// 枚举类型
// ============================================================================

/** 手部标识 - 左手/右手 */
export enum HandType {
  LEFT = 'LEFT',
  RIGHT = 'RIGHT',
}

/** 手势类型 */
export enum GestureType {
  /** 无手势 */
  NONE = 'NONE',
  /** 捏合 - 决策6 */
  PINCH = 'PINCH',
  /** 握拳 - 决策7 */
  FIST = 'FIST',
}

/** 手部交互状态 - 对应设计文档第六章 */
export enum HandState {
  /** 空闲 - 无工具，无手势 */
  IDLE = 'IDLE',
  /** 轮盘选择中 - 握拳后呼出工具轮盘 */
  WHEEL = 'WHEEL',
  /** 工具召唤中 - 选中工具后的生成动画 */
  SPAWN = 'SPAWN',
  /** 使用工具中 */
  USING = 'USING',
}

/** 边缘光状态 */
export enum GlowState {
  /** 正常 */
  NORMAL = 'NORMAL',
  /** 悬停 */
  HOVER = 'HOVER',
  /** 捏合 */
  PINCH = 'PINCH',
  /** 召唤 */
  SUMMON = 'SUMMON',
}

// ============================================================================
// 接口类型
// ============================================================================

/** 手部 Landmark 数据 - 21个关键点 */
export interface HandLandmarks {
  /** 手部标识 */
  handType: HandType;
  /** 置信度 (0-1) */
  confidence: number;
  /** 21个关键点位置（归一化坐标 0-1） */
  landmarks: Landmark[];
  /** 手掌朝向 - 用于决策16镜像处理 */
  palmOrientation: PalmOrientation;
}

/** 手掌朝向 - 决策16 */
export interface PalmOrientation {
  /** 掌心是否朝向摄像头 */
  facingCamera: boolean;
  /** 手掌法向量（Three.js 世界坐标） */
  normal: { x: number; y: number; z: number };
}

/** 手势检测结果 */
export interface GestureResult {
  /** 检测到的手势类型 */
  type: GestureType;
  /** 手势置信度 */
  confidence: number;
  /** 手势持续时间（毫秒） */
  duration: number;
  /** 触发手势的手部标识 */
  handType: HandType;
  /** 捏合点位置（仅 PINCH 时有效） */
  pinchPoint?: { x: number; y: number; z: number };
}

/** 手部追踪状态 */
export interface HandTrackingState {
  /** 是否正在追踪 */
  isTracking: boolean;
  /** 当前检测到的手部数量 */
  handCount: number;
  /** 左手数据 */
  leftHand: HandLandmarks | null;
  /** 右手数据 */
  rightHand: HandLandmarks | null;
  /** 丢失帧计数 */
  lostFrameCount: number;
}

/** 手部模型配置 */
export interface HandModelConfig {
  /** 是否显示边缘光 */
  showGlow: boolean;
  /** 初始边缘光状态 */
  glowState: GlowState;
  /** 初始透明度 */
  opacity: number;
}

// ============================================================================
// MediaPipe 类型映射
// ============================================================================

/** MediaPipe 手部关键点索引 */
export enum HandLandmarkIndex {
  WRIST = 0,
  THUMB_CMC = 1,
  THUMB_MCP = 2,
  THUMB_IP = 3,
  THUMB_TIP = 4,
  INDEX_FINGER_MCP = 5,
  INDEX_FINGER_PIP = 6,
  INDEX_FINGER_DIP = 7,
  INDEX_FINGER_TIP = 8,
  MIDDLE_FINGER_MCP = 9,
  MIDDLE_FINGER_PIP = 10,
  MIDDLE_FINGER_DIP = 11,
  MIDDLE_FINGER_TIP = 12,
  RING_FINGER_MCP = 13,
  RING_FINGER_PIP = 14,
  RING_FINGER_DIP = 15,
  RING_FINGER_TIP = 16,
  PINKY_MCP = 17,
  PINKY_PIP = 18,
  PINKY_DIP = 19,
  PINKY_TIP = 20,
}

/** 指尖索引数组 - 用于握拳检测 */
export const FINGERTIP_INDICES: readonly HandLandmarkIndex[] = [
  HandLandmarkIndex.THUMB_TIP,
  HandLandmarkIndex.INDEX_FINGER_TIP,
  HandLandmarkIndex.MIDDLE_FINGER_TIP,
  HandLandmarkIndex.RING_FINGER_TIP,
  HandLandmarkIndex.PINKY_TIP,
];

/** 手掌中心索引 - 用于握拳检测 */
export const PALM_CENTER_INDICES: readonly HandLandmarkIndex[] = [
  HandLandmarkIndex.WRIST,
  HandLandmarkIndex.INDEX_FINGER_MCP,
  HandLandmarkIndex.MIDDLE_FINGER_MCP,
  HandLandmarkIndex.RING_FINGER_MCP,
  HandLandmarkIndex.PINKY_MCP,
];
