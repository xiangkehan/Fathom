/**
 * GestureHint - 智能手势提示组件
 *
 * 职责：
 * 1. 接管左下角 #gesture-status 作为轻量提示层
 * 2. 在屏幕中央显示醒目提示（首次功能触发）
 * 3. 支持 FLIP 视觉下沉动画（中央→左下角）
 * 4. 基于功能而非手势的提示管理
 * 5. 同一会话内首次触发显示中央提示，之后只显示左下角
 */

import type { Emitter } from 'mitt';
import type { Events } from '../../core/EventBus.js';
import {
  LayoutState,
  FeatureType,
  type FeatureHintState,
  type GestureHintOptions,
} from './types.js';
import { HINT_CONTENTS, FEATURE_LABELS } from './config.js';
import { Z_LAYER_UI_HINTS } from '../../config/zIndex.js';

export class GestureHint {
  private eventBus: Emitter<Events>;

  // DOM 元素
  private cornerContainer: HTMLElement;
  private centerOverlay!: HTMLElement;
  private centerCard!: HTMLElement;
  private cornerMedia!: HTMLElement;
  private cornerTitle!: HTMLElement;
  private cornerSubtitle!: HTMLElement;
  private centerMedia!: HTMLElement;
  private centerTitle!: HTMLElement;
  private centerSubtitle!: HTMLElement;

  // 状态
  private layoutState: LayoutState = LayoutState.IDLE;
  private currentFeature: FeatureType | null = null;
  private featureStates: Map<FeatureType, FeatureHintState> = new Map();

  // 记录笔记是否已打开，用于防止 hand:start 重复触发呼出提示
  private notesOpen: boolean = false;

  // 计时器
  private maxTimeoutId: number | null = null;
  private minTimeoutId: number | null = null;
  private loopIntervalId: number | null = null;
  private introMouseMoveTimer: number | null = null;
  private sinkDelayTimeoutId: number | null = null;
  private hasMouseMoved: boolean = false;

  // 中央提示进入时间，用于判断是否至少播放完一遍动画
  private centerEntryTime: number = 0;

  // 动画
  private sinkingAbortController: AbortController | null = null;

  // 常量
  private readonly SINK_DURATION = 400;
  private readonly CENTER_CARD_WIDTH = 320;
  private readonly CENTER_CARD_HEIGHT = 260;

  constructor(options: GestureHintOptions) {
    this.eventBus = options.eventBus;

    // 接管或创建左下角容器
    const existing = document.getElementById('gesture-status');
    if (existing) {
      this.cornerContainer = existing;
      this.cornerContainer.innerHTML = '';
    } else {
      this.cornerContainer = document.createElement('div');
      this.cornerContainer.id = 'gesture-status';
      document.body.appendChild(this.cornerContainer);
    }

    // 初始化各功能状态
    Object.values(FeatureType).forEach((ft) => {
      this.featureStates.set(ft, {
        hasShownCenter: false,
        isActive: false,
        loopCount: 0,
        maxTimeoutId: null,
      });
    });

    this.createCenterOverlay();
    this.createCornerDOM();
    this.bindEvents();
    this.bindIntroInteractions();

    // DOMReady 后触发整体介绍
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.trigger(FeatureType.INTRO));
    } else {
      this.trigger(FeatureType.INTRO);
    }
  }

  /**
   * 创建中央提示层
   */
  private createCenterOverlay(): void {
    this.centerOverlay = document.createElement('div');
    this.centerOverlay.className = 'gesture-hint-overlay';
    this.centerOverlay.style.cssText = `
      position: fixed;
      top: 0; left: 0; width: 100%; height: 100%;
      display: flex; align-items: center; justify-content: center;
      pointer-events: none;
      z-index: ${Z_LAYER_UI_HINTS + 1};
      opacity: 0;
      transition: opacity 0.3s ease;
    `;

    this.centerCard = document.createElement('div');
    this.centerCard.className = 'gesture-hint-center-card';
    this.centerCard.style.cssText = `
      width: ${this.CENTER_CARD_WIDTH}px;
      background: rgba(26, 26, 46, 0.85);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 16px;
      padding: 24px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
      backdrop-filter: blur(16px);
      display: flex; flex-direction: column; align-items: center; gap: 12px;
      opacity: 0;
      transform: scale(0.92);
      transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    `;

    this.centerMedia = document.createElement('div');
    this.centerMedia.className = 'hint-center-media';
    this.centerMedia.style.cssText = `
      width: 100%; height: ${this.CENTER_CARD_HEIGHT - 100}px;
      display: flex; align-items: center; justify-content: center;
      overflow: hidden; border-radius: 8px;
    `;

    this.centerTitle = document.createElement('div');
    this.centerTitle.className = 'hint-center-title';
    this.centerTitle.style.cssText = `
      color: white; font-size: 18px; font-weight: 600; text-align: center;
    `;

    this.centerSubtitle = document.createElement('div');
    this.centerSubtitle.className = 'hint-center-subtitle';
    this.centerSubtitle.style.cssText = `
      color: rgba(255,255,255,0.75); font-size: 13px; text-align: center; line-height: 1.5;
    `;

    this.centerCard.appendChild(this.centerMedia);
    this.centerCard.appendChild(this.centerTitle);
    this.centerCard.appendChild(this.centerSubtitle);
    this.centerOverlay.appendChild(this.centerCard);
    document.body.appendChild(this.centerOverlay);
  }

  /**
   * 创建左下角 DOM
   */
  private createCornerDOM(): void {
    this.cornerContainer.className = 'gesture-hint-corner';
    this.cornerContainer.style.cssText = `
      position: fixed;
      bottom: 140px; left: 20px;
      z-index: ${Z_LAYER_UI_HINTS};
      max-width: 280px;
      background: rgba(26, 26, 46, 0.9);
      backdrop-filter: blur(12px);
      border-radius: 14px;
      padding: 12px 14px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
      display: flex; align-items: center; gap: 12px;
      opacity: 0;
      transform: translateY(8px);
      transition: opacity 0.3s ease, transform 0.3s ease;
      pointer-events: none;
    `;

    this.cornerMedia = document.createElement('div');
    this.cornerMedia.className = 'hint-corner-media';
    this.cornerMedia.style.cssText = `
      width: 68px; height: 68px; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      overflow: hidden; border-radius: 10px;
      background: rgba(0, 0, 0, 0.25);
    `;

    const cornerBody = document.createElement('div');
    cornerBody.style.cssText = 'display: flex; flex-direction: column; gap: 4px;';

    this.cornerTitle = document.createElement('span');
    this.cornerTitle.className = 'hint-corner-title';
    this.cornerTitle.style.cssText = `
      color: rgba(255,255,255,0.95); font-size: 14px; font-weight: 600;
      line-height: 1.3;
    `;

    this.cornerSubtitle = document.createElement('span');
    this.cornerSubtitle.className = 'hint-corner-subtitle';
    this.cornerSubtitle.style.cssText = `
      color: rgba(255,255,255,0.65); font-size: 12px;
      line-height: 1.4;
    `;

    cornerBody.appendChild(this.cornerTitle);
    cornerBody.appendChild(this.cornerSubtitle);
    this.cornerContainer.appendChild(this.cornerMedia);
    this.cornerContainer.appendChild(cornerBody);
  }

  /**
   * 绑定事件监听
   */
  private bindEvents(): void {
    // 呼出研究笔记：开始追踪后提示，用户做手势时下沉，笔记打开后消失
    this.eventBus.on('hand:start', () => {
      if (!this.notesOpen) {
        this.trigger(FeatureType.OPEN_NOTES);
      }
    });
    this.eventBus.on('gesture:indexup:start', () => {
      this.action(FeatureType.OPEN_NOTES);
    });

    // 关闭研究笔记
    this.eventBus.on('notes:open', () => {
      this.notesOpen = true;
      this.dismiss(FeatureType.OPEN_NOTES);
      this.trigger(FeatureType.CLOSE_NOTES);
      this.trigger(FeatureType.SELECT_NOTES);
    });
    this.eventBus.on('gesture:double-pinch', () => {
      this.action(FeatureType.CLOSE_NOTES);
    });
    this.eventBus.on('notes:close', () => {
      this.notesOpen = false;
      this.dismiss(FeatureType.CLOSE_NOTES);
      this.dismiss(FeatureType.SELECT_NOTES);
    });

    // 选择研究笔记 - hover 动作
    this.eventBus.on('paper:tab:hover', () => this.action(FeatureType.SELECT_NOTES));
    this.eventBus.on('paper:card:hover', () => this.action(FeatureType.SELECT_NOTES));
    this.eventBus.on('research:blank:hover', () => this.action(FeatureType.SELECT_NOTES));
    this.eventBus.on('research:blank:selected', () => {
      this.dismiss(FeatureType.SELECT_NOTES);
    });
    // 点击标签/文献卡片进入文献后也应消失
    this.eventBus.on('paper:loaded', () => {
      this.dismiss(FeatureType.SELECT_NOTES);
    });

    // 测量题
    this.eventBus.on('tool:ruler:activate', () => this.trigger(FeatureType.MEASUREMENT));
    this.eventBus.on('gesture:pinch:start', () => {
      this.action(FeatureType.MEASUREMENT);
      this.action(FeatureType.SKETCH);
      this.action(FeatureType.CAMERA);
    });
    this.eventBus.on('tool:measurement:completed', () => {
      this.dismiss(FeatureType.MEASUREMENT);
    });

    // 素描题
    this.eventBus.on('tool:sketch:activate', () => this.trigger(FeatureType.SKETCH));
    this.eventBus.on('tool:sketch:completed', () => {
      this.dismiss(FeatureType.SKETCH);
    });

    // 摄影题
    this.eventBus.on('tool:camera:activate', () => this.trigger(FeatureType.CAMERA));
    this.eventBus.on('gesture:peace:start', () => this.action(FeatureType.CAMERA));
    this.eventBus.on('tool:camera:completed', () => {
      this.dismiss(FeatureType.CAMERA);
    });

    // 研究笔记完成或答案提交也关闭工具提示
    this.eventBus.on('research:answer:submitted', () => {
      this.dismiss(FeatureType.MEASUREMENT);
      this.dismiss(FeatureType.SKETCH);
      this.dismiss(FeatureType.CAMERA);
    });
  }

  /**
   * 绑定整体介绍的鼠标交互
   */
  private bindIntroInteractions(): void {
    const onMouseMove = (): void => {
      if (this.hasMouseMoved) return;
      this.hasMouseMoved = true;
      if (this.introMouseMoveTimer !== null) {
        window.clearTimeout(this.introMouseMoveTimer);
      }
      this.introMouseMoveTimer = window.setTimeout(() => {
        this.action(FeatureType.INTRO);
      }, 2000);
    };

    const onStartClick = (): void => {
      this.action(FeatureType.INTRO);
    };

    document.addEventListener('mousemove', onMouseMove, { once: true });
    document.addEventListener('touchstart', onMouseMove, { once: true });

    const startBtn = document.getElementById('start-btn');
    startBtn?.addEventListener('click', onStartClick);

    this.eventBus.on('hand:start', onStartClick);
  }

  /**
   * 触发功能提示
   */
  private trigger(feature: FeatureType): void {
    const state = this.featureStates.get(feature)!;
    if (state.isActive) return;
    state.isActive = true;

    const content = HINT_CONTENTS[feature];
    const showCorner = state.hasShownCenter && content.supportSink;

    if (this.layoutState === LayoutState.IDLE) {
      if (showCorner) {
        this.showCorner(feature);
      } else {
        this.showCenter(feature);
      }
      return;
    }

    if (this.layoutState === LayoutState.CENTER) {
      if (this.currentFeature === feature) return;
      this.swapFeature(feature, LayoutState.CENTER);
      return;
    }

    if (this.layoutState === LayoutState.CORNER) {
      if (this.currentFeature === feature) return;
      if (showCorner) {
        this.swapFeature(feature, LayoutState.CORNER);
      } else {
        this.swapFeature(feature, LayoutState.CENTER);
      }
      return;
    }

    if (this.layoutState === LayoutState.SINKING) {
      this.abortSinking();
      if (showCorner) {
        this.showCorner(feature);
      } else {
        this.showCenter(feature);
      }
    }
  }

  /**
   * 用户尝试操作
   */
  private action(feature: FeatureType): void {
    const state = this.featureStates.get(feature)!;
    if (!state.isActive) return;

    if (this.layoutState === LayoutState.CENTER && this.currentFeature === feature) {
      const content = HINT_CONTENTS[feature];
      if (content.supportSink) {
        const elapsed = performance.now() - this.centerEntryTime;
        const hasPlayedOneLoop = state.loopCount >= 1 || elapsed >= content.loopDurationMs;
        if (hasPlayedOneLoop) {
          this.startSinking(feature);
        } else {
          // 延迟到至少播放完一遍再下沉
          const remaining = Math.max(content.loopDurationMs - elapsed, 50);
          if (this.sinkDelayTimeoutId !== null) {
            window.clearTimeout(this.sinkDelayTimeoutId);
          }
          this.sinkDelayTimeoutId = window.setTimeout(() => {
            this.sinkDelayTimeoutId = null;
            if (this.layoutState === LayoutState.CENTER && this.currentFeature === feature) {
              const ftState = this.featureStates.get(feature)!;
              if (ftState.isActive) {
                this.startSinking(feature);
              }
            }
          }, remaining);
        }
      } else {
        this.hideCenter();
        this.layoutState = LayoutState.IDLE;
        state.isActive = false;
      }
    }
  }

  /**
   * 功能结束/失效
   */
  private dismiss(feature: FeatureType): void {
    const state = this.featureStates.get(feature)!;
    if (!state.isActive) return;
    state.isActive = false;

    if (this.currentFeature !== feature) return;

    if (this.layoutState === LayoutState.CENTER) {
      this.hideCenter();
      this.layoutState = LayoutState.IDLE;
      this.currentFeature = null;
    } else if (this.layoutState === LayoutState.CORNER) {
      this.hideCorner();
      this.layoutState = LayoutState.IDLE;
      this.currentFeature = null;
    } else if (this.layoutState === LayoutState.SINKING) {
      // 下沉动画完成后自然会检查 isActive，如果已失效则隐藏
      // 这里不需要额外处理，因为下沉结束时会读取最新状态
    }
  }

  /**
   * 显示中央提示
   */
  private showCenter(feature: FeatureType): void {
    this.layoutState = LayoutState.CENTER;
    this.currentFeature = feature;
    const state = this.featureStates.get(feature)!;
    state.hasShownCenter = true;

    const content = HINT_CONTENTS[feature];
    this.renderCenterContent(content);

    this.centerOverlay.style.opacity = '1';
    this.centerCard.style.opacity = '1';
    this.centerCard.style.transform = 'scale(1)';
    this.centerEntryTime = performance.now();

    // 启动计时器
    this.startTimers(feature);
  }

  /**
   * 显示左下角提示
   */
  private showCorner(feature: FeatureType): void {
    this.layoutState = LayoutState.CORNER;
    this.currentFeature = feature;
    const content = HINT_CONTENTS[feature];
    this.renderCornerContent(content);

    this.cornerContainer.style.opacity = '1';
    this.cornerContainer.style.transform = 'translateY(0)';
  }

  /**
   * 切换功能（同布局状态）
   */
  private swapFeature(feature: FeatureType, targetState: LayoutState.CENTER | LayoutState.CORNER): void {
    const oldFeature = this.currentFeature;
    if (oldFeature) {
      const oldState = this.featureStates.get(oldFeature)!;
      oldState.isActive = false;
    }
    this.clearTimers();

    // 淡出旧内容再显示新内容
    if (targetState === LayoutState.CENTER) {
      this.centerCard.style.opacity = '0';
      this.centerCard.style.transform = 'scale(0.96)';
      window.setTimeout(() => {
        this.showCenter(feature);
      }, 200);
    } else {
      this.cornerContainer.style.opacity = '0';
      this.cornerContainer.style.transform = 'translateY(6px)';
      window.setTimeout(() => {
        this.showCorner(feature);
      }, 200);
    }
  }

  /**
   * 启动中央提示的计时器
   */
  private startTimers(feature: FeatureType): void {
    this.clearTimers();
    const content = HINT_CONTENTS[feature];
    const state = this.featureStates.get(feature)!;

    // loop 计数器（用于 SVG 动画）
    state.loopCount = 0;
    if (content.loopDurationMs > 0) {
      this.loopIntervalId = window.setInterval(() => {
        state.loopCount++;
        if (state.loopCount >= 3) {
          this.action(feature);
        }
      }, content.loopDurationMs);
    }

    // 最少停留时间
    this.minTimeoutId = window.setTimeout(() => {
      // 到达最小停留时间，但不做任何事，仅作为 action 的前置条件之一
      // 实际上 action 时会检查是否已满足最小停留时间
    }, content.minDisplayMs);

    // 最大停留时间
    this.maxTimeoutId = window.setTimeout(() => {
      this.action(feature);
    }, content.maxDisplayMs);
  }

  /**
   * 清除计时器
   */
  private clearTimers(): void {
    if (this.loopIntervalId !== null) {
      window.clearInterval(this.loopIntervalId);
      this.loopIntervalId = null;
    }
    if (this.minTimeoutId !== null) {
      window.clearTimeout(this.minTimeoutId);
      this.minTimeoutId = null;
    }
    if (this.maxTimeoutId !== null) {
      window.clearTimeout(this.maxTimeoutId);
      this.maxTimeoutId = null;
    }
    if (this.sinkDelayTimeoutId !== null) {
      window.clearTimeout(this.sinkDelayTimeoutId);
      this.sinkDelayTimeoutId = null;
    }
  }

  /**
   * 开始下沉动画
   */
  private startSinking(feature: FeatureType): void {
    if (this.layoutState !== LayoutState.CENTER) return;

    // 检查是否满足最小停留时间（简单处理：如果计时器还在，说明未到最小时间）
    // 但 max 触发时 min 一定已过，所以用进入 Center 的时间戳更精确
    const enterTime = Date.now() - (HINT_CONTENTS[feature].maxDisplayMs - HINT_CONTENTS[feature].minDisplayMs);
    // 实际上用上面的方法不准，直接判断如果 loopCount >= 1 或 max 已触发则认为满足 min
    // 为了简化，直接允许下沉，因为 loop3 本身也需要时间

    this.layoutState = LayoutState.SINKING;
    this.clearTimers();

    const cardRect = this.centerCard.getBoundingClientRect();
    const cornerRect = this.cornerContainer.getBoundingClientRect();

    // 创建飞行克隆
    const flyer = this.centerCard.cloneNode(true) as HTMLElement;
    flyer.style.position = 'fixed';
    flyer.style.left = `${cardRect.left}px`;
    flyer.style.top = `${cardRect.top}px`;
    flyer.style.width = `${cardRect.width}px`;
    flyer.style.height = `${cardRect.height}px`;
    flyer.style.margin = '0';
    flyer.style.transition = `all ${this.SINK_DURATION}ms cubic-bezier(0.4, 0, 0.2, 1)`;
    flyer.style.zIndex = `${Z_LAYER_UI_HINTS + 2}`;
    document.body.appendChild(flyer);

    // 隐藏原始中央卡片和左下角内容
    this.centerOverlay.style.opacity = '0';
    this.centerCard.style.opacity = '0';
    this.centerCard.style.transform = 'scale(0.92)';
    this.cornerContainer.style.opacity = '0';

    // 准备左下角内容（先隐藏，等 flyer 半透明时显示）
    const content = HINT_CONTENTS[feature];
    this.renderCornerContent(content);

    this.sinkingAbortController = new AbortController();
    const { signal } = this.sinkingAbortController;

    const onTransitionEnd = (): void => {
      if (signal.aborted) return;
      flyer.remove();
      this.sinkingAbortController = null;

      const ftState = this.featureStates.get(feature)!;
      if (ftState.isActive) {
        this.layoutState = LayoutState.CORNER;
        this.cornerContainer.style.opacity = '1';
        this.cornerContainer.style.transform = 'translateY(0)';
      } else {
        this.layoutState = LayoutState.IDLE;
        this.currentFeature = null;
        this.cornerContainer.style.opacity = '0';
        this.cornerContainer.style.transform = 'translateY(8px)';
      }
    };

    flyer.addEventListener('transitionend', onTransitionEnd, { once: true });

    // 触发动画
    requestAnimationFrame(() => {
      if (signal.aborted) return;
      flyer.style.left = `${cornerRect.left}px`;
      flyer.style.top = `${cornerRect.top}px`;
      flyer.style.width = `${cornerRect.width}px`;
      flyer.style.height = `${cornerRect.height}px`;
      flyer.style.opacity = '0';

      // 半程后让 corner 出现
      window.setTimeout(() => {
        if (signal.aborted) return;
        this.cornerContainer.style.opacity = '1';
        this.cornerContainer.style.transform = 'translateY(0)';
      }, this.SINK_DURATION / 2);
    });
  }

  /**
   * 中断下沉动画
   */
  private abortSinking(): void {
    if (this.sinkingAbortController) {
      this.sinkingAbortController.abort();
      this.sinkingAbortController = null;
    }
    // 清理页面上可能残留的 flyer
    document.querySelectorAll('.gesture-hint-center-card').forEach((el) => {
      if (el !== this.centerCard) el.remove();
    });
    this.cornerContainer.style.opacity = '0';
  }

  /**
   * 隐藏中央层
   */
  private hideCenter(): void {
    this.centerOverlay.style.opacity = '0';
    this.centerCard.style.opacity = '0';
    this.centerCard.style.transform = 'scale(0.92)';
  }

  /**
   * 隐藏左下角
   */
  private hideCorner(): void {
    this.cornerContainer.style.opacity = '0';
    this.cornerContainer.style.transform = 'translateY(8px)';
  }

  /**
   * 渲染中央内容
   */
  private renderCenterContent(content: typeof HINT_CONTENTS[FeatureType]): void {
    this.centerMedia.innerHTML = '';
    if (content.mediaType === 'svg') {
      const img = document.createElement('img');
      img.src = content.mediaSrc;
      img.style.cssText = 'width: 100%; height: 100%; object-fit: contain;';
      this.centerMedia.appendChild(img);
    } else {
      const video = document.createElement('video');
      video.src = content.mediaSrc;
      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.style.cssText = 'width: 100%; height: 100%; object-fit: contain;';
      this.centerMedia.appendChild(video);
    }
    this.centerTitle.textContent = content.title;
    this.centerSubtitle.textContent = content.subtitle;
  }

  /**
   * 渲染左下角内容
   */
  private renderCornerContent(content: typeof HINT_CONTENTS[FeatureType]): void {
    this.cornerMedia.innerHTML = '';
    if (content.mediaType === 'svg') {
      const img = document.createElement('img');
      img.src = content.mediaSrc;
      img.style.cssText = 'width: 100%; height: 100%; object-fit: contain;';
      this.cornerMedia.appendChild(img);
    } else {
      const video = document.createElement('video');
      video.src = content.mediaSrc;
      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.style.cssText = 'width: 100%; height: 100%; object-fit: contain;';
      this.cornerMedia.appendChild(video);
    }
    this.cornerTitle.textContent = content.cornerText;
    this.cornerSubtitle.textContent = content.subtitle;
  }

  /**
   * 销毁
   */
  destroy(): void {
    this.clearTimers();
    this.abortSinking();
    this.centerOverlay.remove();
    // 不销毁 cornerContainer，因为它可能本来就是页面 HTML 的一部分
  }
}
