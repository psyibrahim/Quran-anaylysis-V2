/**
 * phase14Adapters.ts
 * Pure, DOM-free ExportPayload builders for MutashabihatLab (Phase 14):
 * - Active group comparison (parallel & pair views, anchored reference verse,
 *   visual diff details, manual highlight ranges, personal verse notes, Mushaf positions)
 * - Complete groups catalog (all or filtered groups, occurrences, category & surah distributions)
 * - Verse collector search results (ALL matching verses, never truncated to visibleLimit)
 * - Mushaf-ordered positions table
 *
 * Strictly reuses existing diff/word utilities without changing any research calculations
 * or mutating the independent JSON backup/restore flow in mutashabihatStorage.ts.
 */

import {
  DOCUMENTATION_LEVEL_CONFIG,
  SIMILARITY_CATEGORY_LABELS,
  type ColorPaletteItem,
  type DiffTokenStatus,
  type MutashabihatGroup,
  type PersonalVerseNote,
  type QuranLocation,
  type SimilarityCategory,
} from '../types/mutashabihat';
import type { SearchMode } from '../search';
import {
  buildAnchoredParallelVisualDiff,
  buildPairVisualDiff,
  type VisualDiffRole,
} from '../utils/mutashabihatDiffVisual';
import { getUthmaniWords } from '../utils/mutashabihatColorEngine';
import { formatSurahName } from '../utils/arabic';
import { createExportMetadata } from './exportMetadata';
import type {
  AnalyticsExportPayload,
  AnalyticsSummaryMetric,
  ComparisonExportPayload,
  ComparisonPartySummary,
  CorpusHitsExportPayload,
  ExportColumn,
  ExportMushafMeta,
  ExportRow,
  ExportScope,
  ExportScriptHint,
  ExportSectionTable,
  TabularExportPayload,
} from './exportTypes';

function getScriptHint(mushaf?: ExportMushafMeta): ExportScriptHint {
  if (!mushaf) return 'generic';
  return mushaf.id === 'madani' ? 'warsh' : 'hafs';
}

function getSourceLabelAr(source: MutashabihatGroup['source']): string {
  return source === 'user' ? 'مجموعة شخصية' : 'مرجع تراثي';
}

function getSearchModeLabelAr(mode?: SearchMode): string {
  if (mode === 'mushaf_rasm') return 'رسم المصحف العثماني';
  if (mode === 'orthographic') return 'البحث الإملائي';
  return 'غير محدد';
}

function getDiffTypeLabelAr(type: DiffTokenStatus): string {
  switch (type) {
    case 'shared':
      return 'مشترك';
    case 'substituted':
      return 'إبدال / اختلاف لفظي';
    case 'deleted':
      return 'محذوف من المرجعية';
    case 'added':
      return 'زائد / منفرد';
  }
}

function getVisualRoleLabelAr(role: VisualDiffRole): string {
  switch (role) {
    case 'shared':
      return 'مشترك';
    case 'deleted':
      return 'محذوف من المرجعية';
    case 'added':
      return 'زائد عن المرجعية';
  }
}

function getUnitKindLabelAr(kind?: string): string {
  if (kind === 'waw_prefix') return 'واو بادئة';
  if (kind === 'word_body') return 'جسم كلمة';
  return 'كلمة كاملة';
}

function buildVerseKey(loc: Pick<QuranLocation, 'surahNumber' | 'verseNumber'>): string {
  return `${loc.surahNumber}:${loc.verseNumber}`;
}

function countNotesForGroup(
  group: MutashabihatGroup,
  notesByVerse?: Record<string, PersonalVerseNote[]>
): number {
  if (!notesByVerse) return 0;
  const seenKeys = new Set<string>();
  let total = 0;
  for (const occ of group.occurrences) {
    const key = buildVerseKey(occ);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    total += notesByVerse[key]?.length || 0;
  }
  return total;
}

function buildManualHighlightRows(
  occurrences: Array<{ occ: QuranLocation; order: number }>,
  palette: ColorPaletteItem[]
): ExportRow[] {
  const colorMap = new Map<string, ColorPaletteItem>();
  for (const item of palette) {
    colorMap.set(item.id, item);
  }

  const rows: ExportRow[] = [];
  for (const { occ, order } of occurrences) {
    if (!occ.ranges || occ.ranges.length === 0) continue;
    const words = getUthmaniWords(occ.textUthmani);
    for (const range of occ.ranges) {
      const colorMeta = colorMap.get(range.colorId);
      const start = Math.max(0, range.startIndex);
      const end = Math.max(start, range.endIndex);
      const phrase = words.slice(start, end + 1).join(' ');
      rows.push({
        occurrenceOrder: order,
        surahNumber: occ.surahNumber,
        surahName: formatSurahName(occ.surahName),
        verseNumber: occ.verseNumber,
        rangeId: range.id,
        colorId: range.colorId,
        colorName: colorMeta?.name ?? range.colorId,
        colorHex: colorMeta?.color ?? '',
        startWordNumber: start + 1,
        endWordNumber: end + 1,
        wordsSpan: Math.max(0, end - start + 1),
        highlightedPhrase: phrase,
        note: range.note ?? '',
      });
    }
  }
  return rows;
}

function buildPersonalNoteRows(
  occurrences: QuranLocation[],
  notesByVerse?: Record<string, PersonalVerseNote[]>,
  groupMeta?: { groupId: string; groupTitle: string }
): ExportRow[] {
  if (!notesByVerse) return [];
  const seenKeys = new Set<string>();
  const rows: ExportRow[] = [];

  for (const occ of occurrences) {
    const verseKey = buildVerseKey(occ);
    if (seenKeys.has(verseKey)) continue;
    seenKeys.add(verseKey);

    const list = notesByVerse[verseKey];
    if (!list || list.length === 0) continue;
    for (const note of list) {
      rows.push({
        ...(groupMeta ? { groupId: groupMeta.groupId, groupTitle: groupMeta.groupTitle } : {}),
        surahNumber: occ.surahNumber,
        surahName: formatSurahName(occ.surahName),
        verseNumber: occ.verseNumber,
        noteId: note.id,
        text: note.text,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      });
    }
  }
  return rows;
}

/* ──────────────────────────────────────────────────────────────────────────────
 * 1. Active Group Comparison (Parallel & Pair modes in ComparisonStudioCanvas)
 * ────────────────────────────────────────────────────────────────────────────── */

export interface MutashabihatGroupComparisonExportInput {
  group: MutashabihatGroup;
  palette: ColorPaletteItem[];
  viewMode: 'parallel' | 'pair';
  showDiff: boolean;
  isColoringMode: boolean;
  referenceIndex: number;
  pairIdxA?: number;
  pairIdxB?: number;
  personalNotesByVerse?: Record<string, PersonalVerseNote[]>;
  mushaf?: ExportMushafMeta;
  searchMode?: SearchMode;
  scope?: ExportScope;
}

export function buildMutashabihatGroupComparisonExportPayload(
  input: MutashabihatGroupComparisonExportInput
): ComparisonExportPayload {
  const {
    group,
    palette,
    viewMode,
    showDiff,
    isColoringMode,
    personalNotesByVerse,
    mushaf,
  } = input;

  const scriptHint = getScriptHint(mushaf);
  const allOccurrences = group.occurrences;
  const totalCount = allOccurrences.length;

  const safeRefIdx =
    totalCount === 0
      ? -1
      : Math.max(0, Math.min(input.referenceIndex, totalCount - 1));

  const isPairScope = viewMode === 'pair' && totalCount >= 2;
  const safeIdxA = isPairScope
    ? Math.max(0, Math.min(input.pairIdxA ?? 0, totalCount - 1))
    : 0;
  const safeIdxB = isPairScope
    ? Math.max(
        0,
        Math.min(
          (input.pairIdxB ?? 1) === safeIdxA
            ? (safeIdxA + 1) % totalCount
            : (input.pairIdxB ?? 1),
          totalCount - 1
        )
      )
    : 0;

  const scope: ExportScope = input.scope ?? (isPairScope ? 'selected' : 'all');

  const activeEntries =
    scope === 'selected' && isPairScope
      ? [
          { occ: allOccurrences[safeIdxA], order: safeIdxA + 1, originalIndex: safeIdxA },
          { occ: allOccurrences[safeIdxB], order: safeIdxB + 1, originalIndex: safeIdxB },
        ]
      : allOccurrences.map((occ, idx) => ({ occ, order: idx + 1, originalIndex: idx }));

  const parallelDiff =
    !isPairScope && totalCount >= 2
      ? buildAnchoredParallelVisualDiff(allOccurrences, Math.max(0, safeRefIdx))
      : null;

  const pairDiffResult = (() => {
    if (!isPairScope) return null;
    const locA = allOccurrences[safeIdxA];
    const locB = allOccurrences[safeIdxB];
    if (!locA || !locB || safeIdxA === safeIdxB) return null;

    if (safeIdxB === safeRefIdx) {
      const reversed = buildPairVisualDiff(locB, locA);
      return {
        wordsA: reversed.wordsB,
        wordsB: reversed.wordsA,
        pairDiff: reversed.pairDiff,
        directionLabel: `المقارنة منسوبة إلى المرجعية (${formatSurahName(locB.surahName)} ${locB.verseNumber})`,
      };
    }

    const refLoc = safeRefIdx >= 0 ? allOccurrences[safeRefIdx] : undefined;
    if (safeIdxA === safeRefIdx || !refLoc) {
      const direct = buildPairVisualDiff(locA, locB);
      return {
        ...direct,
        directionLabel: `المقارنة منسوبة إلى المرجعية (${formatSurahName(locA.surahName)} ${locA.verseNumber})`,
      };
    }

    const diffA = buildPairVisualDiff(refLoc, locA);
    const diffB = buildPairVisualDiff(refLoc, locB);
    return {
      wordsA: diffA.wordsB,
      wordsB: diffB.wordsB,
      pairDiff: buildPairVisualDiff(locA, locB).pairDiff,
      directionLabel: `كل موضع منسوب إلى المرجعية (${formatSurahName(refLoc.surahName)} ${refLoc.verseNumber})`,
    };
  })();

  const getVisualWordsForEntry = (originalIndex: number) => {
    if (pairDiffResult && isPairScope) {
      if (originalIndex === safeIdxA) return pairDiffResult.wordsA;
      if (originalIndex === safeIdxB) return pairDiffResult.wordsB;
    }
    if (parallelDiff) {
      return parallelDiff[originalIndex] ?? [];
    }
    return [];
  };

  const parties: ComparisonPartySummary[] = [];
  const summaryRows: ExportRow[] = [];

  for (let i = 0; i < activeEntries.length; i++) {
    const { occ, order, originalIndex } = activeEntries[i];
    const isRef = originalIndex === safeRefIdx;
    const words = getUthmaniWords(occ.textUthmani);
    const vWords = getVisualWordsForEntry(originalIndex);
    const sharedCount = vWords.filter((w) => w.role === 'shared').length;
    const deletedCount = vWords.filter((w) => w.role === 'deleted').length;
    const addedCount = vWords.filter((w) => w.role === 'added').length;
    const manualRangesCount = occ.ranges?.length ?? 0;
    const notesCount = personalNotesByVerse?.[buildVerseKey(occ)]?.length ?? 0;

    parties.push({
      id: `${occ.surahNumber}:${occ.verseNumber}:${order}`,
      label: `${formatSurahName(occ.surahName)} · الآية ${occ.verseNumber}`,
      counts: {
        words: words.length,
        shared: sharedCount,
        deleted: deletedCount,
        added: addedCount,
        manualRanges: manualRangesCount,
        personalNotes: notesCount,
      },
      details: {
        surahNumber: occ.surahNumber,
        verseNumber: occ.verseNumber,
        juz: occ.juz,
        hizb: occ.hizb,
        page: occ.page,
        isReference: isRef,
      },
    });

    summaryRows.push({
      occurrenceOrder: order,
      isReference: isRef,
      surahNumber: occ.surahNumber,
      surahName: formatSurahName(occ.surahName),
      verseNumber: occ.verseNumber,
      juz: occ.juz,
      hizb: occ.hizb,
      page: occ.page,
      wordCount: words.length,
      sharedUnits: sharedCount,
      deletedUnits: deletedCount,
      addedUnits: addedCount,
      manualRangesCount,
      personalNotesCount: notesCount,
      textUthmani: occ.textUthmani,
    });
  }

  const summaryTable: ExportSectionTable = {
    id: 'comparison_summary',
    title: 'ملخص المواضع والمقارنة',
    columns: [
      { key: 'occurrenceOrder', label: 'الترتيب', type: 'integer' },
      { key: 'isReference', label: 'آية مرجعية', type: 'boolean' },
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'اسم السورة', type: 'text' },
      { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
      { key: 'juz', label: 'الجزء', type: 'integer' },
      { key: 'hizb', label: 'الحزب', type: 'integer' },
      { key: 'page', label: 'الصفحة', type: 'integer' },
      { key: 'wordCount', label: 'عدد الكلمات', type: 'integer' },
      { key: 'sharedUnits', label: 'وحدات مشتركة', type: 'integer' },
      { key: 'deletedUnits', label: 'محذوف من المرجعية', type: 'integer' },
      { key: 'addedUnits', label: 'زائد عن المرجعية', type: 'integer' },
      { key: 'manualRangesCount', label: 'نطاقات التلوين اليدوي', type: 'integer' },
      { key: 'personalNotesCount', label: 'الملاحظات الشخصية', type: 'integer' },
      { key: 'textUthmani', label: 'النص القرآني', type: 'quran_text', scriptHint },
    ],
    rows: summaryRows,
    totalAvailableRows: totalCount,
  };

  let sharedTable: ExportSectionTable | undefined;
  if (pairDiffResult && isPairScope) {
    if (pairDiffResult.pairDiff.sharedPhrases.length > 0) {
      sharedTable = {
        id: 'shared_phrases',
        title: 'العبارات المشتركة المتصلة',
        columns: [
          { key: 'order', label: 'م', type: 'integer' },
          { key: 'phrase', label: 'العبارة المشتركة', type: 'quran_text', scriptHint },
          { key: 'wordCount', label: 'عدد الكلمات', type: 'integer' },
        ],
        rows: pairDiffResult.pairDiff.sharedPhrases.map((phrase, idx) => ({
          order: idx + 1,
          phrase,
          wordCount: getUthmaniWords(phrase).length,
        })),
        totalAvailableRows: pairDiffResult.pairDiff.sharedPhrases.length,
      };
    }
  } else if (parallelDiff && safeRefIdx >= 0 && parallelDiff[safeRefIdx]) {
    const sharedRefWords = parallelDiff[safeRefIdx].filter((w) => w.role === 'shared');
    if (sharedRefWords.length > 0) {
      sharedTable = {
        id: 'shared_units',
        title: 'الألفاظ المشتركة في جميع المواضع',
        columns: [
          { key: 'order', label: 'م', type: 'integer' },
          { key: 'tokenIndex', label: 'موضع الكلمة', type: 'integer' },
          { key: 'kindLabel', label: 'نوع الوحدة', type: 'text' },
          { key: 'word', label: 'اللفظ المشترك', type: 'quran_text', scriptHint },
        ],
        rows: sharedRefWords.map((w, idx) => ({
          order: idx + 1,
          tokenIndex: w.tokenIndex + 1,
          kindLabel: getUnitKindLabelAr(w.kind),
          word: w.text,
        })),
        totalAvailableRows: sharedRefWords.length,
      };
    }
  }

  let diffsTable: ExportSectionTable | undefined;
  if (pairDiffResult && isPairScope && pairDiffResult.pairDiff.differences.length > 0) {
    const locA = allOccurrences[safeIdxA];
    const locB = allOccurrences[safeIdxB];
    diffsTable = {
      id: 'pairwise_diffs',
      title: 'مواضع الاختلاف بين الآيتين',
      columns: [
        { key: 'order', label: 'م', type: 'integer' },
        { key: 'tokenIndex', label: 'فهرس الموضع', type: 'integer' },
        { key: 'typeLabel', label: 'نوع الفرق', type: 'text' },
        { key: 'wordA', label: `لفظ الموضع الأول (${formatSurahName(locA.surahName)} ${locA.verseNumber})`, type: 'quran_text', scriptHint },
        { key: 'wordB', label: `لفظ الموضع الثاني (${formatSurahName(locB.surahName)} ${locB.verseNumber})`, type: 'quran_text', scriptHint },
      ],
      rows: pairDiffResult.pairDiff.differences.map((d, idx) => ({
        order: idx + 1,
        tokenIndex: d.index + 1,
        typeLabel: getDiffTypeLabelAr(d.type),
        wordA: d.wordA ?? '',
        wordB: d.wordB ?? '',
      })),
      totalAvailableRows: pairDiffResult.pairDiff.differences.length,
    };
  } else if (parallelDiff && !isPairScope) {
    const diffRows: ExportRow[] = [];
    for (const entry of activeEntries) {
      const vWords = parallelDiff[entry.originalIndex] ?? [];
      for (const w of vWords) {
        if (w.role === 'shared') continue;
        diffRows.push({
          occurrenceOrder: entry.order,
          surahNumber: entry.occ.surahNumber,
          surahName: formatSurahName(entry.occ.surahName),
          verseNumber: entry.occ.verseNumber,
          tokenIndex: w.tokenIndex + 1,
          kindLabel: getUnitKindLabelAr(w.kind),
          roleLabel: getVisualRoleLabelAr(w.role),
          word: w.text,
          detail: w.title,
        });
      }
    }
    if (diffRows.length > 0) {
      diffsTable = {
        id: 'parallel_diffs',
        title: 'تفصيل الفروق عن الآية المرجعية',
        columns: [
          { key: 'occurrenceOrder', label: 'ترتيب الموضع', type: 'integer' },
          { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
          { key: 'surahName', label: 'اسم السورة', type: 'text' },
          { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
          { key: 'tokenIndex', label: 'موضع الكلمة', type: 'integer' },
          { key: 'kindLabel', label: 'نوع الوحدة', type: 'text' },
          { key: 'roleLabel', label: 'التصنيف', type: 'text' },
          { key: 'word', label: 'اللفظ القرآني', type: 'quran_text', scriptHint },
          { key: 'detail', label: 'توصيف الفرق', type: 'text' },
        ],
        rows: diffRows,
        totalAvailableRows: diffRows.length,
        printMode: diffRows.length > 250 ? 'summary-only' : 'full',
        printSummaryNotice:
          diffRows.length > 250
            ? `يحتوي جدول تفصيل الفروق على ${diffRows.length} سجلًا؛ تتوفر البيانات الكاملة في XLSX وCSV وJSON.`
            : undefined,
      };
    }
  }

  const evidencesTable: ExportSectionTable = {
    id: 'group_occurrences_evidence',
    title: 'شواهد وآيات المجموعة (النص العثماني الكامل)',
    columns: [
      { key: 'occurrenceOrder', label: 'الترتيب', type: 'integer' },
      { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
      { key: 'surahName', label: 'اسم السورة', type: 'text' },
      { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
      { key: 'juz', label: 'الجزء', type: 'integer' },
      { key: 'hizb', label: 'الحزب', type: 'integer' },
      { key: 'page', label: 'الصفحة', type: 'integer' },
      { key: 'textUthmani', label: 'النص القرآني الحرفي', type: 'quran_text', scriptHint },
    ],
    rows: allOccurrences.map((occ, idx) => ({
      occurrenceOrder: idx + 1,
      surahNumber: occ.surahNumber,
      surahName: formatSurahName(occ.surahName),
      verseNumber: occ.verseNumber,
      juz: occ.juz,
      hizb: occ.hizb,
      page: occ.page,
      textUthmani: occ.textUthmani,
    })),
    totalAvailableRows: allOccurrences.length,
  };

  const extraTables: ExportSectionTable[] = [];

  const manualHighlightRows = buildManualHighlightRows(
    activeEntries.map((e) => ({ occ: e.occ, order: e.order })),
    palette
  );
  if (manualHighlightRows.length > 0) {
    extraTables.push({
      id: 'manual_highlights',
      title: 'نطاقات التلوين اليدوي المحفوظة',
      columns: [
        { key: 'occurrenceOrder', label: 'ترتيب الموضع', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'colorName', label: 'دلالة اللون', type: 'text' },
        { key: 'colorHex', label: 'رمز اللون', type: 'text' },
        { key: 'startWordNumber', label: 'من كلمة', type: 'integer' },
        { key: 'endWordNumber', label: 'إلى كلمة', type: 'integer' },
        { key: 'wordsSpan', label: 'عدد الكلمات', type: 'integer' },
        { key: 'highlightedPhrase', label: 'المقطع الملوّن', type: 'quran_text', scriptHint },
        { key: 'note', label: 'ملاحظة النطاق', type: 'text' },
      ],
      rows: manualHighlightRows,
      totalAvailableRows: manualHighlightRows.length,
    });
  }

  const personalNoteRows = buildPersonalNoteRows(
    activeEntries.map((e) => e.occ),
    personalNotesByVerse
  );
  if (personalNoteRows.length > 0) {
    extraTables.push({
      id: 'personal_notes',
      title: 'الملاحظات الشخصية على الآيات',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'text', label: 'نص الملاحظة', type: 'text' },
        { key: 'createdAt', label: 'تاريخ الإنشاء', type: 'date' },
        { key: 'updatedAt', label: 'آخر تعديل', type: 'date' },
      ],
      rows: personalNoteRows,
      totalAvailableRows: personalNoteRows.length,
    });
  }

  if (allOccurrences.length > 0) {
    const ordered = [...allOccurrences].sort(
      (a, b) => a.surahNumber - b.surahNumber || a.verseNumber - b.verseNumber
    );
    extraTables.push({
      id: 'mushaf_positions',
      title: 'المواضع مرتبة بتسلسل المصحف الشريف',
      columns: [
        { key: 'mushafOrder', label: 'التسلسل بالمصحف', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'juz', label: 'الجزء', type: 'integer' },
        { key: 'hizb', label: 'الحزب', type: 'integer' },
        { key: 'page', label: 'الصفحة', type: 'integer' },
        { key: 'textUthmani', label: 'النص القرآني', type: 'quran_text', scriptHint },
      ],
      rows: ordered.map((occ, idx) => ({
        mushafOrder: idx + 1,
        surahNumber: occ.surahNumber,
        surahName: formatSurahName(occ.surahName),
        verseNumber: occ.verseNumber,
        juz: occ.juz,
        hizb: occ.hizb,
        page: occ.page,
        textUthmani: occ.textUthmani,
      })),
      totalAvailableRows: ordered.length,
    });
  }

  const refLoc = safeRefIdx >= 0 ? allOccurrences[safeRefIdx] : undefined;
  const notes: string[] = [];
  if (group.commonPhrase) notes.push(`اللفظ / المقطع المشترك: ${group.commonPhrase}`);
  if (group.differencesSummary) notes.push(`ضابط التمييز: ${group.differencesSummary}`);
  if (group.scholarlySource) notes.push(`المصدر التراثي: ${group.scholarlySource}`);
  if (group.documentationLevel) {
    notes.push(DOCUMENTATION_LEVEL_CONFIG[group.documentationLevel].disclaimer);
  }
  if (pairDiffResult) {
    notes.push(pairDiffResult.directionLabel);
  }

  return {
    kind: 'comparison',
    comparisonCriterion: isPairScope
      ? 'مقارنة ثنائية موجهة بالآية المرجعية'
      : 'مقارنة متوازية موجهة بالآية المرجعية',
    parties,
    summaryTable,
    sharedTable,
    diffsTable,
    evidencesTable,
    extraTables,
    metadata: createExportMetadata({
      labId: 'mutashabihat-lab',
      labName: 'مختبر المتشابهات',
      subView: isPairScope ? 'active-group-pair' : 'active-group-parallel',
      reportTitle: `مقارنة المتشابهات — ${group.title}`,
      reportSubtitle: `${SIMILARITY_CATEGORY_LABELS[group.category]} · ${getSourceLabelAr(group.source)}${mushaf ? ` · ${mushaf.name}` : ''}`,
      mushaf,
      settings: {
        groupId: group.id,
        category: SIMILARITY_CATEGORY_LABELS[group.category],
        source: getSourceLabelAr(group.source),
        viewMode: isPairScope ? 'pair' : 'parallel',
        showDiff,
        isColoringMode,
        referenceVerse: refLoc ? `${formatSurahName(refLoc.surahName)} ${refLoc.verseNumber}` : null,
        searchMode: input.searchMode ? getSearchModeLabelAr(input.searchMode) : null,
        documentationLevel: group.documentationLevel
          ? DOCUMENTATION_LEVEL_CONFIG[group.documentationLevel].label
          : null,
      },
      scope,
      exportedCount: activeEntries.length,
      totalAvailableCount: totalCount,
      notes: notes.length > 0 ? notes : undefined,
    }),
  };
}

/* ──────────────────────────────────────────────────────────────────────────────
 * 2. Mutashabihat Groups Catalog & Statistics (all or filtered groups)
 * ────────────────────────────────────────────────────────────────────────────── */

export interface MutashabihatCatalogExportInput {
  groups: MutashabihatGroup[];
  totalAvailableGroups: number;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  searchMode?: SearchMode;
  filterQuery?: string;
  allPersonalNotesByGroup?: Record<string, Record<string, PersonalVerseNote[]>>;
}

export function buildMutashabihatCatalogExportPayload(
  input: MutashabihatCatalogExportInput
): AnalyticsExportPayload {
  const {
    groups,
    totalAvailableGroups,
    scope,
    mushaf,
    searchMode,
    filterQuery,
    allPersonalNotesByGroup,
  } = input;
  const scriptHint = getScriptHint(mushaf);

  let userGroupsCount = 0;
  let curatedGroupsCount = 0;
  let totalOccurrences = 0;
  let groupsWithSummaryCount = 0;
  let groupsWithHighlightsCount = 0;
  let groupsWithNotesCount = 0;
  const uniqueSurahsSet = new Set<number>();

  const categoryStats = new Map<
    SimilarityCategory,
    { groupsCount: number; occurrencesCount: number }
  >();
  const surahStats = new Map<
    number,
    { surahName: string; groupsSet: Set<string>; occurrencesCount: number }
  >();

  const catalogRows: ExportRow[] = [];
  const occurrenceRows: ExportRow[] = [];
  const noteRows: ExportRow[] = [];

  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const g = groups[gIdx];
    const groupNotesMap = allPersonalNotesByGroup?.[g.id];
    const notesCount = countNotesForGroup(g, groupNotesMap);
    const highlightsCount = g.occurrences.reduce(
      (sum, o) => sum + (o.ranges?.length ?? 0),
      0
    );
    const groupSurahSet = new Set<number>();

    if (g.source === 'user') userGroupsCount++;
    else curatedGroupsCount++;
    totalOccurrences += g.occurrences.length;
    if (g.differencesSummary?.trim()) groupsWithSummaryCount++;
    if (highlightsCount > 0) groupsWithHighlightsCount++;
    if (notesCount > 0) groupsWithNotesCount++;

    const catEntry = categoryStats.get(g.category) ?? {
      groupsCount: 0,
      occurrencesCount: 0,
    };
    catEntry.groupsCount++;
    catEntry.occurrencesCount += g.occurrences.length;
    categoryStats.set(g.category, catEntry);

    for (let oIdx = 0; oIdx < g.occurrences.length; oIdx++) {
      const occ = g.occurrences[oIdx];
      groupSurahSet.add(occ.surahNumber);
      uniqueSurahsSet.add(occ.surahNumber);

      const sEntry = surahStats.get(occ.surahNumber) ?? {
        surahName: formatSurahName(occ.surahName),
        groupsSet: new Set<string>(),
        occurrencesCount: 0,
      };
      sEntry.groupsSet.add(g.id);
      sEntry.occurrencesCount++;
      surahStats.set(occ.surahNumber, sEntry);

      occurrenceRows.push({
        groupId: g.id,
        groupTitle: g.title,
        groupSource: getSourceLabelAr(g.source),
        categoryLabel: SIMILARITY_CATEGORY_LABELS[g.category],
        occurrenceOrder: oIdx + 1,
        surahNumber: occ.surahNumber,
        surahName: formatSurahName(occ.surahName),
        verseNumber: occ.verseNumber,
        juz: occ.juz,
        hizb: occ.hizb,
        page: occ.page,
        manualRangesCount: occ.ranges?.length ?? 0,
        personalNotesCount: groupNotesMap?.[buildVerseKey(occ)]?.length ?? 0,
        textUthmani: occ.textUthmani,
      });
    }

    if (groupNotesMap) {
      noteRows.push(
        ...buildPersonalNoteRows(g.occurrences, groupNotesMap, {
          groupId: g.id,
          groupTitle: g.title,
        })
      );
    }

    const sortedSurahs = Array.from(groupSurahSet).sort((a, b) => a - b);
    catalogRows.push({
      order: gIdx + 1,
      id: g.id,
      title: g.title,
      sourceLabel: getSourceLabelAr(g.source),
      category: g.category,
      categoryLabel: SIMILARITY_CATEGORY_LABELS[g.category],
      commonPhrase: g.commonPhrase,
      occurrencesCount: g.occurrences.length,
      surahsCount: sortedSurahs.length,
      surahsList: sortedSurahs.join(', '),
      differencesSummary: g.differencesSummary ?? '',
      scholarlySource: g.scholarlySource ?? '',
      documentationLevel: g.documentationLevel
        ? DOCUMENTATION_LEVEL_CONFIG[g.documentationLevel].label
        : '',
      manualHighlightsCount: highlightsCount,
      personalNotesCount: notesCount,
      isFavorite: Boolean(g.isFavorite),
      isApproved: Boolean(g.isApproved),
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
    });
  }

  const summaryMetrics: AnalyticsSummaryMetric[] = [
    { key: 'totalGroups', label: 'عدد المجموعات المصدّرة', value: groups.length, type: 'integer' },
    { key: 'totalAvailableGroups', label: 'إجمالي المجموعات المتاحة', value: totalAvailableGroups, type: 'integer' },
    { key: 'userGroupsCount', label: 'المجموعات الشخصية', value: userGroupsCount, type: 'integer' },
    { key: 'curatedGroupsCount', label: 'المراجع التراثية', value: curatedGroupsCount, type: 'integer' },
    { key: 'totalOccurrences', label: 'إجمالي المواضع القرآنية', value: totalOccurrences, type: 'integer' },
    { key: 'uniqueSurahsCount', label: 'عدد السور المغطاة', value: uniqueSurahsSet.size, type: 'integer' },
    { key: 'groupsWithSummaryCount', label: 'مجموعات بضابط تمييز', value: groupsWithSummaryCount, type: 'integer' },
    { key: 'groupsWithHighlightsCount', label: 'مجموعات بتلوين يدوي', value: groupsWithHighlightsCount, type: 'integer' },
    { key: 'groupsWithNotesCount', label: 'مجموعات بملاحظات شخصية', value: groupsWithNotesCount, type: 'integer' },
  ];

  const categoryRows: ExportRow[] = Array.from(categoryStats.entries())
    .sort((a, b) => b[1].groupsCount - a[1].groupsCount)
    .map(([category, st]) => ({
      category,
      categoryLabel: SIMILARITY_CATEGORY_LABELS[category],
      groupsCount: st.groupsCount,
      occurrencesCount: st.occurrencesCount,
      groupsSharePct:
        groups.length > 0 ? Number(((st.groupsCount / groups.length) * 100).toFixed(4)) : 0,
    }));

  const surahRows: ExportRow[] = Array.from(surahStats.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([surahNumber, st]) => ({
      surahNumber,
      surahName: st.surahName,
      groupsCount: st.groupsSet.size,
      occurrencesCount: st.occurrencesCount,
    }));

  const seriesTables: ExportSectionTable[] = [
    {
      id: 'groups_catalog',
      title: 'فهرس مجموعات المتشابهات',
      columns: [
        { key: 'order', label: 'م', type: 'integer' },
        { key: 'id', label: 'المعرّف', type: 'text' },
        { key: 'title', label: 'عنوان المجموعة', type: 'text' },
        { key: 'sourceLabel', label: 'المصدر', type: 'text' },
        { key: 'categoryLabel', label: 'تصنيف التشابه', type: 'text' },
        { key: 'commonPhrase', label: 'المقطع المشترك', type: 'quran_text', scriptHint },
        { key: 'occurrencesCount', label: 'عدد المواضع', type: 'integer' },
        { key: 'surahsCount', label: 'عدد السور', type: 'integer' },
        { key: 'surahsList', label: 'أرقام السور', type: 'text' },
        { key: 'differencesSummary', label: 'ضابط التمييز', type: 'text' },
        { key: 'scholarlySource', label: 'المرجع التراثي', type: 'text' },
        { key: 'documentationLevel', label: 'مستوى التوثيق', type: 'text' },
        { key: 'manualHighlightsCount', label: 'نطاقات التلوين اليدوي', type: 'integer' },
        { key: 'personalNotesCount', label: 'الملاحظات الشخصية', type: 'integer' },
        { key: 'isFavorite', label: 'مفضّلة', type: 'boolean' },
        { key: 'isApproved', label: 'معتمدة', type: 'boolean' },
        { key: 'createdAt', label: 'تاريخ الإنشاء', type: 'date' },
        { key: 'updatedAt', label: 'آخر تحديث', type: 'date' },
      ],
      rows: catalogRows,
      totalAvailableRows: totalAvailableGroups,
    },
    {
      id: 'group_occurrences',
      title: 'جميع المواضع والشواهد في المجموعات',
      columns: [
        { key: 'groupId', label: 'معرّف المجموعة', type: 'text' },
        { key: 'groupTitle', label: 'عنوان المجموعة', type: 'text' },
        { key: 'groupSource', label: 'المصدر', type: 'text' },
        { key: 'categoryLabel', label: 'تصنيف التشابه', type: 'text' },
        { key: 'occurrenceOrder', label: 'الترتيب بالمجموعة', type: 'integer' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'juz', label: 'الجزء', type: 'integer' },
        { key: 'hizb', label: 'الحزب', type: 'integer' },
        { key: 'page', label: 'الصفحة', type: 'integer' },
        { key: 'manualRangesCount', label: 'نطاقات التلوين', type: 'integer' },
        { key: 'personalNotesCount', label: 'الملاحظات الشخصية', type: 'integer' },
        { key: 'textUthmani', label: 'النص القرآني الحرفي', type: 'quran_text', scriptHint },
      ],
      rows: occurrenceRows,
      totalAvailableRows: occurrenceRows.length,
      printMode: occurrenceRows.length > 250 ? 'summary-only' : 'full',
      printSummaryNotice:
        occurrenceRows.length > 250
          ? `يحتوي جدول جميع المواضع على ${occurrenceRows.length} سجلًا؛ تتوفر البيانات الكاملة في XLSX وCSV وJSON.`
          : undefined,
    },
    {
      id: 'category_distribution',
      title: 'توزيع المجموعات حسب تصنيف التشابه',
      columns: [
        { key: 'categoryLabel', label: 'تصنيف التشابه', type: 'text' },
        { key: 'groupsCount', label: 'عدد المجموعات', type: 'integer' },
        { key: 'occurrencesCount', label: 'عدد المواضع', type: 'integer' },
        { key: 'groupsSharePct', label: 'النسبة من المجموعات (%)', type: 'percent', percentScale: '0-100', precision: 2 },
      ],
      rows: categoryRows,
      totalAvailableRows: categoryRows.length,
    },
    {
      id: 'surah_distribution',
      title: 'توزيع المتشابهات عبر السور',
      columns: [
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'groupsCount', label: 'عدد المجموعات', type: 'integer' },
        { key: 'occurrencesCount', label: 'عدد المواضع', type: 'integer' },
      ],
      rows: surahRows,
      totalAvailableRows: surahRows.length,
    },
  ];

  if (noteRows.length > 0) {
    seriesTables.push({
      id: 'catalog_personal_notes',
      title: 'الملاحظات الشخصية عبر المجموعات',
      columns: [
        { key: 'groupId', label: 'معرّف المجموعة', type: 'text' },
        { key: 'groupTitle', label: 'عنوان المجموعة', type: 'text' },
        { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
        { key: 'surahName', label: 'اسم السورة', type: 'text' },
        { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
        { key: 'text', label: 'نص الملاحظة', type: 'text' },
        { key: 'createdAt', label: 'تاريخ الإنشاء', type: 'date' },
        { key: 'updatedAt', label: 'آخر تعديل', type: 'date' },
      ],
      rows: noteRows,
      totalAvailableRows: noteRows.length,
    });
  }

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  if (filterQuery?.trim()) {
    filters['تصفية المجموعات'] = filterQuery.trim();
  }
  if (searchMode) {
    filters['وضع البحث في التصفية'] = getSearchModeLabelAr(searchMode);
  }

  return {
    kind: 'analytics',
    summaryMetrics,
    seriesTables,
    metadata: createExportMetadata({
      labId: 'mutashabihat-lab',
      labName: 'مختبر المتشابهات',
      subView: scope === 'filtered' ? 'groups-catalog-filtered' : 'groups-catalog-all',
      reportTitle: 'فهرس وإحصاءات مجموعات المتشابهات',
      reportSubtitle: mushaf ? mushaf.name : undefined,
      mushaf,
      query: filterQuery?.trim() ? filterQuery.trim() : undefined,
      filters: Object.keys(filters).length > 0 ? filters : undefined,
      scope,
      exportedCount: groups.length,
      totalAvailableCount: totalAvailableGroups,
    }),
  };
}

/* ──────────────────────────────────────────────────────────────────────────────
 * 3. VerseCollectorPanel Search Results (ALL matched verses, not only visible 30)
 * ────────────────────────────────────────────────────────────────────────────── */

export interface MutashabihatCollectorMatchItem {
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  rawText: string;
  spansCount: number;
  inActiveGroup: boolean;
}

export interface MutashabihatCollectorSearchExportInput {
  items: MutashabihatCollectorMatchItem[];
  searchQuery: string;
  searchMode: SearchMode;
  reading: 'hafs' | 'warsh';
  activeGroupTitle: string;
  mushaf?: ExportMushafMeta;
  scope?: ExportScope;
}

export function buildMutashabihatCollectorSearchExportPayload(
  input: MutashabihatCollectorSearchExportInput
): CorpusHitsExportPayload {
  const { items, searchQuery, searchMode, reading, activeGroupTitle, mushaf } = input;
  const scriptHint: ExportScriptHint = reading === 'warsh' ? 'warsh' : 'hafs';
  const scope: ExportScope = input.scope ?? 'filtered';
  const addedCount = items.filter((i) => i.inActiveGroup).length;

  const columns: ExportColumn[] = [
    { key: 'order', label: 'م', type: 'integer' },
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
    { key: 'surahName', label: 'اسم السورة', type: 'text' },
    { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
    { key: 'matchCount', label: 'عدد المطابقات في الآية', type: 'integer' },
    { key: 'inActiveGroup', label: 'مضافة للمجموعة النشطة', type: 'boolean' },
    { key: 'textUthmani', label: 'النص القرآني الحرفي', type: 'quran_text', scriptHint },
  ];

  const hits: ExportRow[] = items.map((item, idx) => ({
    order: idx + 1,
    surahNumber: item.surahNumber,
    surahName: formatSurahName(item.surahName),
    verseNumber: item.ayahNumber,
    matchCount: item.spansCount,
    inActiveGroup: item.inActiveGroup,
    textUthmani: item.rawText,
  }));

  const matchedTermsTable: ExportSectionTable = {
    id: 'collector_summary',
    title: 'ملخص حالة الضم إلى المجموعة النشطة',
    columns: [
      { key: 'status', label: 'الحالة', type: 'text' },
      { key: 'versesCount', label: 'عدد الآيات', type: 'integer' },
    ],
    rows: [
      { status: 'مضافة للمجموعة النشطة', versesCount: addedCount },
      { status: 'غير مضافة بعد', versesCount: items.length - addedCount },
    ],
    totalAvailableRows: 2,
  };

  return {
    kind: 'corpus-hits',
    columns,
    hits,
    matchedTermsTable,
    metadata: createExportMetadata({
      labId: 'mutashabihat-lab',
      labName: 'مختبر المتشابهات',
      subView: 'verse-collector-search',
      reportTitle: 'نتائج جامع الآيات بالبحث',
      reportSubtitle: mushaf ? `${mushaf.name} · ${activeGroupTitle}` : activeGroupTitle,
      mushaf,
      query: searchQuery,
      settings: {
        searchMode: getSearchModeLabelAr(searchMode),
        reading,
        activeGroupTitle,
      },
      filters: {
        'المجموعة النشطة': activeGroupTitle,
        'المضاف منها للمجموعة': addedCount,
      },
      scope,
      exportedCount: hits.length,
      totalAvailableCount: hits.length,
    }),
  };
}

/* ──────────────────────────────────────────────────────────────────────────────
 * 4. MushafPositionsSlot (Mushaf-ordered positions for active group)
 * ────────────────────────────────────────────────────────────────────────────── */

export interface MutashabihatPositionsExportInput {
  group: MutashabihatGroup;
  mushaf?: ExportMushafMeta;
  personalNotesByVerse?: Record<string, PersonalVerseNote[]>;
}

export function buildMutashabihatPositionsExportPayload(
  input: MutashabihatPositionsExportInput
): TabularExportPayload {
  const { group, mushaf, personalNotesByVerse } = input;
  const scriptHint = getScriptHint(mushaf);

  const ordered = [...group.occurrences].sort(
    (a, b) => a.surahNumber - b.surahNumber || a.verseNumber - b.verseNumber
  );
  const uniqueSurahsCount = new Set(ordered.map((o) => o.surahNumber)).size;

  const columns: ExportColumn[] = [
    { key: 'mushafOrder', label: 'التسلسل بالمصحف', type: 'integer' },
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
    { key: 'surahName', label: 'اسم السورة', type: 'text' },
    { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
    { key: 'juz', label: 'الجزء', type: 'integer' },
    { key: 'hizb', label: 'الحزب', type: 'integer' },
    { key: 'page', label: 'الصفحة', type: 'integer' },
    { key: 'manualRangesCount', label: 'نطاقات التلوين اليدوي', type: 'integer' },
    { key: 'personalNotesCount', label: 'الملاحظات الشخصية', type: 'integer' },
    { key: 'textUthmani', label: 'النص القرآني الحرفي', type: 'quran_text', scriptHint },
  ];

  const rows: ExportRow[] = ordered.map((occ, idx) => ({
    mushafOrder: idx + 1,
    surahNumber: occ.surahNumber,
    surahName: formatSurahName(occ.surahName),
    verseNumber: occ.verseNumber,
    juz: occ.juz,
    hizb: occ.hizb,
    page: occ.page,
    manualRangesCount: occ.ranges?.length ?? 0,
    personalNotesCount: personalNotesByVerse?.[buildVerseKey(occ)]?.length ?? 0,
    textUthmani: occ.textUthmani,
  }));

  return {
    kind: 'tabular',
    tableId: 'mushaf_positions',
    tableTitle: `مواضع «${group.title}» في المصحف الشريف`,
    columns,
    rows,
    metadata: createExportMetadata({
      labId: 'mutashabihat-lab',
      labName: 'مختبر المتشابهات',
      subView: 'mushaf-positions',
      reportTitle: `مواضع المتشابهات في المصحف — ${group.title}`,
      reportSubtitle: mushaf
        ? `${mushaf.name} · ${uniqueSurahsCount} سور`
        : `${uniqueSurahsCount} سور`,
      mushaf,
      settings: {
        groupId: group.id,
        order: 'mushaf_sequence',
        uniqueSurahsCount,
      },
      scope: 'all',
      exportedCount: rows.length,
      totalAvailableCount: rows.length,
    }),
  };
}
