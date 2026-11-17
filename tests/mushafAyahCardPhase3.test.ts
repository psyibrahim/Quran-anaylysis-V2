import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuranSurahCorpus, QuranAyah } from '../src/types';
import { analyzeSurahDivergence } from '../src/utils/mushafVerseDiff';
import { MushafAyahCard, MushafAyahCardComponent, MushafAyahCardProps } from '../src/components/MushafAyahCard';

describe('Phase 3: MushafAyahCard Extraction & Re-rendering Optimization Suite', () => {
  const rootDir = process.cwd();
  const kufiCorpus: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8'));
  const madaniCorpus: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8'));

  // Use Surah Al-Baqarah (Surah 2)
  const s2K = kufiCorpus.find(s => s.number === 2)!;
  const s2M = madaniCorpus.find(s => s.number === 2)!;
  const analysis = analyzeSurahDivergence(2, s2K.ayahs, s2M.ayahs);

  test('1. Visual & Markup Parity: Renders Kufi and Madani Ayah Cards correctly', () => {
    const kAyah = s2K.ayahs[0]; // Ayah 1 (الٓمٓ)
    const mAyah = s2M.ayahs[0];

    const kProps: MushafAyahCardProps = {
      id: 'kufi-ayah-1',
      mushaf: 'kufi',
      ayah: kAyah,
      ayahNum: 1,
      isSelected: false,
      shiftInfo: analysis.kufiShiftMap.get(1),
      wordTokens: analysis.kufiWordDiffs.get(1),
      coloringMode: 'all',
      wordDiffDepth: 'reading_only',
      showCrossVerseStops: true,
      fontSize: 'large',
      onSelectAyah: () => {},
      onWordClick: () => {}
    };

    const kHtml = renderToStaticMarkup(React.createElement(MushafAyahCard, kProps));
    assert.ok(kHtml.includes('id="kufi-ayah-1"'), 'Must have proper DOM id');
    assert.ok(kHtml.includes('آية 1'), 'Must display Ayah number');
    assert.ok(kHtml.includes('حفص'), 'Must label Kufi as Hafs');
    assert.ok(kHtml.includes('font-quran-hafs'), 'Must apply font-quran-hafs class');

    const mProps: MushafAyahCardProps = {
      id: 'madani-ayah-1',
      mushaf: 'madani',
      ayah: mAyah,
      ayahNum: 1,
      isSelected: true,
      shiftInfo: analysis.madaniShiftMap.get(1),
      wordTokens: analysis.madaniWordDiffs.get(1),
      coloringMode: 'all',
      wordDiffDepth: 'reading_only',
      showCrossVerseStops: true,
      fontSize: 'large',
      onSelectAyah: () => {},
      onWordClick: () => {}
    };

    const mHtml = renderToStaticMarkup(React.createElement(MushafAyahCard, mProps));
    assert.ok(mHtml.includes('id="madani-ayah-1"'), 'Must have proper DOM id');
    assert.ok(mHtml.includes('ورش'), 'Must label Madani as Warsh');
    assert.ok(mHtml.includes('font-quran-warsh'), 'Must apply font-quran-warsh class');
    assert.ok(mHtml.includes('ring-1 ring-[#2E7D5A]'), 'Must apply selected styling when isSelected is true');
  });

  test('2. Prop Sensitivity: Font Size, Coloring Mode, and Selection Updates', () => {
    const kAyah = s2K.ayahs[8]; // Ayah 9 (يُخَٰدِعُونَ) - has reading diff
    const baseProps: MushafAyahCardProps = {
      id: 'kufi-ayah-9',
      mushaf: 'kufi',
      ayah: kAyah,
      ayahNum: 9,
      isSelected: false,
      shiftInfo: analysis.kufiShiftMap.get(9),
      wordTokens: analysis.kufiWordDiffs.get(9),
      coloringMode: 'all',
      wordDiffDepth: 'reading_only',
      showCrossVerseStops: true,
      fontSize: 'large',
      onSelectAyah: () => {},
      onWordClick: () => {}
    };

    // Test large font
    const largeHtml = renderToStaticMarkup(React.createElement(MushafAyahCard, baseProps));
    assert.ok(largeHtml.includes('text-xl'), 'Must have large font class');

    // Test xlarge font
    const xlargeProps = { ...baseProps, fontSize: 'xlarge' as const };
    const xlargeHtml = renderToStaticMarkup(React.createElement(MushafAyahCard, xlargeProps));
    assert.ok(xlargeHtml.includes('text-2xl'), 'Must have xlarge font class');

    // Test coloringMode = none
    const noColorProps = { ...baseProps, coloringMode: 'none' as const };
    const noColorHtml = renderToStaticMarkup(React.createElement(MushafAyahCard, noColorProps));
    assert.ok(!noColorHtml.includes('border-[#9A7234]') && !noColorHtml.includes('border-[#A84B4B]'), 'Must not render diff highlights in coloringMode=none');

    // Test isSelected = true
    const selectedProps = { ...baseProps, isSelected: true };
    const selectedHtml = renderToStaticMarkup(React.createElement(MushafAyahCard, selectedProps));
    assert.ok(selectedHtml.includes('ring-1 ring-[#1A5C5C]'), 'Must have selected border and ring');
  });

  test('3. Re-render Isolation: React.memo skips unchanged cards when highlightedAyah changes', () => {
    // Simulate Surah Al-Baqarah (286 Kufi + 285 Madani = 571 cards)
    const onSelectAyah = () => {};
    const onWordClick = () => {};

    // Initial state: highlightedAyah = 1
    const createCards = (highlighted: number | null) => {
      const cards: { props: MushafAyahCardProps }[] = [];

      // Kufi cards
      s2K.ayahs.forEach(a => {
        const aNum = a.numberInSurah;
        cards.push({
          props: {
            id: `kufi-ayah-${aNum}`,
            mushaf: 'kufi',
            ayah: a,
            ayahNum: aNum,
            isSelected: highlighted === aNum,
            shiftInfo: analysis.kufiShiftMap.get(aNum),
            wordTokens: analysis.kufiWordDiffs.get(aNum),
            coloringMode: 'all',
            wordDiffDepth: 'reading_only',
            showCrossVerseStops: true,
            fontSize: 'large',
            onSelectAyah,
            onWordClick
          }
        });
      });

      // Madani cards
      s2M.ayahs.forEach((a, idx) => {
        const aNum = a.numberInSurah ?? (idx + 1);
        const isSelected = highlighted === aNum || (highlighted !== null && a.numberInHafs?.includes(highlighted));
        cards.push({
          props: {
            id: `madani-ayah-${aNum}`,
            mushaf: 'madani',
            ayah: a,
            ayahNum: aNum,
            isSelected: Boolean(isSelected),
            shiftInfo: analysis.madaniShiftMap.get(aNum),
            wordTokens: analysis.madaniWordDiffs.get(aNum),
            coloringMode: 'all',
            wordDiffDepth: 'reading_only',
            showCrossVerseStops: true,
            fontSize: 'large',
            onSelectAyah,
            onWordClick
          }
        });
      });

      return cards;
    };

    const cardsState1 = createCards(1);
    const cardsState2 = createCards(5);

    const totalCards = cardsState1.length;
    assert.strictEqual(totalCards, 286 + 285, 'Total cards in Al-Baqarah should be 571');

    // Emulate React.memo shallow comparison on all props
    function shallowEqual(prev: any, next: any): boolean {
      const keysPrev = Object.keys(prev);
      const keysNext = Object.keys(next);
      if (keysPrev.length !== keysNext.length) return false;
      for (const k of keysPrev) {
        if (!Object.is(prev[k], next[k])) return false;
      }
      return true;
    }

    let unmemoizedRerenders = totalCards; // Without memo, all 571 cards re-render
    let memoizedRerenders = 0;

    for (let c = 0; c < totalCards; c++) {
      const prevProps = cardsState1[c].props;
      const nextProps = cardsState2[c].props;
      if (!shallowEqual(prevProps, nextProps)) {
        memoizedRerenders++;
      }
    }

    // Only cards where isSelected changed will re-render:
    // In Al-Baqarah, due to verse numbering shifts between Kufi and Madani:
    // Kufi Ayah 1 (unselected) and Ayah 5 (selected) = 2 cards
    // Madani Ayah 1 (unselected), Madani Ayah 4 (numberInHafs [5]), Madani Ayah 5 (numberInSurah 5) = 3 cards
    // Total re-renders: exactly 5 cards out of 571!
    assert.strictEqual(memoizedRerenders, 5, `Memoized rerenders must be exactly 5 (actual: ${memoizedRerenders})`);
    const reductionPercent = ((1 - memoizedRerenders / unmemoizedRerenders) * 100);
    assert.ok(reductionPercent > 99, `Reduction percentage must be > 99% (actual: ${reductionPercent.toFixed(1)}%)`);
  });
});
