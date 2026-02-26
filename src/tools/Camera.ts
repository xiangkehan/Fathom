/**
 * 相机工具
 * 
 * 根据 AGENTS.md 规范：
 * - 取景框跟随手掌
 * - 拍照反馈：边框闪烁 + 缩略图飞入 + 快门音效
 */

import type { Landmark } from '../hand/types';

import { LandmarkIndex } from '../hand/types';

/** 相机配置 */
export interface CameraToolConfig {
  /** 取景框宽度（归一化） */
  viewfinderWidth: number;
  /** 取景框高度（归一化） */
  viewfinderHeight: number;
  /** 边框颜色 */
  borderColor: string;
  /** 拍照闪烁时长（ms） */
  flashDuration: number;
}

/** 默认配置 */
const DEFAULT_CAMERA_CONFIG: CameraToolConfig = {
  viewfinderWidth: 0.3,
  viewfinderHeight: 0.2,
  borderColor: '#FFFFFF',
  flashDuration: 150,
};

/** 拍照结果 */
export interface PhotoResult {
  /** 图像数据（DataURL） */
  dataUrl: string;
  /** 拍摄时间 */
  timestamp: number;
  /** 宽度 */
  width: number;
  /** 高度 */
  height: number;
}

/** 相机状态 */
export type CameraState = 'idle' | 'ready' | 'capturing' | 'captured';

/** 相机工具 */
export class CameraTool {
  private config: CameraToolConfig;
  private state: CameraState = 'idle';
  private isActive = false;
  private viewfinder: HTMLDivElement | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private photos: PhotoResult[] = [];

  /** 状态变化回调 */
  private onStateChange?: (state: CameraState) => void;
  /** 拍照完成回调 */
  private onPhotoTaken?: (photo: PhotoResult) => void;

  constructor(config: Partial<CameraToolConfig> = {}) {
    this.config = { ...DEFAULT_CAMERA_CONFIG, ...config };
    this.createCanvas();
  }

  /** 设置视频元素引用 */
  setVideoElement(video: HTMLVideoElement): void {
    this.videoElement = video;
  }

  /** 设置状态变化回调 */
  setOnStateChange(callback: (state: CameraState) => void): void {
    this.onStateChange = callback;
  }

  /** 设置拍照完成回调 */
  setOnPhotoTaken(callback: (photo: PhotoResult) => void): void {
    this.onPhotoTaken = callback;
  }

  /** 激活工具 */
  activate(): void {
    this.isActive = true;
    this.state = 'ready';
    this.onStateChange?.(this.state);
    this.createViewfinder();
  }

  /** 停用工具 */
  deactivate(): void {
    this.isActive = false;
    this.state = 'idle';
    this.onStateChange?.(this.state);
    this.removeViewfinder();
  }

  /** 更新取景框位置 */
  updateViewfinder(hand: Landmark[]): void {
    if (!this.isActive || !this.viewfinder) return;

    // 使用手掌中心作为取景框中心
    const palmCenter = this.getPalmCenter(hand);
    if (!palmCenter) return;

    // 转换为屏幕坐标
    const screenX = palmCenter.x * window.innerWidth;
    const screenY = palmCenter.y * window.innerHeight;

    // 更新位置
    this.viewfinder.style.left = `${screenX}px`;
    this.viewfinder.style.top = `${screenY}px`;
  }

  /** 获取手掌中心 */
  private getPalmCenter(landmarks: Landmark[]): Landmark | null {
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
      if (!landmarks[idx]) return null;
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

  /** 创建取景框 */
  private createViewfinder(): void {
    this.viewfinder = document.createElement('div');
    this.viewfinder.className = 'camera-viewfinder';
    this.viewfinder.style.cssText = `
      position: fixed;
      transform: translate(-50%, -50%);
      width: ${this.config.viewfinderWidth * window.innerWidth}px;
      height: ${this.config.viewfinderHeight * window.innerHeight}px;
      border: 3px solid ${this.config.borderColor};
      border-radius: 8px;
      pointer-events: none;
      z-index: 50;
      box-shadow: 0 0 10px rgba(255, 255, 255, 0.5);
    `;

    // 添加角落标记
    const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    corners.forEach((corner) => {
      const marker = document.createElement('div');
      marker.style.cssText = `
        position: absolute;
        width: 20px;
        height: 20px;
        border: 3px solid ${this.config.borderColor};
      `;

      switch (corner) {
        case 'top-left':
          marker.style.top = '-3px';
          marker.style.left = '-3px';
          marker.style.borderRight = 'none';
          marker.style.borderBottom = 'none';
          break;
        case 'top-right':
          marker.style.top = '-3px';
          marker.style.right = '-3px';
          marker.style.borderLeft = 'none';
          marker.style.borderBottom = 'none';
          break;
        case 'bottom-left':
          marker.style.bottom = '-3px';
          marker.style.left = '-3px';
          marker.style.borderRight = 'none';
          marker.style.borderTop = 'none';
          break;
        case 'bottom-right':
          marker.style.bottom = '-3px';
          marker.style.right = '-3px';
          marker.style.borderLeft = 'none';
          marker.style.borderTop = 'none';
          break;
      }

      this.viewfinder?.appendChild(marker);
    });

    document.body.appendChild(this.viewfinder);
  }

  /** 移除取景框 */
  private removeViewfinder(): void {
    if (this.viewfinder && this.viewfinder.parentNode) {
      this.viewfinder.parentNode.removeChild(this.viewfinder);
      this.viewfinder = null;
    }
  }

  /** 拍照 */
  capture(): PhotoResult | null {
    if (!this.isActive || !this.videoElement) return null;

    this.state = 'capturing';
    this.onStateChange?.(this.state);

    // 触发闪烁效果
    this.flash();

    // 播放快门音效
    this.playShutterSound();

    // 捕获图像
    const photo = this.captureFrame();

    if (photo) {
      this.photos.push(photo);
      this.state = 'captured';
      this.onStateChange?.(this.state);
      this.onPhotoTaken?.(photo);

      // 显示缩略图飞入动画
      this.showThumbnailAnimation(photo);

      // 短暂延迟后恢复
      setTimeout(() => {
        if (this.isActive) {
          this.state = 'ready';
          this.onStateChange?.(this.state);
        }
      }, 500);
    }

    return photo;
  }

  /** 闪烁效果 */
  private flash(): void {
    if (!this.viewfinder) return;

    const originalBorder = this.viewfinder.style.borderColor;
    this.viewfinder.style.borderColor = '#FFFF00';
    this.viewfinder.style.boxShadow = '0 0 30px rgba(255, 255, 0, 0.8)';

    setTimeout(() => {
      if (this.viewfinder) {
        this.viewfinder.style.borderColor = originalBorder;
        this.viewfinder.style.boxShadow = '0 0 10px rgba(255, 255, 255, 0.5)';
      }
    }, this.config.flashDuration);
  }

  /** 播放快门音效 */
  private playShutterSound(): void {
    // 使用Web Audio API生成简单快门音
    try {
      const audioContext = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.frequency.value = 1000;
      oscillator.type = 'sine';

      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.1);
    } catch {
      // 音频播放失败时静默处理
    }
  }

  /** 创建画布 */
  private createCanvas(): void {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1280;
    this.canvas.height = 720;
  }

  /** 捕获帧 */
  private captureFrame(): PhotoResult | null {
    if (!this.videoElement || !this.canvas) return null;

    const ctx = this.canvas.getContext('2d');
    if (!ctx) return null;

    // 绘制视频帧到画布
    ctx.drawImage(
      this.videoElement,
      0,
      0,
      this.canvas.width,
      this.canvas.height
    );

    return {
      dataUrl: this.canvas.toDataURL('image/jpeg', 0.9),
      timestamp: Date.now(),
      width: this.canvas.width,
      height: this.canvas.height,
    };
  }

  /** 显示缩略图飞入动画 */
  private showThumbnailAnimation(photo: PhotoResult): void {
    const thumbnail = document.createElement('div');
    thumbnail.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      width: 100px;
      height: 75px;
      background-image: url(${photo.dataUrl});
      background-size: cover;
      background-position: center;
      border: 2px solid white;
      border-radius: 4px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      z-index: 100;
      animation: flyIn 0.5s ease-out;
    `;

    // 添加动画样式
    const style = document.createElement('style');
    style.textContent = `
      @keyframes flyIn {
        from {
          transform: translate(200%, 200%) scale(0);
          opacity: 0;
        }
        to {
          transform: translate(0, 0) scale(1);
          opacity: 1;
        }
      }
    `;
    document.head.appendChild(style);

    document.body.appendChild(thumbnail);

    // 3秒后淡出
    setTimeout(() => {
      thumbnail.style.transition = 'opacity 0.5s';
      thumbnail.style.opacity = '0';
      setTimeout(() => {
        thumbnail.remove();
      }, 500);
    }, 3000);
  }

  /** 获取所有照片 */
  getPhotos(): PhotoResult[] {
    return [...this.photos];
  }

  /** 获取当前状态 */
  getState(): CameraState {
    return this.state;
  }

  /** 销毁资源 */
  dispose(): void {
    this.removeViewfinder();
    this.photos = [];
    this.canvas = null;
  }
}
