/**
 * 坐标转换工具
 * 对应设计文档决策 16 - MediaPipe 归一化坐标 ↔ Three.js 世界坐标
 */

import * as THREE from 'three';

// ============================================================================
// 类型定义
// ============================================================================

/** 归一化坐标点 (0-1 范围，MediaPipe 输出格式) */
export interface NormalizedCoord {
  x: number; // 0=左, 1=右
  y: number; // 0=上, 1=下
  z: number; // 深度（相对值）
}

/** Landmark 别名 - 与 NormalizedCoord 相同 */
export type Landmark = NormalizedCoord;

/** Three.js 世界坐标 */
export interface WorldCoord {
  x: number;
  y: number;
  z: number;
}

/** 坐标转换配置 */
export interface CoordTransformConfig {
  /** 场景宽度（米） */
  sceneWidth: number;
  /** 场景高度（米） */
  sceneHeight: number;
  /** 场景深度范围 [近, 远]（米） */
  sceneDepth: [number, number];
  /** 是否镜像 X 轴（摄像头画面通常需要镜像） */
  mirrorX: boolean;
}

// ============================================================================
// 默认配置
// ============================================================================

/** 默认坐标转换配置 - 手更大、更靠近摄像头 */
export const DEFAULT_COORD_CONFIG: CoordTransformConfig = {
  sceneWidth: 0.8,      // 0.8米宽（更近的视场）
  sceneHeight: 0.6,     // 0.6米高
  sceneDepth: [0.4, 0.4], // 固定深度0.4米，手看起来更大
  mirrorX: true,        // 镜像X轴
};

// ============================================================================
// 坐标转换函数
// ============================================================================

/**
 * 将 MediaPipe 归一化坐标转换为 Three.js 世界坐标
 * @param normalized - MediaPipe 归一化坐标 (0-1)
 * @param config - 坐标转换配置
 * @returns Three.js 世界坐标
 */
export function normalizedToWorld(
  normalized: NormalizedCoord,
  config: CoordTransformConfig = DEFAULT_COORD_CONFIG,
): WorldCoord {
  const { sceneWidth, sceneHeight, sceneDepth, mirrorX } = config;

  // X: 0->左(-width/2), 1->右(+width/2)，如果镜像则反转
  let x = (normalized.x - 0.5) * sceneWidth;
  if (mirrorX) {
    x = -x;
  }

  // Y: 0->上(+height/2), 1->下(-height/2) - 翻转 Y 轴
  const y = (0.5 - normalized.y) * sceneHeight;

  // Z: 归一化 Z 值映射到深度范围
  // MediaPipe Z 值是相对的，通常 -0.1 到 0.1 范围
  // 我们将其映射到 [近, 远] 范围
  const z = THREE.MathUtils.lerp(
    sceneDepth[0],
    sceneDepth[1],
    THREE.MathUtils.clamp(normalized.z + 0.5, 0, 1),
  );

  return { x, y, z };
}

/**
 * 批量转换归一化坐标到世界坐标
 * @param landmarks - 归一化坐标数组
 * @param config - 坐标转换配置
 * @returns 世界坐标数组
 */
export function batchNormalizedToWorld(
  landmarks: NormalizedCoord[],
  config: CoordTransformConfig = DEFAULT_COORD_CONFIG,
): WorldCoord[] {
  return landmarks.map((lm) => normalizedToWorld(lm, config));
}

/**
 * 将世界坐标转换为 THREE.Vector3
 * @param world - 世界坐标
 * @returns THREE.Vector3 实例
 */
export function worldToVector3(world: WorldCoord): THREE.Vector3 {
  return new THREE.Vector3(world.x, world.y, world.z);
}

/**
 * 批量转换世界坐标到 THREE.Vector3 数组
 * @param worldCoords - 世界坐标数组
 * @returns THREE.Vector3 数组
 */
export function batchWorldToVector3(worldCoords: WorldCoord[]): THREE.Vector3[] {
  return worldCoords.map(worldToVector3);
}

/**
 * 一步转换：MediaPipe 归一化坐标 → THREE.Vector3
 * @param normalized - MediaPipe 归一化坐标
 * @param config - 坐标转换配置
 * @returns THREE.Vector3 实例
 */
export function normalizedToVector3(
  normalized: NormalizedCoord,
  config: CoordTransformConfig = DEFAULT_COORD_CONFIG,
): THREE.Vector3 {
  return worldToVector3(normalizedToWorld(normalized, config));
}

/**
 * 将 MediaPipe worldLandmarks（米单位）转换为 Three.js Vector3
 * worldLandmarks 已经是真实世界坐标，只需镜像 X 轴
 * @param worldLandmark - MediaPipe worldLandmark（米单位）
 * @param mirrorX - 是否镜像 X 轴
 * @returns THREE.Vector3 实例
 */
export function worldLandmarkToVector3(
  worldLandmark: NormalizedCoord,
  mirrorX: boolean = true,
): THREE.Vector3 {
  return new THREE.Vector3(
    mirrorX ? -worldLandmark.x : worldLandmark.x,
    worldLandmark.y,
    -worldLandmark.z, // Z 轴反转，使朝向正确
  );
}

/**
 * 批量一步转换：MediaPipe 归一化坐标数组 → THREE.Vector3 数组
 * @param landmarks - 归一化坐标数组
 * @param config - 坐标转换配置
 * @returns THREE.Vector3 数组
 */
export function batchNormalizedToVector3(
  landmarks: NormalizedCoord[],
  config: CoordTransformConfig = DEFAULT_COORD_CONFIG,
): THREE.Vector3[] {
  return landmarks.map((lm) => normalizedToVector3(lm, config));
}

// ============================================================================
// 手掌朝向检测 - 决策 16
// ============================================================================

/**
 * 计算手掌朝向（是否朝向摄像头）
 * 用于照镜子模式：镜像后的朝向判断
 *
 * @param landmarks - 21个手部关键点
 * @returns 是否朝向摄像头
 *
 * 算法说明：
 * - 通过计算手掌法向量与摄像头方向的点积判断朝向
 * - 手掌法向量由 手腕→中指MCP 和 手腕→小指MCP 叉积得到
 * - 在镜像坐标系中，如果法向量 Z > 0，则掌心朝向摄像头
 */
export function detectPalmFacingCamera(landmarks: NormalizedCoord[]): boolean {
  // 手腕 (0), 中指MCP (9), 小指MCP (17)
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const pinkyMcp = landmarks[17];

  // 手腕→中指MCP 向量
  const v1 = {
    x: middleMcp.x - wrist.x,
    y: middleMcp.y - wrist.y,
    z: middleMcp.z - wrist.z,
  };

  // 手腕→小指MCP 向量
  const v2 = {
    x: pinkyMcp.x - wrist.x,
    y: pinkyMcp.y - wrist.y,
    z: pinkyMcp.z - wrist.z,
  };

  // 叉积得到手掌法向量
  const normal = {
    x: v1.y * v2.z - v1.z * v2.y,
    y: v1.z * v2.x - v1.x * v2.z,
    z: v1.x * v2.y - v1.y * v2.x,
  };

  // 在镜像坐标系中，如果 Z > 0 则掌心朝向摄像头
  return normal.z > 0;
}

/**
 * 获取手掌法向量（Three.js 世界坐标）
 * @param landmarks - 21个手部关键点
 * @param config - 坐标转换配置
 * @returns 手掌法向量
 */
export function getPalmNormal(
  landmarks: NormalizedCoord[],
  config: CoordTransformConfig = DEFAULT_COORD_CONFIG,
): THREE.Vector3 {
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const pinkyMcp = landmarks[17];

  // 转换为世界坐标
  const wristWorld = normalizedToVector3(wrist, config);
  const middleMcpWorld = normalizedToVector3(middleMcp, config);
  const pinkyMcpWorld = normalizedToVector3(pinkyMcp, config);

  // 计算两个向量
  const v1 = new THREE.Vector3().subVectors(middleMcpWorld, wristWorld);
  const v2 = new THREE.Vector3().subVectors(pinkyMcpWorld, wristWorld);

  // 叉积得到法向量
  const normal = new THREE.Vector3().crossVectors(v1, v2).normalize();

  return normal;
}

// ============================================================================
// 距离计算工具
// ============================================================================

/**
 * 计算两点在 XY 平面上的距离（忽略 Z 轴）
 * 对应决策 13：营造尺只计算 XY 平面距离
 * 
 * @param p1 - 点1
 * @param p2 - 点2
 * @returns XY 平面距离
 */
export function distanceXY(p1: WorldCoord, p2: WorldCoord): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * 计算两点的 3D 距离
 * @param p1 - 点1
 * @param p2 - 点2
 * @returns 3D 距离
 */
export function distance3D(p1: WorldCoord, p2: WorldCoord): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dz = p2.z - p1.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * 计算归一化坐标两点间的 XY 平面距离
 * @param p1 - 归一化点1
 * @param p2 - 归一化点2
 * @param config - 坐标转换配置
 * @returns XY 平面距离（米）
 */
export function normalizedDistanceXY(
  p1: NormalizedCoord,
  p2: NormalizedCoord,
  config: CoordTransformConfig = DEFAULT_COORD_CONFIG,
): number {
  const world1 = normalizedToWorld(p1, config);
  const world2 = normalizedToWorld(p2, config);
  return distanceXY(world1, world2);
}

// ============================================================================
// EMA 平滑 - 决策 13
// ============================================================================

/**
 * EMA (指数移动平均) 平滑
 * 用于营造尺数据平滑 - 决策 13
 * 
 * @param current - 当前值
 * @param previous - 上一帧的平滑值
 * @param alpha - 平滑系数 (0-1)，越大越接近当前值
 * @returns 平滑后的值
 */
export function emaSmooth(current: number, previous: number, alpha: number): number {
  return alpha * current + (1 - alpha) * previous;
}

/**
 * EMA 平滑 3D 坐标
 * @param current - 当前坐标
 * @param previous - 上一帧平滑坐标
 * @param alpha - 平滑系数
 * @returns 平滑后的坐标
 */
export function emaSmooth3D(
  current: WorldCoord,
  previous: WorldCoord,
  alpha: number,
): WorldCoord {
  return {
    x: emaSmooth(current.x, previous.x, alpha),
    y: emaSmooth(current.y, previous.y, alpha),
    z: emaSmooth(current.z, previous.z, alpha),
  };
}

/**
 * EMA 平滑 THREE.Vector3
 * @param current - 当前向量
 * @param previous - 上一帧平滑向量（会被修改）
 * @param alpha - 平滑系数
 * @returns 平滑后的向量（与 previous 同一引用）
 */
export function emaSmoothVector3(
  current: THREE.Vector3,
  previous: THREE.Vector3,
  alpha: number,
): THREE.Vector3 {
  previous.x = emaSmooth(current.x, previous.x, alpha);
  previous.y = emaSmooth(current.y, previous.y, alpha);
  previous.z = emaSmooth(current.z, previous.z, alpha);
  return previous;
}


// ============================================================================
// 别名导出 - 兼容 tracking.ts
// ============================================================================

/** 坐标转换配置（视口） */
export type ViewportConfig = CoordTransformConfig;

/** 默认视口配置 */
export const DEFAULT_VIEWPORT = DEFAULT_COORD_CONFIG;

/**
 * MediaPipe 坐标转 Three.js 坐标（别名）
 * tracking.ts 使用此函数名
 */
export function mediaPipeToThreeJs(
  landmark: Landmark,
  viewport: ViewportConfig = DEFAULT_VIEWPORT
): { x: number; y: number; z: number } {
  return normalizedToWorld(landmark, viewport);
}

/**
 * 手掌朝向检测结果
 */
export interface PalmOrientation {
  /** 掌心是否朝向摄像头 */
  facingCamera: boolean;
  /** 手掌法向量（世界坐标） */
  normal: { x: number; y: number; z: number };
}

/**
 * 检测手掌朝向（完整版）
 * 返回朝向状态和法向量
 * 
 * @param landmarks - 21个手部关键点
 * @param config - 坐标转换配置
 * @returns 手掌朝向信息
 */
export function detectPalmOrientation(
  landmarks: NormalizedCoord[],
  config: CoordTransformConfig = DEFAULT_COORD_CONFIG
): PalmOrientation {
  const facingCamera = detectPalmFacingCamera(landmarks);
  const normalVector = getPalmNormal(landmarks, config);
  
  return {
    facingCamera,
    normal: {
      x: normalVector.x,
      y: normalVector.y,
      z: normalVector.z,
    },
  };
}