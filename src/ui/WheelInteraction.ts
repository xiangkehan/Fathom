/**
 * 轮盘交互控制器
 * 
 * 管理：
 * - 握拳触发轮盘
 * - 手指移动选择工具
 * - 松开确认选择
 */

import type { Landmark } from '../hand/types';
import { calculateSelectedTool, type ToolType } from '../ui/WheelMenu';

/** 轮盘状态 */
export type WheelState = 'hidden' | 'spawning' | 'visible' | 'selecting' | 'closing';

/** 轮盘交互配置 */
export interface WheelInteractionConfig {
  /** 握拳持续时间阈值（ms） */
  fistDurationThreshold: number;
  /** 选择确认延迟（ms） */
  selectionConfirmDelay: number;
  /** 关闭动画时长（ms） */
  closeAnimationDuration: number;
}

/** 默认配置 */
const DEFAULT_WHEEL_INTERACTION_CONFIG: WheelInteractionConfig = {
  fistDurationThreshold: 300,
  selectionConfirmDelay: 200,
  closeAnimationDuration: 200,
};

/** 轮盘交互控制器 */
export class WheelInteractionController {
  private config: WheelInteractionConfig;
  private state: WheelState = 'hidden';
  private selectedToolIndex = 0;
  private wheelCenter: { x: number; y: number } = { x: 0.5, y: 0.5 };
  private confirmedTool: ToolType | null = null;
  private onStateChange?: (state: WheelState) => void;
  private onToolSelect?: (tool: ToolType) => void;
  private selectionTimer: number | null = null;

  constructor(config: Partial<WheelInteractionConfig> = {}) {
    this.config = { ...DEFAULT_WHEEL_INTERACTION_CONFIG, ...config };
  }

  /** 设置状态变化回调 */
  setOnStateChange(callback: (state: WheelState) => void): void {
    this.onStateChange = callback;
  }

  /** 设置工具选择回调 */
  setOnToolSelect(callback: (tool: ToolType) => void): void {
    this.onToolSelect = callback;
  }

  /** 更新交互状态
   * @param isFist 是否握拳
   * @param fistDuration 握拳持续时间
   * @param handPosition 手部位置（归一化坐标），可以为 null
   */
  update(
    isFist: boolean,
    fistDuration: number,
    handPosition: Landmark | null
  ): {
    state: WheelState;
    wheelCenter: { x: number; y: number };
    selectedIndex: number;
    shouldShow: boolean;
  } {
    // 如果没有手部位置，直接返回当前状态
    if (!handPosition) {
      return {
        state: this.state,
        wheelCenter: this.wheelCenter,
        selectedIndex: this.selectedToolIndex,
        shouldShow: this.state !== 'hidden',
      };
    }
    
    switch (this.state) {
      case 'hidden':
        if (isFist && fistDuration >= this.config.fistDurationThreshold) {
          this.spawnWheel(handPosition);
        }
        break;

      case 'visible':
      case 'selecting':
        if (!isFist) {
          // 松开拳头，确认选择
          this.confirmSelection();
        } else {
          // 更新选择
          this.updateSelection(handPosition);
        }
        break;

      case 'closing':
        // 等待关闭动画完成
        break;
    }

    return {
      state: this.state,
      wheelCenter: this.wheelCenter,
      selectedIndex: this.selectedToolIndex,
      shouldShow: this.state !== 'hidden',
    };
  }

  /** 生成轮盘 */
  private spawnWheel(position: Landmark): void {
    this.wheelCenter = { x: position.x, y: position.y };
    this.state = 'spawning';
    this.selectedToolIndex = 0;
    this.confirmedTool = null;
    this.onStateChange?.(this.state);

    // 短暂延迟后显示
    setTimeout(() => {
      if (this.state === 'spawning') {
        this.state = 'visible';
        this.onStateChange?.(this.state);
      }
    }, 100);
  }

  /** 更新选择 */
  private updateSelection(handPosition: Landmark): void {
    const newIndex = calculateSelectedTool(
      handPosition.x,
      handPosition.y,
      this.wheelCenter.x,
      this.wheelCenter.y
    );

    if (newIndex !== this.selectedToolIndex) {
      this.selectedToolIndex = newIndex;
      this.state = 'selecting';
      this.onStateChange?.(this.state);

      // 重置确认计时器
      if (this.selectionTimer !== null) {
        clearTimeout(this.selectionTimer);
      }
    }
  }

  /** 确认选择 */
  private confirmSelection(): void {
    const tools: ToolType[] = ['camera', 'ruler', 'compass'];
    this.confirmedTool = tools[this.selectedToolIndex];

    this.state = 'closing';
    this.onStateChange?.(this.state);

    // 触发选择回调
    if (this.confirmedTool && this.onToolSelect) {
      this.onToolSelect(this.confirmedTool);
    }

    // 关闭动画后隐藏
    setTimeout(() => {
      this.state = 'hidden';
      this.onStateChange?.(this.state);
    }, this.config.closeAnimationDuration);
  }

  /** 强制关闭轮盘 */
  close(): void {
    this.state = 'closing';
    this.onStateChange?.(this.state);

    setTimeout(() => {
      this.state = 'hidden';
      this.onStateChange?.(this.state);
    }, this.config.closeAnimationDuration);
  }

  /** 获取当前选中的工具 */
  getSelectedTool(): ToolType | null {
    return this.confirmedTool;
  }

  /** 获取当前状态 */
  getState(): WheelState {
    return this.state;
  }

  /** 重置 */
  reset(): void {
    this.state = 'hidden';
    this.selectedToolIndex = 0;
    this.confirmedTool = null;
    if (this.selectionTimer !== null) {
      clearTimeout(this.selectionTimer);
      this.selectionTimer = null;
    }
  }
}
