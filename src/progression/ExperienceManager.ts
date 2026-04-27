/**
 * 经验值管理器
 * 
 * 单例模式管理玩家经验、等级和持久化
 * 负责经验发放、等级计算、事件分发
 */

import type { Emitter } from 'mitt';
import type { Events } from '../core/EventBus.js';
import { PlayerLevel, type PlayerProgress, type ExpChangedData, type LevelUpData } from './types.js';
import {
  STORAGE_KEY_PROGRESS,
  STORAGE_KEY_BAR_VISIBLE,
  STORAGE_KEY_DEBUG_UNLOCK,
  PAPER_COMPLETION_BONUS_NOVICE,
  PAPER_COMPLETION_BONUS_APPRENTICE,
  PAPER_COMPLETION_BONUS_MASTER,
  ALL_PAPERS_COMPLETION_BONUS,
  DEFAULT_PAPER_REQUIRED_LEVEL
} from './constants.js';
import {
  calculateLevel,
  getLevelStartExp,
  getNextLevelThreshold,
  calculateProgressPercent,
  getLevelUpInfo,
  calculateExpFromScore,
  getLevelConfig
} from './LevelCalculator.js';

/**
 * 经验值管理器类
 */
export class ExperienceManager {
  private static instance: ExperienceManager | null = null;
  private eventBus: Emitter<Events> | null = null;
  
  // 玩家数据
  private progress: PlayerProgress = {
    currentExp: 0,
    currentLevel: PlayerLevel.NOVICE,
    isFirstLoad: true
  };
  
  // 经验条显示状态
  private barVisible = true;
  
  // 已解锁文献集合
  private unlockedPapers: Set<string> = new Set();
  
  // 已完成的文献集合（用于追踪首次完成）
  private completedPapers: Set<string> = new Set();
  
  // 保存防抖定时器（批量动画期间减少 localStorage 写入）
  private saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  
  // 防抖延迟（毫秒）
  private readonly SAVE_DEBOUNCE_MS = 300;
  
  // 事件监听是否已绑定（防止 initialize 被重复调用导致重复绑定）
  private eventListenersBound = false;
  
  // 调试模式：题目无需解锁
  private debugUnlockAll = false;
  
  /**
   * 私有构造函数（单例模式）
   */
  private constructor() {
    this.loadProgress();
    this.loadBarVisibility();
    this.loadDebugUnlock();
  }
  
  /**
   * 获取单例实例
   */
  public static getInstance(): ExperienceManager {
    if (!ExperienceManager.instance) {
      ExperienceManager.instance = new ExperienceManager();
    }
    return ExperienceManager.instance;
  }
  
  /**
   * 初始化（设置事件总线）
   */
  public initialize(eventBus: Emitter<Events>): void {
    this.eventBus = eventBus;
    this.progress.isFirstLoad = false;
    this.emitExpChanged(0);
    if (!this.eventListenersBound) {
      this.setupEventListeners();
      this.eventListenersBound = true;
    }
  }

  /**
   * 设置事件监听
   */
  private setupEventListeners(): void {
    if (!this.eventBus) return;

    // 监听经验球吸收事件，逐球增加经验
    this.eventBus.on('progression:exp:orb:absorbed', (data) => {
      this.addExp(data.denomination);
    });
  }
  
  /**
   * 加载玩家进度
   */
  private loadProgress(): void {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PROGRESS);
      if (saved) {
        const data = JSON.parse(saved) as Partial<PlayerProgress> & { completedPapers?: string[] };
        this.progress = {
          currentExp: data.currentExp ?? 0,
          currentLevel: (data.currentLevel as PlayerLevel) ?? PlayerLevel.NOVICE,
          isFirstLoad: false
        };
        // 恢复已完成文献记录
        if (data.completedPapers) {
          this.completedPapers = new Set(data.completedPapers);
        }
        // 确保等级与经验一致
        this.progress.currentLevel = calculateLevel(this.progress.currentExp);
      }
    } catch (error) {
      console.warn('[ExperienceManager] 加载进度失败:', error);
      this.resetProgress();
    }
  }
  
  /**
   * 保存玩家进度
   */
  private saveProgress(): void {
    try {
      const data = {
        ...this.progress,
        completedPapers: Array.from(this.completedPapers)
      };
      localStorage.setItem(STORAGE_KEY_PROGRESS, JSON.stringify(data));
    } catch (error) {
      console.warn('[ExperienceManager] 保存进度失败:', error);
    }
  }

  /**
   * 防抖保存玩家进度
   * 在经验球动画等批量场景中减少 localStorage 写入次数
   */
  private scheduleSaveProgress(): void {
    if (this.saveDebounceTimer) {
      clearTimeout(this.saveDebounceTimer);
    }
    this.saveDebounceTimer = setTimeout(() => {
      this.saveProgress();
      this.saveDebounceTimer = null;
    }, this.SAVE_DEBOUNCE_MS);
  }
  
  /**
   * 加载经验条显示状态
   */
  private loadBarVisibility(): void {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_BAR_VISIBLE);
      if (saved !== null) {
        this.barVisible = saved === 'true';
      }
    } catch (error) {
      console.warn('[ExperienceManager] 加载经验条状态失败:', error);
    }
  }
  
  /**
   * 保存经验条显示状态
   */
  private saveBarVisibility(): void {
    try {
      localStorage.setItem(STORAGE_KEY_BAR_VISIBLE, String(this.barVisible));
    } catch (error) {
      console.warn('[ExperienceManager] 保存经验条状态失败:', error);
    }
  }
  
  /**
   * 获取当前经验值
   */
  public getCurrentExp(): number {
    return this.progress.currentExp;
  }
  
  /**
   * 获取当前等级
   */
  public getCurrentLevel(): PlayerLevel {
    return this.progress.currentLevel;
  }
  
  /**
   * 获取当前等级名称
   */
  public getCurrentLevelName(): string {
    return getLevelConfig(this.progress.currentLevel).name;
  }
  
  /**
   * 获取等级进度百分比
   */
  public getProgressPercent(): number {
    return calculateProgressPercent(this.progress.currentExp);
  }
  
  /**
   * 获取升到下一级所需经验
   */
  public getNextLevelThreshold(): number {
    return getNextLevelThreshold(this.progress.currentLevel);
  }
  
  /**
   * 获取当前等级起始经验
   */
  public getLevelStartExp(): number {
    return getLevelStartExp(this.progress.currentLevel);
  }
  
  /**
   * 添加经验值
   */
  public addExp(amount: number, source?: string): void {
    if (amount <= 0) return;
    
    const oldExp = this.progress.currentExp;
    const oldLevel = this.progress.currentLevel;
    
    this.progress.currentExp += amount;
    this.progress.currentLevel = calculateLevel(this.progress.currentExp);
    
    this.scheduleSaveProgress();
    this.emitExpChanged(amount);
    
    // 检查等级提升
    const levelUpInfo = getLevelUpInfo(oldExp, this.progress.currentExp);
    if (levelUpInfo) {
      this.emitLevelUp(levelUpInfo.oldLevel, levelUpInfo.newLevel);
    }
    
    console.log(`[ExperienceManager] 获得经验 +${amount}${source ? ` (${source})` : ''}，当前: ${this.progress.currentExp} EXP`);
  }
  
  /**
   * 设置经验值（用于调试）
   */
  public setExp(exp: number): void {
    const oldExp = this.progress.currentExp;
    const oldLevel = this.progress.currentLevel;
    
    this.progress.currentExp = Math.max(0, exp);
    this.progress.currentLevel = calculateLevel(this.progress.currentExp);
    
    this.saveProgress();
    this.emitExpChanged(exp - oldExp);
    
    const levelUpInfo = getLevelUpInfo(oldExp, this.progress.currentExp);
    if (levelUpInfo) {
      this.emitLevelUp(levelUpInfo.oldLevel, levelUpInfo.newLevel);
    }
    
    console.log(`[ExperienceManager] 经验值已设置为 ${this.progress.currentExp}`);
  }
  
  /**
   * 设置等级（用于调试）
   */
  public setLevel(level: PlayerLevel): void {
    const oldLevel = this.progress.currentLevel;
    const levelStartExp = getLevelStartExp(level);
    
    this.progress.currentLevel = level;
    this.progress.currentExp = levelStartExp;
    
    this.saveProgress();
    this.emitExpChanged(0);
    
    if (level > oldLevel) {
      this.emitLevelUp(oldLevel, level);
    }
    
    console.log(`[ExperienceManager] 等级已设置为 ${getLevelConfig(level).name} (Lv.${level})`);
  }
  
  /**
   * 根据答题得分发放经验
   */
  public awardExpFromScore(score: number, source?: string): number {
    const exp = calculateExpFromScore(score);
    if (exp > 0) {
      this.addExp(exp, source || `答题得分 ${score.toFixed(1)}`);
    }
    return exp;
  }
  
  /**
   * 文献完成奖励（按难度分档）
   * @param paperId 文献ID
   * @param difficulty 文献难度（novice/apprentice/master）
   * @param totalPapers 文献总数（用于判断是否触发全文献成就）
   */
  public awardPaperCompletionBonus(paperId: string, difficulty: string = 'novice', totalPapers: number = 10): void {
    // 根据难度给予不同奖励
    let bonus: number;
    switch (difficulty) {
      case 'master':
        bonus = PAPER_COMPLETION_BONUS_MASTER;
        break;
      case 'apprentice':
        bonus = PAPER_COMPLETION_BONUS_APPRENTICE;
        break;
      case 'novice':
      default:
        bonus = PAPER_COMPLETION_BONUS_NOVICE;
        break;
    }
    
    this.addExp(bonus, `完成文献: ${paperId}`);
    
    // 记录完成状态
    this.completedPapers.add(paperId);
    
    // 检查是否完成全部文献
    if (this.completedPapers.size >= totalPapers) {
      this.addExp(ALL_PAPERS_COMPLETION_BONUS, '达成成就：全文献完成');
    }
    
    this.scheduleSaveProgress();
  }
  
  /**
   * 检查玩家是否可以访问文献
   */
  public canAccessPaper(requiredLevel: number = DEFAULT_PAPER_REQUIRED_LEVEL): boolean {
    if (this.debugUnlockAll) return true;
    return this.progress.currentLevel >= requiredLevel;
  }
  
  /**
   * 获取调试解锁模式状态
   */
  public isDebugUnlockAll(): boolean {
    return this.debugUnlockAll;
  }
  
  /**
   * 设置调试解锁模式（题目无需解锁）
   */
  public setDebugUnlockAll(enabled: boolean): void {
    this.debugUnlockAll = enabled;
    this.saveDebugUnlock();
    this.eventBus?.emit('progression:debug:unlock:changed', enabled);
    console.log(`[ExperienceManager] 调试解锁模式已${enabled ? '开启' : '关闭'}`);
  }
  
  /**
   * 切换调试解锁模式
   */
  public toggleDebugUnlockAll(): void {
    this.setDebugUnlockAll(!this.debugUnlockAll);
  }
  
  /**
   * 加载调试解锁模式状态
   */
  private loadDebugUnlock(): void {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DEBUG_UNLOCK);
      if (saved !== null) {
        this.debugUnlockAll = saved === 'true';
      }
    } catch (error) {
      console.warn('[ExperienceManager] 加载调试解锁状态失败:', error);
    }
  }
  
  /**
   * 保存调试解锁模式状态
   */
  private saveDebugUnlock(): void {
    try {
      localStorage.setItem(STORAGE_KEY_DEBUG_UNLOCK, String(this.debugUnlockAll));
    } catch (error) {
      console.warn('[ExperienceManager] 保存调试解锁状态失败:', error);
    }
  }
  
  /**
   * 获取经验条显示状态
   */
  public isBarVisible(): boolean {
    return this.barVisible;
  }
  
  /**
   * 切换经验条显示
   */
  public toggleBar(): void {
    this.barVisible = !this.barVisible;
    this.saveBarVisibility();
    this.eventBus?.emit('progression:bar:toggle', this.barVisible);
    console.log(`[ExperienceManager] 经验条已${this.barVisible ? '显示' : '隐藏'}`);
  }
  
  /**
   * 设置经验条显示状态
   */
  public setBarVisible(visible: boolean): void {
    if (this.barVisible !== visible) {
      this.barVisible = visible;
      this.saveBarVisibility();
      this.eventBus?.emit('progression:bar:toggle', this.barVisible);
    }
  }
  
  /**
   * 重置所有进度
   */
  public resetProgress(): void {
    this.progress = {
      currentExp: 0,
      currentLevel: PlayerLevel.NOVICE,
      isFirstLoad: true
    };
    this.unlockedPapers.clear();
    this.completedPapers.clear();
    this.saveProgress();
    this.emitExpChanged(0);
    console.log('[ExperienceManager] 进度已重置');
  }
  
  /**
   * 强制立即保存进度（用于页面卸载等场景）
   */
  public flushSave(): void {
    if (this.saveDebounceTimer) {
      clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    this.saveProgress();
  }

  /**
   * 获取完整状态（用于UI展示）
   */
  public getState(): ExpChangedData {
    return {
      currentExp: this.progress.currentExp,
      delta: 0,
      currentLevel: this.progress.currentLevel,
      nextLevelThreshold: this.getNextLevelThreshold(),
      progressPercent: this.getProgressPercent()
    };
  }
  
  /**
   * 发送经验变化事件
   */
  private emitExpChanged(delta: number): void {
    if (!this.eventBus) return;
    
    const data: ExpChangedData = {
      currentExp: this.progress.currentExp,
      delta,
      currentLevel: this.progress.currentLevel,
      nextLevelThreshold: this.getNextLevelThreshold(),
      progressPercent: this.getProgressPercent()
    };
    
    this.eventBus.emit('progression:exp:changed', data);
  }
  
  /**
   * 发送等级提升事件
   */
  private emitLevelUp(oldLevel: PlayerLevel, newLevel: PlayerLevel): void {
    if (!this.eventBus) return;
    
    const data: LevelUpData = {
      oldLevel,
      newLevel,
      newLevelName: getLevelConfig(newLevel).name
    };
    
    this.eventBus.emit('progression:level:up', data);
    console.log(`[ExperienceManager] 等级提升！${getLevelConfig(oldLevel).name} → ${getLevelConfig(newLevel).name}`);
  }
  
  /**
   * 销毁单例（用于测试）
   */
  public static destroy(): void {
    ExperienceManager.instance = null;
  }
}

/**
 * 便捷函数：获取经验管理器实例
 */
export function getExperienceManager(): ExperienceManager {
  return ExperienceManager.getInstance();
}
