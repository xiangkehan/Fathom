/**
 * Paper 文献系统类型定义
 * 
 * "考古修复笔记" - 通过测量文献数据，逐步还原历史色彩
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
 * 任务类型
 */
export enum TaskType {
  /** 测量任务 - 使用营造尺/罗盘 */
  MEASUREMENT = 'measurement',
  /** 拍照任务 - 使用相机 */
  PHOTO = 'photo'
}

/**
 * 测量工具类型
 */
export enum MeasurementTool {
  /** 营造尺 - 线性测量 */
  RULER = 'ruler',
  /** 罗盘 - 角度测量 */
  COMPASS = 'compass'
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
