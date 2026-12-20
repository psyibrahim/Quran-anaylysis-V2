import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip as RechartsTooltip, 
  ResponsiveContainer, 
  Legend 
} from 'recharts';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { getWordTokenizationLabel } from '../utils/statisticalStandardsEngine';
import {
  WordComparisonReport,
  WordAyahMatch,
  WordOccurItem,
  ExcludedWordInstance,
  Occurrence,
} from '../types';
import {
  ComparisonVerseInspectionTarget,
  computeUnifiedWordComparison,
  getSharedSearchEngine,
  HighlightSpanInput,
  mapWhitespaceTokens,
  normalizeQueryWhitespacePreservingBoundaries,
  parseSearchQuery,
  POPULAR_WORD_COMPARISON_PRESETS,
  resolveComparisonTargetVerses,
  TextHighlightSegment,
} from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import {
  Search,
  Plus,
  Trash2,
  Copy,
  Check,
  BookOpen,
  Layers,
  Table as TableIcon,
  ArrowUpDown,
  BarChart3,
  ExternalLink,
  SplitSquareVertical,
  Filter,
  RotateCcw,
  EyeOff,
  ArrowRight,
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  TrendingUp,
  Sparkles
} from 'lucide-react';
import { Modal } from './overlay/Modal';
import { Popover } from './overlay/Popover';
import { LexicalHizbSimulator } from './LexicalHizbSimulator';
import { LexicalSurahSimulator } from './LexicalSurahSimulator';
import { ResearchLabShell, LabDrawer, ResearchLabNavItem } from './ui/ResearchLabShell';
import { ExportMenu } from './export/ExportMenu';
import {
  buildWordComparatorExportPayload,
  type ExportScopeOption,
} from '../export';
import { formatSurahName } from '../utils/arabic';

interface WordComparatorLabProps {
  onOpenInReader?: (surahNumber: number) => void;
  onSelectSurah?: (surahNumber: number) => void;
}

// ألوان تمييز الكلمات المحايدة لتظليل الآيات والشارات متسقة مع الميزانية 60-30-10
const WORD_COLOR_THEMES = [
  {
    key: 'teal',
    badge: 'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border-[#1A5C5C]/30',
    highlight: 'bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border-b-2 border-[#1A5C5C] font-bold px-1 rounded-[2px]',
    inlineHighlight: 'bg-[#1A5C5C]/24 dark:bg-[#2B7470]/38 text-inherit',
    dot: 'bg-[#1A5C5C] dark:bg-[#79A9A0]',
    border: 'border-[#1A5C5C]',
    hex: '#1A5C5C',
    darkHex: '#2B7470',
    text: 'text-[#1A5C5C] dark:text-[#79A9A0]'
  },
  {
    key: 'amber',
    badge: 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/40',
    highlight: 'bg-[#B8935F]/25 text-[#8C6B37] dark:text-[#C5A16A] border-b-2 border-[#B8935F] font-bold px-1 rounded-[2px]',
    inlineHighlight: 'bg-[#B8935F]/32 dark:bg-[#C5A16A]/32 text-inherit',
    dot: 'bg-[#B8935F] dark:bg-[#C5A16A]',
    border: 'border-[#B8935F]',
    hex: '#B8935F',
    darkHex: '#C5A16A',
    text: 'text-[#8C6B37] dark:text-[#C5A16A]'
  },
  {
    key: 'slate',
    badge: 'bg-[#3A4A47]/10 text-[#3A4A47] dark:text-[#A8BCB9] border-[#3A4A47]/30',
    highlight: 'bg-[#3A4A47]/20 text-[#0F1419] dark:text-white border-b-2 border-[#3A4A47] font-bold px-1 rounded-[2px]',
    inlineHighlight: 'bg-[#3A4A47]/22 dark:bg-[#6E8B85]/35 text-inherit',
    dot: 'bg-[#3A4A47] dark:bg-[#A8BCB9]',
    border: 'border-[#3A4A47]',
    hex: '#3A4A47',
    darkHex: '#465855',
    text: 'text-[#3A4A47] dark:text-[#A8BCB9]'
  },
  {
    key: 'terracotta',
    badge: 'bg-[#7A4A3A]/10 text-[#7A4A3A] dark:text-[#D19E8F] border-[#7A4A3A]/30',
    highlight: 'bg-[#7A4A3A]/20 text-[#7A4A3A] dark:text-[#D19E8F] border-b-2 border-[#7A4A3A] font-bold px-1 rounded-[2px]',
    inlineHighlight: 'bg-[#7A4A3A]/24 dark:bg-[#A06B5B]/36 text-inherit',
    dot: 'bg-[#7A4A3A] dark:bg-[#D19E8F]',
    border: 'border-[#7A4A3A]',
    hex: '#7A4A3A',
    darkHex: '#A06B5B',
    text: 'text-[#7A4A3A] dark:text-[#D19E8F]'
  },
  {
    key: 'forest',
    badge: 'bg-[#134747]/10 text-[#134747] dark:text-[#6CB09A] border-[#134747]/30',
    highlight: 'bg-[#134747]/20 text-[#134747] dark:text-[#6CB09A] border-b-2 border-[#134747] font-bold px-1 rounded-[2px]',
    inlineHighlight: 'bg-[#134747]/24 dark:bg-[#3A8474]/36 text-inherit',
    dot: 'bg-[#134747] dark:bg-[#6CB09A]',
    border: 'border-[#134747]',
    hex: '#134747',
    darkHex: '#255959',
    text: 'text-[#134747] dark:text-[#6CB09A]'
  }
];

type WordComparatorTab = 'overview' | 'dispersion' | 'affixes' | 'verses' | 'hizb-simulator';

export type TokenSlotEntry = {
  slotIndex: number;
  groupIndex: number;
  itemIndex: number;
  queryText: string;
  queryWord: string;
  item: WordOccurItem;
  instanceKey: string;
};

export interface WordComparatorActiveTokenData {
  slotIndex: number;
  itemIndex: number;
  queryText: string;
  queryWord: string;
  item: WordOccurItem;
  spans: HighlightSpanInput[];
  entries: TokenSlotEntry[];
  instanceKey: string;
}

export interface WordComparatorExcludedTokenData {
  slotIndex: number;
  itemIndex: number;
  queryText: string;
  queryWord: string;
  item: WordOccurItem;
  entries: TokenSlotEntry[];
  instanceKey: string;
}

export function buildWordComparatorInlineSpans({
  ayah,
  tokens,
  activeTokenMap,
  shownExcludedIndices,
  sessionOccurrences,
}: {
  ayah: Pick<WordAyahMatch, 'surahNumber' | 'verseNumber' | 'textUthmani'>;
  tokens: ReturnType<typeof mapWhitespaceTokens>;
  activeTokenMap: Readonly<Record<number, WordComparatorActiveTokenData>>;
  shownExcludedIndices: ReadonlySet<number>;
  sessionOccurrences?: readonly Occurrence[];
}): HighlightSpanInput[] {
  const result: HighlightSpanInput[] = [];
  const coveredKeys = new Set<string>();

  if (sessionOccurrences && sessionOccurrences.length > 0) {
    for (const occ of sessionOccurrences) {
      if (
        occ.surahNumber !== ayah.surahNumber ||
        occ.verseNumber !== ayah.verseNumber ||
        occ.isExcluded ||
        occ.rawMatchEnd <= occ.rawMatchStart
      ) {
        continue;
      }
      const overlapping = tokens.filter(
        t => t.startOffset < occ.rawMatchEnd && t.endOffset > occ.rawMatchStart
      );
      const hasShownExcluded = overlapping.some(t => shownExcludedIndices.has(t.index));
      coveredKeys.add(`${occ.groupIndex}:${occ.itemIndex}:${occ.occurrenceKey}`);

      if (!hasShownExcluded) {
        result.push({
          rawStart: occ.rawMatchStart,
          rawEnd: occ.rawMatchEnd,
          term: occ.queryText,
          termIndex: occ.groupIndex,
        });
      } else {
        for (const tok of overlapping) {
          if (shownExcludedIndices.has(tok.index)) continue;
          const cStart = Math.max(tok.startOffset, occ.rawMatchStart);
          const cEnd = Math.min(tok.endOffset, occ.rawMatchEnd);
          if (cEnd > cStart) {
            result.push({
              rawStart: cStart,
              rawEnd: cEnd,
              term: occ.queryText,
              termIndex: occ.groupIndex,
            });
          }
        }
      }
    }
  }

  // Fallback for activeTokenMap items when sessionOccurrences is unavailable
  const fallbackGrouped = new Map<
    string,
    { minStart: number; maxEnd: number; term: string; termIndex: number }
  >();
  for (const [idxStr, activeData] of Object.entries(activeTokenMap)) {
    const idx = Number(idxStr);
    if (shownExcludedIndices.has(idx)) continue;
    const tok = tokens[idx];
    if (!tok) continue;

    for (const ent of activeData.entries) {
      const occKey =
        ent.item.occurrenceId || `${ayah.surahNumber}:${ayah.verseNumber}:${idx}`;
      const covKey = `${ent.slotIndex}:${ent.itemIndex}:${occKey}`;
      if (coveredKeys.has(covKey)) continue;

      const rawSpans =
        ent.item.matchSpans && ent.item.matchSpans.length > 0
          ? ent.item.matchSpans
          : typeof ent.item.rawMatchStart === 'number' &&
            typeof ent.item.rawMatchEnd === 'number' &&
            ent.item.rawMatchEnd > ent.item.rawMatchStart
          ? [{ rawStart: ent.item.rawMatchStart, rawEnd: ent.item.rawMatchEnd }]
          : [{ rawStart: tok.startOffset, rawEnd: tok.endOffset }];

      for (const sp of rawSpans) {
        if (sp.rawEnd <= sp.rawStart) continue;
        const prev = fallbackGrouped.get(covKey);
        if (!prev) {
          fallbackGrouped.set(covKey, {
            minStart: sp.rawStart,
            maxEnd: sp.rawEnd,
            term: ent.queryText,
            termIndex: ent.slotIndex,
          });
        } else {
          prev.minStart = Math.min(prev.minStart, sp.rawStart);
          prev.maxEnd = Math.max(prev.maxEnd, sp.rawEnd);
        }
      }
    }
  }

  for (const g of fallbackGrouped.values()) {
    if (g.maxEnd > g.minStart) {
      result.push({
        rawStart: g.minStart,
        rawEnd: g.maxEnd,
        term: g.term,
        termIndex: g.termIndex,
      });
    }
  }

  return result;
}

export interface WordComparatorInlineAyahTextProps {
  ayah: Pick<WordAyahMatch, 'surahNumber' | 'verseNumber' | 'textUthmani'>;
  tokens: ReturnType<typeof mapWhitespaceTokens>;
  activeTokenMap: Readonly<Record<number, WordComparatorActiveTokenData>>;
  excludedTokenMap: Readonly<Record<number, WordComparatorExcludedTokenData>>;
  preferredSlot: number | null;
  sessionOccurrences?: readonly Occurrence[];
  onSelectActiveToken?: (
    triggerEl: HTMLElement,
    activeData: WordComparatorActiveTokenData,
    wordIndex: number
  ) => void;
  onSelectExcludedToken?: (
    triggerEl: HTMLElement,
    excludedData: WordComparatorExcludedTokenData,
    wordIndex: number
  ) => void;
}

export const WordComparatorInlineAyahText: React.FC<WordComparatorInlineAyahTextProps> = ({
  ayah,
  tokens,
  activeTokenMap,
  excludedTokenMap,
  preferredSlot,
  sessionOccurrences,
  onSelectActiveToken,
  onSelectExcludedToken,
}) => {
  const shownExcludedSet = useMemo<Set<number>>(() => {
    const set = new Set<number>();
    for (const idxStr of Object.keys(excludedTokenMap)) {
      const idx = Number(idxStr);
      const ex = excludedTokenMap[idx];
      const act = activeTokenMap[idx];
      if (ex && (preferredSlot === ex.slotIndex || !act)) {
        set.add(idx);
      }
    }
    return set;
  }, [excludedTokenMap, activeTokenMap, preferredSlot]);

  const fullActiveSpans = useMemo(
    () =>
      buildWordComparatorInlineSpans({
        ayah,
        tokens,
        activeTokenMap,
        shownExcludedIndices: shownExcludedSet,
        sessionOccurrences,
      }),
    [ayah, tokens, activeTokenMap, shownExcludedSet, sessionOccurrences]
  );

  const runs = useMemo(() => {
    const list: Array<
      | { kind: 'text'; start: number; end: number }
      | { kind: 'excluded'; tokIdx: number; start: number; end: number }
    > = [];
    const sortedExIndices = Array.from<number>(shownExcludedSet).sort((a, b) => a - b);
    let cursor = 0;

    for (const tokIdx of sortedExIndices) {
      const tok = tokens[tokIdx];
      if (!tok) continue;
      if (tok.startOffset > cursor) {
        list.push({ kind: 'text', start: cursor, end: tok.startOffset });
      }
      list.push({ kind: 'excluded', tokIdx, start: tok.startOffset, end: tok.endOffset });
      cursor = tok.endOffset;
    }

    if (cursor < ayah.textUthmani.length) {
      list.push({ kind: 'text', start: cursor, end: ayah.textUthmani.length });
    }
    return list;
  }, [ayah.textUthmani.length, shownExcludedSet, tokens]);

  const resolveActiveTokensForSegment = useCallback(
    (absStart: number, absEnd: number): WordComparatorActiveTokenData[] => {
      const matched: WordComparatorActiveTokenData[] = [];
      for (const tok of tokens) {
        if (tok.endOffset <= absStart || tok.startOffset >= absEnd) continue;
        if (shownExcludedSet.has(tok.index)) continue;
        const active = activeTokenMap[tok.index];
        if (active) matched.push(active);
      }
      return matched;
    },
    [tokens, shownExcludedSet, activeTokenMap]
  );

  return (
    <p className="font-mushaf text-xl leading-[2.4] text-[#0F1419] dark:text-[#F4F0E7]">
      {runs.map((run, rIdx) => {
        if (run.kind === 'excluded') {
          const excludedData = excludedTokenMap[run.tokIdx];
          const tok = tokens[run.tokIdx];
          if (!excludedData || !tok) return null;
          const isInstance = excludedData.item.exclusionType === 'instance';
          return (
            <span key={`ex-${run.tokIdx}`} className="relative inline-block">
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectExcludedToken?.(e.currentTarget as HTMLElement, excludedData, run.tokIdx);
                }}
                title={
                  isInstance
                    ? 'شاهد مقصى فردياً: انقر للاسترجاع'
                    : `صيغة مقصاة عامة (${excludedData.item.tokenClean}): انقر للاسترجاع`
                }
                className="line-through decoration-red-600/80 decoration-2 opacity-65 bg-red-500/10 text-red-700 dark:text-red-300 border border-dashed border-red-500/40 rounded-[3px] px-1 cursor-pointer select-none transition-all hover:opacity-100 hover:bg-red-500/20 active:scale-95 inline-flex items-center gap-1"
              >
                <span>{tok.text}</span>
              </span>
            </span>
          );
        }

        const sliceText = ayah.textUthmani.slice(run.start, run.end);
        const runSpans = fullActiveSpans
          .filter(sp => sp.rawStart < run.end && sp.rawEnd > run.start)
          .map(sp => ({
            rawStart: Math.max(0, sp.rawStart - run.start),
            rawEnd: Math.min(sliceText.length, sp.rawEnd - run.start),
            term: sp.term,
            termIndex: sp.termIndex,
          }))
          .filter(sp => sp.rawEnd > sp.rawStart);

        return (
          <HighlightedQuranText
            key={`run-${rIdx}-${run.start}`}
            text={sliceText}
            spans={runSpans}
            getMarkClassName={(seg: TextHighlightSegment) => {
              const sIdx =
                preferredSlot !== null && seg.termIndices?.includes(preferredSlot)
                  ? preferredSlot
                  : seg.termIndex ?? 0;
              const th = WORD_COLOR_THEMES[sIdx % WORD_COLOR_THEMES.length] || WORD_COLOR_THEMES[0];
              return th.inlineHighlight;
            }}
            getMarkTitle={(seg: TextHighlightSegment) => {
              const matching = resolveActiveTokensForSegment(
                run.start + seg.start,
                run.start + seg.end
              );
              if (matching.length === 0) return undefined;
              const mergedEntries: TokenSlotEntry[] = [];
              const seen = new Set<string>();
              for (const m of matching) {
                for (const ent of m.entries) {
                  const key = `${ent.slotIndex}:${ent.itemIndex}`;
                  if (!seen.has(key)) {
                    seen.add(key);
                    mergedEntries.push(ent);
                  }
                }
              }
              return `تطابق من: ${mergedEntries
                .map(e => `${e.queryText} (ك${e.slotIndex + 1})`)
                .join(' + ')} (انقر للخيارات)`;
            }}
            onMarkClick={
              onSelectActiveToken
                ? (e, seg) => {
                    e.stopPropagation();
                    const absStart = run.start + seg.start;
                    const absEnd = run.start + seg.end;
                    const matching = resolveActiveTokensForSegment(absStart, absEnd);
                    if (matching.length === 0) return;
                    const chosen =
                      (preferredSlot !== null
                        ? matching.find(m => m.slotIndex === preferredSlot)
                        : undefined) || matching[0];
                    onSelectActiveToken(
                      e.currentTarget as HTMLElement,
                      chosen,
                      chosen.item.wordIndex
                    );
                  }
                : undefined
            }
          />
        );
      })}
      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-mono font-bold border border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#8B9B96] mx-1 select-none">
        {ayah.verseNumber}
      </span>
    </p>
  );
};

export const WordComparatorLab: React.FC<WordComparatorLabProps> = ({
  onOpenInReader
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { activeMushaf, kufiDataset, madaniDataset } = useQuranCorpus();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();

  // الحصول على المتن القرآني المعتمد حالياً
  const activeDataset = activeMushaf === 'madani' ? madaniDataset : kufiDataset;
  const activeReading = activeMushaf === 'madani' ? 'warsh' : 'hafs';
  const corpus = activeDataset?.corpus || [];

  // التبويب النشط
  const [activeTab, setActiveTab] = useState<WordComparatorTab>('overview');

  // حالة الكلمات المدخلة في الحقول
  const [wordInputs, setWordInputs] = useState<string[]>(['دنيا', 'آخرة']);
  const [evaluatedWords, setEvaluatedWords] = useState<string[]>(['دنيا', 'آخرة']);
  const [focusedWordIndex, setFocusedWordIndex] = useState<number>(0);
  const [isComputing, setIsComputing] = useState<boolean>(false);
  const unifiedSearch = useUnifiedSearchState('orthographic');
  const {
    searchMode,
    setSearchMode,
    orthographicRules,
    mushafRasmRules,
    presets: orthoPresets,
    activePresetId,
    isCustomModified,
    isRasmCustomModified,
    isSettingsOpen,
    setIsSettingsOpen,
    isRasmSettingsOpen,
    setIsRasmSettingsOpen,
    updateRule,
    updateMushafRasmRule,
    applyPreset,
    savePreset,
    deletePreset,
    resetDefaultRules,
    resetDefaultMushafRasmRules,
  } = unifiedSearch;
  const [isPresetsDrawerOpen, setIsPresetsDrawerOpen] = useState<boolean>(false);

  // تصفية وعرض جدول السور
  const [surahTableFilter, setSurahTableFilter] = useState<'all_matched' | 'cooccur_only'>('all_matched');
  const [surahSearchQuery, setSurahSearchQuery] = useState('');
  const [surahSortBy, setSurahSortBy] = useState<'surah_num' | 'total_count'>('surah_num');
  const [simulatorTarget, setSimulatorTarget] = useState<'surahs-114' | 'ahzab-60'>('surahs-114');

  // حالة توسيع صفوف العناصر الفرعية داخل المجموعات متعددة العناصر
  const [expandedGroups, setExpandedGroups] = useState<Record<number, boolean>>({});

  // تصفية شواهد الآيات
  const [verseFilterWord, setVerseFilterWord] = useState<string>('all');
  const [variantFilter, setVariantFilter] = useState<{
    surfaceClean: string;
    slotIndex?: number;
    itemIndex?: number;
    queryText?: string;
  } | null>(null);
  const [excludedVariants, setExcludedVariants] = useState<string[]>([]);
  const [excludedInstances, setExcludedInstances] = useState<Record<string, ExcludedWordInstance>>({});
  const [isExclusionManagerOpen, setIsExclusionManagerOpen] = useState<boolean>(false);
  const [activeTokenPopover, setActiveTokenPopover] = useState<{
    instanceKey: string;
    ayahKey: string;
    wordIndex: number;
    tokenRaw: string;
    tokenClean: string;
    queryWord: string;
    queryText: string;
    slotIndex: number;
    itemIndex: number;
    surahNumber: number;
    surahName: string;
    verseNumber: number;
    isExcluded: boolean;
    exclusionType?: 'instance' | 'variant';
    openAbove?: boolean;
    triggerEl?: HTMLElement | null;
    entries?: TokenSlotEntry[];
    selectedEntryIdx?: number;
  } | null>(null);
  const [copiedAyahKey, setCopiedAyahKey] = useState<string | null>(null);
  const [directVersesTarget, setDirectVersesTarget] = useState<ComparisonVerseInspectionTarget | null>(null);
  const [directModalPage, setDirectModalPage] = useState<number>(1);
  const DIRECT_MODAL_PAGE_SIZE = 30;

  const isMountedRef = useRef<boolean>(false);
  const applyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const applyTokenRef = useRef<number>(0);
  const returnScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const returnScrollTokenRef = useRef<number>(0);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTokenRef = useRef<number>(0);
  const globalClickHandlerRef = useRef<(() => void) | null>(null);

  const clearApplyTimer = useCallback(() => {
    applyTokenRef.current += 1;
    if (applyTimerRef.current !== null) {
      clearTimeout(applyTimerRef.current);
      applyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      applyTokenRef.current += 1;
      returnScrollTokenRef.current += 1;
      copyTokenRef.current += 1;
      if (applyTimerRef.current !== null) {
        clearTimeout(applyTimerRef.current);
        applyTimerRef.current = null;
      }
      if (returnScrollTimerRef.current !== null) {
        clearTimeout(returnScrollTimerRef.current);
        returnScrollTimerRef.current = null;
      }
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
      if (globalClickHandlerRef.current) {
        window.removeEventListener('click', globalClickHandlerRef.current);
        globalClickHandlerRef.current = null;
      }
    };
  }, []);

  const handleOpenDirectVerses = useCallback((target: ComparisonVerseInspectionTarget) => {
    setDirectModalPage(1);
    setDirectVersesTarget(target);
  }, []);

  const hasActiveTokenPopover = Boolean(activeTokenPopover);

  // إغلاق النافذة المنبثقة للتوكن عند النقر في أي مكان آخر (يُسجَّل المستمع فقط عند فتح النافذة)
  useEffect(() => {
    if (!hasActiveTokenPopover) {
      if (globalClickHandlerRef.current) {
        window.removeEventListener('click', globalClickHandlerRef.current);
        globalClickHandlerRef.current = null;
      }
      return;
    }

    if (globalClickHandlerRef.current) {
      window.removeEventListener('click', globalClickHandlerRef.current);
    }

    const handleGlobalClick = () => {
      if (!isMountedRef.current) return;
      setActiveTokenPopover(null);
    };

    globalClickHandlerRef.current = handleGlobalClick;
    window.addEventListener('click', handleGlobalClick);

    return () => {
      window.removeEventListener('click', handleGlobalClick);
      if (globalClickHandlerRef.current === handleGlobalClick) {
        globalClickHandlerRef.current = null;
      }
    };
  }, [hasActiveTokenPopover]);

  // سياق موضع الانتقال لتوفير زر العودة السريعة
  const [returnContext, setReturnContext] = useState<{
    tab: 'overview' | 'dispersion' | 'affixes';
    anchorId?: string;
    label: string;
  } | null>(null);

  // التحقق من وجود تعديلات مدخلة لم يتم تطبيقها بعد
  const hasPendingChanges = useMemo(() => {
    if (wordInputs.length !== evaluatedWords.length) return true;
    return wordInputs.some(
      (w, idx) =>
        normalizeQueryWhitespacePreservingBoundaries(w) !==
        normalizeQueryWhitespacePreservingBoundaries(evaluatedWords[idx] || '')
    );
  }, [wordInputs, evaluatedWords]);

  // تطبيق الفحص حصراً عند الضغط الصريح على الزر أو الضغط على مفتاح Enter (مع منع التنفيذ الجزئي عند وجود فاصل غير صالح)
  const hasInvalidWordInput = useMemo(
    () =>
      wordInputs.some(
        w => w.trim().length > 0 && parseSearchQuery(w, { mode: searchMode }).kind === 'invalid'
      ),
    [wordInputs, searchMode]
  );

  const handleImmediateApply = useCallback(() => {
    clearApplyTimer();
    if (hasInvalidWordInput) {
      setIsComputing(false);
      return;
    }
    const snapshot = [...wordInputs];
    const token = applyTokenRef.current;
    setIsComputing(true);
    setVariantFilter(null);
    setVerseFilterWord('all');
    setExcludedVariants([]);
    setExcludedInstances({});
    setActiveTokenPopover(null);
    setDirectVersesTarget(null);
    applyTimerRef.current = setTimeout(() => {
      applyTimerRef.current = null;
      if (!isMountedRef.current || applyTokenRef.current !== token) return;
      setEvaluatedWords(snapshot);
      setIsComputing(false);
    }, 15);
  }, [wordInputs, hasInvalidWordInput, clearApplyTimer]);

  // تحديث كلمة
  const handleUpdateWord = (index: number, val: string) => {
    setWordInputs(prev => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };

  // إضافة حقل كلمة جديد
  const handleAddWord = () => {
    if (wordInputs.length < 5) {
      setWordInputs(prev => [...prev, '']);
    }
  };

  // حذف كلمة
  const handleRemoveWord = (index: number) => {
    if (wordInputs.length > 1) {
      clearApplyTimer();
      const next = wordInputs.filter((_, i) => i !== index);
      setWordInputs(next);
      const nextHasInvalid = next.some(
        w => w.trim().length > 0 && parseSearchQuery(w, { mode: searchMode }).kind === 'invalid'
      );
      if (!nextHasInvalid) {
        setEvaluatedWords(next);
      }
      setExcludedInstances({});
      setExcludedVariants([]);
      setVariantFilter(null);
      setVerseFilterWord('all');
      setActiveTokenPopover(null);
      setDirectVersesTarget(null);
      setIsComputing(false);
    }
  };

  // تطبيق قالب بحثي جاهز
  const handleApplyPreset = (presetWords: string[]) => {
    clearApplyTimer();
    setWordInputs([...presetWords]);
    setEvaluatedWords([...presetWords]);
    setVariantFilter(null);
    setVerseFilterWord('all');
    setExcludedVariants([]);
    setExcludedInstances({});
    setActiveTokenPopover(null);
    setDirectVersesTarget(null);
    setIsComputing(false);
  };

  const makeSlotVariantKey = (
    surfaceClean: string,
    slotIndex?: number,
    itemIndex?: number
  ) => {
    if (slotIndex !== undefined && itemIndex !== undefined) {
      return `group:${slotIndex}:item:${itemIndex}::${surfaceClean}`;
    }
    if (slotIndex !== undefined) {
      return `slot:${slotIndex}::${surfaceClean}`;
    }
    return surfaceClean;
  };

  // تبديل إقصاء صيغة معينة (مستقل لكل عنصر ومجموعة بحث)
  const handleToggleExcludeVariant = useCallback(
    (surfaceClean: string, slotIndex?: number, itemIndex?: number) => {
      const key = makeSlotVariantKey(surfaceClean, slotIndex, itemIndex);
      const legacySlotKey =
        slotIndex !== undefined ? `slot:${slotIndex}::${surfaceClean}` : undefined;
      setExcludedVariants(prev => {
        if (prev.includes(key)) {
          return prev.filter(v => v !== key);
        }
        if (legacySlotKey && prev.includes(legacySlotKey)) {
          return prev.filter(v => v !== legacySlotKey);
        }
        return [...prev, key];
      });
      setVariantFilter(current =>
        current &&
        current.surfaceClean === surfaceClean &&
        (slotIndex === undefined || current.slotIndex === undefined || current.slotIndex === slotIndex) &&
        (itemIndex === undefined || current.itemIndex === undefined || current.itemIndex === itemIndex)
          ? null
          : current
      );
    },
    []
  );

  // استعادة كافة الصيغ المقصاة
  const handleResetExcludedVariants = useCallback(() => {
    setExcludedVariants([]);
  }, []);

  // إقصاء شاهد فردي محدد في آية وموضع محدد (مستقل لكل عنصر ومجموعة)
  const handleExcludeSingleInstance = useCallback(
    (inst: ExcludedWordInstance, slotIndex: number, itemIndex = 0) => {
      const scopedKey = `group:${slotIndex}:item:${itemIndex}::${inst.instanceKey}`;
      setExcludedInstances(prev => ({
        ...prev,
        [scopedKey]: {
          ...inst,
          instanceKey: scopedKey,
          slotIndex,
          groupIndex: slotIndex,
          itemIndex,
        },
      }));
      setActiveTokenPopover(null);
    },
    []
  );

  // استرجاع شاهد فردي محدد
  const handleRestoreSingleInstance = useCallback((instanceKey: string) => {
    setExcludedInstances(prev => {
      const next = { ...prev };
      delete next[instanceKey];
      return next;
    });
    setActiveTokenPopover(null);
  }, []);

  // إقصاء لفظة سطحية من عموم الشواهد لعنصر/مجموعة محددة
  const handleExcludeSurfaceAcrossAll = useCallback(
    (surfaceClean: string, slotIndex?: number, itemIndex?: number) => {
      const key = makeSlotVariantKey(surfaceClean, slotIndex, itemIndex);
      setExcludedVariants(prev => (prev.includes(key) ? prev : [...prev, key]));
      setVariantFilter(current =>
        current &&
        current.surfaceClean === surfaceClean &&
        (slotIndex === undefined || current.slotIndex === undefined || current.slotIndex === slotIndex) &&
        (itemIndex === undefined || current.itemIndex === undefined || current.itemIndex === itemIndex)
          ? null
          : current
      );
      setActiveTokenPopover(null);
    },
    []
  );

  // استرجاع صيغة سطحية معجمية
  const handleRestoreSurfaceVariant = useCallback((variantKey: string) => {
    setExcludedVariants(prev => prev.filter(v => v !== variantKey));
    setActiveTokenPopover(null);
  }, []);

  // استرجاع كافة المستثنيات (فردية وعامة)
  const handleResetAllExclusions = useCallback(() => {
    setExcludedVariants([]);
    setExcludedInstances({});
    setActiveTokenPopover(null);
  }, []);

  // الانتقال إلى شواهد الآيات مع تفعيل سياق العودة الفورية
  const handleInspectVariantVerses = useCallback(
    (surfaceClean: string, slotIndex?: number, itemIndex?: number, queryText?: string) => {
      setReturnContext({
        tab: activeTab === 'verses' ? 'overview' : activeTab,
        anchorId: 'form-breakdown-card',
        label: 'التفصيل الرياضي لصيغ اللفظ',
      });
      setVariantFilter({ surfaceClean, slotIndex, itemIndex, queryText });
      setActiveTab('verses');
    },
    [activeTab]
  );

  // الانتقال من مصفوفة التزامن النصي
  const handleInspectSharedVerses = useCallback(() => {
    setReturnContext({
      tab: 'overview',
      anchorId: 'cooccurrence-matrix-card',
      label: 'مصفوفة التزامن النصي'
    });
    setVerseFilterWord('shared_only');
    setActiveTab('verses');
  }, []);

  // الرجوع السريع إلى حيث كان الباحث
  const handleReturnToPreviousContext = useCallback(() => {
    if (returnScrollTimerRef.current !== null) {
      clearTimeout(returnScrollTimerRef.current);
      returnScrollTimerRef.current = null;
    }
    const token = ++returnScrollTokenRef.current;

    if (returnContext) {
      const targetTab = returnContext.tab;
      const targetAnchor = returnContext.anchorId;
      setActiveTab(targetTab);
      setReturnContext(null);
      if (targetAnchor) {
        returnScrollTimerRef.current = setTimeout(() => {
          returnScrollTimerRef.current = null;
          if (!isMountedRef.current || returnScrollTokenRef.current !== token) return;
          const el = document.getElementById(targetAnchor);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 50);
      }
    } else {
      setActiveTab('overview');
      returnScrollTimerRef.current = setTimeout(() => {
        returnScrollTimerRef.current = null;
        if (!isMountedRef.current || returnScrollTokenRef.current !== token) return;
        const el = document.getElementById('form-breakdown-card');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 50);
    }
  }, [returnContext]);

  // مصفوفة مفاتيح الشواهد الفردية المستبعدة
  const excludedInstanceKeys = useMemo(() => Object.keys(excludedInstances), [excludedInstances]);

  // تشغيل المحرك الموحّد ثنائي الأنماط على المجموعات المعتمدة
  const report: WordComparisonReport = useMemo(() => {
    return computeUnifiedWordComparison(
      corpus,
      evaluatedWords,
      searchMode,
      orthographicRules,
      activeReading,
      'all',
      excludedVariants,
      excludedInstanceKeys,
      mushafRasmRules
    );
  }, [corpus, evaluatedWords, searchMode, orthographicRules, mushafRasmRules, activeReading, excludedVariants, excludedInstanceKeys]);

  const directVersesData = useMemo(() => {
    if (!directVersesTarget) return null;
    return resolveComparisonTargetVerses(report, directVersesTarget);
  }, [report, directVersesTarget]);

  // تعيين الثيم اللوني لكل مجموعة مقارنة
  const wordColorMap = useMemo(() => {
    const map: Record<string, typeof WORD_COLOR_THEMES[0]> = {};
    report.words.forEach((w, idx) => {
      const themeItem = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
      map[`slot:${idx}`] = themeItem;
      if (!map[w]) map[w] = themeItem;
    });
    return map;
  }, [report.words]);

  const isDuplicateWord = useCallback(
    (w: string) => report.words.filter(x => x === w).length > 1,
    [report.words]
  );

  const getSlotKeySuffix = useCallback(
    (slotIdx: number) => {
      const groupItems = report.session?.queryGroups?.[slotIdx]?.items;
      if (groupItems && groupItems.length > 0) {
        return groupItems.map(it => it.boundaryMode ?? 'none').join(',');
      }
      return report.singleStats[slotIdx]?.boundaryMode ?? 'none';
    },
    [report]
  );

  const formatSlotWordLabel = useCallback(
    (w: string, idx: number) => (isDuplicateWord(w) ? `${w} (ك${idx + 1})` : w),
    [isDuplicateWord]
  );

  const formatVariantKeyLabel = useCallback(
    (rawKey: string) => {
      const groupItemMatch = /^group:(\d+):item:(\d+)::(.*)$/.exec(rawKey);
      if (groupItemMatch) {
        const gIdx = Number(groupItemMatch[1]);
        const iIdx = Number(groupItemMatch[2]);
        const clean = groupItemMatch[3];
        const groupStat = report.singleStats[gIdx];
        const itemStat = groupStat?.items?.[iIdx];
        const hasMultipleItems = (groupStat?.items?.length || 0) > 1;
        if (itemStat && hasMultipleItems) {
          return `${clean} (${itemStat.query} · ك${gIdx + 1})`;
        }
        const w = report.words[gIdx];
        return w && isDuplicateWord(w) ? `${clean} (ك${gIdx + 1})` : clean;
      }
      const match = /^slot:(\d+)::(.*)$/.exec(rawKey);
      if (!match) return rawKey;
      const idx = Number(match[1]);
      const clean = match[2];
      const w = report.words[idx];
      return w && isDuplicateWord(w) ? `${clean} (ك${idx + 1})` : clean;
    },
    [report.words, report.singleStats, isDuplicateWord]
  );

  const surahSearchParsed = useMemo(
    () => parseSearchQuery(surahSearchQuery),
    [surahSearchQuery]
  );

  // فرز وتصفية جدول السور
  const filteredSurahRows = useMemo(() => {
    let rows = report.surahRows;

    if (surahTableFilter === 'cooccur_only' && report.words.length > 1) {
      rows = rows.filter(r => r.hasAllWords);
    }

    if (surahSearchQuery.trim()) {
      if (surahSearchParsed.kind === 'invalid') {
        return [];
      }
      const engine = getSharedSearchEngine();
      const numericTerms = surahSearchParsed.terms.filter(t => /^\d+$/.test(t));
      rows = rows.filter(r =>
        engine.isTextMatch(r.surahName, surahSearchQuery, { mode: 'orthographic', dotlessSearch: false }) ||
        numericTerms.some(numStr => r.surahNumber.toString() === numStr)
      );
    }

    const sorted = [...rows];
    if (surahSortBy === 'surah_num') {
      sorted.sort((a, b) => a.surahNumber - b.surahNumber);
    } else {
      sorted.sort((a, b) => b.totalMatchedWords - a.totalMatchedWords);
    }

    return sorted;
  }, [report.surahRows, surahTableFilter, surahSearchQuery, surahSearchParsed, surahSortBy, report.words.length]);

  // تصفية قائمة الآيات والشواهد
  const filteredAyahs = useMemo(() => {
    let list = report.matchingAyahs;
    if (verseFilterWord !== 'all') {
      if (verseFilterWord === 'shared_only') {
        list = list.filter(ay =>
          ay.matchedSlots
            ? ay.matchedSlots.filter(items => items.length > 0).length > 1
            : Object.keys(ay.matchedWords).length > 1
        );
      } else if (verseFilterWord.startsWith('slot:')) {
        const slotIdx = Number(verseFilterWord.slice(5));
        list = list.filter(ay => Boolean(ay.matchedSlots?.[slotIdx]?.length));
      } else if (verseFilterWord.startsWith('item:')) {
        const itemKey = verseFilterWord.slice(5);
        list = list.filter(ay => Boolean(ay.itemMatchesInAyah?.[itemKey]?.length));
      } else {
        list = list.filter(ay => Boolean(ay.matchedWords[verseFilterWord]));
      }
    }
    if (variantFilter) {
      list = list.filter(ay => {
        if (variantFilter.slotIndex !== undefined && ay.matchedSlots) {
          const items =
            variantFilter.itemIndex !== undefined && ay.itemMatchesInAyah
              ? ay.itemMatchesInAyah[`${variantFilter.slotIndex}:${variantFilter.itemIndex}`] || []
              : ay.matchedSlots[variantFilter.slotIndex] || [];
          return items.some(
            it => it.tokenClean === variantFilter.surfaceClean || it.tokenRaw.includes(variantFilter.surfaceClean)
          );
        }
        return Object.values(ay.matchedWords).some(items =>
          items.some(it => it.tokenClean === variantFilter.surfaceClean || it.tokenRaw.includes(variantFilter.surfaceClean))
        );
      });
    }
    return list;
  }, [report.matchingAyahs, verseFilterWord, variantFilter]);

  // نسخ الآية مع التوثيق
  const handleCopyAyah = useCallback((ayah: WordAyahMatch) => {
    const textToCopy = `﴿${ayah.textUthmani}﴾ [${ayah.surahName}: ${ayah.verseNumber}] (الجزء ${ayah.juz}، ص ${ayah.page})`;
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return;
    navigator.clipboard.writeText(textToCopy).then(() => {
      if (!isMountedRef.current) return;
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
      const token = ++copyTokenRef.current;
      const key = `${ayah.surahNumber}:${ayah.verseNumber}`;
      setCopiedAyahKey(key);
      copyResetTimerRef.current = setTimeout(() => {
        copyResetTimerRef.current = null;
        if (!isMountedRef.current || copyTokenRef.current !== token) return;
        setCopiedAyahKey(null);
      }, 2000);
    }).catch(() => {});
  }, []);

  // تجهيز خيارات التصدير الموحد (مع فصل الجداول والاستبعادات وعدم اقتطاع الشواهد)
  const hasComparisonViewFilters =
    verseFilterWord !== 'all' ||
    variantFilter !== null ||
    surahTableFilter !== 'all_matched' ||
    surahSearchQuery.trim().length > 0;

  const exportMushafMeta = useMemo(
    () => ({
      id: activeMushaf,
      name: activeDataset.meta.name || (activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: activeDataset.meta.riwayah,
    }),
    [activeMushaf, activeDataset.meta.name, activeDataset.meta.riwayah]
  );

  const exportStandardMeta = useMemo(
    () => ({
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const buildForScope = (scope: 'filtered' | 'all') =>
      buildWordComparatorExportPayload({
        report,
        filteredAyahs,
        filteredSurahRows,
        scope,
        mushaf: exportMushafMeta,
        statisticalStandard: exportStandardMeta,
        searchMode,
        orthographicRules,
        mushafRasmRules,
        excludedVariants,
        excludedInstances,
        activeTab,
        surahTableFilter,
        surahSearchQuery,
        surahSortBy,
        verseFilterWord,
        variantFilter,
      });

    const list: ExportScopeOption[] = [];
    if (hasComparisonViewFilters) {
      const hasFilteredExportData = filteredAyahs.length > 0 || filteredSurahRows.length > 0;
      const filteredExportCount =
        filteredAyahs.length > 0 ? filteredAyahs.length : filteredSurahRows.length;
      const filteredTotalCount =
        filteredAyahs.length > 0 ? report.matchingAyahs.length : report.surahRows.length;
      list.push({
        scope: 'filtered',
        label: 'النتائج المطابقة للفلاتر النشطة',
        count: filteredExportCount,
        totalAvailableCount: filteredTotalCount,
        disabled: !hasFilteredExportData,
        description: `الشواهد: ${filteredAyahs.length} آية · السور: ${filteredSurahRows.length} سورة (يشمل كامل الفروق والاستبعادات).`,
        buildPayload: () => buildForScope('filtered'),
      });
    }
    list.push({
      scope: 'all',
      label: 'كامل نتائج المقارنة (دون تصفية العرض)',
      count: report.matchingAyahs.length,
      totalAvailableCount: report.matchingAyahs.length,
      disabled: report.words.length === 0,
      description: 'يشمل المجموعات والفروق والتزامن والصيغ واللواحق والسور والشواهد وسجل الاستبعادات.',
      buildPayload: () => buildForScope('all'),
    });
    return list;
  }, [
    hasComparisonViewFilters,
    report,
    filteredAyahs,
    filteredSurahRows,
    exportMushafMeta,
    exportStandardMeta,
    searchMode,
    orthographicRules,
    mushafRasmRules,
    excludedVariants,
    excludedInstances,
    activeTab,
    surahTableFilter,
    surahSearchQuery,
    surahSortBy,
    verseFilterWord,
    variantFilter,
  ]);

  // تجهيز بيانات مخطط التشتت البياني (Dispersion Chart)
  const dispersionChartData = useMemo(() => {
    return report.dispersionSurahs.filter(s => s.totalMatched > 0).map(s => {
      const item: any = {
        name: s.surahName,
        number: s.surahNumber,
        isShared: s.isShared,
        totalMatched: s.totalMatched
      };
      report.words.forEach((w, idx) => {
        item[`slot_${idx}`] = s.slotCounts?.[idx] ?? s.wordCounts[w] ?? 0;
      });
      return item;
    });
  }, [report.dispersionSurahs, report.words]);

  // نافذة الإجراءات السريعة عند التفاعل مع اللفظة في الشاهد
  const renderTokenPopover = () => {
    if (!activeTokenPopover) return null;
    const pop = activeTokenPopover;
    const entries = pop.entries && pop.entries.length > 0 ? pop.entries : null;
    const selectedIdx =
      entries && typeof pop.selectedEntryIdx === 'number'
        ? Math.min(Math.max(0, pop.selectedEntryIdx), entries.length - 1)
        : 0;
    const activeEntry = entries ? entries[selectedIdx] : null;
    const currentSlotIndex = activeEntry ? activeEntry.slotIndex : pop.slotIndex;
    const currentItemIndex = activeEntry ? activeEntry.itemIndex : pop.itemIndex;
    const currentQueryWord = activeEntry ? activeEntry.queryWord : pop.queryWord;
    const currentQueryText = activeEntry ? activeEntry.queryText : pop.queryText;
    const currentTokenRaw = activeEntry ? activeEntry.item.tokenRaw : pop.tokenRaw;
    const currentTokenClean = activeEntry ? activeEntry.item.tokenClean : pop.tokenClean;
    const currentInstanceKey = activeEntry ? activeEntry.instanceKey : pop.instanceKey;
    const rawOccurrenceKey =
      activeEntry?.item.occurrenceId || `${pop.surahNumber}:${pop.verseNumber}:${pop.wordIndex}`;

    const colorTheme =
      WORD_COLOR_THEMES[currentSlotIndex % WORD_COLOR_THEMES.length] || WORD_COLOR_THEMES[0];

    const matchingExcludedVariantKey =
      excludedVariants.find(
        k =>
          k === `group:${currentSlotIndex}:item:${currentItemIndex}::${currentTokenClean}` ||
          k === `group:${currentSlotIndex}::${currentTokenClean}` ||
          k === `slot:${currentSlotIndex}::${currentTokenClean}` ||
          k === currentTokenClean
      ) || makeSlotVariantKey(currentTokenClean, currentSlotIndex, currentItemIndex);

    return (
      <Popover
        isOpen={!!activeTokenPopover}
        onClose={() => setActiveTokenPopover(null)}
        triggerRef={pop.triggerEl || null}
        width={350}
        placement="bottom"
        className="p-3 text-right"
        ariaLabel="التحكم باللفظ القرآني"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                التحكم باللفظ القرآني
              </span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-[3px] border font-bold ${colorTheme.badge}`}>
                ك{currentSlotIndex + 1}: {currentQueryText}
              </span>
            </div>
            {currentQueryWord !== currentQueryText && (
              <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
                المجموعة: {formatSlotWordLabel(currentQueryWord, currentSlotIndex)}
              </div>
            )}
            <div className="text-[11px] font-mono text-[#7B8885]">
              {formatSurahName(pop.surahName)} [{pop.verseNumber}] · موضع #{pop.wordIndex + 1}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTokenPopover(null)}
            className="p-1 rounded-[4px] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            title="إغلاق"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Multi-query / multi-item overlap source switcher */}
        {entries && entries.length > 1 && (
          <div
            className="mt-2 p-2 rounded-[5px] bg-[#F7F4EA] dark:bg-[#0E201E] border border-[#DED8C9] dark:border-[#235251] space-y-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[10px] font-bold text-[#7B8885] dark:text-[#8B9B96]">
              طابق هذا الموضع ({entries.length}) استعلامات — اختر العنصر المصدر:
            </div>
            <div className="flex flex-wrap gap-1">
              {entries.map((ent, eIdx) => {
                const entTheme =
                  WORD_COLOR_THEMES[ent.slotIndex % WORD_COLOR_THEMES.length] || WORD_COLOR_THEMES[0];
                const isSelected = eIdx === selectedIdx;
                return (
                  <button
                    key={`${ent.slotIndex}-${ent.itemIndex}-${ent.queryText}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTokenPopover(prev =>
                        prev ? { ...prev, selectedEntryIdx: eIdx } : null
                      );
                    }}
                    className={`text-[10px] px-2 py-0.5 rounded-[3px] border font-bold cursor-pointer transition-all ${
                      entTheme.badge
                    } ${isSelected ? 'ring-1 ring-[#1A5C5C] shadow-2xs' : 'opacity-70 hover:opacity-100'}`}
                  >
                    {ent.queryText} (ك{ent.slotIndex + 1})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Word Info Banner */}
        <div className="my-2.5 p-2 rounded-[5px] bg-[#EFECE2]/70 dark:bg-[#1A2624] text-xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#7B8885] text-[11px] shrink-0">الرسم العثماني:</span>
            <span className="font-mushaf text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] text-left">«{currentTokenRaw}»</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#7B8885] text-[11px] shrink-0">الصيغة المعجمية:</span>
            <span className="font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] text-left">«{currentTokenClean}»</span>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-1.5 pt-1">
          {!pop.isExcluded ? (
            <>
              {/* Option A: Exclude this specific instance */}
              <button
                type="button"
                onClick={() => {
                  handleExcludeSingleInstance(
                    {
                      instanceKey: rawOccurrenceKey,
                      surahNumber: pop.surahNumber,
                      surahName: pop.surahName,
                      verseNumber: pop.verseNumber,
                      wordIndex: pop.wordIndex,
                      tokenRaw: currentTokenRaw,
                      tokenClean: currentTokenClean,
                      queryWord: currentQueryText,
                      slotIndex: currentSlotIndex,
                      groupIndex: currentSlotIndex,
                      itemIndex: currentItemIndex,
                    },
                    currentSlotIndex,
                    currentItemIndex
                  );
                }}
                className="w-full flex items-start gap-2 p-2 rounded-[5px] bg-red-500/10 hover:bg-red-500/20 text-red-700 dark:text-red-300 transition-colors cursor-pointer text-right group border border-red-500/20"
              >
                <EyeOff className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <div className="space-y-0.5">
                  <div className="text-xs font-bold">
                    إقصاء هذا الشاهد فقط من هذه الآية
                  </div>
                  <div className="text-[10px] text-red-600/80 dark:text-red-400/80 leading-tight">
                    يُخصم هذا الموضع تحديداً للعنصر «{currentQueryText}» دون المساس ببقية العناصر أو المجموعات
                  </div>
                </div>
              </button>

              {/* Option B: Exclude this surface word across all verses */}
              <button
                type="button"
                onClick={() => handleExcludeSurfaceAcrossAll(currentTokenClean, currentSlotIndex, currentItemIndex)}
                className="w-full flex items-start gap-2 p-2 rounded-[5px] bg-amber-500/10 hover:bg-amber-500/20 text-[#8C6B37] dark:text-[#C5A16A] transition-colors cursor-pointer text-right group border border-amber-500/20"
              >
                <Layers className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="space-y-0.5">
                  <div className="text-xs font-bold">
                    إقصاء لفظة «{currentTokenClean}» من جميع الشواهد
                  </div>
                  <div className="text-[10px] text-[#8C6B37]/80 dark:text-[#C5A16A]/80 leading-tight">
                    يُستبعد هذا اللفظ ضمن عنصر «{currentQueryText}» (ك{currentSlotIndex + 1}) في عموم المصحف
                  </div>
                </div>
              </button>
            </>
          ) : (
            <div className="space-y-2">
              <div className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5 p-1.5 rounded-[4px] bg-amber-500/10">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {pop.exclusionType === 'instance'
                    ? 'هذا الشاهد الفردي مستبعد حالياً'
                    : `صيغة «${currentTokenClean}» مستبعدة عاماً`}
                </span>
              </div>

              {pop.exclusionType === 'instance' ? (
                <button
                  type="button"
                  onClick={() => handleRestoreSingleInstance(currentInstanceKey)}
                  className="w-full flex items-center justify-center gap-1.5 p-2 rounded-[5px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>استرجاع هذا الشاهد وإعادته للحساب</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleRestoreSurfaceVariant(matchingExcludedVariantKey)}
                  className="w-full flex items-center justify-center gap-1.5 p-2 rounded-[5px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>استرجاع صيغة «{currentTokenClean}» لكافة الشواهد</span>
                </button>
              )}
            </div>
          )}
        </div>
      </Popover>
    );
  };

  // دالة تظليل الجزء المطابق داخل نص الآية بدقة UTF-16 عبر نطاقات المحرك الموحد مع حفظ هوية المجموعة والعنصر
  const renderHighlightedAyah = (ayah: WordAyahMatch) => {
    const tokens = mapWhitespaceTokens(ayah.textUthmani);
    const preferredSlot = verseFilterWord.startsWith('slot:')
      ? Number(verseFilterWord.slice(5))
      : verseFilterWord.startsWith('item:')
      ? Number(verseFilterWord.split(':')[1])
      : null;
    const preferredItem = verseFilterWord.startsWith('item:')
      ? Number(verseFilterWord.split(':')[2])
      : null;

    const makeInstanceKey = (it: WordOccurItem, slotIdx: number) =>
      `group:${slotIdx}:item:${it.itemIndex ?? 0}::${it.occurrenceId || `${ayah.surahNumber}:${ayah.verseNumber}:${it.wordIndex}`}`;

    const resolveQueryText = (it: WordOccurItem, slotIdx: number, fallbackGroupLabel: string) =>
      it.queryText || report.singleStats[slotIdx]?.items?.[it.itemIndex ?? 0]?.query || fallbackGroupLabel;

    // خريطة التوكنات النشطة: wordIndex -> WordComparatorActiveTokenData
    const activeTokenMap: Record<number, WordComparatorActiveTokenData> = {};

    const collectItemSpans = (it: WordOccurItem, slotIdx: number, queryText: string): HighlightSpanInput[] => {
      if (it.matchSpans && it.matchSpans.length > 0) {
        return it.matchSpans.map(sp => ({
          rawStart: sp.rawStart,
          rawEnd: sp.rawEnd,
          term: sp.queryText || queryText,
          termIndex: slotIdx,
        }));
      }
      if (typeof it.rawMatchStart === 'number' && typeof it.rawMatchEnd === 'number') {
        return [{
          rawStart: it.rawMatchStart,
          rawEnd: it.rawMatchEnd,
          term: queryText,
          termIndex: slotIdx,
        }];
      }
      return [];
    };

    const addActiveEntry = (it: WordOccurItem, slotIdx: number, queryWord: string) => {
      const itemIdx = it.itemIndex ?? 0;
      const qText = resolveQueryText(it, slotIdx, queryWord);
      const itemSpans = collectItemSpans(it, slotIdx, qText);
      const instanceKey = makeInstanceKey(it, slotIdx);
      const entry: TokenSlotEntry = {
        slotIndex: slotIdx,
        groupIndex: slotIdx,
        itemIndex: itemIdx,
        queryText: qText,
        queryWord,
        item: it,
        instanceKey,
      };
      const existing = activeTokenMap[it.wordIndex];
      if (!existing) {
        activeTokenMap[it.wordIndex] = {
          slotIndex: slotIdx,
          itemIndex: itemIdx,
          queryText: qText,
          queryWord,
          item: it,
          spans: [...itemSpans],
          entries: [entry],
          instanceKey,
        };
      } else {
        if (!existing.entries.some(e => e.slotIndex === slotIdx && e.itemIndex === itemIdx)) {
          existing.entries.push(entry);
        }
        if (preferredSlot === slotIdx && (preferredItem === null || preferredItem === itemIdx)) {
          existing.slotIndex = slotIdx;
          existing.itemIndex = itemIdx;
          existing.queryText = qText;
          existing.queryWord = queryWord;
          existing.item = it;
          existing.instanceKey = instanceKey;
        }
        existing.spans.push(...itemSpans);
      }
    };

    if (ayah.matchedSlots) {
      ayah.matchedSlots.forEach((items, slotIdx) => {
        const queryWord = report.words[slotIdx] || '';
        items.forEach(it => addActiveEntry(it, slotIdx, queryWord));
      });
    } else {
      Object.entries(ayah.matchedWords).forEach(([queryWord, items]) => {
        const slotIndex = Math.max(0, report.words.indexOf(queryWord));
        items.forEach(it => addActiveEntry(it, slotIndex, queryWord));
      });
    }

    // خريطة التوكنات المستبعدة في هذه الآية
    const excludedTokenMap: Record<number, WordComparatorExcludedTokenData> = {};
    const addExcludedEntry = (it: WordOccurItem, slotIdx: number, queryWord: string) => {
      const itemIdx = it.itemIndex ?? 0;
      const qText = resolveQueryText(it, slotIdx, queryWord);
      const instanceKey = makeInstanceKey(it, slotIdx);
      const entry: TokenSlotEntry = {
        slotIndex: slotIdx,
        groupIndex: slotIdx,
        itemIndex: itemIdx,
        queryText: qText,
        queryWord,
        item: it,
        instanceKey,
      };
      const existing = excludedTokenMap[it.wordIndex];
      if (!existing) {
        excludedTokenMap[it.wordIndex] = {
          slotIndex: slotIdx,
          itemIndex: itemIdx,
          queryText: qText,
          queryWord,
          item: it,
          entries: [entry],
          instanceKey,
        };
      } else {
        if (!existing.entries.some(e => e.slotIndex === slotIdx && e.itemIndex === itemIdx)) {
          existing.entries.push(entry);
        }
        if (preferredSlot === slotIdx && (preferredItem === null || preferredItem === itemIdx)) {
          existing.slotIndex = slotIdx;
          existing.itemIndex = itemIdx;
          existing.queryText = qText;
          existing.queryWord = queryWord;
          existing.item = it;
          existing.instanceKey = instanceKey;
        }
      }
    };

    if (ayah.excludedSlots) {
      ayah.excludedSlots.forEach((items, slotIdx) => {
        const queryWord = report.words[slotIdx] || '';
        items.forEach(it => addExcludedEntry(it, slotIdx, queryWord));
      });
    } else if (ayah.excludedWords) {
      Object.entries(ayah.excludedWords).forEach(([queryWord, items]) => {
        const slotIndex = Math.max(0, report.words.indexOf(queryWord));
        items.forEach(it => addExcludedEntry(it, slotIndex, queryWord));
      });
    }

    return (
      <div className="relative">
        <WordComparatorInlineAyahText
          ayah={ayah}
          tokens={tokens}
          activeTokenMap={activeTokenMap}
          excludedTokenMap={excludedTokenMap}
          preferredSlot={preferredSlot}
          sessionOccurrences={report.session?.occurrences}
          onSelectActiveToken={(triggerEl, activeData, wordIndex) => {
            const isPopoverOpen = activeTokenPopover?.instanceKey === activeData.instanceKey;
            const initialSelected = Math.max(
              0,
              activeData.entries.findIndex(
                ent => ent.slotIndex === activeData.slotIndex && ent.itemIndex === activeData.itemIndex
              )
            );
            setActiveTokenPopover(
              isPopoverOpen
                ? null
                : {
                    instanceKey: activeData.instanceKey,
                    ayahKey: `${ayah.surahNumber}:${ayah.verseNumber}`,
                    wordIndex,
                    tokenRaw: activeData.item.tokenRaw,
                    tokenClean: activeData.item.tokenClean,
                    queryWord: activeData.queryWord,
                    queryText: activeData.queryText,
                    slotIndex: activeData.slotIndex,
                    itemIndex: activeData.itemIndex,
                    surahNumber: ayah.surahNumber,
                    surahName: ayah.surahName,
                    verseNumber: ayah.verseNumber,
                    isExcluded: false,
                    triggerEl,
                    entries: activeData.entries,
                    selectedEntryIdx: initialSelected,
                  }
            );
          }}
          onSelectExcludedToken={(triggerEl, excludedData, wordIndex) => {
            const isPopoverOpen = activeTokenPopover?.instanceKey === excludedData.instanceKey;
            setActiveTokenPopover(
              isPopoverOpen
                ? null
                : {
                    instanceKey: excludedData.instanceKey,
                    ayahKey: `${ayah.surahNumber}:${ayah.verseNumber}`,
                    wordIndex,
                    tokenRaw: excludedData.item.tokenRaw,
                    tokenClean: excludedData.item.tokenClean,
                    queryWord: excludedData.queryWord,
                    queryText: excludedData.queryText,
                    slotIndex: excludedData.slotIndex,
                    itemIndex: excludedData.itemIndex,
                    surahNumber: ayah.surahNumber,
                    surahName: ayah.surahName,
                    verseNumber: ayah.verseNumber,
                    isExcluded: true,
                    exclusionType: excludedData.item.exclusionType,
                    triggerEl,
                    entries: excludedData.entries,
                    selectedEntryIdx: 0,
                  }
            );
          }}
        />
      </div>
    );
  };

  const wordComparatorNavItems: ResearchLabNavItem[] = [
    {
      id: 'overview',
      label: 'المؤشرات ومصفوفة التزامن',
      icon: <TableIcon className="w-3.5 h-3.5" />,
    },
    {
      id: 'dispersion',
      label: 'مخطط التشتت ومسافة التقارب',
      icon: <BarChart3 className="w-3.5 h-3.5" />,
    },
    {
      id: 'hizb-simulator',
      label: 'محاكي التردد المعجمي (114 سورة)',
      icon: <TrendingUp className="w-3.5 h-3.5" />,
    },
    {
      id: 'affixes',
      label: 'تشريح السوابق واللواحق',
      icon: <SplitSquareVertical className="w-3.5 h-3.5" />,
    },
    {
      id: 'verses',
      label: 'جدول السور والشواهد',
      icon: <BookOpen className="w-3.5 h-3.5" />,
      count: report.matchingAyahs.length,
    },
  ];

  const topNoticeNode =
    !isBaselineActive || activeProfile.wordRules.tokenizationStrategy !== 'whitespace' ? (
      <div className="p-3 rounded-[6px] border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold">
            تنبيه منهجي: محرك مقارنة الكلمات والمحاكيات يعتمد التقطيع الإملائي الرسمي بالفراغات
          </div>
          <div className="text-[11px] leading-relaxed opacity-90">
            المعيار الإحصائي المعتمد حالياً هو ({activeProfile.name} — {getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy)}). يعمل مختبر مقارنة الكلمات ومحاكي السور ومحاكي الأحزاب والأرباع وفق محرك البحث القرآني الموحّد على التوكنات الإملائية المفصولة بالفراغات في رسم المصحف، ولا يطبّق فصل الواو المتصلة أو فصل اللواصق الصرفي أو إعادة تصنيف الحروف الفردية.
          </div>
        </div>
      </div>
    ) : undefined;

  const wordInputsSubBar = (
    <div
      className={`p-3.5 sm:p-4 rounded-[8px] border space-y-2.5 ${
        isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-bold text-[#53605E] dark:text-[#A8BCB9]">
          الألفاظ أو العبارات المطلوب مقارنتها (يدعم الكلمة المفردة، العبارة المتتابعة، أو الفصل بـ /):
        </label>

        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <button
            type="button"
            onClick={() => setIsPresetsDrawerOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] border bg-[#EFECE2] dark:bg-[#122B2A] border-[#DED8C9] dark:border-[#235251] text-[#53605E] dark:text-[#A8BCB9] hover:bg-[#1A5C5C] hover:text-white dark:hover:bg-[#2B7470] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span>نماذج متداولة</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 flex-wrap">
        {/* Input Pills + Add Button */}
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          {wordInputs.map((val, idx) => {
            const colorTheme = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
            const parsedInput = parseSearchQuery(val, { mode: searchMode });
            const isInvalidInput = val.trim().length > 0 && parsedInput.kind === 'invalid';
            const isExpandedQuery = val.includes('/') || val.trim().includes(' ') || wordInputs.length === 1;
            return (
              <div key={idx} className="flex items-center gap-1.5 max-w-full">
                <div
                  className={`flex items-center rounded-[6px] border bg-[#F7F4EA] dark:bg-[#101817] overflow-hidden focus-within:ring-1 max-w-full ${
                    isInvalidInput
                      ? 'border-amber-500 ring-1 ring-amber-500/40 focus-within:ring-amber-500'
                      : `${colorTheme.border} focus-within:ring-[#1A5C5C]`
                  }`}
                >
                  <span className="px-2 py-1.5 text-xs font-mono font-bold text-[#7B8885] dark:text-[#8B9B96] border-l border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#122B2A] shrink-0">
                    ك{idx + 1}
                  </span>
                  <input
                    type="text"
                    value={val}
                    onFocus={() => setFocusedWordIndex(idx)}
                    onChange={(e) => handleUpdateWord(idx, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleImmediateApply();
                      }
                    }}
                    placeholder={
                      idx === 0
                        ? 'مثال: الله / بسم الله الرحمن الرحيم / الرحمن'
                        : `الكلمة أو العبارة ${idx + 1} (أو / للفصل)...`
                    }
                    className={`px-3 py-1.5 text-xs font-bold font-sans-arabic bg-transparent outline-none text-[#0F1419] dark:text-[#F4F0E7] min-w-0 ${
                      isExpandedQuery ? 'w-64 sm:w-[26rem] max-w-full' : 'w-32 sm:w-44'
                    }`}
                  />
                </div>
                {wordInputs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveWord(idx)}
                    title="حذف هذه الكلمة من المقارنة"
                    className="p-1.5 rounded-[4px] text-[#7B8885] hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          {wordInputs.length < 5 && (
            <button
              type="button"
              onClick={handleAddWord}
              className="flex items-center gap-1 px-3 py-1.5 rounded-[6px] border border-dashed border-[#1A5C5C]/50 text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] hover:bg-[#1A5C5C]/10 transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة كلمة (ك{wordInputs.length + 1})</span>
            </button>
          )}
        </div>

        {/* Actions: Apply & Status */}
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleImmediateApply}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] text-xs font-bold transition-all cursor-pointer shadow-2xs whitespace-nowrap ${
              hasPendingChanges
                ? 'bg-[#1A5C5C] text-white ring-2 ring-[#B8935F] animate-pulse dark:bg-[#2B7470]'
                : 'bg-[#1A5C5C] text-white hover:bg-[#154848] dark:bg-[#2B7470] dark:hover:bg-[#235F5B]'
            }`}
            title="تطبيق الفحص ومقارنة الكلمات الآن (Enter)"
          >
            <Search className="w-3.5 h-3.5" />
            <span>تحديث الفحص</span>
            {hasPendingChanges && (
              <span className="text-[10px] bg-[#B8935F] text-[#0F1419] px-1.5 py-0.2 rounded font-mono font-bold">
                Enter
              </span>
            )}
          </button>

          {hasPendingChanges && (
            <span className="text-[11px] font-sans-arabic font-medium text-[#8C6B37] dark:text-[#C5A16A]">
              تعديلات بانتظار الفحص — اضغط على الزر أو (Enter) لبدء الاستقصاء
            </span>
          )}

          {isComputing && (
            <span className="text-[11px] font-mono text-[#1A5C5C] dark:text-[#79A9A0] font-bold animate-pulse">
              جارٍ الحصر الحتمي بالذاكرة...
            </span>
          )}
        </div>
      </div>

      {/* Parsed QueryGroups & Sub-Items Preview Strip (preserving group boundaries for '/') */}
      {(() => {
        const parsedGroups: Array<{
          groupIdx: number;
          items: Array<{ term: string; isPhrase: boolean }>;
        }> = [];
        let hasSlashOrPhrase = false;
        wordInputs.forEach((rawInput, rawIdx) => {
          const p = parseSearchQuery(rawInput, { mode: searchMode });
          if (p.kind === 'empty' || p.kind === 'invalid') return;
          if (p.hasSlashSeparator || p.kind === 'phrase') hasSlashOrPhrase = true;
          parsedGroups.push({
            groupIdx: rawIdx,
            items: p.terms.map(term => ({
              term,
              isPhrase: term.includes(' '),
            })),
          });
        });
        if (!hasSlashOrPhrase || parsedGroups.length === 0) return null;
        return (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
            <span className="font-bold text-[#7B8885] dark:text-[#8B9B96]">
              مجموعات المقارنة ({parsedGroups.length}):
            </span>
            {parsedGroups.map((grp, gPos) => {
              const themeCol =
                WORD_COLOR_THEMES[gPos % WORD_COLOR_THEMES.length] || WORD_COLOR_THEMES[0];
              return (
                <div
                  key={`${grp.groupIdx}-${grp.items.map(i => i.term).join('|')}`}
                  className={`inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-[5px] border ${themeCol.badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${themeCol.dot}`}></span>
                  <span className="font-mono font-bold text-[10px] opacity-80">ك{gPos + 1}:</span>
                  {grp.items.map((item, iPos) => (
                    <React.Fragment key={`${iPos}-${item.term}`}>
                      {iPos > 0 && <span className="opacity-50 font-mono">/</span>}
                      <span className="font-bold">{item.term}</span>
                      <span className="text-[9px] opacity-75 font-mono">
                        ({item.isPhrase ? 'عبارة' : 'كلمة'})
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              );
            })}
          </div>
        );
      })()}

      {(() => {
        const invalidInputs = wordInputs
          .map(w => ({ raw: w, parsed: parseSearchQuery(w, { mode: searchMode }) }))
          .filter(item => item.raw.trim().length > 0 && item.parsed.kind === 'invalid');
        if (invalidInputs.length === 0) return null;
        return (
          <div className="mt-1 px-3 py-2 rounded-[6px] border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs font-sans-arabic flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{invalidInputs[0].parsed.error}</span>
          </div>
        );
      })()}
      <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
        <SearchModeControl
          mode={searchMode}
          onModeChange={(nextMode) => {
            setSearchMode(nextMode);
            setVariantFilter(null);
          }}
          rules={orthographicRules}
          presets={orthoPresets}
          activePresetId={activePresetId}
          isCustomModified={isCustomModified}
          isSettingsOpen={isSettingsOpen}
          onToggleSettings={() => setIsSettingsOpen(prev => !prev)}
          onUpdateRule={updateRule}
          onApplyPreset={applyPreset}
          onSavePreset={savePreset}
          onDeletePreset={deletePreset}
          onResetDefaults={resetDefaultRules}
          mushafRasmRules={mushafRasmRules}
          isRasmCustomModified={isRasmCustomModified}
          isRasmSettingsOpen={isRasmSettingsOpen}
          onToggleRasmSettings={() => setIsRasmSettingsOpen(prev => !prev)}
          onUpdateMushafRasmRule={updateMushafRasmRule}
          onResetMushafRasmDefaults={resetDefaultMushafRasmRules}
          onInsertRasmChar={(ch) => {
            const targetIdx = Math.min(focusedWordIndex, Math.max(0, wordInputs.length - 1));
            handleUpdateWord(targetIdx, (wordInputs[targetIdx] || '') + ch);
          }}
          compact={true}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-4 pb-32">
      <ResearchLabShell
        title="مقارنة الكلمات · أداة الاستقصاء المعجمي والرياضي"
        subtitle="منصة حسابية حتمية خالية من الأحكام التقديرية: تُدخل الألفاظ فتستخرج التكرار الدقيق، ومصفوفة التزامن النصي، ومسافات التقارب بين الكلمات، وتشريح السوابق واللواحق، ومخطط التشتت عبر السور الـ 114."
        metaItems={[
          `${activeDataset.meta.canonicalName} (${activeDataset.meta.totalVerses} آية)`,
          searchMode === 'mushaf_rasm' ? 'رسم المصحف' : 'البحث الإملائي',
          '114 سورة',
          `${report.words.length} ${report.words.length === 1 ? 'مجموعة مقارنة' : 'مجموعات مقارنة'}`,
        ]}
        headerRowClassName="flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full"
        headerTitleWrapperClassName="flex-1 min-w-0 space-y-1.5"
        headerTitleClassName="text-lg font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] whitespace-normal"
        navItems={wordComparatorNavItems}
        activeNavId={activeTab}
        onSelectNav={(id) => setActiveTab(id as WordComparatorTab)}
        sidebarTitle="محاور الاستقصاء"
        drawerActions={[
          {
            id: 'presets',
            label: 'النماذج المتداولة',
            icon: <Sparkles className="w-3.5 h-3.5" />,
            isActive: isPresetsDrawerOpen,
            onClick: () => setIsPresetsDrawerOpen(true),
            title: 'اختيار نماذج بحثية مقارنة جاهزة',
          },
        ]}
        headerControls={
          <ExportMenu
            scopes={exportScopes}
            defaultScope={hasComparisonViewFilters && (filteredAyahs.length > 0 || filteredSurahRows.length > 0) ? 'filtered' : 'all'}
            buttonLabel="تصدير النتائج"
            fileName={`word_comparison_${activeMushaf}`}
            disabled={report.words.length === 0}
            variant="secondary"
            size="sm"
          />
        }
        topNotice={topNoticeNode}
        subBar={wordInputsSubBar}
      >
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* Global Comparative Metrics Table */}
          <div className={`p-4 sm:p-5 rounded-[8px] border space-y-3 ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
              <div className="flex items-center gap-2">
                <TableIcon className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <h2 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  جدول الإحصاءات الإجمالية المقارنة للألفاظ
                </h2>
              </div>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                {report.words.length} {report.words.length === 1 ? 'مجموعة مقارنة' : 'مجموعات مقارنة'}
                {report.session && report.session.statistics.summary.totalItems > report.words.length
                  ? ` · ${report.session.statistics.summary.totalItems} عنصراً`
                  : ''}
              </span>
            </div>

            {report.words.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#7B8885] dark:text-[#8B9B96]">
                يرجى إدخال كلمة أو مجموعة مقارنة واحدة على الأقل لعرض بياناتها الإحصائية.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-right text-xs font-sans-arabic border-collapse">
                  <thead>
                    <tr className="border-b border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#8B9B96]">
                      <th className="py-2 px-3 font-bold">المجموعة / العنصر</th>
                      <th className="py-2 px-3 font-bold text-center font-mono">المواضع الفريدة</th>
                      <th className="py-2 px-3 font-bold text-center font-mono">عدد السور</th>
                      <th className="py-2 px-3 font-bold text-center font-mono">عدد الآيات</th>
                      <th className="py-2 px-3 font-bold text-center font-mono">الورود المكي</th>
                      <th className="py-2 px-3 font-bold text-center font-mono">الورود المدني</th>
                      <th className="py-2 px-3 font-bold font-mono">أول موضع</th>
                      <th className="py-2 px-3 font-bold font-mono">آخر موضع</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                    {report.singleStats.map((st, idx) => {
                      const colorTheme = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
                      const subItems = st.items || [];
                      const hasSubItems = subItems.length > 1;
                      const isExpanded = expandedGroups[idx] !== false;
                      const uniquePos = st.uniquePositionsCount ?? st.totalOccurrences;
                      const totalMatches = st.totalMatches ?? st.totalOccurrences;
                      const overlapCount = st.overlappingPositionsCount ?? Math.max(0, totalMatches - uniquePos);
                      const groupMeccan = st.uniqueMeccanPositionsCount ?? st.meccanCount;
                      const groupMedinan = st.uniqueMedinanPositionsCount ?? st.medinanCount;

                      return (
                        <React.Fragment key={`${idx}-${st.query}-${getSlotKeySuffix(idx)}`}>
                          <tr className="hover:bg-[#F7F4EA] dark:hover:bg-[#0E201E] transition-colors">
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                {hasSubItems && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedGroups(prev => ({
                                        ...prev,
                                        [idx]: !(prev[idx] !== false),
                                      }))
                                    }
                                    className="p-0.5 rounded-[3px] bg-[#EFECE2] dark:bg-[#122B2A] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#1A5C5C] cursor-pointer"
                                    title={isExpanded ? 'طي عناصر المجموعة' : 'عرض عناصر المجموعة'}
                                  >
                                    {isExpanded ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                                <span className={`w-2 h-2 rounded-full shrink-0 ${colorTheme.dot}`}></span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenDirectVerses({
                                      kind: 'group',
                                      groupIndex: idx,
                                      queryText: st.query,
                                      title: st.query,
                                    })
                                  }
                                  title="عرض آيات هذه المجموعة مباشرة في نافذة منبثقة"
                                  className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer text-right transition-colors"
                                >
                                  {st.query}
                                </button>
                                <span className="text-[10px] font-mono text-[#7B8885]">
                                  (ك{idx + 1}
                                  {hasSubItems
                                    ? ` · مجموعة ${subItems.length} عناصر`
                                    : st.query.includes(' ')
                                    ? ' · عبارة'
                                    : ''}
                                  )
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center font-mono font-bold text-sm tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenDirectVerses({
                                    kind: 'group',
                                    groupIndex: idx,
                                    queryText: st.query,
                                    title: st.query,
                                  })
                                }
                                title="عرض آيات هذه المجموعة مباشرة في نافذة منبثقة"
                                className="hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer"
                              >
                                {uniquePos.toLocaleString('en-US')}
                              </button>
                              {overlapCount > 0 && (
                                <span className="block text-[10px] font-sans-arabic text-[#1A5C5C] dark:text-[#79A9A0] font-normal">
                                  من {totalMatches.toLocaleString('en-US')} تطابق ({overlapCount} متداخل)
                                </span>
                              )}
                              {st.variants?.some(v => v.isExcluded) && (
                                <span className="block text-[10px] font-sans-arabic text-amber-600 dark:text-amber-400 font-normal">
                                  (مُستبعد منها صيغ)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9]">
                              {st.surahCount.toLocaleString('en-US')}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9]">
                              {st.ayahCount.toLocaleString('en-US')}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9]">
                              {groupMeccan.toLocaleString('en-US')}
                              {uniquePos > 0 && (
                                <span className="text-[10px] text-[#7B8885] mr-1">
                                  ({((groupMeccan / uniquePos) * 100).toFixed(1)}%)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9]">
                              {groupMedinan.toLocaleString('en-US')}
                              {uniquePos > 0 && (
                                <span className="text-[10px] text-[#7B8885] mr-1">
                                  ({((groupMedinan / uniquePos) * 100).toFixed(1)}%)
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px] text-[#53605E] dark:text-[#A8BCB9]">
                              {st.firstOccurrence ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenInReader?.(st.firstOccurrence!.surah)}
                                  className="hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] underline underline-offset-2 cursor-pointer"
                                >
                                  {st.firstOccurrence.surahName}: {st.firstOccurrence.ayah}
                                </button>
                              ) : '—'}
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px] text-[#53605E] dark:text-[#A8BCB9]">
                              {st.lastOccurrence ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenInReader?.(st.lastOccurrence!.surah)}
                                  className="hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] underline underline-offset-2 cursor-pointer"
                                >
                                  {st.lastOccurrence.surahName}: {st.lastOccurrence.ayah}
                                </button>
                              ) : '—'}
                            </td>
                          </tr>

                          {/* Indented Item Breakdown Sub-Rows when a group has multiple '/' items */}
                          {hasSubItems && isExpanded && subItems.map(item => (
                            <tr
                              key={item.itemId}
                              className="bg-[#EFECE2]/45 dark:bg-[#0D1918]/75 text-[11px]"
                            >
                              <td className="py-2 pr-8 pl-3">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[#7B8885] font-mono">↳</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleOpenDirectVerses({
                                        kind: 'item',
                                        groupIndex: idx,
                                        itemIndex: item.itemIndex,
                                        queryText: item.query,
                                        title: item.query,
                                      })
                                    }
                                    title="عرض آيات هذا العنصر مباشرة في نافذة منبثقة"
                                    className="font-bold text-[#0F1419] dark:text-[#E5E0D5] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer text-right transition-colors"
                                  >
                                    {item.query}
                                  </button>
                                  <span className="text-[10px] font-mono text-[#7B8885]">
                                    ({item.kind === 'phrase' ? 'عبارة' : 'كلمة'})
                                  </span>
                                </div>
                              </td>
                              <td className="py-2 px-3 text-center font-mono tabular-nums font-bold text-[#53605E] dark:text-[#A8BCB9]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenDirectVerses({
                                      kind: 'item',
                                      groupIndex: idx,
                                      itemIndex: item.itemIndex,
                                      queryText: item.query,
                                      title: item.query,
                                    })
                                  }
                                  title="عرض آيات هذا العنصر مباشرة في نافذة منبثقة"
                                  className="hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer"
                                >
                                  {item.uniquePositionsCount.toLocaleString('en-US')}
                                </button>
                                {item.totalMatches > item.uniquePositionsCount && (
                                  <span className="block text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] font-normal">
                                    من {item.totalMatches.toLocaleString('en-US')} تطابق
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-center font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                {item.surahCount.toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-3 text-center font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                {item.ayahCount.toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-3 text-center font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                {item.meccanCount.toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-3 text-center font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                {item.medinanCount.toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-3 font-mono text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
                                {item.firstOccurrence
                                  ? `${item.firstOccurrence.surahName}: ${item.firstOccurrence.ayah}`
                                  : '—'}
                              </td>
                              <td className="py-2 px-3 font-mono text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
                                {item.lastOccurrence
                                  ? `${item.lastOccurrence.surahName}: ${item.lastOccurrence.ayah}`
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Form Variant Breakdown Card (التفصيل الرياضي التفاعلي لصيغ الألفاظ والزوائد مع ميزة الإقصاء) */}
          {report.singleStats.some(s => s.variants && s.variants.length > 0) && (
            <div 
              id="form-breakdown-card"
              className={`p-4 sm:p-5 rounded-[8px] border space-y-4 ${
                isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-2.5">
                <div className="flex items-center gap-2">
                  <SplitSquareVertical className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                  <h2 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    التفصيل الرياضي التفاعلي لصيغ اللفظ والزوائد (Form Breakdown)
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {excludedVariants.length > 0 && (
                    <button
                      type="button"
                      onClick={handleResetExcludedVariants}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-red-600/15 hover:bg-red-600/25 text-red-700 dark:text-red-300 text-[11px] font-bold transition-colors cursor-pointer border border-red-500/20"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>استعادة ({excludedVariants.length}) صيغ مقصاة</span>
                    </button>
                  )}
                  {variantFilter && (
                    <button
                      type="button"
                      onClick={() => setVariantFilter(null)}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] text-[11px] font-bold hover:bg-[#B8935F]/30 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>إلغاء التصفية («{variantFilter.surfaceClean}»)</span>
                    </button>
                  )}
                  <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                    انقر على أي صيغة لعرض آياتها مباشرة، أو اضغط زر الإقصاء لاستبعادها من النتائج
                  </span>
                </div>
              </div>

              {/* Excluded Variants Banner if any are active */}
              {excludedVariants.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[6px] bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/30 text-xs">
                  <div className="flex items-center gap-2 text-[#8C6B37] dark:text-[#C5A16A]">
                    <EyeOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      تم إقصاء <strong className="font-mono font-bold text-amber-700 dark:text-amber-300">{excludedVariants.length}</strong> صيغة من الحساب الرياضي وشواهد الآيات:
                      <span className="font-bold mr-1"> «{excludedVariants.map(formatVariantKeyLabel).join('»، «')}»</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetExcludedVariants}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#1A5C5C] hover:bg-[#134444] text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>استعادة كافة الصيغ المقصاة</span>
                  </button>
                </div>
              )}

              <div className="space-y-4">
                {report.singleStats.map((st, idx) => {
                  const colorTheme = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
                  const hasMultipleItems = (st.items?.length || 0) > 1;
                  const variants = st.variants || [];
                  const activeVariants = variants.filter(v => !v.isExcluded);
                  const excludedCountForThisWord = variants.filter(v => v.isExcluded).length;
                  if (variants.length === 0) return null;

                  return (
                    <div
                      key={`${idx}-${st.query}-${getSlotKeySuffix(idx)}`}
                      className={`p-3.5 rounded-[6px] border ${
                        isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
                      } space-y-3`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DED8C9]/60 dark:border-[#33433F]/60 pb-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${colorTheme.dot}`}></span>
                          <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                            {formatSlotWordLabel(st.query, idx)}
                          </span>
                          <span className="text-xs font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                            المواضع الفريدة: {st.totalOccurrences.toLocaleString('en-US')}
                            {(st.totalMatches ?? st.totalOccurrences) > st.totalOccurrences
                              ? ` (من ${st.totalMatches!.toLocaleString('en-US')} تطابق)`
                              : ''}
                          </span>
                          <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                            ({activeVariants.length} صيغة نشطة
                            {excludedCountForThisWord > 0 ? ` · ${excludedCountForThisWord} مقصاة` : ''})
                          </span>
                        </div>
                      </div>

                      {/* Cumulative Proportion Bar */}
                      <div className="space-y-1">
                        <div className="w-full h-3 rounded-[3px] overflow-hidden flex bg-[#DED8C9]/40 dark:bg-[#122B2A]">
                          {activeVariants.map((v, vIdx) => {
                            const isFiltered =
                              variantFilter?.surfaceClean === v.surfaceClean &&
                              (variantFilter.slotIndex === undefined || variantFilter.slotIndex === idx) &&
                              (variantFilter.itemIndex === undefined || variantFilter.itemIndex === v.itemIndex);
                            const barOpacities = ['opacity-100', 'opacity-85', 'opacity-70', 'opacity-60', 'opacity-50'];
                            const opacityClass = barOpacities[vIdx % barOpacities.length];
                            return (
                              <div
                                key={`${v.itemIndex ?? 0}::${v.surfaceClean}`}
                                style={{ width: `${Math.min(100, Math.max(0, v.percentage))}%` }}
                                className={`h-full ${colorTheme.dot} ${opacityClass} transition-all cursor-pointer hover:brightness-110 ${
                                  isFiltered ? 'ring-2 ring-[#B8935F] z-10' : ''
                                }`}
                                title={`${v.surfaceClean}${hasMultipleItems && v.queryText ? ` [${v.queryText}]` : ''}: ${v.count} (${v.percentage}%) - انقر لعرض الآيات مباشرة`}
                                onClick={() =>
                                  handleOpenDirectVerses({
                                    kind: 'variant',
                                    groupIndex: idx,
                                    itemIndex: v.itemIndex,
                                    surfaceClean: v.surfaceClean,
                                    queryText: v.queryText,
                                    title: v.surfaceClean,
                                  })
                                }
                              />
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                          {activeVariants.length > 0 ? (
                            <>
                              <span>أعلى الصيغ النشطة: {activeVariants[0]?.surfaceClean} ({activeVariants[0]?.percentage}%)</span>
                              <span>أدنى الصيغ النشطة: {activeVariants[activeVariants.length - 1]?.surfaceClean} ({activeVariants[activeVariants.length - 1]?.percentage}%)</span>
                            </>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">كافة الصيغ تم إقصاؤها</span>
                          )}
                        </div>
                      </div>

                      {/* Interactive Variant Chips with Exclusion Controls */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {variants.map((v) => {
                          const isFiltered =
                            variantFilter?.surfaceClean === v.surfaceClean &&
                            (variantFilter.slotIndex === undefined || variantFilter.slotIndex === idx) &&
                            (variantFilter.itemIndex === undefined || variantFilter.itemIndex === v.itemIndex);
                          const isExcluded = Boolean(v.isExcluded);

                          return (
                            <div
                              key={`${v.itemIndex ?? 0}::${v.surfaceClean}`}
                              className={`group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-xs font-sans-arabic border transition-all ${
                                isExcluded
                                  ? 'opacity-60 bg-red-500/5 dark:bg-red-950/20 border-dashed border-red-300 dark:border-red-900/60'
                                  : isFiltered
                                  ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] shadow-xs dark:bg-[#2B7470]'
                                  : 'bg-[#EFECE2] dark:bg-[#122B2A] text-[#0F1419] dark:text-[#F4F0E7] border-[#DED8C9] dark:border-[#235251] hover:border-[#1A5C5C]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (isExcluded) return;
                                  handleOpenDirectVerses({
                                    kind: 'variant',
                                    groupIndex: idx,
                                    itemIndex: v.itemIndex,
                                    surfaceClean: v.surfaceClean,
                                    queryText: v.queryText,
                                    title: v.surfaceClean,
                                  });
                                }}
                                disabled={isExcluded}
                                className={`flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
                                  isExcluded ? 'line-through text-[#7B8885] dark:text-[#8B9B96]' : ''
                                }`}
                                title={isExcluded ? `صيغة مقصاة: ${v.surfaceClean}` : `انقر لعرض آيات (${v.surfaceClean}) مباشرة`}
                              >
                                <span className="font-bold font-heading">{v.surfaceClean}</span>
                                {hasMultipleItems && v.queryText && (
                                  <span className={`text-[9px] px-1 rounded-[2px] font-mono ${
                                    isFiltered ? 'bg-white/15 text-white/90' : 'bg-black/5 dark:bg-white/5 text-[#7B8885] dark:text-[#8B9B96]'
                                  }`}>
                                    {v.queryText}
                                  </span>
                                )}
                                <span className={`text-[11px] font-mono px-1 rounded-[2px] ${
                                  isFiltered ? 'bg-white/20 text-white font-bold' : 'text-[#7B8885] dark:text-[#8B9B96]'
                                }`}>
                                  {v.count}
                                </span>
                                {!isExcluded && (
                                  <span className={`text-[10px] font-mono ${
                                    isFiltered ? 'text-white/80' : 'text-[#7B8885]/80'
                                  }`}>
                                    {v.percentage}%
                                  </span>
                                )}
                              </button>

                              {/* Toggle Exclude Button */}
                              {isExcluded ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleExcludeVariant(v.surfaceClean, idx, v.itemIndex);
                                  }}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[3px] bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold cursor-pointer transition-colors"
                                  title={`إلغاء إقصاء صيغة (${v.surfaceClean}) وإعادتها للحساب`}
                                >
                                  <RotateCcw className="w-2.5 h-2.5" />
                                  <span>استرجاع</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleExcludeVariant(v.surfaceClean, idx, v.itemIndex);
                                  }}
                                  className={`p-0.5 rounded-[2px] opacity-70 group-hover:opacity-100 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400 transition-colors cursor-pointer ${
                                    isFiltered ? 'text-white/80 hover:text-white' : 'text-[#7B8885]'
                                  }`}
                                  title={`إقصاء صيغة (${v.surfaceClean}) من النتائج والآيات`}
                                  aria-label={`إقصاء صيغة ${v.surfaceClean}`}
                                >
                                  <EyeOff className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Co-occurrence Matrix & Proximity */}
          {report.cooccurrences.length > 0 && (
            <div
              id="cooccurrence-matrix-card"
              className={`p-4 sm:p-5 rounded-[8px] border space-y-3 ${
                isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
              }`}
            >
              <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#B8935F]" />
                  <h2 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    مصفوفة التزامن النصي ومسافات التقارب (Co-occurrence & Proximity)
                  </h2>
                </div>
                <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                  قياس التقاطع ومسافة الكلمات الفاصلة في نفس الآية
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.cooccurrences.map((pair, idx) => {
                  const sA = pair.slotA ?? 0;
                  const sB = pair.slotB ?? 1;
                  const colorA = WORD_COLOR_THEMES[sA % WORD_COLOR_THEMES.length];
                  const colorB = WORD_COLOR_THEMES[sB % WORD_COLOR_THEMES.length];
                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-[6px] border ${
                        isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
                      } space-y-3`}
                    >
                      <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
                        <div className="flex items-center gap-2 text-xs font-bold">
                          <span className={`px-2 py-0.5 rounded-[4px] border ${colorA.badge}`}>
                            {formatSlotWordLabel(pair.wordA, sA)}
                          </span>
                          <span className="text-[#7B8885]">×</span>
                          <span className={`px-2 py-0.5 rounded-[4px] border ${colorB.badge}`}>
                            {formatSlotWordLabel(pair.wordB, sB)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={handleInspectSharedVerses}
                          className="text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] hover:underline cursor-pointer"
                        >
                          عرض الشواهد المشتركة ({pair.sharedAyahCount})
                        </button>
                      </div>

                      {/* 4 KPIs for this pair */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                        <div className="p-2 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A]">
                          <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] block">
                            في نفس الآية
                          </span>
                          <strong className="text-sm font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                            {pair.sharedAyahCount}
                          </strong>
                        </div>

                        <div className="p-2 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A]">
                          <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] block">
                            في نفس السورة
                          </span>
                          <strong className="text-sm font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                            {pair.sharedSurahCount}
                          </strong>
                        </div>

                        <div className="p-2 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A]">
                          <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] block" title="مرات الورود متجاورين مباشرة بدون أي كلمة فاصلة بينهما">
                            تجاور مباشر (0 كلمة)
                          </span>
                          <strong className="text-sm font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                            {pair.adjacentCount}
                          </strong>
                        </div>

                        <div className="p-2 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A]">
                          <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] block" title="متوسط عدد الكلمات الفاصلة بين اللفظين">
                            متوسط المسافة
                          </span>
                          <strong className="text-sm font-mono tabular-nums text-[#B8935F]">
                            {pair.avgDistance !== null ? `${pair.avgDistance} كلمة` : '—'}
                          </strong>
                        </div>
                      </div>

                      {/* Jaccard Index Bar */}
                      <div className="pt-1 flex items-center justify-between text-xs font-mono text-[#7B8885] dark:text-[#8B9B96]">
                        <span>معامل جاكارد للتداخل الحسابي:</span>
                        <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{pair.jaccardSimilarity}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Tab 2: Dispersion & Proximity Map */}
      {activeTab === 'dispersion' && (
        <div className="space-y-4">
          <div className={`p-4 sm:p-5 rounded-[8px] border space-y-3 ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                  <BarChart3 className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                  <span>مخطط التشتت القرآني وكثافة الظهور عبر السور</span>
                </h3>
                <p className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-mono mt-0.5">
                  توزيع مواقع ورود الألفاظ عبر السور من الفاتحة (1) إلى الناس (114) وبيان مواضع التقاطع
                </p>
              </div>

              {/* Legend */}
              <div className="flex items-center gap-3 text-xs font-mono">
                {report.words.map((w, idx) => {
                  const themeCol = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
                  return (
                    <div key={`${idx}-${w}`} className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-[2px]" style={{ backgroundColor: isLight ? themeCol.hex : themeCol.darkHex }}></span>
                      <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">{formatSlotWordLabel(w, idx)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {dispersionChartData.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#7B8885]">
                لا توجد سور مطابقة لعرض مخطط التشتت.
              </div>
            ) : (
              <div className="w-full h-[360px] select-none" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dispersionChartData}
                    margin={{ top: 20, right: 10, left: -10, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={isLight ? 0.25 : 0.08} stroke={isLight ? '#DED8C9' : '#33433F'} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: isLight ? '#0F1419' : '#D1D5DB', fontSize: 11, fontFamily: 'Amiri, serif' }}
                      dy={5}
                      interval={0}
                      angle={-35}
                      textAnchor="end"
                    />
                    <YAxis
                      tick={{ fill: isLight ? '#53605E' : '#9CA3AF', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                    />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: isLight ? '#FAF8F2' : '#121C1B',
                        borderColor: isLight ? '#DED8C9' : '#33433F',
                        borderRadius: '6px',
                        fontSize: 'var(--font-small-base)',
                        direction: 'rtl'
                      }}
                    />
                    {report.words.map((w, idx) => {
                      const themeCol = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
                      return (
                        <Bar
                          key={`${idx}-${w}`}
                          dataKey={`slot_${idx}`}
                          name={formatSlotWordLabel(w, idx)}
                          fill={isLight ? themeCol.hex : themeCol.darkHex}
                          radius={[2, 2, 0, 0]}
                        />
                      );
                    })}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. Tab 3: Affixes Breakdown */}
      {activeTab === 'affixes' && (
        <div className="space-y-4">
          <div className={`p-4 sm:p-5 rounded-[8px] border space-y-4 ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
              <div className="flex items-center gap-2">
                <SplitSquareVertical className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <h3 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  تشريح السوابق واللواحق الصرفية للألفاظ المقارنة
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                تفكيك بنية الحروف والضمائر المتصلة قبل وبعد الجذع
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {report.affixStats.map((af, idx) => {
                const colorTheme = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
                const p = af.prefixes;
                const s = af.suffixes;
                const total = af.totalTokens || 1;

                return (
                  <div
                    key={`${idx}-${af.query}`}
                    className={`p-4 rounded-[6px] border ${
                      isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
                    } space-y-3`}
                  >
                    {/* Word Title */}
                    <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#33433F] pb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${colorTheme.dot}`}></span>
                        <h4 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          اللفظ: «{formatSlotWordLabel(af.query, idx)}»
                        </h4>
                      </div>
                      <span className="text-xs font-mono font-bold text-[#1A5C5C] dark:text-[#79A9A0] tabular-nums">
                        {af.phraseMatchesCount && af.phraseMatchesCount > 0
                          ? af.totalTokens > 0
                            ? `${af.totalTokens} كلمة · ${af.phraseMatchesCount} عبارة`
                            : `${af.phraseMatchesCount} عبارة مطابقة`
                          : `${af.totalTokens} توكن مطابق`}
                      </span>
                    </div>

                    {/* Prefixes Section */}
                    <div>
                      <span className="text-[11px] font-bold text-[#7B8885] dark:text-[#8B9B96] block mb-1.5">
                        أولاً: حصر السوابق المتصلة (Prefixes):
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs font-mono">
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">مجردة تماماً:</span>
                          <strong className="tabular-nums">{p.bare}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">مع (الـ):</span>
                          <strong className="tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">{p.al}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">واو العطف (وـ):</span>
                          <strong className="tabular-nums">{p.wa}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">حرف الفاء (فـ):</span>
                          <strong className="tabular-nums">{p.fa}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">حرف الباء (بـ):</span>
                          <strong className="tabular-nums">{p.bi}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">حرف اللام (لـ):</span>
                          <strong className="tabular-nums">{p.li}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">حرف الكاف (كـ):</span>
                          <strong className="tabular-nums">{p.ka}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">حرف السين (سـ):</span>
                          <strong className="tabular-nums">{p.sa}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">سوابق مركبة:</span>
                          <strong className="tabular-nums text-[#B8935F]">{p.compound}</strong>
                        </div>
                      </div>
                    </div>

                    {/* Suffixes Section */}
                    <div className="pt-2 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
                      <span className="text-[11px] font-bold text-[#7B8885] dark:text-[#8B9B96] block mb-1.5">
                        ثانياً: حصر اللواحق والضمائر (Suffixes):
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs font-mono">
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">بدون لاحقة:</span>
                          <strong className="tabular-nums">{s.bare}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">ضمير غائب (ها/هم):</span>
                          <strong className="tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">{s.pronounHa}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">ضمير مخاطب (ك/كم):</span>
                          <strong className="tabular-nums">{s.pronounKa}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">ضمير متكلم (ي/نا):</span>
                          <strong className="tabular-nums">{s.pronounYa}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">جمع النون/الياء:</span>
                          <strong className="tabular-nums">{s.pluralNun}</strong>
                        </div>
                        <div className="p-1.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] flex items-center justify-between">
                          <span className="text-[#53605E] dark:text-[#A8BCB9]">تنوين (ً / ٌ / ٍ):</span>
                          <strong className="tabular-nums text-[#B8935F]">{s.tanween}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 7. Tab 4: Surah Table & Ayah Citations */}
      {activeTab === 'verses' && (
        <div className="space-y-4">
          {/* Surah-by-Surah Distribution Table */}
          <div className={`p-4 sm:p-5 rounded-[8px] border space-y-3 ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
              <div className="flex items-center gap-2">
                <TableIcon className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <h3 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  جدول التوزيع التفصيلي عبر السور
                </h3>
                <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                  ({filteredSurahRows.length} سورة وردت فيها الألفاظ)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Filter mode */}
                {report.words.length > 1 && (
                  <div className="inline-flex p-0.5 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-xs">
                    <button
                      type="button"
                      onClick={() => setSurahTableFilter('all_matched')}
                      className={`px-2 py-1 rounded-[3px] transition-colors cursor-pointer ${
                        surahTableFilter === 'all_matched'
                          ? 'bg-[#1A5C5C] text-white font-bold dark:bg-[#2B7470]'
                          : 'text-[#53605E] dark:text-[#A8BCB9]'
                      }`}
                    >
                      أي من الكلمات
                    </button>
                    <button
                      type="button"
                      onClick={() => setSurahTableFilter('cooccur_only')}
                      className={`px-2 py-1 rounded-[3px] transition-colors cursor-pointer ${
                        surahTableFilter === 'cooccur_only'
                          ? 'bg-[#1A5C5C] text-white font-bold dark:bg-[#2B7470]'
                          : 'text-[#53605E] dark:text-[#A8BCB9]'
                      }`}
                    >
                      السور المشتركة فقط
                    </button>
                  </div>
                )}

                {/* Sort order */}
                <button
                  type="button"
                  onClick={() => setSurahSortBy(prev => prev === 'surah_num' ? 'total_count' : 'surah_num')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#EFECE2] dark:bg-[#122B2A] border border-[#DED8C9] dark:border-[#235251] text-xs text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3 text-[#B8935F]" />
                  <span>{surahSortBy === 'surah_num' ? 'ترتيب المصحف' : 'أعلى تكرار'}</span>
                </button>

                {/* Surah quick search */}
                <div className="flex flex-col gap-1">
                  <div className="relative">
                    <input
                      type="text"
                      value={surahSearchQuery}
                      onChange={(e) => setSurahSearchQuery(e.target.value)}
                      placeholder="بحث في السور..."
                      className="pr-7 pl-2 py-1 text-xs rounded-[4px] bg-[#F7F4EA] dark:bg-[#101817] border border-[#DED8C9] dark:border-[#235251] text-[#0F1419] dark:text-[#F4F0E7] w-28 sm:w-36 outline-none"
                    />
                    <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-2 top-1.5 pointer-events-none" />
                  </div>
                  {surahSearchQuery.trim() && surahSearchParsed.kind === 'invalid' && (
                    <span className="text-[10px] font-sans-arabic text-amber-700 dark:text-amber-300">
                      {surahSearchParsed.error}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {filteredSurahRows.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#7B8885] dark:text-[#8B9B96]">
                لا توجد سور مطابقة لخيارات الفرز الحالية.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
                <table className="w-full text-right text-xs font-sans-arabic border-collapse">
                  <thead className="sticky top-0 bg-[#FAF8F2] dark:bg-[#121C1B] z-10 shadow-2xs">
                    <tr className="border-b border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#8B9B96]">
                      <th className="py-2 px-3 font-bold font-mono">#</th>
                      <th className="py-2 px-3 font-bold">اسم السورة</th>
                      <th className="py-2 px-3 font-bold text-center">النوع</th>
                      <th className="py-2 px-3 font-bold text-center font-mono">آياتها</th>
                      {report.words.map((w, idx) => {
                        const colorTheme = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
                        return (
                          <th key={`${idx}-${w}-${getSlotKeySuffix(idx)}`} className={`py-2 px-3 font-bold text-center font-mono ${colorTheme.text}`}>
                            {formatSlotWordLabel(w, idx)}
                          </th>
                        );
                      })}
                      <th className="py-2 px-3 font-bold text-center font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                        المجموع
                      </th>
                      <th className="py-2 px-3 font-bold text-center">فحص</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                    {filteredSurahRows.map((row) => (
                      <tr
                        key={row.surahNumber}
                        className="hover:bg-[#F7F4EA] dark:hover:bg-[#0E201E] transition-colors"
                      >
                        <td className="py-2 px-3 font-mono tabular-nums text-[#7B8885]">
                          {row.surahNumber}
                        </td>
                        <td className="py-2 px-3 font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                          {row.surahName}
                        </td>
                        <td className="py-2 px-3 text-center text-[11px] text-[#7B8885]">
                          {row.isMeccan ? 'مكية' : 'مدنية'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums text-[#7B8885]">
                          {row.totalAyahs}
                        </td>
                        {report.words.map((w, idx) => {
                          const count = row.slotCounts?.[idx] ?? row.counts[w] ?? 0;
                          return (
                            <td
                              key={`${idx}-${w}-${getSlotKeySuffix(idx)}`}
                              className={`py-2 px-3 text-center font-mono tabular-nums ${
                                count > 0
                                  ? 'font-bold text-[#0F1419] dark:text-[#F4F0E7]'
                                  : 'text-[#7B8885]/40'
                              }`}
                            >
                              {count > 0 ? count : '—'}
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-center font-mono font-bold tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                          {row.totalMatchedWords}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => onOpenInReader?.(row.surahNumber)}
                            title="فتح السورة في القارئ"
                            className="p-1 rounded-[4px] text-[#53605E] hover:text-[#1A5C5C] dark:text-[#A8BCB9] dark:hover:text-[#79A9A0] cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Verifiable Verse Corpus Inspector */}
          <div className={`p-4 sm:p-5 rounded-[8px] border space-y-4 ${
            isLight ? 'bg-[#FAF8F2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DED8C9] dark:border-[#33433F] pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                <h3 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                  سجل الآيات والشواهد النصية
                </h3>
                <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                  ({filteredAyahs.length} آية معروضة)
                </span>
              </div>

              {/* زر الرجوع السريع في رأس سجل الآيات */}
              {(returnContext || variantFilter) && (
                <button
                  type="button"
                  onClick={handleReturnToPreviousContext}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] bg-[#1A5C5C] hover:bg-[#134444] text-white text-xs font-bold transition-all shadow-xs cursor-pointer self-start sm:self-auto"
                  title="الرجوع السريع إلى حيث كنت"
                >
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-0" />
                  <span>الرجوع إلى {returnContext?.label || 'التفصيل الرياضي'}</span>
                </button>
              )}
            </div>

              {/* Filter Pills for Ayahs */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setVerseFilterWord('all')}
                  className={`px-2.5 py-1 rounded-[4px] border font-bold transition-colors cursor-pointer ${
                    verseFilterWord === 'all'
                      ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] dark:bg-[#2B7470]'
                      : 'bg-[#EFECE2] text-[#53605E] border-[#DED8C9] dark:bg-[#122B2A] dark:text-[#A8BCB9] dark:border-[#235251]'
                  }`}
                >
                  جميع الآيات ({report.matchingAyahs.length})
                </button>

                {report.words.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setVerseFilterWord('shared_only')}
                    className={`px-2.5 py-1 rounded-[4px] border font-bold transition-colors cursor-pointer ${
                      verseFilterWord === 'shared_only'
                        ? 'bg-[#B8935F] text-white border-[#B8935F]'
                        : 'bg-[#EFECE2] text-[#8C6B37] border-[#DED8C9] dark:bg-[#122B2A] dark:text-[#C5A16A] dark:border-[#235251]'
                    }`}
                  >
                    الآيات المشتركة فقط ({report.matchingAyahs.filter(ay => ay.matchedSlots ? ay.matchedSlots.filter(items => items.length > 0).length > 1 : Object.keys(ay.matchedWords).length > 1).length})
                  </button>
                )}

                {report.words.map((w, idx) => {
                  const colorTheme = WORD_COLOR_THEMES[idx % WORD_COLOR_THEMES.length];
                  const slotKey = `slot:${idx}`;
                  const groupStat = report.singleStats[idx];
                  const subItems = groupStat?.items || [];
                  const countForWord = report.matchingAyahs.filter(ay =>
                    ay.matchedSlots ? Boolean(ay.matchedSlots[idx]?.length) : Boolean(ay.matchedWords[w])
                  ).length;
                  return (
                    <React.Fragment key={`${idx}-${w}-${getSlotKeySuffix(idx)}`}>
                      <button
                        type="button"
                        onClick={() => setVerseFilterWord(slotKey)}
                        className={`px-2.5 py-1 rounded-[4px] border font-bold transition-colors cursor-pointer ${
                          verseFilterWord === slotKey
                            ? `${colorTheme.badge} ring-1 ring-[#1A5C5C]`
                            : 'bg-[#EFECE2] text-[#53605E] border-[#DED8C9] dark:bg-[#122B2A] dark:text-[#A8BCB9] dark:border-[#235251]'
                        }`}
                      >
                        {formatSlotWordLabel(w, idx)} ({countForWord})
                      </button>
                      {subItems.length > 1 &&
                        subItems.map(item => {
                          const itemKey = `item:${idx}:${item.itemIndex}`;
                          return (
                            <button
                              key={itemKey}
                              type="button"
                              onClick={() => setVerseFilterWord(itemKey)}
                              className={`px-2 py-1 rounded-[4px] border border-dashed text-[11px] font-bold transition-colors cursor-pointer ${
                                verseFilterWord === itemKey
                                  ? `${colorTheme.badge} ring-1 ring-[#1A5C5C]`
                                  : 'bg-[#FAF8F2] text-[#7B8885] border-[#DED8C9] dark:bg-[#0E201E] dark:text-[#8B9B96] dark:border-[#235251]'
                              }`}
                              title={`تصفية بعنصر: ${item.query} ضمن المجموعة ك${idx + 1}`}
                            >
                              ↳ {item.query} ({item.ayahCount})
                            </button>
                          );
                        })}
                    </React.Fragment>
                  );
                })}
              </div>

            {/* Active Variant Filter Notification Banner with Return Action */}
            {variantFilter && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[6px] bg-[#B8935F]/15 border border-[#B8935F]/40 text-xs">
                <div className="flex items-center gap-2 text-[#8C6B37] dark:text-[#C5A16A]">
                  <Filter className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    تصفية نشطة حالياً بالصيغة المحددة: <strong className="font-bold underline decoration-[#B8935F]">«{variantFilter.surfaceClean}»</strong> ({filteredAyahs.length} آية)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVariantFilter(null)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] hover:bg-[#B8935F]/30 transition-colors cursor-pointer text-[11px] font-bold"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>إلغاء التصفية</span>
                  </button>
                </div>
              </div>
            )}

            {/* Unified Lexical Exclusions Control Bar and Management Panel */}
            {(excludedVariants.length > 0 || excludedInstanceKeys.length > 0) && (
              <div className="rounded-[6px] border border-amber-500/30 bg-amber-500/10 text-xs overflow-hidden transition-all">
                {/* Header Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                  <div className="flex items-center gap-2 text-[#8C6B37] dark:text-[#C5A16A]">
                    <EyeOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      المستثنيات المعجمية النشطة: <strong className="font-bold">{excludedInstanceKeys.length + excludedVariants.length}</strong>
                      <span className="text-[11px] opacity-85 mr-1.5">
                        ({excludedInstanceKeys.length} شواهد فردية · {excludedVariants.length} صيغ عامة)
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsExclusionManagerOpen(prev => !prev)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#B8935F]/20 hover:bg-[#B8935F]/30 text-[#8C6B37] dark:text-[#C5A16A] transition-colors cursor-pointer text-[11px] font-bold"
                    >
                      {isExclusionManagerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>{isExclusionManagerOpen ? 'إخفاء سجل المستثنيات' : 'إدارة وسجل المستثنيات'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAllExclusions}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#1A5C5C] text-white hover:bg-[#134444] transition-colors cursor-pointer text-[11px] font-bold shadow-xs"
                      title="استرجاع كافة الشواهد والصيغ المستبعدة دفعة واحدة"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>استرجاع الكل</span>
                    </button>
                  </div>
                </div>

                {/* Expanded Exclusions Management Drawer */}
                {isExclusionManagerOpen && (
                  <div className="border-t border-amber-500/20 p-3 bg-white/40 dark:bg-black/20 space-y-3">
                    {/* 1. Individual Excluded Occurrences */}
                    <div>
                      <div className="text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                        <span>الشواهد الفردية المستثناة بمواضعها المحددة</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500/20">
                          {excludedInstanceKeys.length}
                        </span>
                      </div>

                      {excludedInstanceKeys.length === 0 ? (
                        <div className="text-[11px] text-[#7B8885] italic py-1">
                          لا توجد شواهد فردية مستثناة حالياً (انقر على أي لفظ مظلل في الآيات لأدناه لإقصائه).
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                          {(Object.values(excludedInstances) as ExcludedWordInstance[]).map(inst => (
                            <div 
                              key={inst.instanceKey}
                              className="flex items-center justify-between gap-2 p-2 rounded-[5px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-xs shadow-2xs"
                            >
                              <div className="space-y-0.5 overflow-hidden">
                                <div className="font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                                  {formatSurahName(inst.surahName)} [{inst.verseNumber}]
                                </div>
                                <div className="flex items-center gap-1 text-[11px] text-[#7B8885]">
                                  <span className="font-mushaf text-[#1A5C5C] dark:text-[#79A9A0] font-bold">«{inst.tokenRaw}»</span>
                                  <span>(كلمة #{inst.wordIndex + 1})</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRestoreSingleInstance(inst.instanceKey)}
                                className="flex items-center gap-1 px-2 py-1 rounded-[4px] bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold cursor-pointer transition-colors shrink-0"
                                title="استرجاع هذا الشاهد للحسابات"
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                <span>استرجاع</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 2. Generalized Excluded Variants */}
                    {excludedVariants.length > 0 && (
                      <div className="border-t border-amber-500/20 pt-2.5">
                        <div className="text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1.5 flex items-center gap-1.5">
                          <span>الصيغ المعجمية المستبعدة عاماً من سائر المصحف</span>
                          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-amber-500/20">
                            {excludedVariants.length}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {excludedVariants.map(variant => (
                            <div
                              key={variant}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#FAF8F2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-xs font-mono"
                            >
                              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                                «{formatVariantKeyLabel(variant)}»
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRestoreSurfaceVariant(variant)}
                                className="p-0.5 rounded-[2px] text-[#7B8885] hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer transition-colors"
                                title={`استرجاع صيغة (${formatVariantKeyLabel(variant)})`}
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Ayahs List */}
            {filteredAyahs.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#7B8885] dark:text-[#8B9B96]">
                لا توجد شواهد نصية تطابق الفلتر المختار.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[550px] overflow-y-auto pr-1">
                {filteredAyahs.map((ayah) => {
                  const ayahKey = `${ayah.surahNumber}:${ayah.verseNumber}`;
                  const isCopied = copiedAyahKey === ayahKey;
                  const matchedQueries = Object.keys(ayah.matchedWords);

                  return (
                    <div
                      key={ayahKey}
                      className={`p-3.5 rounded-[6px] border ${
                        isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#0E201E] border-[#33433F]'
                      } space-y-2`}
                    >
                      {/* Ayah Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DED8C9]/60 dark:border-[#33433F]/60 pb-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                            {formatSurahName(ayah.surahName)}
                          </span>
                          <span className="text-[11px] font-mono text-[#7B8885]">
                            [الآية {ayah.verseNumber} · جزء {ayah.juz} · ص {ayah.page}]
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#EFECE2] dark:bg-[#122B2A] text-[#7B8885]">
                            {ayah.isMeccan ? 'مكية' : 'مدنية'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Matched Words Badges */}
                          <div className="flex items-center gap-1 flex-wrap">
                            {(ayah.matchedSlots
                              ? ayah.matchedSlots
                                  .map((items, slotIdx) => ({ slotIdx, mq: report.words[slotIdx] || '', occurItems: items }))
                                  .filter(entry => entry.occurItems.length > 0)
                              : matchedQueries.map(mq => ({
                                  slotIdx: Math.max(0, report.words.indexOf(mq)),
                                  mq,
                                  occurItems: ayah.matchedWords[mq] || [],
                                }))
                            ).map(({ slotIdx, mq, occurItems }) => {
                              const themeCol = WORD_COLOR_THEMES[slotIdx % WORD_COLOR_THEMES.length] || WORD_COLOR_THEMES[0];
                              const occurCount =
                                ayah.groupUniquePositionsCount?.[slotIdx] ??
                                (occurItems.length === 0
                                  ? 0
                                  : new Set(occurItems.map((it, i) => it.occurrenceId || `${it.wordIndex}-${i}`)).size);
                              const matchedItemLabels = Array.from(
                                new Set(occurItems.map(it => it.queryText).filter(Boolean))
                              );
                              return (
                                <span
                                  key={`${slotIdx}-${mq}-${getSlotKeySuffix(slotIdx)}`}
                                  title={
                                    matchedItemLabels.length > 0
                                      ? `العناصر المطابقة في هذه الآية: ${matchedItemLabels.join(' ، ')}`
                                      : undefined
                                  }
                                  className={`text-[10px] px-1.5 py-0.5 rounded-[3px] font-bold border ${themeCol.badge}`}
                                >
                                  {formatSlotWordLabel(mq, slotIdx)} ({occurCount})
                                </span>
                              );
                            })}
                          </div>

                          {/* Copy Citation Button */}
                          <button
                            type="button"
                            onClick={() => handleCopyAyah(ayah)}
                            title="نسخ الشاهد القرآني مع التوثيق"
                            className="p-1 rounded-[4px] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {/* Jump to Reader */}
                          <button
                            type="button"
                            onClick={() => onOpenInReader?.(ayah.surahNumber)}
                            title="الانتقال إلى قراءة المصحف"
                            className="p-1 rounded-[4px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Highlighted Quranic Ayah Text */}
                      <div className="py-1">
                        {renderHighlightedAyah(ayah)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. Tab 5: Lexical Frequency Simulator (114 Surahs / 60 Ahzab) */}
      {activeTab === 'hizb-simulator' && (
        <div className="space-y-4">
          {/* Sub-unit Switcher Bar */}
          <div className="flex items-center justify-between flex-wrap gap-2.5 p-2.5 rounded-[8px] bg-gradient-to-r from-[#FAF8F2] via-[#F6F1E6] to-[#F1ECE0] dark:from-[#172322] dark:via-[#142322] dark:to-[#101C1B] border border-[#DED8C9] dark:border-[#2F4340] shadow-xs">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A]">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                وحدة المحاكاة المعجمية:
              </span>
            </div>
            <div className="inline-flex p-0.5 rounded-[6px] bg-[#EFECE2] dark:bg-[#0E1A19] border border-[#DED8C9] dark:border-[#235251] text-xs">
              <button
                type="button"
                onClick={() => setSimulatorTarget('surahs-114')}
                className={`px-3 py-1.5 rounded-[4px] font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  simulatorTarget === 'surahs-114'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                <span>منحنى السور الـ114</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-[3px] bg-black/10 dark:bg-white/10">
                  خط بياني
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSimulatorTarget('ahzab-60')}
                className={`px-3 py-1.5 rounded-[4px] font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  simulatorTarget === 'ahzab-60'
                    ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419]'
                }`}
              >
                <span>محاكي الأحزاب الـ60</span>
              </button>
            </div>
          </div>

          {simulatorTarget === 'surahs-114' ? (
            <LexicalSurahSimulator
              report={report}
              corpus={corpus}
              wordColorMap={wordColorMap}
              onOpenInReader={onOpenInReader}
              unifiedSearch={unifiedSearch}
              mushaf={exportMushafMeta}
              statisticalStandard={exportStandardMeta}
              searchMode={searchMode}
              excludedVariants={excludedVariants}
              excludedInstances={excludedInstances}
            />
          ) : (
            <LexicalHizbSimulator
              report={report}
              corpus={corpus}
              wordColorMap={wordColorMap}
              onOpenInReader={onOpenInReader}
              mushaf={exportMushafMeta}
              statisticalStandard={exportStandardMeta}
              searchMode={searchMode}
              excludedVariants={excludedVariants}
              excludedInstances={excludedInstances}
            />
          )}
        </div>
      )}

      </ResearchLabShell>

      {/* الزر العائم للرجوع السريع من شواهد الآيات */}
      {activeTab === 'verses' && (returnContext || variantFilter) && (
        <div className="fixed bottom-6 start-6 z-40 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <button
            type="button"
            onClick={handleReturnToPreviousContext}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1A5C5C] hover:bg-[#134444] text-white text-xs font-bold shadow-xl hover:shadow-2xl transition-all cursor-pointer border border-white/20 active:scale-95"
            title="الرجوع الفوري إلى حيث كنت"
          >
            <ArrowRight className="w-4 h-4 rtl:rotate-0" />
            <span>الرجوع إلى {returnContext?.label || 'التفصيل الرياضي'}</span>
            {variantFilter && (
              <span className="font-heading px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold">
                «{variantFilter.surfaceClean}»
              </span>
            )}
          </button>
        </div>
      )}

      {/* Drawer: Popular Word Comparison Presets */}
      <LabDrawer
        isOpen={isPresetsDrawerOpen}
        onClose={() => setIsPresetsDrawerOpen(false)}
        title="النماذج البحثية المتداولة"
        subtitle="مقارنات لفظية قياسية جاهزة للتطبيق الفوري"
        icon={<Sparkles className="w-4 h-4" />}
        widthClassName="w-full sm:w-[460px] max-w-full"
      >
        <div className="grid grid-cols-1 gap-2">
          {POPULAR_WORD_COMPARISON_PRESETS.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                handleApplyPreset(p.words);
                setIsPresetsDrawerOpen(false);
              }}
              className="flex items-center justify-between gap-3 p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] hover:border-[#1A5C5C] dark:hover:border-[#2B7470] hover:bg-[#1A5C5C]/5 transition-colors cursor-pointer text-right"
            >
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  {p.label}
                </div>
                <div className="flex flex-wrap gap-1">
                  {p.words.map((w, wIdx) => (
                    <span
                      key={wIdx}
                      className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#EFECE2] dark:bg-[#122B2A] text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic"
                    >
                      {w}
                    </span>
                  ))}
                </div>
              </div>
              <span className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] shrink-0">
                تطبيق
              </span>
            </button>
          ))}
        </div>
      </LabDrawer>

      {/* Direct Form / Item / Group Verses Citations Modal */}
      {(() => {
        const isDirectOpen = Boolean(directVersesData);
        const totalVerses = directVersesData?.verses.length ?? 0;
        const totalPages = Math.max(1, Math.ceil(totalVerses / DIRECT_MODAL_PAGE_SIZE));
        const safePage = Math.min(directModalPage, totalPages);
        const startIdx = (safePage - 1) * DIRECT_MODAL_PAGE_SIZE;
        const visibleVerses = directVersesData
          ? directVersesData.verses.slice(startIdx, startIdx + DIRECT_MODAL_PAGE_SIZE)
          : [];
        const targetLabel =
          directVersesTarget?.title ||
          (directVersesTarget?.kind === 'variant'
            ? directVersesTarget.surfaceClean
            : directVersesTarget?.queryText) ||
          '';
        const scopeBadge =
          directVersesTarget?.kind === 'variant'
            ? 'صيغة مطابقة'
            : directVersesTarget?.kind === 'item'
              ? 'عنصر مقارنة'
              : 'مجموعة مقارنة';
        const slotTheme =
          WORD_COLOR_THEMES[(directVersesTarget?.groupIndex ?? 0) % WORD_COLOR_THEMES.length] ||
          WORD_COLOR_THEMES[0];

        return (
          <Modal
            isOpen={isDirectOpen}
            onClose={() => setDirectVersesTarget(null)}
            maxWidth="3xl"
            ariaLabel={`آيات ${targetLabel} في القرآن الكريم`}
            className="bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]"
          >
            {/* Header */}
            <div
              className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]"
              data-testid="word-comparator-direct-verses-modal"
            >
              <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${slotTheme.dot}`} />
                <h2 className="font-mushaf font-cat-large-h1-resp font-bold text-[#0F1419] dark:text-[#F4F0E7] truncate">
                  {targetLabel}
                </h2>
                <span className="px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#122B2A] text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                  {scopeBadge}
                </span>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] text-[10px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                  {activeReading === 'warsh' ? 'برواية ورش' : 'برواية حفص'}
                </span>
                {directVersesData && (
                  <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                    {directVersesData.totalMatches.toLocaleString('en-US')} موضع
                    <span className="text-[#B8935F] mx-1.5" aria-hidden="true">·</span>
                    {directVersesData.totalAyahs.toLocaleString('en-US')} آية
                  </span>
                )}
                {directVersesData?.hasPhraseMatches && (
                  <span className="px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                    عبارة متصلة كاملة
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {directVersesTarget?.kind === 'variant' && (
                  <button
                    type="button"
                    onClick={() => {
                      const t = directVersesTarget;
                      setDirectVersesTarget(null);
                      handleInspectVariantVerses(t.surfaceClean, t.groupIndex, t.itemIndex, t.queryText);
                    }}
                    className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#79A9A0] hover:bg-[#EFECE2] dark:hover:bg-[#122B2A] cursor-pointer"
                  >
                    <span>فتح في جدول الشواهد</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDirectVersesTarget(null)}
                  aria-label="إغلاق نافذة الآيات"
                  className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div
              className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3"
              data-testid="word-comparator-direct-verses-body"
            >
              {visibleVerses.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  لا توجد آيات مطابقة لهذا الاختيار ضمن الإعدادات والاستبعادات النشطة.
                </div>
              ) : (
                visibleVerses.map(entry => {
                  const ayahKey = `${entry.ayah.surahNumber}:${entry.ayah.verseNumber}`;
                  const isCopied = copiedAyahKey === ayahKey;
                  const markCls = slotTheme.inlineHighlight;
                  return (
                    <article
                      key={ayahKey}
                      className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC] border-b border-[#E8E2D6] dark:border-[#23302D] pb-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                            {formatSurahName(entry.ayah.surahName)}
                          </span>
                          <span className="text-[#B8935F]" aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            الآية {entry.ayah.verseNumber.toLocaleString('en-US')}
                          </span>
                          <span className="text-[11px] font-mono text-[#7B8885]">
                            (جزء {entry.ayah.juz} · ص {entry.ayah.page})
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {entry.matchCount > 1 && (
                            <span className="px-2 py-0.5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] font-mono tabular-nums text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                              {entry.matchCount} مواضع في الآية
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyAyah(entry.ayah)}
                            title="نسخ الشاهد القرآني مع التوثيق"
                            className="p-1 rounded-[4px] text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {onOpenInReader && (
                            <button
                              type="button"
                              onClick={() => onOpenInReader(entry.ayah.surahNumber)}
                              title="الانتقال إلى قراءة المصحف"
                              className="p-1 rounded-[4px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="font-mushaf text-xl leading-[2.4] text-[#0F1419] dark:text-[#F4F0E7] select-text">
                        <HighlightedQuranText
                          text={entry.ayah.textUthmani}
                          spans={[...entry.highlightSpans]}
                          getMarkClassName={() => markCls}
                        />
                      </p>
                    </article>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
              <div className="flex items-center gap-2 text-xs">
                {totalPages > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setDirectModalPage(p => Math.max(1, p - 1))}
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
                      onClick={() => setDirectModalPage(p => Math.min(totalPages, p + 1))}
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
                onClick={() => setDirectVersesTarget(null)}
                className="px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </Modal>
        );
      })()}

      {/* Unified Token Action Popover Portal */}
      {renderTokenPopover()}
    </div>
  );
};
