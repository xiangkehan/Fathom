/**
 * Paper Reload Vite 插件
 * 监听 data/papers.json 文件变更，通过 HMR WebSocket 通知浏览器热更新
 * 仅在 dev 模式下生效
 */

import type { Plugin } from 'vite';
import fs from 'fs';
import path from 'path';

const PAPER_JSON_PATH = path.resolve(process.cwd(), 'data/papers.json');

/**
 * 创建文献热更新插件
 */
export function createPaperReloadPlugin(): Plugin {
  let watcher: fs.FSWatcher | null = null;

  return {
    name: 'paper-reload',
    apply: 'serve', // 仅在 dev 模式下生效，preview 模式不启用

    configureServer(server) {
      // 检查文件是否存在
      if (!fs.existsSync(PAPER_JSON_PATH)) {
        console.warn('[Paper Reload] 未找到 papers.json，跳过监听');
        return;
      }

      let timeout: NodeJS.Timeout;

      // 监听文件变更（防抖 300ms）
      watcher = fs.watch(PAPER_JSON_PATH, (eventType) => {
        if (eventType !== 'change') return;

        clearTimeout(timeout);
        timeout = setTimeout(() => {
          // 通过 Vite HMR WebSocket 发送自定义事件
          server.ws.send({
            type: 'custom',
            event: 'paper:data-changed',
            data: { timestamp: Date.now() }
          });
          console.log('[Paper Reload] papers.json 已变更，通知客户端热更新');
        }, 300);
      });

      console.log('[Paper Reload] 已启动监听: data/papers.json');
    },

    closeBundle() {
      // 清理监听器
      if (watcher) {
        watcher.close();
        watcher = null;
        console.log('[Paper Reload] 已停止监听');
      }
    }
  };
}
