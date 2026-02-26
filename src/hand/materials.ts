/**
 * 手部材质与状态光晕
 * 
 * 根据 AGENTS.md 规范：
 * - 正常：无边缘光
 * - 悬停（工具）：橙色 #FF9F43
 * - 捏合：绿色 #4CAF50
 * - 召唤轮盘：金色 #FFD700
 * - 追踪丢失：1秒渐隐
 */

import * as THREE from 'three';

/** 状态光晕颜色 */
export const GLOW_COLORS = {
  /** 正常：无光晕 */
  NONE: 0x000000,
  /** 悬停（工具）：橙色 */
  HOVER: 0xff9f43,
  /** 捏合：绿色 */
  PINCH: 0x4caf50,
  /** 召唤轮盘：金色 */
  WHEEL: 0xffd700,
  /** 错误/追踪丢失：红色 */
  ERROR: 0xff4444,
} as const;

/** 基础材质颜色：米白色硅胶 */
export const BASE_COLOR = 0xf5f5dc;

/** 光晕强度 */
export const GLOW_INTENSITY = {
  /** 正常：无光晕 */
  NONE: 0,
  /** 低强度光晕 */
  LOW: 0.3,
  /** 中等强度光晕 */
  MEDIUM: 0.5,
  /** 高强度光晕 */
  HIGH: 0.8,
} as const;

/** 手部显示状态 */
export interface HandDisplayState {
  /** 边缘光颜色 */
  glowColor: THREE.ColorRepresentation;
  /** 边缘光强度 */
  glowIntensity: number;
  /** 整体透明度 */
  opacity: number;
  /** 基础颜色 */
  baseColor: THREE.ColorRepresentation;
}

/** 默认显示状态 */
export const DEFAULT_DISPLAY_STATE: HandDisplayState = {
  glowColor: GLOW_COLORS.NONE,
  glowIntensity: GLOW_INTENSITY.NONE,
  opacity: 1,
  baseColor: BASE_COLOR,
};

/** 手部状态类型（与状态机对应） */
export type HandStateType =
  | 'idle'      // 空闲
  | 'tracking'  // 追踪中
  | 'hovering'  // 悬停在工具上
  | 'pinching'  // 捏合中
  | 'wheel'     // 轮盘模式
  | 'lost';     // 追踪丢失

/** 获取状态对应的显示状态 */
export function getDisplayStateForState(
  state: HandStateType
): HandDisplayState {
  switch (state) {
    case 'idle':
    case 'tracking':
      return {
        ...DEFAULT_DISPLAY_STATE,
      };
    case 'hovering':
      return {
        ...DEFAULT_DISPLAY_STATE,
        glowColor: GLOW_COLORS.HOVER,
        glowIntensity: GLOW_INTENSITY.MEDIUM,
      };
    case 'pinching':
      return {
        ...DEFAULT_DISPLAY_STATE,
        glowColor: GLOW_COLORS.PINCH,
        glowIntensity: GLOW_INTENSITY.HIGH,
      };
    case 'wheel':
      return {
        ...DEFAULT_DISPLAY_STATE,
        glowColor: GLOW_COLORS.WHEEL,
        glowIntensity: GLOW_INTENSITY.HIGH,
      };
    case 'lost':
      return {
        ...DEFAULT_DISPLAY_STATE,
        glowColor: GLOW_COLORS.ERROR,
        glowIntensity: GLOW_INTENSITY.LOW,
        opacity: 0,
      };
    default:
      return DEFAULT_DISPLAY_STATE;
  }
}

/** 状态过渡动画管理器 */
export class HandStateAnimator {
  private currentState: HandDisplayState = { ...DEFAULT_DISPLAY_STATE };
  private targetState: HandDisplayState = { ...DEFAULT_DISPLAY_STATE };
  private transitionProgress = 1;
  private transitionDuration = 0.3; // 秒

  /** 设置目标状态 */
  setTargetState(state: HandDisplayState): void {
    if (
      this.targetState.glowColor !== state.glowColor ||
      this.targetState.opacity !== state.opacity
    ) {
      this.targetState = { ...state };
      this.transitionProgress = 0;
    }
  }

  /** 更新动画（每帧调用）
   * @param deltaTime 帧间隔时间（秒）
   */
  update(deltaTime: number): HandDisplayState {
    if (this.transitionProgress >= 1) {
      return this.currentState;
    }

    // 线性插值
    this.transitionProgress = Math.min(
      1,
      this.transitionProgress + deltaTime / this.transitionDuration
    );

    const t = this.transitionProgress;

    // 插值透明度
    this.currentState.opacity = THREE.MathUtils.lerp(
      this.currentState.opacity,
      this.targetState.opacity,
      t
    );

    // 插值光晕颜色
    const currentColor = new THREE.Color(this.currentState.glowColor);
    const targetColor = new THREE.Color(this.targetState.glowColor);
    currentColor.lerp(targetColor, t);
    this.currentState.glowColor = currentColor;

    // 插值光晕强度
    this.currentState.glowIntensity = THREE.MathUtils.lerp(
      this.currentState.glowIntensity,
      this.targetState.glowIntensity,
      t
    );

    return this.currentState;
  }

  /** 立即设置状态（无过渡） */
  setStateImmediate(state: HandDisplayState): void {
    this.currentState = { ...state };
    this.targetState = { ...state };
    this.transitionProgress = 1;
  }

  /** 获取当前状态 */
  getCurrentState(): HandDisplayState {
    return { ...this.currentState };
  }
}

/** 渐隐动画管理器（追踪丢失时使用） */
export class FadeOutAnimator {
  private opacity = 1;
  private isFading = false;
  private fadeDuration = 1; // 1秒渐隐

  /** 开始渐隐 */
  startFadeOut(): void {
    this.isFading = true;
  }

  /** 取消渐隐（恢复显示） */
  cancelFade(): void {
    this.isFading = false;
    this.opacity = 1;
  }

  /** 更新动画
   * @param deltaTime 帧间隔时间（秒）
   */
  update(deltaTime: number): number {
    if (!this.isFading) {
      return this.opacity;
    }

    this.opacity = Math.max(0, this.opacity - deltaTime / this.fadeDuration);
    return this.opacity;
  }

  /** 是否已完全消失 */
  isFullyFaded(): boolean {
    return this.opacity <= 0;
  }

  /** 重置 */
  reset(): void {
    this.opacity = 1;
    this.isFading = false;
  }
}
