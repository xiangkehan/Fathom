import * as THREE from 'three';
import type { Emitter } from 'mitt';
import type { Events, HandData } from '../core/EventBus.js';
import { HAND_CONNECTIONS, HAND_COLORS } from '../../hand/index.js';

/**
 * VirtualHand3D - 3D 虚拟手渲染组件
 * 
 * 职责：接收手部关键点数据，使用 Three.js 渲染 3D 手部模型
 * 特点：
 * - 双手追踪，不同颜色区分（左蓝右红）
 * - 21个球体关节 + 20根圆柱体骨骼
 * - 复用几何体和材质，性能优化
 * - 固定相机视角，不添加交互控制
 */
export class VirtualHand3D {
  private container: HTMLElement;
  private eventBus: Emitter<Events>;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private width: number;
  private height: number;

  // 复用的几何体
  private jointGeometry!: THREE.SphereGeometry;
  private boneGeometry!: THREE.CylinderGeometry;

  // 材质
  private leftMaterial!: THREE.MeshBasicMaterial;
  private rightMaterial!: THREE.MeshBasicMaterial;

  // 双手对象池 - 最多支持 2 只手
  private hands: Map<number, {
    joints: THREE.Mesh[];
    bones: THREE.Mesh[];
    isLeft: boolean;
    visible: boolean;
  }> = new Map();

  constructor(container: HTMLElement, eventBus: Emitter<Events>) {
    this.container = container;
    this.eventBus = eventBus;

    // 设置尺寸
    this.width = container.clientWidth;
    this.height = container.clientHeight;

    // 初始化 Three.js 场景
    this.initScene();

    // 初始化几何体和材质
    this.initGeometries();
    this.initMaterials();

    // 初始化双手对象池
    this.initHandPools();

    // 订阅手部数据
    this.eventBus.on('hand:landmarks', (data) => {
      this.render(data);
    });

    // 监听窗口大小变化
    window.addEventListener('resize', () => {
      this.onResize();
    });

    // 开始渲染循环
    this.animate();

    console.log('[VirtualHand3D] 初始化完成');
  }

  /**
   * 初始化 Three.js 场景
   */
  private initScene(): void {
    // 创建场景
    this.scene = new THREE.Scene();
    // 背景设为 null，使 canvas 透明，让下方的 DOM 层可见
    this.scene.background = null;

    // 创建相机 - 固定位置
    this.camera = new THREE.PerspectiveCamera(
      75,
      this.width / this.height,
      0.1,
      1000
    );
    // 相机位置：从手背方向观察（Z=-8）
    this.camera.position.set(0, 0, -8);
    this.camera.lookAt(0, 0, 0);

    // 创建渲染器
    this.renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      alpha: true 
    });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    
    // 设置 canvas 的 z-index，确保虚拟手显示在文献卡片上方
    const computedZIndex = getComputedStyle(this.container).zIndex;
    const finalZIndex = computedZIndex === 'auto' ? 100 : parseInt(computedZIndex);
    
    this.renderer.domElement.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: ${finalZIndex};
      pointer-events: none;
    `;
    
    this.container.appendChild(this.renderer.domElement);

    // 添加网格辅助线（可选，用于空间参考）
    const gridHelper = new THREE.GridHelper(20, 20, 0x333333, 0x222222);
    gridHelper.position.y = -5;
    this.scene.add(gridHelper);
  }

  /**
   * 初始化几何体
   */
  private initGeometries(): void {
    // 关节球体 - 半径 0.15
    this.jointGeometry = new THREE.SphereGeometry(0.15, 16, 16);
    
    // 骨骼圆柱体 - 半径 0.08，高度 1（后续会调整）
    this.boneGeometry = new THREE.CylinderGeometry(0.08, 0.08, 1, 8);
    // 默认竖直方向，需要旋转 90 度才能水平连接关节
    this.boneGeometry.rotateX(Math.PI / 2);
  }

  /**
   * 初始化材质
   */
  private initMaterials(): void {
    this.leftMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(HAND_COLORS.LEFT),
      transparent: true,
      opacity: 0.9
    });

    this.rightMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(HAND_COLORS.RIGHT),
      transparent: true,
      opacity: 0.9
    });
  }

  /**
   * 初始化双手对象池
   */
  private initHandPools(): void {
    // 预先创建 2 只手的对象
    for (let handIndex = 0; handIndex < 2; handIndex++) {
      const joints: THREE.Mesh[] = [];
      const bones: THREE.Mesh[] = [];

      // 创建 21 个关节
      for (let i = 0; i < 21; i++) {
        const joint = new THREE.Mesh(this.jointGeometry, this.leftMaterial);
        joint.visible = false;
        this.scene.add(joint);
        joints.push(joint);
      }

      // 创建 20 根骨骼（HAND_CONNECTIONS 的长度）
      for (let i = 0; i < HAND_CONNECTIONS.length; i++) {
        const bone = new THREE.Mesh(this.boneGeometry, this.leftMaterial);
        bone.visible = false;
        this.scene.add(bone);
        bones.push(bone);
      }

      this.hands.set(handIndex, {
        joints,
        bones,
        isLeft: true,
        visible: false
      });
    }
  }

  /**
   * 渲染手部数据
   */
  private render(data: HandData): void {
    const { landmarks, handedness } = data;

    // 如果没有检测到手，隐藏所有手
    if (!landmarks || landmarks.length === 0) {
      this.hideAllHands();
      return;
    }

    // 更新每只手
    landmarks.forEach((hand, index) => {
      const isLeft = handedness[index] === 'Left';
      this.updateHand(index, hand, isLeft);
    });

    // 隐藏未使用的手
    for (let i = landmarks.length; i < 2; i++) {
      this.hideHand(i);
    }
  }

  /**
   * 更新单只手的显示
   */
  private updateHand(
    handIndex: number,
    landmarks: { x: number; y: number; z: number }[],
    isLeft: boolean
  ): void {
    const hand = this.hands.get(handIndex);
    if (!hand || landmarks.length !== 21) return;

    // 更新手的属性
    hand.isLeft = isLeft;
    hand.visible = true;

    // 选择材质
    const material = isLeft ? this.leftMaterial : this.rightMaterial;

    // 转换坐标并更新关节位置
    const positions: THREE.Vector3[] = [];
    landmarks.forEach((point, i) => {
      const position = this.convertTo3D(point);
      positions.push(position);

      const joint = hand.joints[i];
      joint.position.copy(position);
      joint.material = material;
      joint.visible = true;
    });

    // 更新骨骼位置和旋转
    HAND_CONNECTIONS.forEach(([start, end], i) => {
      const startPos = positions[start];
      const endPos = positions[end];

      const bone = hand.bones[i];
      this.updateBone(bone, startPos, endPos, material);
    });
  }

  /**
   * 将 MediaPipe 坐标转换为 Three.js 3D 坐标
   */
  private convertTo3D(point: { x: number; y: number; z: number }): THREE.Vector3 {
    // MediaPipe: x(0-1), y(0-1), z(相对深度)
    // Three.js: x(-5~5), y(-5~5), z(-5~5)
    
    const x = (point.x - 0.5) * 10;  // -5 到 5
    const y = -(point.y - 0.5) * 10; // -5 到 5（翻转Y轴）
    const z = -point.z * 20;         // 放大深度，负Z方向朝前（10倍增强）

    return new THREE.Vector3(x, y, z);
  }

  /**
   * 更新骨骼的位置和旋转
   */
  private updateBone(
    bone: THREE.Mesh,
    start: THREE.Vector3,
    end: THREE.Vector3,
    material: THREE.MeshBasicMaterial
  ): void {
    // 计算中点位置
    const midPoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    bone.position.copy(midPoint);

    // 计算方向
    const direction = new THREE.Vector3().subVectors(end, start);
    const length = direction.length();

    // 更新缩放（高度）
    bone.scale.set(1, 1, length);

    // 更新旋转 - 使用 lookAt
    bone.lookAt(end);

    // 更新材质
    bone.material = material;
    bone.visible = true;
  }

  /**
   * 隐藏指定手
   */
  private hideHand(handIndex: number): void {
    const hand = this.hands.get(handIndex);
    if (!hand) return;

    hand.visible = false;
    hand.joints.forEach(joint => joint.visible = false);
    hand.bones.forEach(bone => bone.visible = false);
  }

  /**
   * 隐藏所有手
   */
  private hideAllHands(): void {
    for (let i = 0; i < 2; i++) {
      this.hideHand(i);
    }
  }

  /**
   * 处理窗口大小变化
   */
  private onResize(): void {
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(this.width, this.height);
  }

  /**
   * 渲染循环
   */
  private animate(): void {
    requestAnimationFrame(() => this.animate());
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * 获取相机（用于调试）
   * DEBUG: 此方法仅用于调试，完成后可删除
   */
  getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }

  /**
   * 清理资源
   */
  dispose(): void {
    // 停止渲染循环
    // 清理几何体和材质
    this.jointGeometry.dispose();
    this.boneGeometry.dispose();
    this.leftMaterial.dispose();
    this.rightMaterial.dispose();

    // 移除渲染器
    this.renderer.dispose();
    this.container.removeChild(this.renderer.domElement);

    // 取消事件监听
    this.eventBus.off('hand:landmarks');
  }
}
