/**
 * 文献解锁提示组件
 * 
 * 当玩家等级提升解锁新文献时显示动画提示
 */

import type { Emitter } from 'mitt';
import type { Events } from '../core/EventBus.js';
import type { LevelUpData, PaperUnlockedData } from './types.js';
import { ExperienceManager } from './ExperienceManager.js';
import { getLevelConfig } from './LevelCalculator.js';
import { Z_LAYER_EFFECT_FLASH } from '../config/index.js';

/**
 * 解锁提示器类
 */
export class UnlockNotifier {
  private eventBus: Emitter<Events>;
  private experienceManager: ExperienceManager;
  private container: HTMLDivElement | null = null;
  private isShowing = false;
  
  /**
   * 构造函数
   */
  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.experienceManager = ExperienceManager.getInstance();
    
    this.setupEventListeners();
  }
  
  /**
   * 设置事件监听
   */
  private setupEventListeners(): void {
    // 等级提升事件
    this.eventBus.on('progression:level:up', (data: LevelUpData) => {
      this.showLevelUpNotification(data);
    });
    
    // 文献解锁事件
    this.eventBus.on('progression:paper:unlocked', (data: PaperUnlockedData) => {
      this.showUnlockNotification(data);
    });
  }
  
  /**
   * 显示等级提升提示
   */
  private showLevelUpNotification(data: LevelUpData): void {
    const levelConfig = getLevelConfig(data.newLevel);
    
    // 创建提示容器
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: linear-gradient(135deg, rgba(74, 92, 102, 0.98) 0%, rgba(61, 79, 89, 0.98) 100%);
      padding: 32px 48px;
      border-radius: 16px;
      z-index: ${Z_LAYER_EFFECT_FLASH};
      box-shadow: 0 12px 48px rgba(0, 0, 0, 0.4);
      border: 2px solid ${levelConfig.color};
      text-align: center;
      min-width: 280px;
      animation: levelUpPopIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    `;
    
    // 添加动画关键帧
    if (!document.getElementById('unlock-notifier-animations')) {
      const style = document.createElement('style');
      style.id = 'unlock-notifier-animations';
      style.textContent = `
        @keyframes levelUpPopIn {
          0% {
            opacity: 0;
            transform: translate(-50%, -50%) scale(0.5);
          }
          70% {
            transform: translate(-50%, -50%) scale(1.05);
          }
          100% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1);
          }
        }
        
        @keyframes levelUpFadeOut {
          0% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1);
          }
          100% {
            opacity: 0;
            transform: translate(-50%, -50%) scale(0.8);
          }
        }
        
        @keyframes iconPulse {
          0%, 100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.1);
          }
        }
        
        @keyframes starShine {
          0%, 100% {
            opacity: 0.3;
            transform: scale(1);
          }
          50% {
            opacity: 1;
            transform: scale(1.2);
          }
        }
      `;
      document.head.appendChild(style);
    }
    
    // 等级徽章
    const badge = document.createElement('div');
    badge.style.cssText = `
      width: 80px;
      height: 80px;
      margin: 0 auto 16px;
      border-radius: 50%;
      background: linear-gradient(135deg, ${levelConfig.color} 0%, ${this.darkenColor(levelConfig.color)} 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3), 0 0 0 4px rgba(255, 255, 255, 0.1);
      animation: iconPulse 2s ease-in-out infinite;
    `;
    badge.innerHTML = this.getLevelIconSvg(data.newLevel, 40);
    
    // 标题
    const title = document.createElement('h3');
    title.style.cssText = `
      color: ${levelConfig.color};
      font-size: 24px;
      font-weight: 700;
      margin: 0 0 8px 0;
      text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
    `;
    title.textContent = '等级提升！';
    
    // 等级名称
    const levelName = document.createElement('p');
    levelName.style.cssText = `
      color: #f8f5f0;
      font-size: 18px;
      font-weight: 600;
      margin: 0 0 4px 0;
    `;
    levelName.textContent = `恭喜达到「${levelConfig.name}」等级`;
    
    // 解锁提示
    const unlockHint = document.createElement('p');
    unlockHint.style.cssText = `
      color: rgba(248, 245, 240, 0.7);
      font-size: 14px;
      margin: 12px 0 0 0;
    `;
    unlockHint.textContent = '新的文献已解锁，快去看看吧！';
    
    // 装饰星星
    const stars = this.createDecorativeStars();
    
    notification.appendChild(stars);
    notification.appendChild(badge);
    notification.appendChild(title);
    notification.appendChild(levelName);
    notification.appendChild(unlockHint);
    
    document.body.appendChild(notification);
    
    // 3秒后自动消失
    setTimeout(() => {
      notification.style.animation = 'levelUpFadeOut 0.4s ease forwards';
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 400);
    }, 3000);
  }
  
  /**
   * 显示文献解锁提示（简化版）
   */
  private showUnlockNotification(data: PaperUnlockedData): void {
    if (data.paperIds.length === 0) return;
    
    const levelConfig = getLevelConfig(data.level);
    
    // 创建小提示
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      top: 100px;
      left: 50%;
      transform: translateX(-50%);
      background: linear-gradient(135deg, rgba(74, 92, 102, 0.95) 0%, rgba(61, 79, 89, 0.95) 100%);
      padding: 12px 24px;
      border-radius: 24px;
      z-index: ${Z_LAYER_EFFECT_FLASH};
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
      border: 1px solid ${levelConfig.color};
      display: flex;
      align-items: center;
      gap: 10px;
      animation: slideDown 0.4s ease-out;
    `;
    
    // 添加滑入动画
    if (!document.getElementById('unlock-toast-animations')) {
      const style = document.createElement('style');
      style.id = 'unlock-toast-animations';
      style.textContent = `
        @keyframes slideDown {
          0% {
            opacity: 0;
            transform: translateX(-50%) translateY(-20px);
          }
          100% {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
          }
        }
      `;
      document.head.appendChild(style);
    }
    
    // 解锁图标
    const icon = document.createElement('span');
    icon.style.cssText = `
      font-size: 20px;
      color: ${levelConfig.color};
    `;
    icon.textContent = '🔓';
    
    // 提示文字
    const text = document.createElement('span');
    text.style.cssText = `
      color: #f8f5f0;
      font-size: 14px;
      font-weight: 500;
    `;
    text.textContent = `解锁 ${data.paperIds.length} 篇新文献`;
    
    toast.appendChild(icon);
    toast.appendChild(text);
    document.body.appendChild(toast);
    
    // 2.5秒后消失
    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s ease';
      toast.style.opacity = '0';
      setTimeout(() => {
        if (toast.parentNode) {
          toast.parentNode.removeChild(toast);
        }
      }, 300);
    }, 2500);
  }
  
  /**
   * 创建装饰性星星
   */
  private createDecorativeStars(): HTMLDivElement {
    const container = document.createElement('div');
    container.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      pointer-events: none;
      overflow: hidden;
    `;
    
    const starPositions = [
      { top: '10%', left: '10%', delay: '0s' },
      { top: '20%', right: '15%', delay: '0.2s' },
      { top: '60%', left: '5%', delay: '0.4s' },
      { top: '70%', right: '10%', delay: '0.6s' },
      { bottom: '20%', left: '15%', delay: '0.3s' }
    ];
    
    starPositions.forEach((pos, index) => {
      const star = document.createElement('div');
      star.style.cssText = `
        position: absolute;
        width: ${8 + index * 2}px;
        height: ${8 + index * 2}px;
        background: radial-gradient(circle, #FFD700 0%, transparent 70%);
        border-radius: 50%;
        animation: starShine ${1 + index * 0.2}s ease-in-out infinite;
        animation-delay: ${pos.delay};
        ${Object.entries(pos)
          .filter(([key]) => key !== 'delay')
          .map(([key, value]) => `${key}: ${value};`)
          .join(' ')}
      `;
      container.appendChild(star);
    });
    
    return container;
  }
  
  /**
   * 获取等级图标SVG
   */
  private getLevelIconSvg(level: number, size: number): string {
    switch (level) {
      case 1:
        return `
          <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 13.5c0 2.5-2 4.5-4.5 4.5S9 16 9 13.5 11 9 13.5 9 18 11 18 13.5z"/>
            <path d="M9 13.5L4 18l2 2 5-4.5"/>
            <path d="M14 9V4"/>
            <path d="M17 6l-3 3"/>
          </svg>
        `;
      case 2:
        return `
          <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
            <path d="M8 7h8"/>
            <path d="M8 11h8"/>
            <path d="M8 15h5"/>
          </svg>
        `;
      case 3:
        return `
          <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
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
   * 暗化颜色
   */
  private darkenColor(color: string): string {
    const hex = color.replace('#', '');
    const r = Math.max(0, parseInt(hex.substring(0, 2), 16) - 40);
    const g = Math.max(0, parseInt(hex.substring(2, 4), 16) - 40);
    const b = Math.max(0, parseInt(hex.substring(4, 6), 16) - 40);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
}
