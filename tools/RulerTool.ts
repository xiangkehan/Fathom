/**
 * 营造尺工具 (重构版)
 * 
 * 功能：
 * - 双手独立操作两个端点
 * - 引导吸附机制
 * - 端点固定后显示刻度
 * - 支持显示目标建筑图像和测量标记点
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import type { Point } from '../paper/types.js';
import { Z_LAYER_TOOL_MEASUREMENT, Z_LAYER_TOOL_LOADING } from '../src/config/index.js';
import {
  ToolType,
  RulerToolState,
  EndpointState,
  type Endpoint,
  type SnapPoint,
  type HandToolState,
  type RulerMeasurement,
  type YingzaoValue
} from './types.js';
import { YINGZAO_UNITS } from './config.js';

/** 配置常量 */
const CONFIG = {
  /** 端点半径 */
  ENDPOINT_RADIUS: 12,
  /** 加载条半径 */
  LOADING_RADIUS: 16,
  /** 吸附检测半径 */
  SNAP_RADIUS: 30,
  /** 加载时间 (ms) */
  LOADING_DURATION: 1000,
  /** 初始长度比例 (屏幕宽度的百分比) */
  INITIAL_LENGTH_RATIO: 0.2,
  /** 刻度文字偏移 (像素) */
  SCALE_OFFSET: 30,
  /** 端点选择距离阈值 */
  ENDPOINT_SELECT_DISTANCE: 50
};

/**
 * 营造尺工具配置
 */
interface RulerToolConfig {
  eventBus: Emitter<Events>;
  pixelToChi: number;
  onMeasurementComplete?: (measurement: RulerMeasurement) => void;
}

/**
 * 营造尺工具类
 */
export class RulerTool {
  private type = ToolType.RULER;
  private config: RulerToolConfig;
  
  // 核心状态
  private state: RulerToolState = RulerToolState.IDLE;
  
  // 端点
  private endpointA: Endpoint;
  private endpointB: Endpoint;
  
  // 双手状态
  private handStates: Record<number, HandToolState> = {
    0: { fallbackChance: true, owningEndpoint: null },
    1: { fallbackChance: true, owningEndpoint: null }
  };
  
  // 吸附点（从 PaperManager 获取）
  private snapPoints: SnapPoint[] = [];
  
  // 正确答案（从任务获取）
  private correctValue: YingzaoValue | null = null;
  
  // DOM 元素
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  
  // 加载动画
  private loadingAnimationId: number | null = null;
  
  // 图像模块
  private targetImage: HTMLImageElement | null = null;
  private imageLoaded: boolean = false;
  private imageRect: { x: number; y: number; width: number; height: number } | null = null;
  
  constructor(config: RulerToolConfig) {
    this.config = config;
    
    // 初始化端点
    this.endpointA = this.createEndpoint('A');
    this.endpointB = this.createEndpoint('B');
    
    this.createUI();
    console.log('[RulerTool] 初始化完成');
  }
  
  /**
   * 创建端点
   */
  private createEndpoint(id: 'A' | 'B'): Endpoint {
    return {
      id,
      position: { x: 0, y: 0 },
      state: EndpointState.FREE,
      loadingProgress: 0
    };
  }
  
  /**
   * 设置吸附点
   */
  setSnapPoints(points: SnapPoint[]): void {
    this.snapPoints = points;
    console.log('[RulerTool] 吸附点已设置:', points.length, '个点');
  }
  
  /**
   * 设置正确答案
   */
  setCorrectValue(value: YingzaoValue): void {
    this.correctValue = value;
    console.log('[RulerTool] 正确答案已设置:', value);
  }
  
  /**
   * 清除吸附点
   */
  clearSnapPoints(): void {
    this.snapPoints = [];
    this.correctValue = null;
  }
  
  /**
   * 激活工具（基础版本）
   */
  activate(): void {
    this.state = RulerToolState.POSITIONING;
    this.resetEndpoints();
    this.resetHandStates();
    this.showUI();
    this.render();
    console.log('[RulerTool] 工具激活');
  }

  /**
   * 激活工具（带目标图像）
   * 用于测量题场景
   */
  activateWithImage(imageUrl: string, points: Point[]): void {
    this.state = RulerToolState.IDLE;
    this.imageLoaded = false;
    
    // 加载目标图像
    this.targetImage = new Image();
    this.targetImage.onload = () => {
      this.imageLoaded = true;
      
      // 计算图像在屏幕上的位置和尺寸
      this.calculateImageRect();
      
      // 将测量点转换为屏幕坐标作为吸附点
      this.convertPointsToSnapPoints(points);
      
      // 重置端点位置（在图像上方居中）
      this.resetEndpointsOnImage();
      this.resetHandStates();
      
      // 激活工具
      this.state = RulerToolState.POSITIONING;
      this.showUI();
      this.render();
      
      console.log('[RulerTool] 工具激活（带图像）');
    };
    
    this.targetImage.onerror = () => {
      console.error('[RulerTool] 图像加载失败:', imageUrl);
      // 回退到基础激活
      this.activate();
    };
    
    this.targetImage.src = imageUrl;
  }

  /**
   * 计算图像在屏幕上的位置和尺寸
   */
  private calculateImageRect(): void {
    if (!this.targetImage) return;
    
    const screenWidth = window.innerWidth;
    const screenHeight = window.innerHeight;
    
    // 图像占据屏幕宽度的 60%，最大 600px
    const maxWidth = Math.min(screenWidth * 0.6, 600);
    const imgWidth = maxWidth;
    const imgHeight = (imgWidth / this.targetImage.width) * this.targetImage.height;
    
    // 居中显示
    const x = (screenWidth - imgWidth) / 2;
    const y = (screenHeight - imgHeight) / 2;
    
    this.imageRect = { x, y, width: imgWidth, height: imgHeight };
  }

  /**
   * 将相对坐标（0-1）转换为屏幕坐标
   */
  private convertPointsToSnapPoints(points: Point[]): void {
    if (!this.imageRect) return;
    
    this.snapPoints = points.map((point, index) => ({
      markerId: `marker-${index}`,
      position: {
        x: this.imageRect!.x + point.x * this.imageRect!.width,
        y: this.imageRect!.y + point.y * this.imageRect!.height
      }
    }));
    
    console.log('[RulerTool] 吸附点已设置:', this.snapPoints.length, '个点');
  }

  /**
   * 在图像上方重置端点位置
   */
  private resetEndpointsOnImage(): void {
    if (!this.imageRect) {
      this.resetEndpoints();
      return;
    }
    
    // 端点初始位置在图像上方水平分布
    const y = this.imageRect.y - 50; // 图像上方 50px
    const leftX = this.imageRect.x + this.imageRect.width * 0.25;
    const rightX = this.imageRect.x + this.imageRect.width * 0.75;
    
    this.endpointA = {
      id: 'A',
      position: { x: leftX, y },
      state: EndpointState.FREE,
      loadingProgress: 0
    };
    
    this.endpointB = {
      id: 'B',
      position: { x: rightX, y },
      state: EndpointState.FREE,
      loadingProgress: 0
    };
  }
  
  /**
   * 停用工具
   */
  deactivate(): void {
    this.state = RulerToolState.IDLE;
    this.hideUI();
    this.stopLoadingAnimation();
    console.log('[RulerTool] 工具停用');
  }
  
  /**
   * 重置端点到初始位置
   */
  private resetEndpoints(): void {
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const halfLength = (window.innerWidth * CONFIG.INITIAL_LENGTH_RATIO) / 2;
    
    this.endpointA = {
      id: 'A',
      position: { x: centerX - halfLength, y: centerY },
      state: EndpointState.FREE,
      loadingProgress: 0
    };
    
    this.endpointB = {
      id: 'B',
      position: { x: centerX + halfLength, y: centerY },
      state: EndpointState.FREE,
      loadingProgress: 0
    };
  }
  
  /**
   * 重置双手状态
   */
  private resetHandStates(): void {
    this.handStates = {
      0: { fallbackChance: true, owningEndpoint: null },
      1: { fallbackChance: true, owningEndpoint: null }
    };
  }
  
  /**
   * 创建 UI
   */
  private createUI(): void {
    this.container = document.createElement('div');
    this.container.className = 'ruler-tool-container';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: ${Z_LAYER_TOOL_MEASUREMENT};
      display: none;
    `;
    
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'width: 100%; height: 100%;';
    this.container.appendChild(this.canvas);
    
    document.body.appendChild(this.container);
    
    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      this.ctx = ctx;
    }
    
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());
  }
  
  /**
   * 调整 Canvas 尺寸
   */
  private resizeCanvas(): void {
    if (!this.canvas) return;
    
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    
    if (this.ctx) {
      this.ctx.scale(dpr, dpr);
    }
    
    // 重新计算图像位置和吸附点
    if (this.imageLoaded && this.targetImage) {
      this.calculateImageRect();
      // 注意：窗口大小变化时，吸附点位置需要重新设置
      // 但这里我们不改变 snapPoints，因为它们是基于点的
    }
    
    this.render();
  }
  
  /**
   * 显示 UI
   */
  private showUI(): void {
    if (this.container) {
      this.container.style.display = 'block';
    }
    this.render();
  }
  
  /**
   * 隐藏 UI
   */
  private hideUI(): void {
    if (this.container) {
      this.container.style.display = 'none';
    }
  }
  
  /**
   * 捏合开始
   */
  onPinchStart(handIndex: number, position: { x: number; y: number }): void {
    if (this.state === RulerToolState.IDLE) return;
    
    const handState = this.handStates[handIndex];
    
    // 检查是否靠近某个端点
    const nearestEndpoint = this.findNearestEndpoint(position);
    const distance = nearestEndpoint ? this.getDistance(position, nearestEndpoint.position) : Infinity;
    
    if (nearestEndpoint && distance < CONFIG.ENDPOINT_SELECT_DISTANCE) {
      // 靠近端点：锁定该端点
      if (nearestEndpoint.state === EndpointState.FREE) {
        handState.owningEndpoint = nearestEndpoint.id;
        console.log(`[RulerTool] 手 ${handIndex} 控制端点 ${nearestEndpoint.id}`);
      }
    } else if (handState.fallbackChance) {
      // 不在任何端点附近：触发引导吸附
      const targetEndpoint = this.findEndpointForGuidedSnap(handIndex);
      if (targetEndpoint && targetEndpoint.state === EndpointState.FREE) {
        targetEndpoint.position = { ...position };
        handState.owningEndpoint = targetEndpoint.id;
        handState.fallbackChance = false;
        console.log(`[RulerTool] 手 ${handIndex} 引导吸附到端点 ${targetEndpoint.id}`);
      }
    }
    
    this.render();
  }
  
  /**
   * 捏合移动
   */
  onPinchMove(handIndex: number, position: { x: number; y: number }): void {
    if (this.state === RulerToolState.IDLE) return;
    
    const handState = this.handStates[handIndex];
    const endpointId = handState.owningEndpoint;
    
    if (!endpointId) return;
    
    const endpoint = endpointId === 'A' ? this.endpointA : this.endpointB;
    
    // 只有 FREE 状态才能移动
    if (endpoint.state !== EndpointState.FREE) return;
    
    // 更新位置
    endpoint.position = { ...position };
    
    // 检查吸附
    this.checkSnapping(endpoint);
    
    this.render();
  }
  
  /**
   * 捏合结束
   */
  onPinchEnd(handIndex: number): void {
    const handState = this.handStates[handIndex];
    const endpointId = handState.owningEndpoint;
    
    if (endpointId) {
      const endpoint = endpointId === 'A' ? this.endpointA : this.endpointB;
      
      // 如果正在吸附中，开始加载
      if (endpoint.state === EndpointState.SNAPPING) {
        this.startLoadingAnimation(endpoint);
      }
      
      console.log(`[RulerTool] 手 ${handIndex} 释放端点 ${endpointId}`);
    }
    
    handState.owningEndpoint = null;
    this.render();
  }
  
  /**
   * 查找最近的端点
   */
  private findNearestEndpoint(position: { x: number; y: number }): Endpoint | null {
    const distA = this.getDistance(position, this.endpointA.position);
    const distB = this.getDistance(position, this.endpointB.position);
    
    if (distA < distB) {
      return this.endpointA;
    } else if (distB < distA) {
      return this.endpointB;
    }
    return this.endpointA;
  }
  
  /**
   * 为引导吸附找到目标端点
   */
  private findEndpointForGuidedSnap(handIndex: number): Endpoint | null {
    // 找另一个手没有控制的端点
    const otherHandIndex = handIndex === 0 ? 1 : 0;
    const otherHandEndpoint = this.handStates[otherHandIndex].owningEndpoint;
    
    if (otherHandEndpoint === 'A') {
      return this.endpointB;
    } else if (otherHandEndpoint === 'B') {
      return this.endpointA;
    }
    
    // 两只手都没有控制端点，返回 A
    return this.endpointA;
  }
  
  /**
   * 检查吸附
   */
  private checkSnapping(endpoint: Endpoint): void {
    if (endpoint.state !== EndpointState.FREE) return;
    
    for (const snapPoint of this.snapPoints) {
      const distance = this.getDistance(endpoint.position, snapPoint.position);
      
      if (distance <= CONFIG.SNAP_RADIUS) {
        // 吸附到标记点
        endpoint.position = { ...snapPoint.position };
        endpoint.state = EndpointState.SNAPPING;
        endpoint.snappedTo = snapPoint;
        endpoint.loadingProgress = 0;
        
        // 发送吸附事件
        this.config.eventBus.emit('paper:marker:snap', {
          markerId: snapPoint.markerId,
          position: snapPoint.position
        });
        
        console.log(`[RulerTool] 端点 ${endpoint.id} 吸附到标记点 ${snapPoint.markerId}`);
        return;
      }
    }
  }
  
  /**
   * 开始加载动画
   */
  private startLoadingAnimation(endpoint: Endpoint): void {
    if (this.loadingAnimationId) {
      cancelAnimationFrame(this.loadingAnimationId);
    }
    
    const startTime = Date.now();
    
    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / CONFIG.LOADING_DURATION, 1);
      
      endpoint.loadingProgress = progress;
      this.render();
      
      if (progress < 1) {
        this.loadingAnimationId = requestAnimationFrame(animate);
      } else {
        // 加载完成，固定端点
        endpoint.state = EndpointState.FIXED;
        console.log(`[RulerTool] 端点 ${endpoint.id} 已固定`);
        
        // 检查是否两端都已固定
        this.checkBothEndpointsFixed();
      }
    };
    
    this.loadingAnimationId = requestAnimationFrame(animate);
  }
  
  /**
   * 停止加载动画
   */
  private stopLoadingAnimation(): void {
    if (this.loadingAnimationId) {
      cancelAnimationFrame(this.loadingAnimationId);
      this.loadingAnimationId = null;
    }
  }
  
  /**
   * 检查是否两端都已固定
   */
  private checkBothEndpointsFixed(): void {
    if (this.endpointA.state === EndpointState.FIXED && 
        this.endpointB.state === EndpointState.FIXED) {
      this.state = RulerToolState.READY;
      console.log('[RulerTool] 两端都已固定，显示刻度');
      
      // 重置引导吸附机会（验证成功后）
      this.resetHandStates();
      
      this.render();
    }
  }
  
  /**
   * 计算两点距离
   */
  private getDistance(p1: { x: number; y: number }, p2: { x: number; y: number }): number {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
  
  /**
   * 渲染
   */
  private render(): void {
    if (!this.ctx || !this.canvas) return;
    
    const ctx = this.ctx;
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    // 清空画布
    ctx.clearRect(0, 0, width, height);
    
    if (this.state === RulerToolState.IDLE && !this.imageLoaded) return;
    
    // 1. 绘制目标图像（半透明背景）
    if (this.imageLoaded && this.targetImage && this.imageRect) {
      this.drawTargetImage(ctx);
      this.drawSnapMarkers(ctx);
    }
    
    // 2. 绘制连接线
    this.drawLine(ctx);
    
    // 3. 绘制端点
    this.drawEndpoint(ctx, this.endpointA);
    this.drawEndpoint(ctx, this.endpointB);
    
    // 4. 绘制加载条
    if (this.endpointA.state === EndpointState.SNAPPING) {
      this.drawLoadingRing(ctx, this.endpointA);
    }
    if (this.endpointB.state === EndpointState.SNAPPING) {
      this.drawLoadingRing(ctx, this.endpointB);
    }
    
    // 5. 两端固定后显示刻度
    if (this.state === RulerToolState.READY && this.correctValue) {
      this.drawScale(ctx);
    }
  }

  /**
   * 绘制目标图像（半透明背景）
   */
  private drawTargetImage(ctx: CanvasRenderingContext2D): void {
    if (!this.targetImage || !this.imageRect) return;
    
    ctx.save();
    ctx.globalAlpha = 0.5; // 半透明，让用户更关注工具
    ctx.drawImage(
      this.targetImage,
      this.imageRect.x,
      this.imageRect.y,
      this.imageRect.width,
      this.imageRect.height
    );
    ctx.restore();
  }

  /**
   * 绘制吸附点标记（红色脉冲）
   */
  private drawSnapMarkers(ctx: CanvasRenderingContext2D): void {
    for (const snapPoint of this.snapPoints) {
      const { x, y } = snapPoint.position;
      
      // 外圈脉冲效果
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(196, 30, 58, 0.2)';
      ctx.fill();
      
      // 主标记点
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#c41e3a'; // 朱砂红
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      
      // 内圈
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
  }
  
  /**
   * 绘制连接线
   */
  private drawLine(ctx: CanvasRenderingContext2D): void {
    ctx.beginPath();
    ctx.moveTo(this.endpointA.position.x, this.endpointA.position.y);
    ctx.lineTo(this.endpointB.position.x, this.endpointB.position.y);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  
  /**
   * 绘制端点
   */
  private drawEndpoint(ctx: CanvasRenderingContext2D, endpoint: Endpoint): void {
    const { x, y } = endpoint.position;
    const radius = CONFIG.ENDPOINT_RADIUS;
    
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    
    // 根据状态设置颜色
    switch (endpoint.state) {
      case EndpointState.FREE:
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3498db';
        break;
      case EndpointState.SNAPPING:
        ctx.fillStyle = '#f39c12';
        ctx.strokeStyle = '#e67e22';
        break;
      case EndpointState.FIXED:
        ctx.fillStyle = '#27ae60';
        ctx.strokeStyle = '#2ecc71';
        break;
    }
    
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  
  /**
   * 绘制加载环
   */
  private drawLoadingRing(ctx: CanvasRenderingContext2D, endpoint: Endpoint): void {
    const { x, y } = endpoint.position;
    const radius = CONFIG.LOADING_RADIUS;
    const progress = endpoint.loadingProgress;
    
    // 背景环
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(52, 152, 219, 0.3)';
    ctx.lineWidth = 3;
    ctx.stroke();
    
    // 进度环
    if (progress > 0) {
      ctx.beginPath();
      ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.strokeStyle = '#3498db';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  
  /**
   * 绘制刻度
   */
  private drawScale(ctx: CanvasRenderingContext2D): void {
    if (!this.correctValue) return;
    
    // 计算中点
    const midX = (this.endpointA.position.x + this.endpointB.position.x) / 2;
    const midY = (this.endpointA.position.y + this.endpointB.position.y) / 2;
    
    // 格式化刻度文字
    const text = this.formatYingzaoValue(this.correctValue);
    
    // 绘制背景
    ctx.font = '14px sans-serif';
    const metrics = ctx.measureText(text);
    const padding = 8;
    const bgWidth = metrics.width + padding * 2;
    const bgHeight = 24;
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.beginPath();
    ctx.roundRect(midX - bgWidth / 2, midY - CONFIG.SCALE_OFFSET - bgHeight, bgWidth, bgHeight, 4);
    ctx.fill();
    
    // 绘制边框
    ctx.strokeStyle = '#3498db';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    // 绘制文字
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, midX, midY - CONFIG.SCALE_OFFSET - bgHeight / 2);
  }
  
  /**
   * 格式化营造尺值
   */
  private formatYingzaoValue(value: YingzaoValue): string {
    const parts: string[] = [];
    if (value.chi > 0) parts.push(`${value.chi}尺`);
    if (value.cun > 0) parts.push(`${value.cun}寸`);
    if (value.fen > 0 || parts.length === 0) parts.push(`${value.fen}分`);
    return parts.join('');
  }
  
  /**
   * 获取工具类型
   */
  getType(): ToolType {
    return this.type;
  }
  
  /**
   * 获取当前状态
   */
  getState(): RulerToolState {
    return this.state;
  }
  
  /**
   * 销毁工具
   */
  destroy(): void {
    this.deactivate();
    
    window.removeEventListener('resize', () => this.resizeCanvas());
    
    // 清理图像
    this.targetImage = null;
    this.imageLoaded = false;
    this.imageRect = null;
    
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    
    console.log('[RulerTool] 已销毁');
  }
}
