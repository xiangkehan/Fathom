/**
 * CloseHint - 笔记关闭提示组件
 * 
 * 当笔记面板打开时，在屏幕左侧显示关闭提示
 * 显示"双击捏合关闭"的操作说明
 * z-index 14（低于NotePanel）
 */

/**
 * 关闭提示配置
 */
export interface CloseHintConfig {
  /** 提示宽度(px) */
  width: number;
  /** z-index层级 */
  zIndex: number;
}

export const DEFAULT_CLOSE_HINT_CONFIG: CloseHintConfig = {
  width: 200,
  zIndex: 14
};

export class CloseHint {
  private container: HTMLElement | null = null;
  private hintElement: HTMLElement | null = null;
  private iconElement: HTMLElement | null = null;
  private textElement: HTMLElement | null = null;
  
  private config: CloseHintConfig;
  private isVisible = false;

  constructor(config: Partial<CloseHintConfig> = {}) {
    this.config = { ...DEFAULT_CLOSE_HINT_CONFIG, ...config };
    this.createElements();
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 创建容器
    this.container = document.createElement('div');
    this.container.className = 'note-close-hint-container';
    this.container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: ${this.config.zIndex};
      display: none;
    `;

    // 创建提示区域
    this.hintElement = document.createElement('div');
    this.hintElement.className = 'note-close-hint';
    this.hintElement.style.cssText = `
      position: absolute;
      top: 50%;
      left: 20px;
      transform: translateY(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      padding: 24px 16px;
      background: linear-gradient(135deg, rgba(37, 99, 235, 0.9) 0%, rgba(29, 78, 216, 0.9) 100%);
      border-radius: 16px;
      box-shadow: 
        0 8px 32px rgba(37, 99, 235, 0.3),
        0 2px 8px rgba(0, 0, 0, 0.1);
      backdrop-filter: blur(12px);
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      opacity: 0;
      scale: 0.9;
    `;

    // 创建捏合手势图标
    this.iconElement = document.createElement('div');
    this.iconElement.className = 'close-hint-icon';
    this.iconElement.innerHTML = `
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10" stroke-opacity="0.3"/>
        <path d="M8 12c0-2.2 1.8-4 4-4"/>
        <path d="M16 12c0 2.2-1.8 4-4 4"/>
        <circle cx="8" cy="12" r="2" fill="white"/>
        <circle cx="16" cy="12" r="2" fill="white"/>
        <path d="M10 12h4" stroke-dasharray="2 2"/>
      </svg>
    `;
    this.iconElement.style.cssText = `
      animation: pulse 2s ease-in-out infinite;
    `;

    // 创建文字提示
    this.textElement = document.createElement('div');
    this.textElement.className = 'close-hint-text';
    this.textElement.innerHTML = `
      <div style="
        color: white;
        font-size: 14px;
        font-weight: 600;
        text-align: center;
        line-height: 1.5;
        letter-spacing: 0.5px;
      ">
        双击捏合
      </div>
      <div style="
        color: rgba(255, 255, 255, 0.8);
        font-size: 12px;
        text-align: center;
        margin-top: 4px;
      ">
        左手连续捏合两次
      </div>
    `;

    // 添加脉冲动画样式
    const style = document.createElement('style');
    style.textContent = `
      @keyframes pulse {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.1); opacity: 0.8; }
      }
      @keyframes bounce {
        0%, 100% { transform: translateY(-50%) scale(1); }
        50% { transform: translateY(-50%) scale(1.05); }
      }
    `;
    document.head.appendChild(style);

    // 组装
    this.hintElement.appendChild(this.iconElement);
    this.hintElement.appendChild(this.textElement);
    this.container.appendChild(this.hintElement);

    // 添加到DOM
    document.body.appendChild(this.container);
  }

  /**
   * 显示提示
   */
  show(): void {
    if (this.container && this.hintElement) {
      this.container.style.display = 'block';
      // 触发动画
      requestAnimationFrame(() => {
        if (this.hintElement) {
          this.hintElement.style.opacity = '1';
          this.hintElement.style.scale = '1';
        }
      });
    }
    this.isVisible = true;
  }

  /**
   * 根据进度更新显示 - 与研究笔记同步渐渐出现
   * @param progress 进度值 0-1
   */
  updateByProgress(progress: number): void {
    if (!this.container || !this.hintElement) return;

    // 确保容器可见
    if (this.container.style.display === 'none') {
      this.container.style.display = 'block';
    }

    // 根据进度计算透明度、缩放和位置
    // 从左侧渐入，与研究笔记同步
    const clampedProgress = Math.max(0, Math.min(1, progress));
    
    // 计算样式值
    const opacity = clampedProgress; // 0 -> 1
    const scale = 0.8 + (clampedProgress * 0.2); // 0.8 -> 1.0
    const translateX = -50 * (1 - clampedProgress); // -50px -> 0px (从左侧滑入)

    // 应用样式
    this.hintElement.style.opacity = opacity.toString();
    this.hintElement.style.scale = scale.toString();
    this.hintElement.style.transform = `translateY(-50%) translateX(${translateX}px)`;
    
    this.isVisible = clampedProgress > 0;
  }

  /**
   * 隐藏提示
   */
  hide(): void {
    if (this.container && this.hintElement) {
      this.hintElement.style.opacity = '0';
      this.hintElement.style.scale = '0.9';
      setTimeout(() => {
        if (this.container) {
          this.container.style.display = 'none';
        }
      }, 300);
    }
    this.isVisible = false;
  }

  /**
   * 关闭动画 - 向左滑出并淡出，与笔记面板同步
   * @param duration 动画时长(ms)，默认300ms
   * @returns Promise 动画完成时resolve
   */
  animateClose(duration: number = 300): Promise<void> {
    return new Promise((resolve) => {
      if (!this.container || !this.hintElement || !this.isVisible) {
        resolve();
        return;
      }

      // 设置动画曲线（ease-in：平滑加速向左滑出）
      this.hintElement.style.transition = `all ${duration}ms cubic-bezier(0.4, 0, 1, 1)`;
      
      // 触发重绘后开始动画
      requestAnimationFrame(() => {
        if (this.hintElement) {
          // 向左滑出(-100px)并淡出
          this.hintElement.style.opacity = '0';
          this.hintElement.style.transform = 'translateY(-50%) translateX(-100px)';
        }
      });

      // 动画结束后清理
      setTimeout(() => {
        if (this.container) {
          this.container.style.display = 'none';
        }
        if (this.hintElement) {
          // 重置样式
          this.hintElement.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
          this.hintElement.style.transform = 'translateY(-50%)';
        }
        this.isVisible = false;
        resolve();
      }, duration);
    });
  }

  /**
   * 显示第一次捏合的反馈
   */
  showFirstPinch(): void {
    if (!this.hintElement) return;
    
    // 临时改变样式表示已检测到第一次捏合
    this.hintElement.style.background = 'linear-gradient(135deg, rgba(16, 185, 129, 0.9) 0%, rgba(5, 150, 105, 0.9) 100%)';
    
    // 更新文字
    if (this.textElement) {
      this.textElement.innerHTML = `
        <div style="
          color: white;
          font-size: 14px;
          font-weight: 600;
          text-align: center;
          line-height: 1.5;
        ">
          再捏合一次
        </div>
        <div style="
          color: rgba(255, 255, 255, 0.9);
          font-size: 12px;
          text-align: center;
          margin-top: 4px;
        ">
          关闭笔记
        </div>
      `;
    }
    
    // 添加弹跳动画
    this.hintElement.style.animation = 'bounce 0.3s ease';
    
    // 1秒后恢复
    setTimeout(() => {
      if (this.hintElement) {
        this.hintElement.style.animation = '';
        this.hintElement.style.background = 'linear-gradient(135deg, rgba(37, 99, 235, 0.9) 0%, rgba(29, 78, 216, 0.9) 100%)';
      }
      if (this.textElement) {
        this.textElement.innerHTML = `
          <div style="
            color: white;
            font-size: 14px;
            font-weight: 600;
            text-align: center;
            line-height: 1.5;
            letter-spacing: 0.5px;
          ">
            双击捏合
          </div>
          <div style="
            color: rgba(255, 255, 255, 0.8);
            font-size: 12px;
            text-align: center;
            margin-top: 4px;
          ">
            左手连续捏合两次
          </div>
        `;
      }
    }, 800);
  }

  /**
   * 显示提示（通用方法，用于第一次捏合后的短暂提示）
   */
  showHint(): void {
    if (!this.isVisible) {
      this.show();
    }
  }

  /**
   * 是否可见
   */
  isShowing(): boolean {
    return this.isVisible;
  }

  /**
   * 销毁组件
   */
  destroy(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.hintElement = null;
    this.iconElement = null;
    this.textElement = null;
  }
}
