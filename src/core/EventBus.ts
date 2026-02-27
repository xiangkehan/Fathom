import mitt from 'mitt';

// 定义事件类型
type HandLandmarks = {
  x: number;
  y: number;
  z: number;
}[][];

type HandData = {
  landmarks: HandLandmarks;
  handedness: string[];
};

type Events = {
  'hand:landmarks': HandData;
  'hand:start': void;
  'hand:stop': void;
  'camera:toggle': boolean;
};

// 创建并导出事件总线实例
export const eventBus = mitt<Events>();

// 重新导出类型
export type { HandLandmarks, HandData, Events };