/**
 * SketchTool - 素描工具
 * 
 * 用于素描题，在主屏幕上显示目标图像
 * 用户通过描摹关键点完成素描
 */

import type { Point } from '../paper/types.js';
import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { Z_LAYER_CONTENT_TARGET_IMAGE } from '../src/config/index.js';
import type { HitTestResult } from './types.js';

/**
 * 坐标点类型
 */
interface Position {
  x: number;
  y: number;
}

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
 * 任务配置
 */
interface SketchTaskConfig {
  blankId: string;
  targetImage: string;
  keyPoints: Point[];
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
  private config: SketchTaskConfig | null = null;
  private visitedPoints: Set<number> = new Set();
  
  // 轨迹点
  private trail: Position[] = [];
  private isDrawing: boolean = false;
  
  // 命中检测阈值
  private readonly HIT_THRESHOLD = 30;

  /**
   * 构造函数
   */
  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.createElements();
    console.log('[SketchTool] 初始化完成');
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
      z-index: ${Z_LAYER_CONTENT_TARGET_IMAGE};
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

    // 窗口大小变化
    window.addEventListener('resize', () => {
      if (this.canvas) {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        // 如果正在激活状态，重新渲染
        if (this.state !== SketchState.IDLE) {
          this.render();
        }
      }
    });
  }

  /**
   * 设置任务配置（在 activate 前调用）
   */
  setTaskConfig(config: SketchTaskConfig): void {
    this.config = config;
    console.log('[SketchTool] 任务配置已设置:', config.blankId);
  }

  /**
   * 激活素描工具
   */
  activate(): void {
    if (!this.config) {
      console.warn('[SketchTool] 激活失败：未设置任务配置，请先调用 setTaskConfig()');
      return;
    }

    this.visitedPoints.clear();
    this.trail = [];
    this.isDrawing = false;
    
    // 加载目标图像
    this.targetImage = new Image();
    this.targetImage.onload = () => {
      this.show();
      this.render();
      this.state = SketchState.ACTIVE;
      console.log('[SketchTool] 工具已激活');
    };
    this.targetImage.onerror = () => {
      console.error('[SketchTool] 图像加载失败:', this.config?.targetImage);
    };
    this.targetImage.src = this.config.targetImage;
  }

  /**
   * 停用素描工具
   */
  deactivate(): void {
    this.hide();
    this.state = SketchState.IDLE;
    this.config = null;
    this.visitedPoints.clear();
    this.trail = [];
    this.isDrawing = false;
    this.targetImage = null;
    console.log('[SketchTool] 工具已停用');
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
    if (!this.ctx || !this.canvas || !this.config || !this.targetImage) return;

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 绘制目标图像（半透明）
    const imgWidth = Math.min(this.canvas.width * 0.6, 600);
    const imgHeight = (imgWidth / this.targetImage.width) * this.targetImage.height;
    const x = (this.canvas.width - imgWidth) / 2;
    const y = (this.canvas.height - imgHeight) / 2;

    this.ctx.save();
    this.ctx.globalAlpha = 0.4;
    this.ctx.drawImage(this.targetImage, x, y, imgWidth, imgHeight);
    this.ctx.restore();

    // 绘制关键点
    this.config.keyPoints.forEach((point, index) => {
      const screenX = x + point.x * imgWidth;
      const screenY = y + point.y * imgHeight;
      
      this.drawKeyPoint(screenX, screenY, index, this.visitedPoints.has(index));
    });

    // 绘制轨迹
    this.drawTrail();
  }

  /**
   * 绘制关键点
   */
  private drawKeyPoint(x: number, y: number, index: number, visited: boolean): void {
    if (!this.ctx) return;

    // 绘制序号（在点上方）
    this.ctx.save();
    this.ctx.font = 'bold 14px sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'bottom';
    
    // 白色描边确保可读性
    this.ctx.strokeStyle = '#fff';
    this.ctx.lineWidth = 3;
    this.ctx.lineJoin = 'round';
    this.ctx.strokeText(String(index + 1), x, y - 15);
    
    // 序号文字
    this.ctx.fillStyle = visited ? '#22c55e' : '#f59e0b';
    this.ctx.fillText(String(index + 1), x, y - 15);
    this.ctx.restore();

    // 绘制圆点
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

  // =====================================================
  // 手势处理方法（由 ToolManager 调用）
  // =====================================================

  /**
   * 捏合开始（由 ToolManager 调用）
   */
  onPinchStart(handIndex: number, position: Position): void {
    if (this.state !== SketchState.ACTIVE && this.state !== SketchState.DRAWING) return;

    this.isDrawing = true;
    this.state = SketchState.DRAWING;
    this.trail = [];
    this.trail.push(position);
    
    // 检查是否命中关键点
    this.checkKeyPointHit(position.x, position.y);
    
    this.render();
    console.log(`[SketchTool] 捏合开始 (手 ${handIndex}) at (${position.x.toFixed(1)}, ${position.y.toFixed(1)})`);
  }

  /**
   * 捏合移动（由 ToolManager 调用）
   */
  onPinchMove(handIndex: number, position: Position): void {
    if (!this.isDrawing || this.state !== SketchState.DRAWING) return;

    this.trail.push(position);
    
    // 检查是否命中关键点
    this.checkKeyPointHit(position.x, position.y);
    
    this.render();
  }

  /**
   * 捏合结束（由 ToolManager 调用）
   */
  onPinchEnd(handIndex: number): void {
    if (!this.isDrawing) return;

    this.isDrawing = false;
    this.state = SketchState.ACTIVE;
    
    // 【日志诊断】记录完成检查的关键数据
    const visitedCount = this.visitedPoints.size;
    const configExists = !!this.config;
    const keyPointsLength = this.config?.keyPoints?.length ?? 'undefined';
    const isComplete = visitedCount === (this.config?.keyPoints?.length ?? -1);
    
    console.log('[SketchTool] 捏合结束检查:', {
      handIndex,
      visitedCount,
      configExists,
      keyPointsLength,
      visitedPoints: Array.from(this.visitedPoints),
      isComplete,
      willTrigger: isComplete && this.config !== null
    });
    
    // 检查是否所有关键点都已访问
    if (this.visitedPoints.size === this.config?.keyPoints.length) {
      console.log('[SketchTool] ✓ 条件满足，触发完成');
      this.completeSketch();
    } else {
      // 未完成，清除轨迹
      this.trail = [];
      this.visitedPoints.clear();
      this.render();
      console.log(`[SketchTool] ✗ 未完成 (${visitedCount}/${keyPointsLength})，清除轨迹`);
    }
  }

  /**
   * 检查是否命中关键点
   */
  private checkKeyPointHit(x: number, y: number): void {
    if (!this.config || !this.targetImage || !this.canvas) return;

    const imgWidth = Math.min(this.canvas.width * 0.6, 600);
    const imgHeight = (imgWidth / this.targetImage.width) * this.targetImage.height;
    const imgX = (this.canvas.width - imgWidth) / 2;
    const imgY = (this.canvas.height - imgHeight) / 2;

    this.config.keyPoints.forEach((point, index) => {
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
          console.log(`[SketchTool] 命中关键点 ${index}`);
        } else {
          // 【日志诊断】记录因顺序限制被拒绝的点
          console.log(`[SketchTool] ⚠ 关键点 ${index} 在范围内但未按顺序访问，需先访问 ${index - 1}`);
        }
      }
    });
  }

  /**
   * 完成素描
   */
  private completeSketch(): void {
    this.state = SketchState.COMPLETED;
    
    console.log('[SketchTool] completeSketch() 被调用');
    
    // 关键：创建轨迹快照，与 this.trail 解耦，防止动画期间被修改
    const trailSnapshot = [...this.trail];
    
    // 发送完成事件
    if (this.config) {
      this.eventBus.emit('tool:sketch:completed', {
        blankId: this.config.blankId
      });
      console.log('[SketchTool] 已发送完成事件:', this.config.blankId);
    } else {
      console.warn('[SketchTool] ⚠ completeSketch 但 config 为 null，未发送事件');
    }

    // 播放烟花引线动画（使用快照）
    console.log('[SketchTool] 开始播放烟花引线动画，轨迹点数:', trailSnapshot.length);
    this.playFireworkTrailAnimation(trailSnapshot);
  }

  /**
   * 烟花引线动画 - 轨迹像引线一样从起点变绿蔓延到终点
   * @param trail 轨迹点快照，防止动画期间被外部修改
   */
  private playFireworkTrailAnimation(trail: Position[]): void {
    // 【日志诊断】记录动画启动条件
    const ctxExists = !!this.ctx;
    const canvasExists = !!this.canvas;
    const trailLength = trail.length;
    
    console.log('[SketchTool] playFireworkTrailAnimation() 检查:', {
      ctxExists,
      canvasExists,
      trailLength,
      canPlay: ctxExists && canvasExists && trailLength >= 2
    });
    
    if (!this.ctx || !this.canvas || trailLength < 2) {
      console.warn('[SketchTool] ⚠ 动画条件不满足，直接关闭:', {
        reason: !this.ctx ? 'ctx为null' : !this.canvas ? 'canvas为null' : '轨迹点不足(<2)'
      });
      this.deactivate();
      return;
    }

    console.log('[SketchTool] ✓ 动画开始执行');

    const animationDuration = 600; // 动画总时长 ms
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / animationDuration, 1);
      
      // 计算当前蔓延到的点索引
      const currentIndex = Math.floor(progress * (trailLength - 1));
      const partialProgress = (progress * (trailLength - 1)) - currentIndex;

      // 清空画布并重新绘制基础内容
      this.ctx!.clearRect(0, 0, this.canvas!.width, this.canvas!.height);
      this.renderBaseContent();

      // 绘制已变绿的部分（引线效果）
      if (currentIndex > 0) {
        this.ctx!.save();
        this.ctx!.beginPath();
        this.ctx!.moveTo(trail[0].x, trail[0].y);
        
        for (let i = 1; i <= currentIndex; i++) {
          this.ctx!.lineTo(trail[i].x, trail[i].y);
        }

        // 发光效果
        this.ctx!.shadowColor = '#22c55e';
        this.ctx!.shadowBlur = 15;
        this.ctx!.strokeStyle = '#22c55e';
        this.ctx!.lineWidth = 4;
        this.ctx!.lineCap = 'round';
        this.ctx!.lineJoin = 'round';
        this.ctx!.stroke();
        this.ctx!.restore();
      }

      // 绘制正在蔓延的光带头部
      if (currentIndex < trailLength - 1) {
        const start = trail[currentIndex];
        const end = trail[currentIndex + 1];
        
        // 插值计算当前位置
        const currentX = start.x + (end.x - start.x) * partialProgress;
        const currentY = start.y + (end.y - start.y) * partialProgress;

        this.ctx!.save();
        
        // 绘制已蔓延的部分
        if (currentIndex > 0) {
          this.ctx!.beginPath();
          this.ctx!.moveTo(trail[0].x, trail[0].y);
          for (let i = 1; i <= currentIndex; i++) {
            this.ctx!.lineTo(trail[i].x, trail[i].y);
          }
          this.ctx!.lineTo(currentX, currentY);
          this.ctx!.shadowColor = '#22c55e';
          this.ctx!.shadowBlur = 10;
          this.ctx!.strokeStyle = '#22c55e';
          this.ctx!.lineWidth = 3;
          this.ctx!.lineCap = 'round';
          this.ctx!.lineJoin = 'round';
          this.ctx!.stroke();
        }

        // 绘制光带头（最亮的点）
        this.ctx!.beginPath();
        this.ctx!.arc(currentX, currentY, 6, 0, Math.PI * 2);
        this.ctx!.shadowColor = '#4ade80';
        this.ctx!.shadowBlur = 20;
        this.ctx!.fillStyle = '#ffffff';
        this.ctx!.fill();
        
        // 外发光圈
        this.ctx!.beginPath();
        this.ctx!.arc(currentX, currentY, 10, 0, Math.PI * 2);
        this.ctx!.fillStyle = 'rgba(74, 222, 128, 0.5)';
        this.ctx!.fill();
        
        this.ctx!.restore();
      }

      // 动画未完成，继续下一帧
      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        // 动画完成，显示全部绿色轨迹后淡出（传入快照）
        this.showFinalGreenTrail(trail);
      }
    };

    requestAnimationFrame(animate);
  }

  /**
   * 显示最终绿色轨迹并淡出
   * @param trail 轨迹点快照
   */
  private showFinalGreenTrail(trail: Position[]): void {
    if (!this.ctx || !this.canvas || trail.length < 2) {
      this.deactivate();
      return;
    }

    // 绘制完整的绿色发光轨迹
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.renderBaseContent();

    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.moveTo(trail[0].x, trail[0].y);
    
    for (let i = 1; i < trail.length; i++) {
      this.ctx.lineTo(trail[i].x, trail[i].y);
    }

    // 强发光效果
    this.ctx.shadowColor = '#22c55e';
    this.ctx.shadowBlur = 15;
    this.ctx.strokeStyle = '#22c55e';
    this.ctx.lineWidth = 4;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.stroke();
    this.ctx.restore();

    // 延迟后淡出关闭
    setTimeout(() => {
      this.fadeOutAndClose();
    }, 300);
  }

  /**
   * 淡出并关闭工具
   */
  private fadeOutAndClose(): void {
    if (!this.container) {
      this.deactivate();
      return;
    }

    const fadeDuration = 200;
    const startTime = performance.now();
    const startOpacity = 1;

    const fade = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / fadeDuration, 1);
      const opacity = startOpacity * (1 - progress);

      this.container!.style.opacity = String(opacity);

      if (progress < 1) {
        requestAnimationFrame(fade);
      } else {
        this.deactivate();
      }
    };

    requestAnimationFrame(fade);
  }

  /**
   * 渲染基础内容（图像和关键点）
   */
  private renderBaseContent(): void {
    if (!this.ctx || !this.canvas || !this.config || !this.targetImage) return;

    // 绘制目标图像（半透明）
    const imgWidth = Math.min(this.canvas.width * 0.6, 600);
    const imgHeight = (imgWidth / this.targetImage.width) * this.targetImage.height;
    const x = (this.canvas.width - imgWidth) / 2;
    const y = (this.canvas.height - imgHeight) / 2;

    this.ctx.save();
    this.ctx.globalAlpha = 0.4;
    this.ctx.drawImage(this.targetImage, x, y, imgWidth, imgHeight);
    this.ctx.restore();

    // 绘制关键点（全部绿色表示完成）
    this.config.keyPoints.forEach((point, index) => {
      const screenX = x + point.x * imgWidth;
      const screenY = y + point.y * imgHeight;
      
      this.drawKeyPoint(screenX, screenY, index, true); // 全部显示为已访问（绿色）
    });
  }

  /**
   * 显示完成动画（已废弃，保留兼容）
   */
  private showCompleteAnimation(): void {
    // 新方法使用烟花引线动画替代
    // 传入当前轨迹快照，如果没有轨迹则直接关闭
    if (this.trail.length >= 2) {
      this.playFireworkTrailAnimation([...this.trail]);
    } else {
      this.deactivate();
    }
  }

  /**
   * 检测捏合位置是否命中画布区域
   * 用于区域优先级路由，防止绘制时意外切换题目
   * 注意：素描工具画布为全屏，只要工具激活即视为命中
   * @param position 屏幕坐标
   * @returns 命中结果，未命中返回 null
   */
  checkHit(position: { x: number; y: number }): HitTestResult | null {
    // 只要工具处于激活或绘制状态，任何位置都视为命中画布
    if (this.state === SketchState.IDLE) return null;
    
    return {
      hit: true,
      elementType: 'canvas',
      elementId: 'sketch-canvas'
    };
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
