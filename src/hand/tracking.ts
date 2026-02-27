/**
 * MediaPipe Hands 手部追踪集成
 * 
 * 使用 @mediapipe/tasks-vision 进行手部关键点检测
 */

import { HandLandmarker, FilesetResolver, HandLandmarkerResult } from '@mediapipe/tasks-vision';
import type {
  IHandTracker,
  TrackerStatus,
  TrackerConfig,
  HandTrackingResult,
  DetectedHand,
  Landmark,
  GestureState,
} from './types';

import { DEFAULT_TRACKER_CONFIG } from './types';


/** 手部追踪器实现 */
export class HandTracker implements IHandTracker {
  private _status: TrackerStatus = 'idle';
  private handLandmarker: HandLandmarker | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private animationFrameId: number | null = null;
  private resultCallback: ((result: HandTrackingResult) => void) | null = null;
  private lastResult: HandTrackingResult | null = null;
  
  constructor(private config: TrackerConfig = DEFAULT_TRACKER_CONFIG) {}

  
  get status(): TrackerStatus {
    return this._status;
  }
  
  /**
   * 初始化追踪器
   * 加载 MediaPipe 模型
   */
  async initialize(): Promise<void> {
    this._status = 'initializing';
    
    try {
      // 使用本地 WASM 文件
      const vision = await FilesetResolver.forVisionTasks(
        '/wasm'
      );
      
      // 创建 HandLandmarker
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/hand_landmarker.task',  // 使用本地模型
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: this.config.maxHands,
        minHandDetectionConfidence: this.config.minDetectionConfidence,
        minHandPresenceConfidence: this.config.minDetectionConfidence,
        minTrackingConfidence: this.config.minTrackingConfidence,
      });
      this._status = 'ready';
    } catch (error) {
      this._status = 'error';
      throw new Error(`HandTracker 初始化失败: ${error}`);
    }
  }
  
  /**
   * 开始追踪
   * 请求摄像头权限并开始检测循环
   */
  async start(): Promise<void> {
    if (this._status !== 'ready' || !this.handLandmarker) {
      throw new Error('HandTracker 未就绪，请先调用 initialize()');
    }
    
    try {
      // 获取摄像头流
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: 'user',
        },
      });
      
      // 创建视频元素
      this.videoElement = document.createElement('video');
      this.videoElement.srcObject = stream;
      this.videoElement.setAttribute('playsinline', '');
      await this.videoElement.play();
      
      this._status = 'tracking';
      
      // 开始检测循环
      this.detectLoop();
    } catch (error) {
      if ((error as DOMException).name === 'NotAllowedError') {
        this._status = 'permission_denied';
      } else {
        this._status = 'error';
      }
      throw error;
    }
  }
  
  /**
   * 停止追踪
   */
  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    
    if (this.videoElement) {
      const stream = this.videoElement.srcObject as MediaStream;
      stream?.getTracks().forEach(track => track.stop());
      this.videoElement = null;
    }
    
    this._status = 'ready';
  }
  
  /**
   * 获取最新追踪结果
   */
  getLatestResult(): HandTrackingResult | null {
    return this.lastResult;
  }
  
  /**
   * 从外部视频元素检测（用于自定义渲染循环）
   * @param video 外部视频元素
   * @returns 检测结果
   */
  detectFromVideo(video: HTMLVideoElement): HandTrackingResult | null {
    if (this._status !== 'ready' || !this.handLandmarker) {
      return null;
    }
    
    if (video.readyState < 2) {
      return null;
    }
    
    const timestamp = performance.now();
    const results = this.handLandmarker.detectForVideo(video, timestamp);
    const trackingResult = this.convertResult(results, timestamp);
    this.lastResult = trackingResult;
    
    // 触发回调
    if (this.resultCallback) {
      this.resultCallback(trackingResult);
    }
    
    return trackingResult;
  }
  
  /**
   * 设置结果回调
   */
  onResult(callback: (result: HandTrackingResult) => void): void {
    this.resultCallback = callback;
  }
  
  /**
   * 销毁资源
   */
  destroy(): void {
    this.stop();
    
    if (this.handLandmarker) {
      this.handLandmarker.close();
      this.handLandmarker = null;
    }
    
    this._status = 'idle';
  }
  
  /**
   * 检测循环
   */
  private detectLoop = (): void => {
    if (this._status !== 'tracking' || !this.videoElement || !this.handLandmarker) {
      return;
    }
    
    const video = this.videoElement;
    const timestamp = performance.now();
    
    // 执行检测
    const results = this.handLandmarker.detectForVideo(video, timestamp);
    
    // 转换结果
    const trackingResult = this.convertResult(results, timestamp);
    this.lastResult = trackingResult;
    
    // 触发回调
    if (this.resultCallback) {
      this.resultCallback(trackingResult);
    }
    
    // 继续下一帧
    this.animationFrameId = requestAnimationFrame(this.detectLoop);
  };
  
  /**
   * 转换 MediaPipe 结果为内部格式
   */
  private convertResult(results: HandLandmarkerResult, timestamp: number): HandTrackingResult {
    const hands: DetectedHand[] = [];
    
    if (results.landmarks && results.handedness) {
      for (let i = 0; i < results.landmarks.length; i++) {
        const landmarks = results.landmarks[i];
        const handedness = results.handedness[i][0];
        // worldLandmarks 可用于3D扩展
        // const worldLandmarks = results.worldLandmarks?.[i];
        
        // 计算手势状态
        const gesture = this.detectGesture(landmarks as Landmark[]);
        
        hands.push({
          handedness: this.config.mirrorMode 
            ? (handedness.categoryName === 'Left' ? 'Right' : 'Left') // 镜像时左右反转
            : handedness.categoryName as 'Left' | 'Right',
          landmarks: landmarks as Landmark[],
          confidence: handedness.score,
          gesture,
        });
      }
    }
    
    return {
      hands,
      isReliable: hands.length > 0 && hands.every(h => h.confidence > 0.7),
      timestamp,
    };
  }
  
  /**
   * 检测手势状态
   */
  private detectGesture(landmarks: Landmark[]): GestureState {
    // 拇指尖(4) 和 食指尖(8) 的距离
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    const pinchDistance = this.calculateDistance(thumbTip, indexTip);
    
    // 捏合阈值 0.05
    const isPinching = pinchDistance < 0.05;
    const pinchStrength = Math.max(0, 1 - pinchDistance / 0.1);
    
    // 捏合点位置（拇指尖和食指尖的中点）
    const pinchPoint: Landmark = {
      x: (thumbTip.x + indexTip.x) / 2,
      y: (thumbTip.y + indexTip.y) / 2,
      z: (thumbTip.z + indexTip.z) / 2,
    };
    
    // 握拳检测：所有指尖到手腕的距离
    const wrist = landmarks[0];
    const fingerTips = [4, 8, 12, 16, 20]; // 各指尖索引
    const fingerNames = ['拇指', '食指', '中指', '无名指', '小指'];
    let fistScore = 0;
    const distances: number[] = [];
    
    for (let i = 0; i < fingerTips.length; i++) {
      const tipIndex = fingerTips[i];
      const distance = this.calculateDistance(landmarks[tipIndex], wrist);
      distances.push(distance);
      // 如果指尖靠近手腕，增加握拳分数（阈值放宽到 0.25）
      if (distance < 0.25) {
        fistScore += 1;
      }
    }
    
    // 调试：输出指尖距离
    console.log('👊 握拳检测:', {
      distances: distances.map((d, i) => `${fingerNames[i]}:${d.toFixed(3)}`).join(', '),
      fistScore,
      isFist: fistScore >= 3
    });
    
    // 至少 3 个指尖靠近手腕（拇指和食指可能不完全贴合）
    const isFist = fistScore >= 3;
    return {
      isPinching,
      pinchStrength,
      isFist,
      fistDuration: 0, // 持续时间需要外部状态机计算
      pinchPoint: isPinching ? pinchPoint : undefined,
    };
  }
  
  /**
   * 计算两点间的3D距离
   */
  private calculateDistance(p1: Landmark, p2: Landmark): number {
    return Math.sqrt(
      (p1.x - p2.x) ** 2 +
      (p1.y - p2.y) ** 2 +
      (p1.z - p2.z) ** 2
    );
  }
}

/**
 * 创建手部追踪器实例
 */
export function createHandTracker(config?: Partial<TrackerConfig>): HandTracker {
  return new HandTracker({
    maxHands: config?.maxHands ?? 2,
    minDetectionConfidence: config?.minDetectionConfidence ?? 0.7,
    minTrackingConfidence: config?.minTrackingConfidence ?? 0.5,
    mirrorMode: config?.mirrorMode ?? false,
  });
}
