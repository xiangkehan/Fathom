/**
 * Paper Reload Vite 插件
 * 监听 data/paper-main.json 和 data/papers/paper-*.json 文件变更
 * 通过 HMR WebSocket 通知浏览器热更新
 * 仅在 dev 模式下生效
 */

import type { Plugin } from 'vite';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PAPERS_DIR = path.resolve(process.cwd(), 'data/papers');
const PAPER_MAIN_PATH = path.resolve(process.cwd(), 'data/paper-main.json');

/**
 * 创建文献热更新插件
 */
export function createPaperReloadPlugin(): Plugin {
  let watcher: fs.FSWatcher | null = null;

  return {
    name: 'paper-reload',
    apply: 'serve', // 仅在 dev 模式下生效，preview 模式不启用

    configureServer(server) {
      // 检查主配置是否存在
      if (!fs.existsSync(PAPER_MAIN_PATH)) {
        console.warn('[Paper Reload] 未找到 paper-main.json，跳过监听');
        return;
      }

      let timeout: NodeJS.Timeout;

      // 监听 data 目录（包含 paper-main.json 和 papers/ 子目录）
      watcher = fs.watch(DATA_DIR, { recursive: true }, (eventType, filename) => {
        if (!filename) return;
        
        // 只监听 paper-main.json 和 paper-*.json
        const isPaperFile = filename === 'paper-main.json' || 
                           (filename.startsWith('papers/paper-') && filename.endsWith('.json'));
        
        if (!isPaperFile || eventType !== 'change') return;

        clearTimeout(timeout);
        timeout = setTimeout(() => {
          // 通过 Vite HMR WebSocket 发送自定义事件
          server.ws.send({
            type: 'custom',
            event: 'paper:data-changed',
            data: { changedFile: filename, timestamp: Date.now() }
          });
          console.log(`[Paper Reload] ${filename} 已变更，通知客户端热更新`);
        }, 300);
      });

      console.log('[Paper Reload] 已启动监听: data/paper-main.json 和 data/papers/paper-*.json');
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
