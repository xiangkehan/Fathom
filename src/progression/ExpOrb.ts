/**
 * 经验球（ExpOrb）
 *
 * 单个经验球的 DOM 创建、飞行动画与吸收效果
 * 颜色参考塞尔达传说卢比系统
 */

import { EXP_ORB_CONFIG, EXP_ORB_ANIMATION, playExpSound } from './constants.js';
import { Z_LAYER_EFFECT_EXP_ORB } from '../config/index.js';
import type { ExpOrbDenomination } from './types.js';

/**
 * 经验球类
 */
export class ExpOrb {
  private element: HTMLDivElement | null = null;
  private denomination: ExpOrbDenomination;
  private onAbsorb: () => void;
  private destroyed = false;

  /**
   * 构造函数
   * @param denomination 面值（1/10/100/1000）
   * @param startX 起始X坐标（屏幕坐标）
   * @param startY 起始Y坐标（屏幕坐标）
   * @param onAbsorb 吸收回调
   */
  constructor(
    denomination: ExpOrbDenomination,
    startX: number,
    startY: number,
    onAbsorb: () => void
  ) {
    this.denomination = denomination;
    this.onAbsorb = onAbsorb;
    this.createElement(startX, startY);
  }

  /**
   * 创建经验球 DOM 元素
   */
  private createElement(startX: number, startY: number): void {
    const config = EXP_ORB_CONFIG[this.denomination];
    if (!config) return;

    const orb = document.createElement('div');
    const size = config.size;

    orb.style.cssText = `
      position: fixed;
      left: ${startX}px;
      top: ${startY}px;
      width: ${size}px;
      height: ${size}px;
      border-radius: 50%;
      background: radial-gradient(circle at 30% 30%, ${config.color}, ${this.darkenColor(config.color, 40)});
      box-shadow:
        0 0 ${size * 0.4}px ${config.glowColor},
        inset 0 0 ${size * 0.3}px rgba(255, 255, 255, 0.3);
      z-index: ${Z_LAYER_EFFECT_EXP_ORB};
      pointer-events: none;
      transform: translate(-50%, -50%);
      animation: expOrbPulse 1.2s ease-in-out infinite;
    `;

    // 添加面值文字（千/百/十/个用大写，或直接显示数字）
    const labelSize = Math.max(8, size * 0.4);
    const label = document.createElement('span');
    label.textContent = this.getLabel();
    label.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      font-size: ${labelSize}px;
      font-weight: 800;
      color: rgba(255, 255, 255, 0.95);
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
      pointer-events: none;
      user-select: none;
    `;
    orb.appendChild(label);

    document.body.appendChild(orb);
    this.element = orb;
  }

  /**
   * 飞向目标位置
   * @param targetX 目标X坐标
   * @param targetY 目标Y坐标
   * @returns Promise 飞行完成时解析
   */
  public flyTo(targetX: number, targetY: number): Promise<void> {
    return new Promise((resolve) => {
      if (!this.element || this.destroyed) {
        resolve();
        return;
      }

      // 使用 cubic-bezier 模拟先快后慢的飞行，并带有轻微的上抛弧线感
      this.element.style.transition = `
        left ${EXP_ORB_ANIMATION.orbFlightDuration}ms cubic-bezier(0.4, 0, 0.2, 1),
        top ${EXP_ORB_ANIMATION.orbFlightDuration}ms cubic-bezier(0.35, 0, 0.25, 1)
      `;

      // 强制重排以确保 transition 生效
      void this.element.offsetWidth;

      this.element.style.left = `${targetX}px`;
      this.element.style.top = `${targetY}px`;

      setTimeout(() => {
        resolve();
      }, EXP_ORB_ANIMATION.orbFlightDuration);
    });
  }

  /**
   * 播放吸收动画并销毁
   */
  public absorb(): void {
    if (!this.element || this.destroyed) return;

    // 停止脉冲动画，改为吸收动画
    this.element.style.animation = 'none';
    this.element.style.transition = `all ${EXP_ORB_ANIMATION.absorbFlashDuration}ms ease-out`;

    // 强制重排
    void this.element.offsetWidth;

    this.element.style.transform = 'translate(-50%, -50%) scale(0)';
    this.element.style.opacity = '0';

    playExpSound('orb-absorb');

    setTimeout(() => {
      this.destroy();
      this.onAbsorb();
    }, EXP_ORB_ANIMATION.absorbFlashDuration);
  }

  /**
   * 立即销毁（无动画）
   */
  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.element && this.element.parentNode) {
      this.element.parentNode.removeChild(this.element);
    }
    this.element = null;
  }

  /**
   * 获取面值标签
   */
  private getLabel(): string {
    switch (this.denomination) {
      case 1000: return '千';
      case 100:  return '百';
      case 10:   return '十';
      case 1:    return '一';
      default:   return '';
    }
  }

  /**
   * 暗化颜色
   */
  private darkenColor(color: string, amount: number): string {
    const hex = color.replace('#', '');
    const r = Math.max(0, parseInt(hex.substring(0, 2), 16) - amount);
    const g = Math.max(0, parseInt(hex.substring(2, 4), 16) - amount);
    const b = Math.max(0, parseInt(hex.substring(4, 6), 16) - amount);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
}
