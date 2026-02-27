/**
 * NotePanel - 研究笔记面板组件
 * 
 * 显示在屏幕右侧1/3区域
 * 卡片式设计，带阴影和圆角
 * 根据拖拽进度从右侧滑入
 * z-index 15（高于UI层z-index 10）
 */

import type { NotePanelConfig } from './types.js';
import { DEFAULT_NOTE_PANEL_CONFIG } from './types.js';
import type { PaperPanel } from '../paper/PaperPanel.js';

export class NotePanel {
  private container: HTMLElement | null = null;
  private panelElement: HTMLElement | null = null;
  private contentElement: HTMLElement | null = null;
  
  private config: NotePanelConfig;
  private isVisible = false;
  
  // 文献面板引用
  private paperPanel: PaperPanel | null = null;

  constructor(config: Partial<NotePanelConfig> = {}) {
    this.config = { ...DEFAULT_NOTE_PANEL_CONFIG, ...config };
    this.createElements();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 创建容器（全屏定位，用于遮罩和定位）
    this.container = document.createElement('div');
    this.container.className = 'note-panel-container';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: ${this.config.zIndex};
      display: none;
    `;

    // 创建面板
    this.panelElement = document.createElement('div');
    this.panelElement.className = 'note-panel';
    this.panelElement.style.cssText = `
      position: absolute;
      top: 20px;
      right: -${this.config.width}vw;
      width: ${this.config.width}vw;
      height: calc(100% - 40px);
      background: linear-gradient(180deg, #ffffff 0%, #fafbfc 100%);
      border-radius: ${this.config.borderRadius}px;
      box-shadow: 
        -8px 0 32px rgba(0,0,0,0.12),
        -4px 0 16px rgba(0,0,0,0.08),
        0 4px 12px rgba(0,0,0,0.04);
      pointer-events: auto;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), 
                  opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    `;

    // 创建头部
    const header = document.createElement('div');
    header.className = 'note-panel-header';
    header.style.cssText = `
      padding: 20px 24px;
      border-bottom: 1px solid rgba(0,0,0,0.06);
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
    `;

    // 标题
    const title = document.createElement('h3');
    title.textContent = '研究笔记';
    title.style.cssText = `
      margin: 0;
      font-size: 18px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 8px;
    `;

    // 添加书籍图标
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('width', '20');
    icon.setAttribute('height', '20');
    icon.style.cssText = 'fill: #2563eb;';
    icon.innerHTML = `
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
    `;
    title.insertBefore(icon, title.firstChild);

    header.appendChild(title);

    // 创建内容区域
    this.contentElement = document.createElement('div');
    this.contentElement.className = 'note-panel-content';
    this.contentElement.style.cssText = `
      flex: 1;
      padding: 24px;
      overflow-y: auto;
      color: #334155;
      line-height: 1.6;
    `;

    // 内容区域将由PaperPanel填充
    // 这里先留空，等待setPaperPanel调用

    // 组装
    this.panelElement.appendChild(header);
    this.panelElement.appendChild(this.contentElement);
    this.container.appendChild(this.panelElement);

    // 添加到DOM
    document.body.appendChild(this.container);
  }

  /**
   * 根据拖拽进度更新面板显示
   * @param progress 拖拽进度 (0-1)
   */
  updateByProgress(progress: number): void {
    if (!this.panelElement) return;

    const clampedProgress = Math.max(0, Math.min(1, progress));
    
    // 从右侧滑入：transform translateX
    // progress 0 -> translateX(0) (隐藏在右侧)
    // progress 1 -> translateX(-100%) (完全显示)
    const translateX = -clampedProgress * this.config.width;
    
    // 同时调整透明度
    const opacity = 0.3 + clampedProgress * 0.7;

    this.panelElement.style.transform = `translateX(${translateX}vw)`;
    this.panelElement.style.opacity = `${opacity}`;
  }

  /**
   * 显示面板
   */
  show(): void {
    if (this.container) {
      this.container.style.display = 'block';
    }
    this.isVisible = true;
    this.updateByProgress(0);
  }

  /**
   * 完全打开面板
   */
  open(): void {
    if (this.container) {
      this.container.style.display = 'block';
    }
    this.isVisible = true;
    this.updateByProgress(1);
  }

  /**
   * 隐藏面板
   */
  hide(): void {
    if (this.container) {
      this.container.style.display = 'none';
    }
    this.isVisible = false;
  }

  /**
   * 是否可见
   */
  isShowing(): boolean {
    return this.isVisible;
  }

  /**
   * 设置文献面板
   */
  setPaperPanel(paperPanel: PaperPanel): void {
    this.paperPanel = paperPanel;
    
    // 将PaperPanel添加到内容区域
    if (this.contentElement) {
      this.contentElement.innerHTML = '';
      this.contentElement.appendChild(paperPanel.getElement());
    }
  }

  /**
   * 获取内容元素（用于外部添加内容）
   */
  getContentElement(): HTMLElement | null {
    return this.contentElement;
  }

  /**
   * 获取面板元素
   */
  getPanelElement(): HTMLElement | null {
    return this.panelElement;
  }

  /**
   * 销毁组件
   */
  destroy(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.panelElement = null;
    this.contentElement = null;
    this.paperPanel = null;
  }
}
