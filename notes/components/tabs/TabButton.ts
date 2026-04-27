/**
 * 文献标签按钮组件
 * 
 * 书签风格设计：圆角矩形主体 + 半圆形齿状突出
 * 支持悬停、选中动画和进度显示
 */

import type { TabData } from '../../types.js';



export interface TabButtonOptions {
  data: TabData;
  onClick?: (tabId: string) => void;
  onHover?: (tabId: string, isHovering: boolean) => void;
  locked?: boolean;
}

export class TabButton {
  private element: HTMLElement;
  private data: TabData;
  private onClick?: (tabId: string) => void;
  private onHover?: (tabId: string, isHovering: boolean) => void;
  private isSelected: boolean = false;
  private progressRing: SVGElement | null = null;
  private locked: boolean = false;

  constructor(options: TabButtonOptions) {
    this.data = options.data;
    this.onClick = options.onClick;
    this.onHover = options.onHover;
    this.locked = options.locked ?? false;
    
    this.element = this.createElement();
    this.bindEvents();
  }

  /**
   * 创建DOM元素
   */
  private createElement(): HTMLElement {
    const button = document.createElement('div');
    button.className = `tab-button${this.locked ? ' is-locked' : ''}`;
    button.dataset.tabId = this.data.id;
    button.dataset.selected = 'false';
    button.dataset.locked = String(this.locked);

    // 标签主体
    const body = document.createElement('div');
    body.className = 'tab-body';

    // 图标
    const icon = document.createElement('span');
    icon.className = 'tab-icon';
    icon.textContent = this.locked ? '🔒' : (this.data.icon || (this.data.isHome ? '🏠' : '📄'));

    // 标签文字
    const label = document.createElement('span');
    label.className = 'tab-label';
    label.textContent = this.truncateLabel(this.data.label, 6);

    body.appendChild(icon);
    body.appendChild(label);

    // 进度圆环（放置在标签左侧）
    if (this.data.progress > 0 && !this.locked) {
      const progressContainer = document.createElement('div');
      progressContainer.className = 'tab-progress';
      progressContainer.innerHTML = this.createProgressRing(this.data.progress);
      button.appendChild(progressContainer);
    }

    button.appendChild(body);

    return button;
  }

  /**
   * 截断标签文字
   */
  private truncateLabel(text: string, maxLength: number): string {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  }

  /**
   * 创建进度圆环SVG
   */
  private createProgressRing(progress: number): string {
    const radius = 6;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (progress / 100) * circumference;

    return `
      <svg viewBox="0 0 20 20" class="progress-ring">
        <circle
          class="progress-bg"
          cx="10"
          cy="10"
          r="${radius}"
          fill="none"
          stroke="rgba(255,255,255,0.3)"
          stroke-width="2"
        />
        <circle
          class="progress-bar"
          cx="10"
          cy="10"
          r="${radius}"
          fill="none"
          stroke="white"
          stroke-width="2"
          stroke-dasharray="${circumference}"
          stroke-dashoffset="${offset}"
          transform="rotate(-90 10 10)"
        />
      </svg>
    `;
  }

  /**
   * 绑定事件
   */
  private bindEvents(): void {
    // 点击事件
    this.element.addEventListener('click', () => {
      if (this.locked) return;
      this.onClick?.(this.data.id);
    });

    // 悬停事件
    this.element.addEventListener('mouseenter', () => {
      this.onHover?.(this.data.id, true);
      this.element.classList.add('hover');
    });

    this.element.addEventListener('mouseleave', () => {
      this.onHover?.(this.data.id, false);
      this.element.classList.remove('hover');
    });
  }

  /**
   * 设置选中状态
   */
  setSelected(selected: boolean): void {
    this.isSelected = selected;
    this.element.dataset.selected = selected.toString();
    
    if (selected) {
      this.element.classList.add('selected');
    } else {
      this.element.classList.remove('selected');
    }
  }

  /**
   * 更新进度
   */
  updateProgress(progress: number): void {
    this.data.progress = progress;
    let progressContainer = this.element.querySelector('.tab-progress');
    
    if (progressContainer) {
      progressContainer.innerHTML = this.createProgressRing(progress);
    } else if (progress > 0) {
      progressContainer = document.createElement('div');
      progressContainer.className = 'tab-progress';
      progressContainer.innerHTML = this.createProgressRing(progress);
      this.element.appendChild(progressContainer);
    }
  }

  /**
   * 获取DOM元素
   */
  getElement(): HTMLElement {
    return this.element;
  }

  /**
   * 获取标签数据
   */
  getData(): TabData {
    return this.data;
  }

  /**
   * 获取标签ID
   */
  getId(): string {
    return this.data.id;
  }

  /**
   * 检查是否选中
   */
  isSelectedState(): boolean {
    return this.isSelected;
  }

  /**
   * 获取边界矩形（用于手势检测）
   */
  getBoundingRect(): DOMRect {
    return this.element.getBoundingClientRect();
  }

  /**
   * 设置锁定状态
   */
  setLocked(locked: boolean): void {
    if (this.locked === locked) return;
    this.locked = locked;
    this.element.dataset.locked = String(locked);

    if (locked) {
      this.element.classList.add('is-locked');
    } else {
      this.element.classList.remove('is-locked');
    }

    // 更新图标
    const icon = this.element.querySelector('.tab-icon') as HTMLElement | null;
    if (icon) {
      icon.textContent = locked ? '🔒' : (this.data.icon || (this.data.isHome ? '🏠' : '📄'));
    }

    // 锁定状态隐藏进度圆环，解锁时恢复
    const progressContainer = this.element.querySelector('.tab-progress');
    if (locked) {
      progressContainer?.remove();
    } else if (this.data.progress > 0 && !progressContainer) {
      const newProgressContainer = document.createElement('div');
      newProgressContainer.className = 'tab-progress';
      newProgressContainer.innerHTML = this.createProgressRing(this.data.progress);
      this.element.appendChild(newProgressContainer);
    }
  }

  /**
   * 获取锁定状态
   */
  isLocked(): boolean {
    return this.locked;
  }

  /**
   * 销毁
   */
  destroy(): void {
    this.element.remove();
  }
}

export default TabButton;
