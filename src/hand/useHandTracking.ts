/**
 * 手部追踪系统 Hook
 * 整合 HandTracker、HandModel、GestureDetector 和 DualHandStateMachine
 */

import { useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { HandTracker } from './tracking';
import { HandModel } from './model';
import { GestureDetector } from './gestures/detector';
import { DualHandStateMachine } from './state';
import type { HandTrackingState, GestureResult } from './types';
import { HandType, HandState } from './types';

export interface UseHandTrackingOptions {
  /** Three.js 场景 */
  scene: THREE.Scene | null;
  /** 视频元素 */
  video: HTMLVideoElement | null;
  /** 是否启用 */
  enabled?: boolean;
  /** 手势回调 */
  onGesture?: (result: GestureResult) => void;
  /** 状态变更回调 */
  onStateChange?: (handType: HandType, state: HandState) => void;
}

export interface UseHandTrackingReturn {
  /** 是否正在追踪 */
  isTracking: boolean;
  /** 检测到的手数量 */
  handCount: number;
  /** 获取指定手的当前状态 */
  getHandState: (handType: HandType) => HandState;
  /** 手动收回工具 */
  dismissTool: (handType: HandType) => void;
  /** 获取捏合点位置 */
  getPinchPoint: (handType: HandType) => { x: number; y: number; z: number } | null;
}

/**
 * 手部追踪系统 Hook
 * 自动管理手部模型渲染、手势检测和状态机
 */
export function useHandTracking({
  scene,
  video,
  enabled = true,
  onGesture,
  onStateChange,
}: UseHandTrackingOptions): UseHandTrackingReturn {
  // 追踪器和检测器引用
  const trackerRef = useRef<HandTracker | null>(null);
  const detectorRef = useRef<GestureDetector | null>(null);
  const stateMachineRef = useRef<DualHandStateMachine | null>(null);

  // 手部模型引用
  const leftHandModelRef = useRef<HandModel | null>(null);
  const rightHandModelRef = useRef<HandModel | null>(null);

  // 追踪状态引用
  const trackingStateRef = useRef<HandTrackingState>({
    isTracking: false,
    handCount: 0,
    leftHand: null,
    rightHand: null,
    lostFrameCount: 0,
  });

  // 动画帧 ID
  const rafIdRef = useRef<number | null>(null);

  /**
   * 处理追踪数据更新
   */
  const handleTrackingUpdate = useCallback(
    (state: HandTrackingState) => {
      // 调试：检查双手追踪状态
      if (state.handCount > 0) {
        console.log(`[追踪] 检测到手: ${state.handCount} 只`, {
          left: state.leftHand ? '✓' : '✗',
          right: state.rightHand ? '✓' : '✗',
        });
      }
      trackingStateRef.current = state;

      // 更新左手模型
      if (state.leftHand && leftHandModelRef.current) {
        leftHandModelRef.current.update(state.leftHand);
        leftHandModelRef.current.group.visible = true;

        // 检测手势
        const gesture = detectorRef.current?.detect(state.leftHand);
        if (gesture) {
          onGesture?.(gesture);
          const stateChange = stateMachineRef.current?.handleGesture(gesture);
          if (stateChange && onStateChange) {
            onStateChange(stateChange.handType, stateChange.newState);
          }
        }
      } else if (leftHandModelRef.current) {
        leftHandModelRef.current.group.visible = false;
      }

      // 更新右手模型
      if (state.rightHand && rightHandModelRef.current) {
        rightHandModelRef.current.update(state.rightHand);
        rightHandModelRef.current.group.visible = true;

        // 检测手势
        const gesture = detectorRef.current?.detect(state.rightHand);
        if (gesture) {
          onGesture?.(gesture);
          const stateChange = stateMachineRef.current?.handleGesture(gesture);
          if (stateChange && onStateChange) {
            onStateChange(stateChange.handType, stateChange.newState);
          }
        }
      } else if (rightHandModelRef.current) {
        rightHandModelRef.current.group.visible = false;
      }
    },
    [onGesture, onStateChange]
  );

  /**
   * 渲染循环
   */
  const renderLoop = useCallback(() => {
    // 更新状态机（处理 SPAWN → USING 转换）
    stateMachineRef.current?.update();

    rafIdRef.current = requestAnimationFrame(renderLoop);
  }, []);

  /**
   * 初始化系统
   */
  useEffect(() => {
    if (!scene || !video || !enabled) return;

    // 创建手部模型
    leftHandModelRef.current = new HandModel();
    rightHandModelRef.current = new HandModel();

    // 添加到场景
    scene.add(leftHandModelRef.current.group);
    scene.add(rightHandModelRef.current.group);

    // 初始隐藏
    leftHandModelRef.current.group.visible = false;
    rightHandModelRef.current.group.visible = false;

    // 创建检测器和状态机
    detectorRef.current = new GestureDetector();
    stateMachineRef.current = new DualHandStateMachine();

    // 创建追踪器
    trackerRef.current = new HandTracker();
    trackerRef.current.onTrack(handleTrackingUpdate);

    // 初始化并开始追踪
    const initAndStart = async (): Promise<void> => {
      try {
        // 等待视频准备好
        if (video.readyState < 2) {
          await new Promise<void>((resolve) => {
            video.addEventListener('loadeddata', () => resolve(), { once: true });
          });
        }
        
        await trackerRef.current?.initialize(video);
        console.log('✅ HandTracker 初始化成功');
        
        trackerRef.current?.start();
        console.log('▶️ HandTracker 开始追踪');
      } catch (error) {
        console.error('❌ HandTracker 初始化失败:', error);
      }
    };
    
    initAndStart();

    // 启动渲染循环
    rafIdRef.current = requestAnimationFrame(renderLoop);

    // 清理函数
    return () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
      }

      trackerRef.current?.dispose();
      detectorRef.current?.reset();
      stateMachineRef.current?.reset();

      leftHandModelRef.current?.dispose();
      rightHandModelRef.current?.dispose();

      if (leftHandModelRef.current) {
        scene.remove(leftHandModelRef.current.group);
      }
      if (rightHandModelRef.current) {
        scene.remove(rightHandModelRef.current.group);
      }
    };
  }, [scene, video, enabled, handleTrackingUpdate, renderLoop]);

  return {
    isTracking: trackingStateRef.current.isTracking,
    handCount: trackingStateRef.current.handCount,
    getHandState: (handType: HandType) => {
      return stateMachineRef.current?.getState(handType) ?? HandState.IDLE;
    },
    dismissTool: (handType: HandType) => {
      stateMachineRef.current?.dismissTool(handType);
    },
    getPinchPoint: (handType: HandType) => {
      return detectorRef.current?.getPinchPoint(handType) ?? null;
    },
  };
}

export default useHandTracking;
