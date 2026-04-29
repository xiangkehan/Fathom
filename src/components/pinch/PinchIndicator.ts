/**
 * 捏合指示器主组件
 * 
 * 负责协调拖尾和脉动效果，绘制主指示点
 */

import type { Emitter } from 'mitt';
import type { Events, GestureData } from '../../core/EventBus.js';
import type { HandGestureState } from '../../../gesture/types.js';
import type { PinchIndicatorConfig, ScreenPoint } from './types.js';
import { PinchPulse } from './PinchPulse.js';
import { PinchTrail } from './PinchTrail.js';

export class PinchIndicator {
  private pulse: PinchPulse;
  private trail: PinchTrail;
  private gestureData: GestureData | null = null;
  
  constructor(
    private ctx: CanvasRenderingContext2D,
    private eventBus: Emitter<Events>,
    private config: PinchIndicatorConfig,
    private width: number,
    private height: number
  ) {
    // 初始化子组件
    this.pulse = new PinchPulse(config.pulse);
    this.trail = new PinchTrail(config.trail, width, height);
    
    // 订阅手势事件
    this.eventBus.on('gesture:pinch', (data: GestureData) => {
      this.gestureData = data;
    });
  }
  
  /**
   * 渲染拖尾（在虚拟手之下）
   */
  renderTrails(now: number): void {
    if (!this.gestureData) return;
    
    // 先更新所有拖尾数据
    this.gestureData.gestures.forEach((gesture) => {
      this.trail.update(gesture, now);
    });
    
    // 渲染所有拖尾
    this.gestureData.gestures.forEach((gesture) => {
      if (!gesture.pinch.isPinched) return;
      
      const color = this.getColor(gesture);
      this.trail.render(this.ctx, color);
    });
  }
  
  /**
   * 渲染指示点（在虚拟手之下）
   */
  renderPoints(now: number): void {
    if (!this.gestureData) return;
    
    // 更新脉动动画
    this.gestureData.gestures.forEach((gesture) => {
      this.pulse.update(gesture, now);
    });
    
    // 渲染所有指示点
    this.gestureData.gestures.forEach((gesture) => {
      if (!gesture.pinch.isPinched) return;
      
      const color = this.getColor(gesture);
      this.drawPinchPoint(gesture, color);
    });
  }
  
  /**
   * 绘制捏合指示点（三层圆圈）
   */
  private drawPinchPoint(gesture: HandGestureState, color: string): void {
    const pinch = gesture.pinch;
    const pos = this.toScreenCoord(pinch.center);
    
    // 计算半径：基础 + 强度加成 + 脉动缩放
    const baseRadius = this.config.indicator.baseRadius + 
                       pinch.strength * this.config.indicator.strengthBonus;
    const radius = baseRadius * this.pulse.getScale();
    
    // 外圈（半透明）
    this.ctx.beginPath();
    this.ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
    this.ctx.fillStyle = this.hexToRgba(color, 0.6);
    this.ctx.fill();
    
    // 中圈（更亮）
    this.ctx.beginPath();
    this.ctx.arc(pos.x, pos.y, radius * 0.7, 0, Math.PI * 2);
    this.ctx.fillStyle = this.hexToRgba(color, 0.8);
    this.ctx.fill();
    
    // 内圈高光
    this.ctx.beginPath();
    this.ctx.arc(pos.x, pos.y, radius * 0.3, 0, Math.PI * 2);
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    this.ctx.fill();
  }
  
  /**
   * 更新画布尺寸
   */
  updateSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.trail.updateSize(width, height);
  }

  /**
   * 获取手部颜色
   */
  private getColor(gesture: HandGestureState): string {
    return gesture.isLeft 
      ? this.config.indicator.colors.LEFT 
      : this.config.indicator.colors.RIGHT;
  }
  
  /**
   * 转换为屏幕坐标
   */
  private toScreenCoord(landmark: { x: number; y: number }): ScreenPoint {
    return {
      x: landmark.x * this.width,
      y: landmark.y * this.height
    };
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
  
  /**
   * 清理资源
   */
  dispose(): void {
    this.eventBus.off('gesture:pinch');
    this.pulse.dispose();
    this.trail.dispose();
    this.gestureData = null;
  }
}
