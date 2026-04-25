/**
 * 经验球动画主控器
 *
 * 负责管理经验获得时的完整动画流程：
 * 1. 飘升数字显示总经验值
 * 2. 将经验拆分为个十百千经验球
 * 3. 经验球从题目位置飞向经验条
 * 4. 逐个吸收并增加经验
 */

import { ExpOrb } from './ExpOrb.js';
import { ExperienceManager } from './ExperienceManager.js';
import { ExperienceBar } from './ExperienceBar.js';
import { EXP_ORB_ANIMATION, EXP_ORB_DENOMINATIONS, playExpSound } from './constants.js';
import { Z_LAYER_EFFECT_EXP_NUMBER } from '../config/index.js';
import type { ExpOrbDenomination } from './types.js';

/**
 * 经验球动画主控类
 */
export class ExpOrbAnimator {
  private static instance: ExpOrbAnimator | null = null;
  private experienceBar: ExperienceBar | null = null;
  private isPlaying = false;
  private orbQueue: ExpOrb[] = [];

  /**
   * 私有构造函数（单例模式）
   */
  private constructor() {}

  /**
   * 获取单例实例
   */
  public static getInstance(): ExpOrbAnimator {
    if (!ExpOrbAnimator.instance) {
      ExpOrbAnimator.instance = new ExpOrbAnimator();
    }
    return ExpOrbAnimator.instance;
  }

  /**
   * 设置经验条引用（用于获取目标位置）
   */
  public setExperienceBar(bar: ExperienceBar): void {
    this.experienceBar = bar;
  }

  /**
   * 播放经验获得动画
   * @param sourceRect 源元素位置（题目所在 DOMRect）
   * @param amount 获得的经验总数
   * @param source 来源描述（用于日志）
   */
  public async play(sourceRect: DOMRect, amount: number, source?: string): Promise<void> {
    if (amount <= 0) return;
    if (this.isPlaying) {
      // 如果正在播放，延迟 200ms 后重试
      await this.delay(200);
      return this.play(sourceRect, amount, source);
    }

    this.isPlaying = true;
    console.log(`[ExpOrbAnimator] 开始经验动画: +${amount}${source ? ` (${source})` : ''}`);

    try {
      // 步骤1：飘升数字
      this.showRisingNumber(sourceRect, amount);
      await this.delay(EXP_ORB_ANIMATION.numberRiseDuration * 0.3);

      // 步骤2：拆分经验球
      const orbs = this.splitIntoOrbs(amount);

      // 步骤3：逐个发射并飞行
      await this.launchOrbs(orbs, sourceRect);
    } finally {
      this.isPlaying = false;
      this.orbQueue = [];
    }
  }

  /**
   * 显示飘升数字
   */
  private showRisingNumber(sourceRect: DOMRect, amount: number): void {
    const numberEl = document.createElement('div');
    const centerX = sourceRect.left + sourceRect.width / 2;
    const centerY = sourceRect.top + sourceRect.height / 2;

    numberEl.textContent = `+${amount}`;
    numberEl.style.cssText = `
      position: fixed;
      left: ${centerX}px;
      top: ${centerY}px;
      font-size: 28px;
      font-weight: 800;
      color: #FFD700;
      text-shadow:
        0 0 8px rgba(255, 214, 0, 0.8),
        0 2px 4px rgba(0, 0, 0, 0.4);
      z-index: ${Z_LAYER_EFFECT_EXP_NUMBER};
      pointer-events: none;
      user-select: none;
      animation: expNumberRise ${EXP_ORB_ANIMATION.numberRiseDuration}ms ease-out forwards;
    `;

    document.body.appendChild(numberEl);
    playExpSound('number-rise');

    setTimeout(() => {
      if (numberEl.parentNode) {
        numberEl.parentNode.removeChild(numberEl);
      }
    }, EXP_ORB_ANIMATION.numberRiseDuration);
  }

  /**
   * 将经验值拆分为经验球组合
   * 例如：576 = 5个百 + 7个十 + 6个一
   */
  private splitIntoOrbs(amount: number): ExpOrbDenomination[] {
    const orbs: ExpOrbDenomination[] = [];
    let remaining = amount;

    // 从大到小拆分
    const denominations = [...EXP_ORB_DENOMINATIONS].sort((a, b) => b - a) as ExpOrbDenomination[];

    for (const denom of denominations) {
      const count = Math.floor(remaining / denom);
      for (let i = 0; i < count; i++) {
        orbs.push(denom);
      }
      remaining %= denom;
    }

    return orbs;
  }

  /**
   * 发射所有经验球
   */
  private async launchOrbs(orbs: ExpOrbDenomination[], sourceRect: DOMRect): Promise<void> {
    if (orbs.length === 0) return;

    const targetPos = this.getTargetPosition();
    const centerX = sourceRect.left + sourceRect.width / 2;
    const centerY = sourceRect.top + sourceRect.height / 2;

    // 逐个发射，间隔发射
    for (let i = 0; i < orbs.length; i++) {
      const denom = orbs[i];

      // 计算起始位置（带随机散开）
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.random() * EXP_ORB_ANIMATION.orbScatterRadius;
      const startX = centerX + Math.cos(angle) * distance;
      const startY = centerY + Math.sin(angle) * distance;

      // 创建经验球
      const orb = new ExpOrb(denom, startX, startY, () => {
        // 吸收回调：增加对应经验
        const expManager = ExperienceManager.getInstance();
        expManager.addExp(denom);
        // 触发经验条闪烁
        this.experienceBar?.playAbsorbFlash();
      });

      this.orbQueue.push(orb);
      playExpSound('orb-launch');

      // 延迟后启动飞行
      setTimeout(() => {
        if (targetPos) {
          orb.flyTo(targetPos.x, targetPos.y).then(() => {
            orb.absorb();
          });
        } else {
          // 如果找不到目标，直接吸收
          orb.absorb();
        }
      }, i * EXP_ORB_ANIMATION.orbLaunchInterval);
    }

    // 等待所有球发射完成 + 飞行完成 + 吸收完成
    const totalDuration =
      (orbs.length - 1) * EXP_ORB_ANIMATION.orbLaunchInterval +
      EXP_ORB_ANIMATION.orbFlightDuration +
      EXP_ORB_ANIMATION.absorbFlashDuration +
      100;

    await this.delay(totalDuration);
  }

  /**
   * 获取经验条中心位置（经验球飞行目标）
   */
  private getTargetPosition(): { x: number; y: number } | null {
    if (this.experienceBar) {
      const rect = this.experienceBar.getBarRect();
      if (rect) {
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2
        };
      }
    }

    // 兜底：根据经验条默认位置估算
    const barEl = document.getElementById('experience-bar');
    if (barEl) {
      const rect = barEl.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2
      };
    }

    return null;
  }

  /**
   * 延迟辅助函数
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * 强制停止所有动画（用于页面切换等场景）
   */
  public stopAll(): void {
    this.orbQueue.forEach((orb) => orb.destroy());
    this.orbQueue = [];
    this.isPlaying = false;
  }

  /**
   * 销毁单例
   */
  public static destroy(): void {
    ExpOrbAnimator.instance?.stopAll();
    ExpOrbAnimator.instance = null;
  }
}
