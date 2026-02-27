/**
 * 手势检测系统
 * 对应设计文档 Phase 3
 * 
 * 包含捏合检测（决策6）和握拳检测（决策7）
 */

import type { HandLandmarks, GestureResult, GestureType, HandType } from '@/hand/types';
import {
  GESTURE_CONFIG,
  HandLandmarkIndex,
  FINGERTIP_INDICES,
  PALM_CENTER_INDICES,
  HandType as HandTypeEnum,
} from '@/hand/types';
import { DEFAULT_COORD_CONFIG } from '@/utils/coords';

// ============================================================================
// 类型定义
// ============================================================================

/** 手势检测器状态 */
interface GestureDetectorState {
  /** 捏合开始时间 */
  pinchStartTime: number;
  /** 当前是否在捏合 */
  isPinching: boolean;
  /** 握拳开始时间 */
  fistStartTime: number;
  /** 当前是否在握拳 */
  isFist: boolean;
  /** 捏合点位置（用于工具交互） */
  pinchPoint: { x: number; y: number; z: number } | null;
}

/** 手势事件监听器 */
export type GestureListener = (result: GestureResult) => void;

// ============================================================================
// 捏合检测 - 决策 6
// ============================================================================

/**
 * 检测拇指和食指是否捏合
 * 阈值: 0.05m, 持续时间: 100ms, 释放阈值: 0.08m
 * 
 * @param landmarks - 手部关键点
 * @returns 捏合距离（归一化）
 */
function getPinchDistance(landmarks: HandLandmarks['landmarks']): number {
  const thumbTip = landmarks[HandLandmarkIndex.THUMB_TIP];
  const indexTip = landmarks[HandLandmarkIndex.INDEX_FINGER_TIP];
  
  // 使用归一化距离（因为输入是归一化坐标）
  const dx = thumbTip.x - indexTip.x;
  const dy = thumbTip.y - indexTip.y;
  const dz = thumbTip.z - indexTip.z;
  
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * 获取捏合点位置（拇指和食指指尖中点）
 */
function getPinchPoint(
  landmarks: HandLandmarks['landmarks']
): { x: number; y: number; z: number } {
  const thumbTip = landmarks[HandLandmarkIndex.THUMB_TIP];
  const indexTip = landmarks[HandLandmarkIndex.INDEX_FINGER_TIP];
  
  return {
    x: (thumbTip.x + indexTip.x) / 2,
    y: (thumbTip.y + indexTip.y) / 2,
    z: (thumbTip.z + indexTip.z) / 2,
  };
}

/**
 * 检测捏合状态
 * 返回 true 表示当前处于捏合状态
 */
function detectPinch(
  landmarks: HandLandmarks['landmarks'],
  state: GestureDetectorState
): { isPinching: boolean; pinchPoint: { x: number; y: number; z: number } | null } {
  const distance = getPinchDistance(landmarks);
  const now = performance.now();
  
  // 将归一化距离转换为米（近似）
  // 假设场景宽度 2 米，归一化距离乘以 2 得到米
  const distanceInMeters = distance * DEFAULT_COORD_CONFIG.sceneWidth;
  
  if (!state.isPinching) {
    // 当前未捏合，检查是否开始捏合
    if (distanceInMeters < GESTURE_CONFIG.PINCH_THRESHOLD) {
      if (state.pinchStartTime === 0) {
        // 开始计时
        state.pinchStartTime = now;
      } else if (now - state.pinchStartTime >= GESTURE_CONFIG.PINCH_DURATION) {
        // 持续时间达标，触发捏合
        return {
          isPinching: true,
          pinchPoint: getPinchPoint(landmarks),
        };
      }
    } else {
      // 距离不够，重置计时
      state.pinchStartTime = 0;
    }
  } else {
    // 当前正在捏合，检查是否释放
    if (distanceInMeters > GESTURE_CONFIG.PINCH_RELEASE) {
      // 释放
      return { isPinching: false, pinchPoint: null };
    }
    // 继续捏合，更新位置
    return {
      isPinching: true,
      pinchPoint: getPinchPoint(landmarks),
    };
  }
  
  return { isPinching: false, pinchPoint: null };
}

// ============================================================================
// 握拳检测 - 决策 7
// ============================================================================

/**
 * 计算手掌中心位置（所有 MCP 和手腕的平均）
 */
function getPalmCenter(landmarks: HandLandmarks['landmarks']): { x: number; y: number; z: number } {
  let sumX = 0, sumY = 0, sumZ = 0;
  
  for (const idx of PALM_CENTER_INDICES) {
    const lm = landmarks[idx];
    sumX += lm.x;
    sumY += lm.y;
    sumZ += lm.z;
  }
  
  const count = PALM_CENTER_INDICES.length;
  return { x: sumX / count, y: sumY / count, z: sumZ / count };
}

/**
 * 检测握拳状态
 * 判断依据：所有指尖到手掌中心的距离 < 0.15m，保持 300ms
 */
function detectFist(
  landmarks: HandLandmarks['landmarks'],
  state: GestureDetectorState
): boolean {
  const palmCenter = getPalmCenter(landmarks);
  const now = performance.now();
  
  // 检查所有指尖是否都靠近手掌中心
  let allFingersClose = true;
  
  for (const idx of FINGERTIP_INDICES) {
    const fingertip = landmarks[idx];
    const dx = fingertip.x - palmCenter.x;
    const dy = fingertip.y - palmCenter.y;
    const dz = fingertip.z - palmCenter.z;
    const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
    
    // 转换为米
    const distanceInMeters = distance * DEFAULT_COORD_CONFIG.sceneWidth;
    
    if (distanceInMeters > GESTURE_CONFIG.FIST_DISTANCE) {
      allFingersClose = false;
      break;
    }
  }
  
  if (!state.isFist) {
    // 当前未握拳，检查是否开始握拳
    if (allFingersClose) {
      if (state.fistStartTime === 0) {
        state.fistStartTime = now;
      } else if (now - state.fistStartTime >= GESTURE_CONFIG.FIST_DURATION) {
        // 持续时间达标，触发握拳
        return true;
      }
    } else {
      // 条件不满足，重置计时
      state.fistStartTime = 0;
    }
  } else {
    // 当前正在握拳，检查是否松开
    return allFingersClose;
  }
  
  return false;
}

// ============================================================================
// GestureDetector 类
// ============================================================================

/**
 * 手势检测器
 * 检测捏合和握拳手势，发出手势事件
 */
export class GestureDetector {
  private leftHandState: GestureDetectorState = this.createInitialState();
  private rightHandState: GestureDetectorState = this.createInitialState();
  private listeners: GestureListener[] = [];

  private createInitialState(): GestureDetectorState {
    return {
      pinchStartTime: 0,
      isPinching: false,
      fistStartTime: 0,
      isFist: false,
      pinchPoint: null,
    };
  }

  /**
   * 添加手势事件监听器
   */
  addListener(listener: GestureListener): void {
    this.listeners.push(listener);
  }

  /**
   * 移除手势事件监听器
   */
  removeListener(listener: GestureListener): void {
    const index = this.listeners.indexOf(listener);
    if (index > -1) {
      this.listeners.splice(index, 1);
    }
  }

  /**
   * 检测单只手的手势
   */
  detect(handData: HandLandmarks): GestureResult | null {
    // 置信度检查
    if (handData.confidence < GESTURE_CONFIG.CONFIDENCE_MIN) {
      return null;
    }

    const state = handData.handType === HandTypeEnum.LEFT ? this.leftHandState : this.rightHandState;
    
    // 先检测捏合（优先级更高）
    const pinchResult = detectPinch(handData.landmarks, state);
    const wasPinching = state.isPinching;
    state.isPinching = pinchResult.isPinching;
    state.pinchPoint = pinchResult.pinchPoint;
    
    // 捏合状态变化
    if (pinchResult.isPinching && !wasPinching) {
      // 捏合开始
      return this.emitEvent({
        type: 'PINCH' as GestureType,
        confidence: handData.confidence,
        duration: GESTURE_CONFIG.PINCH_DURATION,
        handType: handData.handType,
        pinchPoint: pinchResult.pinchPoint || undefined,
      });
    }

    // 捏合结束 - 发出 NONE 事件让状态机知道手势已释放
    if (!pinchResult.isPinching && wasPinching) {
      return this.emitEvent({
        type: 'NONE' as GestureType,
        confidence: handData.confidence,
        duration: 0,
        handType: handData.handType,
      });
    }

    // 如果正在捏合，不检测握拳
    if (pinchResult.isPinching) {
      return null;
    }
    
    // 检测握拳
    const isFist = detectFist(handData.landmarks, state);
    const wasFist = state.isFist;
    state.isFist = isFist;
    
    // 握拳状态变化 - 开始握拳
    if (isFist && !wasFist) {
      return this.emitEvent({
        type: 'FIST' as GestureType,
        confidence: handData.confidence,
        duration: GESTURE_CONFIG.FIST_DURATION,
        handType: handData.handType,
      });
    }

    // 握拳结束 - 发出 NONE 事件让状态机知道手势已释放
    if (!isFist && wasFist) {
      return this.emitEvent({
        type: 'NONE' as GestureType,
        confidence: handData.confidence,
        duration: 0,
        handType: handData.handType,
      });
    }

    // 无手势
    return null;
  }

  /**
   * 发出手势事件
   */
  private emitEvent(result: GestureResult): GestureResult {
    for (const listener of this.listeners) {
      try {
        listener(result);
      } catch (error) {
        console.error('手势事件监听器错误:', error);
      }
    }
    return result;
  }

  /**
   * 重置检测器状态
   */
  reset(): void {
    this.leftHandState = this.createInitialState();
    this.rightHandState = this.createInitialState();
  }

  /**
   * 获取当前捏合状态
   */
  isPinching(handType: HandType): boolean {
    const state = handType === HandTypeEnum.LEFT ? this.leftHandState : this.rightHandState;
    return state.isPinching;
  }

  /**
   * 获取当前握拳状态
   */
  isFist(handType: HandType): boolean {
    const state = handType === HandTypeEnum.LEFT ? this.leftHandState : this.rightHandState;
    return state.isFist;
  }

  /**
   * 获取当前捏合点位置
   */
  getPinchPoint(handType: HandType): { x: number; y: number; z: number } | null {
    const state = handType === HandTypeEnum.LEFT ? this.leftHandState : this.rightHandState;
    return state.pinchPoint;
  }
}

// ============================================================================
// 导出
// ============================================================================

export { getPinchDistance, getPalmCenter };
