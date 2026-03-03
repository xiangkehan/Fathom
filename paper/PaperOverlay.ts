/**
 * PaperOverlay - 文献覆盖层组件
 * 
 * 在主场景中显示文献图片和测量标记点
 * 支持图片飞入/飞出动画
 * 标记点吸附到测量工具
 */

import type { Paper, Task, MeasurementTask, PhotoTask, Point } from './types.js';
import { MarkerState } from './types.js';
import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { Z_LAYER_CONTENT_PAPER_OVERLAY, Z_LAYER_PANEL_PHOTO_OPTIONS } from '../src/config/index.js';

/**
 * 覆盖层配置
 */
interface PaperOverlayConfig {
  /** 图片宽度 */
  imageWidth: number;
  /** 图片高度 */
  imageHeight: number;
  /** 标记点半径 */
  markerRadius: number;
  /** 吸附半径（像素） */
  snapRadius: number;
  /** z-index层级 */
  zIndex: number;
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: PaperOverlayConfig = {
  imageWidth: 600,
  imageHeight: 400,
  markerRadius: 12,
  snapRadius: 30,
  zIndex: Z_LAYER_CONTENT_PAPER_OVERLAY
};

/**
 * 标记点数据
 */
interface OverlayMarker {
  id: string;
  element: HTMLElement;
  position: Point;
  state: MarkerState;
  taskId: string;
  label: string;
}

/**
 * 拍照选项元素
 */
interface PhotoOptionElement {
  id: string;
  element: HTMLElement;
  image: string;
  isCorrect: boolean;
}

/**
 * 文献覆盖层类
 */
export class PaperOverlay {
  private container: HTMLElement | null = null;
  private imageContainer: HTMLElement | null = null;
  private imageElement: HTMLImageElement | null = null;
  private markerContainer: HTMLElement | null = null;
  private taskDescription: HTMLElement | null = null;
  private photoOptionsContainer: HTMLElement | null = null;
  
  private config: PaperOverlayConfig;
  private eventBus: Emitter<Events>;
  
  // 当前显示的文献
  private currentPaper: Paper | null = null;
  
  // 标记点映射
  private markers: Map<string, OverlayMarker> = new Map();
  
  // 拍照选项
  private photoOptions: PhotoOptionElement[] = [];
  
  // 是否可见
  private isVisible: boolean = false;

  /**
   * 构造函数
   */
  constructor(eventBus: Emitter<Events>, config: Partial<PaperOverlayConfig> = {}) {
    this.eventBus = eventBus;
    this.config = { ...DEFAULT_CONFIG, ...config };
    
    this.createElements();
    this.bindEvents();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 主容器
    this.container = document.createElement('div');
    this.container.className = 'paper-overlay';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      z-index: ${this.config.zIndex};
      opacity: 0;
      transition: opacity 0.5s ease;
    `;

    // 图片容器
    this.imageContainer = document.createElement('div');
    this.imageContainer.className = 'paper-image-container';
    this.imageContainer.style.cssText = `
      position: relative;
      width: ${this.config.imageWidth}px;
      height: ${this.config.imageHeight}px;
      transform: scale(0.8) translateY(100px);
      transition: transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
      box-shadow: 
        0 25px 50px rgba(0, 0, 0, 0.3),
        0 10px 20px rgba(0, 0, 0, 0.2);
      border-radius: 8px;
      overflow: hidden;
      background: #f5f0e8;
      pointer-events: auto;
    `;

    // 文献图片
    this.imageElement = document.createElement('img');
    this.imageElement.style.cssText = `
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: #e8e4dc;
    `;
    this.imageContainer.appendChild(this.imageElement);

    // 标记点容器
    this.markerContainer = document.createElement('div');
    this.markerContainer.className = 'paper-markers';
    this.markerContainer.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    `;
    this.imageContainer.appendChild(this.markerContainer);

    // 任务描述
    this.taskDescription = document.createElement('div');
    this.taskDescription.className = 'paper-task-description';
    this.taskDescription.style.cssText = `
      position: absolute;
      bottom: -60px;
      left: 0;
      right: 0;
      padding: 16px 20px;
      background: linear-gradient(180deg, rgba(74, 55, 40, 0.95) 0%, rgba(53, 40, 30, 0.98) 100%);
      color: #f5f0e8;
      font-size: 14px;
      line-height: 1.6;
      text-align: center;
      border-radius: 0 0 8px 8px;
      font-family: 'Noto Serif SC', serif;
      opacity: 0;
      transform: translateY(10px);
      transition: all 0.3s ease;
    `;
    this.imageContainer.appendChild(this.taskDescription);

    // 拍照选项容器（初始隐藏）
    this.photoOptionsContainer = document.createElement('div');
    this.photoOptionsContainer.className = 'photo-options';
    this.photoOptionsContainer.style.cssText = `
      position: fixed;
      bottom: 100px;
      left: 50%;
      transform: translateX(-50%);
      display: none;
      gap: 20px;
      padding: 20px;
      background: rgba(245, 240, 232, 0.95);
      border-radius: 12px;
      box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
      pointer-events: auto;
      z-index: ${Z_LAYER_PANEL_PHOTO_OPTIONS};
    `;

    // 组装
    this.container.appendChild(this.imageContainer);
    this.container.appendChild(this.photoOptionsContainer);
    document.body.appendChild(this.container);
  }

  /**
   * 绑定事件
   */
  private bindEvents(): void {
    // 监听标记点吸附事件
    this.eventBus.on('paper:marker:snap', (data: any) => {
      this.handleMarkerSnap(data.markerId, data.position);
    });
  }

  /**
   * 显示文献
   */
  showPaper(paper: Paper): void {
    this.currentPaper = paper;
    this.isVisible = true;

    // 设置图片（初始为黑白）
    this.imageElement!.src = paper.images.grayscale;

    // 显示容器
    this.container!.style.opacity = '1';
    this.container!.style.pointerEvents = 'auto';

    // 飞入动画
    setTimeout(() => {
      this.imageContainer!.style.transform = 'scale(1) translateY(0)';
    }, 50);

    // 创建标记点或拍照选项
    this.createTaskUI(paper.tasks);
  }

  /**
   * 创建任务UI（标记点或拍照选项）
   */
  private createTaskUI(tasks: Task[]): void {
    // 清空现有标记
    this.clearMarkers();
    this.clearPhotoOptions();

    tasks.forEach(task => {
      if (task.type === 'measurement') {
        this.createMeasurementMarker(task as MeasurementTask);
      } else if (task.type === 'photo') {
        this.createPhotoOptions(task as PhotoTask);
      }
    });
  }

  /**
   * 创建测量标记点
   */
  private createMeasurementMarker(task: MeasurementTask): void {
    // 标记点A
    this.createMarker(
      `${task.id}-a`,
      task.pointA,
      MarkerState.PENDING,
      task.id,
      `${task.label} (起点)`
    );

    // 标记点B
    this.createMarker(
      `${task.id}-b`,
      task.pointB,
      MarkerState.PENDING,
      task.id,
      `${task.label} (终点)`
    );
  }

  /**
   * 创建单个标记点
   */
  private createMarker(
    id: string,
    position: Point,
    state: MarkerState,
    taskId: string,
    label: string
  ): void {
    const marker = document.createElement('div');
    marker.className = `paper-marker ${state}`;
    marker.dataset.markerId = id;
    
    const isPending = state === MarkerState.PENDING;
    const isActive = state === MarkerState.ACTIVE;
    const isCompleted = state === MarkerState.COMPLETED;

    marker.style.cssText = `
      position: absolute;
      width: ${this.config.markerRadius * 2}px;
      height: ${this.config.markerRadius * 2}px;
      left: ${position.x - this.config.markerRadius}px;
      top: ${position.y - this.config.markerRadius}px;
      border-radius: 50%;
      cursor: pointer;
      transition: all 0.3s ease;
      ${isPending ? `
        background: radial-gradient(circle, #c41e3a 0%, #a01830 100%);
        box-shadow: 0 0 20px rgba(196, 30, 58, 0.5);
        animation: markerPulse 2s ease-in-out infinite;
      ` : isActive ? `
        background: radial-gradient(circle, #ff4757 0%, #c41e3a 100%);
        box-shadow: 0 0 30px rgba(255, 71, 87, 0.8);
        animation: markerPulse 0.5s ease-in-out infinite;
      ` : `
        background: radial-gradient(circle, #2ecc71 0%, #27ae60 100%);
        box-shadow: 0 0 15px rgba(46, 204, 113, 0.5);
      `}
    `;

    // 添加动画关键帧（如果未添加）
    if (!document.getElementById('marker-animations')) {
      const style = document.createElement('style');
      style.id = 'marker-animations';
      style.textContent = `
        @keyframes markerPulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.2); opacity: 0.8; }
        }
      `;
      document.head.appendChild(style);
    }

    // 标记点标签
    const labelEl = document.createElement('div');
    labelEl.textContent = isCompleted ? '✓' : '●';
    labelEl.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      color: white;
      font-size: ${isCompleted ? '14px' : '8px'};
      font-weight: bold;
      pointer-events: none;
    `;
    marker.appendChild(labelEl);

    // 悬停提示
    marker.title = label;

    this.markerContainer!.appendChild(marker);
    this.markers.set(id, {
      id,
      element: marker,
      position,
      state,
      taskId,
      label
    });
  }

  /**
   * 创建拍照选项
   */
  private createPhotoOptions(task: PhotoTask): void {
    this.photoOptions = [];
    this.photoOptionsContainer!.innerHTML = '';
    this.photoOptionsContainer!.style.display = 'flex';

    // 显示任务描述
    this.showTaskDescription(task.description);

    // 创建选项
    task.options.forEach(option => {
      const optionEl = document.createElement('div');
      optionEl.className = 'photo-option';
      optionEl.dataset.optionId = option.id;
      optionEl.style.cssText = `
        width: 180px;
        height: 135px;
        border-radius: 8px;
        overflow: hidden;
        cursor: pointer;
        transition: all 0.3s ease;
        border: 3px solid transparent;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      `;

      const img = document.createElement('img');
      img.src = option.image;
      img.style.cssText = `
        width: 100%;
        height: 100%;
        object-fit: cover;
      `;
      optionEl.appendChild(img);

      // 悬停效果
      optionEl.addEventListener('mouseenter', () => {
        optionEl.style.transform = 'scale(1.05)';
        optionEl.style.boxShadow = '0 8px 24px rgba(0, 0, 0, 0.25)';
      });

      optionEl.addEventListener('mouseleave', () => {
        optionEl.style.transform = 'scale(1)';
        optionEl.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.15)';
      });

      this.photoOptionsContainer!.appendChild(optionEl);
      this.photoOptions.push({
        id: option.id,
        element: optionEl,
        image: option.image,
        isCorrect: option.id === task.correctAnswer
      });
    });
  }

  /**
   * 显示任务描述
   */
  private showTaskDescription(description: string): void {
    if (this.taskDescription) {
      this.taskDescription.textContent = description;
      this.taskDescription.style.opacity = '1';
      this.taskDescription.style.transform = 'translateY(0)';
    }
  }

  /**
   * 隐藏任务描述
   */
  private hideTaskDescription(): void {
    if (this.taskDescription) {
      this.taskDescription.style.opacity = '0';
      this.taskDescription.style.transform = 'translateY(10px)';
    }
  }

  /**
   * 处理标记点吸附
   */
  private handleMarkerSnap(markerId: string, position: Point): void {
    const marker = this.markers.get(markerId);
    if (marker) {
      marker.element.style.left = `${position.x - this.config.markerRadius}px`;
      marker.element.style.top = `${position.y - this.config.markerRadius}px`;
      this.updateMarkerState(markerId, MarkerState.ACTIVE);
    }
  }

  /**
   * 更新标记点状态
   */
  updateMarkerState(markerId: string, state: MarkerState): void {
    const marker = this.markers.get(markerId);
    if (!marker) return;

    marker.state = state;
    marker.element.className = `paper-marker ${state}`;

    const isPending = state === MarkerState.PENDING;
    const isActive = state === MarkerState.ACTIVE;
    const isCompleted = state === MarkerState.COMPLETED;

    marker.element.style.background = isPending 
      ? 'radial-gradient(circle, #c41e3a 0%, #a01830 100%)'
      : isActive
        ? 'radial-gradient(circle, #ff4757 0%, #c41e3a 100%)'
        : 'radial-gradient(circle, #2ecc71 0%, #27ae60 100%)';
    
    marker.element.style.boxShadow = isPending
      ? '0 0 20px rgba(196, 30, 58, 0.5)'
      : isActive
        ? '0 0 30px rgba(255, 71, 87, 0.8)'
        : '0 0 15px rgba(46, 204, 113, 0.5)';
    
    marker.element.style.animation = isPending
      ? 'markerPulse 2s ease-in-out infinite'
      : isActive
        ? 'markerPulse 0.5s ease-in-out infinite'
        : 'none';

    // 更新标签
    const labelEl = marker.element.querySelector('div');
    if (labelEl) {
      labelEl.textContent = isCompleted ? '✓' : '●';
      labelEl.style.fontSize = isCompleted ? '14px' : '8px';
    }
  }

  /**
   * 检查点是否在吸附范围内
   */
  checkSnapPosition(screenX: number, screenY: number): { markerId: string; position: Point } | null {
    // 将屏幕坐标转换为图片相对坐标
    const rect = this.imageContainer!.getBoundingClientRect();
    const relativeX = screenX - rect.left;
    const relativeY = screenY - rect.top;

    for (const [markerId, marker] of this.markers) {
      if (marker.state === MarkerState.COMPLETED) continue;

      const dx = relativeX - marker.position.x;
      const dy = relativeY - marker.position.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance <= this.config.snapRadius) {
        return { markerId, position: marker.position };
      }
    }

    return null;
  }

  /**
   * 设置文献为完成状态（变彩色）
   */
  setCompleted(): void {
    if (this.currentPaper && this.imageElement) {
      this.imageElement.src = this.currentPaper.images.color;
      this.imageElement.style.filter = 'none';
      
      // 添加金色边框效果
      this.imageContainer!.style.boxShadow = `
        0 25px 50px rgba(0, 0, 0, 0.3),
        0 10px 20px rgba(0, 0, 0, 0.2),
        0 0 0 4px rgba(212, 175, 55, 0.5)
      `;
    }
  }

  /**
   * 隐藏文献
   */
  hide(): void {
    if (!this.isVisible) return;

    // 飞出动画
    this.imageContainer!.style.transform = 'scale(0.8) translateY(-100px)';
    this.container!.style.opacity = '0';
    this.container!.style.pointerEvents = 'none';

    setTimeout(() => {
      this.clearMarkers();
      this.clearPhotoOptions();
      this.hideTaskDescription();
      this.currentPaper = null;
      this.isVisible = false;
    }, 500);
  }

  /**
   * 清空标记点
   */
  private clearMarkers(): void {
    this.markers.forEach(marker => {
      if (marker.element.parentNode) {
        marker.element.parentNode.removeChild(marker.element);
      }
    });
    this.markers.clear();
  }

  /**
   * 清空拍照选项
   */
  private clearPhotoOptions(): void {
    if (this.photoOptionsContainer) {
      this.photoOptionsContainer.innerHTML = '';
      this.photoOptionsContainer.style.display = 'none';
    }
    this.photoOptions = [];
  }

  /**
   * 获取拍照选项
   */
  getPhotoOptions(): PhotoOptionElement[] {
    return this.photoOptions;
  }

  /**
   * 获取当前文献
   */
  getCurrentPaper(): Paper | null {
    return this.currentPaper;
  }

  /**
   * 是否可见
   */
  isShowing(): boolean {
    return this.isVisible;
  }

  /**
   * 销毁
   */
  destroy(): void {
    this.clearMarkers();
    this.clearPhotoOptions();

    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }

    this.container = null;
    this.imageContainer = null;
    this.imageElement = null;
    this.markerContainer = null;
    this.taskDescription = null;
    this.photoOptionsContainer = null;
  }
}
