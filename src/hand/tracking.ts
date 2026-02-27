/**
 * MediaPipe Hands 手部追踪系统
 * 对应设计文档 Phase 1
 */

import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type {
  HandLandmarks,
  HandTrackingState,
  } from '@/hand/types';
import { HandType, TRACKING_LOSS_CONFIG } from '@/hand/types';
import {
  mediaPipeToThreeJs,
  detectPalmOrientation,
  type Landmark,
  type CoordTransformConfig,
  DEFAULT_COORD_CONFIG,
} from '@/utils/coords';

// ============================================================================
// 类型定义
// ============================================================================

/** MediaPipe HandLandmarker 结果类型 */
interface MediaPipeResult {
  landmarks: Landmark[][];
  worldLandmarks: Landmark[][];
  handedness: Array<Array<{ categoryName: string; score: number }>>;
}

/** 追踪系统配置 */
export interface TrackingConfig {
  /** 最大手数 */
  maxHands: number;
  /** 模型复杂度 (0=轻量, 1=完整) */
  modelComplexity: 0 | 1;
  /** 检测置信度阈值 */
  minDetectionConfidence: number;
  /** 追踪置信度阈值 */
  minTrackingConfidence: number;
  /** 是否使用 GPU */
  delegate: 'GPU' | 'CPU';
}

/** 追踪回调函数 */
export type TrackingCallback = (state: HandTrackingState) => void;

// ============================================================================
// 默认配置
// ============================================================================

const DEFAULT_CONFIG: TrackingConfig = {
  maxHands: 2,
  modelComplexity: 1,
  minDetectionConfidence: 0.5, // 降低阈值以便更容易检测双手
  minTrackingConfidence: 0.5,
  delegate: 'GPU',
};

// ============================================================================
// HandTracker 类
// ============================================================================

/**
 * 手部追踪器
 * 封装 MediaPipe Hands 的初始化和检测逻辑
 */
export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private video: HTMLVideoElement | null = null;
  private lastVideoTime = -1;
  private isRunning = false;
  private callbacks: TrackingCallback[] = [];
  private lostFrameCount = 0;
  private config: TrackingConfig;

  constructor(config: Partial<TrackingConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 初始化 MediaPipe HandLandmarker
   * @param video 视频元素
   */
  async initialize(video: HTMLVideoElement): Promise<void> {
    this.video = video;

    // 创建 Vision 任务（使用本地 WASM 文件）
    const vision = await FilesetResolver.forVisionTasks(
      window.location.href
    );

    // 创建 HandLandmarker
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/models/hand_landmarker.task',
        delegate: this.config.delegate,
      },
      runningMode: 'VIDEO',
      numHands: this.config.maxHands,
      minHandDetectionConfidence: this.config.minDetectionConfidence,
      minHandPresenceConfidence: 0.3, // 降低以支持双手检测
      minTrackingConfidence: this.config.minTrackingConfidence,
    });
  }

  /**
   * 添加追踪回调
   */
  onTrack(callback: TrackingCallback): void {
    this.callbacks.push(callback);
  }

  /**
   * 移除追踪回调
   */
  offTrack(callback: TrackingCallback): void {
    const index = this.callbacks.indexOf(callback);
    if (index > -1) {
      this.callbacks.splice(index, 1);
    }
  }

  /**
   * 开始追踪
   */
  start(): void {
    if (!this.landmarker || !this.video) {
      console.error('HandTracker 未初始化');
      return;
    }
    this.isRunning = true;
    this.detectLoop();
  }

  /**
   * 停止追踪
   */
  stop(): void {
    this.isRunning = false;
  }

  /**
   * 检测循环
   */
  private detectLoop(): void {
    if (!this.isRunning || !this.landmarker || !this.video) return;

    const currentTime = this.video.currentTime;
    // 避免重复处理同一帧
    if (currentTime !== this.lastVideoTime) {
      this.lastVideoTime = currentTime;
      this.detect();
    }

    requestAnimationFrame(() => this.detectLoop());
  }

  /**
   * 执行单次检测
   */
  private detect(): void {
    if (!this.landmarker || !this.video) return;

    try {
      const result = this.landmarker.detectForVideo(
        this.video,
        performance.now()
      ) as MediaPipeResult;

      const state = this.processResult(result);
      this.notifyCallbacks(state);
    } catch (error) {
      console.error('手部检测错误:', error);
    }
  }

  /**
   * 处理 MediaPipe 检测结果
   * 使用归一化 landmarks，Z轴映射为相对深度（保持双手大小一致）
   */
  private processResult(result: MediaPipeResult): HandTrackingState {
    const { landmarks, handedness, worldLandmarks } = result;
    
    // 调试输出
    if (landmarks && landmarks.length > 0) {
      const firstHand = landmarks[0];
      const wrist = firstHand[0];
      console.log(`[Debug] Landmark wrist: x=${wrist?.x?.toFixed(3)}, y=${wrist?.y?.toFixed(3)}, z=${wrist?.z?.toFixed(3)}`);
    }
    if (worldLandmarks && worldLandmarks.length > 0) {
      const firstHand = worldLandmarks[0];
      const wrist = firstHand[0];
      console.log(`[Debug] WorldLandmark wrist: x=${wrist?.x?.toFixed(3)}, y=${wrist?.y?.toFixed(3)}, z=${wrist?.z?.toFixed(3)}`);
    }

    // 无检测结果
    if (!landmarks || landmarks.length === 0) {
      this.lostFrameCount++;
      return {
        isTracking: false,
        handCount: 0,
        leftHand: null,
        rightHand: null,
        lostFrameCount: this.lostFrameCount,
      };
    }

    // 重置丢失计数
    this.lostFrameCount = 0;

    // 处理每只手的数据
    let leftHand: HandLandmarks | null = null;
    let rightHand: HandLandmarks | null = null;

    for (let i = 0; i < landmarks.length; i++) {
      const handLandmarks = landmarks[i];
      const handInfo = handedness[i]?.[0];

      if (!handLandmarks || !handInfo) continue;

      // 置信度过滤（降低阈值以便更容易检测双手）
      if (handInfo.score < 0.5) continue;

      // 注意：MediaPipe 的 handedness 是镜像的
      // 当用户举起右手时，摄像头看到的是左侧，所以 categoryName 是 "Left"
      // 需要反转来获得真实的手部标识
      const actualHandType = handInfo.categoryName === 'Left'
        ? HandType.RIGHT
        : HandType.LEFT;

      // 检测手掌朝向
      const palmOrientation = detectPalmOrientation(handLandmarks);

      const handData: HandLandmarks = {
        handType: actualHandType,
        confidence: handInfo.score,
        landmarks: handLandmarks,
        palmOrientation,
      };

      if (actualHandType === 'LEFT') {
        leftHand = handData;
      } else {
        rightHand = handData;
      }
    }

    return {
      isTracking: true,
      handCount: landmarks.length,
      leftHand,
      rightHand,
      lostFrameCount: 0,
    };
  }

  /**
   * 通知所有回调
   */
  private notifyCallbacks(state: HandTrackingState): void {
    for (const callback of this.callbacks) {
      try {
        callback(state);
      } catch (error) {
        console.error('追踪回调错误:', error);
      }
    }
  }

  /**
   * 检查是否追踪丢失
   */
  isTrackingLost(): boolean {
    return this.lostFrameCount >= TRACKING_LOSS_CONFIG.LOST_FRAME_THRESHOLD;
  }

  /**
   * 释放资源
   */
  dispose(): void {
    this.stop();
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.video = null;
    this.callbacks = [];
  }
}

// ============================================================================
// 辅助函数
// ============================================================================

/**
 * 将 HandLandmarks 转换为 Three.js 坐标数组
 */
export function landmarksToVectors(
  handData: HandLandmarks,
  config: CoordTransformConfig = DEFAULT_COORD_CONFIG
): { x: number; y: number; z: number }[] {
  return handData.landmarks.map((lm) =>
    mediaPipeToThreeJs(lm, config)
  );
}

/**
 * 获取两只手之间的距离
 */
export function getHandsDistance(
  leftHand: HandLandmarks | null,
  rightHand: HandLandmarks | null
): number | null {
  if (!leftHand || !rightHand) return null;

  const leftWrist = leftHand.landmarks[0];
  const rightWrist = rightHand.landmarks[0];

  if (!leftWrist || !rightWrist) return null;

  const dx = leftWrist.x - rightWrist.x;
  const dy = leftWrist.y - rightWrist.y;
  const dz = leftWrist.z - rightWrist.z;

  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
