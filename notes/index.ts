/**
 * 研究笔记系统模块入口
 * 
 * 导出所有笔记系统相关的类和类型
 */

export { NoteManager } from './NoteManager.js';
export { NotePullHandle } from './NotePullHandle.js';
export { NotePanel } from './NotePanel.js';
export { ResearchPaperPanel } from './ResearchPaperPanel.js';
export { ResearchNoteManager } from './ResearchNoteManager.js';
export { CloseHint, DEFAULT_CLOSE_HINT_CONFIG } from './CloseHint.js';

export {
  NoteState,
  DEFAULT_PULL_HANDLE_CONFIG,
  DEFAULT_NOTE_PANEL_CONFIG,
  DEFAULT_CLOSE_ZONE_CONFIG
} from './types.js';

export type {
  PullHandleConfig,
  PullPosition,
  NotePanelConfig,
  CloseZoneConfig
} from './types.js';

export type { CloseHintConfig } from './CloseHint.js';
