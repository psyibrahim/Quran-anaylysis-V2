import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GitMerge,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Modal } from './overlay/Modal';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightSpanInput, parseSearchQuery, TextHighlightSegment } from '../search';
import { tokenizeAyah } from '../search/tokenizer';
import {
  buildBreakdownGroupId,
  deriveDefaultQueryForWord,
  evaluateWordBreakdownQuery,
  SurahBreakdownIndex,
  WordBreakdownExclusionState,
  WordBreakdownGroupingMode,
  WordBreakdownOccurrence,
} from '../utils/verseWordBreakdownEngine';
import { useSafeQuranCorpus } from '../context/QuranCorpusContext';
import { useSafeStatisticalStandards } from '../context/StatisticalStandardsContext';
import { ExportMenu } from './export/ExportMenu';
import {
  buildVerseWordBreakdownExportPayload,
  type ExportScopeOption,
} from '../export';

export interface ActiveVerseMergeCandidate {
  readonly raw: string;
  readonly normalized: string;
}

export interface VerseWordBreakdownModalProps {
  isOpen: boolean;
  onClose: () => void;
  surahName: string;
  surahNumber: number;
  surahIndex: SurahBreakdownIndex;
  initialQuery: string;
  activeVerseNumber: number;
  activeVerseWords: readonly ActiveVerseMergeCandidate[];
  groupingMode: WordBreakdownGroupingMode;
  onChangeGroupingMode: (mode: WordBreakdownGroupingMode) => void;
  searchState: ReturnType<typeof useUnifiedSearchState>;
  getExclusionsForGroup: (groupId: string) => WordBreakdownExclusionState;
  onUpdateExclusions: (
    groupId: string,
    updater: (prev: WordBreakdownExclusionState) => WordBreakdownExclusionState
  ) => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

interface GroupedAyahMatch {
  readonly ayahNumber: number;
  readonly ayahText: string;
  readonly occurrences: readonly WordBreakdownOccurrence[];
}

const MODAL_PAGE_SIZE = 25;
const ACTIVE_BREAKDOWN_HIGHLIGHT_CLASS = 'bg-[#1A5C5C]/24 dark:bg-[#2B7470]/38 text-inherit';
const EXCLUDED_BREAKDOWN_HIGHLIGHT_CLASS = 'bg-[#94A3B8]/28 dark:bg-[#475569]/38 text-inherit';

export function buildVerseBreakdownHighlightSpans(
  ayahText: string,
  surahNumber: number,
  ayahNumber: number,
  matchedOccs: readonly WordBreakdownOccurrence[],
  excludedIds: ReadonlySet<string>,
  excludedForms: ReadonlySet<string>,
  excludedRaws: ReadonlySet<string>
): HighlightSpanInput[] {
  if (!ayahText) return [];
  const tokens = tokenizeAyah(ayahText, surahNumber, ayahNumber);
  const tokenByWordIdx = new Map<number, (typeof tokens)[number]>();
  for (const tok of tokens) {
    if (tok.wordIndex !== null) {
      tokenByWordIdx.set(tok.wordIndex, tok);
    }
  }

  const rawIntervals: Array<{ start: number; end: number; excluded: boolean }> = [];
  for (const occ of matchedOccs) {
    const isOccExcluded =
      excludedIds.has(occ.id) ||
      excludedForms.has(occ.normalizedKey) ||
      excludedRaws.has(occ.rawText);

    if (
      occ.rawMatchStart !== undefined &&
      occ.rawMatchEnd !== undefined &&
      occ.rawMatchEnd > occ.rawMatchStart
    ) {
      rawIntervals.push({
        start: Math.max(0, occ.rawMatchStart),
        end: Math.min(ayahText.length, occ.rawMatchEnd),
        excluded: isOccExcluded,
      });
    } else {
      const tok = tokenByWordIdx.get(occ.wordIndex);
      if (tok && tok.endOffset > tok.startOffset) {
        rawIntervals.push({
          start: tok.startOffset,
          end: tok.endOffset,
          excluded: isOccExcluded,
        });
      }
    }
  }

  if (rawIntervals.length === 0) return [];

  rawIntervals.sort((a, b) => a.start - b.start || b.end - a.end);
  const mergedIntervals: Array<{ start: number; end: number; excluded: boolean }> = [];
  for (const iv of rawIntervals) {
    const prev = mergedIntervals[mergedIntervals.length - 1];
    if (!prev || iv.start >= prev.end) {
      mergedIntervals.push({ ...iv });
    } else {
      prev.end = Math.max(prev.end, iv.end);
      prev.excluded = prev.excluded && iv.excluded;
    }
  }

  return mergedIntervals.map(iv => ({
    rawStart: iv.start,
    rawEnd: iv.end,
    termIndex: iv.excluded ? 1 : 0,
  }));
}

export interface VerseWordBreakdownAyahTextProps {
  ayahText: string;
  surahNumber: number;
  ayahNumber: number;
  matchedOccs: readonly WordBreakdownOccurrence[];
  excludedIds: ReadonlySet<string>;
  excludedForms: ReadonlySet<string>;
  excludedRaws: ReadonlySet<string>;
}

export const VerseWordBreakdownAyahText: React.FC<VerseWordBreakdownAyahTextProps> = ({
  ayahText,
  surahNumber,
  ayahNumber,
  matchedOccs,
  excludedIds,
  excludedForms,
  excludedRaws,
}) => {
  const spans = useMemo(
    () =>
      buildVerseBreakdownHighlightSpans(
        ayahText,
        surahNumber,
        ayahNumber,
        matchedOccs,
        excludedIds,
        excludedForms,
        excludedRaws
      ),
    [ayahText, surahNumber, ayahNumber, matchedOccs, excludedIds, excludedForms, excludedRaws]
  );

  if (!ayahText) return null;

  return (
    <HighlightedQuranText
      text={ayahText}
      spans={spans}
      getMarkClassName={(seg: TextHighlightSegment) =>
        seg.termIndex === 1 ? EXCLUDED_BREAKDOWN_HIGHLIGHT_CLASS : ACTIVE_BREAKDOWN_HIGHLIGHT_CLASS
      }
      getMarkTitle={(seg: TextHighlightSegment) =>
        seg.termIndex === 1 ? 'موضع مُقصى' : undefined
      }
    />
  );
};

export const VerseWordBreakdownModal: React.FC<VerseWordBreakdownModalProps> = ({
  isOpen,
  onClose,
  surahName,
  surahNumber,
  surahIndex,
  initialQuery,
  activeVerseNumber,
  activeVerseWords,
  groupingMode,
  onChangeGroupingMode,
  searchState,
  getExclusionsForGroup,
  onUpdateExclusions,
  onOpenInReader,
}) => {
  const corpusCtx = useSafeQuranCorpus();
  const standardsCtx = useSafeStatisticalStandards();
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [draftQuery, setDraftQuery] = useState(initialQuery);
  const [focusedFormKey, setFocusedFormKey] = useState<string | null>(null);
  const [showSearchRules, setShowSearchRules] = useState(false);
  const [showAllFormChips, setShowAllFormChips] = useState(false);
  const [page, setPage] = useState(1);
  const queryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveQuery(initialQuery);
      setDraftQuery(initialQuery);
      setFocusedFormKey(null);
      setShowAllFormChips(false);
      setPage(1);
    }
  }, [isOpen, initialQuery, surahNumber]);

  const groupId = useMemo(
    () => buildBreakdownGroupId(groupingMode, activeQuery, searchState.searchMode),
    [groupingMode, activeQuery, searchState.searchMode]
  );

  const exclusions = useMemo(
    () => getExclusionsForGroup(groupId),
    [getExclusionsForGroup, groupId]
  );

  const emptySet = useMemo(() => new Set<string>(), []);
  const excludedForms = exclusions.excludedFormKeys;
  const excludedOccs = exclusions.excludedOccurrenceIds;
  const excludedRaws = exclusions.excludedRawForms ?? emptySet;

  const evaluation = useMemo(
    () => evaluateWordBreakdownQuery(surahIndex, activeQuery, groupingMode, exclusions),
    [surahIndex, activeQuery, groupingMode, exclusions]
  );

  // ربط كل كلمة في الآية الحالية بالصيغة المناظرة للمنهجية النشطة لزر الدمج السريع
  const verseMergeCandidates = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ raw: string; term: string }> = [];
    for (const item of activeVerseWords) {
      const term =
        deriveDefaultQueryForWord(
          item.raw,
          groupingMode,
          searchState.searchMode,
          searchState.orthographicRules,
          searchState.mushafRasmRules
        ) || item.normalized;
      if (!term || seen.has(term)) continue;
      seen.add(term);
      list.push({ raw: item.raw, term });
    }
    return list;
  }, [
    activeVerseWords,
    groupingMode,
    searchState.searchMode,
    searchState.orthographicRules,
    searchState.mushafRasmRules,
  ]);

  const activeTermsSet = useMemo(() => {
    const parsed = parseSearchQuery(activeQuery, { mode: searchState.searchMode });
    return new Set(parsed.terms.map(t => t.trim()).filter(Boolean));
  }, [activeQuery, searchState.searchMode]);

  const handleToggleVerseWordInMerge = (term: string) => {
    const parsed = parseSearchQuery(activeQuery, { mode: searchState.searchMode });
    const currentEntries = (
      parsed.parsedTerms && parsed.parsedTerms.length > 0
        ? parsed.parsedTerms
        : parsed.terms.map(t => ({
            raw: t,
            term: t.trim(),
            isTrailingSpaceTerminated: false,
            boundaryMode: 'none' as const,
          }))
    ).filter(e => e.term.length > 0);
    const exists = currentEntries.some(e => e.term === term);
    let nextSegments: string[];
    if (exists) {
      if (currentEntries.length <= 1) return; // احتفظ بكلمة واحدة على الأقل
      nextSegments = currentEntries
        .filter(e => e.term !== term)
        .map(e => (e.boundaryMode === 'ends_at_word_boundary' ? `${e.term} ` : e.term));
    } else {
      nextSegments = [
        ...currentEntries.map(e =>
          e.boundaryMode === 'ends_at_word_boundary' ? `${e.term} ` : e.term
        ),
        term,
      ];
    }
    const joined = nextSegments.join('/');
    setActiveQuery(joined);
    setDraftQuery(joined);
    setFocusedFormKey(null);
    setPage(1);
  };

  const handleSubmitQuery = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftQuery.trim();
    if (!trimmed) return;
    setActiveQuery(draftQuery);
    setFocusedFormKey(null);
    setPage(1);
  };

  const handleInsertRasmChar = (ch: string) => {
    const el = queryInputRef.current;
    if (!el) {
      setDraftQuery(prev => prev + ch);
      return;
    }
    const start = el.selectionStart ?? draftQuery.length;
    const end = el.selectionEnd ?? draftQuery.length;
    const next = draftQuery.slice(0, start) + ch + draftQuery.slice(end);
    setDraftQuery(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + ch.length, start + ch.length);
    });
  };

  const toggleFormExcluded = (formKey: string) => {
    onUpdateExclusions(groupId, prev => {
      const nextForms = new Set(prev.excludedFormKeys);
      if (nextForms.has(formKey)) {
        nextForms.delete(formKey);
      } else {
        nextForms.add(formKey);
      }
      return { ...prev, excludedFormKeys: nextForms };
    });
  };

  const toggleRawFormExcluded = (rawText: string) => {
    onUpdateExclusions(groupId, prev => {
      const nextRaws = new Set(prev.excludedRawForms ?? []);
      if (nextRaws.has(rawText)) {
        nextRaws.delete(rawText);
      } else {
        nextRaws.add(rawText);
      }
      return { ...prev, excludedRawForms: nextRaws };
    });
  };

  const toggleOccurrencesExcluded = (occIds: readonly string[]) => {
    onUpdateExclusions(groupId, prev => {
      const nextOccs = new Set(prev.excludedOccurrenceIds);
      const allExcluded = occIds.length > 0 && occIds.every(id => nextOccs.has(id));
      if (allExcluded) {
        occIds.forEach(id => nextOccs.delete(id));
      } else {
        occIds.forEach(id => nextOccs.add(id));
      }
      return { ...prev, excludedOccurrenceIds: nextOccs };
    });
  };

  const excludeAllForms = () => {
    onUpdateExclusions(groupId, prev => ({
      ...prev,
      excludedFormKeys: new Set(evaluation.forms.map(f => f.key)),
    }));
  };

  const restoreAllExclusions = () => {
    onUpdateExclusions(groupId, () => ({
      excludedFormKeys: new Set(),
      excludedOccurrenceIds: new Set(),
      excludedRawForms: new Set(),
    }));
  };

  const visibleOccurrences = useMemo(() => {
    if (!focusedFormKey) return evaluation.allMatchedOccurrences;
    return evaluation.allMatchedOccurrences.filter(o => o.normalizedKey === focusedFormKey);
  }, [evaluation.allMatchedOccurrences, focusedFormKey]);

  const groupedAyahs: readonly GroupedAyahMatch[] = useMemo(() => {
    const map = new Map<number, WordBreakdownOccurrence[]>();
    for (const occ of visibleOccurrences) {
      const list = map.get(occ.ayahNumber);
      if (list) {
        list.push(occ);
      } else {
        map.set(occ.ayahNumber, [occ]);
      }
    }
    return Array.from(map.entries()).map(([ayahNumber, occs]) => ({
      ayahNumber,
      ayahText: surahIndex.ayahTexts.get(ayahNumber) ?? '',
      occurrences: occs,
    }));
  }, [visibleOccurrences, surahIndex.ayahTexts]);

  const activeAyahsCount = useMemo(() => {
    const activeAyahSet = new Set<number>();
    for (const occ of evaluation.activeOccurrences) {
      activeAyahSet.add(occ.ayahNumber);
    }
    return activeAyahSet.size;
  }, [evaluation.activeOccurrences]);

  const totalPages = Math.max(1, Math.ceil(groupedAyahs.length / MODAL_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedAyahs = useMemo(() => {
    const start = (safePage - 1) * MODAL_PAGE_SIZE;
    return groupedAyahs.slice(start, start + MODAL_PAGE_SIZE);
  }, [groupedAyahs, safePage]);

  const hasAnyExclusion =
    excludedForms.size > 0 || excludedOccs.size > 0 || excludedRaws.size > 0;

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const mushafMeta = corpusCtx?.activeMushaf
      ? {
          id: corpusCtx.activeMushaf,
          name:
            corpusCtx.activeMeta?.canonicalName ||
            (corpusCtx.activeMushaf === 'madani' ? 'مصحف ورش' : 'مصحف حفص'),
          riwayah: (corpusCtx.activeMushaf === 'madani' ? 'warsh' : 'hafs') as 'warsh' | 'hafs',
        }
      : undefined;
    const standardMeta = standardsCtx?.activeProfile
      ? { id: standardsCtx.activeProfile.id, name: standardsCtx.activeProfile.name }
      : undefined;

    const groupOccurrences = (occs: readonly WordBreakdownOccurrence[]) => {
      const map = new Map<number, WordBreakdownOccurrence[]>();
      for (const occ of occs) {
        const list = map.get(occ.ayahNumber);
        if (list) list.push(occ);
        else map.set(occ.ayahNumber, [occ]);
      }
      return Array.from(map.entries()).map(([ayahNumber, list]) => {
        let excludedCount = 0;
        const matchedRaws: string[] = [];
        for (const o of list) {
          const isExcl =
            excludedOccs.has(o.id) ||
            excludedForms.has(o.normalizedKey) ||
            excludedRaws.has(o.rawText);
          if (isExcl) excludedCount++;
          if (o.rawText && !matchedRaws.includes(o.rawText)) matchedRaws.push(o.rawText);
        }
        const activeCount = list.length - excludedCount;
        const status =
          activeCount === 0
            ? 'مُقصى بالكامل'
            : excludedCount > 0
            ? 'مُقصى جزئياً'
            : 'نشط';
        return {
          ayahNumber,
          totalOccs: list.length,
          activeOccs: activeCount,
          excludedOccs: excludedCount,
          status,
          matchedRawForms: matchedRaws.join('، '),
          ayahText: surahIndex.ayahTexts.get(ayahNumber) ?? '',
        };
      });
    };

    const allAyahRows = groupOccurrences(evaluation.allMatchedOccurrences);
    const filteredAyahRows = focusedFormKey ? groupOccurrences(visibleOccurrences) : allAyahRows;

    const formsRows = evaluation.forms.map((f) => {
      const ayahSet = new Set(f.occurrences.map((o) => o.ayahNumber));
      return {
        key: f.key,
        activeCount: f.count,
        totalCount: f.totalCount,
        ayahsCount: ayahSet.size,
        isExcluded: excludedForms.has(f.key),
        isFocused: focusedFormKey === f.key,
      };
    });

    const rawFormsRows = evaluation.activeRawForms.map((rf) => ({
      rawText: rf.rawText,
      activeCount: rf.count,
      totalCount: rf.totalCount,
      isExcluded: excludedRaws.has(rf.rawText),
    }));

    const buildFor = (scope: 'filtered' | 'all') =>
      buildVerseWordBreakdownExportPayload({
        surahNumber,
        surahName,
        activeQuery,
        groupingMode,
        searchMode: searchState.searchMode,
        focusedFormKey: scope === 'all' ? null : focusedFormKey,
        activeCount: evaluation.activeCount,
        totalCount: evaluation.totalCount,
        activeFormsCount: evaluation.activeFormsCount,
        totalFormsCount: evaluation.totalFormsCount,
        activeAyahsCount,
        forms: formsRows,
        rawForms: rawFormsRows,
        groupedAyahs: scope === 'all' ? allAyahRows : filteredAyahRows,
        excludedFormKeys: Array.from(excludedForms),
        excludedRawForms: Array.from(excludedRaws),
        excludedOccurrenceIds: Array.from(excludedOccs),
        totalAvailableAyahs: allAyahRows.length,
        scope,
        mushaf: mushafMeta,
        statisticalStandard: standardMeta,
      });

    const options: ExportScopeOption[] = [];
    if (focusedFormKey && filteredAyahRows.length < allAyahRows.length) {
      options.push({
        scope: 'filtered',
        label: `الصيغة المركّز عليها (${filteredAyahRows.length} آية)`,
        count: filteredAyahRows.length,
        totalAvailableCount: allAyahRows.length,
        description: `تصدير مواضع الصيغة «${focusedFormKey}» كاملة دون اقتطاع الصفحات`,
        buildPayload: () => buildFor('filtered'),
      });
    }
    options.push({
      scope: 'all',
      label: `جميع المواضع (${allAyahRows.length} آية)`,
      count: allAyahRows.length,
      totalAvailableCount: allAyahRows.length,
      description: 'تصدير جميع الصيغ والرسوم القرآنية والمواضع مع سجل الإقصاءات النشطة',
      buildPayload: () => buildFor('all'),
    });
    return options;
  }, [
    corpusCtx?.activeMushaf,
    corpusCtx?.activeMeta?.canonicalName,
    standardsCtx?.activeProfile,
    surahNumber,
    surahName,
    surahIndex.ayahTexts,
    activeQuery,
    groupingMode,
    searchState.searchMode,
    focusedFormKey,
    evaluation,
    visibleOccurrences,
    activeAyahsCount,
    excludedForms,
    excludedRaws,
    excludedOccs,
  ]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="3xl"
      ariaLabel={`استكشاف وإقصاء صيغ ${activeQuery} في ${surahName}`}
      className="bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]"
    >
      {/* رأس النافذة */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
        <div className="min-w-0 flex items-baseline gap-3 flex-wrap">
          <h2 className="font-quran text-2xl text-[#0F1419] dark:text-[#F4F0E7] truncate">
            {activeQuery}
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
            {evaluation.activeCount < evaluation.totalCount
              ? `${evaluation.activeCount.toLocaleString('en-US')} من ${evaluation.totalCount.toLocaleString('en-US')}`
              : evaluation.totalCount.toLocaleString('en-US')}{' '}
            مرة في {surahName}
            <span className="text-[#B8935F] mx-1.5" aria-hidden="true">·</span>
            {activeAyahsCount.toLocaleString('en-US')} آية
          </span>
          {hasAnyExclusion && (
            <button
              type="button"
              onClick={restoreAllExclusions}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>استعادة الكل</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ExportMenu
            scopes={exportScopes}
            buttonLabel="تصدير"
            size="sm"
            variant="secondary"
            fileName={`تفصيل-${activeQuery}-سورة-${surahNumber}`}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة تفصيل الكلمة"
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* محتوى النافذة */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
        {/* لوحة التحكم بالاحتساب والدمج وقواعد الإملاء */}
        <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3.5 space-y-3">
          {/* 1. منهجية الاحتساب + زر قواعد الإملاء */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                طريقة الاحتساب:
              </span>
              <div className="inline-flex p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B]">
                {(
                  [
                    { key: 'exact', label: 'صيغة مطابقة' },
                    { key: 'affixes', label: 'بلواصقها وضمائرها' },
                    { key: 'partial', label: 'احتواء جزئي' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      onChangeGroupingMode(opt.key);
                      setFocusedFormKey(null);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      groupingMode === opt.key
                        ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSearchRules(v => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                showSearchRules
                  ? 'bg-[#B8935F]/20 border-[#B8935F] text-[#8C6B37] dark:text-[#C5A16A]'
                  : 'bg-[#FFFFFF] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>قواعد الإملاء والرسم</span>
            </button>
          </div>

          {showSearchRules && (
            <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
              <SearchModeControl
                compact
                mode={searchState.searchMode}
                onModeChange={searchState.setSearchMode}
                rules={searchState.orthographicRules}
                presets={searchState.presets}
                activePresetId={searchState.activePresetId}
                isCustomModified={searchState.isCustomModified}
                isSettingsOpen={searchState.isSettingsOpen}
                onToggleSettings={() => searchState.setIsSettingsOpen(v => !v)}
                onUpdateRule={searchState.updateRule}
                onApplyPreset={searchState.applyPreset}
                onSavePreset={searchState.savePreset}
                onDeletePreset={searchState.deletePreset}
                onResetDefaults={searchState.resetDefaultRules}
                mushafRasmRules={searchState.mushafRasmRules}
                isRasmCustomModified={searchState.isRasmCustomModified}
                isRasmSettingsOpen={searchState.isRasmSettingsOpen}
                onToggleRasmSettings={() => searchState.setIsRasmSettingsOpen(v => !v)}
                onUpdateMushafRasmRule={searchState.updateMushafRasmRule}
                onResetMushafRasmDefaults={searchState.resetDefaultMushafRasmRules}
                onInsertRasmChar={handleInsertRasmChar}
              />
            </div>
          )}

          {/* 2. تحرير الاستعلام ودمج كلمات بعلامة / */}
          <form onSubmit={handleSubmitQuery} className="flex flex-col sm:flex-row gap-2 pt-1">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={queryInputRef}
                type="text"
                dir="rtl"
                value={draftQuery}
                onChange={e => setDraftQuery(e.target.value)}
                placeholder="عدل الكلمة أو ادمج عدة كلمات بعلامة / (مثل: الله / اللهم / لله)"
                className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
              />
            </div>
            <button
              type="submit"
              disabled={!draftQuery.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <span>تحديث الاحتساب</span>
            </button>
          </form>

          {/* 3. أزرار الدمج السريع من مفردات الآية النشطة */}
          {verseMergeCandidates.length > 1 && (
            <div className="space-y-1.5 pt-1 border-t border-[#E8E2D6] dark:border-[#23302D]">
              <div className="flex items-center gap-1.5 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                <GitMerge className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#4FB7B2]" />
                <span>دمج سريع مع مفردات الآية {activeVerseNumber}:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {verseMergeCandidates.map(cand => {
                  const isMerged = activeTermsSet.has(cand.term);
                  return (
                    <button
                      key={cand.term}
                      type="button"
                      onClick={() => handleToggleVerseWordInMerge(cand.term)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-xs transition-colors cursor-pointer ${
                        isMerged
                          ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470]'
                          : 'bg-[#FFFFFF] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]'
                      }`}
                    >
                      <span className="font-quran text-sm">{cand.raw}</span>
                      <span className="font-mono text-[10px] opacity-80">
                        {isMerged ? '✓' : '+'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {!evaluation.isValid ? (
          <div className="rounded-[6px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
            {evaluation.error || 'صيغة الاستعلام غير صالحة.'}
          </div>
        ) : evaluation.forms.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-2.5 text-xs text-[#53605E] dark:text-[#B7C1BC] rounded-[8px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
            <div>لا توجد صيغ مطابقة في {surahName} وفق الإعدادات الحالية.</div>
            {groupingMode === 'exact' && (
              <button
                type="button"
                onClick={() => onChangeGroupingMode('affixes')}
                className="px-3 py-1.5 rounded-[6px] border border-[#1A5C5C] dark:border-[#C5A16A] text-[#1A5C5C] dark:text-[#C5A16A] font-semibold hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer"
              >
                تجربة البحث باللواصق والضمائر
              </button>
            )}
          </div>
        ) : (
          <>
            {/* الصيغ المطابقة في السورة مع أزرار الإقصاء الفردية */}
            <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    الصيغ المطابقة ({evaluation.activeFormsCount.toLocaleString('en-US')} من{' '}
                    {evaluation.totalFormsCount.toLocaleString('en-US')})
                  </span>
                  {focusedFormKey && (
                    <button
                      type="button"
                      onClick={() => setFocusedFormKey(null)}
                      className="text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                    >
                      عرض كل الصيغ ({focusedFormKey} فقط)
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={restoreAllExclusions}
                    disabled={!hasAnyExclusion}
                    className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    تحديد الكل
                  </button>
                  <button
                    type="button"
                    onClick={excludeAllForms}
                    disabled={evaluation.activeFormsCount === 0}
                    className="font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    إلغاء الكل
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(showAllFormChips ? evaluation.forms : evaluation.forms.slice(0, 36)).map(form => {
                  const isFormExcluded = excludedForms.has(form.key);
                  const isFocused = focusedFormKey === form.key;
                  return (
                    <div
                      key={form.key}
                      className={`inline-flex items-center rounded-[4px] border text-xs transition-colors ${
                        isFormExcluded
                          ? 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/60 text-[#7B8885] opacity-60'
                          : isFocused
                          ? 'border-[#B8935F] bg-[#F7F2E8] dark:bg-[#262118] text-[#0F1419] dark:text-[#F4F0E7]'
                          : 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#E8F1EF]/65 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setFocusedFormKey(prev => (prev === form.key ? null : form.key));
                          setPage(1);
                        }}
                        title="تصفية المواضع على هذه الصيغة"
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] ${
                          isFormExcluded ? 'line-through' : ''
                        }`}
                      >
                        <span className="font-quran text-sm">{form.key}</span>
                        <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                          ({form.count < form.totalCount && !isFormExcluded
                            ? `${form.count}/${form.totalCount}`
                            : form.totalCount.toLocaleString('en-US')})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFormExcluded(form.key)}
                        aria-pressed={isFormExcluded}
                        aria-label={isFormExcluded ? `استعادة ${form.key}` : `إقصاء ${form.key}`}
                        title={isFormExcluded ? 'استعادة الصيغة' : 'إقصاء الصيغة'}
                        className={`pl-1.5 pr-1 py-1 border-r border-[#DED8C9]/70 dark:border-[#33433F]/70 transition-colors cursor-pointer ${
                          isFormExcluded
                            ? 'text-[#1A5C5C] hover:text-[#134747] dark:text-[#C5A16A]'
                            : 'text-[#7B8885] hover:text-rose-700 dark:text-[#8B9B96] dark:hover:text-rose-300'
                        }`}
                      >
                        {isFormExcluded ? (
                          <RotateCcw className="w-3 h-3" />
                        ) : (
                          <X className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  );
                })}
                {evaluation.forms.length > 36 && (
                  <button
                    type="button"
                    onClick={() => setShowAllFormChips(v => !v)}
                    className="px-2.5 py-1 rounded-[4px] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                  >
                    {showAllFormChips
                      ? 'عرض أقل'
                      : `+ ${(evaluation.forms.length - 36).toLocaleString('en-US')} صيغة`}
                  </button>
                )}
              </div>
            </section>

            {/* الصيغ القرآنية الأصلية بالرسم والتشكيل مع إمكانية الإقصاء */}
            {evaluation.activeRawForms.length > 0 && (
              <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 space-y-2.5">
                <h3 className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  الصيغ القرآنية الأصلية ({evaluation.activeRawForms.length.toLocaleString('en-US')})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {evaluation.activeRawForms.map(rf => {
                    const isRawExcluded = excludedRaws.has(rf.rawText);
                    return (
                      <div
                        key={rf.rawText}
                        className={`inline-flex items-center rounded-[4px] border text-xs transition-opacity ${
                          isRawExcluded
                            ? 'border-dashed border-[#DED8C9] dark:border-[#33433F] opacity-55 bg-[#FFFFFF]/50 dark:bg-[#121C1B]/50'
                            : 'border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B]'
                        }`}
                      >
                        <span
                          className={`inline-flex items-baseline gap-1.5 px-2.5 py-1 ${
                            isRawExcluded ? 'line-through' : ''
                          }`}
                        >
                          <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                            {rf.rawText}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            ({rf.totalCount.toLocaleString('en-US')})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleRawFormExcluded(rf.rawText)}
                          aria-pressed={isRawExcluded}
                          aria-label={
                            isRawExcluded
                              ? `استعادة الرسم ${rf.rawText}`
                              : `إقصاء الرسم ${rf.rawText}`
                          }
                          title={isRawExcluded ? 'استعادة هذا الرسم' : 'إقصاء هذا الرسم'}
                          className={`pl-1.5 pr-1 py-1 border-r border-[#E8E2D6] dark:border-[#23302D] cursor-pointer ${
                            isRawExcluded
                              ? 'text-[#1A5C5C] dark:text-[#C5A16A]'
                              : 'text-[#7B8885] hover:text-rose-700 dark:text-[#8B9B96] dark:hover:text-rose-300'
                          }`}
                        >
                          {isRawExcluded ? (
                            <RotateCcw className="w-3 h-3" />
                          ) : (
                            <X className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* قائمة المواضع في السورة */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <h3 className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  المواضع في {surahName} ({groupedAyahs.length.toLocaleString('en-US')} آية)
                </h3>
                {totalPages > 1 && (
                  <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                    صفحة {safePage} من {totalPages}
                  </span>
                )}
              </div>

              {pagedAyahs.map(item => {
                const occIds = item.occurrences.map(o => o.id);
                const isItemExcluded =
                  item.occurrences.length > 0 &&
                  item.occurrences.every(
                    o =>
                      excludedOccs.has(o.id) ||
                      excludedForms.has(o.normalizedKey) ||
                      excludedRaws.has(o.rawText)
                  );

                return (
                  <article
                    key={item.ayahNumber}
                    className={`rounded-[8px] border p-4 space-y-2.5 transition-opacity ${
                      isItemExcluded
                        ? 'border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2]/55 dark:bg-[#172322]/50 opacity-65'
                        : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC] border-b border-[#E8E2D6] dark:border-[#23302D] pb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] font-mono tabular-nums">
                          الآية {item.ayahNumber.toLocaleString('en-US')}
                        </span>
                        {item.occurrences.length > 1 && (
                          <span className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                            ({item.occurrences.length} مواضع)
                          </span>
                        )}
                        {isItemExcluded && (
                          <span className="px-1.5 py-0.5 rounded-[4px] bg-[#E8E2D6]/70 dark:bg-[#23302D] text-[10px] font-semibold text-[#7B8885] dark:text-[#B7C1BC]">
                            مُقصى
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {onOpenInReader && (
                          <button
                            type="button"
                            onClick={() => onOpenInReader(surahNumber, item.ayahNumber)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C] text-[11px] font-semibold cursor-pointer"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>المصحف</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleOccurrencesExcluded(occIds)}
                          aria-pressed={isItemExcluded}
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
                      </div>
                    </div>

                    <p
                      className={`font-quran text-xl leading-[2.2] text-[#0F1419] dark:text-[#F4F0E7] select-text ${
                        isItemExcluded ? 'line-through decoration-[#7B8885]/50' : ''
                      }`}
                    >
                      <VerseWordBreakdownAyahText
                        ayahText={item.ayahText}
                        surahNumber={surahNumber}
                        ayahNumber={item.ayahNumber}
                        matchedOccs={item.occurrences}
                        excludedIds={excludedOccs}
                        excludedForms={excludedForms}
                        excludedRaws={excludedRaws}
                      />
                    </p>

                    {/* تحكم فردي بكل موضع داخل الآية إذا تكرر اللفظ فيها أكثر من مرة */}
                    {item.occurrences.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#E8E2D6]/60 dark:border-[#23302D]/60">
                        <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
                          تحكم فردي بمواضع الآية:
                        </span>
                        {item.occurrences.map((occ, idx) => {
                          const singleExcluded = excludedOccs.has(occ.id);
                          return (
                            <button
                              key={occ.id}
                              type="button"
                              onClick={() => toggleOccurrencesExcluded([occ.id])}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border text-[11px] cursor-pointer transition-colors ${
                                singleExcluded
                                  ? 'border-dashed border-[#DED8C9] dark:border-[#33433F] opacity-60 line-through text-[#7B8885]'
                                  : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7]'
                              }`}
                              title={singleExcluded ? 'استعادة هذا الموضع' : 'إقصاء هذا الموضع فقط'}
                            >
                              <span className="font-quran text-sm">{occ.rawText}</span>
                              <span className="font-mono text-[10px] opacity-70">#{idx + 1}</span>
                              {singleExcluded ? (
                                <RotateCcw className="w-2.5 h-2.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                              ) : (
                                <X className="w-2.5 h-2.5 text-[#7B8885]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          </>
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
