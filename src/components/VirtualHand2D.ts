import type { Emitter } from 'mitt';
import type { Events, HandData } from '../core/EventBus.js';
import { HAND_CONNECTIONS, HAND_COLORS } from '../../hand/index.js';
import { Z_LAYER_HAND_VIRTUAL } from '../config/index.js';
import { PinchIndicator, DEFAULT_PINCH_CONFIG } from './pinch/index.js';

/**
 * VirtualHand2D - 2D 虚拟手渲染组件
 * 
 * 职责：接收手部关键点数据，使用 Canvas 2D 矢量绘制
 * 特点：
 * - 双手追踪，不同颜色区分（左蓝右红）
 * - 21个关节点 + 20根骨骼连线
 * - 深度(z)映射到点大小（近大远小）
 * - 高性能，无额外依赖
 */
export class VirtualHand2D {
  private container: HTMLElement;
  private eventBus: Emitter<Events>;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width: number;
  private height: number;
  private pinchIndicator: PinchIndicator;

  // 绘制配置
  private readonly JOINT_BASE_RADIUS = 8;
  private readonly JOINT_MIN_RADIUS = 4;
  private readonly JOINT_MAX_RADIUS = 14;
  private readonly BONE_WIDTH = 3;
  private readonly DEPTH_SCALE = 50;

  constructor(container: HTMLElement, eventBus: Emitter<Events>) {
    this.container = container;
    this.eventBus = eventBus;
    this.width = container.clientWidth;
    this.height = container.clientHeight;

    // 创建 Canvas
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: ${Z_LAYER_HAND_VIRTUAL};
      pointer-events: none;
    `;
    
    // 设置 Canvas 尺寸（高 DPI 支持）
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    
    this.container.appendChild(this.canvas);

    // 获取 2D 上下文
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('[VirtualHand2D] 无法获取 Canvas 2D 上下文');
    this.ctx = ctx;
    this.ctx.scale(dpr, dpr);

    // 初始化捏合指示器
    this.pinchIndicator = new PinchIndicator(
      this.ctx,
      this.eventBus,
      DEFAULT_PINCH_CONFIG,
      this.width,
      this.height
    );

    // 订阅手部数据
    this.eventBus.on('hand:landmarks', (data) => {
      this.render(data);
    });

    // 监听窗口大小变化
    window.addEventListener('resize', () => this.onResize());

    console.log('[VirtualHand2D] 初始化完成');
  }

  /**
   * 渲染手部数据
   */
  private render(data: HandData): void {
    const { landmarks, handedness } = data;
    const now = Date.now();

    // 清空画布
    this.ctx.clearRect(0, 0, this.width, this.height);

    // 如果没有检测到手，直接返回
    if (!landmarks || landmarks.length === 0) return;

    // 渲染拖尾（在虚拟手之下）
    this.pinchIndicator.renderTrails(now);

    // 绘制每只手
    landmarks.forEach((hand, index) => {
      const isLeft = handedness[index] === 'Left';
      this.drawHand(hand, isLeft);
    });

    // 渲染指示点（在虚拟手之下）
    this.pinchIndicator.renderPoints(now);
  }

  /**
   * 绘制单只手
   */
  private drawHand(
    landmarks: { x: number; y: number; z: number }[],
    isLeft: boolean
  ): void {
    if (landmarks.length !== 21) return;

    const color = isLeft ? HAND_COLORS.LEFT : HAND_COLORS.RIGHT;

    // 转换坐标到 Canvas 坐标系
    const points = landmarks.map(p => this.toCanvasCoord(p));

    // 绘制骨骼连线
    this.drawConnections(points, landmarks, color);

    // 绘制关节点
    this.drawJoints(points, landmarks, color);
  }

  /**
   * 绘制骨骼连线
   */
  private drawConnections(
    points: { x: number; y: number }[],
    landmarks: { x: number; y: number; z: number }[],
    color: string
  ): void {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = this.BONE_WIDTH;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    HAND_CONNECTIONS.forEach(([start, end]) => {
      const p1 = points[start];
      const p2 = points[end];

      this.ctx.beginPath();
      this.ctx.moveTo(p1.x, p1.y);
      this.ctx.lineTo(p2.x, p2.y);
      this.ctx.stroke();
    });
  }

  /**
   * 绘制关节点
   */
  private drawJoints(
    points: { x: number; y: number }[],
    landmarks: { x: number; y: number; z: number }[],
    color: string
  ): void {
    points.forEach((p, i) => {
      const z = landmarks[i].z;
      const radius = this.depthToRadius(z);

      // 外圈
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      this.ctx.fillStyle = color;
      this.ctx.fill();

      // 内圈高光
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, radius * 0.4, 0, Math.PI * 2);
      this.ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      this.ctx.fill();
    });
  }

  /**
   * 将 MediaPipe 坐标转换为 Canvas 坐标
   */
  private toCanvasCoord(point: { x: number; y: number; z: number }): { x: number; y: number } {
    return {
      x: point.x * this.width,
      y: point.y * this.height
    };
  }

  /**
   * 深度映射到点大小
   * z 范围约 -0.1 ~ 0.1（相对深度）
   * 近（z 负值）→ 大，远（z 正值）→ 小
   */
  private depthToRadius(z: number): number {
    // MediaPipe: z 正值 = 靠近相机，z 负值 = 远离相机
    // 映射：z=0.15(近) → max, z=-0.15(远) → min
    const normalized = (z + 0.15) / 0.3;
    const clamped = Math.max(0, Math.min(1, normalized));
    
    // z 正（近）→ 大，z 负（远）→ 小
    const radius = this.JOINT_MIN_RADIUS + clamped * (this.JOINT_MAX_RADIUS - this.JOINT_MIN_RADIUS);
    
    return Math.max(this.JOINT_MIN_RADIUS, Math.min(this.JOINT_MAX_RADIUS, radius));
  }

  /**
   * 处理窗口大小变化
   */
  private onResize(): void {
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;

    const dpr = Math.min(window.devicePixelRatio, 2);
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(dpr, dpr);
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.eventBus.off('hand:landmarks');
    window.removeEventListener('resize', () => this.onResize());
    this.pinchIndicator.dispose();
    this.container.removeChild(this.canvas);
  }
}
