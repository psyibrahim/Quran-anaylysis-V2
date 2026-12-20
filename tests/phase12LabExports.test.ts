import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { QuranSurahCorpus, SurahData } from '../src/types';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { findMatchingAyahsForWord, DEFAULT_LEXICAL_OPTIONS } from '../src/utils/lexicalFilters';
import { analyzeSurahLexiconWithStandard } from '../src/components/LexicalFilterControlPanel';
import { analyzeVerseLetterDistribution } from '../src/utils/verseLetterAnalysis';
import { analyzeSurahVerseHeatmap } from '../src/utils/verseHeatmapAnalysis';
import { calculateSurahGoldenRatio } from '../src/utils/goldenRatio';
import { indexSurahForWordBreakdown, evaluateWordBreakdownQuery } from '../src/utils/verseWordBreakdownEngine';
import { ARABIC_LETTER_NAMES, ARABIC_LETTERS, formatSurahName } from '../src/utils/arabic';
import {
  UTF8_BOM,
  buildCsvExport,
  buildJsonExport,
  buildPrintableReportHtml,
  buildXlsxExport,
  buildLetterRankingExportPayload,
  buildWordVersesExportPayload,
  buildRhymeVersesExportPayload,
  buildVerseWordBreakdownExportPayload,
  buildFormOccurrencesExportPayload,
  buildSurahDetailLettersExportPayload,
  buildSurahVerseLettersExportPayload,
  buildSurahVerseHeatmapExportPayload,
  buildSurahDetailWordsExportPayload,
  buildSurahDetailAyahsExportPayload,
  buildSurahDetailGoldenExportPayload,
  type ExportMushafMeta,
  type ExportStandardMeta,
} from '../src/export';

const rootDir = process.cwd();

const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const kufiSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/surahs_fatihah.json'), 'utf8')
) as SurahData[];

const kufiMushaf: ExportMushafMeta = {
  id: 'kufi',
  name: 'المصحف الكوفي (حفص)',
  riwayah: 'hafs',
};
const baselineStd: ExportStandardMeta = {
  id: BASELINE_STANDARD_PROFILE.id,
  name: BASELINE_STANDARD_PROFILE.name,
  hash: 'baseline-v1',
};

async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(bytes));
  return wb;
}

function findDataRowCount(ws: ExcelJS.Worksheet, expectedFirstHeader: string): { headerRow: number; dataRows: number } {
  let headerRow = -1;
  for (let r = 1; r <= Math.min(14, ws.rowCount); r++) {
    if (String(ws.getRow(r).getCell(1).value ?? '').trim() === expectedFirstHeader) {
      headerRow = r;
      break;
    }
  }
  assert.ok(headerRow > 0, `Header "${expectedFirstHeader}" not found in sheet "${ws.name}"`);
  let dataRows = 0;
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const v = ws.getRow(r).getCell(1).value;
    if (v === null || v === undefined || v === '') break;
    dataRows++;
  }
  return { headerRow, dataRows };
}

test('LetterRankingModal export: filtered Meccan non-zero vs all 114 surahs + XLSX reload + no duplicate surah word', async () => {
  const letter = 'ظ';
  const letterName = ARABIC_LETTER_NAMES[letter] || letter;

  const allItems = kufiSurahs
    .map((s) => ({
      surahNumber: s.number,
      surahName: s.name,
      revelationType: (s.isMeccan ? 'مكية' : 'مدنية') as 'مكية' | 'مدنية',
      count: s.letters.plainCounts[letter] || 0,
      percentage: s.letters.plainPercentages[letter] || 0,
      totalLettersDenom: s.letters.totalLettersPlain || s.totalChars,
      totalWords: s.totalWords,
      totalAnalyticalUnits: s.totalAnalyticalUnits ?? s.totalWords,
    }))
    .sort((a, b) => b.count - a.count || a.surahNumber - b.surahNumber);

  const zeroSurahs = kufiSurahs
    .filter((s) => (s.letters.plainCounts[letter] || 0) === 0)
    .map((s) => ({ number: s.number, name: s.name, revelationType: (s.isMeccan ? 'مكية' : 'مدنية') as 'مكية' | 'مدنية' }));

  const filteredItems = allItems.filter((it) => it.revelationType === 'مكية' && it.count > 0);
  const totalOccurrences = allItems.reduce((sum, it) => sum + it.count, 0);

  assert.ok(zeroSurahs.length > 0, 'Letter ظ should be absent from some surahs');
  assert.ok(filteredItems.length > 0 && filteredItems.length < 114);

  const filteredPayload = buildLetterRankingExportPayload({
    letter,
    letterName,
    metric: 'count',
    sortOrder: 'desc',
    typeFilter: 'Meccan',
    excludeZeroCount: true,
    searchQuery: '',
    categoriesCount: ARABIC_LETTERS.length,
    isSplitActive: false,
    totalOccurrences,
    presentCount: 114 - zeroSurahs.length,
    zeroCount: zeroSurahs.length,
    maxCount: { surahName: allItems[0].surahName, count: allItems[0].count, pct: allItems[0].percentage },
    minCount: { surahName: allItems.filter((x) => x.count > 0).slice(-1)[0].surahName, count: 1, pct: 0.1, tiedCount: 1 },
    maxPct: { surahName: allItems[0].surahName, count: allItems[0].count, pct: allItems[0].percentage },
    minPct: { surahName: allItems[0].surahName, count: 1, pct: 0.1, tiedCount: 1 },
    zeroSurahs,
    rankedSurahs: filteredItems,
    totalAvailableCount: 114,
    scope: 'filtered',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });

  const csvRes = buildCsvExport(filteredPayload, { fileName: 'letter-ranking-test' });
  assert.ok(csvRes.files && csvRes.files.length >= 2);
  const csvContent = String(csvRes.files![0].content);
  assert.ok(csvContent.startsWith(UTF8_BOM));
  assert.ok(!csvContent.includes('سورة سورة'));

  const jsonRes = buildJsonExport(filteredPayload, { fileName: 'letter-ranking-test' });
  const parsed = JSON.parse(String(jsonRes.file.content));
  const rankingTable = parsed.data.seriesTables.find((t: { id: string }) => t.id === 'letter_ranking_surahs');
  assert.equal(rankingTable.rows.length, filteredItems.length);
  assert.equal(typeof rankingTable.rows[0].count, 'number');

  const xlsxRes = await buildXlsxExport(filteredPayload, { fileName: 'letter-ranking-test' });
  const wb = await loadWorkbook(xlsxRes.file.content);
  assert.ok(wb.worksheets.length >= 4); // Summary + Extremes + Ranking + Zero surahs
  const rankingSheet = wb.worksheets.find((ws) => ws.name.includes('ترتيب السور'))!;
  assert.ok(rankingSheet, 'Ranking sheet missing');
  const { headerRow, dataRows } = findDataRowCount(rankingSheet, 'الترتيب');
  assert.equal(dataRows, filteredItems.length);
  assert.equal(typeof rankingSheet.getRow(headerRow + 1).getCell(5).value, 'number');

  const printRes = buildPrintableReportHtml(filteredPayload);
  assert.ok(printRes.html.includes('dir="rtl"'));
  assert.ok(!printRes.html.includes('سورة سورة'));
  assert.ok(printRes.html.includes(formatSurahName(filteredItems[0].surahName)));
});

test('WordVersesModal export: exports all matching ayahs without 30-item pagination truncation and preserves verbatim text', async () => {
  const baqarah = kufiCorpus.find((s) => s.number === 2)!;
  const word = 'الله';
  const result = findMatchingAyahsForWord(baqarah.ayahs, word, DEFAULT_LEXICAL_OPTIONS);
  assert.ok(result.matchingAyahs.length > 60, `Expected >60 matching ayahs for الله in Al-Baqarah, got ${result.matchingAyahs.length}`);

  const rows = result.matchingAyahs.map((m) => ({
    surahNumber: 2,
    surahName: baqarah.name,
    ayahNumber: m.ayah.numberInSurah,
    juz: m.ayah.juz,
    page: m.ayah.page,
    occurrencesCount: m.occurrencesCount,
    matchedForms: (m.matchedUnits || []).map((u) => u.surface).join('، ') || word,
    textUthmani: m.ayah.textUthmani,
  }));

  const payload = buildWordVersesExportPayload({
    word,
    surahName: baqarah.name,
    surahNumber: 2,
    totalSurahAyahs: baqarah.ayahs.length,
    totalOccurrences: result.totalOccurrences,
    matchingAyahsCount: result.matchingAyahs.length,
    coveragePercentage: Number(((result.matchingAyahs.length / baqarah.ayahs.length) * 100).toFixed(1)),
    excludedNonMatchingCount: baqarah.ayahs.length - result.matchingAyahs.length,
    normalizationLevel: 'L3',
    searchMode: 'orthographic',
    internalSearch: '',
    selectedVariantFilter: null,
    mergedVariants: [{ variant: 'الله', count: result.totalOccurrences }],
    rows,
    totalAvailableCount: rows.length,
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });

  const xlsxRes = await buildXlsxExport(payload, { fileName: 'word-verses-test' });
  const wb = await loadWorkbook(xlsxRes.file.content);
  const ayahsSheet = wb.worksheets.find((ws) => ws.name.includes('الشواهد القرآنية'))!;
  assert.ok(ayahsSheet, 'Matching ayahs sheet missing');
  const { headerRow, dataRows } = findDataRowCount(ayahsSheet, 'رقم السورة');
  assert.equal(dataRows, rows.length, 'Must export ALL matching ayahs, not a 30-row page');
  assert.equal(String(ayahsSheet.getRow(headerRow + 1).getCell(8).value), rows[0].textUthmani);
  assert.equal(String(ayahsSheet.getRow(headerRow + rows.length).getCell(8).value), rows[rows.length - 1].textUthmani);

  const printRes = buildPrintableReportHtml(payload);
  assert.ok(printRes.html.includes(rows[0].textUthmani));
  assert.ok(printRes.html.includes(rows[rows.length - 1].textUthmani));
  assert.ok(!printRes.html.includes('سورة سورة'));
});

test('RhymeVersesModal export: full corpus/surah rows, verbatim last word & ayah text, and sub-variants sheet', async () => {
  const shuara = kufiCorpus.find((s) => s.number === 26)!;
  const rows = shuara.ayahs.slice(0, 45).map((a) => {
    const words = a.textUthmani.trim().split(/\s+/);
    const rawLast = words[words.length - 1];
    return {
      surahNumber: shuara.number,
      surahName: shuara.name,
      ayahNumber: a.numberInSurah,
      juz: a.juz,
      page: a.page,
      lastWord: rawLast,
      rawLastWord: rawLast,
      rhymeEnding: 'ون/ين',
      rhymeLetter: 'ن',
      rhymeLetterName: 'نون',
      harakah: 'سكون',
      ruleBadge: 'نون ساكنة',
      textUthmani: a.textUthmani,
    };
  });

  const payload = buildRhymeVersesExportPayload({
    rhymeTitle: 'ون / ين',
    rhymeValue: 'ون',
    rhymeType: 'pattern',
    levelLabel: 'القافية الصوتية',
    effectiveScope: 'corpus',
    scopeLabel: 'المصحف كاملاً',
    surahNumber: 0,
    totalScopeVerses: 6236,
    matchCount: rows.length,
    matchPercentage: Number(((rows.length / 6236) * 100).toFixed(2)),
    activeSubFilter: 'الكل',
    selectedSurahFilter: 'all',
    internalSearch: '',
    searchMode: 'orthographic',
    subVariants: [
      { label: 'الكل', count: rows.length },
      { label: 'ون', count: 25 },
      { label: 'ين', count: 20 },
    ],
    corpusSurahCounts: [{ surahNumber: 26, surahName: shuara.name, count: rows.length }],
    rows,
    totalAvailableCount: rows.length,
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });

  const xlsxRes = await buildXlsxExport(payload, { fileName: 'rhyme-verses-test' });
  const wb = await loadWorkbook(xlsxRes.file.content);
  assert.ok(wb.worksheets.length >= 4); // Summary + subVariants + corpusSurahCounts + matchingAyahs
  const ayahsSheet = wb.worksheets.find((ws) => ws.name.includes('شواهد الفاصلة'))!;
  assert.ok(ayahsSheet);
  const { headerRow, dataRows } = findDataRowCount(ayahsSheet, 'رقم السورة');
  assert.equal(dataRows, 45);
  assert.equal(String(ayahsSheet.getRow(headerRow + 1).getCell(11).value), rows[0].rawLastWord);
  assert.equal(String(ayahsSheet.getRow(headerRow + 1).getCell(13).value), rows[0].textUthmani);
});

test('VerseWordBreakdownModal export: exports forms, rawForms, grouped ayahs, and active exclusions table', async () => {
  const fatihah = kufiCorpus.find((s) => s.number === 1)!;
  const idx = indexSurahForWordBreakdown(fatihah.ayahs, {
    searchMode: 'orthographic',
    orthographicRules: undefined,
    mushafRasmRules: undefined,
    profile: BASELINE_STANDARD_PROFILE,
  });
  const excl = {
    excludedFormKeys: new Set<string>(['لله']),
    excludedOccurrenceIds: new Set<string>(['1:1']),
    excludedRawForms: new Set<string>(),
  };
  const evalRes = evaluateWordBreakdownQuery(idx, 'الله', 'affixes', excl);
  assert.ok(evalRes.totalCount > 0);

  const payload = buildVerseWordBreakdownExportPayload({
    surahNumber: 1,
    surahName: fatihah.name,
    activeQuery: 'الله',
    groupingMode: 'affixes',
    searchMode: 'orthographic',
    focusedFormKey: null,
    activeCount: evalRes.activeCount,
    totalCount: evalRes.totalCount,
    activeFormsCount: evalRes.activeFormsCount,
    totalFormsCount: evalRes.totalFormsCount,
    activeAyahsCount: 2,
    forms: evalRes.forms.map((f) => ({
      key: f.key,
      activeCount: f.count,
      totalCount: f.totalCount,
      ayahsCount: new Set(f.occurrences.map((o) => o.ayahNumber)).size,
      isExcluded: excl.excludedFormKeys.has(f.key),
      isFocused: false,
    })),
    rawForms: evalRes.activeRawForms.map((rf) => ({
      rawText: rf.rawText,
      activeCount: rf.count,
      totalCount: rf.totalCount,
      isExcluded: false,
    })),
    groupedAyahs: evalRes.allMatchedOccurrences.map((o) => ({
      ayahNumber: o.ayahNumber,
      totalOccs: 1,
      activeOccs: excl.excludedOccurrenceIds.has(o.id) ? 0 : 1,
      excludedOccs: excl.excludedOccurrenceIds.has(o.id) ? 1 : 0,
      status: excl.excludedOccurrenceIds.has(o.id) ? 'مُقصى بالكامل' : 'نشط',
      matchedRawForms: o.rawText,
      ayahText: idx.ayahTexts.get(o.ayahNumber) ?? '',
    })),
    excludedFormKeys: Array.from(excl.excludedFormKeys),
    excludedRawForms: [],
    excludedOccurrenceIds: Array.from(excl.excludedOccurrenceIds),
    totalAvailableAyahs: evalRes.allMatchedOccurrences.length,
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });

  const xlsxRes = await buildXlsxExport(payload, { fileName: 'breakdown-test' });
  const wb = await loadWorkbook(xlsxRes.file.content);
  const sheetNames = wb.worksheets.map((w) => w.name);
  assert.ok(sheetNames.some((n) => n.includes('الصيغ المطابقة')));
  assert.ok(sheetNames.some((n) => n.includes('الصيغ القرآنية')));
  assert.ok(sheetNames.some((n) => n.includes('المواضع')));
  assert.ok(sheetNames.some((n) => n.includes('سجل الإقصاءات')));
});

test('FormOccurrencesModal export: neutralizes Formula Injection while preserving Quranic text and numbers', async () => {
  const fatihah = kufiCorpus.find((s) => s.number === 1)!;
  const payload = buildFormOccurrencesExportPayload({
    title: '=SUM(A1:A2)',
    riwayah: 'hafs',
    isSpanMode: false,
    totalItemsCount: 2,
    activeOccurrencesCount: 1,
    activeAyahsCount: 1,
    totalAyahsCount: 2,
    breakdownRows: [
      {
        rowType: 'صيغة',
        parentKey: '+malicious',
        label: '@alert(1)',
        activeCount: 1,
        totalCount: 2,
        ayahsCount: 2,
        sharePercent: 50,
        status: 'مُقصى جزئياً',
      },
    ],
    ayahRows: fatihah.ayahs.slice(0, 2).map((a) => ({
      surahNumber: 1,
      surahName: fatihah.name,
      ayahNumber: a.numberInSurah,
      activeCount: 1,
      totalCount: 1,
      excludedCount: 0,
      status: 'نشط',
      textUthmani: a.textUthmani,
    })),
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });

  const csvRes = buildCsvExport(payload, { fileName: 'form-occurrences-test' });
  const breakdownCsv = csvRes.files.find((f) => String(f.content).includes('المستوى,الصيغة الأصلية'))!;
  assert.ok(breakdownCsv);
  const text = String(breakdownCsv.content);
  assert.ok(text.startsWith(UTF8_BOM));
  // Dangerous leading chars neutralized in CSV cells
  assert.ok(text.includes("'+malicious"));
  assert.ok(text.includes("'@alert(1)"));

  const xlsxRes = await buildXlsxExport(payload, { fileName: 'form-occurrences-test' });
  const wb = await loadWorkbook(xlsxRes.file.content);
  const bSheet = wb.worksheets.find((ws) => ws.name.includes('جدول الصيغ'))!;
  assert.ok(bSheet);
  const { headerRow } = findDataRowCount(bSheet, 'المستوى');
  const cellVal = bSheet.getRow(headerRow + 1).getCell(2).value;
  assert.ok(typeof cellVal === 'string' && !cellVal.startsWith('='));
  assert.equal(typeof bSheet.getRow(headerRow + 1).getCell(4).value, 'number');

  const ayahsSheet = wb.worksheets.find((ws) => ws.name.includes('المواضع القرآنية'))!;
  const aInfo = findDataRowCount(ayahsSheet, 'رقم السورة');
  assert.equal(String(ayahsSheet.getRow(aInfo.headerRow + 1).getCell(8).value), fatihah.ayahs[0].textUthmani);
});

test('SurahDetailModal all 6 new tabs export complete real data and pass XLSX reload', async () => {
  const baqarah = kufiCorpus.find((s) => s.number === 2)!;
  const baqarahMeta = kufiSurahs.find((s) => s.number === 2)!;
  const fatihah = kufiCorpus.find((s) => s.number === 1)!;
  const fatihahMeta = kufiSurahs.find((s) => s.number === 1)!;

  // 1. Tab: letters
  const lettersPayload = buildSurahDetailLettersExportPayload({
    surahNumber: baqarahMeta.number,
    surahName: baqarahMeta.name,
    revelationType: baqarahMeta.isMeccan ? 'مكية' : 'مدنية',
    letterSortBy: 'frequency',
    totalLettersPlain: baqarahMeta.letters.totalLettersPlain,
    totalLettersVocalized: baqarahMeta.letters.totalLettersVocalized,
    absentLetters: baqarahMeta.letters.absentLetters,
    lettersRows: ARABIC_LETTERS.map((l) => ({
      letter: l,
      plainCount: baqarahMeta.letters.plainCounts[l] || 0,
      plainPercent: baqarahMeta.letters.plainPercentages[l] || 0,
      vocalizedCount: baqarahMeta.letters.vocalizedCounts[l] || 0,
      vocalizedPercent: baqarahMeta.letters.vocalizedPercentages[l] || 0,
    })),
    diacriticsTotal: baqarahMeta.diacritics.total,
    diacriticsRows: [
      { label: 'فتحة ( َ )', count: baqarahMeta.diacritics.fatha },
      { label: 'ضمة ( ُ )', count: baqarahMeta.diacritics.damma },
      { label: 'كسرة ( ِ )', count: baqarahMeta.diacritics.kasra },
    ],
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const lettersWb = await loadWorkbook((await buildXlsxExport(lettersPayload)).file.content);
  assert.ok(lettersWb.worksheets.some((w) => w.name.includes('مقارنة الرسم')));

  // 2. Tab: verse-letters (Al-Baqarah has 286 ayahs — verify NO 50-ayah segmentation truncation!)
  const vla = analyzeVerseLetterDistribution(baqarah.ayahs, 'ل', 'verse-order', BASELINE_STANDARD_PROFILE);
  const vlPayload = buildSurahVerseLettersExportPayload({
    surahNumber: baqarah.number,
    surahName: baqarah.name,
    snapshot: {
      selectedLetter: 'ل',
      letterLabel: 'حرف «ل»',
      sortBy: 'verse-order',
      totalOccurrences: vla.totalOccurrences,
      versesWithLetter: vla.versesWithLetter,
      versesWithoutLetter: vla.versesWithoutLetter,
      maxOccurrenceInSingleVerse: vla.maxOccurrenceInSingleVerse,
      peakVerseNumber: vla.peakVerseNumber,
      averagePerVerse: vla.averagePerVerse,
      totalAyahs: baqarah.ayahs.length,
      items: vla.items,
    },
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const vlWb = await loadWorkbook((await buildXlsxExport(vlPayload)).file.content);
  const vlSheet = vlWb.worksheets.find((w) => w.name.includes('مسار حرف'))!;
  assert.ok(vlSheet);
  assert.equal(findDataRowCount(vlSheet, 'الترتيب المعروض').dataRows, 286, 'Must export ALL 286 ayahs without 50-ayah segment cap');

  // 3. Tab: verse-heatmap (filtered peak vs all)
  const hm = analyzeSurahVerseHeatmap(fatihah.ayahs, 'wordCount', BASELINE_STANDARD_PROFILE);
  const hmPayload = buildSurahVerseHeatmapExportPayload({
    surahNumber: fatihah.number,
    surahName: fatihah.name,
    snapshot: {
      metricKey: hm.metricKey,
      metricLabel: 'كثافة الكلمات القرآنية',
      filterTier: 'all',
      sortOrder: 'verse-order',
      totalVerses: hm.totalVerses,
      totalWords: hm.totalWords,
      totalAnalyticalUnits: hm.totalAnalyticalUnits,
      uniqueVocabularyCount: hm.uniqueVocabularyCount,
      minVal: hm.minVal,
      maxVal: hm.maxVal,
      avgVal: hm.avgVal,
      stdDev: hm.stdDev,
      peakVerseNumber: hm.peakVerseNumber,
      lowestVerseNumber: hm.lowestVerseNumber,
      topKeywords: hm.topKeywords,
      allItems: hm.items,
      displayedItems: hm.items,
    },
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const hmWb = await loadWorkbook((await buildXlsxExport(hmPayload)).file.content);
  assert.ok(hmWb.worksheets.some((w) => w.name.includes('بيانات الآيات')));
  assert.ok(hmWb.worksheets.some((w) => w.name.includes('الألفاظ المحورية')));

  // 4. Tab: words
  const lex = analyzeSurahLexiconWithStandard(
    fatihah.number,
    fatihah,
    DEFAULT_LEXICAL_OPTIONS,
    BASELINE_STANDARD_PROFILE,
    'L3'
  );
  const wordsPayload = buildSurahDetailWordsExportPayload({
    surahNumber: fatihahMeta.number,
    surahName: fatihahMeta.name,
    normalizationLevel: 'L3',
    ttrCalculationMode: 'raw',
    splitUnitLabel: 'الكلمات القرآنية',
    displayTotalTokens: lex.displayTotalTokens,
    displayUniqueWords: lex.displayUniqueWords,
    activeTTR: lex.activeTTR,
    guiraudIndex: lex.guiraudIndex,
    herdanC: lex.herdanC,
    avgWordLength: fatihahMeta.avgWordLength,
    totalOriginalTokens: lex.totalOriginalTokens,
    totalFilteredTokens: lex.totalFilteredTokens,
    uniqueFilteredWords: lex.uniqueFilteredWords,
    excludedTokensCount: lex.excludedTokensCount,
    topWordsLimit: 10,
    topWords: lex.topWords,
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const wordsWb = await loadWorkbook((await buildXlsxExport(wordsPayload)).file.content);
  assert.ok(wordsWb.worksheets.some((w) => w.name.includes('الكلمات الأكثر')));

  // 5. Tab: ayahs
  const ayahsPayload = buildSurahDetailAyahsExportPayload({
    surahNumber: fatihahMeta.number,
    surahName: fatihahMeta.name,
    totalAyahs: fatihahMeta.totalAyahs,
    shortestAyah: fatihahMeta.ayahs.shortestAyah,
    longestAyah: fatihahMeta.ayahs.longestAyah,
    verseEndings: fatihahMeta.ayahs.verseEndings,
    histogramSnapshot: {
      metricType: 'words',
      viewMode: 'histogram',
      unitLabel: 'كلمة قرآنية',
      mean: 4.14,
      median: 4,
      stdDev: 1.3,
      cv: 31.4,
      min: 2,
      max: 9,
      bins: [{ range: '1-5', min: 1, max: 5, count: 6, percentage: 85.7 }],
      verseLengths: fatihah.ayahs.map((a) => ({
        verseNumber: a.numberInSurah,
        words: a.textUthmani.split(/\s+/).length,
        analyticalUnits: a.textUthmani.split(/\s+/).length,
        chars: a.textUthmani.length,
        textUthmani: a.textUthmani,
      })),
    },
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const ayahsWb = await loadWorkbook((await buildXlsxExport(ayahsPayload)).file.content);
  assert.ok(ayahsWb.worksheets.some((w) => w.name.includes('أقصر وأطول')));
  assert.ok(ayahsWb.worksheets.some((w) => w.name.includes('المدرج التكراري')));
  assert.ok(ayahsWb.worksheets.some((w) => w.name.includes('أطوال جميع')));
  assert.ok(ayahsWb.worksheets.some((w) => w.name.includes('نمط فواصل')));

  // 6. Tab: golden
  const gm = calculateSurahGoldenRatio(fatihahMeta, fatihah.ayahs, BASELINE_STANDARD_PROFILE, 'kufi');
  const goldenPayload = buildSurahDetailGoldenExportPayload({
    surahNumber: fatihahMeta.number,
    surahName: fatihahMeta.name,
    goldenMetrics: gm,
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const goldenWb = await loadWorkbook((await buildXlsxExport(goldenPayload)).file.content);
  assert.ok(goldenWb.worksheets.some((w) => w.name.includes('مؤشرات الاتزان الذهبي')));
  assert.ok(goldenWb.worksheets.some((w) => w.name.includes('نقاط التموضع الذهبي')));
  const goldenPrint = buildPrintableReportHtml(goldenPayload);
  assert.ok(goldenPrint.html.includes('dir="rtl"'));
  assert.ok(!goldenPrint.html.includes('سورة سورة'));
});
