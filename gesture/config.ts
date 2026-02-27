/**
 * 手势检测配置
 * 
 * 包含捏合和握拳的检测阈值、防抖参数
 */

/**
 * 捏合检测配置
 */
export interface PinchConfig {
  /** 捏合判定距离阈值 (归一化坐标 0-1) */
  threshold: number;
  /** 完全捏合距离 (用于计算强度) */
  fullyPinchedDistance: number;
  /** 防抖帧数 - 状态持续多少帧才触发事件 */
  debounceFrames: number;
}

/**
 * 握拳检测配置
 */
export interface FistConfig {
  /** 手指弯曲判定阈值 (指尖相对于MCP的归一化距离) */
  bendThreshold: number;
  /** 完全弯曲距离 (用于计算强度) */
  fullyBentDistance: number;
  /** 握拳判定 - 需要几根手指弯曲才判定为握拳 */
  requiredFingers: number;
  /** 防抖帧数 */
  debounceFrames: number;
}

/**
 * 握拳持续检测配置
 */
export interface FistHoldConfig {
  /** 握拳持续时间阈值 (ms) */
  durationThreshold: number;
  /** 检查间隔 (ms) */
  checkInterval: number;
}

/**
 * 食指指天检测配置
 */
export interface IndexUpConfig {
  /** 食指伸直距离阈值 - 指尖到MCP距离大于此值视为伸直 */
  indexExtendThreshold: number;
  /** 其他手指弯曲距离阈值 - 小于此值视为弯曲 */
  otherBendThreshold: number;
  /** 需要弯曲的手指数量 (食指除外) */
  requiredBentFingers: number;
  /** 防抖帧数 */
  debounceFrames: number;
}

/**
 * 手势检测器配置
 */
export interface GestureConfig {
  pinch: PinchConfig;
  fist: FistConfig;
  fistHold: FistHoldConfig;
  indexUp: IndexUpConfig;
  /** 是否启用调试日志 */
  debug: boolean;
}

/**
 * 默认捏合配置
 * 
 * threshold: 0.05 - 指尖距离小于5%屏幕宽度视为捏合
 * fullyPinchedDistance: 0.02 - 小于2%视为完全捏合
 */
export const DEFAULT_PINCH_CONFIG: PinchConfig = {
  threshold: 0.05,
  fullyPinchedDistance: 0.02,
  debounceFrames: 3
};

/**
 * 默认握拳配置
 * 
 * bendThreshold: 0.12 - 指尖相对MCP的距离小于12%视为弯曲（更严格）
 * fullyBentDistance: 0.05 - 小于5%视为完全弯曲
 * requiredFingers: 4 - 必须4根手指都弯曲才判定为握拳（增加食指要求）
 * requireIndexBent: true - 食指必须弯曲（关键区分点）
 */
export const DEFAULT_FIST_CONFIG: FistConfig = {
  bendThreshold: 0.12,
  fullyBentDistance: 0.05,
  requiredFingers: 4,
  debounceFrames: 3
};

/**
 * 默认握拳持续检测配置
 * 
 * durationThreshold: 500 - 握拳持续500ms触发事件
 * checkInterval: 100 - 每100ms检查一次状态
 */
export const DEFAULT_FIST_HOLD_CONFIG: FistHoldConfig = {
  durationThreshold: 500,
  checkInterval: 100
};

/**
 * 默认食指指天检测配置
 * 
 * indexExtendThreshold: 0.28 - 食指伸直阈值提高到0.28（更明显伸直）
 * otherBendThreshold: 0.10 - 其他手指弯曲阈值收紧到0.10
 * requiredBentFingers: 3 - 至少需要3根其他手指弯曲
 * 关键：食指伸直(>0.28) vs 食指弯曲(<0.12) 有0.16的间隔，避免模糊地带
 */
export const DEFAULT_INDEX_UP_CONFIG: IndexUpConfig = {
  indexExtendThreshold: 0.28,
  otherBendThreshold: 0.10,
  requiredBentFingers: 3,
  debounceFrames: 3
};

/**
 * 默认手势检测配置
 */
export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  pinch: DEFAULT_PINCH_CONFIG,
  fist: DEFAULT_FIST_CONFIG,
  fistHold: DEFAULT_FIST_HOLD_CONFIG,
  indexUp: DEFAULT_INDEX_UP_CONFIG,
  debug: false
};

/**
 * 手部关键点索引
 * 复用 hand/config.ts 中的定义，避免重复
 */
export const GESTURE_LANDMARKS = {
  // 拇指
  THUMB_TIP: 4,
  THUMB_MCP: 2,
  // 食指
  INDEX_FINGER_TIP: 8,
  INDEX_FINGER_PIP: 6,
  INDEX_FINGER_MCP: 5,
  // 中指
  MIDDLE_FINGER_TIP: 12,
  MIDDLE_FINGER_PIP: 10,
  MIDDLE_FINGER_MCP: 9,
  // 无名指
  RING_FINGER_TIP: 16,
  RING_FINGER_PIP: 14,
  RING_FINGER_MCP: 13,
  // 小指
  PINKY_TIP: 20,
  PINKY_PIP: 18,
  PINKY_MCP: 17,
  // 手腕
  WRIST: 0
} as const;

/**
 * 用于握拳检测的手指配置
 * 每根手指需要检测的关键点
 */
export const FINGERS_FOR_FIST = [
  {
    name: 'index',
    tip: GESTURE_LANDMARKS.INDEX_FINGER_TIP,
    pip: GESTURE_LANDMARKS.INDEX_FINGER_PIP,
    mcp: GESTURE_LANDMARKS.INDEX_FINGER_MCP
  },
  {
    name: 'middle',
    tip: GESTURE_LANDMARKS.MIDDLE_FINGER_TIP,
    pip: GESTURE_LANDMARKS.MIDDLE_FINGER_PIP,
    mcp: GESTURE_LANDMARKS.MIDDLE_FINGER_MCP
  },
  {
    name: 'ring',
    tip: GESTURE_LANDMARKS.RING_FINGER_TIP,
    pip: GESTURE_LANDMARKS.RING_FINGER_PIP,
    mcp: GESTURE_LANDMARKS.RING_FINGER_MCP
  },
  {
    name: 'pinky',
    tip: GESTURE_LANDMARKS.PINKY_TIP,
    pip: GESTURE_LANDMARKS.PINKY_PIP,
    mcp: GESTURE_LANDMARKS.PINKY_MCP
  }
] as const;
