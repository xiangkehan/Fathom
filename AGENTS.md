# AGENTS.md - Fathom

## 项目位置

**实际工作目录**: `C:\Project\Fathom\Fathom`

## 快速参考

```bash
cd Fathom
npm run dev      # 启动开发服务器
npm run test     # 运行测试
npm run build    # 构建
```

## 技术栈

- Vite + React + TypeScript
- Three.js (3D 渲染)
- MediaPipe Hands (手势识别)
- Vitest (测试)

## 命令

```bash
# 开发
npm run dev                              # 启动开发服务器
npm run build                            # 生产构建
npm run preview                          # 预览生产构建

# 测试
npm run test                             # 运行所有测试
npm run test -- src/path/to/file.test.ts # 运行单个测试
npm run test -- --watch                  # 监视模式

# 代码检查
npx tsc --noEmit                         # 类型检查
npm run lint                             # ESLint
npm run lint -- --fix                    # 自动修复 ESLint
```

## Code Style

### Naming

- `PascalCase`：类、接口、枚举
- `camelCase`：变量、函数、hooks
- `SCREAMING_SNAKE_CASE`：常量

### TypeScript

- 优先 `interface`，`enum` 用于状态
- 函数显式返回类型
- 禁止 `any`，使用 `unknown`
- 禁止 `@ts-ignore` / `@ts-expect-error`

### Formatting

- 2空格缩进，单引号，必须分号
- 最大行长度 100

## Quality Standards

### Comments (Chinese Required)

```typescript
// 中文注释：解释为什么这样做
// 捏合阈值基于人手自然捏合时的平均距离
const PINCH_THRESHOLD = 0.05;
```

### Prohibited

- 超大函数 (>50 行) - 拆分
- 隐式状态 - 显式状态管理
- 魔法数字 - 命名常量
- 深层嵌套 (>3 层) - 提前返回
- 拼音命名、模糊缩写

### Error Handling

```typescript
try {
  await handLandmarker.detect(video);
} catch (error) {
  console.error('手势检测失败:', error);
  setHandState(HandState.IDLE); // 降级到安全状态
}

// 卫语句
function update(landmarks?: HandLandmark[]) {
  if (!landmarks?.length) return;
}
```

## Three.js Patterns

```typescript
// 释放资源防止内存泄漏
useEffect(() => {
  return () => {
    geometry.dispose();
    material.dispose();
  };
}, []);
```

## Project Structure

```
src/
├── hand/           # 手部追踪与渲染
│   ├── tracking.ts
│   ├── types.ts
│   └── gestures/   # 手势检测
├── tools/          # 测量工具 (ChiselRuler, Camera, Compass)
├── ui/             # React 组件
└── utils/          # 共享工具
```

## Key Constants

```typescript
// 视觉设计
const HAND_MATERIAL_COLOR = 0xf5f5dc;
const GLOW_COLORS = {
  normal: 0x00d4ff,   // 青色
  hover: 0xff9f43,    // 橙色
  pinch: 0x4caf50,    // 绿色
  summon: 0xffd700,   // 金色
};

// 手势检测
const PINCH_THRESHOLD = 0.05;  // 米
const PINCH_RELEASE = 0.08;
const FIST_DURATION = 300;     // 毫秒
const CONFIDENCE_MIN = 0.7;
```

## Testing

```typescript
// 测试文件: *.test.ts 与源文件同目录
import { describe, it, expect } from 'vitest';

describe('detectPinch', () => {
  it('should return true when fingers are close', () => {
    expect(detectPinch(landmarks)).toBe(true);
  });
});
```

## Performance Guidelines

- 使用 `useRef` 存储 Three.js 对象避免重渲染
- unmount 时释放 geometry/material
- 高频更新节流（手势检测）
- 使用 `requestAnimationFrame` 渲染循环

## Self-Check Before Submitting

- [ ] 是否有更简单的实现方式？
- [ ] 是否存在隐式耦合？
- [ ] 是否易于测试？
- [ ] 新团队成员能否理解？
- [ ] 圈复杂度 < 10
- [ ] 核心逻辑覆盖率 > 80%
