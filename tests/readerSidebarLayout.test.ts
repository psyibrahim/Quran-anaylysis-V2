import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  READER_MIN_CANVAS_WIDTH,
  READER_SIDEBAR_DEFAULT_WIDTH,
  READER_SIDEBAR_INLINE_MIN_CONTAINER_WIDTH,
  READER_SIDEBAR_LAYOUT_GAP,
  READER_SIDEBAR_MAX_WIDTH,
  READER_SIDEBAR_MAX_WIDTH_RATIO,
  READER_SIDEBAR_MIN_WIDTH,
  READER_SIDEBAR_SEARCH_DEFAULT_WIDTH,
  computeReaderSidebarLayout,
} from '../src/utils/readerSidebarLayout';

describe('QuranReader Space-Aware Right Sidebar Layout', () => {
  it('keeps sidebar visible at 100%–175% zoom widths where actual space fits (including < 1280px viewports)', () => {
    const cases = [
      { label: '1440px @ 100%', width: 1392 },
      { label: '1440px @ 120% (default)', width: 1152 },
      { label: '1440px @ 125%', width: 1104 },
      { label: '1440px @ 150%', width: 912 },
      { label: '1440px @ 175%', width: 775 },
      { label: '1280px @ 100%', width: 1232 },
      { label: '1280px @ 120%', width: 1018 },
      { label: '1280px @ 150%', width: 813 },
      { label: '1200px @ 100% (< xl breakpoint!)', width: 1152 },
      { label: '1024px @ 100% (< xl breakpoint!)', width: 976 },
      { label: '900px @ 100% (< xl breakpoint!)', width: 860 },
      { label: 'Exact minimum threshold', width: READER_SIDEBAR_INLINE_MIN_CONTAINER_WIDTH },
    ];

    for (const c of cases) {
      const res = computeReaderSidebarLayout({
        containerWidth: c.width,
        preferredSidebarWidth: READER_SIDEBAR_DEFAULT_WIDTH,
      });
      assert.equal(res.canShowInlineSidebar, true, `Expected inline sidebar for ${c.label} (${c.width}px)`);
      assert.ok(
        res.effectiveSidebarWidth >= READER_SIDEBAR_MIN_WIDTH,
        `Sidebar width below min for ${c.label}`
      );
      assert.ok(
        res.effectiveSidebarWidth + READER_SIDEBAR_LAYOUT_GAP + READER_MIN_CANVAS_WIDTH <= c.width,
        `Sidebar + gap + min canvas exceeds container width for ${c.label}`
      );
      assert.ok(
        res.availableCanvasWidth >= READER_MIN_CANVAS_WIDTH,
        `Reading canvas fell below minimum for ${c.label}`
      );
    }
  });

  it('switches to fallback layout when actual space becomes insufficient to prevent crowding or clipping', () => {
    const cases = [
      { label: '1px below threshold', width: READER_SIDEBAR_INLINE_MIN_CONTAINER_WIDTH - 1 },
      { label: '1440px @ 200%', width: 672 },
      { label: '1440px @ 220%', width: 607 },
      { label: '1280px @ 175%', width: 691 },
      { label: '1280px @ 200%', width: 600 },
      { label: '1280px @ 220%', width: 557 },
      { label: '768px @ 100%', width: 728 },
      { label: '0 width (hidden tab)', width: 0 },
    ];

    for (const c of cases) {
      const res = computeReaderSidebarLayout({
        containerWidth: c.width,
        preferredSidebarWidth: READER_SIDEBAR_DEFAULT_WIDTH,
      });
      assert.equal(res.canShowInlineSidebar, false, `Expected fallback for ${c.label} (${c.width}px)`);
    }
  });

  it('clamps default search sidebar and user-resized widths safely without starving the reading canvas', () => {
    // At 780px, search preferred 360px must clamp to 300px so 460px remains for reading canvas
    const tightSearch = computeReaderSidebarLayout({
      containerWidth: 780,
      preferredSidebarWidth: READER_SIDEBAR_SEARCH_DEFAULT_WIDTH,
    });
    assert.equal(tightSearch.canShowInlineSidebar, true);
    assert.equal(tightSearch.effectiveSidebarWidth, 300);
    assert.equal(tightSearch.availableCanvasWidth, 460);

    // At 1392px, huge preferred width clamps to max ratio / READER_SIDEBAR_MAX_WIDTH
    const hugeDrag = computeReaderSidebarLayout({
      containerWidth: 1392,
      preferredSidebarWidth: 900,
    });
    assert.equal(hugeDrag.canShowInlineSidebar, true);
    assert.equal(hugeDrag.effectiveSidebarWidth, READER_SIDEBAR_MAX_WIDTH);
    assert.ok(hugeDrag.maxInlineSidebarWidth <= Math.floor(1392 * READER_SIDEBAR_MAX_WIDTH_RATIO));
  });

  it('automatically restores inline sidebar when container grows back above threshold', () => {
    const narrow = computeReaderSidebarLayout({ containerWidth: 680, preferredSidebarWidth: 300 });
    const restored = computeReaderSidebarLayout({ containerWidth: 920, preferredSidebarWidth: 300 });
    assert.equal(narrow.canShowInlineSidebar, false);
    assert.equal(restored.canShowInlineSidebar, true);
    assert.equal(restored.effectiveSidebarWidth, 300);
  });

  it('keeps QuranReader sidebar default-open, ignores 0-width hidden tab updates, and preserves dotless font classes', () => {
    const readerSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
      'utf-8'
    );
    assert.match(readerSource, /const \[sidebarCollapsed, setSidebarCollapsed\] = useState\(false\);/);
    assert.match(readerSource, /if \(!Number\.isFinite\(raw\) \|\| raw <= 0\) return;/);
    assert.match(readerSource, /isDotlessPlainDisplayActive/);
    assert.match(readerSource, /font-quran-dotless-plain/);
  });
});
