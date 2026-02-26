/**
 * 捏合手势检测
 * 
 * 根据 AGENTS.md 规范：
 * - 检测拇指尖(4) + 食指尖(8) 距离
 * - 触发阈值：0.05（归一化坐标）
 * - 持续时间：100ms
 * - 释放阈值：0.08
 */

import type { Landmark, GestureState } from '../types';
import { LandmarkIndex } from '../types';

/** 捏合检测配置 */
export interface PinchConfig {
  /** 触发阈值（归一化坐标距离） */
  threshold: number;
  /** 释放阈值（归一化坐标距离） */
  releaseThreshold: number;
  /** 持续时间（毫秒） */
  duration: number;
}

/** 默认捏合配置 */
export const DEFAULT_PINCH_CONFIG: PinchConfig = {
  threshold: 0.05,
  releaseThreshold: 0.08,
  duration: 100,
};

/** 计算两个关键点之间的距离 */
function distance(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  // 使用XY平面距离（忽略Z轴）
  return Math.sqrt(dx * dx + dy * dy);
}

/** 计算捏合点位置（拇指尖与食指尖中点） */
function calculatePinchPoint(
  thumbTip: Landmark,
  indexTip: Landmark
): Landmark {
  return {
    x: (thumbTip.x + indexTip.x) / 2,
    y: (thumbTip.y + indexTip.y) / 2,
    z: (thumbTip.z + indexTip.z) / 2,
  };
}

/** 捏合检测器状态 */
interface PinchDetectorState {
  /** 是否正在捏合 */
  isPinching: boolean;
  /** 捏合开始时间 */
  pinchStartTime: number;
  /** 当前捏合强度 0-1 */
  pinchStrength: number;
  /** 捏合点位置 */
  pinchPoint: Landmark | null;
  /** 是否已触发（持续时间满足） */
  triggered: boolean;
}

/** 捏合检测器 */
export class PinchDetector {
  private config: PinchConfig;
  private state: PinchDetectorState = {
    isPinching: false,
    pinchStartTime: 0,
    pinchStrength: 0,
    pinchPoint: null,
    triggered: false,
  };

  constructor(config: Partial<PinchConfig> = {}) {
    this.config = { ...DEFAULT_PINCH_CONFIG, ...config };
  }

  /** 检测捏合手势
   * @param landmarks 21个关键点
   * @param timestamp 当前时间戳（毫秒）
   * @returns 捏合状态
   */
  detect(landmarks: Landmark[], timestamp: number): GestureState {
    const thumbTip = landmarks[LandmarkIndex.THUMB_TIP];
    const indexTip = landmarks[LandmarkIndex.INDEX_TIP];

    if (!thumbTip || !indexTip) {
      return this.createGestureState(false, 0);
    }

    const dist = distance(thumbTip, indexTip);

    // 计算捏合强度（距离越小，强度越高）
    const strength = Math.max(0, 1 - dist / this.config.releaseThreshold);

    // 检测捏合开始
    if (!this.state.isPinching && dist < this.config.threshold) {
      this.state.isPinching = true;
      this.state.pinchStartTime = timestamp;
      this.state.pinchPoint = calculatePinchPoint(thumbTip, indexTip);
      this.state.triggered = false;
    }

    // 检测捏合结束
    if (this.state.isPinching && dist > this.config.releaseThreshold) {
      this.state.isPinching = false;
      this.state.pinchStartTime = 0;
      this.state.pinchPoint = null;
      this.state.triggered = false;
      return this.createGestureState(false, 0);
    }

    // 更新捏合点位置
    if (this.state.isPinching) {
      this.state.pinchPoint = calculatePinchPoint(thumbTip, indexTip);
      this.state.pinchStrength = strength;

      // 检查持续时间
      const elapsed = timestamp - this.state.pinchStartTime;
      if (elapsed >= this.config.duration && !this.state.triggered) {
        this.state.triggered = true;
      }

      return this.createGestureState(
        this.state.triggered,
        strength,
        this.state.pinchPoint
      );
    }

    return this.createGestureState(false, strength);
  }

  /** 创建手势状态对象 */
  private createGestureState(
    isPinching: boolean,
    pinchStrength: number,
    pinchPoint?: Landmark | null
  ): GestureState {
    return {
      isPinching,
      pinchStrength,
      isFist: false,
      fistDuration: 0,
      pinchPoint: pinchPoint || undefined,
    };
  }

  /** 重置状态 */
  reset(): void {
    this.state = {
      isPinching: false,
      pinchStartTime: 0,
      pinchStrength: 0,
      pinchPoint: null,
      triggered: false,
    };
  }

  /** 获取当前捏合点位置 */
  getPinchPoint(): Landmark | null {
    return this.state.pinchPoint;
  }
}
