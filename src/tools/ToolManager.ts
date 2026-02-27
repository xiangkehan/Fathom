/**
 * 工具管理器
 * 负责工具的创建、切换和销毁
 * 对应设计文档 Phase 10
 */

import * as THREE from 'three';
import {
  ToolType,
  type ToolState,
  type ToolSwitchResult,
  EndpointState,
  FengShuiDirection,
} from '@/tools/types';
import { HandType, type HandLandmarks } from '@/hand/types';
import { ChiselRuler } from './ChiselRuler';
import { Camera } from './Camera';
import { Compass } from './Compass';

// ============================================================================
// 类型定义
// ============================================================================

/** 工具实例联合类型 */
type ToolInstance = ChiselRuler | Camera | Compass | null;
/** 工具管理器配置 */
export interface ToolManagerConfig {
  /** 召唤动画时间（毫秒） */
  spawnDuration: number;
  /** 工具保存回调 */
  onToolSave?: (data: unknown) => void;
}

/** 默认配置 */
const DEFAULT_CONFIG: ToolManagerConfig = {
  spawnDuration: 500,
};

// ============================================================================
// ToolManager 类
// ============================================================================

/**
 * 工具管理器
 * 管理单个手部的工具状态
 */
export class ToolManager {
  private scene: THREE.Scene;
  private config: ToolManagerConfig;
  private currentToolType: ToolType = ToolType.NONE;
  private currentTool: ToolInstance = null;
  private leftHandTool: ToolInstance = null;
  private rightHandTool: ToolInstance = null;

  constructor(scene: THREE.Scene, config: Partial<ToolManagerConfig> = {}) {
    this.scene = scene;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 切换工具
   * @param newToolType - 新工具类型
   * @param handData - 当前手部数据
   * @returns 切换结果（包含旧工具保存数据）
   */
  switchTool(newToolType: ToolType, _handData: HandLandmarks): ToolSwitchResult {
    // 如果是同一个工具，不切换
    if (newToolType === this.currentToolType) {
      return {
        newTool: this.getCurrentState(),
        savedData: null,
      };
    }

    // 保存旧工具数据
    const savedData = this.saveCurrentTool();

    // 销毁旧工具
    this.destroyCurrentTool();

    // 创建新工具
    this.currentToolType = newToolType;
    this.currentTool = this.createTool(newToolType);

    return {
      newTool: this.getCurrentState(),
      savedData,
    };
  }

  /**
   * 更新当前工具
   */
  update(state: ToolState, handData: HandLandmarks): void {
    if (!this.currentTool) return;

    switch (state.type) {
      case ToolType.CHISEL_RULER:
        (this.currentTool as ChiselRuler).update(state, handData);
        break;
      case ToolType.CAMERA:
        (this.currentTool as Camera).update(state, handData);
        break;
      case ToolType.COMPASS:
        (this.currentTool as Compass).update(state, handData);
        break;
    }
  }

  /**
   * 收回工具
   */
  dismissTool(): void {
    this.saveCurrentTool();
    this.destroyCurrentTool();
    this.currentToolType = ToolType.NONE;
  }

  /**
   * 获取当前工具类型
   */
  getCurrentToolType(): ToolType {
    return this.currentToolType;
  }

  /**
   * 获取当前工具实例
   */
  getCurrentTool(): ToolInstance {
    return this.currentTool;
  }

  /**
   * 销毁所有工具
   */
  dispose(): void {
    this.destroyCurrentTool();
    if (this.leftHandTool) {
      (this.leftHandTool as ChiselRuler | Camera | Compass).dispose();
      this.leftHandTool = null;
    }
    if (this.rightHandTool) {
      (this.rightHandTool as ChiselRuler | Camera | Compass).dispose();
      this.rightHandTool = null;
    }
  }

  // ============================================================================
  // 私有方法
  // ============================================================================

  /**
   * 创建工具实例
   */
  private createTool(type: ToolType): ToolInstance {
    switch (type) {
      case ToolType.CHISEL_RULER:
        return new ChiselRuler(this.scene);
      case ToolType.CAMERA:
        return new Camera(this.scene);
      case ToolType.COMPASS:
        return new Compass(this.scene);
      default:
        return null;
    }
  }

  /**
   * 保存当前工具数据
   */
  private saveCurrentTool(): ToolSwitchResult['savedData'] {
    if (!this.currentTool || this.currentToolType === ToolType.NONE) {
      return null;
    }

    const data = {
      toolType: this.currentToolType,
      timestamp: Date.now(),
      data: this.extractToolData(),
    };

    // 调用保存回调
    if (this.config.onToolSave) {
      this.config.onToolSave(data);
    }

    return data;
  }

  /**
   * 提取工具数据用于保存
   */
  private extractToolData(): unknown {
    if (!this.currentTool) return null;

    // 根据工具类型提取特定数据
    if (this.currentTool instanceof ChiselRuler) {
      return {
        // 营造尺保存端点位置和测量数据
        type: 'ruler',
      };
    } else if (this.currentTool instanceof Camera) {
      return {
        // 相机保存照片计数
        type: 'camera',
      };
    } else if (this.currentTool instanceof Compass) {
      return {
        // 罗盘保存最后方位
        type: 'compass',
      };
    }

    return null;
  }

  /**
   * 销毁当前工具
   */
  private destroyCurrentTool(): void {
    if (this.currentTool) {
      this.currentTool.dispose();
      this.currentTool = null;
    }
  }

  /**
   * 获取当前工具状态
   */
  private getCurrentState(): ToolState {
    if (this.currentToolType === ToolType.NONE) {
      return { type: ToolType.NONE };
    }

    // 返回工具状态的默认值
    // 实际状态由外部状态机管理
    switch (this.currentToolType) {
      case ToolType.CHISEL_RULER:
        return {
          type: ToolType.CHISEL_RULER,
          handType: HandType.LEFT,
          isActive: true,
          spawnProgress: 0,
          endpoint1: EndpointState.IDLE,
          endpoint2: EndpointState.IDLE,
          position1: { x: 0, y: 0, z: 0 },
          position2: { x: 0, y: 0, z: 0 },
          distanceXY: 0,
          distanceChiso: 0,
        };
      case ToolType.CAMERA:
        return {
          type: ToolType.CAMERA,
          handType: HandType.LEFT,
          isActive: true,
          spawnProgress: 0,
          viewfinderPosition: { x: 0, y: 0, z: 0 },
          direction: '',
          angle: 0,
          photoCount: 0,
        };
      case ToolType.COMPASS:
        return {
          type: ToolType.COMPASS,
          handType: HandType.LEFT,
          isActive: true,
          spawnProgress: 0,
          angle: 0,
          direction: FengShuiDirection.ZI,
          description: '',
        };
      default:
        return { type: ToolType.NONE };
    }
  }
}
