import type { Emitter } from 'mitt';
import type { Events } from '../core/EventBus.js';

/**
 * VideoPreview - 视频预览组件
 * 
 * 职责：显示摄像头实时画面，固定在右下角
 * 特点：
 * - 可切换显示/隐藏
 * - 小尺寸 160x120，不干扰主视觉
 * - 只负责显示，不参与追踪逻辑
 */
export class VideoPreview {
  private container: HTMLDivElement;
  private videoElement: HTMLVideoElement;
  private eventBus: Emitter<Events>;
  private isVisible = true;

  constructor(container: HTMLDivElement, eventBus: Emitter<Events>) {
    this.container = container;
    this.eventBus = eventBus;
    
    // 查找或创建 video 元素
    const video = container.querySelector('video');
    if (!video) {
      throw new Error('[VideoPreview] 容器内需要包含 video 元素');
    }
    this.videoElement = video as HTMLVideoElement;

    // 订阅显示/隐藏事件
    this.eventBus.on('camera:preview:toggle', (visible) => {
      this.setVisible(visible);
    });

    console.log('[VideoPreview] 初始化完成');
  }

  /**
   * 获取 video 元素（用于 HandTracker）
   */
  getVideoElement(): HTMLVideoElement {
    return this.videoElement;
  }

  /**
   * 设置显示/隐藏
   */
  setVisible(visible: boolean): void {
    this.isVisible = visible;
    this.container.style.display = visible ? 'block' : 'none';
  }

  /**
   * 切换显示状态
   */
  toggle(): void {
    this.setVisible(!this.isVisible);
  }

  /**
   * 获取当前显示状态
   */
  getIsVisible(): boolean {
    return this.isVisible;
  }
}