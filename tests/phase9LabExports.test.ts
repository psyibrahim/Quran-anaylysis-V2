import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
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
  findGroupedAyahCooccurrences,
  findGroupedFrequencyRelationsForCount,
} from '../src/labs/wordFrequencies/wordFamilyGrouping';
import { getOccurrencesForKey } from '../src/labs/wordFrequencies/repositoryBuilder';
import {
  UTF8_BOM,
  buildCsvExport,
  buildJsonExport,
  buildOpeningsAndFamiliesExportPayload,
  buildPrintableReportHtml,
  buildQuranicPositionExportPayload,
  buildWordFrequenciesExportPayload,
  buildXlsxExport,
  type MuqattaatHeatmapExportState,
} from '../src/export';

const rootDir = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const kufiSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/surahs_fatihah.json'), 'utf8')
) as SurahData[];
const kufiLetterStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/letterStats_fatihah.json'), 'utf8')
) as LetterStatsData;

const surahNameMap = new Map(kufiSurahs.map((s) => [s.number, s.name]));
const getSurahName = (n: number) => surahNameMap.get(n) ?? `سورة ${n}`;

const hafsRepo = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
const hafsFamilies = buildWordFamilyGroups(hafsRepo, 'orthographic', 'affixes');
const hafsDist = computeGroupedFrequencyDistributionSummary(hafsFamilies, hafsRepo.totalWords);

function countLetters(text: string): { counts: Record<string, number>; total: number } {
  const counts: Record<string, number> = {};
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = normalizeArabicChar(text[i]);
    if (ch) {
      counts[ch] = (counts[ch] || 0) + 1;
      total++;
    }
  }
  return { counts, total };
}

function buildBaqarahHeatmapState(): MuqattaatHeatmapExportState {
  const meta = MUQATTAAT_SURAHS[0]; // البقرة (الم)
  const surah = kufiSurahs.find((s) => s.number === 2)!;
  const corp = kufiCorpus.find((c) => c.number === 2)!;
  const plainCounts = surah.letters?.plainCounts || {};
  const totalChars = surah.totalChars || 1;
  const rankings = Object.entries(plainCounts)
    .map(([letter, count]) => ({
      letter,
      name: ARABIC_LETTER_NAMES[letter] || letter,
      count: count as number,
      percentage: Number((((count as number) / totalChars) * 100).toFixed(2)),
    }))
    .sort((a, b) => b.count - a.count)
    .map((r, idx) => ({ ...r, rank: idx + 1 }));

  const versesData = corp.ayahs.map((ayah) => {
    const { counts, total } = countLetters(ayah.textUthmani || ayah.textSimple || '');
    const openingCounts: Record<string, number> = {};
    let totalOpening = 0;
    let present = 0;
    for (const ltr of meta.letters) {
      const c = counts[ltr] || 0;
      openingCounts[ltr] = c;
      totalOpening += c;
      if (c > 0) present++;
    }
    return {
      ayahNumber: ayah.numberInSurah,
      textUthmani: ayah.textUthmani,
      totalLetters: total,
      openingLetterCounts: openingCounts,
      totalOpeningCount: totalOpening,
      densityPct: total > 0 ? Number(((totalOpening / total) * 100).toFixed(1)) : 0,
      hasAllLetters: present === meta.letters.length,
      page: ayah.page,
      juz: ayah.juz,
    };
  });

  const qSize = Math.ceil(versesData.length / 4);
  const quarters = [
    { id: 1, name: 'الربع الأول', from: 1, to: qSize },
    { id: 2, name: 'الربع الثاني', from: qSize + 1, to: qSize * 2 },
    { id: 3, name: 'الربع الثالث', from: qSize * 2 + 1, to: qSize * 3 },
    { id: 4, name: 'الربع الرابع', from: qSize * 3 + 1, to: versesData.length },
  ].map((q) => {
    const slice = versesData.slice(q.from - 1, q.to);
    const tc = slice.reduce((a, v) => a + v.totalLetters, 0);
    const to = slice.reduce((a, v) => a + v.totalOpeningCount, 0);
    return {
      ...q,
      verseCount: slice.length,
      totalCharsInQ: tc,
      totalOpeningInQ: to,
      density: tc > 0 ? Number(((to / tc) * 100).toFixed(2)) : 0,
      avgPerVerse: slice.length > 0 ? Number((to / slice.length).toFixed(1)) : 0,
    };
  });

  const openingDetails = meta.letters.map((ltr) => {
    const ri = rankings.find((r) => r.letter === ltr);
    const count = ri?.count ?? 0;
    const rank = ri?.rank ?? 28;
    return {
      letter: ltr,
      name: ARABIC_LETTER_NAMES[ltr] || ltr,
      count,
      rank,
      percentage: Number(((count / totalChars) * 100).toFixed(2)),
      isTop3: rank <= 3,
      isTop5: rank <= 5,
    };
  });
  const totalOpeningCount = openingDetails.reduce((a, d) => a + d.count, 0);

  return {
    surahNumber: 2,
    versesData,
    filteredVerseList: versesData.slice(0, 10),
    quartersDistribution: quarters,
    surahLetterRankings: rankings,
    openingLettersOverview: {
      totalOpeningLettersCount: totalOpeningCount,
      combinedPercentage: Number(((totalOpeningCount / totalChars) * 100).toFixed(2)),
      openingDetails,
      allInTop5: openingDetails.every((d) => d.isTop5),
      surahTotalChars: totalChars,
    },
    selectedLetter: 'all',
    metricMode: 'density',
    listSearch: 'الم',
    listSort: 'number',
    searchMode: 'orthographic',
  };
}

async function reloadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return wb;
}

test('Phase 9: WordFrequenciesLab overview exports full & filtered scopes with true numbers and XLSX reload', async () => {
  const fullPayload = buildWordFrequenciesExportPayload({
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
    collisionGroups: hafsRepo.collisionGroups,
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

  const famTable = fullPayload.seriesTables.find((t) => t.id === 'family_groups')!;
  const recTable = fullPayload.seriesTables.find((t) => t.id === 'word_records')!;
  assert.equal(famTable.rows.length, hafsFamilies.length, 'all scope must not truncate family groups');
  assert.equal(recTable.rows.length, hafsRepo.sortedByCountDesc.length, 'all scope must not truncate word records');
  assert.equal(famTable.printMode, 'summary-only', 'huge overview table uses summary-only print mode');

  const filteredPayload = buildWordFrequenciesExportPayload({
    activeSection: 'overview',
    scope: 'filtered',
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

  const filteredFam = filteredPayload.seriesTables.find((t) => t.id === 'family_groups')!;
  assert.equal(filteredFam.rows.length, 25);

  // CSV + JSON + XLSX + Print checks on filtered payload
  const csvRes = buildCsvExport(filteredPayload);
  assert.ok(csvRes.files[0].content.startsWith(UTF8_BOM));
  const jsonRes = buildJsonExport(filteredPayload);
  const parsed = JSON.parse(jsonRes.file.content as string);
  assert.equal(parsed.data.seriesTables.length, 3);

  const xlsxRes = await buildXlsxExport(filteredPayload);
  const wb = await reloadWorkbook(xlsxRes.file.content as Uint8Array);
  assert.ok(wb.worksheets.length >= 4, 'metadata + 3 data sheets');
  const distSheet = wb.worksheets.find((ws) => ws.name.includes('توزيع')) ?? wb.worksheets[1];
  assert.equal(typeof distSheet.getRow(2).getCell(3).value, 'number');

  const html = buildPrintableReportHtml(fullPayload);
  assert.ok(html.html.includes('dir="rtl"'));
  assert.ok(html.html.includes('CSV وXLSX وJSON'));
});

test('Phase 9: WordFrequenciesLab explorer exports all occurrences across pages with verbatim text & exclusions', async () => {
  const sampleGroup = hafsFamilies.find((g) => g.totalCount >= 80 && g.totalCount <= 250) ?? hafsFamilies[10];
  const allOccs = sampleGroup.forms.flatMap((f) => getOccurrencesForKey(hafsRepo, f.key));
  assert.ok(allOccs.length > 50, 'expected multi-page occurrence count');

  const payload = buildWordFrequenciesExportPayload({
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
    topWordsLimit: 50,
    distributionSummary: hafsDist,
    familyGroups: hafsFamilies,
    wordRecords: [],
    collisionGroups: [],
    explorerSubmittedQuery: sampleGroup.displayKey,
    selectedFamilyGroup: sampleGroup,
    explorerForms: sampleGroup.forms.map((f, idx) => ({
      id: `word:${f.key}`,
      key: f.key,
      kind: 'single_word',
      count: f.count,
      isExcluded: idx === 0,
      occurrencesCount: f.count,
    })),
    explorerRawForms: [{ rawText: allOccs[0].rawText, count: 1 }],
    explorerOccurrences: allOccs.map((occ) => ({
      rowKey: `occ:${occ.id}`,
      surah: occ.surah,
      ayah: occ.ayah,
      wordOrderLabel: String(occ.wordIndex),
      rawText: occ.rawText,
      kind: 'single_word',
    })),
    explorerActiveCount: allOccs.length,
    explorerActiveFormsCount: Math.max(0, sampleGroup.forms.length - 1),
    explorerTotalFormsCount: sampleGroup.forms.length,
    explorerExcludedFormKeys: [sampleGroup.forms[0].key],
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

  const occTable = payload.seriesTables.find((t) => t.id === 'explorer_occurrences')!;
  assert.equal(occTable.rows.length, allOccs.length, 'must export all occurrences, not just page 1');
  assert.equal(occTable.rows[0].rawText, allOccs[0].rawText, 'raw Quranic text must match verbatim');
  assert.ok(payload.metadata.exclusions && payload.metadata.exclusions.length > 0);

  const xlsxRes = await buildXlsxExport(payload);
  const wb = await reloadWorkbook(xlsxRes.file.content as Uint8Array);
  const occSheet = wb.worksheets.find((ws) => ws.rowCount === allOccs.length + 1);
  assert.ok(occSheet, 'occurrences worksheet must contain all rows + header');
  assert.equal(occSheet.getRow(2).getCell(7).value, allOccs[0].rawText);
});

test('Phase 9: WordFrequenciesLab relations covers numeric, cooccurrence, and two-word compare', async () => {
  const recA = hafsRepo.sortedByCountDesc.find((r) => r.count >= 40 && r.count <= 150)!;
  const recB = hafsRepo.sortedByCountDesc.find((r) => r.key !== recA.key && r.count >= 20 && r.count <= 120)!;
  const occsA = getOccurrencesForKey(hafsRepo, recA.key);
  const occsB = getOccurrencesForKey(hafsRepo, recB.key);

  // Numeric
  const numRes = findGroupedFrequencyRelationsForCount({
    repository: hafsRepo,
    targetCount: recA.count,
    relationType: 'equal',
    searchMode: 'orthographic',
    groupingMode: 'affixes',
  });
  const numPayload = buildWordFrequenciesExportPayload({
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
    topWordsLimit: 50,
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
    relationCriterion: 'equal',
    relationCriterionLabel: 'تساوي التكرار',
    relationQuery: recA.key,
    compareQuery: '',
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
    numericRelationResult: {
      targetCount: numRes.targetCount,
      expectedCount: numRes.expectedCount,
      effectiveTolerance: 0,
      isExactMatchOnly: true,
      matches: numRes.matches.map((group) => ({ group, delta: 0 })),
    },
    cooccurrenceResult: null,
    twoWordComparisonResult: null,
  });
  assert.ok(numPayload.seriesTables.some((t) => t.id === 'numeric_relation_matches'));

  // Cooccurrence
  const coocRes = findGroupedAyahCooccurrences({
    repository: hafsRepo,
    targetOccurrences: occsA,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    excludedKeys: new Set([recA.key]),
    excludeCommonParticles: true,
    sortBy: 'shared_count',
  });
  const coocPayload = buildWordFrequenciesExportPayload({
    ...({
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
      topWordsLimit: 50,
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
      relationCriterion: 'cooccurrence',
      relationCriterionLabel: 'المصاحبة في الآيات',
      relationQuery: recA.key,
      compareQuery: '',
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
      cooccurrenceResult: coocRes,
      twoWordComparisonResult: null,
    }),
  });
  assert.ok(coocPayload.seriesTables.some((t) => t.id === 'cooccurrence_matches'));

  // Two-word compare
  const cmpRes = compareTwoWordSelections(occsA, occsB);
  const cmpPayload = buildWordFrequenciesExportPayload({
    activeSection: 'relations',
    scope: 'all',
    riwayah: 'hafs',
    level: 'orthographic',
    policyId: hafsRepo.policyId,
    appliedPolicy: DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    tokenizationStrategyLabel: 'التقطيع الإملائي الرسمي',
    totalAyahs: hafsRepo.totalAyahs,
    totalWords: hafsRepo.totalWords,
    uniqueKeysCount: hafsRepo.uniqueKeysCount,
    surahNameByNumber: getSurahName,
    sessionExclusions: [],
    topWordsLimit: 50,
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
  assert.ok(cmpPayload.seriesTables.some((t) => t.id === 'two_word_comparison'));
  const cmpXlsx = await buildXlsxExport(cmpPayload);
  const wb = await reloadWorkbook(cmpXlsx.file.content as Uint8Array);
  assert.ok(wb.worksheets.length >= 2);
});

test('Phase 9: OpeningsAndFamiliesLab exports 29 Muqattaat + full verbatim verse heatmap and excludes hawameem from families', async () => {
  const hm = buildBaqarahHeatmapState();
  const baqarah = kufiSurahs.find((s) => s.number === 2)!;
  const baqarahMeta = MUQATTAAT_SURAHS[0];
  const openingStats = baqarahMeta.letters.map((ltr) => ({
    letter: ltr,
    letterName: ARABIC_LETTER_NAMES[ltr] || ltr,
    count: baqarah.letters?.plainCounts?.[ltr] ?? 0,
    percentageInSurah: Number((baqarah.letters?.plainPercentages?.[ltr] ?? 0).toFixed(2)),
    quranAvg: Number((((kufiLetterStats.globalStats[ltr]?.totalOccurrences ?? 0) / 320000) * 100).toFixed(2)),
    relativeRatio: 1.05,
    isHigherThanAverage: true,
  }));

  const nonHawameem = SURAH_FAMILIES.filter((f) => f.id !== 'hawameem');

  const muqPayload = buildOpeningsAndFamiliesExportPayload({
    activeTab: 'muqattaat',
    scope: 'all',
    mushaf: { id: 'hafs', name: 'مصحف المدينة (حفص)', riwayah: 'hafs' },
    statisticalStandard: {
      id: BASELINE_STANDARD_PROFILE.id,
      name: BASELINE_STANDARD_PROFILE.name,
      hash: BASELINE_STANDARD_PROFILE.hash,
    },
    surahs: kufiSurahs,
    allMuqattaat: MUQATTAAT_SURAHS,
    filteredMuqattaat: MUQATTAAT_SURAHS.slice(0, 5),
    muqattaatSearch: '',
    muqattaatSearchMode: 'orthographic',
    selectedMuqattaat: baqarahMeta,
    selectedSurahData: baqarah,
    openingLettersStats: openingStats,
    heatmapState: hm,
    nonHawameemFamilies: nonHawameem,
    selectedFamily: nonHawameem[0],
  });

  const dirTable = muqPayload.seriesTables.find((t) => t.id === 'muqattaat_surahs_directory')!;
  const versesTable = muqPayload.seriesTables.find((t) => t.id === 'muqattaat_verses_map')!;
  assert.equal(dirTable.rows.length, 29, 'must include all 29 Muqattaat surahs');
  assert.equal(versesTable.rows.length, 286, 'must include all 286 verses of Al-Baqarah');
  assert.equal(
    versesTable.rows[0].textUthmani,
    kufiCorpus.find((c) => c.number === 2)!.ayahs[0].textUthmani,
    'Al-Baqarah ayah 1 must match verbatim Uthmani text'
  );

  // Filtered scope respects active search
  const filteredMuq = buildOpeningsAndFamiliesExportPayload({
    activeTab: 'muqattaat',
    scope: 'filtered',
    mushaf: { id: 'hafs', name: 'مصحف المدينة (حفص)', riwayah: 'hafs' },
    statisticalStandard: { id: BASELINE_STANDARD_PROFILE.id, name: BASELINE_STANDARD_PROFILE.name },
    surahs: kufiSurahs,
    allMuqattaat: MUQATTAAT_SURAHS,
    filteredMuqattaat: MUQATTAAT_SURAHS.slice(0, 5),
    muqattaatSearch: 'الم',
    muqattaatSearchMode: 'orthographic',
    selectedMuqattaat: baqarahMeta,
    selectedSurahData: baqarah,
    openingLettersStats: openingStats,
    heatmapState: hm,
    nonHawameemFamilies: nonHawameem,
    selectedFamily: nonHawameem[0],
  });
  assert.equal(filteredMuq.seriesTables.find((t) => t.id === 'muqattaat_surahs_directory')!.rows.length, 5);
  assert.equal(filteredMuq.seriesTables.find((t) => t.id === 'muqattaat_verses_map')!.rows.length, 10);

  // Families tab MUST NOT duplicate hawameem
  const famPayload = buildOpeningsAndFamiliesExportPayload({
    activeTab: 'families',
    scope: 'all',
    mushaf: { id: 'hafs', name: 'مصحف المدينة (حفص)', riwayah: 'hafs' },
    statisticalStandard: { id: BASELINE_STANDARD_PROFILE.id, name: BASELINE_STANDARD_PROFILE.name },
    surahs: kufiSurahs,
    allMuqattaat: MUQATTAAT_SURAHS,
    filteredMuqattaat: MUQATTAAT_SURAHS,
    muqattaatSearch: '',
    muqattaatSearchMode: 'orthographic',
    selectedMuqattaat: baqarahMeta,
    selectedSurahData: baqarah,
    openingLettersStats: openingStats,
    heatmapState: null,
    nonHawameemFamilies: SURAH_FAMILIES, // intentionally pass ALL to confirm adapter itself filters out hawameem
    selectedFamily: nonHawameem[0],
  });
  const famSummary = famPayload.seriesTables.find((t) => t.id === 'families_summary')!;
  const famMap = famPayload.seriesTables.find((t) => t.id === 'families_surahs_map')!;
  assert.equal(famSummary.rows.length, 6, 'must export exactly 6 non-hawameem families');
  assert.ok(!famSummary.rows.some((r) => r.id === 'hawameem'), 'hawameem must never be duplicated');
  assert.ok(!famMap.rows.some((r) => r.familyId === 'hawameem'), 'hawameem surahs must never be duplicated');

  const xlsxRes = await buildXlsxExport(muqPayload);
  const wb = await reloadWorkbook(xlsxRes.file.content as Uint8Array);
  assert.ok(wb.worksheets.length >= 6, 'metadata + 5 separated sheets');
});

test('Phase 9: QuranicPositionExplorer exports all 5 modes verbatim without pagination truncation', async () => {
  const idx = getCachedQuranicPositionIndex(kufiCorpus, BASELINE_STANDARD_PROFILE);
  const mushaf = { id: 'hafs', name: 'مصحف المدينة (حفص)', riwayah: 'hafs' };
  const std = {
    id: BASELINE_STANDARD_PROFILE.id,
    name: BASELINE_STANDARD_PROFILE.name,
    hash: BASELINE_STANDARD_PROFILE.hash,
  };
  const totals = {
    totalVerses: idx.totalVerses,
    totalWords: idx.totalWords,
    totalChars: idx.totalChars,
  };

  // 1. char mode
  const charRes = idx.getCharPosition(1)!;
  const charPayload = buildQuranicPositionExportPayload({
    mode: 'char',
    searchScope: 'quran',
    scope: 'all',
    selectedSurahNumber: 1,
    selectedSurahName: idx.getSurahBounds(1)!.surahName,
    mushaf,
    statisticalStandard: std,
    indexTotals: totals,
    surahBounds: idx.surahBounds,
    surahVersesList: [],
    filteredSurahVerses: [],
    surahVerseFilter: '',
    charResult: charRes,
    wordResult: null,
    wordSearchResult: null,
    verseResult: null,
    rangeResult: null,
  });
  const charTable = charPayload.seriesTables.find((t) => t.id === 'char_position_detail')!;
  assert.equal(charTable.rows[0].grapheme, charRes.grapheme);
  assert.equal(charTable.rows[0].verseTextUthmani, charRes.verse.textUthmani);
  assert.equal(charPayload.seriesTables.find((t) => t.id === 'surah_bounds_114')!.rows.length, 114);

  // 2. word mode
  const wordRes = idx.getWordPosition(1)!;
  const wordPayload = buildQuranicPositionExportPayload({
    mode: 'word',
    searchScope: 'surah',
    scope: 'all',
    selectedSurahNumber: 1,
    selectedSurahName: idx.getSurahBounds(1)!.surahName,
    mushaf,
    statisticalStandard: std,
    indexTotals: totals,
    surahBounds: idx.surahBounds,
    surahVersesList: idx.getVersesInSurah(1),
    filteredSurahVerses: idx.getVersesInSurah(1),
    surahVerseFilter: '',
    charResult: null,
    wordResult: wordRes,
    wordSearchResult: null,
    verseResult: null,
    rangeResult: null,
  });
  assert.equal(wordPayload.seriesTables.find((t) => t.id === 'word_position_detail')!.rows[0].token, wordRes.word.token);
  assert.equal(wordPayload.seriesTables.find((t) => t.id === 'surah_verses_list')!.rows.length, 7);

  // 3. verse mode
  const verseRes = idx.getVersePosition(1)!;
  const versePayload = buildQuranicPositionExportPayload({
    mode: 'verse',
    searchScope: 'quran',
    scope: 'all',
    selectedSurahNumber: 1,
    selectedSurahName: idx.getSurahBounds(1)!.surahName,
    mushaf,
    statisticalStandard: std,
    indexTotals: totals,
    surahBounds: idx.surahBounds,
    surahVersesList: [],
    filteredSurahVerses: [],
    surahVerseFilter: '',
    charResult: null,
    wordResult: null,
    wordSearchResult: null,
    verseResult: verseRes,
    rangeResult: null,
  });
  assert.equal(versePayload.seriesTables.find((t) => t.id === 'verse_position_detail')!.rows[0].textUthmani, verseRes.verse.textUthmani);

  // 4. range mode (60 verses, must export ALL 60, NOT 25!)
  const page1Range = idx.getRange('verse', 1, 60, 1, 25)!;
  const fullRange = idx.getRange('verse', 1, 60, 1, 60)!;
  const rangePayload = buildQuranicPositionExportPayload({
    mode: 'range',
    searchScope: 'quran',
    scope: 'all',
    selectedSurahNumber: 1,
    selectedSurahName: idx.getSurahBounds(1)!.surahName,
    mushaf,
    statisticalStandard: std,
    indexTotals: totals,
    surahBounds: idx.surahBounds,
    surahVersesList: [],
    filteredSurahVerses: [],
    surahVerseFilter: '',
    charResult: null,
    wordResult: null,
    wordSearchResult: null,
    verseResult: null,
    rangeResult: page1Range,
    fullRangeItems: fullRange.items,
  });
  const rangeTable = rangePayload.seriesTables.find((t) => t.id === 'range_items')!;
  assert.equal(rangeTable.rows.length, 60, 'range export must not be truncated to 25-row page');
  assert.ok(rangePayload.seriesTables.find((t) => t.id === 'range_surahs_spanned')!.rows.length >= 2);

  // 5. word-text mode with exclusions & XLSX reload
  const sampleWords = idx.words.slice(0, 40);
  const wtPayload = buildQuranicPositionExportPayload({
    mode: 'word-text',
    searchScope: 'quran',
    scope: 'filtered',
    selectedSurahNumber: 1,
    selectedSurahName: idx.getSurahBounds(1)!.surahName,
    mushaf,
    statisticalStandard: std,
    indexTotals: totals,
    surahBounds: idx.surahBounds,
    surahVersesList: [],
    filteredSurahVerses: [],
    surahVerseFilter: '',
    charResult: null,
    wordResult: null,
    wordSearchResult: {
      query: 'الله|الرحمن',
      matchType: 'orthographic',
      searchMode: 'orthographic',
      totalOccurrences: sampleWords.length,
      uniquePositionsCount: sampleWords.length,
      uniqueAyahsCount: new Set(sampleWords.map((w) => w.globalVerseIndex)).size,
      items: sampleWords.map((w) => ({
        word: w,
        verse: idx.verses[w.globalVerseIndex - 1],
        matchType: 'orthographic',
        matchedTerm: 'الله',
        termIndex: 0,
        matchedSlice: w.token,
        matchedWordIndices: [w.indexInVerse],
        rawMatchStart: 0,
        rawMatchEnd: w.token.length,
      })),
      allScopeItemsCount: sampleWords.length + 5,
      termResults: [
        { term: 'الله', termIndex: 0, kind: 'word', count: sampleWords.length },
        { term: 'الرحمن', termIndex: 1, kind: 'word', count: 5 },
      ],
      excludedTermIndices: [1],
      focusedTermIndex: 0,
    },
    verseResult: null,
    rangeResult: null,
  });

  const wtMatches = wtPayload.seriesTables.find((t) => t.id === 'word_text_matches')!;
  assert.equal(wtMatches.rows.length, 40);
  assert.equal(wtMatches.rows[0].wordToken, sampleWords[0].token);
  assert.ok(wtPayload.metadata.exclusions && wtPayload.metadata.exclusions.length === 1);

  const xlsxRes = await buildXlsxExport(wtPayload);
  const wb = await reloadWorkbook(xlsxRes.file.content as Uint8Array);
  const mSheet = wb.worksheets.find((ws) => ws.rowCount === 41);
  assert.ok(mSheet, 'word_text_matches sheet must contain 40 rows + header');
  assert.equal(typeof mSheet.getRow(2).getCell(2).value, 'number');
  assert.equal(mSheet.getRow(2).getCell(13).value, sampleWords[0].token);
});

test('Phase 9: Formula injection guard protects headers and cells in CSV & XLSX', async () => {
  const payload = buildQuranicPositionExportPayload({
    mode: 'word-text',
    searchScope: 'quran',
    scope: 'filtered',
    selectedSurahNumber: 1,
    selectedSurahName: 'الفاتحة',
    mushaf: { id: 'hafs', name: 'حفص', riwayah: 'hafs' },
    statisticalStandard: { id: 'baseline', name: 'baseline' },
    indexTotals: { totalVerses: 1, totalWords: 1, totalChars: 1 },
    surahBounds: [],
    surahVersesList: [],
    filteredSurahVerses: [],
    surahVerseFilter: '',
    charResult: null,
    wordResult: null,
    wordSearchResult: {
      query: '=SUM(1,2)',
      matchType: 'orthographic',
      searchMode: 'orthographic',
      totalOccurrences: 1,
      uniquePositionsCount: 1,
      uniqueAyahsCount: 1,
      items: [
        {
          word: {
            globalIndex: 1,
            surahNumber: 1,
            surahName: '+cmd|evil',
            verseNumberInSurah: 1,
            globalVerseIndex: 1,
            indexInVerse: 1,
            indexInSurah: 1,
            totalWordsInVerse: 1,
            totalWordsInSurah: 1,
            token: '=1+1',
            startChar: 1,
            endChar: 4,
            startCharInSurah: 1,
            endCharInSurah: 4,
            charCount: 4,
            letters: [],
            canonicalText: 'test',
            normalizedText: 'test',
          },
          verse: {
            globalIndex: 1,
            surahNumber: 1,
            surahName: '+cmd|evil',
            verseNumberInSurah: 1,
            textUthmani: '@SUM(A1)',
            startWord: 1,
            endWord: 1,
            startWordInSurah: 1,
            endWordInSurah: 1,
            wordCount: 1,
            startChar: 1,
            endChar: 4,
            startCharInSurah: 1,
            endCharInSurah: 4,
            charCount: 4,
            words: [],
          },
          matchType: 'orthographic',
          matchedTerm: '=SUM(1,2)',
          termIndex: 0,
          matchedSlice: '-HYPERLINK("http://x")',
          matchedWordIndices: [1],
          rawMatchStart: 0,
          rawMatchEnd: 4,
        },
      ],
      allScopeItemsCount: 1,
      termResults: [{ term: '=SUM(1,2)', termIndex: 0, kind: 'word', count: 1 }],
      excludedTermIndices: [],
      focusedTermIndex: null,
    },
    verseResult: null,
    rangeResult: null,
  });

  const csv = buildCsvExport(payload).files.map((f) => f.content).join('\n');
  assert.ok(!csv.includes(',=SUM(1,2)'), 'CSV must neutralize = formula');
  assert.ok(!csv.includes(',@SUM(A1)'), 'CSV must neutralize @ formula');

  const xlsx = await buildXlsxExport(payload);
  const wb = await reloadWorkbook(xlsx.file.content as Uint8Array);
  wb.worksheets.forEach((ws) => {
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        if (typeof cell.value === 'object' && cell.value !== null && 'formula' in cell.value) {
          assert.fail(`Unexpected Excel formula detected: ${JSON.stringify(cell.value)}`);
        }
      });
    });
  });
});
