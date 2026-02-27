/**
 * One Euro Filter - 自适应低通滤波器
 * 
 * 用于平滑手部追踪数据，减少抖动
 * 特点：
 * - 低频信号（静止/慢速）时平滑，减少抖动
 * - 高频信号（快速移动）时低延迟，快速响应
 * - 自动调整截止频率，无需手动调参
 * 
 * 参考论文：
 * Casiez, G., Roussel, N., & Vogel, D. (2012).
 * 1€ filter: a simple speed-based low-pass filter for noisy input in interactive systems.
 */

/**
 * 单维度 One Euro Filter
 * 处理一个标量值的平滑
 */
export class OneEuroFilter {
  private minCutoff: number;    // 最小截止频率 (Hz)
  private beta: number;         // 速度系数
  private dCutoff: number;      // 微分滤波器截止频率

  private xFilter: LowPassFilter;  // 信号滤波器
  private dxFilter: LowPassFilter; // 微分滤波器（速度）

  private lastTime: number | null = null;

  constructor(
    minCutoff: number = 1.0,
    beta: number = 0.007,
    dCutoff: number = 1.0
  ) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;

    this.xFilter = new LowPassFilter(1.0);
    this.dxFilter = new LowPassFilter(1.0);
  }

  /**
   * 滤波处理
   * @param x 当前值
   * @param timestamp 当前时间戳（毫秒）
   * @returns 平滑后的值
   */
  filter(x: number, timestamp: number): number {
    // 计算时间间隔
    if (this.lastTime === null) {
      this.lastTime = timestamp;
      this.xFilter.setLastRawValue(x);
      return x;
    }

    const dt = (timestamp - this.lastTime) / 1000; // 转换为秒
    if (dt === 0) {
      return this.xFilter.getLastSmoothedValue();
    }

    this.lastTime = timestamp;

    // 计算当前速度（微分）
    const dx = (x - this.xFilter.getLastRawValue()) / dt;
    
    // 对速度进行平滑
    const dxHat = this.dxFilter.filter(dx, this.alpha(dt, this.dCutoff));

    // 根据速度调整截止频率
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    
    // 对信号进行平滑
    return this.xFilter.filter(x, this.alpha(dt, cutoff));
  }

  /**
   * 重置滤波器状态
   */
  reset(): void {
    this.lastTime = null;
    this.xFilter.reset();
    this.dxFilter.reset();
  }

  /**
   * 计算 alpha 值
   * @param dt 时间间隔（秒）
 * @param cutoff 截止频率
   * @returns alpha 值 (0-1)
   */
  private alpha(dt: number, cutoff: number): number {
    const tau = 1.0 / (2.0 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }
}

/**
 * 低通滤波器（辅助类）
 */
class LowPassFilter {
  private lastRawValue: number = 0;
  private lastSmoothedValue: number = 0;
  private initialized: boolean = false;

  constructor(smoothingFactor: number = 1.0) {}

  filter(value: number, alpha: number): number {
    if (!this.initialized) {
      this.lastRawValue = value;
      this.lastSmoothedValue = value;
      this.initialized = true;
      return value;
    }

    this.lastRawValue = value;
    this.lastSmoothedValue = alpha * value + (1 - alpha) * this.lastSmoothedValue;
    return this.lastSmoothedValue;
  }

  reset(): void {
    this.initialized = false;
    this.lastRawValue = 0;
    this.lastSmoothedValue = 0;
  }

  getLastRawValue(): number {
    return this.lastRawValue;
  }

  getLastSmoothedValue(): number {
    return this.lastSmoothedValue;
  }

  setLastRawValue(value: number): void {
    this.lastRawValue = value;
  }
}

/**
 * 3D 坐标平滑器
 * 由 3 个 OneEuroFilter 组成，分别处理 x, y, z
 */
export class Point3DSmoother {
  private filterX: OneEuroFilter;
  private filterY: OneEuroFilter;
  private filterZ: OneEuroFilter;

  constructor(
    minCutoff: number = 1.0,
    beta: number = 0.007,
    dCutoff: number = 1.0
  ) {
    this.filterX = new OneEuroFilter(minCutoff, beta, dCutoff);
    this.filterY = new OneEuroFilter(minCutoff, beta, dCutoff);
    this.filterZ = new OneEuroFilter(minCutoff, beta, dCutoff);
  }

  /**
   * 平滑 3D 坐标点
   * @param point 原始坐标 {x, y, z}
   * @param timestamp 时间戳（毫秒）
   * @returns 平滑后的坐标
   */
  smooth(
    point: { x: number; y: number; z: number },
    timestamp: number
  ): { x: number; y: number; z: number } {
    return {
      x: this.filterX.filter(point.x, timestamp),
      y: this.filterY.filter(point.y, timestamp),
      z: this.filterZ.filter(point.z, timestamp)
    };
  }

  /**
   * 重置滤波器
   */
  reset(): void {
    this.filterX.reset();
    this.filterY.reset();
    this.filterZ.reset();
  }
}

/**
 * 手部平滑器管理器
 * 管理单只手的 21 个关节的平滑器
 */
export class HandSmoother {
  private jointSmoothers: Point3DSmoother[] = [];

  constructor(
    minCutoff: number = 1.0,
    beta: number = 0.007,
    dCutoff: number = 1.0
  ) {
    // 创建 21 个关节的平滑器
    for (let i = 0; i < 21; i++) {
      this.jointSmoothers.push(new Point3DSmoother(minCutoff, beta, dCutoff));
    }
  }

  /**
   * 平滑整只手的数据
   * @param landmarks 21个关节点数组
   * @param timestamp 时间戳
   * @returns 平滑后的关节点数组
   */
  smoothHand(
    landmarks: { x: number; y: number; z: number }[],
    timestamp: number
  ): { x: number; y: number; z: number }[] {
    return landmarks.map((joint, index) => {
      if (index < this.jointSmoothers.length) {
        return this.jointSmoothers[index].smooth(joint, timestamp);
      }
      return joint;
    });
  }

  /**
   * 重置所有滤波器
   */
  reset(): void {
    this.jointSmoothers.forEach(smoother => smoother.reset());
  }
}
