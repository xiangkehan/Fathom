import { 
  FilesetResolver, 
  HandLandmarker,
  type HandLandmarkerResult 
} from '@mediapipe/tasks-vision';
import { type HandTrackerConfig, DEFAULT_CONFIG } from './config.js';
import { parseHandResults } from './utils.js';
import { HandSmoother } from './smoothing.js';
import { GestureDetector } from '../gesture/index.js';
import { GestureStateManager } from './GestureStateManager.js';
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

  // 平滑滤波器缓存 - 每只手一个 HandSmoother
  private handSmoothers: Map<number, HandSmoother> = new Map();
  
  // 手势检测器
  private gestureDetector: GestureDetector;
  
  // 手势状态管理器
  private gestureStateManager: GestureStateManager;

  constructor(
    videoElement: HTMLVideoElement,
    eventBus: Emitter<Events>,
    config: Partial<HandTrackerConfig> = {}
  ) {
    this.videoElement = videoElement;
    this.eventBus = eventBus;
    this.config = { ...DEFAULT_CONFIG, ...config };
    
    // 初始化手势检测器（启用调试模式）
    this.gestureDetector = new GestureDetector({ debug: true });
    
    // 初始化手势状态管理器
    this.gestureStateManager = new GestureStateManager(this.eventBus);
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
      const timestamp = performance.now();
      const results: HandLandmarkerResult = this.landmarker.detectForVideo(
        this.videoElement,
        timestamp
      );

      // 解析并发布结果
      if (results.landmarks && results.landmarks.length > 0) {
        const parsedData = parseHandResults(results);
        
        // 镜像翻转：符合用户直觉
        const mirroredData = this.mirrorHandData(parsedData);
        
        // 应用平滑滤波
        const smoothedLandmarks = this.applySmoothing(
          mirroredData.landmarks,
          timestamp
        );

        const handData: HandData = {
          landmarks: smoothedLandmarks,
          handedness: mirroredData.handedness
        };
        this.eventBus.emit('hand:landmarks', handData);

        // 检测手势（使用镜像后的数据）
        this.detectGestures(smoothedLandmarks, mirroredData.handedness, timestamp);
      } else {
        // 没有检测到手时，重置滤波器并触发空手势事件
        this.resetSmoothers();
        this.eventBus.emit('hand:landmarks:empty');
      }
    }

    // 继续下一帧
    this.animationFrameId = requestAnimationFrame(() => this.predictWebcam());
  }

  /**
   * 镜像翻转手部数据
   * - x 坐标镜像（1 - x）
   * - z 坐标翻转（-z）
   * - handedness 不交换（MediaPipe 已基于镜像画面判断）
   * 
   * 原因：摄像头画面是镜像的，MediaPipe 基于镜像后的解剖学特征判断左右手
   * 所以不需要交换标签，只需翻转坐标
   */
  private mirrorHandData(data: { 
    landmarks: { x: number; y: number; z: number }[][]; 
    handedness: string[] 
  }): { 
    landmarks: { x: number; y: number; z: number }[][]; 
    handedness: string[] 
  } {
    return {
      landmarks: data.landmarks.map(hand =>
        hand.map(p => ({
          x: 1 - p.x,
          y: p.y,
          z: -p.z
        }))
      ),
      handedness: data.handedness
    };
  }

  /**
   * 应用平滑滤波到所有手部数据
   */
  private applySmoothing(
    landmarks: { x: number; y: number; z: number }[][],
    timestamp: number
  ): { x: number; y: number; z: number }[][] {
    if (!this.config.smoothing.enabled) {
      return landmarks;
    }

    return landmarks.map((hand, index) => {
      // 获取或创建该手的滤波器
      let smoother = this.handSmoothers.get(index);
      if (!smoother) {
        smoother = new HandSmoother(
          this.config.smoothing.minCutoff,
          this.config.smoothing.beta,
          this.config.smoothing.dCutoff
        );
        this.handSmoothers.set(index, smoother);
      }

      return smoother.smoothHand(hand, timestamp);
    });
  }

  /**
   * 重置所有平滑滤波器
   */
  private resetSmoothers(): void {
    this.handSmoothers.forEach(smoother => smoother.reset());
    this.handSmoothers.clear();
    // 重置手势检测器
    this.gestureDetector.reset();
  }

  /**
   * 检测手势
   */
  private detectGestures(
    landmarks: { x: number; y: number; z: number }[][],
    handedness: string[],
    timestamp: number
  ): void {
    const gestureStates = this.gestureDetector.detect(landmarks, handedness, Date.now());

    // 分离捏合和握拳事件
    const pinchGestures = gestureStates.filter(g => g.pinch.isPinched);
    const fistGestures = gestureStates.filter(g => g.fist.isFist);
    const fistHoldGestures = gestureStates.filter(g => g.fistHold.triggered);
    const indexUpGestures = gestureStates.filter(g => g.indexUp.isIndexUp);
    const doublePinchGestures = gestureStates.filter(g => g.doublePinch.isDoublePinch);
    const peaceGestures = gestureStates.filter(g => g.peace.isPeace);

    // 使用 GestureStateManager 统一管理手势事件
    // 发送三元事件：start（开始）、持续状态、end（结束）
    this.gestureStateManager.processGesture('pinch', pinchGestures);
    this.gestureStateManager.processGesture('fist', fistGestures);
    this.gestureStateManager.processGesture('indexup', indexUpGestures);
    this.gestureStateManager.processGesture('peace', peaceGestures);

    // 握拳持续、双击捏合仍然使用单独的事件处理
    // 因为这些是触发式手势，不适合用 start/end 模式
    
    // 发布握拳持续事件
    fistHoldGestures.forEach(gesture => {
      this.eventBus.emit('gesture:fist:hold', {
        handIndex: gesture.handIndex,
        isLeft: gesture.isLeft,
        duration: gesture.fistHold.duration,
        position: gesture.fistHold.position
      });
    });

    // 发布双击捏合事件
    doublePinchGestures.forEach(gesture => {
      this.eventBus.emit('gesture:double-pinch', {
        handIndex: gesture.handIndex,
        isLeft: gesture.isLeft,
        timestamp
      });
    });
  }

  /**
   * 获取运行状态
   */
  getIsRunning(): boolean {
    return this.isRunning;
  }
}