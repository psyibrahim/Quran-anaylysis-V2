import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeHomeFitScale } from '../src/utils/homeViewportFit';

describe('Home & Sub-Labs Zero-Vertical-Scroll Single-Screen Fit', () => {
  const rootDir = process.cwd();
  const appSrc = fs.readFileSync(path.resolve(rootDir, 'src/App.tsx'), 'utf8');
  const cssSrc = fs.readFileSync(path.resolve(rootDir, 'src/index.css'), 'utf8');
  const homeSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/HomeView.tsx'), 'utf8');
  const catalogSrc = fs.readFileSync(path.resolve(rootDir, 'src/data/labCatalog.ts'), 'utf8');

  test('1. Home and Sub-Labs lock root and outer shell without affecting Lab views', () => {
    assert.ok(cssSrc.includes('html.home-viewport-locked'), 'index.css must define home-viewport-locked rules');
    assert.ok(cssSrc.includes('overflow: hidden !important;'), 'home-viewport-locked must prevent root/body vertical scrollbars');
    assert.ok(appSrc.includes("classList.toggle('home-viewport-locked', isHomeViewportLocked)"), 'App.tsx must toggle lock strictly on isHomeViewportLocked');
    assert.ok(appSrc.includes('fixed inset-0 z-0 overflow-hidden'), 'Locked Home shell must anchor cleanly to viewport regardless of CSS zoom');
    assert.ok(homeSrc.includes('computeHomeFitScale'), 'HomeView must use computeHomeFitScale to adapt to short/zoomed viewports');
    assert.ok(homeSrc.includes('new ResizeObserver'), 'HomeView must observe container height changes');
  });

  test('2. No labs, sub-labs, or core features were removed during layout tuning', () => {
    for (const groupId of ["id: 'quran'", "id: 'mushaf'", "id: 'letters'", "id: 'linguistics'", "id: 'similarity'", "id: 'standards'"]) {
      assert.ok(catalogSrc.includes(groupId), `Primary lab ${groupId} must remain intact`);
    }
    assert.ok(homeSrc.includes('مختبرات بصمة السور'), 'Home title must remain intact');
    assert.ok(homeSrc.includes('ابحث عن مختبر أو أداة...'), 'Home search bar must remain intact');
    assert.ok(homeSrc.includes('العودة للمختبرات الأساسية'), 'Sub-labs Back button must remain intact');
    assert.ok(homeSrc.includes('المختبر المفتوح حالياً'), 'Open sub-lab indicator must remain intact');
  });

  test('3. computeHomeFitScale maintains unscaled layout on standard viewports and fits short/zoomed windows cleanly', () => {
    const viewports = [
      { name: 'Desktop 1920x1080 @ 100%', availH: 980, naturalH: 422 },
      { name: 'Desktop 1440x900 @ default 120% UI scale', availH: 654, naturalH: 422 },
      { name: 'Laptop 1366x768 @ default 120% UI scale', availH: 544, naturalH: 422 },
      { name: 'Laptop 1280x720 @ default 120% UI scale', availH: 504, naturalH: 422 },
      { name: 'Laptop 1440x900 @ 150% browser zoom + 120% UI', availH: 404, naturalH: 422 },
      { name: 'Short window 1280x600 @ 175% browser zoom', availH: 250, naturalH: 422 },
    ];

    for (const vp of viewports) {
      const scale = computeHomeFitScale({
        availableHeight: vp.availH,
        naturalHeight: vp.naturalH,
        minScale: 0.55,
        safetyMarginPx: 6,
      });

      assert.ok(scale <= 1 && scale >= 0.55, `${vp.name}: scale=${scale} must stay within [0.55, 1]`);
      if (vp.naturalH <= vp.availH - 6) {
        assert.equal(scale, 1, `${vp.name} must remain unscaled (1.0) when content naturally fits`);
      } else {
        assert.ok(
          vp.naturalH * scale <= vp.availH,
          `${vp.name}: scaled height (${(vp.naturalH * scale).toFixed(1)}px) must fit within availableHeight (${vp.availH}px)`
        );
      }
    }
  });
});
