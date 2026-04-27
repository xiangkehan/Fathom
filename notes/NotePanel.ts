/**
 * NotePanel - 研究笔记面板组件（重构版）
 * 
 * 左右分栏结构：
 * - 左侧：标签区（书签式标签页）
 * - 右侧：内容区（动态内容切换）
 * 
 * 支持内容切换动画：旧内容左滑出，新内容右滑入
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import type { NotePanelConfig } from './types.js';
import { DEFAULT_NOTE_PANEL_CONFIG } from './types.js';
import { PaperTabs } from './components/tabs/PaperTabs.js';
import { Z_LAYER_PANEL_NOTE } from '../src/config/zIndex.js';

export interface NotePanelOptions {
  config?: Partial<NotePanelConfig>;
  onTabChange?: (tabId: string, isHome: boolean) => void;
  eventBus?: Emitter<Events>;
}

export class NotePanel {
  private container: HTMLElement | null = null;
  private panelElement: HTMLElement | null = null;
  private tabsArea: HTMLElement | null = null;
  private contentArea: HTMLElement | null = null;
  private paperTabs: PaperTabs | null = null;
  
  private config: NotePanelConfig;
  private onTabChange?: (tabId: string, isHome: boolean) => void;
  private eventBus?: Emitter<Events>;
  private isVisible = false;
  private isAnimating = false;

  constructor(options: NotePanelOptions = {}) {
    this.config = { ...DEFAULT_NOTE_PANEL_CONFIG, ...options.config };
    this.onTabChange = options.onTabChange;
    this.eventBus = options.eventBus;
    this.createElements();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 创建容器（全屏定位）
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

    // 创建面板 - 水平flex布局：左侧标签区 + 右侧主内容区
    this.panelElement = document.createElement('div');
    this.panelElement.className = 'note-panel';
    this.panelElement.style.cssText = `
      position: absolute;
      top: 20px;
      right: -${this.config.width}vw;
      width: ${this.config.width}vw;
      height: calc(100% - 40px);
      pointer-events: auto;
      overflow: visible;
      display: flex;
      transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), 
                  opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    `;

    // 创建标签区 - 定位锚点（宽度设为0使标签紧贴主内容区）
    this.tabsArea = document.createElement('div');
    this.tabsArea.className = 'note-panel-tabs';
    this.tabsArea.style.cssText = `
      position: relative;
      width: 0px;
      min-width: 0px;
      height: 100%;
      pointer-events: none;
      z-index: ${Z_LAYER_PANEL_NOTE - 1};
    `;

    // 创建主内容区容器（带圆角和裁剪）
    const mainContent = document.createElement('div');
    mainContent.className = 'note-panel-main';
    mainContent.style.cssText = `
      flex: 1;
      display: flex;
      flex-direction: column;
      height: 100%;
      background: linear-gradient(180deg, #ffffff 0%, #fafbfc 100%);
      border-radius: ${this.config.borderRadius}px;
      box-shadow: 
        -8px 0 32px rgba(0,0,0,0.12),
        -4px 0 16px rgba(0,0,0,0.08),
        0 4px 12px rgba(0,0,0,0.04);
      overflow: hidden;
      position: relative;
      z-index: ${Z_LAYER_PANEL_NOTE};
    `;

    // 创建头部（作为正常文档流元素）
    const header = document.createElement('div');
    header.className = 'note-panel-header';
    header.style.cssText = `
      padding: 16px 20px;
      border-bottom: 1px solid rgba(0,0,0,0.06);
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
      flex-shrink: 0;
    `;

    // 标题
    const title = document.createElement('h3');
    title.textContent = '研究笔记';
    title.style.cssText = `
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 8px;
    `;

    // 添加书籍图标
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('width', '18');
    icon.setAttribute('height', '18');
    icon.style.cssText = 'fill: #2563eb;';
    icon.innerHTML = `
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
    `;
    title.insertBefore(icon, title.firstChild);
    header.appendChild(title);

    // 创建内容区
    this.contentArea = document.createElement('div');
    this.contentArea.className = 'note-panel-content';
    this.contentArea.style.cssText = `
      flex: 1;
      padding: 20px;
      overflow-y: auto;
      overflow-x: hidden;
      color: #334155;
      line-height: 1.6;
      position: relative;
    `;

    // 初始化标签系统
    this.paperTabs = new PaperTabs({
      container: this.tabsArea,
      onTabChange: (tabId, isHome) => {
        this.onTabChange?.(tabId, isHome);
      },
      eventBus: this.eventBus
    });

    // 默认初始化首页标签
    this.paperTabs.initializeHomeTab();

    // 注入CSS变量控制书签层级（使其低于主内容区）
    this.panelElement.style.setProperty('--z-paper-tabs', `${Z_LAYER_PANEL_NOTE - 2}`);

    // 组装
    mainContent.appendChild(header);
    mainContent.appendChild(this.contentArea);
    this.panelElement.appendChild(this.tabsArea);
    this.panelElement.appendChild(mainContent);
    this.container.appendChild(this.panelElement);

    // 添加到DOM
    document.body.appendChild(this.container);
  }

  /**
   * 获取标签系统实例
   */
  getPaperTabs(): PaperTabs | null {
    return this.paperTabs;
  }

  /**
   * 获取内容区域元素
   */
  getContentArea(): HTMLElement | null {
    return this.contentArea;
  }

  /**
   * 切换内容（带动画）
   * @param newContent 新内容元素
   */
  switchContent(newContent: HTMLElement): void {
    if (!this.contentArea || this.isAnimating) return;

    this.isAnimating = true;
    const oldContent = this.contentArea.firstElementChild as HTMLElement;

    // 准备新内容
    newContent.style.cssText += `
      position: absolute;
      top: 60px;
      left: 20px;
      right: 20px;
      bottom: 20px;
      opacity: 0;
      transform: translateX(50px);
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    `;

    if (oldContent) {
      // 旧内容左滑出
      oldContent.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
      oldContent.style.opacity = '0';
      oldContent.style.transform = 'translateX(-50px)';

      // 动画结束后移除旧内容
      setTimeout(() => {
        oldContent.remove();
        
        // 添加新内容
        this.contentArea?.appendChild(newContent);
        
        // 强制重绘
        newContent.offsetHeight;
        
        // 新内容滑入
        requestAnimationFrame(() => {
          newContent.style.opacity = '1';
          newContent.style.transform = 'translateX(0)';
          
          setTimeout(() => {
            newContent.style.position = 'static';
            newContent.style.top = 'auto';
            newContent.style.left = 'auto';
            newContent.style.right = 'auto';
            newContent.style.bottom = 'auto';
            this.isAnimating = false;
          }, 300);
        });
      }, 300);
    } else {
      // 直接添加新内容
      this.contentArea.appendChild(newContent);
      
      // 强制重绘
      newContent.offsetHeight;
      
      // 新内容滑入
      requestAnimationFrame(() => {
        newContent.style.opacity = '1';
        newContent.style.transform = 'translateX(0)';
        
        setTimeout(() => {
          newContent.style.position = 'static';
          newContent.style.top = 'auto';
          newContent.style.left = 'auto';
          newContent.style.right = 'auto';
          newContent.style.bottom = 'auto';
          this.isAnimating = false;
        }, 300);
      });
    }
  }

  /**
   * 清空内容区域
   */
  clearContent(): void {
    if (!this.contentArea) return;
    this.contentArea.innerHTML = '';
  }

  /**
   * 根据拖拽进度更新面板显示
   * @param progress 拖拽进度 (0-1)
   */
  updateByProgress(progress: number): void {
    if (!this.panelElement) return;

    const clampedProgress = Math.max(0, Math.min(1, progress));
    
    const translateX = -clampedProgress * this.config.width;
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
   * 打开动画 - 从右侧滑入，带弹性效果
   * @param duration 动画时长(ms)，默认300ms
   * @returns Promise 动画完成时resolve
   */
  animateOpen(duration: number = 300): Promise<void> {
    return new Promise((resolve) => {
      if (!this.container || !this.panelElement) {
        resolve();
        return;
      }

      // 确保容器可见但面板在屏幕外（CSS初始位置 right: -width）
      this.container.style.display = 'block';
      this.panelElement.style.opacity = '0';
      // CSS位置是 right: -width，此时 transform: translateX(0) 表示完全在右侧外
      this.panelElement.style.transform = 'translateX(0)';
      
      this.isVisible = true;

      // 使用更灵动的曲线：ease-out-expo，快速启动后平滑减速
      this.panelElement.style.transition = `all ${duration}ms cubic-bezier(0.16, 1, 0.3, 1)`;

      // 触发重绘后开始动画
      requestAnimationFrame(() => {
        if (this.panelElement) {
          this.panelElement.style.opacity = '1';
          // 向左移动 width，使面板完全进入屏幕
          this.panelElement.style.transform = `translateX(-${this.config.width}vw)`;
        }
      });

      // 动画结束后清理
      setTimeout(() => {
        if (this.panelElement) {
          // 保留基础transform用于后续updateByProgress
          this.panelElement.style.transition = 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
        }
        resolve();
      }, duration);
    });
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
   * 关闭动画 - 向右侧滑出并淡出
   * @param duration 动画时长(ms)，默认300ms
   * @returns Promise 动画完成时resolve
   */
  animateClose(duration: number = 300): Promise<void> {
    return new Promise((resolve) => {
      if (!this.container || !this.panelElement || !this.isVisible) {
        resolve();
        return;
      }

      // 使用ease-in曲线：平滑加速退出
      this.panelElement.style.transition = `all ${duration}ms cubic-bezier(0.4, 0, 1, 1)`;

      // 触发重绘后开始动画
      requestAnimationFrame(() => {
        if (this.panelElement) {
          // 向右滑出并淡出
          this.panelElement.style.opacity = '0';
          this.panelElement.style.transform = `translateX(${this.config.width}vw)`;
        }
      });

      // 动画结束后隐藏
      setTimeout(() => {
        if (this.container) {
          this.container.style.display = 'none';
        }
        if (this.panelElement) {
          // 重置样式以便下次使用
          this.panelElement.style.transition = 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
        }
        this.isVisible = false;
        resolve();
      }, duration);
    });
  }

  /**
   * 是否可见
   */
  isShowing(): boolean {
    return this.isVisible;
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
    this.paperTabs?.destroy();
    this.paperTabs = null;
    
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.panelElement = null;
    this.tabsArea = null;
    this.contentArea = null;
  }
}

export default NotePanel;
