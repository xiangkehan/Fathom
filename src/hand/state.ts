/**
 * 手部交互状态机
 * 对应设计文档 Phase 4
 * 
 * 状态流转: IDLE → WHEEL → SPAWN → USING → IDLE
 */

import type { GestureResult, HandType, HandState as HandStateType } from '@/hand/types';
import { HandState, GestureType } from '@/hand/types';
import type { ToolType } from '@/tools/types';

// ============================================================================
// 类型定义
// ============================================================================

/** 状态变更事件 */
export interface StateChangeEvent {
  /** 手部标识 */
  handType: HandType;
  /** 之前的状态 */
  previousState: HandStateType;
  /** 新状态 */
  newState: HandStateType;
  /** 触发的事件 */
  trigger: GestureType | 'TIMEOUT' | 'TOOL_READY' | 'TOOL_DISMISSED';
  /** 选中的工具（仅在 WHEEL → SPAWN 时） */
  selectedTool?: ToolType;
  /** 时间戳 */
  timestamp: number;
}

/** 状态机配置 */
export interface StateMachineConfig {
  /** 轮盘显示超时（毫秒） */
  wheelTimeout: number;
  /** 工具生成时间（毫秒） */
  spawnDuration: number;
}

/** 状态变更监听器 */
export type StateChangeListener = (event: StateChangeEvent) => void;

// ============================================================================
// 默认配置
// ============================================================================

const DEFAULT_CONFIG: StateMachineConfig = {
  wheelTimeout: 5000,  // 5秒无操作关闭轮盘
  spawnDuration: 500,  // 500ms 生成动画
};

// ============================================================================
// HandStateMachine 类
// ============================================================================

/**
 * 单只手的状态机
 */
class HandStateMachine {
  private state: HandStateType = HandState.IDLE;
  private lastStateChange = 0;
  private wheelTimeoutId: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private handType: HandType,
    private config: StateMachineConfig,
    private emitChange: (event: StateChangeEvent) => void
  ) {}

  /**
   * 获取当前状态
   */
  getState(): HandStateType {
    return this.state;
  }

  /**
   * 处理手势事件
   */
  handleGesture(gesture: GestureResult): StateChangeEvent | null {
    const now = performance.now();

    switch (this.state) {
      case HandState.IDLE:
        return this.handleIdle(gesture, now);
      
      case HandState.WHEEL:
        return this.handleWheel(gesture, now);
      
      case HandState.SPAWN:
        return this.handleSpawn(gesture, now);
      
      case HandState.USING:
        return this.handleUsing(gesture, now);
      
      default:
        return null;
    }
  }

  /**
   * IDLE 状态处理
   * 握拳 → 进入 WHEEL（呼出轮盘）
   */
  private handleIdle(gesture: GestureResult, now: number): StateChangeEvent | null {
    if (gesture.type === GestureType.FIST) {
      return this.transition(HandState.WHEEL, GestureType.FIST, now);
    }
    return null;
  }

  /**
   * WHEEL 状态处理
   * 松开拳头 → 选择当前工具，进入 SPAWN
   * （拳头方向选择逻辑在轮盘 UI 中处理）
   */
  private handleWheel(gesture: GestureResult, now: number): StateChangeEvent | null {
    // 握拳松开（手势变为 NONE）→ 选择工具
    if (gesture.type === GestureType.NONE || gesture.type === GestureType.PINCH) {
      // 清除超时计时器
      this.clearWheelTimeout();
      
      // TODO: 从轮盘获取选中的工具
      const selectedTool: ToolType = 'CHISEL_RULER' as ToolType;
      
      return this.transition(HandState.SPAWN, GestureType.NONE, now, selectedTool);
    }
    
    return null;
  }

  /**
   * SPAWN 状态处理
   * 工具生成完成后 → 进入 USING
   */
  private handleSpawn(_gesture: GestureResult, now: number): StateChangeEvent | null {
    // 生成动画完成后自动进入 USING
    if (now - this.lastStateChange >= this.config.spawnDuration) {
      return this.transition(HandState.USING, 'TOOL_READY', now);
    }
    return null;
  }

  /**
   * USING 状态处理
   * 握拳 → 返回 IDLE（收回工具）
   * 或者通过外部调用 dismissTool() 收回工具
   */
  private handleUsing(gesture: GestureResult, now: number): StateChangeEvent | null {
    if (gesture.type === GestureType.FIST) {
      return this.transition(HandState.IDLE, GestureType.FIST, now);
    }
    return null;
  }

  /**
   * 状态转换
   */
  private transition(
    newState: HandStateType,
    trigger: GestureType | 'TIMEOUT' | 'TOOL_READY' | 'TOOL_DISMISSED',
    now: number,
    selectedTool?: ToolType
  ): StateChangeEvent {
    const previousState = this.state;
    this.state = newState;
    this.lastStateChange = now;

    const event: StateChangeEvent = {
      handType: this.handType,
      previousState,
      newState,
      trigger,
      selectedTool,
      timestamp: now,
    };

    this.emitChange(event);
    return event;
  }

  /**
   * 进入 WHEEL 状态时启动超时计时器
   */
  startWheelTimeout(): void {
    this.clearWheelTimeout();
    this.wheelTimeoutId = setTimeout(() => {
      if (this.state === HandState.WHEEL) {
        this.transition(HandState.IDLE, 'TIMEOUT', performance.now());
      }
    }, this.config.wheelTimeout);
  }

  /**
   * 清除轮盘超时计时器
   */
  private clearWheelTimeout(): void {
    if (this.wheelTimeoutId) {
      clearTimeout(this.wheelTimeoutId);
      this.wheelTimeoutId = null;
    }
  }

  /**
   * 外部强制收回工具
   */
  dismissTool(): StateChangeEvent | null {
    if (this.state === HandState.USING || this.state === HandState.SPAWN) {
      this.clearWheelTimeout();
      return this.transition(HandState.IDLE, 'TOOL_DISMISSED', performance.now());
    }
    return null;
  }

  /**
   * 检查 SPAWN 状态是否超时（生成动画完成）
   * 由 DualHandStateMachine.update() 每帧调用
   */
  checkSpawnTimeout(now: number): StateChangeEvent | null {
    if (this.state === HandState.SPAWN) {
      if (now - this.lastStateChange >= this.config.spawnDuration) {
        return this.transition(HandState.USING, 'TOOL_READY', now);
      }
    }
    return null;
  }

  /**
   * 重置状态机
   */
  reset(): void {
    this.clearWheelTimeout();
    this.state = HandState.IDLE;
    this.lastStateChange = 0;
  }
}

// ============================================================================
// DualHandStateMachine 类
// ============================================================================

/**
 * 双手状态机管理器
 * 管理左右手两个独立的状态机
 */
export class DualHandStateMachine {
  private leftHand: HandStateMachine;
  private rightHand: HandStateMachine;
  private listeners: StateChangeListener[] = [];
  private config: StateMachineConfig;

  constructor(config: Partial<StateMachineConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    
    this.leftHand = new HandStateMachine(
      'LEFT' as HandType,
      this.config,
      (event) => this.notifyListeners(event)
    );
    
    this.rightHand = new HandStateMachine(
      'RIGHT' as HandType,
      this.config,
      (event) => this.notifyListeners(event)
    );
  }

  /**
   * 添加状态变更监听器
   */
  addListener(listener: StateChangeListener): void {
    this.listeners.push(listener);
  }

  /**
   * 移除状态变更监听器
   */
  removeListener(listener: StateChangeListener): void {
    const index = this.listeners.indexOf(listener);
    if (index > -1) {
      this.listeners.splice(index, 1);
    }
  }

  /**
   * 通知所有监听器
   */
  private notifyListeners(event: StateChangeEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('状态变更监听器错误:', error);
      }
    }
  }

  /**
   * 处理手势事件
   */
  handleGesture(gesture: GestureResult): StateChangeEvent | null {
    const machine = gesture.handType === 'LEFT' ? this.leftHand : this.rightHand;
    const event = machine.handleGesture(gesture);
    
    // 进入 WHEEL 状态时启动超时
    if (event?.newState === HandState.WHEEL) {
      machine.startWheelTimeout();
    }
    
    return event;
  }

  /**
   * 获取指定手的状态
   */
  getState(handType: HandType): HandStateType {
    return handType === 'LEFT' ? this.leftHand.getState() : this.rightHand.getState();
  }

  /**
   * 获取双手状态
   */
  getStates(): { left: HandStateType; right: HandStateType } {
    return {
      left: this.leftHand.getState(),
      right: this.rightHand.getState(),
    };
  }

  /**
   * 收回指定手的工具
   */
  dismissTool(handType: HandType): StateChangeEvent | null {
    const machine = handType === 'LEFT' ? this.leftHand : this.rightHand;
    return machine.dismissTool();
  }

  /**
   * 更新（用于 SPAWN 状态的自动转换）
   * 需要在 requestAnimationFrame 循环中调用
   */
  update(): void {
    const now = performance.now();

    // 检查左手是否需要从 SPAWN 转换到 USING
    if (this.leftHand.getState() === HandState.SPAWN) {
      this.leftHand.checkSpawnTimeout(now);
    }

    // 检查右手是否需要从 SPAWN 转换到 USING
    if (this.rightHand.getState() === HandState.SPAWN) {
      this.rightHand.checkSpawnTimeout(now);
    }
  }

  /**
   * 重置所有状态机
   */
  reset(): void {
    this.leftHand.reset();
    this.rightHand.reset();
  }
}
