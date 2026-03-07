/**
 * SketchTool - 素描工具
 * 
 * 用于素描题，在主屏幕上显示目标图像
 * 用户通过描摹关键点完成素描
 */

import type { Point } from '../paper/types.js';
import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { Z_LAYER_CONTROL_TOOL_UI } from '../src/config/index.js';

/**
 * 素描工具状态
 */
enum SketchState {
  IDLE = 'idle',
  ACTIVE = 'active',
  DRAWING = 'drawing',
  COMPLETED = 'completed'
}

/**
 * 素描工具类
 */
export class SketchTool {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private targetImage: HTMLImageElement | null = null;
  
  private eventBus: Emitter<Events>;
  private state: SketchState = SketchState.IDLE;
  
  // 当前配置
  private blankId: string | null = null;
  private keyPoints: Point[] = [];
  private visitedPoints: Set<number> = new Set();
  
  // 轨迹点
  private trail: Point[] = [];
  private isDrawing: boolean = false;
  
  // 命中检测阈值
  private readonly HIT_THRESHOLD = 30;

  /**
   * 构造函数
   */
  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.createElements();
    this.setupEventListeners();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 主容器
    this.container = document.createElement('div');
    this.container.className = 'sketch-tool';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: ${Z_LAYER_CONTROL_TOOL_UI};
      display: none;
    `;

    // 创建Canvas
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
    `;
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    
    this.ctx = this.canvas.getContext('2d');
    
    this.container.appendChild(this.canvas);
    document.body.appendChild(this.container);
  }

  /**
   * 设置事件监听
   */
  private setupEventListeners(): void {
    // 监听素描激活事件
    this.eventBus.on('tool:sketch:activate', (data: any) => {
      this.activate(data.blankId, data.targetImage, data.keyPoints);
    });

    // 监听手势事件
    this.eventBus.on('hand:pinch:start', (data: any) => {
      if (this.state === SketchState.ACTIVE) {
        this.onPinchStart(data);
      }
    });

    this.eventBus.on('hand:pinch:end', (data: any) => {
      if (this.state === SketchState.DRAWING) {
        this.onPinchEnd(data);
      }
    });

    this.eventBus.on('hand:pinch:move', (data: any) => {
      if (this.state === SketchState.DRAWING) {
        this.onPinchMove(data);
      }
    });

    // 窗口大小变化
    window.addEventListener('resize', () => {
      if (this.canvas) {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
      }
    });
  }

  /**
   * 激活素描工具
   */
  activate(blankId: string, targetImage: string, keyPoints: Point[]): void {
    this.blankId = blankId;
    this.keyPoints = keyPoints;
    this.visitedPoints.clear();
    this.trail = [];
    
    // 加载目标图像
    this.targetImage = new Image();
    this.targetImage.onload = () => {
      this.render();
      this.show();
      this.state = SketchState.ACTIVE;
    };
    this.targetImage.src = targetImage;
  }

  /**
   * 停用素描工具
   */
  deactivate(): void {
    this.hide();
    this.state = SketchState.IDLE;
    this.blankId = null;
    this.visitedPoints.clear();
    this.trail = [];
  }

  /**
   * 显示工具
   */
  private show(): void {
    if (this.container) {
      this.container.style.display = 'block';
    }
  }

  /**
   * 隐藏工具
   */
  private hide(): void {
    if (this.container) {
      this.container.style.display = 'none';
    }
    
    // 清空Canvas
    if (this.ctx && this.canvas) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  /**
   * 渲染画面
   */
  private render(): void {
    if (!this.ctx || !this.canvas) return;

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 绘制目标图像（半透明）
    if (this.targetImage) {
      const imgWidth = Math.min(this.canvas.width * 0.6, 600);
      const imgHeight = (imgWidth / this.targetImage.width) * this.targetImage.height;
      const x = (this.canvas.width - imgWidth) / 2;
      const y = (this.canvas.height - imgHeight) / 2;

      this.ctx.save();
      this.ctx.globalAlpha = 0.4;
      this.ctx.drawImage(this.targetImage, x, y, imgWidth, imgHeight);
      this.ctx.restore();

      // 绘制关键点
      this.keyPoints.forEach((point, index) => {
        const screenX = x + point.x * imgWidth;
        const screenY = y + point.y * imgHeight;
        
        this.drawKeyPoint(screenX, screenY, this.visitedPoints.has(index));
      });
    }

    // 绘制轨迹
    this.drawTrail();
  }

  /**
   * 绘制关键点
   */
  private drawKeyPoint(x: number, y: number, visited: boolean): void {
    if (!this.ctx) return;

    this.ctx.beginPath();
    this.ctx.arc(x, y, 8, 0, Math.PI * 2);
    this.ctx.fillStyle = visited ? '#22c55e' : '#f59e0b';
    this.ctx.fill();
    this.ctx.strokeStyle = '#fff';
    this.ctx.lineWidth = 2;
    this.ctx.stroke();

    // 外圈动画效果
    if (!visited) {
      this.ctx.beginPath();
      this.ctx.arc(x, y, 12, 0, Math.PI * 2);
      this.ctx.strokeStyle = 'rgba(245, 158, 11, 0.3)';
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
    }
  }

  /**
   * 绘制轨迹
   */
  private drawTrail(): void {
    if (!this.ctx || this.trail.length < 2) return;

    this.ctx.beginPath();
    this.ctx.moveTo(this.trail[0].x, this.trail[0].y);
    
    for (let i = 1; i < this.trail.length; i++) {
      this.ctx.lineTo(this.trail[i].x, this.trail[i].y);
    }

    this.ctx.strokeStyle = '#dc2626';
    this.ctx.lineWidth = 3;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.stroke();

    // 绘制笔尖光标
    const lastPoint = this.trail[this.trail.length - 1];
    this.ctx.beginPath();
    this.ctx.arc(lastPoint.x, lastPoint.y, 6, 0, Math.PI * 2);
    this.ctx.fillStyle = '#dc2626';
    this.ctx.fill();
  }

  /**
   * 捏合开始（开始描摹）
   */
  private onPinchStart(data: any): void {
    this.isDrawing = true;
    this.state = SketchState.DRAWING;
    this.trail = [];
    
    const { x, y } = data;
    this.trail.push({ x, y });
    
    // 检查是否命中关键点
    this.checkKeyPointHit(x, y);
    
    this.render();
  }

  /**
   * 捏合移动（描摹中）
   */
  private onPinchMove(data: any): void {
    if (!this.isDrawing) return;

    const { x, y } = data;
    this.trail.push({ x, y });
    
    // 检查是否命中关键点
    this.checkKeyPointHit(x, y);
    
    this.render();
  }

  /**
   * 捏合结束（描摹完成）
   */
  private onPinchEnd(data: any): void {
    this.isDrawing = false;
    this.state = SketchState.ACTIVE;
    
    // 检查是否所有关键点都已访问
    if (this.visitedPoints.size === this.keyPoints.length) {
      this.completeSketch();
    } else {
      // 未完成，清除轨迹
      this.trail = [];
      this.visitedPoints.clear();
      this.render();
    }
  }

  /**
   * 检查是否命中关键点
   */
  private checkKeyPointHit(x: number, y: number): void {
    if (!this.targetImage) return;

    const canvas = this.canvas!;
    const imgWidth = Math.min(canvas.width * 0.6, 600);
    const imgHeight = (imgWidth / this.targetImage.width) * this.targetImage.height;
    const imgX = (canvas.width - imgWidth) / 2;
    const imgY = (canvas.height - imgHeight) / 2;

    this.keyPoints.forEach((point, index) => {
      if (this.visitedPoints.has(index)) return;

      const pointX = imgX + point.x * imgWidth;
      const pointY = imgY + point.y * imgHeight;
      
      const distance = Math.sqrt(
        Math.pow(x - pointX, 2) + Math.pow(y - pointY, 2)
      );

      if (distance < this.HIT_THRESHOLD) {
        // 按顺序访问检查
        if (index === 0 || this.visitedPoints.has(index - 1)) {
          this.visitedPoints.add(index);
        }
      }
    });
  }

  /**
   * 完成素描
   */
  private completeSketch(): void {
    this.state = SketchState.COMPLETED;
    
    // 发送完成事件
    if (this.blankId) {
      this.eventBus.emit('tool:sketch:completed', {
        blankId: this.blankId
      });
    }

    // 显示完成动画
    this.showCompleteAnimation();
    
    // 延迟后关闭工具
    setTimeout(() => {
      this.deactivate();
    }, 1000);
  }

  /**
   * 显示完成动画
   */
  private showCompleteAnimation(): void {
    if (!this.ctx || !this.canvas) return;

    // 绘制绿色完成标记
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(34, 197, 94, 0.3)';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    
    this.ctx.fillStyle = '#22c55e';
    this.ctx.font = 'bold 48px sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillText('✓ 素描完成', this.canvas.width / 2, this.canvas.height / 2);
    this.ctx.restore();
  }

  /**
   * 销毁工具
   */
  destroy(): void {
    this.deactivate();
    
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    
    this.container = null;
    this.canvas = null;
    this.ctx = null;
    this.targetImage = null;
  }
}