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

// 文献系统事件数据
type PaperSelectData = {
  paperId: string;
  chapterId: string;
};

type PaperOpenData = {
  paper: {
    id: string;
    title: string;
    description: string;
    images: {
      grayscale: string;
      color: string;
    };
  };
};

type PaperTaskStartData = {
  task: {
    id: string;
    type: string;
    tool?: string;
  };
};

type PaperTaskCompleteData = {
  taskId: string;
  result: unknown;
};

type PaperCompleteData = {
  paperId: string;
};

type PaperMarkerSnapData = {
  markerId: string;
  position: {
    x: number;
    y: number;
  };
};

type PaperChapterUnlockedData = {
  chapterId: string;
  chapterTitle: string;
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
  // Paper 文献系统事件
  'paper:select': PaperSelectData;
  'paper:open': PaperOpenData;
  'paper:close': void;
  'paper:task:start': PaperTaskStartData;
  'paper:task:complete': PaperTaskCompleteData;
  'paper:complete': PaperCompleteData;
  'paper:marker:snap': PaperMarkerSnapData;
  'paper:chapter:unlocked': PaperChapterUnlockedData;
};

// 创建并导出事件总线实例
export const eventBus = mitt<Events>();

// 重新导出类型
export type { HandLandmarks, HandData, GestureData, FistHoldData, IndexUpData, DoublePinchData, Events };

// 文献系统事件类型导出
export type {
  PaperSelectData,
  PaperOpenData,
  PaperTaskStartData,
  PaperTaskCompleteData,
  PaperCompleteData,
  PaperMarkerSnapData,
  PaperChapterUnlockedData
};