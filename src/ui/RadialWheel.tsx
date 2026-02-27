/**
 * 工具轮盘组件
 * 对应设计文档决策 10
 * 
 * 120°扇形工具选择轮盘，包含三个工具：营造尺、相机、罗盘
 */
import React, { useMemo } from 'react';
import { WHEEL_CONFIG, ToolType } from '@/tools/types';

/**
 * 轮盘工具项配置
 */
interface WheelToolItem {
  type: ToolType;
  label: string;
  icon: string;
  /** 扇形中心角度（度） */
  centerAngle: number;
  /** 扇形起始角度（度） */
  startAngle: number;
  /** 扇形结束角度（度） */
  endAngle: number;
}

/** 轮盘组件 Props */
interface RadialWheelProps {
  /** 是否显示轮盘 */
  visible: boolean;
  /** 当前选中的工具索引 */
  selectedIndex: number;
  /** 选中工具回调 */
  onSelect: (index: number) => void;
  /** 拳头方向角度（度），用于自动选择 */
  fistDirection: number;
}

// 工具项配置 - 三个120°扇形均匀分布
const TOOL_ITEMS: WheelToolItem[] = [
  {
    type: ToolType.CHISEL_RULER,
    label: '营造尺',
    icon: '📏',
    centerAngle: 0,      // 12点钟方向
    startAngle: -60,
    endAngle: 60,
  },
  {
    type: ToolType.CAMERA,
    label: '相机',
    icon: '📷',
    centerAngle: 120,   // 4点钟方向
    startAngle: 60,
    endAngle: 180,
  },
  {
    type: ToolType.COMPASS,
    label: '罗盘',
    icon: '🧭',
    centerAngle: 240,   // 8点钟方向
    startAngle: 180,
    endAngle: 300,
  },
];

/**
 * 将角度转换为弧度
 */
function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * 创建扇形 SVG 路径
 */
function createSectorPath(
  centerX: number,
  centerY: number,
  radius: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const startAngle = degToRad(startAngleDeg - 90); // SVG坐标系调整
  const endAngle = degToRad(endAngleDeg - 90);
  
  const x1 = centerX + radius * Math.cos(startAngle);
  const y1 = centerY + radius * Math.sin(startAngle);
  const x2 = centerX + radius * Math.cos(endAngle);
  const y2 = centerY + radius * Math.sin(endAngle);
  
  // 大弧标志（角度>180°时为1）
  const largeArcFlag = endAngleDeg - startAngleDeg > 180 ? 1 : 0;
  
  return `M ${centerX} ${centerY} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
}

/**
 * 工具轮盘组件
 */
export const RadialWheel: React.FC<RadialWheelProps> = ({
  visible,
  selectedIndex,
  onSelect,
  fistDirection,
}) => {
  // 轮盘半径
  const radius = 120;
  const center = 140; // SVG viewBox 中心点
  
  // 根据 fistDirection 计算选中的工具索引
  const autoSelectedIndex = useMemo(() => {
    if (!visible) return selectedIndex;
    
    // 将拳头方向标准化到 0-360 范围
    const normalizedDirection = ((fistDirection % 360) + 360) % 360;
    
    // 遍历工具项，找到拳头方向所在的扇形
    for (let i = 0; i < TOOL_ITEMS.length; i++) {
      const item = TOOL_ITEMS[i];
      let start = item.startAngle;
      let end = item.endAngle;
      
      // 处理跨越0°的情况（如 300° 到 60°）
      if (start < 0) {
        start += 360;
        end += 360;
        const adjustedDirection = normalizedDirection < 60 ? normalizedDirection + 360 : normalizedDirection;
        if (adjustedDirection >= start && adjustedDirection < end) {
          return i;
        }
      } else if (normalizedDirection >= start && normalizedDirection < end) {
        return i;
      }
    }
    
    return selectedIndex;
  }, [fistDirection, visible, selectedIndex]);
  
  // 计算扇形路径
  const sectorPaths = useMemo(() => {
    return TOOL_ITEMS.map((item) => ({
      path: createSectorPath(center, center, radius, item.startAngle, item.endAngle),
      item,
    }));
  }, []);
  
  // 动画样式
  const animationStyle: React.CSSProperties = useMemo(() => {
    if (visible) {
      return {
        opacity: 1,
        transform: 'scale(1)',
        transition: `transform ${WHEEL_CONFIG.EXPAND_DURATION}ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity ${WHEEL_CONFIG.EXPAND_DURATION}ms ease-out`,
      };
    }
    return {
      opacity: 0,
      transform: 'scale(0.5)',
      transition: `transform ${WHEEL_CONFIG.COLLAPSE_DURATION}ms ease-in, opacity ${WHEEL_CONFIG.COLLAPSE_DURATION}ms ease-in`,
    };
  }, [visible]);
  
  // 扇形点击处理
  const handleSectorClick = (index: number) => {
    onSelect(index);
  };
  
  // 渲染单个扇形
  const renderSector = (index: number) => {
    const { path, item } = sectorPaths[index];
    const isSelected = index === autoSelectedIndex;
    
    // 扇形样式
    const sectorStyle: React.CSSProperties = {
      fill: isSelected ? WHEEL_CONFIG.SELECTED_COLOR : WHEEL_CONFIG.BACKGROUND_COLOR,
      stroke: WHEEL_CONFIG.BORDER_GLOW_COLOR,
      strokeWidth: isSelected ? 3 : 2,
      cursor: 'pointer',
      transform: isSelected ? `scale(${WHEEL_CONFIG.SELECTED_SCALE})` : 'scale(1)',
      transformOrigin: `${center}px ${center}px`,
      transition: 'transform 0.3s ease, fill 0.2s ease',
      filter: isSelected ? `drop-shadow(0 0 10px ${WHEEL_CONFIG.BORDER_GLOW_COLOR})` : 'none',
    };
    
    // 计算标签位置（扇形中心）
    const labelAngle = degToRad(item.centerAngle - 90);
    const labelRadius = radius * 0.6;
    const labelX = center + labelRadius * Math.cos(labelAngle);
    const labelY = center + labelRadius * Math.sin(labelAngle);
    
    return (
      <g key={item.type}>
        {/* 扇形 */}
        <path
          d={path}
          style={sectorStyle}
          onClick={() => handleSectorClick(index)}
        />
        {/* 图标 */}
        <text
          x={labelX}
          y={labelY - 10}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{
            fontSize: 24,
            pointerEvents: 'none',
            fill: '#fff',
          }}
        >
          {item.icon}
        </text>
        {/* 标签 */}
        <text
          x={labelX}
          y={labelY + 15}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{
            fontSize: 14,
            fontWeight: 600,
            pointerEvents: 'none',
            fill: '#fff',
            textShadow: '0 1px 3px rgba(0,0,0,0.8)',
          }}
        >
          {item.label}
        </text>
      </g>
    );
  };
  
  return (
    <div
      style={{
        position: 'fixed',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        pointerEvents: visible ? 'auto' : 'none',
        zIndex: 1000,
        ...animationStyle,
      }}
    >
      <svg
        width={radius * 2}
        height={radius * 2}
        viewBox={`0 0 ${radius * 2} ${radius * 2}`}
        style={{
          overflow: 'visible',
        }}
      >
        {/* 外圈光晕效果 */}
        <circle
          cx={center}
          cy={center}
          r={radius + 5}
          fill="none"
          stroke={WHEEL_CONFIG.BORDER_GLOW_COLOR}
          strokeWidth={1}
          opacity={0.3}
          style={{
            filter: 'blur(4px)',
          }}
        />
        {/* 中心点 */}
        <circle
          cx={center}
          cy={center}
          r={8}
          fill={WHEEL_CONFIG.BORDER_GLOW_COLOR}
          style={{
            filter: 'drop-shadow(0 0 5px #00CEC9)',
          }}
        />
        {/* 渲染所有扇形 */}
        {sectorPaths.map((_, index) => renderSector(index))}
      </svg>
    </div>
  );
};

export default RadialWheel;
