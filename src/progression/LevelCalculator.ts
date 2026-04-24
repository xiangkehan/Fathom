/**
 * 等级计算器
 * 
 * 纯函数工具类，负责经验值与等级之间的转换计算
 * 无状态、无副作用，便于单元测试
 */

import { PlayerLevel, type LevelConfig } from './types.js';
import { LEVEL_CONFIG_MAP, MAX_LEVEL, EXP_REWARD_RULES, BASE_EXP_REWARD } from './constants.js';

/**
 * 根据经验值计算当前等级
 * @param exp 当前经验值
 * @returns 当前等级
 */
export function calculateLevel(exp: number): PlayerLevel {
  const levels = Object.values(LEVEL_CONFIG_MAP)
    .sort((a, b) => b.threshold - a.threshold);
  
  for (const levelConfig of levels) {
    if (exp >= levelConfig.threshold) {
      return levelConfig.level;
    }
  }
  
  return PlayerLevel.NOVICE;
}

/**
 * 获取等级配置
 * @param level 等级
 * @returns 等级配置
 */
export function getLevelConfig(level: PlayerLevel): LevelConfig {
  return LEVEL_CONFIG_MAP[level];
}

/**
 * 获取当前等级的起始经验值
 * @param level 等级
 * @returns 该等级最低经验值
 */
export function getLevelStartExp(level: PlayerLevel): number {
  return LEVEL_CONFIG_MAP[level].threshold;
}

/**
 * 获取升到下一级所需的经验值
 * @param level 当前等级
 * @returns 下一级所需经验（如果已是最高级则返回-1）
 */
export function getNextLevelThreshold(level: PlayerLevel): number {
  if (level >= MAX_LEVEL) {
    return -1;
  }
  return LEVEL_CONFIG_MAP[(level + 1) as PlayerLevel].threshold;
}

/**
 * 计算当前等级进度百分比
 * @param exp 当前经验值
 * @returns 进度百分比（0-100）
 */
export function calculateProgressPercent(exp: number): number {
  const currentLevel = calculateLevel(exp);
  const levelStart = getLevelStartExp(currentLevel);
  const nextThreshold = getNextLevelThreshold(currentLevel);
  
  // 如果已是最高级，始终返回100%
  if (nextThreshold === -1) {
    return 100;
  }
  
  const levelRange = nextThreshold - levelStart;
  const currentInLevel = exp - levelStart;
  
  return Math.min(100, Math.max(0, (currentInLevel / levelRange) * 100));
}

/**
 * 计算获得的经验值对应的等级变化
 * @param oldExp 原经验值
 * @param newExp 新经验值
 * @returns 是否发生等级提升
 */
export function checkLevelUp(oldExp: number, newExp: number): boolean {
  const oldLevel = calculateLevel(oldExp);
  const newLevel = calculateLevel(newExp);
  return newLevel > oldLevel;
}

/**
 * 获取等级提升信息
 * @param oldExp 原经验值
 * @param newExp 新经验值
 * @returns 等级提升数据，如果没有提升则返回null
 */
export function getLevelUpInfo(oldExp: number, newExp: number): { oldLevel: PlayerLevel; newLevel: PlayerLevel } | null {
  const oldLevel = calculateLevel(oldExp);
  const newLevel = calculateLevel(newExp);
  
  if (newLevel > oldLevel) {
    return { oldLevel, newLevel };
  }
  
  return null;
}

/**
 * 根据得分计算获得的经验值
 * @param score 答题得分（0-100）
 * @returns 获得的经验值
 */
export function calculateExpFromScore(score: number): number {
  // 确保得分在有效范围内
  const clampedScore = Math.max(0, Math.min(100, score));
  
  // 查找匹配的奖励规则
  for (const rule of EXP_REWARD_RULES) {
    if (clampedScore >= rule.minScore && clampedScore <= rule.maxScore) {
      return rule.exp;
    }
  }
  
  return BASE_EXP_REWARD;
}
