/**
 * 脉动动画组件
 * 
 * 负责管理捏合指示点的脉动动画效果
 */

import type { HandGestureState } from '../../../gesture/types.js';
import type { PinchEffect, PulseConfig } from './types.js';

export class PinchPulse implements PinchEffect {
  private phase: number = 0;
  private lastTime: number = 0;
  
  constructor(private config: PulseConfig) {}
  
  /**
   * 更新脉动动画相位
   */
  update(_gesture: HandGestureState, now: number): void {
    if (!this.config.enabled) return;
    
    const deltaTime = now - this.lastTime;
    const deltaTimeSeconds = deltaTime / 1000;
    
    this.phase += deltaTimeSeconds * Math.PI * 2 * this.config.frequency;
    this.lastTime = now;
  }
  
  /**
   * 获取当前脉动缩放值 (0.85-1.15)
   */
  getScale(): number {
    if (!this.config.enabled) return 1;
    
    return 1 + this.config.amplitude * Math.sin(this.phase);
  }
  
  /**
   * 渲染（脉动不独立渲染，通过 getScale() 提供缩放值）
   */
  render(_ctx: CanvasRenderingContext2D, _color: string): void {
    // 脉动效果不独立渲染，由 PinchIndicator 调用 getScale()
  }
  
  /**
   * 清理资源
   */
  dispose(): void {
    this.phase = 0;
    this.lastTime = 0;
  }
}
