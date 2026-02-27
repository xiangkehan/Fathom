/**
 * 手部渲染集成 - 双手版本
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

/** 左右手颜色标识 */
const HAND_COLORS = {
  Left: {
    glow: new THREE.Color(0x4FC3F7),  // 浅蓝色 - 左手
    label: '左',
  },
  Right: {
    glow: new THREE.Color(0xFF8A65),  // 橙色 - 右手
    label: '右',
  },
};

/** 单手渲染状态 */
interface HandState {
  model: VirtualHandModel;
  smoother: BatchEMASmoother;
  stateAnimator: HandStateAnimator;
  fadeOutAnimator: FadeOutAnimator;
  trackingLostTime: number;
  isVisible: boolean;
}

/** 手部渲染器 - 支持双手 */
export class HandRenderer {
  private config: HandRendererConfig;
  private converter: CoordinateConverter;
  private clock: THREE.Clock;
  
  // 双手状态
  private leftHand: HandState;
  private rightHand: HandState;
  
  // 主模型组（包含双手）
  private mainGroup: THREE.Group;

  constructor(config: Partial<HandRendererConfig> = {}) {
    this.config = { ...DEFAULT_RENDERER_CONFIG, ...config };
    
    this.mainGroup = new THREE.Group();
    this.mainGroup.name = 'HandRenderer';
    
    // 初始化坐标转换器
    this.converter = new CoordinateConverter({
      canvasWidth: this.config.canvasWidth,
      canvasHeight: this.config.canvasHeight,
      depthRange: { near: -5, far: 5 },
      mirrorX: true,
    });
    
    // 初始化左手状态
    this.leftHand = this.createHandState('Left');
    this.mainGroup.add(this.leftHand.model.group);
    
    // 初始化右手状态
    this.rightHand = this.createHandState('Right');
    this.mainGroup.add(this.rightHand.model.group);
    
    this.clock = new THREE.Clock();
  }

  /** 创建单手渲染状态 */
  private createHandState(handedness: 'Left' | 'Right'): HandState {
    const model = new VirtualHandModel();
    model.group.name = `${handedness}Hand`;
    
    // 设置初始颜色标识
    const color = HAND_COLORS[handedness];
    model.setBaseTint(color.glow, 0.15);  // 轻微着色区分左右手
    
    return {
      model,
      smoother: new BatchEMASmoother(21, {
        alpha: this.config.emaAlpha,
        minDelta: 0.001,
      }),
      stateAnimator: new HandStateAnimator(),
      fadeOutAnimator: new FadeOutAnimator(),
      trackingLostTime: 0,
      isVisible: false,
    };
  }

  /** 获取3D模型组 */
  get modelGroup(): THREE.Group {
    return this.mainGroup;
  }

  /** 更新渲染（每帧调用） */
  update(result: HandTrackingResult | null): void {
    const deltaTime = this.clock.getDelta();
    
    // 查找左右手
    const leftHandData = result?.hands.find(h => h.handedness === 'Left');
    const rightHandData = result?.hands.find(h => h.handedness === 'Right');
    
    // 更新左手
    this.updateSingleHand(this.leftHand, leftHandData, deltaTime, 'Left');
    
    // 更新右手
    this.updateSingleHand(this.rightHand, rightHandData, deltaTime, 'Right');
  }

  /** 更新单只手 */
  private updateSingleHand(
    state: HandState,
    handData: DetectedHand | undefined,
    deltaTime: number,
    handedness: 'Left' | 'Right'
  ): void {
    if (handData) {
      // 有追踪数据
      state.trackingLostTime = 0;
      state.fadeOutAnimator.cancelFade();
      state.isVisible = true;
      
      this.updateHandModel(state, handData);
    } else if (state.isVisible) {
      // 追踪丢失
      state.trackingLostTime += deltaTime;
      
      if (state.trackingLostTime > 0.5) {
        state.fadeOutAnimator.startFadeOut();
      }
      
      const opacity = state.fadeOutAnimator.update(deltaTime);
      state.model.setOpacity(opacity);
      
      if (state.fadeOutAnimator.isFullyFaded()) {
        state.isVisible = false;
      }
    }
    
    // 更新状态动画
    if (state.isVisible) {
      const stateType = handData ? this.getStateFromHand(handData) : 'tracking';
      state.stateAnimator.setTargetState(getDisplayStateForState(stateType));
      const displayState = state.stateAnimator.update(deltaTime);
      this.applyDisplayState(state, displayState, handedness);
    }
  }

  /** 更新手部模型位置 */
  private updateHandModel(state: HandState, hand: DetectedHand): void {
    // EMA平滑
    const smoothed = state.smoother.smoothAll(hand.landmarks);
    
    // 转换为Three.js坐标
    const threePositions = smoothed.map(
      (lm) => this.converter.toThreeWorld(lm, this.config.depthScale)
    ) as THREE.Vector3[];
    
    // 更新模型位置
    state.model.updatePositions(threePositions);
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
    return 'tracking';
  }

  /** 应用显示状态 */
  private applyDisplayState(
    state: HandState,
    displayState: ReturnType<typeof state.stateAnimator.getCurrentState>,
    handedness: 'Left' | 'Right'
  ): void {
    const handColor = HAND_COLORS[handedness];
    
    // 设置边缘光（结合手势状态和左右手颜色）
    if (displayState.glowIntensity > 0) {
      // 手势状态颜色优先，但混合左右手标识色
      const stateColor = new THREE.Color(displayState.glowColor);
      const blendedColor = stateColor.lerp(handColor.glow, 0.3);
      state.model.setEdgeGlow(blendedColor, displayState.glowIntensity);
    } else {
      // 无手势时显示轻微的左右手标识色
      state.model.setEdgeGlow(handColor.glow, 0.3);
    }
    
    // 设置透明度
    if (!state.fadeOutAnimator.isFullyFaded()) {
      state.model.setOpacity(displayState.opacity);
    }
  }

  /** 获取当前可见的手部数据 */
  getVisibleHands(): Array<{ handedness: 'Left' | 'Right'; isVisible: boolean }> {
    return [
      { handedness: 'Left', isVisible: this.leftHand.isVisible },
      { handedness: 'Right', isVisible: this.rightHand.isVisible },
    ];
  }

  /** 获取指定手的状态 */
  getHandState(handedness: 'Left' | 'Right'): HandState | undefined {
    return handedness === 'Left' ? this.leftHand : this.rightHand;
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
    this.leftHand.model.dispose();
    this.rightHand.model.dispose();
    this.clock.stop();
    this.mainGroup.clear();
  }
}
