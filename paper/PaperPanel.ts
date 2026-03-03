/**
 * PaperPanel - 文献面板组件
 * 
 * 显示章节标签页 + 文献卡片列表
 * 集成在研究笔记面板中
 * 中国风设计：卷轴式标签页
 */

import type { Chapter, Paper, PaperCardState } from './types.js';
import { PaperCard } from './PaperCard.js';
import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';

/**
 * 面板配置
 */
interface PaperPanelConfig {
  /** 标签页高度 */
  tabHeight: number;
  /** 卡片间距 */
  cardGap: number;
  /** 内边距 */
  padding: number;
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: PaperPanelConfig = {
  tabHeight: 48,
  cardGap: 16,
  padding: 20
};

/**
 * 卡片点击回调
 */
type OnPaperSelect = (paperId: string, chapterId: string) => void;

/**
 * 文献面板类
 */
export class PaperPanel {
  private container: HTMLElement | null = null;
  private tabContainer: HTMLElement | null = null;
  private contentContainer: HTMLElement | null = null;
  
  private chapters: Chapter[];
  private config: PaperPanelConfig;
  private onPaperSelect: OnPaperSelect;
  private eventBus: Emitter<Events>;
  
  // 当前激活的章节索引
  private activeChapterIndex: number = 0;
  
  // 卡片状态映射 (paperId -> PaperCardState)
  private cardStates: Map<string, PaperCardState> = new Map();
  
  // 卡片组件映射 (paperId -> PaperCard)
  private cards: Map<string, PaperCard> = new Map();
  
  // 章节完成状态
  private chapterUnlocked: Map<string, boolean> = new Map();

  /**
   * 构造函数
   */
  constructor(
    chapters: Chapter[],
    onPaperSelect: OnPaperSelect,
    eventBus: Emitter<Events>,
    config: Partial<PaperPanelConfig> = {}
  ) {
    this.chapters = chapters;
    this.onPaperSelect = onPaperSelect;
    this.eventBus = eventBus;
    this.config = { ...DEFAULT_CONFIG, ...config };
    
    // 初始化章节解锁状态（第一章默认可用）
    this.chapters.forEach((chapter, index) => {
      this.chapterUnlocked.set(chapter.id, index === 0);
    });
    
    // 初始化卡片状态
    this.initializeCardStates();
    
    this.createElements();
  }

  /**
   * 初始化卡片状态
   */
  private initializeCardStates(): void {
    this.chapters.forEach(chapter => {
      chapter.papers.forEach(paper => {
        this.cardStates.set(paper.id, {
          paperId: paper.id,
          chapterId: chapter.id,
          completed: false,
          progress: 0,
          completedTasks: 0,
          totalTasks: paper.tasks.length
        });
      });
    });
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 主容器
    this.container = document.createElement('div');
    this.container.className = 'paper-panel';
    this.container.style.cssText = `
      width: 100%;
      height: 100%;
      min-height: 400px;
      display: flex;
      flex-direction: column;
      background: transparent;
    `;
    
    console.log('[PaperPanel] 创建DOM元素，章节数:', this.chapters.length);

    // 标签页容器（卷轴式）
    this.tabContainer = document.createElement('div');
    this.tabContainer.className = 'paper-tabs';
    this.tabContainer.style.cssText = `
      display: flex;
      height: ${this.config.tabHeight}px;
      background: linear-gradient(180deg, #f5f0e8 0%, #ebe5db 100%);
      border-bottom: 2px solid #c9b896;
      position: relative;
      padding: 0 ${this.config.padding}px;
    `;

    // 创建标签页
    this.chapters.forEach((chapter, index) => {
      const tab = this.createTab(chapter, index);
      this.tabContainer?.appendChild(tab);
    });

    // 内容容器
    this.contentContainer = document.createElement('div');
    this.contentContainer.className = 'paper-content';
    this.contentContainer.style.cssText = `
      flex: 1;
      overflow-y: auto;
      padding: ${this.config.padding}px;
      display: flex;
      flex-direction: column;
      gap: ${this.config.cardGap}px;
    `;

    // 初始渲染第一个章节的卡片
    this.renderChapterCards(0);

    // 组装
    this.container.appendChild(this.tabContainer);
    this.container.appendChild(this.contentContainer);
  }

  /**
   * 创建标签页
   */
  private createTab(chapter: Chapter, index: number): HTMLElement {
    const isUnlocked = this.chapterUnlocked.get(chapter.id) ?? false;
    const isActive = index === this.activeChapterIndex;

    const tab = document.createElement('div');
    tab.className = `paper-tab ${isActive ? 'active' : ''} ${isUnlocked ? '' : 'locked'}`;
    tab.style.cssText = `
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: ${isUnlocked ? 'pointer' : 'not-allowed'};
      position: relative;
      font-size: 14px;
      font-weight: ${isActive ? '600' : '400'};
      color: ${isActive ? '#4a3728' : isUnlocked ? '#6b5344' : '#a09080'};
      transition: all 0.3s ease;
      border-bottom: ${isActive ? '3px solid #c41e3a' : '3px solid transparent'};
      opacity: ${isUnlocked ? '1' : '0.6'};
    `;

    // 章节标题
    const title = document.createElement('span');
    title.textContent = chapter.title;
    title.style.cssText = `
      font-family: 'Noto Serif SC', serif;
      letter-spacing: 0.05em;
    `;
    tab.appendChild(title);

    // 锁定图标
    if (!isUnlocked) {
      const lockIcon = document.createElement('span');
      lockIcon.textContent = ' 🔒';
      lockIcon.style.fontSize = '12px';
      tab.appendChild(lockIcon);
    }

    // 点击事件
    if (isUnlocked) {
      tab.addEventListener('click', () => {
        this.switchChapter(index);
      });

      // 悬停效果
      tab.addEventListener('mouseenter', () => {
        if (index !== this.activeChapterIndex) {
          tab.style.background = 'rgba(139, 90, 43, 0.05)';
        }
      });

      tab.addEventListener('mouseleave', () => {
        tab.style.background = 'transparent';
      });
    }

    return tab;
  }

  /**
   * 切换章节
   */
  private switchChapter(index: number): void {
    if (index === this.activeChapterIndex) return;
    if (!this.chapterUnlocked.get(this.chapters[index].id)) return;

    this.activeChapterIndex = index;

    // 更新标签页样式
    const tabs = this.tabContainer?.querySelectorAll('.paper-tab');
    tabs?.forEach((tab, i) => {
      const isActive = i === index;
      (tab as HTMLElement).style.fontWeight = isActive ? '600' : '400';
      (tab as HTMLElement).style.color = isActive ? '#4a3728' : '#6b5344';
      (tab as HTMLElement).style.borderBottom = isActive ? '3px solid #c41e3a' : '3px solid transparent';
    });

    // 重新渲染卡片
    this.renderChapterCards(index);
  }

  /**
   * 渲染章节卡片
   */
  private renderChapterCards(chapterIndex: number): void {
    if (!this.contentContainer) return;

    // 清空现有卡片
    this.contentContainer.innerHTML = '';
    this.cards.clear();

    const chapter = this.chapters[chapterIndex];
    
    chapter.papers.forEach(paper => {
      const state = this.cardStates.get(paper.id)!;
      
      const card = new PaperCard(
        paper,
        chapter.id,
        state,
        this.onPaperSelect
      );
      
      this.cards.set(paper.id, card);
      this.contentContainer!.appendChild(card.getElement());
    });
  }

  /**
   * 更新卡片状态
   */
  updatePaperState(paperId: string, state: Partial<PaperCardState>): void {
    const currentState = this.cardStates.get(paperId);
    if (!currentState) return;

    const newState = { ...currentState, ...state };
    this.cardStates.set(paperId, newState);

    // 更新卡片组件
    const card = this.cards.get(paperId);
    if (card) {
      card.updateState(newState);
    }

    // 检查章节是否全部完成
    this.checkChapterCompletion(currentState.chapterId);
  }

  /**
   * 检查章节完成状态
   */
  private checkChapterCompletion(chapterId: string): void {
    const chapter = this.chapters.find(c => c.id === chapterId);
    if (!chapter) return;

    const allCompleted = chapter.papers.every(paper => {
      const state = this.cardStates.get(paper.id);
      return state?.completed ?? false;
    });

    if (allCompleted) {
      // 解锁下一章节
      const chapterIndex = this.chapters.findIndex(c => c.id === chapterId);
      const nextChapter = this.chapters[chapterIndex + 1];
      if (nextChapter) {
        this.chapterUnlocked.set(nextChapter.id, true);
        
        // 更新标签页显示
        this.updateTabLockState();
        
        // 发送章节解锁事件
        this.eventBus.emit('paper:chapter:unlocked', {
          chapterId: nextChapter.id,
          chapterTitle: nextChapter.title
        } as any);
      }
    }
  }

  /**
   * 更新标签页锁定状态显示
   */
  private updateTabLockState(): void {
    if (!this.tabContainer) return;

    const tabs = this.tabContainer.querySelectorAll('.paper-tab');
    tabs.forEach((tab, index) => {
      const chapter = this.chapters[index];
      const isUnlocked = this.chapterUnlocked.get(chapter.id) ?? false;
      
      (tab as HTMLElement).style.cursor = isUnlocked ? 'pointer' : 'not-allowed';
      (tab as HTMLElement).style.opacity = isUnlocked ? '1' : '0.6';
      
      // 更新锁定图标
      const lockIcon = tab.querySelector('span:last-child');
      if (!isUnlocked && !lockIcon) {
        const newLockIcon = document.createElement('span');
        newLockIcon.textContent = ' 🔒';
        newLockIcon.style.fontSize = '12px';
        tab.appendChild(newLockIcon);
      } else if (isUnlocked && lockIcon) {
        lockIcon.remove();
      }
    });
  }

  /**
   * 获取面板元素
   */
  getElement(): HTMLElement {
    return this.container!;
  }

  /**
   * 获取当前章节
   */
  getActiveChapter(): Chapter {
    return this.chapters[this.activeChapterIndex];
  }

  /**
   * 获取文献状态
   */
  getPaperState(paperId: string): PaperCardState | undefined {
    return this.cardStates.get(paperId);
  }

  /**
   * 获取所有卡片状态
   */
  getAllCardStates(): Map<string, PaperCardState> {
    return new Map(this.cardStates);
  }

  /**
   * 销毁面板
   */
  destroy(): void {
    // 销毁所有卡片
    this.cards.forEach(card => card.destroy());
    this.cards.clear();

    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    
    this.container = null;
    this.tabContainer = null;
    this.contentContainer = null;
  }
}
