import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  COMPARATOR_PALETTE,
  MAX_COMPARATOR_SURAHS,
  syncSurahColorMap,
  getSurahPalette,
  swapComparatorPair,
  applyBarPairUpdate,
  changeComparatorSurahAt,
  adjustBarPairOnRemove,
  resolveInitialSurahIds,
  buildLettersComparisonData,
} from '../src/utils/comparatorHelpers';
import { SurahComparator } from '../src/components/SurahComparator';
import { LetterComparisonBarChart } from '../src/components/LetterComparisonBarChart';
import { ThemeProvider } from '../src/context/ThemeContext';
import { StatisticalStandardsProvider } from '../src/context/StatisticalStandardsContext';
import { QuranCorpusProvider } from '../src/context/QuranCorpusContext';
import { ToolGuideProvider } from '../src/context/ToolGuideContext';
import { OverlayProvider } from '../src/components/overlay/OverlayContext';
import { formatSurahName } from '../src/utils/arabic';
import type { LetterStatsData, SurahData } from '../src/types';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const kufiSurahs = require(path.join(ROOT, 'src/data/surahs_fatihah.json')) as SurahData[];
const kufiLetterStats = require(path.join(ROOT, 'src/data/letterStats_fatihah.json')) as LetterStatsData;

function renderWithProviders(element: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(
      ThemeProvider,
      null,
      React.createElement(
        StatisticalStandardsProvider,
        null,
        React.createElement(
          QuranCorpusProvider,
          null,
          React.createElement(
            ToolGuideProvider,
            null,
            React.createElement(OverlayProvider, null, element)
          )
        )
      )
    )
  ).replace(/<!-- -->/g, '');
}

// =============================================================================
// 1. ATOMIC DUAL-SURAH UPDATES IN BAR CHART & COMPARATOR
// =============================================================================

test('Fix 1: swapComparatorPair & applyBarPairUpdate execute atomically with zero duplicate or dropped Surahs', () => {
  // Swapping [1, 112] -> [112, 1] atomically
  const swapped = swapComparatorPair([1, 112], 0, 1);
  assert.deepEqual(swapped, [112, 1]);
  assert.equal(new Set(swapped).size, 2);

  // Applying a preset pair (55, 56) over [1, 2] replaces both slots atomically
  const presetOverTwo = applyBarPairUpdate([1, 2], 0, 1, 55, 56);
  assert.deepEqual(presetOverTwo, [55, 56]);
  assert.equal(new Set(presetOverTwo).size, 2);

  // Applying preset pair when one or both Surahs already exist in other slots of a 7-surah list
  // Must NEVER create duplicate Surahs across slots
  const sevenIds = [40, 41, 42, 43, 44, 45, 46];
  const presetFromOtherSlots = applyBarPairUpdate(sevenIds, 0, 1, 44, 46);
  assert.equal(presetFromOtherSlots[0], 44);
  assert.equal(presetFromOtherSlots[1], 46);
  assert.equal(presetFromOtherSlots.length, 7);
  assert.equal(new Set(presetFromOtherSlots).size, 7, 'Must never duplicate any Surah ID');

  // Swapping non-adjacent indices inside a 5-surah bar pair [1, 3]
  const swappedBarPair = applyBarPairUpdate([1, 18, 36, 55, 112], 1, 3, 55, 18);
  assert.deepEqual(swappedBarPair, [1, 55, 36, 18, 112]);
  assert.equal(new Set(swappedBarPair).size, 5);

  // Rejecting invalid self-pair (same Surah in both A and B)
  assert.deepEqual(applyBarPairUpdate([1, 2], 0, 1, 5, 5), [1, 2]);

  // Single-slot change to a Surah already in another slot swaps cleanly instead of duplicating
  assert.deepEqual(changeComparatorSurahAt([1, 2, 3], 0, 3), [3, 2, 1]);
});

test('Fix 1: LetterComparisonBarChart routes swap & presets atomically via onPairChange without stale sequential overwrites', () => {
  const barChartSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/LetterComparisonBarChart.tsx'),
    'utf-8'
  );
  const comparatorSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/SurahComparator.tsx'),
    'utf-8'
  );

  // Bar chart must route swap & presets through handleSelectPair -> onPairChange
  assert.ok(barChartSrc.includes('onPairChange?: (surahA: number, surahB: number) => void;'));
  assert.ok(barChartSrc.includes('handleSelectPair(pair.a, pair.b)'));
  assert.ok(barChartSrc.includes('handleSelectPair(surahBNum, surahANum)'));
  // Ensure old double-update on PRESET_PAIRS is gone
  assert.equal(
    /handleUpdateA\(pair\.a\);\s*handleUpdateB\(pair\.b\);/.test(barChartSrc),
    false,
    'Preset pairs must not emit two separate closure-dependent updates'
  );

  // SurahComparator passes atomic onPairChange handler to LetterComparisonBarChart
  assert.ok(
    comparatorSrc.includes('onPairChange={(newA, newB) => handleChangePair(safeIdxA, safeIdxB, newA, newB)}')
  );

  // Verify rendering LetterComparisonBarChart recalculates table & KPI metrics cleanly for different pairs
  const htmlAlFatihahIkhlas = renderWithProviders(
    React.createElement(LetterComparisonBarChart, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
      surahANum: 1,
      surahBNum: 112,
      hideSurahSelectors: true,
    })
  );
  const htmlSwappedIkhlasFatihah = renderWithProviders(
    React.createElement(LetterComparisonBarChart, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
      surahANum: 112,
      surahBNum: 1,
      hideSurahSelectors: true,
    })
  );

  const fatihahName = formatSurahName(kufiSurahs[0].name);
  const ikhlasName = formatSurahName(kufiSurahs[111].name);
  assert.ok(htmlAlFatihahIkhlas.includes(`(أ) ${fatihahName} (#1)`));
  assert.ok(htmlAlFatihahIkhlas.includes(`(ب) ${ikhlasName} (#112)`));
  assert.ok(htmlSwappedIkhlasFatihah.includes(`(أ) ${ikhlasName} (#112)`));
  assert.ok(htmlSwappedIkhlasFatihah.includes(`(ب) ${fatihahName} (#1)`));
});

// =============================================================================
// 2. IDENTITY-BOUND 7-SURAH COLOR PALETTE + BAR CHART SYNCHRONIZATION
// =============================================================================

test('Fix 2: 7 Surahs preserve identity-bound palette colors after middle deletion and reordering without collisions', () => {
  const hawameem = [40, 41, 42, 43, 44, 45, 46];
  const initialMap = syncSurahColorMap(hawameem, {});

  // All 7 get distinct palette indices 0..6
  assert.equal(Object.keys(initialMap).length, 7);
  assert.equal(new Set(Object.values(initialMap)).size, 7);
  const color43Before = getSurahPalette(43, initialMap).id;
  const color46Before = getSurahPalette(46, initialMap).id;
  const color40Before = getSurahPalette(40, initialMap).id;
  const color41Before = getSurahPalette(41, initialMap).id;

  // Delete middle surah (42)
  const afterDelete = hawameem.filter(id => id !== 42);
  const mapAfterDelete = syncSurahColorMap(afterDelete, initialMap);

  assert.equal(getSurahPalette(43, mapAfterDelete).id, color43Before, 'Surah 43 must keep its exact palette color after deleting earlier surah 42');
  assert.equal(getSurahPalette(46, mapAfterDelete).id, color46Before, 'Surah 46 must keep its exact palette color after deleting earlier surah 42');

  // Reorder / swap slots [0] and [5] ([40..46] -> [46, 41, 43, 44, 45, 40])
  const afterSwap = swapComparatorPair(afterDelete, 0, 5);
  const mapAfterSwap = syncSurahColorMap(afterSwap, mapAfterDelete);
  assert.equal(getSurahPalette(40, mapAfterSwap).id, color40Before, 'Surah 40 keeps its identity color after swap');
  assert.equal(getSurahPalette(46, mapAfterSwap).id, color46Before, 'Surah 46 keeps its identity color after swap');
  assert.equal(getSurahPalette(41, mapAfterSwap).id, color41Before, 'Surah 41 keeps its identity color after swap');

  // Add a new 7th Surah (114): gets the freed color slot without shifting any existing 6 Surahs
  const afterReAdd = [...afterSwap, 114];
  const mapAfterReAdd = syncSurahColorMap(afterReAdd, mapAfterSwap);
  assert.equal(new Set(afterReAdd.map(id => getSurahPalette(id, mapAfterReAdd).id)).size, 7);
  assert.equal(getSurahPalette(43, mapAfterReAdd).id, color43Before);
  assert.equal(getSurahPalette(114, mapAfterReAdd).id, getSurahPalette(42, initialMap).id);

  // Bar pair indices remain valid & track remaining Surahs when removing an earlier index
  assert.deepEqual(adjustBarPairOnRemove([1, 5], 2, 6), [1, 4]);
  assert.deepEqual(adjustBarPairOnRemove([0, 2], 2, 5), [0, 1]);
});

test('Fix 2: Embedded LetterComparisonBarChart reflects exact assigned paletteA & paletteB while standalone preserves defaults', () => {
  const customPalA = COMPARATOR_PALETTE[2]; // sage (#426152 / #5B7B6B)
  const customPalB = COMPARATOR_PALETTE[6]; // plum (#5C3857 / #734B6D)

  const embeddedHtml = renderWithProviders(
    React.createElement(LetterComparisonBarChart, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
      surahANum: 18,
      surahBNum: 55,
      paletteA: customPalA,
      paletteB: customPalB,
      hideSurahSelectors: true,
    })
  );

  // Assigned sage & plum classes must appear on banner badges, KPIs, legend, and table
  assert.ok(embeddedHtml.includes(customPalA.dot), 'Embedded bar chart must use paletteA dot class');
  assert.ok(embeddedHtml.includes(customPalB.dot), 'Embedded bar chart must use paletteB dot class');
  assert.ok(embeddedHtml.includes(customPalA.textLight), 'Embedded bar chart must use paletteA text class');
  assert.ok(embeddedHtml.includes(customPalB.textLight), 'Embedded bar chart must use paletteB text class');
  assert.ok(embeddedHtml.includes(customPalA.bgBadgeLight), 'Embedded bar chart must use paletteA badge class');
  assert.ok(embeddedHtml.includes(customPalB.bgBadgeLight), 'Embedded bar chart must use paletteB badge class');

  // Standalone usage without palette props defaults cleanly to COMPARATOR_PALETTE[0] & [1] (teal & gold)
  const standaloneHtml = renderWithProviders(
    React.createElement(LetterComparisonBarChart, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
    })
  );
  assert.ok(standaloneHtml.includes(COMPARATOR_PALETTE[0].dot));
  assert.ok(standaloneHtml.includes(COMPARATOR_PALETTE[1].dot));
  assert.equal(standaloneHtml.includes(customPalB.dot), false);
});

// =============================================================================
// 3. EXPLICIT COMPARATOR RESET ACTION
// =============================================================================

test('Fix 3: Comparator exposes an explicit reset action that restores initial selection without altering external state', () => {
  const html = renderWithProviders(
    React.createElement(SurahComparator, {
      surahs: kufiSurahs,
      letterStats: kufiLetterStats,
      initialSurahIds: [40, 41, 42, 43, 44, 45, 46],
      onSelectSurah: () => {},
    })
  );

  assert.ok(html.includes('id="comparator-reset-button"'), 'Explicit comparator reset button must render');
  assert.ok(html.includes('إعادة ضبط المقارنة'), 'Comparator reset button must have clear Arabic label');
  assert.equal(MAX_COMPARATOR_SURAHS, 7);

  // Verify resolveInitialSurahIds returns default [1, 2] or capped initialSurahIds
  assert.deepEqual(resolveInitialSurahIds(undefined, 1, 2), [1, 2]);
  assert.deepEqual(resolveInitialSurahIds([40, 41, 42, 43, 44, 45, 46, 47]), [40, 41, 42, 43, 44, 45, 46]);

  // Verify SurahComparator reset handler clears comparator state only and never touches Mushaf or StatisticalStandard
  const comparatorSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/SurahComparator.tsx'),
    'utf-8'
  );
  const resetMatch = comparatorSrc.match(/const handleResetComparator = \(\) => \{[\s\S]*?\n  \};/);
  assert.ok(resetMatch, 'handleResetComparator must exist in SurahComparator.tsx');
  const resetBody = resetMatch[0];
  assert.ok(resetBody.includes('setSelectedIds(initialList)'));
  assert.ok(resetBody.includes('setSurahColorMap(syncSurahColorMap(initialList, {}))'));
  assert.ok(resetBody.includes('setBarPairIndices([0, 1])'));
  assert.equal(resetBody.includes('setActiveMushaf'), false, 'Comparator reset must not mutate activeMushaf');
  assert.equal(resetBody.includes('setActiveProfileId'), false, 'Comparator reset must not mutate statistical standard');
  assert.equal(resetBody.includes('setLexicalOptions'), false, 'Comparator reset must not override independent lexical filters');
});

// =============================================================================
// 4. USEMEMO DEPENDENCY COMPLETENESS (activeLetters IN lettersComparisonData)
// =============================================================================

test('Fix 4: lettersComparisonData useMemo includes activeLetters and recomputes when alphabet changes', () => {
  const comparatorSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/SurahComparator.tsx'),
    'utf-8'
  );
  assert.ok(
    /buildLettersComparisonData\([\s\S]*?\}, \[selectedSurahs, activeLetters, sortOption, letterSearch\]\)/.test(
      comparatorSrc
    ),
    'lettersComparisonData useMemo dependency array must include activeLetters'
  );

  // Behavioral check: changing activeLetters from 28 letters to 29 letters (adding standalone hamza 'ء') updates rows
  const selected = [kufiSurahs[0], kufiSurahs[111]];
  const letters28 = kufiLetterStats.letters;
  const letters29 = [...letters28, 'ء'];

  const rows28 = buildLettersComparisonData({
    activeLetters: letters28,
    selectedSurahs: selected,
    sortOption: 'alphabet',
    letterSearch: '',
  });
  const rows29 = buildLettersComparisonData({
    activeLetters: letters29,
    selectedSurahs: selected,
    sortOption: 'alphabet',
    letterSearch: '',
  });

  assert.equal(rows28.length, letters28.length);
  assert.equal(rows29.length, letters28.length + 1);
  assert.equal(rows29.some(r => r.letter === 'ء'), true);
});
