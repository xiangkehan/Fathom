/**
 * 工具轮盘组件
 * 
 * 使用 DOM + CSS 渲染工具轮盘
 * 显示在 z-index: 5 层
 */

import { Tool, ToolWheelConfig, ToolType } from './types.js';
import { DEFAULT_WHEEL_CONFIG } from './config.js';
import { Z_LAYER_TOOL_WHEEL } from '../src/config/index.js';

/**
 * 轮盘依赖
 */
interface ToolWheelDeps {
  container: HTMLElement;
  tools: Tool[];
  onSelect?: (index: number, tool: ToolType) => void;
}

/**
 * 工具轮盘类
 */
export class ToolWheel {
  private container: HTMLElement;
  private tools: Tool[];
  private config: ToolWheelConfig;
  private onSelect?: (index: number, tool: ToolType) => void;

  // DOM 元素
  private wheelElement: HTMLElement | null = null;
  private sectorElements: HTMLElement[] = [];
  private centerElement: HTMLElement | null = null;

  // 状态
  private visible: boolean = false;
  private selectedIndex: number = 0;
  private position: { x: number; y: number } = { x: 0, y: 0 };

  /**
   * 构造函数
   */
  constructor(deps: ToolWheelDeps) {
    this.container = deps.container;
    this.tools = deps.tools;
    this.config = DEFAULT_WHEEL_CONFIG;
    this.onSelect = deps.onSelect;

    console.log('[ToolWheel] 初始化完成');
  }

  /**
   * 创建轮盘 DOM
   */
  private createWheel(): void {
    if (this.wheelElement) return;

    // 创建轮盘容器
    this.wheelElement = document.createElement('div');
    this.wheelElement.className = 'tool-wheel';
    this.wheelElement.style.cssText = `
      position: absolute;
      width: ${this.config.radius * 2}px;
      height: ${this.config.radius * 2}px;
      border-radius: 50%;
      background: ${this.config.backgroundColor};
      backdrop-filter: blur(10px);
      display: none;
      pointer-events: none;
      z-index: ${Z_LAYER_TOOL_WHEEL};
    `;

    // 创建中心圆（装饰）
    this.centerElement = document.createElement('div');
    this.centerElement.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      width: ${this.config.innerRadius * 2}px;
      height: ${this.config.innerRadius * 2}px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.1);
      transform: translate(-50%, -50%);
      border: 2px solid rgba(255, 255, 255, 0.3);
    `;
    this.wheelElement.appendChild(this.centerElement);

    // 创建工具扇区
    this.sectorElements = [];
    const anglePerTool = 360 / this.tools.length;

    this.tools.forEach((tool, index) => {
      const sector = this.createSector(tool, index, anglePerTool);
      this.wheelElement!.appendChild(sector);
      this.sectorElements.push(sector);
    });

    // 添加到容器
    this.container.appendChild(this.wheelElement);
  }

  /**
   * 创建单个扇区
   */
  private createSector(tool: Tool, index: number, anglePerTool: number): HTMLElement {
    const sector = document.createElement('div');
    sector.className = 'tool-wheel-sector';
    sector.dataset.index = String(index);
    sector.dataset.tool = tool.type;

    // 计算扇区角度
    const startAngle = index * anglePerTool;

    // 扇区样式（添加过渡效果用于高亮动画）
    sector.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      width: ${this.config.radius}px;
      height: ${this.config.radius}px;
      transform-origin: 0 0;
      transform: rotate(${startAngle}deg) translateZ(0px);
      clip-path: polygon(0 0, 100% 0, 100% 100%);
      background: transparent;
      cursor: pointer;
      transition: transform 0.2s ease, filter 0.2s ease;
    `;

    // 扇区内容（图标和文字）
    const content = document.createElement('div');
    content.className = 'sector-content';
    content.style.cssText = `
      position: absolute;
      top: 30%;
      left: 60%;
      transform: translate(-50%, -50%) rotate(${anglePerTool / 2}deg);
      text-align: center;
      color: ${this.config.textColor};
      pointer-events: none;
      transition: filter 0.2s ease;
    `;

    const icon = document.createElement('div');
    icon.textContent = tool.config.icon;
    icon.style.cssText = `
      font-size: 24px;
      margin-bottom: 4px;
    `;

    const label = document.createElement('div');
    label.textContent = tool.config.name;
    label.style.cssText = `
      font-size: 12px;
      white-space: nowrap;
    `;

    content.appendChild(icon);
    content.appendChild(label);
    sector.appendChild(content);

    return sector;
  }

  /**
   * 显示轮盘
   */
  show(x: number, y: number): void {
    if (!this.wheelElement) {
      this.createWheel();
    }

    this.position = { x, y };
    this.visible = true;

    // 设置位置（轮盘中心对准指定位置）
    if (this.wheelElement) {
      this.wheelElement.style.display = 'block';
      this.wheelElement.style.left = `${x - this.config.radius}px`;
      this.wheelElement.style.top = `${y - this.config.radius}px`;

      // 添加动画效果
      this.wheelElement.style.transform = 'scale(0.8)';
      this.wheelElement.style.opacity = '0';

      requestAnimationFrame(() => {
        if (this.wheelElement) {
          this.wheelElement.style.transition = 'transform 0.2s ease, opacity 0.2s ease';
          this.wheelElement.style.transform = 'scale(1)';
          this.wheelElement.style.opacity = '1';
        }
      });
    }

    // 默认选中第一个
    this.setSelectedIndex(0);

    console.log(`[ToolWheel] 显示 at (${x}, ${y})`);
  }

  /**
   * 隐藏轮盘
   */
  hide(): void {
    this.visible = false;

    if (this.wheelElement) {
      // 淡出动画
      this.wheelElement.style.transform = 'scale(0.8)';
      this.wheelElement.style.opacity = '0';

      setTimeout(() => {
        if (this.wheelElement) {
          this.wheelElement.style.display = 'none';
        }
      }, 200);
    }

    console.log('[ToolWheel] 隐藏');
  }

  /**
   * 水平镜像坐标（用于相机180度旋转）
   * 
   * 因为相机旋转了180度，画面是左右镜像的
   * 只需要水平翻转，不需要垂直翻转
   */
  private mirrorCoordinates(x: number, y: number): { x: number; y: number } {
    const screenWidth = window.innerWidth;
    const centerX = screenWidth / 2;
    
    // 只进行水平镜像（左右翻转）
    const mirroredX = centerX - (x - centerX);
    
    // Y坐标保持不变
    return { x: mirroredX, y: y };
  }

  /**
   * 更新选择（根据手部位置）
   * 
   * 注意：因为相机旋转180度，手部坐标需要先镜像
   */
  updateSelection(handX: number, handY: number): void {
    if (!this.visible) return;

    // 镜像手部坐标（相机180度旋转）
    const mirroredHand = this.mirrorCoordinates(handX, handY);

    // 计算手部相对于轮盘中心的角度
    const dx = mirroredHand.x - this.position.x;
    const dy = mirroredHand.y - this.position.y;
    let angle = Math.atan2(dy, dx) * (180 / Math.PI);

    // 将角度转换为 0-360
    angle = (angle + 360) % 360;

    // 计算应该选中的工具索引
    const anglePerTool = 360 / this.tools.length;
    let selectedIndex = Math.floor(angle / anglePerTool);

    // 确保索引在有效范围内
    selectedIndex = Math.max(0, Math.min(selectedIndex, this.tools.length - 1));

    if (selectedIndex !== this.selectedIndex) {
      this.setSelectedIndex(selectedIndex);
    }
  }

  /**
   * 设置选中的工具索引
   * 
   * 高亮效果：选中扇区升高 + 变亮（不再使用半透明层）
   */
  private setSelectedIndex(index: number): void {
    // 恢复旧的选中扇区样式
    if (this.sectorElements[this.selectedIndex]) {
      const oldSector = this.sectorElements[this.selectedIndex];
      const anglePerTool = 360 / this.tools.length;
      const startAngle = this.selectedIndex * anglePerTool;
      
      // 恢复原始位置和亮度
      oldSector.style.transform = `rotate(${startAngle}deg) translateZ(0px)`;
      oldSector.style.filter = 'brightness(1)';
      oldSector.style.zIndex = '1';
      
      // 恢复内容亮度
      const oldContent = oldSector.querySelector('.sector-content') as HTMLElement;
      if (oldContent) {
        oldContent.style.filter = 'brightness(1)';
      }
    }

    this.selectedIndex = index;

    // 应用新的选中扇区样式
    if (this.sectorElements[this.selectedIndex]) {
      const newSector = this.sectorElements[this.selectedIndex];
      const anglePerTool = 360 / this.tools.length;
      const startAngle = this.selectedIndex * anglePerTool;
      
      // 升高 + 变亮
      newSector.style.transform = `rotate(${startAngle}deg) translateZ(20px) scale(1.05)`;
      newSector.style.filter = 'brightness(1.4)';
      newSector.style.zIndex = '10';
      
      // 内容也变亮
      const newContent = newSector.querySelector('.sector-content') as HTMLElement;
      if (newContent) {
        newContent.style.filter = 'brightness(1.2)';
      }
    }

    // 触发选择回调
    if (this.onSelect) {
      const tool = this.tools[this.selectedIndex];
      this.onSelect(this.selectedIndex, tool.type);
    }
  }

  /**
   * 获取当前选中的工具
   */
  getSelectedTool(): Tool | null {
    if (this.selectedIndex >= 0 && this.selectedIndex < this.tools.length) {
      return this.tools[this.selectedIndex];
    }
    return null;
  }

  /**
   * 获取选中的工具索引
   */
  getSelectedIndex(): number {
    return this.selectedIndex;
  }

  /**
   * 是否可见
   */
  isVisible(): boolean {
    return this.visible;
  }

  /**
   * 销毁轮盘
   */
  destroy(): void {
    this.hide();

    if (this.wheelElement && this.wheelElement.parentNode) {
      this.wheelElement.parentNode.removeChild(this.wheelElement);
    }

    this.wheelElement = null;
    this.sectorElements = [];
    this.centerElement = null;

    console.log('[ToolWheel] 已销毁');
  }
}
