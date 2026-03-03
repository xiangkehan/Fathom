# AGENTS.md - Coding Guidelines for Fathom Hand

## Project Overview
3D virtual hand tracking web application using TypeScript, Vite, Three.js, and MediaPipe.

## Build Commands

```bash
# Development server (http://localhost:8080)
npm run dev

# Type check and production build
npm run build

# Preview production build
npm run preview

# Type checking only
npx tsc --noEmit
```

## Testing

**Status: No testing framework configured**

When adding tests, use Vitest (recommended for Vite projects):

```bash
# Install Vitest
npm install -D vitest @vitest/ui

# Run all tests
npx vitest

# Run single test file
npx vitest src/components/VirtualHand3D.test.ts

# Run tests matching pattern
npx vitest --testNamePattern="should render"

# Watch mode
npx vitest --watch
```

## Code Style Guidelines

### TypeScript Configuration
- **Target**: ES2020
- **Module**: ES Modules (`"type": "module"`)
- **Strict mode**: Enabled (`"strict": true`)
- Use explicit return types on public methods

### Naming Conventions
- **Classes**: `PascalCase` (e.g., `HandTracker`, `VirtualHand3D`)
- **Interfaces/Types**: `PascalCase` with descriptive names
- **Functions/Methods**: `camelCase`
- **Constants**: `UPPER_SNAKE_CASE` (e.g., `DEFAULT_CONFIG`, `HAND_CONNECTIONS`)
- **Private members**: Use `private` keyword with `camelCase`
- **Files**: `PascalCase` for classes/modules, `camelCase` for utilities

### Import Style
```typescript
// 1. Third-party imports first
import { FilesetResolver } from '@mediapipe/tasks-vision';
import * as THREE from 'three';

// 2. Type imports with explicit 'type' keyword
import type { Emitter } from 'mitt';
import type { HandLandmarkerResult } from '@mediapipe/tasks-vision';

// 3. Local imports with .js extension (ESM requirement)
import { HandTracker } from './tracker.js';
import type { Events } from '../core/EventBus.js';
import { DEFAULT_CONFIG } from './config.js';
```

### TypeScript Patterns
- Use definite assignment assertion (`!`) for properties initialized in methods:
  ```typescript
  private scene!: THREE.Scene;
  private renderer!: THREE.WebGLRenderer;
  ```
- Prefer `interface` for object shapes
- Use `Map<K, V>` for key-value collections
- Generic types: `mitt<Events>`, `Map<number, HandSmoother>`

### Documentation
- **Language**: All comments and documentation in Chinese (中文)
- Use JSDoc for classes explaining responsibility and features
- Console logs with module prefix: `[HandTracker] 模型初始化完成`
- Error messages in Chinese with module prefix: `[App] 必要的 DOM 元素未找到`

### Architecture Patterns
- **Event-driven**: Use mitt EventBus for decoupled communication
- **Component-based**: Clear separation between hand/ (data) and src/components/ (UI)
- **Object pooling**: Reuse Three.js meshes via Map storage
- **Module barrels**: Export via index.ts files

### Error Handling
```typescript
try {
  await this.initializeModel();
} catch (error) {
  console.error('[HandTracker] 初始化失败:', error);
  throw new Error('[HandTracker] 无法加载模型文件');
}
```

### File Organization
```
hand/               # Core hand tracking module
├── index.ts        # Barrel exports
├── tracker.ts      # Main class
├── config.ts       # Config & constants
├── utils.ts        # Helper functions
└── smoothing.ts    # Algorithm implementations

gesture/            # Gesture recognition module
├── index.ts        # Barrel exports
├── detector.ts     # Gesture detector
├── types.ts        # Type definitions
└── config.ts       # Gesture config

src/
├── core/           # Shared infrastructure
│   └── EventBus.ts # Event bus (mitt)
├── components/     # UI components
│   ├── VirtualHand2D.ts      # 2D hand renderer
│   ├── pinch/                # Pinch indicator module
│   │   ├── index.ts          # Module exports
│   │   ├── PinchIndicator.ts # Main controller
│   │   ├── PinchTrail.ts     # Trail effect
│   │   ├── PinchPulse.ts     # Pulse animation
│   │   ├── types.ts          # Type definitions
│   │   └── config.ts         # Configuration
│   └── [other components]
├── config/         # Configuration
│   ├── index.ts    # Config exports
│   └── zIndex.ts   # Z-index layer management
└── main.ts         # App entry
```

## Adding New Features

1. Follow existing module structure
2. Add Chinese comments explaining purpose
3. Export from index.ts barrel file
4. Use EventBus for cross-module communication
5. Maintain strict TypeScript types
6. Test with `npm run build` before committing

## Dependencies

Key dependencies to be aware of:
- `@mediapipe/tasks-vision`: Hand tracking (keep at 0.10.3)
- `three`: 3D rendering (currently 0.160.0)
- `mitt`: Event bus (lightweight)

When adding new dependencies, ensure they support ESM.

## Module Documentation

### Pinch Indicator Module (src/components/pinch/)

**功能**：为捏合手势提供视觉反馈，包含拖尾和脉动效果

**组件架构**：
- **PinchIndicator**: 主控制器，订阅 `gesture:pinch` 事件，协调子组件渲染
- **PinchTrail**: 拖尾效果组件，管理轨迹点的采样和淡出
- **PinchPulse**: 脉动动画组件，提供呼吸效果的缩放值

**数据流**：
```
GestureDetector → EventBus('gesture:pinch') → PinchIndicator
                                                   ↓
                                            PinchTrail + PinchPulse
                                                   ↓
                                            VirtualHand2D.render()
```

**渲染顺序**（z-index 从低到高）：
1. 拖尾轨迹 (z-index: 52)
2. 虚拟手 (z-index: 55)
3. 捏合指示点 (z-index: 52，在虚拟手之下)

**配置参数**：
- 拖尾：最大 8 点，300ms 淡出，50ms 采样间隔
- 脉动：1.5Hz 频率，±15% 幅度
- 指示点：基础半径 12px，最大 20px

**扩展性**：
- 遵循 `PinchEffect` 接口，可轻松添加新效果（如涟漪、粒子）
- 配置驱动，支持细粒度调整
- 独立组件，易于测试和维护
