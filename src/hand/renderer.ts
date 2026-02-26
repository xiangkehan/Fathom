/**
 * 手部渲染集成
 * 
 * 整合：
 * - VirtualHandModel（模型生成）
 * - HandStateAnimator（状态动画）
 * - BatchEMASmoother（数据平滑）
 * - CoordinateConverter（坐标转换）
 */

import * as THREE from 'three';
import { VirtualHandModel } from './model';
import {
  HandStateAnimator,
  FadeOutAnimator,
  HandStateType,
  getDisplayStateForState,
} from './materials';
import { BatchEMASmoother, CoordinateConverter } from './coords';
import type { HandTrackingResult, DetectedHand } from './types';

/** 渲染器配置 */
export interface HandRendererConfig {
  /** 画布宽度 */
  canvasWidth: number;
  /** 画布高度 */
  canvasHeight: number;
  /** EMA平滑系数 */
  emaAlpha: number;
  /** 深度缩放因子 */
  depthScale: number;
}

/** 默认配置 */
const DEFAULT_RENDERER_CONFIG: HandRendererConfig = {
  canvasWidth: 1280,
  canvasHeight: 720,
  emaAlpha: 0.3,
  depthScale: 10,
};

/** 手部渲染器 */
export class HandRenderer {
  private model: VirtualHandModel;
  private stateAnimator: HandStateAnimator;
  private fadeOutAnimator: FadeOutAnimator;
  private emaSmoother: BatchEMASmoother;
  private converter: CoordinateConverter;
  private config: HandRendererConfig;
  private trackingLostTime = 0;
  private clock: THREE.Clock;

  constructor(config: Partial<HandRendererConfig> = {}) {
    this.config = { ...DEFAULT_RENDERER_CONFIG, ...config };
    this.model = new VirtualHandModel();
    this.stateAnimator = new HandStateAnimator();
    this.fadeOutAnimator = new FadeOutAnimator();
    this.emaSmoother = new BatchEMASmoother(21, {
      alpha: this.config.emaAlpha,
      minDelta: 0.001,
    });
    this.converter = new CoordinateConverter({
      canvasWidth: this.config.canvasWidth,
      canvasHeight: this.config.canvasHeight,
      depthRange: { near: -5, far: 5 },
      mirrorX: true,
    });
    this.clock = new THREE.Clock();
  }

  /** 获取3D模型组 */
  get modelGroup(): THREE.Group {
    return this.model.group;
  }

  /** 更新渲染（每帧调用） */
  update(result: HandTrackingResult | null): void {
    const deltaTime = this.clock.getDelta();

    if (result && result.hands.length > 0) {
      // 有追踪数据
      this.trackingLostTime = 0;
      this.fadeOutAnimator.cancelFade();

      const hand = result.hands[0]; // 目前只处理第一只手
      this.updateHand(hand);
    } else {
      // 追踪丢失
      this.handleTrackingLost(deltaTime);
    }

    // 更新状态动画
    const displayState = this.stateAnimator.update(deltaTime);
    this.applyDisplayState(displayState);
  }

  /** 更新手部模型 */
  private updateHand(hand: DetectedHand): void {
    // EMA平滑
    const smoothed = this.emaSmoother.smoothAll(hand.landmarks);

    // 转换为Three.js坐标
    const threePositions = smoothed.map(
      (lm) => this.converter.toThreeWorld(lm, this.config.depthScale)
    ) as THREE.Vector3[];

    // 更新模型位置
    this.model.updatePositions(threePositions);

    // 更新状态显示
    const stateType = this.getStateFromHand(hand);
    this.stateAnimator.setTargetState(getDisplayStateForState(stateType));
  }

  /** 处理追踪丢失 */
  private handleTrackingLost(deltaTime: number): void {
    this.trackingLostTime += deltaTime;

    // 超过0.5秒开始渐隐
    if (this.trackingLostTime > 0.5) {
      this.fadeOutAnimator.startFadeOut();
    }

    const opacity = this.fadeOutAnimator.update(deltaTime);
    this.model.setOpacity(opacity);

    // 完全消失后设置状态
    if (this.fadeOutAnimator.isFullyFaded()) {
      this.stateAnimator.setTargetState(getDisplayStateForState('lost'));
    }
  }

  /** 从手部数据获取状态类型 */
  private getStateFromHand(hand: DetectedHand): HandStateType {
    const { gesture } = hand;

    if (gesture.isFist) {
      return 'wheel';
    }
    if (gesture.isPinching) {
      return 'pinching';
    }
    // TODO: 检测是否悬停在工具上
    return 'tracking';
  }

  /** 应用显示状态 */
  private applyDisplayState(
    state: ReturnType<typeof this.stateAnimator.getCurrentState>
  ): void {
    // 设置边缘光
    if (state.glowIntensity > 0) {
      this.model.setEdgeGlow(state.glowColor, state.glowIntensity);
    } else {
      this.model.clearEdgeGlow();
    }

    // 设置透明度（如果不是渐隐状态）
    if (!this.fadeOutAnimator.isFullyFaded()) {
      this.model.setOpacity(state.opacity);
    }
  }

  /** 调整画布尺寸 */
  resize(width: number, height: number): void {
    this.config.canvasWidth = width;
    this.config.canvasHeight = height;
    this.converter = new CoordinateConverter({
      canvasWidth: width,
      canvasHeight: height,
      depthRange: { near: -5, far: 5 },
      mirrorX: true,
    });
  }

  /** 销毁资源 */
  dispose(): void {
    this.model.dispose();
    this.clock.stop();
  }
}
