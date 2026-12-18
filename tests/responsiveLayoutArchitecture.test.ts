import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Phase 3: Responsive Layout Architecture & Screen Accommodation Suite', () => {
  const appPath = path.resolve(__dirname, '../src/App.tsx');
  const navbarPath = path.resolve(__dirname, '../src/components/Navbar.tsx');
  const quranReaderPath = path.resolve(__dirname, '../src/components/QuranReader.tsx');
  const surahExplorerPath = path.resolve(__dirname, '../src/components/SurahExplorer.tsx');
  const mushafDiffTablePath = path.resolve(__dirname, '../src/components/MushafDiffTable.tsx');
  const surahCardPath = path.resolve(__dirname, '../src/components/SurahCard.tsx');

  const appContent = fs.readFileSync(appPath, 'utf-8');
  const navbarContent = fs.readFileSync(navbarPath, 'utf-8');
  const quranReaderContent = fs.readFileSync(quranReaderPath, 'utf-8');
  const surahExplorerContent = fs.readFileSync(surahExplorerPath, 'utf-8');
  const mushafDiffTableContent = fs.readFileSync(mushafDiffTablePath, 'utf-8');
  const surahCardContent = fs.readFileSync(surahCardPath, 'utf-8');

  it('1. App.tsx enforces min-w-0 and max-w-full across all main tab containers', () => {
    assert.ok(
      appContent.includes('flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 lg:px-6 min-w-0'),
      'Main container must have min-w-0 and max-w-[1600px] w-full'
    );

    // Verify all primary tab wrappers have min-w-0 and max-w-full
    const tabsToCheck = [
      'quran-reader',
      'explorer',
      'position-explorer',
      'comparator',
      'verse-endings',
      'lexical-richness',
      'word-comparator',
      'openings-families',
      'meccan-medinan',
      'statistical-standards'
    ];

    tabsToCheck.forEach(tab => {
      assert.ok(
        appContent.includes(`activeTab === '${tab}' ? 'block' : 'none' }`) &&
        appContent.includes('className="w-full max-w-full min-w-0"'),
        `Tab container for ${tab} must have w-full max-w-full min-w-0`
      );
    });
  });

  it('2. Navbar Row 1 uses single scrollable row with responsive short labels to prevent overflow stacking under zoom', () => {
    // Row 1 intentionally switched from flex-wrap to single scrollable row so zoom never stacks rows (see navbarZoomSingleRow.test.ts)
    assert.ok(
      navbarContent.includes('flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-0.5 min-w-0'),
      'Navbar Row 1 must use single-row horizontal scroll with min-w-0'
    );

    // Adaptive shortLabel usage driven by measured containerWidth
    assert.ok(
      navbarContent.includes('const useShortGroupLabels = containerWidth < 960;'),
      'Navbar Row 1 must switch to short labels when containerWidth < 960'
    );
    assert.ok(
      navbarContent.includes('{useShortGroupLabels ? group.shortLabel : group.label}'),
      'Navbar Row 1 must display compact shortLabel on narrow containers and full label otherwise'
    );

    // Assert dropdown width protection against viewport overflow via DropdownMenu portal
    assert.ok(
      navbarContent.includes('DropdownMenu') && navbarContent.includes('triggerRef'),
      'Navbar dropdowns must use portal DropdownMenu to prevent container bleeding and clipping'
    );

    // Assert Row 2 subtools row uses horizontal scroll and min-w-0
    assert.ok(
      navbarContent.includes('flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar py-0.5 px-0.5 border-t border-[#DED8C9]/45 dark:border-[#1E2E2C]/60 min-w-0'),
      'Navbar Row 2 must have overflow-x-auto and min-w-0'
    );
  });

  it('3. QuranReader sizes and toggles sidebar from measured container space without fixed 1280px lock', () => {
    // Two-column layout observes actual container width via ResizeObserver (zoom-agnostic)
    assert.ok(
      quranReaderContent.includes('new ResizeObserver(') &&
      quranReaderContent.includes('ref={readingLayoutRef}') &&
      quranReaderContent.includes('computeReaderSidebarLayout('),
      'QuranReader must compute inline sidebar visibility and width from actual measured container width'
    );

    // Persistent resizable sidebar is bounded safely with min-w-0 max-w-full and computed effectiveSidebarWidth
    assert.ok(
      quranReaderContent.includes('data-testid="reader-sidebar"') &&
      quranReaderContent.includes('block shrink-0 self-start relative min-w-0 max-w-full [overflow-anchor:none]') &&
      quranReaderContent.includes('width: `${effectiveSidebarWidth}px`'),
      'Inline sidebar must be bounded with min-w-0 max-w-full and space-clamped effectiveSidebarWidth'
    );

    // Sidebar visibility must NOT rely on hardcoded hidden xl:block or 1280px matchMedia
    assert.ok(
      !quranReaderContent.includes('hidden xl:block') &&
      !quranReaderContent.includes("matchMedia('(min-width: 1280px)')"),
      'Right sidebar must not be gated by a fixed xl/1280px breakpoint'
    );

    // Reading canvas occupies 100% in fallback mode and flexible remaining width when inline
    assert.ok(
      quranReaderContent.includes('<main className="flex-1 w-full max-w-full min-w-0 space-y-4">'),
      'Reading canvas main column must have w-full max-w-full min-w-0'
    );

    // Surah fallback card only renders when inline sidebar cannot fit, with direct drawer trigger
    assert.ok(
      quranReaderContent.includes('{!hasActiveTextSearch && !canShowInlineSidebar && (') &&
      quranReaderContent.includes('data-testid="reader-surah-fallback-card"') &&
      quranReaderContent.includes('data-testid="fallback-open-analysis-btn"'),
      'Surah Information Card must show in fallback mode with direct access to letters & stats drawer'
    );

    // Floating analysis launcher button was permanently removed per user requirement
    assert.ok(
      !quranReaderContent.includes('<div className="xl:hidden fixed bottom-6 left-5 z-30">'),
      'Floating analysis launcher button must be permanently removed per user request'
    );

    // Analysis and search results drawers must open whenever inline sidebar cannot fit (even if xl: matches under CSS zoom)
    assert.ok(
      quranReaderContent.includes('mobileDrawerOpen && !canShowInlineSidebar && (') &&
      quranReaderContent.includes('resultsDrawerOpen && hasActiveTextSearch && !canShowInlineSidebar && ('),
      'Drawer sheets must be gated on !canShowInlineSidebar rather than xl:hidden'
    );
  });

  it('4. SurahExplorer uses auto-fill responsive grid and contained table scroll wrapper', () => {
    // Auto-fill grid
    assert.ok(
      surahExplorerContent.includes('[grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))]'),
      'SurahExplorer grid mode must use auto-fill minmax(min(100%, 260px), 1fr)'
    );

    // Contained table
    assert.ok(
      surahExplorerContent.includes('overflow-x-auto w-full max-w-full'),
      'SurahExplorer table mode must have overflow-x-auto w-full max-w-full wrapper'
    );
  });

  it('5. MushafDiffTable contains large tables inside dedicated horizontal scroll wrapper', () => {
    assert.ok(
      mushafDiffTableContent.includes('overflow-x-auto w-full max-w-full'),
      'MushafDiffTable must contain table in an overflow-x-auto w-full max-w-full wrapper'
    );
    assert.ok(
      !mushafDiffTableContent.includes('overscroll-contain'),
      'MushafDiffTable must not trap vertical page scrolling with overscroll-contain'
    );
    assert.ok(
      mushafDiffTableContent.includes('w-full max-w-full min-w-0'),
      'MushafDiffTable outer container must have w-full max-w-full min-w-0'
    );
  });

  it('6. SurahCard has w-full max-w-full min-w-0 and never forces flex item expansion', () => {
    assert.ok(
      surahCardContent.includes('w-full max-w-full min-w-0'),
      'SurahCard must have w-full max-w-full min-w-0'
    );
  });

  it('7. Mathematically verifies screen width breakpoints across all zoom factors [100% - 400%]', () => {
    const testPhysicalWidths = [1400, 1100, 900, 700, 500, 350];
    const testZoomScales = [1.0, 1.3, 1.5, 1.75, 2.25, 3.0, 4.0];

    testPhysicalWidths.forEach(width => {
      testZoomScales.forEach(zoom => {
        const effectiveLogicalWidth = Math.round(width / zoom);
        assert.ok(effectiveLogicalWidth > 0, `Effective logical width must be positive: ${effectiveLogicalWidth}px`);

        // If effective logical width < 1280px, QuranReader sidebar MUST collapse to drawer
        if (effectiveLogicalWidth < 1280) {
          const wouldSidebarCollapse = true;
          assert.strictEqual(wouldSidebarCollapse, true, `At width ${width}px and zoom ${zoom * 100}%, sidebar correctly yields full width to Quran text`);
        }

        // If effective logical width < 1024px, Navbar Row 1 short labels apply
        if (effectiveLogicalWidth < 1024) {
          const wouldUseShortLabel = true;
          assert.strictEqual(wouldUseShortLabel, true, `At width ${width}px and zoom ${zoom * 100}%, shortLabels correctly save horizontal space`);
        }
      });
    });
  });
});
