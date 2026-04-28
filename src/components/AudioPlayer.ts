/**
 * 音频播放器组件
 *
 * 全局BGM播放器，底部可视化波形，点击/捏合切换播放和暂停
 */

import type { Emitter } from 'mitt';
import type { Events, GestureStartData } from '../core/EventBus.js';

export class AudioPlayer {
  private container: HTMLElement;
  private audio: HTMLAudioElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private isPlaying = false;
  private animationId: number | null = null;
  private dataArray: Uint8Array = new Uint8Array(0);
  private iconEl: HTMLElement;
  private tooltipEl: HTMLElement;

  // 手势相关
  private eventBus: Emitter<Events>;
  private gestureCooldown = false;
  private readonly GESTURE_COOLDOWN_MS = 800;
  private isHovering = false;

  constructor(container: HTMLElement, eventBus: Emitter<Events>) {
    this.container = container;
    this.eventBus = eventBus;

    // 创建音频元素
    this.audio = document.createElement('audio');
    this.audio.src = './bgm.mp3';
    this.audio.loop = true;
    this.audio.preload = 'auto';
    this.audio.volume = 0.6;

    // 创建canvas
    this.canvas = document.createElement('canvas');
    this.canvas.width = 80;
    this.canvas.height = 16;
    this.ctx = this.canvas.getContext('2d')!;

    // 创建播放图标
    this.iconEl = document.createElement('div');
    this.iconEl.className = 'audio-icon';

    // 创建提示文字
    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'audio-tooltip';
    this.tooltipEl.textContent = '点击播放BGM';

    // 组装
    this.container.appendChild(this.iconEl);
    this.container.appendChild(this.canvas);
    this.container.appendChild(this.tooltipEl);
    document.body.appendChild(this.audio);

    // 绑定点击
    this.container.addEventListener('click', () => this.toggle());

    // 绑定手势事件
    this.bindGestureEvents();

    // 初始绘制静止状态
    this.drawStatic();
  }

  /**
   * 绑定捏合手势事件
   * 参考测量题/拍摄题/素描题的手势交互模式
   */
  private bindGestureEvents(): void {
    // 监听捏合开始事件，检测是否命中播放器区域
    this.eventBus.on('gesture:pinch:start', (data: GestureStartData) => {
      this.onGesturePinchStart(data);
    });

    // 监听捏合持续事件，用于悬停高亮提示
    this.eventBus.on('gesture:pinch', (data) => {
      this.onGesturePinchHover(data);
    });

    // 监听捏合结束事件，清除悬停状态
    this.eventBus.on('gesture:pinch:end', () => {
      this.clearHoverState();
    });
  }

  /**
   * 处理捏合开始手势
   * 将归一化坐标转换为屏幕坐标，检测是否命中播放器
   */
  private onGesturePinchStart(data: GestureStartData): void {
    if (this.gestureCooldown) return;

    const hands = data.hands || [];

    for (const gesture of hands) {
      const pinch = gesture.pinch;
      if (!pinch || !pinch.isPinched) continue;

      // 将归一化坐标转为屏幕坐标
      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;

      // 检测是否命中播放器区域
      if (this.isHit(screenX, screenY)) {
        this.toggle();
        this.showGestureFeedback();
        this.startCooldown();
        break; // 一只手命中即可，避免双手同时触发
      }
    }
  }

  /**
   * 检测坐标是否命中播放器区域
   * 命中区域比视觉尺寸稍大，便于手势操作
   */
  private isHit(x: number, y: number): boolean {
    const rect = this.container.getBoundingClientRect();
    // 扩展命中区域：上下左右各增加12px的容错
    const padding = 12;
    return (
      x >= rect.left - padding &&
      x <= rect.right + padding &&
      y >= rect.top - padding &&
      y <= rect.bottom + padding
    );
  }

  /**
   * 手势命中时的视觉反馈
   */
  private showGestureFeedback(): void {
    this.container.style.transform = 'translateX(-50%) scale(1.15)';
    this.container.style.boxShadow = '0 0 16px rgba(96, 165, 250, 0.6)';

    setTimeout(() => {
      this.container.style.transform = '';
      this.container.style.boxShadow = '';
    }, 250);
  }

  /**
   * 处理捏合持续悬停
   * 当捏合位置靠近播放器时给出视觉提示
   */
  private onGesturePinchHover(data: { gestures: any[] }): void {
    const gestures = data.gestures || [];
    let anyHovering = false;

    for (const gesture of gestures) {
      const pinch = gesture.pinch;
      if (!pinch || !pinch.isPinched) continue;

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;

      if (this.isHit(screenX, screenY)) {
        anyHovering = true;
        break;
      }
    }

    if (anyHovering && !this.isHovering) {
      this.isHovering = true;
      this.container.classList.add('audio-hover');
    } else if (!anyHovering && this.isHovering) {
      this.isHovering = false;
      this.container.classList.remove('audio-hover');
    }
  }

  /**
   * 清除悬停高亮状态
   */
  private clearHoverState(): void {
    if (this.isHovering) {
      this.isHovering = false;
      this.container.classList.remove('audio-hover');
    }
  }

  /**
   * 启动手势冷却，防止快速重复触发
   */
  private startCooldown(): void {
    this.gestureCooldown = true;
    setTimeout(() => {
      this.gestureCooldown = false;
    }, this.GESTURE_COOLDOWN_MS);
  }

  /**
   * 初始化Web Audio API上下文
   */
  private initAudioContext(): void {
    if (this.audioCtx) return;

    this.audioCtx = new AudioContext();
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 64;
    this.analyser.smoothingTimeConstant = 0.8;

    this.source = this.audioCtx.createMediaElementSource(this.audio);
    this.source.connect(this.analyser);
    this.analyser.connect(this.audioCtx.destination);

    const bufferLength = this.analyser.frequencyBinCount;
    this.dataArray = new Uint8Array(bufferLength);
  }

  /**
   * 切换播放/暂停
   */
  private toggle(): void {
    if (!this.audioCtx) {
      this.initAudioContext();
    }

    if (this.audioCtx?.state === 'suspended') {
      this.audioCtx.resume();
    }

    if (this.isPlaying) {
      this.audio.pause();
      this.isPlaying = false;
      this.iconEl.classList.remove('playing');
      this.tooltipEl.textContent = '点击播放BGM';
      if (this.animationId) {
        cancelAnimationFrame(this.animationId);
        this.animationId = null;
      }
      this.drawStatic();
    } else {
      this.audio.play().catch((err) => {
        console.error('[AudioPlayer] 播放失败:', err);
      });
      this.isPlaying = true;
      this.iconEl.classList.add('playing');
      this.tooltipEl.textContent = '点击暂停BGM';
      this.animate();
    }
  }

  /**
   * 动画循环
   */
  private animate(): void {
    if (!this.isPlaying || !this.analyser || this.dataArray.length === 0) return;

    this.animationId = requestAnimationFrame(() => this.animate());
    this.analyser.getByteFrequencyData(this.dataArray as any);
    this.draw();
  }

  /**
   * 绘制活跃波形
   */
  private draw(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const data = this.dataArray;

    ctx.clearRect(0, 0, w, h);

    const barCount = 16;
    const barWidth = (w - (barCount - 1)) / barCount;
    const step = Math.floor(data.length / barCount);

    for (let i = 0; i < barCount; i++) {
      const value = data[i * step];
      const barHeight = Math.max(1, (value / 255) * h);
      const x = i * (barWidth + 1);
      const y = h - barHeight;

      // 蓝色渐变
      const gradient = ctx.createLinearGradient(0, h, 0, 0);
      gradient.addColorStop(0, '#2563eb');
      gradient.addColorStop(1, '#60a5fa');

      ctx.fillStyle = gradient;
      ctx.fillRect(x, y, barWidth, barHeight);
    }
  }

  /**
   * 绘制静止状态（暂停时低平波形）
   */
  private drawStatic(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    const barCount = 16;
    const barWidth = (w - (barCount - 1)) / barCount;

    for (let i = 0; i < barCount; i++) {
      // 中间高两边低的静态形状
      const centerDist = Math.abs(i - barCount / 2 + 0.5);
      const barHeight = Math.max(1.5, 3 - centerDist * 0.4);
      const x = i * (barWidth + 1);
      const y = h - barHeight;

      ctx.fillStyle = 'rgba(96, 165, 250, 0.35)';
      ctx.fillRect(x, y, barWidth, barHeight);
    }
  }

  /**
   * 销毁资源
   */
  dispose(): void {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    this.audio.pause();
    this.audio.src = '';
    this.audio.remove();
    this.audioCtx?.close();
    this.eventBus.off('gesture:pinch:start');
  }
}
