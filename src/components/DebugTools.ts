import * as THREE from 'three';
import type { Emitter } from 'mitt';
import type { Events } from '../core/EventBus.js';

/**
 * CameraDebugger - 相机调试工具
 * 
 * 职责：提供相机旋转调试功能，与主代码隔离
 * 注意：此文件仅用于调试，完成后可安全移除
 */
export class CameraDebugger {
  private camera: THREE.PerspectiveCamera;
  private isRotating = false;
  private animationId: number | null = null;
  private rotationAngle = 0;
  private readonly ROTATION_RADIUS = 8;
  private readonly ROTATION_DURATION = 3000; // 3秒
  private startTime = 0;
  private eventBus: Emitter<Events>;

  constructor(camera: THREE.PerspectiveCamera, eventBus: Emitter<Events>) {
    this.camera = camera;
    this.eventBus = eventBus;
    
    // 监听外部触发旋转的事件
    this.eventBus.on('debug:rotateCamera', () => {
      this.rotateOnce();
    });
  }

  /**
   * 执行相机旋转一周
   */
  rotateOnce(): void {
    if (this.isRotating) {
      this.stopRotation();
      return;
    }

    this.isRotating = true;
    this.startTime = performance.now();
    this.rotationAngle = 0;
    
    console.log('[CameraDebugger] 开始相机旋转');
    this.animate();
  }

  /**
   * 停止旋转
   */
  stopRotation(): void {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    this.isRotating = false;
    console.log('[CameraDebugger] 停止相机旋转');
  }

  /**
   * 动画循环
   */
  private animate = (): void => {
    if (!this.isRotating) return;

    const elapsed = performance.now() - this.startTime;
    const progress = Math.min(elapsed / this.ROTATION_DURATION, 1);
    
    // 使用缓动函数让旋转更平滑
    const easedProgress = this.easeInOutCubic(progress);
    
    // 计算当前角度（0 到 2π）
    this.rotationAngle = easedProgress * Math.PI * 2;
    
    // 计算相机新位置（在 XZ 平面上绕 Y 轴旋转）
    const x = Math.sin(this.rotationAngle) * this.ROTATION_RADIUS;
    const z = -Math.cos(this.rotationAngle) * this.ROTATION_RADIUS;
    
    this.camera.position.set(x, 0, z);
    this.camera.lookAt(0, 0, 0);

    if (progress < 1) {
      this.animationId = requestAnimationFrame(this.animate);
    } else {
      // 旋转完成
      this.isRotating = false;
      this.animationId = null;
      console.log('[CameraDebugger] 相机旋转完成');
    }
  };

  /**
   * 三次缓动函数
   */
  private easeInOutCubic(t: number): number {
    return t < 0.5 
      ? 4 * t * t * t 
      : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  /**
   * 检查是否正在旋转
   */
  getIsRotating(): boolean {
    return this.isRotating;
  }

  /**
   * 清理资源
   */
  dispose(): void {
    this.stopRotation();
    this.eventBus.off('debug:rotateCamera');
  }
}

/**
 * DebugUI - 调试界面组件
 * 
 * 职责：提供调试按钮等UI元素
 * 修改：将按钮插入到现有的 controls 容器中（切换镜头按钮右边）
 */
export class DebugUI {
  private eventBus: Emitter<Events>;
  private rotateBtn: HTMLButtonElement | null = null;

  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.createUI();
  }

  /**
   * 创建调试UI - 插入到 controls 容器末尾
   */
  private createUI(): void {
    // 查找 controls 容器
    const controlsContainer = document.getElementById('controls');
    if (!controlsContainer) {
      console.error('[DebugUI] 未找到 controls 容器');
      return;
    }

    // 创建旋转相机按钮
    this.rotateBtn = document.createElement('button');
    this.rotateBtn.id = 'debug-rotate-camera-btn';
    this.rotateBtn.textContent = '🔄 旋转相机';
    // 使用与切换摄像头按钮相同的样式
    this.rotateBtn.className = 'control-btn secondary';
    // 添加调试标识样式（橙色边框）
    this.rotateBtn.style.border = '2px dashed #ff9800';
    
    this.rotateBtn.addEventListener('click', () => {
      this.eventBus.emit('debug:rotateCamera');
      // 切换按钮状态视觉反馈
      if (this.rotateBtn!.classList.contains('rotating')) {
        this.rotateBtn!.classList.remove('rotating');
        this.rotateBtn!.textContent = '🔄 旋转相机';
        this.rotateBtn!.style.background = '';
        this.rotateBtn!.style.color = '';
      } else {
        this.rotateBtn!.classList.add('rotating');
        this.rotateBtn!.textContent = '⏹️ 停止旋转';
        this.rotateBtn!.style.background = '#f44336';
        this.rotateBtn!.style.color = '#fff';
        
        // 3秒后自动重置按钮状态
        setTimeout(() => {
          if (this.rotateBtn) {
            this.rotateBtn.classList.remove('rotating');
            this.rotateBtn.textContent = '🔄 旋转相机';
            this.rotateBtn.style.background = '';
            this.rotateBtn.style.color = '';
          }
        }, 3000);
      }
    });

    // 将按钮添加到 controls 容器末尾（在切换摄像头按钮右边）
    controlsContainer.appendChild(this.rotateBtn);
    console.log('[DebugUI] 调试按钮已添加到控制面板');
  }

  /**
   * 移除调试UI
   */
  remove(): void {
    if (this.rotateBtn && this.rotateBtn.parentNode) {
      this.rotateBtn.parentNode.removeChild(this.rotateBtn);
      console.log('[DebugUI] 调试按钮已移除');
    }
  }
}

/**
 * 初始化调试系统
 * 在 main.ts 中调用此函数即可启用所有调试功能
 */
export function initDebugSystem(
  camera: THREE.PerspectiveCamera,
  eventBus: Emitter<Events>
): { debugger: CameraDebugger; ui: DebugUI } {
  const debugger_ = new CameraDebugger(camera, eventBus);
  const ui = new DebugUI(eventBus);
  
  console.log('[DebugSystem] 调试系统已初始化');
  console.log('[DebugSystem] 提示：完成后删除 src/components/DebugTools.ts 并在 main.ts 中移除相关代码');
  
  return { debugger: debugger_, ui };
}
