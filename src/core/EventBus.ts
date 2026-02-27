import mitt from 'mitt';
import type { HandGestureState } from '../../gesture/index.js';

// 定义事件类型
type HandLandmarks = {
  x: number;
  y: number;
  z: number;
}[][];

type HandData = {
  landmarks: HandLandmarks;
  handedness: string[];
};

type GestureData = {
  /** 所有手部的手势状态 */
  gestures: HandGestureState[];
  /** 时间戳 */
  timestamp: number;
};

// 握拳持续事件数据
type FistHoldData = {
  /** 手部索引 */
  handIndex: number;
  /** 是否左手 */
  isLeft: boolean;
  /** 握拳持续时间 (ms) */
  duration: number;
  /** 拳头中心位置（手腕坐标） */
  position: {
    x: number;
    y: number;
    z: number;
  };
};

// 食指伸出事件数据
type IndexUpData = {
  /** 手部索引 */
  handIndex: number;
  /** 是否左手 */
  isLeft: boolean;
  /** 食指指尖位置 */
  position: {
    x: number;
    y: number;
    z: number;
  };
};

// 测量结果数据（各个工具的数据结构不同）
type MeasurementData = {
  tool: string;
  [key: string]: unknown;
};

// 双击捏合事件数据
type DoublePinchData = {
  /** 手部索引 */
  handIndex: number;
  /** 是否左手 */
  isLeft: boolean;
  /** 触发时间 */
  timestamp: number;
};

type Events = {
  'hand:landmarks': HandData;
  'hand:start': void;
  'hand:stop': void;
  'camera:toggle': boolean;
  'gesture:pinch': GestureData;
  'gesture:fist': GestureData;
  'gesture:fist:hold': FistHoldData;
  'gesture:indexup': IndexUpData;
  'gesture:double-pinch': DoublePinchData;
  // 工具测量事件
  'measure:complete': MeasurementData;
  'measure:compass': MeasurementData;
  'measure:photo': MeasurementData;
  // DEBUG: 调试事件（完成后可删除）
  'debug:rotateCamera': void;
};

// 创建并导出事件总线实例
export const eventBus = mitt<Events>();

// 重新导出类型
export type { HandLandmarks, HandData, GestureData, FistHoldData, IndexUpData, DoublePinchData, Events };