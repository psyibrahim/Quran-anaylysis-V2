import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokens } from '../src/design/tokens';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function walkFiles(dir: string, extRegex: RegExp): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, extRegex));
    } else if (extRegex.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Unified Two-Category Typography Architecture Suite', () => {
  it('1. Defines exactly two independent typography categories (large & small) in design tokens', () => {
    const { typographyCategories } = tokens;
    const categories = Object.keys(typographyCategories).sort();
    assert.deepEqual(categories, ['large', 'small']);

    assert.equal(typographyCategories.large.scaleVar, '--app-font-scale');
    assert.equal(typographyCategories.small.scaleVar, '--app-small-font-scale');

    const largeTokens = Object.values(typographyCategories.large.tokens);
    const smallTokens = Object.values(typographyCategories.small.tokens);

    assert.ok(largeTokens.length >= 6, 'Large category must cover headings, primary body, and Quranic text');
    assert.ok(smallTokens.length >= 4, 'Small category must cover metadata, labels, and secondary details');

    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    // Mutual independence: large CSS tokens bind strictly to --app-font-scale; small CSS tokens bind strictly to --app-small-font-scale
    for (const tokenRef of largeTokens) {
      const varName = tokenRef.replace(/^var\((--[^)]+)\)$/, '$1');
      assert.ok(tokenRef.startsWith('var(--font-large-'), `Large token "${tokenRef}" must reference --font-large-*`);
      const declMatch = css.match(new RegExp(`${varName}:\\s*([^;]+);`));
      assert.ok(declMatch, `index.css must declare ${varName}`);
      assert.ok(declMatch![1].includes('--app-font-scale'), `${varName} must use --app-font-scale`);
      assert.ok(!declMatch![1].includes('--app-small-font-scale'), `${varName} must not depend on small font scale`);
    }
    for (const tokenRef of smallTokens) {
      const varName = tokenRef.replace(/^var\((--[^)]+)\)$/, '$1');
      assert.ok(tokenRef.startsWith('var(--font-small-'), `Small token "${tokenRef}" must reference --font-small-*`);
      const declMatch = css.match(new RegExp(`${varName}:\\s*([^;]+);`));
      assert.ok(declMatch, `index.css must declare ${varName}`);
      assert.ok(declMatch![1].includes('--app-small-font-scale'), `${varName} must use --app-small-font-scale`);
      assert.ok(!declMatch![1].includes('--app-font-scale'), `${varName} must not depend on large font scale`);
    }
  });

  it('2. Binds CSS variables, Tailwind --text-* scale, and semantic category classes cleanly in index.css', () => {
    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');

    // Large category tokens
    for (const token of [
      '--font-large-display',
      '--font-large-h1',
      '--font-large-h2',
      '--font-large-h3',
      '--font-large-body-lg',
      '--font-large-body',
      '--font-large-quran',
    ]) {
      assert.ok(css.includes(`${token}:`), `index.css must define ${token}`);
    }

    // Small category tokens
    for (const token of [
      '--font-small-base',
      '--font-small-label',
      '--font-small-meta',
      '--font-small-micro',
    ]) {
      assert.ok(css.includes(`${token}:`), `index.css must define ${token}`);
    }

    // Tailwind text utility scale bindings
    assert.ok(css.includes('--text-xs: var(--font-small-base);'), 'text-xs must bind to Category 2 (--font-small-base)');
    assert.ok(css.includes('--text-sm: var(--font-large-body);'), 'text-sm must bind to Category 1 (--font-large-body)');
    assert.ok(css.includes('--text-base: var(--font-large-body-lg);'), 'text-base must bind to Category 1 (--font-large-body-lg)');
    assert.ok(css.includes('--text-lg: var(--font-large-h3);'), 'text-lg must bind to Category 1 (--font-large-h3)');
    assert.ok(css.includes('--text-xl: var(--font-large-h2);'), 'text-xl must bind to Category 1 (--font-large-h2)');
    assert.ok(css.includes('--text-2xl: var(--font-large-h1);'), 'text-2xl must bind to Category 1 (--font-large-h1)');
    assert.ok(css.includes('--text-3xl: var(--font-large-display);'), 'text-3xl must bind to Category 1 (--font-large-display)');

    // Spacing remains isolated from font scale
    assert.ok(
      css.includes('--spacing: calc(0.25rem / var(--app-font-scale, 1));'),
      'Layout spacing/padding must stay isolated from font scale'
    );
  });

  it('3. Zero responsive media-query font-size classes remain across all src files', () => {
    const files = walkFiles(path.join(rootDir, 'src'), /\.(ts|tsx)$/);
    const violations: string[] = [];
    const responsiveFontRegex = /(?:sm|md|lg|xl|2xl):text-(?:xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|\[[0-9.]+(?:px|rem|em)\])/g;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const matches = content.match(responsiveFontRegex);
      if (matches && matches.length > 0) {
        violations.push(`${path.relative(rootDir, file)}: ${matches.join(', ')}`);
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Font sizes must never shrink/change via viewport media queries: ${violations.join(' | ')}`
    );
  });

  it('4. Zero unscaled inline HTML fontSize styles remain across React UI components', () => {
    const componentFiles = walkFiles(path.join(rootDir, 'src/components'), /\.tsx$/);
    const violations: string[] = [];

    for (const file of componentFiles) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        // Ignore raw SVG/Recharts numeric axis props (covered globally in index.css) and print-export HTML template strings
        if (
          /style=\{\{[^}]*fontSize\s*:/.test(line) ||
          (/fontSize\s*:\s*['"][0-9.]+px['"]/.test(line) && !line.includes('var(--'))
        ) {
          if (!line.includes('var(--')) {
            violations.push(`${path.relative(rootDir, file)}:${idx + 1}: ${line.trim()}`);
          }
        }
      });
    }

    assert.deepEqual(
      violations,
      [],
      `Found inline HTML fontSize bypassing central tokens: ${violations.join('\n')}`
    );
  });

  it('5. AppearanceContext derives preset custom when smallFontScale changes independently and persists settings', () => {
    const ctxSource = fs.readFileSync(path.join(rootDir, 'src/context/AppearanceContext.tsx'), 'utf8');
    const htmlSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

    // Preset derivation checks all 3 scales strictly
    assert.match(
      ctxSource,
      /p\.uiScale\s*===\s*ui\s*&&\s*p\.fontScale\s*===\s*font\s*&&\s*p\.smallFontScale\s*===\s*smallFont/,
      'derivePreset must compare uiScale, fontScale, and smallFontScale so changing smallFontScale alone marks custom'
    );

    // Persists both font scales independently in localStorage and syncs CSS vars
    assert.ok(ctxSource.includes('STORAGE_KEY_FONT'));
    assert.ok(ctxSource.includes('STORAGE_KEY_SMALL_FONT'));
    assert.ok(ctxSource.includes('--app-font-scale'));
    assert.ok(ctxSource.includes('--app-large-font-scale'));
    assert.ok(ctxSource.includes('--app-small-font-scale'));

    // Early boot in index.html restores all 3 variables on reload
    assert.ok(htmlSource.includes('--app-font-scale'));
    assert.ok(htmlSource.includes('--app-large-font-scale'));
    assert.ok(htmlSource.includes('--app-small-font-scale'));
    assert.ok(htmlSource.includes('quran_font_scale'));
    assert.ok(htmlSource.includes('quran_small_font_scale'));
  });

  it('6. SearchResultsSidebarPanel classifies headings & Quranic text as Large Font and metadata as Small Font', () => {
    const panelSource = fs.readFileSync(
      path.join(rootDir, 'src/components/search/SearchResultsSidebarPanel.tsx'),
      'utf8'
    );

    // Main heading & Quranic text & primary empty-state messages in Category 1
    assert.ok(panelSource.includes('<h3 className="text-sm font-bold'));
    assert.ok(panelSource.includes('font-quran font-cat-large-quran'));
    assert.ok(panelSource.includes('font-quran font-cat-large-body-lg'));
    assert.ok(!panelSource.includes('text-[19px]'));
    assert.ok(!panelSource.includes('text-[15.5px]'));
    assert.ok(!panelSource.includes('text-[10.5px]'));
  });
});
