/**
 * labAdapters.ts
 * Pure, DOM-free ExportPayload builders for migrated labs (Phase 4):
 * - PhoneticUnitsExplorer
 * - DiacriticsLab (both 114-surah matrix and verse-level analysis tabs)
 * - LettersLab (heatmap matrix & alphabet extremes tabs)
 * Preserves verbatim Quranic text, exact numeric types, active filters, sort order, and honest metadata.
 */

import type { LetterStatsData, SurahData } from '../types';
import type { DiacriticsCountResult } from '../utils/arabic';
import {
  formatGeminationRoleLabel,
  formatGhunnahClassLabel,
  formatGhunnahSourceLabel,
  formatPhoneticKindLabel,
  formatPhoneticOriginLabel,
  type PhoneticUnitExplorerRecord,
} from '../utils/phoneticUnitsAdapter';
import type {
  PhoneticPauseMode,
  PhoneticStartMode,
} from '../utils/phoneticUnits';
import { createExportMetadata } from './exportMetadata';
import type {
  ExportColumn,
  ExportMushafMeta,
  ExportRow,
  ExportScope,
  ExportStandardMeta,
  MatrixExportPayload,
  TabularExportPayload,
} from './exportTypes';

export interface DiacriticMetricMeta {
  key: keyof Omit<SurahData['diacritics'], 'total'>;
  name: string;
}

const DEFAULT_DIACRITIC_METRICS: DiacriticMetricMeta[] = [
  { key: 'fatha', name: 'الفتحة' },
  { key: 'kasra', name: 'الكسرة' },
  { key: 'damma', name: 'الضمة' },
  { key: 'sukun', name: 'السكون' },
  { key: 'shaddah', name: 'الشدة' },
  { key: 'tanweenFath', name: 'تنوين الفتح' },
  { key: 'tanweenKasr', name: 'تنوين الكسر' },
  { key: 'tanweenDamm', name: 'تنوين الضم' },
  { key: 'maddah', name: 'المد والألف الخنجرية' },
];

// ============================================================================
// 1. PhoneticUnitsExplorer Adapter
// ============================================================================

export interface PhoneticUnitsExportInput {
  units: PhoneticUnitExplorerRecord[];
  totalAvailableCount: number;
  scope: ExportScope;
  surahNumber: number;
  surahName: string;
  riwayahLabel: string;
  pauseMode: PhoneticPauseMode;
  startMode: PhoneticStartMode;
  activeFilters?: Record<string, string | number | boolean | string[] | null>;
  searchQuery?: string;
}

export function buildPhoneticUnitsExportPayload(
  input: PhoneticUnitsExportInput
): TabularExportPayload {
  const columns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
    { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
    { key: 'wordNumber', label: 'رقم الكلمة', type: 'integer' },
    { key: 'wordText', label: 'الكلمة القرآنية', type: 'quran_text', scriptHint: 'hafs' },
    { key: 'slotNumber', label: 'ترتيب الوحدة بالكلمة', type: 'integer' },
    { key: 'sourceLetterNumber', label: 'موضع الحرف الأصلي', type: 'integer' },
    { key: 'rawSegment', label: 'الجزء المكتوب', type: 'quran_text', scriptHint: 'hafs' },
    { key: 'effectiveKindLabel', label: 'تصنيف الوحدة', type: 'text' },
    { key: 'baseKindLabel', label: 'التصنيف الأساسي قبل التحقق', type: 'text' },
    { key: 'phoneme', label: 'الصوت المستنتج', type: 'text' },
    { key: 'orthographicBase', label: 'الحرف الأصلي', type: 'text' },
    { key: 'orthographicCarrier', label: 'كرسي الحرف', type: 'text' },
    { key: 'originLabel', label: 'القاعدة المفسرة', type: 'text' },
    { key: 'verificationText', label: 'حالة النطق الصوتي', type: 'text' },
    { key: 'reasonText', label: 'سبب عدم الحسم أو التوصيف', type: 'text' },
    { key: 'hasKhayshoom', label: 'تداخل الخيشوم', type: 'boolean' },
    { key: 'ghunnahSourceLabel', label: 'مصدر الغنة', type: 'text' },
    { key: 'ghunnahClassLabel', label: 'تصنيف الغنة', type: 'text' },
    { key: 'geminationRoleLabel', label: 'حالة التشديد', type: 'text' },
    { key: 'geminationGroupId', label: 'معرف مجموعة التشديد', type: 'text' },
  ];

  const rows: ExportRow[] = input.units.map((u) => {
    const verificationText = u.isAdapterIsolated
      ? 'غير محسوم (تعذّر التحقق التلقائي)'
      : u.effectiveIsRealized
      ? 'متحقق صوتياً'
      : u.effectiveKind === 'excluded'
      ? 'مستبعد من التحليل'
      : u.effectiveKind === 'unresolved'
      ? 'غير محسوم'
      : 'غير منطوق في هذا السياق';

    const reasonText = u.isAdapterIsolated
      ? u.adapterIsolationReason || u.reason || ''
      : u.reason || '';

    return {
      surahNumber: u.position.surahNumber ?? input.surahNumber,
      verseNumber: u.position.verseNumber ?? null,
      wordNumber: u.position.wordIndex + 1,
      wordText: u.position.wordText,
      slotNumber: u.position.slotIndex + 1,
      sourceLetterNumber: u.sourceLetterIndex + 1,
      rawSegment: u.rawSegment,
      effectiveKindLabel: formatPhoneticKindLabel(u.effectiveKind),
      baseKindLabel: formatPhoneticKindLabel(u.kind),
      phoneme: u.effectiveIsRealized ? (u.phoneme ?? '') : '',
      orthographicBase: u.orthographicBase,
      orthographicCarrier: u.orthographicCarrier ?? '',
      originLabel: formatPhoneticOriginLabel(u.origin),
      verificationText,
      reasonText,
      hasKhayshoom: Boolean(u.effectiveIsRealized && u.nasalOverlay?.hasKhayshoomOverlap),
      ghunnahSourceLabel: formatGhunnahSourceLabel(u.nasalOverlay?.ghunnahSource ?? 'none'),
      ghunnahClassLabel: formatGhunnahClassLabel(u.ghunnahClassification),
      geminationRoleLabel: formatGeminationRoleLabel(u.geminationRole),
      geminationGroupId: u.geminationGroupId ?? '',
    };
  });

  const pauseLabel = input.pauseMode === 'waqf' ? 'الوقف على رؤوس الآي' : 'الوصل التام';
  const startLabel = input.startMode === 'ibtida' ? 'بداية الآية' : 'موصول بما قبله';

  return {
    kind: 'tabular',
    tableId: 'phonetic_units',
    tableTitle: `الوحدات الصوتية - سورة ${input.surahName}`,
    metadata: createExportMetadata({
      labId: 'phonetic-units',
      labName: 'مختبر الوحدات الصوتية النصية',
      subView: `surah-${input.surahNumber}`,
      reportTitle: `الوحدات الصوتية النصية — سورة ${input.surahName} (${input.surahNumber})`,
      reportSubtitle: `${input.riwayahLabel} · ${pauseLabel}`,
      mushaf: {
        id: 'hafs',
        name: input.riwayahLabel,
        riwayah: input.riwayahLabel,
      },
      query: input.searchQuery?.trim() ? input.searchQuery.trim() : undefined,
      settings: {
        'وضع القراءة': pauseLabel,
        'حالة الابتداء': startLabel,
        'معزول عن المعايير الكتابية': true,
      },
      filters: input.activeFilters,
      scope: input.scope,
      exportedCount: rows.length,
      totalAvailableCount: input.totalAvailableCount,
      notes: [
        'التحليل الصوتي مستنتج من الرسم والضبط في رواية حفص عن عاصم ومعزول عن المعايير الإحصائية الكتابية.',
      ],
    }),
    columns,
    rows,
  };
}

// ============================================================================
// 2. DiacriticsLab Adapters (Surahs Matrix + Verses Analysis)
// ============================================================================

export interface DiacriticsSurahsExportInput {
  surahs: SurahData[];
  totalAvailableCount: number;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  filterType?: 'all' | 'Meccan' | 'Medinan';
  searchQuery?: string;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  metricMode?: 'count' | 'percentage';
  showDensity?: boolean;
  metrics?: DiacriticMetricMeta[];
}

export function buildDiacriticsSurahsExportPayload(
  input: DiacriticsSurahsExportInput
): MatrixExportPayload {
  const metrics = input.metrics ?? DEFAULT_DIACRITIC_METRICS;
  const showDensity = input.showDensity !== false;
  const includeCounts = input.metricMode !== 'percentage';
  const includePercentages = input.metricMode !== 'count';

  const rowMetaColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
    { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
    { key: 'revelationType', label: 'النزول', type: 'text', align: 'center' },
    { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
    { key: 'totalWords', label: 'عدد الكلمات', type: 'integer' },
    { key: 'totalChars', label: 'إجمالي الحروف', type: 'integer' },
    { key: 'diacriticsTotal', label: 'إجمالي الحركات وعلامات الضبط', type: 'integer' },
    ...(showDensity
      ? [
          { key: 'densityChar', label: 'كثافة التشكيل (حركة/حرف)', type: 'number' as const, precision: 3 },
          { key: 'densityWord', label: 'كثافة التشكيل (حركة/كلمة)', type: 'number' as const, precision: 2 },
        ]
      : []),
  ];

  const valueColumns: ExportColumn[] = [];
  for (const m of metrics) {
    if (includeCounts) {
      valueColumns.push({
        key: `${m.key}_count`,
        label: `${m.name} (عدد)`,
        type: 'integer',
      });
    }
    if (includePercentages) {
      valueColumns.push({
        key: `${m.key}_pct`,
        label: `${m.name} (%)`,
        type: 'percent',
        percentScale: '0-100',
        precision: 2,
      });
    }
  }

  const rows: ExportRow[] = input.surahs.map((s) => {
    const d = s.diacritics;
    const total = d?.total || 0;
    const denom = total > 0 ? total : 1;
    const charDenom = s.totalChars > 0 ? s.totalChars : 1;
    const wordDenom = s.totalWords > 0 ? s.totalWords : 1;

    const row: ExportRow = {
      surahNumber: s.number,
      surahName: s.name,
      revelationType: s.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
      totalAyahs: s.totalAyahs,
      totalWords: s.totalWords,
      totalChars: s.totalChars,
      diacriticsTotal: total,
    };

    if (showDensity) {
      row.densityChar = Number((total / charDenom).toFixed(4));
      row.densityWord = Number((total / wordDenom).toFixed(3));
    }

    for (const m of metrics) {
      const count = (d?.[m.key] as number) || 0;
      if (includeCounts) {
        row[`${m.key}_count`] = count;
      }
      if (includePercentages) {
        row[`${m.key}_pct`] = total > 0 ? Number(((count / denom) * 100).toFixed(4)) : 0;
      }
    }
    return row;
  });

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  if (input.filterType && input.filterType !== 'all') {
    filters['نوع النزول'] = input.filterType === 'Meccan' ? 'مكية' : 'مدنية';
  }
  if (input.sortBy) {
    filters['الترتيب'] = `${input.sortBy} (${input.sortDirection === 'desc' ? 'تنازلي' : 'تصاعدي'})`;
  }
  if (input.metricMode) {
    filters['وضع العرض'] = input.metricMode === 'percentage' ? 'نسبة مئوية' : 'عدد خام';
  }
  filters['أعمدة الكثافة'] = showDensity ? 'مفعّلة' : 'مخفية';

  return {
    kind: 'matrix',
    matrixTitle: 'مصفوفة حركات التشكيل والضبط',
    metadata: createExportMetadata({
      labId: 'diacritics-lab',
      labName: 'مختبر حركات التشكيل والضبط',
      subView: 'surahs-matrix',
      reportTitle: 'إحصاء حركات التشكيل والضبط عبر السور',
      reportSubtitle: input.mushaf ? `${input.mushaf.name}` : undefined,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: input.searchQuery?.trim() ? input.searchQuery.trim() : undefined,
      filters: Object.keys(filters).length > 0 ? filters : undefined,
      scope: input.scope,
      exportedCount: rows.length,
      totalAvailableCount: input.totalAvailableCount,
    }),
    rowMetaColumns,
    valueColumns,
    rows,
  };
}

export interface DiacriticsVerseRow {
  numberInSurah: number;
  textUthmani: string;
  stats: DiacriticsCountResult;
}

export interface DiacriticsVersesExportInput {
  surahNumber: number;
  surahName: string;
  verses: DiacriticsVerseRow[];
  totalAvailableCount: number;
  scope: ExportScope;
  mushaf?: ExportMushafMeta;
  scriptHint?: 'hafs' | 'warsh' | 'generic';
  selectedDiacriticFilter?: string;
  verseSearch?: string;
  searchMode?: string;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  metrics?: DiacriticMetricMeta[];
}

export function buildDiacriticsVersesExportPayload(
  input: DiacriticsVersesExportInput
): TabularExportPayload {
  const metrics = input.metrics ?? DEFAULT_DIACRITIC_METRICS;

  const columns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
    { key: 'verseNumber', label: 'رقم الآية', type: 'integer' },
    { key: 'textUthmani', label: 'نص الآية', type: 'quran_text', scriptHint: input.scriptHint ?? 'generic' },
    { key: 'total', label: 'إجمالي الحركات', type: 'integer' },
    ...metrics.map((m) => ({
      key: m.key,
      label: m.name,
      type: 'integer' as const,
    })),
  ];

  const rows: ExportRow[] = input.verses.map((v) => {
    const row: ExportRow = {
      surahNumber: input.surahNumber,
      verseNumber: v.numberInSurah,
      textUthmani: v.textUthmani,
      total: v.stats.total,
    };
    for (const m of metrics) {
      row[m.key] = v.stats[m.key] || 0;
    }
    return row;
  });

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  if (input.selectedDiacriticFilter && input.selectedDiacriticFilter !== 'all') {
    const found = metrics.find((m) => m.key === input.selectedDiacriticFilter);
    filters['تصفية الحركة'] = found ? found.name : input.selectedDiacriticFilter;
  }
  if (input.searchMode) {
    filters['نمط البحث'] = input.searchMode;
  }
  if (input.sortBy) {
    filters['الترتيب'] = `${input.sortBy} (${input.sortDirection === 'desc' ? 'تنازلي' : 'تصاعدي'})`;
  }

  return {
    kind: 'tabular',
    tableId: 'diacritics_verses',
    tableTitle: `تحليل تشكيل آيات ${input.surahName}`,
    metadata: createExportMetadata({
      labId: 'diacritics-lab',
      labName: 'مختبر حركات التشكيل والضبط',
      subView: `verses-surah-${input.surahNumber}`,
      reportTitle: `تحليل حركات التشكيل لآيات سورة ${input.surahName} (${input.surahNumber})`,
      reportSubtitle: input.mushaf ? input.mushaf.name : undefined,
      mushaf: input.mushaf,
      query: input.verseSearch?.trim() ? input.verseSearch.trim() : undefined,
      filters: Object.keys(filters).length > 0 ? filters : undefined,
      scope: input.scope,
      exportedCount: rows.length,
      totalAvailableCount: input.totalAvailableCount,
    }),
    columns,
    rows,
  };
}

// ============================================================================
// 3. LettersLab Adapters (Heatmap Matrix + Alphabet Extremes)
// ============================================================================

export interface LettersHeatmapExportInput {
  surahs: SurahData[];
  totalAvailableCount: number;
  scope: ExportScope;
  letters: string[];
  letterNames: Record<string, string>;
  metric: 'count' | 'percentage';
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  revelationFilter?: 'all' | 'Meccan' | 'Medinan';
  sortLetter?: string | null;
  alphabetSortOrder?: string;
  subView?: string;
}

export function buildLettersHeatmapExportPayload(
  input: LettersHeatmapExportInput
): MatrixExportPayload {
  const rowMetaColumns: ExportColumn[] = [
    { key: 'surahNumber', label: 'رقم السورة', type: 'integer' },
    { key: 'surahName', label: 'اسم السورة', type: 'text', align: 'start' },
    { key: 'revelationType', label: 'النزول', type: 'text', align: 'center' },
    { key: 'totalAyahs', label: 'عدد الآيات', type: 'integer' },
    { key: 'totalWords', label: 'عدد الكلمات', type: 'integer' },
    { key: 'totalChars', label: 'إجمالي الحروف', type: 'integer' },
  ];

  const isPct = input.metric === 'percentage';
  const valueColumns: ExportColumn[] = input.letters.map((l) => ({
    key: `letter_${l}`,
    label: `${l} (${input.letterNames[l] || l})`,
    type: isPct ? 'percent' : 'integer',
    percentScale: isPct ? '0-100' : undefined,
    precision: isPct ? 2 : undefined,
  }));

  const rows: ExportRow[] = input.surahs.map((s) => {
    const row: ExportRow = {
      surahNumber: s.number,
      surahName: s.name,
      revelationType: s.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
      totalAyahs: s.totalAyahs,
      totalWords: s.totalWords,
      totalChars: s.totalChars,
    };
    const counts = s.letters?.plainCounts || {};
    const pcts = s.letters?.plainPercentages || {};
    for (const l of input.letters) {
      row[`letter_${l}`] = isPct ? (pcts[l] ?? 0) : (counts[l] ?? 0);
    }
    return row;
  });

  const filters: Record<string, string | number | boolean | string[] | null> = {
    'المقياس': isPct ? 'نسبة مئوية (%)' : 'تكرار خام (عدد)',
  };
  if (input.revelationFilter && input.revelationFilter !== 'all') {
    filters['نوع النزول'] = input.revelationFilter === 'Meccan' ? 'مكية' : 'مدنية';
  }
  if (input.sortLetter) {
    filters['الفرز حسب الحرف'] = `${input.sortLetter} (${input.letterNames[input.sortLetter] || input.sortLetter})`;
  }
  if (input.alphabetSortOrder) {
    filters['ترتيب الحروف'] = input.alphabetSortOrder;
  }

  return {
    kind: 'matrix',
    matrixTitle: `مصفوفة الحروف (${input.surahs.length}×${input.letters.length})`,
    valueUnit: isPct ? '%' : 'تكرار',
    metadata: createExportMetadata({
      labId: 'letters-lab',
      labName: 'مختبر الحروف',
      subView: input.subView ?? 'heatmap',
      reportTitle: `مصفوفة توزيع الحروف عبر السور (${isPct ? 'النسب المئوية' : 'التكرارات الخام'})`,
      reportSubtitle: input.statisticalStandard
        ? `المعيار: ${input.statisticalStandard.name}`
        : undefined,
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      filters,
      scope: input.scope,
      exportedCount: rows.length,
      totalAvailableCount: input.totalAvailableCount,
    }),
    rowMetaColumns,
    valueColumns,
    rows,
  };
}

export interface LetterExtremeStatItem {
  letter: string;
  name: string;
  totalOccurrences: number;
  maxCountSurah: { number: number; name: string; count: number; percentage: number };
  minCountSurah: { number: number; name: string; count: number; percentage: number; tiedCount: number };
  maxPctSurah: { number: number; name: string; count: number; percentage: number };
  minPctSurah: { number: number; name: string; count: number; percentage: number; tiedCount: number };
  surahsWithZero: Array<{ number: number; name: string }>;
}

export interface LettersExtremesExportInput {
  items: LetterExtremeStatItem[];
  letterStats: LetterStatsData;
  totalAvailableCount: number;
  scope: ExportScope;
  grandTotalLetters: number;
  mushaf?: ExportMushafMeta;
  statisticalStandard?: ExportStandardMeta;
  alphabetSortOrder?: string;
  metric?: 'count' | 'percentage';
  presenceFilter?: 'all' | 'present' | 'absent';
  tierFilter?: number | null;
  searchQuery?: string;
}

export function buildLettersExtremesExportPayload(
  input: LettersExtremesExportInput
): TabularExportPayload {
  const columns: ExportColumn[] = [
    { key: 'letter', label: 'الحرف / الفئة', type: 'text', align: 'center' },
    { key: 'name', label: 'الاسم', type: 'text', align: 'start' },
    { key: 'totalOccurrences', label: 'إجمالي التكرار', type: 'integer' },
    { key: 'globalPct', label: 'النسبة العامة (%)', type: 'percent', percentScale: '0-100', precision: 3 },
    { key: 'maxCountSurah', label: 'أعلى سورة (عدد)', type: 'text' },
    { key: 'maxCount', label: 'أعلى تكرار', type: 'integer' },
    { key: 'minCountSurah', label: 'أدنى سورة (عدد)', type: 'text' },
    { key: 'minCount', label: 'أدنى تكرار', type: 'integer' },
    { key: 'maxPctSurah', label: 'أعلى سورة (نسبة)', type: 'text' },
    { key: 'maxPct', label: 'أعلى نسبة (%)', type: 'percent', percentScale: '0-100', precision: 3 },
    { key: 'minPctSurah', label: 'أدنى سورة (نسبة)', type: 'text' },
    { key: 'minPct', label: 'أدنى نسبة (%)', type: 'percent', percentScale: '0-100', precision: 3 },
    { key: 'absentCount', label: 'عدد السور الخالية', type: 'integer' },
    { key: 'absentNames', label: 'السور الخالية من الحرف', type: 'text' },
  ];

  const denom = input.grandTotalLetters > 0 ? input.grandTotalLetters : 1;
  const rows: ExportRow[] = input.items.map((stat) => {
    const globalPct =
      input.letterStats.globalStats?.[stat.letter]?.percentage ??
      Number(((stat.totalOccurrences / denom) * 100).toFixed(3));
    return {
      letter: stat.letter,
      name: stat.name,
      totalOccurrences: stat.totalOccurrences,
      globalPct,
      maxCountSurah: `${stat.maxCountSurah.name} (${stat.maxCountSurah.number})`,
      maxCount: stat.maxCountSurah.count,
      minCountSurah: `${stat.minCountSurah.name} (${stat.minCountSurah.number})`,
      minCount: stat.minCountSurah.count,
      maxPctSurah: `${stat.maxPctSurah.name} (${stat.maxPctSurah.number})`,
      maxPct: stat.maxPctSurah.percentage,
      minPctSurah: `${stat.minPctSurah.name} (${stat.minPctSurah.number})`,
      minPct: stat.minPctSurah.percentage,
      absentCount: stat.surahsWithZero.length,
      absentNames: stat.surahsWithZero.map((s) => `${s.name} (${s.number})`).join('، '),
    };
  });

  const filters: Record<string, string | number | boolean | string[] | null> = {};
  if (input.alphabetSortOrder) filters['ترتيب الحروف'] = input.alphabetSortOrder;
  if (input.metric) filters['المقياس النشط'] = input.metric === 'percentage' ? 'نسبة مئوية' : 'تكرار خام';
  if (input.presenceFilter && input.presenceFilter !== 'all') {
    filters['الوجود في السور'] = input.presenceFilter === 'present' ? 'موجودة في كل السور' : 'لها سور خالية';
  }
  if (input.tierFilter !== null && input.tierFilter !== undefined) {
    filters['المستوى اللوني'] = input.tierFilter;
  }

  return {
    kind: 'tabular',
    tableId: 'letters_extremes',
    tableTitle: 'القيم القصوى والدنيا للحروف',
    metadata: createExportMetadata({
      labId: 'letters-lab',
      labName: 'مختبر الحروف',
      subView: 'alphabet-extremes',
      reportTitle: 'القيم القصوى والدنيا والسور الخالية لكل حرف',
      mushaf: input.mushaf,
      statisticalStandard: input.statisticalStandard,
      query: input.searchQuery?.trim() ? input.searchQuery.trim() : undefined,
      filters: Object.keys(filters).length > 0 ? filters : undefined,
      scope: input.scope,
      exportedCount: rows.length,
      totalAvailableCount: input.totalAvailableCount,
    }),
    columns,
    rows,
  };
}
