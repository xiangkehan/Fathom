/**
 * 罗盘工具
 * 
 * 显示方位角度，支持锁定
 * 捏合锁定当前角度
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { ToolType, CompassMeasurement } from './types.js';
import { DIRECTIONS } from './config.js';
import { Z_LAYER_TOOL_MEASUREMENT } from '../src/config/index.js';

/**
 * 罗盘工具配置
 */
interface CompassToolConfig {
  /** 事件总线 */
  eventBus: Emitter<Events>;
  /** 角度锁定回调 */
  onAngleLocked?: (measurement: CompassMeasurement) => void;
}

/**
 * 罗盘工具状态
 */
enum CompassState {
  IDLE = 'idle',       // 空闲
  MEASURING = 'measuring', // 测量中（实时显示）
  LOCKED = 'locked'    // 已锁定
}

/**
 * 罗盘工具类
 */
export class CompassTool {
  private type = ToolType.COMPASS;
  private state: CompassState = CompassState.IDLE;
  private config: CompassToolConfig;

  // DOM 元素
  private compassElement: HTMLElement | null = null;
  private dialElement: HTMLElement | null = null;
  private needleElement: HTMLElement | null = null;
  private displayElement: HTMLElement | null = null;

  // 当前角度
  private currentAngle: number = 0;
  private lockedMeasurement: CompassMeasurement | null = null;

  // 罗盘位置
  private position: { x: number; y: number } = { x: 0, y: 0 };

  /**
   * 构造函数
   */
  constructor(config: CompassToolConfig) {
    this.config = config;
    this.createUI();
    console.log('[CompassTool] 初始化完成');
  }

  /**
   * 激活工具
   */
  activate(): void {
    this.state = CompassState.MEASURING;
    this.showCompass();
    console.log('[CompassTool] 工具激活');
  }

  /**
   * 停用工具
   */
  deactivate(): void {
    this.state = CompassState.IDLE;
    this.hideCompass();
    this.lockedMeasurement = null;
    console.log('[CompassTool] 工具停用');
  }

  /**
   * 创建罗盘 UI
   */
  private createUI(): void {
    // 罗盘容器
    this.compassElement = document.createElement('div');
    this.compassElement.className = 'compass-tool';
    this.compassElement.style.cssText = `
      position: absolute;
      width: 180px;
      height: 180px;
      pointer-events: none;
      z-index: ${Z_LAYER_TOOL_MEASUREMENT};
      display: none;
    `;

    // 罗盘表盘
    this.dialElement = document.createElement('div');
    this.dialElement.style.cssText = `
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background: linear-gradient(145deg, #f8f5f0, #e8e4dc);
      border: 4px solid #f39c12;
      box-shadow: 
        0 0 20px rgba(243, 156, 18, 0.2),
        inset 0 0 30px rgba(0, 0, 0, 0.06);
    `;

    // 添加方位标记
    this.addDirectionMarks();

    // 罗盘指针
    this.needleElement = document.createElement('div');
    this.needleElement.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      width: 4px;
      height: 70%;
      transform: translate(-50%, -50%) rotate(0deg);
      transform-origin: center;
      transition: transform 0.3s ease;
    `;

    // 指针北端（红色）
    const northEnd = document.createElement('div');
    northEnd.style.cssText = `
      position: absolute;
      top: 0;
      left: 50%;
      width: 0;
      height: 0;
      transform: translateX(-50%);
      border-left: 8px solid transparent;
      border-right: 8px solid transparent;
      border-bottom: 60px solid #e74c3c;
    `;

    // 指针南端（白色）
    const southEnd = document.createElement('div');
    southEnd.style.cssText = `
      position: absolute;
      bottom: 0;
      left: 50%;
      width: 0;
      height: 0;
      transform: translateX(-50%);
      border-left: 8px solid transparent;
      border-right: 8px solid transparent;
      border-top: 60px solid #4a5c66;
    `;

    // 中心点
    const center = document.createElement('div');
    center.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      width: 12px;
      height: 12px;
      background: #f39c12;
      border-radius: 50%;
      transform: translate(-50%, -50%);
      box-shadow: 0 0 10px rgba(243, 156, 18, 0.5);
    `;

    this.needleElement.appendChild(northEnd);
    this.needleElement.appendChild(southEnd);
    this.needleElement.appendChild(center);

    // 角度显示
    this.displayElement = document.createElement('div');
    this.displayElement.style.cssText = `
      position: absolute;
      bottom: -40px;
      left: 50%;
      transform: translateX(-50%);
       background: rgba(245, 242, 235, 0.95);
       padding: 8px 12px;
       border-radius: 6px;
       color: #2c3e50;
       font-size: 14px;
      font-family: monospace;
      text-align: center;
      white-space: nowrap;
      border: 1px solid #f39c12;
    `;

    // 组装罗盘
    this.compassElement.appendChild(this.dialElement);
    this.compassElement.appendChild(this.needleElement);
    this.compassElement.appendChild(this.displayElement);

    // 添加到 body
    document.body.appendChild(this.compassElement);
  }

  /**
   * 添加方位标记
   */
  private addDirectionMarks(): void {
    if (!this.dialElement) return;

    DIRECTIONS.forEach(dir => {
      const mark = document.createElement('div');
      const angle = dir.angle;
      const rad = (angle - 90) * (Math.PI / 180); // -90 是因为 0 度在右侧
      const radius = 70; // 距离中心的距离
      const x = Math.cos(rad) * radius + 90; // 90 是中心偏移
      const y = Math.sin(rad) * radius + 90;

      mark.style.cssText = `
        position: absolute;
        left: ${x}px;
        top: ${y}px;
        transform: translate(-50%, -50%);
        color: ${dir.angle === 0 ? '#e74c3c' : 'rgba(44, 62, 80, 0.7)'};
        font-size: ${dir.angle === 0 ? '16px' : '12px'};
        font-weight: ${dir.angle === 0 ? 'bold' : 'normal'};
      `;

      mark.textContent = dir.symbol;
      this.dialElement!.appendChild(mark);
    });
  }

  /**
   * 显示罗盘
   */
  private showCompass(): void {
    if (this.compassElement) {
      this.compassElement.style.display = 'block';
    }
  }

  /**
   * 隐藏罗盘
   */
  private hideCompass(): void {
    if (this.compassElement) {
      this.compassElement.style.display = 'none';
    }
  }

  /**
   * 更新罗盘位置
   */
  updatePosition(position: { x: number; y: number }): void {
    this.position = position;

    if (this.compassElement) {
      const size = 180;
      this.compassElement.style.left = `${position.x - size / 2}px`;
      this.compassElement.style.top = `${position.y - size / 2}px`;
    }
  }

  /**
   * 更新角度
   */
  updateAngle(angle: number): void {
    if (this.state === CompassState.LOCKED) return;

    // 标准化角度为 0-360
    this.currentAngle = ((angle % 360) + 360) % 360;

    // 更新指针
    if (this.needleElement) {
      this.needleElement.style.transform = `translate(-50%, -50%) rotate(${-this.currentAngle}deg)`;
    }

    // 更新显示
    this.updateDisplay();
  }

  /**
   * 根据手部位置计算角度
   */
  calculateAngleFromHand(handPosition: { x: number; y: number }): void {
    // 使用罗盘中心作为参考点
    const dx = handPosition.x - this.position.x;
    const dy = handPosition.y - this.position.y;

    // 计算角度（0度为北，顺时针增加）
    let angle = Math.atan2(dx, -dy) * (180 / Math.PI);
    angle = ((angle % 360) + 360) % 360;

    this.updateAngle(angle);
  }

  /**
   * 更新显示
   */
  private updateDisplay(): void {
    if (!this.displayElement) return;

    const direction = this.getDirectionText(this.currentAngle);
    const lockedIndicator = this.state === CompassState.LOCKED ? '🔒 ' : '';

    this.displayElement.innerHTML = `
      ${lockedIndicator}<span style="color: #f39c12; font-size: 18px;">${Math.round(this.currentAngle)}°</span>
      <br/>
      <span style="color: #bdc3c7; font-size: 12px;">${direction}</span>
    `;
  }

  /**
   * 获取方位文字
   */
  private getDirectionText(angle: number): string {
    // 找到最接近的方位
    let closest = DIRECTIONS[0];
    let minDiff = Math.abs(angle - closest.angle);

    for (const dir of DIRECTIONS) {
      const diff = Math.abs(angle - dir.angle);
      if (diff < minDiff) {
        minDiff = diff;
        closest = dir;
      }
    }

    return closest.name;
  }

  /**
   * 锁定角度
   */
  lockAngle(): void {
    if (this.state !== CompassState.MEASURING) return;

    this.state = CompassState.LOCKED;

    this.lockedMeasurement = {
      angle: this.currentAngle,
      direction: this.getDirectionText(this.currentAngle),
      locked: true,
      timestamp: Date.now()
    };

    // 触发回调
    if (this.config.onAngleLocked) {
      this.config.onAngleLocked(this.lockedMeasurement);
    }

    // 发送事件
    this.config.eventBus.emit('measure:compass', {
      tool: ToolType.COMPASS,
      measurement: this.lockedMeasurement
    });

    // 更新显示
    this.updateDisplay();

    // 视觉反馈
    this.animateLock();

    console.log('[CompassTool] 角度已锁定:', this.currentAngle);
  }

  /**
   * 解锁角度
   */
  unlockAngle(): void {
    if (this.state !== CompassState.LOCKED) return;

    this.state = CompassState.MEASURING;
    this.lockedMeasurement = null;

    this.updateDisplay();

    console.log('[CompassTool] 角度已解锁');
  }

  /**
   * 锁定动画
   */
  private animateLock(): void {
    if (!this.compassElement) return;

    // 边框闪烁效果
    this.compassElement.animate([
      { border: '4px solid #f39c12' },
      { border: '4px solid #e74c3c' },
      { border: '4px solid #f39c12' }
    ], {
      duration: 600,
      iterations: 2
    });

    // 缩放效果
    this.compassElement.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.05)' },
      { transform: 'scale(1)' }
    ], {
      duration: 300,
      easing: 'ease-out'
    });
  }

  /**
   * 获取工具类型
   */
  getType(): ToolType {
    return this.type;
  }

  /**
   * 获取当前状态
   */
  getState(): CompassState {
    return this.state;
  }

  /**
   * 获取当前角度
   */
  getCurrentAngle(): number {
    return this.currentAngle;
  }

  /**
   * 获取锁定的测量
   */
  getLockedMeasurement(): CompassMeasurement | null {
    return this.lockedMeasurement;
  }

  /**
   * 销毁工具
   */
  destroy(): void {
    this.deactivate();

    if (this.compassElement && this.compassElement.parentNode) {
      this.compassElement.parentNode.removeChild(this.compassElement);
    }

    console.log('[CompassTool] 已销毁');
  }
}
