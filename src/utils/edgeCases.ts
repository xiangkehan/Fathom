/**
 * 边缘情况处理
 * 
 * 根据 AGENTS.md 规范：
 * - 双手重叠提示
 * - 低光照提示
 * - 手掌侧对镜头提示
 */

import type { HandTrackingResult, DetectedHand, Landmark } from '../hand/types';
import { LandmarkIndex } from '../hand/types';

/** 边缘情况类型 */
export type EdgeCaseType = 
  | 'hands_overlapping'   // 双手重叠
  | 'low_light'           // 低光照
  | 'side_view'           // 侧对镜头
  | 'hand_too_close'      // 手太近
  | 'hand_too_far'        // 手太远
  | 'tracking_lost';      // 追踪丢失

/** 边缘情况信息 */
export interface EdgeCaseInfo {
  type: EdgeCaseType;
  severity: 'warning' | 'error';
  message: string;
  suggestion: string;
}

/** 边缘情况检测配置 */
export interface EdgeCaseConfig {
  /** 双手重叠阈值（归一化距离） */
  handsOverlapThreshold: number;
  /** 手太近阈值（手掌宽度比例） */
  handTooCloseThreshold: number;
  /** 手太远阈值（手掌宽度比例） */
  handTooFarThreshold: number;
  /** 侧对镜头角度阈值（度） */
  sideViewAngleThreshold: number;
}

/** 默认配置 */
const DEFAULT_EDGE_CASE_CONFIG: EdgeCaseConfig = {
  handsOverlapThreshold: 0.3,
  handTooCloseThreshold: 0.5,
  handTooFarThreshold: 0.1,
  sideViewAngleThreshold: 45,
};

/** 边缘情况检测器 */
export class EdgeCaseDetector {
  private config: EdgeCaseConfig;
  private currentEdgeCases: EdgeCaseInfo[] = [];
  private onEdgeCase?: (info: EdgeCaseInfo) => void;

  constructor(config: Partial<EdgeCaseConfig> = {}) {
    this.config = { ...DEFAULT_EDGE_CASE_CONFIG, ...config };
  }

  /** 设置边缘情况回调 */
  setOnEdgeCase(callback: (info: EdgeCaseInfo) => void): void {
    this.onEdgeCase = callback;
  }

  /** 检测边缘情况
   * @param result 手部追踪结果
   * @param videoFrame 视频帧数据（用于光照检测）
   */
  detect(result: HandTrackingResult | null, videoFrame?: ImageData): EdgeCaseInfo[] {
    this.currentEdgeCases = [];

    // 追踪丢失
    if (!result || result.hands.length === 0) {
      this.addEdgeCase({
        type: 'tracking_lost',
        severity: 'error',
        message: '未检测到手部',
        suggestion: '请将手放入摄像头视野中',
      });
      return this.currentEdgeCases;
    }

    // 检测双手重叠
    if (result.hands.length === 2) {
      this.checkHandsOverlapping(result.hands[0], result.hands[1]);
    }

    // 检测每只手的边缘情况
    for (const hand of result.hands) {
      this.checkHandDistance(hand);
      this.checkSideView(hand);
    }

    // 检测低光照（如果有视频帧数据）
    if (videoFrame) {
      this.checkLowLight(videoFrame);
    }

    return this.currentEdgeCases;
  }

  /** 检测双手重叠 */
  private checkHandsOverlapping(left: DetectedHand, right: DetectedHand): void {
    const leftPalm = this.getPalmCenter(left.landmarks);
    const rightPalm = this.getPalmCenter(right.landmarks);

    const distance = this.calculateDistance(leftPalm, rightPalm);

    if (distance < this.config.handsOverlapThreshold) {
      this.addEdgeCase({
        type: 'hands_overlapping',
        severity: 'warning',
        message: '双手重叠',
        suggestion: '请将双手分开，避免遮挡',
      });
    }
  }

  /** 检测手部距离 */
  private checkHandDistance(hand: DetectedHand): void {
    const palmWidth = this.calculatePalmWidth(hand.landmarks);

    if (palmWidth > this.config.handTooCloseThreshold) {
      this.addEdgeCase({
        type: 'hand_too_close',
        severity: 'warning',
        message: '手部太近',
        suggestion: '请将手远离摄像头',
      });
    } else if (palmWidth < this.config.handTooFarThreshold) {
      this.addEdgeCase({
        type: 'hand_too_far',
        severity: 'warning',
        message: '手部太远',
        suggestion: '请将手靠近摄像头',
      });
    }
  }

  /** 检测侧对镜头 */
  private checkSideView(hand: DetectedHand): void {
    // 使用手指方向判断手部朝向
    const wrist = hand.landmarks[LandmarkIndex.WRIST];
    const indexMcp = hand.landmarks[LandmarkIndex.INDEX_MCP];
    const pinkyMcp = hand.landmarks[LandmarkIndex.PINKY_MCP];

    // 计算手掌平面法向量（简化）
    const palmNormal = this.calculatePalmNormal(wrist, indexMcp, pinkyMcp);

    // 计算法向量与Z轴的夹角
    const angle = Math.acos(Math.abs(palmNormal.z)) * (180 / Math.PI);

    if (angle > this.config.sideViewAngleThreshold) {
      this.addEdgeCase({
        type: 'side_view',
        severity: 'warning',
        message: '手掌侧对镜头',
        suggestion: '请将手掌正对摄像头',
      });
    }
  }

  /** 检测低光照 */
  private checkLowLight(frame: ImageData): void {
    // 计算平均亮度
    let totalBrightness = 0;
    const pixelCount = frame.data.length / 4;

    for (let i = 0; i < frame.data.length; i += 4) {
      const r = frame.data[i];
      const g = frame.data[i + 1];
      const b = frame.data[i + 2];
      // 计算感知亮度
      totalBrightness += 0.299 * r + 0.587 * g + 0.114 * b;
    }

    const avgBrightness = totalBrightness / pixelCount;

    if (avgBrightness < 50) {
      this.addEdgeCase({
        type: 'low_light',
        severity: 'warning',
        message: '光照不足',
        suggestion: '请增加环境光照',
      });
    }
  }

  /** 获取手掌中心 */
  private getPalmCenter(landmarks: Landmark[]): Landmark {
    const mcpIndices = [
      LandmarkIndex.INDEX_MCP,
      LandmarkIndex.MIDDLE_MCP,
      LandmarkIndex.RING_MCP,
      LandmarkIndex.PINKY_MCP,
    ];

    let x = 0, y = 0, z = 0;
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

  /** 计算两点距离 */
  private calculateDistance(a: Landmark, b: Landmark): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** 计算手掌宽度 */
  private calculatePalmWidth(landmarks: Landmark[]): number {
    const indexMcp = landmarks[LandmarkIndex.INDEX_MCP];
    const pinkyMcp = landmarks[LandmarkIndex.PINKY_MCP];
    return this.calculateDistance(indexMcp, pinkyMcp);
  }

  /** 计算手掌法向量 */
  private calculatePalmNormal(
    wrist: Landmark,
    indexMcp: Landmark,
    pinkyMcp: Landmark
  ): { x: number; y: number; z: number } {
    // 简化的法向量计算
    const v1 = {
      x: indexMcp.x - wrist.x,
      y: indexMcp.y - wrist.y,
      z: indexMcp.z - wrist.z,
    };
    const v2 = {
      x: pinkyMcp.x - wrist.x,
      y: pinkyMcp.y - wrist.y,
      z: pinkyMcp.z - wrist.z,
    };

    // 叉积
    return {
      x: v1.y * v2.z - v1.z * v2.y,
      y: v1.z * v2.x - v1.x * v2.z,
      z: v1.x * v2.y - v1.y * v2.x,
    };
  }

  /** 添加边缘情况 */
  private addEdgeCase(info: EdgeCaseInfo): void {
    // 避免重复添加同类型
    if (!this.currentEdgeCases.some(e => e.type === info.type)) {
      this.currentEdgeCases.push(info);
      this.onEdgeCase?.(info);
    }
  }

  /** 获取当前边缘情况 */
  getCurrentEdgeCases(): EdgeCaseInfo[] {
    return [...this.currentEdgeCases];
  }

  /** 是否有边缘情况 */
  hasEdgeCases(): boolean {
    return this.currentEdgeCases.length > 0;
  }

  /** 清除边缘情况 */
  clear(): void {
    this.currentEdgeCases = [];
  }
}

/** 边缘情况提示UI组件 */
export function createEdgeCaseToast(info: EdgeCaseInfo): HTMLDivElement {
  const toast = document.createElement('div');
  toast.className = 'edge-case-toast';
  toast.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    padding: 12px 24px;
    border-radius: 8px;
    background: ${info.severity === 'error' ? '#ff4444' : '#ff9800'};
    color: white;
    font-size: 14px;
    font-weight: 500;
    z-index: 1000;
    animation: slideIn 0.3s ease;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  `;

  const content = document.createElement('div');
  content.innerHTML = `
    <strong>${info.message}</strong>
    <div style="font-size: 12px; margin-top: 4px; opacity: 0.9;">${info.suggestion}</div>
  `;
  toast.appendChild(content);

  // 3秒后自动消失
  setTimeout(() => {
    toast.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);

  return toast;
}
