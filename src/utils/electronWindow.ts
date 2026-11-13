export interface ElectronAPI {
  maximize?: () => void;
  unmaximize?: () => void;
  close?: () => void;
  setZoomFactor?: (factor: number) => void;
  getZoomFactor?: () => number;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

/**
 * Window & Electron Window Manager Utility
 * Handles automatic maximization, window dimension tracking,
 * and seamless adaptation for both Electron desktop and modern web browsers.
 */

export function isElectronEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  
  // Standard user agent check
  const ua = window.navigator.userAgent.toLowerCase();
  if (ua.includes('electron')) return true;

  // Process / node check
  const anyWin = window as any;
  if (anyWin.process && anyWin.process.versions && anyWin.process.versions.electron) {
    return true;
  }

  // Exposed API check
  if (anyWin.electronAPI || anyWin.electron || anyWin.ipcRenderer) {
    return true;
  }

  return false;
}

/**
 * Automatically maximize the application window on launch.
 * Uses Windows standard maximized state (retaining taskbar and window controls:
 * minimize, maximize/restore, close) without entering fullscreen mode.
 */
export function maximizeWindowIfElectron(): void {
  if (typeof window === 'undefined') return;

  try {
    const anyWin = window as any;

    // 1. Check custom preload contextBridge (e.g., window.electronAPI.maximize())
    if (anyWin.electronAPI && typeof anyWin.electronAPI.maximize === 'function') {
      anyWin.electronAPI.maximize();
      return;
    }

    // 2. Check window.electron object
    if (anyWin.electron && typeof anyWin.electron.maximize === 'function') {
      anyWin.electron.maximize();
      return;
    }

    // 3. Check window.ipcRenderer
    if (anyWin.ipcRenderer && typeof anyWin.ipcRenderer.send === 'function') {
      anyWin.ipcRenderer.send('window-maximize');
      anyWin.ipcRenderer.send('maximize');
      return;
    }

    // 4. Check Node.js require if nodeIntegration is enabled
    if (typeof anyWin.require === 'function') {
      try {
        const electron = anyWin.require('electron');
        if (electron?.ipcRenderer) {
          electron.ipcRenderer.send('window-maximize');
          electron.ipcRenderer.send('maximize');
          return;
        }
        if (electron?.remote?.getCurrentWindow) {
          const currentWin = electron.remote.getCurrentWindow();
          if (currentWin && !currentWin.isMaximized()) {
            currentWin.maximize();
            return;
          }
        }
      } catch {
        // Sandboxed
      }
    }
  } catch (err) {
    console.debug('Electron maximize request safely handled:', err);
  }
}

/**
 * Applies the UI scale reliably according to the runtime environment:
 * - In Electron: sets Chromium native zoomFactor via electronAPI.setZoomFactor,
 *   and ensures root.style.zoom is cleared so no conflicting/compounding zoom occurs.
 * - In Browser: sets document.documentElement.style.zoom to the ratio.
 * - In both environments: sets CSS variable '--app-ui-scale' on document.documentElement.
 * 
 * Clamps input between 75% and 400%.
 */
export function applyUiScaleToEnvironment(scalePercent: number): { isElectron: boolean; effectiveRatio: number } {
  if (typeof document === 'undefined') {
    return { isElectron: false, effectiveRatio: 1 };
  }

  const clamped = Math.min(400, Math.max(75, scalePercent));
  const ratio = clamped / 100;
  const root = document.documentElement;

  // Set CSS custom property for both environments
  root.style.setProperty('--app-ui-scale', ratio.toString());

  const hasElectronZoom = isElectronEnvironment() && !!(typeof window !== 'undefined' && window.electronAPI && typeof window.electronAPI.setZoomFactor === 'function');

  if (hasElectronZoom) {
    // 1. Electron Desktop path: Native Chromium zoom factor
    try {
      window.electronAPI!.setZoomFactor!(ratio);
    } catch (e) {
      console.debug('Failed to set Electron native zoom factor:', e);
    }
    // Strictly prevent CSS zoom from interfering or compounding with Chromium native zoom
    root.style.zoom = '';
  } else {
    // 2. Browser path: Use CSS zoom
    try {
      root.style.zoom = ratio.toString();
    } catch (e) {
      console.debug('Failed to set CSS zoom:', e);
    }
  }

  return { isElectron: hasElectronZoom, effectiveRatio: ratio };
}
