/**
 * 营造尺双手交互控制器
 * 
 * 管理双手握持尺子的交互：
 * - 检测双手捏合状态
 * - 更新测量点位置
 * - 保存测量数据
 */

import * as THREE from 'three';
import { ChiselRuler, type MeasurementResult } from './ChiselRuler';
import type { Landmark, HandTrackingResult } from '../hand/types';

/** 双手交互状态 */
export type DualHandState = 
  | 'idle'           // 空闲
  | 'waiting_left'   // 等待左手捏合
  | 'waiting_right'  // 等待右手捏合
  | 'measuring';     // 测量中

/** 测量数据记录 */
export interface MeasurementRecord {
  id: string;
  timestamp: number;
  result: MeasurementResult;
  label?: string;
}

/** 双手交互配置 */
export interface DualHandInteractionConfig {
  /** 自动保存测量数据 */
  autoSave: boolean;
  /** 最大记录数 */
  maxRecords: number;
}

/** 默认配置 */
const DEFAULT_CONFIG: DualHandInteractionConfig = {
  autoSave: true,
  maxRecords: 100,
};

/** 营造尺双手交互控制器 */
export class ChiselRulerInteraction {
  private ruler: ChiselRuler;
  private state: DualHandState = 'idle';
  private config: DualHandInteractionConfig;
  private measurements: MeasurementRecord[] = [];
  private leftPinching = false;
  private rightPinching = false;

  /** 测量完成回调 */
  private onMeasurementComplete?: (record: MeasurementRecord) => void;
  /** 状态变化回调 */
  private onStateChange?: (state: DualHandState) => void;

  constructor(config: Partial<DualHandInteractionConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.ruler = new ChiselRuler();
  }

  /** 获取尺子模型 */
  get rulerModel(): ChiselRuler {
    return this.ruler;
  }

  /** 设置测量完成回调 */
  setOnMeasurementComplete(callback: (record: MeasurementRecord) => void): void {
    this.onMeasurementComplete = callback;
  }

  /** 设置状态变化回调 */
  setOnStateChange(callback: (state: DualHandState) => void): void {
    this.onStateChange = callback;
  }

  /** 激活工具 */
  activate(): void {
    this.ruler.activate();
    this.state = 'idle';
    this.leftPinching = false;
    this.rightPinching = false;
  }

  /** 停用工具 */
  deactivate(): void {
    this.ruler.deactivate();
    this.state = 'idle';
    this.leftPinching = false;
    this.rightPinching = false;
  }

  /** 更新交互状态
   * @param result 手部追踪结果
   * @param converter 坐标转换函数
   */
  update(
    result: HandTrackingResult,
    converter: (lm: Landmark) => THREE.Vector3
  ): void {
    const leftHand = result.hands.find(h => h.handedness === 'Left');
    const rightHand = result.hands.find(h => h.handedness === 'Right');

    // 更新捏合状态
    const newLeftPinching = leftHand?.gesture.isPinching ?? false;
    const newRightPinching = rightHand?.gesture.isPinching ?? false;

    // 检测状态变化
    this.handleStateChange(newLeftPinching, newRightPinching);

    // 更新测量点
    if (this.state === 'measuring') {
      if (leftHand && this.leftPinching) {
        const leftPoint = this.getPinchPoint(leftHand.landmarks);
        if (leftPoint) {
          this.ruler['startPoint'] = converter(leftPoint);
        }
      }
      if (rightHand && this.rightPinching) {
        const rightPoint = this.getPinchPoint(rightHand.landmarks);
        if (rightPoint) {
          this.ruler['endPoint'] = converter(rightPoint);
        }
      }
      this.ruler['updateRuler']();
    }

    this.leftPinching = newLeftPinching;
    this.rightPinching = newRightPinching;
  }

  /** 获取捏合点位置 */
  private getPinchPoint(landmarks: Landmark[]): Landmark | null {
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    if (!thumbTip || !indexTip) return null;

    return {
      x: (thumbTip.x + indexTip.x) / 2,
      y: (thumbTip.y + indexTip.y) / 2,
      z: (thumbTip.z + indexTip.z) / 2,
    };
  }

  /** 处理状态变化 */
  private handleStateChange(leftPinching: boolean, rightPinching: boolean): void {
    const prevState = this.state;

    switch (this.state) {
      case 'idle':
        if (leftPinching) {
          this.state = 'waiting_right';
        } else if (rightPinching) {
          this.state = 'waiting_left';
        }
        break;

      case 'waiting_left':
        if (leftPinching && rightPinching) {
          this.state = 'measuring';
        } else if (!rightPinching) {
          this.state = 'idle';
        }
        break;

      case 'waiting_right':
        if (leftPinching && rightPinching) {
          this.state = 'measuring';
        } else if (!leftPinching) {
          this.state = 'idle';
        }
        break;

      case 'measuring':
        if (!leftPinching || !rightPinching) {
          // 任一只手松开，保存测量
          this.saveMeasurement();
          this.state = 'idle';
          this.ruler.clearMeasurement();
        }
        break;
    }

    if (prevState !== this.state) {
      this.onStateChange?.(this.state);
    }
  }

  /** 保存测量数据 */
  private saveMeasurement(): void {
    const result = this.ruler.getMeasurement();
    if (!result) return;

    const record: MeasurementRecord = {
      id: `measure_${Date.now()}`,
      timestamp: Date.now(),
      result,
    };

    this.measurements.push(record);

    // 限制记录数
    if (this.measurements.length > this.config.maxRecords) {
      this.measurements.shift();
    }

    this.onMeasurementComplete?.(record);
  }

  /** 获取所有测量记录 */
  getMeasurements(): MeasurementRecord[] {
    return [...this.measurements];
  }

  /** 清除所有测量记录 */
  clearMeasurements(): void {
    this.measurements = [];
  }

  /** 获取当前状态 */
  getState(): DualHandState {
    return this.state;
  }

  /** 销毁资源 */
  dispose(): void {
    this.ruler.dispose();
    this.measurements = [];
  }
}
