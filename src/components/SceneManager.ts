/**
 * 场景管理器
 * 
 * 管理建筑背景图片的加载和显示
 * 位于 z-index: 0 层，作为3D虚拟手的背景
 */

export interface SceneConfig {
  /** 默认建筑图片路径 */
  defaultImage?: string;
  /** 图片加载超时时间 (ms) */
  loadTimeout?: number;
}

/**
 * 场景管理器类
 */
export class SceneManager {
  private container: HTMLElement;
  private currentImage: HTMLImageElement | null = null;
  private config: Required<SceneConfig>;

  // 默认配置
  private static readonly DEFAULT_CONFIG: Required<SceneConfig> = {
    defaultImage: '',
    loadTimeout: 10000
  };

  /**
   * 构造函数
   * @param containerId 容器元素ID
   * @param config 可选配置
   */
  constructor(containerId: string, config: SceneConfig = {}) {
    const container = document.getElementById(containerId);
    if (!container) {
      throw new Error(`[SceneManager] 找不到容器元素: ${containerId}`);
    }

    this.container = container;
    this.config = { ...SceneManager.DEFAULT_CONFIG, ...config };

    // 初始化容器样式
    this.initializeContainer();

    // 如果有默认图片，自动加载
    if (this.config.defaultImage) {
      this.loadBuilding(this.config.defaultImage);
    }

    console.log('[SceneManager] 初始化完成');
  }

  /**
   * 初始化容器样式
   */
  private initializeContainer(): void {
    this.container.style.cssText = `
      position: absolute;
      inset: 0;
      z-index: 0;
      overflow: hidden;
      background-color: #1a1a2e;
    `;
  }

  /**
   * 加载建筑图片
   * @param imageUrl 图片URL
   * @returns Promise<void>
   */
  async loadBuilding(imageUrl: string): Promise<void> {
    console.log(`[SceneManager] 开始加载建筑图片: ${imageUrl}`);

    try {
      // 清除现有图片
      this.clearCurrentImage();

      // 创建新图片元素
      const img = document.createElement('img');
      img.style.cssText = `
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: center;
        transition: opacity 0.3s ease;
        opacity: 0;
      `;

      // 设置加载超时
      const loadPromise = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error(`加载图片失败: ${imageUrl}`));
      });

      const timeoutPromise = new Promise<void>((_, reject) => {
        setTimeout(
          () => reject(new Error(`加载图片超时: ${imageUrl}`)),
          this.config.loadTimeout
        );
      });

      // 开始加载
      img.src = imageUrl;
      await Promise.race([loadPromise, timeoutPromise]);

      // 添加到容器
      this.container.appendChild(img);
      this.currentImage = img;

      // 淡入显示
      requestAnimationFrame(() => {
        img.style.opacity = '1';
      });

      console.log('[SceneManager] 建筑图片加载成功');
    } catch (error) {
      console.error('[SceneManager] 加载建筑图片失败:', error);
      throw error;
    }
  }

  /**
   * 清除当前图片
   */
  private clearCurrentImage(): void {
    if (this.currentImage) {
      // 淡出效果
      this.currentImage.style.opacity = '0';

      // 动画完成后移除
      setTimeout(() => {
        if (this.currentImage && this.currentImage.parentNode) {
          this.currentImage.parentNode.removeChild(this.currentImage);
        }
        this.currentImage = null;
      }, 300);
    }
  }

  /**
   * 获取容器元素
   */
  getContainer(): HTMLElement {
    return this.container;
  }

  /**
   * 获取当前图片元素
   */
  getCurrentImage(): HTMLImageElement | null {
    return this.currentImage;
  }

  /**
   * 调整大小（响应窗口变化）
   */
  resize(): void {
    // 图片使用 CSS object-fit: cover，会自动适应容器大小
    // 这里可以添加额外的调整逻辑
    console.log('[SceneManager] 调整大小');
  }

  /**
   * 销毁场景管理器
   */
  destroy(): void {
    this.clearCurrentImage();
    this.container.innerHTML = '';
    console.log('[SceneManager] 已销毁');
  }
}
