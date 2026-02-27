/**
 * Paper 文献系统模块入口
 * 
 * 导出所有文献系统相关的类型和类
 */

// 类型定义
export {
  // 枚举
  PaperState,
  TaskType,
  MeasurementTool,
  MarkerState,
  // 接口
  YingzaoValue,
  MeasurementTolerance,
  Point,
  MeasurementTask,
  PhotoOption,
  PhotoTask,
  Task,
  PaperImages,
  Paper,
  Chapter,
  PapersData,
  MarkerData,
  PaperCardState,
  PaperPanelConfig,
  PaperOverlayConfig,
  // 默认配置
  DEFAULT_PAPER_PANEL_CONFIG,
  DEFAULT_PAPER_OVERLAY_CONFIG
} from './types.js';

// 组件类
export { PaperCard } from './PaperCard.js';
export { PaperPanel } from './PaperPanel.js';
export { PaperOverlay } from './PaperOverlay.js';
export { PaperManager } from './PaperManager.js';

// 类型
export type {
  YingzaoValue,
  MeasurementTolerance,
  Point,
  MeasurementTask,
  PhotoOption,
  PhotoTask,
  Task,
  PaperImages,
  Paper,
  Chapter,
  PapersData,
  MarkerData,
  PaperCardState,
  PaperPanelConfig,
  PaperOverlayConfig
} from './types.js';
