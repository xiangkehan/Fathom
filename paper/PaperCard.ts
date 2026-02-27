/**
 * PaperCard - 文献卡片组件
 * 
 * 显示文献缩略图、标题、进度状态
 * 支持黑白/彩色状态切换
 * 中国风设计：印章样式进度标记
 */

import type { Paper, PaperCardState } from './types.js';

/**
 * 卡片配置
 */
interface PaperCardConfig {
  /** 卡片宽度 */
  width: number;
  /** 卡片高度 */
  height: number;
  /** 缩略图高度 */
  thumbnailHeight: number;
  /** 圆角大小 */
  borderRadius: number;
}

/**
 * 卡片点击回调
 */
type OnCardClick = (paperId: string, chapterId: string) => void;

/**
 * 默认配置
 */
const DEFAULT_CONFIG: PaperCardConfig = {
  width: 280,
  height: 200,
  thumbnailHeight: 120,
  borderRadius: 8
};

/**
 * 文献卡片类
 */
export class PaperCard {
  private element: HTMLElement | null = null;
  private thumbnailElement: HTMLImageElement | null = null;
  private titleElement: HTMLElement | null = null;
  private progressElement: HTMLElement | null = null;
  private statusBadge: HTMLElement | null = null;
  
  private paper: Paper;
  private chapterId: string;
  private state: PaperCardState;
  private config: PaperCardConfig;
  private onClick: OnCardClick;

  /**
   * 构造函数
   */
  constructor(
    paper: Paper,
    chapterId: string,
    state: PaperCardState,
    onClick: OnCardClick,
    config: Partial<PaperCardConfig> = {}
  ) {
    this.paper = paper;
    this.chapterId = chapterId;
    this.state = state;
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.onClick = onClick;
    
    this.createElements();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 创建卡片容器
    this.element = document.createElement('div');
    this.element.className = 'paper-card';
    this.element.style.cssText = `
      width: ${this.config.width}px;
      background: linear-gradient(145deg, #faf8f5 0%, #f5f0e8 100%);
      border-radius: ${this.config.borderRadius}px;
      overflow: hidden;
      cursor: pointer;
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 
        0 2px 8px rgba(0, 0, 0, 0.08),
        0 1px 3px rgba(0, 0, 0, 0.05);
      border: 1px solid rgba(139, 90, 43, 0.1);
      position: relative;
    `;

    // 缩略图容器
    const thumbnailContainer = document.createElement('div');
    thumbnailContainer.style.cssText = `
      width: 100%;
      height: ${this.config.thumbnailHeight}px;
      overflow: hidden;
      position: relative;
      background: #e8e4dc;
    `;

    // 缩略图
    this.thumbnailElement = document.createElement('img');
    this.thumbnailElement.src = this.state.completed 
      ? this.paper.images.color 
      : this.paper.images.grayscale;
    this.thumbnailElement.style.cssText = `
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: filter 0.5s ease;
      filter: ${this.state.completed ? 'none' : 'grayscale(100%)'};
    `;
    thumbnailContainer.appendChild(this.thumbnailElement);

    // 状态徽章（印章样式）
    this.statusBadge = document.createElement('div');
    this.statusBadge.style.cssText = `
      position: absolute;
      top: 8px;
      right: 8px;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      font-weight: bold;
      transition: all 0.3s ease;
      ${this.state.completed 
        ? 'background: linear-gradient(145deg, #c41e3a, #a01830); color: #fff; box-shadow: 0 2px 8px rgba(196, 30, 58, 0.4);' 
        : 'background: rgba(255, 255, 255, 0.9); color: #8b5a2b; border: 2px solid #8b5a2b;'
      }
    `;
    this.statusBadge.textContent = this.state.completed ? '✓' : '○';
    thumbnailContainer.appendChild(this.statusBadge);

    // 信息区域
    const infoContainer = document.createElement('div');
    infoContainer.style.cssText = `
      padding: 12px 16px;
      background: transparent;
    `;

    // 标题
    this.titleElement = document.createElement('h4');
    this.titleElement.textContent = this.paper.title;
    this.titleElement.style.cssText = `
      margin: 0 0 8px 0;
      font-size: 15px;
      font-weight: 600;
      color: #4a3728;
      line-height: 1.4;
      font-family: 'Noto Serif SC', serif;
    `;
    infoContainer.appendChild(this.titleElement);

    // 进度条
    this.progressElement = document.createElement('div');
    this.progressElement.style.cssText = `
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: #8b7355;
    `;
    this.updateProgressDisplay();
    infoContainer.appendChild(this.progressElement);

    // 组装
    this.element.appendChild(thumbnailContainer);
    this.element.appendChild(infoContainer);

    // 绑定点击事件
    this.element.addEventListener('click', () => {
      this.onClick(this.paper.id, this.chapterId);
    });

    // 悬停效果
    this.element.addEventListener('mouseenter', () => {
      this.element!.style.transform = 'translateY(-4px)';
      this.element!.style.boxShadow = `
        0 8px 24px rgba(0, 0, 0, 0.12),
        0 4px 12px rgba(0, 0, 0, 0.08)
      `;
    });

    this.element.addEventListener('mouseleave', () => {
      this.element!.style.transform = 'translateY(0)';
      this.element!.style.boxShadow = `
        0 2px 8px rgba(0, 0, 0, 0.08),
        0 1px 3px rgba(0, 0, 0, 0.05)
      `;
    });
  }

  /**
   * 更新进度显示
   */
  private updateProgressDisplay(): void {
    const progress = this.state.progress;
    const completed = this.state.completedTasks;
    const total = this.state.totalTasks;
    
    // 进度条背景
    const progressBarBg = document.createElement('div');
    progressBarBg.style.cssText = `
      flex: 1;
      height: 4px;
      background: rgba(139, 90, 43, 0.15);
      border-radius: 2px;
      overflow: hidden;
    `;

    // 进度条填充
    const progressBarFill = document.createElement('div');
    progressBarFill.style.cssText = `
      width: ${progress * 100}%;
      height: 100%;
      background: ${this.state.completed 
        ? 'linear-gradient(90deg, #c41e3a, #d4385c)' 
        : 'linear-gradient(90deg, #8b5a2b, #a67c52)'
      };
      border-radius: 2px;
      transition: width 0.3s ease;
    `;
    progressBarBg.appendChild(progressBarFill);

    // 进度文字
    const progressText = document.createElement('span');
    progressText.textContent = `${completed}/${total}`;
    progressText.style.cssText = `
      min-width: 32px;
      text-align: right;
      font-variant-numeric: tabular-nums;
    `;

    this.progressElement!.innerHTML = '';
    this.progressElement!.appendChild(progressBarBg);
    this.progressElement!.appendChild(progressText);
  }

  /**
   * 更新卡片状态
   */
  updateState(newState: PaperCardState): void {
    this.state = newState;
    
    // 更新缩略图
    if (this.thumbnailElement) {
      this.thumbnailElement.src = newState.completed 
        ? this.paper.images.color 
        : this.paper.images.grayscale;
      this.thumbnailElement.style.filter = newState.completed 
        ? 'none' 
        : 'grayscale(100%)';
    }

    // 更新状态徽章
    if (this.statusBadge) {
      this.statusBadge.textContent = newState.completed ? '✓' : '○';
      this.statusBadge.style.background = newState.completed 
        ? 'linear-gradient(145deg, #c41e3a, #a01830)' 
        : 'rgba(255, 255, 255, 0.9)';
      this.statusBadge.style.color = newState.completed ? '#fff' : '#8b5a2b';
      this.statusBadge.style.border = newState.completed 
        ? 'none' 
        : '2px solid #8b5a2b';
      this.statusBadge.style.boxShadow = newState.completed 
        ? '0 2px 8px rgba(196, 30, 58, 0.4)' 
        : 'none';
    }

    // 更新进度
    this.updateProgressDisplay();
  }

  /**
   * 获取卡片元素
   */
  getElement(): HTMLElement {
    return this.element!;
  }

  /**
   * 获取文献ID
   */
  getPaperId(): string {
    return this.paper.id;
  }

  /**
   * 销毁卡片
   */
  destroy(): void {
    if (this.element && this.element.parentNode) {
      this.element.parentNode.removeChild(this.element);
    }
    this.element = null;
    this.thumbnailElement = null;
    this.titleElement = null;
    this.progressElement = null;
    this.statusBadge = null;
  }
}
