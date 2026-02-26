/**
 * 工具轮盘UI组件
 * 
 * 根据 AGENTS.md 规范：
 * - 120度扇形布局（相机上，营造尺右下，罗盘左下）
 * - 图标距离6cm
 * - 选中效果：橙色#E67E22，120%放大
 */

import React, { useState, useEffect, useRef } from 'react';

/** 工具类型 */
export type ToolType = 'camera' | 'ruler' | 'compass';

/** 工具配置 */
export interface ToolConfig {
  id: ToolType;
  name: string;
  icon: string; // emoji或图标名
  angle: number; // 角度（度）
}

/** 工具列表 */
const TOOLS: ToolConfig[] = [
  { id: 'camera', name: '相机', icon: '📷', angle: -90 }, // 上
  { id: 'ruler', name: '营造尺', icon: '📏', angle: 30 }, // 右下
  { id: 'compass', name: '罗盘', icon: '🧭', angle: 150 }, // 左下
];

/** 轮盘配置 */
export interface WheelMenuConfig {
  /** 图标距离中心距离（px） */
  radius: number;
  /** 选中颜色 */
  selectedColor: string;
  /** 默认颜色 */
  defaultColor: string;
  /** 动画时长（ms） */
  animationDuration: number;
}

/** 默认配置 */
const DEFAULT_WHEEL_CONFIG: WheelMenuConfig = {
  radius: 120, // 约6cm在普通屏幕上
  selectedColor: '#E67E22',
  defaultColor: 'rgba(255, 255, 255, 0.8)',
  animationDuration: 500,
};

/** 轮盘属性 */
export interface WheelMenuProps {
  /** 是否显示 */
  visible: boolean;
  /** 中心位置X（归一化0-1） */
  centerX: number;
  /** 中心位置Y（归一化0-1） */
  centerY: number;
  /** 当前选中的工具索引 */
  selectedIndex: number;
  /** 工具选择回调 */
  onSelect: (tool: ToolType) => void;
  /** 配置 */
  config?: Partial<WheelMenuConfig>;
}

/** 工具轮盘组件 */
export const WheelMenu: React.FC<WheelMenuProps> = ({
  visible,
  centerX,
  centerY,
  selectedIndex,
  onSelect,
  config: configOverride,
}) => {
  const config = { ...DEFAULT_WHEEL_CONFIG, ...configOverride };
  const [animationProgress, setAnimationProgress] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  // 出现动画
  useEffect(() => {
    if (visible) {
      setAnimationProgress(0);
      const startTime = Date.now();
      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(1, elapsed / config.animationDuration);
        // 使用缓动函数
        const eased = 1 - Math.pow(1 - progress, 3);
        setAnimationProgress(eased);
        if (progress < 1) {
          requestAnimationFrame(animate);
        }
      };
      requestAnimationFrame(animate);
    } else {
      setAnimationProgress(0);
    }
  }, [visible, config.animationDuration]);

  if (!visible && animationProgress === 0) {
    return null;
  }

  // 计算屏幕坐标
  const screenX = centerX * window.innerWidth;
  const screenY = centerY * window.innerHeight;

  return (
    <div
      ref={menuRef}
      className="wheel-menu"
      style={{
        position: 'fixed',
        left: screenX,
        top: screenY,
        transform: 'translate(-50%, -50%)',
        pointerEvents: visible ? 'auto' : 'none',
        opacity: animationProgress,
        zIndex: 100,
      }}
    >
      {/* 中心圆点 */}
      <div
        style={{
          position: 'absolute',
          width: 16,
          height: 16,
          borderRadius: '50%',
          backgroundColor: 'rgba(255, 255, 255, 0.3)',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
        }}
      />

      {/* 工具图标 */}
      {TOOLS.map((tool, index) => {
        const angle = (tool.angle * Math.PI) / 180;
        const isSelected = index === selectedIndex;
        const scale = isSelected ? 1.2 : 1;
        const finalRadius = config.radius * animationProgress;
        const x = Math.cos(angle) * finalRadius;
        const y = Math.sin(angle) * finalRadius;

        return (
          <div
            key={tool.id}
            onClick={() => visible && onSelect(tool.id)}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              transform: `translate(-50%, -50%) scale(${scale})`,
              width: 64,
              height: 64,
              borderRadius: '50%',
              backgroundColor: isSelected
                ? config.selectedColor
                : config.defaultColor,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: visible ? 'pointer' : 'default',
              boxShadow: isSelected
                ? '0 0 20px rgba(230, 126, 34, 0.6)'
                : '0 4px 12px rgba(0, 0, 0, 0.3)',
              transition: 'transform 0.2s ease, background-color 0.2s ease',
              fontSize: 28,
            }}
          >
            <span>{tool.icon}</span>
            <span
              style={{
                fontSize: 12,
                marginTop: 4,
                color: isSelected ? '#fff' : '#333',
              }}
            >
              {tool.name}
            </span>
          </div>
        );
      })}
    </div>
  );
};

/** 根据手指位置计算选中的工具索引 */
export function calculateSelectedTool(
  fingerX: number,
  fingerY: number,
  centerX: number,
  centerY: number
): number {
  // 计算相对角度
  const dx = fingerX - centerX;
  const dy = fingerY - centerY;
  let angle = Math.atan2(dy, dx) * (180 / Math.PI);

  // 转换为0-360
  if (angle < 0) angle += 360;

  // 匹配工具角度
  const toolAngles = [270, 30, 150]; // 对应上、右下、左下
  let closestIndex = 0;
  let minDiff = 360;

  for (let i = 0; i < toolAngles.length; i++) {
    let diff = Math.abs(angle - toolAngles[i]);
    if (diff > 180) diff = 360 - diff;
    if (diff < minDiff) {
      minDiff = diff;
      closestIndex = i;
    }
  }

  return closestIndex;
}

export default WheelMenu;
