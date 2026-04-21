/**
 * Paper 文献系统模块入口
 * 
 * 导出研究笔记系统相关的类型
 * 新架构：段落式内容组织 + 三种题目类型（测量/素描/拍照）
 */

// =====================================================
// 枚举类型
// =====================================================
export {
  BlankState,
  ToolType,
  SegmentType
} from './types.js';

// =====================================================
// 基础工具类型（共用）
// =====================================================
export type {
  YingzaoValue,
  MeasurementTolerance,
  Point,
  PhotoOption
} from './types.js';

// =====================================================
// 研究笔记核心类型
// =====================================================
export type {
  // 文献结构
  ResearchPaper,
  ResearchChapter,
  Paragraph,
  // 段落片段
  Segment,
  TextSegment,
  BlankSegment,
  ImageSegment,
  // 填空配置
  RulerBlankConfig,
  RulerAnswerConfig,
  SketchBlankConfig,
  CameraBlankConfig
} from './types.js';
