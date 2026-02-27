/**
 * 程序化手部3D模型
 * 对应设计文档决策 5 - 手部渲染
 * 
 * 特性：
 * - 21个关节球体 (InstancedMesh 优化性能)
 * - 23条骨骼连线 (CylinderGeometry 胶囊体)
 * - Fresnel边缘光 ShaderMaterial
 * - 支持淡出效果
 */

import * as THREE from 'three';
import {
  GlowState,
  HAND_MODEL_CONFIG,
  GLOW_COLORS,
  HAND_MATERIAL_COLOR,
  HandLandmarkIndex,
  HandLandmarks,
} from './types';
import { DEFAULT_COORD_CONFIG, normalizedToVector3 } from '@/utils/coords';

// ============================================================================
// 常量定义
// ============================================================================

/** 21个关键点的索引数组 */
const LANDMARK_INDICES = [
  HandLandmarkIndex.WRIST,           // 0: 手腕
  HandLandmarkIndex.THUMB_CMC,       // 1: 拇指CMC关节
  HandLandmarkIndex.THUMB_MCP,       // 2: 拇指MCP关节
  HandLandmarkIndex.THUMB_IP,        // 3: 拇指IP关节
  HandLandmarkIndex.THUMB_TIP,       // 4: 拇指指尖
  HandLandmarkIndex.INDEX_FINGER_MCP, // 5: 食指MCP
  HandLandmarkIndex.INDEX_FINGER_PIP, // 6: 食指PIP
  HandLandmarkIndex.INDEX_FINGER_DIP, // 7: 食指DIP
  HandLandmarkIndex.INDEX_FINGER_TIP, // 8: 食指指尖
  HandLandmarkIndex.MIDDLE_FINGER_MCP, // 9: 中指MCP
  HandLandmarkIndex.MIDDLE_FINGER_PIP, // 10: 中指PIP
  HandLandmarkIndex.MIDDLE_FINGER_DIP, // 11: 中指DIP
  HandLandmarkIndex.MIDDLE_FINGER_TIP, // 12: 中指指尖
  HandLandmarkIndex.RING_FINGER_MCP,   // 13: 无名指MCP
  HandLandmarkIndex.RING_FINGER_PIP,   // 14: 无名指PIP
  HandLandmarkIndex.RING_FINGER_DIP,   // 15: 无名指DIP
  HandLandmarkIndex.RING_FINGER_TIP,   // 16: 无名指指尖
  HandLandmarkIndex.PINKY_MCP,         // 17: 小指MCP
  HandLandmarkIndex.PINKY_PIP,        // 18: 小指PIP
  HandLandmarkIndex.PINKY_DIP,        // 19: 小指DIP
  HandLandmarkIndex.PINKY_TIP,        // 20: 小指指尖
] as const;

/** 骨骼连接定义 (20条指骨 + 3条掌骨 = 23条) */
const BONE_CONNECTIONS: [number, number][] = [
  // 拇指: 0→1→2→3→4
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  // 食指: 0→5→6→7→8
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  // 中指: 0→9→10→11→12
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  // 无名指: 0→13→14→15→16
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  // 小指: 0→17→18→19→20
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  // 掌骨横向连接: 5→9→13→17
  [5, 9],
  [9, 13],
  [13, 17],
];

/** 关节类型映射 - 用于确定球体大小 */
const JOINT_TYPE_MAP: Record<number, 'wrist' | 'palm' | 'knuckle' | 'fingertip'> = {
  // 手腕
  0: 'wrist',
  // 拇指
  1: 'palm',
  2: 'knuckle',
  3: 'knuckle',
  4: 'fingertip',
  // 食指
  5: 'palm',
  6: 'knuckle',
  7: 'knuckle',
  8: 'fingertip',
  // 中指
  9: 'palm',
  10: 'knuckle',
  11: 'knuckle',
  12: 'fingertip',
  // 无名指
  13: 'palm',
  14: 'knuckle',
  15: 'knuckle',
  16: 'fingertip',
  // 小指
  17: 'palm',
  18: 'knuckle',
  19: 'knuckle',
  20: 'fingertip',
};

// ============================================================================
// Fresnel Shader Material
// ============================================================================

/**
 * 创建Fresnel边缘光着色器材质
 * @param baseColor - 基础颜色
 * @param glowColor - 边缘光颜色
 * @returns ShaderMaterial实例
 */
function createFresnelMaterial(baseColor: number, glowColor: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      baseColor: { value: new THREE.Color(baseColor) },
      glowColor: { value: new THREE.Color(glowColor) },
      opacity: { value: 1.0 },
      fresnelPower: { value: 2.0 },
      fresnelIntensity: { value: 0.8 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPosition = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 baseColor;
      uniform vec3 glowColor;
      uniform float opacity;
      uniform float fresnelPower;
      uniform float fresnelIntensity;
      
      varying vec3 vNormal;
      varying vec3 vViewPosition;
      
      void main() {
        // 计算Fresnel效果
        vec3 viewDir = normalize(vViewPosition);
        float fresnel = pow(1.0 - abs(dot(viewDir, vNormal)), fresnelPower);
        
        // 混合基础颜色和边缘光
        vec3 finalColor = mix(baseColor, glowColor, fresnel * fresnelIntensity);
        
        // 应用透明度
        gl_FragColor = vec4(finalColor, opacity);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
}

/**
 * 获取指定关节类型的半径
 * @param jointType - 关节类型
 * @returns 半径（米）
 */
function getJointRadius(jointType: 'wrist' | 'palm' | 'knuckle' | 'fingertip'): number {
  switch (jointType) {
    case 'fingertip':
      return HAND_MODEL_CONFIG.FINGERTIP_RADIUS;
    case 'knuckle':
      return HAND_MODEL_CONFIG.KNUCKLE_RADIUS;
    case 'palm':
      return HAND_MODEL_CONFIG.PALM_RADIUS;
    case 'wrist':
      return HAND_MODEL_CONFIG.WRIST_RADIUS;
    default:
      return HAND_MODEL_CONFIG.PALM_RADIUS;
  }
}

// ============================================================================
// HandModel 类
// ============================================================================

/**
 * 程序化手部3D模型类
 * 使用InstancedMesh渲染21个关节球体，CylinderGeometry渲染骨骼连线
 */
export class HandModel {
  /** Three.js Group容器 */
  public readonly group: THREE.Group;
  
  /** 关节球体 (InstancedMesh) */
  private readonly jointMesh: THREE.InstancedMesh;
  
  /** 骨骼连线数组 (CylinderGeometry) */
  private readonly boneMeshes: THREE.Mesh[];
  
  /** 基础材质（用于球体） */
  private readonly jointMaterial: THREE.ShaderMaterial;
  
  /** 骨骼材质（用于连线） */
  private readonly boneMaterial: THREE.ShaderMaterial;
  
  /** 临时向量（避免GC） */
  private readonly tempVec3: THREE.Vector3 = new THREE.Vector3();
  
  /** 临时四元数（用于骨骼旋转） */
  private readonly tempQuat: THREE.Quaternion = new THREE.Quaternion();
  
  /** 临时矩阵（用于InstancedMesh更新） */
  private readonly tempMatrix: THREE.Matrix4 = new THREE.Matrix4();
  
  /** 临时缩放向量 */
  private readonly tempScale: THREE.Vector3 = new THREE.Vector3();
  
  /** 临时旋转 */
  private readonly tempRotation: THREE.Quaternion = new THREE.Quaternion();

  /** 临时位置向量（用于 decompose） */
  private readonly tempPosition: THREE.Vector3 = new THREE.Vector3();

  /** 骨骼方向计算用的临时向量 */
  private readonly boneDirection: THREE.Vector3 = new THREE.Vector3();

  /** Y轴单位向量 */
  private readonly yAxis: THREE.Vector3 = new THREE.Vector3(0, 1, 0);

  /** 当前位置缓存（用于计算骨骼方向） */
  private readonly positionCache: THREE.Vector3[] = [];

  constructor() {
    this.group = new THREE.Group();
    
    // 初始化位置缓存
    for (let i = 0; i < 21; i++) {
      this.positionCache.push(new THREE.Vector3());
    }

    // -------------------------------------------------------------------------
    // 创建关节球体 (InstancedMesh)
    // -------------------------------------------------------------------------
    const jointGeometry = new THREE.SphereGeometry(1, 16, 12);
    this.jointMaterial = createFresnelMaterial(HAND_MATERIAL_COLOR, GLOW_COLORS.normal);
    
    this.jointMesh = new THREE.InstancedMesh(
      jointGeometry,
      this.jointMaterial,
      21  // 21个关键点
    );
    this.jointMesh.frustumCulled = false;
    
    // 初始化每个实例的缩放
    this.initializeJointScales();
    this.group.add(this.jointMesh);

    // -------------------------------------------------------------------------
    // 创建骨骼连线 (CylinderGeometry)
    // -------------------------------------------------------------------------
    this.boneMeshes = [];
    const boneGeometry = new THREE.CylinderGeometry(
      HAND_MODEL_CONFIG.BONE_RADIUS,
      HAND_MODEL_CONFIG.BONE_RADIUS,
      1,  // 高度稍后根据实际距离调整
      8,
      1
    );
    
    // 骨骼使用相同但独立的材质实例
    this.boneMaterial = createFresnelMaterial(HAND_MATERIAL_COLOR, GLOW_COLORS.normal);
    
    for (let i = 0; i < BONE_CONNECTIONS.length; i++) {
      const boneMesh = new THREE.Mesh(boneGeometry, this.boneMaterial);
      boneMesh.frustumCulled = false;
      // 初始位置移出视野，避免未追踪时显示
      boneMesh.position.set(9999, 9999, 9999);
      this.boneMeshes.push(boneMesh);
      this.group.add(boneMesh);
    }
  }

  /**
   * 初始化每个关节球体的缩放（基于关节类型）
   * 仅在构造函数中调用一次
   */
  private initializeJointScales(): void {
    for (let i = 0; i < 21; i++) {
      const jointType = JOINT_TYPE_MAP[i];
      const radius = getJointRadius(jointType);
      
      // 初始化位置移出视野，避免未追踪时显示重叠球体
      this.tempVec3.set(9999, 9999, 9999);
      this.tempRotation.identity();
      this.tempScale.set(radius, radius, radius);
      this.tempMatrix.compose(this.tempVec3, this.tempRotation, this.tempScale);
      this.jointMesh.setMatrixAt(i, this.tempMatrix);
    }
    this.jointMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * 更新手部模型位置和朝向
   * @param landmarks - 手部关键点数据
   */
  public update(landmarks: HandLandmarks): void {
    const { landmarks: landmarkData, palmOrientation } = landmarks;

    // 根据掌心朝向设置 Z 轴翻转（决策16）
    // 当掌心朝向摄像头时，虚拟手朝里面（镜像效果）
    this.updateZScale(palmOrientation.facingCamera);

    // 转换所有关键点到世界坐标并更新InstancedMesh位置
    for (let i = 0; i < 21; i++) {
      const landmark = landmarkData[LANDMARK_INDICES[i]];
      const worldPos = normalizedToVector3(landmark, DEFAULT_COORD_CONFIG);

      // 更新位置缓存
      this.positionCache[i].copy(worldPos);

      // 更新InstancedMesh实例位置（保留原始缩放）
      this.jointMesh.getMatrixAt(i, this.tempMatrix);
      this.tempMatrix.decompose(this.tempPosition, this.tempRotation, this.tempScale);

      this.tempMatrix.compose(worldPos, this.tempRotation, this.tempScale);
      this.jointMesh.setMatrixAt(i, this.tempMatrix);
    }
    this.jointMesh.instanceMatrix.needsUpdate = true;

    // 更新骨骼连线
    this.updateBones();
  }

  /**
   * 根据掌心朝向更新 Z 轴缩放
   * 照镜子模式：掌心朝向摄像头时虚拟手朝里面
   * @param facingCamera - 掌心是否朝向摄像头
   */
  private updateZScale(facingCamera: boolean): void {
    // 掌心朝向摄像头时，Z轴翻转为 -1（镜像效果）
    // 手背朝向摄像头时，Z轴保持 1
    const targetZ = facingCamera ? -1 : 1;

    if (this.group.scale.z !== targetZ) {
      this.group.scale.z = targetZ;
    }
  }

  /**
   * 更新骨骼连线位置和方向
   */
  private updateBones(): void {
    for (let i = 0; i < BONE_CONNECTIONS.length; i++) {
      const [startIdx, endIdx] = BONE_CONNECTIONS[i];
      const startPos = this.positionCache[startIdx];
      const endPos = this.positionCache[endIdx];
      
      // 计算骨骼中点
      this.tempVec3.addVectors(startPos, endPos).multiplyScalar(0.5);
      
      // 计算骨骼长度
      const length = startPos.distanceTo(endPos);
      
      // 更新骨骼网格
      const boneMesh = this.boneMeshes[i];
      boneMesh.position.copy(this.tempVec3);
      boneMesh.scale.set(1, length, 1);
      
      // 计算旋转：使圆柱体从起点指向终点
      this.boneDirection.subVectors(endPos, startPos).normalize();
      this.tempQuat.setFromUnitVectors(this.yAxis, this.boneDirection);
      boneMesh.quaternion.copy(this.tempQuat);
    }
  }

  /**
   * 设置边缘光状态
   * @param state - 边缘光状态
   */
  public setGlowState(state: GlowState): void {
    const stateKey = state.toLowerCase() as keyof typeof GLOW_COLORS;
    const glowColor = GLOW_COLORS[stateKey];
    
    // 更新关节材质
    this.jointMaterial.uniforms.glowColor.value.setHex(glowColor);
    
    // 更新骨骼材质
    this.boneMaterial.uniforms.glowColor.value.setHex(glowColor);
  }

  /**
   * 设置透明度（用于追踪丢失淡出效果）
   * @param value - 透明度 (0-1)
   */
  public setOpacity(value: number): void {
    // 限制在有效范围内
    const opacity = Math.max(0, Math.min(1, value));
    
    this.jointMaterial.uniforms.opacity.value = opacity;
    this.boneMaterial.uniforms.opacity.value = opacity;
    
    // 关闭depthWrite以避免透明排序问题
    this.jointMaterial.depthWrite = opacity > 0.5;
    this.boneMaterial.depthWrite = opacity > 0.5;
  }

  /**
   * 获取当前透明度
   * @returns 当前透明度值
   */
  public getOpacity(): number {
    return this.jointMaterial.uniforms.opacity.value;
  }

  /**
   * 释放资源
   * 在组件卸载时调用以防止内存泄漏
   */
  public dispose(): void {
    // 释放几何体
    this.jointMesh.geometry.dispose();
    for (const boneMesh of this.boneMeshes) {
      boneMesh.geometry.dispose();
    }
    
    // 释放材质
    this.jointMaterial.dispose();
    this.boneMaterial.dispose();
    
    // 从父容器移除
    this.group.clear();
  }
}

export default HandModel;
