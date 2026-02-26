/**
 * 营造尺测量工具
 * 
 * 根据 AGENTS.md 规范：
 * - 双手握持两端
 * - XY平面距离测量
 * - 双单位显示（米 + 营造尺）
 * - 1营造尺 = 0.32米
 */

import * as THREE from 'three';
import type { Landmark } from '../hand/types';

/** 营造尺转换常量 */
export const CHINESE_FOOT = {
  /** 1营造尺 = 0.32米 */
  METERS_PER_CHI: 0.32,
  /** 营造尺名称 */
  UNIT_NAME: '营造尺',
  /** 米单位名称 */
  METER_NAME: '米',
} as const;

/** 营造尺配置 */
export interface ChiselRulerConfig {
  /** 尺子颜色 */
  color: number;
  /** 尺子宽度（米） */
  width: number;
  /** 尺子厚度（米） */
  thickness: number;
}

/** 默认配置 */
const DEFAULT_RULER_CONFIG: ChiselRulerConfig = {
  color: 0x8b4513, // 棕色木质
  width: 0.02,
  thickness: 0.005,
};

/** 测量结果 */
export interface MeasurementResult {
  /** 距离（米） */
  meters: number;
  /** 距离（营造尺） */
  chis: number;
  /** 格式化字符串 */
  formatted: string;
  /** 起点坐标 */
  startPoint: THREE.Vector3;
  /** 终点坐标 */
  endPoint: THREE.Vector3;
}

/** 营造尺工具 */
export class ChiselRuler {
  private config: ChiselRulerConfig;
  private group: THREE.Group;
  private rulerMesh: THREE.Mesh | null = null;
  private startPoint: THREE.Vector3 | null = null;
  private endPoint: THREE.Vector3 | null = null;
  private isActive = false;

  /** 刻度标记组 */
  private tickMarks: THREE.Group;

  constructor(config: Partial<ChiselRulerConfig> = {}) {
    this.config = { ...DEFAULT_RULER_CONFIG, ...config };
    this.group = new THREE.Group();
    this.group.name = 'ChiselRuler';
    this.tickMarks = new THREE.Group();
    this.tickMarks.name = 'TickMarks';
    this.group.add(this.tickMarks);
  }

  /** 获取3D模型组 */
  get modelGroup(): THREE.Group {
    return this.group;
  }

  /** 激活工具 */
  activate(): void {
    this.isActive = true;
    this.group.visible = true;
  }

  /** 停用工具 */
  deactivate(): void {
    this.isActive = false;
    this.group.visible = false;
    this.clearMeasurement();
  }

  /** 设置起点（第一只手捏合点） */
  setStartPoint(point: THREE.Vector3): void {
    this.startPoint = point.clone();
    this.updateRuler();
  }

  /** 设置终点（第二只手捏合点） */
  setEndPoint(point: THREE.Vector3): void {
    this.endPoint = point.clone();
    this.updateRuler();
  }

  /** 从双手关键点更新 */
  updateFromHands(
    leftHand: Landmark[],
    rightHand: Landmark[],
    converter: (lm: Landmark) => THREE.Vector3
  ): void {
    if (!this.isActive) return;

    // 使用拇指尖和食指尖中点作为握持点
    const leftPinch = this.getPinchPoint(leftHand);
    const rightPinch = this.getPinchPoint(rightHand);

    if (leftPinch && rightPinch) {
      this.startPoint = converter(leftPinch);
      this.endPoint = converter(rightPinch);
      this.updateRuler();
    }
  }

  /** 获取捏合点位置 */
  private getPinchPoint(landmarks: Landmark[]): Landmark | null {
    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];
    if (!thumbTip || !indexTip) return null;

    return {
      x: (thumbTip.x + indexTip.x) / 2,
      y: (thumbTip.y + indexTip.y) / 2,
      z: (thumbTip.z + indexTip.z) / 2,
    };
  }

  /** 更新尺子模型 */
  private updateRuler(): void {
    if (!this.startPoint || !this.endPoint) return;

    // 移除旧模型
    if (this.rulerMesh) {
      this.group.remove(this.rulerMesh);
      this.rulerMesh.geometry.dispose();
    }

    // 计算距离和方向
    const direction = new THREE.Vector3().subVectors(
      this.endPoint,
      this.startPoint
    );
    const length = direction.length();
    direction.normalize();

    // 创建尺子几何体
    const geometry = new THREE.BoxGeometry(
      length,
      this.config.thickness,
      this.config.width
    );

    // 木质材质
    const material = new THREE.MeshStandardMaterial({
      color: this.config.color,
      roughness: 0.7,
      metalness: 0.1,
    });

    this.rulerMesh = new THREE.Mesh(geometry, material);
    this.rulerMesh.name = 'RulerBar';

    // 设置位置和朝向
    const midPoint = new THREE.Vector3()
      .addVectors(this.startPoint, this.endPoint)
      .multiplyScalar(0.5);
    this.rulerMesh.position.copy(midPoint);

    // 旋转使X轴对齐方向向量
    this.rulerMesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      direction
    );

    this.group.add(this.rulerMesh);

    // 更新刻度标记
    this.updateTickMarks(length);
  }

  /** 更新刻度标记 */
  private updateTickMarks(length: number): void {
    // 清除旧刻度
    while (this.tickMarks.children.length > 0) {
      const child = this.tickMarks.children[0];
      this.tickMarks.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }

    // 每厘米一个刻度
    const tickInterval = 0.01; // 1cm
    const tickCount = Math.floor(length / tickInterval);

    const tickMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 });

    for (let i = 0; i <= tickCount; i++) {
      const isMajor = i % 10 === 0; // 每10cm一个大刻度
      const tickHeight = isMajor ? this.config.thickness * 2 : this.config.thickness;
      const tickWidth = isMajor ? 0.002 : 0.001;

      const tickGeometry = new THREE.BoxGeometry(tickWidth, tickHeight, this.config.width * 1.1);
      const tick = new THREE.Mesh(tickGeometry, tickMaterial);

      const offset = (i * tickInterval) - length / 2;
      tick.position.set(offset, this.config.thickness / 2 + tickHeight / 2, 0);

      this.tickMarks.add(tick);
    }
  }

  /** 获取测量结果 */
  getMeasurement(): MeasurementResult | null {
    if (!this.startPoint || !this.endPoint) return null;

    const meters = this.startPoint.distanceTo(this.endPoint);
    const chis = meters / CHINESE_FOOT.METERS_PER_CHI;

    return {
      meters,
      chis,
      formatted: this.formatMeasurement(meters, chis),
      startPoint: this.startPoint.clone(),
      endPoint: this.endPoint.clone(),
    };
  }

  /** 格式化测量结果 */
  private formatMeasurement(meters: number, chis: number): string {
    return `${meters.toFixed(2)}${CHINESE_FOOT.METER_NAME} / ${chis.toFixed(2)}${CHINESE_FOOT.UNIT_NAME}`;
  }

  /** 清除测量 */
  clearMeasurement(): void {
    this.startPoint = null;
    this.endPoint = null;

    if (this.rulerMesh) {
      this.group.remove(this.rulerMesh);
      this.rulerMesh.geometry.dispose();
      this.rulerMesh = null;
    }

    // 清除刻度
    while (this.tickMarks.children.length > 0) {
      const child = this.tickMarks.children[0];
      this.tickMarks.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
  }

  /** 销毁资源 */
  dispose(): void {
    this.clearMeasurement();
    this.tickMarks.children.forEach((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (child.material instanceof THREE.Material) {
          child.material.dispose();
        }
      }
    });
  }
}

/** 计算XY平面距离 */
export function calculateXYPlaneDistance(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}
