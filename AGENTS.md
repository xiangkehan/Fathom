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

src/
├── core/           # Shared infrastructure
├── components/     # UI components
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
