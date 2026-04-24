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
 * 测量题答案配置
 */
export interface RulerAnswerConfig {
  /** 答案距离（米） */
  distance: number;
  /** 对应可选点索引对 */
  pointIndices: [number, number];
}

/**
 * 测量题填空配置
 */
export interface RulerBlankConfig {
  /** 工具类型 */
  tool: ToolType.RULER;
  /** 可选测量点坐标（相对图片比例 0-1） */
  points: Point[];
  /** 答案配置列表（第一个为主答案，用于计算转换比例） */
  answers: RulerAnswerConfig[];
  /** 单位 */
  unit: string;
  /** 端点容差（像素，默认30） */
  tolerance?: number;
  /** 上容差比例（默认0.2，即20%） */
  upperToleranceRatio?: number;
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
  /** 黑白版图片路径 */
  grayscaleImage: string;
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
 * 文献难度等级
 */
export enum PaperDifficulty {
  /** 业余级 */
  NOVICE = 'novice',
  /** 学徒级 */
  APPRENTICE = 'apprentice',
  /** 大师级 */
  MASTER = 'master'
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
  /** 
   * 所需玩家等级（默认1-业余）
   * 1=业余, 2=学徒, 3=大师
   */
  requiredLevel?: number;
  /** 
   * 文献难度标识
   * novice=业余, apprentice=学徒, master=大师
   */
  difficulty?: PaperDifficulty;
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

// =====================================================
// 基础工具类型
// =====================================================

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
 * 拍照选项
 */
export interface PhotoOption {
  /** 选项ID */
  id: string;
  /** 图片路径 */
  image: string;
}

// =====================================================
// 文献主配置类型定义（支持模块化加载）
// =====================================================

/**
 * 文献元数据（用于列表和卡片展示，不含章节内容）
 */
export interface PaperMeta {
  /** 文献ID */
  id: string;
  /** 文献标题 */
  title: string;
  /** 文献摘要 */
  abstract?: string;
  /** 封面图片（黑白） */
  coverGrayscale: string;
  /** 封面图片（彩色） */
  coverColor: string;
  /** 所需玩家等级（默认1-业余） */
  requiredLevel?: number;
  /** 文献难度标识 */
  difficulty?: PaperDifficulty;
}

/**
 * 分组等级配置
 */
export interface LevelConfig {
  /** 等级数值 */
  level: number;
  /** 等级名称 */
  name: string;
  /** 等级图标 */
  icon: string;
  /** 等级主题色 */
  color: string;
}

/**
 * 分组配置
 */
export interface GroupingConfig {
  /** 是否按等级分组 */
  byLevel: boolean;
  /** 等级定义列表 */
  levels: LevelConfig[];
}

/**
 * 组内排序方式
 */
export type SortWithinGroup = 'progress-desc' | 'progress-asc' | 'title-asc' | 'title-desc';

/**
 * 排序配置
 */
export interface SortingConfig {
  /** 组内排序方式 */
  withinGroup: SortWithinGroup;
}

/**
 * 文献主配置文件结构
 */
export interface PaperMainConfig {
  /** 配置版本 */
  version: string;
  /** 所有文献元数据列表 */
  papers: PaperMeta[];
  /** 分组配置 */
  grouping: GroupingConfig;
  /** 排序配置 */
  sorting: SortingConfig;
}

/**
 * 单篇文献内容（独立文件格式，不含元数据）
 */
export interface PaperContent {
  /** 文献ID */
  id: string;
  /** 文献标题 */
  title: string;
  /** 章节列表 */
  chapters: ResearchChapter[];
}
