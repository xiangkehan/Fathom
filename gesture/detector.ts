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
  type GestureConfig,
  type FingerConfig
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

      // 检测捏合（两只手都检测）
      const pinch = this.detectPinch(hand, index);

      // 左右手分工：
      // - 左手：只检测握拳
      // - 右手：只检测食指伸出
      let fist: FistState;
      let indexUp: IndexUpState;

      if (isLeft) {
        // 左手：握拳检测
        fist = this.detectFist(hand, index);
        indexUp = {
          isIndexUp: false,
          indexExtension: 0,
          otherFingersBend: 0,
          indexTip: hand[GESTURE_LANDMARKS.INDEX_FINGER_TIP]
        };
      } else {
        // 右手：食指伸出检测
        fist = {
          isFist: false,
          intensity: 0,
          fingerBends: []
        };
        indexUp = this.detectIndexUp(hand, index);
      }

      // 检测握拳持续（基于当前手的握拳状态）
      const fistHold = this.detectFistHold(hand, index, fist.isFist, timestamp);

      results.push({
        handIndex: index,
        isLeft,
        pinch,
        fist,
        fistHold,
        indexUp
      });

      if (this.config.debug) {
        this.logDebug(index, isLeft, pinch, fist, indexUp);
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
   * 检查手指是否向掌心弯曲（使用归一化弯曲度）
   * 
   * 优化点：
   * 1. 使用calculateFingerBendNormalized计算手指弯曲度
   * 2. 更准确地反映手指的实际弯曲程度
   * 3. 适应不同大小的手
   */
  private detectFist(hand: Landmark[], handIndex: number): FistState {
    const fingerBends: number[] = [];
    let bentCount = 0;

    FINGERS_FOR_FIST.forEach(finger => {
      // 使用归一化方法计算弯曲度
      const bendRatio = this.calculateFingerBendNormalized(hand, finger);
      fingerBends.push(bendRatio);

      // 弯曲度 > 0.5 视为弯曲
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

    // 计算握拳强度 (所有检测手指弯曲程度的平均值)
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
   * 计算手指弯曲度 - 使用手指长度归一化
   * 返回值: 0 = 完全伸直, 1 = 完全弯曲
   * 
   * 优化点：
   * 1. 使用MCP到PIP和PIP到TIP的距离总和作为手指参考长度
   * 2. 计算指尖到MCP的实际距离
   * 3. 弯曲度 = 1 - (实际距离 / 参考长度)
   * 
   * @param hand 手部关键点
   * @param finger 手指配置
   * @returns 归一化弯曲度 (0-1)
   */
  private calculateFingerBendNormalized(
    hand: Landmark[],
    finger: FingerConfig
  ): number {
    const tip = hand[finger.tip];
    const pip = hand[finger.pip];
    const mcp = hand[finger.mcp];

    // 计算手指段长度 (MCP-PIP + PIP-TIP)
    const segment1 = this.calculateDistance(mcp, pip);
    const segment2 = this.calculateDistance(pip, tip);
    const fingerLength = segment1 + segment2;

    // 防止除以零
    if (fingerLength < 0.001) {
      return 1; // 视为完全弯曲
    }

    // 计算指尖到MCP的实际距离
    const tipToMcp = this.calculateDistance(tip, mcp);

    // 弯曲度 = 1 - (实际距离 / 手指长度)
    // 完全伸直时: tipToMcp ≈ fingerLength, 弯曲度 ≈ 0
    // 完全弯曲时: tipToMcp ≈ 0, 弯曲度 ≈ 1
    let bendRatio = 1 - (tipToMcp / fingerLength);

    // 边界处理
    return Math.max(0, Math.min(1, bendRatio));
  }

  /**
   * 检测握拳和食指指天（带互斥逻辑）
   * 
   * 互斥规则（优先级从高到低）：
   * 1. 捏合优先于所有手势（已在外层处理）
   * 2. 握拳 vs 食指伸出：根据强度决定
   *    - 握拳强度高（>0.6）且食指伸直度低（<0.6）→ 握拳
   *    - 食指伸直度高（>0.8）且握拳强度低（<0.5）→ 食指伸出
   *    - 模糊状态 → 保持上一帧状态
   * 
   * 这样可以避免握拳和食指伸出同时触发，提高识别稳定性
   * 
   * @param hand 手部关键点
   * @param handIndex 手部索引
   * @returns 互斥后的握拳和食指伸出状态
   */
  private detectFistAndIndexUpWithMutex(
    hand: Landmark[],
    handIndex: number
  ): { fist: FistState; indexUp: IndexUpState } {
    // 首先获取原始检测结果（不触发防抖）
    const rawFist = this.detectFistRaw(hand, handIndex);
    const rawIndexUp = this.detectIndexUpRaw(hand, handIndex);

    // 计算最终状态（考虑互斥逻辑）
    let finalIsFist: boolean;
    let finalIsIndexUp: boolean;

    // 如果两个都没有触发
    if (!rawFist.isFist && !rawIndexUp.isIndexUp) {
      finalIsFist = false;
      finalIsIndexUp = false;
    }
    // 如果只有握拳触发
    else if (rawFist.isFist && !rawIndexUp.isIndexUp) {
      finalIsFist = true;
      finalIsIndexUp = false;
    }
    // 如果只有食指伸出触发
    else if (!rawFist.isFist && rawIndexUp.isIndexUp) {
      finalIsFist = false;
      finalIsIndexUp = true;
    }
    // 两者都触发，需要解决冲突
    else {
      const fistIntensity = rawFist.intensity;
      const indexExtension = rawIndexUp.indexExtension;

      // 冲突解决策略
      if (fistIntensity > 0.6 && indexExtension < 0.6) {
        // 握拳明显，食指未充分伸直 → 握拳
        finalIsFist = true;
        finalIsIndexUp = false;
      } else if (indexExtension > 0.8 && fistIntensity < 0.5) {
        // 食指充分伸直，握拳不明显 → 食指伸出
        finalIsFist = false;
        finalIsIndexUp = true;
      } else {
        // 模糊状态：查看上一帧状态，保持稳定
        const lastFistState = this.fistDebounce.get(handIndex)?.lastState ?? false;
        const lastIndexUpState = this.indexUpDebounce.get(handIndex)?.lastState ?? false;

        if (lastFistState && !lastIndexUpState) {
          finalIsFist = true;
          finalIsIndexUp = false;
        } else if (!lastFistState && lastIndexUpState) {
          finalIsFist = false;
          finalIsIndexUp = true;
        } else {
          // 上一帧都不是，选择强度更高的
          if (fistIntensity > indexExtension) {
            finalIsFist = true;
            finalIsIndexUp = false;
          } else {
            finalIsFist = false;
            finalIsIndexUp = true;
          }
        }
      }
    }

    // 应用防抖并返回完整状态对象
    const debouncedIsFist = this.applyDebounce(handIndex, 'fist', finalIsFist, this.config.fist.debounceFrames);
    const debouncedIsIndexUp = this.applyDebounce(handIndex, 'indexUp' as 'pinch' | 'fist', finalIsIndexUp, this.config.indexUp.debounceFrames);

    return {
      fist: {
        isFist: debouncedIsFist,
        intensity: rawFist.intensity,
        fingerBends: rawFist.fingerBends
      },
      indexUp: {
        isIndexUp: debouncedIsIndexUp,
        indexExtension: rawIndexUp.indexExtension,
        otherFingersBend: rawIndexUp.otherFingersBend,
        indexTip: rawIndexUp.indexTip
      }
    };
  }

  /**
   * 检测握拳（原始版本，不应用防抖）
   * 用于互斥逻辑中的原始检测
   */
  private detectFistRaw(hand: Landmark[], handIndex: number): FistState {
    const fingerBends: number[] = [];
    let bentCount = 0;

    FINGERS_FOR_FIST.forEach(finger => {
      const bendRatio = this.calculateFingerBendNormalized(hand, finger);
      fingerBends.push(bendRatio);

      if (bendRatio > 0.5) {
        bentCount++;
      }
    });

    const isFist = bentCount >= this.config.fist.requiredFingers;
    const intensity = fingerBends.reduce((a, b) => a + b, 0) / fingerBends.length;

    return {
      isFist,
      intensity,
      fingerBends
    };
  }

  /**
   * 检测食指指天（原始版本，不应用防抖）
   * 用于互斥逻辑中的原始检测
   */
  private detectIndexUpRaw(hand: Landmark[], handIndex: number): IndexUpState {
    const indexTip = hand[GESTURE_LANDMARKS.INDEX_FINGER_TIP];
    const indexMcp = hand[GESTURE_LANDMARKS.INDEX_FINGER_MCP];
    const indexPip = hand[GESTURE_LANDMARKS.INDEX_FINGER_PIP];

    // 计算食指伸直程度
    const indexSegment1 = this.calculateDistance(indexMcp, indexPip);
    const indexSegment2 = this.calculateDistance(indexPip, indexTip);
    const indexFingerLength = indexSegment1 + indexSegment2;
    const indexActualDistance = this.calculateDistance(indexTip, indexMcp);

    let indexExtensionRatio = 0;
    if (indexFingerLength > 0.001) {
      indexExtensionRatio = indexActualDistance / indexFingerLength;
    }
    indexExtensionRatio = Math.max(0, Math.min(1, indexExtensionRatio));

    // 判断其他手指的弯曲程度
    const otherFingers = FINGERS_FOR_FIST.slice(1);
    let bentCount = 0;
    let totalBendRatio = 0;

    otherFingers.forEach(finger => {
      const bendRatio = this.calculateFingerBendNormalized(hand, finger);
      totalBendRatio += bendRatio;

      if (bendRatio > 0.5) {
        bentCount++;
      }
    });

    const isIndexExtended = indexExtensionRatio >= 0.7;
    const enoughFingersBent = bentCount >= this.config.indexUp.requiredBentFingers;
    const isIndexUp = isIndexExtended && enoughFingersBent;

    return {
      isIndexUp,
      indexExtension: indexExtensionRatio,
      otherFingersBend: totalBendRatio / 3,
      indexTip
    };
  }

  /**
   * 防抖处理
   * 状态需要持续指定帧数才会触发变化
   */
  private applyDebounce(
    handIndex: number,
    type: 'pinch' | 'fist' | 'indexUp',
    currentState: boolean,
    debounceFrames: number
  ): boolean {
    const debounceMap = type === 'pinch' 
      ? this.pinchDebounce 
      : type === 'fist' 
        ? this.fistDebounce 
        : this.indexUpDebounce;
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
    fist: FistState,
    indexUp: IndexUpState
  ): void {
    const handName = isLeft ? '左手' : '右手';

    if (pinch.isPinched) {
      console.log(`[GestureDetector] ${handName} 捏合 - 强度: ${pinch.strength.toFixed(2)}, 距离: ${pinch.distance.toFixed(4)}`);
    }

    if (fist.isFist) {
      console.log(`[GestureDetector] ${handName} 握拳 - 强度: ${fist.intensity.toFixed(2)}`);
    }

    if (indexUp.isIndexUp) {
      console.log(`[GestureDetector] ${handName} 食指伸出 - 伸直度: ${indexUp.indexExtension.toFixed(2)}, 其他指弯曲度: ${indexUp.otherFingersBend.toFixed(2)}`);
    }
  }

  /**
   * 检测食指指天手势
   * 判定条件：食指伸直，其他手指弯曲
   * 
   * 优化点：
   * 1. 食指伸直程度使用归一化方法计算
   * 2. 其他手指弯曲使用归一化弯曲度
   * 3. 更准确地反映手指状态
   * 
   * @param hand 手部关键点
   * @param handIndex 手部索引
   * @returns 食指指天状态
   */
  private detectIndexUp(hand: Landmark[], handIndex: number): IndexUpState {
    // 获取食指关键点
    const indexTip = hand[GESTURE_LANDMARKS.INDEX_FINGER_TIP];
    const indexMcp = hand[GESTURE_LANDMARKS.INDEX_FINGER_MCP];
    const indexPip = hand[GESTURE_LANDMARKS.INDEX_FINGER_PIP];
    
    // 计算食指伸直程度（使用归一化方法）
    // 伸直度 = 实际距离 / 手指长度
    const indexSegment1 = this.calculateDistance(indexMcp, indexPip);
    const indexSegment2 = this.calculateDistance(indexPip, indexTip);
    const indexFingerLength = indexSegment1 + indexSegment2;
    const indexActualDistance = this.calculateDistance(indexTip, indexMcp);
    
    // 伸直度 (0-1)，1表示完全伸直
    let indexExtensionRatio = 0;
    if (indexFingerLength > 0.001) {
      indexExtensionRatio = indexActualDistance / indexFingerLength;
    }
    indexExtensionRatio = Math.max(0, Math.min(1, indexExtensionRatio));
    
    // 判断其他手指的弯曲程度（使用归一化方法）
    const otherFingers = FINGERS_FOR_FIST.slice(1); // 排除食指
    let bentCount = 0;
    let totalBendRatio = 0;
    
    otherFingers.forEach(finger => {
      // 使用归一化方法计算弯曲度
      const bendRatio = this.calculateFingerBendNormalized(hand, finger);
      totalBendRatio += bendRatio;
      
      // 弯曲度 > 0.5 视为弯曲
      if (bendRatio > 0.5) {
        bentCount++;
      }
    });
    
    // 判断是否食指指天：食指伸直 + 其他手指弯曲
    // 优化：使用伸直度阈值（与握拳的弯曲度对应）
    // 伸直度 > 0.7 视为伸直（对应弯曲度 < 0.3）
    const isIndexExtended = indexExtensionRatio >= 0.7;
    const enoughFingersBent = bentCount >= this.config.indexUp.requiredBentFingers;
    const isCurrentlyIndexUp = isIndexExtended && enoughFingersBent;
    
    // 防抖处理
    const debouncedState = this.applyDebounce(
      handIndex,
      'indexUp' as 'pinch' | 'fist',
      isCurrentlyIndexUp,
      this.config.indexUp.debounceFrames
    );
    
    return {
      isIndexUp: debouncedState,
      indexExtension: indexExtensionRatio,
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
