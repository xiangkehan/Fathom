/**
 * 玩家成长系统常量配置
 * 
 * 集中管理所有等级与经验相关常量，便于后续调整
 */

import { PlayerLevel, type LevelConfig, type ExpRewardConfig } from './types.js';

// =====================================================
// 等级配置（七阶玉石体系）
// =====================================================

/** 等级配置映射表 */
export const LEVEL_CONFIG_MAP: Record<PlayerLevel, LevelConfig> = {
  [PlayerLevel.NOVICE]: {
    level: PlayerLevel.NOVICE,
    name: '初入',
    threshold: 0,
    icon: 'seedling',
    color: '#A5D6A7'
  },
  [PlayerLevel.APPRENTICE]: {
    level: PlayerLevel.APPRENTICE,
    name: '学徒',
    threshold: 1000,
    icon: 'sprout',
    color: '#66BB6A'
  },
  [PlayerLevel.CRAFTSMAN]: {
    level: PlayerLevel.CRAFTSMAN,
    name: '工匠',
    threshold: 3000,
    icon: 'compass',
    color: '#42A5F5'
  },
  [PlayerLevel.ARTISAN]: {
    level: PlayerLevel.ARTISAN,
    name: '匠人',
    threshold: 8000,
    icon: 'hammer',
    color: '#EF5350'
  },
  [PlayerLevel.EXPERT]: {
    level: PlayerLevel.EXPERT,
    name: '专家',
    threshold: 18000,
    icon: 'gem',
    color: '#AB47BC'
  },
  [PlayerLevel.MASTER]: {
    level: PlayerLevel.MASTER,
    name: '大师',
    threshold: 35000,
    icon: 'crown',
    color: '#FFA726'
  },
  [PlayerLevel.GRANDMASTER]: {
    level: PlayerLevel.GRANDMASTER,
    name: '宗师',
    threshold: 60000,
    icon: 'star',
    color: '#FFD700'
  }
};

/** 最大等级 */
export const MAX_LEVEL = PlayerLevel.GRANDMASTER;

/** 最小等级 */
export const MIN_LEVEL = PlayerLevel.NOVICE;

// =====================================================
// 经验奖励配置
// =====================================================

/** 答题经验奖励配置（按得分区间）
 * 设计理由（提高奖励以匹配七阶等级体系）：
 * - 不及格保底60（翡翠+淡青玉），鼓励参与不因挫败流失
 * - 及格给250（红玛瑙），基本认可
 * - 良好给500（紫水晶），主流区间
 * - 优秀给1000（金龙鳞），高门槛高回报
 */
export const EXP_REWARD_RULES: ExpRewardConfig[] = [
  { minScore: 90, maxScore: 100, exp: 1000, label: '优秀' },
  { minScore: 70, maxScore: 89, exp: 500, label: '良好' },
  { minScore: 50, maxScore: 69, exp: 250, label: '及格' },
  { minScore: 0, maxScore: 49, exp: 60, label: '不及格' }
];

/** 文献完成奖励（按难度分档）
 * novice     → 500（紫水晶）
 * apprentice → 1000（琥珀金龙鳞）
 * master     → 2500（2×金龙鳞+1×紫水晶）
 */
export const PAPER_COMPLETION_BONUS_NOVICE = 500;
export const PAPER_COMPLETION_BONUS_APPRENTICE = 1000;
export const PAPER_COMPLETION_BONUS_MASTER = 2500;

/** 全文献完成终极成就奖励（七彩琉璃） */
export const ALL_PAPERS_COMPLETION_BONUS = 5000;

/** 首次答题基础经验（保底） */
export const BASE_EXP_REWARD = 10;

/** 拍照题完成经验奖励（红玛瑙） */
export const CAMERA_COMPLETION_EXP = 250;

/** 素描题完成经验奖励（紫水晶） */
export const SKETCH_COMPLETION_EXP = 500;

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
// 文献等级要求（映射到七阶体系）
// =====================================================

/** 默认文献所需等级 */
export const DEFAULT_PAPER_REQUIRED_LEVEL = PlayerLevel.NOVICE;

/** 文献难度等级映射
 * novice     → 初入(Lv.1)
 * apprentice → 工匠(Lv.3)
 * master     → 专家(Lv.5)
 */
export const PAPER_DIFFICULTY_LEVELS = {
  novice: PlayerLevel.NOVICE,
  apprentice: PlayerLevel.CRAFTSMAN,
  master: PlayerLevel.EXPERT
} as const;

// =====================================================
// 经验球动画配置（七阶玉石图片系统）
// =====================================================

/** 经验球面值类型（从大到小排序，便于贪心拆分） */
export const EXP_ORB_DENOMINATIONS = [5000, 1000, 500, 250, 100, 50, 10] as const;

/** 经验球图片配置
 * 素材来源：plan/download/xp_orbs_final/
 * 使用PNG图片替代CSS渐变，呈现古风玉石质感
 */
export const EXP_ORB_CONFIG: Record<number, { image: string; size: number; label: string }> = {
  10:    { image: 'assets/xp-orbs/xp_orb_01_final.png', size: 28, label: '淡青玉' },
  50:    { image: 'assets/xp-orbs/xp_orb_02_final.png', size: 32, label: '翡翠' },
  100:   { image: 'assets/xp-orbs/xp_orb_03_final.png', size: 34, label: '蓝田玉' },
  250:   { image: 'assets/xp-orbs/xp_orb_04_final.png', size: 36, label: '红玛瑙' },
  500:   { image: 'assets/xp-orbs/xp_orb_05_final.png', size: 40, label: '紫水晶' },
  1000:  { image: 'assets/xp-orbs/xp_orb_06_final.png', size: 44, label: '金龙鳞' },
  5000:  { image: 'assets/xp-orbs/xp_orb_07_final.png', size: 48, label: '七彩琉璃' }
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
