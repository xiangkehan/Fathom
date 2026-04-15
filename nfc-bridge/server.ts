/**
 * NFC Bridge WebSocket 服务器
 * 处理浏览器客户端和手机客户端连接，消息转发
 */

import { WebSocketServer, type WebSocket } from 'ws';
import type { Server as HttpServer } from 'http';
import fs from 'fs/promises';
import path from 'path';
import type { NfcBridgeOptions, WsMessage, PaperItem } from './types.js';

export class NfcBridgeServer {
  private wss: WebSocketServer;
  private wsClients = new Set<WebSocket>();
  private options: Required<NfcBridgeOptions>;

  constructor(options: NfcBridgeOptions) {
    this.options = {
      relayUrl: options.relayUrl ?? 'http://150.158.174.16:5178',
      wsPort: options.wsPort ?? 5175,
      udpPort: options.udpPort ?? 5176,
      dataDir: options.dataDir ?? process.cwd(),
    };

    this.wss = new WebSocketServer({ noServer: true });
    this.setupWss();
  }

  /**
   * 挂载到 HTTP 服务器
   */
  attach(httpServer: HttpServer, pathName: string): void {
    httpServer.on('upgrade', (request, socket, head) => {
      if (request.url === pathName) {
        this.wss.handleUpgrade(request, socket, head, (ws) => {
          this.wss.emit('connection', ws, request);
        });
      }
    });
  }

  /**
   * 向所有浏览器客户端广播消息
   */
  broadcastToBrowsers(message: WsMessage, exclude?: WebSocket): void {
    const text = JSON.stringify(message);
    this.wsClients.forEach((client) => {
      if (client !== exclude && client.readyState === 1) {
        client.send(text);
      }
    });
  }

  /**
   * 向指定客户端发送消息
   */
  send(ws: WebSocket, message: WsMessage): void {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * 获取 WebSocket 客户端集合（供 UDP 发现服务使用）
   */
  getClients(): Set<WebSocket> {
    return this.wsClients;
  }

  /**
   * 获取底层 WebSocketServer（供外部监听 connection 事件）
   */
  getWss(): WebSocketServer {
    return this.wss;
  }

  private setupWss(): void {
    this.wss.on('connection', (ws, request) => {
      console.log('[NFC WS] 客户端已连接', request?.url ?? '');
      this.wsClients.add(ws);

      ws.on('message', async (data) => {
        const rawText = data.toString();
        await this.handleMessage(ws, rawText);
      });

      ws.on('close', () => {
        console.log('[NFC WS] 客户端已断开');
        this.wsClients.delete(ws);
      });

      ws.on('error', (err) => {
        console.error('[NFC WS] 客户端错误:', err);
      });
    });
  }

  private async handleMessage(ws: WebSocket, rawText: string): Promise<void> {
    console.log('[NFC WS] 收到消息:', rawText);

    let message: WsMessage;
    try {
      message = JSON.parse(rawText) as WsMessage;
    } catch {
      console.warn('[NFC WS] 收到非 JSON 消息:', rawText);
      return;
    }

    const { type, payload } = message;
    console.log('[NFC WS] 解析 type:', type);

    switch (type) {
      case 'client:hello': {
        const response: WsMessage = { type: 'client:connected' };
        this.broadcastToBrowsers(response, ws);
        break;
      }

      case 'nfc:discovered': {
        this.broadcastToBrowsers({ type: 'nfc:discovered', payload }, ws);
        break;
      }

      case 'nfc:list-papers': {
        await this.handleListPapers(ws);
        break;
      }

      default:
        console.log('[NFC WS] 未知消息类型:', type);
    }
  }

  private async handleListPapers(ws: WebSocket): Promise<void> {
    try {
      const papersPath = path.resolve(this.options.dataDir, 'data', 'papers.json');
      const raw = await fs.readFile(papersPath, 'utf-8');
      const json = JSON.parse(raw) as { researchPapers?: PaperItem[] };
      const papers = (json.researchPapers ?? []).map((p) => ({ id: p.id, title: p.title }));
      this.send(ws, {
        type: 'nfc:paper-list',
        payload: { papers },
      });
    } catch (err) {
      console.error('[NFC WS] 读取 papers.json 失败:', err);
      this.send(ws, {
        type: 'nfc:paper-list',
        payload: { papers: [], error: '读取失败' },
      });
    }
  }
}
