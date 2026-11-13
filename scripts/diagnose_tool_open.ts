import { performance } from 'perf_hooks';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { QuranSurahCorpus, QuranAyah, IndependentMushafDataset, SurahData, LetterStatsData, MacroStatsData } from '../src/types';
import { analyzeSurahDivergence } from '../src/utils/mushafVerseDiff';
import { normalizeArabicText, formatSurahName } from '../src/utils/arabic';
import { MushafAyahCard } from '../src/components/MushafAyahCard';
import { MushafShiftRibbon } from '../src/components/MushafShiftRibbon';

const rootDir = process.cwd();

// Load raw data
const kufiCorpusRaw: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8'));
const madaniCorpusRaw: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8'));
const surahsKufiRaw: SurahData[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/surahs_fatihah.json'), 'utf8'));
const surahsMadaniRaw: SurahData[] = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'src/data/madani/surahs_madani.json'), 'utf8'));

console.log('=== STARTING DEEP PERFORMANCE DIAGNOSTIC FOR TOOL LAUNCH ===\n');

// 1. Measure Data Enrichment (normalizeArabicText across 6,236 + 6,214 ayahs)
const tEnrichKufi0 = performance.now();
const kufiEnriched = kufiCorpusRaw.map(surah => ({
  ...surah,
  ayahs: (surah.ayahs || []).map(a => ({
    ...a,
    textNormalized: normalizeArabicText(a.textUthmani || a.textSimple || '')
  }))
}));
const tEnrichKufi1 = performance.now();

const tEnrichMadani0 = performance.now();
const madaniEnriched = madaniCorpusRaw.map(surah => ({
  ...surah,
  ayahs: (surah.ayahs || []).map(a => ({
    ...a,
    textNormalized: normalizeArabicText(a.textUthmani || a.textSimple || '')
  }))
}));
const tEnrichMadani1 = performance.now();

console.log(`[Diagnostic 1] enrichCorpusWithNormalizedText (12,450 ayahs total):`);
console.log(` - Kufi (6,236 ayahs): ${(tEnrichKufi1 - tEnrichKufi0).toFixed(2)} ms`);
console.log(` - Madani (6,214 ayahs): ${(tEnrichMadani1 - tEnrichMadani0).toFixed(2)} ms`);
console.log(` - Total corpus normalization time: ${(tEnrichKufi1 - tEnrichKufi0 + tEnrichMadani1 - tEnrichMadani0).toFixed(2)} ms\n`);

// 2. Measure comparisonList computation (114 surahs) in MushafComparisonLab
const tCompList0 = performance.now();
const comparisonList = surahsKufiRaw.map((kSurah, idx) => {
  const mSurah = surahsMadaniRaw[idx];
  const ayahDiff = mSurah.totalAyahs - kSurah.totalAyahs;
  const wordDiff = mSurah.totalWords - kSurah.totalWords;
  const charDiff = mSurah.totalChars - kSurah.totalChars;
  return {
    number: kSurah.number,
    name: kSurah.name,
    diff: { ayahs: ayahDiff, words: wordDiff, chars: charDiff, isDifferent: ayahDiff !== 0 }
  };
});
const tCompList1 = performance.now();
console.log(`[Diagnostic 2] comparisonList computation (114 surahs): ${(tCompList1 - tCompList0).toFixed(3)} ms\n`);

// 3. Measure filteredList computation with filterMode = 'diff'
const tFilter0 = performance.now();
const differingSurahs = comparisonList.filter(item => item.diff.isDifferent);
const tFilter1 = performance.now();
console.log(`[Diagnostic 3] filterMode = 'diff' filtering (resulting in ${differingSurahs.length} surahs): ${(tFilter1 - tFilter0).toFixed(3)} ms`);
console.log(`First differing surah in list: Surah ${differingSurahs[0].number} (${differingSurahs[0].name})\n`);

// 4. Measure Cascade Re-render Trigger:
// Initial Surah is 1 (Al-Fatiha), but filterMode = 'diff' excludes Surah 1!
// This causes:
// a) Initial synchronous execution of analyzeSurahDivergence for Surah 1
// b) Auto-sync useEffect detects Surah 1 is not in filteredList
// c) setSelectedSurahNum(2) AND setSelectedReaderSurah(2)
// d) Second synchronous execution of analyzeSurahDivergence for Surah 2 (Al-Baqarah)
const s1K = kufiCorpusRaw.find(s => s.number === 1)!;
const s1M = madaniCorpusRaw.find(s => s.number === 1)!;
const tDivS1_0 = performance.now();
const analysisS1 = analyzeSurahDivergence(1, s1K.ayahs, s1M.ayahs);
const tDivS1_1 = performance.now();

const s2K = kufiCorpusRaw.find(s => s.number === 2)!;
const s2M = madaniCorpusRaw.find(s => s.number === 2)!;
const tDivS2_0 = performance.now();
const analysisS2 = analyzeSurahDivergence(2, s2K.ayahs, s2M.ayahs);
const tDivS2_1 = performance.now();

console.log(`[Diagnostic 4] analyzeSurahDivergence execution:`);
console.log(` - Surah 1 (Al-Fatiha, 7 ayahs): ${(tDivS1_1 - tDivS1_0).toFixed(3)} ms`);
console.log(` - Surah 2 (Al-Baqarah, 286 ayahs): ${(tDivS2_1 - tDivS2_0).toFixed(3)} ms\n`);

// 5. Measure React DOM Tree Generation for Surah 2 (Al-Baqarah: 571 Cards + Ribbon)
const tCards0 = performance.now();
// 286 Kufi Cards
const kufiCards = s2K.ayahs.map(ayah => {
  return React.createElement(MushafAyahCard, {
    key: `kufi-${ayah.numberInSurah}`,
    id: `kufi-ayah-${ayah.numberInSurah}`,
    mushaf: 'kufi',
    ayah,
    ayahNum: ayah.numberInSurah,
    isSelected: false,
    shiftInfo: analysisS2.kufiShiftMap.get(ayah.numberInSurah),
    wordTokens: analysisS2.kufiWordDiffs.get(ayah.numberInSurah),
    coloringMode: 'all',
    wordDiffDepth: 'reading_only',
    showCrossVerseStops: true,
    fontSize: 'large',
    onSelectAyah: () => {},
    onWordClick: () => {}
  });
});

// 285 Madani Cards
const madaniCards = s2M.ayahs.map((ayah, idx) => {
  const ayahNum = ayah.numberInSurah ?? (idx + 1);
  return React.createElement(MushafAyahCard, {
    key: `madani-${ayahNum}`,
    id: `madani-ayah-${ayahNum}`,
    mushaf: 'madani',
    ayah,
    ayahNum,
    isSelected: false,
    shiftInfo: analysisS2.madaniShiftMap.get(ayahNum),
    wordTokens: analysisS2.madaniWordDiffs.get(ayahNum),
    coloringMode: 'all',
    wordDiffDepth: 'reading_only',
    showCrossVerseStops: true,
    fontSize: 'large',
    onSelectAyah: () => {},
    onWordClick: () => {}
  });
});

// Ribbon
const ribbon = React.createElement(MushafShiftRibbon, {
  analysis: analysisS2,
  highlightedAyah: null,
  onSelectAyah: () => {},
  onJumpNextDiff: () => {},
  onJumpPrevDiff: () => {}
});

const tCards1 = performance.now();

// Render full markup to measure React VDOM reconciliation and string serialization
const tRender0 = performance.now();
const kufiHtml = renderToString(React.createElement('div', null, kufiCards));
const madaniHtml = renderToString(React.createElement('div', null, madaniCards));
const ribbonHtml = renderToString(ribbon);
const tRender1 = performance.now();

console.log(`[Diagnostic 5] Surah 2 (Al-Baqarah) Initial Component Tree & DOM Generation:`);
console.log(` - Creating 571 React Element Card objects + Ribbon: ${(tCards1 - tCards0).toFixed(2)} ms`);
console.log(` - Rendering 571 Ayah Cards + Ribbon to HTML: ${(tRender1 - tRender0).toFixed(2)} ms`);
console.log(` - Total Al-Baqarah card creation & render time: ${(tCards1 - tCards0 + tRender1 - tRender0).toFixed(2)} ms`);
console.log(` - Rendered HTML size: ${((kufiHtml.length + madaniHtml.length + ribbonHtml.length) / 1024).toFixed(1)} KB\n`);

// 6. Measure Simultaneous Mount of MushafDiffTable (due to visitedFamilies grouping)
const tDiffTable0 = performance.now();
const diffTableCompList = surahsKufiRaw.map((kSurah, idx) => {
  const mSurah = surahsMadaniRaw[idx];
  const ayahDiff = mSurah.totalAyahs - kSurah.totalAyahs;
  return {
    number: kSurah.number,
    name: kSurah.name,
    isDifferent: ayahDiff !== 0
  };
});
const diffTableFiltered = diffTableCompList.filter(c => c.isDifferent);
const tDiffTable1 = performance.now();
console.log(`[Diagnostic 6] MushafDiffTable simultaneous mount computation: ${(tDiffTable1 - tDiffTable0).toFixed(3)} ms\n`);

// 7. Measure Context Propagation impact:
// What happens if setSelectedReaderSurah(2) is called from inside MushafComparisonLab?
console.log(`[Diagnostic 7] Context Propagation Chain:`);
console.log(` - MushafComparisonLab calls setSelectedReaderSurah(2) on mount because Surah 1 is not in differingSurahs`);
console.log(` - QuranCorpusProvider re-renders with new selectedReaderSurah = 2`);
console.log(` - AppContent consumes selectedReaderSurah -> AppContent re-renders`);
console.log(` - Navbar consumes selectedReaderSurah via useQuranCorpus -> Navbar re-renders`);
console.log(` - Visited tabs (QuranReader, Explorer, Dashboard, etc.) receive new props and re-evaluate`);
console.log(` - MushafComparisonLab re-renders a second time with selectedSurahNum = 2\n`);

console.log('=== PERFORMANCE DIAGNOSTIC COMPLETE ===');
