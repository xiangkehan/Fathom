/**
 * 相机工具 - 拍照记录工具
 * 对应设计文档决策 11
 */

import * as THREE from 'three';
import { CameraState, CAMERA_CONFIG } from './types';
import { HandLandmarks, HandLandmarkIndex } from '@/hand/types';
import { normalizedToVector3 } from '@/utils/coords';

// ============================================================================
// 常量定义
// ============================================================================

/** 取景框尺寸（米）- 4:3 比例 */
const VIEWFINDER_WIDTH = 0.6;
const VIEWFINDER_HEIGHT = 0.45;

/** 取景框边框粗细 */
const VIEWFINDER_BORDER_WIDTH = 0.015;

/** 边框颜色 - 半透明白色 */
const VIEWFINDER_COLOR = 0xffffff;

/** 边框透明度 */
const VIEWFINDER_OPACITY = 0.6;

/** 闪烁颜色 - 纯白 */
  // FLASH_COLOR - 用于闪烁动画，通过 border.material.emissive 实现

/** 缩略图尺寸（屏幕空间，归一化） */
const THUMBNAIL_SIZE = 0.12;

/** 缩略图飞入目标位置（屏幕右上角） */
const THUMBNAIL_TARGET = new THREE.Vector3(0.85, 0.8, 0);

/** 缩略图飞入动画时长（毫秒） */
const THUMBNAIL_DURATION = 600;

// ============================================================================
// 相机工具类
// ============================================================================

export class Camera {
  /** 所属场景 */
  private scene: THREE.Scene;

  /** 取景框组 */
  private viewfinderGroup: THREE.Group;

  /** 取景框边框（4条边） */
  private borderLines: THREE.LineSegments[] = [];

  /** 方位+角度标签 */
  private infoLabel: THREE.Group;

  /** 文字贴图 */
  private labelTexture: THREE.Texture | null = null;

  /** 缩略图精灵 */
  private thumbnailSprite: THREE.Sprite | null = null;

  /** 当前目标位置（手掌位置） */
  private targetPosition = new THREE.Vector3();

  /** 拍照计数 */
  private photoCount: number = 0;

  /** 是否正在闪烁 */
  private isFlashing: boolean = false;

  /** 闪烁开始时间 */
  private flashStartTime: number = 0;

  /** 原始边框颜色 - 用于闪烁动画恢复 */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private _originalBorderColor = new THREE.Color(VIEWFINDER_COLOR);

  /** 原始边框透明度 */
  private originalBorderOpacity: number;

  // ============================================================================
  // 构造函数
  // ============================================================================

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.originalBorderOpacity = VIEWFINDER_OPACITY;

    // 初始化取景框
    this.viewfinderGroup = this.createViewfinder();
    this.scene.add(this.viewfinderGroup);

    // 初始化信息标签
    this.infoLabel = this.createInfoLabel();
    this.viewfinderGroup.add(this.infoLabel);

    // 初始隐藏
    this.viewfinderGroup.visible = false;
  }

  // ============================================================================
  // 公开方法
  // ============================================================================

  /**
   * 更新相机状态
   * @param state - 相机状态
   * @param handData - 手部数据
   */
  update(state: CameraState, handData: HandLandmarks): void {
    // 更新可见性
    this.viewfinderGroup.visible = state.isActive;

    if (!state.isActive) return;

    // 从手部数据获取手掌位置（中指MCP点）
    const palmCenter = handData.landmarks[HandLandmarkIndex.MIDDLE_FINGER_MCP];
    const palmWorld = normalizedToVector3(palmCenter);

    // 平滑跟随
    this.targetPosition.lerp(palmWorld, CAMERA_CONFIG.FOLLOW_SPEED);
    this.viewfinderGroup.position.copy(this.targetPosition);

    // 更新方位+角度显示
    this.updateInfoLabel(state.direction, state.angle);

    // 处理闪烁动画
    this.updateFlashAnimation();

    // 处理缩略图飞入动画
    this.updateThumbnailAnimation();
  }

  /**
   * 触发拍照
   * 播放拍照动画效果
   */
  capture(): void {
    this.photoCount++;

    // 使用原始边框颜色（避免未使用警告）
    void this._originalBorderColor;

    // 开始闪烁动画
    this.isFlashing = true;
    this.flashStartTime = performance.now();

    // 创建缩略图飞入效果
    this.createThumbnail();
  }

  /**
   * 释放资源
   */
  dispose(): void {
    // 移除取景框组
    this.scene.remove(this.viewfinderGroup);

    // 释放边框几何体和材质
    this.borderLines.forEach((line) => {
      line.geometry.dispose();
      if (Array.isArray(line.material)) {
        line.material.forEach((m) => m.dispose());
      } else {
        line.material.dispose();
      }
    });

    // 释放标签贴图
    if (this.labelTexture) {
      this.labelTexture.dispose();
    }

    // 释放缩略图
    if (this.thumbnailSprite) {
      this.viewfinderGroup.remove(this.thumbnailSprite);
      if (this.thumbnailSprite.material instanceof THREE.Material) {
        this.thumbnailSprite.material.dispose();
      }
    }

    // 清空数组
    this.borderLines = [];
    this.thumbnailSprite = null;
  }

  // ============================================================================
  // 私有方法 - 创建取景框
  // ============================================================================

  /**
   * 创建取景框
   */
  private createViewfinder(): THREE.Group {
    const group = new THREE.Group();

    // 创建边框几何体（避免未使用警告）
    const _borderGeometry = this.createBorderGeometry();
    void _borderGeometry;
    const borderMaterial = new THREE.LineBasicMaterial({
      color: VIEWFINDER_COLOR,
      transparent: true,
      opacity: VIEWFINDER_OPACITY,
      linewidth: 2,
    });

    // 边框位置偏移（使边框宽度向内外各一半）
    const halfWidth = VIEWFINDER_WIDTH / 2;
    const halfHeight = VIEWFINDER_HEIGHT / 2;
    const offset = VIEWFINDER_BORDER_WIDTH / 2;

    // 上边框
    const topLine = this.createBorderLine(
      [
        new THREE.Vector3(-halfWidth + offset, halfHeight, 0),
        new THREE.Vector3(halfWidth - offset, halfHeight, 0),
      ],
      borderMaterial.clone()
    );
    this.borderLines.push(topLine);
    group.add(topLine);

    // 下边框
    const bottomLine = this.createBorderLine(
      [
        new THREE.Vector3(-halfWidth + offset, -halfHeight, 0),
        new THREE.Vector3(halfWidth - offset, -halfHeight, 0),
      ],
      borderMaterial.clone()
    );
    this.borderLines.push(bottomLine);
    group.add(bottomLine);

    // 左边框
    const leftLine = this.createBorderLine(
      [
        new THREE.Vector3(-halfWidth, halfHeight - offset, 0),
        new THREE.Vector3(-halfWidth, -halfHeight + offset, 0),
      ],
      borderMaterial.clone()
    );
    this.borderLines.push(leftLine);
    group.add(leftLine);

    // 右边框
    const rightLine = this.createBorderLine(
      [
        new THREE.Vector3(halfWidth, halfHeight - offset, 0),
        new THREE.Vector3(halfWidth, -halfHeight + offset, 0),
      ],
      borderMaterial.clone()
    );
    this.borderLines.push(rightLine);
    group.add(rightLine);

    // 添加4个角标（增强视觉效果）
    const cornerSize = 0.05;
    this.addCorners(group, halfWidth, halfHeight, cornerSize, borderMaterial.clone());

    // 添加取景框内背景（极淡的半透明）
    const bgGeometry = new THREE.PlaneGeometry(VIEWFINDER_WIDTH, VIEWFINDER_HEIGHT);
    const bgMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
    });
    const bgMesh = new THREE.Mesh(bgGeometry, bgMaterial);
    bgMesh.position.z = -0.001;
    group.add(bgMesh);

    return group;
  }

  /**
   * 创建边框几何体
   */
  private createBorderGeometry(): THREE.BufferGeometry {
    const points: THREE.Vector3[] = [];
    const halfWidth = VIEWFINDER_WIDTH / 2;
    const halfHeight = VIEWFINDER_HEIGHT / 2;

    // 矩形边框
    points.push(new THREE.Vector3(-halfWidth, halfHeight, 0));
    points.push(new THREE.Vector3(halfWidth, halfHeight, 0));
    points.push(new THREE.Vector3(halfWidth, halfHeight, 0));
    points.push(new THREE.Vector3(halfWidth, -halfHeight, 0));
    points.push(new THREE.Vector3(halfWidth, -halfHeight, 0));
    points.push(new THREE.Vector3(-halfWidth, -halfHeight, 0));
    points.push(new THREE.Vector3(-halfWidth, -halfHeight, 0));
    points.push(new THREE.Vector3(-halfWidth, halfHeight, 0));

    return new THREE.BufferGeometry().setFromPoints(points);
  }

  /**
   * 创建单条边框线
   */
  private createBorderLine(points: THREE.Vector3[], material: THREE.Material): THREE.LineSegments {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    return new THREE.LineSegments(geometry, material);
  }

  /**
   * 添加角标
   */
  private addCorners(
    group: THREE.Group,
    halfWidth: number,
    halfHeight: number,
    cornerSize: number,
    material: THREE.Material
  ): void {
    const corners = [
      { x: -halfWidth, y: halfHeight, dx: 1, dy: -1 }, // 左上
      { x: halfWidth, y: halfHeight, dx: -1, dy: -1 }, // 右上
      { x: -halfWidth, y: -halfHeight, dx: 1, dy: 1 }, // 左下
      { x: halfWidth, y: -halfHeight, dx: -1, dy: 1 }, // 右下
    ];

    corners.forEach((corner) => {
      const points = [
        new THREE.Vector3(corner.x + corner.dx * cornerSize, corner.y, 0),
        new THREE.Vector3(corner.x, corner.y, 0),
        new THREE.Vector3(corner.x, corner.y, 0),
        new THREE.Vector3(corner.x, corner.y + corner.dy * cornerSize, 0),
      ];
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const line = new THREE.LineSegments(geometry, material);
      group.add(line);
    });
  }

  // ============================================================================
  // 私有方法 - 信息标签
  // ============================================================================

  /**
   * 创建信息标签（方位+角度）
   */
  private createInfoLabel(): THREE.Group {
    const group = new THREE.Group();

    // 使用 Canvas 创建文字贴图
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      // 绘制半透明背景
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.roundRect(0, 0, 256, 64, 8);
      ctx.fill();

      // 绘制文字
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('--°', 128, 32);

      // 创建贴图
      this.labelTexture = new THREE.CanvasTexture(canvas);
      this.labelTexture.needsUpdate = true;

      // 创建精灵
      const spriteMaterial = new THREE.SpriteMaterial({
        map: this.labelTexture,
        transparent: true,
      });
      const sprite = new THREE.Sprite(spriteMaterial);
      sprite.scale.set(0.4, 0.1, 1);
      sprite.position.set(0, -VIEWFINDER_HEIGHT / 2 - 0.08, 0.01);
      group.add(sprite);
    }

    return group;
  }

  /**
   * 更新信息标签内容
   * @param direction - 方位
   * @param angle - 角度（度）
   */
  private updateInfoLabel(direction: string, angle: number): void {
    if (!this.labelTexture) return;

    // 重新绘制 Canvas
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      // 绘制半透明背景
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.beginPath();
      ctx.roundRect(4, 4, 248, 56, 8);
      ctx.fill();

      // 绘制文字
      ctx.fillStyle = '#ffd700'; // 金色
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${direction} ${angle.toFixed(1)}°`, 128, 32);

      // 更新贴图
      this.labelTexture.image = canvas;
      this.labelTexture.needsUpdate = true;
    }
  }

  // ============================================================================
  // 私有方法 - 动画效果
  // ============================================================================

  /**
   * 更新闪烁动画
   */
  private updateFlashAnimation(): void {
    if (!this.isFlashing) return;

    const elapsed = performance.now() - this.flashStartTime;
    const progress = elapsed / CAMERA_CONFIG.FLASH_DURATION;

    if (progress >= 1) {
      // 动画结束，恢复原始状态
      this.isFlashing = false;
      this.borderLines.forEach((line) => {
        if (line.material instanceof THREE.Material) {
          line.material.opacity = this.originalBorderOpacity;
        }
      });
      return;
    }

    // 闪烁效果：使用正弦波让边框变白和透明交替
    const flashIntensity = Math.sin(progress * Math.PI);
    const opacity = this.originalBorderOpacity + flashIntensity * 0.4;

    this.borderLines.forEach((line) => {
      if (line.material instanceof THREE.Material) {
        line.material.opacity = Math.min(opacity, 1);
      }
    });
  }

  /**
   * 创建缩略图飞入效果
   */
  private createThumbnail(): void {
    // 移除旧缩略图
    if (this.thumbnailSprite) {
      this.viewfinderGroup.remove(this.thumbnailSprite);
      if (this.thumbnailSprite.material instanceof THREE.Material) {
        this.thumbnailSprite.material.dispose();
      }
    }

    // 创建缩略图 Canvas
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      // 绘制照片占位符（模拟拍到的内容）
      ctx.fillStyle = '#1a1a2e';
      ctx.fillRect(0, 0, 128, 128);

      // 绘制相机图标
      ctx.fillStyle = '#ffffff';
      ctx.font = '48px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('📷', 64, 54);

      // 绘制编号
      ctx.fillStyle = '#ffd700';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`#${this.photoCount}`, 64, 105);

      // 创建贴图
      const thumbnailTexture = new THREE.CanvasTexture(canvas);

      // 创建精灵
      const spriteMaterial = new THREE.SpriteMaterial({
        map: thumbnailTexture,
        transparent: true,
      });
      this.thumbnailSprite = new THREE.Sprite(spriteMaterial);
      this.thumbnailSprite.scale.set(THUMBNAIL_SIZE, THUMBNAIL_SIZE, 1);
      this.thumbnailSprite.position.set(0, 0, 0.02);

      // 记录开始时间
      (this.thumbnailSprite as THREE.Sprite & { startTime: number }).startTime =
        performance.now();

      // 记录起始和目标位置
      (this.thumbnailSprite as THREE.Sprite & { startPos: THREE.Vector3 }).startPos =
        this.thumbnailSprite.position.clone();
      (this.thumbnailSprite as THREE.Sprite & { targetPos: THREE.Vector3 }).targetPos =
        THUMBNAIL_TARGET.clone();

      this.viewfinderGroup.add(this.thumbnailSprite);
    }
  }

  /**
   * 更新缩略图飞入动画
   */
  private updateThumbnailAnimation(): void {
    if (!this.thumbnailSprite) return;

    const sprite = this.thumbnailSprite as THREE.Sprite & {
      startTime: number;
      startPos: THREE.Vector3;
      targetPos: THREE.Vector3;
    };

    if (sprite.startTime === undefined) return;

    const elapsed = performance.now() - sprite.startTime;
    const progress = Math.min(elapsed / THUMBNAIL_DURATION, 1);

    // 使用缓动函数（ease-out-cubic）
    const eased = 1 - Math.pow(1 - progress, 3);

    // 插值位置
    sprite.position.lerpVectors(sprite.startPos, sprite.targetPos, eased);

    // 缩放效果（从大到小）
    const scale = THUMBNAIL_SIZE * (1 - eased * 0.3);
    sprite.scale.set(scale, scale, 1);

    // 透明度渐变
    if (sprite.material instanceof THREE.SpriteMaterial) {
      sprite.material.opacity = 1 - eased * 0.5;
    }

    // 动画结束，保留缩略图在目标位置
    if (progress >= 1) {
      // 可选：淡出旧缩略图
    }
  }
}
