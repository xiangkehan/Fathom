/**
 * ValueBubble - 数值气泡组件
 * 
 * 带有状态机的可拖动数值气泡，用于测量题的答案提交
 * 支持视觉反馈、磁性吸附、弹性动画
 */

import { Z_LAYER_TOOL_VALUE_BUBBLE } from '../src/config/index.js';

/** 坐标点 */
interface Point {
  x: number;
  y: number;
}

/** 气泡状态 */
export enum BubbleState {
  HIDDEN = 'hidden',             // 隐藏
  APPEARING = 'appearing',       // 出现动画中
  IDLE = 'idle',                 // 静止等待
  HOVER = 'hover',               // 手指接近
  DRAGGING = 'dragging',         // 拖动中
  NEAR_TARGET = 'near_target',   // 接近填空
  SUBMITTING = 'submitting',     // 提交动画中
  RETURNING = 'returning',       // 弹回动画中
  DISAPPEARING = 'disappearing'  // 消失动画中
}

/** 气泡配置 */
export interface ValueBubbleConfig {
  value: number;
  unit: string;
  position: Point;
  blankId: string;
  magneticThreshold?: number;     // 磁性吸附阈值（像素）
  hoverThreshold?: number;        // 悬停检测阈值（像素）
}

/** 目标区域 */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** 事件回调 */
export interface ValueBubbleCallbacks {
  /** 提交回调，返回 true 表示提交成功，false 表示提交失败（触发弹回） */
  onSubmit?: (blankId: string, value: number) => boolean;
  onCancel?: () => void;
  onStateChange?: (from: BubbleState, to: BubbleState) => void;
  onCheckTarget?: (blankId: string, position: Point) => boolean;
  onGetTargetRect?: (blankId: string) => Rect | null;
}

/**
 * 数值气泡类
 * 
 * 状态机驱动的可拖动数值气泡
 */
export class ValueBubble {
  // DOM 元素
  private element: HTMLElement | null = null;
  private valueElement: HTMLElement | null = null;
  private unitElement: HTMLElement | null = null;
  
  // 状态
  private state: BubbleState = BubbleState.HIDDEN;
  private previousState: BubbleState = BubbleState.HIDDEN;
  
  // 数据
  private value: number = 0;
  private unit: string = '';
  private blankId: string = '';
  
  // 位置
  private position: Point = { x: 0, y: 0 };
  private homePosition: Point = { x: 0, y: 0 };      // 初始位置（回弹目标）
  private dragOffset: Point = { x: 0, y: 0 };        // 拖动偏移量
  
  // 配置
  private config = {
    magneticThreshold: 80,      // 磁性吸附阈值
    hoverThreshold: 60,         // 悬停检测阈值
    snapStrength: 0.3,          // 吸附力度 (0-1)
    animationDuration: 300      // 动画持续时间(ms)
  };
  
  // 回调
  private callbacks: ValueBubbleCallbacks = {};
  
  // 动画定时器
  private animationTimer: number | null = null;
  
  // 拖动状态
  private draggingHandIndex: number | null = null;
  
  // 鼠标拖动状态
  private isMouseDragging: boolean = false;
  
  // 鼠标事件处理器（用于解绑）
  private mouseDownHandler: ((e: MouseEvent) => void) | null = null;
  private mouseMoveHandler: ((e: MouseEvent) => void) | null = null;
  private mouseUpHandler: ((e: MouseEvent) => void) | null = null;
  
  /**
   * 创建数值气泡
   */
  constructor(callbacks?: ValueBubbleCallbacks) {
    this.callbacks = callbacks || {};
    this.createElement();
  }
  
  /**
   * 创建 DOM 元素
   */
  private createElement(): void {
    this.element = document.createElement('div');
    this.element.className = 'value-bubble';
    this.element.style.cssText = `
      position: fixed;
      z-index: ${Z_LAYER_TOOL_VALUE_BUBBLE};
      pointer-events: auto;
      cursor: grab;
      opacity: 0;
      visibility: hidden;
      transform: translate(-50%, -50%) scale(0.8);
      transition: none;
    `;
    
    // 创建内部结构
    const content = document.createElement('div');
    content.className = 'value-bubble-content';
    
    this.valueElement = document.createElement('span');
    this.valueElement.className = 'value-bubble-value';
    
    this.unitElement = document.createElement('span');
    this.unitElement.className = 'value-bubble-unit';
    
    content.appendChild(this.valueElement);
    content.appendChild(this.unitElement);
    this.element.appendChild(content);
    
    document.body.appendChild(this.element);
    
    // 绑定鼠标事件
    this.bindMouseEvents();
  }
  
  /**
   * 绑定鼠标事件
   */
  private bindMouseEvents(): void {
    if (!this.element) return;
    
    this.mouseDownHandler = (e: MouseEvent) => {
      // 只有左键可以拖动
      if (e.button !== 0) return;
      
      // 检查状态是否允许拖动
      if (this.state !== BubbleState.IDLE && this.state !== BubbleState.HOVER) {
        return;
      }
      
      e.preventDefault();
      
      // 使用 handIndex -1 表示鼠标
      const mousePos = { x: e.clientX, y: e.clientY };
      const hit = this.onPinchStart(-1, mousePos);
      
      if (hit) {
        this.isMouseDragging = true;
      }
    };
    
    this.mouseMoveHandler = (e: MouseEvent) => {
      if (!this.isMouseDragging) {
        // 未拖动时，检查悬停效果
        if (this.state === BubbleState.IDLE || this.state === BubbleState.HOVER) {
          this.updateHover({ x: e.clientX, y: e.clientY });
        }
        return;
      }
      
      e.preventDefault();
      const mousePos = { x: e.clientX, y: e.clientY };
      this.onPinchMove(-1, mousePos);
    };
    
    this.mouseUpHandler = (e: MouseEvent) => {
      if (!this.isMouseDragging) return;
      
      e.preventDefault();
      this.isMouseDragging = false;
      this.onPinchEnd(-1);
    };
    
    this.element.addEventListener('mousedown', this.mouseDownHandler);
    document.addEventListener('mousemove', this.mouseMoveHandler);
    document.addEventListener('mouseup', this.mouseUpHandler);
  }
  
  /**
   * 解绑鼠标事件
   */
  private unbindMouseEvents(): void {
    if (this.mouseDownHandler && this.element) {
      this.element.removeEventListener('mousedown', this.mouseDownHandler);
    }
    if (this.mouseMoveHandler) {
      document.removeEventListener('mousemove', this.mouseMoveHandler);
    }
    if (this.mouseUpHandler) {
      document.removeEventListener('mouseup', this.mouseUpHandler);
    }
  }
  
  /**
   * 显示气泡
   */
  show(config: ValueBubbleConfig): void {
    console.log(`[ValueBubble] show called - value: ${config.value}, unit: ${config.unit}, position: (${config.position.x.toFixed(1)}, ${config.position.y.toFixed(1)})`);
    console.log(`[ValueBubble] 当前状态: ${this.state}`);
    
    if (this.state !== BubbleState.HIDDEN) {
      console.log(`[ValueBubble] 状态不是 HIDDEN，先调用 hide()`);
      this.hide();
    }
    
    this.value = config.value;
    this.unit = config.unit;
    this.blankId = config.blankId;
    this.position = { ...config.position };
    this.homePosition = { ...config.position };
    
    console.log(`[ValueBubble] 设置位置: (${this.position.x.toFixed(1)}, ${this.position.y.toFixed(1)}), hoverThreshold: ${this.config.hoverThreshold}px`);
    
    if (config.magneticThreshold !== undefined) {
      this.config.magneticThreshold = config.magneticThreshold;
    }
    if (config.hoverThreshold !== undefined) {
      this.config.hoverThreshold = config.hoverThreshold;
    }
    
    // 更新显示内容
    this.updateContent();
    this.updatePosition();
    
    // 进入出现状态
    this.transitionTo(BubbleState.APPEARING);
  }
  
  /**
   * 隐藏气泡
   */
  hide(): void {
    if (this.state === BubbleState.HIDDEN) return;
    
    this.transitionTo(BubbleState.DISAPPEARING);
  }
  
  /**
   * 更新显示数值
   */
  updateValue(value: number): void {
    this.value = value;
    this.updateContent();
  }

  /**
   * 返回到指定位置（弹回动画）
   */
  returnTo(position: Point): void {
    if (!this.element) return;
    
    this.element.style.transition = 'all 0.3s cubic-bezier(0.68, -0.55, 0.265, 1.55)';
    this.element.style.left = `${position.x}px`;
    this.element.style.top = `${position.y}px`;
    
    setTimeout(() => {
      if (this.element) {
        this.element.style.transition = 'transform 0.1s ease';
      }
    }, 300);
    
    this.position = { ...position };
  }
  
  /**
   * 立即销毁
   */
  destroy(): void {
    this.clearAnimationTimer();
    this.unbindMouseEvents();
    
    if (this.element && this.element.parentNode) {
      this.element.parentNode.removeChild(this.element);
    }
    
    this.element = null;
    this.valueElement = null;
    this.unitElement = null;
    this.state = BubbleState.HIDDEN;
  }
  
  /**
   * 捏合开始 - 检查是否命中气泡
   * @param handIndex - 手索引
   * @param position - 捏合位置（屏幕坐标）
   * @returns 是否命中并进入拖动状态
   */
  onPinchStart(handIndex: number, position: Point): boolean {
    console.log(`[ValueBubble] onPinchStart called - handIndex: ${handIndex}, position: (${position.x.toFixed(1)}, ${position.y.toFixed(1)})`);
    console.log(`[ValueBubble] 当前状态: ${this.state}, 当前拖动手: ${this.draggingHandIndex}`);
    console.log(`[ValueBubble] 气泡位置: (${this.position.x.toFixed(1)}, ${this.position.y.toFixed(1)})`);
    
    // 如果已有手在拖动，忽略其他手（鼠标和手可以共存，但鼠标只能同时操作一个）
    if (this.draggingHandIndex !== null && this.draggingHandIndex !== handIndex) {
      // 鼠标和手同时操作：如果鼠标在拖动，忽略手势；如果手在拖动，忽略鼠标
      if (handIndex === -1 || this.draggingHandIndex === -1) {
        console.log(`[ValueBubble] 已有手/鼠标在拖动，忽略手 ${handIndex}`);
        return false;
      }
      console.log(`[ValueBubble] 已有手 ${this.draggingHandIndex} 在拖动，忽略手 ${handIndex}`);
      return false;
    }
    
    if (this.state !== BubbleState.IDLE && this.state !== BubbleState.HOVER) {
      console.log(`[ValueBubble] 状态检查失败 - 当前状态: ${this.state}，需要 IDLE 或 HOVER`);
      return false;
    }
    
    const distance = this.getDistance(position, this.position);
    console.log(`[ValueBubble] 计算距离 - 捏合位置到气泡中心: ${distance.toFixed(1)}px`);
    console.log(`[ValueBubble] 命中阈值: ${this.config.hoverThreshold}px`);
    
    if (distance < this.config.hoverThreshold) {
      // 记录拖动的手
      this.draggingHandIndex = handIndex;
      
      // 计算拖动偏移量
      this.dragOffset = {
        x: this.position.x - position.x,
        y: this.position.y - position.y
      };
      
      console.log(`[ValueBubble] ✓ 命中！距离 ${distance.toFixed(1)}px < ${this.config.hoverThreshold}px`);
      console.log(`[ValueBubble] 记录拖动手: ${handIndex}, 偏移量: (${this.dragOffset.x.toFixed(1)}, ${this.dragOffset.y.toFixed(1)})`);
      
      this.transitionTo(BubbleState.DRAGGING);
      console.log(`[ValueBubble] 状态已变为 DRAGGING`);
      return true;
    }
    
    console.log(`[ValueBubble] ✗ 未命中 - 距离 ${distance.toFixed(1)}px >= ${this.config.hoverThreshold}px`);
    return false;
  }
  
  /**
   * 捏合移动
   * @param handIndex - 手索引
   * @param position - 捏合位置（屏幕坐标）
   */
  onPinchMove(handIndex: number, position: Point): void {
    // 只响应当前拖动的手
    if (handIndex !== this.draggingHandIndex) {
      console.log(`[ValueBubble] onPinchMove 忽略 - 手 ${handIndex} 不是当前拖动手 ${this.draggingHandIndex}`);
      return;
    }
    
    if (this.state !== BubbleState.DRAGGING && this.state !== BubbleState.NEAR_TARGET) {
      console.log(`[ValueBubble] onPinchMove 跳过 - 状态 ${this.state} 不符合`);
      return;
    }
    
    // 计算新位置（应用偏移量）
    let newPosition: Point = {
      x: position.x + this.dragOffset.x,
      y: position.y + this.dragOffset.y
    };
    
    // 检查是否接近目标（通过回调实时获取目标位置）
    const isNearTarget = this.checkNearTarget(newPosition);

    if (isNearTarget && this.state !== BubbleState.NEAR_TARGET) {
      this.transitionTo(BubbleState.NEAR_TARGET);
    } else if (!isNearTarget && this.state === BubbleState.NEAR_TARGET) {
      this.transitionTo(BubbleState.DRAGGING);
    }

    // 如果在接近目标状态，应用磁性吸附
    if (this.state === BubbleState.NEAR_TARGET) {
      const targetRect = this.callbacks.onGetTargetRect?.(this.blankId);
      if (targetRect) {
        const targetCenter = {
          x: (targetRect.left + targetRect.right) / 2,
          y: (targetRect.top + targetRect.bottom) / 2
        };
        newPosition = this.applyMagneticPull(newPosition, targetCenter);
      }
    }
    
    this.position = newPosition;
    this.updatePosition();
  }
  
  /**
   * 捏合结束
   * @param handIndex - 手索引
   */
  onPinchEnd(handIndex: number): void {
    console.log(`[ValueBubble] onPinchEnd called - handIndex: ${handIndex}, 当前拖动手: ${this.draggingHandIndex}, 状态: ${this.state}`);
    
    // 只响应当前拖动的手
    if (handIndex !== this.draggingHandIndex) {
      console.log(`[ValueBubble] onPinchEnd 忽略 - 手 ${handIndex} 不是当前拖动手`);
      return;
    }
    
    if (this.state !== BubbleState.DRAGGING && this.state !== BubbleState.NEAR_TARGET) {
      console.log(`[ValueBubble] onPinchEnd 跳过 - 状态 ${this.state} 不符合`);
      return;
    }
    
    // 清除拖动状态
    this.draggingHandIndex = null;
    console.log(`[ValueBubble] 已清除拖动状态`);
    
    // 检查是否在目标区域内
    const isOverTarget = this.isOverTarget();
    console.log(`[ValueBubble] 检查是否在目标区域: ${isOverTarget}`);
    
    if (isOverTarget) {
      console.log(`[ValueBubble] 在目标区域内，进入 SUBMITTING 状态`);
      this.transitionTo(BubbleState.SUBMITTING);
    } else {
      console.log(`[ValueBubble] 不在目标区域，进入 RETURNING 状态`);
      this.transitionTo(BubbleState.RETURNING);
    }
  }
  
  /**
   * 更新悬停状态（手指接近但未捏合）
   */
  updateHover(handPosition: Point): void {
    if (this.state !== BubbleState.IDLE && this.state !== BubbleState.HOVER) {
      return;
    }
    
    const distance = this.getDistance(handPosition, this.position);
    const isHovering = distance < this.config.hoverThreshold;
    
    if (isHovering && this.state !== BubbleState.HOVER) {
      this.transitionTo(BubbleState.HOVER);
    } else if (!isHovering && this.state !== BubbleState.IDLE) {
      this.transitionTo(BubbleState.IDLE);
    }
  }
  
  /**
   * 状态转换
   */
  private transitionTo(newState: BubbleState): void {
    if (this.state === newState) return;
    
    this.previousState = this.state;
    
    // 退出当前状态
    this.exitState(this.state);
    
    // 进入新状态
    this.state = newState;
    this.enterState(newState);
    
    // 触发回调
    this.callbacks.onStateChange?.(this.previousState, newState);
  }
  
  /**
   * 进入状态
   */
  private enterState(state: BubbleState): void {
    if (!this.element) return;
    
    // 更新 CSS 类
    this.element.className = `value-bubble state-${state}`;
    
    switch (state) {
      case BubbleState.APPEARING:
        this.enterAppearingState();
        break;
      case BubbleState.IDLE:
        this.enterIdleState();
        break;
      case BubbleState.HOVER:
        this.enterHoverState();
        break;
      case BubbleState.DRAGGING:
        this.enterDraggingState();
        break;
      case BubbleState.NEAR_TARGET:
        this.enterNearTargetState();
        break;
      case BubbleState.SUBMITTING:
        this.enterSubmittingState();
        break;
      case BubbleState.RETURNING:
        this.enterReturningState();
        break;
      case BubbleState.DISAPPEARING:
        this.enterDisappearingState();
        break;
    }
  }
  
  /**
   * 退出状态
   */
  private exitState(state: BubbleState): void {
    this.clearAnimationTimer();
  }
  
  /**
   * 进入出现状态
   */
  private enterAppearingState(): void {
    if (!this.element) return;
    
    this.element.style.opacity = '1';
    this.element.style.visibility = 'visible';
    this.element.style.transform = 'translate(-50%, -50%) scale(1)';
    
    // 动画完成后进入 IDLE
    this.animationTimer = window.setTimeout(() => {
      this.transitionTo(BubbleState.IDLE);
    }, this.config.animationDuration);
  }
  
  /**
   * 进入静止状态
   */
  private enterIdleState(): void {
    if (!this.element) return;
    
    this.element.style.transform = 'translate(-50%, -50%) scale(1)';
    this.element.style.boxShadow = '0 4px 12px rgba(245, 158, 11, 0.3)';
    this.element.style.cursor = 'grab';
  }
  
  /**
   * 进入悬停状态
   */
  private enterHoverState(): void {
    if (!this.element) return;
    
    this.element.style.transform = 'translate(-50%, -50%) scale(1.1)';
    this.element.style.boxShadow = '0 6px 20px rgba(245, 158, 11, 0.5)';
    this.element.style.cursor = 'grab';
  }
  
  /**
   * 进入拖动状态
   */
  private enterDraggingState(): void {
    if (!this.element) return;
    
    this.element.style.transform = 'translate(-50%, -50%) scale(1.15)';
    this.element.style.boxShadow = '0 8px 24px rgba(245, 158, 11, 0.6)';
    this.element.style.transition = 'none';
    this.element.style.cursor = 'grabbing';
    
    // 发射拖动开始事件，通知外部系统（如研究笔记管理器）
    const event = new CustomEvent('valuebubble:drag:start', {
      detail: { blankId: this.blankId, value: this.value }
    });
    document.dispatchEvent(event);
  }
  
  /**
   * 进入接近目标状态
   */
  private enterNearTargetState(): void {
    if (!this.element) return;
    
    this.element.style.transform = 'translate(-50%, -50%) scale(1.2)';
    this.element.style.boxShadow = '0 8px 24px rgba(34, 197, 94, 0.6)';
    this.element.style.cursor = 'grabbing';
    
    // 触发目标高亮（通过事件）
    this.emitTargetHighlight(true);
  }
  
  /**
   * 进入提交状态
   */
  private enterSubmittingState(): void {
    if (!this.element) return;

    // 通过回调实时获取目标区域
    const targetRect = this.callbacks.onGetTargetRect?.(this.blankId);
    if (!targetRect) return;

    // 飞向目标中心
    const targetCenter = {
      x: (targetRect.left + targetRect.right) / 2,
      y: (targetRect.top + targetRect.bottom) / 2
    };

    this.element.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    this.element.style.transform = 'translate(-50%, -50%) scale(0.5)';
    this.element.style.opacity = '0';

    this.position = targetCenter;
    this.updatePosition();

    // 触发提交回调，根据返回值决定成功或弹回
    this.animationTimer = window.setTimeout(() => {
      const success = this.callbacks.onSubmit?.(this.blankId, this.value) ?? false;
      if (success) {
        this.transitionTo(BubbleState.HIDDEN);
      } else {
        // 提交失败，触发红色闪烁并弹回
        this.flashRed();
        this.transitionTo(BubbleState.RETURNING);
      }
    }, 300);
  }

  /**
   * 红色闪烁动画
   */
  private flashRed(): void {
    if (!this.element) return;

    const content = this.element.querySelector('.value-bubble-content') as HTMLElement;
    if (!content) return;

    content.style.transition = 'background-color 0.15s ease';
    content.style.backgroundColor = '#ef4444';

    window.setTimeout(() => {
      if (content) {
        content.style.backgroundColor = '';
      }
    }, 200);
  }
  
  /**
   * 进入回弹状态
   */
  private enterReturningState(): void {
    if (!this.element) return;

    // 弹回初始位置
    this.position = { ...this.homePosition };
    this.updatePosition();

    // 重置透明度和可见性（提交时可能被设为 opacity: 0）
    this.element.style.opacity = '1';
    this.element.style.visibility = 'visible';

    this.element.style.transition = 'all 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55)';
    this.element.style.transform = 'translate(-50%, -50%) scale(1)';

    // 恢复默认阴影和光标
    this.element.style.boxShadow = '0 4px 12px rgba(245, 158, 11, 0.3)';
    this.element.style.cursor = 'grab';

    this.animationTimer = window.setTimeout(() => {
      this.transitionTo(BubbleState.IDLE);
    }, 400);
  }
  
  /**
   * 进入消失状态
   */
  private enterDisappearingState(): void {
    if (!this.element) return;
    
    this.element.style.transition = 'all 0.2s ease';
    this.element.style.opacity = '0';
    this.element.style.transform = 'translate(-50%, -50%) scale(0.8)';
    
    this.animationTimer = window.setTimeout(() => {
      this.element!.style.visibility = 'hidden';
      this.callbacks.onCancel?.();
    }, 200);
  }
  
  /**
   * 更新显示内容
   */
  private updateContent(): void {
    if (this.valueElement) {
      this.valueElement.textContent = this.value.toFixed(1);
    }
    if (this.unitElement) {
      this.unitElement.textContent = this.unit;
    }
  }
  
  /**
   * 更新位置
   */
  private updatePosition(): void {
    if (!this.element) return;
    
    this.element.style.left = `${this.position.x}px`;
    this.element.style.top = `${this.position.y}px`;
  }
  
  /**
   * 计算两点距离
   */
  private getDistance(a: Point, b: Point): number {
    return Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
  }
  
  /**
   * 检查是否接近目标（通过回调实时获取目标位置）
   */
  private checkNearTarget(position: Point): boolean {
    const targetRect = this.callbacks.onGetTargetRect?.(this.blankId);
    if (!targetRect) return false;

    const targetCenter = {
      x: (targetRect.left + targetRect.right) / 2,
      y: (targetRect.top + targetRect.bottom) / 2
    };

    const distance = this.getDistance(position, targetCenter);
    return distance < this.config.magneticThreshold;
  }
  
  /**
   * 检查是否在目标区域内（通过回调实时判断）
   */
  private isOverTarget(): boolean {
    return this.callbacks.onCheckTarget?.(this.blankId, this.position) ?? false;
  }
  
  /**
   * 应用磁性吸附
   */
  private applyMagneticPull(position: Point, target: Point): Point {
    const strength = this.config.snapStrength;
    
    return {
      x: position.x + (target.x - position.x) * strength,
      y: position.y + (target.y - position.y) * strength
    };
  }
  
  /**
   * 触发目标高亮
   */
  private emitTargetHighlight(highlight: boolean): void {
    // 创建自定义事件
    const event = new CustomEvent('valuebubble:target:highlight', {
      detail: { blankId: this.blankId, highlight }
    });
    document.dispatchEvent(event);
  }
  
  /**
   * 清除动画定时器
   */
  private clearAnimationTimer(): void {
    if (this.animationTimer !== null) {
      clearTimeout(this.animationTimer);
      this.animationTimer = null;
    }
  }
  
  /**
   * 获取当前状态
   */
  getState(): BubbleState {
    return this.state;
  }
  
  /**
   * 获取当前位置
   */
  getPosition(): Point {
    return { ...this.position };
  }
  
  /**
   * 是否在拖动中
   */
  isDragging(): boolean {
    return this.state === BubbleState.DRAGGING || this.state === BubbleState.NEAR_TARGET;
  }
  
  /**
   * 是否可见
   */
  isVisible(): boolean {
    return this.state !== BubbleState.HIDDEN && this.state !== BubbleState.DISAPPEARING;
  }
}
