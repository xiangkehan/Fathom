/**
 * ResearchPaperPanel - 研究笔记面板组件（重构版）
 * 
 * 支持段落式内容组织和填空交互
 * 移除了章节标签页，改为连续滚动显示所有章节内容
 */

import type { ResearchPaper, Paragraph, BlankSegment } from '../paper/types.js';
import { SegmentType, BlankState, ToolType } from '../paper/types.js';
import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { Z_LAYER_CONTENT_PAPER_OVERLAY } from '../src/config/index.js';
import type { PaperProgressDetails } from './types.js';

/**
 * 填空选中回调
 */
type OnBlankSelect = (blankId: string, toolType: ToolType, config: any) => void;

/**
 * 研究笔记面板类
 */
export class ResearchPaperPanel {
  private container: HTMLElement | null = null;
  private contentElement: HTMLElement | null = null;
  
  private paper: ResearchPaper;
  private eventBus: Emitter<Events>;
  private onBlankSelect: OnBlankSelect;
  
  // 填空状态映射 (blankId -> BlankState)
  private blankStates: Map<string, BlankState> = new Map();
  
  // 填空答案映射 (blankId -> userAnswer)
  private blankAnswers: Map<string, number | boolean> = new Map();
  
  // 填空DOM元素映射 (blankId -> HTMLElement)
  private blankElements: Map<string, HTMLElement> = new Map();
  
  // 图片DOM元素映射 (图片容器 -> { img, colorImg, grayscaleSrc, colorSrc, relatedBlanks })
  private imageElements: Map<HTMLElement, {
    img: HTMLImageElement;
    colorImg: HTMLImageElement;
    grayscaleSrc?: string;
    colorSrc: string;
    relatedBlanks?: string[];
    isRepaired: boolean;
  }> = new Map();

  /**
   * 构造函数
   */
  constructor(
    paper: ResearchPaper,
    eventBus: Emitter<Events>,
    onBlankSelect: OnBlankSelect
  ) {
    this.paper = paper;
    this.eventBus = eventBus;
    this.onBlankSelect = onBlankSelect;
    
    this.initializeBlankStates();
    this.createElements();
  }

  /**
   * 初始化填空状态
   */
  private initializeBlankStates(): void {
    this.paper.chapters.forEach(chapter => {
      chapter.paragraphs.forEach(paragraph => {
        paragraph.segments.forEach(segment => {
          if (segment.type === SegmentType.BLANK) {
            const blankSegment = segment as BlankSegment;
            this.blankStates.set(blankSegment.id, BlankState.PENDING);
          }
        });
      });
    });
  }

  /**
   * 创建DOM元素
   */
  private createElements(): void {
    // 主容器
    this.container = document.createElement('div');
    this.container.className = 'research-paper-panel';
    this.container.style.cssText = `
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      background: #fafaf9;
      font-family: 'Noto Serif SC', Georgia, serif;
      line-height: 1.8;
      color: #292524;
    `;

    // 内容区域（直接渲染所有章节）
    this.contentElement = document.createElement('div');
    this.contentElement.className = 'research-content';
    this.contentElement.style.cssText = `
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 20px;
      scrollbar-width: thin;
      scrollbar-color: #cbd5e1 transparent;
    `;
    
    // 添加滚动条高亮样式
    const scrollbarStyle = document.createElement('style');
    scrollbarStyle.textContent = `
      .research-content.scrollbar-highlight {
        scrollbar-width: 12px !important;
        scrollbar-color: #fbbf24 transparent !important;
      }
      
      .research-content::-webkit-scrollbar {
        width: 6px;
      }
      
      .research-content.scrollbar-highlight::-webkit-scrollbar {
        width: 12px;
      }
      
      .research-content::-webkit-scrollbar-track {
        background: transparent;
      }
      
      .research-content::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 3px;
      }
      
      .research-content.scrollbar-highlight::-webkit-scrollbar-thumb {
        background: #fbbf24;
        border-radius: 6px;
      }
    `;
    document.head.appendChild(scrollbarStyle);

    // 渲染所有章节内容
    this.renderAllChapters();

    // 组装
    this.container.appendChild(this.contentElement);
  }

  /**
   * 渲染所有章节内容
   */
  private renderAllChapters(): void {
    if (!this.contentElement) return;

    // 清空内容
    this.contentElement.innerHTML = '';
    this.blankElements.clear();

    // 按顺序渲染每个章节
    this.paper.chapters.forEach((chapter, chapterIndex) => {
      // 创建章节容器
      const chapterSection = document.createElement('section');
      chapterSection.className = 'research-chapter';
      chapterSection.dataset.chapterIndex = chapterIndex.toString();
      chapterSection.style.cssText = `
        margin-bottom: 32px;
      `;

      // 章节标题
      const chapterHeader = document.createElement('h2');
      chapterHeader.className = 'chapter-title';
      chapterHeader.textContent = chapter.title;
      chapterHeader.style.cssText = `
        font-size: 20px;
        font-weight: 600;
        color: #1c1917;
        margin: 0 0 16px 0;
        padding-bottom: 8px;
        border-bottom: 2px solid #dc2626;
      `;
      chapterSection.appendChild(chapterHeader);

      // 渲染段落
      chapter.paragraphs.forEach(paragraph => {
        const paragraphElement = this.createParagraph(paragraph);
        chapterSection.appendChild(paragraphElement);
      });

      this.contentElement!.appendChild(chapterSection);
    });
  }

  /**
   * 创建段落元素
   */
  private createParagraph(paragraph: Paragraph): HTMLElement {
    const element = document.createElement('div');
    element.className = 'research-paragraph';
    element.style.cssText = `
      margin-bottom: 20px;
    `;

    // 渲染每个片段
    paragraph.segments.forEach(segment => {
      const segmentElement = this.createSegment(segment);
      if (segmentElement) {
        element.appendChild(segmentElement);
      }
    });

    return element;
  }

  /**
   * 创建片段元素
   */
  private createSegment(segment: any): HTMLElement | null {
    switch (segment.type) {
      case SegmentType.TEXT:
        return this.createTextSegment(segment);
      case SegmentType.BLANK:
        return this.createBlankSegment(segment);
      case SegmentType.IMAGE:
        return this.createImageSegment(segment);
      default:
        return null;
    }
  }

  /**
   * 创建文本片段
   */
  private createTextSegment(segment: any): HTMLElement {
    const element = document.createElement('span');
    element.className = 'text-segment';
    element.style.cssText = `
      font-size: 16px;
      line-height: 1.8;
    `;
    element.textContent = segment.content;
    return element;
  }

  /**
   * 创建填空片段
   */
  private createBlankSegment(segment: BlankSegment): HTMLElement {
    const blankId = segment.id;
    const state = this.blankStates.get(blankId) ?? BlankState.PENDING;
    const isCompleted = state === BlankState.COMPLETED;
    const toolType = segment.config.tool;

    const container = document.createElement('span');
    container.className = 'blank-segment';
    container.dataset.blankId = blankId;
    container.style.cssText = `
      display: inline-block;
      vertical-align: middle;
      margin: 0 4px;
    `;

    if (toolType === ToolType.RULER) {
      // 测量题：下划线样式
      const isCompleted = state === BlankState.COMPLETED;
      const userAnswer = this.blankAnswers.get(blankId) as number | undefined;
      
      container.style.cssText += `
        min-width: ${segment.width}px;
        text-align: center;
        cursor: ${isCompleted ? 'default' : 'pointer'};
        padding: 2px 4px;
        border-radius: 2px;
        transition: all 0.2s ease;
      `;

      if (isCompleted && userAnswer !== undefined) {
        // 已完成：显示实线下划线文字
        container.style.borderBottom = '2px solid #292524';
        container.textContent = `${userAnswer.toFixed(1)}${segment.config.unit}`;
      } else {
        // 未完成：显示虚线下划线
        container.style.borderBottom = '2px dashed #a8a29e';
        container.style.minHeight = '1.2em';
        container.innerHTML = '&nbsp;';
        
        // 添加悬停/选中效果
        this.setupBlankInteractions(container, blankId, state);
      }
    } else if (toolType === ToolType.SKETCH) {
      // 素描题：虚线矩形框
      const width = segment.width;
      const height = segment.height || 100;
      
      container.style.cssText += `
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: ${width}px;
        height: ${height}px;
        border: 2px dashed ${isCompleted ? '#22c55e' : '#a8a29e'};
        border-radius: 8px;
        background: ${isCompleted ? '#f0fdf4' : '#fafaf9'};
        cursor: ${isCompleted ? 'default' : 'pointer'};
        margin: 8px 0;
        transition: all 0.2s ease;
      `;

      if (isCompleted) {
        // 已完成：显示结果图片
        const img = document.createElement('img');
        img.src = (segment.config as any).resultImage;
        img.style.cssText = `
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
          border-radius: 4px;
        `;
        container.appendChild(img);
      } else {
        // 未完成：显示提示文字
        const prompt = document.createElement('span');
        prompt.textContent = segment.config.prompt;
        prompt.style.cssText = `
          font-size: 12px;
          color: #78716c;
          text-align: center;
          padding: 8px;
        `;
        container.appendChild(prompt);
        
        // 添加悬停/选中效果
        this.setupBlankInteractions(container, blankId, state);
      }
    } else {
      // 拍照题：叠层图片样式（复用 ImageSegment 设计）
      const config = segment.config as any;
      
      // 强制使用 grayscaleImage，不再兜底
      const grayscaleSrc = config.grayscaleImage;
      
      // 创建 figure 容器（用于说明文字）
      const figure = document.createElement('figure');
      figure.style.cssText = `
        margin: 8px 0;
        text-align: center;
        position: relative;
        display: inline-block;
        cursor: ${isCompleted ? 'default' : 'pointer'};
        border-radius: 8px;
        border: 2px dashed ${isCompleted ? '#22c55e' : '#a8a29e'};
        padding: 12px;
        transition: background 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
      `;
      
      // 创建图片容器（用于叠层效果）
      const imgContainer = document.createElement('div');
      imgContainer.style.cssText = `
        position: relative;
        display: inline-block;
        max-width: 100%;
      `;
      
      // 创建彩色图片（底层，初始时根据完成状态显示）
      const colorImg = document.createElement('img');
      colorImg.src = config.candidates[config.correctIndex];
      colorImg.style.cssText = `
        max-width: 100%;
        height: auto;
        border-radius: 8px;
        display: block;
        border: none;
        opacity: ${isCompleted ? '1' : '0'};
        transition: opacity 0.8s ease;
      `;

      // 创建黑白图片（顶层）
      const grayscaleImg = document.createElement('img');
      grayscaleImg.src = grayscaleSrc;
      grayscaleImg.style.cssText = `
        max-width: 100%;
        height: auto;
        border-radius: 8px;
        position: absolute;
        top: 0;
        left: 0;
        transition: opacity 0.8s ease;
        display: block;
        opacity: ${isCompleted ? '0' : '1'};
        filter: contrast(0.9);
      `;

      imgContainer.appendChild(colorImg);
      imgContainer.appendChild(grayscaleImg);
      figure.appendChild(imgContainer);

      // 添加说明文字
      if (config.description) {
        const caption = document.createElement('figcaption');
        caption.textContent = config.description;
        caption.style.cssText = `
          margin-top: 8px;
          font-size: 13px;
          color: ${isCompleted ? '#16a34a' : '#78716c'};
          font-style: italic;
        `;
        figure.appendChild(caption);
      }

      // 保存引用到统一的 imageElements（使用空白ID作为key）
      this.imageElements.set(figure, {
        img: grayscaleImg,
        colorImg: colorImg,
        grayscaleSrc: grayscaleSrc,
        colorSrc: config.candidates[config.correctIndex],
        relatedBlanks: [blankId],
        isRepaired: isCompleted
      });
      
      container.appendChild(figure);
      
      // 未完成时添加交互
      if (!isCompleted) {
        this.setupBlankInteractions(container, blankId, state);
      }
    }

    // 保存引用
    this.blankElements.set(blankId, container);

    return container;
  }

  /**
   * 设置填空交互效果
   */
  private setupBlankInteractions(element: HTMLElement, blankId: string, state: BlankState): void {
    // 鼠标悬停
    element.addEventListener('mouseenter', () => {
      if (this.blankStates.get(blankId) === BlankState.COMPLETED) return;
      
      this.setBlankHoverState(blankId, true);
    });

    element.addEventListener('mouseleave', () => {
      if (this.blankStates.get(blankId) === BlankState.COMPLETED) return;
      
      this.setBlankHoverState(blankId, false);
    });

    // 鼠标点击
    element.addEventListener('click', () => {
      if (this.blankStates.get(blankId) === BlankState.COMPLETED) return;
      
      this.selectBlank(blankId);
    });
  }

  /**
   * 设置填空悬停状态
   */
  private setBlankHoverState(blankId: string, isHover: boolean): void {
    const element = this.blankElements.get(blankId);
    if (!element) return;

    const currentState = this.blankStates.get(blankId);
    if (currentState === BlankState.COMPLETED) return;

    // 查找figure元素（拍照题的虚线框容器）
    const figure = element.querySelector('figure') as HTMLElement;
    const targetElement = figure || element;

    if (isHover) {
      // 悬停：黄色荧光笔高亮加深
      targetElement.style.background = 'rgba(254, 240, 138, 0.6)';
      this.blankStates.set(blankId, BlankState.HOVER);
      this.eventBus.emit('research:blank:hover', { blankId });
    } else {
      // 离开：恢复原状
      targetElement.style.background = 'transparent';
      if (currentState === BlankState.HOVER) {
        this.blankStates.set(blankId, BlankState.PENDING);
      }
      this.eventBus.emit('research:blank:hover:end', { blankId });
    }
  }

  /**
   * 选中填空
   */
  private selectBlank(blankId: string): void {
    // 如果该填空已经是选中状态，不再重复触发
    if (this.blankStates.get(blankId) === BlankState.SELECTED) {
      return;
    }
    
    // 重置所有填空的选中状态
    this.blankStates.forEach((state, id) => {
      if (state === BlankState.SELECTED) {
        this.blankStates.set(id, BlankState.PENDING);
        const element = this.blankElements.get(id);
        if (element) {
          // 查找figure元素（拍照题的虚线框容器）
          const figure = element.querySelector('figure') as HTMLElement;
          const targetElement = figure || element;
          
          targetElement.style.background = 'transparent';
          targetElement.style.boxShadow = 'none';
        }
      }
    });

    // 设置当前填空为选中状态
    this.blankStates.set(blankId, BlankState.SELECTED);
    const element = this.blankElements.get(blankId);
    if (element) {
      // 查找figure元素（拍照题的虚线框容器）
      const figure = element.querySelector('figure') as HTMLElement;
      const targetElement = figure || element;
      
      // 红色荧光笔高亮
      targetElement.style.background = 'rgba(254, 202, 202, 0.6)';
      targetElement.style.boxShadow = '0 0 0 2px rgba(220, 38, 38, 0.3)';
    }

    // 获取填空配置并触发回调
    const blankConfig = this.findBlankConfig(blankId);
    if (blankConfig) {
      this.onBlankSelect(blankId, blankConfig.config.tool, blankConfig.config);
      
      // 发送事件
      this.eventBus.emit('research:blank:selected', {
        blankId,
        toolType: blankConfig.config.tool
      } as any);
    }
  }

  /**
   * 查找填空配置
   */
  private findBlankConfig(blankId: string): BlankSegment | null {
    for (const chapter of this.paper.chapters) {
      for (const paragraph of chapter.paragraphs) {
        for (const segment of paragraph.segments) {
          if (segment.type === SegmentType.BLANK && (segment as BlankSegment).id === blankId) {
            return segment as BlankSegment;
          }
        }
      }
    }
    return null;
  }

  /**
   * 创建图片片段
   * 支持黑白->彩色修复机制
   */
  private createImageSegment(segment: any): HTMLElement {
    const container = document.createElement('figure');
    container.className = 'image-segment';
    container.style.cssText = `
      margin: 16px 0;
      text-align: center;
      position: relative;
    `;

    // 预先判断图片状态
    const hasGrayscale = !!segment.grayscaleSrc;
    const allCompleted = hasGrayscale && segment.relatedBlanks
      ? segment.relatedBlanks.every((blankId: string) => this.blankStates.get(blankId) === BlankState.COMPLETED)
      : true;

    // 创建图片容器（用于叠层效果）
    const imgContainer = document.createElement('div');
    imgContainer.style.cssText = `
      position: relative;
      display: inline-block;
      max-width: 100%;
    `;

    // 创建彩色图片（底层，根据完成状态设置初始透明度）
    const colorImg = document.createElement('img');
    colorImg.src = segment.src;
    colorImg.style.cssText = `
      max-width: 100%;
      height: auto;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      display: block;
      opacity: ${(!hasGrayscale || allCompleted) ? '1' : '0'};
      transition: opacity 0.8s ease;
    `;

    // 创建黑白图片（顶层，初始显示）
    const grayscaleImg = document.createElement('img');
    grayscaleImg.src = segment.grayscaleSrc || segment.src;
    grayscaleImg.style.cssText = `
      max-width: 100%;
      height: auto;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      position: absolute;
      top: 0;
      left: 0;
      filter: grayscale(100%) contrast(0.9);
      transition: opacity 0.8s ease, filter 0.8s ease;
      display: block;
    `;

    imgContainer.appendChild(colorImg);
    imgContainer.appendChild(grayscaleImg);
    container.appendChild(imgContainer);

    // 添加修复完成标记（初始隐藏）
    const checkmark = document.createElement('div');
    checkmark.className = 'image-repair-checkmark';
    checkmark.style.cssText = `
      position: absolute;
      top: 8px;
      right: 8px;
      width: 28px;
      height: 28px;
      background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      transform: scale(0);
      transition: all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      box-shadow: 0 2px 8px rgba(34, 197, 94, 0.4);
      z-index: ${Z_LAYER_CONTENT_PAPER_OVERLAY};
    `;
    checkmark.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"></polyline>
      </svg>
    `;
    imgContainer.appendChild(checkmark);

    // 添加说明文字
    if (segment.caption) {
      const caption = document.createElement('figcaption');
      caption.textContent = segment.caption;
      caption.style.cssText = `
        margin-top: 8px;
        font-size: 13px;
        color: #78716c;
        font-style: italic;
      `;
      container.appendChild(caption);
    }

    // 存储图片元素信息
    this.imageElements.set(container, {
      img: grayscaleImg,
      colorImg: colorImg,
      grayscaleSrc: segment.grayscaleSrc,
      colorSrc: segment.src,
      relatedBlanks: segment.relatedBlanks,
      isRepaired: !hasGrayscale || allCompleted
    });

    // 若已修复但未被标记为修复过，直接显示标记
    if (hasGrayscale && allCompleted) {
      this.repairImage(container);
    }

    return container;
  }

  /**
   * 修复图片（黑白变彩色）
   * 支持 ImageSegment 和拍照题两种模式
   */
  private repairImage(container: HTMLElement): void {
    const imageData = this.imageElements.get(container);
    if (!imageData || imageData.isRepaired) return;

    imageData.isRepaired = true;

    // 淡出黑白图，同时淡入彩色图
    imageData.img.style.opacity = '0';
    imageData.img.style.filter = 'grayscale(0%) contrast(1)';
    if (imageData.colorImg) {
      imageData.colorImg.style.opacity = '1';
    }

    // ImageSegment 特有的元素（勾选标记）
    const checkmark = container.querySelector('.image-repair-checkmark') as HTMLElement;
    if (checkmark) {
      setTimeout(() => {
        checkmark.style.opacity = '1';
        checkmark.style.transform = 'scale(1)';
      }, 400);
      
      // 更新说明文字（ImageSegment 模式）
      const caption = container.querySelector('figcaption');
      if (caption) {
        const originalText = caption.textContent || '';
        if (!originalText.includes('（已修复）')) {
          caption.textContent = originalText + '（已修复）';
          caption.style.color = '#16a34a';
        }
      }
    }

    console.log('[ResearchPaperPanel] 图片已修复:', imageData.colorSrc);
  }

  /**
   * 检查图片是否需要修复
   */
  private checkImageRepairs(completedBlankId: string): void {
    this.imageElements.forEach((imageData, container) => {
      if (imageData.isRepaired) return;
      if (!imageData.relatedBlanks || imageData.relatedBlanks.length === 0) return;

      // 检查关联的填空是否全部完成
      const allCompleted = imageData.relatedBlanks.every(blankId => {
        return this.blankStates.get(blankId) === BlankState.COMPLETED;
      });

      if (allCompleted) {
        this.repairImage(container);
      }
    });
  }

  /**
   * 更新填空答案
   */
  updateBlankAnswer(blankId: string, answer: number | boolean): void {
    this.blankAnswers.set(blankId, answer);
    this.blankStates.set(blankId, BlankState.COMPLETED);

    // 获取填空配置
    const blankConfig = this.findBlankConfig(blankId);
    if (!blankConfig) return;

    const toolType = blankConfig.config.tool;
    const element = this.blankElements.get(blankId);
    
    if (!element) return;

    if (toolType === ToolType.CAMERA) {
      // 拍照题：不重新渲染，通过 repairImage 机制触发黑白→彩色动画
      // 查找关联的图片元素
      this.imageElements.forEach((imageData, container) => {
        if (imageData.relatedBlanks?.includes(blankId) && !imageData.isRepaired) {
          this.repairImage(container);
          
          // 更新说明文字颜色
          const caption = container.querySelector('figcaption');
          if (caption) {
            caption.style.color = '#16a34a';
          }
        }
      });
      
      // 更新容器状态（移除交互）
      element.style.cursor = 'default';
      
      // 清除荧光效果并更新为完成状态样式
      const figure = element.querySelector('figure') as HTMLElement;
      if (figure) {
        figure.style.background = 'transparent';
        figure.style.boxShadow = 'none';
        figure.style.borderColor = '#22c55e';
        figure.style.borderStyle = 'solid';
      }
    } else {
      // 其他题型：重新渲染
      const newElement = this.createBlankSegment(blankConfig);
      if (newElement && element.parentNode) {
        element.parentNode.replaceChild(newElement, element);
        this.blankElements.set(blankId, newElement);
      }
    }

    // 检查是否需要自动跳转到下一题(自动跳转会让用户没有机会查看答案和修复效果，暂时取消自动跳转功能)
    //this.checkAutoAdvance(blankId);

    // 检查是否有其他图片需要修复
    this.checkImageRepairs(blankId);
  }

  /**
   * 检查是否自动跳转到下一题
   */
  private checkAutoAdvance(completedBlankId: string): void {
    // 找到下一个未完成的填空
    const allBlankIds: string[] = [];
    this.paper.chapters.forEach(chapter => {
      chapter.paragraphs.forEach(paragraph => {
        paragraph.segments.forEach(segment => {
          if (segment.type === SegmentType.BLANK) {
            allBlankIds.push((segment as BlankSegment).id);
          }
        });
      });
    });

    const currentIndex = allBlankIds.indexOf(completedBlankId);
    if (currentIndex >= 0 && currentIndex < allBlankIds.length - 1) {
      const nextBlankId = allBlankIds[currentIndex + 1];
      const nextState = this.blankStates.get(nextBlankId);
      
      if (nextState === BlankState.PENDING || nextState === BlankState.HOVER) {
        // 短暂延迟后自动选中下一题
        setTimeout(() => {
          this.selectBlank(nextBlankId);
        }, 500);
      }
    } else if (currentIndex === allBlankIds.length - 1) {
      // 所有题目完成
      this.eventBus.emit('research:all:completed', {
        paperId: this.paper.id
      } as any);
    }
  }

  /**
   * 获取面板元素
   */
  getElement(): HTMLElement {
    return this.container!;
  }

  /**
   * 获取填空状态
   */
  getBlankState(blankId: string): BlankState | undefined {
    return this.blankStates.get(blankId);
  }

  /**
   * 获取填空元素
   */
  getBlankElement(blankId: string): HTMLElement | null {
    return this.blankElements.get(blankId) || null;
  }

  /**
   * 获取所有填空状态
   */
  getAllBlankStates(): Map<string, BlankState> {
    return new Map(this.blankStates);
  }

  /**
   * 获取填空答案
   */
  getBlankAnswer(blankId: string): number | boolean | undefined {
    return this.blankAnswers.get(blankId);
  }

  /**
   * 获取研究文献数据
   */
  getPaper(): ResearchPaper {
    return this.paper;
  }

  /**
   * 获取已完成填空数量
   */
  getCompletedCount(): number {
    let count = 0;
    this.blankStates.forEach(state => {
      if (state === BlankState.COMPLETED) count++;
    });
    return count;
  }

  /**
   * 获取总填空数量
   */
  getTotalBlankCount(): number {
    return this.blankStates.size;
  }

  /**
   * 计算完成进度（0-100）
   */
  getProgress(): number {
    const total = this.getTotalBlankCount();
    if (total === 0) return 100;
    return Math.round((this.getCompletedCount() / total) * 100);
  }

  /**
   * 获取详细进度数据（用于保存和恢复）
   */
  getProgressDetails(): PaperProgressDetails {
    const blankStates: Record<string, BlankState> = {};
    this.blankStates.forEach((state, id) => {
      blankStates[id] = state;
    });

    const blankAnswers: Record<string, number | boolean> = {};
    this.blankAnswers.forEach((answer, id) => {
      blankAnswers[id] = answer;
    });

    return {
      blankStates,
      blankAnswers,
      scrollTop: this.contentElement?.scrollTop ?? 0
    };
  }

  /**
   * 恢复详细进度数据
   */
  restoreProgress(details: PaperProgressDetails): void {
    // 恢复各填空状态与答案
    Object.entries(details.blankAnswers).forEach(([blankId, answer]) => {
      // 跳过已经完成的（避免重复渲染）
      if (this.blankStates.get(blankId) === BlankState.COMPLETED) return;
      this.updateBlankAnswer(blankId, answer);
    });

    // 恢复滚动位置
    if (this.contentElement && details.scrollTop > 0) {
      this.contentElement.scrollTop = details.scrollTop;
    }

    console.log('[ResearchPaperPanel] 进度已恢复:', details);
  }

  // 双指滚动状态
  private isTwoFingerScrolling: boolean = false;
  private lastScrollY: number = 0;
  private scrollVelocity: number = 0;
  private inertiaAnimationId: number | null = null;
  private readonly SCROLL_ACCELERATION = 3; // 加速比例 1:3
  private readonly INERTIA_DECAY = 0.9; // 惯性衰减系数
  private readonly MIN_VELOCITY = 1; // 最小速度阈值

  // 捏合手势状态（用于题目交互）
  private pinchHoverBlankId: string | null = null;  // 当前捏合悬停的填空
  private readonly PINCH_HOTZONE_PADDING = 30; // 悬停热区扩展像素

  /**
   * 开始双指滚动
   * @param centerY 双指中心点Y坐标（屏幕坐标）
   */
  startTwoFingerScroll(centerY: number): void {
    if (!this.contentElement) return;
    
    this.isTwoFingerScrolling = true;
    this.lastScrollY = centerY;
    this.scrollVelocity = 0;
    
    // 停止惯性滚动
    if (this.inertiaAnimationId !== null) {
      cancelAnimationFrame(this.inertiaAnimationId);
      this.inertiaAnimationId = null;
    }
    
    // 高亮滚动条
    this.highlightScrollbar(true);
    
    console.log('[ResearchPaperPanel] 开始双指滚动');
  }

  /**
   * 更新双指滚动
   * @param centerY 双指中心点Y坐标（屏幕坐标）
   */
  updateTwoFingerScroll(centerY: number): void {
    if (!this.contentElement || !this.isTwoFingerScrolling) return;
    
    // 计算手指移动距离
    const deltaY = centerY - this.lastScrollY;
    
    // 应用加速比例（反向移动：手指向下，内容上移）
    const scrollDelta = -deltaY * this.SCROLL_ACCELERATION;
    
    // 更新滚动位置
    this.contentElement.scrollTop += scrollDelta;
    
    // 记录速度用于惯性计算
    this.scrollVelocity = scrollDelta;
    
    // 更新上次位置
    this.lastScrollY = centerY;
  }

  /**
   * 结束双指滚动，触发惯性滑行
   * @param finalVelocity 最终速度（可选，如果不传则使用最后记录的速度）
   */
  endTwoFingerScroll(finalVelocity?: number): void {
    if (!this.contentElement || !this.isTwoFingerScrolling) return;
    
    this.isTwoFingerScrolling = false;
    
    // 使用传入的速度或最后记录的速度
    if (finalVelocity !== undefined) {
      this.scrollVelocity = finalVelocity;
    }
    
    // 触发惯性滚动
    if (Math.abs(this.scrollVelocity) > this.MIN_VELOCITY) {
      this.startInertiaScroll();
    } else {
      // 速度太小，直接恢复滚动条
      this.highlightScrollbar(false);
    }
    
    console.log('[ResearchPaperPanel] 结束双指滚动，速度:', this.scrollVelocity);
  }

  /**
   * 开始惯性滚动
   */
  private startInertiaScroll(): void {
    const animate = () => {
      if (!this.contentElement) return;
      
      // 应用速度衰减
      this.scrollVelocity *= this.INERTIA_DECAY;
      
      // 检查是否停止
      if (Math.abs(this.scrollVelocity) < this.MIN_VELOCITY) {
        this.scrollVelocity = 0;
        this.inertiaAnimationId = null;
        this.highlightScrollbar(false);
        return;
      }
      
      // 更新滚动位置
      this.contentElement.scrollTop += this.scrollVelocity;
      
      // 继续动画
      this.inertiaAnimationId = requestAnimationFrame(animate);
    };
    
    this.inertiaAnimationId = requestAnimationFrame(animate);
  }

  /**
   * 检测捏合位置是否命中填空（用于悬停）
   * 热区扩大30px，多题目时选距离最近的
   * @param position 屏幕坐标
   * @returns 命中的blankId或null
   */
  checkPinchHit(position: { x: number; y: number }): string | null {
    let closestBlankId: string | null = null;
    let minDistance = Infinity;

    for (const [blankId, element] of this.blankElements) {
      // 跳过已完成的填空
      if (this.blankStates.get(blankId) === BlankState.COMPLETED) continue;

      const rect = element.getBoundingClientRect();
      
      // 扩展热区（上下左右各扩展30px）
      const expandedRect = {
        left: rect.left - this.PINCH_HOTZONE_PADDING,
        right: rect.right + this.PINCH_HOTZONE_PADDING,
        top: rect.top - this.PINCH_HOTZONE_PADDING,
        bottom: rect.bottom + this.PINCH_HOTZONE_PADDING
      };

      // 检查捏合位置是否在扩展热区内
      if (position.x >= expandedRect.left && 
          position.x <= expandedRect.right &&
          position.y >= expandedRect.top && 
          position.y <= expandedRect.bottom) {
        
        // 计算到元素中心的距离
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const distance = Math.sqrt(
          Math.pow(position.x - centerX, 2) + 
          Math.pow(position.y - centerY, 2)
        );

        // 选择距离最近的
        if (distance < minDistance) {
          minDistance = distance;
          closestBlankId = blankId;
        }
      }
    }

    return closestBlankId;
  }

  /**
   * 设置捏合悬停状态
   * @param blankId 悬停的填空ID，null表示清除悬停
   */
  setPinchHoverState(blankId: string | null): void {
    // 如果悬停状态没有变化，直接返回
    if (this.pinchHoverBlankId === blankId) return;

    // 清除之前的悬停高亮
    if (this.pinchHoverBlankId) {
      const prevElement = this.blankElements.get(this.pinchHoverBlankId);
      if (prevElement) {
        const figure = prevElement.querySelector('figure') as HTMLElement;
        const targetElement = figure || prevElement;
        targetElement.style.background = 'transparent';

        // 如果之前是悬停状态，恢复为待处理状态
        if (this.blankStates.get(this.pinchHoverBlankId) === BlankState.HOVER) {
          this.blankStates.set(this.pinchHoverBlankId, BlankState.PENDING);
        }
      }
      this.eventBus.emit('research:blank:hover:end', { blankId: this.pinchHoverBlankId });
    }

    // 设置新的悬停
    this.pinchHoverBlankId = blankId;

    if (blankId) {
      const element = this.blankElements.get(blankId);
      if (element) {
        const figure = element.querySelector('figure') as HTMLElement;
        const targetElement = figure || element;

        // 黄色荧光笔高亮（与鼠标悬停一致）
        targetElement.style.background = 'rgba(254, 240, 138, 0.6)';
        this.blankStates.set(blankId, BlankState.HOVER);
        this.eventBus.emit('research:blank:hover', { blankId });

        console.log(`[ResearchPaperPanel] 捏合悬停: ${blankId}`);
      }
    }
  }

  /**
   * 获取当前捏合悬停的填空ID
   */
  getPinchHoverBlankId(): string | null {
    return this.pinchHoverBlankId;
  }

  /**
   * 通过捏合触发填空选择
   * 方案B：优先使用当前悬停的填空，否则检测捏合位置
   * @param position 可选的捏合位置（用于备选检测）
   */
  selectBlankByPinch(position?: { x: number; y: number }): void {
    // 优先使用当前悬停的填空
    if (this.pinchHoverBlankId) {
      console.log(`[ResearchPaperPanel] 捏合选中悬停题目: ${this.pinchHoverBlankId}`);
      this.selectBlank(this.pinchHoverBlankId);
      return;
    }

    // 备选：如果没有悬停，检测位置
    if (position) {
      const hitId = this.checkPinchHit(position);
      if (hitId) {
        console.log(`[ResearchPaperPanel] 捏合选中检测题目: ${hitId}`);
        this.selectBlank(hitId);
      } else {
        console.log('[ResearchPaperPanel] 捏合未命中任何题目');
      }
    }
  }

  /**
   * 高亮/恢复滚动条
   * @param active 是否高亮
   */
  highlightScrollbar(active: boolean): void {
    if (!this.contentElement) return;
    
    if (active) {
      // 高亮：加粗滚动条
      this.contentElement.classList.add('scrollbar-highlight');
    } else {
      // 恢复：移除高亮类（CSS过渡实现淡出）
      this.contentElement.classList.remove('scrollbar-highlight');
    }
  }

  /**
   * 销毁面板
   */
  destroy(): void {
    // 清理惯性滚动
    if (this.inertiaAnimationId !== null) {
      cancelAnimationFrame(this.inertiaAnimationId);
      this.inertiaAnimationId = null;
    }
    
    // 清理捏合悬停状态
    this.pinchHoverBlankId = null;
    
    this.blankElements.clear();
    this.blankStates.clear();
    this.blankAnswers.clear();
    this.imageElements.clear();

    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    
    this.container = null;
    this.contentElement = null;
  }
}

export default ResearchPaperPanel;
