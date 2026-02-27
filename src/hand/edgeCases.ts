/**
 * 边缘情况处理
 * 检测并提示用户调整手势/环境
 * 对应设计文档 Phase 11
 */

import type { HandLandmarks } from '@/hand/types';
import { distance3D } from '@/utils/coords';

// ============================================================================
// 类型定义
// ============================================================================

/** 边缘情况类型 */
export enum EdgeCaseType {
  /** 双手重叠 */
  HANDS_OVERLAPPED = 'HANDS_OVERLAPPED',
  /** 低光照 */
  LOW_LIGHT = 'LOW_LIGHT',
  /** 侧对镜头 */
  SIDE_VIEW = 'SIDE_VIEW',
  /** 手部过远 */
  TOO_FAR = 'TOO_FAR',
  /** 手部过近 */
  TOO_CLOSE = 'TOO_CLOSE',
}

/** 边缘情况检测结果 */
export interface EdgeCaseResult {
  /** 检测到的边缘情况类型 */
  type: EdgeCaseType;
  /** 严重程度 (0-1) */
  severity: number;
  /** 提示信息 */
  message: string;
  /** 建议操作 */
  suggestion: string;
}

/** 边缘情况检测配置 */
export interface EdgeCaseConfig {
  /** 双手重叠距离阈值（米） */
  handsOverlapThreshold: number;
  /** 手部距离远阈值（米） */
  tooFarThreshold: number;
  /** 手部距离近阈值（米） */
  tooCloseThreshold: number;
  /** 侧对镜头角度阈值（度） */
  sideViewAngleThreshold: number;
}

/** 默认配置 */
const DEFAULT_CONFIG: EdgeCaseConfig = {
  handsOverlapThreshold: 0.1,
  tooFarThreshold: 1.5,
  tooCloseThreshold: 0.2,
  sideViewAngleThreshold: 45,
};

// ============================================================================
// EdgeCaseDetector 类
// ============================================================================

/**
 * 边缘情况检测器
 */
export class EdgeCaseDetector {
  private config: EdgeCaseConfig;

  constructor(config: Partial<EdgeCaseConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 检测所有边缘情况
   * @param leftHand - 左手数据
   * @param rightHand - 右手数据
   * @returns 检测到的边缘情况列表
   */
  detect(leftHand: HandLandmarks | null, rightHand: HandLandmarks | null): EdgeCaseResult[] {
    const results: EdgeCaseResult[] = [];

    // 双手重叠检测
    if (leftHand && rightHand) {
      const overlapResult = this.detectHandsOverlap(leftHand, rightHand);
      if (overlapResult) results.push(overlapResult);
    }

    // 单手检测
    const handToCheck = leftHand || rightHand;
    if (handToCheck) {
      // 侧对镜头检测
      const sideViewResult = this.detectSideView(handToCheck);
      if (sideViewResult) results.push(sideViewResult);

      // 距离检测
      const distanceResult = this.detectDistance(handToCheck);
      if (distanceResult) results.push(distanceResult);
    }

    return results;
  }

  /**
   * 检测双手重叠
   */
  private detectHandsOverlap(leftHand: HandLandmarks, rightHand: HandLandmarks): EdgeCaseResult | null {
    // 计算两手手掌中心的距离
    const leftPalm = leftHand.landmarks[0]; // 腕关节
    const rightPalm = rightHand.landmarks[0];

    const distance = distance3D(leftPalm, rightPalm);

    if (distance < this.config.handsOverlapThreshold) {
      return {
        type: EdgeCaseType.HANDS_OVERLAPPED,
        severity: 1 - distance / this.config.handsOverlapThreshold,
        message: '双手重叠',
        suggestion: '请将双手分开，避免重叠',
      };
    }

    return null;
  }

  /**
   * 检测侧对镜头
   */
  private detectSideView(handData: HandLandmarks): EdgeCaseResult | null {
    // 通过手掌法向量判断是否侧对镜头
    const normal = handData.palmOrientation.normal;
    const absX = Math.abs(normal.x);
    const absY = Math.abs(normal.y);

    // 如果法向量主要在 X 方向，说明手是侧着的
    if (absX > absY * 1.5) {
      const angle = Math.atan2(absX, absY) * (180 / Math.PI);
      if (angle > this.config.sideViewAngleThreshold) {
        return {
          type: EdgeCaseType.SIDE_VIEW,
          severity: (angle - this.config.sideViewAngleThreshold) / (90 - this.config.sideViewAngleThreshold),
          message: '手掌侧对镜头',
          suggestion: '请调整手掌角度，让掌心正对或背对摄像头',
        };
      }
    }

    return null;
  }

  /**
   * 检测手部距离
   */
  private detectDistance(handData: HandLandmarks): EdgeCaseResult | null {
    // 使用手腕的 z 坐标判断距离
    const wrist = handData.landmarks[0];
    const z = wrist.z;

    // MediaPipe 的 z 值是归一化的，需要转换
    // z 值越小（越负）表示越近，越大表示越远
    if (z < -0.3) {
      return {
        type: EdgeCaseType.TOO_CLOSE,
        severity: Math.abs(z + 0.3) / 0.3,
        message: '手部过近',
        suggestion: '请将手部稍微远离摄像头',
      };
    }

    if (z > 0.3) {
      return {
        type: EdgeCaseType.TOO_FAR,
        severity: (z - 0.3) / 0.3,
        message: '手部过远',
        suggestion: '请将手部靠近摄像头',
      };
    }

    return null;
  }

  /**
   * 检测低光照（需要摄像头画面分析，此处为占位）
   */
  detectLowLight(_video: HTMLVideoElement): EdgeCaseResult | null {
    // TODO: 实现基于视频帧的亮度分析
    // 这需要 Canvas 采样像素点计算平均亮度
    return null;
  }
}

// ============================================================================
// 提示信息
// ============================================================================

/** 边缘情况提示文案 */
export const EDGE_CASE_MESSAGES: Record<EdgeCaseType, { title: string; suggestion: string }> = {
  [EdgeCaseType.HANDS_OVERLAPPED]: {
    title: '双手重叠',
    suggestion: '请将双手分开，避免重叠',
  },
  [EdgeCaseType.LOW_LIGHT]: {
    title: '光线不足',
    suggestion: '请增加环境光照',
  },
  [EdgeCaseType.SIDE_VIEW]: {
    title: '手掌侧对镜头',
    suggestion: '请调整手掌角度，让掌心正对或背对摄像头',
  },
  [EdgeCaseType.TOO_FAR]: {
    title: '手部过远',
    suggestion: '请将手部靠近摄像头',
  },
  [EdgeCaseType.TOO_CLOSE]: {
    title: '手部过近',
    suggestion: '请将手部稍微远离摄像头',
  },
};
