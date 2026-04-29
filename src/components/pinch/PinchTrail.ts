/**
 * 拖尾效果组件
 * 
 * 负责管理捏合指示点的拖尾轨迹
 */

import type { HandGestureState } from '../../../gesture/types.js';
import type { PinchEffect, TrailConfig, TrailPoint } from './types.js';

export class PinchTrail implements PinchEffect {
  private trails: Map<number, TrailPoint[]> = new Map();
  private lastSampleTime: Map<number, number> = new Map();
  
  constructor(
    private config: TrailConfig,
    private width: number,
    private height: number
  ) {}
  
  /**
   * 更新画布尺寸
   */
  updateSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /**
   * 更新拖尾轨迹
   */
  update(gesture: HandGestureState, now: number): void {
    if (!this.config.enabled) return;
    
    const handIndex = gesture.handIndex;
    
    // 如果不再捏合，清理该手的拖尾
    if (!gesture.pinch.isPinched) {
      this.trails.delete(handIndex);
      this.lastSampleTime.delete(handIndex);
      return;
    }
    
    // 获取或创建轨迹队列
    let trail = this.trails.get(handIndex);
    if (!trail) {
      trail = [];
      this.trails.set(handIndex, trail);
    }
    
    // 采样间隔控制
    const lastTime = this.lastSampleTime.get(handIndex) || 0;
    if (now - lastTime < this.config.sampleInterval) {
      return;
    }
    
    // 添加新的轨迹点
    const center = gesture.pinch.center;
    trail.push({
      x: center.x * this.width,
      y: center.y * this.height,
      timestamp: now,
      strength: gesture.pinch.strength
    });
    
    // 限制轨迹长度
    if (trail.length > this.config.maxLength) {
      trail.shift();
    }
    
    this.lastSampleTime.set(handIndex, now);
  }
  
  /**
   * 渲染拖尾
   */
  render(ctx: CanvasRenderingContext2D, color: string): void {
    if (!this.config.enabled) return;
    
    const now = Date.now();
    
    this.trails.forEach((trail) => {
      if (trail.length === 0) return;
      
      // 从旧到新绘制拖尾点
      trail.forEach((point, index) => {
        const age = now - point.timestamp;
        
        // 超过时长的点跳过（会在下次 update 时清理）
        if (age > this.config.fadeDuration) return;
        
        // 计算淡出透明度 (1.0 -> 0.0)
        const opacity = 1 - (age / this.config.fadeDuration);
        
        // 拖尾点半径（逐渐变小）
        const baseRadius = 6 + point.strength * 4;
        const trailRadius = baseRadius * (0.3 + 0.7 * (index / trail.length));
        
        // 绘制拖尾点
        ctx.beginPath();
        ctx.arc(point.x, point.y, trailRadius, 0, Math.PI * 2);
        ctx.fillStyle = this.hexToRgba(color, opacity * 0.4);
        ctx.fill();
      });
    });
  }
  
  /**
   * 清理资源
   */
  dispose(): void {
    this.trails.clear();
    this.lastSampleTime.clear();
  }
  
  /**
   * HEX 颜色转 RGBA
   */
  private hexToRgba(hex: string, alpha: number): string {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
}
