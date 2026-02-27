/**
 * 营造尺工具 - 双端点测量工具
 * 对应设计文档决策 4, 13
 */

import * as THREE from 'three';

import { ChiselRulerState, EndpointState, RULER_CONFIG, ToolType } from './types';
import { HandLandmarks, HandLandmarkIndex } from '@/hand/types';
import { GLOW_COLORS } from '@/hand/types';
import { distanceXY, emaSmooth3D, normalizedToWorld } from '@/utils/coords';
import type { WorldCoord } from '@/utils/coords';

/** 端点球体半径（米） */
const ENDPOINT_RADIUS = 0.02;

/** 连接线半径（米） */
const LINE_RADIUS = 0.005;

/** 召唤动画时长（毫秒） */
const SPAWN_DURATION = 500;

/** 标签画布宽度 */
const LABEL_CANVAS_WIDTH = 256;

/** 标签画布高度 */
const LABEL_CANVAS_HEIGHT = 128;

/**
 * 文本标签 Sprite 封装类
 * 使用 Canvas 绘制文本并创建 Sprite
 */
class TextLabelSprite {
  public mesh: THREE.Sprite;

  private canvas: HTMLCanvasElement;

  private context: CanvasRenderingContext2D;

  private texture: THREE.CanvasTexture;

  constructor(text: string) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = LABEL_CANVAS_WIDTH;
    this.canvas.height = LABEL_CANVAS_HEIGHT;
    this.context = this.canvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;

    const material = new THREE.SpriteMaterial({
      map: this.texture,
      transparent: true,
    });

    this.mesh = new THREE.Sprite(material);
    this.mesh.scale.set(0.2, 0.1, 1);

    this.setText(text);
  }

  /**
   * 设置标签文本
   * @param text - 标签文本（支持换行用 \n）
   */
  setText(text: string): void {
    const { context, canvas } = this;

    // 清空画布
    context.clearRect(0, 0, canvas.width, canvas.height);

    // 绘制背景
    context.fillStyle = 'rgba(30, 39, 46, 0.8)';
    this.roundRect(context, 0, 0, canvas.width, canvas.height, 10);
    context.fill();

    // 绘制文字
    context.fillStyle = '#ffffff';
    context.font = 'bold 36px "Microsoft YaHei", "Heiti SC", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    const lines = text.split('\n');
    const lineHeight = 40;
    const startY = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;

    lines.forEach((line, index) => {
      context.fillText(line, canvas.width / 2, startY + index * lineHeight);
    });

    // 更新纹理
    this.texture.needsUpdate = true;
  }

  /**
   * 绘制圆角矩形
   */
  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  /**
   * 释放资源
   */
  dispose(): void {
    this.texture.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/**
 * 营造尺工具类
 * 双端点测量工具，用于测量XY平面距离
 */
export class ChiselRuler {
  /** Three.js 场景引用 */
  private scene: THREE.Scene;

  /** 工具组 */
  private group: THREE.Group;

  /** 端点1球体 */
  private endpoint1Mesh: THREE.Mesh;

  /** 端点2球体 */
  private endpoint2Mesh: THREE.Mesh;

  /** 连接线圆柱体 */
  private lineMesh: THREE.Mesh;

  /** 距离标签 */
  private labelSprite: TextLabelSprite;

  /** 当前状态 */
  private state: ChiselRulerState;

  /** 上一帧平滑的位置 */
  private prevSmoothedPos1: WorldCoord;

  private prevSmoothedPos2: WorldCoord;

  /** 召唤动画开始时间 */
  private spawnStartTime: number = 0;

  /** 召唤动画是否在进行 */
  private isSpawning: boolean = false;

  /** 召唤动画手掌中心位置 */
  private spawnOrigin: THREE.Vector3 = new THREE.Vector3();

  /**
   * 创建营造尺工具
   * @param scene - Three.js 场景
   */
  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 初始化状态
    this.state = this.createInitialState();

    // 初始化上一帧平滑位置
    this.prevSmoothedPos1 = { x: 0, y: 0, z: 0 };
    this.prevSmoothedPos2 = { x: 0, y: 0, z: 0 };

    // 创建工具组
    this.group = new THREE.Group();
    this.group.visible = false;

    // 创建端点球体
    this.endpoint1Mesh = this.createEndpointMesh();
    this.endpoint2Mesh = this.createEndpointMesh();

    // 创建连接线
    this.lineMesh = this.createLineMesh();

    // 创建距离标签
    this.labelSprite = new TextLabelSprite('0.00m\n0.00 尺');

    // 添加到组
    this.group.add(this.endpoint1Mesh);
    this.group.add(this.endpoint2Mesh);
    this.group.add(this.lineMesh);
    this.group.add(this.labelSprite.mesh);

    // 添加到场景
    this.scene.add(this.group);
  }

  /**
   * 创建初始状态
   */
  private createInitialState(): ChiselRulerState {
    return {
      type: ToolType.CHISEL_RULER,
      handType: 'RIGHT' as any,
      isActive: false,
      spawnProgress: 0,
      endpoint1: EndpointState.IDLE,
      endpoint2: EndpointState.IDLE,
      position1: { x: 0, y: 0, z: 0 },
      position2: { x: 0, y: 0, z: 0 },
      distanceXY: 0,
      distanceChiso: 0,
    };
  }

  /**
   * 创建端点球体 Mesh
   */
  private createEndpointMesh(): THREE.Mesh {
    const geometry = new THREE.SphereGeometry(ENDPOINT_RADIUS, 32, 32);
    const material = new THREE.MeshBasicMaterial({
      color: GLOW_COLORS.normal,
      transparent: true,
      opacity: 0.8,
    });
    const mesh = new THREE.Mesh(geometry, material);
    return mesh;
  }

  /**
   * 创建连接线圆柱体 Mesh
   */
  private createLineMesh(): THREE.Mesh {
    // 初始长度为1，方向沿Z轴
    const geometry = new THREE.CylinderGeometry(LINE_RADIUS, LINE_RADIUS, 1, 16);
    const material = new THREE.MeshBasicMaterial({
      color: GLOW_COLORS.normal,
      transparent: true,
      opacity: 0.6,
    });
    const mesh = new THREE.Mesh(geometry, material);
    // 调整圆柱体中心点，使其从端点1延伸到端点2
    // 初始将原点设在底部，Y轴朝上
    geometry.translate(0, 0.5, 0);
    // 旋转使Y轴指向Z轴方向
    geometry.rotateX(-Math.PI / 2);
    return mesh;
  }

  /**
   * 启动召唤动画
   * @param handData - 手部数据，用于获取手掌中心
   */
  public startSpawn(handData: HandLandmarks): void {
    // 获取手掌中心位置
    const palmCenter = this.calculatePalmCenter(handData);
    this.spawnOrigin.copy(palmCenter);

    // 设置初始位置为手掌中心，缩放为0
    this.endpoint1Mesh.position.copy(this.spawnOrigin);
    this.endpoint2Mesh.position.copy(this.spawnOrigin);
    this.lineMesh.position.copy(this.spawnOrigin);
    this.labelSprite.mesh.position.copy(this.spawnOrigin);
    this.labelSprite.mesh.scale.set(0, 0, 1);

    // 启动动画
    this.isSpawning = true;
    this.spawnStartTime = performance.now();
    this.state.isActive = true;
    this.group.visible = true;
  }

  /**
   * 计算手掌中心位置
   */
  private calculatePalmCenter(handData: HandLandmarks): THREE.Vector3 {
    const palmIndices = [
      HandLandmarkIndex.WRIST,
      HandLandmarkIndex.INDEX_FINGER_MCP,
      HandLandmarkIndex.MIDDLE_FINGER_MCP,
      HandLandmarkIndex.RING_FINGER_MCP,
      HandLandmarkIndex.PINKY_MCP,
    ];

    const center = new THREE.Vector3();
    for (const idx of palmIndices) {
      const landmark = handData.landmarks[idx];
      const worldPos = normalizedToWorld(landmark);
      center.add(new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z));
    }
    center.divideScalar(palmIndices.length);

    return center;
  }

  /**
   * 更新工具状态
   * @param state - 工具状态
   * @param handData - 手部关键点数据
   */
  public update(state: ChiselRulerState, handData: HandLandmarks): void {
    this.state = state;

    // 如果工具未激活，直接返回
    if (!state.isActive && !this.isSpawning) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;

    // 处理召唤动画
    if (this.isSpawning) {
      this.updateSpawnAnimation(handData);
      return;
    }

    // 获取拇指和食指指尖的世界坐标
    const thumbTip = handData.landmarks[HandLandmarkIndex.THUMB_TIP];
    const indexTip = handData.landmarks[HandLandmarkIndex.INDEX_FINGER_TIP];

    const thumbWorld = normalizedToWorld(thumbTip);
    const indexWorld = normalizedToWorld(indexTip);

    // 根据端点状态决定位置
    const pos1 = this.getEndpointPosition(state.endpoint1, thumbWorld, this.prevSmoothedPos1);
    const pos2 = this.getEndpointPosition(state.endpoint2, indexWorld, this.prevSmoothedPos2);

    // EMA 平滑
    this.prevSmoothedPos1 = emaSmooth3D(pos1, this.prevSmoothedPos1, RULER_CONFIG.EMA_ALPHA);
    this.prevSmoothedPos2 = emaSmooth3D(pos2, this.prevSmoothedPos2, RULER_CONFIG.EMA_ALPHA);

    // 更新状态
    this.state.position1 = this.prevSmoothedPos1;
    this.state.position2 = this.prevSmoothedPos2;

    // 计算 XY 平面距离
    this.state.distanceXY = distanceXY(this.prevSmoothedPos1, this.prevSmoothedPos2);
    // 转换为营造尺
    this.state.distanceChiso = this.state.distanceXY * RULER_CONFIG.METER_TO_CHISO;

    // 更新 3D 对象
    this.updateMeshes();
  }

  /**
   * 获取端点位置
   * @param endpointState - 端点状态
   * @param currentPos - 当前原始位置
   * @param smoothedPos - 平滑后的位置
   */
  private getEndpointPosition(
    endpointState: EndpointState,
    currentPos: WorldCoord,
    smoothedPos: WorldCoord,
  ): WorldCoord {
    // 如果端点被锁定或移动中，使用平滑位置
    if (endpointState === EndpointState.LOCKED || endpointState === EndpointState.MOVING) {
      return smoothedPos;
    }
    // 空闲状态使用当前位置
    return currentPos;
  }

  /**
   * 更新召唤动画
   */
  private updateSpawnAnimation(handData: HandLandmarks): void {
    const elapsed = performance.now() - this.spawnStartTime;
    const progress = Math.min(elapsed / SPAWN_DURATION, 1);

    // 使用 easeOutCubic 缓动函数
    const eased = this.easeOutCubic(progress);

    // 更新召唤进度
    this.state.spawnProgress = eased;

    // 获取目标端点位置
    const thumbTip = handData.landmarks[HandLandmarkIndex.THUMB_TIP];
    const indexTip = handData.landmarks[HandLandmarkIndex.INDEX_FINGER_TIP];

    const thumbWorld = normalizedToWorld(thumbTip);
    const indexWorld = normalizedToWorld(indexTip);

    // 从手掌中心向目标位置插值
    this.endpoint1Mesh.position.lerpVectors(
      this.spawnOrigin,
      new THREE.Vector3(thumbWorld.x, thumbWorld.y, thumbWorld.z),
      eased,
    );
    this.endpoint2Mesh.position.lerpVectors(
      this.spawnOrigin,
      new THREE.Vector3(indexWorld.x, indexWorld.y, indexWorld.z),
      eased,
    );

    // 更新连接线和标签
    this.updateMeshes();

    // 更新标签缩放
    this.labelSprite.mesh.scale.set(eased * 0.2, eased * 0.1, 1);

    // 动画结束
    if (progress >= 1) {
      this.isSpawning = false;
      // 初始化平滑位置
      this.prevSmoothedPos1 = {
        x: this.endpoint1Mesh.position.x,
        y: this.endpoint1Mesh.position.y,
        z: this.endpoint1Mesh.position.z,
      };
      this.prevSmoothedPos2 = {
        x: this.endpoint2Mesh.position.x,
        y: this.endpoint2Mesh.position.y,
        z: this.endpoint2Mesh.position.z,
      };
    }
  }

  /**
   * EaseOutCubic 缓动函数
   */
  private easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
  }

  /**
   * 更新 3D 对象位置和方向
   */
  private updateMeshes(): void {
    const pos1 = new THREE.Vector3(
      this.state.position1.x,
      this.state.position1.y,
      this.state.position1.z,
    );
    const pos2 = new THREE.Vector3(
      this.state.position2.x,
      this.state.position2.y,
      this.state.position2.z,
    );

    // 更新端点位置
    this.endpoint1Mesh.position.copy(pos1);
    this.endpoint2Mesh.position.copy(pos2);

    // 更新连接线
    this.updateLine(pos1, pos2);

    // 更新标签位置和内容
    this.updateLabel(pos1, pos2);
  }

  /**
   * 更新连接线
   */
  private updateLine(pos1: THREE.Vector3, pos2: THREE.Vector3): void {
    // 设置线段起点
    this.lineMesh.position.copy(pos1);

    // 计算方向和长度
    const direction = new THREE.Vector3().subVectors(pos2, pos1);
    const length = direction.length();

    // 设置缩放（使圆柱体长度为两点距离）
    this.lineMesh.scale.set(1, length, 1);

    // 使连接线指向端点2
    if (length > 0.001) {
      this.lineMesh.lookAt(pos2);
    }
  }

  /**
   * 更新标签
   */
  private updateLabel(pos1: THREE.Vector3, pos2: THREE.Vector3): void {
    // 标签位置设为两点中点，稍微向上偏移
    const midpoint = new THREE.Vector3().addVectors(pos1, pos2).multiplyScalar(0.5);
    midpoint.y += 0.05;

    this.labelSprite.mesh.position.copy(midpoint);

    // 更新标签内容
    const meterText = this.state.distanceXY.toFixed(2);
    const chisoText = this.state.distanceChiso.toFixed(2);
    this.labelSprite.setText(`${meterText}m\n${chisoText} 尺`);
  }

  /**
   * 设置端点1状态
   */
  public setEndpoint1State(state: EndpointState): void {
    this.state.endpoint1 = state;
    this.updateEndpointColor();
  }

  /**
   * 设置端点2状态
   */
  public setEndpoint2State(state: EndpointState): void {
    this.state.endpoint2 = state;
    this.updateEndpointColor();
  }

  /**
   * 更新端点颜色（根据锁定状态）
   */
  private updateEndpointColor(): void {
    const color1 = this.state.endpoint1 === EndpointState.LOCKED ? GLOW_COLORS.pinch : GLOW_COLORS.normal;
    const color2 = this.state.endpoint2 === EndpointState.LOCKED ? GLOW_COLORS.pinch : GLOW_COLORS.normal;

    (this.endpoint1Mesh.material as THREE.MeshBasicMaterial).color.setHex(color1);
    (this.endpoint2Mesh.material as THREE.MeshBasicMaterial).color.setHex(color2);
  }

  /**
   * 隐藏工具
   */
  public hide(): void {
    this.group.visible = false;
    this.state.isActive = false;
    this.isSpawning = false;
  }

  /**
   * 显示工具
   */
  public show(): void {
    this.group.visible = true;
    this.state.isActive = true;
  }

  /**
   * 获取当前状态
   */
  public getState(): ChiselRulerState {
    return this.state;
  }

  /**
   * 释放资源
   */
  public dispose(): void {
    // 移除所有子对象
    this.endpoint1Mesh.geometry.dispose();
    (this.endpoint1Mesh.material as THREE.Material).dispose();
    this.endpoint2Mesh.geometry.dispose();
    (this.endpoint2Mesh.material as THREE.Material).dispose();
    this.lineMesh.geometry.dispose();
    (this.lineMesh.material as THREE.Material).dispose();

    // 释放标签资源
    this.labelSprite.dispose();

    // 从场景移除
    this.scene.remove(this.group);
  }
}
