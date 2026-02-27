/**
 * 营造尺工具
 * 
 * 使用捏合手势进行两点测量
 * 将像素距离转换为营造尺单位（尺/寸/分）
 * 1 营造尺 = 32 cm = 100 像素（可配置）
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { Z_LAYER_TOOL_MEASUREMENT, Z_LAYER_TOOL_SNAP_INDICATOR } from '../src/config/index.js';
import {
  ToolType,
  MeasurementPoint,
  RulerMeasurement,
  ToolEventHandlers
} from './types.js';
import { YINGZAO_UNITS } from './config.js';

/**
 * 吸附点配置
 */
interface SnapPoint {
  x: number;
  y: number;
  markerId?: string;
}

/**
 * 营造尺工具配置
 */
interface RulerToolConfig {
  /** 像素到营造尺的转换系数 */
  pixelToChi: number;
  /** 事件总线 */
  eventBus: Emitter<Events>;
  /** 测量完成回调 */
  onMeasurementComplete?: (measurement: RulerMeasurement) => void;
  /** 测量更新回调 */
  onMeasurementUpdate?: (measurement: Partial<RulerMeasurement>) => void;
  /** 吸附半径（像素） */
  snapRadius?: number;
  /** 吸附点列表 */
  snapPoints?: SnapPoint[];
  /** 吸附回调 */
  onSnap?: (point: SnapPoint, index: number) => void;
}

/**
 * 营造尺工具状态
 */
enum RulerState {
  IDLE = 'idle',           // 空闲，等待第一个点
  FIRST_POINT = 'first',   // 已确定第一个点
  MEASURING = 'measuring'  // 正在测量（移动中）
}

/**
 * 营造尺工具类
 */
export class RulerTool {
  private type = ToolType.RULER;
  private state: RulerState = RulerState.IDLE;
  private config: RulerToolConfig;

  // 测量数据
  private firstPoint: MeasurementPoint | null = null;
  private secondPoint: MeasurementPoint | null = null;
  private currentMeasurement: Partial<RulerMeasurement> | null = null;

  // DOM 元素（测量线显示）
  private lineElement: HTMLElement | null = null;
  private labelElement: HTMLElement | null = null;

  // 吸附相关
  private snapPoints: SnapPoint[] = [];
  private snapRadius: number = 30;
  private snappedFirst: SnapPoint | null = null;
  private snappedSecond: SnapPoint | null = null;

  /**
   * 构造函数
   */
  constructor(config: RulerToolConfig) {
    this.config = config;
    this.snapRadius = config.snapRadius ?? 30;
    this.snapPoints = config.snapPoints ?? [];
    this.createUI();
    console.log('[RulerTool] 初始化完成');
  }

  /**
   * 设置吸附点
   */
  setSnapPoints(points: SnapPoint[]): void {
    this.snapPoints = points;
    console.log('[RulerTool] 吸附点已设置:', points.length, '个点');
  }

  /**
   * 清除吸附点
   */
  clearSnapPoints(): void {
    this.snapPoints = [];
    this.snappedFirst = null;
    this.snappedSecond = null;
  }

  /**
   * 检查点是否吸附到标记点
   */
  private checkSnap(position: { x: number; y: number }): SnapPoint | null {
    for (const point of this.snapPoints) {
      const dx = position.x - point.x;
      const dy = position.y - point.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance <= this.snapRadius) {
        return point;
      }
    }
    return null;
  }

  /**
   * 应用吸附效果（视觉反馈）
   */
  private applySnapVisual(snapPoint: SnapPoint): void {
    // 发送吸附事件，让PaperOverlay更新标记点状态
    if (snapPoint.markerId) {
      this.config.eventBus.emit('paper:marker:snap', {
        markerId: snapPoint.markerId,
        position: { x: snapPoint.x, y: snapPoint.y }
      });
    }
  }

  /**
   * 激活工具
   */
  activate(): void {
    this.state = RulerState.IDLE;
    this.firstPoint = null;
    this.secondPoint = null;
    this.currentMeasurement = null;
    console.log('[RulerTool] 工具激活');
  }

  /**
   * 停用工具
   */
  deactivate(): void {
    this.clearMeasurement();
    this.hideUI();
    console.log('[RulerTool] 工具停用');
  }

  /**
   * 创建测量线 UI
   */
  private createUI(): void {
    // 测量线
    this.lineElement = document.createElement('div');
    this.lineElement.className = 'ruler-measurement-line';
    this.lineElement.style.cssText = `
      position: absolute;
      height: 2px;
      background: linear-gradient(90deg, #3498db, #2980b9);
      transform-origin: left center;
      pointer-events: none;
      z-index: ${Z_LAYER_TOOL_MEASUREMENT};
      display: none;
      box-shadow: 0 0 4px rgba(52, 152, 219, 0.5);
    `;

    // 距离标签
    this.labelElement = document.createElement('div');
    this.labelElement.className = 'ruler-measurement-label';
    this.labelElement.style.cssText = `
      position: absolute;
      padding: 4px 8px;
      background: rgba(0, 0, 0, 0.8);
      color: #fff;
      font-size: 12px;
      border-radius: 4px;
      pointer-events: none;
      z-index: ${Z_LAYER_TOOL_SNAP_INDICATOR};
      display: none;
      white-space: nowrap;
      border: 1px solid #3498db;
    `;

    // 添加到 body（或专门的测量层）
    document.body.appendChild(this.lineElement);
    document.body.appendChild(this.labelElement);
  }

  /**
   * 捏合开始 - 确定测量点（支持吸附）
   */
  onPinchStart(position: { x: number; y: number }): void {
    // 检查是否需要吸附
    const snapPoint = this.checkSnap(position);
    const finalPosition = snapPoint ?? position;

    const point: MeasurementPoint = {
      index: this.state === RulerState.IDLE ? 0 : 1,
      screen: { x: finalPosition.x, y: finalPosition.y },
      world: { x: finalPosition.x, y: finalPosition.y, z: 0 },
      timestamp: Date.now()
    };

    if (this.state === RulerState.IDLE) {
      // 第一个点
      this.firstPoint = point;
      this.snappedFirst = snapPoint;
      
      if (snapPoint) {
        this.applySnapVisual(snapPoint);
        console.log('[RulerTool] 第一个点已吸附到标记点:', snapPoint);
      } else {
        console.log('[RulerTool] 确定第一个点:', point.screen);
      }
      
      this.state = RulerState.FIRST_POINT;
    } else if (this.state === RulerState.FIRST_POINT) {
      // 第二个点
      this.secondPoint = point;
      this.snappedSecond = snapPoint;
      
      if (snapPoint) {
        this.applySnapVisual(snapPoint);
        console.log('[RulerTool] 第二个点已吸附到标记点:', snapPoint);
      } else {
        console.log('[RulerTool] 确定第二个点:', point.screen);
      }
      
      this.completeMeasurement();
    }
  }

  /**
   * 捏合移动 - 实时更新测量线
   */
  onPinchMove(position: { x: number; y: number }): void {
    if (this.state !== RulerState.FIRST_POINT || !this.firstPoint) return;

    // 更新第二个点位置
    this.secondPoint = {
      index: 1,
      screen: { x: position.x, y: position.y },
      world: { x: position.x, y: position.y, z: 0 },
      timestamp: Date.now()
    };

    // 实时更新测量线和距离显示
    this.updateMeasurementLine();
    this.updateMeasurementLabel();
  }

  /**
   * 捏合结束
   */
  onPinchEnd(): void {
    // 如果正在测量中，不处理（等待下一次捏合）
    if (this.state === RulerState.MEASURING) {
      this.state = RulerState.FIRST_POINT;
    }
  }

  /**
   * 完成测量
   */
  private completeMeasurement(): void {
    if (!this.firstPoint || !this.secondPoint) return;

    // 计算距离
    const pixelDistance = this.calculatePixelDistance(
      this.firstPoint.screen,
      this.secondPoint.screen
    );

    // 转换为营造尺
    const yingzaoDistance = this.pixelToYingzao(pixelDistance);

    // 构建测量结果
    const measurement: RulerMeasurement = {
      start: this.firstPoint,
      end: this.secondPoint,
      pixelDistance,
      yingzaoDistance
    };

    this.currentMeasurement = measurement;

    // 触发完成回调
    if (this.config.onMeasurementComplete) {
      this.config.onMeasurementComplete(measurement);
    }

    // 发送事件
    this.config.eventBus.emit('measure:complete', {
      tool: ToolType.RULER,
      result: measurement
    });

    console.log('[RulerTool] 测量完成:', measurement.yingzaoDistance);

    // 重置状态，准备下一次测量
    this.reset();
  }

  /**
   * 更新测量线显示
   */
  private updateMeasurementLine(): void {
    if (!this.firstPoint || !this.secondPoint || !this.lineElement) return;

    const start = this.firstPoint.screen;
    const end = this.secondPoint.screen;

    // 计算线的长度和角度
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);

    // 更新线的样式
    this.lineElement.style.display = 'block';
    this.lineElement.style.left = `${start.x}px`;
    this.lineElement.style.top = `${start.y}px`;
    this.lineElement.style.width = `${length}px`;
    this.lineElement.style.transform = `rotate(${angle}deg)`;
  }

  /**
   * 更新测量标签显示
   */
  private updateMeasurementLabel(): void {
    if (!this.firstPoint || !this.secondPoint || !this.labelElement) return;

    const pixelDistance = this.calculatePixelDistance(
      this.firstPoint.screen,
      this.secondPoint.screen
    );

    const yingzao = this.pixelToYingzao(pixelDistance);
    const label = this.formatYingzaoDistance(yingzao);

    // 计算标签位置（中点）
    const midX = (this.firstPoint.screen.x + this.secondPoint.screen.x) / 2;
    const midY = (this.firstPoint.screen.y + this.secondPoint.screen.y) / 2;

    this.labelElement.style.display = 'block';
    this.labelElement.style.left = `${midX}px`;
    this.labelElement.style.top = `${midY - 20}px`;
    this.labelElement.textContent = label;
    this.labelElement.style.transform = 'translate(-50%, -100%)';
  }

  /**
   * 计算像素距离
   */
  private calculatePixelDistance(
    start: { x: number; y: number },
    end: { x: number; y: number }
  ): number {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * 像素转换为营造尺
   */
  private pixelToYingzao(pixels: number): RulerMeasurement['yingzaoDistance'] {
    // 1 尺 = 100 像素
    const chi = pixels / this.config.pixelToChi;
    const totalFen = Math.round(chi * YINGZAO_UNITS.CUN_PER_CHI * YINGZAO_UNITS.FEN_PER_CUN);

    return {
      chi: Math.floor(chi),
      cun: Math.floor((chi % 1) * YINGZAO_UNITS.CUN_PER_CHI),
      fen: Math.round(((chi * YINGZAO_UNITS.CUN_PER_CHI) % 1) * YINGZAO_UNITS.FEN_PER_CUN),
      totalFen
    };
  }

  /**
   * 格式化营造尺距离显示
   */
  private formatYingzaoDistance(distance: RulerMeasurement['yingzaoDistance']): string {
    if (distance.chi > 0) {
      return `${distance.chi}尺${distance.cun}寸${distance.fen}分`;
    } else if (distance.cun > 0) {
      return `${distance.cun}寸${distance.fen}分`;
    } else {
      return `${distance.fen}分`;
    }
  }

  /**
   * 清除测量显示
   */
  private clearMeasurement(): void {
    if (this.lineElement) {
      this.lineElement.style.display = 'none';
    }
    if (this.labelElement) {
      this.labelElement.style.display = 'none';
    }
  }

  /**
   * 隐藏 UI
   */
  private hideUI(): void {
    this.clearMeasurement();
  }

  /**
   * 重置工具状态
   */
  private reset(): void {
    this.state = RulerState.IDLE;
    this.firstPoint = null;
    this.secondPoint = null;
    this.currentMeasurement = null;

    // 延迟清除测量线，让用户看到结果
    setTimeout(() => {
      this.clearMeasurement();
    }, 2000);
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
  getState(): RulerState {
    return this.state;
  }

  /**
   * 销毁工具
   */
  destroy(): void {
    this.deactivate();

    if (this.lineElement && this.lineElement.parentNode) {
      this.lineElement.parentNode.removeChild(this.lineElement);
    }
    if (this.labelElement && this.labelElement.parentNode) {
      this.labelElement.parentNode.removeChild(this.labelElement);
    }

    console.log('[RulerTool] 已销毁');
  }
}
