import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { Modal } from '../../../components/overlay/Modal';
import { HighlightedQuranText } from '../../../components/search/HighlightedQuranText';
import { HighlightSpanInput, TextHighlightSegment } from '../../../search/highlightSpans';
import { tokenizeAyah } from '../../../search/tokenizer';
import { getOccurrenceToRecordArray } from '../comprehensiveSearch';
import { getRawCorpusForRiwayah } from '../corpusLoader';
import {
  buildModalFormBreakdown,
  createEmptySessionExclusions,
  SessionWordExclusions,
} from '../sessionExclusions';
import { Riwayah, WordFrequencyRepository, WordOccurrence } from '../types';
import { computeMergedSearchSpansCount, SearchSpanItem } from '../wordFamilyGrouping';
import { ExportMenu } from '../../../components/export/ExportMenu';
import {
  buildFormOccurrencesExportPayload,
  type ExportScopeOption,
} from '../../../export';

export interface FormOccurrencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  occurrences: readonly WordOccurrence[];
  riwayah: Riwayah;
  surahNamesMap: ReadonlyMap<number, string>;
  excludedOccurrenceIds?: ReadonlySet<number>;
  onToggleExcludeOccurrences?: (occurrenceIds: readonly number[]) => void;
  onClearExcludedOccurrences?: (occurrenceIds: readonly number[]) => void;
  spanItems?: readonly SearchSpanItem[];
  excludedSpanIds?: ReadonlySet<string>;
  onToggleExcludeSpanIds?: (spanIds: readonly string[]) => void;
  onClearExcludedSpanIds?: (spanIds: readonly string[]) => void;
  baseRepository?: WordFrequencyRepository;
  sessionExclusions?: SessionWordExclusions;
  onToggleExcludeKey?: (key: string) => void;
  onToggleExcludeRawForm?: (rawText: string) => void;
  onRestoreAllInScope?: (
    keys: readonly string[],
    rawTexts: readonly string[],
    occurrenceIds: readonly number[]
  ) => void;
}

interface GroupedAyahOccurrences {
  key: string;
  surah: number;
  ayah: number;
  activeWordIndices: Set<number>;
  excludedWordIndices: Set<number>;
  allWordIndices: Set<number>;
  occurrenceIds: number[];
  spanIds: string[];
  spansInAyah: SearchSpanItem[];
  activeCount: number;
  totalCount: number;
}

const MODAL_PAGE_SIZE = 30;
const EMPTY_EXCLUSIONS = createEmptySessionExclusions();

const ACTIVE_FORM_HIGHLIGHT_CLASS = 'bg-[#1A5C5C]/24 dark:bg-[#2B7470]/38 text-inherit';
const EXCLUDED_FORM_HIGHLIGHT_CLASS = 'bg-[#94A3B8]/28 dark:bg-[#475569]/38 text-inherit';

export function buildFormOccurrencesWordSpans(
  ayahText: string,
  surah: number,
  ayah: number,
  activeWordIndices: ReadonlySet<number>,
  excludedWordIndices: ReadonlySet<number>
): HighlightSpanInput[] {
  if (!ayahText) return [];
  const tokens = tokenizeAyah(ayahText, surah, ayah);
  const spans: HighlightSpanInput[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.wordIndex === null || tok.endOffset <= tok.startOffset) continue;
    if (activeWordIndices.has(tok.wordIndex)) {
      spans.push({ rawStart: tok.startOffset, rawEnd: tok.endOffset, termIndex: 0 });
    } else if (excludedWordIndices.has(tok.wordIndex)) {
      spans.push({ rawStart: tok.startOffset, rawEnd: tok.endOffset, termIndex: 1 });
    }
  }

  return spans;
}

export function buildFormOccurrencesSpanHighlightSpans(
  ayahText: string,
  surah: number,
  ayah: number,
  spans: readonly SearchSpanItem[],
  isSpanExcluded: (sp: SearchSpanItem) => boolean
): HighlightSpanInput[] {
  if (!ayahText) return [];
  const tokens = tokenizeAyah(ayahText, surah, ayah);
  const tokenByWordIndex = new Map<number, { startOffset: number; endOffset: number }>();
  for (const tok of tokens) {
    if (tok.wordIndex !== null) {
      tokenByWordIndex.set(tok.wordIndex, {
        startOffset: tok.startOffset,
        endOffset: tok.endOffset,
      });
    }
  }

  interface HighlightSegment {
    start: number;
    end: number;
    excluded: boolean;
  }

  const rawSegments: HighlightSegment[] = [];
  for (const sp of spans) {
    const excluded = isSpanExcluded(sp);
    if (sp.rawMatchStart >= 0 && sp.rawMatchEnd > sp.rawMatchStart && sp.rawMatchEnd <= ayahText.length) {
      rawSegments.push({ start: sp.rawMatchStart, end: sp.rawMatchEnd, excluded });
    } else if (sp.wordIndices && sp.wordIndices.length > 0) {
      for (const wIdx of sp.wordIndices) {
        const bounds = tokenByWordIndex.get(wIdx);
        if (bounds && bounds.endOffset > bounds.startOffset) {
          rawSegments.push({ start: bounds.startOffset, end: bounds.endOffset, excluded });
        }
      }
    }
  }

  if (rawSegments.length === 0) return [];

  rawSegments.sort((a, b) => a.start - b.start || b.end - a.end);

  // دمج الفترات المتداخلة مع أولوية التمييز النشط إن تداخل مع فترة مُقصاة
  const merged: HighlightSegment[] = [];
  for (const seg of rawSegments) {
    const prev = merged[merged.length - 1];
    if (!prev || seg.start >= prev.end) {
      merged.push({ ...seg });
    } else {
      prev.end = Math.max(prev.end, seg.end);
      prev.excluded = prev.excluded && seg.excluded;
    }
  }

  return merged.map(seg => ({
    rawStart: seg.start,
    rawEnd: seg.end,
    termIndex: seg.excluded ? 1 : 0,
  }));
}

export interface FormOccurrencesAyahTextProps {
  ayahText: string;
  surah: number;
  ayah: number;
  isSpanMode: boolean;
  spansInAyah?: readonly SearchSpanItem[];
  isSpanExcluded?: (sp: SearchSpanItem) => boolean;
  activeWordIndices?: ReadonlySet<number>;
  excludedWordIndices?: ReadonlySet<number>;
}

const EMPTY_WORD_SET: ReadonlySet<number> = new Set<number>();

export const FormOccurrencesAyahText: React.FC<FormOccurrencesAyahTextProps> = ({
  ayahText,
  surah,
  ayah,
  isSpanMode,
  spansInAyah = [],
  isSpanExcluded = () => false,
  activeWordIndices = EMPTY_WORD_SET,
  excludedWordIndices = EMPTY_WORD_SET,
}) => {
  const highlightSpans = useMemo(() => {
    if (!ayahText) return [];
    return isSpanMode
      ? buildFormOccurrencesSpanHighlightSpans(ayahText, surah, ayah, spansInAyah, isSpanExcluded)
      : buildFormOccurrencesWordSpans(ayahText, surah, ayah, activeWordIndices, excludedWordIndices);
  }, [ayahText, surah, ayah, isSpanMode, spansInAyah, isSpanExcluded, activeWordIndices, excludedWordIndices]);

  if (!ayahText) return null;

  return (
    <HighlightedQuranText
      text={ayahText}
      spans={highlightSpans}
      getMarkClassName={(seg: TextHighlightSegment) =>
        seg.termIndex === 1 ? EXCLUDED_FORM_HIGHLIGHT_CLASS : ACTIVE_FORM_HIGHLIGHT_CLASS
      }
      getMarkTitle={(seg: TextHighlightSegment) =>
        seg.termIndex === 1 ? 'موضع مُقصى' : undefined
      }
    />
  );
};

export const FormOccurrencesModal: React.FC<FormOccurrencesModalProps> = ({
  isOpen,
  onClose,
  title,
  occurrences,
  riwayah,
  surahNamesMap,
  excludedOccurrenceIds,
  onToggleExcludeOccurrences,
  onClearExcludedOccurrences,
  spanItems,
  excludedSpanIds,
  onToggleExcludeSpanIds,
  onClearExcludedSpanIds,
  baseRepository,
  sessionExclusions,
  onToggleExcludeKey,
  onToggleExcludeRawForm,
  onRestoreAllInScope,
}) => {
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (isOpen) {
      setPage(1);
    }
  }, [isOpen, title, occurrences, spanItems]);

  const effectiveSessionExclusions: SessionWordExclusions = useMemo(() => {
    if (!excludedOccurrenceIds || excludedOccurrenceIds.size === 0) {
      return sessionExclusions ?? EMPTY_EXCLUSIONS;
    }
    const mergedIds = new Set<number>(sessionExclusions?.excludedOccurrenceIds ?? []);
    for (const id of excludedOccurrenceIds) {
      mergedIds.add(id);
    }
    return {
      excludedKeys: sessionExclusions?.excludedKeys ?? new Set<string>(),
      excludedRawForms: sessionExclusions?.excludedRawForms ?? new Set<string>(),
      excludedOccurrenceIds: mergedIds,
    };
  }, [sessionExclusions, excludedOccurrenceIds]);

  const occToRecord = useMemo(
    () => (baseRepository ? getOccurrenceToRecordArray(baseRepository) : null),
    [baseRepository]
  );

  const isOccurrenceExcluded = useMemo(() => {
    const { excludedKeys, excludedRawForms, excludedOccurrenceIds: exIds } =
      effectiveSessionExclusions;
    return (occ: WordOccurrence): boolean => {
      if (exIds.has(occ.id)) return true;
      if (excludedRawForms.has(occ.rawText)) return true;
      if (excludedKeys.size > 0 && occToRecord) {
        const key = occToRecord[occ.id]?.key ?? occ.rawText;
        if (excludedKeys.has(key)) return true;
      }
      return false;
    };
  }, [effectiveSessionExclusions, occToRecord]);

  const isSpanMode = Boolean(spanItems && spanItems.length > 0);

  const isSpanExcluded = useMemo(() => {
    const { excludedKeys, excludedRawForms, excludedOccurrenceIds: exIds } =
      effectiveSessionExclusions;
    return (sp: SearchSpanItem): boolean => {
      if (excludedSpanIds?.has(sp.spanId)) return true;
      if (sp.occurrenceId !== undefined && exIds.has(sp.occurrenceId)) return true;
      if (excludedRawForms.has(sp.rawText)) return true;
      if (sp.occurrenceId !== undefined && excludedKeys.size > 0 && occToRecord) {
        const key = occToRecord[sp.occurrenceId]?.key ?? sp.rawText;
        if (excludedKeys.has(key)) return true;
      }
      return false;
    };
  }, [effectiveSessionExclusions, excludedSpanIds, occToRecord]);

  const breakdown = useMemo(() => {
    if (!isOpen || !baseRepository || occurrences.length === 0) return null;
    return buildModalFormBreakdown(baseRepository, occurrences, effectiveSessionExclusions);
  }, [isOpen, baseRepository, occurrences, effectiveSessionExclusions]);

  const ayahLookup = useMemo(() => {
    const map = new Map<string, { surahName?: string; textUthmani: string }>();
    if (!isOpen) return map;
    const rawSurahs = getRawCorpusForRiwayah(riwayah);
    for (const s of rawSurahs) {
      for (const a of s.ayahs) {
        map.set(`${s.number}:${a.numberInSurah}`, {
          surahName: s.name,
          textUthmani: a.textUthmani,
        });
      }
    }
    return map;
  }, [isOpen, riwayah]);

  const groupedAyahs: readonly GroupedAyahOccurrences[] = useMemo(() => {
    const groups = new Map<string, GroupedAyahOccurrences>();
    if (isSpanMode && spanItems) {
      for (const sp of spanItems) {
        const key = `${sp.surah}:${sp.ayah}`;
        let entry = groups.get(key);
        if (!entry) {
          entry = {
            key,
            surah: sp.surah,
            ayah: sp.ayah,
            activeWordIndices: new Set<number>(),
            excludedWordIndices: new Set<number>(),
            allWordIndices: new Set<number>(),
            occurrenceIds: [],
            spanIds: [],
            spansInAyah: [],
            activeCount: 0,
            totalCount: 0,
          };
          groups.set(key, entry);
        }
        if (!entry.spanIds.includes(sp.spanId)) {
          entry.spanIds.push(sp.spanId);
        }
        if (sp.occurrenceId !== undefined && !entry.occurrenceIds.includes(sp.occurrenceId)) {
          entry.occurrenceIds.push(sp.occurrenceId);
        }
        entry.spansInAyah.push(sp);
      }

      for (const entry of groups.values()) {
        entry.totalCount = computeMergedSearchSpansCount(entry.spansInAyah);
        const activeSpans = entry.spansInAyah.filter(sp => !isSpanExcluded(sp));
        entry.activeCount = computeMergedSearchSpansCount(activeSpans);
      }

      return Array.from(groups.values()).sort(
        (a, b) => a.surah - b.surah || a.ayah - b.ayah
      );
    }

    for (const occ of occurrences) {
      const key = `${occ.surah}:${occ.ayah}`;
      let entry = groups.get(key);
      if (!entry) {
        entry = {
          key,
          surah: occ.surah,
          ayah: occ.ayah,
          activeWordIndices: new Set<number>(),
          excludedWordIndices: new Set<number>(),
          allWordIndices: new Set<number>(),
          occurrenceIds: [],
          spanIds: [],
          spansInAyah: [],
          activeCount: 0,
          totalCount: 0,
        };
        groups.set(key, entry);
      }
      if (!entry.occurrenceIds.includes(occ.id)) {
        entry.occurrenceIds.push(occ.id);
      }
      const excluded = isOccurrenceExcluded(occ);
      if (!entry.allWordIndices.has(occ.wordIndex)) {
        entry.allWordIndices.add(occ.wordIndex);
        entry.totalCount += 1;
        if (excluded) {
          entry.excludedWordIndices.add(occ.wordIndex);
        } else {
          entry.activeWordIndices.add(occ.wordIndex);
          entry.activeCount += 1;
        }
      } else if (!excluded && entry.excludedWordIndices.has(occ.wordIndex)) {
        entry.excludedWordIndices.delete(occ.wordIndex);
        entry.activeWordIndices.add(occ.wordIndex);
        entry.activeCount += 1;
      }
    }
    return Array.from(groups.values());
  }, [isSpanMode, spanItems, occurrences, isOccurrenceExcluded, isSpanExcluded]);

  const allOccurrenceIds = useMemo(() => occurrences.map(occ => occ.id), [occurrences]);
  const allSpanIds = useMemo(
    () => (spanItems ? spanItems.map(sp => sp.spanId) : []),
    [spanItems]
  );
  const allScopeKeys = useMemo(
    () => (breakdown ? breakdown.forms.map(f => f.key) : []),
    [breakdown]
  );
  const allScopeRawTexts = useMemo(
    () =>
      breakdown
        ? breakdown.forms.flatMap(f => f.words.map(w => w.rawText))
        : Array.from(new Set(occurrences.map(o => o.rawText))),
    [breakdown, occurrences]
  );

  const totalItemsCount = useMemo(() => {
    if (isSpanMode && spanItems) {
      return computeMergedSearchSpansCount(spanItems);
    }
    return occurrences.length;
  }, [isSpanMode, spanItems, occurrences]);

  const activeOccurrencesCount = useMemo(() => {
    if (isSpanMode && spanItems) {
      return computeMergedSearchSpansCount(spanItems.filter(sp => !isSpanExcluded(sp)));
    }
    let count = 0;
    for (const occ of occurrences) {
      if (!isOccurrenceExcluded(occ)) count++;
    }
    return count;
  }, [isSpanMode, spanItems, isSpanExcluded, occurrences, isOccurrenceExcluded]);

  const activeAyahsCount = useMemo(() => {
    let count = 0;
    for (const group of groupedAyahs) {
      if (group.activeCount > 0) count++;
    }
    return count;
  }, [groupedAyahs]);

  const hasExcludedInModal = activeOccurrencesCount < totalItemsCount;

  const handleRestoreAll = () => {
    if (onClearExcludedSpanIds && allSpanIds.length > 0) {
      onClearExcludedSpanIds(allSpanIds);
    }
    if (onClearExcludedOccurrences && allOccurrenceIds.length > 0) {
      onClearExcludedOccurrences(allOccurrenceIds);
    }
    if (onRestoreAllInScope) {
      onRestoreAllInScope(allScopeKeys, allScopeRawTexts, allOccurrenceIds);
    }
  };

  const totalPages = Math.max(1, Math.ceil(groupedAyahs.length / MODAL_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleAyahs = useMemo(() => {
    const start = (safePage - 1) * MODAL_PAGE_SIZE;
    return groupedAyahs.slice(start, start + MODAL_PAGE_SIZE);
  }, [groupedAyahs, safePage]);

  const canRestoreAll = Boolean(
    onClearExcludedSpanIds || onClearExcludedOccurrences || onRestoreAllInScope
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const buildPayload = () => {
      const breakdownRows: Array<{
        rowType: 'صيغة' | 'لفظ قرآني';
        parentKey: string;
        label: string;
        activeCount: number;
        totalCount: number;
        ayahsCount: number | null;
        sharePercent: number;
        status: string;
      }> = [];

      if (breakdown && breakdown.forms.length > 0) {
        for (const form of breakdown.forms) {
          const partial = !form.isKeyExcluded && form.activeCount < form.totalCount;
          breakdownRows.push({
            rowType: 'صيغة',
            parentKey: form.key,
            label: form.key,
            activeCount: form.activeCount,
            totalCount: form.totalCount,
            ayahsCount: form.ayahsCount,
            sharePercent: form.sharePercent,
            status: form.isKeyExcluded ? 'مُقصى' : partial ? 'إقصاء جزئي' : 'نشط',
          });
          const showWords =
            form.words.length > 1 || (form.words.length === 1 && form.words[0].rawText !== form.key);
          if (showWords) {
            for (const w of form.words) {
              breakdownRows.push({
                rowType: 'لفظ قرآني',
                parentKey: form.key,
                label: w.rawText,
                activeCount: w.activeCount,
                totalCount: w.totalCount,
                ayahsCount: null,
                sharePercent: w.sharePercent,
                status: w.isExcluded
                  ? w.isKeyExcluded && !w.isRawFormExcluded
                    ? 'مُقصى ضمن الصيغة'
                    : 'مُقصى'
                  : 'نشط',
              });
            }
          }
        }
      }

      const ayahRows = groupedAyahs.map((item) => {
        const ayahData = ayahLookup.get(item.key);
        const resolvedSurahName =
          surahNamesMap.get(item.surah) || ayahData?.surahName || `سورة ${item.surah}`;
        const excludedCount = Math.max(0, item.totalCount - item.activeCount);
        const status =
          item.totalCount > 0 && item.activeCount === 0
            ? 'مُقصى'
            : excludedCount > 0
            ? 'إقصاء جزئي'
            : 'نشط';
        return {
          surahNumber: item.surah,
          surahName: resolvedSurahName,
          ayahNumber: item.ayah,
          activeCount: item.activeCount,
          totalCount: item.totalCount,
          excludedCount,
          status,
          textUthmani: ayahData?.textUthmani || '',
        };
      });

      return buildFormOccurrencesExportPayload({
        title,
        riwayah,
        isSpanMode,
        totalItemsCount,
        activeOccurrencesCount,
        activeAyahsCount,
        totalAyahsCount: groupedAyahs.length,
        breakdownRows,
        ayahRows,
        scope: 'all',
        mushaf: {
          id: riwayah === 'warsh' ? 'madani' : 'kufi',
          name: riwayah === 'warsh' ? 'المصحف المدني (ورش)' : 'المصحف الكوفي (حفص)',
          riwayah,
        },
      });
    };

    return [
      {
        scope: 'all',
        label: `جميع المواضع والآيات (${groupedAyahs.length})`,
        count: groupedAyahs.length,
        totalAvailableCount: groupedAyahs.length,
        description: 'يصدّر جدول الصيغ والكلمات كاملًا مع جميع الآيات المطابقة دون اقتطاع الصفحات.',
        buildPayload,
      },
    ];
  }, [
    breakdown,
    groupedAyahs,
    ayahLookup,
    surahNamesMap,
    title,
    riwayah,
    isSpanMode,
    totalItemsCount,
    activeOccurrencesCount,
    activeAyahsCount,
  ]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="3xl"
      ariaLabel={`مواضع ${title} في القرآن الكريم`}
      className="bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]"
    >
      {/* رأس النافذة */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
        <div className="min-w-0 flex items-baseline gap-3 flex-wrap">
          <h2 className="font-quran text-2xl text-[#0F1419] dark:text-[#F4F0E7] truncate">
            {title}
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
            {hasExcludedInModal
              ? `${activeOccurrencesCount.toLocaleString('en-US')} من ${totalItemsCount.toLocaleString('en-US')}`
              : totalItemsCount.toLocaleString('en-US')}{' '}
            موضع
            <span className="text-[#B8935F] mx-1.5" aria-hidden="true">·</span>
            {activeAyahsCount.toLocaleString('en-US')} آية
          </span>
          {hasExcludedInModal && canRestoreAll && (
            <button
              type="button"
              onClick={handleRestoreAll}
              className="text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
            >
              استعادة الكل
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ExportMenu
            scopes={exportScopes}
            defaultScope="all"
            buttonLabel="تصدير"
            fileName={`مواضع_${title}`}
            variant="secondary"
            size="sm"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة المواضع"
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* محتوى النافذة: جدول الصيغ والكلمات + قائمة الآيات */}
      <div
        className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4"
        data-testid="form-occurrences-modal-body"
      >
        {/* جدول الصيغ والكلمات التفاعلي لإقصاء/استعادة كلمة مفردة بدقة */}
        {breakdown && breakdown.forms.length > 0 && (
          <section
            className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden"
            data-testid="modal-forms-table"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#E8E2D6] dark:border-[#23302D] bg-[#F1ECE0]/60 dark:bg-[#121C1B]">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <h3 className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  جدول الصيغ والكلمات
                </h3>
                <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                  ({breakdown.activeFormsCount.toLocaleString('en-US')} من{' '}
                  {breakdown.forms.length.toLocaleString('en-US')} صيغة ·{' '}
                  {breakdown.activeWordsCount.toLocaleString('en-US')} من{' '}
                  {breakdown.totalWordsCount.toLocaleString('en-US')} لفظ قرآني)
                </span>
              </div>
              {hasExcludedInModal && canRestoreAll && (
                <button
                  type="button"
                  onClick={handleRestoreAll}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>استعادة الكل</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#FBF9F2] dark:bg-[#172322] border-b border-[#E8E2D6] dark:border-[#23302D] text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                  <tr>
                    <th className="py-2 px-3 font-semibold">الصيغة / الكلمة المحددة</th>
                    <th className="py-2 px-3 font-semibold">التكرار</th>
                    <th className="py-2 px-3 font-semibold">النسبة</th>
                    <th className="py-2 px-3 font-semibold text-left">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                  {breakdown.forms.map(form => {
                    const formHasPartialExclusion =
                      !form.isKeyExcluded && form.activeCount < form.totalCount;
                    const showSeparateWordRows =
                      form.words.length > 1 ||
                      (form.words.length === 1 && form.words[0].rawText !== form.key);

                    return (
                      <React.Fragment key={form.key}>
                        <tr
                          className={`transition-colors ${
                            form.isKeyExcluded
                              ? 'bg-[#EFECE2]/60 dark:bg-[#121C1B]/50 opacity-65'
                              : 'hover:bg-[#F7F4EA]/70 dark:hover:bg-[#121C1B]/50'
                          }`}
                        >
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] ${
                                  form.isKeyExcluded ? 'line-through text-[#7B8885]' : ''
                                }`}
                              >
                                {form.key}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-[#7B8885]">
                                ({form.ayahsCount.toLocaleString('en-US')} آية)
                              </span>
                              {form.isKeyExcluded && (
                                <span className="px-1.5 py-0.5 rounded-[4px] bg-rose-100/80 dark:bg-rose-950/40 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                  مُقصى
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                            {form.isKeyExcluded || formHasPartialExclusion
                              ? `${form.activeCount.toLocaleString('en-US')} / ${form.totalCount.toLocaleString('en-US')}`
                              : form.activeCount.toLocaleString('en-US')}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                            {form.sharePercent.toFixed(1)}%
                          </td>
                          <td className="py-2 px-3 text-left">
                            {onToggleExcludeKey && (
                              <button
                                type="button"
                                onClick={() => onToggleExcludeKey(form.key)}
                                aria-pressed={form.isKeyExcluded}
                                aria-label={
                                  form.isKeyExcluded
                                    ? `استعادة صيغة ${form.key}`
                                    : `إقصاء صيغة ${form.key}`
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-semibold transition-colors cursor-pointer ${
                                  form.isKeyExcluded
                                    ? 'text-[#1A5C5C] bg-[#E8F1EF] hover:bg-[#D5E7E3] dark:text-[#C5A16A] dark:bg-[#183130]'
                                    : 'text-[#7B8885] hover:text-rose-700 hover:bg-rose-50 dark:text-[#8B9B96] dark:hover:text-rose-300 dark:hover:bg-rose-950/40'
                                }`}
                              >
                                {form.isKeyExcluded ? (
                                  <>
                                    <RotateCcw className="w-3 h-3" />
                                    <span>استعادة</span>
                                  </>
                                ) : (
                                  <>
                                    <X className="w-3 h-3" />
                                    <span>إقصاء</span>
                                  </>
                                )}
                              </button>
                            )}
                          </td>
                        </tr>

                        {showSeparateWordRows &&
                          form.words.map(word => {
                            const wordExcludedDirectly = word.isRawFormExcluded;
                            return (
                              <tr
                                key={`${form.key}::${word.rawText}`}
                                className={`bg-[#FFFFFF]/75 dark:bg-[#121C1B]/65 text-[11px] ${
                                  word.isExcluded ? 'opacity-60' : ''
                                }`}
                              >
                                <td className="py-1.5 pr-7 pl-3">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[#B8935F] font-mono">↳</span>
                                    <span
                                      className={`font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7] ${
                                        word.isExcluded ? 'line-through text-[#7B8885]' : ''
                                      }`}
                                    >
                                      {word.rawText}
                                    </span>
                                    {word.isExcluded && (
                                      <span className="px-1.5 py-0.5 rounded-[4px] bg-[#E8E2D6]/80 dark:bg-[#23302D] text-[10px] font-semibold text-[#7B8885] dark:text-[#B7C1BC]">
                                        {word.isKeyExcluded && !wordExcludedDirectly
                                          ? 'مُقصى ضمن الصيغة'
                                          : 'مُقصى'}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-1.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                                  {word.isExcluded || word.activeCount < word.totalCount
                                    ? `${word.activeCount.toLocaleString('en-US')} / ${word.totalCount.toLocaleString('en-US')}`
                                    : word.activeCount.toLocaleString('en-US')}
                                </td>
                                <td className="py-1.5 px-3 font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                  {word.sharePercent.toFixed(1)}%
                                </td>
                                <td className="py-1.5 px-3 text-left">
                                  {onToggleExcludeRawForm && !word.isKeyExcluded && (
                                    <button
                                      type="button"
                                      onClick={() => onToggleExcludeRawForm(word.rawText)}
                                      aria-pressed={wordExcludedDirectly}
                                      aria-label={
                                        wordExcludedDirectly
                                          ? `استعادة كلمة ${word.rawText}`
                                          : `إقصاء كلمة ${word.rawText}`
                                      }
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-semibold transition-colors cursor-pointer ${
                                        wordExcludedDirectly
                                          ? 'text-[#1A5C5C] bg-[#E8F1EF] hover:bg-[#D5E7E3] dark:text-[#C5A16A] dark:bg-[#183130]'
                                          : 'text-[#7B8885] hover:text-rose-700 hover:bg-rose-50 dark:text-[#8B9B96] dark:hover:text-rose-300 dark:hover:bg-rose-950/40'
                                      }`}
                                    >
                                      {wordExcludedDirectly ? (
                                        <>
                                          <RotateCcw className="w-3 h-3" />
                                          <span>استعادة</span>
                                        </>
                                      ) : (
                                        <>
                                          <X className="w-3 h-3" />
                                          <span>إقصاء</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* قائمة الآيات */}
        {visibleAyahs.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#53605E] dark:text-[#B7C1BC]">
            لا توجد مواضع متاحة لهذه الصيغة.
          </div>
        ) : (
          visibleAyahs.map(item => {
            const ayahData = ayahLookup.get(item.key);
            const resolvedSurahName =
              surahNamesMap.get(item.surah) || ayahData?.surahName || `سورة ${item.surah}`;
            const isItemExcluded = item.totalCount > 0 && item.activeCount === 0;

            return (
              <article
                key={item.key}
                className={`rounded-[8px] border p-4 space-y-2.5 transition-opacity ${
                  isItemExcluded
                    ? 'border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2]/55 dark:bg-[#172322]/50 opacity-60'
                    : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC] border-b border-[#E8E2D6] dark:border-[#23302D] pb-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      {resolvedSurahName}
                    </span>
                    <span className="text-[#B8935F]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      الآية {item.ayah.toLocaleString('en-US')}
                    </span>
                    {isItemExcluded && (
                      <span className="px-1.5 py-0.5 rounded-[4px] bg-[#E8E2D6]/70 dark:bg-[#23302D] text-[10px] font-semibold text-[#7B8885] dark:text-[#B7C1BC]">
                        مُقصى
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {item.totalCount > 1 && (
                      <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                        {item.activeCount !== item.totalCount
                          ? `${item.activeCount} من ${item.totalCount} مواضع في الآية`
                          : `${item.totalCount} مواضع في الآية`}
                      </span>
                    )}
                    {(onToggleExcludeOccurrences || (isSpanMode && onToggleExcludeSpanIds)) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isSpanMode && onToggleExcludeSpanIds && item.spanIds.length > 0) {
                            onToggleExcludeSpanIds(item.spanIds);
                          }
                          if (onToggleExcludeOccurrences && item.occurrenceIds.length > 0) {
                            onToggleExcludeOccurrences(item.occurrenceIds);
                          }
                        }}
                        aria-pressed={isItemExcluded}
                        aria-label={
                          isItemExcluded
                            ? `استعادة نتيجة ${resolvedSurahName} الآية ${item.ayah}`
                            : `إقصاء نتيجة ${resolvedSurahName} الآية ${item.ayah}`
                        }
                        title={isItemExcluded ? 'استعادة هذه النتيجة' : 'إقصاء هذه النتيجة'}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-semibold transition-colors cursor-pointer ${
                          isItemExcluded
                            ? 'text-[#1A5C5C] bg-[#E8F1EF] hover:bg-[#D5E7E3] dark:text-[#C5A16A] dark:bg-[#183130]'
                            : 'text-[#7B8885] hover:text-rose-700 hover:bg-rose-50 dark:text-[#8B9B96] dark:hover:text-rose-300 dark:hover:bg-rose-950/40'
                        }`}
                      >
                        {isItemExcluded ? (
                          <>
                            <RotateCcw className="w-3 h-3" />
                            <span>استعادة</span>
                          </>
                        ) : (
                          <>
                            <X className="w-3 h-3" />
                            <span>إقصاء</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <p
                  className={`font-quran text-xl leading-[2.2] text-[#0F1419] dark:text-[#F4F0E7] select-text ${
                    isItemExcluded ? 'line-through decoration-[#7B8885]/50' : ''
                  }`}
                >
                  {ayahData ? (
                    <FormOccurrencesAyahText
                      ayahText={ayahData.textUthmani}
                      surah={item.surah}
                      ayah={item.ayah}
                      isSpanMode={isSpanMode}
                      spansInAyah={item.spansInAyah}
                      isSpanExcluded={isSpanExcluded}
                      activeWordIndices={item.activeWordIndices}
                      excludedWordIndices={item.excludedWordIndices}
                    />
                  ) : (
                    'النص غير متاح'
                  )}
                </p>
              </article>
            );
          })
        )}
      </div>

      {/* التذييل والترقيم */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
        <div className="flex items-center gap-2 text-xs">
          {totalPages > 1 && (
            <>
              <button
                type="button"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
                aria-label="الصفحة السابقة"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
                aria-label="الصفحة التالية"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </Modal>
  );
};
