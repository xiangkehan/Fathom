/**
 * 手势检测器
 * 
 * 检测捏合(Pinch)和握拳(Fist)手势
 * 支持双手独立检测，带防抖处理
 */

import type { Landmark, PinchState, FistState, FistHoldState, IndexUpState, DoublePinchState, PeaceState, HandGestureState } from './types.js';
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
  private peaceDebounce: Map<number, { frames: number; lastState: boolean }> = new Map();

  // 握拳持续检测状态
  private fistHoldState: Map<number, {
    startTime: number | null;
    lastCheckTime: number;
    triggered: boolean;
  }> = new Map();

  // 双击捏合检测状态 - 按手部索引独立跟踪
  private doublePinchState: Map<number, {
    edgeState: 0 | 1 | 2;       // 0=等待上升沿, 1=等待下降沿, 2=等待第二次上升沿
    lastPinchTime: number;      // 上次捏合时间戳
    lastPinchState: boolean;    // 上一次的捏合状态，用于边沿检测
  }> = new Map();

  // 双击时间窗口 (ms)
  private readonly DOUBLE_PINCH_INTERVAL = 1200;

  constructor(config: Partial<GestureConfig> = {}) {
    this.config = {
      ...DEFAULT_GESTURE_CONFIG,
      ...config,
      pinch: { ...DEFAULT_GESTURE_CONFIG.pinch, ...config.pinch },
      fist: { ...DEFAULT_GESTURE_CONFIG.fist, ...config.fist },
      fistHold: { ...DEFAULT_GESTURE_CONFIG.fistHold, ...config.fistHold },
      indexUp: { ...DEFAULT_GESTURE_CONFIG.indexUp, ...config.indexUp },
      peace: { ...DEFAULT_GESTURE_CONFIG.peace, ...config.peace }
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

      // 检测双击捏合（只有左手才检测双击）
      const doublePinch = isLeft 
        ? this.detectDoublePinch(index, pinch.isPinched, timestamp)
        : { isDoublePinch: false, pinchCount: 0, lastPinchTime: 0 };

      // 检测比耶手势（两只手都检测）
      const peace = this.detectPeace(hand, index);

      results.push({
        handIndex: index,
        isLeft,
        pinch,
        fist,
        fistHold,
        indexUp,
        doublePinch,
        peace
      });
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
   * 防抖处理
   * 状态需要持续指定帧数才会触发变化
   */
  private applyDebounce(
    handIndex: number,
    type: 'pinch' | 'fist' | 'indexUp' | 'peace',
    currentState: boolean,
    debounceFrames: number
  ): boolean {
    const debounceMap = type === 'pinch'
      ? this.pinchDebounce
      : type === 'fist'
        ? this.fistDebounce
        : type === 'peace'
          ? this.peaceDebounce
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
   * 检测比耶手势
   * 判定条件：食指和中指伸直，无名指和小指弯曲
   * @param hand 手部关键点
   * @param handIndex 手部索引
   * @returns 比耶手势状态
   */
  private detectPeace(hand: Landmark[], handIndex: number): PeaceState {
    // 计算食指伸直程度
    const indexExtendRatio = this.calculateFingerExtension(hand, {
      tip: GESTURE_LANDMARKS.INDEX_FINGER_TIP,
      pip: GESTURE_LANDMARKS.INDEX_FINGER_PIP,
      mcp: GESTURE_LANDMARKS.INDEX_FINGER_MCP
    });

    // 计算中指伸直程度
    const middleExtendRatio = this.calculateFingerExtension(hand, {
      tip: GESTURE_LANDMARKS.MIDDLE_FINGER_TIP,
      pip: GESTURE_LANDMARKS.MIDDLE_FINGER_PIP,
      mcp: GESTURE_LANDMARKS.MIDDLE_FINGER_MCP
    });

    // 计算无名指弯曲程度
    const ringBendRatio = this.calculateFingerBendNormalized(hand, {
      name: 'ring',
      tip: GESTURE_LANDMARKS.RING_FINGER_TIP,
      pip: GESTURE_LANDMARKS.RING_FINGER_PIP,
      mcp: GESTURE_LANDMARKS.RING_FINGER_MCP
    });

    // 计算小指弯曲程度
    const pinkyBendRatio = this.calculateFingerBendNormalized(hand, {
      name: 'pinky',
      tip: GESTURE_LANDMARKS.PINKY_TIP,
      pip: GESTURE_LANDMARKS.PINKY_PIP,
      mcp: GESTURE_LANDMARKS.PINKY_MCP
    });

    // 判断是否比耶
    const isIndexExtended = indexExtendRatio >= this.config.peace.indexExtendThreshold;
    const isMiddleExtended = middleExtendRatio >= this.config.peace.middleExtendThreshold;
    const isRingBent = ringBendRatio >= this.config.peace.ringBendThreshold;
    const isPinkyBent = pinkyBendRatio >= this.config.peace.pinkyBendThreshold;

    const isCurrentlyPeace = isIndexExtended && isMiddleExtended && isRingBent && isPinkyBent;

    // 防抖处理
    const debouncedState = this.applyDebounce(
      handIndex,
      'peace',
      isCurrentlyPeace,
      this.config.peace.debounceFrames
    );

    // 计算手掌中心位置（使用手腕和食指、中指MCP的平均值）
    const wrist = hand[GESTURE_LANDMARKS.WRIST];
    const indexMcp = hand[GESTURE_LANDMARKS.INDEX_FINGER_MCP];
    const middleMcp = hand[GESTURE_LANDMARKS.MIDDLE_FINGER_MCP];

    const handCenter: Landmark = {
      x: (wrist.x + indexMcp.x + middleMcp.x) / 3,
      y: (wrist.y + indexMcp.y + middleMcp.y) / 3,
      z: (wrist.z + indexMcp.z + middleMcp.z) / 3
    };

    return {
      isPeace: debouncedState,
      strength: 1.0, // 固定值
      handCenter
    };
  }

  /**
   * 计算手指伸直程度
   * 返回值: 0 = 完全弯曲, 1 = 完全伸直
   * @param hand 手部关键点
   * @param finger 手指关键点索引
   * @returns 伸直程度 (0-1)
   */
  private calculateFingerExtension(
    hand: Landmark[],
    finger: { tip: number; pip: number; mcp: number }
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
      return 0; // 视为完全弯曲
    }

    // 计算指尖到MCP的实际距离
    const tipToMcp = this.calculateDistance(tip, mcp);

    // 伸直度 = 实际距离 / 手指长度
    // 完全伸直时: tipToMcp ≈ fingerLength, 伸直度 ≈ 1
    // 完全弯曲时: tipToMcp ≈ 0, 伸直度 ≈ 0
    let extendRatio = tipToMcp / fingerLength;

    // 边界处理
    return Math.max(0, Math.min(1, extendRatio));
  }

  /**
   * 检测双击捏合手势
   * 状态流转：等待上升沿(0) -> 等待下降沿(1) -> 等待第二次上升沿(2) -> 完成
   * @param handIndex 手部索引
   * @param isPinched 当前是否捏合
   * @param timestamp 当前时间戳 (ms)
   * @returns 双击捏合状态
   */
  private detectDoublePinch(
    handIndex: number,
    isPinched: boolean,
    timestamp: number
  ): DoublePinchState {
    // 获取或初始化状态
    let state = this.doublePinchState.get(handIndex);
    if (!state) {
      state = {
        edgeState: 0,
        lastPinchTime: 0,
        lastPinchState: false
      };
      this.doublePinchState.set(handIndex, state);
    }

    // 边沿检测
    const risingEdge = isPinched && !state.lastPinchState;  // 上升沿：未捏合->捏合
    const fallingEdge = !isPinched && state.lastPinchState; // 下降沿：捏合->未捏合

    // 更新缓存状态
    state.lastPinchState = isPinched;

    switch (state.edgeState) {
      case 0: // 等待第一次上升沿（第一次捏合）
        if (risingEdge) {
          state.edgeState = 1;
          state.lastPinchTime = timestamp;
        }
        return { isDoublePinch: false, pinchCount: 0, lastPinchTime: state.lastPinchTime };

      case 1: // 等待下降沿（第一次松开）
        if (fallingEdge) {
          state.edgeState = 2;
        }
        return { isDoublePinch: false, pinchCount: 1, lastPinchTime: state.lastPinchTime };

      case 2: // 等待第二次上升沿（第二次捏合）
        // 检查是否超时
        const elapsed = timestamp - state.lastPinchTime;
        if (elapsed > this.DOUBLE_PINCH_INTERVAL) {
          state.edgeState = 0;
          return { isDoublePinch: false, pinchCount: 0, lastPinchTime: 0 };
        }

        if (risingEdge) {
          // 双击完成，重置状态
          state.edgeState = 0;
          return { isDoublePinch: true, pinchCount: 2, lastPinchTime: timestamp };
        }

        return { isDoublePinch: false, pinchCount: 1, lastPinchTime: state.lastPinchTime };

      default:
        return { isDoublePinch: false, pinchCount: 0, lastPinchTime: 0 };
    }
  }

  /**
   * 重置指定手的防抖状态
   */
  resetHand(handIndex: number): void {
    this.pinchDebounce.delete(handIndex);
    this.fistDebounce.delete(handIndex);
    this.indexUpDebounce.delete(handIndex);
    this.peaceDebounce.delete(handIndex);
    this.fistHoldState.delete(handIndex);
    this.doublePinchState.delete(handIndex);
  }

  /**
   * 重置所有防抖状态
   */
  reset(): void {
    this.pinchDebounce.clear();
    this.fistDebounce.clear();
    this.indexUpDebounce.clear();
    this.peaceDebounce.clear();
    this.fistHoldState.clear();
    this.doublePinchState.clear();
  }
}
