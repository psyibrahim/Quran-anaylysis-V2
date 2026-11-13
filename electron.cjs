/**
 * Electron Main Process Entry Point
 * Designed for Windows desktop environment:
 * - Automatically opens maximized on launch (retaining taskbar & window controls)
 * - Enables responsive window resizing with auto-adaptation
 * - Supports window-maximize and zoom IPC communications
 */

const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('path');

let mainWindow = null;

function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

  // Comfortable default restore bounds when the user unmaximizes/restores the window
  const defaultWidth = Math.min(1280, Math.max(800, Math.round(screenWidth * 0.85)));
  const defaultHeight = Math.min(820, Math.max(550, Math.round(screenHeight * 0.85)));

  mainWindow = new BrowserWindow({
    width: defaultWidth,
    height: defaultHeight,
    minWidth: 700,
    minHeight: 480,
    center: true,
    show: false, // Initially hidden until ready to prevent visual flickering
    autoHideMenuBar: true,
    title: 'بصمة السور - Surah Fingerprint Lab',
    backgroundColor: '#F7F4EA',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'electron-preload.cjs')
    }
  });

  // Load production build or development URL
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000';
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    mainWindow.loadURL(devUrl).catch(() => {
      // Fallback to dist if dev server is not running
      mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }

  // Ensure window is shown and cleanly maximized (preserving taskbar and standard OS controls)
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.maximize();
  });

  // Secondary assurance on finish load if OS window manager deferred maximization
  mainWindow.webContents.once('did-finish-load', () => {
    if (mainWindow && !mainWindow.isMaximized()) {
      mainWindow.maximize();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC Handlers for window controls
ipcMain.on('window-maximize', () => {
  if (mainWindow && !mainWindow.isMaximized()) {
    mainWindow.maximize();
  }
});

ipcMain.on('maximize', () => {
  if (mainWindow && !mainWindow.isMaximized()) {
    mainWindow.maximize();
  }
});

ipcMain.on('window-unmaximize', () => {
  if (mainWindow && mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow) {
    mainWindow.close();
  }
});

// IPC Handler for Chromium Native Zoom Factor (75% to 400%)
ipcMain.on('set-zoom-factor', (event, factor) => {
  if (typeof factor === 'number' && !isNaN(factor) && factor >= 0.75 && factor <= 4.0) {
    const sender = event.sender;
    if (sender && !sender.isDestroyed()) {
      sender.setZoomFactor(factor);
    }
  }
});

ipcMain.handle('get-zoom-factor', (event) => {
  const sender = event.sender;
  if (sender && !sender.isDestroyed()) {
    return sender.getZoomFactor();
  }
  return 1;
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
