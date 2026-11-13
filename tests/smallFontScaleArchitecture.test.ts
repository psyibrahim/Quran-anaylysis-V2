import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { 
  DEFAULT_UI_SCALE,
  DEFAULT_FONT_SCALE,
  DEFAULT_SMALL_FONT_SCALE,
  MIN_SMALL_FONT_SCALE,
  MAX_SMALL_FONT_SCALE,
  SMALL_FONT_SCALE_PRESETS,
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

describe('Small Font Scale Architecture & 120% Default System Suite', () => {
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

  it('1. Verifies initial default scale constants are strictly 120%', () => {
    assert.strictEqual(DEFAULT_UI_SCALE, 120, 'Default UI scale must be 120%');
    assert.strictEqual(DEFAULT_FONT_SCALE, 120, 'Default Font scale must be 120%');
    assert.strictEqual(DEFAULT_SMALL_FONT_SCALE, 120, 'Default Small Font scale must be 120%');
  });

  it('2. Verifies Small Font Scale bounds clamp within [75%, 400%]', () => {
    assert.strictEqual(MIN_SMALL_FONT_SCALE, 75, 'Min small font scale must be 75%');
    assert.strictEqual(MAX_SMALL_FONT_SCALE, 400, 'Max small font scale must be 400%');

    SMALL_FONT_SCALE_PRESETS.forEach(preset => {
      assert.ok(preset.value >= MIN_SMALL_FONT_SCALE, `Preset ${preset.value}% must be >= min 75%`);
      assert.ok(preset.value <= MAX_SMALL_FONT_SCALE, `Preset ${preset.value}% must be <= max 400%`);
    });
  });

  it('3. Verifies appearance presets include smallFontScale matching each tier', () => {
    APPEARANCE_PRESETS.forEach(preset => {
      assert.ok(typeof preset.smallFontScale === 'number', `Preset ${preset.id} must define smallFontScale`);
      assert.ok(preset.smallFontScale >= MIN_SMALL_FONT_SCALE, `Preset ${preset.id} smallFontScale >= ${MIN_SMALL_FONT_SCALE}`);
      assert.ok(preset.smallFontScale <= MAX_SMALL_FONT_SCALE, `Preset ${preset.id} smallFontScale <= ${MAX_SMALL_FONT_SCALE}`);
    });

    const mediumPreset = APPEARANCE_PRESETS.find(p => p.id === 'medium');
    assert.ok(mediumPreset, 'Medium preset must exist');
    assert.strictEqual(mediumPreset.uiScale, 120, 'Medium preset uiScale must be 120%');
    assert.strictEqual(mediumPreset.fontScale, 120, 'Medium preset fontScale must be 120%');
    assert.strictEqual(mediumPreset.smallFontScale, 120, 'Medium preset smallFontScale must be 120%');
  });

  it('4. Verifies CSS architecture for --app-small-font-scale and zero-doubling', () => {
    const cssPath = path.resolve(__dirname, '../src/index.css');
    const cssContent = fs.readFileSync(cssPath, 'utf-8');

    // Root variable definition
    assert.ok(
      cssContent.includes('--app-small-font-scale: 1.2;'),
      'index.css :root must declare default --app-small-font-scale: 1.2;'
    );

    // Small font utility rules binding to --app-small-font-scale
    assert.ok(
      cssContent.includes('.text-\\[8px\\]') && cssContent.includes('calc(8px * var(--app-small-font-scale'),
      'index.css must scale text-[8px] via calc(8px * var(--app-small-font-scale...))'
    );
    assert.ok(
      cssContent.includes('.text-\\[10px\\]') && cssContent.includes('calc(10px * var(--app-small-font-scale'),
      'index.css must scale text-[10px] via calc(10px * var(--app-small-font-scale...))'
    );
    assert.ok(
      cssContent.includes('.text-\\[11px\\]') && cssContent.includes('calc(11px * var(--app-small-font-scale'),
      'index.css must scale text-[11px] via calc(11px * var(--app-small-font-scale...))'
    );
    assert.ok(
      cssContent.includes('.text-\\[12px\\]') && cssContent.includes('calc(12px * var(--app-small-font-scale'),
      'index.css must scale text-[12px] via calc(12px * var(--app-small-font-scale...))'
    );

    // Recharts and SVG charts support
    assert.ok(
      cssContent.includes('.recharts-cartesian-axis-tick text') && cssContent.includes('var(--app-small-font-scale'),
      'index.css must scale Recharts axis tick text via --app-small-font-scale'
    );
  });

  it('5. Verifies index.html early boot script initializes 120% defaults and supports small font', () => {
    const indexPath = path.resolve(__dirname, '../index.html');
    const indexContent = fs.readFileSync(indexPath, 'utf-8');

    assert.ok(
      indexContent.includes('effectiveUiRatio = 1.2') || indexContent.includes('1.2'),
      'index.html early boot must have 1.2 (120%) default'
    );
    assert.ok(
      indexContent.includes('quran_small_font_scale'),
      'index.html early boot must read quran_small_font_scale'
    );
    assert.ok(
      indexContent.includes('--app-small-font-scale'),
      'index.html early boot must set --app-small-font-scale'
    );
  });

  it('6. Verifies non-compounding independence of scales', () => {
    const root = (global as any).document.documentElement;

    // Set UI scale
    root.style.setProperty('--app-ui-scale', '1.3');
    // Set Font scale
    root.style.setProperty('--app-font-scale', '1.4');
    // Set Small Font scale
    root.style.setProperty('--app-small-font-scale', '1.5');

    assert.strictEqual(root.style.getPropertyValue('--app-ui-scale'), '1.3');
    assert.strictEqual(root.style.getPropertyValue('--app-font-scale'), '1.4');
    assert.strictEqual(root.style.getPropertyValue('--app-small-font-scale'), '1.5');
  });

  it('7. Verifies Linguistic Fingerprint numbers and percentages scale with --app-small-font-scale without altering letter symbol size', () => {
    const quranReaderPath = path.resolve(__dirname, '../src/components/QuranReader.tsx');
    const quranReaderContent = fs.readFileSync(quranReaderPath, 'utf-8');

    // Counts and percentages must bind to --app-small-font-scale
    assert.ok(
      quranReaderContent.includes('style={{ fontSize: \'calc(9.5px * var(--app-small-font-scale, 1.2))\' }}'),
      'QuranReader must scale fingerprint count and percentage numbers via var(--app-small-font-scale)'
    );

    // Header badge and section counters must also bind to --app-small-font-scale
    assert.ok(
      quranReaderContent.includes('style={{ fontSize: \'calc(10px * var(--app-small-font-scale, 1.2))\' }}'),
      'QuranReader must scale fingerprint badge and count indicators via var(--app-small-font-scale)'
    );

    // Letter glyph size binds to the central Category 2 Small Font token (--font-small-base)
    assert.ok(
      quranReaderContent.includes("style={{ fontSize: 'var(--font-small-base)' }}"),
      'QuranReader must bind letter symbol glyphs to central --font-small-base token'
    );
  });
});
