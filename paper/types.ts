/**
 * Paper 文献系统类型定义
 * 
 * "考古修复笔记" - 通过测量文献数据，逐步还原历史色彩
 * 
 * 新架构支持研究笔记交互系统：
 * - 段落式内容组织（segments）
 * - 三种题目类型：测量题(ruler)、素描题(sketch)、拍照题(camera)
 * - 填空交互和手势焦点管理
 */

import { Z_LAYER_CONTENT_PAPER_PANEL, Z_LAYER_CONTENT_PAPER_OVERLAY } from '../src/config/index.js';

/**
 * 文献管理器状态
 */
export enum PaperState {
  /** 空闲 - 等待用户选择文献 */
  IDLE = 'idle',
  /** 文献已选中 - 图片飞入动画中 */
  PAPER_SELECTED = 'paper_selected',
  /** 任务进行中 - 显示测量/拍照任务 */
  TASK_ACTIVE = 'task_active',
  /** 任务已完成 - 标记点变绿 */
  TASK_COMPLETED = 'task_completed',
  /** 文献已完成 - 所有任务完成，图片变彩色 */
  PAPER_COMPLETED = 'paper_completed'
}

/**
 * 填空状态
 */
export enum BlankState {
  /** 未完成 - 显示虚线/虚线框 */
  PENDING = 'pending',
  /** 悬停 - 黄色荧光笔高亮加深 */
  HOVER = 'hover',
  /** 选中 - 红色荧光笔高亮 */
  SELECTED = 'selected',
  /** 已完成 - 显示答案，无高亮 */
  COMPLETED = 'completed'
}

/**
 * 工具类型
 */
export enum ToolType {
  /** 营造尺 - 测量题 */
  RULER = 'ruler',
  /** 铅笔 - 素描题 */
  SKETCH = 'sketch',
  /** 相机 - 拍照题 */
  CAMERA = 'camera'
}

/**
 * 任务类型（兼容旧版）
 */
export enum TaskType {
  /** 测量任务 - 使用营造尺/罗盘 */
  MEASUREMENT = 'measurement',
  /** 拍照任务 - 使用相机 */
  PHOTO = 'photo'
}

/**
 * 测量工具类型（兼容旧版）
 */
export enum MeasurementTool {
  /** 营造尺 - 线性测量 */
  RULER = 'ruler',
  /** 罗盘 - 角度测量 */
  COMPASS = 'compass'
}

// =====================================================
// 新研究笔记系统类型定义
// =====================================================

/**
 * 段落内容片段类型
 */
export enum SegmentType {
  /** 纯文本 */
  TEXT = 'text',
  /** 填空区域 */
  BLANK = 'blank',
  /** 图片 */
  IMAGE = 'image'
}

/**
 * 基础段落片段
 */
export interface BaseSegment {
  type: SegmentType;
}

/**
 * 文本片段
 */
export interface TextSegment extends BaseSegment {
  type: SegmentType.TEXT;
  /** 文本内容 */
  content: string;
}

/**
 * 测量题填空配置
 */
export interface RulerBlankConfig {
  /** 工具类型 */
  tool: ToolType.RULER;
  /** 正确答案（营造尺总分） */
  answer: number;
  /** 单位 */
  unit: string;
  /** 测量点坐标（相对图片比例 0-1） */
  points: [Point, Point];
  /** 误差容忍度（分） */
  tolerance?: number;
  /** 目标建筑图像路径 */
  targetImage: string;
  /** 图片描述（可选） */
  description?: string;
}

/**
 * 素描题填空配置
 */
export interface SketchBlankConfig {
  /** 工具类型 */
  tool: ToolType.SKETCH;
  /** 提示文字 */
  prompt: string;
  /** 目标图像路径 */
  targetImage: string;
  /** 关键点坐标（相对图片比例 0-1） */
  keyPoints: Point[];
  /** 预制草图路径（完成后显示） */
  resultImage: string;
}

/**
 * 拍照题填空配置
 */
export interface CameraBlankConfig {
  /** 工具类型 */
  tool: ToolType.CAMERA;
  /** 提示文字 */
  prompt: string;
  /** 拍摄要求描述 */
  description: string;
  /** 候选图片路径列表 */
  candidates: string[];
  /** 正确答案索引 */
  correctIndex: number;
}

/**
 * 填空片段
 */
export interface BlankSegment extends BaseSegment {
  type: SegmentType.BLANK;
  /** 填空ID */
  id: string;
  /** 填空宽度（像素） */
  width: number;
  /** 填空高度（像素，仅素描和拍照题） */
  height?: number;
  /** 题目配置 */
  config: RulerBlankConfig | SketchBlankConfig | CameraBlankConfig;
  /** 当前状态 */
  state?: BlankState;
  /** 用户答案（测量题为数值，其他为布尔） */
  userAnswer?: number | boolean;
}

/**
 * 图片片段
 */
export interface ImageSegment extends BaseSegment {
  type: SegmentType.IMAGE;
  /** 彩色图片路径 */
  src: string;
  /** 黑白图片路径 */
  grayscaleSrc?: string;
  /** 图片说明 */
  caption?: string;
  /** 宽度（可选，默认自适应） */
  width?: number;
  /** 关联的填空ID列表（完成这些填空后图片恢复彩色） */
  relatedBlanks?: string[];
}

/**
 * 段落内容片段联合类型
 */
export type Segment = TextSegment | BlankSegment | ImageSegment;

/**
 * 段落数据
 */
export interface Paragraph {
  /** 段落ID */
  id: string;
  /** 段落内容片段列表 */
  segments: Segment[];
}

/**
 * 新文献数据（研究笔记格式）
 */
export interface ResearchPaper {
  /** 文献ID */
  id: string;
  /** 文献标题 */
  title: string;
  /** 文献摘要 */
  abstract?: string;
  /** 章节列表 */
  chapters: ResearchChapter[];
  /** 封面图片（黑白） */
  coverGrayscale: string;
  /** 封面图片（彩色） */
  coverColor: string;
}

/**
 * 研究章节
 */
export interface ResearchChapter {
  /** 章节ID */
  id: string;
  /** 章节标题 */
  title: string;
  /** 排序顺序 */
  order: number;
  /** 段落列表 */
  paragraphs: Paragraph[];
}

/**
 * 焦点状态
 */
export interface FocusState {
  /** 当前聚焦的填空ID */
  blankId: string | null;
  /** 光标位置（屏幕坐标） */
  cursorPosition: Point | null;
  /** 是否正在捏合 */
  isPinching: boolean;
}

/**
 * 数值气泡状态（测量题专用）
 */
export interface ValueBubbleState {
  /** 是否可见 */
  visible: boolean;
  /** 数值 */
  value: number;
  /** 单位 */
  unit: string;
  /** 屏幕位置 */
  position: Point;
  /** 是否被拖动中 */
  isDragging: boolean;
  /** 关联的填空ID */
  blankId: string;
}

/**
 * 营造尺测量值
 */
export interface YingzaoValue {
  /** 尺 */
  chi: number;
  /** 寸 */
  cun: number;
  /** 分 */
  fen: number;
  /** 总分（便于计算） */
  totalFen: number;
}

/**
 * 任务误差容忍度
 */
export interface MeasurementTolerance {
  /** 分的误差范围 */
  fen: number;
}

/**
 * 坐标点
 */
export interface Point {
  /** x坐标（像素） */
  x: number;
  /** y坐标（像素） */
  y: number;
}

/**
 * 测量任务
 */
export interface MeasurementTask {
  /** 任务ID */
  id: string;
  /** 任务类型 */
  type: TaskType.MEASUREMENT;
  /** 使用的工具 */
  tool: MeasurementTool;
  /** 标记点A */
  pointA: Point;
  /** 标记点B */
  pointB: Point;
  /** 正确答案（营造尺值） */
  correctValue: YingzaoValue;
  /** 误差容忍度 */
  tolerance: MeasurementTolerance;
  /** 任务标签/描述 */
  label: string;
}

/**
 * 拍照选项
 */
export interface PhotoOption {
  /** 选项ID */
  id: string;
  /** 图片路径 */
  image: string;
}

/**
 * 拍照任务
 */
export interface PhotoTask {
  /** 任务ID */
  id: string;
  /** 任务类型 */
  type: TaskType.PHOTO;
  /** 任务描述 */
  description: string;
  /** 正确答案ID */
  correctAnswer: string;
  /** 选项列表（3张图片） */
  options: PhotoOption[];
}

/**
 * 任务联合类型
 */
export type Task = MeasurementTask | PhotoTask;

/**
 * 文献图片资源
 */
export interface PaperImages {
  /** 黑白图（未完成状态） */
  grayscale: string;
  /** 彩色图（完成状态） */
  color: string;
}

/**
 * 文献数据
 */
export interface Paper {
  /** 文献ID */
  id: string;
  /** 文献标题 */
  title: string;
  /** 文献描述（引导文字） */
  description: string;
  /** 图片资源 */
  images: PaperImages;
  /** 任务列表 */
  tasks: Task[];
}

/**
 * 章节数据
 */
export interface Chapter {
  /** 章节ID */
  id: string;
  /** 章节标题 */
  title: string;
  /** 排序顺序 */
  order: number;
  /** 文献列表 */
  papers: Paper[];
}

/**
 * Papers数据根结构
 */
export interface PapersData {
  /** 章节列表 */
  chapters: Chapter[];
}

/**
 * 标记点状态
 */
export enum MarkerState {
  /** 未开始 - 朱砂红 + 微弱脉冲 */
  PENDING = 'pending',
  /** 测量中 - 朱砂红 + 强脉冲 + 光晕 */
  ACTIVE = 'active',
  /** 已完成 - 翡翠绿 + 打勾 */
  COMPLETED = 'completed'
}

/**
 * 标记点数据
 */
export interface MarkerData {
  /** 标记点ID */
  id: string;
  /** 任务ID */
  taskId: string;
  /** 位置坐标 */
  position: Point;
  /** 状态 */
  state: MarkerState;
  /** 标签 */
  label: string;
}

/**
 * 文献卡片状态
 */
export interface PaperCardState {
  /** 文献ID */
  paperId: string;
  /** 章节ID */
  chapterId: string;
  /** 是否已完成 */
  completed: boolean;
  /** 完成进度 (0-1) */
  progress: number;
  /** 已完成任务数 */
  completedTasks: number;
  /** 总任务数 */
  totalTasks: number;
}

/**
 * 文献面板配置
 */
export interface PaperPanelConfig {
  /** 标签页高度 */
  tabHeight: number;
  /** 卡片间距 */
  cardGap: number;
  /** z-index层级 */
  zIndex: number;
}

/**
 * 文献覆盖层配置
 */
export interface PaperOverlayConfig {
  /** 图片宽度（像素） */
  imageWidth: number;
  /** 图片高度（像素） */
  imageHeight: number;
  /** 标记点半径 */
  markerRadius: number;
  /** 吸附半径 */
  snapRadius: number;
  /** z-index层级 */
  zIndex: number;
}

/**
 * 默认文献面板配置
 */
export const DEFAULT_PAPER_PANEL_CONFIG: PaperPanelConfig = {
  tabHeight: 48,
  cardGap: 12,
  zIndex: Z_LAYER_CONTENT_PAPER_PANEL
};

/**
 * 默认文献覆盖层配置
 */
export const DEFAULT_PAPER_OVERLAY_CONFIG: PaperOverlayConfig = {
  imageWidth: 600,
  imageHeight: 400,
  markerRadius: 12,
  snapRadius: 30,
  zIndex: Z_LAYER_CONTENT_PAPER_OVERLAY
};
