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
    
    const card = document.createElement('div');
    card.className = 'paper-card';
    card.dataset.paperId = paper.id;

    // 封面容器
    const coverContainer = document.createElement('div');
    coverContainer.className = 'card-cover-container';

    // 灰度封面（默认显示）
    const grayscaleCover = document.createElement('img');
    grayscaleCover.className = 'card-cover grayscale';
    grayscaleCover.src = paper.coverGrayscale;
    grayscaleCover.alt = paper.title;

    // 彩色封面（悬停显示）
    const colorCover = document.createElement('img');
    colorCover.className = 'card-cover color';
    colorCover.src = paper.coverColor;
    colorCover.alt = paper.title;

    coverContainer.appendChild(grayscaleCover);
    coverContainer.appendChild(colorCover);

    // 信息区域
    const info = document.createElement('div');
    info.className = 'card-info';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = paper.title;

    const abstract = document.createElement('p');
    abstract.className = 'card-abstract';
    abstract.textContent = paper.abstract || '暂无摘要';

    // 进度条
    const progressContainer = document.createElement('div');
    progressContainer.className = 'card-progress';
    
    const progressBar = document.createElement('div');
    progressBar.className = 'progress-bar';
    progressBar.innerHTML = `
      <div class="progress-fill" style="width: ${progress}%"></div>
    `;

    const progressText = document.createElement('span');
    progressText.className = 'progress-text';
    progressText.textContent = `${progress}%`;

    progressContainer.appendChild(progressBar);
    progressContainer.appendChild(progressText);

    info.appendChild(title);
    info.appendChild(abstract);
    info.appendChild(progressContainer);

    card.appendChild(coverContainer);
    card.appendChild(info);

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

    const progressFill = card.querySelector('.progress-fill') as HTMLElement;
    const progressText = card.querySelector('.progress-text') as HTMLElement;

    if (progressFill) {
      progressFill.style.width = `${progress}%`;
    }
    if (progressText) {
      progressText.textContent = `${progress}%`;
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
