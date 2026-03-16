/**
 * 文献选择器组件
 * 单列大图布局，支持进度显示和完成标记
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
  private root: HTMLElement;
  private grid: HTMLElement;
  private cards = new Map<string, HTMLElement>();

  constructor(options: PaperSelectorOptions) {
    this.container = options.container;
    this.papers = [...options.papers];
    this.onSelect = options.onSelect;
    this.getPaperProgress = options.getPaperProgress;
    
    this.root = document.createElement('div');
    this.root.className = 'paper-selector';
    
    this.grid = document.createElement('div');
    this.grid.className = 'paper-grid';
    
    this.root.appendChild(this.grid);
    this.container.appendChild(this.root);
    
    this.renderCards();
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

    const card = document.createElement('div');
    card.className = `paper-card${isCompleted ? ' is-completed' : ''}`;
    card.dataset.paperId = paper.id;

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

    // 标题
    const title = document.createElement('div');
    title.className = 'paper-title';
    
    const h3 = document.createElement('h3');
    h3.textContent = paper.title;
    title.appendChild(h3);

    card.appendChild(cover);
    card.appendChild(title);
    card.addEventListener('click', () => this.onSelect?.(paper.id));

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

  destroy(): void {
    this.cards.clear();
    this.root.remove();
  }
}

export default PaperSelector;
