/**
 * Electron Preload Bridge
 * Safely exposes window maximization and control APIs to the renderer
 */

const { contextBridge, ipcRenderer, webFrame } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  maximize: () => ipcRenderer.send('window-maximize'),
  unmaximize: () => ipcRenderer.send('window-unmaximize'),
  close: () => ipcRenderer.send('window-close'),
  setZoomFactor: (factor) => {
    if (typeof factor === 'number' && !isNaN(factor) && factor >= 0.75 && factor <= 4.0) {
      try {
        webFrame.setZoomFactor(factor);
      } catch (err) {
        ipcRenderer.send('set-zoom-factor', factor);
      }
    }
  },
  getZoomFactor: () => {
    try {
      return webFrame.getZoomFactor();
    } catch {
      return 1;
    }
  }
});
