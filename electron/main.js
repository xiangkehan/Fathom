const { app, BrowserWindow, ipcMain, screen, Menu } = require('electron');
const path = require('path');

// 允许 file:// 协议访问摄像头和麦克风（getUserMedia）
app.commandLine.appendSwitch('enable-features', 'MediaStreamAPI');
app.commandLine.appendSwitch('allow-file-access-from-files');
app.commandLine.appendSwitch('unsafely-treat-insecure-origin-as-secure', 'file://');

let mainWindow;

function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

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
      allowRunningInsecureContent: true,
      webSecurity: false,
    },
    show: false,
    backgroundColor: '#1a1a2e',
  });

  // 完全移除默认菜单栏
  mainWindow.setMenu(null);
  Menu.setApplicationMenu(null);

  // 加载本地构建文件（dist/ 与 electron/ 同级）
  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  // 开发工具（可选）
  // mainWindow.webContents.openDevTools();

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  // 处理摄像头/麦克风权限请求
  const session = mainWindow.webContents.session;

  // 权限检查处理器
  session.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    if (permission === 'media' || permission === 'mediaKeySystem') {
      return true;
    }
    return false;
  });

  // 权限请求处理器
  session.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media' || permission === 'mediaKeySystem') {
      callback(true);
    } else {
      callback(false);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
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
