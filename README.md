# Fathom

中国古代建筑测绘游戏 —— 基于手势识别的 3D 交互系统。

通过摄像头追踪手部动作，在 Three.js 渲染的 3D 场景中用捏合、握拳等自然手势操作测量工具，完成古代建筑的测绘体验。

## 功能特性

- **实时手部追踪**：基于 MediaPipe Hands，支持双手同时识别与渲染
- **自然手势交互**：捏合（Pinch）、握拳（Fist）、召唤（Summon）等手势检测
- **3D 测量工具**：凿尺（ChiselRuler）、相机（Camera）、罗盘（Compass）
- **手部辉光反馈**：不同手势状态对应不同辉光颜色（青色 / 橙色 / 绿色 / 金色）

## 技术栈

- Vite + React 18 + TypeScript
- Three.js（3D 渲染）
- MediaPipe Hands / tasks-vision（手势识别）
- Vitest（单元测试）

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器（需要摄像头权限）
npm run dev

# 运行测试
npm run test

# 生产构建
npm run build
```

> 手势识别需要摄像头权限，请在浏览器中允许访问摄像头。

## 项目结构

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

## 经济与等级系统（规划中）

围绕测绘玩法设计的成长体系：

- **铜钱（经济）**：完成测量、拍照、定向等测绘动作可获得铜钱奖励，铜钱用于解锁与升级测量工具
- **经验值**：每次测绘动作积累经验，经验达标后自动升级
- **等级头衔**：学徒 → 匠人 → 工匠 → 大匠 → 宗师，等级提升将逐步解锁更高级的测量能力

## 开发规范

详见 [AGENTS.md](./AGENTS.md)，包含代码风格、命名约定、测试与性能指南。

## 协议

本项目基于 [MIT License](./LICENSE) 开源。
