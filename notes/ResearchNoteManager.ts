/**
 * ResearchNoteManager - 研究笔记管理器（重构版）
 * 
 * 支持多篇文献管理和切换
 * 集成标签页系统、文献选择器、研究面板
 */

import type { ResearchPaper, BlankSegment, RulerBlankConfig, SketchBlankConfig, CameraBlankConfig, PaperMainConfig, PaperMeta, PaperContent, GroupingConfig, SortingConfig } from '../paper/types.js';
import { BlankState, ToolType } from '../paper/types.js';
import type { Point } from '../paper/types.js';
import { ResearchPaperPanel } from './ResearchPaperPanel.js';
import type { ToolManager } from '../tools/ToolManager.js';
import type { NoteManager } from './NoteManager.js';
import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import type { NotePanel } from './NotePanel.js';
import { PaperTabs } from './components/tabs/PaperTabs.js';
import type { TabData, PaperProgress, PaperSession, PaperProgressDetails } from './types.js';
import { NoteState } from './types.js';
import { PaperSelector } from './components/paper/PaperSelector.js';
import { Z_LAYER_EFFECT_FLASH, Z_LAYER_CONTENT_TARGET_IMAGE } from '../src/config/index.js';
import { ValueBubble, BubbleState } from './ValueBubble.js';
import type { Rect } from './ValueBubble.js';
import { ExperienceManager } from '../src/progression/ExperienceManager.js';
import { calculateExpFromScore } from '../src/progression/LevelCalculator.js';
import { CAMERA_COMPLETION_EXP, SKETCH_COMPLETION_EXP } from '../src/progression/constants.js';

/**
 * 研究笔记管理器类
 */
export class ResearchNoteManager {
  // 依赖
  private eventBus: Emitter<Events>;
  private toolManager: ToolManager;
  private noteManager: NoteManager;
  private notePanel: NotePanel;

  // 文献数据（新架构：元数据+内容分离）
  private paperMetas: Map<string, PaperMeta> = new Map();
  private paperContents: Map<string, PaperContent> = new Map();
  private currentPaperId: string | null = null;
  private groupingConfig: GroupingConfig | null = null;
  private sortingConfig: SortingConfig | null = null;

  // 子组件
  private paperTabs: PaperTabs | null = null;
  private paperSelector: PaperSelector | null = null;
  private researchPanel: ResearchPaperPanel | null = null;

  // 当前选中的填空
  private selectedBlankId: string | null = null;

  // 数值气泡实例（测量题专用）
  private valueBubble: ValueBubble | null = null;

  // 目标建筑图像元素（测量题用）
  private targetImageElement: HTMLImageElement | null = null;
  // 目标点 sparkle 标记元素数组
  private sparkleMarkers: HTMLImageElement[] = [];

  // 当前测量题配置（用于实时计算和评分）
  private currentRulerConfig: RulerBlankConfig | null = null;
  // 转换比例（主答案距离 / 主答案相对距离）
  private rulerScale: number | null = null;
  // 当前尺子端点位置（用于提交时匹配最近点）
  private currentEndpointPositions: { endpointA: Point; endpointB: Point } | null = null;

  // 调试控制：限制日志输出频率
  private lastDebugLogTime: number = 0;
  private readonly DEBUG_LOG_INTERVAL = 500; // 毫秒
  private lastDisplayValue: number = 0;

  // 进度存储key前缀（v2格式支持详细进度）
  private static readonly PROGRESS_KEY_PREFIX = 'fathom_paper_v2_progress_';
  // 会话状态存储key
  private static readonly SESSION_KEY = 'fathom_paper_v2_session';

  /**
   * 构造函数
   * 接收PaperMainConfig，文献内容按需加载
   */
  constructor(
    mainConfig: PaperMainConfig,
    eventBus: Emitter<Events>,
    toolManager: ToolManager,
    noteManager: NoteManager
  ) {
    this.eventBus = eventBus;
    this.toolManager = toolManager;
    this.noteManager = noteManager;
    this.notePanel = noteManager.getNotePanel();

    // 初始化文献元数据
    mainConfig.papers.forEach(meta => this.paperMetas.set(meta.id, meta));
    this.groupingConfig = mainConfig.grouping;
    this.sortingConfig = mainConfig.sorting;

    // 初始化组件
    this.initializeComponents();
    this.setupEventListeners();
    this.initValueBubble();

    // 注册到ToolManager（用于手势转发）
    this.toolManager.setNoteManager(this);
  }

  /**
   * 初始化子组件
   */
  private initializeComponents(): void {
    // 获取标签系统
    this.paperTabs = this.notePanel.getPaperTabs();

    if (this.paperTabs) {
      // 设置分组配置（动态创建分组结构）
      if (this.groupingConfig) {
        this.paperTabs.setGrouping(this.groupingConfig);
      }

      // 传入标签切换回调
      this.paperTabs.setOnTabChange?.((tabId, isHome) => {
        this.onTabChanged(tabId, isHome);
      });

      // 为每个文献创建标签
      this.paperMetas.forEach(meta => {
        const progress = this.getPaperProgress(meta.id);
        const tabData: TabData = {
          id: meta.id,
          label: meta.title,
          icon: '📄',
          progress,
          requiredLevel: meta.requiredLevel
        };
        this.paperTabs!.addTab(tabData);
      });
    }

    // 初始化文献选择器（首页）
    const contentArea = this.notePanel.getContentArea();
    if (contentArea) {
      this.paperSelector = new PaperSelector({
        container: contentArea,
        papers: Array.from(this.paperMetas.values()),
        onSelect: (paperId) => this.loadPaper(paperId),
        getPaperProgress: (paperId) => this.getPaperProgress(paperId),
        eventBus: this.eventBus,
        grouping: this.groupingConfig ?? undefined,
        sorting: this.sortingConfig ?? undefined
      });
    }

    // 恢复上次会话状态（自动回到上次查看的文献）
    this.restoreSession();
  }

  /**
   * 恢复上次会话：自动加载上次查看的文献
   */
  private restoreSession(): void {
    const session = this.loadSession();
    if (session?.lastPaperId && this.paperMetas.has(session.lastPaperId)) {
      // 直接加载文献，跳过首页选择器
      this.loadPaper(session.lastPaperId);
    }
  }

  /**
   * 保存会话状态
   */
  private saveSession(): void {
    try {
      const session: PaperSession = {
        lastPaperId: this.currentPaperId,
        lastAccessed: Date.now()
      };
      localStorage.setItem(ResearchNoteManager.SESSION_KEY, JSON.stringify(session));
    } catch (e) {
      console.error('[ResearchNoteManager] 保存会话失败:', e);
    }
  }

  /**
   * 读取会话状态
   */
  private loadSession(): PaperSession | null {
    try {
      const data = localStorage.getItem(ResearchNoteManager.SESSION_KEY);
      if (data) {
        return JSON.parse(data) as PaperSession;
      }
    } catch (e) {
      console.error('[ResearchNoteManager] 读取会话失败:', e);
    }
    return null;
  }

  /**
   * 标签切换回调
   */
  private onTabChanged(tabId: string, isHome: boolean): void {
    if (isHome) {
      // 显示文献选择器
      this.showPaperSelector();
    } else {
      // 加载文献
      this.loadPaper(tabId);
    }
  }

  /**
   * 显示文献选择器
   */
  private showPaperSelector(): void {
    if (!this.paperSelector) return;

    // 保存当前文献进度
    if (this.currentPaperId && this.researchPanel) {
      this.savePaperProgress(
        this.currentPaperId,
        this.researchPanel.getProgress(),
        this.researchPanel.getProgressDetails()
      );
    }

    // 销毁当前研究面板
    if (this.researchPanel) {
      this.researchPanel.destroy();
      this.researchPanel = null;
    }

    this.currentPaperId = null;
    this.selectedBlankId = null;

    // 更新选择器进度
    this.paperMetas.forEach((meta) => {
      const progress = this.getPaperProgress(meta.id);
      this.paperSelector?.updatePaperProgress(meta.id, progress);
    });

    // 切换到选择器
    this.notePanel.switchContent(this.paperSelector.getElement());
  }

  /**
   * 加载文献
   */
  /**
   * 加载文献（按需加载内容）
   */
  async loadPaper(paperId: string): Promise<void> {
    const meta = this.paperMetas.get(paperId);
    if (!meta) {
      console.error(`[ResearchNoteManager] 文献不存在: ${paperId}`);
      return;
    }

    // 如果已经在显示该文献，不做任何操作
    if (this.currentPaperId === paperId && this.researchPanel) {
      return;
    }

    console.log(`[ResearchNoteManager] 加载文献: ${meta.title}`);

    // 按需加载文献内容
    let content = this.paperContents.get(paperId);
    if (!content) {
      try {
        content = await this.loadPaperContent(paperId);
        this.paperContents.set(paperId, content);
      } catch (err) {
        console.error(`[ResearchNoteManager] 加载文献内容失败: ${paperId}`, err);
        return;
      }
    }

    // 合并元数据和内容创建完整文献对象
    const paper: ResearchPaper = {
      ...meta,
      chapters: content.chapters
    };

    // 销毁旧面板
    if (this.researchPanel) {
      // 保存进度
      if (this.currentPaperId) {
        this.savePaperProgress(
          this.currentPaperId,
          this.researchPanel.getProgress(),
          this.researchPanel.getProgressDetails()
        );
      }
      this.researchPanel.destroy();
    }

    // 创建新面板
    this.currentPaperId = paperId;
    this.researchPanel = new ResearchPaperPanel(
      paper,
      this.eventBus,
      (blankId: string, toolType: ToolType, config: any) => {
        this.onBlankSelected(blankId, toolType, config);
      }
    );

    // 恢复已完成的答案
    this.restorePaperProgress(paperId);

    // 切换到新面板
    this.notePanel.switchContent(this.researchPanel.getElement());

    // 更新标签选中状态
    this.paperTabs?.selectTab(paperId);

    // 如果笔记处于完全关闭状态，则主动弹出
    if (this.noteManager.getState() === NoteState.CLOSED) {
      this.noteManager.openNotes();
    }

    // 发送事件
    this.eventBus.emit('paper:loaded', { paper });
  }

  /**
   * 从服务器加载单篇文献内容
   */
  private async loadPaperContent(paperId: string): Promise<PaperContent> {
    const response = await fetch(`./data/papers/paper-${paperId}.json`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json() as PaperContent;
  }

  /**
   * 获取文献进度（从localStorage）
   */
  getPaperProgress(paperId: string): number {
    try {
      const key = ResearchNoteManager.PROGRESS_KEY_PREFIX + paperId;
      const data = localStorage.getItem(key);
      if (data) {
        const progress = JSON.parse(data);
        return progress.percentage || 0;
      }
    } catch (e) {
      console.error('[ResearchNoteManager] 读取进度失败:', e);
    }
    return 0;
  }

  /**
   * 获取文献完整进度数据（包含详细做题状态）
   */
  getPaperFullProgress(paperId: string): PaperProgress | null {
    try {
      const key = ResearchNoteManager.PROGRESS_KEY_PREFIX + paperId;
      const data = localStorage.getItem(key);
      if (data) {
        return JSON.parse(data) as PaperProgress;
      }
    } catch (e) {
      console.error('[ResearchNoteManager] 读取完整进度失败:', e);
    }
    return null;
  }

  /**
   * 保存文献进度（到localStorage）
   */
  savePaperProgress(paperId: string, percentage: number, details?: PaperProgressDetails): void {
    try {
      const key = ResearchNoteManager.PROGRESS_KEY_PREFIX + paperId;
      const data: PaperProgress = {
        paperId,
        percentage,
        details: details ?? { blankStates: {}, blankAnswers: {}, scrollTop: 0 },
        timestamp: Date.now()
      };
      localStorage.setItem(key, JSON.stringify(data));

      // 更新标签进度
      this.paperTabs?.updateTabProgress(paperId, percentage);
      this.paperSelector?.updatePaperProgress(paperId, percentage);
    } catch (e) {
      console.error('[ResearchNoteManager] 保存进度失败:', e);
    }
  }

  /**
   * 恢复文献进度
   */
  private restorePaperProgress(paperId: string): void {
    try {
      const key = ResearchNoteManager.PROGRESS_KEY_PREFIX + paperId;
      const data = localStorage.getItem(key);
      if (data && this.researchPanel) {
        const progress = JSON.parse(data) as PaperProgress;
        // 恢复详细进度状态（填空答案、滚动位置等）
        if (progress.details) {
          this.researchPanel.restoreProgress(progress.details);
        }
        console.log(`[ResearchNoteManager] 恢复文献进度: ${progress.percentage}%`);
      }
    } catch (e) {
      console.error('[ResearchNoteManager] 恢复进度失败:', e);
    }
  }

  /**
   * 初始化数值气泡
   */
  private initValueBubble(): void {
    this.valueBubble = new ValueBubble({
      onSubmit: (blankId: string, value: number): boolean => {
        return this.handleMeasurementSubmit(blankId, value);
      },
      onCancel: () => {
        console.log('[ResearchNoteManager] 数值气泡取消');
      },
      onStateChange: (from: BubbleState, to: BubbleState) => {
        console.log(`[ResearchNoteManager] 气泡状态: ${from} -> ${to}`);
      },
      // 实时判断气泡是否在填空区域上
      onCheckTarget: (blankId: string, position: Point): boolean => {
        const blankElement = this.researchPanel?.getBlankElement(blankId);
        if (!blankElement) return false;

        const rect = blankElement.getBoundingClientRect();
        return (
          position.x >= rect.left &&
          position.x <= rect.right &&
          position.y >= rect.top &&
          position.y <= rect.bottom
        );
      },
      // 实时获取目标区域位置
      onGetTargetRect: (blankId: string): Rect | null => {
        const blankElement = this.researchPanel?.getBlankElement(blankId);
        if (!blankElement) return null;

        const rect = blankElement.getBoundingClientRect();
        return {
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom
        };
      }
    });

    // 监听目标高亮事件
    document.addEventListener('valuebubble:target:highlight', (event: Event) => {
      const customEvent = event as CustomEvent;
      const { blankId, highlight } = customEvent.detail;
      this.highlightBlank(blankId, highlight);
    });

    // 监听数值气泡拖动开始事件，自动打开研究笔记面板
    document.addEventListener('valuebubble:drag:start', (event: Event) => {
      const customEvent = event as CustomEvent;
      const { blankId } = customEvent.detail;
      if (this.noteManager.getState() === NoteState.CLOSED) {
        this.noteManager.openNotes();
        console.log(`[ResearchNoteManager] 用户开始拖动气泡，自动打开笔记: ${blankId}`);
      }
    });

    // 将数值气泡实例注册到 ToolManager
    this.toolManager.setValueBubble(this.valueBubble);
  }

  /**
   * 高亮/取消高亮填空区域
   */
  private highlightBlank(blankId: string, highlight: boolean): void {
    const blankElement = this.researchPanel?.getBlankElement(blankId);
    if (blankElement) {
      if (highlight) {
        blankElement.classList.add('value-bubble-target-highlight');
      } else {
        blankElement.classList.remove('value-bubble-target-highlight');
      }
    }
  }

  /**
   * 设置事件监听
   */
  private setupEventListeners(): void {
    // 监听 NFC 桥接打开的文献
    this.eventBus.on('paper:open', ({ paper }) => {
      this.loadPaper(paper.id);
    });

    // 监听营造尺实时测量更新事件
    this.eventBus.on('tool:ruler:measurement:update', (data: any) => {
      this.onRulerMeasurementUpdate(data);
    });

    // 监听文献完成事件
    this.eventBus.on('research:all:completed', (data: any) => {
      if (this.currentPaperId) {
        this.savePaperProgress(this.currentPaperId, 100, this.researchPanel?.getProgressDetails());
      }
    });

    // 监听拍照完成事件
    this.eventBus.on('tool:camera:completed', (data: any) => {
      this.onPhotoCompleted(data.blankId);
    });

    // 监听素描完成事件
    this.eventBus.on('tool:sketch:completed', (data: any) => {
      this.onSketchCompleted(data.blankId);
    });

    // 监听笔记关闭事件，保存当前进度和会话
    this.eventBus.on('notes:close', () => {
      if (this.currentPaperId && this.researchPanel) {
        this.savePaperProgress(
          this.currentPaperId,
          this.researchPanel.getProgress(),
          this.researchPanel.getProgressDetails()
        );
      }
      this.saveSession();
    });
  }

  /**
   * 填空被选中
   */
  private onBlankSelected(blankId: string, toolType: ToolType, config: any): void {
    // 关闭旧工具（如果存在）
    this.eventBus.emit('tool:deactivate');
    
    // 清理旧题目的状态
    this.hideTargetImage();
    this.currentRulerConfig = null;
    this.rulerScale = null;
    this.currentEndpointPositions = null;
    this.valueBubble?.hide();

    this.selectedBlankId = blankId;

    // 根据工具类型呼出对应工具
    switch (toolType) {
      case ToolType.RULER:
        this.activateRulerTool(blankId, config as RulerBlankConfig);
        break;
      case ToolType.SKETCH:
        this.activateSketchTool(blankId, config as SketchBlankConfig);
        break;
      case ToolType.CAMERA:
        this.activateCameraTool(blankId, config as CameraBlankConfig);
        break;
    }
  }

  /**
   * 激活营造尺工具
   */
  private activateRulerTool(blankId: string, config: RulerBlankConfig): void {
    // 完整关闭笔记系统（类似左手双击捏合）
    this.noteManager.closeNotes();

    // 1. 显示建筑图片覆盖层
    this.showTargetImage(config.targetImage);

    // 2. 存储当前测量题配置并计算转换比例
    this.currentRulerConfig = config;
    this.rulerScale = this.calculateScale(config);

    // 3. 将相对坐标(0-1)转换为屏幕坐标
    const screenPoints = this.convertPointsToScreen(config.points);

    // 4. 显示目标点 sparkle 标记
    this.showSparkleMarkers(screenPoints);

    // 5. 发射事件通知 ToolManager 激活尺子
    this.eventBus.emit('tool:ruler:activate', {
      blankId,
      snapPoints: screenPoints
    });

    console.log('[ResearchNoteManager] 尺子激活事件已发送:', blankId, 'scale:', this.rulerScale);
  }

  /**
   * 显示目标建筑图像
   */
  private showTargetImage(imageUrl: string): void {
    if (!this.targetImageElement) {
      this.targetImageElement = document.createElement('img');
      this.targetImageElement.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        max-width: 60%;
        max-height: 60%;
        pointer-events: none;
        z-index: ${Z_LAYER_CONTENT_TARGET_IMAGE};
        object-fit: contain;
      `;
      document.body.appendChild(this.targetImageElement);
    }

    this.targetImageElement.src = imageUrl;
    this.targetImageElement.style.display = 'block';
    console.log('[ResearchNoteManager] 建筑图像已显示:', imageUrl);
  }

  /**
   * 隐藏目标建筑图像
   */
  private hideTargetImage(): void {
    if (this.targetImageElement) {
      this.targetImageElement.style.display = 'none';
    }
    this.hideSparkleMarkers();
  }

  /**
   * 显示目标点 sparkle 标记
   */
  private showSparkleMarkers(screenPoints: { x: number; y: number }[]): void {
    // 先清除旧的标记
    this.hideSparkleMarkers();

    for (const point of screenPoints) {
      const marker = document.createElement('img');
      marker.src = './assets/animations/sparkle.svg';
      marker.style.cssText = `
        position: fixed;
        left: ${point.x}px;
        top: ${point.y}px;
        width: 80px;
        height: 80px;
        transform: translate(-50%, -50%);
        pointer-events: none;
        z-index: ${Z_LAYER_CONTENT_TARGET_IMAGE + 1};
      `;
      document.body.appendChild(marker);
      this.sparkleMarkers.push(marker);
    }

    console.log('[ResearchNoteManager] 目标点 sparkle 标记已显示:', screenPoints.length, '个');
  }

  /**
   * 隐藏目标点 sparkle 标记
   */
  private hideSparkleMarkers(): void {
    for (const marker of this.sparkleMarkers) {
      if (marker.parentNode) {
        marker.parentNode.removeChild(marker);
      }
    }
    this.sparkleMarkers = [];
  }

  /**
   * 将相对坐标(0-1)转换为屏幕坐标
   */
  private convertPointsToScreen(points: Point[]): { x: number; y: number }[] {
    // 优先使用图片实际渲染尺寸（与CSS完全一致）
    if (this.targetImageElement) {
      const rect = this.targetImageElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return points.map(point => ({
          x: rect.left + point.x * rect.width,
          y: rect.top + point.y * rect.height
        }));
      }
    }

    // Fallback：图片未渲染时手动计算（保持与CSS逻辑一致）
    const screenWidth = window.innerWidth;
    const screenHeight = window.innerHeight;
    const maxWidth = Math.min(screenWidth * 0.6, 600);
    const maxHeight = screenHeight * 0.6;
    const imgWidth = maxWidth;
    const imgHeight = maxHeight;
    const imgX = (screenWidth - imgWidth) / 2;
    const imgY = (screenHeight - imgHeight) / 2;

    return points.map(point => ({
      x: imgX + point.x * imgWidth,
      y: imgY + point.y * imgHeight
    }));
  }

  /**
   * 激活素描工具
   */
  private activateSketchTool(blankId: string, config: SketchBlankConfig): void {
    // 完整关闭笔记系统（类似左手双击捏合）
    this.noteManager.closeNotes();

    this.eventBus.emit('tool:sketch:activate', {
      blankId,
      targetImage: config.targetImage,
      keyPoints: config.keyPoints
    });
  }

  /**
   * 激活拍照工具
   */
  private activateCameraTool(blankId: string, config: CameraBlankConfig): void {
    // 完整关闭笔记系统（类似左手双击捏合）
    this.noteManager.closeNotes();

    this.eventBus.emit('tool:camera:activate', {
      blankId,
      candidates: config.candidates,
      correctIndex: config.correctIndex
    });
  }

  /**
   * 计算转换比例（主答案距离 / 主答案相对距离）
   */
  private calculateScale(config: RulerBlankConfig): number {
    const primaryAnswer = config.answers[0];
    const p1 = config.points[primaryAnswer.pointIndices[0]];
    const p2 = config.points[primaryAnswer.pointIndices[1]];
    const relativeDistance = Math.sqrt(
      Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2)
    );
    const scale = primaryAnswer.distance / relativeDistance;
    console.log('[ResearchNoteManager] calculateScale:', {
      relativeDistance: relativeDistance.toFixed(4),
      answerDistance: primaryAnswer.distance,
      scale: scale.toFixed(2)
    });
    return scale;
  }

  /**
   * 屏幕坐标转相对坐标
   */
  private screenToRelative(screenPos: { x: number; y: number }): Point | null {
    if (!this.targetImageElement) return null;
    const rect = this.targetImageElement.getBoundingClientRect();
    return {
      x: (screenPos.x - rect.left) / rect.width,
      y: (screenPos.y - rect.top) / rect.height
    };
  }

  /**
   * 查找匹配的答案配置
   */
  private findMatchingAnswer(idxA: number, idxB: number): import('../paper/types.js').RulerAnswerConfig | null {
    if (!this.currentRulerConfig) return null;
    for (const answer of this.currentRulerConfig.answers) {
      const indices = answer.pointIndices;
      if ((indices[0] === idxA && indices[1] === idxB) ||
          (indices[0] === idxB && indices[1] === idxA)) {
        return answer;
      }
    }
    return null;
  }

  /**
   * 评估测量结果
   */
  private evaluateMeasurement(
    endpointA: { x: number; y: number },
    endpointB: { x: number; y: number },
    answer: import('../paper/types.js').RulerAnswerConfig
  ): { valid: boolean; score: number; displayValue: number } {
    if (!this.currentRulerConfig || !this.targetImageElement || this.rulerScale === null) {
      console.log('[ResearchNoteManager] 测量结果不合格: 缺少必要配置', {
        hasRulerConfig: !!this.currentRulerConfig,
        hasTargetImage: !!this.targetImageElement,
        rulerScale: this.rulerScale,
        endpointA,
        endpointB,
        answer
      });
      return { valid: false, score: 0, displayValue: 0 };
    }

    const tolerance = this.currentRulerConfig.tolerance ?? 750;
    const upperToleranceRatio = this.currentRulerConfig.upperToleranceRatio ?? 0.2;

    // 获取目标点屏幕坐标
    const screenPoints = this.convertPointsToScreen(this.currentRulerConfig.points);
    const targetA = screenPoints[answer.pointIndices[0]];
    const targetB = screenPoints[answer.pointIndices[1]];

    // 检查端点容差（考虑两种端点分配方式，选择距离总和更小的匹配）
    const distA_to_targetA = Math.sqrt(Math.pow(endpointA.x - targetA.x, 2) + Math.pow(endpointA.y - targetA.y, 2));
    const distA_to_targetB = Math.sqrt(Math.pow(endpointA.x - targetB.x, 2) + Math.pow(endpointA.y - targetB.y, 2));
    const distB_to_targetA = Math.sqrt(Math.pow(endpointB.x - targetA.x, 2) + Math.pow(endpointB.y - targetA.y, 2));
    const distB_to_targetB = Math.sqrt(Math.pow(endpointB.x - targetB.x, 2) + Math.pow(endpointB.y - targetB.y, 2));

    // 方式1: A->targetA, B->targetB；方式2: A->targetB, B->targetA
    const sumWay1 = distA_to_targetA + distB_to_targetB;
    const sumWay2 = distA_to_targetB + distB_to_targetA;

    let distA: number;
    let distB: number;
    if (sumWay1 <= sumWay2) {
      distA = distA_to_targetA;
      distB = distB_to_targetB;
    } else {
      distA = distA_to_targetB;
      distB = distB_to_targetA;
    }

    if (distA > tolerance || distB > tolerance) {
      console.log('[ResearchNoteManager] 测量结果不合格: 端点距离目标点超过容差', {
        endpointA,
        endpointB,
        targetA,
        targetB,
        distA: distA.toFixed(2),
        distB: distB.toFixed(2),
        distA_to_targetA: distA_to_targetA.toFixed(2),
        distA_to_targetB: distA_to_targetB.toFixed(2),
        distB_to_targetA: distB_to_targetA.toFixed(2),
        distB_to_targetB: distB_to_targetB.toFixed(2),
        matchedWay: sumWay1 <= sumWay2 ? 'A->0,B->1' : 'A->1,B->0',
        tolerance,
        upperToleranceRatio,
        overA: distA > tolerance,
        overB: distB > tolerance,
        answerDistance: answer.distance,
        rulerScale: this.rulerScale
      });
      return { valid: false, score: 0, displayValue: 0 };
    }

    // 计算显示值
    const relA = this.screenToRelative(endpointA);
    const relB = this.screenToRelative(endpointB);
    if (!relA || !relB) {
      console.log('[ResearchNoteManager] 测量结果不合格: 屏幕坐标转换为相对坐标失败', {
        endpointA,
        endpointB,
        relA,
        relB,
        targetImageElement: !!this.targetImageElement
      });
      return { valid: false, score: 0, displayValue: 0 };
    }
    const relativeDistance = Math.sqrt(Math.pow(relB.x - relA.x, 2) + Math.pow(relB.y - relA.y, 2));
    const displayValue = relativeDistance * this.rulerScale;

    console.log('[ResearchNoteManager] evaluateMeasurement:', {
      endpointA,
      endpointB,
      targetA,
      targetB,
      distA,
      distB,
      relA,
      relB,
      relativeDistance,
      rulerScale: this.rulerScale,
      displayValue,
      answerDistance: answer.distance
    });

    // 计算得分
    const deviation = Math.abs(displayValue - answer.distance);
    const upperTolerance = answer.distance * upperToleranceRatio;
    const score = Math.max(0, 100 * (1 - deviation / upperTolerance));

    return { valid: true, score, displayValue };
  }

  /**
   * 营造尺实时测量更新
   */
  private onRulerMeasurementUpdate(data: any): void {
    if (!this.selectedBlankId || !this.currentRulerConfig || this.rulerScale === null) return;

    // 保存当前端点位置（用于提交时匹配最近点）
    this.currentEndpointPositions = {
      endpointA: data.endpointA,
      endpointB: data.endpointB
    };

    const relA = this.screenToRelative(data.endpointA);
    const relB = this.screenToRelative(data.endpointB);
    if (!relA || !relB) return;

    const relativeDistance = Math.sqrt(
      Math.pow(relB.x - relA.x, 2) + Math.pow(relB.y - relA.y, 2)
    );
    const displayValue = relativeDistance * this.rulerScale;

    // 限制调试日志频率，只在值变化超过1或超过时间间隔时输出
    const now = Date.now();
    const valueChanged = Math.abs(displayValue - this.lastDisplayValue) > 1;
    const timeElapsed = now - this.lastDebugLogTime > this.DEBUG_LOG_INTERVAL;
    if (valueChanged || timeElapsed) {
      console.log('[ResearchNoteManager] onRulerMeasurementUpdate:', {
        endpointA: data.endpointA,
        endpointB: data.endpointB,
        relA,
        relB,
        relativeDistance,
        rulerScale: this.rulerScale,
        displayValue
      });
      this.lastDisplayValue = displayValue;
      this.lastDebugLogTime = now;
    }

    // 如果气泡未显示，先显示它（使用当前实际位置计算的值）
    if (!this.valueBubble || !this.valueBubble.isVisible()) {
      this.showValueBubble(displayValue, this.currentRulerConfig.unit);
    } else {
      // 更新气泡数值
      this.valueBubble.updateValue(displayValue);
    }
  }

  /**
   * 显示数值气泡
   */
  private showValueBubble(value: number, unit: string): void {
    console.log(`[ResearchNoteManager] showValueBubble: ${value} ${unit}`);

    if (!this.valueBubble) return;

    const rulerCenter = this.getRulerCenterPosition();

    // 显示气泡（目标区域通过回调实时获取）
    this.valueBubble.show({
      value,
      unit,
      position: {
        x: rulerCenter.x,
        y: rulerCenter.y - 50
      },
      blankId: this.selectedBlankId || ''
    });
  }

  /**
   * 获取营造尺中心位置
   */
  private getRulerCenterPosition(): { x: number; y: number } {
    return {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2
    };
  }

  /**
   * 清理测量题任务
   * 隐藏底图、发射完成事件、重置选中状态
   */
  private cleanupMeasurementTask(blankId: string, value: number): void {
    // 1. 隐藏目标建筑图像
    this.hideTargetImage();
    
    // 2. 发射测量题完成事件，通知 ToolManager 关闭工具
    this.eventBus.emit('tool:measurement:completed', {
      blankId,
      value
    });
    
    // 3. 重置选中状态和端点位置
    this.selectedBlankId = null;
    this.currentEndpointPositions = null;
    
    console.log(`[ResearchNoteManager] 测量题任务已清理: ${blankId}`);
  }

  /**
   * 处理测量题提交（由 ValueBubble 调用）
   * 返回 true 表示提交成功，false 表示提交失败（触发弹回）
   */
  private handleMeasurementSubmit(blankId: string, _value: number): boolean {
    if (!this.currentRulerConfig || !this.currentEndpointPositions) {
      console.log('[ResearchNoteManager] 测量结果不合格: 缺少测量配置或端点位置', {
        blankId,
        hasRulerConfig: !!this.currentRulerConfig,
        hasEndpointPositions: !!this.currentEndpointPositions
      });
      return false;
    }

    const { endpointA, endpointB } = this.currentEndpointPositions;
    const points = this.currentRulerConfig.points;
    const tolerance = this.currentRulerConfig.tolerance || 750;

    // 将相对坐标转换为屏幕坐标
    const screenPoints = this.convertPointsToScreen(points);

    // 找到距离端点A、B最近的预定义点
    const nearestA = this.findNearestPoint(endpointA, screenPoints);
    const nearestB = this.findNearestPoint(endpointB, screenPoints);

    console.log('[ResearchNoteManager] handleMeasurementSubmit:', {
      blankId,
      endpointA,
      endpointB,
      screenPoints,
      nearestA,
      nearestB,
      tolerance
    });

    // 检查是否在容差内
    if (nearestA.distance > tolerance || nearestB.distance > tolerance) {
      console.log('[ResearchNoteManager] 测量结果不合格: 端点距离预定义点超过容差', {
        blankId,
        endpointA,
        endpointB,
        nearestA: { index: nearestA.index, distance: nearestA.distance.toFixed(2) },
        nearestB: { index: nearestB.index, distance: nearestB.distance.toFixed(2) },
        tolerance,
        overA: nearestA.distance > tolerance,
        overB: nearestB.distance > tolerance,
        allScreenPoints: screenPoints.map((p, i) => ({ index: i, x: p.x.toFixed(1), y: p.y.toFixed(1) })),
        rulerConfigPoints: this.currentRulerConfig?.points
      });
      return false;
    }

    const idxA = nearestA.index;
    const idxB = nearestB.index;

    // 查找匹配的答案
    const matchedAnswer = this.findMatchingAnswer(idxA, idxB);
    if (!matchedAnswer) {
      console.log('[ResearchNoteManager] 测量结果不合格: 未找到匹配的答案配置', {
        blankId,
        idxA,
        idxB,
        availableAnswers: this.currentRulerConfig?.answers.map((a) => ({
          pointIndices: a.pointIndices,
          distance: a.distance
        })),
        configUnit: this.currentRulerConfig?.unit
      });
      return false;
    }

    // 评估测量结果
    const result = this.evaluateMeasurement(
      endpointA,
      endpointB,
      matchedAnswer
    );

    if (!result.valid) {
      console.log('[ResearchNoteManager] 测量结果不合格: evaluateMeasurement 返回无效', {
        blankId,
        result,
        endpointA,
        endpointB,
        matchedAnswer: {
          pointIndices: matchedAnswer.pointIndices,
          distance: matchedAnswer.distance
        },
        configUnit: this.currentRulerConfig?.unit,
        rulerScale: this.rulerScale,
        tolerance: this.currentRulerConfig?.tolerance,
        upperToleranceRatio: this.currentRulerConfig?.upperToleranceRatio
      });
      return false;
    }

    // 提交答案（传递得分用于经验计算）
    this.submitAnswer(blankId, result.displayValue, result.score);
    return true;
  }

  /**
   * 查找距离指定位置最近的预定义点
   */
  private findNearestPoint(
    position: Point,
    points: Point[]
  ): { index: number; distance: number } {
    let nearestIndex = -1;
    let nearestDistance = Infinity;

    for (let i = 0; i < points.length; i++) {
      const dx = position.x - points[i].x;
      const dy = position.y - points[i].y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = i;
      }
    }

    return { index: nearestIndex, distance: nearestDistance };
  }

  /**
   * 提交答案
   */
  private submitAnswer(blankId: string, answer: number | boolean, score?: number): void {
    this.researchPanel?.updateBlankAnswer(blankId, answer);

    // 如果是数值答案（测量题），清理测量任务
    if (typeof answer === 'number') {
      this.cleanupMeasurementTask(blankId, answer);
    }

    // 保存进度
    if (this.currentPaperId && this.researchPanel) {
      const progress = this.researchPanel.getProgress();
      this.savePaperProgress(
        this.currentPaperId,
        progress,
        this.researchPanel.getProgressDetails()
      );
    }

    // 发放经验（如果有分数）
    if (score !== undefined && score > 0) {
      const exp = calculateExpFromScore(score);
      if (exp > 0) {
        const blankEl = this.researchPanel?.getBlankElement(blankId);
        const rect = blankEl?.getBoundingClientRect();
        if (rect) {
          // 通过事件总线触发动画（解耦）
          this.eventBus.emit('progression:exp:reward', {
            amount: exp,
            source: `答题: ${this.currentPaperId}`,
            sourceRect: rect
          });
        } else {
          // 如果找不到元素，直接发放经验（无动画）
          ExperienceManager.getInstance().addExp(exp, `答题: ${this.currentPaperId}`);
        }
      }
    }

    // 发送答案提交事件
    this.eventBus.emit('research:answer:submitted', {
      blankId,
      answer
    });
  }

  /**
   * 查找填空配置
   */
  private findBlankConfig(blankId: string): BlankSegment | null {
    if (!this.currentPaperId) return null;

    const content = this.paperContents.get(this.currentPaperId);
    if (!content) return null;

    for (const chapter of content.chapters) {
      for (const paragraph of chapter.paragraphs) {
        for (const segment of paragraph.segments) {
          if (segment.type === 'blank' && (segment as BlankSegment).id === blankId) {
            return segment as BlankSegment;
          }
        }
      }
    }
    return null;
  }

  /**
   * 手势检测接口（供ToolManager调用）
   */
  handlePinchGesture(x: number, y: number): boolean {
    if (!this.notePanel.isShowing()) return false;

    const tabsRect = this.paperTabs?.getTabsBoundingRect();
    if (!tabsRect) return false;

    // 检查是否在标签区域内
    if (
      x >= tabsRect.left &&
      x <= tabsRect.right &&
      y >= tabsRect.top &&
      y <= tabsRect.bottom
    ) {
      return true;
    }

    return false;
  }

  /**
   * 获取当前文献标签系统（供ToolManager调用）
   */
  getPaperTabs(): PaperTabs | null {
    return this.paperTabs;
  }

  /**
   * 获取笔记面板（供ToolManager调用）
   */
  getNotePanel(): NotePanel {
    return this.notePanel;
  }

  /**
   * 获取当前文献ID
   */
  getCurrentPaperId(): string | null {
    return this.currentPaperId;
  }

  /**
   * 获取文献选择器（首页）
   */
  getPaperSelector(): PaperSelector | null {
    return this.paperSelector;
  }

  /**
   * 获取研究面板
   */
  getResearchPanel(): ResearchPaperPanel | null {
    return this.researchPanel;
  }

  /**
   * 重置所有文献进度
   * 清除 localStorage 中的进度数据，并将所有文献进度归零
   */
  resetAllProgress(): void {
    console.log('[ResearchNoteManager] 开始重置所有进度...');

    // 清除 localStorage 中所有 v2 进度数据
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(ResearchNoteManager.PROGRESS_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));
    localStorage.removeItem(ResearchNoteManager.SESSION_KEY);

    // 将所有文献进度归零并更新 UI
    this.paperMetas.forEach((meta) => {
      this.savePaperProgress(meta.id, 0);
    });

    // 如果当前正在查看某篇文献，销毁面板并回到首页选择器
    if (this.currentPaperId) {
      this.researchPanel?.destroy();
      this.researchPanel = null;
      this.currentPaperId = null;
      this.selectedBlankId = null;
    }

    // 切换到首页选择器
    if (this.paperSelector) {
      this.notePanel.switchContent(this.paperSelector.getElement());
    }

    // 选中首页标签
    this.paperTabs?.selectTab('home');

    console.log('[ResearchNoteManager] 所有进度已重置');
  }

  /**
   * 拍照完成回调
   * 等待500ms动画完成后显示研究笔记并更新题目状态
   */
  private onPhotoCompleted(blankId: string): void {
    setTimeout(async () => {
      // 1. 显示研究笔记面板（等待动画完成）
      await this.noteManager.openNotes();

      // 2. 更新题目状态为已完成
      this.researchPanel?.updateBlankAnswer(blankId, true);

      // 3. 保存进度
      if (this.currentPaperId && this.researchPanel) {
        const progress = this.researchPanel.getProgress();
        this.savePaperProgress(
          this.currentPaperId,
          progress,
          this.researchPanel.getProgressDetails()
        );
      }

      // 4. 等待笔记面板DOM稳定后再发放经验动画
      requestAnimationFrame(() => {
        this.emitExpReward(blankId, CAMERA_COMPLETION_EXP);
      });

      console.log(`[ResearchNoteManager] 拍照题已完成，笔记已弹出: ${blankId}`);
    }, 500); // 等待反馈动画完成
  }

  /**
   * 素描完成回调
   * 等待1000ms动画完成后显示研究笔记并更新题目状态
   */
  private onSketchCompleted(blankId: string): void {
    setTimeout(async () => {
      // 1. 显示研究笔记面板（等待动画完成）
      await this.noteManager.openNotes();

      // 2. 更新题目状态为已完成
      this.researchPanel?.updateBlankAnswer(blankId, true);

      // 3. 保存进度
      if (this.currentPaperId && this.researchPanel) {
        const progress = this.researchPanel.getProgress();
        this.savePaperProgress(
          this.currentPaperId,
          progress,
          this.researchPanel.getProgressDetails()
        );
      }

      // 4. 等待笔记面板DOM稳定后再发放经验动画
      requestAnimationFrame(() => {
        this.emitExpReward(blankId, SKETCH_COMPLETION_EXP);
      });

      console.log(`[ResearchNoteManager] 素描题已完成，笔记已弹出: ${blankId}`);
    }, 1000); // 等待完成动画（与SketchTool中的延迟一致）
  }

  /**
   * 发射经验奖励事件（触发动画）
   * @param blankId 填空ID
   * @param exp 经验值
   */
  private emitExpReward(blankId: string, exp: number): void {
    if (exp <= 0) return;
    const blankEl = this.researchPanel?.getBlankElement(blankId);
    const rect = blankEl?.getBoundingClientRect();
    if (rect) {
      this.eventBus.emit('progression:exp:reward', {
        amount: exp,
        source: `答题: ${this.currentPaperId}`,
        sourceRect: rect
      });
    } else {
      ExperienceManager.getInstance().addExp(exp, `答题: ${this.currentPaperId}`);
    }
  }

  /**
   * 热更新文献数据（保留用户进度）
   * 接收 PaperMainConfig，清除内容缓存
   */
  reloadPapers(mainConfig: PaperMainConfig): void {
    // 更新文献元数据
    this.paperMetas.clear();
    mainConfig.papers.forEach(meta => this.paperMetas.set(meta.id, meta));

    // 清除内容缓存（下次加载时重新获取）
    this.paperContents.clear();

    // 更新分组和排序配置
    this.groupingConfig = mainConfig.grouping;
    this.sortingConfig = mainConfig.sorting;

    // 更新文献选择器
    this.paperSelector?.updatePapers(
      Array.from(this.paperMetas.values()),
      this.groupingConfig ?? undefined,
      this.sortingConfig ?? undefined
    );

    console.log('[ResearchNoteManager] 文献数据已热更新，数量:', mainConfig.papers.length);
  }

  /**
   * 跳转到文献选择器（首页）
   * 供外部调用，如文献被删除时自动跳转
   */
  goToHome(): void {
    this.onTabChanged('home', true);
  }

  /**
   * 销毁管理器
   */
  destroy(): void {
    // 保存当前文献进度
    if (this.currentPaperId && this.researchPanel) {
      this.savePaperProgress(
        this.currentPaperId,
        this.researchPanel.getProgress(),
        this.researchPanel.getProgressDetails()
      );
    }

    // 保存会话状态
    this.saveSession();

    // 销毁组件
    this.valueBubble?.destroy();
    this.valueBubble = null;

    this.paperSelector?.destroy();
    this.paperSelector = null;

    this.researchPanel?.destroy();
    this.researchPanel = null;

    this.hideTargetImage();

    if (this.targetImageElement && this.targetImageElement.parentNode) {
      this.targetImageElement.parentNode.removeChild(this.targetImageElement);
    }
    this.targetImageElement = null;

    this.paperMetas.clear();
    this.paperContents.clear();
    this.currentPaperId = null;
    this.selectedBlankId = null;
  }
}

export default ResearchNoteManager;
