/**
 * 文献选择器组件
 * 
 * 2列网格布局的文献卡片列表
 * 支持灰度封面和进度显示
 */

import type { ResearchPaper } from '../../paper/types.js';

export interface PaperSelectorOptions {
  container: HTMLElement;
  papers: ResearchPaper[];
  onSelect?: (paperId: string) => void;
  getPaperProgress?: (paperId: string) => number;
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
  private element: HTMLElement;
  private cards: Map<string, HTMLElement> = new Map();

  constructor(options: PaperSelectorOptions) {
    this.container = options.container;
    this.papers = options.papers;
    this.onSelect = options.onSelect;
    this.getPaperProgress = options.getPaperProgress;
    
    this.element = this.createElement();
    this.container.appendChild(this.element);
    
    this.renderCards();
  }

  /**
   * 创建容器元素
   */
  private createElement(): HTMLElement {
    const selector = document.createElement('div');
    selector.className = 'paper-selector';
    return selector;
  }

  /**
   * 渲染卡片列表
   */
  private renderCards(): void {
    // 标题
    const header = document.createElement('div');
    header.className = 'selector-header';
    header.innerHTML = `
      <h2>选择研究文献</h2>
      <p class="selector-subtitle">共 ${this.papers.length} 篇文献可供研究</p>
    `;
    this.element.appendChild(header);

    // 网格容器
    const grid = document.createElement('div');
    grid.className = 'selector-grid';

    // 创建卡片
    this.papers.forEach(paper => {
      const progress = this.getPaperProgress?.(paper.id) || 0;
      const card = this.createCard({ paper, progress });
      grid.appendChild(card);
    });

    this.element.appendChild(grid);
  }

  /**
   * 创建单个文献卡片
   */
  private createCard(data: PaperCardData): HTMLElement {
    const { paper, progress } = data;
    const isCompleted = progress >= 100;

    const card = document.createElement('div');
    card.className = 'paper-card';
    card.dataset.paperId = paper.id;
    if (isCompleted) {
      card.classList.add('completed');
    }

    // 封面容器
    const coverContainer = document.createElement('div');
    coverContainer.className = 'card-cover-container';

    // 封面图片（根据进度显示黑白或彩色）
    const coverImage = document.createElement('img');
    coverImage.className = 'card-cover';
    coverImage.src = isCompleted ? paper.coverColor : paper.coverGrayscale;
    coverImage.alt = paper.title;

    coverContainer.appendChild(coverImage);

    // 已完成标记（右上角）
    if (isCompleted) {
      const completedBadge = document.createElement('div');
      completedBadge.className = 'completed-badge';
      completedBadge.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="white">
          <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
        </svg>
      `;
      coverContainer.appendChild(completedBadge);
    }

    // 标题
    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = paper.title;

    card.appendChild(coverContainer);
    card.appendChild(title);

    // 绑定点击事件
    card.addEventListener('click', () => {
      this.onSelect?.(paper.id);
    });

    // 存储引用
    this.cards.set(paper.id, card);

    return card;
  }

  /**
   * 更新文献进度
   */
  updatePaperProgress(paperId: string, progress: number): void {
    const card = this.cards.get(paperId);
    if (!card) return;

    const isCompleted = progress >= 100;
    const coverImage = card.querySelector('.card-cover') as HTMLImageElement;
    const paper = this.papers.find(p => p.id === paperId);

    // 更新图片（未完成显示黑白，完成显示彩色）
    if (coverImage && paper) {
      coverImage.src = isCompleted ? paper.coverColor : paper.coverGrayscale;
    }

    // 更新完成状态
    if (isCompleted) {
      card.classList.add('completed');
      // 添加完成标记
      const coverContainer = card.querySelector('.card-cover-container');
      if (coverContainer && !coverContainer.querySelector('.completed-badge')) {
        const completedBadge = document.createElement('div');
        completedBadge.className = 'completed-badge';
        completedBadge.innerHTML = `
          <svg viewBox="0 0 24 24" width="14" height="14" fill="white">
            <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
          </svg>
        `;
        coverContainer.appendChild(completedBadge);
      }
    } else {
      card.classList.remove('completed');
      // 移除完成标记
      const badge = card.querySelector('.completed-badge');
      if (badge) {
        badge.remove();
      }
    }
  }

  /**
   * 更新文献列表
   */
  updatePapers(papers: ResearchPaper[]): void {
    this.papers = papers;
    this.cards.clear();
    this.element.innerHTML = '';
    this.renderCards();
  }

  /**
   * 显示
   */
  show(): void {
    this.element.style.display = 'block';
  }

  /**
   * 隐藏
   */
  hide(): void {
    this.element.style.display = 'none';
  }

  /**
   * 是否可见
   */
  isVisible(): boolean {
    return this.element.style.display !== 'none';
  }

  /**
   * 获取DOM元素
   */
  getElement(): HTMLElement {
    return this.element;
  }

  /**
   * 销毁
   */
  destroy(): void {
    this.cards.clear();
    this.element.remove();
  }
}

export default PaperSelector;
