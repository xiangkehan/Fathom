/**
 * 文献选择器组件
 * 单列大图布局，支持进度显示和完成标记
 * 支持手势捏合点击
 */

import type { PaperMeta, GroupingConfig, SortingConfig } from '../../../paper/types.js';
import type { Emitter } from 'mitt';
import type { Events } from '../../../src/core/EventBus.js';
import { ExperienceManager } from '../../../src/progression/ExperienceManager.js';
import { getLevelConfig } from '../../../src/progression/LevelCalculator.js';

export interface PaperSelectorOptions {
  container: HTMLElement;
  papers: PaperMeta[];
  onSelect?: (paperId: string) => void;
  getPaperProgress?: (paperId: string) => number;
  eventBus?: Emitter<Events>;
  grouping?: GroupingConfig;
  sorting?: SortingConfig;
}

interface PaperCardData {
  paper: PaperMeta;
  progress: number;
}

export class PaperSelector {
  private container: HTMLElement;
  private papers: PaperMeta[];
  private onSelect?: (paperId: string) => void;
  private getPaperProgress?: (paperId: string) => number;
  private eventBus?: Emitter<Events>;
  private root: HTMLElement;
  private grid: HTMLElement;
  private cards = new Map<string, HTMLElement>();
  
  // 分组和排序配置
  private groupingConfig: GroupingConfig | null = null;
  private sortingConfig: SortingConfig | null = null;
  
  // 折叠状态：level -> boolean
  private collapsedGroups = new Map<number, boolean>();
  
  // 分组标题栏引用：level -> HTMLElement
  private groupHeaders = new Map<number, HTMLElement>();
  
  // 手势追踪：handIndex -> { type: 'card' | 'header', id: string }
  private pinchHandMap: Map<number, { type: 'card' | 'header'; id: string }> = new Map();
  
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
    this.groupingConfig = options.grouping ?? null;
    this.sortingConfig = options.sorting ?? null;
    
    this.root = document.createElement('div');
    this.root.className = 'paper-selector';

    this.grid = document.createElement('div');
    this.grid.className = 'paper-grid';

    this.root.appendChild(this.grid);
    this.container.appendChild(this.root);

    // 添加样式（含折叠分组）
    this.injectStyles();

    this.renderCards();

    // 如果有eventBus，订阅手势事件和调试事件
    if (this.eventBus) {
      this.setupGestureListeners();
      this.setupDebugListeners();
    }
  }
  
  /**
   * 注入组件样式
   */
  private injectStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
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
      
      /* 分组标题栏 */
      .paper-group-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px;
        margin: 16px 0 8px;
        background: linear-gradient(135deg, rgba(74, 92, 102, 0.9) 0%, rgba(61, 79, 89, 0.9) 100%);
        border-radius: 8px;
        cursor: pointer;
        user-select: none;
        transition: all 0.3s ease;
        border-left: 4px solid transparent;
      }
      
      .paper-group-header:hover,
      .paper-group-header.pinch-hover {
        background: linear-gradient(135deg, rgba(74, 92, 102, 1) 0%, rgba(61, 79, 89, 1) 100%);
        transform: translateX(4px);
        border-left-color: #fbbf24;
        box-shadow: 0 0 16px rgba(251, 191, 36, 0.3);
      }
      
      .paper-group-header.collapsed {
        opacity: 0.7;
      }
      
      .paper-group-header.locked {
        border-left-color: #ef4444;
      }
      
      .paper-group-info {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      
      .paper-group-icon {
        font-size: 20px;
      }
      
      .paper-group-name {
        font-size: 16px;
        font-weight: 600;
        color: #f8f5f0;
      }
      
      .paper-group-count {
        font-size: 13px;
        color: rgba(248, 245, 240, 0.6);
        background: rgba(0, 0, 0, 0.2);
        padding: 2px 8px;
        border-radius: 12px;
      }
      
      .paper-group-lock {
        font-size: 14px;
        color: #ef4444;
      }
      
      .paper-group-toggle {
        font-size: 12px;
        color: rgba(248, 245, 240, 0.6);
        transition: transform 0.3s ease;
      }
      
      .paper-group-toggle.collapsed {
        transform: rotate(-90deg);
      }
      
      .paper-group-cards {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
        gap: 16px;
        transition: all 0.3s ease;
        overflow: hidden;
      }
      
      .paper-group-cards.collapsed {
        display: none;
      }
      
      /* 锁定组整体半透明 */
      .paper-group.locked .paper-group-header {
        background: linear-gradient(135deg, rgba(74, 92, 102, 0.6) 0%, rgba(61, 79, 89, 0.6) 100%);
      }
      
      .paper-group.locked .paper-card {
        opacity: 0.5;
        filter: grayscale(0.7);
      }
    `;
    document.head.appendChild(style);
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
   * 设置调试监听
   * 当调试解锁模式切换或玩家等级提升时重新渲染卡片
   */
  private setupDebugListeners(): void {
    this.eventBus!.on('progression:debug:unlock:changed', () => {
      this.renderCards();
    });

    // 玩家等级提升时自动重新渲染，无需刷新页面
    this.eventBus!.on('progression:level:up', () => {
      this.renderCards();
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
      
      // 先检测是否命中标题栏
      const hitHeader = this.detectHeaderCollision(position);
      if (hitHeader !== null) {
        this.pinchHandMap.set(gesture.handIndex, { type: 'header', id: String(hitHeader) });
        this.setHeaderHover(hitHeader, true);
        continue;
      }
      
      // 再检测是否命中卡片
      const hitCard = this.detectCardCollision(position);
      if (hitCard) {
        this.pinchHandMap.set(gesture.handIndex, { type: 'card', id: hitCard });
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
      
      const currentTarget = this.pinchHandMap.get(gesture.handIndex);
      
      // 检测标题栏碰撞
      const hitHeader = this.detectHeaderCollision(position);
      if (hitHeader !== null) {
        if (!currentTarget || currentTarget.type !== 'header' || currentTarget.id !== String(hitHeader)) {
          // 离开之前的目标
          if (currentTarget) {
            this.clearPinchHover(currentTarget);
          }
          
          // 进入新标题栏
          this.pinchHandMap.set(gesture.handIndex, { type: 'header', id: String(hitHeader) });
          this.setHeaderHover(hitHeader, true);
        }
        continue;
      }
      
      // 检测卡片碰撞
      const hitCard = this.detectCardCollision(position);
      if (hitCard) {
        if (!currentTarget || currentTarget.type !== 'card' || currentTarget.id !== hitCard) {
          // 离开之前的目标
          if (currentTarget) {
            this.clearPinchHover(currentTarget);
          }
          
          // 进入新卡片
          this.pinchHandMap.set(gesture.handIndex, { type: 'card', id: hitCard });
          this.setCardHover(hitCard, true);
          this.eventBus?.emit('paper:card:hover', { paperId: hitCard });
        }
        continue;
      }
      
      // 离开所有区域
      if (currentTarget) {
        this.clearPinchHover(currentTarget);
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
      const target = this.pinchHandMap.get(gesture.handIndex);
      
      if (target) {
        // 移除悬停效果
        this.clearPinchHover(target);
        
        if (target.type === 'header') {
          // 触发分组折叠/展开
          const level = parseInt(target.id, 10);
          this.toggleGroup(level);
        } else if (target.type === 'card') {
          // 触发卡片选择
          this.eventBus?.emit('paper:card:hover:end', { paperId: target.id });
          this.onSelect?.(target.id);
        }
        
        this.pinchHandMap.delete(gesture.handIndex);
      }
    }
  }
  
  /**
   * 清除捏合悬停效果
   */
  private clearPinchHover(target: { type: 'card' | 'header'; id: string }): void {
    if (target.type === 'card') {
      this.setCardHover(target.id, false);
      this.eventBus?.emit('paper:card:hover:end', { paperId: target.id });
    } else if (target.type === 'header') {
      const level = parseInt(target.id, 10);
      this.setHeaderHover(level, false);
    }
  }
  
  /**
   * 检测捏合位置是否命中卡片
   */
  private detectCardCollision(position: { x: number; y: number }): string | null {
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
   * 检测捏合位置是否命中分组标题栏
   */
  private detectHeaderCollision(position: { x: number; y: number }): number | null {
    for (const [level, header] of this.groupHeaders) {
      const rect = header.getBoundingClientRect();
      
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
        return level;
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

  /**
   * 设置分组标题栏悬停状态
   */
  private setHeaderHover(level: number, isHover: boolean): void {
    const header = this.groupHeaders.get(level);
    if (header) {
      if (isHover) {
        header.classList.add('pinch-hover');
      } else {
        header.classList.remove('pinch-hover');
      }
    }
  }

  private renderCards(): void {
    this.cards.clear();
    this.grid.innerHTML = '';

    // 按等级分组
    const groups = this.groupPapersByLevel(this.papers);

    // 渲染每个分组
    for (const [level, papers] of groups) {
      this.renderGroup(level, papers);
    }
  }

  /**
   * 按等级分组文献
   */
  private groupPapersByLevel(papers: PaperMeta[]): Map<number, PaperMeta[]> {
    const groups = new Map<number, PaperMeta[]>();

    papers.forEach(paper => {
      const level = paper.requiredLevel ?? 1;
      if (!groups.has(level)) {
        groups.set(level, []);
      }
      groups.get(level)!.push(paper);
    });

    // 按等级升序排列
    return new Map([...groups.entries()].sort((a, b) => a[0] - b[0]));
  }

  /**
   * 渲染单个分组
   */
  private renderGroup(level: number, papers: PaperMeta[]): void {
    const experienceManager = ExperienceManager.getInstance();
    const isLocked = !experienceManager.canAccessPaper(level);

    // 创建分组容器
    const groupContainer = document.createElement('div');
    groupContainer.className = `paper-group${isLocked ? ' locked' : ''}`;
    groupContainer.dataset.level = String(level);

    // 创建分组标题栏
    const header = this.createGroupHeader(level, papers.length, isLocked);
    this.groupHeaders.set(level, header);
    groupContainer.appendChild(header);

    // 创建卡片容器
    const cardsContainer = document.createElement('div');
    cardsContainer.className = 'paper-group-cards';
    cardsContainer.dataset.level = String(level);

    // 检查是否已折叠
    if (this.collapsedGroups.get(level)) {
      cardsContainer.classList.add('collapsed');
      header.querySelector('.paper-group-toggle')?.classList.add('collapsed');
      header.classList.add('collapsed');
    }

    // 渲染卡片
    papers.forEach(paper => {
      const progress = this.getPaperProgress?.(paper.id) ?? 0;
      const card = this.createCard({ paper, progress });
      cardsContainer.appendChild(card);
      this.cards.set(paper.id, card);
    });

    groupContainer.appendChild(cardsContainer);
    this.grid.appendChild(groupContainer);

    // 绑定折叠事件
    header.addEventListener('click', () => {
      this.toggleGroup(level);
    });
  }

  /**
   * 创建分组标题栏
   */
  private createGroupHeader(level: number, count: number, isLocked: boolean): HTMLElement {
    const levelConfig = getLevelConfig(level);
    const groupingConfig = this.groupingConfig;
    const groupInfo = groupingConfig?.levels.find(l => l.level === level);

    const header = document.createElement('div');
    header.className = `paper-group-header${isLocked ? ' locked' : ''}`;

    const icon = groupInfo?.icon ?? levelConfig.icon;
    const name = groupInfo?.name ?? levelConfig.name;

    header.innerHTML = `
      <div class="paper-group-info">
        <span class="paper-group-icon">${icon}</span>
        <span class="paper-group-name">${name}</span>
        <span class="paper-group-count">${count}篇</span>
      </div>
      <div style="display: flex; align-items: center; gap: 8px;">
        ${isLocked ? '<span class="paper-group-lock">🔒</span>' : ''}
        <span class="paper-group-toggle">▼</span>
      </div>
    `;

    return header;
  }

  /**
   * 切换分组折叠状态
   */
  private toggleGroup(level: number): void {
    const isCollapsed = !this.collapsedGroups.get(level);
    this.collapsedGroups.set(level, isCollapsed);

    // 更新UI
    const groupContainer = this.grid.querySelector(`[data-level="${level}"]`);
    if (!groupContainer) return;

    const cardsContainer = groupContainer.querySelector('.paper-group-cards') as HTMLElement;
    const toggle = groupContainer.querySelector('.paper-group-toggle') as HTMLElement;
    const header = groupContainer.querySelector('.paper-group-header') as HTMLElement;

    if (isCollapsed) {
      cardsContainer?.classList.add('collapsed');
      toggle?.classList.add('collapsed');
      header?.classList.add('collapsed');
    } else {
      cardsContainer?.classList.remove('collapsed');
      toggle?.classList.remove('collapsed');
      header?.classList.remove('collapsed');
    }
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

    card.appendChild(cover);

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

  updatePapers(papers: PaperMeta[], grouping?: GroupingConfig, sorting?: SortingConfig): void {
    this.papers = [...papers];
    if (grouping) this.groupingConfig = grouping;
    if (sorting) this.sortingConfig = sorting;
    this.grid.innerHTML = '';
    this.cards.clear();
    this.groupHeaders.clear();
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
    this.groupHeaders.clear();
    this.pinchHandMap.clear();
    this.root.remove();
  }
}

export default PaperSelector;