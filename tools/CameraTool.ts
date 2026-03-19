/**
 * 相机工具 - [DEPRECATED / 已过时]
 * 
 * ⚠️ 警告: 此文件已弃用，不再维护
 * 请使用 CameraPhotoTool (tools/CameraPhotoTool.ts) 替代
 * 
 * 旧功能说明（保留仅供参考）:
 * 取景框跟随手掌移动
 * 捏合手势拍照
 * 保存照片数据
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { ToolType, PhotoData } from './types.js';
import { Z_LAYER_TOOL_MEASUREMENT, Z_LAYER_CONTROL_TOOL_UI, Z_LAYER_EFFECT_FLASH } from '../src/config/index.js';

/**
 * 拍照选项（用于文献任务）
 */
interface PhotoOption {
  id: string;
  element: HTMLElement;
  image: string;
  isCorrect: boolean;
}

/**
 * 验证回调
 */
type OnPhotoValidate = (photoId: string, isCorrect: boolean) => void;

/**
 * 相机工具配置
 */
interface CameraToolConfig {
  /** 事件总线 */
  eventBus: Emitter<Events>;
  /** 照片保存回调 */
  onPhotoTaken?: (photo: PhotoData) => void;
  /** 验证回调 */
  onValidate?: OnPhotoValidate;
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

  // 文献任务拍照选项
  private photoOptions: PhotoOption[] = [];
  private validationMode: boolean = false;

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
      z-index: ${Z_LAYER_TOOL_MEASUREMENT};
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
      z-index: ${Z_LAYER_CONTROL_TOOL_UI};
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

    // 验证模式：检查取景框位置
    if (this.validationMode) {
      const validation = this.validatePhotoPosition();
      
      if (validation) {
        console.log('[CameraTool] 取景框在选项上:', validation.optionId, '正确:', validation.isCorrect);
        
        // 触发验证回调
        if (this.config.onValidate) {
          this.config.onValidate(validation.optionId, validation.isCorrect);
        }

        // 发送验证事件
        this.config.eventBus.emit('measure:photo', {
          tool: ToolType.CAMERA,
          validation: {
            optionId: validation.optionId,
            isCorrect: validation.isCorrect,
            framePosition: { ...this.framePosition }
          }
        });

        // 拍照动画
        this.animateCapture();

        // 根据验证结果显示反馈
        if (validation.isCorrect) {
          this.showValidationSuccess();
        } else {
          this.showValidationError();
        }

        // 恢复取景状态
        setTimeout(() => {
          this.state = CameraState.PREVIEW;
        }, 1500);
        
        return;
      } else {
        console.log('[CameraTool] 取景框不在任何选项上');
        // 可以继续普通拍照逻辑，或者提示用户
      }
    }

    // 普通拍照逻辑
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
   * 显示验证成功反馈
   */
  private showValidationSuccess(): void {
    // 绿色边框闪烁
    if (this.viewfinderElement) {
      this.viewfinderElement.style.border = '3px solid #2ecc71';
      this.viewfinderElement.animate([
        { borderColor: '#2ecc71', transform: 'scale(1)' },
        { borderColor: '#27ae60', transform: 'scale(1.05)' },
        { borderColor: '#2ecc71', transform: 'scale(1)' }
      ], {
        duration: 500,
        iterations: 2
      }).onfinish = () => {
        this.viewfinderElement!.style.border = '3px solid #e74c3c';
      };
    }
  }

  /**
   * 显示验证错误反馈
   */
  private showValidationError(): void {
    // 红色闪光
    const flash = document.createElement('div');
    flash.style.cssText = `
      position: fixed;
      inset: 0;
      background: rgba(231, 76, 60, 0.3);
      z-index: ${Z_LAYER_EFFECT_FLASH};
      pointer-events: none;
    `;
    document.body.appendChild(flash);

    flash.animate([
      { opacity: 1 },
      { opacity: 0 }
    ], {
      duration: 300,
      easing: 'ease-out'
    }).onfinish = () => {
      flash.remove();
    };

    // 取景框震动
    if (this.viewfinderElement) {
      this.viewfinderElement.animate([
        { transform: 'translateX(0)' },
        { transform: 'translateX(-5px)' },
        { transform: 'translateX(5px)' },
        { transform: 'translateX(-5px)' },
        { transform: 'translateX(0)' }
      ], {
        duration: 400
      });
    }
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
      z-index: ${Z_LAYER_EFFECT_FLASH};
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
   * 设置文献任务拍照选项
   */
  setPhotoOptions(options: { id: string; image: string; isCorrect: boolean }[]): void {
    this.photoOptions = options.map(opt => ({
      id: opt.id,
      element: null as any,
      image: opt.image,
      isCorrect: opt.isCorrect
    }));
    this.validationMode = options.length > 0;
    console.log('[CameraTool] 拍照选项已设置:', options.length, '个选项');
  }

  /**
   * 清除拍照选项
   */
  clearPhotoOptions(): void {
    this.photoOptions = [];
    this.validationMode = false;
  }

  /**
   * 检查取景框是否在正确选项上
   */
  private validatePhotoPosition(): { optionId: string; isCorrect: boolean } | null {
    if (!this.validationMode || this.photoOptions.length === 0) return null;

    const frameRect = this.viewfinderElement!.getBoundingClientRect();
    const frameCenter = {
      x: frameRect.left + frameRect.width / 2,
      y: frameRect.top + frameRect.height / 2
    };

    // 检查取景框中心是否在任一选项区域内
    for (const option of this.photoOptions) {
      const optionEl = document.querySelector(`[data-option-id="${option.id}"]`);
      if (!optionEl) continue;

      const optionRect = optionEl.getBoundingClientRect();
      
      if (
        frameCenter.x >= optionRect.left &&
        frameCenter.x <= optionRect.right &&
        frameCenter.y >= optionRect.top &&
        frameCenter.y <= optionRect.bottom
      ) {
        return { optionId: option.id, isCorrect: option.isCorrect };
      }
    }

    return null;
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
