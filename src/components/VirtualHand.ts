import type { Emitter } from 'mitt';
import type { Events, HandData } from '../core/EventBus.js';
import { HAND_CONNECTIONS, HAND_COLORS } from '../../hand/index.js';

/**
 * VirtualHand - 虚拟手渲染组件
 * 
 * 职责：接收手部关键点数据，在 Canvas 上绘制简约线条风格的虚拟手
 * 特点：
 * - 双手追踪，不同颜色区分（左蓝右红）
 * - 21个关键点 + 骨骼连接线
 * - 纯渲染组件，不依赖视频显示
 */
export class VirtualHand {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private eventBus: Emitter<Events>;
  private width: number;
  private height: number;

  constructor(canvas: HTMLCanvasElement, eventBus: Emitter<Events>) {
    this.canvas = canvas;
    this.eventBus = eventBus;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('[VirtualHand] 无法获取 Canvas 2D 上下文');
    }
    this.ctx = ctx;

    // 设置 Canvas 尺寸
    this.width = canvas.width || window.innerWidth;
    this.height = canvas.height || window.innerHeight;
    this.resize(this.width, this.height);

    // 订阅手部数据
    this.eventBus.on('hand:landmarks', (data) => {
      this.render(data);
    });

    // 监听窗口大小变化
    window.addEventListener('resize', () => {
      this.resize(window.innerWidth, window.innerHeight);
    });

    console.log('[VirtualHand] 初始化完成');
  }

  /**
   * 调整 Canvas 尺寸
   */
  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
  }

  /**
   * 渲染虚拟手
   */
  private render(data: HandData): void {
    const { landmarks, handedness } = data;
    
    // 清空画布
    this.ctx.clearRect(0, 0, this.width, this.height);

    // 如果没有检测到手，直接返回
    if (!landmarks || landmarks.length === 0) return;

    // 绘制每只手
    landmarks.forEach((hand, index) => {
      const isLeft = handedness[index] === 'Left';
      const color = isLeft ? HAND_COLORS.LEFT : HAND_COLORS.RIGHT;
      
      this.drawHand(hand, color);
    });
  }

  /**
   * 绘制单只手
   */
  private drawHand(
    landmarks: { x: number; y: number; z: number }[], 
    color: string
  ): void {
    if (!landmarks || landmarks.length !== 21) return;

    // 绘制关键点（圆点）
    this.ctx.fillStyle = color;
    landmarks.forEach((point) => {
      const x = point.x * this.width;
      const y = point.y * this.height;
      
      this.ctx.beginPath();
      this.ctx.arc(x, y, 6, 0, Math.PI * 2);
      this.ctx.fill();
    });

    // 绘制骨骼连接线
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 4;
    this.ctx.lineCap = 'round';
    
    HAND_CONNECTIONS.forEach(([start, end]) => {
      const startPoint = landmarks[start];
      const endPoint = landmarks[end];
      
      this.ctx.beginPath();
      this.ctx.moveTo(startPoint.x * this.width, startPoint.y * this.height);
      this.ctx.lineTo(endPoint.x * this.width, endPoint.y * this.height);
      this.ctx.stroke();
    });
  }

  /**
   * 清空画布
   */
  clear(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }
}