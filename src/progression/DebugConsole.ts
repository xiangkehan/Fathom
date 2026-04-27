/**
 * 调试控制台
 * 
 * 在浏览器控制台提供全局调试接口
 * 用于测试和调试玩家成长系统
 */

import { ExperienceManager } from './ExperienceManager.js';
import { PlayerLevel } from './types.js';

/**
 * 调试接口类型定义
 */
interface DebugInterface {
  /** 设置经验值 */
  setExp: (exp: number) => void;
  /** 设置等级 */
  setLevel: (level: number) => void;
  /** 增加经验 */
  addExp: (amount: number) => void;
  /** 重置进度 */
  resetProgression: () => void;
  /** 获取当前状态 */
  getStatus: () => object;
  /** 切换经验条显示 */
  toggleBar: () => void;
  /** 切换调试解锁模式 */
  toggleUnlockAll: () => void;
  /** 显示帮助 */
  help: () => void;
}

/**
 * 初始化调试控制台
 * 在 window 对象上注册 __FathomDebug
 */
export function initDebugConsole(): void {
  const debug: DebugInterface = {
    /**
     * 设置经验值
     * @param exp 经验值
     * @example window.__FathomDebug.setExp(1500)
     */
    setExp(exp: number): void {
      const manager = ExperienceManager.getInstance();
      manager.setExp(exp);
      this.getStatus();
    },
    
    /**
     * 设置等级
     * @param level 等级（1=初入, 2=学徒, 3=匠人, 4=宗师）
     * @example window.__FathomDebug.setLevel(2)
     */
    setLevel(level: number): void {
      const manager = ExperienceManager.getInstance();
      if (level >= 1 && level <= 4) {
        manager.setLevel(level as PlayerLevel);
      } else {
        console.warn('[Debug] 无效等级，请输入 1-4');
      }
      this.getStatus();
    },
    
    /**
     * 增加经验
     * @param amount 经验值
     * @example window.__FathomDebug.addExp(500)
     */
    addExp(amount: number): void {
      const manager = ExperienceManager.getInstance();
      manager.addExp(amount, '调试命令');
      this.getStatus();
    },
    
    /**
     * 重置所有进度
     * @example window.__FathomDebug.resetProgression()
     */
    resetProgression(): void {
      const manager = ExperienceManager.getInstance();
      manager.resetProgress();
      this.getStatus();
    },
    
    /**
     * 获取当前状态
     * @example window.__FathomDebug.getStatus()
     */
    getStatus(): object {
      const manager = ExperienceManager.getInstance();
      const status = {
        currentExp: manager.getCurrentExp(),
        currentLevel: manager.getCurrentLevel(),
        levelName: manager.getCurrentLevelName(),
        progressPercent: manager.getProgressPercent().toFixed(1) + '%',
        nextLevelThreshold: manager.getNextLevelThreshold(),
        expToNextLevel: manager.getNextLevelThreshold() - manager.getCurrentExp(),
        barVisible: manager.isBarVisible(),
        debugUnlockAll: manager.isDebugUnlockAll()
      };
      console.table(status);
      return status;
    },
    
    /**
     * 切换经验条显示
     * @example window.__FathomDebug.toggleBar()
     */
    toggleBar(): void {
      const manager = ExperienceManager.getInstance();
      manager.toggleBar();
    },

    /**
     * 切换调试解锁模式（题目无需解锁）
     * @example window.__FathomDebug.toggleUnlockAll()
     */
    toggleUnlockAll(): void {
      const manager = ExperienceManager.getInstance();
      manager.toggleDebugUnlockAll();
      this.getStatus();
    },

    /**
     * 显示帮助信息
     * @example window.__FathomDebug.help()
     */
    help(): void {
      console.log(`
╔══════════════════════════════════════════════════════════╗
║           Fathom 调试控制台 - 帮助文档                    ║
╠══════════════════════════════════════════════════════════╣
║  window.__FathomDebug.setExp(exp)        设置经验值      ║
║  window.__FathomDebug.setLevel(level)    设置等级        ║
║    level: 1=初入, 2=学徒, 3=匠人, 4=宗师                  ║
║  window.__FathomDebug.addExp(amount)     增加经验        ║
║  window.__FathomDebug.resetProgression() 重置进度        ║
║  window.__FathomDebug.getStatus()        获取当前状态    ║
║  window.__FathomDebug.toggleBar()        切换经验条显示  ║
║  window.__FathomDebug.toggleUnlockAll()  切换解锁调试    ║
║  window.__FathomDebug.help()             显示帮助        ║
╚══════════════════════════════════════════════════════════╝
      `);
    }
  };
  
  // 注册到全局 window 对象
  (window as unknown as Record<string, unknown>).__FathomDebug = debug;
  
  console.log('[DebugConsole] 调试控制台已加载');
  console.log('提示：输入 window.__FathomDebug.help() 查看可用命令');
}
