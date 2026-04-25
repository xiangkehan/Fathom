/**
 * 玩家成长系统常量配置
 * 
 * 集中管理所有等级与经验相关常量，便于后续调整
 */

import { PlayerLevel, type LevelConfig, type ExpRewardConfig } from './types.js';
import { darkenColor } from './ColorUtils.js';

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

/** 拍照题完成经验奖励 */
export const CAMERA_COMPLETION_EXP = 80;

/** 素描题完成经验奖励 */
export const SKETCH_COMPLETION_EXP = 100;

/** 经验条 DOM 元素 ID（供动画器等全局查询使用） */
export const EXP_BAR_ELEMENT_ID = 'experience-bar';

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

// =====================================================
// 经验球动画配置（参考塞尔达传说卢比颜色系统）
// =====================================================

/** 经验球面值类型 */
export const EXP_ORB_DENOMINATIONS = [1, 10, 100, 1000] as const;

/** 经验球颜色配置（卢比颜色系统）
 * 绿 = 1（经典卢比绿）
 * 蓝 = 10（经典卢比蓝）
 * 红 = 100（经典卢比红）
 * 金 = 1000（经典卢比金）
 */
export const EXP_ORB_CONFIG: Record<number, { color: string; darkColor: string; glowColor: string; size: number; label: string }> = {
  1:    { color: '#00C853', darkColor: darkenColor('#00C853', 40),  glowColor: 'rgba(0, 200, 83, 0.6)',  size: 14, label: '一' },
  10:   { color: '#2979FF', darkColor: darkenColor('#2979FF', 40),  glowColor: 'rgba(41, 121, 255, 0.6)', size: 18, label: '十' },
  100:  { color: '#FF1744', darkColor: darkenColor('#FF1744', 40),  glowColor: 'rgba(255, 23, 68, 0.6)',  size: 22, label: '百' },
  1000: { color: '#FFD600', darkColor: darkenColor('#FFD600', 40),  glowColor: 'rgba(255, 214, 0, 0.6)',  size: 26, label: '千' }
};

/** 经验球动画参数 */
export const EXP_ORB_ANIMATION = {
  /** 飘升数字持续时间（毫秒） */
  numberRiseDuration: 1000,
  /** 飘升数字上移距离（像素） */
  numberRiseDistance: 60,
  /** 经验球发射间隔（毫秒） */
  orbLaunchInterval: 120,
  /** 经验球飞行持续时间（毫秒） */
  orbFlightDuration: 900,
  /** 经验球散开半径（像素） */
  orbScatterRadius: 40,
  /** 吸收闪烁持续时间（毫秒） */
  absorbFlashDuration: 300,
  /** 经验条吸收闪烁缩放比例 */
  absorbFlashScale: 1.06,
  /** 飘升数字显示后开始发射球的延迟比例（0-1） */
  orbLaunchDelayRatio: 0.3
};

/** 音效预留接口（未来接入） */
export type ExpSoundType = 'number-rise' | 'orb-launch' | 'orb-absorb' | 'level-up';

/** 音效播放回调（初始为空实现，未来接入音频系统） */
export let playExpSound: (type: ExpSoundType) => void = () => {};

/** 设置音效播放回调 */
export function setExpSoundPlayer(player: (type: ExpSoundType) => void): void {
  playExpSound = player;
}
