/**
 * 营造尺工具 (重构版)
 * 
 * 功能：
 * - 双手独立操作两个端点
 * - 引导吸附机制
 * - 端点固定后显示刻度
 * - 支持吸附点标记显示
 * 
 * 注意：目标建筑图像由 ResearchNoteManager 负责显示
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { Z_LAYER_TOOL_MEASUREMENT } from '../src/config/index.js';
import {
  ToolType,
  RulerToolState,
  EndpointState,
  type Endpoint,
  type HandToolState,
  type RulerMeasurement,
  type YingzaoValue,
  type MeasurementPoint,
  type HitTestResult
} from './types.js';
import { YINGZAO_UNITS } from './config.js';

/** 配置常量 */
const CONFIG = {
  /** 端点半径 */
  ENDPOINT_RADIUS: 12,
  /** 吸附检测半径 */
  SNAP_RADIUS: 30,
  /** 初始长度比例 (屏幕宽度的百分比) */
  INITIAL_LENGTH_RATIO: 0.2,
  /** 端点选择距离阈值 */
  ENDPOINT_SELECT_DISTANCE: 50,
  /** 实时更新节流间隔 (ms) */
  UPDATE_THROTTLE: 50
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
 * 激活配置选项
 */
interface RulerActivateOptions {
  /** 端点初始位置 */
  initialPositions?: [{ x: number; y: number }, { x: number; y: number }];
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
  
  // DOM 元素
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  
  // 实时更新节流
  private lastUpdateTime: number = 0;
  
  // 鼠标交互状态
  private hoveredEndpoint: 'A' | 'B' | null = null;
  private isMouseDragging: boolean = false;
  private mouseDownHandler: ((e: MouseEvent) => void) | null = null;
  private mouseMoveHandler: ((e: MouseEvent) => void) | null = null;
  private mouseUpHandler: ((e: MouseEvent) => void) | null = null;
  
  // DPR 变化监听
  private lastDpr: number = 0;
  private dprQuery: MediaQueryList | null = null;
  private handleDprChangeBound: (() => void) | null = null;
  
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
      state: EndpointState.FREE
    };
  }
  
  /**
   * 激活工具
   * @param options 可选的激活配置
   */
  activate(options?: RulerActivateOptions): void {
    this.state = RulerToolState.POSITIONING;
    
    if (options?.initialPositions) {
      // 使用指定的初始位置
      this.endpointA.position = { ...options.initialPositions[0] };
      this.endpointB.position = { ...options.initialPositions[1] };
    } else {
      // 默认：屏幕中心对称分布
      this.resetEndpoints();
    }
    
    this.resetHandStates();
    this.showUI();
    this.render();
    console.log('[RulerTool] 工具激活');
  }

  /**
   * 停用工具
   */
  deactivate(): void {
    this.state = RulerToolState.IDLE;
    this.hideUI();
    this.lastUpdateTime = 0;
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
      state: EndpointState.FREE
    };
    
    this.endpointB = {
      id: 'B',
      position: { x: centerX + halfLength, y: centerY },
      state: EndpointState.FREE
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
    
    this.bindMouseEvents();
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());
    this.listenDprChange();
  }
  
  /**
   * 绑定鼠标事件
   * 使用 document capture 阶段，只在命中端点时阻止事件传播
   */
  private bindMouseEvents(): void {
    this.mouseDownHandler = (e: MouseEvent) => {
      if (this.state === RulerToolState.IDLE) return;
      if (e.button !== 0) return;
      
      const position = {
        x: e.clientX,
        y: e.clientY
      };
      
      // 检查是否命中端点
      const nearestEndpoint = this.findNearestEndpoint(position);
      const distance = nearestEndpoint ? this.getDistance(position, nearestEndpoint.position) : Infinity;
      
      if (nearestEndpoint && distance < CONFIG.ENDPOINT_SELECT_DISTANCE) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.isMouseDragging = true;
        // 使用 handIndex -1 表示鼠标
        this.onPinchStart(-1, position);
      }
    };
    
    this.mouseMoveHandler = (e: MouseEvent) => {
      if (this.state === RulerToolState.IDLE) return;
      
      const position = {
        x: e.clientX,
        y: e.clientY
      };
      
      if (this.isMouseDragging) {
        e.preventDefault();
        this.onPinchMove(-1, position);
      } else {
        // 检查鼠标悬停在哪个端点上
        const nearestEndpoint = this.findNearestEndpoint(position);
        const distance = nearestEndpoint ? this.getDistance(position, nearestEndpoint.position) : Infinity;
        
        if (nearestEndpoint && distance < CONFIG.ENDPOINT_SELECT_DISTANCE) {
          if (this.hoveredEndpoint !== nearestEndpoint.id) {
            this.hoveredEndpoint = nearestEndpoint.id;
            this.render();
          }
        } else {
          if (this.hoveredEndpoint !== null) {
            this.hoveredEndpoint = null;
            this.render();
          }
        }
      }
    };
    
    this.mouseUpHandler = (e: MouseEvent) => {
      if (!this.isMouseDragging) return;
      
      e.preventDefault();
      this.isMouseDragging = false;
      this.onPinchEnd(-1);
    };
    
    // 使用 capture 阶段监听，确保在事件到达研究笔记前处理
    document.addEventListener('mousedown', this.mouseDownHandler, true);
    document.addEventListener('mousemove', this.mouseMoveHandler);
    document.addEventListener('mouseup', this.mouseUpHandler);
  }
  
  /**
   * 解绑鼠标事件
   */
  private unbindMouseEvents(): void {
    if (this.mouseDownHandler) {
      document.removeEventListener('mousedown', this.mouseDownHandler, true);
    }
    if (this.mouseMoveHandler) {
      document.removeEventListener('mousemove', this.mouseMoveHandler);
    }
    if (this.mouseUpHandler) {
      document.removeEventListener('mouseup', this.mouseUpHandler);
    }
  }
  
  /**
   * 调整 Canvas 尺寸
   */
  private resizeCanvas(): void {
    if (!this.canvas) return;
    
    const dpr = window.devicePixelRatio || 1;
    this.lastDpr = dpr;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    
    if (this.ctx) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.scale(dpr, dpr);
    }
    
    this.render();
  }

  /**
   * 监听 DPR 变化
   */
  private listenDprChange(): void {
    if (this.dprQuery) {
      this.dprQuery.removeEventListener('change', this.handleDprChangeBound!);
    }
    const dpr = window.devicePixelRatio || 1;
    this.lastDpr = dpr;
    this.dprQuery = window.matchMedia(`(resolution: ${dpr}dppx)`);
    this.handleDprChangeBound = () => {
      this.listenDprChange();
      this.resizeCanvas();
    };
    this.dprQuery.addEventListener('change', this.handleDprChangeBound);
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
    
    // 鼠标使用 handIndex -1，不使用 handStates
    if (handIndex === -1) {
      const nearestEndpoint = this.findNearestEndpoint(position);
      if (nearestEndpoint && nearestEndpoint.state === EndpointState.FREE) {
        // 鼠标直接控制端点，使用特殊标识
        (this as any).mouseOwningEndpoint = nearestEndpoint.id;
        console.log(`[RulerTool] 鼠标控制端点 ${nearestEndpoint.id}`);
      }
      this.render();
      return;
    }
    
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
    
    let endpointId: string | null = null;
    
    // 鼠标使用 handIndex -1
    if (handIndex === -1) {
      endpointId = (this as any).mouseOwningEndpoint || null;
    } else {
      const handState = this.handStates[handIndex];
      endpointId = handState.owningEndpoint;
    }
    
    if (!endpointId) return;
    
    const endpoint = endpointId === 'A' ? this.endpointA : this.endpointB;
    
    // 只有 FREE 状态才能移动
    if (endpoint.state !== EndpointState.FREE) return;
    
    // 更新位置
    endpoint.position = { ...position };
    
    // 发射实时更新事件
    this.emitMeasurementUpdate();
    
    this.render();
  }
  
  /**
   * 捏合结束
   */
  onPinchEnd(handIndex: number): void {
    let endpointId: string | null = null;
    
    // 鼠标使用 handIndex -1
    if (handIndex === -1) {
      endpointId = (this as any).mouseOwningEndpoint || null;
      if (endpointId) {
        console.log(`[RulerTool] 鼠标释放端点 ${endpointId}`);
      }
      (this as any).mouseOwningEndpoint = null;
    } else {
      const handState = this.handStates[handIndex];
      endpointId = handState.owningEndpoint;
      
      if (endpointId) {
        console.log(`[RulerTool] 手 ${handIndex} 释放端点 ${endpointId}`);
      }
      
      handState.owningEndpoint = null;
    }
    
    this.render();
  }
  
  /**
   * 检测捏合位置是否命中工具交互元素
   * 用于区域优先级路由，防止操作端点时意外切换题目
   * @param position 屏幕坐标
   * @returns 命中结果，未命中返回 null
   */
  checkHit(position: { x: number; y: number }): HitTestResult | null {
    if (this.state === RulerToolState.IDLE) return null;
    
    // 检测是否命中端点（使用与 onPinchStart 相同的阈值）
    const nearestEndpoint = this.findNearestEndpoint(position);
    if (nearestEndpoint) {
      const distance = this.getDistance(position, nearestEndpoint.position);
      if (distance < CONFIG.ENDPOINT_SELECT_DISTANCE) {
        return {
          hit: true,
          elementType: 'endpoint',
          elementId: nearestEndpoint.id
        };
      }
    }
    
    return null;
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
   * 发射实时测量更新事件（节流控制）
   */
  private emitMeasurementUpdate(): void {
    const now = Date.now();
    if (now - this.lastUpdateTime < CONFIG.UPDATE_THROTTLE) return;
    this.lastUpdateTime = now;
    
    const pixelDistance = this.getDistance(
      this.endpointA.position,
      this.endpointB.position
    );
    
    this.config.eventBus.emit('tool:ruler:measurement:update', {
      pixelDistance,
      endpointA: { ...this.endpointA.position },
      endpointB: { ...this.endpointB.position }
    });
  }
  
  /**
   * 计算测量结果
   */
  private calculateMeasurement(): RulerMeasurement {
    const start: MeasurementPoint = {
      index: 0,
      screen: { ...this.endpointA.position },
      world: { x: this.endpointA.position.x, y: this.endpointA.position.y, z: 0 },
      timestamp: Date.now()
    };
    
    const end: MeasurementPoint = {
      index: 1,
      screen: { ...this.endpointB.position },
      world: { x: this.endpointB.position.x, y: this.endpointB.position.y, z: 0 },
      timestamp: Date.now()
    };
    
    // 计算像素距离
    const pixelDistance = this.getDistance(
      this.endpointA.position,
      this.endpointB.position
    );
    
    // 转换为营造尺数值
    const yingzaoDistance = this.pixelToYingzao(pixelDistance);
    
    return {
      start,
      end,
      pixelDistance,
      yingzaoDistance
    };
  }
  
  /**
   * 像素距离转换为营造尺数值
   */
  private pixelToYingzao(pixelDistance: number): YingzaoValue {
    const totalFen = pixelDistance / this.config.pixelToChi;
    const chi = Math.floor(totalFen / 10);
    const remainingFen = totalFen % 10;
    const cun = Math.floor(remainingFen);
    const fen = Math.round((remainingFen - cun) * 10);
    
    return {
      chi,
      cun,
      fen,
      totalFen: Math.round(totalFen)
    };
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
    
    if (this.state === RulerToolState.IDLE) return;
    
    // 1. 绘制连接线
    this.drawLine(ctx);
    
    // 2. 绘制端点
    this.drawEndpoint(ctx, this.endpointA);
    this.drawEndpoint(ctx, this.endpointB);
    
  }

  /**
   * 绘制连接线
   */
  private drawLine(ctx: CanvasRenderingContext2D): void {
    ctx.beginPath();
    ctx.moveTo(this.endpointA.position.x, this.endpointA.position.y);
    ctx.lineTo(this.endpointB.position.x, this.endpointB.position.y);
    ctx.strokeStyle = '#f5f2eb';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  
  /**
   * 绘制端点
   */
  private drawEndpoint(ctx: CanvasRenderingContext2D, endpoint: Endpoint): void {
    const { x, y } = endpoint.position;
    const radius = CONFIG.ENDPOINT_RADIUS;
    
    // 判断是否被鼠标悬停
    const isHovered = this.hoveredEndpoint === endpoint.id;
    // 判断是否被鼠标或手控制
    const isMouseControlled = (this as any).mouseOwningEndpoint === endpoint.id;
    const isHandControlled = 
      this.handStates[0].owningEndpoint === endpoint.id ||
      this.handStates[1].owningEndpoint === endpoint.id;
    const isControlled = isMouseControlled || isHandControlled;
    
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    
    // 根据状态设置颜色
    switch (endpoint.state) {
      case EndpointState.FREE:
        // 被控制时使用橙色，悬停时使用亮色，其他使用默认色
        if (isControlled) {
          ctx.fillStyle = '#f59e0b';
          ctx.strokeStyle = '#fbbf24';
        } else if (isHovered) {
          ctx.fillStyle = '#6b7280';
          ctx.strokeStyle = '#fbbf24';
        } else {
          ctx.fillStyle = '#4a5c66';
          ctx.strokeStyle = '#ffffff';
        }
        break;
      case EndpointState.FIXED:
        ctx.fillStyle = '#27ae60';
        ctx.strokeStyle = '#2ecc71';
        break;
    }
    
    ctx.fill();
    ctx.lineWidth = isHovered || isControlled ? 3 : 2;
    ctx.stroke();
    
    // 悬停时绘制外圈光晕
    if (isHovered && !isControlled) {
      ctx.beginPath();
      ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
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
   * 获取端点状态（供 ToolManager 查询）
   */
  getEndpointState(): {
    endpointA: { x: number; y: number };
    endpointB: { x: number; y: number };
  } {
    return {
      endpointA: { ...this.endpointA.position },
      endpointB: { ...this.endpointB.position }
    };
  }

  /**
   * 销毁工具
   */
  destroy(): void {
    this.deactivate();
    
    this.unbindMouseEvents();
    window.removeEventListener('resize', () => this.resizeCanvas());
    if (this.dprQuery && this.handleDprChangeBound) {
      this.dprQuery.removeEventListener('change', this.handleDprChangeBound);
    }
    
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    
    console.log('[RulerTool] 已销毁');
  }
}
