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
  CloseZoneConfig,
  TabData,
  PaperProgress
} from './types.js';

export type { CloseHintConfig } from './CloseHint.js';

// 导出标签页系统
export { TabButton } from './components/tabs/index.js';
export type { TabButtonOptions } from './components/tabs/index.js';
export { PaperTabs } from './components/tabs/index.js';
export type { PaperTabsOptions } from './components/tabs/index.js';

// 导出文献选择器
export { PaperSelector } from './components/paper/index.js';
export type { PaperSelectorOptions } from './components/paper/index.js';
