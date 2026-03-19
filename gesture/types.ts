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
 * 握拳持续状态
 */
export interface FistHoldState {
  /** 是否正在持续握拳 */
  isHolding: boolean;
  /** 握拳持续时间 (ms) */
  duration: number;
  /** 拳头中心位置（手腕坐标） */
  position: Landmark;
  /** 是否已触发过 hold 事件（防止重复触发） */
  triggered: boolean;
}

/**
 * 食指指天状态
 * 用于研究笔记呼出：4指握拳，只竖食指
 */
export interface IndexUpState {
  /** 是否食指指天 */
  isIndexUp: boolean;
  /** 食指伸直程度 (0-1) */
  indexExtension: number;
  /** 其他手指弯曲程度 (0-1，越高表示越弯曲) */
  otherFingersBend: number;
  /** 食指指尖位置 */
  indexTip: Landmark;
}

/**
 * 双击捏合状态
 * 用于研究笔记关闭：捏合->松开->捏合
 */
export interface DoublePinchState {
  /** 是否触发双击 */
  isDoublePinch: boolean;
  /** 当前捏合次数（0=无，1=第一次，2=第二次/完成） */
  pinchCount: number;
  /** 上次捏合时间 */
  lastPinchTime: number;
}

/**
 * 比耶手势状态
 * 食指和中指伸直，无名指和小指弯曲
 */
export interface PeaceState {
  /** 是否比耶 */
  isPeace: boolean;
  /** 手势强度 (固定值 1) */
  strength: number;
  /** 手掌中心位置 */
  handCenter: Landmark;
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
  /** 握拳持续状态 */
  fistHold: FistHoldState;
  /** 食指指天状态 */
  indexUp: IndexUpState;
  /** 双击捏合状态 */
  doublePinch: DoublePinchState;
  /** 比耶手势状态 */
  peace: PeaceState;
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
