/**
 * ResearchNoteManager - 研究笔记管理器
 * 
 * 集成研究笔记面板和工具交互
 * 处理填空选中、工具呼出、答案提交等逻辑
 */

import type { ResearchPaper, BlankSegment, RulerBlankConfig, SketchBlankConfig, CameraBlankConfig } from '../paper/types.js';
import { BlankState, ToolType } from '../paper/types.js';
import type { Point } from '../paper/types.js';
import { ResearchPaperPanel } from './ResearchPaperPanel.js';
import type { ToolManager } from '../tools/ToolManager.js';
import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import type { NotePanel } from './NotePanel.js';
import { Z_LAYER_EFFECT_FLASH, Z_LAYER_CONTENT_TARGET_IMAGE } from '../src/config/index.js';
import { ValueBubble, BubbleState } from './ValueBubble.js';

/**
 * 研究笔记管理器类
 */
export class ResearchNoteManager {
  private paper: ResearchPaper;
  private eventBus: Emitter<Events>;
  private toolManager: ToolManager;
  private notePanel: NotePanel;
  
  private researchPanel: ResearchPaperPanel | null = null;
  
  // 当前选中的填空
  private selectedBlankId: string | null = null;
  
  // 数值气泡实例（测量题专用）
  private valueBubble: ValueBubble | null = null;

  // 目标建筑图像元素（测量题用）
  private targetImageElement: HTMLImageElement | null = null;

  /**
   * 构造函数
   */
  constructor(
    paper: ResearchPaper,
    eventBus: Emitter<Events>,
    toolManager: ToolManager,
    notePanel: NotePanel
  ) {
    this.paper = paper;
    this.eventBus = eventBus;
    this.toolManager = toolManager;
    this.notePanel = notePanel;
    
    this.setupEventListeners();
    this.createResearchPanel();
    this.initValueBubble();
  }

  /**
   * 初始化数值气泡
   */
  private initValueBubble(): void {
    this.valueBubble = new ValueBubble({
      onSubmit: (blankId: string, value: number) => {
        this.submitAnswer(blankId, value);
      },
      onCancel: () => {
        console.log('[ResearchNoteManager] 数值气泡取消');
      },
      onStateChange: (from: BubbleState, to: BubbleState) => {
        console.log(`[ResearchNoteManager] 气泡状态: ${from} -> ${to}`);
      }
    });

    // 监听目标高亮事件
    document.addEventListener('valuebubble:target:highlight', (event: Event) => {
      const customEvent = event as CustomEvent;
      const { blankId, highlight } = customEvent.detail;
      this.highlightBlank(blankId, highlight);
    });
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
    // 监听营造尺测量完成事件
    this.eventBus.on('tool:ruler:measurement:complete', (data: any) => {
      this.onRulerMeasurementComplete(data);
    });

    // 监听捏合事件（用于数值气泡拖动）
    this.eventBus.on('gesture:pinch:start', (data: any) => {
      this.onPinchStart(data);
    });

    this.eventBus.on('gesture:pinch:end', (data: any) => {
      this.onPinchEnd(data);
    });

    this.eventBus.on('gesture:pinch', (data: any) => {
      this.onPinchMove(data);
    });
  }

  /**
   * 创建研究笔记面板
   */
  private createResearchPanel(): void {
    this.researchPanel = new ResearchPaperPanel(
      this.paper,
      this.eventBus,
      (blankId: string, toolType: ToolType, config: any) => {
        this.onBlankSelected(blankId, toolType, config);
      }
    );

    // 将研究面板添加到笔记面板的内容区域
    const contentElement = this.notePanel.getContentElement();
    if (contentElement) {
      contentElement.innerHTML = '';
      contentElement.appendChild(this.researchPanel.getElement());
    }
  }

  /**
   * 填空被选中
   */
  private onBlankSelected(blankId: string, toolType: ToolType, config: any): void {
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
   * 显示目标建筑图像并通过事件通知 ToolManager 激活尺子
   */
  private activateRulerTool(blankId: string, config: RulerBlankConfig): void {
    // 1. 显示建筑图片覆盖层（ResearchNoteManager 的职责）
    this.showTargetImage(config.targetImage);

    // 2. 将相对坐标(0-1)转换为屏幕坐标
    const screenPoints = this.convertPointsToScreen(config.points);

    // 3. 发射事件通知 ToolManager 激活尺子
    this.eventBus.emit('tool:ruler:activate', {
      blankId,
      snapPoints: screenPoints,
      correctValue: {
        chi: Math.floor(config.answer / 100),
        cun: Math.floor((config.answer % 100) / 10),
        fen: config.answer % 10,
        totalFen: config.answer
      }
    });

    console.log('[ResearchNoteManager] 尺子激活事件已发送:', blankId);
  }

  /**
   * 显示目标建筑图像
   */
  private showTargetImage(imageUrl: string): void {
    // 直接创建和管理图像 DOM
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
  }

  /**
   * 将相对坐标(0-1)转换为屏幕坐标
   */
  private convertPointsToScreen(points: [Point, Point]): { x: number; y: number }[] {
    const screenWidth = window.innerWidth;
    const screenHeight = window.innerHeight;

    // 图像占据屏幕宽度的 60%，最大 600px（与 RulerTool 之前的逻辑一致）
    const maxWidth = Math.min(screenWidth * 0.6, 600);
    const imgWidth = maxWidth;
    // 假设图像是正方形或需要保持比例，这里简化处理
    const imgHeight = imgWidth;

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
    // 显示目标图像在主屏幕上
    this.showSketchTarget(config);
    
    // 发送事件通知工具管理器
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
    // 显示候选图像在主屏幕上
    this.showCameraCandidates(config);
    
    // 发送事件通知工具管理器
    this.eventBus.emit('tool:camera:activate', {
      blankId,
      candidates: config.candidates,
      correctIndex: config.correctIndex
    });
  }

  /**
   * 营造尺测量完成
   */
  private onRulerMeasurementComplete(data: any): void {
    if (!this.selectedBlankId) return;

    const blankConfig = this.findBlankConfig(this.selectedBlankId);
    if (!blankConfig || blankConfig.config.tool !== ToolType.RULER) return;

    const rulerConfig = blankConfig.config as RulerBlankConfig;
    const measuredValue = data.value;
    const tolerance = rulerConfig.tolerance || 0;

    // 检查答案是否正确
    const isCorrect = Math.abs(measuredValue - rulerConfig.answer) <= tolerance;

    if (isCorrect) {
      // 显示数值气泡
      this.showValueBubble(measuredValue, rulerConfig.unit);
    } else {
      // 答案错误，提示重试
      this.showErrorFeedback('测量结果不准确，请重试');
    }
  }

  /**
   * 显示数值气泡
   */
  private showValueBubble(value: number, unit: string): void {
    if (!this.valueBubble) return;
    
    // 获取营造尺刻度显示位置
    const rulerCenter = this.getRulerCenterPosition();
    
    // 设置目标填空区域
    const blankElement = this.selectedBlankId 
      ? this.researchPanel?.getBlankElement(this.selectedBlankId)
      : null;
      
    if (blankElement && this.selectedBlankId) {
      const rect = blankElement.getBoundingClientRect();
      this.valueBubble.setTargetRect({
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom
      });
    }
    
    // 显示气泡
    this.valueBubble.show({
      value,
      unit,
      position: {
        x: rulerCenter.x,
        y: rulerCenter.y - 50 // 在营造尺上方
      },
      blankId: this.selectedBlankId || ''
    });
  }

  /**
   * 获取营造尺中心位置
   */
  private getRulerCenterPosition(): { x: number; y: number } {
    // 这里应该从RulerTool获取实际位置
    // 暂时返回屏幕中心
    return {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2
    };
  }

  /**
   * 捏合开始（数值气泡拖动）
   */
  private onPinchStart(data: { hands: any[]; timestamp: number }): void {
    if (!this.valueBubble?.isVisible()) return;

    // 获取第一只手的捏合中心（归一化坐标转屏幕坐标）
    const hand = data.hands[0];
    if (!hand || !hand.pinch || !hand.pinch.isPinched) return;

    const pinchPosition = {
      x: hand.pinch.center.x * window.innerWidth,
      y: hand.pinch.center.y * window.innerHeight
    };
    
    // 委托给 ValueBubble 处理
    this.valueBubble.onPinchStart(pinchPosition);
  }

  /**
   * 捏合移动（数值气泡拖动）
   */
  private onPinchMove(data: { gestures: any[]; timestamp: number }): void {
    if (!this.valueBubble?.isDragging()) return;

    // 获取第一只手的捏合中心（归一化坐标转屏幕坐标）
    const gesture = data.gestures[0];
    if (!gesture || !gesture.pinch || !gesture.pinch.isPinched) return;

    const pinchPosition = {
      x: gesture.pinch.center.x * window.innerWidth,
      y: gesture.pinch.center.y * window.innerHeight
    };
    
    // 委托给 ValueBubble 处理
    this.valueBubble.onPinchMove(pinchPosition);
  }

  /**
   * 捏合结束（数值气泡释放）
   */
  private onPinchEnd(data: { hands: any[]; timestamp: number }): void {
    if (!this.valueBubble?.isDragging()) return;

    // 委托给 ValueBubble 处理（会触发 onSubmit 或 onCancel）
    this.valueBubble.onPinchEnd();
  }

  /**
   * 隐藏数值气泡
   */
  private hideValueBubble(): void {
    this.valueBubble?.hide();
  }
  }

  /**
   * 捏合移动（数值气泡拖动）
   */
  private onPinchMove(data: { gestures: any[]; timestamp: number }): void {
    if (!this.valueBubble.isDragging || !this.valueBubble.element) return;

    // 获取第一只手的捏合中心（归一化坐标转屏幕坐标）
    const gesture = data.gestures[0];
    if (!gesture || !gesture.pinch || !gesture.pinch.isPinched) return;

    const screenX = gesture.pinch.center.x * window.innerWidth;
    const screenY = gesture.pinch.center.y * window.innerHeight;
    
    // 应用偏移量，使气泡跟随手指平滑移动
    const finalX = screenX + this.valueBubble.dragOffset.x;
    const finalY = screenY + this.valueBubble.dragOffset.y;
    
    this.valueBubble.position = { x: finalX, y: finalY };
    this.valueBubble.element.style.left = `${finalX}px`;
    this.valueBubble.element.style.top = `${finalY}px`;
  }

  /**
   * 捏合结束（数值气泡释放）
   */
  private onPinchEnd(data: { hands: any[]; timestamp: number }): void {
    if (!this.valueBubble.isDragging) return;

    this.valueBubble.isDragging = false;
    // 重置拖动偏移量
    this.valueBubble.dragOffset = { x: 0, y: 0 };
    
    if (this.valueBubble.element) {
      this.valueBubble.element.style.cursor = 'default';
    }

    // 检查是否释放到填空区域
    const blankElement = this.researchPanel?.getBlankElement(this.selectedBlankId!);
    if (blankElement) {
      const blankRect = blankElement.getBoundingClientRect();
      const { x, y } = this.valueBubble.position;

      if (
        x >= blankRect.left &&
        x <= blankRect.right &&
        y >= blankRect.top &&
        y <= blankRect.bottom
      ) {
        // 释放到填空区域，提交答案
        this.submitAnswer(this.selectedBlankId!, this.valueBubble.value);
        this.hideValueBubble();
      } else {
        // 未释放到填空区域，气泡弹回
        this.animateBubbleReturn();
      }
    }
  }

  /**
   * 数值气泡弹回动画
   */
  private animateBubbleReturn(): void {
    if (!this.valueBubble.element) return;

    const rulerCenter = this.getRulerCenterPosition();
    const bubble = this.valueBubble.element;
    
    bubble.style.transition = 'all 0.3s cubic-bezier(0.68, -0.55, 0.265, 1.55)';
    bubble.style.left = `${rulerCenter.x}px`;
    bubble.style.top = `${rulerCenter.y - 50}px`;

    setTimeout(() => {
      bubble.style.transition = 'transform 0.1s ease';
    }, 300);
  }

  /**
   * 隐藏数值气泡
   */
  private hideValueBubble(): void {
    if (this.valueBubble.element) {
      this.valueBubble.element.remove();
    }
    
    this.valueBubble = {
      visible: false,
      value: 0,
      unit: '',
      position: { x: 0, y: 0 },
      element: null,
      isDragging: false,
      blankId: null
    };
  }

  /**
   * 提交答案
   */
  private submitAnswer(blankId: string, answer: number | boolean): void {
    this.researchPanel?.updateBlankAnswer(blankId, answer);
    
    // 发送答案提交事件
    this.eventBus.emit('research:answer:submitted', {
      blankId,
      answer
    });
  }

  /**
   * 显示素描目标
   */
  private showSketchTarget(config: SketchBlankConfig): void {
    // 在主屏幕上显示目标图像
    this.eventBus.emit('overlay:show:image', {
      image: config.targetImage,
      keyPoints: config.keyPoints
    });
  }

  /**
   * 显示拍照候选
   */
  private showCameraCandidates(config: CameraBlankConfig): void {
    // 在主屏幕上显示候选图像
    this.eventBus.emit('overlay:show:candidates', {
      candidates: config.candidates
    });
  }

  /**
   * 显示错误反馈
   */
  private showErrorFeedback(message: string): void {
    // 创建临时提示
    const toast = document.createElement('div');
    toast.className = 'error-toast';
    toast.style.cssText = `
      position: fixed;
      top: 20%;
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
   * 查找填空配置
   */
  private findBlankConfig(blankId: string): BlankSegment | null {
    for (const chapter of this.paper.chapters) {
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
   * 获取研究面板
   */
  getResearchPanel(): ResearchPaperPanel | null {
    return this.researchPanel;
  }

  /**
   * 销毁管理器
   */
  destroy(): void {
    // 销毁数值气泡
    this.valueBubble?.destroy();
    this.valueBubble = null;
    
    this.hideTargetImage();
    
    // 清理图像元素
    if (this.targetImageElement && this.targetImageElement.parentNode) {
      this.targetImageElement.parentNode.removeChild(this.targetImageElement);
    }
    this.targetImageElement = null;
    
    this.researchPanel?.destroy();
    this.researchPanel = null;
  }
}