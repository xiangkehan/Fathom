/**
 * 手部程序化模型生成
 * 
 * 根据 AGENTS.md 规范：
 * - 21个关节球体
 * - 骨骼胶囊体连线
 * - 米白色硅胶材质 #F5F5DC
 */

import * as THREE from 'three';
import { LandmarkIndex } from './types';

/** 关节球体大小配置（单位：cm） */
const JOINT_SIZES = {
  /** 指尖：1.5cm */
  FINGERTIP: 1.5,
  /** 指关节：1cm */
  KNUCKLE: 1.0,
  /** 掌关节：0.8cm */
  PALM_JOINT: 0.8,
  /** 腕关节：1.2cm */
  WRIST: 1.2,
} as const;

/** 胶囊体连线半径：0.15cm */
const BONE_RADIUS = 0.15;

/** 手指骨骼连接定义 */
const FINGER_BONES: Array<[start: number, end: number]> = [
  // 拇指
  [LandmarkIndex.WRIST, LandmarkIndex.THUMB_CMC],
  [LandmarkIndex.THUMB_CMC, LandmarkIndex.THUMB_MCP],
  [LandmarkIndex.THUMB_MCP, LandmarkIndex.THUMB_IP],
  [LandmarkIndex.THUMB_IP, LandmarkIndex.THUMB_TIP],
  // 食指
  [LandmarkIndex.INDEX_MCP, LandmarkIndex.INDEX_PIP],
  [LandmarkIndex.INDEX_PIP, LandmarkIndex.INDEX_DIP],
  [LandmarkIndex.INDEX_DIP, LandmarkIndex.INDEX_TIP],
  // 中指
  [LandmarkIndex.MIDDLE_MCP, LandmarkIndex.MIDDLE_PIP],
  [LandmarkIndex.MIDDLE_PIP, LandmarkIndex.MIDDLE_DIP],
  [LandmarkIndex.MIDDLE_DIP, LandmarkIndex.MIDDLE_TIP],
  // 无名指
  [LandmarkIndex.RING_MCP, LandmarkIndex.RING_PIP],
  [LandmarkIndex.RING_PIP, LandmarkIndex.RING_DIP],
  [LandmarkIndex.RING_DIP, LandmarkIndex.RING_TIP],
  // 小指
  [LandmarkIndex.PINKY_MCP, LandmarkIndex.PINKY_PIP],
  [LandmarkIndex.PINKY_PIP, LandmarkIndex.PINKY_DIP],
  [LandmarkIndex.PINKY_DIP, LandmarkIndex.PINKY_TIP],
];

/** 手掌连接 */
const PALM_CONNECTIONS: Array<[start: number, end: number]> = [
  [LandmarkIndex.WRIST, LandmarkIndex.INDEX_MCP],
  [LandmarkIndex.WRIST, LandmarkIndex.MIDDLE_MCP],
  [LandmarkIndex.WRIST, LandmarkIndex.RING_MCP],
  [LandmarkIndex.WRIST, LandmarkIndex.PINKY_MCP],
  [LandmarkIndex.THUMB_CMC, LandmarkIndex.INDEX_MCP],
  [LandmarkIndex.INDEX_MCP, LandmarkIndex.MIDDLE_MCP],
  [LandmarkIndex.MIDDLE_MCP, LandmarkIndex.RING_MCP],
  [LandmarkIndex.RING_MCP, LandmarkIndex.PINKY_MCP],
];

/** 获取关节球体大小 */
function getJointSize(index: number): number {
  // 指尖
  if ([4, 8, 12, 16, 20].includes(index)) {
    return JOINT_SIZES.FINGERTIP;
  }
  // 腕关节
  if (index === 0) {
    return JOINT_SIZES.WRIST;
  }
  // 掌关节 (MCP)
  if ([5, 9, 13, 17].includes(index)) {
    return JOINT_SIZES.PALM_JOINT;
  }
  // 其他指关节
  return JOINT_SIZES.KNUCKLE;
}

/** 虚拟手3D模型 */
export class VirtualHandModel {
  /** 21个关节球体 */
  private joints: THREE.Mesh[] = [];
  /** 骨骼胶囊体 */
  private bones: THREE.Mesh[] = [];
  /** 整体组 */
  readonly group: THREE.Group;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'VirtualHand';
    this.createModel();
  }

  /** 创建模型 */
  private createModel(): void {
    // 创建21个关节球体
    for (let i = 0; i < 21; i++) {
      const size = getJointSize(i);
      const geometry = new THREE.SphereGeometry(size / 100, 16, 16); // cm转m
      const material = new THREE.MeshStandardMaterial({
        color: 0xf5f5dc, // 米白色
        roughness: 0.4,
        metalness: 0.0,
      });
      const joint = new THREE.Mesh(geometry, material);
      joint.name = `Joint_${i}`;
      this.joints.push(joint);
      this.group.add(joint);
    }

    // 创建骨骼胶囊体
    const allBones = [...FINGER_BONES, ...PALM_CONNECTIONS];
    for (const [startIdx, endIdx] of allBones) {
      const bone = this.createBone();
      bone.name = `Bone_${startIdx}_${endIdx}`;
      bone.userData = { startIdx, endIdx };
      this.bones.push(bone);
      this.group.add(bone);
    }
  }

  /** 创建单个骨骼胶囊体 */
  private createBone(): THREE.Mesh {
    // 使用圆柱体近似胶囊体
    const geometry = new THREE.CylinderGeometry(
      BONE_RADIUS / 100, // 顶部半径
      BONE_RADIUS / 100, // 底部半径
      1, // 高度（后续根据实际距离调整）
      8 // 径向分段数
    );
    const material = new THREE.MeshStandardMaterial({
      color: 0xf5f5dc,
      roughness: 0.4,
      metalness: 0.0,
    });
    return new THREE.Mesh(geometry, material);
  }

  /** 更新关节位置 */
  updatePositions(landmarks: THREE.Vector3[]): void {
    if (landmarks.length !== 21) {
      console.warn('Invalid landmarks count:', landmarks.length);
      return;
    }

    // 更新关节球体位置
    for (let i = 0; i < 21; i++) {
      this.joints[i].position.copy(landmarks[i]);
    }

    // 更新骨骼位置和朝向
    for (const bone of this.bones) {
      const { startIdx, endIdx } = bone.userData as {
        startIdx: number;
        endIdx: number;
      };
      const startPos = landmarks[startIdx];
      const endPos = landmarks[endIdx];

      // 计算中点
      const midPoint = new THREE.Vector3()
        .addVectors(startPos, endPos)
        .multiplyScalar(0.5);
      bone.position.copy(midPoint);

      // 计算方向和长度
      const direction = new THREE.Vector3().subVectors(endPos, startPos);
      const length = direction.length();

      // 设置高度（长度）
      bone.scale.set(1, length, 1);

      // 旋转使Y轴对齐方向向量
      bone.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.normalize()
      );
    }
  }

  /** 设置基础色调（用于区分左右手） */
  setBaseTint(color: THREE.ColorRepresentation, intensity: number = 0.3): void {
    const tintColor = new THREE.Color(color);
    for (const joint of this.joints) {
      const mat = joint.material as THREE.MeshStandardMaterial;
      mat.color.lerp(tintColor, intensity);
    }
    for (const bone of this.bones) {
      const mat = bone.material as THREE.MeshStandardMaterial;
      mat.color.lerp(tintColor, intensity);
    }
  }

  /** 设置材质颜色 */
  setMaterialColor(color: THREE.ColorRepresentation): void {
    for (const joint of this.joints) {
      (joint.material as THREE.MeshStandardMaterial).color.set(color);
    }
    for (const bone of this.bones) {
      (bone.material as THREE.MeshStandardMaterial).color.set(color);
    }
  }

  /** 设置透明度 */
  setOpacity(opacity: number): void {
    for (const joint of this.joints) {
      const mat = joint.material as THREE.MeshStandardMaterial;
      mat.transparent = opacity < 1;
      mat.opacity = opacity;
    }
    for (const bone of this.bones) {
      const mat = bone.material as THREE.MeshStandardMaterial;
      mat.transparent = opacity < 1;
      mat.opacity = opacity;
    }
  }

  /** 设置边缘光（发光效果） */
  setEdgeGlow(color: THREE.ColorRepresentation, intensity: number = 0.5): void {
    for (const joint of this.joints) {
      const mat = joint.material as THREE.MeshStandardMaterial;
      mat.emissive = new THREE.Color(color);
      mat.emissiveIntensity = intensity;
    }
    for (const bone of this.bones) {
      const mat = bone.material as THREE.MeshStandardMaterial;
      mat.emissive = new THREE.Color(color);
      mat.emissiveIntensity = intensity;
    }
  }

  /** 清除边缘光 */
  clearEdgeGlow(): void {
    this.setEdgeGlow(0x000000, 0);
  }

  /** 显示/隐藏 */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /** 销毁资源 */
  dispose(): void {
    for (const joint of this.joints) {
      joint.geometry.dispose();
      (joint.material as THREE.Material).dispose();
    }
    for (const bone of this.bones) {
      bone.geometry.dispose();
      (bone.material as THREE.Material).dispose();
    }
    this.joints = [];
    this.bones = [];
  }
}
