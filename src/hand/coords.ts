/**
 * 坐标转换工具
 * 
 * 将 MediaPipe 归一化坐标转换为 Three.js 世界坐标
 * 并提供 EMA 平滑处理
 */

import type { Landmark } from './types';

/** Three.js 向量类型 */
interface Vector3 {
  x: number;
  y: number;
  z: number;
}

/** EMA 平滑器配置 */
export interface EMASmootherConfig {
  /** 平滑因子 0-1（越大越平滑，响应越慢） */
  alpha: number;
  /** 最小变化阈值（小于此值不更新） */
  minDelta: number;
}

/** 默认 EMA 配置 */
export const DEFAULT_EMA_CONFIG: EMASmootherConfig = {
  alpha: 0.3, // 30% 新值 + 70% 旧值
  minDelta: 0.001,
};

/**
 * EMA 指数移动平均平滑器
 * 公式: smoothed = alpha * new + (1 - alpha) * old
 */
export class EMASmoother {
  private previous: Vector3 | null = null;
  
  constructor(private config: EMASmootherConfig = DEFAULT_EMA_CONFIG) {}
  
  /** 平滑单个坐标 */
  smooth(current: Vector3): Vector3 {
    if (!this.previous) {
      this.previous = { ...current };
      return { ...current };
    }
    
    // 计算变化量
    const delta = Math.sqrt(
      (current.x - this.previous.x) ** 2 +
      (current.y - this.previous.y) ** 2 +
      (current.z - this.previous.z) ** 2
    );
    
    // 变化太小则忽略（减少抖动）
    if (delta < this.config.minDelta) {
      return { ...this.previous };
    }
    
    // EMA 平滑
    const alpha = this.config.alpha;
    const smoothed: Vector3 = {
      x: alpha * current.x + (1 - alpha) * this.previous.x,
      y: alpha * current.y + (1 - alpha) * this.previous.y,
      z: alpha * current.z + (1 - alpha) * this.previous.z,
    };
    
    this.previous = { ...smoothed };
    return smoothed;
  }
  
  /** 重置平滑器状态 */
  reset(): void {
    this.previous = null;
  }
  
  /** 更新配置 */
  updateConfig(config: Partial<EMASmootherConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * 批量 EMA 平滑器
 * 用于平滑21个关键点
 */
export class BatchEMASmoother {
  private smoothers: EMASmoother[];
  
  constructor(
    pointCount: number,
    config: EMASmootherConfig = DEFAULT_EMA_CONFIG
  ) {
    this.smoothers = Array.from({ length: pointCount }, () => new EMASmoother(config));
  }

  
  /** 平滑所有关键点 */
  smoothAll(landmarks: Landmark[]): Landmark[] {
    return landmarks.map((lm, i) => {
      const smoothed = this.smoothers[i].smooth(lm);
      return { ...smoothed };
    });
  }
  
  /** 重置所有平滑器 */
  resetAll(): void {
    this.smoothers.forEach(s => s.reset());
  }
}

/**
 * 坐标转换器配置
 */
export interface CoordinateConverterConfig {
  /** 画布宽度（像素） */
  canvasWidth: number;
  /** 画布高度（像素） */
  canvasHeight: number;
  /** Three.js 场景深度范围 */
  depthRange: { near: number; far: number };
  /** 是否镜像 X 轴 */
  mirrorX: boolean;
}

/** 默认坐标转换配置 */
export const DEFAULT_COORD_CONFIG: CoordinateConverterConfig = {
  canvasWidth: 1920,
  canvasHeight: 1080,
  depthRange: { near: -5, far: 5 },
  mirrorX: true,
};

/**
 * 坐标转换器
 * 
 * MediaPipe 坐标系:
 * - x: 0-1，从左到右
 * - y: 0-1，从上到下
 * - z: 相对深度，手腕为0
 * 
 * Three.js 坐标系:
 * - x: 左负右正
 * - y: 下负上正
 * - z: 近负远正
 */
export class CoordinateConverter {
  constructor(private config: CoordinateConverterConfig = DEFAULT_COORD_CONFIG) {}
  
  /**
   * 将 MediaPipe 归一化坐标转换为 Three.js 世界坐标
   * 
   * @param landmark MediaPipe 关键点
   * @param depthScale Z轴缩放因子
   * @returns Three.js 世界坐标
   */
  toThreeWorld(landmark: Landmark, depthScale: number = 10): Vector3 {
    const { canvasWidth, canvasHeight, depthRange, mirrorX } = this.config;
    
    // 计算缩放比例（保持宽高比）
    const aspectRatio = canvasWidth / canvasHeight;

    // 转换 X 坐标：0-1 -> -aspect ~ +aspect
    let x = (landmark.x - 0.5) * aspectRatio * 2;
    if (mirrorX) {
      x = -x; // 镜像翻转
    }
    
    // 转换 Y 坐标：0-1 -> -1 ~ +1（Y轴翻转）
    const y = -(landmark.y - 0.5) * 2;
    
    // 转换 Z 坐标：相对深度 -> 世界深度
    // MediaPipe z 是相对手腕的，正值靠近相机
    // Three.js z 负值靠近相机
    const z = -landmark.z * depthScale;
    
    // 限制在深度范围内
    const clampedZ = Math.max(depthRange.near, Math.min(depthRange.far, z));
    
    return { x, y, z: clampedZ };
  }
  
  /**
   * 批量转换关键点
   */
  toThreeWorldBatch(landmarks: Landmark[], depthScale?: number): Vector3[] {
    return landmarks.map(lm => this.toThreeWorld(lm, depthScale));
  }
  
  /**
   * 计算两点间的 XY 平面距离（忽略 Z 轴）
   * 用于营造尺测量
   */
  calculateXYDistance(p1: Landmark, p2: Landmark): number {
    const { canvasWidth, canvasHeight } = this.config;
    const aspectRatio = canvasWidth / canvasHeight;
    
    // 使用归一化坐标计算
    const dx = (p2.x - p1.x) * aspectRatio * 2;
    const dy = (p2.y - p1.y) * 2;
    
    // 返回归一化距离（0-1 范围）
    return Math.sqrt(dx * dx + dy * dy);
  }
  
  /**
   * 计算实际物理距离（厘米）
   * 基于假设：画面宽度对应真实世界的一定距离
   * 
   * @param normalizedDistance 归一化距离
   * @param realWorldWidthCm 假设画面对应的真实宽度（厘米）
   */
  toRealWorldDistance(normalizedDistance: number, realWorldWidthCm: number = 50): number {
    return normalizedDistance * realWorldWidthCm;
  }
  
  /** 更新配置 */
  updateConfig(config: Partial<CoordinateConverterConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

/**
 * 创建默认的坐标转换器和平滑器组合
 */
export function createCoordinatePipeline(config?: Partial<CoordinateConverterConfig>) {
  const fullConfig = { ...DEFAULT_COORD_CONFIG, ...config };
  return {
    converter: new CoordinateConverter(fullConfig),
    smoother: new BatchEMASmoother(21),
  };
}
