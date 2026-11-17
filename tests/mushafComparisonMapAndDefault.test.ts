import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuranSurahCorpus, SurahData } from '../src/types';
import { analyzeSurahDivergence, resolveAyahSelection } from '../src/utils/mushafVerseDiff';
import { MushafShiftRibbon } from '../src/components/MushafShiftRibbon';

describe('Mushaf Comparison Room: Default 114-Surah Scope & Map Navigation Regression Suite', () => {
  const rootDir = process.cwd();
  const kufiCorpus: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8')
  );
  const madaniCorpus: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
  );
  const kufiSurahs: SurahData[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/surahs.json'), 'utf8')
  );
  const madaniSurahs: SurahData[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/madani/surahs_madani.json'), 'utf8')
  );

  test('1. Default state opens with all 114 surahs unfiltered and preserves diff/same categories', () => {
    const labSource = fs.readFileSync(
      path.resolve(rootDir, 'src/components/MushafComparisonLab.tsx'),
      'utf8'
    );

    assert.match(
      labSource,
      /useState<'all' \| 'diff' \| 'same'>\('all'\)/,
      'MushafComparisonLab must default filterMode to "all" (114 surahs)'
    );

    const comparisonList = kufiSurahs.map((kSurah, idx) => {
      const mSurah = madaniSurahs[idx];
      const ayahDiff = mSurah.totalAyahs - kSurah.totalAyahs;
      return {
        number: kSurah.number,
        isDifferent: ayahDiff !== 0,
      };
    });

    const allCount = comparisonList.length;
    const diffCount = comparisonList.filter(s => s.isDifferent).length;
    const sameCount = comparisonList.filter(s => !s.isDifferent).length;

    assert.strictEqual(allCount, 114, 'Default "all" list must include all 114 surahs');
    assert.strictEqual(diffCount, 50, '"diff" category must continue to contain 50 differing surahs');
    assert.strictEqual(sameCount, 64, '"same" category must continue to contain 64 identical-count surahs');
    assert.strictEqual(diffCount + sameCount, 114);
  });

  test('2. Short surah map resolution: Al-Fatihah (1) & Quraysh (106, Madani > Kufi)', () => {
    // Al-Fatihah: 7 Kufi vs 7 Madani (Basmalah 1 uncounted in Madani; Kufi 7 split into Madani 6 & 7)
    const s1Analysis = analyzeSurahDivergence(1, kufiCorpus[0].ayahs, madaniCorpus[0].ayahs);
    const s1Ribbon = renderToStaticMarkup(
      React.createElement(MushafShiftRibbon, {
        analysis: s1Analysis,
        highlightedAyah: 4,
        onSelectAyah: () => {},
        onJumpNextDiff: () => {},
        onJumpPrevDiff: () => {},
      })
    );
    assert.ok(s1Ribbon.includes('data-ribbon-ayah="1"'));
    assert.ok(s1Ribbon.includes('data-ribbon-ayah="4"'));
    assert.ok(s1Ribbon.includes('data-ribbon-ayah="7"'));

    const f1 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 1 }, s1Analysis)!;
    assert.deepStrictEqual(f1.selectedKufiAyahs, [1]);
    assert.deepStrictEqual(f1.selectedMadaniAyahs, []);

    const f4 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 4 }, s1Analysis)!;
    assert.deepStrictEqual(f4.selectedKufiAyahs, [4]);
    assert.deepStrictEqual(f4.selectedMadaniAyahs, [3]);

    const f7 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 7 }, s1Analysis)!;
    assert.deepStrictEqual(f7.selectedKufiAyahs, [7]);
    assert.deepStrictEqual(f7.selectedMadaniAyahs, [6, 7]);

    // Quraysh (106): 4 Kufi vs 5 Madani — dot 5 must carry data-ribbon-mushaf="madani"
    const s106Analysis = analyzeSurahDivergence(106, kufiCorpus[105].ayahs, madaniCorpus[105].ayahs);
    const s106Ribbon = renderToStaticMarkup(
      React.createElement(MushafShiftRibbon, {
        analysis: s106Analysis,
        highlightedAyah: null,
        onSelectAyah: () => {},
        onJumpNextDiff: () => {},
        onJumpPrevDiff: () => {},
      })
    );
    assert.ok(s106Ribbon.includes('data-ribbon-ayah="5" data-ribbon-mushaf="madani"'));
    const q5 = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: 5 }, s106Analysis)!;
    assert.deepStrictEqual(q5.selectedMadaniAyahs, [5]);
    assert.deepStrictEqual(q5.selectedKufiAyahs, [4]);
  });

  test('3. Long surah Al-Baqarah (2): exact ayah identity at start, middle, end, verse-breaks & diffs', () => {
    const s2Analysis = analyzeSurahDivergence(2, kufiCorpus[1].ayahs, madaniCorpus[1].ayahs);
    const ribbonHtml = renderToStaticMarkup(
      React.createElement(MushafShiftRibbon, {
        analysis: s2Analysis,
        highlightedAyah: 250,
        onSelectAyah: () => {},
        onJumpNextDiff: () => {},
        onJumpPrevDiff: () => {},
      })
    );

    // Every ayah 1..286 must be rendered with exact 1-based ayah number (not 0-based array index)
    for (const num of [1, 2, 3, 9, 140, 199, 200, 201, 202, 250, 255, 285, 286]) {
      assert.ok(
        ribbonHtml.includes(`data-ribbon-ayah="${num}"`),
        `Al-Baqarah ribbon must contain exact ayah ${num}`
      );
    }

    // Start (merged Kufi 1+2 -> Madani 1, shifted Kufi 3 -> Madani 2, reading diff Kufi 9 -> Madani 8)
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 1 }, s2Analysis)!.selectedMadaniAyahs,
      [1]
    );
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 2 }, s2Analysis)!.selectedMadaniAyahs,
      [1]
    );
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 9 }, s2Analysis)!.selectedMadaniAyahs,
      [8]
    );

    // Middle (lexical diff 140 -> 139; verse-break cluster 200..202 -> 199, 199, 200)
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 140 }, s2Analysis)!.selectedMadaniAyahs,
      [139]
    );
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 200 }, s2Analysis)!.selectedMadaniAyahs,
      [199]
    );
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 201 }, s2Analysis)!.selectedMadaniAyahs,
      [199]
    );
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 202 }, s2Analysis)!.selectedMadaniAyahs,
      [200]
    );

    // End (250 -> 248, split 255 -> [253, 254], final ayah 286 -> 285)
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 250 }, s2Analysis)!.selectedMadaniAyahs,
      [248]
    );
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 255 }, s2Analysis)!.selectedMadaniAyahs,
      [253, 254]
    );
    assert.deepStrictEqual(
      resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 286 }, s2Analysis)!.selectedMadaniAyahs,
      [285]
    );
  });

  test('4. Surah 5 Al-Ma\'idah (120 Kufi vs 122 Madani): Madani-only dots pass exact Madani identity', () => {
    const s5Analysis = analyzeSurahDivergence(5, kufiCorpus[4].ayahs, madaniCorpus[4].ayahs);
    const ribbonHtml = renderToStaticMarkup(
      React.createElement(MushafShiftRibbon, {
        analysis: s5Analysis,
        highlightedAyah: null,
        onSelectAyah: () => {},
        onJumpNextDiff: () => {},
        onJumpPrevDiff: () => {},
      })
    );

    assert.ok(ribbonHtml.includes('data-ribbon-ayah="120" data-ribbon-mushaf="kufi"'));
    assert.ok(ribbonHtml.includes('data-ribbon-ayah="121" data-ribbon-mushaf="madani"'));
    assert.ok(ribbonHtml.includes('data-ribbon-ayah="122" data-ribbon-mushaf="madani"'));

    const m121 = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: 121 }, s5Analysis)!;
    assert.deepStrictEqual(m121.selectedMadaniAyahs, [121]);
    assert.deepStrictEqual(m121.selectedKufiAyahs, [119]);

    const m122 = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: 122 }, s5Analysis)!;
    assert.deepStrictEqual(m122.selectedMadaniAyahs, [122]);
    assert.deepStrictEqual(m122.selectedKufiAyahs, [120]);
  });

  test('5. Navigation architecture prevents zoom-mismatch overshoot, smooth-scroll race, and stale-DOM jumps', () => {
    const labSource = fs.readFileSync(
      path.resolve(rootDir, 'src/components/MushafComparisonLab.tsx'),
      'utf8'
    );

    // Must use offsetTop walking inside relative containers (zoom-immune) and instant scroll
    assert.ok(labSource.includes('getLayoutOffsetTopInContainer'));
    assert.ok(labSource.includes("behavior: 'instant'"));
    assert.ok(!labSource.includes('overflow-y-auto max-h-[640px] scroll-smooth'));
    // Must queue scroll jump until after React commits filter/selection/surah changes
    assert.ok(labSource.includes('pendingScrollJump'));
  });

  test('6. Differences view ("عرض الفروق") renders inside independent shared Modal without Popover or inline layout displacement', () => {
    const labSource = fs.readFileSync(
      path.resolve(rootDir, 'src/components/MushafComparisonLab.tsx'),
      'utf8'
    );

    assert.ok(labSource.includes("import { Modal } from './overlay/Modal'"));
    assert.ok(!labSource.includes('Popover'), 'MushafComparisonLab must not use Popover for verse diffs');
    assert.ok(labSource.includes('id="mushaf-verse-diffs-modal"'));

    // Ensure MushafVerseAnalysisCard appears only once (inside Modal) and not duplicated in flow
    const cardOccurrences = labSource.match(/<MushafVerseAnalysisCard\b/g) || [];
    assert.strictEqual(cardOccurrences.length, 1, 'MushafVerseAnalysisCard must not be duplicated');

    const modalIndex = labSource.indexOf('id="mushaf-verse-diffs-modal"');
    const cardIndex = labSource.indexOf('<MushafVerseAnalysisCard');
    const canvasIndex = labSource.indexOf('id="mushaf-dual-reading-canvas"');
    assert.ok(modalIndex > 0 && cardIndex > modalIndex && cardIndex < canvasIndex);
  });
});
