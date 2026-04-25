/**
 * Z-Index 层级配置
 * 
 * 统一管理系统中所有 UI 元素的层级关系
 * 层级越高，显示越靠前
 * 
 * 命名规范: Z_LAYER_<分类>_<元素名> = <层级值>
 */

// =====================================================
// 基础层 (0-9)
// =====================================================

/** 场景背景 */
export const Z_LAYER_BASE_SCENE = 0;

// =====================================================
// 内容层 (10-19)
// =====================================================

/** 文献卡片 - 最底层的内容层 */
export const Z_LAYER_CONTENT_PAPER_OVERLAY = 10;

/** 文献面板 (笔记中的标签页) */
export const Z_LAYER_CONTENT_PAPER_PANEL = 20;

/** 目标建筑图像 (测量题、素描题显示的图片) */
export const Z_LAYER_CONTENT_TARGET_IMAGE = 35;

// =====================================================
// 交互工具层 (30-49)
// =====================================================

/** 工具轮盘 */
export const Z_LAYER_TOOL_WHEEL = 30;

/** 拉取把手 */
export const Z_LAYER_TOOL_PULL_HANDLE = 40;

/** 测量工具主体 (营造尺、相机、罗盘) */
export const Z_LAYER_TOOL_MEASUREMENT = 45;

/** 工具加载指示器 (营造尺端点加载条) */
export const Z_LAYER_TOOL_LOADING = 46;

/** 吸附提示点 */
export const Z_LAYER_TOOL_SNAP_INDICATOR = 48;

/** 数值气泡（测量结果）- 位于虚拟手之下，研究笔记之上 */
export const Z_LAYER_TOOL_VALUE_BUBBLE = 52;

// =====================================================
// 虚拟手部层 (50-59)
// =====================================================

/** 研究笔记面板 - 位于工具层，在虚拟手下方 */
export const Z_LAYER_PANEL_NOTE = 40;

/** 捏合指示点（拖尾 + 主指示点）- 位于虚拟手之下 */
export const Z_LAYER_HAND_PINCH_INDICATOR = 52;

/** 3D 虚拟手 - 覆盖在工具层之上 */
export const Z_LAYER_HAND_VIRTUAL = 55;

// =====================================================
// 信息展示层 (60-69)
// =====================================================

/** 视频预览 */
export const Z_LAYER_UI_VIDEO_PREVIEW = 60;

/** 经验条 */
export const Z_LAYER_UI_EXPERIENCE_BAR = 61;

/** 提示文字 (标题、状态、说明) */
export const Z_LAYER_UI_HINTS = 70;

/** 音频播放器 */
export const Z_LAYER_UI_AUDIO = 68;

// =====================================================
// 面板层 (75-85)
// =====================================================

/** 关闭区 */
export const Z_LAYER_PANEL_CLOSE_ZONE = 79;

/** 拍照选项容器 */
export const Z_LAYER_PANEL_PHOTO_OPTIONS = 85;

// =====================================================
// 控制层 (90-100)
// =====================================================

/** 提示气泡（数值提示等） */
export const Z_LAYER_UI_TOOLTIP = 90;

/** 控制按钮 */
export const Z_LAYER_CONTROL_BUTTONS = 100;

// =====================================================
// 特效层 (9999) - 始终在最顶层
// =====================================================

/** 相机闪光效果 */
export const Z_LAYER_EFFECT_FLASH = 9999;

/** 全屏遮罩 */
export const Z_LAYER_EFFECT_OVERLAY = 9999;

/** 经验球动画 */
export const Z_LAYER_EFFECT_EXP_ORB = 9997;

/** 经验数字飘升动画 */
export const Z_LAYER_EFFECT_EXP_NUMBER = 9996;

/**
 * 层级验证函数 - 确保新增层级不会冲突
 */
export function validateZIndex(name: string, value: number): boolean {
  const definedValues = [
    Z_LAYER_BASE_SCENE,
    Z_LAYER_CONTENT_PAPER_OVERLAY,
    Z_LAYER_CONTENT_PAPER_PANEL,
    Z_LAYER_TOOL_WHEEL,
    Z_LAYER_TOOL_PULL_HANDLE,
    Z_LAYER_TOOL_MEASUREMENT,
    Z_LAYER_TOOL_LOADING,
    Z_LAYER_TOOL_SNAP_INDICATOR,
    Z_LAYER_PANEL_NOTE,
    Z_LAYER_HAND_PINCH_INDICATOR,
    Z_LAYER_HAND_VIRTUAL,
    Z_LAYER_UI_VIDEO_PREVIEW,
    Z_LAYER_UI_AUDIO,
    Z_LAYER_UI_HINTS,
    Z_LAYER_PANEL_CLOSE_ZONE,
    Z_LAYER_PANEL_PHOTO_OPTIONS,
    Z_LAYER_UI_TOOLTIP,
    Z_LAYER_CONTROL_BUTTONS,
    Z_LAYER_EFFECT_FLASH,
    Z_LAYER_EFFECT_OVERLAY,
    Z_LAYER_EFFECT_EXP_ORB,
    Z_LAYER_EFFECT_EXP_NUMBER,
  ];
  
  if (definedValues.includes(value)) {
    console.warn(`[Z-Index] ${name} 的层级 ${value} 已被使用`);
    return false;
  }
  return true;
}

/**
 * 获取层级描述
 */
export function getZIndexDescription(): string {
  return `
 Z-Index 层级结构:
 ─────────────────────────────
 基础层 (0-9)
   ${Z_LAYER_BASE_SCENE}          - 场景背景
   
 内容层 (10-19)
   ${Z_LAYER_CONTENT_PAPER_OVERLAY}         - 文献卡片
   ${Z_LAYER_CONTENT_PAPER_PANEL}         - 文献面板
   
 交互工具层 (30-49)
   ${Z_LAYER_TOOL_WHEEL}         - 工具轮盘
   ${Z_LAYER_TOOL_PULL_HANDLE}         - 拉取把手
   ${Z_LAYER_TOOL_MEASUREMENT}         - 测量工具
   ${Z_LAYER_TOOL_SNAP_INDICATOR}         - 吸附提示
   
  虚拟手部层 (50-59)
    ${Z_LAYER_PANEL_NOTE}         - 研究笔记
    ${Z_LAYER_HAND_PINCH_INDICATOR}         - 捏合指示点
    ${Z_LAYER_HAND_VIRTUAL}         - 3D虚拟手
   
 信息展示层 (60-69)
   ${Z_LAYER_UI_VIDEO_PREVIEW}         - 视频预览
   ${Z_LAYER_UI_HINTS}         - 提示文字
   
 面板层 (75-85)
   ${Z_LAYER_PANEL_CLOSE_ZONE}         - 关闭区
   ${Z_LAYER_PANEL_PHOTO_OPTIONS}         - 拍照选项
   
  控制层 (90-100)
    ${Z_LAYER_UI_TOOLTIP}         - 提示气泡
    ${Z_LAYER_CONTROL_BUTTONS}        - 控制按钮
    
  特效层 (9999)
   ${Z_LAYER_EFFECT_FLASH}       - 闪光效果
   ${Z_LAYER_EFFECT_EXP_ORB}     - 经验球动画
   ${Z_LAYER_EFFECT_EXP_NUMBER}  - 经验数字飘升
 ─────────────────────────────
  `;
}
