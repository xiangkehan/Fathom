/**
 * Hand 模块配置
 */

export interface HandTrackerConfig {
  modelPath: string;
  numHands: number;
  minHandDetectionConfidence: number;
  minHandPresenceConfidence: number;
  minTrackingConfidence: number;
  smoothing: SmoothingConfig;
}

/**
 * 平滑滤波配置
 */
export interface SmoothingConfig {
  enabled: boolean;        // 是否启用平滑
  minCutoff: number;       // 最小截止频率 (Hz)
  beta: number;            // 速度系数
  dCutoff: number;         // 微分滤波器截止频率
}

// 默认平滑配置 - 方案 A：低延迟优先
export const DEFAULT_SMOOTHING: SmoothingConfig = {
  enabled: true,          // 默认启用平滑
  minCutoff: 3.0,         // 最小截止频率 3Hz（增大以减少延迟）
  beta: 0.01,             // 速度系数（增大以提升响应速度）
  dCutoff: 1.0            // 微分滤波器截止频率
};

// 默认配置
export const DEFAULT_CONFIG: HandTrackerConfig = {
  modelPath: './models/hand_landmarker.task',
  numHands: 2,
  minHandDetectionConfidence: 0.5,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
  smoothing: DEFAULT_SMOOTHING
};

// 手部关键点索引定义
export const HAND_LANDMARKS = {
  WRIST: 0,
  THUMB_CMC: 1, THUMB_MCP: 2, THUMB_IP: 3, THUMB_TIP: 4,
  INDEX_FINGER_MCP: 5, INDEX_FINGER_PIP: 6, INDEX_FINGER_DIP: 7, INDEX_FINGER_TIP: 8,
  MIDDLE_FINGER_MCP: 9, MIDDLE_FINGER_PIP: 10, MIDDLE_FINGER_DIP: 11, MIDDLE_FINGER_TIP: 12,
  RING_FINGER_MCP: 13, RING_FINGER_PIP: 14, RING_FINGER_DIP: 15, RING_FINGER_TIP: 16,
  PINKY_MCP: 17, PINKY_PIP: 18, PINKY_DIP: 19, PINKY_TIP: 20
} as const;

// 手部骨骼连接定义（用于绘制线条）
export const HAND_CONNECTIONS: [number, number][] = [
  // 拇指
  [0, 1], [1, 2], [2, 3], [3, 4],
  // 食指
  [0, 5], [5, 6], [6, 7], [7, 8],
  // 中指
  [0, 9], [9, 10], [10, 11], [11, 12],
  // 无名指
  [0, 13], [13, 14], [14, 15], [15, 16],
  // 小指
  [0, 17], [17, 18], [18, 19], [19, 20],
  // 手掌
  [5, 9], [9, 13], [13, 17], [5, 17]
];

// 颜色配置
export const HAND_COLORS = {
  LEFT: '#3498db',   // 左手 - 蓝色
  RIGHT: '#e74c3c',  // 右手 - 红色
  DEFAULT: '#2ecc71'
};