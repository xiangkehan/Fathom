/**
 * 相机工具
 * 
 * 取景框跟随手掌移动
 * 捏合手势拍照
 * 保存照片数据
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { ToolType, PhotoData } from '../types.js';

/**
 * 相机工具配置
 */
interface CameraToolConfig {
  /** 事件总线 */
  eventBus: Emitter<Events>;
  /** 照片保存回调 */
  onPhotoTaken?: (photo: PhotoData) => void;
}

/**
 * 相机工具状态
 */
enum CameraState {
  IDLE = 'idle',       // 空闲
  PREVIEW = 'preview', // 取景中
  CAPTURING = 'capturing' // 拍摄中
}

/**
 * 相机工具类
 */
export class CameraTool {
  private type = ToolType.CAMERA;
  private state: CameraState = CameraState.IDLE;
  private config: CameraToolConfig;

  // DOM 元素
  private viewfinderElement: HTMLElement | null = null;
  private previewElement: HTMLElement | null = null;

  // 取景框位置
  private framePosition: { x: number; y: number } = { x: 0, y: 0 };

  // 照片计数
  private photoCount: number = 0;

  /**
   * 构造函数
   */
  constructor(config: CameraToolConfig) {
    this.config = config;
    this.createUI();
    console.log('[CameraTool] 初始化完成');
  }

  /**
   * 激活工具
   */
  activate(): void {
    this.state = CameraState.PREVIEW;
    this.showViewfinder();
    console.log('[CameraTool] 工具激活');
  }

  /**
   * 停用工具
   */
  deactivate(): void {
    this.state = CameraState.IDLE;
    this.hideViewfinder();
    this.hidePreview();
    console.log('[CameraTool] 工具停用');
  }

  /**
   * 创建取景框 UI
   */
  private createUI(): void {
    // 取景框
    this.viewfinderElement = document.createElement('div');
    this.viewfinderElement.className = 'camera-viewfinder';
    this.viewfinderElement.style.cssText = `
      position: absolute;
      width: 200px;
      height: 150px;
      border: 3px solid #e74c3c;
      border-radius: 8px;
      background: rgba(231, 76, 60, 0.1);
      pointer-events: none;
      z-index: 50;
      display: none;
      box-shadow: 
        0 0 0 2px rgba(231, 76, 60, 0.3),
        inset 0 0 20px rgba(231, 76, 60, 0.2);
    `;

    // 取景框角落标记
    const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    corners.forEach(corner => {
      const mark = document.createElement('div');
      mark.style.cssText = `
        position: absolute;
        width: 15px;
        height: 15px;
        border-color: #e74c3c;
        border-style: solid;
        border-width: 0;
      `;

      switch (corner) {
        case 'top-left':
          mark.style.top = '-3px';
          mark.style.left = '-3px';
          mark.style.borderTopWidth = '3px';
          mark.style.borderLeftWidth = '3px';
          break;
        case 'top-right':
          mark.style.top = '-3px';
          mark.style.right = '-3px';
          mark.style.borderTopWidth = '3px';
          mark.style.borderRightWidth = '3px';
          break;
        case 'bottom-left':
          mark.style.bottom = '-3px';
          mark.style.left = '-3px';
          mark.style.borderBottomWidth = '3px';
          mark.style.borderLeftWidth = '3px';
          break;
        case 'bottom-right':
          mark.style.bottom = '-3px';
          mark.style.right = '-3px';
          mark.style.borderBottomWidth = '3px';
          mark.style.borderRightWidth = '3px';
          break;
      }

      this.viewfinderElement!.appendChild(mark);
    });

    // 中心对焦标记
    const focusMark = document.createElement('div');
    focusMark.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      width: 20px;
      height: 20px;
      transform: translate(-50%, -50%);
      border: 2px solid rgba(231, 76, 60, 0.5);
      border-radius: 50%;
    `;
    this.viewfinderElement!.appendChild(focusMark);

    // 预览弹窗
    this.previewElement = document.createElement('div');
    this.previewElement.className = 'camera-preview';
    this.previewElement.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: rgba(0, 0, 0, 0.9);
      padding: 20px;
      border-radius: 12px;
      z-index: 100;
      display: none;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
    `;

    // 添加到 body
    document.body.appendChild(this.viewfinderElement);
    document.body.appendChild(this.previewElement);
  }

  /**
   * 显示取景框
   */
  private showViewfinder(): void {
    if (this.viewfinderElement) {
      this.viewfinderElement.style.display = 'block';
    }
  }

  /**
   * 隐藏取景框
   */
  private hideViewfinder(): void {
    if (this.viewfinderElement) {
      this.viewfinderElement.style.display = 'none';
    }
  }

  /**
   * 隐藏预览
   */
  private hidePreview(): void {
    if (this.previewElement) {
      this.previewElement.style.display = 'none';
      this.previewElement.innerHTML = '';
    }
  }

  /**
   * 更新取景框位置
   */
  updatePosition(position: { x: number; y: number }): void {
    if (this.state !== CameraState.PREVIEW || !this.viewfinderElement) return;

    this.framePosition = position;

    // 居中显示
    const width = 200;
    const height = 150;
    this.viewfinderElement.style.left = `${position.x - width / 2}px`;
    this.viewfinderElement.style.top = `${position.y - height / 2}px`;
  }

  /**
   * 拍照
   */
  takePhoto(): void {
    if (this.state !== CameraState.PREVIEW) return;

    this.state = CameraState.CAPTURING;
    console.log('[CameraTool] 拍照中...');

    // 拍照动画
    this.animateCapture();

    // 获取当前场景截图
    this.captureScreenshot()
      .then(photoData => {
        this.photoCount++;

        // 构建照片数据
        const photo: PhotoData = {
          id: `photo_${Date.now()}_${this.photoCount}`,
          dataUrl: photoData,
          timestamp: Date.now(),
          framePosition: { ...this.framePosition }
        };

        // 触发回调
        if (this.config.onPhotoTaken) {
          this.config.onPhotoTaken(photo);
        }

        // 发送事件
        this.config.eventBus.emit('measure:photo', {
          tool: ToolType.CAMERA,
          photo
        });

        // 显示预览
        this.showPhotoPreview(photo);

        console.log('[CameraTool] 拍照完成:', photo.id);

        // 恢复取景状态
        setTimeout(() => {
          this.state = CameraState.PREVIEW;
        }, 500);
      })
      .catch(error => {
        console.error('[CameraTool] 拍照失败:', error);
        this.state = CameraState.PREVIEW;
      });
  }

  /**
   * 拍照动画
   */
  private animateCapture(): void {
    if (!this.viewfinderElement) return;

    // 闪光效果
    const flash = document.createElement('div');
    flash.style.cssText = `
      position: fixed;
      inset: 0;
      background: white;
      opacity: 0.8;
      z-index: 9999;
      pointer-events: none;
    `;
    document.body.appendChild(flash);

    // 淡出
    flash.animate([
      { opacity: 0.8 },
      { opacity: 0 }
    ], {
      duration: 300,
      easing: 'ease-out'
    }).onfinish = () => {
      flash.remove();
    };

    // 取景框收缩动画
    this.viewfinderElement.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(0.95)' },
      { transform: 'scale(1)' }
    ], {
      duration: 200,
      easing: 'ease-out'
    });
  }

  /**
   * 获取场景截图
   */
  private async captureScreenshot(): Promise<string> {
    // 获取 Three.js canvas
    const canvas = document.querySelector('#virtual-hand-container canvas') as HTMLCanvasElement;
    
    if (!canvas) {
      throw new Error('找不到 Three.js canvas');
    }

    // 创建临时 canvas 用于裁剪
    const tempCanvas = document.createElement('canvas');
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('无法创建 canvas context');
    }

    // 设置裁剪尺寸（取景框大小）
    const frameWidth = 200;
    const frameHeight = 150;
    tempCanvas.width = frameWidth;
    tempCanvas.height = frameHeight;

    // 计算裁剪区域
    const sourceX = this.framePosition.x - frameWidth / 2;
    const sourceY = this.framePosition.y - frameHeight / 2;

    // 绘制截图
    ctx.drawImage(
      canvas,
      sourceX, sourceY, frameWidth, frameHeight,
      0, 0, frameWidth, frameHeight
    );

    return tempCanvas.toDataURL('image/png');
  }

  /**
   * 显示照片预览
   */
  private showPhotoPreview(photo: PhotoData): void {
    if (!this.previewElement) return;

    this.previewElement.innerHTML = '';

    // 照片标题
    const title = document.createElement('div');
    title.textContent = '📷 照片已保存';
    title.style.cssText = `
      color: #fff;
      font-size: 16px;
      margin-bottom: 12px;
      text-align: center;
    `;

    // 照片图片
    const img = document.createElement('img');
    img.src = photo.dataUrl;
    img.style.cssText = `
      max-width: 300px;
      max-height: 225px;
      border-radius: 8px;
      border: 2px solid #e74c3c;
    `;

    // 关闭按钮
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '关闭';
    closeBtn.style.cssText = `
      margin-top: 12px;
      padding: 8px 16px;
      background: #e74c3c;
      color: #fff;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      width: 100%;
    `;
    closeBtn.onclick = () => this.hidePreview();

    this.previewElement.appendChild(title);
    this.previewElement.appendChild(img);
    this.previewElement.appendChild(closeBtn);

    this.previewElement.style.display = 'block';

    // 3秒后自动关闭
    setTimeout(() => {
      this.hidePreview();
    }, 3000);
  }

  /**
   * 获取工具类型
   */
  getType(): ToolType {
    return this.type;
  }

  /**
   * 获取当前状态
   */
  getState(): CameraState {
    return this.state;
  }

  /**
   * 获取已拍照片数量
   */
  getPhotoCount(): number {
    return this.photoCount;
  }

  /**
   * 销毁工具
   */
  destroy(): void {
    this.deactivate();

    if (this.viewfinderElement && this.viewfinderElement.parentNode) {
      this.viewfinderElement.parentNode.removeChild(this.viewfinderElement);
    }
    if (this.previewElement && this.previewElement.parentNode) {
      this.previewElement.parentNode.removeChild(this.previewElement);
    }

    console.log('[CameraTool] 已销毁');
  }
}
