/**
 * 罗盘工具 - 二十四山方位测量工具
 * 对应设计文档决策 12
 */

import * as THREE from 'three';

import { COMPASS_CONFIG, CompassState, FengShuiDirection, ToolType } from './types';
import { HandLandmarks, HandLandmarkIndex } from '@/hand/types';
import { normalizedToWorld } from '@/utils/coords';

/** 罗盘半径（米） */
const COMPASS_RADIUS = 0.15;

/** 召唤动画时长（毫秒） */
const SPAWN_DURATION = 500;

/** 二十四山配置 - 决策 12 */
interface DirectionConfig {
  name: string;          // 方位名称
  angle: number;          // 起始角度（度）
  span: number;          // 角度跨度（度）
  category: string;     // 分类（四正/四维/八干/四墓/四长生）
}

/** 二十四山方位配置 */
const DIRECTIONS: DirectionConfig[] = [
  // 四正（每个占15度）
  { name: '子', angle: 0, span: 15, category: '四正' },
  { name: '癸', angle: 15, span: 15, category: '四正' },
  { name: '丑', angle: 30, span: 15, category: '四墓' },
  { name: '艮', angle: 45, span: 15, category: '四维' },
  { name: '寅', angle: 60, span: 15, category: '四长生' },
  { name: '甲', angle: 75, span: 15, category: '八干' },
  { name: '卯', angle: 90, span: 15, category: '四正' },
  { name: '乙', angle: 105, span: 15, category: '八干' },
  { name: '辰', angle: 120, span: 15, category: '四墓' },
  { name: '巽', angle: 135, span: 15, category: '四维' },
  { name: '巳', angle: 150, span: 15, category: '四长生' },
  { name: '丙', angle: 165, span: 15, category: '八干' },
  { name: '午', angle: 180, span: 15, category: '四正' },
  { name: '丁', angle: 195, span: 15, category: '八干' },
  { name: '未', angle: 210, span: 15, category: '四墓' },
  { name: '坤', angle: 225, span: 15, category: '四维' },
  { name: '申', angle: 240, span: 15, category: '四长生' },
  { name: '庚', angle: 255, span: 15, category: '八干' },
  { name: '酉', angle: 270, span: 15, category: '四正' },
  { name: '辛', angle: 285, span: 15, category: '八干' },
  { name: '戌', angle: 300, span: 15, category: '四墓' },
  { name: '乾', angle: 315, span: 15, category: '四维' },
  { name: '亥', angle: 330, span: 15, category: '四长生' },
  { name: '壬', angle: 345, span: 15, category: '八干' },
];

/**
 * 罗盘工具类
 * 二十四山方位测量工具，用于测量手掌朝向的方位
 */
export class Compass {
  /** Three.js 场景引用 */
  private scene: THREE.Scene;

  /** 工具组 */
  private group: THREE.Group;

  /** 罗盘底座圆盘 */
  private baseDisk: THREE.Mesh;

  /** 方位标记 Sprite 数组 */
  private directionSprites: THREE.Sprite[] = [];

  /** 当前高亮方向指示器 */
  private indicatorMesh: THREE.Mesh;

  /** 中心指示器 */
  private centerIndicator: THREE.Mesh;

  /** 方位描述标签 Sprite */
  private labelSprite: THREE.Sprite;

  /** 当前状态 */
  private state: CompassState;

  /** 召唤动画开始时间 */
  private spawnStartTime: number = 0;

  /** 召唤动画是否在进行 */
  private isSpawning: boolean = false;

  /** 召唤动画手掌中心位置 */
  private spawnOrigin: THREE.Vector3 = new THREE.Vector3();

  /**
   * 创建罗盘工具
   * @param scene - Three.js 场景
   */
  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 初始化状态
    this.state = this.createInitialState();

    // 创建工具组
    this.group = new THREE.Group();
    this.group.visible = false;

    // 创建罗盘底座
    this.baseDisk = this.createBaseDisk();

    // 创建方位标记
    this.createDirectionMarkers();

    // 创建方向指示器
    this.indicatorMesh = this.createIndicator();

    // 创建中心指示器
    this.centerIndicator = this.createCenterIndicator();

    // 创建方位描述标签
    this.labelSprite = this.createLabelSprite();

    // 添加到组
    this.group.add(this.baseDisk);
    this.directionSprites.forEach((sprite) => this.group.add(sprite));
    this.group.add(this.indicatorMesh);
    this.group.add(this.centerIndicator);
    this.group.add(this.labelSprite);

    // 添加到场景
    this.scene.add(this.group);
  }

  /**
   * 创建初始状态
   */
  private createInitialState(): CompassState {
    return {
      type: ToolType.COMPASS,
      handType: 'RIGHT' as any,
      isActive: false,
      spawnProgress: 0,
      angle: 0,
      direction: FengShuiDirection.ZI,
      description: '子山午向',
    };
  }

  /**
   * 创建罗盘底座圆盘
   */
  private createBaseDisk(): THREE.Mesh {
    const geometry = new THREE.CircleGeometry(COMPASS_RADIUS, 64);
    const material = new THREE.MeshBasicMaterial({
      color: COMPASS_CONFIG.BACKGROUND_COLOR,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2; // 水平放置
    return mesh;
  }

  /**
   * 创建方位标记
   */
  private createDirectionMarkers(): void {
    DIRECTIONS.forEach((dir, index) => {
      // 计算方位标记的位置（在外圈）
      const angleRad = THREE.MathUtils.degToRad(dir.angle + dir.span / 2);
      const markerRadius = COMPASS_RADIUS * 0.85;
      const x = Math.sin(angleRad) * markerRadius;
      const z = Math.cos(angleRad) * markerRadius;

      // 创建文字 Sprite
      const sprite = this.createTextSprite(dir.name, {
        fontSize: 0.04,
        textColor: COMPASS_CONFIG.TEXT_COLOR,
        backgroundColor: 'transparent',
        padding: 0,
        borderRadius: 0,
      });

      sprite.position.set(x, 0.001, z);
      sprite.scale.set(0.08, 0.04, 1);

      // 使 Sprite 始终朝向相机（水平旋转）
      sprite.userData = {
        directionIndex: index,
        directionName: dir.name,
        category: dir.category,
      };

      this.directionSprites.push(sprite);
    });
  }

  /**
   * 创建方向指示器（当前高亮方向）
   */
  private createIndicator(): THREE.Mesh {
    const geometry = new THREE.ConeGeometry(0.02, 0.04, 3);
    const material = new THREE.MeshBasicMaterial({
      color: 0xff0000, // 红色指示器
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(0, 0.005, -COMPASS_RADIUS * 0.6);
    return mesh;
  }

  /**
   * 创建中心指示器（指南针针）
   */
  private createCenterIndicator(): THREE.Mesh {
    const geometry = new THREE.CircleGeometry(0.015, 32);
    const material = new THREE.MeshBasicMaterial({
      color: COMPASS_CONFIG.TEXT_COLOR,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.002;
    return mesh;
  }

  /**
   * 创建文字 Sprite
   */
  private createTextSprite(
    text: string,
    options: {
      fontSize: number;
      textColor: string;
      backgroundColor: string;
      padding: number;
      borderRadius: number;
    }
  ): THREE.Sprite {
    const { fontSize, textColor, backgroundColor, padding, borderRadius } = options;

    // 创建 Canvas
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;

    // 设置画布大小
    const scale = 2; // 提高清晰度
    const textWidth = text.length * fontSize * scale;
    const textHeight = fontSize * scale * 1.5;
    canvas.width = textWidth + padding * scale * 2;
    canvas.height = textHeight + padding * scale * 2;

    // 绘制背景
    if (backgroundColor && backgroundColor !== 'transparent') {
      context.fillStyle = backgroundColor;
      if (borderRadius > 0) {
        this.roundRect(context, padding, padding, textWidth, textHeight, borderRadius * scale);
        context.fill();
      } else {
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
    }

    // 绘制文字
    context.font = `bold ${fontSize * scale}px "Microsoft YaHei", "SimHei", sans-serif`;
    context.fillStyle = textColor;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width / 2, canvas.height / 2);

    // 创建纹理
    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    // 创建 Sprite
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
    });
    const sprite = new THREE.Sprite(material);

    return sprite;
  }

  /**
   * 绘制圆角矩形
   */
  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * 创建方位描述标签
   */
  private createLabelSprite(): THREE.Sprite {
    const sprite = this.createTextSprite('子山午向', {
      fontSize: 0.05,
      textColor: COMPASS_CONFIG.TEXT_COLOR,
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      padding: 0.01,
      borderRadius: 0.005,
    });

    sprite.position.set(0, 0.15, 0);
    sprite.scale.set(0.2, 0.1, 1);

    return sprite;
  }

  /**
   * 更新方位描述标签
   */
  private updateLabel(text: string): void {
    // 移除旧 Sprite
    if (this.labelSprite.parent) {
      this.group.remove(this.labelSprite);
    }
    this.labelSprite.material.map?.dispose();
    (this.labelSprite.material as THREE.Material).dispose();

    // 创建新 Sprite
    this.labelSprite = this.createTextSprite(text, {
      fontSize: 0.05,
      textColor: COMPASS_CONFIG.TEXT_COLOR,
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      padding: 0.01,
      borderRadius: 0.005,
    });

    this.labelSprite.position.set(0, 0.15, 0);
    this.labelSprite.scale.set(0.2, 0.1, 1);

    this.group.add(this.labelSprite);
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
    this.group.position.copy(palmCenter);
    this.group.scale.set(0, 0, 0);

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

    let center = new THREE.Vector3();
    for (const idx of palmIndices) {
      const landmark = handData.landmarks[idx];
      const worldPos = normalizedToWorld(landmark);
      center.add(new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z));
    }
    center.divideScalar(palmIndices.length);

    return center;
  }

  /**
   * 计算手掌朝向角度（0-360度）
   * 使用手掌法向量在水平面上的投影来计算朝向
   */
  private calculateHandDirection(handData: HandLandmarks): number {
    // 获取手腕和中指MCP来计算手掌朝向
    const wrist = handData.landmarks[HandLandmarkIndex.WRIST];
    const middleMcp = handData.landmarks[HandLandmarkIndex.MIDDLE_FINGER_MCP];

    // 计算手腕到中指MCP的方向向量（在XY平面上）
    const dx = middleMcp.x - wrist.x;
    const dy = middleMcp.y - wrist.y;

    // 计算角度（0度为正北/子，逆时针增加）
    // 在MediaPipe坐标系中，X向右，Y向上
    let angle = Math.atan2(dx, dy); // 注意：这里用dx作为x，dy作为y

    // 转换为0-360度
    angle = THREE.MathUtils.radToDeg(angle);
    if (angle < 0) {
      angle += 360;
    }

    return angle;
  }

  /**
   * 根据角度获取二十四山方位
   */
  private getDirectionFromAngle(angle: number): { direction: FengShuiDirection; description: string } {
    // 规范化角度到0-360
    let normalizedAngle = angle % 360;
    if (normalizedAngle < 0) normalizedAngle += 360;

    // 找到对应的方位
    let matchedDirection: FengShuiDirection = FengShuiDirection.ZI;
    let description = '子山午向';

    for (let i = 0; i < DIRECTIONS.length; i++) {
      const dir = DIRECTIONS[i];
      const endAngle = dir.angle + dir.span;

      if (normalizedAngle >= dir.angle && normalizedAngle < endAngle) {
        matchedDirection = this.getDirectionEnum(dir.name);
        description = this.generateDescription(matchedDirection, normalizedAngle);
        break;
      }
    }

    return { direction: matchedDirection, description };
  }

  /**
   * 将方位名称转换为枚举值
   */
  private getDirectionEnum(name: string): FengShuiDirection {
    const mapping: Record<string, FengShuiDirection> = {
      子: FengShuiDirection.ZI,
      午: FengShuiDirection.WU,
      卯: FengShuiDirection.MAO,
      酉: FengShuiDirection.YOU,
      乾: FengShuiDirection.QIAN,
      坤: FengShuiDirection.KUN,
      艮: FengShuiDirection.GEN,
      巽: FengShuiDirection.XUN,
      甲: FengShuiDirection.JIA,
      乙: FengShuiDirection.YI,
      丙: FengShuiDirection.BING,
      丁: FengShuiDirection.DING,
      庚: FengShuiDirection.GENG,
      辛: FengShuiDirection.XIN,
      壬: FengShuiDirection.REN,
      癸: FengShuiDirection.GUI,
      辰: FengShuiDirection.CHEN,
      戌: FengShuiDirection.XU,
      丑: FengShuiDirection.CHOU,
      未: FengShuiDirection.WEI,
      寅: FengShuiDirection.YIN,
      申: FengShuiDirection.SHEN,
      巳: FengShuiDirection.SI,
      亥: FengShuiDirection.HAI,
    };

    return mapping[name] || FengShuiDirection.ZI;
  }

  /**
   * 生成方位描述
   */
  private generateDescription(direction: FengShuiDirection, angle: number): string {
    // 计算对向（相差180度）
    const oppositeAngle = (angle + 180) % 360;
    const oppositeIndex = Math.floor(oppositeAngle / 15) % 24;
    const oppositeName = DIRECTIONS[oppositeIndex]?.name || '午';

    // 获取当前方位名称
    const currentName = direction;

    return `${currentName}山${oppositeName}向`;
  }

  /**
   * 更新工具状态
   * @param state - 工具状态
   * @param handData - 手部关键点数据
   */
  public update(state: CompassState, handData: HandLandmarks): void {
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

    // 计算手掌朝向角度
    const angle = this.calculateHandDirection(handData);
    this.state.angle = angle;

    // 获取二十四山方位
    const { direction, description } = this.getDirectionFromAngle(angle);
    this.state.direction = direction;
    this.state.description = description;

    // 更新罗盘显示
    this.updateCompass(angle);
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

    // 从手掌中心向目标位置插值
    const palmCenter = this.calculatePalmCenter(handData);
    this.group.position.lerpVectors(this.spawnOrigin, palmCenter, eased);

    // 更新缩放
    const scale = eased;
    this.group.scale.set(scale, scale, scale);

    // 动画结束
    if (progress >= 1) {
      this.isSpawning = false;
    }
  }

  /**
   * EaseOutCubic 缓动函数
   */
  private easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
  }

  /**
   * 更新罗盘显示
   */
  private updateCompass(angle: number): void {
    // 旋转指示器到当前角度
    const angleRad = THREE.MathUtils.degToRad(angle);
    this.indicatorMesh.rotation.y = -angleRad;

    // 更新方位描述标签
    this.updateLabel(this.state.description);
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
  public getState(): CompassState {
    return this.state;
  }

  /**
   * 释放资源
   */
  public dispose(): void {
    // 释放底座
    this.baseDisk.geometry.dispose();
    (this.baseDisk.material as THREE.Material).dispose();

    // 释放方向标记
    this.directionSprites.forEach((sprite) => {
      sprite.material.map?.dispose();
      (sprite.material as THREE.Material).dispose();
    });

    // 释放指示器
    this.indicatorMesh.geometry.dispose();
    (this.indicatorMesh.material as THREE.Material).dispose();

    // 释放中心指示器
    this.centerIndicator.geometry.dispose();
    (this.centerIndicator.material as THREE.Material).dispose();

    // 释放标签
    this.labelSprite.material.map?.dispose();
    (this.labelSprite.material as THREE.Material).dispose();

    // 从场景移除
    this.scene.remove(this.group);
  }
}
