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
import { CloseHint } from './CloseHint.js';
import { NoteState, DEFAULT_PULL_HANDLE_CONFIG } from './types.js';

export class NoteManager {
  private eventBus: Emitter<Events>;
  private state: NoteState = NoteState.CLOSED;
  
  // 子组件
  private pullHandle: NotePullHandle;
  private notePanel: NotePanel;
  private closeHint: CloseHint;
  
  // 拖拽状态
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private activeHandIndex: number | null = null;
  
  // 手部位置缓存（用于握拳检测时获取手腕坐标）
  private handLandmarks: HandData['landmarks'] | null = null;
  
  // 双击捏合检测状态
  private lastPinchTime: number = 0;
  private pinchCount: number = 0;
  private readonly DOUBLE_PINCH_INTERVAL = 800; // 双击间隔时间(ms)
  
  // 保持检测状态
  private holdStartTime: number = 0;
  private holdThresholdMet: boolean = false;
  private readonly HOLD_DURATION = 500; // 保持0.5秒(500ms)
  
  // 配置
  private pullThreshold: number;

  constructor(eventBus: Emitter<Events>) {
    this.eventBus = eventBus;
    this.pullThreshold = DEFAULT_PULL_HANDLE_CONFIG.pullThreshold;
    
    // 初始化组件
    this.pullHandle = new NotePullHandle();
    this.notePanel = new NotePanel();
    this.closeHint = new CloseHint();
    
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
          
          // 同步更新关闭提示（与研究笔记同步渐渐出现）
          this.closeHint.updateByProgress(progress);
          
          // 更新状态
          if (progress > 0.1) {
            this.state = NoteState.PULLING;
          }
          
          // 检查是否达到完全打开阈值并保持0.5秒
          if (progress >= 1) {
            if (!this.holdThresholdMet) {
              this.holdThresholdMet = true;
              this.holdStartTime = Date.now();
              console.log('[NoteManager] 已达到完全打开阈值，开始计时...');
            } else {
              const heldDuration = Date.now() - this.holdStartTime;
              console.log(`[NoteManager] 已保持 ${heldDuration}ms`);
              if (heldDuration >= this.HOLD_DURATION) {
                this.enterOpenState();
              }
            }
          } else {
            this.holdThresholdMet = false;
            this.holdStartTime = 0;
          }
        }
      }
    });

    // 监听捏合事件 - 用于关闭笔记（双击捏合）
    this.eventBus.on('gesture:pinch', (data: GestureData) => {
      // 只在笔记打开状态下检测
      if (this.state !== NoteState.OPEN) return;
      
      // 检查是否是左手捏合
      const leftHandPinch = data.gestures.find(g => {
        return g.isLeft && g.pinch.isPinched;
      });
      
      if (leftHandPinch) {
        const currentTime = Date.now();
        
        // 检查是否在上次捏合的时间间隔内
        if (currentTime - this.lastPinchTime < this.DOUBLE_PINCH_INTERVAL) {
          this.pinchCount++;
          
          // 检测到双击捏合
          if (this.pinchCount >= 2) {
            console.log('[NoteManager] 检测到左手双击捏合，关闭笔记');
            this.closeNotes();
            this.pinchCount = 0;
            this.lastPinchTime = 0;
            return;
          }
          
          // 第一次捏合后显示提示动画
          this.closeHint.showFirstPinch();
        } else {
          // 重置计数
          this.pinchCount = 1;
          this.closeHint.showHint();
        }
        
        this.lastPinchTime = currentTime;
      }
    });

    // 监听手部追踪丢失 - 如果未完全打开则关闭笔记
    this.eventBus.on('hand:stop', () => {
      if (this.state !== NoteState.OPEN && this.state !== NoteState.CLOSED) {
        console.log('[NoteManager] 手部追踪丢失，关闭笔记');
        this.closeNotes();
      }
    });

    // 暂时注释掉手部丢失检测逻辑以排查干扰问题
    // this.eventBus.on('hand:landmarks', (data: HandData) => {
    //   if (this.state === NoteState.OPEN || this.state === NoteState.CLOSED) {
    //     return;
    //   }
    //   if (this.activeHandIndex !== null && this.state !== NoteState.CLOSED) {
    //     const hand = data.landmarks[this.activeHandIndex];
    //     if (!hand) {
    //       console.log('[NoteManager] 拖拽手追踪丢失，关闭笔记');
    //       this.closeNotes();
    //     }
    //   }
    // });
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
      
      // 检查是否达到完全打开阈值并保持0.5秒
      if (progress >= 1) {
        if (!this.holdThresholdMet) {
          // 第一次达到阈值，记录时间
          this.holdThresholdMet = true;
          this.holdStartTime = Date.now();
          console.log('[NoteManager] 已达到完全打开阈值，开始计时...');
        } else {
          // 检查是否保持了0.5秒
          const heldDuration = Date.now() - this.holdStartTime;
          if (heldDuration >= this.HOLD_DURATION) {
            this.enterOpenState();
          }
        }
      } else {
        // 未达到阈值，重置保持状态
        this.holdThresholdMet = false;
        this.holdStartTime = 0;
      }
    }
  }

  /**
   * 进入OPEN状态 - 完全打开笔记
   */
  private enterOpenState(): void {
    // 防止重复进入
    if (this.state === NoteState.OPEN) {
      return;
    }
    
    this.state = NoteState.OPEN;
    this.isDragging = false;
    // 重置保持状态
    this.holdThresholdMet = false;
    this.holdStartTime = 0;
    
    // 完全打开面板
    this.notePanel.open();
    
    // 隐藏PullHandle
    this.pullHandle.hide();
    
    // 确保关闭提示完全显示
    this.closeHint.updateByProgress(1);
    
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
    this.closeHint.hide();
    
    // 重置所有状态
    this.isDragging = false;
    this.activeHandIndex = null;
    this.holdThresholdMet = false;
    this.holdStartTime = 0;
    
    // 延迟后进入CLOSED状态
    setTimeout(() => {
      if (this.state === NoteState.CLOSING) {
        this.state = NoteState.CLOSED;
        console.log('[NoteManager] 笔记已关闭');
      }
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
    this.closeHint.destroy();
  }
}
