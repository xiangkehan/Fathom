/**
 * 手势提示系统配置
 */

import { FeatureType, type HintContent } from './types.js';

/** 动画资源基础路径 */
const ASSETS_BASE = './assets/animations';

/** 各功能的提示内容配置 */
export const HINT_CONTENTS: Record<FeatureType, HintContent> = {
  [FeatureType.INTRO]: {
    mediaSrc: `${ASSETS_BASE}/intro.svg`,
    mediaType: 'svg',
    title: '开始追踪',
    subtitle: '用鼠标点击左上角「停止追踪」按钮可以关闭追踪，再次点击可以打开',
    cornerText: '点击开始追踪',
    supportSink: false,
    maxDisplayMs: 6000,
    minDisplayMs: 1500,
    animationDurationMs: 3000,
  },
  [FeatureType.OPEN_NOTES]: {
    mediaSrc: `${ASSETS_BASE}/open_notes.svg`,
    mediaType: 'svg',
    title: '呼出研究笔记',
    subtitle: '右手伸出食指，向左滑动呼出研究笔记',
    cornerText: '右手伸食指左滑呼出笔记',
    supportSink: true,
    maxDisplayMs: 6000,
    minDisplayMs: 1500,
    animationDurationMs: 3500,
  },
  [FeatureType.CLOSE_NOTES]: {
    mediaSrc: `${ASSETS_BASE}/close_notes.svg`,
    mediaType: 'svg',
    title: '关闭研究笔记',
    subtitle: '左手连续捏合两次，关闭研究笔记',
    cornerText: '左手双击捏合关闭笔记',
    supportSink: true,
    maxDisplayMs: 4000,
    minDisplayMs: 1000,
    animationDurationMs: 2000,
  },
  [FeatureType.SELECT_NOTES]: {
    mediaSrc: `${ASSETS_BASE}/select_notes.svg`,
    mediaType: 'svg',
    title: '选择研究笔记',
    subtitle: '用鼠标或捏合悬停文献卡片/侧边标签，然后点击或捏合确认',
    cornerText: '悬停并选择文献',
    supportSink: true,
    maxDisplayMs: 6000,
    minDisplayMs: 1500,
    animationDurationMs: 3000,
  },
  [FeatureType.MEASUREMENT]: {
    mediaSrc: `${ASSETS_BASE}/measurement.svg`,
    mediaType: 'svg',
    title: '测量题',
    subtitle: '双手捏合移动端点到目标点，再将数值气泡拖动到填空处',
    cornerText: '移动端点并拖动气泡填空',
    supportSink: true,
    maxDisplayMs: 8000,
    minDisplayMs: 2000,
    animationDurationMs: 4000,
  },
  [FeatureType.SKETCH]: {
    mediaSrc: `${ASSETS_BASE}/sketch.svg`,
    mediaType: 'svg',
    title: '素描题',
    subtitle: '捏合后按顺序依次穿过所有关键点',
    cornerText: '按顺序穿过关键点',
    supportSink: true,
    maxDisplayMs: 8000,
    minDisplayMs: 2000,
    animationDurationMs: 4500,
  },
  [FeatureType.CAMERA]: {
    mediaSrc: `${ASSETS_BASE}/camera.svg`,
    mediaType: 'svg',
    title: '摄影题',
    subtitle: '捏合移动取景框，比耶手势表示选择拍照',
    cornerText: '移动取景框，比耶拍照',
    supportSink: true,
    maxDisplayMs: 8000,
    minDisplayMs: 2000,
    animationDurationMs: 4000,
  },
};

/** 功能到事件的数据映射（用于日志） */
export const FEATURE_LABELS: Record<FeatureType, string> = {
  [FeatureType.INTRO]: '整体介绍',
  [FeatureType.OPEN_NOTES]: '呼出研究笔记',
  [FeatureType.CLOSE_NOTES]: '关闭研究笔记',
  [FeatureType.SELECT_NOTES]: '选择研究笔记',
  [FeatureType.MEASUREMENT]: '测量题',
  [FeatureType.SKETCH]: '素描题',
  [FeatureType.CAMERA]: '摄影题',
};
