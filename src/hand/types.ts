/**
 * 手部追踪模块 - 类型定义
 * 
 * MediaPipe Hands 输出21个关键点，索引定义：
 * 0: 手腕
 * 1-4: 拇指 (CMC, MCP, IP, TIP)
 * 5-8: 食指 (MCP, PIP, DIP, TIP)
 * 9-12: 中指 (MCP, PIP, DIP, TIP)
 * 13-16: 无名指 (MCP, PIP, DIP, TIP)
 * 17-20: 小指 (MCP, PIP, DIP, TIP)
 */

/** 关键点索引枚举 */
export const LandmarkIndex = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20,
} as const;

/** 单个关键点坐标（MediaPipe归一化坐标） */
export interface Landmark {
  x: number; // 0-1，从左到右
  y: number; // 0-1，从上到下
  z: number; // 相对深度（手腕为0，正值靠近相机）
}

/** 手部追踪结果 */
export interface HandTrackingResult {
  /** 检测到的手部数据（最多2只手） */
  hands: DetectedHand[];
  /** 检测置信度是否足够 */
  isReliable: boolean;
  /** 时间戳（毫秒） */
  timestamp: number;
}

/** 检测到的单手数据 */
export interface DetectedHand {
  /** 手部类型 */
  handedness: 'Left' | 'Right';
  /** 21个关键点坐标 */
  landmarks: Landmark[];
  /** 检测置信度 0-1 */
  confidence: number;
  /** 当前手势状态 */
  gesture: GestureState;
}

/** 手势状态 */
export interface GestureState {
  /** 是否捏合（拇指+食指） */
  isPinching: boolean;
  /** 捏合强度 0-1 */
  pinchStrength: number;
  /** 是否握拳 */
  isFist: boolean;
  /** 握拳持续时间（毫秒） */
  fistDuration: number;
  /** 捏合点位置（拇指尖与食指尖中点） */
  pinchPoint?: Landmark;
}

/** 手部追踪器状态 */
export type TrackerStatus = 
  | 'idle'        // 空闲，未初始化
  | 'initializing' // 初始化中
  | 'ready'       // 就绪，等待检测
  | 'tracking'    // 追踪中
  | 'error'       // 错误状态
  | 'permission_denied'; // 摄像头权限被拒绝

/** 手部追踪器配置 */
export interface TrackerConfig {
  /** 最大检测手数 */
  maxHands: number;
  /** 检测置信度阈值 */
  minDetectionConfidence: number;
  /** 追踪置信度阈值 */
  minTrackingConfidence: number;
  /** 是否镜像模式 */
  mirrorMode: boolean;
}

/** 默认追踪器配置 */
export const DEFAULT_TRACKER_CONFIG: TrackerConfig = {
  maxHands: 2,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.5,
  mirrorMode: false,
};

/** 手部追踪器接口 */
export interface IHandTracker {
  /** 当前状态 */
  readonly status: TrackerStatus;
  /** 初始化追踪器 */
  initialize(): Promise<void>;
  /** 开始追踪 */
  start(): Promise<void>;
  /** 停止追踪 */
  stop(): void;
  /** 获取最新追踪结果 */
  getLatestResult(): HandTrackingResult | null;
  /** 设置结果回调 */
  onResult(callback: (result: HandTrackingResult) => void): void;
  /** 销毁资源 */
  destroy(): void;
}
