/**
 * 玩家成长系统类型定义
 * 
 * 等级与经验系统核心类型
 */

/**
 * 玩家等级枚举
 */
export enum PlayerLevel {
  /** 业余 - 初始等级 */
  NOVICE = 1,
  /** 学徒 - 中级等级 */
  APPRENTICE = 2,
  /** 大师 - 高级等级 */
  MASTER = 3
}

/**
 * 等级信息配置
 */
export interface LevelConfig {
  /** 等级数值 */
  level: PlayerLevel;
  /** 等级名称 */
  name: string;
  /** 所需最低经验值 */
  threshold: number;
  /** 图标标识符 */
  icon: string;
  /** 主题色 */
  color: string;
}

/**
 * 经验奖励配置
 */
export interface ExpRewardConfig {
  /** 最低得分 */
  minScore: number;
  /** 最高得分（-1表示无上限） */
  maxScore: number;
  /** 获得经验值 */
  exp: number;
  /** 描述 */
  label: string;
}

/**
 * 玩家进度数据
 */
export interface PlayerProgress {
  /** 当前经验值 */
  currentExp: number;
  /** 当前等级 */
  currentLevel: PlayerLevel;
  /** 是否首次加载 */
  isFirstLoad: boolean;
}

/**
 * 经验变化事件数据
 */
export interface ExpChangedData {
  /** 当前经验值 */
  currentExp: number;
  /** 变化量 */
  delta: number;
  /** 当前等级 */
  currentLevel: PlayerLevel;
  /** 下一级所需经验 */
  nextLevelThreshold: number;
  /** 当前等级进度百分比（0-100） */
  progressPercent: number;
}

/**
 * 等级提升事件数据
 */
export interface LevelUpData {
  /** 旧等级 */
  oldLevel: PlayerLevel;
  /** 新等级 */
  newLevel: PlayerLevel;
  /** 新等级名称 */
  newLevelName: string;
}

/**
 * 文献解锁事件数据
 */
export interface PaperUnlockedData {
  /** 解锁的文献ID列表 */
  paperIds: string[];
  /** 触发解锁的等级 */
  level: PlayerLevel;
}

/**
 * 经验条显示配置
 */
export interface ExperienceBarConfig {
  /** 是否可见 */
  visible: boolean;
  /** 宽度（像素） */
  width: number;
  /** 位置 */
  position: {
    bottom: number;
    right: number;
  };
}

/**
 * 经验球面值类型
 */
export type ExpOrbDenomination = 1 | 10 | 100 | 1000;

/**
 * 经验球配置
 */
export interface ExpOrbConfig {
  /** 面值 */
  denomination: ExpOrbDenomination;
  /** 颜色（十六进制） */
  color: string;
  /** 发光色 */
  glowColor: string;
  /** 尺寸（像素） */
  size: number;
  /** 标签（千/百/十/一） */
  label: string;
}

/**
 * 经验动画触发数据
 */
export interface ExpAnimationData {
  /** 获得的经验总数 */
  amount: number;
  /** 来源描述 */
  source?: string;
  /** 源元素位置（用于确定动画起点） */
  sourceRect: DOMRect;
}

/**
 * 经验条状态
 */
export interface ExperienceBarState {
  /** 当前经验值 */
  currentExp: number;
  /** 当前等级 */
  currentLevel: PlayerLevel;
  /** 当前等级名称 */
  levelName: string;
  /** 当前等级最低经验（起始） */
  levelStartExp: number;
  /** 下一级所需经验 */
  nextLevelExp: number;
  /** 当前等级进度百分比 */
  progressPercent: number;
  /** 是否可见 */
  visible: boolean;
}
