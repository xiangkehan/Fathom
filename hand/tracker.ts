import { 
  FilesetResolver, 
  HandLandmarker,
  type HandLandmarkerResult 
} from '@mediapipe/tasks-vision';
import { type HandTrackerConfig, DEFAULT_CONFIG } from './config.js';
import { parseHandResults } from './utils.js';
import type { Emitter } from 'mitt';
import type { Events, HandData } from '../src/core/EventBus.js';

/**
 * HandTracker - 手部追踪器核心类
 * 
 * 职责：初始化 MediaPipe Hands，捕获视频流，检测手部关键点
 * 输出：通过 EventBus 发布手部关键点数据
 * 注意：不处理任何 UI 显示，纯数据模块
 */
export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private videoElement: HTMLVideoElement;
  private eventBus: Emitter<Events>;
  private config: HandTrackerConfig;
  private animationFrameId: number | null = null;
  private isRunning = false;

  constructor(
    videoElement: HTMLVideoElement,
    eventBus: Emitter<Events>,
    config: Partial<HandTrackerConfig> = {}
  ) {
    this.videoElement = videoElement;
    this.eventBus = eventBus;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 初始化 MediaPipe Hands 模型
   */
  async init(): Promise<void> {
    try {
      // 使用本地 WASM 文件避免网络问题
      const vision = await FilesetResolver.forVisionTasks(
        '/node_modules/@mediapipe/tasks-vision/wasm'
      );

      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: this.config.modelPath,
          delegate: 'GPU'
        },
        runningMode: 'VIDEO',
        numHands: this.config.numHands,
        minHandDetectionConfidence: this.config.minHandDetectionConfidence,
        minHandPresenceConfidence: this.config.minHandPresenceConfidence,
        minTrackingConfidence: this.config.minTrackingConfidence
      });

      console.log('[HandTracker] 模型初始化完成');
    } catch (error) {
      console.error('[HandTracker] 模型初始化失败:', error);
      throw error;
    }
  }

  /**
   * 开始追踪
   * 注意：视频流需要在调用此方法前已经启动
   */
  start(): void {
    if (this.isRunning) return;
    if (!this.landmarker) {
      throw new Error('[HandTracker] 请先调用 init() 初始化模型');
    }

    this.isRunning = true;
    this.eventBus.emit('hand:start');
    this.predictWebcam();
    console.log('[HandTracker] 开始追踪');
  }

  /**
   * 停止追踪
   */
  stop(): void {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.eventBus.emit('hand:stop');
    console.log('[HandTracker] 停止追踪');
  }

  /**
   * 逐帧检测手部
   */
  private predictWebcam(): void {
    if (!this.isRunning || !this.landmarker) return;

    // 检查视频是否准备好
    if (this.videoElement.currentTime !== this.videoElement.duration) {
      // 进行检测
      const results: HandLandmarkerResult = this.landmarker.detectForVideo(
        this.videoElement,
        performance.now()
      );

      // 解析并发布结果
      if (results.landmarks && results.landmarks.length > 0) {
        const parsedData = parseHandResults(results);
        const handData: HandData = {
          landmarks: parsedData.landmarks,
          handedness: parsedData.handedness
        };
        this.eventBus.emit('hand:landmarks', handData);
      }
    }

    // 继续下一帧
    this.animationFrameId = requestAnimationFrame(() => this.predictWebcam());
  }

  /**
   * 获取运行状态
   */
  getIsRunning(): boolean {
    return this.isRunning;
  }
}