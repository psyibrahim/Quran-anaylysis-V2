import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { QuranSurahCorpus } from '../src/types';
import {
  DEFAULT_COLOR_PALETTE,
  UNIFIED_COLOR_IDS,
  type MutashabihatGroup,
  type PersonalVerseNote,
} from '../src/types/mutashabihat';
import { getCuratedMutashabihatGroups } from '../src/utils/mutashabihatEngine';
import { getSharedSearchEngine, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
import { filterMutashabihatSwitcherGroups } from '../src/components/mutashabihat/MutashabihatLab';
import {
  UTF8_BOM,
  buildCsvExport,
  buildJsonExport,
  buildMutashabihatCatalogExportPayload,
  buildMutashabihatCollectorSearchExportPayload,
  buildMutashabihatGroupComparisonExportPayload,
  buildMutashabihatPositionsExportPayload,
  buildPrintableReportHtml,
  buildXlsxExport,
  type ExportMushafMeta,
} from '../src/export';

const rootDir = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const madaniCorpus = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];

const kufiMushaf: ExportMushafMeta = {
  id: 'kufi',
  name: 'المصحف الكوفي (حفص)',
  riwayah: 'حفص عن عاصم',
};
const madaniMushaf: ExportMushafMeta = {
  id: 'madani',
  name: 'المصحف المدني (ورش)',
  riwayah: 'ورش عن نافع',
};

function cloneGroupWithAnnotations(base: MutashabihatGroup): MutashabihatGroup {
  const occurrences = base.occurrences.map((occ, idx) =>
    idx === 0
      ? {
          ...occ,
          ranges: [
            {
              id: 'rng_1',
              colorId: UNIFIED_COLOR_IDS.SHARED,
              startIndex: 0,
              endIndex: Math.min(1, occ.textUthmani.split(/\s+/).length - 1),
              note: 'مقطع مشترك لاختبار التصدير',
              indexedBy: 'word' as const,
            },
          ],
        }
      : { ...occ }
  );
  return {
    ...base,
    source: 'user',
    occurrences,
    differencesSummary: base.differencesSummary || 'ضابط تمييز تجريبي للاختبار',
  };
}

test('Phase 14.1: Active group comparison (parallel mode) exports separate tables, preserves Hafs/Warsh verbatim text, highlights, notes, and Mushaf order', async () => {
  for (const [mushaf, corpus] of [
    [kufiMushaf, kufiCorpus],
    [madaniMushaf, madaniCorpus],
  ] as const) {
    const curated = getCuratedMutashabihatGroups(corpus);
    assert.ok(curated.length > 0);
    const group = cloneGroupWithAnnotations(curated.find((g) => g.occurrences.length >= 2) || curated[0]);
    const firstOcc = group.occurrences[0];
    const notesByVerse: Record<string, PersonalVerseNote[]> = {
      [`${firstOcc.surahNumber}:${firstOcc.verseNumber}`]: [
        {
          id: 'note_1',
          text: 'ملاحظة شخصية لاختبار التصدير',
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-20T00:00:00.000Z',
        },
      ],
    };

    const payload = buildMutashabihatGroupComparisonExportPayload({
      group,
      palette: DEFAULT_COLOR_PALETTE,
      viewMode: 'parallel',
      showDiff: true,
      isColoringMode: false,
      referenceIndex: 0,
      personalNotesByVerse: notesByVerse,
      mushaf,
      searchMode: 'orthographic',
    });

    assert.equal(payload.kind, 'comparison');
    assert.equal(payload.metadata.labId, 'mutashabihat-lab');
    assert.equal(payload.metadata.subView, 'active-group-parallel');
    assert.equal(payload.metadata.mushaf?.id, mushaf.id);
    assert.equal(payload.summaryTable.rows.length, group.occurrences.length);
    assert.equal(payload.summaryTable.rows[0].isReference, true);
    assert.equal(payload.summaryTable.rows[0].textUthmani, firstOcc.textUthmani);
    assert.equal(payload.evidencesTable?.rows.length, group.occurrences.length);

    const highlightsTable = payload.extraTables?.find((t) => t.id === 'manual_highlights');
    assert.ok(highlightsTable && highlightsTable.rows.length === 1);
    assert.equal(highlightsTable.rows[0].colorName, 'المتشابهات');
    assert.equal(highlightsTable.rows[0].startWordNumber, 1);

    const notesTable = payload.extraTables?.find((t) => t.id === 'personal_notes');
    assert.ok(notesTable && notesTable.rows.length === 1);
    assert.equal(notesTable.rows[0].text, 'ملاحظة شخصية لاختبار التصدير');

    const posTable = payload.extraTables?.find((t) => t.id === 'mushaf_positions');
    assert.ok(posTable && posTable.rows.length === group.occurrences.length);
    for (let i = 1; i < posTable.rows.length; i++) {
      const prev = posTable.rows[i - 1];
      const curr = posTable.rows[i];
      const prevKey = (prev.surahNumber as number) * 1000 + (prev.verseNumber as number);
      const currKey = (curr.surahNumber as number) * 1000 + (curr.verseNumber as number);
      assert.ok(currKey >= prevKey, 'mushaf_positions must be sorted ascending');
    }

    // Reopen XLSX via ExcelJS
    const xlsx = await buildXlsxExport(payload);
    assert.ok(xlsx.file.byteSize > 0);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
    assert.ok(wb.worksheets.length >= 6);
    const summarySheet = wb.worksheets.find((ws) => ws.name.includes('ملخص المقارنة'));
    assert.ok(summarySheet, `Expected comparison summary sheet; got: ${wb.worksheets.map((w) => w.name).join(', ')}`);
    assert.equal(summarySheet.rowCount - 1, group.occurrences.length);
    assert.equal(typeof summarySheet.getRow(2).getCell(3).value, 'number');

    // CSV (BOM + separate files), JSON, Print HTML
    const csvBundle = buildCsvExport(payload);
    assert.ok(csvBundle.files.length >= 4);
    assert.ok(String(csvBundle.primary.content).startsWith(UTF8_BOM));
    assert.ok(csvBundle.files.some((f) => f.filename.includes('manual_highlights')));
    assert.ok(csvBundle.files.some((f) => f.filename.includes('personal_notes')));
    assert.ok(csvBundle.files.some((f) => f.filename.includes('mushaf_positions')));

    const jsonParsed = JSON.parse(String(buildJsonExport(payload).file.content));
    assert.equal(jsonParsed.reportType, 'comparison');
    assert.equal(jsonParsed.metadata.subView, 'active-group-parallel');
    assert.equal(jsonParsed.data.summaryTable.rows[0].textUthmani, firstOcc.textUthmani);

    const printBundle = buildPrintableReportHtml(payload);
    assert.ok(printBundle.html.includes('dir="rtl"'));
    assert.ok(printBundle.html.includes(group.title));
    assert.ok(!printBundle.html.includes('<script'));
  }
});

test('Phase 14.2: Active group comparison (pair mode) exports exact 2 selected verses and directional diffs', () => {
  const curated = getCuratedMutashabihatGroups(kufiCorpus);
  const group = curated.find((g) => g.occurrences.length >= 2)!;

  const pairPayload = buildMutashabihatGroupComparisonExportPayload({
    group,
    palette: DEFAULT_COLOR_PALETTE,
    viewMode: 'pair',
    showDiff: true,
    isColoringMode: false,
    referenceIndex: 1,
    pairIdxA: 0,
    pairIdxB: 1,
    mushaf: kufiMushaf,
    scope: 'selected',
  });

  assert.equal(pairPayload.metadata.subView, 'active-group-pair');
  assert.equal(pairPayload.metadata.scope, 'selected');
  assert.equal(pairPayload.summaryTable.rows.length, 2);
  assert.equal(pairPayload.metadata.exportedCount, 2);
  assert.equal(pairPayload.metadata.totalAvailableCount, group.occurrences.length);
  assert.equal(pairPayload.summaryTable.rows[1].isReference, true);
  assert.equal(pairPayload.evidencesTable?.rows.length, group.occurrences.length);
});

test('Phase 14.3: Catalog export respects orthographic/mushaf_rasm filters and satisfies all occurrence/category/surah invariants', async () => {
  const curated = getCuratedMutashabihatGroups(kufiCorpus);
  const annotated = curated.map((g, idx) => (idx === 0 ? cloneGroupWithAnnotations(g) : g));
  const firstOcc = annotated[0].occurrences[0];
  const allPersonalNotesByGroup: Record<string, Record<string, PersonalVerseNote[]>> = {
    [annotated[0].id]: {
      [`${firstOcc.surahNumber}:${firstOcc.verseNumber}`]: [
        {
          id: 'gn_1',
          text: 'ملاحظة على مستوى الفهرس',
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-20T00:00:00.000Z',
        },
      ],
    },
  };

  const allPayload = buildMutashabihatCatalogExportPayload({
    groups: annotated,
    totalAvailableGroups: annotated.length,
    scope: 'all',
    mushaf: kufiMushaf,
    searchMode: 'orthographic',
    allPersonalNotesByGroup,
  });

  assert.equal(allPayload.kind, 'analytics');
  assert.equal(allPayload.metadata.subView, 'groups-catalog-all');
  const catalogTable = allPayload.seriesTables.find((t) => t.id === 'groups_catalog')!;
  const occTable = allPayload.seriesTables.find((t) => t.id === 'group_occurrences')!;
  const catTable = allPayload.seriesTables.find((t) => t.id === 'category_distribution')!;
  const surahTable = allPayload.seriesTables.find((t) => t.id === 'surah_distribution')!;
  const notesTable = allPayload.seriesTables.find((t) => t.id === 'catalog_personal_notes')!;

  const sumCatalogOcc = catalogTable.rows.reduce((a, r) => a + (r.occurrencesCount as number), 0);
  const sumCatOcc = catTable.rows.reduce((a, r) => a + (r.occurrencesCount as number), 0);
  const sumSurahOcc = surahTable.rows.reduce((a, r) => a + (r.occurrencesCount as number), 0);

  assert.equal(catalogTable.rows.length, annotated.length);
  assert.equal(sumCatalogOcc, occTable.rows.length);
  assert.equal(sumCatOcc, occTable.rows.length);
  assert.equal(sumSurahOcc, occTable.rows.length);
  assert.equal(notesTable.rows.length, 1);

  const query = 'البقرة';
  const filteredGroups = filterMutashabihatSwitcherGroups(
    annotated,
    query,
    DEFAULT_ORTHOGRAPHIC_RULES,
    { mode: 'orthographic' }
  );
  assert.ok(filteredGroups.length > 0 && filteredGroups.length < annotated.length);

  const filteredPayload = buildMutashabihatCatalogExportPayload({
    groups: filteredGroups,
    totalAvailableGroups: annotated.length,
    scope: 'filtered',
    mushaf: kufiMushaf,
    searchMode: 'orthographic',
    filterQuery: query,
    allPersonalNotesByGroup,
  });
  assert.equal(filteredPayload.metadata.scope, 'filtered');
  assert.equal(filteredPayload.metadata.exportedCount, filteredGroups.length);
  assert.equal(filteredPayload.metadata.totalAvailableCount, annotated.length);

  const xlsx = await buildXlsxExport(allPayload);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
  assert.ok(wb.worksheets.length >= 6);
  const catSheet = wb.worksheets.find((ws) => ws.name.includes('تصنيف'));
  assert.ok(catSheet);
  assert.equal(typeof catSheet.getRow(2).getCell(2).value, 'number');
});

test('Phase 14.4: VerseCollectorPanel search export includes ALL matching verses (>30), never only visible slice', async () => {
  const engine = getSharedSearchEngine();
  const res = engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  const grouped = new Map<string, { surahNumber: number; ayahNumber: number; surahName: string; rawText: string; spansCount: number }>();
  for (const m of res.matches) {
    const key = `${m.surahNumber}:${m.ayahNumber}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.spansCount++;
    } else {
      const s = kufiCorpus.find((x) => x.number === m.surahNumber);
      grouped.set(key, {
        surahNumber: m.surahNumber,
        ayahNumber: m.ayahNumber,
        surahName: s?.name || `سورة ${m.surahNumber}`,
        rawText: m.rawAyahText,
        spansCount: 1,
      });
    }
  }
  const allItems = Array.from(grouped.values())
    .sort((a, b) => a.surahNumber - b.surahNumber || a.ayahNumber - b.ayahNumber)
    .map((item, idx) => ({
      ...item,
      inActiveGroup: idx < 2,
    }));

  assert.ok(allItems.length > 100, `Expected >100 matching verses for الله; got ${allItems.length}`);

  const payload = buildMutashabihatCollectorSearchExportPayload({
    items: allItems,
    searchQuery: 'الله',
    searchMode: 'orthographic',
    reading: 'hafs',
    activeGroupTitle: 'مجموعة اختبار',
    mushaf: kufiMushaf,
  });

  assert.equal(payload.kind, 'corpus-hits');
  assert.equal(payload.hits.length, allItems.length);
  assert.equal(payload.metadata.exportedCount, allItems.length);
  assert.equal(payload.hits[0].textUthmani, allItems[0].rawText);
  const summaryRows = payload.matchedTermsTable!.rows;
  assert.equal(summaryRows[0].versesCount, 2);
  assert.equal(summaryRows[1].versesCount, allItems.length - 2);

  const csvBundle = buildCsvExport(payload);
  assert.equal(csvBundle.primary.rowCount, allItems.length);
  assert.ok(String(csvBundle.primary.content).startsWith(UTF8_BOM));

  const xlsx = await buildXlsxExport(payload);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
  const hitsSheet = wb.worksheets.find((ws) => ws.name.includes('المواضع'));
  assert.ok(hitsSheet);
  assert.equal(hitsSheet.rowCount - 1, allItems.length);

  const jsonParsed = JSON.parse(String(buildJsonExport(payload).file.content));
  assert.equal(jsonParsed.data.hits.length, allItems.length);

  const printBundle = buildPrintableReportHtml(payload);
  assert.ok(printBundle.html.includes('نتائج جامع الآيات بالبحث'));
  assert.ok(!printBundle.html.includes('<script'));
});

test('Phase 14.5: MushafPositionsSlot export preserves ascending sequence and verbatim Quranic text', async () => {
  const curated = getCuratedMutashabihatGroups(madaniCorpus);
  const group = curated.find((g) => g.occurrences.length >= 2)!;
  const reversedGroup: MutashabihatGroup = {
    ...group,
    occurrences: [...group.occurrences].reverse(),
  };

  const payload = buildMutashabihatPositionsExportPayload({
    group: reversedGroup,
    mushaf: madaniMushaf,
  });

  assert.equal(payload.kind, 'tabular');
  assert.equal(payload.rows.length, group.occurrences.length);
  for (let i = 1; i < payload.rows.length; i++) {
    const prev = (payload.rows[i - 1].surahNumber as number) * 1000 + (payload.rows[i - 1].verseNumber as number);
    const curr = (payload.rows[i].surahNumber as number) * 1000 + (payload.rows[i].verseNumber as number);
    assert.ok(curr >= prev);
  }

  const xlsx = await buildXlsxExport(payload);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
  assert.ok(wb.worksheets.length >= 3);
});

test('Phase 14.6: Formula injection and XSS protection in MutashabihatLab CSV, XLSX, and Print HTML', async () => {
  const curated = getCuratedMutashabihatGroups(kufiCorpus);
  const base = curated[0];
  const maliciousGroup: MutashabihatGroup = {
    ...base,
    title: '=CMD|\' /C calc\'!A0',
    differencesSummary: '+1+1<script>alert(1)</script>',
    occurrences: base.occurrences.map((occ, idx) =>
      idx === 0
        ? {
            ...occ,
            ranges: [
              {
                id: 'mal_r',
                colorId: UNIFIED_COLOR_IDS.SHARED,
                startIndex: 0,
                endIndex: 0,
                note: '-2+3',
              },
            ],
          }
        : occ
    ),
  };

  const notesByVerse: Record<string, PersonalVerseNote[]> = {
    [`${base.occurrences[0].surahNumber}:${base.occurrences[0].verseNumber}`]: [
      {
        id: 'mal_n',
        text: '@SUM(A1:A10)<img src=x onerror=alert(1)>',
        createdAt: '2026-12-20T00:00:00.000Z',
        updatedAt: '2026-12-20T00:00:00.000Z',
      },
    ],
  };

  const payload = buildMutashabihatGroupComparisonExportPayload({
    group: maliciousGroup,
    palette: DEFAULT_COLOR_PALETTE,
    viewMode: 'parallel',
    showDiff: false,
    isColoringMode: false,
    referenceIndex: 0,
    personalNotesByVerse: notesByVerse,
    mushaf: kufiMushaf,
  });

  const csvBundle = buildCsvExport(payload);
  const notesCsv = csvBundle.files.find((f) => f.id === 'personal_notes')!;
  const highlightsCsv = csvBundle.files.find((f) => f.id === 'manual_highlights')!;
  assert.ok(String(notesCsv.content).includes("'@SUM(A1:A10)"));
  assert.ok(String(highlightsCsv.content).includes("'-2+3"));

  const xlsx = await buildXlsxExport(payload);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.file.content as unknown as ArrayBuffer);
  const notesSheet = wb.worksheets.find((ws) => ws.name.includes('الملاحظات'))!;
  assert.equal(String(notesSheet.getRow(2).getCell(4).value).startsWith("'@SUM"), true);
  const hlSheet = wb.worksheets.find((ws) => ws.name.includes('التلوين اليدوي'))!;
  assert.equal(String(hlSheet.getRow(2).getCell(11).value).startsWith("'-2+3"), true);

  const printBundle = buildPrintableReportHtml(payload);
  assert.ok(!printBundle.html.includes('<script>'));
  assert.ok(!printBundle.html.includes('<img src=x'));
  assert.ok(printBundle.html.includes('&lt;script&gt;'));
});

test('Phase 14.7: Source contract — ExportMenu wired across MutashabihatLab panels while preserving JSON backup/restore', () => {
  const labSrc = fs.readFileSync(path.join(rootDir, 'src/components/mutashabihat/MutashabihatLab.tsx'), 'utf8');
  const canvasSrc = fs.readFileSync(path.join(rootDir, 'src/components/mutashabihat/ComparisonStudioCanvas.tsx'), 'utf8');
  const collectorSrc = fs.readFileSync(path.join(rootDir, 'src/components/mutashabihat/VerseCollectorPanel.tsx'), 'utf8');
  const positionsSrc = fs.readFileSync(path.join(rootDir, 'src/components/mutashabihat/MushafPositionsSlot.tsx'), 'utf8');

  assert.ok(labSrc.includes('<ExportMenu'));
  assert.ok(labSrc.includes('exportMutashabihatData'));
  assert.ok(labSrc.includes('importMutashabihatData'));
  assert.ok(labSrc.includes('buildMutashabihatCatalogExportPayload'));
  assert.ok(labSrc.includes('buildMutashabihatGroupComparisonExportPayload'));

  assert.ok(canvasSrc.includes('<ExportMenu'));
  assert.ok(canvasSrc.includes('buildMutashabihatGroupComparisonExportPayload'));

  assert.ok(collectorSrc.includes('<ExportMenu'));
  assert.ok(collectorSrc.includes('buildMutashabihatCollectorSearchExportPayload'));
  assert.ok(collectorSrc.includes('items: searchResults.items.map'));

  assert.ok(positionsSrc.includes('<ExportMenu'));
  assert.ok(positionsSrc.includes('buildMutashabihatPositionsExportPayload'));
});
