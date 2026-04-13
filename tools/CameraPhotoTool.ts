/**
 * CameraPhotoTool - 拍照工具（用于研究笔记拍照题）
 * 
 * 在主屏幕上显示多个建筑候选图像
 * 用户通过取景框选择正确的建筑并拍照
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { Z_LAYER_CONTENT_TARGET_IMAGE, Z_LAYER_EFFECT_FLASH } from '../src/config/index.js';
import type { HitTestResult } from './types.js';

/**
 * 坐标点类型
 */
interface Point {
  x: number;
  y: number;
}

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

  // 比耶手势状态（用于触发拍照）
  private peaceState = {
    leftHand: false,
    rightHand: false
  };

  // 拍照后锁定状态（等待手势结束才能再次拍照）
  private isPhotoLocked: boolean = false;

  /**
   * 构造函数
   */
  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.createElements();
  }

  /**
   * 设置任务配置（在 activate 前调用）
   */
  setTaskConfig(config: {
    blankId: string;
    candidates: string[];
    correctIndex: number;
  }): void {
    this.blankId = config.blankId;
    this.candidates = config.candidates;
    this.correctIndex = config.correctIndex;
    console.log('[CameraPhotoTool] 任务配置已设置:', config.blankId);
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
      background: rgba(242, 239, 232, 0.85);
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
   * 激活拍照工具
   */
  activate(): void {
    if (!this.blankId || this.candidates.length === 0) {
      console.warn('[CameraPhotoTool] 激活失败：未设置任务配置，请先调用 setTaskConfig()');
      return;
    }
    
    this.candidateElements = [];
    
    this.renderCandidates();
    this.show();
    this.state = PhotoState.ACTIVE;
    
    // 初始化取景框位置到屏幕中央
    this.updateViewfinderPosition(
      window.innerWidth / 2 - this.viewfinderSize.width / 2,
      window.innerHeight / 2 - this.viewfinderSize.height / 2
    );
    
    console.log('[CameraPhotoTool] 工具已激活');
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
    this.peaceState = { leftHand: false, rightHand: false };
    this.isPhotoLocked = false;
    console.log('[CameraPhotoTool] 工具已停用');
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
   * 捏合开始（由 ToolManager 调用）
   * 用于移动取景框，不再用于拍照
   */
  onPinchStart(handIndex: number, position: Point): void {
    // 捏合仅用于取景框移动，不执行拍照
    // 拍照功能已迁移到比耶手势
  }

  /**
   * 捏合结束（由 ToolManager 调用）
   */
  onPinchEnd(handIndex: number): void {
    // 捏合仅用于取景框移动
  }

  /**
   * 捏合移动（由 ToolManager 调用）
   */
  onPinchMove(handIndex: number, position: Point): void {
    if (this.state !== PhotoState.ACTIVE) return;

    // 更新取景框位置（取景框中心跟随捏合位置）
    this.updateViewfinderPosition(
      position.x - this.viewfinderSize.width / 2,
      position.y - this.viewfinderSize.height / 2
    );
  }

  /**
   * 比耶手势开始（由 ToolManager 调用）
   * 任意一只手比耶即可触发拍照
   */
  onPeaceStart(handIndex: number, position: Point): void {
    if (this.state !== PhotoState.ACTIVE) return;

    // 如果拍照已锁定（等待手势结束），则忽略
    if (this.isPhotoLocked) return;

    // 更新比耶状态
    if (handIndex === 0) {
      this.peaceState.leftHand = true;
    } else if (handIndex === 1) {
      this.peaceState.rightHand = true;
    }

    // 任意一只手比耶即可触发拍照
    if (this.peaceState.leftHand || this.peaceState.rightHand) {
      this.isPhotoLocked = true; // 锁定，等待手势结束
      this.capturePhoto();
    }
  }

  /**
   * 比耶手势结束（由 ToolManager 调用）
   * 手势结束后解锁，允许再次拍照
   */
  onPeaceEnd(handIndex: number): void {
    if (handIndex === 0) {
      this.peaceState.leftHand = false;
    } else if (handIndex === 1) {
      this.peaceState.rightHand = false;
    }

    // 当所有手的比耶都结束时，解锁
    if (!this.peaceState.leftHand && !this.peaceState.rightHand) {
      this.isPhotoLocked = false;
      console.log('[CameraPhotoTool] 比耶手势全部结束，已解锁');
    }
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
   * 检测捏合位置是否命中取景框
   * 用于区域优先级路由，防止移动取景框时意外切换题目
   * @param position 屏幕坐标
   * @returns 命中结果，未命中返回 null
   */
  checkHit(position: { x: number; y: number }): HitTestResult | null {
    if (this.state !== PhotoState.ACTIVE) return null;
    
    // 检测是否命中取景框区域（包括边框区域）
    const hitPadding = 20; // 扩展热区，提高命中率
    const viewfinderRect = {
      left: this.viewfinderPosition.x - hitPadding,
      right: this.viewfinderPosition.x + this.viewfinderSize.width + hitPadding,
      top: this.viewfinderPosition.y - hitPadding,
      bottom: this.viewfinderPosition.y + this.viewfinderSize.height + hitPadding
    };
    
    if (
      position.x >= viewfinderRect.left &&
      position.x <= viewfinderRect.right &&
      position.y >= viewfinderRect.top &&
      position.y <= viewfinderRect.bottom
    ) {
      return {
        hit: true,
        elementType: 'viewfinder',
        elementId: 'viewfinder'
      };
    }
    
    return null;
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
