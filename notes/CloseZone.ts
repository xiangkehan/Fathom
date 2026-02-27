/**
 * CloseZone - 笔记关闭区域组件
 * 
 * 屏幕最左侧80px区域
 * 半透明背景提示
 * 握拳进入即触发关闭
 * z-index 14（低于NotePanel，高于工具层）
 */

import type { CloseZoneConfig } from './types.js';
import { DEFAULT_CLOSE_ZONE_CONFIG } from './types.js';

export class CloseZone {
  private container: HTMLElement | null = null;
  private zoneElement: HTMLElement | null = null;
  private hintElement: HTMLElement | null = null;
  
  private config: CloseZoneConfig;
  private isVisible = false;
  private isActive = false;

  constructor(config: Partial<CloseZoneConfig> = {}) {
    this.config = { ...DEFAULT_CLOSE_ZONE_CONFIG, ...config };
    this.createElements();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 创建容器
    this.container = document.createElement('div');
    this.container.className = 'note-close-zone-container';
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

    // 创建关闭区
    this.zoneElement = document.createElement('div');
    this.zoneElement.className = 'note-close-zone';
    this.zoneElement.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: ${this.config.width}px;
      height: 100%;
      background: linear-gradient(90deg, 
        rgba(239,68,68,${this.config.opacity}) 0%, 
        rgba(239,68,68,${this.config.opacity * 0.5}) 50%,
        transparent 100%
      );
      border-right: 2px solid rgba(239,68,68,0.3);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      pointer-events: auto;
      transition: background 0.3s ease, width 0.3s ease;
    `;

    // 创建提示元素
    this.hintElement = document.createElement('div');
    this.hintElement.className = 'note-close-hint';
    this.hintElement.style.cssText = `
      writing-mode: vertical-rl;
      text-orientation: mixed;
      color: rgba(255,255,255,0.9);
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 4px;
      text-shadow: 0 1px 2px rgba(0,0,0,0.2);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 20px 10px;
      background: rgba(0,0,0,0.2);
      border-radius: 8px;
      backdrop-filter: blur(4px);
      transition: transform 0.2s ease, background 0.2s ease;
    `;

    // 添加关闭图标
    const closeIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    closeIcon.setAttribute('viewBox', '0 0 24 24');
    closeIcon.setAttribute('width', '24');
    closeIcon.setAttribute('height', '24');
    closeIcon.style.cssText = 'fill: none; stroke: currentColor; stroke-width: 2;';
    closeIcon.innerHTML = `
      <line x1="18" y1="6" x2="6" y2="18"/>
      <line x1="6" y1="6" x2="18" y2="18"/>
    `;

    // 添加握拳图标
    const fistIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    fistIcon.setAttribute('viewBox', '0 0 24 24');
    fistIcon.setAttribute('width', '24');
    fistIcon.setAttribute('height', '24');
    fistIcon.style.cssText = 'fill: currentColor;';
    fistIcon.innerHTML = `
      <path d="M19 11v-1a2 2 0 0 0-2-2h-1V7a2 2 0 0 0-2-2h-1V4a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2v1H6a2 2 0 0 0-2 2v9a5 5 0 0 0 5 5h6a5 5 0 0 0 5-5v-3"/>
    `;

    // 添加文字提示
    const textSpan = document.createElement('span');
    textSpan.textContent = '握拳关闭';

    this.hintElement.appendChild(closeIcon);
    this.hintElement.appendChild(fistIcon);
    this.hintElement.appendChild(textSpan);

    // 组装
    this.zoneElement.appendChild(this.hintElement);
    this.container.appendChild(this.zoneElement);

    // 添加到DOM
    document.body.appendChild(this.container);
  }

  /**
   * 显示关闭区
   */
  show(): void {
    if (this.container) {
      this.container.style.display = 'block';
      // 添加淡入动画
      this.container.style.opacity = '0';
      requestAnimationFrame(() => {
        if (this.container) {
          this.container.style.transition = 'opacity 0.3s ease';
          this.container.style.opacity = '1';
        }
      });
    }
    this.isVisible = true;
    this.setActive(false);
  }

  /**
   * 隐藏关闭区
   */
  hide(): void {
    if (this.container) {
      this.container.style.opacity = '0';
      setTimeout(() => {
        if (this.container) {
          this.container.style.display = 'none';
        }
      }, 300);
    }
    this.isVisible = false;
    this.isActive = false;
  }

  /**
   * 设置激活状态（检测到握拳进入时）
   */
  setActive(active: boolean): void {
    if (!this.zoneElement || !this.hintElement) return;
    
    this.isActive = active;
    
    if (active) {
      this.zoneElement.style.background = `linear-gradient(90deg, 
        rgba(239,68,68,${this.config.opacity * 2}) 0%, 
        rgba(239,68,68,${this.config.opacity}) 50%,
        transparent 100%
      )`;
      this.zoneElement.style.width = `${this.config.width + 20}px`;
      this.hintElement.style.background = 'rgba(239,68,68,0.4)';
      this.hintElement.style.transform = 'scale(1.1)';
    } else {
      this.zoneElement.style.background = `linear-gradient(90deg, 
        rgba(239,68,68,${this.config.opacity}) 0%, 
        rgba(239,68,68,${this.config.opacity * 0.5}) 50%,
        transparent 100%
      )`;
      this.zoneElement.style.width = `${this.config.width}px`;
      this.hintElement.style.background = 'rgba(0,0,0,0.2)';
      this.hintElement.style.transform = 'scale(1)';
    }
  }

  /**
   * 检查坐标是否在关闭区内
   * @param x 屏幕X坐标
   * @returns 是否在关闭区内
   */
  isInZone(x: number): boolean {
    return x <= this.config.width;
  }

  /**
   * 是否可见
   */
  isShowing(): boolean {
    return this.isVisible;
  }

  /**
   * 是否处于激活状态
   */
  isActivated(): boolean {
    return this.isActive;
  }

  /**
   * 销毁组件
   */
  destroy(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.zoneElement = null;
    this.hintElement = null;
  }
}
