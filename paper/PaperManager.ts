/**
 * PaperManager - 文献管理器
 * 
 * 核心职责：
 * 1. 管理文献系统状态机
 * 2. 协调PaperPanel和PaperOverlay
 * 3. 处理测量任务和拍照任务
 * 4. 与工具系统集成（营造尺、罗盘、相机）
 * 
 * 状态机：
 * IDLE → PAPER_SELECTED → TASK_ACTIVE → TASK_COMPLETED → PAPER_COMPLETED
 */

import type { Emitter } from 'mitt';
import type { Events } from '../src/core/EventBus.js';
import {
  PaperState,
  MarkerState
} from './types.js';
import type {
  Chapter,
  Paper,
  Task,
  MeasurementTask,
  PhotoTask,
  PaperCardState,
  YingzaoValue
} from './types.js';
import type { SnapPoint } from '../tools/types.js';
import { PaperPanel } from './PaperPanel.js';
import { PaperOverlay } from './PaperOverlay.js';

/**
 * PaperManager配置
 */
interface PaperManagerConfig {
  /** 事件总线 */
  eventBus: Emitter<Events>;
  /** 文献数据 */
  chapters: Chapter[];
}

/**
 * 任务完成状态
 */
interface TaskCompletion {
  taskId: string;
  completed: boolean;
  result?: unknown;
}

/**
 * 文献管理器类
 */
export class PaperManager {
  private eventBus: Emitter<Events>;
  private chapters: Chapter[];
  private state: PaperState = PaperState.IDLE;
  
  // 子组件
  private paperPanel: PaperPanel | null = null;
  private paperOverlay: PaperOverlay | null = null;
  
  // 当前状态
  private currentPaper: Paper | null = null;
  private currentChapterId: string = '';
  private currentTaskIndex: number = 0;
  
  // 任务完成状态映射
  private taskCompletions: Map<string, TaskCompletion> = new Map();
  
  // 事件处理器
  private handlers: {
    measureComplete?: (data: any) => void;
    measureCompass?: (data: any) => void;
    measurePhoto?: (data: any) => void;
  } = {};

  /**
   * 构造函数
   */
  constructor(config: PaperManagerConfig) {
    this.eventBus = config.eventBus;
    this.chapters = config.chapters;
    
    // 初始化组件
    this.paperOverlay = new PaperOverlay(this.eventBus);
    
    // 绑定事件
    this.bindEvents();
    
    console.log('[PaperManager] 初始化完成');
  }

  /**
   * 初始化PaperPanel（需要在NotePanel创建后调用）
   */
  initializePaperPanel(container: HTMLElement): void {
    this.paperPanel = new PaperPanel(
      this.chapters,
      this.selectPaper.bind(this),
      this.eventBus
    );
    
    // 将PaperPanel添加到容器
    container.appendChild(this.paperPanel.getElement());
    
    console.log('[PaperManager] PaperPanel初始化完成');
  }

  /**
   * 绑定事件监听
   */
  private bindEvents(): void {
    // 监听测量完成事件
    this.handlers.measureComplete = (data: any) => {
      this.handleRulerMeasurement(data);
    };
    this.eventBus.on('measure:complete', this.handlers.measureComplete);

    // 监听罗盘测量事件
    this.handlers.measureCompass = (data: any) => {
      this.handleCompassMeasurement(data);
    };
    this.eventBus.on('measure:compass', this.handlers.measureCompass);

    // 监听拍照事件
    this.handlers.measurePhoto = (data: any) => {
      this.handlePhotoTaken(data);
    };
    this.eventBus.on('measure:photo', this.handlers.measurePhoto);
  }

  /**
   * 处理文献选择（公共方法，供外部调用）
   */
  selectPaper(paperId: string, chapterId: string): void {
    if (this.state !== PaperState.IDLE) {
      console.log('[PaperManager] 当前有文献正在进行，请先完成');
      return;
    }

    // 查找文献
    const chapter = this.chapters.find(c => c.id === chapterId);
    const paper = chapter?.papers.find(p => p.id === paperId);
    
    if (!paper) {
      console.error('[PaperManager] 未找到文献:', paperId);
      return;
    }

    // 检查是否已完成
    const cardState = this.paperPanel?.getPaperState(paperId);
    if (cardState?.completed) {
      console.log('[PaperManager] 文献已完成:', paper.title);
      return;
    }

    this.currentPaper = paper;
    this.currentChapterId = chapterId;
    this.currentTaskIndex = 0;

    // 发送选择事件
    this.eventBus.emit('paper:select', { paperId, chapterId });

    // 显示文献
    this.showPaper(paper);
  }

  /**
   * 显示文献
   */
  private showPaper(paper: Paper): void {
    this.setState(PaperState.PAPER_SELECTED);

    // 显示覆盖层
    this.paperOverlay?.showPaper(paper);

    // 发送打开事件
    this.eventBus.emit('paper:open', {
      paper: {
        id: paper.id,
        title: paper.title,
        description: paper.description,
        images: paper.images
      }
    });

    // 开始第一个任务
    setTimeout(() => {
      this.startCurrentTask();
    }, 600); // 等待飞入动画完成
  }

  /**
   * 开始当前任务
   */
  private startCurrentTask(): void {
    if (!this.currentPaper) return;

    const task = this.currentPaper.tasks[this.currentTaskIndex];
    if (!task) {
      // 所有任务完成
      this.completePaper();
      return;
    }

    this.setState(PaperState.TASK_ACTIVE);

    // 发送任务开始事件
    this.eventBus.emit('paper:task:start', {
      task: {
        id: task.id,
        type: task.type,
        tool: (task as MeasurementTask).tool
      }
    });

    console.log('[PaperManager] 开始任务:', task.id, task.type);
  }

  /**
   * 处理营造尺测量
   */
  private handleRulerMeasurement(data: any): void {
    if (this.state !== PaperState.TASK_ACTIVE || !this.currentPaper) return;

    const task = this.currentPaper.tasks[this.currentTaskIndex] as MeasurementTask;
    if (task.type !== 'measurement' || task.tool !== 'ruler') return;

    const measurement = data.result as {
      yingzaoDistance: YingzaoValue;
    };

    // 验证测量值
    const isCorrect = this.validateRulerMeasurement(
      measurement.yingzaoDistance,
      task.correctValue,
      task.tolerance
    );

    if (isCorrect) {
      console.log('[PaperManager] 测量任务完成:', task.id);
      this.completeTask(task.id, measurement);
    } else {
      console.log('[PaperManager] 测量值不正确:', measurement.yingzaoDistance);
      // 可以在这里添加错误提示
    }
  }

  /**
   * 验证营造尺测量
   */
  private validateRulerMeasurement(
    actual: YingzaoValue,
    expected: YingzaoValue,
    tolerance: { fen: number }
  ): boolean {
    const diff = Math.abs(actual.totalFen - expected.totalFen);
    return diff <= tolerance.fen;
  }

  /**
   * 处理罗盘测量
   */
  private handleCompassMeasurement(data: any): void {
    if (this.state !== PaperState.TASK_ACTIVE || !this.currentPaper) return;

    const task = this.currentPaper.tasks[this.currentTaskIndex] as MeasurementTask;
    if (task.type !== 'measurement' || task.tool !== 'compass') return;

    // TODO: 实现罗盘测量验证
    console.log('[PaperManager] 罗盘测量:', data);
  }

  /**
   * 处理拍照
   */
  private handlePhotoTaken(data: any): void {
    if (this.state !== PaperState.TASK_ACTIVE || !this.currentPaper) return;

    const task = this.currentPaper.tasks[this.currentTaskIndex] as PhotoTask;
    if (task.type !== 'photo') return;

    // TODO: 实现拍照验证
    // 需要检查取景框是否在正确的选项上
    console.log('[PaperManager] 拍照:', data);
  }

  /**
   * 完成任务
   */
  private completeTask(taskId: string, result: unknown): void {
    this.setState(PaperState.TASK_COMPLETED);

    // 记录完成状态
    this.taskCompletions.set(taskId, {
      taskId,
      completed: true,
      result
    });

    // 发送任务完成事件
    this.eventBus.emit('paper:task:complete', { taskId, result });

    // 更新UI
    this.updateTaskUI();

    // 继续下一个任务
    setTimeout(() => {
      this.currentTaskIndex++;
      this.startCurrentTask();
    }, 1000);
  }

  /**
   * 更新任务UI
   */
  private updateTaskUI(): void {
    if (!this.currentPaper) return;

    // 更新PaperPanel中的进度
    const completedTasks = this.currentPaper.tasks.filter(
      task => this.taskCompletions.get(task.id)?.completed
    ).length;

    this.paperPanel?.updatePaperState(this.currentPaper.id, {
      completed: completedTasks === this.currentPaper.tasks.length,
      progress: completedTasks / this.currentPaper.tasks.length,
      completedTasks,
      totalTasks: this.currentPaper.tasks.length
    });
  }

  /**
   * 完成文献
   */
  private completePaper(): void {
    this.setState(PaperState.PAPER_COMPLETED);

    if (!this.currentPaper) return;

    console.log('[PaperManager] 文献完成:', this.currentPaper.title);

    // 更新为完成状态
    this.paperPanel?.updatePaperState(this.currentPaper.id, {
      completed: true,
      progress: 1,
      completedTasks: this.currentPaper.tasks.length,
      totalTasks: this.currentPaper.tasks.length
    });

    // 文献变彩色
    this.paperOverlay?.setCompleted();

    // 发送完成事件
    this.eventBus.emit('paper:complete', { paperId: this.currentPaper.id });

    // 延迟后关闭
    setTimeout(() => {
      this.closePaper();
    }, 2000);
  }

  /**
   * 关闭文献
   */
  private closePaper(): void {
    this.paperOverlay?.hide();
    
    this.currentPaper = null;
    this.currentChapterId = '';
    this.currentTaskIndex = 0;
    
    this.setState(PaperState.IDLE);
    
    this.eventBus.emit('paper:close');
  }

  /**
   * 设置状态
   */
  private setState(newState: PaperState): void {
    if (this.state === newState) return;
    
    const oldState = this.state;
    this.state = newState;
    
    console.log(`[PaperManager] 状态转换: ${oldState} -> ${newState}`);
  }

  /**
   * 获取当前状态
   */
  getState(): PaperState {
    return this.state;
  }

  /**
   * 获取当前文献
   */
  getCurrentPaper(): Paper | null {
    return this.currentPaper;
  }

  /**
   * 获取PaperPanel
   */
  getPaperPanel(): PaperPanel | null {
    return this.paperPanel;
  }

/**
   * 检查标记点吸附
   */
  checkMarkerSnap(screenX: number, screenY: number): boolean {
    if (!this.paperOverlay?.isShowing()) return false;
    
    const snap = this.paperOverlay.checkSnapPosition(screenX, screenY);
    if (snap) {
      this.eventBus.emit('paper:marker:snap', snap);
      return true;
    }
    return false;
  }

  /**
   * 获取当前营造尺任务的吸附点和正确答案
   * @returns 如果当前任务是营造尺测量任务，返回数据；否则返回 null
   */
  getRulerTaskData(): { snapPoints: SnapPoint[]; correctValue: YingzaoValue } | null {
    if (this.state !== PaperState.TASK_ACTIVE || !this.currentPaper) return null;

    const task = this.currentPaper.tasks[this.currentTaskIndex] as MeasurementTask;
    if (task.type !== 'measurement' || task.tool !== 'ruler') return null;

    // 构建吸附点
    const snapPoints: SnapPoint[] = [
      {
        taskId: task.id,
        markerId: 'A',
        position: task.pointA
      },
      {
        taskId: task.id,
        markerId: 'B',
        position: task.pointB
      }
    ];

    return {
      snapPoints,
      correctValue: task.correctValue
    };
  }

  /**
   * 销毁
   */
  destroy(): void {
    // 取消事件订阅
    if (this.handlers.measureComplete) {
      this.eventBus.off('measure:complete', this.handlers.measureComplete);
    }
    if (this.handlers.measureCompass) {
      this.eventBus.off('measure:compass', this.handlers.measureCompass);
    }
    if (this.handlers.measurePhoto) {
      this.eventBus.off('measure:photo', this.handlers.measurePhoto);
    }

    // 销毁组件
    this.paperPanel?.destroy();
    this.paperOverlay?.destroy();

    console.log('[PaperManager] 已销毁');
  }
}
