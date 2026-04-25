/**
 * 经验球动画主控器
 *
 * 职责：管理经验获得时的视觉动画流程
 * - 监听 'progression:exp:reward' 事件触发动画
 * - 飘升数字 → 拆分经验球 → 飞行 → 吸收
 * - 每吸收一个球发射 'progression:exp:orb:absorbed' 事件
 *
 * 设计原则：
 * - 不直接依赖 ExperienceManager / ExperienceBar（通过事件总线解耦）
 * - 纯视觉效果，不触碰业务数据
 */

import type { Emitter } from 'mitt';
import type { Events } from '../core/EventBus.js';
import { ExpOrb } from './ExpOrb.js';
import { EXP_ORB_ANIMATION, EXP_ORB_DENOMINATIONS, playExpSound, EXP_BAR_ELEMENT_ID } from './constants.js';
import { Z_LAYER_EFFECT_EXP_NUMBER } from '../config/index.js';
import type { ExpOrbDenomination } from './types.js';

/**
 * 经验球动画主控类（单例）
 */
export class ExpOrbAnimator {
  private static instance: ExpOrbAnimator | null = null;
  private eventBus: Emitter<Events> | null = null;
  private isPlaying = false;
  private orbQueue: ExpOrb[] = [];
  private pendingTimers: ReturnType<typeof setTimeout>[] = [];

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
   * 初始化（绑定事件总线）
   */
  public initialize(eventBus: Emitter<Events>): void {
    this.eventBus = eventBus;
    this.setupEventListeners();
  }

  /**
   * 设置事件监听
   */
  private setupEventListeners(): void {
    if (!this.eventBus) return;

    this.eventBus.on('progression:exp:reward', (data) => {
      this.play(data.sourceRect, data.amount, data.source);
    });
  }

  /**
   * 播放经验获得动画
   * 通过 'progression:exp:reward' 事件触发，外部不应直接调用
   * @param sourceRect 源元素位置（题目所在 DOMRect）
   * @param amount 获得的经验总数
   * @param source 来源描述（用于日志）
   */
  private async play(sourceRect: DOMRect, amount: number, source?: string): Promise<void> {
    if (amount <= 0) return;
    if (this.isPlaying) {
      // 如果正在播放，延迟后重试
      await this.delay(200);
      return this.play(sourceRect, amount, source);
    }

    this.isPlaying = true;
    console.log(`[ExpOrbAnimator] 开始经验动画: +${amount}${source ? ` (${source})` : ''}`);

    try {
      // 步骤1：飘升数字
      this.showRisingNumber(sourceRect, amount);
      await this.delay(EXP_ORB_ANIMATION.numberRiseDuration * EXP_ORB_ANIMATION.orbLaunchDelayRatio);

      // 如果动画已被外部停止，提前退出
      if (!this.isPlaying) return;

      // 步骤2：拆分经验球
      const orbs = this.splitIntoOrbs(amount);

      // 步骤3：逐个发射并飞行
      await this.launchOrbs(orbs, sourceRect);
    } finally {
      this.isPlaying = false;
      this.orbQueue = [];
      this.pendingTimers = [];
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
        // 吸收回调：发射事件通知经验增加
        this.eventBus?.emit('progression:exp:orb:absorbed', { denomination: denom });
      });

      this.orbQueue.push(orb);
      playExpSound('orb-launch');

      // 延迟后启动飞行
      const timer = setTimeout(() => {
        if (targetPos) {
          orb.flyTo(targetPos.x, targetPos.y).then(() => {
            orb.absorb();
          });
        } else {
          // 如果找不到目标，直接吸收
          orb.absorb();
        }
      }, i * EXP_ORB_ANIMATION.orbLaunchInterval);
      this.pendingTimers.push(timer);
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
   * 通过固定 ID 查询，避免直接依赖 ExperienceBar 实例
   */
  private getTargetPosition(): { x: number; y: number } | null {
    const barEl = document.getElementById(EXP_BAR_ELEMENT_ID);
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
    // 清除所有待执行的飞行定时器
    this.pendingTimers.forEach((timer) => clearTimeout(timer));
    this.pendingTimers = [];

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
