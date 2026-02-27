import { eventBus } from './core/EventBus.js';
import { HandTracker } from '../hand/index.js';
import { VirtualHand3D } from './components/VirtualHand3D.js';
import { VideoPreview } from './components/VideoPreview.js';
import { GestureStatus } from './components/GestureStatus.js';
import { SceneManager } from './components/SceneManager.js';
import { ToolManager } from '../tools/ToolManager.js';
import { NoteManager } from '../notes/index.js';
// DEBUG: 调试工具（完成后可删除整个 import 语句）
import { initDebugSystem } from './components/DebugTools.js';

/**
 * 主程序入口
 * 
 * 职责：协调各模块，初始化摄像头，启动追踪和渲染
 */
class App {
  private handTracker: HandTracker | null = null;
  private virtualHand3D: VirtualHand3D | null = null;
  private videoPreview: VideoPreview | null = null;
  private gestureStatus: GestureStatus | null = null;
  private sceneManager: SceneManager | null = null;
  private toolManager: ToolManager | null = null;
  private noteManager: NoteManager | null = null;
  private stream: MediaStream | null = null;

  async init(): Promise<void> {
    console.log('[App] 初始化应用...');

    // 获取 DOM 元素
    const videoElement = document.getElementById('input-video') as HTMLVideoElement;
    const handContainer = document.getElementById('virtual-hand-container') as HTMLDivElement;
    const previewContainer = document.getElementById('video-preview') as HTMLDivElement;
    const startBtn = document.getElementById('start-btn') as HTMLButtonElement;
    const toggleCameraBtn = document.getElementById('toggle-camera-btn') as HTMLButtonElement;

    if (!videoElement || !handContainer || !previewContainer) {
      throw new Error('[App] 必要的 DOM 元素未找到');
    }

    // 初始化视频预览
    this.videoPreview = new VideoPreview(previewContainer, eventBus);

    // 初始化 3D 虚拟手渲染器
    this.virtualHand3D = new VirtualHand3D(handContainer, eventBus);

    // 初始化手部追踪器
    this.handTracker = new HandTracker(videoElement, eventBus);
    await this.handTracker.init();

    // 初始化手势状态显示
    this.gestureStatus = new GestureStatus(eventBus);

    // DEBUG: 初始化调试系统（完成后可删除此代码块）
    if (this.virtualHand3D) {
      this.debugSystem = initDebugSystem(this.virtualHand3D.getCamera(), eventBus);
    }

    // 初始化场景管理器
    const sceneContainer = document.getElementById('scene-container') as HTMLDivElement;
    if (sceneContainer) {
      this.sceneManager = new SceneManager('scene-container');
    }

    // 初始化工具管理器
    const toolWheelContainer = document.getElementById('tool-wheel-container') as HTMLDivElement;
    if (toolWheelContainer) {
      this.toolManager = new ToolManager({
        eventBus,
        wheelContainer: toolWheelContainer
      });
    }

    // 初始化研究笔记系统
    this.noteManager = new NoteManager(eventBus);

    // 绑定按钮事件
    startBtn?.addEventListener('click', () => this.toggleTracking());
    toggleCameraBtn?.addEventListener('click', () => this.toggleCamera());

    console.log('[App] 应用初始化完成');
  }

  /**
   * 启动/停止追踪
   */
  // DEBUG: 调试系统引用（完成后可删除）
  private debugSystem: ReturnType<typeof initDebugSystem> | null = null;

  private async toggleTracking(): Promise<void> {
    if (!this.handTracker) return;

    if (this.handTracker.getIsRunning()) {
      this.handTracker.stop();
      this.updateButtonText('start-btn', '开始追踪');
    } else {
      // 启动摄像头
      await this.startCamera();
      this.handTracker.start();
      this.updateButtonText('start-btn', '停止追踪');
    }
  }

  /**
   * 切换摄像头显示
   */
  private toggleCamera(): void {
    const isVisible = this.videoPreview?.getIsVisible() ?? true;
    eventBus.emit('camera:toggle', !isVisible);
  }

  /**
   * 启动摄像头
   */
  private async startCamera(): Promise<void> {
    if (this.stream) return;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        }
      });

      const videoElement = document.getElementById('input-video') as HTMLVideoElement;
      videoElement.srcObject = this.stream;
      
      await new Promise<void>((resolve) => {
        videoElement.onloadeddata = () => resolve();
      });

      console.log('[App] 摄像头已启动');
    } catch (error) {
      console.error('[App] 启动摄像头失败:', error);
      alert('无法访问摄像头，请检查权限设置');
      throw error;
    }
  }

  /**
   * 更新按钮文本
   */
  private updateButtonText(id: string, text: string): void {
    const btn = document.getElementById(id);
    if (btn) btn.textContent = text;
  }

  /**
   * DEBUG: 清理调试资源（完成后可删除此方法）
   */
  disposeDebug(): void {
    if (this.debugSystem) {
      this.debugSystem.debugger.dispose();
      this.debugSystem.ui.remove();
      this.debugSystem = null;
    }
  }
}

// 启动应用
document.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init().catch(console.error);
});