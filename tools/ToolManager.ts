/**
 * 工具管理器
 * 
 * 管理工具状态机，协调工具轮盘和具体工具
 * 订阅手势事件，驱动工具交互流程
 */

import type { Emitter } from 'mitt';
import type { Events, RulerActivateData } from '../src/core/EventBus.js';
import {
  ToolType,
  ToolState,
  ToolWheelState,
  ToolManagerDeps
} from './types.js';
import { TOOLS, STATE_DEBOUNCE_MS, WHEEL_CONFIRM_DEBOUNCE, TOOL_CLOSE_DEBOUNCE, YINGZAO_UNITS } from './config.js';
import { ToolWheel } from './ToolWheel.js';
import { RulerTool } from './RulerTool.js';
import { CameraPhotoTool } from './CameraPhotoTool.js';
import { CompassTool } from './CompassTool.js';
import { SketchTool } from './SketchTool.js';

/**
 * 工具管理器类
 */
export class ToolManager {
  // 依赖
  private eventBus: Emitter<Events>;
  private wheel: ToolWheel;

  // 状态
  private state: ToolState = ToolState.IDLE;
  private activeTool: ToolType = ToolType.NONE;
  private wheelState: ToolWheelState = {
    visible: false,
    position: { x: 0, y: 0 },
    selectedIndex: 0,
    activeHandIndex: null
  };

  // 防抖控制
  private lastStateChange: number = 0;
  private stateChangeInProgress: boolean = false;
  
  // 轮盘和工具的时间追踪（用于防抖）
  private wheelOpenTime: number = 0;
  private toolActivateTime: number = 0;

  // 双手优先级控制
  private activeHandIndex: number | null = null;
  
  // 手势捕获系统 - 记录每个手被哪个组件捕获
  private handCaptureMap: Map<number, 'valueBubble' | 'paperTabs' | 'researchPanel' | 'ruler' | 'photo' | 'sketch' | 'compass'> = new Map();
  
  // 事件处理器引用（用于取消订阅）
  private handlers: {
    fistHold?: (data: any) => void;
    fistStart?: (data: any) => void;
    fistEnd?: (data: any) => void;
    pinchStart?: (data: any) => void;
    pinchEnd?: (data: any) => void;
    pinch?: (data: any) => void;
    peaceStart?: (data: any) => void;
    peaceEnd?: (data: any) => void;
    handMove?: (data: any) => void;
    photoActivate?: (data: any) => void;
    sketchActivate?: (data: any) => void;
  } = {};

  // 工具实例
  private tools: Map<ToolType, RulerTool | CameraPhotoTool | CompassTool | SketchTool> = new Map();
  private currentTool: RulerTool | CameraPhotoTool | CompassTool | SketchTool | null = null;

  // 捏合状态追踪
  private pinchStartPosition: { x: number; y: number } | null = null;
  private isPinching: boolean = false;
  
  // 数值气泡实例（由 ResearchNoteManager 设置）
  private valueBubble: any | null = null;

  // 笔记管理器实例（由 ResearchNoteManager 设置）
  private noteManager: any | null = null;

  // 拍照工具专用激活数据
  private photoToolConfig: { blankId: string; candidates: string[]; correctIndex: number } | null = null;

  // 素描工具专用激活数据
  private sketchToolConfig: { blankId: string; targetImage: string; keyPoints: { x: number; y: number }[] } | null = null;

/**
   * 构造函数
   */
  constructor(deps: ToolManagerDeps) {
    this.eventBus = deps.eventBus;

    // 初始化工具轮盘
    this.wheel = new ToolWheel({
      container: deps.wheelContainer,
      tools: TOOLS,
      onSelect: this.onToolSelect.bind(this)
    });

    // 绑定事件监听
    this.bindEvents();

    // 初始化工具实例
    this.initializeTools();

    console.log('[ToolManager] 初始化完成');
  }

  /**
   * 初始化工具实例
   */
  private initializeTools(): void {
    // 营造尺工具
    const rulerTool = new RulerTool({
      eventBus: this.eventBus,
      pixelToChi: YINGZAO_UNITS.CHI_TO_PIXEL,
      onMeasurementComplete: (measurement) => {
        console.log('[ToolManager] 营造尺测量完成:', measurement);
      }
    });
    this.tools.set(ToolType.RULER, rulerTool);

    // 拍照工具（新重构版本）
    const cameraPhotoTool = new CameraPhotoTool(this.eventBus);
    this.tools.set(ToolType.CAMERA, cameraPhotoTool);

    // 罗盘工具
    const compassTool = new CompassTool({
      eventBus: this.eventBus,
      onAngleLocked: (measurement) => {
        console.log('[ToolManager] 罗盘角度锁定:', measurement);
      }
    });
    this.tools.set(ToolType.COMPASS, compassTool);

    // 素描工具
    const sketchTool = new SketchTool(this.eventBus);
    this.tools.set(ToolType.SKETCH, sketchTool);

    console.log('[ToolManager] 工具实例初始化完成');
  }

  /**
   * 绑定事件监听
   * 
   * 使用新的三元事件模型：
   * - start: 手势开始
   * - 持续状态: 原有事件保持兼容
   * - end: 手势结束
   */
  private bindEvents(): void {
    // 监听握拳持续事件 - 呼出轮盘
    this.handlers.fistHold = (data: any) => {
      this.onFistHold(data);
    };
    this.eventBus.on('gesture:fist:hold', this.handlers.fistHold);

    // 监听握拳开始事件
    this.handlers.fistStart = (data: any) => {
      // 握拳开始时不执行操作，等待 fist:hold 或 fist:end
    };
    this.eventBus.on('gesture:fist:start', this.handlers.fistStart);

    // 监听握拳结束事件（松拳）- 关闭工具/确认选择
    this.handlers.fistEnd = (data: any) => {
      this.onFistEnd(data);
    };
    this.eventBus.on('gesture:fist:end', this.handlers.fistEnd);

    // 监听捏合开始事件
    this.handlers.pinchStart = (data: any) => {
      this.onPinchStart(data);
    };
    this.eventBus.on('gesture:pinch:start', this.handlers.pinchStart);

    // 监听捏合结束事件
    this.handlers.pinchEnd = (data: any) => {
      this.onPinchEnd(data);
    };
    this.eventBus.on('gesture:pinch:end', this.handlers.pinchEnd);

    // 监听捏合持续事件 - 保持向后兼容
    this.handlers.pinch = (data: any) => {
      // 仅用于营造尺的移动更新
      this.onPinchMove(data);
    };
    this.eventBus.on('gesture:pinch', this.handlers.pinch);

    // 监听比耶手势开始事件
    this.handlers.peaceStart = (data: any) => {
      this.onPeaceStart(data);
    };
    this.eventBus.on('gesture:peace:start', this.handlers.peaceStart);

    // 监听比耶手势结束事件
    this.handlers.peaceEnd = (data: any) => {
      this.onPeaceEnd(data);
    };
    this.eventBus.on('gesture:peace:end', this.handlers.peaceEnd);

    // 监听工具关闭事件（切换题目时触发）
    this.eventBus.on('tool:deactivate', () => {
      this.deactivateTool();
    });

    // 监听比耶手势持续事件（用于研究笔记滚动）
    this.eventBus.on('gesture:peace', (data: any) => {
      this.onPeaceMove(data);
    });

    // 监听手部位置更新（用于轮盘选择）
    this.handlers.handMove = (data: any) => {
      this.onHandMove(data);
    };
    this.eventBus.on('hand:landmarks', this.handlers.handMove);

    // 监听尺子激活事件（来自研究笔记系统）
    this.eventBus.on('tool:ruler:activate', (data: RulerActivateData) => {
      this.activateRulerFromMeasurement(data);
    });

    // 监听拍照工具激活事件（来自研究笔记系统）
    this.handlers.photoActivate = (data: any) => {
      this.activatePhotoTool(data);
    };
    this.eventBus.on('tool:camera:activate', this.handlers.photoActivate);

    // 监听素描工具激活事件（来自研究笔记系统）
    this.handlers.sketchActivate = (data: any) => {
      this.activateSketchTool(data);
    };
    this.eventBus.on('tool:sketch:activate', this.handlers.sketchActivate);

    // 监听测量题完成事件（来自研究笔记系统）
    this.eventBus.on('tool:measurement:completed', (data: any) => {
      console.log(`[ToolManager] 收到测量题完成事件: ${data.blankId}`);
      // 如果当前有尺子工具激活，关闭它
      if (this.state === ToolState.TOOL_ACTIVE && this.currentTool instanceof RulerTool) {
        this.deactivateTool();
        console.log('[ToolManager] 营造尺工具已关闭');
      }
    });
  }

  /**
   * 处理握拳持续事件
   */
  private onFistHold(data: { handIndex: number; isLeft: boolean; duration: number; position: { x: number; y: number; z: number } }): void {
    // 检查状态转换防抖
    if (!this.canChangeState()) return;

    // 临时禁用左手握拳呼出工具轮盘
    return;

    // 如果轮盘已经呼出，忽略其他手的握拳
    if (this.state === ToolState.WHEEL_OPEN && this.activeHandIndex !== null && this.activeHandIndex !== data.handIndex) {
      return;
    }

    // 只有在 IDLE 状态才能呼出轮盘
    if (this.state === ToolState.IDLE) {
      this.openWheel(data.position, data.handIndex);
    }
  }

  /**
   * 处理握拳结束事件（松拳）
   * 
   * 核心逻辑：只在"松拳"时执行操作
   * 流程：
   * 1. 握拳保持500ms → 呼出轮盘
   * 2. 移动拳头选择工具
   * 3. 松拳 → 检查防抖期，确认选择
   * 4. 工具使用中
   * 5. 松拳 → 检查防抖期，关闭工具
   */
  private onFistEnd(data: any): void {
    const hands = data.hands || [];
    const now = Date.now();

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      
      console.log(`[ToolManager] 检测到松拳 (手: ${handIndex})`);
      
      // 检查状态转换防抖
      if (!this.canChangeState()) {
        console.log(`[ToolManager] 状态转换防抖中，忽略松拳`);
        return;
      }

      switch (this.state) {
        case ToolState.WHEEL_OPEN:
          // 轮盘已呼出，检查防抖期
          const timeSinceWheelOpen = now - this.wheelOpenTime;
          if (timeSinceWheelOpen < WHEEL_CONFIRM_DEBOUNCE) {
            // 防抖期内松拳 → 取消选择，关闭轮盘
            console.log(`[ToolManager] 轮盘防抖期内松拳，取消选择 (${timeSinceWheelOpen}ms/${WHEEL_CONFIRM_DEBOUNCE}ms)`);
            this.closeWheel();
          } else {
            // 防抖期后松拳 → 确认选择
            console.log(`[ToolManager] 轮盘防抖期后松拳，确认选择 (${timeSinceWheelOpen}ms)`);
            this.confirmToolSelection();
          }
          break;

        case ToolState.TOOL_ACTIVE:
        case ToolState.MEASURING:
          // 工具激活中，检查防抖期
          const timeSinceToolActive = now - this.toolActivateTime;
          if (timeSinceToolActive < TOOL_CLOSE_DEBOUNCE) {
            // 防抖期内松拳 → 忽略
            console.log(`[ToolManager] 工具防抖期内松拳，忽略 (${timeSinceToolActive}ms/${TOOL_CLOSE_DEBOUNCE}ms)`);
          } else {
            // 防抖期后松拳 → 关闭工具
            console.log(`[ToolManager] 工具防抖期后松拳，关闭工具 (${timeSinceToolActive}ms)`);
            this.deactivateTool();
          }
          break;

        default:
          break;
      }
    });
  }

  /**
   * 处理捏合开始事件
   */
  private onPinchStart(data: any): void {
    const hands = data.hands || [];
    
    // 使用手势捕获系统 - 每只手独立处理，命中即捕获
    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex ?? 0;
      const pinch = gesture.pinch;
      if (!pinch) return;
      
      const position = {
        x: pinch.center.x * window.innerWidth,
        y: pinch.center.y * window.innerHeight
      };
      
      // 如果该手已被捕获，跳过（不应发生，但防御性处理）
      if (this.handCaptureMap.has(handIndex)) {
        console.log(`[ToolManager] 手 ${handIndex} 已被捕获，跳过 onPinchStart`);
        return;
      }
      
      // ===== 优先级 1: 数值气泡 =====
      if (this.valueBubble?.isVisible()) {
        const hit = this.valueBubble.onPinchStart(handIndex, position);
        if (hit) {
          this.handCaptureMap.set(handIndex, 'valueBubble');
          console.log(`[ToolManager] ✓ 手 ${handIndex} 被数值气泡捕获`);
          return; // 命中即消费，不再检查后续组件
        }
      }
      
      // ===== 优先级 2: 笔记标签页 =====
      if (this.noteManager?.getNotePanel?.()?.isShowing?.()) {
        const paperTabs = this.noteManager.getPaperTabs?.();
        if (paperTabs) {
          const hit = paperTabs.onPinchStart(handIndex, position);
          if (hit) {
            this.handCaptureMap.set(handIndex, 'paperTabs');
            console.log(`[ToolManager] ✓ 手 ${handIndex} 被标签页捕获`);
            return;
          }
        }
      }
      
      // ===== 优先级 3: 研究笔记区域 =====
      if (this.noteManager?.getResearchPanel?.()) {
        const researchPanel = this.noteManager.getResearchPanel();
        const hitBlankId = researchPanel.checkPinchHit(position);
        
        if (hitBlankId) {
          // 如果当前有工具激活，先检查是否命中工具元素
          if (this.state === ToolState.TOOL_ACTIVE && this.currentTool) {
            const toolWithHit = this.currentTool as any;
            if (typeof toolWithHit.checkHit === 'function') {
              const toolHit = toolWithHit.checkHit(position);
              if (toolHit?.hit) {
                // 命中工具元素，交给工具处理，跳过研究笔记
                console.log(`[ToolManager] 手 ${handIndex} 命中工具元素，跳过研究笔记`);
                // fall through to tool handling below
              } else {
                // 未命中工具元素，切换题目
                if (this.state === ToolState.TOOL_ACTIVE) {
                  this.deactivateTool();
                }
                researchPanel.selectBlankByPinch(position);
                this.handCaptureMap.set(handIndex, 'researchPanel');
                console.log(`[ToolManager] ✓ 手 ${handIndex} 被研究笔记捕获（切换题目）`);
                return;
              }
            } else {
              // 工具没有 checkHit，直接切换题目
              if (this.state === ToolState.TOOL_ACTIVE) {
                this.deactivateTool();
              }
              researchPanel.selectBlankByPinch(position);
              this.handCaptureMap.set(handIndex, 'researchPanel');
              console.log(`[ToolManager] ✓ 手 ${handIndex} 被研究笔记捕获（切换题目）`);
              return;
            }
          } else {
            // 没有工具激活，切换题目
            researchPanel.selectBlankByPinch(position);
            this.handCaptureMap.set(handIndex, 'researchPanel');
            console.log(`[ToolManager] ✓ 手 ${handIndex} 被研究笔记捕获（切换题目）`);
            return;
          }
        }
      }
      
      // ===== 优先级 4: 当前工具 =====
      if (this.state === ToolState.TOOL_ACTIVE && this.currentTool) {
        // 营造尺工具
        if (this.currentTool instanceof RulerTool) {
          const rulerTool = this.currentTool as RulerTool;
          rulerTool.onPinchStart(handIndex, position);
          this.handCaptureMap.set(handIndex, 'ruler');
          console.log(`[ToolManager] ✓ 手 ${handIndex} 被营造尺捕获`);
          return;
        }
        
        // 拍照工具
        if (this.currentTool instanceof CameraPhotoTool) {
          const photoTool = this.currentTool as CameraPhotoTool;
          photoTool.onPinchStart(handIndex, position);
          this.handCaptureMap.set(handIndex, 'photo');
          console.log(`[ToolManager] ✓ 手 ${handIndex} 被拍照工具捕获`);
          return;
        }
        
        // 素描工具
        if (this.currentTool instanceof SketchTool) {
          const sketchTool = this.currentTool as SketchTool;
          sketchTool.onPinchStart(handIndex, position);
          this.handCaptureMap.set(handIndex, 'sketch');
          console.log(`[ToolManager] ✓ 手 ${handIndex} 被素描工具捕获`);
          return;
        }
        
        // 罗盘工具
        if (this.currentTool instanceof CompassTool) {
          if (!this.isPinching) {
            this.isPinching = true;
            this.pinchStartPosition = position;
            this.currentTool.lockAngle();
            this.handCaptureMap.set(handIndex, 'compass');
            console.log(`[ToolManager] ✓ 手 ${handIndex} 被罗盘工具捕获`);
          }
          return;
        }
      }
      
      console.log(`[ToolManager] 手 ${handIndex} 未命中任何组件`);
    });
  }

  /**
   * 处理捏合结束事件
   */
  private onPinchEnd(data: any): void {
    const hands = data.hands || [];
    
    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex ?? 0;
      const capturedBy = this.handCaptureMap.get(handIndex);
      
      if (capturedBy) {
        // ===== 已捕获的手，释放并分发给对应组件 =====
        switch (capturedBy) {
          case 'valueBubble':
            this.valueBubble?.onPinchEnd(handIndex);
            break;
          case 'paperTabs':
            this.noteManager?.getPaperTabs?.()?.onPinchEnd(handIndex);
            break;
          case 'researchPanel':
            // 研究笔记在 onPinchStart 时已完成操作，结束时无需处理
            break;
          case 'ruler':
            (this.currentTool as RulerTool)?.onPinchEnd(handIndex);
            break;
          case 'photo':
            (this.currentTool as CameraPhotoTool)?.onPinchEnd(handIndex);
            break;
          case 'sketch':
            (this.currentTool as SketchTool)?.onPinchEnd(handIndex);
            break;
          case 'compass':
            this.isPinching = false;
            break;
        }
        
        this.handCaptureMap.delete(handIndex);
        console.log(`[ToolManager] 手 ${handIndex} 释放捕获（${capturedBy}）`);
      } else {
        // ===== 未捕获的手，清理悬停状态 =====
        
        // 清理标签页悬停
        if (this.noteManager?.getNotePanel?.()?.isShowing?.()) {
          const paperTabs = this.noteManager.getPaperTabs?.();
          if (paperTabs) {
            paperTabs.onPinchEnd(handIndex);
          }
        }
        
        // 清理研究笔记悬停
        if (this.noteManager?.getResearchPanel?.()) {
          const researchPanel = this.noteManager.getResearchPanel();
          researchPanel.setPinchHoverState(null);
        }
      }
    });
  }

  /**
   * 处理比耶手势开始事件
   * 场景路由：
   * 1. 拍照工具激活 → 确认拍照
   * 2. 研究笔记显示 → 开始双指滚动
   */
  private onPeaceStart(data: any): void {
    const hands = data.hands || [];

    console.log(`[ToolManager] 收到比耶开始事件，手数量: ${hands.length}`);

    // 场景1：拍照工具激活 → 确认拍照
    if (this.state === ToolState.TOOL_ACTIVE && this.currentTool instanceof CameraPhotoTool) {
      this.handlePhotoToolPeaceStart(hands);
      return;
    }

    // 场景2：研究笔记显示 → 开始双指滚动
    if (this.noteManager?.getNotePanel?.()?.isShowing?.()) {
      const researchPanel = this.noteManager.getResearchPanel?.();
      if (researchPanel) {
        hands.forEach((gesture: any) => {
          const peace = gesture.peace;
          if (!peace) return;

          const screenY = peace.handCenter.y * window.innerHeight;
          researchPanel.startTwoFingerScroll(screenY);
        });
      } else {
        // 场景2b：在首页文献选择器时 → 开始双指滚动
        const paperSelector = this.noteManager.getPaperSelector?.();
        if (paperSelector && paperSelector.isVisible()) {
          hands.forEach((gesture: any) => {
            const peace = gesture.peace;
            if (!peace) return;

            const screenY = peace.handCenter.y * window.innerHeight;
            paperSelector.startTwoFingerScroll(screenY);
          });
        }
      }
      return;
    }
  }

  /**
   * 处理比耶手势结束事件
   * 场景路由：
   * 1. 拍照工具激活 → 重置拍照状态
   * 2. 研究笔记显示 → 结束双指滚动（触发惯性）
   */
  private onPeaceEnd(data: any): void {
    const hands = data.hands || [];

    console.log(`[ToolManager] 收到比耶结束事件，手数量: ${hands.length}`);

    // 场景1：拍照工具激活 → 重置拍照状态
    if (this.state === ToolState.TOOL_ACTIVE && this.currentTool instanceof CameraPhotoTool) {
      this.handlePhotoToolPeaceEnd(hands);
      return;
    }

    // 场景2：研究笔记显示 → 结束双指滚动
    if (this.noteManager?.getNotePanel?.()?.isShowing?.()) {
      const researchPanel = this.noteManager.getResearchPanel?.();
      if (researchPanel) {
        hands.forEach((gesture: any) => {
          researchPanel.endTwoFingerScroll();
        });
      } else {
        // 场景2b：在首页文献选择器时 → 结束双指滚动
        const paperSelector = this.noteManager.getPaperSelector?.();
        if (paperSelector && paperSelector.isVisible()) {
          hands.forEach((gesture: any) => {
            paperSelector.endTwoFingerScroll();
          });
        }
      }
    }
  }

  /**
   * 处理比耶手势持续事件（用于研究笔记双指滚动）
   * 只在研究笔记显示时处理
   */
  private onPeaceMove(data: any): void {
    const gestures = data.gestures || [];

    // 只在研究笔记显示时处理滚动
    if (!this.noteManager?.getNotePanel?.()?.isShowing?.()) return;

    const researchPanel = this.noteManager.getResearchPanel?.();
    if (researchPanel) {
      gestures.forEach((gesture: any) => {
        const peace = gesture.peace;
        if (!peace) return;

        const screenY = peace.handCenter.y * window.innerHeight;
        researchPanel.updateTwoFingerScroll(screenY);
      });
      return;
    }

    // 在首页文献选择器时 → 更新双指滚动
    const paperSelector = this.noteManager.getPaperSelector?.();
    if (paperSelector && paperSelector.isVisible()) {
      gestures.forEach((gesture: any) => {
        const peace = gesture.peace;
        if (!peace) return;

        const screenY = peace.handCenter.y * window.innerHeight;
        paperSelector.updateTwoFingerScroll(screenY);
      });
    }
  }

  /**
   * 处理捏合移动事件
   *
   * 用于营造尺工具和数值气泡的移动更新，以及研究笔记题目悬停检测
   */
  private onPinchMove(data: any): void {
    const gestures = data.gestures || [];
    
    gestures.forEach((gesture: any) => {
      const handIndex = gesture.handIndex ?? 0;
      const pinch = gesture.pinch;
      if (!pinch) return;
      
      const position = {
        x: pinch.center.x * window.innerWidth,
        y: pinch.center.y * window.innerHeight
      };
      
      const capturedBy = this.handCaptureMap.get(handIndex);
      
      if (capturedBy) {
        // ===== 已捕获的手，精确路由 =====
        switch (capturedBy) {
          case 'valueBubble':
            this.valueBubble?.onPinchMove(handIndex, position);
            break;
          case 'paperTabs':
            this.noteManager?.getPaperTabs?.()?.onPinchMove(handIndex, position);
            break;
          case 'researchPanel':
            // 研究笔记在 onPinchStart 时已完成操作，移动时无需处理
            break;
          case 'ruler':
            (this.currentTool as RulerTool)?.onPinchMove(handIndex, position);
            break;
          case 'photo':
            (this.currentTool as CameraPhotoTool)?.onPinchMove(handIndex, position);
            break;
          case 'sketch':
            (this.currentTool as SketchTool)?.onPinchMove(handIndex, position);
            break;
          case 'compass':
            // 罗盘工具在移动时无需处理
            break;
        }
      } else {
        // ===== 未捕获的手，仅执行悬停检测（视觉反馈） =====
        
        // 笔记标签页悬停
        if (this.noteManager?.getNotePanel?.()?.isShowing?.()) {
          const paperTabs = this.noteManager.getPaperTabs?.();
          if (paperTabs) {
            paperTabs.onPinchMove(handIndex, position);
          }
        }
        
        // 研究笔记悬停检测
        if (this.noteManager?.getResearchPanel?.()) {
          const researchPanel = this.noteManager.getResearchPanel();
          
          // 工具激活时，如果命中工具元素则跳过悬停检测
          if (this.state === ToolState.TOOL_ACTIVE && this.currentTool) {
            const toolWithHit = this.currentTool as any;
            if (typeof toolWithHit.checkHit === 'function') {
              const toolHit = toolWithHit.checkHit(position);
              if (toolHit?.hit) {
                researchPanel.setPinchHoverState(null);
                return;
              }
            }
          }
          
          const hitId = researchPanel.checkPinchHit(position);
          researchPanel.setPinchHoverState(hitId);
        }
        
        // 数值气泡悬停检测
        if (this.valueBubble?.isVisible()) {
          this.valueBubble.updateHover(position);
        }
      }
    });
  }

  /**
   * 处理营造尺工具的捏合开始事件（支持双手独立操作）
   */
  private handleRulerPinchStart(hands: any[]): void {
    const rulerTool = this.currentTool as RulerTool;

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const pinch = gesture.pinch;
      if (!pinch) return;

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      rulerTool.onPinchStart(handIndex, position);
      console.log(`[ToolManager] 营造尺捏合开始 (手 ${handIndex}) at (${screenX}, ${screenY})`);
    });
  }

  /**
   * 处理营造尺工具的捏合移动事件
   */
  private handleRulerPinchMove(gestures: any[]): void {
    const rulerTool = this.currentTool as RulerTool;

    gestures.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const pinch = gesture.pinch;
      if (!pinch) return;

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      rulerTool.onPinchMove(handIndex, position);
    });
  }

  /**
   * 处理营造尺工具的捏合结束事件
   */
  private handleRulerPinchEnd(hands: any[]): void {
    const rulerTool = this.currentTool as RulerTool;

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      
      rulerTool.onPinchEnd(handIndex);
    });
  }

  /**
   * 处理拍照工具的捏合开始事件
   */
  private handlePhotoToolPinchStart(hands: any[]): void {
    const photoTool = this.currentTool as CameraPhotoTool;

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const pinch = gesture.pinch;
      if (!pinch) return;

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      photoTool.onPinchStart(handIndex, position);
    });
  }

  /**
   * 处理拍照工具的捏合移动事件
   */
  private handlePhotoToolPinchMove(gestures: any[]): void {
    const photoTool = this.currentTool as CameraPhotoTool;

    gestures.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const pinch = gesture.pinch;
      if (!pinch) return;

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      photoTool.onPinchMove(handIndex, position);
    });
  }

  /**
   * 处理拍照工具的捏合结束事件
   */
  private handlePhotoToolPinchEnd(hands: any[]): void {
    const photoTool = this.currentTool as CameraPhotoTool;

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;

      photoTool.onPinchEnd(handIndex);
    });
  }

  /**
   * 处理拍照工具的比耶开始事件
   * 任意一只手比耶即可触发拍照
   */
  private handlePhotoToolPeaceStart(hands: any[]): void {
    const photoTool = this.currentTool as CameraPhotoTool;

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const peace = gesture.peace;
      if (!peace) return;

      const screenX = peace.handCenter.x * window.innerWidth;
      const screenY = peace.handCenter.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      photoTool.onPeaceStart(handIndex, position);
    });
  }

  /**
   * 处理拍照工具的比耶结束事件
   */
  private handlePhotoToolPeaceEnd(hands: any[]): void {
    const photoTool = this.currentTool as CameraPhotoTool;

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;

      photoTool.onPeaceEnd(handIndex);
    });
  }

  /**
   * 处理数值气泡的捏合开始事件
   */
  private handleValueBubblePinchStart(hands: any[]): void {
    console.log(`[ToolManager] 处理数值气泡捏合开始，处理 ${hands.length} 只手`);
    
    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const pinch = gesture.pinch;
      
      console.log(`[ToolManager] 处理手 ${handIndex}，pinch状态: ${pinch ? '有' : '无'}`);
      
      if (!pinch) {
        console.log(`[ToolManager] 手 ${handIndex} 没有 pinch 数据，跳过`);
        return;
      }

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      console.log(`[ToolManager] 手 ${handIndex} 捏合位置: (${screenX.toFixed(1)}, ${screenY.toFixed(1)})`);
      console.log(`[ToolManager] 调用 valueBubble.onPinchStart(${handIndex}, {${screenX.toFixed(1)}, ${screenY.toFixed(1)}})`);

      const hit = this.valueBubble?.onPinchStart(handIndex, position);
      console.log(`[ToolManager] 数值气泡 onPinchStart 返回值: ${hit}`);
      
      if (hit) {
        console.log(`[ToolManager] ✓ 数值气泡被命中 (手 ${handIndex}) at (${screenX.toFixed(1)}, ${screenY.toFixed(1)})`);
      } else {
        console.log(`[ToolManager] ✗ 数值气泡未命中 (手 ${handIndex})`);
      }
    });
  }

  /**
   * 处理数值气泡的捏合移动事件
   */
  private handleValueBubblePinchMove(gestures: any[]): void {
    const isDragging = this.valueBubble?.isDragging();
    if (!isDragging) {
      return;
    }

    gestures.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const pinch = gesture.pinch;
      if (!pinch) return;

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      this.valueBubble?.onPinchMove(handIndex, position);
    });
  }

  /**
   * 处理数值气泡的捏合结束事件
   */
  private handleValueBubblePinchEnd(hands: any[]): void {
    console.log(`[ToolManager] 处理数值气泡捏合结束，处理 ${hands.length} 只手`);
    
    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      
      console.log(`[ToolManager] 调用 valueBubble.onPinchEnd(${handIndex})`);
      this.valueBubble?.onPinchEnd(handIndex);
    });
  }

  /**
   * 设置数值气泡实例
   */
  setValueBubble(valueBubble: any): void {
    console.log(`[ToolManager] setValueBubble called - valueBubble 是否存在: ${!!valueBubble}`);
    if (valueBubble) {
      console.log(`[ToolManager] 数值气泡初始状态 - visible: ${valueBubble.isVisible?.()}`);
    }
    this.valueBubble = valueBubble;
    console.log(`[ToolManager] 数值气泡实例已设置`);
  }

  /**
   * 设置笔记管理器实例
   */
  setNoteManager(noteManager: any): void {
    console.log(`[ToolManager] setNoteManager called - noteManager 是否存在: ${!!noteManager}`);
    this.noteManager = noteManager;
    console.log(`[ToolManager] 笔记管理器已设置`);
  }

  /**
   * 处理手部移动（用于轮盘选择）
   */
  private onHandMove(data: { landmarks: any[][]; handedness: string[] }): void {
    // 只有在轮盘呼出状态才处理
    if (this.state !== ToolState.WHEEL_OPEN) return;
    if (this.activeHandIndex === null) return;

    // 获取激活手的手腕位置
    const handIndex = this.activeHandIndex;
    if (handIndex >= data.landmarks.length) return;

    const hand = data.landmarks[handIndex];
    const wrist = hand[0]; // 手腕是第0个关键点

    // 将归一化坐标转换为屏幕坐标
    const screenX = wrist.x * window.innerWidth;
    const screenY = wrist.y * window.innerHeight;

    // 更新轮盘选择
    this.wheel.updateSelection(screenX, screenY);
  }

  /**
   * 呼出工具轮盘
   */
  private openWheel(position: { x: number; y: number }, handIndex: number): void {
    // 将归一化坐标转换为屏幕坐标（数据已在 tracker 中翻转）
    const screenX = position.x * window.innerWidth;
    const screenY = position.y * window.innerHeight;

    this.wheelState = {
      visible: true,
      position: { x: screenX, y: screenY },
      selectedIndex: 0,
      activeHandIndex: handIndex
    };

    this.activeHandIndex = handIndex;
    this.setState(ToolState.WHEEL_OPEN);

    // 记录轮盘呼出时间（用于防抖）
    this.wheelOpenTime = Date.now();

    // 显示轮盘
    this.wheel.show(screenX, screenY);

    console.log(`[ToolManager] 轮盘呼出 at (${screenX}, ${screenY}), 手: ${handIndex}`);
  }

  /**
   * 确认工具选择
   */
  private confirmToolSelection(): void {
    const selectedTool = this.wheel.getSelectedTool();

    if (selectedTool) {
      this.activateTool(selectedTool.type);
    } else {
      // 没有选择，关闭轮盘
      this.closeWheel();
    }
  }

/**
   * 激活工具
   */
  private activateTool(toolType: ToolType): void {
    this.activeTool = toolType;
    this.setState(ToolState.TOOL_ACTIVE);

    // 记录工具激活时间（用于防抖）
    this.toolActivateTime = Date.now();

    // 关闭轮盘
    this.closeWheel();

    // 激活具体工具
    const tool = this.tools.get(toolType);
    if (tool) {
      this.currentTool = tool;
      tool.activate();

      console.log(`[ToolManager] 工具激活: ${toolType}`);
    }
  }

  /**
   * 使用数据激活工具（供研究笔记系统调用）
   */
  activateToolWithData(toolType: ToolType, taskData: any): void {
    this.activeTool = toolType;
    this.setState(ToolState.TOOL_ACTIVE);

    // 记录工具激活时间（用于防抖）
    this.toolActivateTime = Date.now();

    // 关闭轮盘
    this.closeWheel();

    // 激活具体工具
    const tool = this.tools.get(toolType);
    if (tool) {
      this.currentTool = tool;
      tool.activate();

      console.log(`[ToolManager] 工具通过数据激活: ${toolType}`);
    }
  }

  /**
   * 激活拍照工具（来自研究笔记系统）
   */
  private activatePhotoTool(data: { blankId: string; candidates: string[]; correctIndex: number }): void {
    console.log(`[ToolManager] 激活拍照工具: ${data.blankId}`);

    // 如果当前已有工具激活，先关闭
    if (this.state === ToolState.TOOL_ACTIVE && this.currentTool) {
      this.deactivateTool();
    }

    // 获取拍照工具实例
    const photoTool = this.tools.get(ToolType.CAMERA);
    if (photoTool && photoTool instanceof CameraPhotoTool) {
      this.activeTool = ToolType.CAMERA;
      this.currentTool = photoTool;
      this.setState(ToolState.TOOL_ACTIVE);
      this.toolActivateTime = Date.now();

      // 关闭轮盘（如果打开）
      this.closeWheel();

      // 设置任务配置
      photoTool.setTaskConfig({
        blankId: data.blankId,
        candidates: data.candidates,
        correctIndex: data.correctIndex
      });

      // 激活工具
      photoTool.activate();

      console.log('[ToolManager] 拍照工具已激活并设置数据');
    }
  }

  /**
   * 从测量题激活营造尺工具
   * 由 ResearchNoteManager 发射的 tool:ruler:activate 事件触发
   */
  private activateRulerFromMeasurement(data: RulerActivateData): void {
    console.log(`[ToolManager] 从测量题激活营造尺: ${data.blankId}`);

    // 如果当前已有工具激活，先关闭
    if (this.state === ToolState.TOOL_ACTIVE && this.currentTool) {
      this.deactivateTool();
    }

    // 设置状态
    this.activeTool = ToolType.RULER;
    this.setState(ToolState.TOOL_ACTIVE);
    this.toolActivateTime = Date.now();

    // 关闭轮盘（如果打开）
    this.closeWheel();

    // 激活营造尺工具
    const rulerTool = this.tools.get(ToolType.RULER);
    if (rulerTool && rulerTool instanceof RulerTool) {
      this.currentTool = rulerTool;

      // 激活尺子（使用基础 activate，图像已由 ResearchNoteManager 显示）
      rulerTool.activate();

      console.log('[ToolManager] 营造尺已从测量题激活');
    }
  }

  /**
   * 激活素描工具（来自研究笔记系统）
   */
  private activateSketchTool(data: { blankId: string; targetImage: string; keyPoints: { x: number; y: number }[] }): void {
    console.log(`[ToolManager] 激活素描工具: ${data.blankId}`);

    // 如果当前已有工具激活，先关闭
    if (this.state === ToolState.TOOL_ACTIVE && this.currentTool) {
      this.deactivateTool();
    }

    // 获取素描工具实例
    const sketchTool = this.tools.get(ToolType.SKETCH);
    if (sketchTool && sketchTool instanceof SketchTool) {
      this.activeTool = ToolType.SKETCH;
      this.currentTool = sketchTool;
      this.setState(ToolState.TOOL_ACTIVE);
      this.toolActivateTime = Date.now();

      // 关闭轮盘（如果打开）
      this.closeWheel();

      // 设置任务配置
      sketchTool.setTaskConfig({
        blankId: data.blankId,
        targetImage: data.targetImage,
        keyPoints: data.keyPoints
      });

      // 激活工具
      sketchTool.activate();

      console.log('[ToolManager] 素描工具已激活并设置数据');
    }
  }

  /**
   * 处理素描工具的捏合开始事件
   */
  private handleSketchToolPinchStart(hands: any[]): void {
    const sketchTool = this.currentTool as SketchTool;

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const pinch = gesture.pinch;
      if (!pinch) return;

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      sketchTool.onPinchStart(handIndex, position);
    });
  }

  /**
   * 处理素描工具的捏合移动事件
   */
  private handleSketchToolPinchMove(gestures: any[]): void {
    const sketchTool = this.currentTool as SketchTool;

    gestures.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;
      const pinch = gesture.pinch;
      if (!pinch) return;

      const screenX = pinch.center.x * window.innerWidth;
      const screenY = pinch.center.y * window.innerHeight;
      const position = { x: screenX, y: screenY };

      sketchTool.onPinchMove(handIndex, position);
    });
  }

  /**
   * 处理素描工具的捏合结束事件
   */
  private handleSketchToolPinchEnd(hands: any[]): void {
    const sketchTool = this.currentTool as SketchTool;

    hands.forEach((gesture: any) => {
      const handIndex = gesture.handIndex;

      sketchTool.onPinchEnd(handIndex);
    });
  }

  /**
   * 关闭工具
   */
  private deactivateTool(): void {
    console.log(`[ToolManager] 工具关闭: ${this.activeTool}`);

    // 停用当前工具
    if (this.currentTool) {
      this.currentTool.deactivate();
      this.currentTool = null;
    }

    this.activeTool = ToolType.NONE;
    this.setState(ToolState.IDLE);
    this.isPinching = false;
    this.pinchStartPosition = null;
    this.photoToolConfig = null;
  }

  /**
   * 关闭轮盘
   */
  private closeWheel(): void {
    this.wheel.hide();

    this.wheelState = {
      visible: false,
      position: { x: 0, y: 0 },
      selectedIndex: 0,
      activeHandIndex: null
    };

    this.activeHandIndex = null;

    if (this.state === ToolState.WHEEL_OPEN) {
      this.setState(ToolState.IDLE);
    }

    console.log('[ToolManager] 轮盘关闭');
  }

  /**
   * 工具选择回调
   */
  private onToolSelect(toolIndex: number, toolType: ToolType): void {
    this.wheelState.selectedIndex = toolIndex;
    console.log(`[ToolManager] 选择工具: ${toolType} (索引: ${toolIndex})`);
  }

  /**
   * 检查是否可以改变状态（防抖）
   */
  private canChangeState(): boolean {
    if (this.stateChangeInProgress) return false;

    const now = Date.now();
    if (now - this.lastStateChange < STATE_DEBOUNCE_MS) return false;

    return true;
  }

  /**
   * 设置状态
   */
  private setState(newState: ToolState): void {
    if (this.state === newState) return;

    this.stateChangeInProgress = true;
    this.lastStateChange = Date.now();

    const oldState = this.state;
    this.state = newState;

    console.log(`[ToolManager] 状态转换: ${oldState} -> ${newState}`);

    // 防抖结束后重置标志
    setTimeout(() => {
      this.stateChangeInProgress = false;
    }, STATE_DEBOUNCE_MS);
  }

  /**
   * 获取当前激活的工具
   */
  getActiveTool(): ToolType {
    return this.activeTool;
  }

  /**
   * 获取指定类型的工具实例
   */
  getTool(type: ToolType): RulerTool | CameraPhotoTool | CompassTool | SketchTool | undefined {
    return this.tools.get(type);
  }

  /**
   * 获取轮盘状态
   */
  getWheelState(): ToolWheelState {
    return { ...this.wheelState };
  }

  /**
   * 销毁工具管理器
   */
  destroy(): void {
    // 取消事件订阅
    if (this.handlers.fistHold) {
      this.eventBus.off('gesture:fist:hold', this.handlers.fistHold);
    }
    if (this.handlers.fistStart) {
      this.eventBus.off('gesture:fist:start', this.handlers.fistStart);
    }
    if (this.handlers.fistEnd) {
      this.eventBus.off('gesture:fist:end', this.handlers.fistEnd);
    }
    if (this.handlers.pinchStart) {
      this.eventBus.off('gesture:pinch:start', this.handlers.pinchStart);
    }
    if (this.handlers.pinchEnd) {
      this.eventBus.off('gesture:pinch:end', this.handlers.pinchEnd);
    }
    if (this.handlers.pinch) {
      this.eventBus.off('gesture:pinch', this.handlers.pinch);
    }
    if (this.handlers.peaceStart) {
      this.eventBus.off('gesture:peace:start', this.handlers.peaceStart);
    }
    if (this.handlers.peaceEnd) {
      this.eventBus.off('gesture:peace:end', this.handlers.peaceEnd);
    }
    this.eventBus.off('gesture:peace');
    if (this.handlers.handMove) {
      this.eventBus.off('hand:landmarks', this.handlers.handMove);
    }
    if (this.handlers.photoActivate) {
      this.eventBus.off('tool:camera:activate', this.handlers.photoActivate);
    }
    if (this.handlers.sketchActivate) {
      this.eventBus.off('tool:sketch:activate', this.handlers.sketchActivate);
    }

    // 销毁工具实例
    this.tools.forEach(tool => tool.destroy());
    this.tools.clear();

    // 销毁轮盘
    this.wheel.destroy();

    console.log('[ToolManager] 已销毁');
  }
}
