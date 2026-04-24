/**
 * 玩家成长系统常量配置
 * 
 * 集中管理所有等级与经验相关常量，便于后续调整
 */

import { PlayerLevel, type LevelConfig, type ExpRewardConfig } from './types.js';

// =====================================================
// 等级配置
// =====================================================

/** 等级配置映射表 */
export const LEVEL_CONFIG_MAP: Record<PlayerLevel, LevelConfig> = {
  [PlayerLevel.NOVICE]: {
    level: PlayerLevel.NOVICE,
    name: '业余',
    threshold: 0,
    icon: 'brush',
    color: '#8B7355'
  },
  [PlayerLevel.APPRENTICE]: {
    level: PlayerLevel.APPRENTICE,
    name: '学徒',
    threshold: 1000,
    icon: 'scroll',
    color: '#DAA520'
  },
  [PlayerLevel.MASTER]: {
    level: PlayerLevel.MASTER,
    name: '大师',
    threshold: 3000,
    icon: 'dougong',
    color: '#FFD700'
  }
};

/** 最大等级 */
export const MAX_LEVEL = PlayerLevel.MASTER;

/** 最小等级 */
export const MIN_LEVEL = PlayerLevel.NOVICE;

// =====================================================
// 经验奖励配置
// =====================================================

/** 答题经验奖励配置（按得分区间） */
export const EXP_REWARD_RULES: ExpRewardConfig[] = [
  { minScore: 90, maxScore: 100, exp: 150, label: '优秀' },
  { minScore: 70, maxScore: 89, exp: 100, label: '良好' },
  { minScore: 50, maxScore: 69, exp: 60, label: '及格' },
  { minScore: 0, maxScore: 49, exp: 30, label: '不及格' }
];

/** 文献全部完成额外奖励 */
export const PAPER_COMPLETION_BONUS = 200;

/** 首次答题基础经验（保底） */
export const BASE_EXP_REWARD = 10;

// =====================================================
// 经验条UI配置
// =====================================================

/** 经验条默认配置 */
export const EXP_BAR_DEFAULT_CONFIG = {
  visible: true,
  width: 160,
  position: {
    bottom: 148,  // 摄像头预览上方 (120 + 20 + 8)
    right: 20
  }
};

/** 经验条高度 */
export const EXP_BAR_HEIGHT = 36;

/** 经验条圆角 */
export const EXP_BAR_BORDER_RADIUS = 8;

// =====================================================
// 持久化配置
// =====================================================

/** localStorage 键前缀 */
export const STORAGE_KEY_PREFIX = 'fathom_progression_';

/** 玩家进度存储键 */
export const STORAGE_KEY_PROGRESS = `${STORAGE_KEY_PREFIX}progress`;

/** 经验条显示状态存储键 */
export const STORAGE_KEY_BAR_VISIBLE = `${STORAGE_KEY_PREFIX}bar_visible`;

// =====================================================
// 文献等级要求
// =====================================================

/** 默认文献所需等级 */
export const DEFAULT_PAPER_REQUIRED_LEVEL = PlayerLevel.NOVICE;

/** 文献难度等级映射 */
export const PAPER_DIFFICULTY_LEVELS = {
  novice: PlayerLevel.NOVICE,
  apprentice: PlayerLevel.APPRENTICE,
  master: PlayerLevel.MASTER
} as const;
