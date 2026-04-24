/**
 * 文献选择器组件
 * 单列大图布局，支持进度显示和完成标记
 * 支持手势捏合点击
 */

import type { ResearchPaper } from '../../../paper/types.js';
import type { Emitter } from 'mitt';
import type { Events } from '../../../src/core/EventBus.js';
import { ExperienceManager } from '../../../src/progression/ExperienceManager.js';
import { getLevelConfig } from '../../../src/progression/LevelCalculator.js';

export interface PaperSelectorOptions {
  container: HTMLElement;
  papers: ResearchPaper[];
  onSelect?: (paperId: string) => void;
  getPaperProgress?: (paperId: string) => number;
  eventBus?: Emitter<Events>;
}

interface PaperCardData {
  paper: ResearchPaper;
  progress: number;
}

export class PaperSelector {
  private container: HTMLElement;
  private papers: ResearchPaper[];
  private onSelect?: (paperId: string) => void;
  private getPaperProgress?: (paperId: string) => number;
  private eventBus?: Emitter<Events>;
  private root: HTMLElement;
  private grid: HTMLElement;
  private cards = new Map<string, HTMLElement>();
  
  // 手势追踪
  private pinchHandMap: Map<number, string> = new Map(); // handIndex -> paperId
  
  // 热区扩展（像素）
  private readonly HOTZONE_PADDING = 20;

  // 双指滚动状态
  private isTwoFingerScrolling: boolean = false;
  private lastScrollY: number = 0;
  private scrollVelocity: number = 0;
  private inertiaAnimationId: number | null = null;
  private readonly SCROLL_ACCELERATION = 3; // 加速比例 1:3
  private readonly INERTIA_DECAY = 0.9; // 惯性衰减系数
  private readonly MIN_VELOCITY = 1; // 最小速度阈值

  constructor(options: PaperSelectorOptions) {
    this.container = options.container;
    this.papers = [...options.papers];
    this.onSelect = options.onSelect;
    this.getPaperProgress = options.getPaperProgress;
    this.eventBus = options.eventBus;
    
    this.root = document.createElement('div');
    this.root.className = 'paper-selector';

    this.grid = document.createElement('div');
    this.grid.className = 'paper-grid';

    this.root.appendChild(this.grid);
    this.container.appendChild(this.root);

    // 添加滚动条高亮样式
    const scrollbarStyle = document.createElement('style');
    scrollbarStyle.textContent = `
      .paper-selector.scrollbar-highlight {
        scrollbar-width: 12px !important;
        scrollbar-color: #fbbf24 transparent !important;
      }

      .paper-selector.scrollbar-highlight::-webkit-scrollbar {
        width: 12px;
      }

      .paper-selector.scrollbar-highlight::-webkit-scrollbar-thumb {
        background: #fbbf24;
        border-radius: 6px;
      }
    `;
    document.head.appendChild(scrollbarStyle);

    this.renderCards();
    
    // 如果有eventBus，订阅手势事件
    if (this.eventBus) {
      this.setupGestureListeners();
    }
  }
  
  /**
   * 开始双指滚动
   */
  startTwoFingerScroll(centerY: number): void {
    if (!this.root) return;
    this.isTwoFingerScrolling = true;
    this.lastScrollY = centerY;
    this.scrollVelocity = 0;
    if (this.inertiaAnimationId !== null) {
      cancelAnimationFrame(this.inertiaAnimationId);
      this.inertiaAnimationId = null;
    }
    this.highlightScrollbar(true);
  }

  /**
   * 更新双指滚动
   */
  updateTwoFingerScroll(centerY: number): void {
    if (!this.root || !this.isTwoFingerScrolling) return;
    const deltaY = centerY - this.lastScrollY;
    const scrollDelta = -deltaY * this.SCROLL_ACCELERATION;
    this.root.scrollTop += scrollDelta;
    this.scrollVelocity = scrollDelta;
    this.lastScrollY = centerY;
  }

  /**
   * 结束双指滚动
   */
  endTwoFingerScroll(finalVelocity?: number): void {
    if (!this.root || !this.isTwoFingerScrolling) return;
    this.isTwoFingerScrolling = false;
    if (finalVelocity !== undefined) {
      this.scrollVelocity = finalVelocity;
    }
    if (Math.abs(this.scrollVelocity) > this.MIN_VELOCITY) {
      this.startInertiaScroll();
    } else {
      this.highlightScrollbar(false);
    }
  }

  /**
   * 开始惯性滚动
   */
  private startInertiaScroll(): void {
    const animate = () => {
      if (!this.root) return;
      this.scrollVelocity *= this.INERTIA_DECAY;
      if (Math.abs(this.scrollVelocity) < this.MIN_VELOCITY) {
        this.scrollVelocity = 0;
        this.inertiaAnimationId = null;
        this.highlightScrollbar(false);
        return;
      }
      this.root.scrollTop += this.scrollVelocity;
      this.inertiaAnimationId = requestAnimationFrame(animate);
    };
    this.inertiaAnimationId = requestAnimationFrame(animate);
  }

  /**
   * 高亮/恢复滚动条
   */
  private highlightScrollbar(highlight: boolean): void {
    if (!this.root) return;
    if (highlight) {
      this.root.classList.add('scrollbar-highlight');
    } else {
      this.root.classList.remove('scrollbar-highlight');
    }
  }

  /**
   * 设置手势监听
   */
  private setupGestureListeners(): void {
    // 捏合开始
    this.eventBus!.on('gesture:pinch:start', (data: any) => {
      this.onPinchStart(data);
    });
    
    // 捏合持续（用于悬停效果）
    this.eventBus!.on('gesture:pinch', (data: any) => {
      this.onPinchMove(data);
    });
    
    // 捏合结束
    this.eventBus!.on('gesture:pinch:end', (data: any) => {
      this.onPinchEnd(data);
    });
  }
  
  /**
   * 处理捏合手势开始
   */
  private onPinchStart(data: any): void {
    const hands = data.hands || [];
    
    for (const gesture of hands) {
      const pinch = gesture.pinch;
      if (!pinch) continue;
      
      // 转换为屏幕坐标
      const position = {
        x: pinch.center.x * window.innerWidth,
        y: pinch.center.y * window.innerHeight
      };
      
      // 检测碰撞
      const hitCard = this.detectCollision(position);
      if (hitCard) {
        this.pinchHandMap.set(gesture.handIndex, hitCard);
        this.setCardHover(hitCard, true);
        this.eventBus?.emit('paper:card:hover', { paperId: hitCard });
      }
    }
  }
  
  /**
   * 处理捏合手势移动
   */
  private onPinchMove(data: any): void {
    const gestures = data.gestures || [];
    
    for (const gesture of gestures) {
      const pinch = gesture.pinch;
      if (!pinch) continue;
      
      // 转换为屏幕坐标
      const position = {
        x: pinch.center.x * window.innerWidth,
        y: pinch.center.y * window.innerHeight
      };
      
      const currentPaperId = this.pinchHandMap.get(gesture.handIndex);
      const hitCard = this.detectCollision(position);
      
      if (hitCard) {
        if (currentPaperId !== hitCard) {
          // 离开之前的卡片
          if (currentPaperId) {
            this.setCardHover(currentPaperId, false);
            this.eventBus?.emit('paper:card:hover:end', { paperId: currentPaperId });
          }

          // 进入新卡片
          this.pinchHandMap.set(gesture.handIndex, hitCard);
          this.setCardHover(hitCard, true);
          this.eventBus?.emit('paper:card:hover', { paperId: hitCard });
        }
      } else if (currentPaperId) {
        // 离开卡片区域
        this.setCardHover(currentPaperId, false);
        this.eventBus?.emit('paper:card:hover:end', { paperId: currentPaperId });
        this.pinchHandMap.delete(gesture.handIndex);
      }
    }
  }
  
  /**
   * 处理捏合手势结束
   */
  private onPinchEnd(data: any): void {
    const hands = data.hands || [];
    
    for (const gesture of hands) {
      const paperId = this.pinchHandMap.get(gesture.handIndex);
      
      if (paperId) {
        // 移除悬停效果
        this.setCardHover(paperId, false);
        this.eventBus?.emit('paper:card:hover:end', { paperId });

        // 触发选择
        this.onSelect?.(paperId);

        this.pinchHandMap.delete(gesture.handIndex);
      }
    }
  }
  
  /**
   * 检测捏合位置是否命中卡片
   */
  private detectCollision(position: { x: number; y: number }): string | null {
    for (const [paperId, card] of this.cards) {
      const rect = card.getBoundingClientRect();
      
      // 扩展热区
      const expandedRect = {
        left: rect.left - this.HOTZONE_PADDING,
        right: rect.right + this.HOTZONE_PADDING,
        top: rect.top - this.HOTZONE_PADDING,
        bottom: rect.bottom + this.HOTZONE_PADDING
      };
      
      if (
        position.x >= expandedRect.left &&
        position.x <= expandedRect.right &&
        position.y >= expandedRect.top &&
        position.y <= expandedRect.bottom
      ) {
        return paperId;
      }
    }
    
    return null;
  }
  
  /**
   * 设置卡片悬停状态
   */
  private setCardHover(paperId: string, isHover: boolean): void {
    const card = this.cards.get(paperId);
    if (card) {
      if (isHover) {
        card.classList.add('pinch-hover');
      } else {
        card.classList.remove('pinch-hover');
      }
    }
  }

  private renderCards(): void {
    this.cards.clear();
    
    this.papers.forEach(paper => {
      const progress = this.getPaperProgress?.(paper.id) ?? 0;
      const card = this.createCard({ paper, progress });
      this.grid.appendChild(card);
      this.cards.set(paper.id, card);
    });
  }

  private createCard(data: PaperCardData): HTMLElement {
    const { paper, progress } = data;
    const isCompleted = progress >= 100;
    
    // 检查文献是否已解锁
    const experienceManager = ExperienceManager.getInstance();
    const requiredLevel = paper.requiredLevel ?? 1;
    const isLocked = !experienceManager.canAccessPaper(requiredLevel);

    const card = document.createElement('div');
    card.className = `paper-card${isCompleted ? ' is-completed' : ''}${isLocked ? ' is-locked' : ''}`;
    card.dataset.paperId = paper.id;
    card.dataset.locked = String(isLocked);

    // 封面
    const cover = document.createElement('div');
    cover.className = 'paper-cover';
    
    const img = document.createElement('img');
    img.className = 'paper-image';
    img.src = isCompleted ? paper.coverColor : paper.coverGrayscale;
    img.alt = paper.title;
    img.loading = 'lazy';
    cover.appendChild(img);

    if (isCompleted) {
      const badge = document.createElement('div');
      badge.className = 'paper-badge';
      badge.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      `;
      cover.appendChild(badge);
    }
    
    // 锁定遮罩
    if (isLocked) {
      const lockOverlay = document.createElement('div');
      lockOverlay.className = 'paper-lock-overlay';
      
      const levelConfig = getLevelConfig(requiredLevel);
      lockOverlay.innerHTML = `
        <div class="paper-lock-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
        </div>
        <div class="paper-lock-text">需达到「${levelConfig.name}」等级</div>
      `;
      cover.appendChild(lockOverlay);
    }

    // 标题
    const title = document.createElement('div');
    title.className = 'paper-title';
    
    const h3 = document.createElement('h3');
    h3.textContent = paper.title;
    title.appendChild(h3);
    
    // 锁定状态下的标题样式
    if (isLocked) {
      h3.style.opacity = '0.6';
    }

    card.appendChild(cover);
    card.appendChild(title);
    
    // 点击事件（锁定状态不触发选择）
    card.addEventListener('click', () => {
      if (!isLocked) {
        this.onSelect?.(paper.id);
      }
    });
    
    card.addEventListener('mouseenter', () => {
      this.eventBus?.emit('paper:card:hover', { paperId: paper.id });
    });
    card.addEventListener('mouseleave', () => {
      this.eventBus?.emit('paper:card:hover:end', { paperId: paper.id });
    });

    return card;
  }

  updatePaperProgress(paperId: string, progress: number): void {
    const card = this.cards.get(paperId);
    if (!card) return;

    const isCompleted = progress >= 100;
    const paper = this.papers.find(p => p.id === paperId);
    if (!paper) return;

    const img = card.querySelector('.paper-image') as HTMLImageElement;
    if (img) {
      img.src = isCompleted ? paper.coverColor : paper.coverGrayscale;
    }

    card.classList.toggle('is-completed', isCompleted);

    const cover = card.querySelector('.paper-cover');
    const existingBadge = cover?.querySelector('.paper-badge');
    
    if (isCompleted && !existingBadge) {
      const badge = document.createElement('div');
      badge.className = 'paper-badge';
      badge.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      `;
      cover?.appendChild(badge);
    } else if (!isCompleted && existingBadge) {
      existingBadge.remove();
    }
  }

  updatePapers(papers: ResearchPaper[]): void {
    this.papers = [...papers];
    this.grid.innerHTML = '';
    this.cards.clear();
    this.renderCards();
  }

  show(): void {
    this.root.style.display = 'block';
  }

  hide(): void {
    this.root.style.display = 'none';
  }

  isVisible(): boolean {
    return this.root.style.display !== 'none';
  }

  getElement(): HTMLElement {
    return this.root;
  }

  /**
   * 销毁组件
   */
  destroy(): void {
    if (this.inertiaAnimationId !== null) {
      cancelAnimationFrame(this.inertiaAnimationId);
      this.inertiaAnimationId = null;
    }
    this.cards.clear();
    this.pinchHandMap.clear();
    this.root.remove();
  }
}

export default PaperSelector;