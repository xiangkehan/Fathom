/**
 * 经验条组件
 * 
 * 显示在右下角的玩家经验与等级信息
 * 包含等级图标、进度条、经验数值
 */

import type { Emitter } from 'mitt';
import type { Events } from '../core/EventBus.js';
import { ExperienceManager } from './ExperienceManager.js';
import { type ExpChangedData, PlayerLevel } from './types.js';
import { EXP_BAR_DEFAULT_CONFIG, EXP_BAR_HEIGHT, EXP_BAR_BORDER_RADIUS, EXP_ORB_ANIMATION, EXP_BAR_ELEMENT_ID } from './constants.js';
import { getLevelConfig } from './LevelCalculator.js';
import { darkenColor } from './ColorUtils.js';
import { Z_LAYER_UI_EXPERIENCE_BAR } from '../config/index.js';

/**
 * 经验条类
 */
export class ExperienceBar {
  private container: HTMLDivElement | null = null;
  private eventBus: Emitter<Events>;
  private experienceManager: ExperienceManager;
  
  // DOM元素引用
  private levelIconElement: HTMLDivElement | null = null;
  private progressBarElement: HTMLDivElement | null = null;
  private expTextElement: HTMLSpanElement | null = null;
  private levelNameElement: HTMLSpanElement | null = null;
  
  // 当前显示等级（用于避免重复渲染）
  private currentDisplayedLevel: PlayerLevel | null = null;
  
  // 吸收闪烁定时器引用（防止连续触发时旧定时器提前清除新动画）
  private absorbFlashTimer: ReturnType<typeof setTimeout> | null = null;
  
  /**
   * 构造函数
   */
  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.experienceManager = ExperienceManager.getInstance();
    
    this.createDOM();
    this.setupEventListeners();
    this.render();
    
    // 初始隐藏（如果设置）
    if (!this.experienceManager.isBarVisible()) {
      this.hide();
    }
  }
  
  /**
   * 创建DOM结构
   */
  private createDOM(): void {
    // 主容器
    this.container = document.createElement('div');
    this.container.id = EXP_BAR_ELEMENT_ID;
    this.container.style.cssText = `
      position: fixed;
      bottom: ${EXP_BAR_DEFAULT_CONFIG.position.bottom}px;
      right: ${EXP_BAR_DEFAULT_CONFIG.position.right}px;
      width: ${EXP_BAR_DEFAULT_CONFIG.width}px;
      height: ${EXP_BAR_HEIGHT}px;
      background: linear-gradient(135deg, rgba(74, 92, 102, 0.95) 0%, rgba(61, 79, 89, 0.95) 100%);
      border-radius: ${EXP_BAR_BORDER_RADIUS}px;
      z-index: ${Z_LAYER_UI_EXPERIENCE_BAR};
      display: flex;
      align-items: center;
      padding: 0 8px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      border: 1px solid rgba(255, 255, 255, 0.1);
      backdrop-filter: blur(4px);
      cursor: pointer;
      transition: transform 0.2s ease, opacity 0.3s ease;
    `;
    
    // 等级图标容器（圆形徽章）
    this.levelIconElement = document.createElement('div');
    this.levelIconElement.style.cssText = `
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: linear-gradient(135deg, #8B7355 0%, #6B5344 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-right: 8px;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
    `;
    
    // 中间区域（进度条+等级名称）
    const middleSection = document.createElement('div');
    middleSection.style.cssText = `
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    `;
    
    // 等级名称
    this.levelNameElement = document.createElement('span');
    this.levelNameElement.style.cssText = `
      font-size: 11px;
      color: #f8f5f0;
      font-weight: 600;
      line-height: 1;
    `;
    
    // 进度条容器
    const progressContainer = document.createElement('div');
    progressContainer.style.cssText = `
      width: 100%;
      height: 6px;
      background: rgba(0, 0, 0, 0.3);
      border-radius: 3px;
      overflow: hidden;
    `;
    
    // 进度条
    this.progressBarElement = document.createElement('div');
    this.progressBarElement.style.cssText = `
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #DAA520 0%, #FFD700 50%, #DAA520 100%);
      border-radius: 3px;
      transition: width 0.5s ease-out;
      box-shadow: 0 0 4px rgba(218, 165, 32, 0.4);
    `;
    
    progressContainer.appendChild(this.progressBarElement);
    middleSection.appendChild(this.levelNameElement);
    middleSection.appendChild(progressContainer);
    
    // 经验数值
    this.expTextElement = document.createElement('span');
    this.expTextElement.style.cssText = `
      font-size: 10px;
      color: rgba(248, 245, 240, 0.8);
      font-weight: 500;
      margin-left: 8px;
      flex-shrink: 0;
      white-space: nowrap;
    `;
    
    // 组装
    this.container.appendChild(this.levelIconElement);
    this.container.appendChild(middleSection);
    this.container.appendChild(this.expTextElement);
    
    // 添加到页面
    document.body.appendChild(this.container);
    
    // 绑定点击事件（右键菜单/切换显示）
    this.container.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.experienceManager.toggleBar();
    });
    
    // 悬停效果
    this.container.addEventListener('mouseenter', () => {
      this.container!.style.transform = 'scale(1.02)';
    });
    
    this.container.addEventListener('mouseleave', () => {
      this.container!.style.transform = 'scale(1)';
    });
  }
  
  /**
   * 设置事件监听
   */
  private setupEventListeners(): void {
    // 经验变化事件
    this.eventBus.on('progression:exp:changed', (data: ExpChangedData) => {
      this.updateDisplay(data);
    });

    // 经验球吸收事件（触发闪烁效果）
    this.eventBus.on('progression:exp:orb:absorbed', () => {
      this.playAbsorbFlash();
    });
    
    // 经验条显示切换
    this.eventBus.on('progression:bar:toggle', (visible: boolean) => {
      if (visible) {
        this.show();
      } else {
        this.hide();
      }
    });
  }
  
  /**
   * 渲染初始状态
   */
  private render(): void {
    const state = this.experienceManager.getState();
    this.updateDisplay(state);
  }
  
  /**
   * 更新显示
   */
  private updateDisplay(data: ExpChangedData): void {
    const levelConfig = getLevelConfig(data.currentLevel);
    
    // 等级变化时才更新图标和名称（优化批量动画期间的渲染性能）
    if (this.currentDisplayedLevel !== data.currentLevel) {
      this.currentDisplayedLevel = data.currentLevel;
      
      if (this.levelIconElement) {
        this.levelIconElement.style.background = `linear-gradient(135deg, ${levelConfig.color} 0%, ${darkenColor(levelConfig.color, 30)} 100%)`;
        this.levelIconElement.innerHTML = this.getLevelIconSvg(data.currentLevel);
      }
      
      if (this.levelNameElement) {
        this.levelNameElement.textContent = levelConfig.name;
        this.levelNameElement.style.color = levelConfig.color;
      }
    }
    
    // 更新进度条
    if (this.progressBarElement) {
      this.progressBarElement.style.width = `${data.progressPercent}%`;
    }
    
    // 更新经验数值
    if (this.expTextElement) {
      const nextThreshold = data.nextLevelThreshold;
      if (nextThreshold > 0) {
        this.expTextElement.textContent = `${data.currentExp}/${nextThreshold}`;
      } else {
        this.expTextElement.textContent = `${data.currentExp}`;
      }
    }
  }
  
  /**
   * 获取等级图标SVG
   */
  private getLevelIconSvg(level: PlayerLevel): string {
    const iconSize = 14;
    
    switch (level) {
      case PlayerLevel.NOVICE:
        // 毛笔图标
        return `
          <svg width="${iconSize}" height="${iconSize}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 13.5c0 2.5-2 4.5-4.5 4.5S9 16 9 13.5 11 9 13.5 9 18 11 18 13.5z"/>
            <path d="M9 13.5L4 18l2 2 5-4.5"/>
            <path d="M14 9V4"/>
            <path d="M17 6l-3 3"/>
          </svg>
        `;
      case PlayerLevel.APPRENTICE:
        // 书卷图标
        return `
          <svg width="${iconSize}" height="${iconSize}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
            <path d="M8 7h8"/>
            <path d="M8 11h8"/>
            <path d="M8 15h5"/>
          </svg>
        `;
      case PlayerLevel.MASTER:
        // 斗拱图标
        return `
          <svg width="${iconSize}" height="${iconSize}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="2" y="2" width="20" height="4" rx="1"/>
            <rect x="5" y="6" width="14" height="3" rx="1"/>
            <rect x="8" y="9" width="8" height="3" rx="1"/>
            <path d="M12 12v10"/>
            <path d="M8 22h8"/>
          </svg>
        `;
      default:
        return '';
    }
  }
  
  /**
   * 显示经验条
   */
  private show(): void {
    if (this.container) {
      this.container.style.opacity = '1';
      this.container.style.pointerEvents = 'auto';
    }
  }
  
  /**
   * 隐藏经验条
   */
  private hide(): void {
    if (this.container) {
      this.container.style.opacity = '0';
      this.container.style.pointerEvents = 'none';
    }
  }
  
  /**
   * 播放吸收闪烁效果
   */
  private playAbsorbFlash(): void {
    if (!this.container) return;
    
    // 清除旧定时器，防止上一个动画的清理逻辑中断当前动画
    if (this.absorbFlashTimer) {
      clearTimeout(this.absorbFlashTimer);
    }
    
    this.container.style.animation = `expBarFlash ${EXP_ORB_ANIMATION.absorbFlashDuration}ms ease-out`;
    this.absorbFlashTimer = setTimeout(() => {
      this.absorbFlashTimer = null;
      if (this.container) {
        this.container.style.animation = '';
      }
    }, EXP_ORB_ANIMATION.absorbFlashDuration);
  }

  /**
   * 销毁组件
   */
  public destroy(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
    this.container = null;
    this.levelIconElement = null;
    this.progressBarElement = null;
    this.expTextElement = null;
    this.levelNameElement = null;
  }
}
