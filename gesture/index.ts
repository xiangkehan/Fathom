// 手势模块入口 - 统一导出

export { GestureDetector } from './detector.js';
export {
  DEFAULT_GESTURE_CONFIG,
  DEFAULT_PINCH_CONFIG,
  DEFAULT_FIST_CONFIG,
  DEFAULT_FIST_HOLD_CONFIG,
  DEFAULT_INDEX_UP_CONFIG,
  DEFAULT_PEACE_CONFIG,
  GESTURE_LANDMARKS,
  FINGERS_FOR_FIST
} from './config.js';

export type {
  GestureConfig,
  PinchConfig,
  FistConfig,
  FistHoldConfig,
  IndexUpConfig,
  PeaceConfig
} from './config.js';

export type {
  Landmark,
  PinchState,
  FistState,
  FistHoldState,
  IndexUpState,
  PeaceState,
  HandGestureState,
  GestureEventData
} from './types.js';
