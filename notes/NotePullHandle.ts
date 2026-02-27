/**
 * NotePullHandle - 笔记拖拽把手组件
 * 
 * 显示书籍图标原点、可拖拽球和连线
 * 固定在轮盘层（z-index 5）
 * 效果参考：左侧大圆书籍图标 -> SVG连线 -> 右侧可拖拽球
 */

import type { PullHandleConfig, PullPosition } from './types.js';
import { DEFAULT_PULL_HANDLE_CONFIG } from './types.js';

export class NotePullHandle {
  private container: HTMLElement | null = null;
  private originElement: HTMLElement | null = null;
  private ballElement: HTMLElement | null = null;
  private svgElement: SVGSVGElement | null = null;
  private pathElement: SVGPathElement | null = null;
  private connectorDot: HTMLElement | null = null;
  
  private config: PullHandleConfig;
  private isVisible = false;
  private originPosition = { x: 0, y: 0 };

  constructor(config: Partial<PullHandleConfig> = {}) {
    this.config = { ...DEFAULT_PULL_HANDLE_CONFIG, ...config };
    this.createElements();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 创建容器
    this.container = document.createElement('div');
    this.container.className = 'note-pull-handle';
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

    // 创建原点（左侧大圆 + 书籍图标）
    this.originElement = document.createElement('div');
    this.originElement.className = 'note-pull-origin';
    this.originElement.style.cssText = `
      position: absolute;
      width: ${this.config.originSize}px;
      height: ${this.config.originSize}px;
      border-radius: 50%;
      background: linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(240,240,240,0.9) 100%);
      box-shadow: 
        0 4px 20px rgba(0,0,0,0.15),
        0 2px 8px rgba(0,0,0,0.1),
        inset 0 1px 0 rgba(255,255,255,0.8);
      display: flex;
      align-items: center;
      justify-content: center;
      transform: translate(-50%, -50%);
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    `;

    // 添加书籍图标（SVG）
    const bookIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    bookIcon.setAttribute('viewBox', '0 0 24 24');
    bookIcon.setAttribute('width', '32');
    bookIcon.setAttribute('height', '32');
    bookIcon.style.cssText = `
      fill: none;
      stroke: #2563eb;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    `;
    bookIcon.innerHTML = `
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
    `;
    this.originElement.appendChild(bookIcon);

    // 创建SVG连线
    this.svgElement = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svgElement.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      overflow: visible;
    `;

    // 定义渐变
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
    gradient.setAttribute('id', 'pullLineGradient');
    gradient.setAttribute('x1', '0%');
    gradient.setAttribute('y1', '0%');
    gradient.setAttribute('x2', '100%');
    gradient.setAttribute('y2', '0%');
    gradient.innerHTML = `
      <stop offset="0%" style="stop-color:#2563eb;stop-opacity:0.6" />
      <stop offset="50%" style="stop-color:#3b82f6;stop-opacity:0.4" />
      <stop offset="100%" style="stop-color:#60a5fa;stop-opacity:0.2" />
    `;
    defs.appendChild(gradient);
    this.svgElement.appendChild(defs);

    // 创建路径
    this.pathElement = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this.pathElement.setAttribute('stroke', 'url(#pullLineGradient)');
    this.pathElement.setAttribute('stroke-width', '4');
    this.pathElement.setAttribute('fill', 'none');
    this.pathElement.setAttribute('stroke-linecap', 'round');
    this.svgElement.appendChild(this.pathElement);

    // 创建中间连接点
    this.connectorDot = document.createElement('div');
    this.connectorDot.className = 'note-pull-connector';
    this.connectorDot.style.cssText = `
      position: absolute;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #2563eb;
      border: 2px solid rgba(255,255,255,0.8);
      box-shadow: 0 2px 8px rgba(37,99,235,0.4);
      transform: translate(-50%, -50%);
    `;

    // 创建可拖拽球（右侧大圆）
    this.ballElement = document.createElement('div');
    this.ballElement.className = 'note-pull-ball';
    this.ballElement.style.cssText = `
      position: absolute;
      width: ${this.config.ballSize}px;
      height: ${this.config.ballSize}px;
      border-radius: 50%;
      background: linear-gradient(135deg, #ffffff 0%, #f0f4ff 100%);
      border: 3px solid #2563eb;
      box-shadow: 
        0 4px 16px rgba(37,99,235,0.3),
        0 2px 8px rgba(0,0,0,0.1),
        inset 0 1px 0 rgba(255,255,255,0.9);
      transform: translate(-50%, -50%);
      transition: transform 0.1s ease, box-shadow 0.1s ease;
    `;

    // 组装
    this.container.appendChild(this.originElement);
    this.container.appendChild(this.svgElement);
    this.container.appendChild(this.connectorDot);
    this.container.appendChild(this.ballElement);

    // 添加到DOM
    document.body.appendChild(this.container);
  }

  /**
   * 显示PullHandle
   * @param position 原点位置（屏幕坐标）
   */
  show(position: { x: number; y: number }): void {
    this.originPosition = { ...position };
    
    if (this.container) {
      this.container.style.display = 'block';
    }
    
    // 设置原点位置
    if (this.originElement) {
      this.originElement.style.left = `${position.x}px`;
      this.originElement.style.top = `${position.y}px`;
    }
    
    // 初始状态：球在食指位置（右侧）
    this.updateBallPosition(position.x + 100, position.y);
    
    this.isVisible = true;
  }

  /**
   * 隐藏PullHandle
   */
  hide(): void {
    if (this.container) {
      this.container.style.display = 'none';
    }
    this.isVisible = false;
  }

  /**
   * 更新拖拽球位置
   * @param x 屏幕X坐标
   * @param y 屏幕Y坐标
   */
  updateBallPosition(x: number, y: number): void {
    if (!this.ballElement || !this.pathElement || !this.connectorDot) return;

    const originX = this.originPosition.x;
    const originY = this.originPosition.y;

    // 限制球的位置（不能向右超过原点，主要向左拖拽）
    const minX = originX - this.config.pullThreshold;
    const clampedX = Math.max(minX, Math.min(originX + 50, x));

    // 更新球位置
    this.ballElement.style.left = `${clampedX}px`;
    this.ballElement.style.top = `${y}px`;

    // 计算中间连接点位置（两点的1/3处，靠近原点）
    const connectorX = originX + (clampedX - originX) * 0.33;
    const connectorY = originY + (y - originY) * 0.33;
    this.connectorDot.style.left = `${connectorX}px`;
    this.connectorDot.style.top = `${connectorY}px`;

    // 更新SVG连线
    const path = `M ${originX} ${originY} Q ${connectorX} ${connectorY} ${clampedX} ${y}`;
    this.pathElement.setAttribute('d', path);

    // 根据拖拽进度调整样式
    const progress = Math.max(0, (originX - clampedX) / this.config.pullThreshold);
    this.updateVisualByProgress(progress);
  }

  /**
   * 根据拖拽进度更新视觉效果
   */
  private updateVisualByProgress(progress: number): void {
    if (!this.ballElement || !this.originElement) return;

    // 进度0-1，球逐渐放大
    const scale = 1 + progress * 0.2;
    this.ballElement.style.transform = `translate(-50%, -50%) scale(${scale})`;

    // 原点轻微缩小
    const originScale = 1 - progress * 0.1;
    this.originElement.style.transform = `translate(-50%, -50%) scale(${originScale})`;
  }

  /**
   * 获取当前拖拽进度
   */
  getProgress(): number {
    if (!this.ballElement) return 0;
    
    const ballX = parseFloat(this.ballElement.style.left || '0');
    const progress = Math.max(0, (this.originPosition.x - ballX) / this.config.pullThreshold);
    return Math.min(1, progress);
  }

  getOriginPosition(): { x: number; y: number } | null {
    return this.originPosition ? { ...this.originPosition } : null;
  }

  getBallX(): number {
    if (!this.ballElement) return 0;
    return parseFloat(this.ballElement.style.left || '0');
  }

  /**
   * 是否可见
   */
  isShowing(): boolean {
    return this.isVisible;
  }

  /**
   * 销毁组件
   */
  destroy(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.originElement = null;
    this.ballElement = null;
    this.svgElement = null;
    this.pathElement = null;
    this.connectorDot = null;
  }
}
