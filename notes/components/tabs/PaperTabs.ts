/**
 * 文献标签页容器组件
 * 
 * 管理多个书签式标签，支持手势交互
 * 按等级分组显示（业余/学徒/大师），分组始终展开
 */

import { TabButton } from './TabButton.js';
import type { TabData } from '../../types.js';
import type { GroupingConfig, LevelConfig } from '../../../paper/types.js';

import type { Emitter } from 'mitt';
import type { Events } from '../../../src/core/EventBus.js';

export interface PaperTabsOptions {
  container: HTMLElement;
  onTabChange?: (tabId: string, isHome: boolean) => void;
  eventBus?: Emitter<Events>;
  grouping?: GroupingConfig;
}

export class PaperTabs {
  private container: HTMLElement;
  private onTabChange?: (tabId: string, isHome: boolean) => void;
  private eventBus?: Emitter<Events>;
  private element: HTMLElement;
  private tabs: Map<string, TabButton> = new Map();
  private currentTabId: string | null = null;
  private homeTabId: string = 'home';

  // 分组配置
  private groupingConfig: GroupingConfig | null = null;
  // 首页标签容器
  private homeContainer: HTMLElement | null = null;
  // 等级分组容器: level -> HTMLElement
  private groupContainers = new Map<number, HTMLElement>();

  // 手势追踪
  private pinchHandMap: Map<number, string> = new Map(); // handIndex -> tabId

  constructor(options: PaperTabsOptions) {
    this.container = options.container;
    this.onTabChange = options.onTabChange;
    this.eventBus = options.eventBus;
    this.groupingConfig = options.grouping ?? null;

    this.element = this.createElement();
    this.container.appendChild(this.element);
  }

  /**
   * 创建容器元素
   * 构建分组结构：首页区 + 各等级分组区
   */
  private createElement(): HTMLElement {
    const tabs = document.createElement('div');
    tabs.className = 'paper-tabs';

    // 创建首页区域
    this.homeContainer = document.createElement('div');
    this.homeContainer.className = 'tab-group home';
    tabs.appendChild(this.homeContainer);

    // 如果有分组配置，创建各等级分组
    if (this.groupingConfig?.byLevel && this.groupingConfig.levels.length > 0) {
      this.groupingConfig.levels.forEach(level => {
        const groupEl = this.createGroup(level);
        tabs.appendChild(groupEl);
      });
    }

    return tabs;
  }

  /**
   * 创建单个等级分组
   */
  private createGroup(level: LevelConfig): HTMLElement {
    const groupEl = document.createElement('div');
    groupEl.className = 'tab-group';

    // 分组标题（徽章式，不可点击）
    const header = this.createGroupHeader(level);
    groupEl.appendChild(header);

    // 分组内容容器
    const contentEl = document.createElement('div');
    contentEl.className = 'tab-group-content';
    groupEl.appendChild(contentEl);

    // 保存内容容器引用
    this.groupContainers.set(level.level, contentEl);

    return groupEl;
  }

  /**
   * 创建分组标题徽章
   * 紧凑样式，纯视觉分隔，不可点击
   */
  private createGroupHeader(level: LevelConfig): HTMLElement {
    const header = document.createElement('div');
    header.className = 'tab-group-header';
    header.style.setProperty('--group-color', level.color);
    header.innerHTML = `
      <span class="group-icon">${level.icon}</span>
      <span class="group-name">${level.name}</span>
    `;
    return header;
  }

  /**
   * 初始化首页标签
   */
  initializeHomeTab(): void {
    if (this.tabs.has(this.homeTabId)) return;

    const homeTab = new TabButton({
      data: {
        id: this.homeTabId,
        label: '首页',
        icon: '🏠',
        progress: 0,
        isHome: true
      },
      onClick: (tabId) => this.selectTab(tabId),
      onHover: (tabId, isHovering) => {
        if (isHovering) {
          this.eventBus?.emit('paper:tab:hover', { tabId });
        } else {
          this.eventBus?.emit('paper:tab:hover:end', { tabId });
        }
      }
    });

    this.tabs.set(this.homeTabId, homeTab);
    if (this.homeContainer) {
      this.homeContainer.appendChild(homeTab.getElement());
    } else {
      this.element.appendChild(homeTab.getElement());
    }

    // 默认选中首页
    this.selectTab(this.homeTabId);
  }

  /**
   * 添加文献标签
   * 根据 requiredLevel 放入对应分组
   */
  addTab(data: TabData): TabButton {
    // 如果已存在，返回现有标签
    if (this.tabs.has(data.id)) {
      return this.tabs.get(data.id)!;
    }

    const tab = new TabButton({
      data,
      onClick: (tabId) => this.selectTab(tabId),
      onHover: (tabId, isHovering) => {
        if (isHovering) {
          this.eventBus?.emit('paper:tab:hover', { tabId });
        } else {
          this.eventBus?.emit('paper:tab:hover:end', { tabId });
        }
      }
    });

    this.tabs.set(data.id, tab);

    // 根据 requiredLevel 放入对应容器
    if (data.requiredLevel && this.groupContainers.has(data.requiredLevel)) {
      this.groupContainers.get(data.requiredLevel)!.appendChild(tab.getElement());
    } else {
      // 兜底：直接放入主容器
      this.element.appendChild(tab.getElement());
    }

    return tab;
  }

  /**
   * 移除文献标签
   */
  removeTab(tabId: string): void {
    const tab = this.tabs.get(tabId);
    if (tab) {
      tab.destroy();
      this.tabs.delete(tabId);

      // 如果删除的是当前选中标签，切换到首页
      if (this.currentTabId === tabId) {
        this.selectTab(this.homeTabId);
      }
    }
  }

  /**
   * 选中标签
   */
  selectTab(tabId: string): void {
    if (this.currentTabId === tabId) return;

    // 取消之前选中的标签
    if (this.currentTabId) {
      const prevTab = this.tabs.get(this.currentTabId);
      prevTab?.setSelected(false);
    }

    // 选中新标签
    const newTab = this.tabs.get(tabId);
    if (newTab) {
      newTab.setSelected(true);
      this.currentTabId = tabId;

      // 触发回调
      const isHome = tabId === this.homeTabId;
      this.onTabChange?.(tabId, isHome);
    }
  }

  /**
   * 获取当前选中标签ID
   */
  getCurrentTabId(): string | null {
    return this.currentTabId;
  }

  /**
   * 设置标签切换回调
   */
  setOnTabChange(callback: (tabId: string, isHome: boolean) => void): void {
    this.onTabChange = callback;
  }

  /**
   * 设置分组配置（动态更新）
   * 用于创建后传入分组结构
   */
  setGrouping(config: GroupingConfig): void {
    // 避免重复设置
    if (this.groupingConfig?.byLevel && this.groupContainers.size > 0) {
      return;
    }

    this.groupingConfig = config;

    // 创建各等级分组
    if (config.byLevel && config.levels.length > 0) {
      config.levels.forEach(level => {
        // 避免重复创建
        if (!this.groupContainers.has(level.level)) {
          const groupEl = this.createGroup(level);
          this.element.appendChild(groupEl);
        }
      });
    }
  }

  /**
   * 获取标签实例
   */
  getTab(tabId: string): TabButton | undefined {
    return this.tabs.get(tabId);
  }

  /**
   * 获取所有标签
   */
  getAllTabs(): TabButton[] {
    return Array.from(this.tabs.values());
  }

  /**
   * 更新标签进度
   */
  updateTabProgress(tabId: string, progress: number): void {
    const tab = this.tabs.get(tabId);
    tab?.updateProgress(progress);
  }

  /**
   * 检查标签是否存在
   */
  hasTab(tabId: string): boolean {
    return this.tabs.has(tabId);
  }

  /**
   * 处理捏合手势开始
   * @returns 是否命中标签
   */
  onPinchStart(handIndex: number, position: { x: number; y: number }): boolean {
    const hitTab = this.detectCollision(position);
    
    if (hitTab) {
      this.pinchHandMap.set(handIndex, hitTab.getId());
      hitTab.getElement().classList.add('pinch-hover');
      this.eventBus?.emit('paper:tab:hover', { tabId: hitTab.getId() });
      return true;
    }

    return false;
  }

  /**
   * 处理捏合手势移动
   */
  onPinchMove(handIndex: number, position: { x: number; y: number }): boolean {
    const currentTabId = this.pinchHandMap.get(handIndex);
    const hitTab = this.detectCollision(position);

    if (hitTab) {
      if (currentTabId !== hitTab.getId()) {
        // 离开之前的标签
        if (currentTabId) {
          const prevTab = this.tabs.get(currentTabId);
          prevTab?.getElement().classList.remove('pinch-hover');
          this.eventBus?.emit('paper:tab:hover:end', { tabId: currentTabId });
        }

        // 进入新标签
        this.pinchHandMap.set(handIndex, hitTab.getId());
        hitTab.getElement().classList.add('pinch-hover');
        this.eventBus?.emit('paper:tab:hover', { tabId: hitTab.getId() });
      }
      return true;
    } else if (currentTabId) {
      // 离开标签区域
      const prevTab = this.tabs.get(currentTabId);
      prevTab?.getElement().classList.remove('pinch-hover');
      this.eventBus?.emit('paper:tab:hover:end', { tabId: currentTabId });
      this.pinchHandMap.delete(handIndex);
    }

    return false;
  }

  /**
   * 处理捏合手势结束
   * @returns 是否实际处理了该手（即手之前在标签页上）
   */
  onPinchEnd(handIndex: number): boolean {
    const tabId = this.pinchHandMap.get(handIndex);

    if (tabId) {
      const tab = this.tabs.get(tabId);
      tab?.getElement().classList.remove('pinch-hover');
      this.eventBus?.emit('paper:tab:hover:end', { tabId });

      // 触发选中
      this.selectTab(tabId);

      this.pinchHandMap.delete(handIndex);
      return true;  // 确实处理了该手
    }
    return false;  // 该手之前不在标签页上，未处理
  }

  /**
   * 检测碰撞
   */
  private detectCollision(position: { x: number; y: number }): TabButton | null {
    for (const tab of this.tabs.values()) {
      const rect = tab.getBoundingRect();
      
      if (
        position.x >= rect.left &&
        position.x <= rect.right &&
        position.y >= rect.top &&
        position.y <= rect.bottom
      ) {
        return tab;
      }
    }

    return null;
  }

  /**
   * 获取标签区域边界（用于手势检测）
   */
  getTabsBoundingRect(): DOMRect {
    return this.element.getBoundingClientRect();
  }

  /**
   * 显示
   */
  show(): void {
    this.element.style.display = 'flex';
  }

  /**
   * 隐藏
   */
  hide(): void {
    this.element.style.display = 'none';
  }

  /**
   * 是否可见
   */
  isVisible(): boolean {
    return this.element.style.display !== 'none';
  }

  /**
   * 获取DOM元素
   */
  getElement(): HTMLElement {
    return this.element;
  }

  /**
   * 销毁
   */
  destroy(): void {
    this.tabs.forEach(tab => tab.destroy());
    this.tabs.clear();
    this.pinchHandMap.clear();
    this.groupContainers.clear();
    this.homeContainer = null;
    this.element.remove();
  }
}

export default PaperTabs;
