/**
 * NoteManager - 研究笔记系统管理器
 * 
 * 核心职责：
 * 1. 管理笔记系统状态机
 * 2. 监听手势事件并协调组件
 * 3. 处理拖拽和关闭逻辑
 * 4. 与工具系统互斥（笔记打开时禁用工具轮盘）
 * 
 * 状态机：
 * CLOSED -> READY -> PULLING -> OPEN -> CLOSING -> CLOSED
 */

import { eventBus, type IndexUpData, type HandData, type GestureData } from '../src/core/EventBus.js';
import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import { NotePullHandle } from './NotePullHandle.js';
import { NotePanel } from './NotePanel.js';
import { CloseZone } from './CloseZone.js';
import { NoteState, DEFAULT_PULL_HANDLE_CONFIG } from './types.js';

export class NoteManager {
  private eventBus: Emitter<Events>;
  private state: NoteState = NoteState.CLOSED;
  
  // 子组件
  private pullHandle: NotePullHandle;
  private notePanel: NotePanel;
  private closeZone: CloseZone;
  
  // 拖拽状态
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private activeHandIndex: number | null = null;
  
  // 手部位置缓存（用于握拳检测时获取手腕坐标）
  private handLandmarks: HandData['landmarks'] | null = null;
  
  // 配置
  private pullThreshold: number;

  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.pullThreshold = DEFAULT_PULL_HANDLE_CONFIG.pullThreshold;
    
    // 初始化组件
    this.pullHandle = new NotePullHandle();
    this.notePanel = new NotePanel();
    this.closeZone = new CloseZone();
    
    // 绑定事件
    this.bindEvents();
  }

  /**
   * 绑定事件监听
   */
  private bindEvents(): void {
    // 监听食指伸出事件 - 进入READY状态
    this.eventBus.on('gesture:indexup', (data: IndexUpData) => {
      if (this.state === NoteState.CLOSED) {
        this.enterReadyState(data);
      } else if (this.state === NoteState.READY || this.state === NoteState.PULLING) {
        // 更新拖拽位置
        this.updateDragPosition(data);
      }
    });

    // 监听手部位置更新（用于拖拽跟随和握拳检测）
    this.eventBus.on('hand:landmarks', (data: HandData) => {
      // 缓存手部位置
      this.handLandmarks = data.landmarks;
      
      if (this.state === NoteState.READY || this.state === NoteState.PULLING) {
        const handIndex = this.activeHandIndex ?? 0;
        const hand = data.landmarks[handIndex];
        
        if (hand) {
          const indexTip = hand[8]; // 食指指尖
          const screenX = (1 - indexTip.x) * window.innerWidth;
          const screenY = indexTip.y * window.innerHeight;
          
          // 更新拖拽球位置
          this.pullHandle.updateBallPosition(screenX, screenY);
          
          // 更新NotePanel显示进度
          const progress = this.pullHandle.getProgress();
          this.notePanel.updateByProgress(progress);
          
          // 如果拖拽进度超过阈值，进入OPEN状态
          if (progress >= 1 && this.state === NoteState.PULLING) {
            this.enterOpenState();
          } else if (progress > 0.1) {
            this.state = NoteState.PULLING;
          }
        }
      }
    });

    // 监听握拳事件 - 用于关闭笔记
    this.eventBus.on('gesture:fist', (data: GestureData) => {
      if (this.state === NoteState.OPEN || this.state === NoteState.PULLING) {
        // 检查握拳是否在关闭区内
        const fistGestures = data.gestures.filter(g => g.fist.isFist);
        if (fistGestures.length > 0 && this.handLandmarks) {
          const fistGesture = fistGestures[0];
          const hand = this.handLandmarks[fistGesture.handIndex];
          
          if (hand) {
            const wrist = hand[0]; // 手腕位置
            // 使用手腕位置作为拳头位置（需要镜像X坐标）
            const screenX = (1 - wrist.x) * window.innerWidth;
            
            // 更新关闭区激活状态（用于视觉反馈）
            if (this.closeZone.isInZone(screenX)) {
              this.closeZone.setActive(true);
            } else {
              this.closeZone.setActive(false);
            }
            
            // 实际关闭逻辑：需要持续在关闭区内一段时间
            // 这里简化处理：只要握拳在关闭区内就关闭
            if (this.closeZone.isInZone(screenX)) {
              this.closeNotes();
            }
          }
        }
      }
    });
  }

  /**
   * 进入READY状态 - 显示PullHandle
   */
  private enterReadyState(data: IndexUpData): void {
    // 转换为屏幕坐标（镜像处理）
    const screenX = (1 - data.position.x) * window.innerWidth;
    const screenY = data.position.y * window.innerHeight;
    
    // 调整位置：在食指指尖左侧显示
    const originX = screenX - 80;
    const originY = screenY;
    
    // 显示PullHandle
    this.pullHandle.show({ x: originX, y: originY });
    
    // 显示NotePanel（初始透明）
    this.notePanel.show();
    this.notePanel.updateByProgress(0);
    
    // 记录状态
    this.state = NoteState.READY;
    this.activeHandIndex = data.handIndex;
    this.dragStartX = screenX;
    this.dragStartY = screenY;
    
    console.log('[NoteManager] 进入READY状态，准备呼出笔记');
  }

  /**
   * 更新拖拽位置
   */
  private updateDragPosition(data: IndexUpData, screenPos?: { x: number; y: number }): void {
    const screenX = screenPos?.x ?? (1 - data.position.x) * window.innerWidth;
    const screenY = screenPos?.y ?? data.position.y * window.innerHeight;
    
    // 判断是否开始拖拽（食指移动超过一定距离）
    if (!this.isDragging) {
      const distance = Math.sqrt(
        Math.pow(screenX - this.dragStartX, 2) + 
        Math.pow(screenY - this.dragStartY, 2)
      );
      
      if (distance > 20) {
        this.isDragging = true;
        this.state = NoteState.PULLING;
        console.log('[NoteManager] 开始拖拽');
      }
    }
    
    if (this.isDragging) {
      // 更新PullHandle的球位置
      this.pullHandle.updateBallPosition(screenX, screenY);
      
      // 计算拖拽进度
      const progress = this.pullHandle.getProgress();
      
      // 更新NotePanel显示
      this.notePanel.updateByProgress(progress);
      
      // 显示关闭区
      if (!this.closeZone.isShowing()) {
        this.closeZone.show();
      }
      
      // 检查是否达到完全打开阈值
      if (progress >= 1) {
        this.enterOpenState();
      }
    }
  }

  /**
   * 进入OPEN状态 - 完全打开笔记
   */
  private enterOpenState(): void {
    this.state = NoteState.OPEN;
    this.isDragging = false;
    
    // 完全打开面板
    this.notePanel.open();
    
    // 隐藏PullHandle
    this.pullHandle.hide();
    
    console.log('[NoteManager] 笔记已完全打开');
  }

  /**
   * 关闭笔记
   */
  private closeNotes(): void {
    this.state = NoteState.CLOSING;
    
    // 隐藏所有组件
    this.notePanel.hide();
    this.pullHandle.hide();
    this.closeZone.hide();
    
    // 重置状态
    setTimeout(() => {
      this.state = NoteState.CLOSED;
      this.isDragging = false;
      this.activeHandIndex = null;
      console.log('[NoteManager] 笔记已关闭');
    }, 300);
  }

  /**
   * 获取当前状态
   */
  getState(): NoteState {
    return this.state;
  }

  /**
   * 笔记是否处于打开状态
   */
  isOpen(): boolean {
    return this.state === NoteState.OPEN || this.state === NoteState.PULLING;
  }

  /**
   * 销毁管理器
   */
  destroy(): void {
    this.pullHandle.destroy();
    this.notePanel.destroy();
    this.closeZone.destroy();
  }
}
