/**
 * 工具系统类型定义
 * 
 * 定义工具类型、状态、配置等
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';

/**
 * 工具类型枚举
 */
export enum ToolType {
  NONE = 'none',
  RULER = 'ruler',      // 营造尺
  CAMERA = 'camera',    // 相机
  COMPASS = 'compass',  // 罗盘
  SKETCH = 'sketch'     // 素描
}

/**
 * 工具状态枚举
 */
export enum ToolState {
  IDLE = 'idle',              // 空闲
  WHEEL_OPENING = 'opening',  // 轮盘呼出中
  WHEEL_OPEN = 'wheel',       // 轮盘已呼出
  TOOL_ACTIVE = 'active',     // 工具激活中
  MEASURING = 'measuring'     // 正在测量
}

/**
 * 工具配置
 */
export interface ToolConfig {
  /** 工具名称 */
  name: string;
  /** 工具图标（emoji或unicode） */
  icon: string;
  /** 工具颜色 */
  color: string;
  /** 工具描述 */
  description: string;
}

/**
 * 工具定义
 */
export interface Tool {
  /** 工具类型 */
  type: ToolType;
  /** 工具配置 */
  config: ToolConfig;
}

/**
 * 轮盘配置
 */
export interface ToolWheelConfig {
  /** 轮盘半径（像素） */
  radius: number;
  /** 工具扇区角度（度） */
  sectorAngle: number;
  /** 轮盘中心到边缘的空白距离 */
  innerRadius: number;
  /** 选中高亮颜色 */
  highlightColor: string;
  /** 背景颜色 */
  backgroundColor: string;
  /** 文字颜色 */
  textColor: string;
}

/**
 * 轮盘状态
 */
export interface ToolWheelState {
  /** 是否显示 */
  visible: boolean;
  /** 轮盘中心位置 */
  position: { x: number; y: number };
  /** 当前选中的工具索引 */
  selectedIndex: number;
  /** 激活轮盘的手索引 */
  activeHandIndex: number | null;
}

/**
 * 测量点
 */
export interface MeasurementPoint {
  /** 点索引 */
  index: number;
  /** 屏幕坐标 */
  screen: { x: number; y: number };
  /** 3D世界坐标 */
  world: { x: number; y: number; z: number };
  /** 时间戳 */
  timestamp: number;
}

/**
 * 营造尺测量结果
 */
export interface RulerMeasurement {
  /** 起点 */
  start: MeasurementPoint;
  /** 终点 */
  end: MeasurementPoint;
  /** 像素距离 */
  pixelDistance: number;
  /** 营造尺距离 */
  yingzaoDistance: YingzaoValue;
}

/**
 * 营造尺数值
 */
export interface YingzaoValue {
  /** 尺 */
  chi: number;
  /** 寸 */
  cun: number;
  /** 分 */
  fen: number;
  /** 总分（便于计算） */
  totalFen: number;
}

/**
 * 罗盘测量结果
 */
export interface CompassMeasurement {
  /** 角度（度） */
  angle: number;
  /** 方位文字 */
  direction: string;
  /** 是否已锁定 */
  locked: boolean;
  /** 时间戳 */
  timestamp: number;
}

/**
 * 照片数据
 */
export interface PhotoData {
  /** 照片ID */
  id: string;
  /** 数据URL */
  dataUrl: string;
  /** 拍摄时间 */
  timestamp: number;
  /** 取景框位置 */
  framePosition: { x: number; y: number };
}

/**
 * 工具管理器依赖
 */
export interface ToolManagerDeps {
  /** 事件总线 */
  eventBus: Emitter<Events>;
  /** 轮盘容器元素 */
  wheelContainer: HTMLElement;
  /** Three.js 场景（用于工具可视化） */
  scene?: any;
  /** Three.js 相机 */
  camera?: any;
  /** 获取营造尺任务数据的回调 */
  getRulerTaskData?: () => { snapPoints: SnapPoint[] } | null;
}

/**
 * 工具回调函数类型
 */
export type ToolCallback<T> = (data: T) => void;

/**
 * 工具事件处理器
 */
export interface ToolEventHandlers {
  /** 捏合开始 */
  onPinchStart?: (position: { x: number; y: number }) => void;
  /** 捏合移动 */
  onPinchMove?: (position: { x: number; y: number }) => void;
  /** 捏合结束 */
  onPinchEnd?: () => void;
  /** 握拳 */
  onFist?: () => void;
  /** 握拳持续 */
  onFistHold?: (duration: number) => void;
}

// =====================================================
// 营造尺工具专用类型
// =====================================================

/**
 * 端点状态枚举
 */
export enum EndpointState {
  /** 自由移动 */
  FREE = 'free',
  /** 正在吸附（加载中） */
  SNAPPING = 'snapping',
  /** 已固定 */
  FIXED = 'fixed'
}

/**
 * 吸附点
 */
export interface SnapPoint {
  /** 标记点ID */
  markerId: string;
  /** 位置坐标（像素） */
  position: { x: number; y: number };
}

/**
 * 端点数据
 */
export interface Endpoint {
  /** 端点标识 */
  id: 'A' | 'B';
  /** 当前位置（像素） */
  position: { x: number; y: number };
  /** 端点状态 */
  state: EndpointState;
  /** 吸附到的标记点（如果已吸附） */
  snappedTo?: SnapPoint;
  /** 加载进度 (0-1)，用于吸附时的圆形加载条 */
  loadingProgress: number;
}

/**
 * 单手的工具交互状态
 */
export interface HandToolState {
  /** 是否还有引导吸附机会 */
  fallbackChance: boolean;
  /** 当前控制的端点ID（如果正在控制） */
  owningEndpoint: 'A' | 'B' | null;
}

/**
 * 营造尺工具状态
 */
export enum RulerToolState {
  /** 未激活 */
  IDLE = 'idle',
  /** 调整端点位置中（两端未都固定） */
  POSITIONING = 'positioning',
  /** 两端点已固定，显示刻度 */
  READY = 'ready'
}

// =====================================================
// 手势命中检测类型
// =====================================================

/**
 * 命中检测结果
 */
export interface HitTestResult {
  /** 是否命中 */
  hit: boolean;
  /** 命中的元素类型（如 'endpoint', 'viewfinder'） */
  elementType?: string;
  /** 元素标识 */
  elementId?: string;
}

/**
 * 可命中检测接口
 * 工具类可选择实现此接口以支持手势命中检测
 */
export interface Hittable {
  /**
   * 检测指定位置是否命中工具的交互元素
   * @param position 屏幕坐标
   * @returns 命中结果，未命中返回 null
   */
  checkHit(position: { x: number; y: number }): HitTestResult | null;
}
