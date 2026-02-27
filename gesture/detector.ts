/**
 * 手势检测器
 * 
 * 检测捏合(Pinch)和握拳(Fist)手势
 * 支持双手独立检测，带防抖处理
 */

import type { Landmark, PinchState, FistState, FistHoldState, IndexUpState, HandGestureState } from './types.js';
import {
  DEFAULT_GESTURE_CONFIG,
  GESTURE_LANDMARKS,
  FINGERS_FOR_FIST,
  type GestureConfig
} from './config.js';

/**
 * 手势检测器类
 */
export class GestureDetector {
  private config: GestureConfig;

  // 防抖状态缓存
  private pinchDebounce: Map<number, { frames: number; lastState: boolean }> = new Map();
  private fistDebounce: Map<number, { frames: number; lastState: boolean }> = new Map();
  private indexUpDebounce: Map<number, { frames: number; lastState: boolean }> = new Map();

  // 握拳持续检测状态
  private fistHoldState: Map<number, {
    startTime: number | null;
    lastCheckTime: number;
    triggered: boolean;
  }> = new Map();

  constructor(config: Partial<GestureConfig> = {}) {
    this.config = {
      ...DEFAULT_GESTURE_CONFIG,
      ...config,
      pinch: { ...DEFAULT_GESTURE_CONFIG.pinch, ...config.pinch },
      fist: { ...DEFAULT_GESTURE_CONFIG.fist, ...config.fist },
      fistHold: { ...DEFAULT_GESTURE_CONFIG.fistHold, ...config.fistHold },
      indexUp: { ...DEFAULT_GESTURE_CONFIG.indexUp, ...config.indexUp }
    };
  }

  /**
   * 检测所有手势
   * @param landmarks 所有手部的关键点数据
   * @param handedness 左右手信息
   * @param timestamp 当前时间戳 (ms)
   * @returns 每只手的手势状态
   */
  detect(
    landmarks: Landmark[][],
    handedness: string[],
    timestamp: number = Date.now()
  ): HandGestureState[] {
    const results: HandGestureState[] = [];

    landmarks.forEach((hand, index) => {
      const isLeft = handedness[index] === 'Left';

      // 检测捏合
      const pinch = this.detectPinch(hand, index);

      // 检测握拳
      const fist = this.detectFist(hand, index);

      // 检测握拳持续
      const fistHold = this.detectFistHold(hand, index, fist.isFist, timestamp);

      // 检测食指指天
      const indexUp = this.detectIndexUp(hand, index);

      results.push({
        handIndex: index,
        isLeft,
        pinch,
        fist,
        fistHold,
        indexUp
      });

      if (this.config.debug) {
        this.logDebug(index, isLeft, pinch, fist);
      }
    });

    return results;
  }

  /**
   * 检测捏合手势
   * 计算拇指指尖和食指指尖的距离
   */
  private detectPinch(hand: Landmark[], handIndex: number): PinchState {
    const thumbTip = hand[GESTURE_LANDMARKS.THUMB_TIP];
    const indexTip = hand[GESTURE_LANDMARKS.INDEX_FINGER_TIP];

    // 计算两点距离
    const distance = this.calculateDistance(thumbTip, indexTip);

    // 计算捏合中心点
    const center: Landmark = {
      x: (thumbTip.x + indexTip.x) / 2,
      y: (thumbTip.y + indexTip.y) / 2,
      z: (thumbTip.z + indexTip.z) / 2
    };

    // 防抖处理
    const isCurrentlyPinched = distance < this.config.pinch.threshold;
    const debouncedState = this.applyDebounce(
      handIndex,
      'pinch',
      isCurrentlyPinched,
      this.config.pinch.debounceFrames
    );

    // 计算捏合强度 (0-1)
    let strength = 0;
    if (distance <= this.config.pinch.fullyPinchedDistance) {
      strength = 1;
    } else if (distance < this.config.pinch.threshold) {
      strength = 1 - (distance - this.config.pinch.fullyPinchedDistance) /
        (this.config.pinch.threshold - this.config.pinch.fullyPinchedDistance);
    }

    return {
      isPinched: debouncedState,
      strength: Math.max(0, Math.min(1, strength)),
      center,
      distance
    };
  }

  /**
   * 检测握拳手势
   * 检查4根手指是否向掌心弯曲
   */
  private detectFist(hand: Landmark[], handIndex: number): FistState {
    const fingerBends: number[] = [];
    let bentCount = 0;

    FINGERS_FOR_FIST.forEach(finger => {
      const tip = hand[finger.tip];
      const pip = hand[finger.pip];
      const mcp = hand[finger.mcp];

      // 计算指尖到MCP的距离
      const tipToMcp = this.calculateDistance(tip, mcp);
      // 计算PIP到MCP的距离作为参考
      const pipToMcp = this.calculateDistance(pip, mcp);

      // 归一化弯曲程度 (0 = 伸直, 1 = 完全弯曲)
      let bendRatio = 0;
      if (tipToMcp <= this.config.fist.fullyBentDistance) {
        bendRatio = 1;
      } else if (tipToMcp < this.config.fist.bendThreshold) {
        bendRatio = 1 - (tipToMcp - this.config.fist.fullyBentDistance) /
          (this.config.fist.bendThreshold - this.config.fist.fullyBentDistance);
      }

      bendRatio = Math.max(0, Math.min(1, bendRatio));
      fingerBends.push(bendRatio);

      if (bendRatio > 0.5) {
        bentCount++;
      }
    });

    // 防抖处理
    const isCurrentlyFist = bentCount >= this.config.fist.requiredFingers;
    const debouncedState = this.applyDebounce(
      handIndex,
      'fist',
      isCurrentlyFist,
      this.config.fist.debounceFrames
    );

    // 计算握拳强度 (4根手指弯曲程度的平均值)
    const intensity = fingerBends.reduce((a, b) => a + b, 0) / fingerBends.length;

    return {
      isFist: debouncedState,
      intensity,
      fingerBends
    };
  }

  /**
   * 检测握拳持续状态
   * @param hand 手部关键点
   * @param handIndex 手部索引
   * @param isFist 当前是否握拳
   * @param timestamp 当前时间戳 (ms)
   * @returns 握拳持续状态
   */
  private detectFistHold(
    hand: Landmark[],
    handIndex: number,
    isFist: boolean,
    timestamp: number
  ): FistHoldState {
    const wrist = hand[GESTURE_LANDMARKS.WRIST];

    // 获取或初始化状态
    let state = this.fistHoldState.get(handIndex);
    if (!state) {
      state = {
        startTime: null,
        lastCheckTime: timestamp,
        triggered: false
      };
      this.fistHoldState.set(handIndex, state);
    }

    // 如果不在握拳状态，重置计时器
    if (!isFist) {
      state.startTime = null;
      state.triggered = false;
      return {
        isHolding: false,
        duration: 0,
        position: wrist,
        triggered: false
      };
    }

    // 开始计时
    if (state.startTime === null) {
      state.startTime = timestamp;
    }

    // 计算持续时间
    const duration = timestamp - state.startTime;

    // 检查是否达到阈值
    const isHolding = duration >= this.config.fistHold.durationThreshold;

    // 只有当达到阈值且未触发过时才标记为可触发
    const shouldTrigger = isHolding && !state.triggered;
    if (shouldTrigger) {
      state.triggered = true;
    }

    return {
      isHolding,
      duration,
      position: wrist,
      triggered: shouldTrigger
    };
  }

  /**
   * 计算两点间的欧氏距离
   */
  private calculateDistance(a: Landmark, b: Landmark): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  /**
   * 防抖处理
   * 状态需要持续指定帧数才会触发变化
   */
  private applyDebounce(
    handIndex: number,
    type: 'pinch' | 'fist',
    currentState: boolean,
    debounceFrames: number
  ): boolean {
    const debounceMap = type === 'pinch' ? this.pinchDebounce : this.fistDebounce;
    const state = debounceMap.get(handIndex);

    if (!state) {
      // 初始化状态
      debounceMap.set(handIndex, { frames: 1, lastState: currentState });
      return currentState;
    }

    if (currentState === state.lastState) {
      // 状态未变化，重置计数
      state.frames = 0;
      return state.lastState;
    }

    // 状态发生变化，增加计数
    state.frames++;

    if (state.frames >= debounceFrames) {
      // 达到防抖帧数，确认状态变化
      state.lastState = currentState;
      state.frames = 0;
      return currentState;
    }

    // 保持原有状态
    return state.lastState;
  }

  /**
   * 调试日志
   */
  private logDebug(
    handIndex: number,
    isLeft: boolean,
    pinch: PinchState,
    fist: FistState
  ): void {
    const handName = isLeft ? '左手' : '右手';

    if (pinch.isPinched) {
      console.log(`[GestureDetector] ${handName} 捏合 - 强度: ${pinch.strength.toFixed(2)}, 距离: ${pinch.distance.toFixed(4)}`);
    }

    if (fist.isFist) {
      console.log(`[GestureDetector] ${handName} 握拳 - 强度: ${fist.intensity.toFixed(2)}`);
    }
  }

  /**
   * 检测食指指天手势
   * 判定条件：食指伸直，其他手指弯曲
   * @param hand 手部关键点
   * @param handIndex 手部索引
   * @returns 食指指天状态
   */
  private detectIndexUp(hand: Landmark[], handIndex: number): IndexUpState {
    // 获取食指关键点
    const indexTip = hand[GESTURE_LANDMARKS.INDEX_FINGER_TIP];
    const indexMcp = hand[GESTURE_LANDMARKS.INDEX_FINGER_MCP];
    
    // 计算食指伸直程度（指尖到MCP的距离）
    const indexExtension = this.calculateDistance(indexTip, indexMcp);
    
    // 判断其他手指的弯曲程度
    const otherFingers = FINGERS_FOR_FIST.slice(1); // 排除食指（食指是FINGERS_FOR_FIST的第一个）
    let bentCount = 0;
    let totalBendRatio = 0;
    
    otherFingers.forEach(finger => {
      const tip = hand[finger.tip];
      const mcp = hand[finger.mcp];
      const tipToMcp = this.calculateDistance(tip, mcp);
      
      // 归一化弯曲程度
      let bendRatio = 0;
      if (tipToMcp <= this.config.indexUp.otherBendThreshold * 0.5) {
        bendRatio = 1; // 完全弯曲
      } else if (tipToMcp < this.config.indexUp.otherBendThreshold) {
        bendRatio = 1 - (tipToMcp - this.config.indexUp.otherBendThreshold * 0.5) /
          (this.config.indexUp.otherBendThreshold - this.config.indexUp.otherBendThreshold * 0.5);
      }
      
      bendRatio = Math.max(0, Math.min(1, bendRatio));
      totalBendRatio += bendRatio;
      
      if (bendRatio > 0.5) {
        bentCount++;
      }
    });
    
    // 判断是否食指指天：食指伸直 + 其他手指弯曲
    const isIndexExtended = indexExtension >= this.config.indexUp.indexExtendThreshold;
    const enoughFingersBent = bentCount >= this.config.indexUp.requiredBentFingers;
    const isCurrentlyIndexUp = isIndexExtended && enoughFingersBent;
    
    // 防抖处理
    const debouncedState = this.applyDebounce(
      handIndex,
      'indexUp' as 'pinch' | 'fist',
      isCurrentlyIndexUp,
      this.config.indexUp.debounceFrames
    );
    
    // 计算食指伸直程度 (0-1)
    let indexExtensionRatio = 0;
    if (indexExtension >= this.config.indexUp.indexExtendThreshold) {
      indexExtensionRatio = 1;
    } else if (indexExtension > this.config.indexUp.indexExtendThreshold * 0.5) {
      indexExtensionRatio = (indexExtension - this.config.indexUp.indexExtendThreshold * 0.5) /
        (this.config.indexUp.indexExtendThreshold - this.config.indexUp.indexExtendThreshold * 0.5);
    }
    
    return {
      isIndexUp: debouncedState,
      indexExtension: Math.max(0, Math.min(1, indexExtensionRatio)),
      otherFingersBend: totalBendRatio / 3,
      indexTip
    };
  }

  /**
   * 重置指定手的防抖状态
   */
  resetHand(handIndex: number): void {
    this.pinchDebounce.delete(handIndex);
    this.fistDebounce.delete(handIndex);
    this.indexUpDebounce.delete(handIndex);
    this.fistHoldState.delete(handIndex);
  }

  /**
   * 重置所有防抖状态
   */
  reset(): void {
    this.pinchDebounce.clear();
    this.fistDebounce.clear();
    this.indexUpDebounce.clear();
    this.fistHoldState.clear();
  }
}
