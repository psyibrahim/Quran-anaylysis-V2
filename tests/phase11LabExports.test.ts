import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { LetterStatsData, QuranSurahCorpus, SurahData } from '../src/types';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import { ARABIC_LETTER_NAMES, ARABIC_LETTERS, ABJAD_HAWWAZ_LETTERS, formatSurahName } from '../src/utils/arabic';
import { analyzeSurahDivergence } from '../src/utils/mushafVerseDiff';
import {
  UTF8_BOM,
  buildCsvExport,
  buildJsonExport,
  buildLettersComparatorExportPayload,
  buildLettersCumulativeExportPayload,
  buildMushafComparisonExportPayload,
  buildPrintableReportHtml,
  buildXlsxExport,
  type ExportMushafMeta,
  type ExportStandardMeta,
  type LettersComparatorExportSnapshot,
  type LettersCumulativeExportSnapshot,
} from '../src/export';

const rootDir = process.cwd();

const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const madaniCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];
const kufiSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/surahs_fatihah.json'), 'utf8')
) as SurahData[];
const madaniSurahs = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/surahs_madani.json'), 'utf8')
) as SurahData[];
const kufiLetterStats = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/letterStats_fatihah.json'), 'utf8')
) as LetterStatsData;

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
  for (let r = 1; r <= Math.min(12, ws.rowCount); r++) {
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

function buildComparisonEntry(num: number) {
  const k = kufiSurahs.find((s) => s.number === num)!;
  const m = madaniSurahs.find((s) => s.number === num)!;
  return {
    number: k.number,
    name: k.name,
    englishName: k.englishName,
    revelationType: k.revelationType,
    isMeccan: k.isMeccan,
    kufi: { ayahs: k.totalAyahs, words: k.totalWords, chars: k.totalChars, diversity: k.vocabularyDiversity },
    madani: { ayahs: m.totalAyahs, words: m.totalWords, chars: m.totalChars, diversity: m.vocabularyDiversity },
    diff: {
      ayahs: m.totalAyahs - k.totalAyahs,
      words: m.totalWords - k.totalWords,
      chars: m.totalChars - k.totalChars,
      isDifferent: m.totalAyahs !== k.totalAyahs,
    },
  };
}

function buildComparatorSnapshot(surahANum: number, surahBNum: number, sortOrder: LettersComparatorExportSnapshot['sortOrder']): LettersComparatorExportSnapshot {
  const surahA = kufiSurahs.find((s) => s.number === surahANum)!;
  const surahB = kufiSurahs.find((s) => s.number === surahBNum)!;
  const letters = kufiLetterStats.letters.length > 0 ? kufiLetterStats.letters : ARABIC_LETTERS;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const l of letters) {
    const a = surahA.letters.plainPercentages[l] || 0;
    const b = surahB.letters.plainPercentages[l] || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const similarityScore = normA === 0 || normB === 0 ? 0 : Number((dot / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(4));

  let rows = letters.map((letter) => {
    const countA = surahA.letters.plainCounts[letter] || 0;
    const pctA = Number((surahA.letters.plainPercentages[letter] || 0).toFixed(2));
    const countB = surahB.letters.plainCounts[letter] || 0;
    const pctB = Number((surahB.letters.plainPercentages[letter] || 0).toFixed(2));
    const countDiff = countA - countB;
    const pctDiff = Number((pctA - pctB).toFixed(2));
    return {
      letter,
      letterName: ARABIC_LETTER_NAMES[letter] || letter,
      countA,
      pctA,
      countB,
      pctB,
      countDiff,
      pctDiff,
      absPctDiff: Math.abs(pctDiff),
      favorsSurahA: pctDiff > 0,
      favorsSurahB: pctDiff < 0,
      isEqual: pctDiff === 0,
    };
  });

  if (sortOrder === 'diff_desc') rows = [...rows].sort((a, b) => b.absPctDiff - a.absPctDiff);
  if (sortOrder === 'abjadi') {
    rows = [...rows].sort((a, b) => {
      const iA = ABJAD_HAWWAZ_LETTERS.indexOf(a.letter);
      const iB = ABJAD_HAWWAZ_LETTERS.indexOf(b.letter);
      return (iA === -1 ? 999 : iA) - (iB === -1 ? 999 : iB);
    });
  }

  const topA = [...rows].sort((a, b) => b.pctDiff - a.pctDiff)[0] ?? null;
  const topB = [...rows].sort((a, b) => a.pctDiff - b.pctDiff)[0] ?? null;
  const absentInA = rows.filter((r) => r.countA === 0).map((r) => r.letter);
  const absentInB = rows.filter((r) => r.countB === 0).map((r) => r.letter);
  const sharedAbsent = absentInA.filter((l) => absentInB.includes(l));

  return {
    surahA: {
      number: surahA.number,
      name: surahA.name,
      revelationType: surahA.revelationType,
      totalAyahs: surahA.totalAyahs,
      totalWords: surahA.totalWords,
      totalChars: surahA.totalChars,
    },
    surahB: {
      number: surahB.number,
      name: surahB.name,
      revelationType: surahB.revelationType,
      totalAyahs: surahB.totalAyahs,
      totalWords: surahB.totalWords,
      totalChars: surahB.totalChars,
    },
    metric: 'percentage',
    sortOrder,
    similarityScore,
    lettersCount: letters.length,
    rows,
    highlights: { topA, topB, absentInA, absentInB, sharedAbsent },
  };
}

function buildCumulativeCurveSnapshot(
  surahNums: number[],
  orderMode: LettersCumulativeExportSnapshot['orderMode']
): LettersCumulativeExportSnapshot {
  const activeLetters = kufiLetterStats.letters.length > 0 ? kufiLetterStats.letters : ARABIC_LETTERS;
  const activeSurahs = surahNums.map((n) => kufiSurahs.find((s) => s.number === n)!);
  const totalMap: Record<number, number> = {};
  for (const s of activeSurahs) {
    totalMap[s.number] = activeLetters.reduce((acc, l) => acc + (s.letters.plainCounts[l] || 0), 0) || s.totalChars || 1;
  }

  let data: Array<Record<string, any>> = [];
  if (orderMode === 'surah-freq') {
    const ranked: Record<number, Array<{ char: string; count: number; pct: number }>> = {};
    const running: Record<number, number> = {};
    for (const s of activeSurahs) {
      running[s.number] = 0;
      const tot = totalMap[s.number];
      ranked[s.number] = activeLetters
        .map((l) => {
          const c = s.letters.plainCounts[l] || 0;
          return { char: l, count: c, pct: Number(((c / tot) * 100).toFixed(2)) };
        })
        .sort((a, b) => b.count - a.count || a.char.localeCompare(b.char, 'ar'));
    }
    data = Array.from({ length: activeLetters.length }, (_, idx) => {
      const rank = idx + 1;
      const entry: Record<string, any> = {
        rank,
        letter: activeSurahs.length > 1 ? `ر${rank}` : ranked[activeSurahs[0].number][idx].char,
      };
      for (const s of activeSurahs) {
        const it = ranked[s.number][idx];
        running[s.number] += it.count;
        const tot = totalMap[s.number];
        entry[`${s.name}_letter`] = it.char;
        entry[`${s.name}_count`] = it.count;
        entry[`${s.name}_pct`] = it.pct;
        entry[`${s.name}_cum_count`] = running[s.number];
        entry[`${s.name}_cum_pct`] = idx === activeLetters.length - 1 || running[s.number] >= tot ? 100 : Math.min(100, Number(((running[s.number] / tot) * 100).toFixed(2)));
      }
      return entry;
    });
  } else {
    const seq = orderMode === 'abjad' ? ABJAD_HAWWAZ_LETTERS : activeLetters;
    const running: Record<number, number> = {};
    for (const s of activeSurahs) running[s.number] = 0;
    data = seq.map((letter, idx) => {
      const entry: Record<string, any> = { rank: idx + 1, letter };
      for (const s of activeSurahs) {
        const c = s.letters.plainCounts[letter] || 0;
        const tot = totalMap[s.number];
        running[s.number] += c;
        entry[`${s.name}_letter`] = letter;
        entry[`${s.name}_count`] = c;
        entry[`${s.name}_pct`] = Number(((c / tot) * 100).toFixed(2));
        entry[`${s.name}_cum_count`] = running[s.number];
        entry[`${s.name}_cum_pct`] = idx === seq.length - 1 || running[s.number] >= tot ? 100 : Math.min(100, Number(((running[s.number] / tot) * 100).toFixed(2)));
      }
      return entry;
    });
  }

  const concentrationStats = activeSurahs.map((s) => {
    const tot = totalMap[s.number];
    const entries = activeLetters
      .map((l) => ({ char: l, count: s.letters.plainCounts[l] || 0, pct: ((s.letters.plainCounts[l] || 0) / tot) * 100 }))
      .sort((a, b) => b.count - a.count || a.char.localeCompare(b.char, 'ar'));
    let accum = 0;
    let p50Letters = 0;
    let p80Letters = 0;
    const p50Chars: string[] = [];
    const p80Chars: string[] = [];
    for (let i = 0; i < entries.length; i++) {
      accum += entries[i].pct;
      if (p50Letters === 0) {
        p50Chars.push(entries[i].char);
        if (accum >= 50) p50Letters = i + 1;
      }
      if (p80Letters === 0) {
        p80Chars.push(entries[i].char);
        if (accum >= 80) p80Letters = i + 1;
      }
    }
    return {
      surahNumber: s.number,
      surahName: s.name,
      totalLetters: tot,
      distinctCount: entries.filter((e) => e.count > 0).length,
      p50Letters,
      p50Chars,
      p80Letters,
      p80Chars,
    };
  });

  return {
    chartMode: 'surahs-curve',
    metricMode: 'percentage',
    orderMode,
    activeSurahs: activeSurahs.map((s) => ({
      number: s.number,
      name: s.name,
      revelationType: s.revelationType,
      totalChars: s.totalChars,
    })),
    activeLetters,
    cumulativeAlphabetData: data,
    concentrationStats,
    accumulationLetter: 'ق',
    accumulationLetterName: ARABIC_LETTER_NAMES['ق'] || 'قاف',
    accumulationLetterSummary: { totalCount: 0, surahsWithLetter: 0, maxSurahName: '', maxCount: 0 },
    midpointSurah: null,
    mushafAccumulationData: [],
    filteredMushafSurahs: [],
    surahSearchQuery: '',
    surahCategoryFilter: 'all',
    inspectedSurahNumber: 1,
    inspectedRankIndex: 0,
  };
}

function buildAccumulationSnapshot(letter: string, categoryFilter: LettersCumulativeExportSnapshot['surahCategoryFilter']): LettersCumulativeExportSnapshot {
  let running = 0;
  let surahsWithLetter = 0;
  let maxSurahName = '';
  let maxCount = 0;
  const rows = kufiSurahs.map((s) => {
    const countInSurah = s.letters.plainCounts[letter] || 0;
    const pctInSurah = s.letters.plainPercentages[letter] || 0;
    running += countInSurah;
    if (countInSurah > 0) {
      surahsWithLetter++;
      if (countInSurah > maxCount) {
        maxCount = countInSurah;
        maxSurahName = s.name;
      }
    }
    return {
      number: s.number,
      rawName: s.name,
      type: s.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
      countInSurah,
      pctInSurah,
      cumulativeTotal: running,
    };
  });
  const half = running / 2;
  const mid = rows.find((r) => r.cumulativeTotal >= half) ?? rows[0];
  const filtered = rows.filter((d) => {
    if (categoryFilter === 'zero') return d.countInSurah === 0;
    if (categoryFilter === 'top') return d.countInSurah > 0;
    if (categoryFilter === 'meccan') return d.type === 'مكية';
    if (categoryFilter === 'medinan') return d.type === 'مدنية';
    return true;
  });

  return {
    chartMode: 'mushaf-accumulation',
    metricMode: 'count',
    orderMode: 'surah-freq',
    activeSurahs: [{ number: 1, name: kufiSurahs[0].name, revelationType: kufiSurahs[0].revelationType, totalChars: kufiSurahs[0].totalChars }],
    activeLetters: kufiLetterStats.letters,
    cumulativeAlphabetData: [],
    concentrationStats: [],
    accumulationLetter: letter,
    accumulationLetterName: ARABIC_LETTER_NAMES[letter] || letter,
    accumulationLetterSummary: { totalCount: running, surahsWithLetter, maxSurahName, maxCount },
    midpointSurah: { number: mid.number, rawName: mid.rawName, cumulativeTotal: mid.cumulativeTotal },
    mushafAccumulationData: rows,
    filteredMushafSurahs: filtered,
    surahSearchQuery: '',
    surahCategoryFilter: categoryFilter,
    inspectedSurahNumber: mid.number,
    inspectedRankIndex: 0,
  };
}

test('MushafComparisonLab: no duplicate "سورة سورة" & supports both diff > 0 and totalDiv === 0 without fabricating rows', async () => {
  // 1. Real surah WITH diffs: Al-Fatihah (#1)
  const k1 = kufiCorpus.find((s) => s.number === 1)!;
  const m1 = madaniCorpus.find((s) => s.number === 1)!;
  const div1 = analyzeSurahDivergence(1, k1.ayahs, m1.ayahs);
  assert.ok(div1.divergentAyahNumbers.length > 0, 'Al-Fatihah must have diffs between Hafs and Warsh');

  const comp1 = buildComparisonEntry(1);
  const payloadWithDiffs = buildMushafComparisonExportPayload({
    surahNumber: 1,
    surahName: comp1.name,
    currentComparison: comp1,
    divergenceAnalysis: div1,
    kufiCorpusSurah: k1,
    madaniCorpusSurah: m1,
    filteredKufiAyahNumbers: div1.divergentAyahNumbers,
    comparisonList: [comp1],
    totalSurahsAvailable: 114,
    scope: 'all',
    kufiMushafName: 'المصحف الكوفي (حفص)',
    madaniMushafName: 'المصحف المدني (ورش)',
    statisticalStandard: baselineStd,
  });
  assert.ok(!payloadWithDiffs.metadata.reportTitle.includes('سورة سورة'));
  assert.ok(!payloadWithDiffs.summaryTable.title.includes('سورة سورة'));
  assert.ok(payloadWithDiffs.differentTable.rows.length > 0);
  assert.equal(payloadWithDiffs.metadata.exportedCount, payloadWithDiffs.differentTable.rows.length);

  // 2. Real surah WITH ZERO diffs (find one directly from corpus)
  let zeroSurahNum = -1;
  let zeroDiv: ReturnType<typeof analyzeSurahDivergence> | null = null;
  for (let n = 114; n >= 1; n--) {
    const k = kufiCorpus.find((s) => s.number === n)!;
    const m = madaniCorpus.find((s) => s.number === n)!;
    const d = analyzeSurahDivergence(n, k.ayahs, m.ayahs);
    if (d.divergentAyahNumbers.length === 0) {
      zeroSurahNum = n;
      zeroDiv = d;
      break;
    }
  }
  assert.ok(zeroSurahNum > 0 && zeroDiv, 'Expected at least one surah with 0 Hafs/Warsh differences');

  const kZ = kufiCorpus.find((s) => s.number === zeroSurahNum)!;
  const mZ = madaniCorpus.find((s) => s.number === zeroSurahNum)!;
  const compZ = buildComparisonEntry(zeroSurahNum);
  const payloadZero = buildMushafComparisonExportPayload({
    surahNumber: zeroSurahNum,
    surahName: compZ.name,
    currentComparison: compZ,
    divergenceAnalysis: zeroDiv!,
    kufiCorpusSurah: kZ,
    madaniCorpusSurah: mZ,
    filteredKufiAyahNumbers: [],
    comparisonList: [compZ],
    totalSurahsAvailable: 114,
    scope: 'all',
    kufiMushafName: 'المصحف الكوفي (حفص)',
    madaniMushafName: 'المصحف المدني (ورش)',
    statisticalStandard: baselineStd,
  });

  assert.equal(payloadZero.differentTable.rows.length, 0, 'Must not fabricate diff rows');
  assert.equal(payloadZero.diffsTable.rows.length, 0, 'Must not fabricate V2 unit rows');
  assert.equal(payloadZero.evidencesTable.rows.length, 0, 'Must not fabricate evidence rows');
  assert.equal(payloadZero.metadata.exportedCount, 0, 'exportedCount must honestly be 0');
  assert.ok(payloadZero.summaryTable.rows.length >= 7, 'Comparison summary must still be exported');
  assert.ok(payloadZero.metadata.notes?.some((n) => n.includes('دون اختلاق صفوف')));
  assert.ok(!payloadZero.metadata.reportTitle.includes('سورة سورة'));

  const xlsxZero = await buildXlsxExport(payloadZero);
  const wbZero = await loadWorkbook(xlsxZero.file.content);
  assert.ok(wbZero.worksheets.length >= 2);

  // Static check on MushafComparisonLab.tsx confirming totalDiv === 0 enables ExportMenu
  const src = fs.readFileSync(path.join(rootDir, 'src/components/MushafComparisonLab.tsx'), 'utf8');
  assert.ok(src.includes('count: totalDiv > 0 ? totalDiv : 1'));
  assert.ok(!src.includes('سورة ${formatSurahName('));
});

test('LettersLab comparator: exports real two-surah comparison, cosine similarity, signed diffs & XLSX reload', async () => {
  const snap = buildComparatorSnapshot(1, 112, 'diff_desc');
  const payload = buildLettersComparatorExportPayload({
    snapshot: snap,
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });

  assert.equal(payload.metadata.subView, 'comparator');
  assert.equal(payload.summaryMetrics.find((m) => m.key === 'cosine_similarity')?.value, snap.similarityScore);
  const diffTable = payload.seriesTables.find((t) => t.id === 'comparator_letters_diff')!;
  assert.equal(diffTable.rows.length, 28);
  // First row must be the largest absolute percentage difference (diff_desc sort order honored)
  assert.equal(diffTable.rows[0].letter, snap.rows[0].letter);
  assert.equal(diffTable.rows[0].absPctDiff, snap.rows[0].absPctDiff);
  assert.equal(diffTable.rows[0].pctDiff, snap.rows[0].pctDiff);
  assert.ok(diffTable.rows.some((r) => typeof r.pctDiff === 'number' && (r.pctDiff as number) < 0), 'Expected negative signed pctDiff values');

  const summaryTable = payload.seriesTables.find((t) => t.id === 'comparator_surah_summary')!;
  assert.equal(summaryTable.rows.length, 2);
  assert.equal(summaryTable.rows[0].number, 1);
  assert.equal(summaryTable.rows[1].number, 112);

  const highlightsTable = payload.seriesTables.find((t) => t.id === 'comparator_highlights')!;
  assert.equal(highlightsTable.rows.length, 5);

  const csv = buildCsvExport(payload);
  assert.ok(csv.files.every((f) => String(f.content).startsWith(UTF8_BOM)));
  const json = JSON.parse(buildJsonExport(payload).file.content);
  assert.equal(json.metadata.settings.cosineSimilarity, snap.similarityScore);
  assert.equal(json.metadata.settings.sortOrder, 'diff_desc');

  const xlsx = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsx.file.content);
  const sheet = wb.worksheets.find((ws) => {
    for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
      if (String(ws.getRow(r).getCell(2).value ?? '').trim() === 'الحرف / الفئة') return true;
    }
    return false;
  })!;
  assert.ok(sheet, 'Expected comparator_letters_diff worksheet');
  const { headerRow, dataRows } = findDataRowCount(sheet, 'الترتيب المعروض');
  assert.equal(dataRows, 28);
  assert.equal(sheet.views[0].rightToLeft, true);
  // Check percent column (5 = pctA) is stored as 0..1 fraction while pctDiff (9) stays real signed number
  const pctAVal = sheet.getRow(headerRow + 1).getCell(5).value;
  assert.equal(typeof pctAVal, 'number');
  assert.ok((pctAVal as number) >= 0 && (pctAVal as number) <= 1);
  let sawNegativePctDiff = false;
  for (let r = headerRow + 1; r <= headerRow + dataRows; r++) {
    const v = sheet.getRow(r).getCell(9).value;
    if (typeof v === 'number' && v < 0) sawNegativePctDiff = true;
    if (v && typeof v === 'object' && 'formula' in v) assert.fail('Unexpected Excel formula');
  }
  assert.equal(sawNegativePctDiff, true, 'Real negative pctDiff must remain numeric in XLSX');
});

test('LettersLab cumulative: surahs-curve (Pareto + multi-surah Abjad) & XLSX reload', async () => {
  // Single surah Pareto
  const paretoSnap = buildCumulativeCurveSnapshot([1], 'surah-freq');
  const paretoPayload = buildLettersCumulativeExportPayload({
    snapshot: paretoSnap,
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const concTable = paretoPayload.seriesTables.find((t) => t.id === 'cumulative_concentration_summary')!;
  const curveTable = paretoPayload.seriesTables.find((t) => t.id === 'cumulative_pareto_curve')!;
  assert.equal(concTable.rows.length, 1);
  assert.equal(curveTable.rows.length, 28);
  assert.equal(curveTable.rows[27].s1_cumPct, 100);
  assert.equal(curveTable.rows[27].s1_cumCount, concTable.rows[0].totalLetters);

  // Multi-surah Abjad
  const multiSnap = buildCumulativeCurveSnapshot([1, 2], 'abjad');
  const multiPayload = buildLettersCumulativeExportPayload({
    snapshot: multiSnap,
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const multiCurve = multiPayload.seriesTables.find((t) => t.id === 'cumulative_pareto_curve')!;
  assert.equal(multiCurve.rows.length, 28);
  assert.equal(multiCurve.rows[0].axisLetter, 'ا');
  assert.equal(multiCurve.rows[27].s1_cumPct, 100);
  assert.equal(multiCurve.rows[27].s2_cumPct, 100);

  const xlsx = await buildXlsxExport(multiPayload);
  const wb = await loadWorkbook(xlsx.file.content);
  const curveSheet = wb.worksheets.find((ws) => {
    for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
      if (String(ws.getRow(r).getCell(1).value ?? '').trim() === 'الرتبة') return true;
    }
    return false;
  })!;
  assert.ok(curveSheet, 'Expected cumulative_pareto_curve worksheet');
  assert.equal(findDataRowCount(curveSheet, 'الرتبة').dataRows, 28);
});

test('LettersLab cumulative: mushaf-accumulation (114 surahs + filtered zero-count surahs) & XLSX reload', async () => {
  const fullSnap = buildAccumulationSnapshot('ق', 'all');
  const fullPayload = buildLettersCumulativeExportPayload({
    snapshot: fullSnap,
    scope: 'all',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const accumTable = fullPayload.seriesTables.find((t) => t.id === 'accumulation_mushaf_114')!;
  assert.equal(accumTable.rows.length, 114);
  const sumQaf = accumTable.rows.reduce((s, r) => s + Number(r.countInSurah || 0), 0);
  assert.equal(sumQaf, fullSnap.accumulationLetterSummary.totalCount);
  assert.equal(accumTable.rows[113].cumulativeTotal, sumQaf);
  assert.equal(accumTable.rows[113].cumulativeSharePct, 100);

  const zeroSnap = buildAccumulationSnapshot('ظ', 'zero');
  const zeroPayload = buildLettersCumulativeExportPayload({
    snapshot: zeroSnap,
    scope: 'filtered',
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });
  const zeroTable = zeroPayload.seriesTables.find((t) => t.id === 'accumulation_mushaf_114')!;
  assert.equal(zeroTable.rows.length, zeroSnap.filteredMushafSurahs.length);
  assert.ok(zeroTable.rows.length > 0 && zeroTable.rows.every((r) => r.countInSurah === 0));
  assert.ok(zeroPayload.metadata.exclusions?.some((e) => e.type === 'category_filter'));

  const xlsx = await buildXlsxExport(fullPayload);
  const wb = await loadWorkbook(xlsx.file.content);
  const sheet = wb.worksheets.find((ws) => {
    for (let r = 1; r <= Math.min(8, ws.rowCount); r++) {
      if (String(ws.getRow(r).getCell(6).value ?? '').trim() === 'المجموع التراكمي بالمصحف') return true;
    }
    return false;
  })!;
  assert.ok(sheet, 'Expected accumulation_mushaf_114 worksheet');
  assert.equal(findDataRowCount(sheet, 'رقم السورة').dataRows, 114);
});

test('Formula injection protection & Print HTML checks across Phase 11 reports', async () => {
  const poisonedSnap = buildComparatorSnapshot(1, 112, 'hijai');
  poisonedSnap.rows[0] = {
    ...poisonedSnap.rows[0],
    letterName: '=SUM(1,2)',
  };
  poisonedSnap.highlights = {
    topA: poisonedSnap.rows[0],
    topB: poisonedSnap.rows[1],
    absentInA: ['+cmd|evil'],
    absentInB: ['@SUM(A1)'],
    sharedAbsent: ['-HYPERLINK("http://x")'],
  };

  const payload = buildLettersComparatorExportPayload({
    snapshot: poisonedSnap,
    mushaf: kufiMushaf,
    statisticalStandard: baselineStd,
  });

  const csvBundle = buildCsvExport(payload);
  const allCsv = csvBundle.files.map((f) => String(f.content)).join('\n');
  assert.ok(allCsv.includes("'=SUM(1,2)"));
  assert.ok(allCsv.includes("'+cmd|evil"));
  assert.ok(allCsv.includes("'@SUM(A1)"));
  assert.ok(allCsv.includes("'-HYPERLINK"));

  const xlsx = await buildXlsxExport(payload);
  const wb = await loadWorkbook(xlsx.file.content);
  for (const ws of wb.worksheets) {
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        if (cell.value && typeof cell.value === 'object' && 'formula' in cell.value) {
          assert.fail(`Unexpected Excel formula: ${JSON.stringify(cell.value)}`);
        }
      });
    });
  }

  // Clean Print HTML checks
  const cmpPrint = buildPrintableReportHtml(
    buildLettersComparatorExportPayload({
      snapshot: buildComparatorSnapshot(1, 112, 'diff_desc'),
      mushaf: kufiMushaf,
      statisticalStandard: baselineStd,
    }),
    { assetBaseUrl: `file://${path.join(rootDir, 'public')}` }
  );
  assert.ok(cmpPrint.html.includes('dir="rtl"'));
  assert.ok(cmpPrint.html.includes('KFGQPC'));
  assert.ok(!cmpPrint.html.includes('سورة سورة'));
  assert.ok(cmpPrint.html.includes(formatSurahName(kufiSurahs[0].name)));
  assert.ok(cmpPrint.html.includes(formatSurahName(kufiSurahs[111].name)));

  const cumPrint = buildPrintableReportHtml(
    buildLettersCumulativeExportPayload({
      snapshot: buildAccumulationSnapshot('ق', 'all'),
      scope: 'all',
      mushaf: kufiMushaf,
      statisticalStandard: baselineStd,
    }),
    { assetBaseUrl: `file://${path.join(rootDir, 'public')}` }
  );
  assert.ok(cumPrint.html.includes('dir="rtl"'));
  assert.ok(cumPrint.html.includes('KFGQPC'));
  assert.ok(!cumPrint.html.includes('سورة سورة'));
});
