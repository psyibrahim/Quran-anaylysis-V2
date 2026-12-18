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

  it('3. Defines the 5 central responsive large-font classes and forbids unapproved ad-hoc responsive font classes in active src files', () => {
    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
    const mediaStart = css.indexOf('@media (min-width: 40rem)');
    assert.ok(mediaStart !== -1, 'index.css must declare @media (min-width: 40rem) for central responsive typography classes');
    const baseBlock = css.slice(0, mediaStart);
    const desktopBlock = css.slice(mediaStart, css.indexOf('}', css.indexOf('.font-cat-large-body-lg-resp', mediaStart) + 1) + 40);

    const expectedRespTokens: Array<{
      cls: string;
      mobileVar: string;
      desktopVar: string;
      mobileLh: string;
      desktopLh: string;
      mobileBasePx: number;
      desktopBasePx: number;
    }> = [
      { cls: '.font-cat-large-display-resp', mobileVar: '--font-large-h1', desktopVar: '--font-large-display', mobileLh: '--text-2xl--line-height', desktopLh: '--text-3xl--line-height', mobileBasePx: 24, desktopBasePx: 30 },
      { cls: '.font-cat-large-h1-resp', mobileVar: '--font-large-h2', desktopVar: '--font-large-h1', mobileLh: '--text-xl--line-height', desktopLh: '--text-2xl--line-height', mobileBasePx: 20, desktopBasePx: 24 },
      { cls: '.font-cat-large-h2-resp', mobileVar: '--font-large-h3', desktopVar: '--font-large-h2', mobileLh: '--text-lg--line-height', desktopLh: '--text-xl--line-height', mobileBasePx: 18, desktopBasePx: 20 },
      { cls: '.font-cat-large-h3-resp', mobileVar: '--font-large-body-lg', desktopVar: '--font-large-h3', mobileLh: '--text-base--line-height', desktopLh: '--text-lg--line-height', mobileBasePx: 16, desktopBasePx: 18 },
      { cls: '.font-cat-large-body-lg-resp', mobileVar: '--font-large-body', desktopVar: '--font-large-body-lg', mobileLh: '--text-sm--line-height', desktopLh: '--text-base--line-height', mobileBasePx: 14, desktopBasePx: 16 },
    ];

    // Parse base multipliers from --font-large-* definitions and verify exact scaling at 1.0, 1.2, 1.5
    for (const spec of expectedRespTokens) {
      const mobileRule = baseBlock.match(new RegExp(`${spec.cls.replace('.', '\\.')}\\s*\\{([^}]+)\\}`));
      const desktopRule = desktopBlock.match(new RegExp(`${spec.cls.replace('.', '\\.')}\\s*\\{([^}]+)\\}`));
      assert.ok(mobileRule, `Missing mobile base rule for ${spec.cls}`);
      assert.ok(desktopRule, `Missing @media (min-width: 40rem) rule for ${spec.cls}`);

      assert.ok(mobileRule![1].includes(`font-size: var(${spec.mobileVar}) !important;`), `${spec.cls} mobile font-size must bind to ${spec.mobileVar}`);
      assert.ok(mobileRule![1].includes(`line-height: var(--tw-leading, var(${spec.mobileLh}));`), `${spec.cls} mobile line-height must preserve ${spec.mobileLh} without !important`);
      assert.ok(desktopRule![1].includes(`font-size: var(${spec.desktopVar}) !important;`), `${spec.cls} desktop font-size must bind to ${spec.desktopVar}`);
      assert.ok(desktopRule![1].includes(`line-height: var(--tw-leading, var(${spec.desktopLh}));`), `${spec.cls} desktop line-height must preserve ${spec.desktopLh} without !important`);

      const mobileDef = css.match(new RegExp(`${spec.mobileVar}:\\s*calc\\(([0-9.]+)px \\* var\\(--app-font-scale, 1\\.2\\)\\);`));
      const desktopDef = css.match(new RegExp(`${spec.desktopVar}:\\s*calc\\(([0-9.]+)px \\* var\\(--app-font-scale, 1\\.2\\)\\);`));
      assert.ok(mobileDef && desktopDef, `Expected calc(<px> * var(--app-font-scale, 1.2)) for ${spec.mobileVar} and ${spec.desktopVar}`);

      const mPx = Number(mobileDef![1]);
      const dPx = Number(desktopDef![1]);
      assert.equal(mPx, spec.mobileBasePx);
      assert.equal(dPx, spec.desktopBasePx);

      for (const scale of [1.0, 1.2, 1.5]) {
        assert.ok(mPx * scale < dPx * scale, `${spec.cls} must keep mobile < desktop at scale ${scale}`);
      }
    }

    // Active vs dormant separation and documented exceptions
    const dormantFile = path.normalize('src/labs/wordFrequencies/WordFrequenciesLab.tsx');
    const approvedActiveExceptions = new Set([
      `${path.normalize('src/components/StatisticalStandardsLab.tsx')}:1022:sm:text-lg`,
      `${path.normalize('src/components/methodology/MethodologyReferencePage.tsx')}:343:sm:text-lg`,
      `${path.normalize('src/components/primePositions/ConnectedSurahPrimeReader.tsx')}:363:sm:text-2xl`,
      `${path.normalize('src/components/SahabaLetterHeatmap.tsx')}:868:sm:text-sm`,
    ]);

    const files = walkFiles(path.join(rootDir, 'src'), /\.(ts|tsx)$/);
    const responsiveFontRegex = /(?:sm|md|lg|xl|2xl):text-(?:xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|\[[0-9.]+(?:px|rem|em)\])/g;
    const unexpectedActiveViolations: string[] = [];
    const seenExceptions = new Set<string>();
    let dormantCount = 0;

    for (const file of files) {
      const rel = path.normalize(path.relative(rootDir, file));
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        const matches = line.match(responsiveFontRegex);
        if (!matches) return;
        for (const token of matches) {
          if (rel === dormantFile) {
            dormantCount++;
            continue;
          }
          const key = `${rel}:${idx + 1}:${token}`;
          if (approvedActiveExceptions.has(key)) {
            seenExceptions.add(key);
          } else {
            unexpectedActiveViolations.push(key);
          }
        }
      });
    }

    assert.deepEqual(
      unexpectedActiveViolations,
      [],
      `Active components must use the 5 central .font-cat-large-*-resp classes instead of ad-hoc responsive font classes: ${unexpectedActiveViolations.join(', ')}`
    );
    assert.deepEqual(
      [...seenExceptions].sort(),
      [...approvedActiveExceptions].sort(),
      'Every documented exception must match its active line (remove stale entries if resolved)'
    );
    assert.equal(dormantCount, 8, 'Dormant WordFrequenciesLab.tsx remains intentionally untouched with 8 deferred usages');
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
