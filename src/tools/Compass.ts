/**
 * 罗盘工具
 * 
 * 根据 AGENTS.md 规范：
 * - 双系统显示（360° + 二十四山）
 * - 红底金字配色
 * - 跟随手掌旋转
 */

import type { Landmark } from '../hand/types';
import { LandmarkIndex } from '../hand/types';

/** 二十四山名称（顺时针） */
const TWENTY_FOUR_MOUNTAINS = [
  '子', '癸', '丑', '艮', '寅', '甲',
  '卯', '乙', '辰', '巽', '巳', '丙',
  '午', '丁', '未', '坤', '申', '庚',
  '酉', '辛', '戌', '乾', '亥', '壬',
] as const;

/** 罗盘配置 */
export interface CompassConfig {
  /** 罗盘直径（像素） */
  diameter: number;
  /** 背景颜色 */
  backgroundColor: string;
  /** 文字颜色 */
  textColor: string;
  /** 指针颜色 */
  needleColor: string;
}

/** 默认配置 */
const DEFAULT_COMPASS_CONFIG: CompassConfig = {
  diameter: 200,
  backgroundColor: '#8B0000', // 深红色
  textColor: '#FFD700', // 金色
  needleColor: '#FFFFFF',
};

/** 方位结果 */
export interface DirectionResult {
  /** 角度（0-360） */
  degrees: number;
  /** 二十四山 */
  mountain: string;
  /** 方位名称 */
  direction: string;
  /** 格式化字符串 */
  formatted: string;
}

/** 罗盘状态 */
export type CompassState = 'idle' | 'active';

/** 罗盘工具 */
export class CompassTool {
  private config: CompassConfig;
  private state: CompassState = 'idle';
  private isActive = false;
  private container: HTMLDivElement | null = null;
  private needle: HTMLDivElement | null = null;
  private currentAngle = 0;
  private smoothAngle = 0;

  /** 方位变化回调 */
  private onDirectionChange?: (result: DirectionResult) => void;

  constructor(config: Partial<CompassConfig> = {}) {
    this.config = { ...DEFAULT_COMPASS_CONFIG, ...config };
  }

  /** 设置方位变化回调 */
  setOnDirectionChange(callback: (result: DirectionResult) => void): void {
    this.onDirectionChange = callback;
  }

  /** 激活工具 */
  activate(): void {
    this.isActive = true;
    this.state = 'active';
    this.createCompass();
  }

  /** 停用工具 */
  deactivate(): void {
    this.isActive = false;
    this.state = 'idle';
    this.removeCompass();
  }

  /** 更新罗盘方向 */
  updateDirection(hand: Landmark[]): void {
    if (!this.isActive || !this.needle) return;

    // 计算手掌方向（从手腕到中指MCP）
    const wrist = hand[LandmarkIndex.WRIST];
    const middleMcp = hand[LandmarkIndex.MIDDLE_MCP];

    if (!wrist || !middleMcp) return;

    // 计算角度（基于XY平面）
    const dx = middleMcp.x - wrist.x;
    const dy = middleMcp.y - wrist.y;
    let angle = Math.atan2(dy, dx) * (180 / Math.PI);

    // 转换为0-360度（北为0度）
    angle = (90 - angle + 360) % 360;

    // 平滑处理
    this.smoothAngle = this.smoothAngle * 0.7 + angle * 0.3;
    this.currentAngle = this.smoothAngle;

    // 更新指针旋转
    this.needle.style.transform = `translate(-50%, -50%) rotate(${this.currentAngle}deg)`;

    // 计算方位结果
    const result = this.calculateDirection(this.currentAngle);
    this.onDirectionChange?.(result);
  }

  /** 计算方位结果 */
  private calculateDirection(degrees: number): DirectionResult {
    // 规范化角度
    const normalizedDegrees = ((degrees % 360) + 360) % 360;

    // 计算二十四山索引（每山15度）
    const mountainIndex = Math.round(normalizedDegrees / 15) % 24;
    const mountain = TWENTY_FOUR_MOUNTAINS[mountainIndex];

    // 计算基本方位
    const direction = this.getDirectionName(normalizedDegrees);

    return {
      degrees: Math.round(normalizedDegrees),
      mountain,
      direction,
      formatted: `${Math.round(normalizedDegrees)}° ${mountain} (${direction})`,
    };
  }

  /** 获取方位名称 */
  private getDirectionName(degrees: number): string {
    const directions = [
      { name: '北', min: 337.5, max: 360 },
      { name: '北', min: 0, max: 22.5 },
      { name: '东北', min: 22.5, max: 67.5 },
      { name: '东', min: 67.5, max: 112.5 },
      { name: '东南', min: 112.5, max: 157.5 },
      { name: '南', min: 157.5, max: 202.5 },
      { name: '西南', min: 202.5, max: 247.5 },
      { name: '西', min: 247.5, max: 292.5 },
      { name: '西北', min: 292.5, max: 337.5 },
    ];

    for (const dir of directions) {
      if (degrees >= dir.min && degrees < dir.max) {
        return dir.name;
      }
    }
    return '北';
  }

  /** 创建罗盘UI */
  private createCompass(): void {
    this.container = document.createElement('div');
    this.container.className = 'compass-container';
    this.container.style.cssText = `
      position: fixed;
      bottom: 20px;
      left: 20px;
      width: ${this.config.diameter}px;
      height: ${this.config.diameter}px;
      border-radius: 50%;
      background: ${this.config.backgroundColor};
      border: 4px solid ${this.config.textColor};
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
      z-index: 50;
      display: flex;
      align-items: center;
      justify-content: center;
    `;

    // 创建刻度圈
    const tickCircle = this.createTickCircle();
    this.container.appendChild(tickCircle);

    // 创建二十四山标签
    const mountainLabels = this.createMountainLabels();
    this.container.appendChild(mountainLabels);

    // 创建指针
    this.needle = document.createElement('div');
    this.needle.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 4px;
      height: ${this.config.diameter * 0.4}px;
      background: linear-gradient(to bottom, ${this.config.needleColor} 0%, ${this.config.needleColor} 50%, transparent 50%, transparent 100%);
    `;
    this.container.appendChild(this.needle);

    // 创建中心点
    const centerDot = document.createElement('div');
    centerDot.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: ${this.config.textColor};
    `;
    this.container.appendChild(centerDot);

    // 创建数字显示
    const degreeDisplay = document.createElement('div');
    degreeDisplay.className = 'compass-degree';
    degreeDisplay.style.cssText = `
      position: absolute;
      bottom: 30px;
      left: 50%;
      transform: translateX(-50%);
      color: ${this.config.textColor};
      font-size: 14px;
      font-weight: bold;
      text-shadow: 0 1px 2px rgba(0,0,0,0.5);
    `;
    degreeDisplay.textContent = '0° 子 北';
    this.container.appendChild(degreeDisplay);

    document.body.appendChild(this.container);
  }

  /** 创建刻度圈 */
  private createTickCircle(): HTMLDivElement {
    const tickCircle = document.createElement('div');
    const radius = this.config.diameter / 2 - 20;

    // 每15度一个刻度（二十四山）
    for (let i = 0; i < 24; i++) {
      const isMajor = i % 6 === 0; // 每90度一个大刻度
      const tick = document.createElement('div');
      tick.style.cssText = `
        position: absolute;
        top: 50%;
        left: 50%;
        width: ${isMajor ? 3 : 1}px;
        height: ${isMajor ? 15 : 10}px;
        background: ${this.config.textColor};
        transform-origin: center ${radius}px;
        transform: translate(-50%, -${radius}px) rotate(${i * 15}deg);
      `;
      tickCircle.appendChild(tick);
    }

    return tickCircle;
  }

  /** 创建二十四山标签 */
  private createMountainLabels(): HTMLDivElement {
    const labelsContainer = document.createElement('div');
    const radius = this.config.diameter / 2 - 40;

    // 只显示四个主要方位的二十四山
    const mainMountains = [0, 6, 12, 18]; // 子、卯、午、酉
    const mainLabels = ['子', '卯', '午', '酉'];

    mainMountains.forEach((idx, i) => {
      const angle = (idx * 15 - 90) * (Math.PI / 180);
      const x = Math.cos(angle) * radius + this.config.diameter / 2;
      const y = Math.sin(angle) * radius + this.config.diameter / 2;

      const label = document.createElement('div');
      label.style.cssText = `
        position: absolute;
        left: ${x}px;
        top: ${y}px;
        transform: translate(-50%, -50%);
        color: ${this.config.textColor};
        font-size: 16px;
        font-weight: bold;
      `;
      label.textContent = mainLabels[i];
      labelsContainer.appendChild(label);
    });

    return labelsContainer;
  }

  /** 移除罗盘 */
  private removeCompass(): void {
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
      this.container = null;
      this.needle = null;
    }
  }

  /** 获取当前方位 */
  getDirection(): DirectionResult {
    return this.calculateDirection(this.currentAngle);
  }

  /** 获取当前状态 */
  getState(): CompassState {
    return this.state;
  }

  /** 销毁资源 */
  dispose(): void {
    this.removeCompass();
  }
}
