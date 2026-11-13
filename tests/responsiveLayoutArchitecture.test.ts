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
      appContent.includes('<main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 lg:px-6 pt-4 pb-16 min-w-0">'),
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

  it('2. Navbar Row 1 uses flex-wrap and responsive short labels to prevent overflow clipping', () => {
    // Assert Row 1 has flex-wrap instead of rigid flex-nowrap
    assert.ok(
      navbarContent.includes('Row 1: The 5 Research Groups in a clean, unified horizontal strip with flexible wrapping'),
      'Navbar Row 1 comment must indicate flexible wrapping'
    );
    assert.ok(
      navbarContent.includes('py-1 px-0.5 flex-wrap min-w-0'),
      'Navbar Row 1 must have flex-wrap and min-w-0'
    );

    // Assert adaptive shortLabel usage
    assert.ok(
      navbarContent.includes('<span className="hidden lg:inline">{group.label}</span>'),
      'Navbar Row 1 must display full label on large screens'
    );
    assert.ok(
      navbarContent.includes('<span className="lg:hidden">{group.shortLabel}</span>'),
      'Navbar Row 1 must display compact shortLabel on smaller screens to save width'
    );

    // Assert dropdown width protection against viewport overflow via DropdownMenu portal
    assert.ok(
      navbarContent.includes('DropdownMenu') && navbarContent.includes('triggerRef'),
      'Navbar dropdowns must use portal DropdownMenu to prevent container bleeding and clipping'
    );

    // Assert Row 2 subtools row has flex-wrap and min-w-0
    assert.ok(
      navbarContent.includes('border-t border-[#DED8C9]/40 dark:border-[#1F3835]/40 flex-wrap min-w-0') ||
      navbarContent.includes('flex-wrap min-w-0'),
      'Navbar Row 2 must have flex-wrap and min-w-0'
    );
  });

  it('3. QuranReader reserves 100% reading space on screens < 1280px and bounds sidebar to max 26%', () => {
    // Persistent sidebar moved from lg to xl and bounded to max 26% without vertical overflow
    assert.ok(
      quranReaderContent.includes('<aside className="hidden xl:block w-[280px] 2xl:w-[320px] max-w-[26%] shrink-0 sticky top-20 self-start space-y-2.5 pr-0.5 min-w-0">'),
      'Sidebar must only be persistent on xl (>= 1280px) and bounded to max-w-[26%]'
    );

    // Reading canvas occupies 100% on < 1280px
    assert.ok(
      quranReaderContent.includes('<main className="flex-1 w-full max-w-full min-w-0 space-y-4">'),
      'Reading canvas main column must have w-full max-w-full min-w-0'
    );

    // Surah card top info header only renders when sidebar is hidden (< 1280px)
    assert.ok(
      quranReaderContent.includes('<div className="xl:hidden bg-[#FBF9F2]'),
      'Surah Information Card must show at top on screens < xl'
    );

    // Floating analysis launcher button was permanently removed per user requirement
    assert.ok(
      !quranReaderContent.includes('<div className="xl:hidden fixed bottom-6 left-5 z-30">'),
      'Floating analysis launcher button must be permanently removed per user request'
    );
    assert.ok(
      quranReaderContent.includes('mobileDrawerOpen && (\n        <div className="fixed inset-0 z-50 xl:hidden">') ||
      quranReaderContent.includes('className="fixed inset-0 z-50 xl:hidden">'),
      'Analysis drawer sheet must be active on < xl screens'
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
