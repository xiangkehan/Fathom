/**
 * 握拳手势检测
 * 
 * 根据 AGENTS.md 规范：
 * - 检测所有指尖到手掌中心的距离
 * - 持续时间：0.3秒触发
 * - 置信度检查：> 0.7
 */

import type { Landmark, GestureState } from '../types';
import { LandmarkIndex } from '../types';

/** 握拳检测配置 */
export interface FistConfig {
  /** 触发阈值（指尖到手掌距离比例） */
  threshold: number;
  /** 持续时间（毫秒） */
  duration: number;
  /** 最低置信度 */
  minConfidence: number;
}

/** 默认握拳配置 */
export const DEFAULT_FIST_CONFIG: FistConfig = {
  threshold: 0.15, // 指尖到手掌距离小于手掌宽度的15%
  duration: 300, // 0.3秒
  minConfidence: 0.7,
};

/** 指尖索引列表 */
const FINGERTIP_INDICES = [
  LandmarkIndex.THUMB_TIP,
  LandmarkIndex.INDEX_TIP,
  LandmarkIndex.MIDDLE_TIP,
  LandmarkIndex.RING_TIP,
  LandmarkIndex.PINKY_TIP,
];

/** 握拳检测器状态 */
interface FistDetectorState {
  /** 是否正在握拳 */
  isFist: boolean;
  /** 握拳开始时间 */
  fistStartTime: number;
  /** 握拳持续时间 */
  fistDuration: number;
  /** 是否已触发 */
  triggered: boolean;
}

/** 握拳检测器 */
export class FistDetector {
  private config: FistConfig;
  private state: FistDetectorState = {
    isFist: false,
    fistStartTime: 0,
    fistDuration: 0,
    triggered: false,
  };

  constructor(config: Partial<FistConfig> = {}) {
    this.config = { ...DEFAULT_FIST_CONFIG, ...config };
  }

  /** 检测握拳手势
   * @param landmarks 21个关键点
   * @param confidence 检测置信度
   * @param timestamp 当前时间戳（毫秒）
   * @returns 握拳状态
   */
  detect(
    landmarks: Landmark[],
    confidence: number,
    timestamp: number
  ): { isFist: boolean; fistDuration: number } {
    // 检查置信度
    if (confidence < this.config.minConfidence) {
      this.resetState();
      return { isFist: false, fistDuration: 0 };
    }

    // 计算手掌中心（使用MCP关键点平均）
    const palmCenter = this.calculatePalmCenter(landmarks);

    // 计算手掌宽度（用于归一化）
    const palmWidth = this.calculatePalmWidth(landmarks);

    // 检查所有指尖是否靠近手掌中心
    const isFistGesture = this.checkFistGesture(
      landmarks,
      palmCenter,
      palmWidth
    );

    // 更新状态
    if (isFistGesture) {
      if (!this.state.isFist) {
        // 开始握拳
        this.state.isFist = true;
        this.state.fistStartTime = timestamp;
        this.state.triggered = false;
      }

      this.state.fistDuration = timestamp - this.state.fistStartTime;

      // 检查持续时间
      if (
        this.state.fistDuration >= this.config.duration &&
        !this.state.triggered
      ) {
        this.state.triggered = true;
      }
    } else {
      // 松开拳头
      this.resetState();
    }

    return {
      isFist: this.state.triggered,
      fistDuration: this.state.fistDuration,
    };
  }

  /** 计算手掌中心 */
  private calculatePalmCenter(landmarks: Landmark[]): Landmark {
    const mcpIndices = [
      LandmarkIndex.INDEX_MCP,
      LandmarkIndex.MIDDLE_MCP,
      LandmarkIndex.RING_MCP,
      LandmarkIndex.PINKY_MCP,
    ];

    let x = 0,
      y = 0,
      z = 0;
    for (const idx of mcpIndices) {
      x += landmarks[idx].x;
      y += landmarks[idx].y;
      z += landmarks[idx].z;
    }

    return {
      x: x / mcpIndices.length,
      y: y / mcpIndices.length,
      z: z / mcpIndices.length,
    };
  }

  /** 计算手掌宽度 */
  private calculatePalmWidth(landmarks: Landmark[]): number {
    const indexMcp = landmarks[LandmarkIndex.INDEX_MCP];
    const pinkyMcp = landmarks[LandmarkIndex.PINKY_MCP];
    const dx = indexMcp.x - pinkyMcp.x;
    const dy = indexMcp.y - pinkyMcp.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** 检查是否握拳 */
  private checkFistGesture(
    landmarks: Landmark[],
    palmCenter: Landmark,
    palmWidth: number
  ): boolean {
    const threshold = palmWidth * this.config.threshold;

    for (const tipIdx of FINGERTIP_INDICES) {
      const tip = landmarks[tipIdx];
      const dist = this.distance2D(tip, palmCenter);
      if (dist > threshold) {
        return false;
      }
    }

    return true;
  }

  /** 2D距离计算 */
  private distance2D(a: Landmark, b: Landmark): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** 重置状态 */
  private resetState(): void {
    this.state = {
      isFist: false,
      fistStartTime: 0,
      fistDuration: 0,
      triggered: false,
    };
  }

  /** 重置 */
  reset(): void {
    this.resetState();
  }
}

/** 创建握拳手势状态 */
export function createFistGestureState(
  isFist: boolean,
  fistDuration: number
): GestureState {
  return {
    isPinching: false,
    pinchStrength: 0,
    isFist,
    fistDuration,
  };
}
