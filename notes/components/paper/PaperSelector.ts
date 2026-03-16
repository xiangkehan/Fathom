/**
 * 文献选择器组件 - 完全重构版
 * 
 * 单列大图布局，图片自适应笔记面板宽度
 * 悬停交互仅含动画，无额外信息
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
  private rootElement: HTMLElement;
  private gridElement: HTMLElement;
  private cardsMap = new Map<string, HTMLElement>();

  constructor(options: PaperSelectorOptions) {
    this.container = options.container;
    this.papers = [...options.papers];
    this.onSelect = options.onSelect;
    this.getPaperProgress = options.getPaperProgress;
    
    this.rootElement = this.buildRoot();
    this.gridElement = this.buildGrid();
    this.rootElement.appendChild(this.gridElement);
    this.container.appendChild(this.rootElement);
    
    this.renderAllCards();
  }

  // 构建根容器
  private buildRoot(): HTMLElement {
    const root = document.createElement('div');
    root.className = 'paper-selector-v2';
    return root;
  }

  // 构建网格容器
  private buildGrid(): HTMLElement {
    const grid = document.createElement('div');
    grid.className = 'paper-card-grid';
    return grid;
  }

  // 渲染所有卡片
  private renderAllCards(): void {
    this.cardsMap.clear();
    
    this.papers.forEach(paper => {
      const progress = this.getPaperProgress?.(paper.id) ?? 0;
      const card = this.buildCard({ paper, progress });
      this.gridElement.appendChild(card);
      this.cardsMap.set(paper.id, card);
    });
  }

  // 构建单个卡片
  private buildCard(data: PaperCardData): HTMLElement {
    const { paper, progress } = data;
    const isCompleted = progress >= 100;

    const card = document.createElement('div');
    card.className = `paper-card-v2${isCompleted ? ' is-completed' : ''}`;
    card.dataset.paperId = paper.id;

    // 封面区域
    const coverWrapper = this.buildCoverWrapper(paper, isCompleted);
    card.appendChild(coverWrapper);

    // 标题区域
    const titleArea = this.buildTitleArea(paper.title);
    card.appendChild(titleArea);

    // 点击事件
    card.addEventListener('click', () => {
      this.onSelect?.(paper.id);
    });

    return card;
  }

  // 构建封面包装器
  private buildCoverWrapper(paper: ResearchPaper, isCompleted: boolean): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'paper-cover-wrapper';

    // 图片
    const img = document.createElement('img');
    img.className = 'paper-cover-image';
    img.src = isCompleted ? paper.coverColor : paper.coverGrayscale;
    img.alt = paper.title;
    img.loading = 'lazy';
    wrapper.appendChild(img);

    // 已完成标记（右上角）
    if (isCompleted) {
      const badge = this.buildCompletedBadge();
      wrapper.appendChild(badge);
    }

    return wrapper;
  }

  // 构建已完成标记
  private buildCompletedBadge(): HTMLElement {
    const badge = document.createElement('div');
    badge.className = 'paper-completed-badge';
    badge.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    `;
    return badge;
  }

  // 构建标题区域
  private buildTitleArea(title: string): HTMLElement {
    const area = document.createElement('div');
    area.className = 'paper-title-area';
    
    const heading = document.createElement('h3');
    heading.className = 'paper-title-text';
    heading.textContent = title;
    
    area.appendChild(heading);
    return area;
  }

  // 更新文献进度
  updatePaperProgress(paperId: string, progress: number): void {
    const card = this.cardsMap.get(paperId);
    if (!card) return;

    const isCompleted = progress >= 100;
    const paper = this.papers.find(p => p.id === paperId);
    if (!paper) return;

    // 更新图片源
    const img = card.querySelector('.paper-cover-image') as HTMLImageElement;
    if (img) {
      img.src = isCompleted ? paper.coverColor : paper.coverGrayscale;
    }

    // 更新完成状态
    card.classList.toggle('is-completed', isCompleted);

    // 添加或移除完成标记
    const wrapper = card.querySelector('.paper-cover-wrapper');
    const existingBadge = wrapper?.querySelector('.paper-completed-badge');
    
    if (isCompleted && !existingBadge) {
      const badge = this.buildCompletedBadge();
      wrapper?.appendChild(badge);
    } else if (!isCompleted && existingBadge) {
      existingBadge.remove();
    }
  }

  // 更新文献列表
  updatePapers(papers: ResearchPaper[]): void {
    this.papers = [...papers];
    this.gridElement.innerHTML = '';
    this.cardsMap.clear();
    this.renderAllCards();
  }

  // 显示
  show(): void {
    this.rootElement.style.display = 'block';
  }

  // 隐藏
  hide(): void {
    this.rootElement.style.display = 'none';
  }

  // 是否可见
  isVisible(): boolean {
    return this.rootElement.style.display !== 'none';
  }

  // 获取DOM元素
  getElement(): HTMLElement {
    return this.rootElement;
  }

  // 销毁
  destroy(): void {
    this.cardsMap.clear();
    this.rootElement.remove();
  }
}

export default PaperSelector;
