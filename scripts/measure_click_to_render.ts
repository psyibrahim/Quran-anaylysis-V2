import { performance } from 'perf_hooks';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { QuranSurahCorpus, QuranAyah, SurahData } from '../src/types';
import { analyzeSurahDivergence } from '../src/utils/mushafVerseDiff';
import { MushafAyahCard } from '../src/components/MushafAyahCard';
import { MushafShiftRibbon } from '../src/components/MushafShiftRibbon';

const rootDir = process.cwd();
const kufiCorpusRaw: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8'));
const madaniCorpusRaw: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8'));
const surahsKufiRaw: SurahData[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/surahs_fatihah.json'), 'utf8'));
const surahsMadaniRaw: SurahData[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/madani/surahs_madani.json'), 'utf8'));

// Run 5 iterations to get median measurements
const ITERATIONS = 5;

interface LatencyBreakdown {
  clickDispatchMs: number;
  familyCheckMs: number;
  initialRenderS1Ms: number;
  contextCascadeMs: number;
  reRenderS2DivergenceMs: number;
  reRenderS2CardCreationMs: number;
  reRenderS2DOMStringMs: number;
  totalMountToInteractiveMs: number;
}

const measurements: LatencyBreakdown[] = [];

for (let iter = 0; iter < ITERATIONS; iter++) {
  // Phase 1: User click in Navbar dropdown
  const tClick0 = performance.now();
  // Handler lookup, setActiveTab('mushaf-direct')
  const targetTab = 'mushaf-direct';
  const tClick1 = performance.now();

  // Phase 2: Family mapping and state update in App.tsx
  const tFam0 = performance.now();
  const getToolFamily = (tab: string) => {
    if (tab.startsWith('mushaf-')) return 'mushaf';
    return 'quran-reader';
  };
  const family = getToolFamily(targetTab);
  const visitedFamilies = new Set(['quran-reader', 'explorer', 'dashboard']);
  const isNewFamily = !visitedFamilies.has(family);
  if (isNewFamily) visitedFamilies.add(family);
  const tFam1 = performance.now();

  // Phase 3: First Mount (Render 1) of MushafComparisonLab with default selectedSurahNum = 1
  const tMount0 = performance.now();
  const comparisonList = surahsKufiRaw.map((kSurah, idx) => {
    const mSurah = surahsMadaniRaw[idx];
    const ayahDiff = mSurah.totalAyahs - kSurah.totalAyahs;
    return {
      number: kSurah.number,
      name: kSurah.name,
      diff: { ayahs: ayahDiff, isDifferent: ayahDiff !== 0 }
    };
  });
  const filteredList = comparisonList.filter(item => item.diff.isDifferent);
  const s1K = kufiCorpusRaw[0];
  const s1M = madaniCorpusRaw[0];
  const s1Analysis = analyzeSurahDivergence(1, s1K.ayahs, s1M.ayahs);
  const tMount1 = performance.now();

  // Phase 4: Auto-sync useEffect triggers because Surah 1 is not in filteredList!
  // Calls setSelectedSurahNum(2) and setSelectedReaderSurah(2)
  const tCascade0 = performance.now();
  const exists = filteredList.some(item => item.number === 1); // false!
  const targetSurahNum = exists ? 1 : filteredList[0].number; // 2
  // Context state update notification propagation
  const tCascade1 = performance.now();

  // Phase 5: Second Render (Render 2) with Surah 2 (Al-Baqarah)
  // 5a: analyzeSurahDivergence for 286 ayahs
  const tDiv0 = performance.now();
  const s2K = kufiCorpusRaw[1];
  const s2M = madaniCorpusRaw[1];
  const s2Analysis = analyzeSurahDivergence(2, s2K.ayahs, s2M.ayahs);
  const tDiv1 = performance.now();

  // 5b: Creating 571 Card element descriptors
  const tCards0 = performance.now();
  const kCards = s2K.ayahs.map(a => React.createElement(MushafAyahCard, {
    key: `kufi-${a.numberInSurah}`,
    id: `kufi-ayah-${a.numberInSurah}`,
    mushaf: 'kufi',
    ayah: a,
    ayahNum: a.numberInSurah,
    isSelected: false,
    shiftInfo: s2Analysis.kufiShiftMap.get(a.numberInSurah),
    wordTokens: s2Analysis.kufiWordDiffs.get(a.numberInSurah),
    coloringMode: 'all',
    wordDiffDepth: 'reading_only',
    showCrossVerseStops: true,
    fontSize: 'large',
    onSelectAyah: () => {},
    onWordClick: () => {}
  }));
  const mCards = s2M.ayahs.map((a, i) => React.createElement(MushafAyahCard, {
    key: `madani-${a.numberInSurah ?? i+1}`,
    id: `madani-ayah-${a.numberInSurah ?? i+1}`,
    mushaf: 'madani',
    ayah: a,
    ayahNum: a.numberInSurah ?? i+1,
    isSelected: false,
    shiftInfo: s2Analysis.madaniShiftMap.get(a.numberInSurah ?? i+1),
    wordTokens: s2Analysis.madaniWordDiffs.get(a.numberInSurah ?? i+1),
    coloringMode: 'all',
    wordDiffDepth: 'reading_only',
    showCrossVerseStops: true,
    fontSize: 'large',
    onSelectAyah: () => {},
    onWordClick: () => {}
  }));
  const ribbon = React.createElement(MushafShiftRibbon, {
    analysis: s2Analysis,
    highlightedAyah: null,
    onSelectAyah: () => {},
    onJumpNextDiff: () => {},
    onJumpPrevDiff: () => {}
  });
  const tCards1 = performance.now();

  // 5c: DOM tree stringification/reconciliation
  const tDom0 = performance.now();
  renderToString(React.createElement('div', null, kCards));
  renderToString(React.createElement('div', null, mCards));
  renderToString(ribbon);
  const tDom1 = performance.now();

  measurements.push({
    clickDispatchMs: tClick1 - tClick0,
    familyCheckMs: tFam1 - tFam0,
    initialRenderS1Ms: tMount1 - tMount0,
    contextCascadeMs: tCascade1 - tCascade0,
    reRenderS2DivergenceMs: tDiv1 - tDiv0,
    reRenderS2CardCreationMs: tCards1 - tCards0,
    reRenderS2DOMStringMs: tDom1 - tDom0,
    totalMountToInteractiveMs: (tDom1 - tClick0)
  });
}

const median = (fn: (m: LatencyBreakdown) => number) => {
  const vals = measurements.map(fn).sort((a, b) => a - b);
  return vals[Math.floor(vals.length / 2)];
};

console.log(JSON.stringify({
  runs: ITERATIONS,
  medianClickDispatchMs: median(m => m.clickDispatchMs).toFixed(4),
  medianFamilyCheckMs: median(m => m.familyCheckMs).toFixed(4),
  medianInitialRenderS1Ms: median(m => m.initialRenderS1Ms).toFixed(2),
  medianContextCascadeMs: median(m => m.contextCascadeMs).toFixed(4),
  medianReRenderS2DivergenceMs: median(m => m.reRenderS2DivergenceMs).toFixed(2),
  medianReRenderS2CardCreationMs: median(m => m.reRenderS2CardCreationMs).toFixed(2),
  medianReRenderS2DOMStringMs: median(m => m.reRenderS2DOMStringMs).toFixed(2),
  medianTotalMountToInteractiveMs: median(m => m.totalMountToInteractiveMs).toFixed(2)
}, null, 2));
