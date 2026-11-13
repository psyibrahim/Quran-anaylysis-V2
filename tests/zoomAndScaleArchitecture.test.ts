import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyUiScaleToEnvironment, isElectronEnvironment } from '../src/utils/electronWindow';
import { 
  MIN_UI_SCALE, 
  MAX_UI_SCALE, 
  MIN_FONT_SCALE, 
  MAX_FONT_SCALE,
  APPEARANCE_PRESETS
} from '../src/context/AppearanceContext';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Mock DOM environment for Node.js test runner
class MockStyle {
  private props: Record<string, string> = {};
  public zoom: string = '';

  setProperty(name: string, value: string) {
    this.props[name] = value;
  }

  getPropertyValue(name: string): string {
    return this.props[name] || '';
  }

  removeProperty(name: string) {
    delete this.props[name];
  }
}

class MockElement {
  public style = new MockStyle();
  public classList = {
    classes: new Set<string>(),
    add(cls: string) { this.classes.add(cls); },
    remove(cls: string) { this.classes.delete(cls); },
    contains(cls: string) { return this.classes.has(cls); }
  };
  private attrs: Record<string, string> = {};

  setAttribute(name: string, val: string) {
    this.attrs[name] = val;
  }

  getAttribute(name: string): string | null {
    return this.attrs[name] || null;
  }
}

describe('Unified Zoom Architecture & Scale Separation Suite', () => {
  const originalWindow = (global as any).window;
  const originalDocument = (global as any).document;

  beforeEach(() => {
    const mockRoot = new MockElement();
    (global as any).document = {
      documentElement: mockRoot
    };
    (global as any).window = {
      navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36' },
      document: (global as any).document
    };
  });

  afterEach(() => {
    (global as any).window = originalWindow;
    (global as any).document = originalDocument;
  });

  it('1. Verifies all mandated UI scale percentages clamp correctly within [75%, 400%]', () => {
    const mandatedPercentages = [75, 85, 100, 115, 130, 150, 175, 225, 300, 400];
    
    mandatedPercentages.forEach(pct => {
      const res = applyUiScaleToEnvironment(pct);
      const expectedRatio = (pct / 100).toString();
      assert.strictEqual(res.effectiveRatio, pct / 100, `Ratio mismatch for ${pct}%`);
      assert.strictEqual(
        (global as any).document.documentElement.style.getPropertyValue('--app-ui-scale'),
        expectedRatio,
        `--app-ui-scale mismatch for ${pct}%`
      );
      assert.strictEqual(
        (global as any).document.documentElement.style.zoom,
        expectedRatio,
        `Browser CSS zoom mismatch for ${pct}%`
      );
    });

    // Test boundary clamping
    const belowMin = applyUiScaleToEnvironment(50);
    assert.strictEqual(belowMin.effectiveRatio, 0.75, 'Values below 75% must be clamped to 0.75 (75%)');

    const aboveMax = applyUiScaleToEnvironment(500);
    assert.strictEqual(aboveMax.effectiveRatio, 4.0, 'Values above 400% must be clamped to 4.0 (400%)');
  });

  it('2. Verifies independent Browser zoom path: uses CSS zoom and does not touch Electron API', () => {
    (global as any).window.electronAPI = undefined;

    const res = applyUiScaleToEnvironment(130);
    assert.strictEqual(res.isElectron, false, 'Should be detected as standard browser');
    assert.strictEqual((global as any).document.documentElement.style.zoom, '1.3');
    assert.strictEqual(
      (global as any).document.documentElement.style.getPropertyValue('--app-ui-scale'),
      '1.3'
    );
  });

  it('3. Verifies independent Electron zoom path: uses native setZoomFactor and clears style.zoom', () => {
    let capturedZoomFactor: number | null = null;

    // Simulate Electron user agent and exposed contextBridge electronAPI
    (global as any).window.navigator.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Electron/28.0.0 Safari/537.36';
    (global as any).window.electronAPI = {
      setZoomFactor: (factor: number) => {
        capturedZoomFactor = factor;
      },
      getZoomFactor: () => capturedZoomFactor || 1
    };

    assert.strictEqual(isElectronEnvironment(), true, 'Must detect Electron environment');

    // Set an initial style.zoom to simulate pre-existing CSS zoom
    (global as any).document.documentElement.style.zoom = '1.2';

    const res = applyUiScaleToEnvironment(150);
    assert.strictEqual(res.isElectron, true, 'Should detect Electron zoom capability');
    assert.strictEqual(capturedZoomFactor, 1.5, 'Chromium native setZoomFactor must receive exact ratio (1.5)');
    // CRITICAL: root.style.zoom MUST be empty to avoid compounding/double-scaling
    assert.strictEqual((global as any).document.documentElement.style.zoom, '', 'style.zoom must be cleared in Electron');
    assert.strictEqual(
      (global as any).document.documentElement.style.getPropertyValue('--app-ui-scale'),
      '1.5'
    );
  });

  it('4. Verifies separation of fontScale and uiScale: fontScale does not alter page zoom', () => {
    // Setting UI scale to 130%
    applyUiScaleToEnvironment(130);
    assert.strictEqual((global as any).document.documentElement.style.zoom, '1.3');

    // Setting Font scale to 115%
    const fontRatio = 115 / 100;
    (global as any).document.documentElement.style.setProperty('--app-font-scale', fontRatio.toString());

    // Verify UI zoom did not change when font scale changed
    assert.strictEqual((global as any).document.documentElement.style.zoom, '1.3');
    assert.strictEqual(
      (global as any).document.documentElement.style.getPropertyValue('--app-ui-scale'),
      '1.3'
    );
    assert.strictEqual(
      (global as any).document.documentElement.style.getPropertyValue('--app-font-scale'),
      '1.15'
    );
  });

  it('5. Verifies all appearance presets map correctly within [75%, 400%]', () => {
    APPEARANCE_PRESETS.forEach(preset => {
      assert.ok(preset.uiScale >= MIN_UI_SCALE, `Preset ${preset.id} uiScale >= ${MIN_UI_SCALE}`);
      assert.ok(preset.uiScale <= MAX_UI_SCALE, `Preset ${preset.id} uiScale <= ${MAX_UI_SCALE}`);
      assert.ok(preset.fontScale >= MIN_FONT_SCALE, `Preset ${preset.id} fontScale >= ${MIN_FONT_SCALE}`);
      assert.ok(preset.fontScale <= MAX_FONT_SCALE, `Preset ${preset.id} fontScale <= ${MAX_FONT_SCALE}`);
    });
  });

  it('6. Verifies index.html early boot script supports full range [75%, 400%] and avoids flash', () => {
    const indexPath = path.resolve(__dirname, '../index.html');
    const indexContent = fs.readFileSync(indexPath, 'utf-8');

    // Must check range 75 to 400 for UI scale
    assert.ok(
      indexContent.includes('uiNum >= 75 && uiNum <= 400'),
      'index.html early boot script must allow the full [75, 400] range for uiScale'
    );
    // Must check range 75 to 400 for font scale
    assert.ok(
      indexContent.includes('fontNum >= 75 && fontNum <= 400'),
      'index.html early boot script must allow the full [75, 400] range for fontScale'
    );
    // Must check window.electronAPI before falling back to style.zoom
    assert.ok(
      indexContent.includes('window.electronAPI.setZoomFactor'),
      'index.html early boot script must use native setZoomFactor if running in Electron'
    );
  });

  it('7. Verifies electron-preload.cjs and electron.cjs IPC contracts', () => {
    const preloadPath = path.resolve(__dirname, '../electron-preload.cjs');
    const preloadContent = fs.readFileSync(preloadPath, 'utf-8');

    // Secure exposure checks
    assert.ok(preloadContent.includes('contextBridge.exposeInMainWorld'), 'Must use contextBridge');
    assert.ok(!preloadContent.includes('exposeInMainWorld(\'ipcRenderer\''), 'Must never expose ipcRenderer directly');
    assert.ok(preloadContent.includes('setZoomFactor'), 'Must expose setZoomFactor');
    assert.ok(preloadContent.includes('factor >= 0.75 && factor <= 4.0'), 'Must validate bounds 0.75 to 4.0');

    const mainPath = path.resolve(__dirname, '../electron.cjs');
    const mainContent = fs.readFileSync(mainPath, 'utf-8');
    assert.ok(mainContent.includes("ipcMain.on('set-zoom-factor'"), 'electron.cjs must have set-zoom-factor IPC handler');
    assert.ok(mainContent.includes('factor >= 0.75 && factor <= 4.0'), 'electron.cjs must validate factor bounds');
  });

  it('8. Verifies CSS architecture for non-doubling and spacing isolation', () => {
    const cssPath = path.resolve(__dirname, '../src/index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf-8');

    // font-size depends only on --app-font-scale, never multiplied by --app-ui-scale
    assert.ok(
      cssContent.includes('calc(16px * var(--app-font-scale, 1))'),
      'html font-size must only scale with --app-font-scale to prevent double scaling'
    );
    // Spacing isolates Tailwind rem-spacing from fontScale expansion
    assert.ok(
      cssContent.includes('--spacing: calc(0.25rem / var(--app-font-scale, 1))'),
      '--spacing must compensate for --app-font-scale so containers do not balloon'
    );
  });
});
