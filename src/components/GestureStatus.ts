/**
 * 手势状态显示组件
 * 
 * 显示左右手的捏合和握拳状态
 * 支持手势优先级：显示强度更高的手势
 * 防抖优化，避免UI频繁更新
 */

import type { Emitter } from 'mitt';
import type { Events } from '../core/EventBus.js';
import type { HandGestureState } from '../../gesture/index.js';

/**
 * 单只手的显示状态
 */
interface HandDisplayState {
  /** 是否检测到手 */
  detected: boolean;
  /** 当前手势类型 */
  gesture: 'none' | 'pinch' | 'fist' | 'indexup';
  /** 手势强度 0-100% */
  strength: number;
  /** 最后更新时间 */
  lastUpdate: number;
}

/**
 * 手势状态组件
 */
export class GestureStatus {
  private eventBus: Emitter<Events>;
  private leftHandElement: HTMLElement;
  private rightHandElement: HTMLElement;

  // 状态缓存
  private leftState: HandDisplayState = {
    detected: false,
    gesture: 'none',
    strength: 0,
    lastUpdate: 0
  };
  private rightState: HandDisplayState = {
    detected: false,
    gesture: 'none',
    strength: 0,
    lastUpdate: 0
  };

  // 防抖配置
  private updateThrottleMs = 100; // 100ms 节流
  private lastRenderTime = 0;

  // 超时配置（检测不到手时的清理）
  private timeoutMs = 500; // 500ms 无数据视为未检测
  private timeoutId: number | null = null;

  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;

    // 获取DOM元素
    const leftEl = document.querySelector('#gesture-status .hand-status.left');
    const rightEl = document.querySelector('#gesture-status .hand-status.right');

    if (!leftEl || !rightEl) {
      throw new Error('[GestureStatus] 找不到手势状态DOM元素');
    }

    this.leftHandElement = leftEl as HTMLElement;
    this.rightHandElement = rightEl as HTMLElement;

    // 绑定事件监听
    this.bindEvents();

    console.log('[GestureStatus] 组件初始化完成');
  }

  /**
   * 绑定事件监听
   */
  private bindEvents(): void {
    // 监听捏合事件
    this.eventBus.on('gesture:pinch', (data) => {
      this.updateFromGestures(data.gestures, 'pinch');
    });

    // 监听握拳事件
    this.eventBus.on('gesture:fist', (data) => {
      this.updateFromGestures(data.gestures, 'fist');
    });

    // 监听伸出食指事件
    this.eventBus.on('gesture:indexup', (data) => {
      this.updateFromIndexUp(data);
    });
  }

  /**
   * 从手势数据更新状态
   */
  private updateFromGestures(
    gestures: HandGestureState[],
    type: 'pinch' | 'fist' | 'indexup'
  ): void {
    const now = Date.now();

    gestures.forEach(gesture => {
      const state = gesture.isLeft ? this.leftState : this.rightState;
      let strength: number;

      if (type === 'pinch') {
        strength = gesture.pinch.strength;
      } else if (type === 'fist') {
        strength = gesture.fist.intensity;
      } else {
        // indexup: 使用食指伸直程度
        strength = gesture.indexUp.indexExtension;
      }

      // 更新状态
      state.detected = true;
      state.lastUpdate = now;

      // 优先级：强度更高的手势
      if (strength > state.strength || state.gesture === 'none') {
        state.gesture = type;
        state.strength = strength;
      }
    });

    // 重置超时计时器
    this.resetTimeout();

    // 节流更新UI
    this.throttledUpdate();
  }

  /**
   * 从伸出食指事件更新状态
   */
  private updateFromIndexUp(data: { handIndex: number; isLeft: boolean }): void {
    const now = Date.now();
    const state = data.isLeft ? this.leftState : this.rightState;

    // 更新状态 - 伸出食指手势，默认强度80%
    state.detected = true;
    state.lastUpdate = now;
    state.gesture = 'indexup';
    state.strength = 0.8; // 伸出食指固定显示80%强度

    // 重置超时计时器
    this.resetTimeout();

    // 节流更新UI
    this.throttledUpdate();
  }

  /**
   * 节流更新UI
   */
  private throttledUpdate(): void {
    const now = Date.now();
    
    if (now - this.lastRenderTime >= this.updateThrottleMs) {
      this.render();
      this.lastRenderTime = now;
    } else {
      // 延迟更新
      setTimeout(() => this.render(), this.updateThrottleMs);
    }
  }

  /**
   * 重置超时计时器
   */
  private resetTimeout(): void {
    if (this.timeoutId !== null) {
      window.clearTimeout(this.timeoutId);
    }

    this.timeoutId = window.setTimeout(() => {
      this.clearUndetectedHands();
    }, this.timeoutMs);
  }

  /**
   * 清理未检测到的手
   */
  private clearUndetectedHands(): void {
    const now = Date.now();

    [this.leftState, this.rightState].forEach(state => {
      if (now - state.lastUpdate > this.timeoutMs) {
        state.detected = false;
        state.gesture = 'none';
        state.strength = 0;
      }
    });

    this.render();
  }

  /**
   * 渲染UI
   */
  private render(): void {
    this.renderHand(this.leftHandElement, this.leftState);
    this.renderHand(this.rightHandElement, this.rightState);
  }

  /**
   * 渲染单只手的状态
   */
  private renderHand(element: HTMLElement, state: HandDisplayState): void {
    const iconEl = element.querySelector('.gesture-icon');
    const textEl = element.querySelector('.gesture-text');

    if (!iconEl || !textEl) return;

    if (!state.detected) {
      iconEl.textContent = '-';
      textEl.textContent = '未检测';
      element.classList.remove('active');
    } else {
      element.classList.add('active');

      switch (state.gesture) {
        case 'pinch':
          iconEl.textContent = '🤏';
          textEl.textContent = `捏合 ${Math.round(state.strength * 100)}%`;
          break;
        case 'fist':
          iconEl.textContent = '✊';
          textEl.textContent = `握拳 ${Math.round(state.strength * 100)}%`;
          break;
        case 'indexup':
          iconEl.textContent = '☝️';
          textEl.textContent = '伸出食指';
          break;
        default:
          iconEl.textContent = '✋';
          textEl.textContent = '检测中';
      }
    }
  }

  /**
   * 销毁组件
   */
  destroy(): void {
    if (this.timeoutId !== null) {
      window.clearTimeout(this.timeoutId);
    }

    // 清理事件监听（mitt 会自动清理）
    console.log('[GestureStatus] 组件已销毁');
  }
}
