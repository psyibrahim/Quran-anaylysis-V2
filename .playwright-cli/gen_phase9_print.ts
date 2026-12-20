import fs from 'node:fs';
import path from 'node:path';
import type { LetterStatsData, QuranSurahCorpus, SurahData } from '../src/types';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { MUQATTAAT_SURAHS, SURAH_FAMILIES } from '../src/utils/surahFamilies';
import { ARABIC_LETTER_NAMES } from '../src/utils/arabic';
import { normalizeArabicChar } from '../src/utils/verseLetterAnalysis';
import { getCachedQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import { getSharedOrthographicRepository } from '../src/labs/wordFrequencies/corpusLoader';
import { DEFAULT_LAB_ORTHOGRAPHIC_POLICY } from '../src/labs/wordFrequencies/orthographicPolicy';
import { computeGroupedFrequencyDistributionSummary } from '../src/labs/wordFrequencies/labAnalytics';
import {
  buildWordFamilyGroups,
  compareTwoWordSelections,
} from '../src/labs/wordFrequencies/wordFamilyGrouping';
import { getOccurrencesForKey } from '../src/labs/wordFrequencies/repositoryBuilder';
import {
  buildOpeningsAndFamiliesExportPayload,
  buildPrintableReportHtml,
  buildQuranicPositionExportPayload,
  buildWordFrequenciesExportPayload,
} from '../src/export';

const outDir = path.join(process.cwd(), '.playwright-cli/print-phase9');
fs.mkdirSync(outDir, { recursive: true });

const kufiCorpus = JSON.parse(fs.readFileSync('src/data/quranCorpus.json', 'utf8')) as QuranSurahCorpus[];
const kufiSurahs = JSON.parse(fs.readFileSync('src/data/surahs_fatihah.json', 'utf8')) as SurahData[];
const kufiLetterStats = JSON.parse(fs.readFileSync('src/data/letterStats_fatihah.json', 'utf8')) as LetterStatsData;
const nameMap = new Map(kufiSurahs.map((s) => [s.number, s.name]));
const getSurahName = (n: number) => nameMap.get(n) ?? `سورة ${n}`;

const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
const hafsFamilies = buildWordFamilyGroups(hafsRepo, 'orthographic', 'affixes');
const hafsDist = computeGroupedFrequencyDistributionSummary(hafsFamilies, hafsRepo.totalWords);

// 1. WordFrequenciesLab - overview
const wfOverview = buildWordFrequenciesExportPayload({
  activeSection: 'overview',
  scope: 'all',
  riwayah: 'hafs',
  level: 'orthographic',
  policyId: hafsRepo.policyId,
  appliedPolicy: DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  searchMode: 'orthographic',
  groupingMode: 'affixes',
  tokenizationStrategyLabel: 'التقطيع الإملائي الرسمي',
  totalAyahs: hafsRepo.registry.totalAyahs,
  totalWords: hafsRepo.totalWords,
  uniqueKeysCount: hafsRepo.uniqueKeysCount,
  surahNameByNumber: getSurahName,
  sessionExclusions: [],
  topWordsLimit: 25,
  distributionSummary: hafsDist,
  familyGroups: hafsFamilies,
  wordRecords: hafsRepo.sortedByCountDesc,
  collisionGroups: hafsRepo.collisionGroups.slice(0, 20),
  explorerSubmittedQuery: '',
  selectedFamilyGroup: null,
  explorerForms: [],
  explorerRawForms: [],
  explorerOccurrences: [],
  explorerActiveCount: 0,
  explorerActiveFormsCount: 0,
  explorerTotalFormsCount: 0,
  explorerExcludedFormKeys: [],
  explorerExcludedItemIndices: [],
  relationCriterion: 'equal',
  relationCriterionLabel: 'تساوي التكرار',
  relationQuery: '',
  compareQuery: '',
  relationTargetTotalCount: 0,
  effectiveRelationTargetCount: 0,
  effectiveNumericTolerance: 0,
  ratioDirection: 'multiply',
  ratioFactor: 2,
  complementTarget: 114,
  cooccurrenceSortBy: 'shared_count',
  cooccurrenceExcludeParticles: true,
  relationExcludedFormKeys: [],
  compareExcludedFormKeys: [],
  numericRelationResult: null,
  cooccurrenceResult: null,
  twoWordComparisonResult: null,
});
fs.writeFileSync(path.join(outDir, 'wf-overview.html'), buildPrintableReportHtml(wfOverview).html, 'utf8');

// 2. WordFrequenciesLab - explorer
const grp = hafsFamilies.find((g) => g.totalCount >= 20 && g.totalCount <= 45) ?? hafsFamilies[50];
const grpOccs = grp.forms.flatMap((f) => getOccurrencesForKey(hafsRepo, f.key));
const wfExplorer = buildWordFrequenciesExportPayload({
  activeSection: 'explorer',
  scope: 'all',
  riwayah: 'hafs',
  level: 'orthographic',
  policyId: hafsRepo.policyId,
  appliedPolicy: DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  searchMode: 'orthographic',
  groupingMode: 'affixes',
  tokenizationStrategyLabel: 'التقطيع الإملائي الرسمي',
  totalAyahs: hafsRepo.registry.totalAyahs,
  totalWords: hafsRepo.totalWords,
  uniqueKeysCount: hafsRepo.uniqueKeysCount,
  surahNameByNumber: getSurahName,
  sessionExclusions: [],
  topWordsLimit: 25,
  distributionSummary: hafsDist,
  familyGroups: [],
  wordRecords: [],
  collisionGroups: [],
  explorerSubmittedQuery: grp.displayKey,
  selectedFamilyGroup: grp,
  explorerForms: grp.forms.map((f) => ({ id: f.key, key: f.key, kind: 'single_word', count: f.count, isExcluded: false, occurrencesCount: f.count })),
  explorerRawForms: grpOccs.slice(0, 8).map((o) => ({ rawText: o.rawText, count: 1 })),
  explorerOccurrences: grpOccs.map((o) => ({ rowKey: `occ:${o.id}`, surah: o.surah, ayah: o.ayah, wordOrderLabel: String(o.wordIndex), rawText: o.rawText, kind: 'single_word' })),
  explorerActiveCount: grpOccs.length,
  explorerActiveFormsCount: grp.forms.length,
  explorerTotalFormsCount: grp.forms.length,
  explorerExcludedFormKeys: [],
  explorerExcludedItemIndices: [],
  relationCriterion: 'equal',
  relationCriterionLabel: 'تساوي التكرار',
  relationQuery: '',
  compareQuery: '',
  relationTargetTotalCount: 0,
  effectiveRelationTargetCount: 0,
  effectiveNumericTolerance: 0,
  ratioDirection: 'multiply',
  ratioFactor: 2,
  complementTarget: 114,
  cooccurrenceSortBy: 'shared_count',
  cooccurrenceExcludeParticles: true,
  relationExcludedFormKeys: [],
  compareExcludedFormKeys: [],
  numericRelationResult: null,
  cooccurrenceResult: null,
  twoWordComparisonResult: null,
});
fs.writeFileSync(path.join(outDir, 'wf-explorer.html'), buildPrintableReportHtml(wfExplorer).html, 'utf8');

// 3. WordFrequenciesLab - relations (compare)
const recA = hafsRepo.sortedByCountDesc.find((r) => r.count >= 40 && r.count <= 90)!;
const recB = hafsRepo.sortedByCountDesc.find((r) => r.key !== recA.key && r.count >= 30 && r.count <= 80)!;
const cmpRes = compareTwoWordSelections(getOccurrencesForKey(hafsRepo, recA.key), getOccurrencesForKey(hafsRepo, recB.key));
const wfRelations = buildWordFrequenciesExportPayload({
  activeSection: 'relations',
  scope: 'all',
  riwayah: 'hafs',
  level: 'orthographic',
  policyId: hafsRepo.policyId,
  appliedPolicy: DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  searchMode: 'orthographic',
  groupingMode: 'affixes',
  tokenizationStrategyLabel: 'التقطيع الإملائي الرسمي',
  totalAyahs: hafsRepo.registry.totalAyahs,
  totalWords: hafsRepo.totalWords,
  uniqueKeysCount: hafsRepo.uniqueKeysCount,
  surahNameByNumber: getSurahName,
  sessionExclusions: [],
  topWordsLimit: 25,
  distributionSummary: [],
  familyGroups: [],
  wordRecords: [],
  collisionGroups: [],
  explorerSubmittedQuery: '',
  selectedFamilyGroup: null,
  explorerForms: [],
  explorerRawForms: [],
  explorerOccurrences: [],
  explorerActiveCount: 0,
  explorerActiveFormsCount: 0,
  explorerTotalFormsCount: 0,
  explorerExcludedFormKeys: [],
  explorerExcludedItemIndices: [],
  relationCriterion: 'compare',
  relationCriterionLabel: 'مقارنة بين كلمتين',
  relationQuery: recA.key,
  compareQuery: recB.key,
  relationTargetTotalCount: recA.count,
  effectiveRelationTargetCount: recA.count,
  effectiveNumericTolerance: 0,
  ratioDirection: 'multiply',
  ratioFactor: 2,
  complementTarget: 114,
  cooccurrenceSortBy: 'shared_count',
  cooccurrenceExcludeParticles: true,
  relationExcludedFormKeys: [],
  compareExcludedFormKeys: [],
  numericRelationResult: null,
  cooccurrenceResult: null,
  twoWordComparisonResult: cmpRes,
});
fs.writeFileSync(path.join(outDir, 'wf-relations.html'), buildPrintableReportHtml(wfRelations).html, 'utf8');

// 4. OpeningsAndFamilies - muqattaat (القلم - ن - 52 ayahs for readable full print!)
const qalamMeta = MUQATTAAT_SURAHS.find((m) => m.surahNumber === 68)!;
const qalamSurah = kufiSurahs.find((s) => s.number === 68)!;
const qalamCorp = kufiCorpus.find((c) => c.number === 68)!;
const countLetters = (text: string) => {
  const counts: Record<string, number> = {};
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = normalizeArabicChar(text[i]);
    if (ch) { counts[ch] = (counts[ch] || 0) + 1; total++; }
  }
  return { counts, total };
};
const qalamVerses = qalamCorp.ayahs.map((a) => {
  const { counts, total } = countLetters(a.textUthmani || a.textSimple || '');
  const oc: Record<string, number> = { ن: counts['ن'] || 0 };
  const to = oc['ن'];
  return {
    ayahNumber: a.numberInSurah,
    textUthmani: a.textUthmani,
    totalLetters: total,
    openingLetterCounts: oc,
    totalOpeningCount: to,
    densityPct: total > 0 ? Number(((to / total) * 100).toFixed(1)) : 0,
    hasAllLetters: to > 0,
    page: a.page,
    juz: a.juz,
  };
});
const qalamPayload = buildOpeningsAndFamiliesExportPayload({
  activeTab: 'muqattaat',
  scope: 'all',
  mushaf: { id: 'hafs', name: 'مصحف المدينة (حفص)', riwayah: 'hafs' },
  statisticalStandard: { id: BASELINE_STANDARD_PROFILE.id, name: BASELINE_STANDARD_PROFILE.name, hash: BASELINE_STANDARD_PROFILE.hash },
  surahs: kufiSurahs,
  allMuqattaat: MUQATTAAT_SURAHS,
  filteredMuqattaat: MUQATTAAT_SURAHS,
  muqattaatSearch: '',
  muqattaatSearchMode: 'orthographic',
  selectedMuqattaat: qalamMeta,
  selectedSurahData: qalamSurah,
  openingLettersStats: [{
    letter: 'ن',
    letterName: ARABIC_LETTER_NAMES['ن'],
    count: qalamSurah.letters?.plainCounts?.['ن'] ?? 0,
    percentageInSurah: Number((qalamSurah.letters?.plainPercentages?.['ن'] ?? 0).toFixed(2)),
    quranAvg: Number((((kufiLetterStats.globalStats['ن']?.totalOccurrences ?? 0) / 320000) * 100).toFixed(2)),
    relativeRatio: 1.85,
    isHigherThanAverage: true,
  }],
  heatmapState: {
    surahNumber: 68,
    versesData: qalamVerses,
    filteredVerseList: qalamVerses,
    quartersDistribution: [
      { id: 1, name: 'الربع الأول', from: 1, to: 13, verseCount: 13, totalCharsInQ: 300, totalOpeningInQ: 22, density: 7.33, avgPerVerse: 1.7 },
      { id: 2, name: 'الربع الثاني', from: 14, to: 26, verseCount: 13, totalCharsInQ: 310, totalOpeningInQ: 25, density: 8.06, avgPerVerse: 1.9 },
      { id: 3, name: 'الربع الثالث', from: 27, to: 39, verseCount: 13, totalCharsInQ: 320, totalOpeningInQ: 28, density: 8.75, avgPerVerse: 2.2 },
      { id: 4, name: 'الربع الرابع', from: 40, to: 52, verseCount: 13, totalCharsInQ: 340, totalOpeningInQ: 30, density: 8.82, avgPerVerse: 2.3 },
    ],
    surahLetterRankings: Object.entries(qalamSurah.letters?.plainCounts || {})
      .map(([letter, count]) => ({ letter, name: ARABIC_LETTER_NAMES[letter] || letter, count: count as number, percentage: Number((((count as number) / (qalamSurah.totalChars || 1)) * 100).toFixed(2)) }))
      .sort((a, b) => b.count - a.count)
      .map((r, i) => ({ ...r, rank: i + 1 })),
    openingLettersOverview: {
      totalOpeningLettersCount: qalamSurah.letters?.plainCounts?.['ن'] ?? 0,
      combinedPercentage: Number((qalamSurah.letters?.plainPercentages?.['ن'] ?? 0).toFixed(2)),
      openingDetails: [{ letter: 'ن', name: ARABIC_LETTER_NAMES['ن'], count: qalamSurah.letters?.plainCounts?.['ن'] ?? 0, rank: 4, percentage: Number((qalamSurah.letters?.plainPercentages?.['ن'] ?? 0).toFixed(2)), isTop3: false, isTop5: true }],
      allInTop5: true,
      surahTotalChars: qalamSurah.totalChars,
    },
    selectedLetter: 'all',
    metricMode: 'density',
    listSearch: '',
    listSort: 'number',
    searchMode: 'orthographic',
  },
  nonHawameemFamilies: SURAH_FAMILIES.filter((f) => f.id !== 'hawameem'),
  selectedFamily: SURAH_FAMILIES[1],
});
fs.writeFileSync(path.join(outDir, 'openings-muqattaat.html'), buildPrintableReportHtml(qalamPayload).html, 'utf8');

// 5. OpeningsAndFamilies - families (6 non-hawameem)
const famPayload = buildOpeningsAndFamiliesExportPayload({
  activeTab: 'families',
  scope: 'all',
  mushaf: { id: 'hafs', name: 'مصحف المدينة (حفص)', riwayah: 'hafs' },
  statisticalStandard: { id: BASELINE_STANDARD_PROFILE.id, name: BASELINE_STANDARD_PROFILE.name, hash: BASELINE_STANDARD_PROFILE.hash },
  surahs: kufiSurahs,
  allMuqattaat: MUQATTAAT_SURAHS,
  filteredMuqattaat: MUQATTAAT_SURAHS,
  muqattaatSearch: '',
  muqattaatSearchMode: 'orthographic',
  selectedMuqattaat: qalamMeta,
  selectedSurahData: qalamSurah,
  openingLettersStats: [],
  heatmapState: null,
  nonHawameemFamilies: SURAH_FAMILIES.filter((f) => f.id !== 'hawameem'),
  selectedFamily: SURAH_FAMILIES[1],
});
fs.writeFileSync(path.join(outDir, 'openings-families.html'), buildPrintableReportHtml(famPayload).html, 'utf8');

// 6. QuranicPositionExplorer - word-text
const idx = getCachedQuranicPositionIndex(kufiCorpus, BASELINE_STANDARD_PROFILE);
const sampleWords = idx.words.slice(0, 18);
const posPayload = buildQuranicPositionExportPayload({
  mode: 'word-text',
  searchScope: 'quran',
  scope: 'filtered',
  selectedSurahNumber: 1,
  selectedSurahName: idx.getSurahBounds(1)!.surahName,
  mushaf: { id: 'hafs', name: 'مصحف المدينة (حفص)', riwayah: 'hafs' },
  statisticalStandard: { id: BASELINE_STANDARD_PROFILE.id, name: BASELINE_STANDARD_PROFILE.name, hash: BASELINE_STANDARD_PROFILE.hash },
  indexTotals: { totalVerses: idx.totalVerses, totalWords: idx.totalWords, totalChars: idx.totalChars },
  surahBounds: idx.surahBounds,
  surahVersesList: [],
  filteredSurahVerses: [],
  surahVerseFilter: '',
  charResult: null,
  wordResult: null,
  wordSearchResult: {
    query: 'عينة المواضع',
    matchType: 'orthographic',
    searchMode: 'orthographic',
    totalOccurrences: sampleWords.length,
    uniquePositionsCount: sampleWords.length,
    uniqueAyahsCount: new Set(sampleWords.map((w) => w.globalVerseIndex)).size,
    items: sampleWords.map((w) => ({
      word: w,
      verse: idx.verses[w.globalVerseIndex - 1],
      matchType: 'orthographic',
      matchedTerm: w.normalizedText,
      termIndex: 0,
      matchedSlice: w.token,
      matchedWordIndices: [w.indexInVerse],
      rawMatchStart: 0,
      rawMatchEnd: w.token.length,
    })),
    allScopeItemsCount: sampleWords.length,
    termResults: [{ term: 'عينة', termIndex: 0, kind: 'word', count: sampleWords.length }],
    excludedTermIndices: [],
    focusedTermIndex: null,
  },
  verseResult: null,
  rangeResult: null,
});
fs.writeFileSync(path.join(outDir, 'position-word-text.html'), buildPrintableReportHtml(posPayload).html, 'utf8');

console.log('Generated 6 print HTML files in', outDir);
