/**
 * Electron 打包资源复制脚本
 *
 * 将运行时依赖的大文件复制到 public/ 目录，供 Vite 构建时打包进 dist/
 * 注意：这些文件不提交到 git，构建前手动运行此脚本
 */

import { copyFileSync, mkdirSync, existsSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

function ensureDir(dir) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

function copyDir(src, dest) {
  ensureDir(dest);
  const entries = readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      copyFileSync(srcPath, destPath);
    }
  }
}

console.log('[copy-electron-assets] 开始复制资源...');

// 1. 复制 MediaPipe WASM
try {
  const wasmSrc = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
  const wasmDest = join(root, 'public', 'wasm');
  if (existsSync(wasmSrc)) {
    copyDir(wasmSrc, wasmDest);
    console.log('[copy-electron-assets] WASM 复制完成');
  } else {
    console.warn('[copy-electron-assets] 警告: WASM 源目录不存在');
  }
} catch (e) {
  console.error('[copy-electron-assets] WASM 复制失败:', e.message);
}

// 2. 复制手势识别模型
try {
  const modelSrc = join(root, '..', 'models', 'hand_landmarker.task');
  const modelDest = join(root, 'public', 'models', 'hand_landmarker.task');
  ensureDir(dirname(modelDest));
  if (existsSync(modelSrc)) {
    copyFileSync(modelSrc, modelDest);
    console.log('[copy-electron-assets] 模型复制完成');
  } else {
    console.warn('[copy-electron-assets] 警告: 模型文件不存在');
  }
} catch (e) {
  console.error('[copy-electron-assets] 模型复制失败:', e.message);
}

// 3. 复制文献数据
try {
  const dataSrc = join(root, 'data');
  const dataDest = join(root, 'public', 'data');
  if (existsSync(dataSrc)) {
    copyDir(dataSrc, dataDest);
    console.log('[copy-electron-assets] 数据复制完成');
  } else {
    console.warn('[copy-electron-assets] 警告: 数据目录不存在');
  }
} catch (e) {
  console.error('[copy-electron-assets] 数据复制失败:', e.message);
}

console.log('[copy-electron-assets] 全部完成');
