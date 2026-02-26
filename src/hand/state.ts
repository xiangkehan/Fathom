/**
 * 手部状态机
 * 
 * 管理手部交互状态转换：
 * IDLE -> WHEEL (握拳0.3秒)
 * WHEEL -> IDLE (松开握拳)
 * WHEEL -> SPAWN (选择工具)
 * SPAWN -> USING (确认选择)
 * USING -> IDLE (释放工具)
 */

import type { DetectedHand } from './types';

/** 手部状态枚举 */
export enum HandState {
  /** 空闲状态 - 无工具激活 */
  IDLE = 'IDLE',
  /** 轮盘状态 - 显示工具轮盘，等待选择 */
  WHEEL = 'WHEEL',
  /** 召唤状态 - 已选择工具，等待确认 */
  SPAWN = 'SPAWN',
  /** 使用状态 - 正在使用工具 */
  USING = 'USING',
  /** 追踪丢失状态 */
  LOST = 'LOST',
}

/** 工具类型枚举 */
export enum ToolType {
  /** 无工具 */
  NONE = 'NONE',
  /** 营造尺 */
  RULER = 'RULER',
  /** 相机 */
  CAMERA = 'CAMERA',
  /** 罗盘 */
  COMPASS = 'COMPASS',
}

/** 状态转换事件 */
export type StateEvent = 
  | { type: 'FIST_START' }
  | { type: 'FIST_HOLD'; duration: number }
  | { type: 'FIST_RELEASE' }
  | { type: 'TOOL_SELECT'; tool: ToolType }
  | { type: 'PINCH_START' }
  | { type: 'PINCH_RELEASE' }
  | { type: 'TOOL_CONFIRM' }
  | { type: 'TRACKING_LOST' }
  | { type: 'TRACKING_RECOVER' };

/** 状态机上下文 */
export interface StateContext {
  /** 当前状态 */
  state: HandState;
  /** 当前选中的工具 */
  selectedTool: ToolType;
  /** 握拳持续时间（毫秒） */
  fistHoldTime: number;
  /** 捏合持续时间（毫秒） */
  pinchHoldTime: number;
  /** 追踪丢失时间（毫秒） */
  trackingLostTime: number;
  /** 最后更新时间戳 */
  lastUpdateTime: number;
  /** 状态转换历史（用于调试） */
  transitionHistory: Array<{ from: HandState; to: HandState; event: StateEvent['type']; time: number }>;
}

/** 状态机配置 */
export interface StateMachineConfig {
  /** 握拳触发轮盘的持续时间（毫秒） */
  fistTriggerDuration: number;
  /** 捏合确认的持续时间（毫秒） */
  pinchConfirmDuration: number;
  /** 追踪丢失超时时间（毫秒） */
  trackingLostTimeout: number;
  /** 是否保留历史记录 */
  keepHistory: boolean;
  /** 最大历史记录数 */
  maxHistorySize: number;
}

/** 默认配置 */
export const DEFAULT_STATE_MACHINE_CONFIG: StateMachineConfig = {
  fistTriggerDuration: 300, // 0.3秒
  pinchConfirmDuration: 100, // 100ms
  trackingLostTimeout: 1000, // 1秒
  keepHistory: true,
  maxHistorySize: 50,
};

/**
 * 手部状态机
 */
export class HandStateMachine {
  private context: StateContext;
  private config: StateMachineConfig;
  private stateChangeCallbacks: Array<(context: StateContext) => void> = [];
  
  constructor(config: Partial<StateMachineConfig> = {}) {
    this.config = { ...DEFAULT_STATE_MACHINE_CONFIG, ...config };
    this.context = this.createInitialContext();
  }
  
  /** 创建初始上下文 */
  private createInitialContext(): StateContext {
    return {
      state: HandState.IDLE,
      selectedTool: ToolType.NONE,
      fistHoldTime: 0,
      pinchHoldTime: 0,
      trackingLostTime: 0,
      lastUpdateTime: performance.now(),
      transitionHistory: [],
    };
  }
  
  /** 获取当前状态 */
  get state(): HandState {
    return this.context.state;
  }
  
  /** 获取当前工具 */
  get tool(): ToolType {
    return this.context.selectedTool;
  }
  
  /** 获取完整上下文 */
  get contextSnapshot(): Readonly<StateContext> {
    return { ...this.context };
  }
  
  /**
   * 更新状态机
   * 基于手势检测结果更新状态
   */
  update(hand: DetectedHand | null, deltaTime: number): StateContext {
    const now = performance.now();
    const dt = deltaTime || (now - this.context.lastUpdateTime);
    this.context.lastUpdateTime = now;
    
    // 无追踪数据
    if (!hand) {
      this.handleEvent({ type: 'TRACKING_LOST' }, dt);
      return this.context;
    }
    
    // 恢复追踪
    if (this.context.state === HandState.LOST) {
      this.handleEvent({ type: 'TRACKING_RECOVER' }, dt);
    }
    
    const { gesture } = hand;
    
    // 处理握拳
    if (gesture.isFist) {
      this.context.fistHoldTime += dt;
      
      if (this.context.state === HandState.IDLE && this.context.fistHoldTime >= this.config.fistTriggerDuration) {
        this.handleEvent({ type: 'FIST_HOLD', duration: this.context.fistHoldTime }, dt);
      }
    } else {
      if (this.context.fistHoldTime > 0) {
        this.context.fistHoldTime = 0;
        this.handleEvent({ type: 'FIST_RELEASE' }, dt);
      }
    }
    
    // 处理捏合
    if (gesture.isPinching) {
      this.context.pinchHoldTime += dt;
      
      if (this.context.state === HandState.WHEEL) {
        // 在轮盘状态下捏合选择工具
        // 工具选择逻辑由外部UI组件处理
      } else if (this.context.state === HandState.SPAWN && this.context.pinchHoldTime >= this.config.pinchConfirmDuration) {
        this.handleEvent({ type: 'TOOL_CONFIRM' }, dt);
      }
    } else {
      if (this.context.pinchHoldTime > 0) {
        this.context.pinchHoldTime = 0;
        this.handleEvent({ type: 'PINCH_RELEASE' }, dt);
      }
    }
    
    return this.context;
  }
  
  /**
   * 处理状态事件
   */
  handleEvent(event: StateEvent, dt: number): void {
    const prevState = this.context.state;
    
    switch (event.type) {
      case 'FIST_HOLD':
        if (this.context.state === HandState.IDLE) {
          this.transitionTo(HandState.WHEEL);
        }
        break;
        
      case 'FIST_RELEASE':
        if (this.context.state === HandState.WHEEL) {
          // 从轮盘释放，返回空闲或确认选择
          if (this.context.selectedTool !== ToolType.NONE) {
            this.transitionTo(HandState.SPAWN);
          } else {
            this.transitionTo(HandState.IDLE);
          }
        }
        break;
        
      case 'TOOL_SELECT':
        if (this.context.state === HandState.WHEEL) {
          this.context.selectedTool = event.tool;
        }
        break;
        
      case 'PINCH_RELEASE':
        if (this.context.state === HandState.USING) {
          this.transitionTo(HandState.IDLE);
          this.context.selectedTool = ToolType.NONE;
        }
        break;
        
      case 'TOOL_CONFIRM':
        if (this.context.state === HandState.SPAWN) {
          this.transitionTo(HandState.USING);
        }
        break;
        
      case 'TRACKING_LOST':
        this.context.trackingLostTime += dt;
        if (this.context.trackingLostTime >= this.config.trackingLostTimeout) {
          this.transitionTo(HandState.LOST);
        }
        break;
        
      case 'TRACKING_RECOVER':
        this.context.trackingLostTime = 0;
        if (this.context.state === HandState.LOST) {
          this.transitionTo(HandState.IDLE);
        }
        break;
    }
    
    // 记录转换历史
    if (prevState !== this.context.state && this.config.keepHistory) {
      this.recordTransition(prevState, this.context.state, event.type);
    }
    
    // 通知状态变化
    if (prevState !== this.context.state) {
      this.notifyStateChange();
    }
  }
  
  /**
   * 状态转换
   */
  private transitionTo(newState: HandState): void {
    this.context.state = newState;
    
    // 重置相关计时器
    if (newState === HandState.IDLE) {
      this.context.selectedTool = ToolType.NONE;
      this.context.fistHoldTime = 0;
      this.context.pinchHoldTime = 0;
    }
  }
  
  /**
   * 记录状态转换
   */
  private recordTransition(from: HandState, to: HandState, eventType: StateEvent['type']): void {
    this.context.transitionHistory.push({
      from,
      to,
      event: eventType,
      time: performance.now(),
    });
    
    // 限制历史记录大小
    if (this.context.transitionHistory.length > this.config.maxHistorySize) {
      this.context.transitionHistory.shift();
    }
  }
  
  /**
   * 通知状态变化
   */
  private notifyStateChange(): void {
    for (const callback of this.stateChangeCallbacks) {
      callback(this.context);
    }
  }
  
  /**
   * 订阅状态变化
   */
  onStateChange(callback: (context: StateContext) => void): () => void {
    this.stateChangeCallbacks.push(callback);
    return () => {
      const index = this.stateChangeCallbacks.indexOf(callback);
      if (index !== -1) {
        this.stateChangeCallbacks.splice(index, 1);
      }
    };
  }
  
  /**
   * 重置状态机
   */
  reset(): void {
    this.context = this.createInitialContext();
    this.notifyStateChange();
  }
  
  /**
   * 强制选择工具（用于外部控制）
   */
  selectTool(tool: ToolType): void {
    if (this.context.state === HandState.WHEEL) {
      this.handleEvent({ type: 'TOOL_SELECT', tool }, 0);
    }
  }
}

/**
 * 创建状态机实例
 */
export function createHandStateMachine(config?: Partial<StateMachineConfig>): HandStateMachine {
  return new HandStateMachine(config);
}
