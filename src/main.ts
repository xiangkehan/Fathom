import { eventBus } from './core/EventBus.js';
import { NfcBridge } from './core/NfcBridge.js';
import { HandTracker } from '../hand/index.js';
import { VirtualHand2D } from './components/VirtualHand2D.js';
import { VideoPreview } from './components/VideoPreview.js';
import { GestureHint } from './components/GestureHint/index.js';
import { SceneManager } from './components/SceneManager.js';
import { ToolManager, SketchTool, CameraPhotoTool } from '../tools/index.js';
import { NoteManager, ResearchNoteManager } from '../notes/index.js';
// 文献系统
import type { ResearchPaper, PaperMainConfig, PaperMeta } from '../paper/types.js';
// 玩家成长系统
import { ExperienceManager, initDebugConsole, ExperienceBar, UnlockNotifier, ExpOrbAnimator } from './progression/index.js';
// z-index 配置
import {
  Z_LAYER_BASE_SCENE,
  Z_LAYER_CONTENT_PAPER_OVERLAY,
  Z_LAYER_CONTENT_PAPER_PANEL,
  Z_LAYER_TOOL_WHEEL,
  Z_LAYER_TOOL_PULL_HANDLE,
  Z_LAYER_TOOL_MEASUREMENT,
  Z_LAYER_TOOL_LOADING,
  Z_LAYER_TOOL_SNAP_INDICATOR,
  Z_LAYER_HAND_VIRTUAL,
  Z_LAYER_UI_VIDEO_PREVIEW,
  Z_LAYER_UI_EXPERIENCE_BAR,
  Z_LAYER_UI_AUDIO,
  Z_LAYER_UI_HINTS,
  Z_LAYER_UI_TOOLTIP,
  Z_LAYER_PANEL_CLOSE_ZONE,
  Z_LAYER_PANEL_NOTE,
  Z_LAYER_PANEL_PHOTO_OPTIONS,
  Z_LAYER_CONTROL_BUTTONS,
  Z_LAYER_EFFECT_FLASH,
  Z_LAYER_EFFECT_EXP_ORB,
  Z_LAYER_EFFECT_EXP_NUMBER,
} from './config/index.js';
import { AudioPlayer } from './components/AudioPlayer.js';

/**
 * 注入CSS变量 - 将z-index配置同步到CSS
 * 确保TypeScript配置和CSS样式保持同步
 */
function injectZIndexVariables(): void {
  const root = document.documentElement;

  // 基础层
  root.style.setProperty('--z-base-scene', String(Z_LAYER_BASE_SCENE));

  // 内容层
  root.style.setProperty('--z-content-paper-overlay', String(Z_LAYER_CONTENT_PAPER_OVERLAY));
  root.style.setProperty('--z-content-paper-panel', String(Z_LAYER_CONTENT_PAPER_PANEL));

  // 工具层
  root.style.setProperty('--z-tool-wheel', String(Z_LAYER_TOOL_WHEEL));
  root.style.setProperty('--z-tool-pull-handle', String(Z_LAYER_TOOL_PULL_HANDLE));
  root.style.setProperty('--z-tool-measurement', String(Z_LAYER_TOOL_MEASUREMENT));
  root.style.setProperty('--z-tool-loading', String(Z_LAYER_TOOL_LOADING));
  root.style.setProperty('--z-tool-snap-indicator', String(Z_LAYER_TOOL_SNAP_INDICATOR));

  // 面板层
  root.style.setProperty('--z-panel-note', String(Z_LAYER_PANEL_NOTE));
  root.style.setProperty('--z-panel-close-zone', String(Z_LAYER_PANEL_CLOSE_ZONE));
  root.style.setProperty('--z-panel-photo-options', String(Z_LAYER_PANEL_PHOTO_OPTIONS));

  // 手层
  root.style.setProperty('--z-hand-virtual', String(Z_LAYER_HAND_VIRTUAL));

  // UI层
  root.style.setProperty('--z-ui-video-preview', String(Z_LAYER_UI_VIDEO_PREVIEW));
  root.style.setProperty('--z-ui-experience-bar', String(Z_LAYER_UI_EXPERIENCE_BAR));
  root.style.setProperty('--z-ui-audio', String(Z_LAYER_UI_AUDIO));
  root.style.setProperty('--z-ui-hints', String(Z_LAYER_UI_HINTS));
  root.style.setProperty('--z-ui-tooltip', String(Z_LAYER_UI_TOOLTIP));

  // 控制层
  root.style.setProperty('--z-control-buttons', String(Z_LAYER_CONTROL_BUTTONS));

  // 特效层
  root.style.setProperty('--z-effect-flash', String(Z_LAYER_EFFECT_FLASH));

  // 经验球动画层级
  root.style.setProperty('--z-effect-exp-orb', String(Z_LAYER_EFFECT_EXP_ORB));
  root.style.setProperty('--z-effect-exp-number', String(Z_LAYER_EFFECT_EXP_NUMBER));

  console.log('[App] CSS变量注入完成');
}

/**
 * 主程序入口
 * 
 * 职责：协调各模块，初始化摄像头，启动追踪和渲染
 */
class App {
  private handTracker: HandTracker | null = null;
  private virtualHand: VirtualHand2D | null = null;
  private videoPreview: VideoPreview | null = null;
  private gestureHint: GestureHint | null = null;
  private sceneManager: SceneManager | null = null;
  private toolManager: ToolManager | null = null;
  private noteManager: NoteManager | null = null;
  private stream: MediaStream | null = null;
  
  // 研究笔记系统
  private researchNoteManager: ResearchNoteManager | null = null;
  private sketchTool: SketchTool | null = null;
  private cameraPhotoTool: CameraPhotoTool | null = null;
  private researchPaper: ResearchPaper | null = null;
  private nfcBridge: NfcBridge | null = null;
  
  // 玩家成长系统
  private experienceBar: ExperienceBar | null = null;
  private unlockNotifier: UnlockNotifier | null = null;

  async init(): Promise<void> {
    console.log('[App] 初始化应用...');

    // 注入CSS变量，确保z-index配置同步到CSS
    injectZIndexVariables();

    // 初始化玩家成长系统（经验与等级）
    const experienceManager = ExperienceManager.getInstance();
    experienceManager.initialize(eventBus);
    console.log('[App] 经验系统已初始化，当前等级:', experienceManager.getCurrentLevelName());

    // 初始化经验条UI
    this.experienceBar = new ExperienceBar(eventBus);
    console.log('[App] 经验条已初始化');

    // 初始化解锁提示器
    this.unlockNotifier = new UnlockNotifier(eventBus);
    console.log('[App] 解锁提示器已初始化');

    // 初始化经验球动画器
    ExpOrbAnimator.getInstance().initialize(eventBus);
    console.log('[App] 经验球动画器已初始化');

    // 初始化调试控制台
    initDebugConsole();

    // 获取 DOM 元素
    const videoElement = document.getElementById('input-video') as HTMLVideoElement;
    const handContainer = document.getElementById('virtual-hand-container') as HTMLDivElement;
    const previewContainer = document.getElementById('video-preview') as HTMLDivElement;
    const startBtn = document.getElementById('start-btn') as HTMLButtonElement;

    if (!videoElement || !handContainer || !previewContainer) {
      throw new Error('[App] 必要的 DOM 元素未找到');
    }

    // 初始化视频预览
    this.videoPreview = new VideoPreview(previewContainer, eventBus);

    // 初始化 2D 虚拟手渲染器
    this.virtualHand = new VirtualHand2D(handContainer, eventBus);

    // 初始化手部追踪器
    this.handTracker = new HandTracker(videoElement, eventBus);
    await this.handTracker.init();

    // 初始化手势提示系统
    this.gestureHint = new GestureHint({ eventBus });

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

    // 加载并初始化文献系统
    await this.initPaperSystem();

    // 绑定按钮事件
    startBtn?.addEventListener('click', () => this.toggleTracking());

    // 初始化设置菜单
    this.initSettingsMenu();

    // 初始化音频播放器
    const audioPlayerContainer = document.getElementById('audio-player') as HTMLDivElement;
    if (audioPlayerContainer) {
      new AudioPlayer(audioPlayerContainer, eventBus);
    }

    // 初始化 NFC 桥接（接收手机 NFC 数据）
    this.nfcBridge = new NfcBridge();
    this.nfcBridge.connect();

    // NFC 打开文献时若未开始追踪，自动启动
    eventBus.on('nfc:paper:opened', () => {
      if (this.handTracker && !this.handTracker.getIsRunning()) {
        this.toggleTracking();
      }
    });

    // 页面加载后默认开启追踪
    await this.toggleTracking();

    // 设置文献数据热更新监听（仅在开发模式）
    this.setupPaperReload();

    // 页面卸载前清理动画并强制保存进度
    window.addEventListener('beforeunload', () => {
      ExpOrbAnimator.getInstance().stopAll();
      ExperienceManager.getInstance().flushSave();
    });

    // 页面可见性变化时暂停/恢复动画
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        ExpOrbAnimator.getInstance().stopAll();
      }
    });

    console.log('[App] 应用初始化完成');
  }

  /**
   * 设置文献数据热更新监听
   */
  private setupPaperReload(): void {
    if (!import.meta.hot) return;

    import.meta.hot.on('paper:data-changed', async () => {
      console.log('[App] 检测到文献数据变更，执行热更新...');
      await this.reloadPaperSystem();
    });

    console.log('[App] 文献热更新监听已启用');
  }

  /**
   * 热重新加载文献系统（保留用户答题进度）
   */
  private async reloadPaperSystem(): Promise<void> {
    try {
      // 记录当前打开的文献ID
      const currentPaperId = this.researchNoteManager?.getCurrentPaperId?.() ?? null;

      // 重新加载 paper-main.json
      const response = await fetch('./data/paper-main.json');
      if (!response.ok) {
        console.error(`[App] 重新加载paper-main.json失败: ${response.status}`);
        return;
      }

      const mainConfig: PaperMainConfig = await response.json();
      if (!mainConfig.papers || mainConfig.papers.length === 0) {
        console.warn('[App] 热更新: paper-main.json 无文献数据');
        return;
      }

      // 更新 ResearchNoteManager 中的文献数据
      this.researchNoteManager?.reloadPapers(mainConfig);

      // 如果当前有打开的文献，检查是否仍然存在
      if (currentPaperId) {
        const paperStillExists = mainConfig.papers.some((p: PaperMeta) => p.id === currentPaperId);
        if (paperStillExists) {
          // 刷新当前文献面板（保留进度）
          this.researchNoteManager?.loadPaper(currentPaperId);
        } else {
          // 文献已被删除，自动跳转首页
          console.log(`[App] 文献 ${currentPaperId} 已被删除，自动跳转首页`);
          this.researchNoteManager?.goToHome();
        }
      }

      console.log('[App] 文献系统热更新完成');
    } catch (error) {
      console.error('[App] 文献热更新失败:', error);
    }
  }

  /**
   * 启动/停止追踪
   */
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
  private toggleCameraPreview(): void {
    const isVisible = this.videoPreview?.getIsVisible() ?? true;
    const newVisible = !isVisible;
    eventBus.emit('camera:preview:toggle', newVisible);
    this.updateButtonText('toggle-camera-btn', newVisible ? '隐藏摄像头' : '显示摄像头');
  }

  /**
   * 启动摄像头
   */
  private async startCamera(): Promise<void> {
    if (this.stream) return;

    // 检查 API 可用性
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      const msg = '当前环境不支持摄像头访问 (navigator.mediaDevices 不可用)';
      console.error('[App]', msg);
      alert(msg);
      throw new Error(msg);
    }

    try {
      // 先尝试枚举设备，帮助诊断
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');
      console.log('[App] 检测到摄像头设备:', videoDevices.map(d => d.label || '未命名设备'));

      // 尝试获取摄像头流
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
    } catch (error: any) {
      console.error('[App] 启动摄像头失败:', error);
      console.error('[App] 错误名称:', error?.name);
      console.error('[App] 错误消息:', error?.message);

      let msg = '无法访问摄像头';
      const name = error?.name || '';
      const message = error?.message || '';

      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        msg = '摄像头权限被拒绝。\n\n如果是桌面版应用，请检查 Windows 设置中的相机隐私权限是否开启。';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        msg = '未找到摄像头设备，请确认摄像头已连接。';
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        msg = '摄像头被其他应用占用，请关闭其他使用摄像头的程序后重试。';
      } else if (name === 'OverconstrainedError') {
        msg = '摄像头不支持指定的分辨率，尝试降低分辨率...';
        // 尝试用更低分辨率重试
        try {
          this.stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240 }
          });
          const videoElement = document.getElementById('input-video') as HTMLVideoElement;
          videoElement.srcObject = this.stream;
          await new Promise<void>((resolve) => {
            videoElement.onloadeddata = () => resolve();
          });
          console.log('[App] 摄像头已启动（低分辨率）');
          return;
        } catch (e) {
          msg = '摄像头分辨率不匹配且低分辨率也失败。';
        }
      } else if (name === 'TypeError') {
        msg = '摄像头参数错误: ' + message;
      } else if (name === 'AbortError') {
        msg = '摄像头请求被中止。';
      } else {
        msg = '摄像头访问失败: ' + (error?.name || '未知错误') + ' - ' + (error?.message || '');
      }

      alert(msg);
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
   * 初始化设置菜单
   */
  private initSettingsMenu(): void {
    const settingsBtn = document.getElementById('settings-btn');
    const settingsDropdown = document.querySelector('.settings-dropdown');
    const toggleCameraBtn = document.getElementById('toggle-camera-btn');
    const toggleNotesBtn = document.getElementById('toggle-notes-btn');
    const resetBtn = document.getElementById('reset-btn');
    const debugUnlockCheckbox = document.getElementById('debug-unlock-all') as HTMLInputElement | null;
    const debugExpInput = document.getElementById('debug-exp-input') as HTMLInputElement | null;
    const debugExpSetBtn = document.getElementById('debug-exp-set');

    if (!settingsBtn || !settingsDropdown) return;

    // 更新研究笔记按钮文本
    const updateNotesBtnText = () => {
      if (!toggleNotesBtn) return;
      const isOpen = this.noteManager?.isOpen() ?? false;
      toggleNotesBtn.textContent = isOpen ? '关闭研究笔记' : '显示研究笔记';
    };

    // 切换菜单展开/收起
    settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      settingsDropdown.classList.toggle('open');
      // 菜单展开时同步更新研究笔记按钮文本
      updateNotesBtnText();
    });

    // 点击外部关闭菜单
    document.addEventListener('click', (e) => {
      if (!settingsDropdown.contains(e.target as Node)) {
        settingsDropdown.classList.remove('open');
      }
    });

    // 隐藏/显示摄像头
    this.updateButtonText('toggle-camera-btn', '隐藏摄像头');
    toggleCameraBtn?.addEventListener('click', () => {
      this.toggleCameraPreview();
      settingsDropdown.classList.remove('open');
    });

    // 显示/隐藏研究笔记
    updateNotesBtnText();
    toggleNotesBtn?.addEventListener('click', async () => {
      if (!this.noteManager) return;
      if (this.noteManager.isOpen()) {
        await this.noteManager.closeNotes();
      } else {
        await this.noteManager.openNotes();
      }
      updateNotesBtnText();
      settingsDropdown.classList.remove('open');
    });

    // 监听笔记状态变化，同步按钮文本（延迟确保异步状态更新完成）
    eventBus.on('notes:open', () => setTimeout(updateNotesBtnText, 350));
    eventBus.on('notes:close', () => setTimeout(updateNotesBtnText, 350));

    // 重新开始
    resetBtn?.addEventListener('click', () => {
      this.resetAllProgress();
      settingsDropdown.classList.remove('open');
    });

    // 调试：题目无需解锁
    const experienceManager = ExperienceManager.getInstance();
    if (debugUnlockCheckbox) {
      debugUnlockCheckbox.checked = experienceManager.isDebugUnlockAll();
      debugUnlockCheckbox.addEventListener('change', () => {
        experienceManager.setDebugUnlockAll(debugUnlockCheckbox.checked);
      });
    }

    // 调试：编辑经验
    if (debugExpInput && debugExpSetBtn) {
      debugExpSetBtn.addEventListener('click', () => {
        const value = parseInt(debugExpInput.value, 10);
        if (!isNaN(value) && value >= 0) {
          experienceManager.setExp(value);
          debugExpInput.value = '';
          settingsDropdown.classList.remove('open');
        }
      });
      // 回车键也触发设置
      debugExpInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          debugExpSetBtn.click();
        }
      });
    }
  }

  /**
   * 初始化文献系统
   * 加载paper-main.json获取元数据，按需加载单篇文献内容
   */
  private async initPaperSystem(): Promise<void> {
    try {
      // 优先加载新格式 paper-main.json
      const mainResponse = await fetch('./data/paper-main.json');
      if (!mainResponse.ok) {
        throw new Error(`加载paper-main.json失败: ${mainResponse.status}`);
      }
      
      const mainConfig: PaperMainConfig = await mainResponse.json();
      
      if (!mainConfig.papers || mainConfig.papers.length === 0) {
        console.warn('[App] paper-main.json 无文献数据');
        return;
      }
      
      // 初始化研究笔记系统（传递主配置，文献内容按需加载）
      await this.initResearchNoteSystem(mainConfig);

      console.log('[App] 文献系统初始化完成');
    } catch (error) {
      console.error('[App] 初始化文献系统失败:', error);
      // 文献系统初始化失败不应阻止主应用运行
    }
  }

  /**
   * 初始化新的研究笔记系统
   * 使用PaperMainConfig按需加载文献内容
   */
  private async initResearchNoteSystem(mainConfig: PaperMainConfig): Promise<void> {
    console.log('[App] 初始化新的研究笔记系统, 文献数量:', mainConfig.papers.length);
    
    // 保存第一篇文献元数据作为默认
    this.researchPaper = {
      ...mainConfig.papers[0],
      chapters: []
    } as ResearchPaper;
    
    // 初始化素描工具
    this.sketchTool = new SketchTool(eventBus);
    
    // 初始化拍照工具
    this.cameraPhotoTool = new CameraPhotoTool(eventBus);
    
    // 初始化研究笔记管理器
    if (this.noteManager && this.toolManager) {
      this.researchNoteManager = new ResearchNoteManager(
        mainConfig,
        eventBus,
        this.toolManager,
        this.noteManager
      );
      
      console.log('[App] 研究笔记管理器初始化完成');
    }
    
    // 监听研究笔记完成事件
    eventBus.on('research:all:completed', () => {
      console.log('[App] 研究笔记全部完成');
      this.showResearchCompleteFeedback();
    });
  }

  /**
   * 重置所有进度
   * 清除所有文献做题进度，保留文献选择器
   */
  private resetAllProgress(): void {
    console.log('[App] 开始重置所有进度...');

    // 直接调用 ResearchNoteManager 的重置方法
    this.researchNoteManager?.resetAllProgress();

    console.log('[App] 研究笔记系统已重置');
    this.showResetCompleteFeedback();
  }

  /**
   * 显示重置完成反馈
   */
  private showResetCompleteFeedback(): void {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 20%;
      left: 50%;
      transform: translateX(-50%);
      background: linear-gradient(135deg, #4a5c66 0%, #3d4f59 100%);
      color: #f8f5f0;
      padding: 20px 40px;
      border-radius: 12px;
      font-size: 18px;
      font-weight: 600;
      z-index: ${Z_LAYER_EFFECT_FLASH};
      box-shadow: 0 8px 32px rgba(74, 92, 102, 0.25);
      animation: fadeInOut 2s ease;
    `;
    toast.textContent = '已重置，可以重新开始！';
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.remove();
    }, 2000);
  }

  /**
   * 显示研究完成反馈
   */
  private showResearchCompleteFeedback(): void {
    // 创建完成提示
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 20%;
      left: 50%;
      transform: translateX(-50%);
      background: linear-gradient(135deg, #4a7c59 0%, #3a6648 100%);
      color: #f8f5f0;
      padding: 20px 40px;
      border-radius: 12px;
      font-size: 18px;
      font-weight: 600;
      z-index: ${Z_LAYER_EFFECT_FLASH};
      box-shadow: 0 8px 32px rgba(74, 124, 89, 0.25);
      animation: fadeInOut 3s ease;
    `;
    toast.textContent = '研究完成！';
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.remove();
    }, 3000);
  }

}

// 启动应用
document.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init().catch(console.error);
});