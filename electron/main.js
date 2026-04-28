const { app, BrowserWindow, ipcMain, screen, Menu } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

// MIME 类型映射
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.task': 'application/octet-stream',
};

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return mimeTypes[ext] || 'application/octet-stream';
}

function startStaticServer(rootDir) {
  const server = http.createServer((req, res) => {
    let pathname = decodeURI(req.url.split('?')[0]);
    if (pathname === '/') pathname = '/index.html';

    const filePath = path.normalize(path.join(rootDir, pathname));
    // 安全检查：确保路径在 rootDir 内
    if (!filePath.startsWith(path.normalize(rootDir))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(filePath, (err, data) => {
      if (err) {
        if (err.code === 'ENOENT') {
          res.writeHead(404);
          res.end('Not Found');
        } else {
          res.writeHead(500);
          res.end('Internal Server Error');
        }
        return;
      }
      res.writeHead(200, { 'Content-Type': getMimeType(filePath) });
      res.end(data);
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      console.log(`[Electron] 静态服务器启动: http://127.0.0.1:${port}`);
      resolve({ server, port });
    });
  });
}

let staticServer = null;
let mainWindow;

async function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  // 启动本地静态服务器提供 dist/ 文件，使 getUserMedia 在 localhost 下正常工作
  const { server, port } = await startStaticServer(path.join(__dirname, '..', 'dist'));
  staticServer = server;

  mainWindow = new BrowserWindow({
    width: Math.min(1600, width * 0.9),
    height: Math.min(900, height * 0.9),
    minWidth: 1280,
    minHeight: 720,
    title: '掌阅千年',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    show: false,
    backgroundColor: '#1a1a2e',
  });

  // 完全移除默认菜单栏
  mainWindow.setMenu(null);
  Menu.setApplicationMenu(null);

  // 通过本地 HTTP 服务器加载页面，解决 file:// 协议下 getUserMedia 被阻止的问题
  mainWindow.loadURL(`http://127.0.0.1:${port}/index.html`);

  // 开发工具（可选）
  // mainWindow.webContents.openDevTools();

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  // 处理摄像头/麦克风权限请求（localhost 下通常自动允许，但显式处理更稳妥）
  const session = mainWindow.webContents.session;

  session.setPermissionCheckHandler(() => true);

  session.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(true);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (staticServer) {
      staticServer.close();
      staticServer = null;
    }
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// 处理应用程序级别的事件
ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});
