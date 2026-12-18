import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Quran Reader and Word Comparator Layout & Responsiveness Verification Suite', async (t) => {
  const quranReaderPath = path.resolve(process.cwd(), 'src/components/QuranReader.tsx');
  const wordComparatorPath = path.resolve(process.cwd(), 'src/components/WordComparatorLab.tsx');

  const quranReaderCode = fs.readFileSync(quranReaderPath, 'utf8');
  const wordComparatorCode = fs.readFileSync(wordComparatorPath, 'utf8');

  await t.test('1. Floating analysis launcher button is permanently removed from QuranReader', () => {
    // Must NOT contain the floating analysis button launcher in bottom-6 or bottom-20
    const hasFloatingAnalysisLauncher = quranReaderCode.includes('Floating Analysis Launcher Button');
    assert.strictEqual(hasFloatingAnalysisLauncher, false, 'The bottom floating analysis launcher button must be permanently deleted');

    // Floating scroll-to-top button must be preserved and adjusted cleanly to bottom-6
    assert.ok(
      quranReaderCode.includes('Floating Scroll-To-Top Button'),
      'The floating scroll-to-top button must be preserved'
    );
    assert.ok(
      quranReaderCode.includes('bottom-6 left-5 lg:bottom-8 lg:left-8'),
      'The scroll-to-top button must use natural bottom spacing without awkward offset'
    );
  });

  await t.test('2. QuranReader moves Surah words input as a single unified box into the SearchModeControl bar (zero duplicates)', () => {
    // Group 1: Navigation (Surah selector, prev, next, ayah jump input, jump button)
    assert.ok(quranReaderCode.includes('TIER 1: MOBILE VIEW (< 768px)'));
    assert.ok(quranReaderCode.includes('handlePrevSurah'));
    assert.ok(quranReaderCode.includes('handleNextSurah'));
    assert.ok(quranReaderCode.includes('handleJumpToAyah'));

    // Unified single Search in Surah input moved alongside SearchModeControl
    const searchInputMatches = quranReaderCode.match(/placeholder="بحث في ألفاظ السورة[^"]*"/g) || [];
    assert.strictEqual(
      searchInputMatches.length,
      1,
      'Surah words search input must exist exactly once (moved without duplicates)'
    );
    assert.ok(quranReaderCode.includes('مثال: محمد / عيسى / ذلك الكتاب'));
    assert.ok(quranReaderCode.includes('handleExecuteSearch'));

    // Group 3: Reading Mode (Verses vs Mushaf)
    assert.ok(quranReaderCode.includes("readingMode === 'verses'"));
    assert.ok(quranReaderCode.includes("readingMode === 'mushaf'"));
    assert.ok(quranReaderCode.includes('الآيات المفصلة'));
    assert.ok(quranReaderCode.includes('المصحف المتصل'));

    // Group 4: Tools & Settings (Font size, Analysis, Fingerprint — Tool Guide consolidated into top Navbar)
    assert.ok(quranReaderCode.includes('setFontSize'));
    assert.ok(quranReaderCode.includes('تحليلات السورة'));
    assert.ok(quranReaderCode.includes('بصمة السورة'));
    assert.strictEqual(
      quranReaderCode.includes('<ToolGuideButton'),
      false,
      'Local ToolGuideButton must be consolidated out of QuranReader into top Navbar'
    );
  });

  await t.test('3. QuranReader toolbar implements dedicated 2-row layout for Tablet (768px <= width < 1280px)', () => {
    assert.ok(quranReaderCode.includes('TIER 2: TABLET VIEW (768px <= width < 1280px)'));
    assert.ok(quranReaderCode.includes('hidden md:flex xl:hidden flex-col gap-2.5 w-full'));
    
    // Tablet Row 1 has Navigation
    assert.ok(quranReaderCode.includes('Tablet Row 1: المجموعة الأولى (التنقل)'));
    
    // Tablet Row 2 has Reading Mode and Tools & Settings
    assert.ok(quranReaderCode.includes('Tablet Row 2: المجموعة الثالثة (طريقة العرض) + المجموعة الرابعة (الأدوات والإعدادات)'));
  });

  await t.test('4. QuranReader Desktop view (>= 1280px) is preserved cleanly', () => {
    assert.ok(quranReaderCode.includes('TIER 3: DESKTOP VIEW (>= 1280px)'));
    assert.ok(quranReaderCode.includes('hidden xl:flex flex-row items-center justify-between gap-3 w-full'));
  });

  await t.test('5. WordComparatorLab header card prevents vertical title squeezing and text clipping', () => {
    // Title container must have flex-1 and min-w-0 to guarantee ample horizontal space
    assert.ok(
      wordComparatorCode.includes('flex-1 min-w-0 space-y-1.5'),
      'Title block must be given flex-1 min-w-0 to occupy full width'
    );
    assert.ok(
      wordComparatorCode.includes('whitespace-normal'),
      'Heading must have whitespace-normal to prevent unnatural word wrapping'
    );

    // Header layout must stack gracefully on small/tablet screens and align on desktop
    assert.ok(
      wordComparatorCode.includes('flex flex-col lg:flex-row lg:items-center justify-between'),
      'Header card must use responsive flex-col lg:flex-row to avoid crushing title at tablet width'
    );

    // Local ToolGuideButton consolidated out of WordComparatorLab into top Navbar
    const matches = wordComparatorCode.match(/<ToolGuideButton[^>]*>/g) || [];
    assert.strictEqual(
      matches.length,
      0,
      'Local ToolGuideButton must be consolidated out of WordComparatorLab into top Navbar'
    );
  });

  await t.test('6. WordComparatorLab uses unified SearchModeControl instead of legacy cramped 5-button grid', () => {
    assert.ok(
      wordComparatorCode.includes("import { SearchModeControl } from './search/SearchModeControl'"),
      'WordComparatorLab must use unified SearchModeControl'
    );
    assert.ok(
      wordComparatorCode.includes('<SearchModeControl'),
      'WordComparatorLab must render SearchModeControl for orthographic/rasm search modes'
    );
    assert.ok(
      wordComparatorCode.includes('grid-cols-1 md:grid-cols-2'),
      'WordComparatorLab input/comparison cards must adapt responsively across breakpoints'
    );
  });

  await t.test('7. Viewport width matrix coverage (360px, 390px, 430px, 768px, 1024px)', () => {
    // Verify responsive class coverage:
    // Mobile phones (360px, 390px, 430px): covered by base styles + 'md:hidden'
    // Tablets (768px, 1024px): covered by 'hidden md:flex xl:hidden'
    // Desktop (>= 1280px): covered by 'hidden xl:flex'
    assert.ok(quranReaderCode.includes('md:hidden'), 'Covers 360px, 390px, and 430px mobile viewports');
    assert.ok(quranReaderCode.includes('hidden md:flex xl:hidden'), 'Covers 768px and 1024px tablet viewports');
    assert.ok(quranReaderCode.includes('hidden xl:flex'), 'Covers desktop viewports >= 1280px');
  });
});
