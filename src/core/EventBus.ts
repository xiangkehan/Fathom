import mitt from 'mitt';
import type { HandGestureState } from '../../gesture/index.js';
import type { ResearchPaper } from '../../paper/types.js';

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

type RulerMeasurementUpdateData = {
  /** 像素距离 */
  pixelDistance: number;
  /** 端点A屏幕坐标 */
  endpointA: { x: number; y: number };
  /** 端点B屏幕坐标 */
  endpointB: { x: number; y: number };
  /** 端点A吸附的标记点ID */
  snappedToA?: string;
  /** 端点B吸附的标记点ID */
  snappedToB?: string;
};

// 文献加载事件数据
type PaperLoadedData = {
  paper: ResearchPaper;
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

// 标签页悬停事件数据
type PaperTabHoverData = {
  tabId: string;
};

// 文献卡片悬停事件数据
type PaperCardHoverData = {
  paperId: string;
};

// 填空悬停事件数据
type BlankHoverData = {
  blankId: string;
};

// 经验奖励动画触发数据
type ProgressionExpRewardData = {
  /** 获得的经验总数 */
  amount: number;
  /** 来源描述 */
  source?: string;
  /** 源元素位置（动画起点） */
  sourceRect: DOMRect;
};

// 经验球被吸收数据
type ProgressionExpOrbAbsorbedData = {
  /** 被吸收球的面值 */
  denomination: number;
};

// 玩家成长系统事件数据
type ProgressionExpChangedData = {
  currentExp: number;
  delta: number;
  currentLevel: number;
  nextLevelThreshold: number;
  progressPercent: number;
};

type ProgressionLevelUpData = {
  oldLevel: number;
  newLevel: number;
  newLevelName: string;
};

type ProgressionPaperUnlockedData = {
  paperIds: string[];
  level: number;
};

// 手势开始事件数据（边沿检测）
type GestureStartData = {
  /** 开始手势的手列表 */
  hands: HandGestureState[];
  /** 时间戳 */
  timestamp: number;
};

// 手势结束事件数据（边沿检测）
type GestureEndData = {
  /** 结束手势的手列表 */
  hands: HandGestureState[];
  /** 时间戳 */
  timestamp: number;
};

type PinchData = {
  x: number;
  y: number;
  handIndex?: number;
  isLeft?: boolean;
};

type ResearchAnswerData = {
  blankId: string;
  answer: number | boolean;
};

type SketchActivateData = {
  blankId: string;
  targetImage: string;
  keyPoints: { x: number; y: number }[];
};

type CameraActivateData = {
  blankId: string;
  candidates: string[];
  correctIndex: number;
};

type RulerActivateData = {
  blankId: string;
  snapPoints: { x: number; y: number }[];
};

// 测量题完成事件数据
type MeasurementCompletedData = {
  blankId: string;
  value: number;
};

type ResearchCompleteData = {
  paperId: string;
};

type BlankSelectData = {
  blankId: string;
};

type Events = {
  'hand:landmarks': HandData;
  'hand:landmarks:empty': void;  // 没有检测到手势时触发（用于淡出效果）
  'hand:start': void;
  'hand:stop': void;
  'camera:preview:toggle': boolean; // 切换摄像头预览画面的显示/隐藏
  // 捏合手势事件（三元模型：start/持续/end）
  'gesture:pinch': GestureData;
  'gesture:pinch:start': GestureStartData;
  'gesture:pinch:end': GestureEndData;
  // 握拳手势事件（三元模型：start/持续/end）
  'gesture:fist': GestureData;
  'gesture:fist:start': GestureStartData;
  'gesture:fist:end': GestureEndData;
  'gesture:fist:hold': FistHoldData;
  // 食指伸出事件（三元模型：start/持续/end）
  'gesture:indexup': GestureData;
  'gesture:indexup:start': GestureStartData;
  'gesture:indexup:end': GestureEndData;
  // 比耶手势事件（三元模型：start/持续/end）
  'gesture:peace': GestureData;
  'gesture:peace:start': GestureStartData;
  'gesture:peace:end': GestureEndData;
  'gesture:double-pinch': DoublePinchData;
  // 手部捏合事件
  'hand:pinch:start': PinchData;
  'hand:pinch:end': PinchData;
  'hand:pinch:move': PinchData;
  // 工具测量事件
  'measure:complete': MeasurementData;
  'measure:compass': MeasurementData;
  'measure:photo': MeasurementData;
  'tool:ruler:measurement:complete': MeasurementData;
  'tool:ruler:measurement:update': RulerMeasurementUpdateData;
  // Paper 文献系统事件
  'paper:select': PaperSelectData;
  'paper:open': PaperOpenData;
  'paper:loaded': PaperLoadedData;
  'paper:close': void;
  'paper:task:start': PaperTaskStartData;
  'paper:task:complete': PaperTaskCompleteData;
  'paper:complete': PaperCompleteData;
  'paper:marker:snap': PaperMarkerSnapData;
  'paper:chapter:unlocked': PaperChapterUnlockedData;
  // NFC 系统事件
  'nfc:paper:opened': { paperId: string };
  // 研究笔记系统事件
  'tool:sketch:activate': SketchActivateData;
  'tool:sketch:completed': { blankId: string };
  'tool:camera:activate': CameraActivateData;
  'tool:camera:completed': { blankId: string; selectedIndex: number };
  'tool:ruler:activate': RulerActivateData;
  'tool:measurement:completed': MeasurementCompletedData;
  'tool:deactivate': void;
  'research:blank:selected': BlankSelectData;
  'research:answer:submitted': ResearchAnswerData;
  'research:all:completed': ResearchCompleteData;
  // 笔记系统生命周期事件
  'notes:open': void;
  'notes:close': void;
  // 悬停提示事件
  'paper:tab:hover': PaperTabHoverData;
  'paper:tab:hover:end': PaperTabHoverData;
  'paper:card:hover': PaperCardHoverData;
  'paper:card:hover:end': PaperCardHoverData;
  'research:blank:hover': BlankHoverData;
  'research:blank:hover:end': BlankHoverData;
  // 玩家成长系统事件
  'progression:exp:changed': ProgressionExpChangedData;
  'progression:level:up': ProgressionLevelUpData;
  'progression:paper:unlocked': ProgressionPaperUnlockedData;
  'progression:bar:toggle': boolean;  // 切换经验条显示/隐藏
  'progression:exp:reward': ProgressionExpRewardData;        // 触发经验获得动画
  'progression:exp:orb:absorbed': ProgressionExpOrbAbsorbedData; // 经验球被吸收
  'progression:debug:unlock:changed': boolean;  // 调试解锁模式切换
};

// 创建并导出事件总线实例
export const eventBus = mitt<Events>();

// 重新导出类型
export type { 
  HandLandmarks, 
  HandData, 
  GestureData, 
  FistHoldData, 
  IndexUpData, 
  DoublePinchData, 
  GestureStartData, 
  GestureEndData, 
  PinchData,
  ResearchAnswerData,
  SketchActivateData,
  CameraActivateData,
  RulerActivateData,
  ResearchCompleteData,
  MeasurementCompletedData,
  RulerMeasurementUpdateData,
  PaperTabHoverData,
  PaperCardHoverData,
  BlankHoverData,
  Events 
};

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