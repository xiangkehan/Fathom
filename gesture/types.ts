/**
 * 手势类型定义
 * 
 * 包含捏合(Pinch)和握拳(Fist)的数据结构
 */

/**
 * 手部关键点坐标
 */
export interface Landmark {
  x: number;
  y: number;
  z: number;
}

/**
 * 捏合状态
 */
export interface PinchState {
  /** 是否正在捏合 */
  isPinched: boolean;
  /** 捏合强度 (0-1)，越接近1表示捏合越紧密 */
  strength: number;
  /** 捏合中心点坐标 */
  center: Landmark;
  /** 捏合距离（归一化坐标） */
  distance: number;
}

/**
 * 握拳状态
 */
export interface FistState {
  /** 是否握拳 */
  isFist: boolean;
  /** 握拳强度 (0-1)，越接近1表示握拳越紧 */
  intensity: number;
  /** 各手指的弯曲程度 [食指, 中指, 无名指, 小指] */
  fingerBends: number[];
}

/**
 * 单只手的完整手势状态
 */
export interface HandGestureState {
  /** 手部索引 (0=左手, 1=右手) */
  handIndex: number;
  /** 是否左手 */
  isLeft: boolean;
  /** 捏合状态 */
  pinch: PinchState;
  /** 握拳状态 */
  fist: FistState;
}

/**
 * 手势事件数据
 */
export interface GestureEventData {
  /** 所有检测到的手势状态 */
  gestures: HandGestureState[];
  /** 时间戳 */
  timestamp: number;
}
