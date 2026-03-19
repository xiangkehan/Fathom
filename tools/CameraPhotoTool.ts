/**
 * CameraPhotoTool - 拍照工具（用于研究笔记拍照题）
 * 
 * 在主屏幕上显示多个建筑候选图像
 * 用户通过取景框选择正确的建筑并拍照
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { Z_LAYER_CONTENT_TARGET_IMAGE, Z_LAYER_EFFECT_FLASH } from '../src/config/index.js';

/**
 * 拍照工具状态
 */
enum PhotoState {
  IDLE = 'idle',
  ACTIVE = 'active',
  CAPTURING = 'capturing',
  COMPLETED = 'completed'
}

/**
 * 拍照工具类
 */
export class CameraPhotoTool {
  private container: HTMLElement | null = null;
  private candidatesContainer: HTMLElement | null = null;
  private viewfinder: HTMLElement | null = null;
  
  private eventBus: Emitter<Events>;
  private state: PhotoState = PhotoState.IDLE;
  
  // 当前配置
  private blankId: string | null = null;
  private candidates: string[] = [];
  private correctIndex: number = -1;
  
  // 取景框位置
  private viewfinderPosition = { x: 0, y: 0 };
  private viewfinderSize = { width: 200, height: 150 };
  
  // 候选图像元素
  private candidateElements: HTMLElement[] = [];
  
  // 双手捏合状态
  private pinchState = {
    leftHand: false,
    rightHand: false
  };

  /**
   * 构造函数
   */
  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.createElements();
    this.setupEventListeners();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 主容器
    this.container = document.createElement('div');
    this.container.className = 'camera-photo-tool';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: ${Z_LAYER_CONTENT_TARGET_IMAGE};
      display: none;
      background: rgba(0, 0, 0, 0.8);
    `;

    // 候选图像容器
    this.candidatesContainer = document.createElement('div');
    this.candidatesContainer.className = 'candidates-container';
    this.candidatesContainer.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      display: flex;
      gap: 40px;
      align-items: center;
      justify-content: center;
    `;

    this.container.appendChild(this.candidatesContainer);

    // 取景框
    this.viewfinder = document.createElement('div');
    this.viewfinder.className = 'viewfinder';
    this.viewfinder.style.cssText = `
      position: absolute;
      width: ${this.viewfinderSize.width}px;
      height: ${this.viewfinderSize.height}px;
      border: 3px solid #fbbf24;
      border-radius: 8px;
      box-shadow: 
        0 0 0 2px rgba(0,0,0,0.5),
        inset 0 0 0 1px rgba(255,255,255,0.3);
      pointer-events: none;
      z-index: ${Z_LAYER_CONTENT_TARGET_IMAGE + 1};
      transition: transform 0.1s ease;
    `;

    // 取景框角落标记
    const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    corners.forEach(corner => {
      const marker = document.createElement('div');
      marker.className = `viewfinder-corner ${corner}`;
      marker.style.cssText = `
        position: absolute;
        width: 12px;
        height: 12px;
        border-color: #fbbf24;
        border-style: solid;
        ${corner.includes('top') ? 'top: -3px; border-top-width: 3px;' : 'bottom: -3px; border-bottom-width: 3px;'}
        ${corner.includes('left') ? 'left: -3px; border-left-width: 3px;' : 'right: -3px; border-right-width: 3px;'}
      `;
      this.viewfinder!.appendChild(marker);
    });

    this.container.appendChild(this.viewfinder);
    document.body.appendChild(this.container);
  }

  /**
   * 设置事件监听
   */
  private setupEventListeners(): void {
    // 监听拍照激活事件
    this.eventBus.on('tool:camera:activate', (data: any) => {
      this.activate(data.blankId, data.candidates, data.correctIndex);
    });

    // 监听手势事件
    this.eventBus.on('hand:pinch:start', (data: any) => {
      if (this.state === PhotoState.ACTIVE) {
        this.onPinchStart(data);
      }
    });

    this.eventBus.on('hand:pinch:end', (data: any) => {
      if (this.state === PhotoState.ACTIVE || this.state === PhotoState.CAPTURING) {
        this.onPinchEnd(data);
      }
    });

    this.eventBus.on('hand:pinch:move', (data: any) => {
      if (this.state === PhotoState.ACTIVE) {
        this.onPinchMove(data);
      }
    });
  }

  /**
   * 激活拍照工具
   */
  activate(blankId: string, candidates: string[], correctIndex: number): void {
    this.blankId = blankId;
    this.candidates = candidates;
    this.correctIndex = correctIndex;
    this.candidateElements = [];
    
    this.renderCandidates();
    this.show();
    this.state = PhotoState.ACTIVE;
    
    // 初始化取景框位置到屏幕中央
    this.updateViewfinderPosition(
      window.innerWidth / 2 - this.viewfinderSize.width / 2,
      window.innerHeight / 2 - this.viewfinderSize.height / 2
    );
  }

  /**
   * 停用拍照工具
   */
  deactivate(): void {
    this.hide();
    this.state = PhotoState.IDLE;
    this.blankId = null;
    this.candidates = [];
    this.candidateElements = [];
    this.pinchState = { leftHand: false, rightHand: false };
  }

  /**
   * 显示工具
   */
  private show(): void {
    if (this.container) {
      this.container.style.display = 'block';
    }
  }

  /**
   * 隐藏工具
   */
  private hide(): void {
    if (this.container) {
      this.container.style.display = 'none';
    }
    
    // 清空候选图像
    if (this.candidatesContainer) {
      this.candidatesContainer.innerHTML = '';
    }
  }

  /**
   * 渲染候选图像
   */
  private renderCandidates(): void {
    if (!this.candidatesContainer) return;

    this.candidatesContainer.innerHTML = '';
    this.candidateElements = [];

    this.candidates.forEach((src, index) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'candidate-image-wrapper';
      wrapper.style.cssText = `
        position: relative;
        width: 280px;
        height: 200px;
        border-radius: 8px;
        overflow: hidden;
        transition: transform 0.2s ease;
      `;
      wrapper.dataset.index = String(index);

      const img = document.createElement('img');
      img.src = src;
      img.style.cssText = `
        width: 100%;
        height: 100%;
        object-fit: cover;
      `;

      wrapper.appendChild(img);
      this.candidatesContainer!.appendChild(wrapper);
      this.candidateElements.push(wrapper);
    });
  }

  /**
   * 更新取景框位置
   */
  private updateViewfinderPosition(x: number, y: number): void {
    this.viewfinderPosition = { x, y };
    
    if (this.viewfinder) {
      this.viewfinder.style.left = `${x}px`;
      this.viewfinder.style.top = `${y}px`;
    }

    // 检查框选状态
    this.checkFraming();
  }

  /**
   * 检查取景框框选了哪个图像
   */
  private checkFraming(): void {
    const viewfinderRect = {
      left: this.viewfinderPosition.x,
      right: this.viewfinderPosition.x + this.viewfinderSize.width,
      top: this.viewfinderPosition.y,
      bottom: this.viewfinderPosition.y + this.viewfinderSize.height,
      centerX: this.viewfinderPosition.x + this.viewfinderSize.width / 2,
      centerY: this.viewfinderPosition.y + this.viewfinderSize.height / 2
    };

    this.candidateElements.forEach((element, index) => {
      const rect = element.getBoundingClientRect();
      
      // 计算取景框中心是否在图像区域内
      const isFramed =
        viewfinderRect.centerX >= rect.left &&
        viewfinderRect.centerX <= rect.right &&
        viewfinderRect.centerY >= rect.top &&
        viewfinderRect.centerY <= rect.bottom;

      if (isFramed) {
        // 被框选：轻微放大
        element.style.transform = 'scale(1.05)';
        element.style.boxShadow = '0 8px 32px rgba(251, 191, 36, 0.4)';
        element.dataset.framed = 'true';
      } else {
        // 未被框选：恢复原状
        element.style.transform = 'scale(1)';
        element.style.boxShadow = 'none';
        element.dataset.framed = 'false';
      }
    });
  }

  /**
   * 获取当前被框选的图像索引
   */
  private getFramedIndex(): number {
    for (let i = 0; i < this.candidateElements.length; i++) {
      if (this.candidateElements[i].dataset.framed === 'true') {
        return i;
      }
    }
    return -1;
  }

  /**
   * 捏合开始
   */
  private onPinchStart(data: any): void {
    const { handIndex } = data;
    
    if (handIndex === 0) {
      this.pinchState.leftHand = true;
    } else if (handIndex === 1) {
      this.pinchState.rightHand = true;
    }

    // 检查是否双手捏合
    if (this.pinchState.leftHand && this.pinchState.rightHand) {
      this.capturePhoto();
    }
  }

  /**
   * 捏合结束
   */
  private onPinchEnd(data: any): void {
    const { handIndex } = data;
    
    if (handIndex === 0) {
      this.pinchState.leftHand = false;
    } else if (handIndex === 1) {
      this.pinchState.rightHand = false;
    }
  }

  /**
   * 捏合移动
   */
  private onPinchMove(data: any): void {
    const { x, y } = data;
    
    // 更新取景框位置（取景框中心跟随捏合位置）
    this.updateViewfinderPosition(
      x - this.viewfinderSize.width / 2,
      y - this.viewfinderSize.height / 2
    );
  }

  /**
   * 拍照
   */
  private capturePhoto(): void {
    this.state = PhotoState.CAPTURING;

    const framedIndex = this.getFramedIndex();
    
    if (framedIndex === -1) {
      // 未框选任何图像
      this.showErrorFeedback('请将取景框对准建筑图像');
      this.state = PhotoState.ACTIVE;
      return;
    }

    if (framedIndex === this.correctIndex) {
      // 正确答案
      this.showSuccessFeedback();
      
      setTimeout(() => {
        this.completePhoto(framedIndex);
      }, 500);
    } else {
      // 错误答案：抖动动画
      this.shakeCandidate(framedIndex);
      this.showErrorFeedback('再找找看');
      this.state = PhotoState.ACTIVE;
    }
  }

  /**
   * 抖动动画（错误反馈）
   */
  private shakeCandidate(index: number): void {
    const element = this.candidateElements[index];
    if (!element) return;

    // 添加抖动动画
    element.style.animation = 'shake 0.5s ease-in-out';
    
    // 定义抖动动画
    const style = document.createElement('style');
    style.textContent = `
      @keyframes shake {
        0%, 100% { transform: translateX(0) scale(1.05); }
        25% { transform: translateX(-10px) scale(1.05); }
        75% { transform: translateX(10px) scale(1.05); }
      }
    `;
    document.head.appendChild(style);

    // 动画结束后移除
    setTimeout(() => {
      element.style.animation = '';
      style.remove();
    }, 500);
  }

  /**
   * 显示成功反馈
   */
  private showSuccessFeedback(): void {
    // 在取景框显示绿色闪光效果
    if (this.viewfinder) {
      this.viewfinder.style.borderColor = '#22c55e';
      this.viewfinder.style.boxShadow = '0 0 20px rgba(34, 197, 94, 0.6)';
    }
  }

  /**
   * 显示错误反馈
   */
  private showErrorFeedback(message: string): void {
    // 创建临时提示
    const toast = document.createElement('div');
    toast.className = 'photo-error-toast';
    toast.style.cssText = `
      position: fixed;
      top: 15%;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(220, 38, 38, 0.9);
      color: white;
      padding: 12px 24px;
      border-radius: 8px;
      font-size: 14px;
      z-index: ${Z_LAYER_EFFECT_FLASH};
      animation: fadeInOut 2s ease;
    `;
    toast.textContent = message;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.remove();
    }, 2000);
  }

  /**
   * 完成拍照
   */
  private completePhoto(selectedIndex: number): void {
    this.state = PhotoState.COMPLETED;
    
    // 发送完成事件
    if (this.blankId) {
      this.eventBus.emit('tool:camera:completed', {
        blankId: this.blankId,
        selectedIndex
      });
    }

    // 延迟后关闭工具
    setTimeout(() => {
      this.deactivate();
    }, 500);
  }

  /**
   * 销毁工具
   */
  destroy(): void {
    this.deactivate();
    
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    
    this.container = null;
    this.candidatesContainer = null;
    this.viewfinder = null;
  }
}