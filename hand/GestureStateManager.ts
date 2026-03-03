/**
 * 手势状态管理器
 * 
 * 统一管理所有手势状态，计算边沿变化，发送独立事件
 * 支持向后兼容：保留原有持续事件，新增 start/end 边沿事件
 */

// 简单的 EventBus 类型定义（避免循环依赖）
type EventBus = {
  emit: (event: string, data: any) => void;
};

import type { HandGestureState } from '../gesture/types';

/**
 * 手势开始事件数据
 */
interface GestureStartData {
  /** 开始手势的手列表 */
  hands: HandGestureState[];
  /** 时间戳 */
  timestamp: number;
}

/**
 * 手势结束事件数据
 */
interface GestureEndData {
  /** 结束手势的手列表 */
  hands: HandGestureState[];
  /** 时间戳 */
  timestamp: number;
}

/**
 * 手势状态管理器
 * 
 * 职责：
 * 1. 维护每种手势的上一帧状态
 * 2. 计算手势边沿（开始/结束）
 * 3. 发送三元事件：start（开始）、持续状态、end（结束）
 */
export class GestureStateManager {
  /** 存储每种手势的上一帧状态 */
  private prevStates = new Map<string, HandGestureState[]>();
  
  /** 事件总线 */
  private eventBus: EventBus;
  
  constructor(eventBus: EventBus) {
    this.eventBus = eventBus;
  }
  
  /**
   * 处理手势状态变化
   * 
   * 对比当前帧和上一帧的状态，检测边沿变化
   * 发送 start/end 独立事件，以及向后兼容的持续状态事件
   * 
   * @param type - 手势类型（如 'pinch', 'fist'）
   * @param currentHands - 当前帧检测到的手势列表
   */
  processGesture(type: string, currentHands: HandGestureState[]): void {
    // 获取上一帧状态
    const prevHands = this.prevStates.get(type) || [];
    const timestamp = Date.now();
    
    // 计算边沿变化
    const started = this.getStarted(prevHands, currentHands);
    const ended = this.getEnded(prevHands, currentHands);
    
    // 发送开始事件（如果有新手势开始）
    if (started.length > 0) {
      this.eventBus.emit(`gesture:${type}:start`, {
        hands: started,
        timestamp
      } as GestureStartData);
    }
    
    // 发送结束事件（如果有手势结束）
    if (ended.length > 0) {
      this.eventBus.emit(`gesture:${type}:end`, {
        hands: ended,
        timestamp
      } as GestureEndData);
    }
    
    // 向后兼容：发送持续状态事件
    // 保持原有格式，让现有消费者继续工作
    this.eventBus.emit(`gesture:${type}`, {
      gestures: currentHands,
      timestamp
    });
    
    // 保存当前状态供下一帧使用
    this.prevStates.set(type, currentHands);
  }
  
  /**
   * 获取开始手势的手
   * 
   * 当前帧有，但上一帧没有的手
   */
  private getStarted(prev: HandGestureState[], curr: HandGestureState[]): HandGestureState[] {
    return curr.filter(current => {
      // 在上一帧中找不到相同 handIndex 的手
      return !prev.some(previous => previous.handIndex === current.handIndex);
    });
  }
  
  /**
   * 获取结束手势的手
   * 
   * 上一帧有，但当前帧没有的手
   */
  private getEnded(prev: HandGestureState[], curr: HandGestureState[]): HandGestureState[] {
    return prev.filter(previous => {
      // 在当前帧中找不到相同 handIndex 的手
      return !curr.some(current => current.handIndex === previous.handIndex);
    });
  }
  
  /**
   * 重置指定手势的状态
   * 
   * 用于工具切换或重置时清除历史状态
   */
  resetGesture(type: string): void {
    this.prevStates.delete(type);
  }
  
  /**
   * 重置所有手势状态
   */
  resetAll(): void {
    this.prevStates.clear();
  }
  
  /**
   * 获取指定手势的当前状态
   * 
   * @returns 当前激活的手列表，如果没有则返回空数组
   */
  getCurrentState(type: string): HandGestureState[] {
    return this.prevStates.get(type) || [];
  }
}

export default GestureStateManager;
