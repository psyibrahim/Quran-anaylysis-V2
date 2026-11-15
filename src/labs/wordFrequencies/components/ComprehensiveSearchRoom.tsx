import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  GitCompare,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useUnifiedSearchState } from '../../../hooks/useUnifiedSearchState';
import { SearchModeControl } from '../../../components/search/SearchModeControl';
import {
  FrequencyLevel,
  Riwayah,
  WordFrequencyRepository,
} from '../types';
import {
  ComprehensiveSearchWordEntry,
  executeComprehensiveQuranSearch,
} from '../comprehensiveSearch';
import {
  analyzeComparisonGroup,
  ComparisonWordInput,
  makeComparisonPairKey,
  PairwiseFrequencyAnalysis,
} from '../frequencyComparison';

export interface ComprehensiveSearchRoomProps {
  riwayah: Riwayah;
  onChangeRiwayah: (next: Riwayah) => void;
  activeRepository: WordFrequencyRepository;
  level: FrequencyLevel;
  surahNamesMap: ReadonlyMap<number, string>;
  queryInput: string;
  onQueryInputChange: (val: string) => void;
  submittedQuery: string;
  onSubmitQuery: (query: string) => void;
  onClearAll: () => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

const WORDS_PAGE_SIZE = 50;
const OCCURRENCES_PAGE_SIZE = 25;
const MATRIX_MAX_ITEMS = 12;

export const ComprehensiveSearchRoom: React.FC<ComprehensiveSearchRoomProps> = ({
  riwayah,
  onChangeRiwayah,
  activeRepository,
  level,
  surahNamesMap,
  queryInput,
  onQueryInputChange,
  submittedQuery,
  onSubmitQuery,
  onClearAll,
  onOpenInReader,
}) => {
  const unifiedSearch = useUnifiedSearchState('orthographic');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pairwiseSectionRef = useRef<HTMLDivElement>(null);

  const [wordsPage, setWordsPage] = useState(1);
  const [selectedWordKey, setSelectedWordKey] = useState<string | null>(null);
  const [occurrencesPage, setOccurrencesPage] = useState(1);

  const [comparisonKeys, setComparisonKeys] = useState<string[]>([]);
  const [excludedKeys, setExcludedKeys] = useState<string[]>([]);
  const [pairKeyA, setPairKeyA] = useState<string>('');
  const [pairKeyB, setPairKeyB] = useState<string>('');

  const searchResult = useMemo(() => {
    return executeComprehensiveQuranSearch({
      query: submittedQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    submittedQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  useEffect(() => {
    setWordsPage(1);
    setOccurrencesPage(1);
    setComparisonKeys([]);
    setExcludedKeys([]);
    setPairKeyA('');
    setPairKeyB('');
  }, [submittedQuery, riwayah, unifiedSearch.searchMode]);

  const entryByKey = useMemo(() => {
    const map = new Map<string, ComprehensiveSearchWordEntry>();
    for (const entry of searchResult.entries) {
      map.set(entry.key, entry);
    }
    return map;
  }, [searchResult.entries]);

  useEffect(() => {
    setSelectedWordKey(prev => {
      if (searchResult.entries.length === 0) return null;
      if (prev && entryByKey.has(prev)) return prev;
      return searchResult.entries[0].key;
    });
    setOccurrencesPage(1);
    setComparisonKeys(prev => {
      const filtered = prev.filter(k => entryByKey.has(k));
      return filtered.length === prev.length ? prev : filtered;
    });
    setExcludedKeys(prev => {
      const filtered = prev.filter(k => entryByKey.has(k));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [searchResult.entries, entryByKey]);

  const comparisonKeySet = useMemo(() => new Set(comparisonKeys), [comparisonKeys]);
  const excludedKeySet = useMemo(() => new Set(excludedKeys), [excludedKeys]);

  const comparisonInputs: ComparisonWordInput[] = useMemo(() => {
    const list: ComparisonWordInput[] = [];
    for (const key of comparisonKeys) {
      const entry = entryByKey.get(key);
      if (!entry) continue;
      list.push({
        key: entry.key,
        originalForm: entry.primaryOriginalForm,
        count: entry.matchedCount,
        repositoryCount: entry.repositoryTotalCount,
      });
    }
    return list;
  }, [comparisonKeys, entryByKey]);

  const groupAnalysis = useMemo(
    () => analyzeComparisonGroup(comparisonInputs),
    [comparisonInputs]
  );

  const excludedEntries = useMemo(() => {
    const list: ComprehensiveSearchWordEntry[] = [];
    for (const key of excludedKeys) {
      const entry = entryByKey.get(key);
      if (entry) list.push(entry);
    }
    return list;
  }, [excludedKeys, entryByKey]);

  useEffect(() => {
    if (groupAnalysis.items.length < 2) {
      const firstKey = groupAnalysis.items[0]?.key ?? '';
      if (pairKeyA !== firstKey) setPairKeyA(firstKey);
      if (pairKeyB !== '') setPairKeyB('');
      return;
    }
    const valid = new Set(groupAnalysis.items.map(item => item.key));
    const nextA = valid.has(pairKeyA) ? pairKeyA : groupAnalysis.items[0].key;
    const nextB =
      valid.has(pairKeyB) && pairKeyB !== nextA
        ? pairKeyB
        : groupAnalysis.items.find(item => item.key !== nextA)?.key ??
          groupAnalysis.items[1].key;

    if (nextA !== pairKeyA) setPairKeyA(nextA);
    if (nextB !== pairKeyB) setPairKeyB(nextB);
  }, [groupAnalysis.items, pairKeyA, pairKeyB]);

  const activePairAnalysis: PairwiseFrequencyAnalysis | null = useMemo(() => {
    if (!pairKeyA || !pairKeyB || pairKeyA === pairKeyB) return null;
    return groupAnalysis.pairLookup.get(makeComparisonPairKey(pairKeyA, pairKeyB)) ?? null;
  }, [groupAnalysis.pairLookup, pairKeyA, pairKeyB]);

  const matrixItems = useMemo(
    () => groupAnalysis.items.slice(0, MATRIX_MAX_ITEMS),
    [groupAnalysis.items]
  );

  const selectedEntry: ComprehensiveSearchWordEntry | null = useMemo(() => {
    if (!selectedWordKey) return null;
    return entryByKey.get(selectedWordKey) ?? null;
  }, [entryByKey, selectedWordKey]);

  const totalWordsPages = Math.max(
    1,
    Math.ceil(searchResult.entries.length / WORDS_PAGE_SIZE)
  );
  const safeWordsPage = Math.min(wordsPage, totalWordsPages);
  const pagedEntries = useMemo(() => {
    const start = (safeWordsPage - 1) * WORDS_PAGE_SIZE;
    return searchResult.entries.slice(start, start + WORDS_PAGE_SIZE);
  }, [searchResult.entries, safeWordsPage]);

  const totalOccPages = selectedEntry
    ? Math.max(1, Math.ceil(selectedEntry.matchedOccurrences.length / OCCURRENCES_PAGE_SIZE))
    : 1;
  const safeOccPage = Math.min(occurrencesPage, totalOccPages);
  const pagedOccurrences = useMemo(() => {
    if (!selectedEntry) return [];
    const start = (safeOccPage - 1) * OCCURRENCES_PAGE_SIZE;
    return selectedEntry.matchedOccurrences.slice(start, start + OCCURRENCES_PAGE_SIZE);
  }, [selectedEntry, safeOccPage]);

  const handleAddToComparison = (key: string) => {
    setComparisonKeys(prev => (prev.includes(key) ? prev : [...prev, key]));
    setExcludedKeys(prev => prev.filter(k => k !== key));
  };

  const handleExcludeFromComparison = (key: string) => {
    setComparisonKeys(prev => prev.filter(k => k !== key));
    setExcludedKeys(prev => (prev.includes(key) ? prev : [...prev, key]));
  };

  const handleToggleComparison = (key: string) => {
    if (comparisonKeySet.has(key)) {
      handleExcludeFromComparison(key);
    } else {
      handleAddToComparison(key);
    }
  };

  const handleRestoreAllExcluded = () => {
    if (excludedKeys.length === 0) return;
    setComparisonKeys(prev => {
      const existing = new Set(prev);
      const next = [...prev];
      for (const key of excludedKeys) {
        if (!existing.has(key)) next.push(key);
      }
      return next;
    });
    setExcludedKeys([]);
  };

  const handleSelectAllResults = () => {
    setComparisonKeys(searchResult.entries.map(e => e.key));
    setExcludedKeys([]);
  };

  const handleClearComparison = () => {
    setComparisonKeys([]);
    setExcludedKeys([]);
    setPairKeyA('');
    setPairKeyB('');
  };

  const handleSelectPairDrillDown = (keyA: string, keyB: string) => {
    setPairKeyA(keyA);
    setPairKeyB(keyB);
    pairwiseSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleFocusWordInPairwise = (key: string) => {
    const fallbackOther = groupAnalysis.items.find(i => i.key !== key)?.key ?? '';
    setPairKeyA(key);
    if (pairKeyB && pairKeyB !== key) {
      setPairKeyB(pairKeyB);
    } else if (pairKeyA && pairKeyA !== key) {
      setPairKeyB(pairKeyA);
    } else {
      setPairKeyB(fallbackOther);
    }
    pairwiseSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleInsertRasmChar = (ch: string) => {
    const el = searchInputRef.current;
    if (!el) {
      onQueryInputChange(queryInput + ch);
      return;
    }
    const start = el.selectionStart ?? queryInput.length;
    const end = el.selectionEnd ?? queryInput.length;
    const nextValue = queryInput.slice(0, start) + ch + queryInput.slice(end);
    onQueryInputChange(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + ch.length, start + ch.length);
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitQuery(queryInput.trim());
  };

  const handleClear = () => {
    setSelectedWordKey(null);
    setWordsPage(1);
    setOccurrencesPage(1);
    handleClearComparison();
    onClearAll();
  };

  const hasSubmittedQuery = submittedQuery.trim().length > 0;
  const isInvalidQuery = searchResult.parsedQuery.kind === 'invalid';
  const levelLabel = level === 'graphic' ? 'اللفظي الرسومي' : 'اللفظي الإملائي';

  return (
    <div className="space-y-5" dir="rtl" data-testid="comprehensive-search-room">
      {/* لوحة التحكم والبحث */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
          <div className="space-y-1 min-w-0">
            <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              البحث القرآني الشامل
            </h2>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              بحث مطابق لمحرك قارئ المصحف بالنمطين الإملائي والعثماني، مرتبط مباشرة بسجلات مستودع الترددات النشط دون دمج الكلمات المختلفة.
            </p>
          </div>

          {/* مبدل الرواية المتزامن مع المختبر */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC]">
              الرواية:
            </span>
            <div
              className="inline-flex items-center p-1 rounded-[6px] bg-[#EFECE2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#235251]"
              role="group"
              aria-label="اختيار الرواية في البحث الشامل"
            >
              <button
                type="button"
                onClick={() => onChangeRiwayah('hafs')}
                aria-pressed={riwayah === 'hafs'}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  riwayah === 'hafs'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                حفص (الكوفي)
              </button>
              <button
                type="button"
                onClick={() => onChangeRiwayah('warsh')}
                aria-pressed={riwayah === 'warsh'}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  riwayah === 'warsh'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                ورش (المدني)
              </button>
            </div>
          </div>
        </div>

        {/* نمطا البحث وقواعد المحرك المركزي نفسها المستخدمة في قارئ المصحف */}
        <SearchModeControl
          mode={unifiedSearch.searchMode}
          onModeChange={unifiedSearch.setSearchMode}
          rules={unifiedSearch.orthographicRules}
          presets={unifiedSearch.presets}
          activePresetId={unifiedSearch.activePresetId}
          isCustomModified={unifiedSearch.isCustomModified}
          isSettingsOpen={unifiedSearch.isSettingsOpen}
          onToggleSettings={() => unifiedSearch.setIsSettingsOpen(v => !v)}
          onUpdateRule={unifiedSearch.updateRule}
          onApplyPreset={unifiedSearch.applyPreset}
          onSavePreset={unifiedSearch.savePreset}
          onDeletePreset={unifiedSearch.deletePreset}
          onResetDefaults={unifiedSearch.resetDefaultRules}
          mushafRasmRules={unifiedSearch.mushafRasmRules}
          isRasmCustomModified={unifiedSearch.isRasmCustomModified}
          isRasmSettingsOpen={unifiedSearch.isRasmSettingsOpen}
          onToggleRasmSettings={() => unifiedSearch.setIsRasmSettingsOpen(v => !v)}
          onUpdateMushafRasmRule={unifiedSearch.updateMushafRasmRule}
          onResetMushafRasmDefaults={unifiedSearch.resetDefaultMushafRasmRules}
          onInsertRasmChar={handleInsertRasmChar}
        />

        {/* نموذج البحث */}
        <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              id="wf-comprehensive-search-input"
              type="text"
              value={queryInput}
              onChange={e => onQueryInputChange(e.target.value)}
              placeholder="ابحث في القرآن (مثال: الله، رحمة، مٰلك، الحمد لله، الله / الرحمن)..."
              className="w-full pr-9 pl-9 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-sm text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
            />
            {queryInput && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="مسح النص"
                className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={!queryInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#235F5B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>بحث</span>
            </button>

            {(queryInput || hasSubmittedQuery) && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>مسح</span>
              </button>
            )}
          </div>
        </form>

        {/* شريط السياق الإحصائي وملخص الاستعلام */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              المستوى الإحصائي النشط:{' '}
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{levelLabel}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              نمط البحث:{' '}
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                {unifiedSearch.searchMode === 'mushaf_rasm'
                  ? 'رسم المصحف العثماني'
                  : 'الرسم الإملائي'}
              </strong>
            </span>
            {hasSubmittedQuery && !isInvalidQuery && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  عدد الكلمات المطابقة:{' '}
                  <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                    {searchResult.matchedWordsCount.toLocaleString('en-US')}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  مجموع تكراراتها:{' '}
                  <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                    {searchResult.totalMatchedOccurrencesCount.toLocaleString('en-US')}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  الآيات الفريدة:{' '}
                  <strong className="font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    {searchResult.uniqueAyahsCount.toLocaleString('en-US')}
                  </strong>
                </span>
              </>
            )}
          </div>

          <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
            {activeRepository.policyId}
          </span>
        </div>
      </section>

      {/* حالة قبل البحث */}
      {!hasSubmittedQuery && (
        <section className="rounded-[8px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2]/70 dark:bg-[#121C1B]/50 p-8 text-center space-y-2">
          <BookOpen className="w-7 h-7 mx-auto text-[#B8935F] opacity-85" />
          <p className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            أدخل كلمة أو تسلسلاً حرفياً ثم اضغط «بحث»
          </p>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] max-w-xl mx-auto leading-relaxed">
            سيُنفَّذ البحث عبر المحرك المركزي نفسه المستخدم في قارئ المصحف، وتُعرض كل كلمة مطابقة مستقلةً مع تكرارها الإحصائي، وعدد صيغها الأصلية، ومواضع ورودها في {riwayah === 'hafs' ? 'رواية حفص' : 'رواية ورش'}.
          </p>
        </section>
      )}

      {/* خطأ صيغة البحث */}
      {hasSubmittedQuery && isInvalidQuery && (
        <section className="rounded-[8px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-4 text-xs font-semibold text-rose-800 dark:text-rose-200">
          {searchResult.parsedQuery.error || 'صيغة استعلام البحث غير صالحة.'}
        </section>
      )}

      {/* عدم وجود نتائج */}
      {hasSubmittedQuery && !isInvalidQuery && searchResult.entries.length === 0 && (
        <section className="rounded-[8px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2]/70 dark:bg-[#121C1B]/50 p-8 text-center space-y-1.5">
          <p className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            لم يُعثر على نتائج مطابقة للاستعلام «{submittedQuery}»
          </p>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
            في {riwayah === 'hafs' ? 'مصحف حفص (الكوفي)' : 'مصحف ورش (المدني)'} بنمط{' '}
            {unifiedSearch.searchMode === 'mushaf_rasm' ? 'رسم المصحف العثماني' : 'البحث الإملائي'}.
          </p>
        </section>
      )}

      {/* نتائج البحث + مساحة المقارنة الترددية + تفاصيل الكلمة */}
      {hasSubmittedQuery && !isInvalidQuery && searchResult.entries.length > 0 && (
        <div className="space-y-5">
          {/* المستوى الأول: نتائج البحث (تبقى محفوظة بالكامل دون حذف عند الإقصاء) */}
          <section
            className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-3"
            aria-label="نتائج البحث"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  أولاً: نتائج البحث للاستعلام «{submittedQuery}»
                </h3>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  تظهر جميع الكلمات المطابقة وفق مستودع الترددات النشط ({levelLabel}) وتبقى محفوظة عند إقصاء أي كلمة من مجموعة المقارنة.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono tabular-nums px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7]">
                  في المقارنة:{' '}
                  <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
                    {groupAnalysis.count.toLocaleString('en-US')}
                  </strong>{' '}
                  من {searchResult.entries.length.toLocaleString('en-US')}
                </span>

                <button
                  type="button"
                  onClick={handleSelectAllResults}
                  disabled={groupAnalysis.count === searchResult.entries.length}
                  className="px-2.5 py-1.5 rounded-[5px] text-xs font-bold bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#235F5B] text-white transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  تحديد الكل
                </button>

                <button
                  type="button"
                  onClick={handleClearComparison}
                  disabled={groupAnalysis.count === 0 && excludedEntries.length === 0}
                  className="px-2.5 py-1.5 rounded-[5px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  إلغاء التحديد
                </button>

                {totalWordsPages > 1 && (
                  <div className="flex items-center gap-1.5 text-xs pr-1 border-r border-[#DED8C9] dark:border-[#33433F]">
                    <button
                      type="button"
                      disabled={safeWordsPage <= 1}
                      onClick={() => setWordsPage(p => Math.max(1, p - 1))}
                      className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      aria-label="الصفحة السابقة من النتائج"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      {safeWordsPage.toLocaleString('en-US')} /{' '}
                      {totalWordsPages.toLocaleString('en-US')}
                    </span>
                    <button
                      type="button"
                      disabled={safeWordsPage >= totalWordsPages}
                      onClick={() => setWordsPage(p => Math.min(totalWordsPages, p + 1))}
                      className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      aria-label="الصفحة التالية من النتائج"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">المقارنة</th>
                    <th className="py-2.5 px-3 font-semibold">الكلمة المطابقة</th>
                    <th className="py-2.5 px-3 font-semibold text-left">التكرار</th>
                    <th className="py-2.5 px-3 font-semibold text-left">عدد الصيغ الأصلية</th>
                    <th className="py-2.5 px-3 font-semibold">المواضع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                  {pagedEntries.map(entry => {
                    const isOpen = selectedEntry?.key === entry.key;
                    const isInComparison = comparisonKeySet.has(entry.key);
                    const isExcluded = excludedKeySet.has(entry.key);
                    const differsFromRepoTotal =
                      entry.matchedCount !== entry.repositoryTotalCount;
                    return (
                      <tr
                        key={entry.key}
                        onClick={() => {
                          setSelectedWordKey(isOpen ? null : entry.key);
                          setOccurrencesPage(1);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-[#E8F1EF] dark:bg-[#183130]'
                            : 'hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/60'
                        }`}
                      >
                        <td
                          className="py-2.5 px-3 whitespace-nowrap"
                          onClick={e => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleComparison(entry.key)}
                            aria-pressed={isInComparison}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-[11px] font-bold transition-colors cursor-pointer ${
                              isInComparison
                                ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                                : 'border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A]'
                            }`}
                          >
                            {isInComparison ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>في المجموعة</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                <span>{isExcluded ? 'إعادة للمقارنة' : 'إضافة للمقارنة'}</span>
                              </>
                            )}
                          </button>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
                              {entry.key}
                            </span>
                            {entry.primaryOriginalForm !== entry.key && (
                              <span className="font-quran text-sm text-[#7B8885] dark:text-[#8B9B96]">
                                ({entry.primaryOriginalForm})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-left font-mono tabular-nums">
                          <div className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                            {entry.matchedCount.toLocaleString('en-US')}
                          </div>
                          {differsFromRepoTotal && (
                            <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">
                              السجل: {entry.repositoryTotalCount.toLocaleString('en-US')}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-left font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                          {entry.rawFormsCount.toLocaleString('en-US')}
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              setSelectedWordKey(isOpen ? null : entry.key);
                              setOccurrencesPage(1);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
                          >
                            <span>
                              {entry.matchedCount.toLocaleString('en-US')} موضع
                            </span>
                            {isOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-[#F1ECE0]/85 dark:bg-[#172322] border-t-2 border-[#DED8C9] dark:border-[#235251]">
                  <tr>
                    <td className="py-3 px-3 font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                      {groupAnalysis.count.toLocaleString('en-US')} مختارة
                    </td>
                    <td className="py-3 px-3 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      مجموع تكرارات الكلمات المطابقة للاستعلام ({searchResult.matchedWordsCount.toLocaleString('en-US')} كلمة)
                    </td>
                    <td className="py-3 px-3 text-left font-mono tabular-nums font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                      {searchResult.totalMatchedOccurrencesCount.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-3 text-left font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      —
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      {searchResult.uniqueAyahsCount.toLocaleString('en-US')} آية فريدة
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* المستوى الثاني: مساحة المقارنة الترددية والاستكشاف */}
          <section
            className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-5"
            aria-label="مجموعة المقارنة ومساحة التحليل الترددي"
            data-testid="comparison-workspace"
          >
            {/* ترويسة مجموعة المقارنة وملخصها العددي */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <GitCompare className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    ثانياً: مجموعة المقارنة والتحليل الترددي الجماعي
                  </h3>
                </div>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  قارن بين كلمتين أو أكثر بحسابات عددية دقيقة: الفروق المطلقة، الترتيب التنازلي، النسب المئوية، معاملات التكرار، والعلاقات العددية الصحيحة المكتشفة.
                </p>
              </div>

              {(groupAnalysis.count > 0 || excludedEntries.length > 0) && (
                <button
                  type="button"
                  onClick={handleClearComparison}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>مسح المجموعة</span>
                </button>
              )}
            </div>

            {/* مؤشرات مجموعة المقارنة */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3">
                <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">كلمات المجموعة</div>
                <div className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] mt-0.5">
                  {groupAnalysis.count.toLocaleString('en-US')}
                </div>
              </div>
              <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3">
                <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">مجموع تكرارات المجموعة</div>
                <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
                  {groupAnalysis.totalGroupFrequency.toLocaleString('en-US')}
                </div>
              </div>
              <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3">
                <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">أعلى تكرار</div>
                <div className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5 flex items-baseline gap-1.5">
                  {groupAnalysis.maxItem ? (
                    <>
                      <span className="font-quran text-base">{groupAnalysis.maxItem.key}</span>
                      <span className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        ({groupAnalysis.maxItem.count.toLocaleString('en-US')})
                      </span>
                    </>
                  ) : (
                    <span>—</span>
                  )}
                </div>
              </div>
              <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3">
                <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">أدنى تكرار</div>
                <div className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-0.5 flex items-baseline gap-1.5">
                  {groupAnalysis.minItem ? (
                    <>
                      <span className="font-quran text-base">{groupAnalysis.minItem.key}</span>
                      <span className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        ({groupAnalysis.minItem.count.toLocaleString('en-US')})
                      </span>
                    </>
                  ) : (
                    <span>—</span>
                  )}
                </div>
              </div>
              <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3 col-span-2 sm:col-span-1">
                <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">الفرق بين الأعلى والأدنى</div>
                <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
                  {groupAnalysis.count >= 2
                    ? groupAnalysis.rangeDifference.toLocaleString('en-US')
                    : '—'}
                </div>
              </div>
            </div>

            {/* شريط الكلمات المستبعدة لإعادتها مباشرة */}
            {excludedEntries.length > 0 && (
              <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                    كلمات مستبعدة من المقارنة ({excludedEntries.length.toLocaleString('en-US')}) — ما زالت محفوظة في نتائج البحث:
                  </span>
                  <button
                    type="button"
                    onClick={handleRestoreAllExcluded}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>إعادة جميع المستبعدة</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {excludedEntries.map(entry => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => handleAddToComparison(entry.key)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] hover:border-[#1A5C5C] text-xs cursor-pointer"
                      title="إعادة إضافة إلى مجموعة المقارنة"
                    >
                      <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                        {entry.key}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#7B8885]">
                        ({entry.matchedCount.toLocaleString('en-US')})
                      </span>
                      <span className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        + إعادة
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* حالة مجموعة فارغة */}
            {groupAnalysis.count === 0 && (
              <div className="rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/70 dark:bg-[#121C1B]/60 p-6 text-center space-y-1.5">
                <p className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  مجموعة المقارنة فارغة حالياً
                </p>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  اختر كلمتين أو أكثر عبر زر «إضافة للمقارنة» في جدول نتائج البحث أعلاه، أو اضغط «تحديد الكل» لمقارنة جميع النتائج دفعةً واحدة.
                </p>
              </div>
            )}

            {/* جدول الترتيب والنسب داخل مجموعة المقارنة */}
            {groupAnalysis.count >= 1 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    جدول الترتيب والتوزيع الترددي للمجموعة ({groupAnalysis.count.toLocaleString('en-US')} كلمة)
                  </h4>
                  {groupAnalysis.count === 1 && (
                    <span className="text-xs text-[#B45309] dark:text-[#F59E0B] font-semibold">
                      أضف كلمة ثانية من نتائج البحث لتفعيل المصفوفة واكتشاف العلاقات العددية.
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">الترتيب</th>
                        <th className="py-2 px-3 font-semibold">اللفظ</th>
                        <th className="py-2 px-3 font-semibold text-left">التكرار</th>
                        <th className="py-2 px-3 font-semibold">النسبة من المجموعة</th>
                        <th className="py-2 px-3 font-semibold text-left">الفرق عن الأعلى</th>
                        <th className="py-2 px-3 font-semibold text-left">الفرق عن الأدنى</th>
                        <th className="py-2 px-3 font-semibold text-left">معامل التكرار (÷ الأدنى)</th>
                        <th className="py-2 px-3 font-semibold">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                      {groupAnalysis.items.map(item => (
                        <tr
                          key={item.key}
                          className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/60"
                        >
                          <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#53605E] dark:text-[#B7C1BC]">
                            #{item.rank.toLocaleString('en-US')}
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex flex-wrap items-baseline gap-1.5">
                              <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                                {item.key}
                              </span>
                              {item.originalForm !== item.key && (
                                <span className="font-quran text-xs text-[#7B8885]">
                                  ({item.originalForm})
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-left font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                            {item.count.toLocaleString('en-US')}
                          </td>
                          <td className="py-2 px-3 min-w-[130px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 rounded-sm bg-[#E8E2D6] dark:bg-[#23302D] overflow-hidden">
                                <div
                                  className="h-full bg-[#1A5C5C] dark:bg-[#C5A16A]"
                                  style={{
                                    width: `${Math.min(100, item.shareOfGroupPercent)}%`,
                                  }}
                                />
                              </div>
                              <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC] w-12 text-left">
                                {item.shareOfGroupPercent.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-left font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                            {item.diffFromMax === 0
                              ? '0 (الأعلى)'
                              : `-${item.diffFromMax.toLocaleString('en-US')}`}
                          </td>
                          <td className="py-2 px-3 text-left font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                            {item.diffFromMin === 0
                              ? '0 (الأدنى)'
                              : `+${item.diffFromMin.toLocaleString('en-US')}`}
                          </td>
                          <td className="py-2 px-3 text-left font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                            ×{item.factorRelativeToMin.toFixed(2)}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {groupAnalysis.count >= 2 && (
                                <button
                                  type="button"
                                  onClick={() => handleFocusWordInPairwise(item.key)}
                                  className="text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                                >
                                  مقارنة ثنائية
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleExcludeFromComparison(item.key)}
                                className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                إقصاء
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* قسم اكتشاف العلاقات + المصفوفة الجماعية + المقارنة الثنائية عند اختيار كلمتين فأكثر */}
            {groupAnalysis.count >= 2 && (
              <div className="space-y-5 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                {/* العلاقات العددية الدقيقة المكتشفة */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    العلاقات العددية الدقيقة المكتشفة في المجموعة (
                    {groupAnalysis.discoveredExactRelations.length.toLocaleString('en-US')})
                  </h4>

                  {groupAnalysis.discoveredExactRelations.length === 0 ? (
                    <div className="rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] p-3.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      لم تُكتشف علاقات عددية صحيحة دقيقة (تساوٍ أو مضاعفات أو كسور بسيطة دقيقة) بين تكرارات الكلمات المختارة حالياً — ولا تُحتسب التقريبات غير الصحيحة كعلاقات.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {groupAnalysis.discoveredExactRelations.map(rel => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() =>
                            handleSelectPairDrillDown(rel.wordA.key, rel.wordB.key)
                          }
                          className="text-right rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#121C1B] hover:border-[#1A5C5C] dark:hover:border-[#C5A16A] p-3 transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-baseline gap-2 min-w-0">
                              <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                                {rel.wordA.key}
                              </span>
                              <span className="font-mono tabular-nums text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                                ({rel.wordA.count.toLocaleString('en-US')})
                              </span>
                              <span className="text-xs text-[#7B8885]">↔</span>
                              <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                                {rel.wordB.key}
                              </span>
                              <span className="font-mono tabular-nums text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                                ({rel.wordB.count.toLocaleString('en-US')})
                              </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] font-mono tabular-nums text-[11px] font-bold shrink-0">
                              {rel.analysis.exactRelation.shortBadge}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            <span className="font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                              {rel.analysis.exactRelation.labelAr}
                            </span>
                            <span className="font-mono tabular-nums" dir="ltr">
                              {rel.analysis.exactRelation.formulaAr}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* مصفوفة المقارنة الجماعية */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      مصفوفة المقارنة الجماعية (اضغط أي خلية لعرض المقارنة الثنائية التفصيلية)
                    </h4>
                    {groupAnalysis.items.length > MATRIX_MAX_ITEMS && (
                      <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                        تعرض المصفوفة أعلى {MATRIX_MAX_ITEMS} كلمة تكراراً من المجموعة؛ ويمكن اختيار أي كلمتين من القوائم أدناه.
                      </span>
                    )}
                  </div>

                  <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                    <table className="w-full text-right border-collapse text-[11px]">
                      <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                        <tr>
                          <th className="py-2 px-2.5 font-semibold whitespace-nowrap">
                            الصف ÷ العمود
                          </th>
                          {matrixItems.map(col => (
                            <th
                              key={col.key}
                              className="py-2 px-2.5 font-semibold text-center whitespace-nowrap"
                            >
                              <div className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                {col.key}
                              </div>
                              <div className="font-mono tabular-nums text-[10px] text-[#7B8885]">
                                ({col.count.toLocaleString('en-US')})
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                        {matrixItems.map(row => (
                          <tr key={row.key}>
                            <th className="py-2 px-2.5 bg-[#FAF8F2] dark:bg-[#172322] border-l border-[#E8E2D6] dark:border-[#23302D] font-semibold whitespace-nowrap text-right">
                              <div className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                {row.key}
                              </div>
                              <div className="font-mono tabular-nums text-[10px] text-[#7B8885]">
                                ({row.count.toLocaleString('en-US')})
                              </div>
                            </th>
                            {matrixItems.map(col => {
                              if (row.key === col.key) {
                                return (
                                  <td
                                    key={col.key}
                                    className="py-2 px-2 text-center font-mono tabular-nums text-[#7B8885] bg-[#FAF8F2]/60 dark:bg-[#172322]/40"
                                  >
                                    —
                                  </td>
                                );
                              }
                              const cellPair = groupAnalysis.pairLookup.get(
                                makeComparisonPairKey(row.key, col.key)
                              );
                              if (!cellPair) return <td key={col.key} />;
                              const isSelectedCell =
                                (pairKeyA === row.key && pairKeyB === col.key) ||
                                (pairKeyA === col.key && pairKeyB === row.key);
                              return (
                                <td key={col.key} className="p-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectPairDrillDown(row.key, col.key)
                                    }
                                    className={`w-full h-full py-2 px-2 text-center transition-colors cursor-pointer ${
                                      isSelectedCell
                                        ? 'bg-[#E8F1EF] dark:bg-[#183130] ring-1 ring-inset ring-[#1A5C5C] dark:ring-[#C5A16A]'
                                        : 'hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/70'
                                    }`}
                                  >
                                    <div className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                                      {cellPair.exactRelation.isExact
                                        ? cellPair.exactRelation.shortBadge
                                        : cellPair.proximity
                                          ? '≈ تقارب'
                                          : cellPair.ratioAToB !== null
                                            ? `×${cellPair.ratioAToB.toFixed(2)}`
                                            : '—'}
                                    </div>
                                    <div className="font-mono tabular-nums text-[10px] text-[#53605E] dark:text-[#B7C1BC]">
                                      Δ {cellPair.absoluteDifference.toLocaleString('en-US')}
                                    </div>
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* المقارنة الثنائية التفصيلية */}
                <div
                  ref={pairwiseSectionRef}
                  className="rounded-[6px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#121C1B] p-4 space-y-4"
                  data-testid="pairwise-comparison-panel"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      المقارنة الثنائية التفصيلية بين كلمتين من المجموعة
                    </h4>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="الكلمة الأولى للمقارنة الثنائية"
                        value={pairKeyA}
                        onChange={e => {
                          const nextA = e.target.value;
                          if (nextA === pairKeyB) {
                            setPairKeyB(pairKeyA);
                          }
                          setPairKeyA(nextA);
                        }}
                        className="px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-semibold text-[#0F1419] dark:text-[#F4F0E7]"
                      >
                        {groupAnalysis.items.map(item => (
                          <option key={item.key} value={item.key}>
                            {item.key} ({item.count.toLocaleString('en-US')})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          setPairKeyA(pairKeyB);
                          setPairKeyB(pairKeyA);
                        }}
                        aria-label="تبديل الكلمتين"
                        className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      </button>

                      <select
                        aria-label="الكلمة الثانية للمقارنة الثنائية"
                        value={pairKeyB}
                        onChange={e => {
                          const nextB = e.target.value;
                          if (nextB === pairKeyA) {
                            setPairKeyA(pairKeyB);
                          }
                          setPairKeyB(nextB);
                        }}
                        className="px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-semibold text-[#0F1419] dark:text-[#F4F0E7]"
                      >
                        {groupAnalysis.items.map(item => (
                          <option key={item.key} value={item.key}>
                            {item.key} ({item.count.toLocaleString('en-US')})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {activePairAnalysis && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div className="rounded-[5px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FAF8F2] dark:bg-[#172322] p-3 space-y-0.5">
                          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            الكلمة الأولى
                          </div>
                          <div className="flex items-baseline gap-2">
                            <span className="font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7]">
                              {activePairAnalysis.wordA.key}
                            </span>
                            <span className="font-mono tabular-nums font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                              {activePairAnalysis.wordA.count.toLocaleString('en-US')}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                            {activePairAnalysis.shareAPercentOfPair.toFixed(2)}% من مجموع الزوج
                          </div>
                        </div>

                        <div className="rounded-[5px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FAF8F2] dark:bg-[#172322] p-3 space-y-0.5">
                          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            الكلمة الثانية
                          </div>
                          <div className="flex items-baseline gap-2">
                            <span className="font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7]">
                              {activePairAnalysis.wordB.key}
                            </span>
                            <span className="font-mono tabular-nums font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                              {activePairAnalysis.wordB.count.toLocaleString('en-US')}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                            {activePairAnalysis.shareBPercentOfPair.toFixed(2)}% من مجموع الزوج
                          </div>
                        </div>

                        <div className="rounded-[5px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FAF8F2] dark:bg-[#172322] p-3 space-y-0.5">
                          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            الفرق المطلق
                          </div>
                          <div className="font-mono tabular-nums font-bold text-base text-[#0F1419] dark:text-[#F4F0E7]">
                            {activePairAnalysis.absoluteDifference.toLocaleString('en-US')}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                            النسبة المختزلة:{' '}
                            <span dir="ltr">
                              {activePairAnalysis.exactRelation.numerator} :{' '}
                              {activePairAnalysis.exactRelation.denominator}
                            </span>{' '}
                            (ق.م.أ = {activePairAnalysis.exactRelation.gcd.toLocaleString('en-US')})
                          </div>
                        </div>

                        <div className="rounded-[5px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FAF8F2] dark:bg-[#172322] p-3 space-y-0.5">
                          <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            معامل التكرار (نسبة الأولى إلى الثانية)
                          </div>
                          <div className="font-mono tabular-nums font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                            {activePairAnalysis.ratioAToB !== null
                              ? `×${activePairAnalysis.ratioAToB.toFixed(4)}`
                              : '—'}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                            المقابل (الثانية ÷ الأولى):{' '}
                            {activePairAnalysis.ratioBToA !== null
                              ? `×${activePairAnalysis.ratioBToA.toFixed(4)}`
                              : '—'}
                          </div>
                        </div>
                      </div>

                      {/* نتيجة اختبار العلاقة العددية الدقيقة */}
                      <div
                        className={`rounded-[6px] border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                          activePairAnalysis.exactRelation.isExact
                            ? 'border-[#1A5C5C]/40 bg-[#E8F1EF]/70 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                            : 'border-[#E8E2D6] dark:border-[#23302D] bg-[#FAF8F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        <div>
                          <span className="font-bold">
                            تصنيف العلاقة العددية الدقيقة:{' '}
                          </span>
                          <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                            {activePairAnalysis.exactRelation.labelAr}
                          </span>
                        </div>
                        {activePairAnalysis.exactRelation.formulaAr && (
                          <span className="font-mono tabular-nums font-semibold" dir="ltr">
                            {activePairAnalysis.exactRelation.formulaAr}
                          </span>
                        )}
                      </div>

                      {/* تنبيه منفصل للتقارب العددي غير الدقيق دون خلطه بالعلاقة الصحيحة */}
                      {activePairAnalysis.proximity && (
                        <div className="rounded-[6px] border border-[#B45309]/40 bg-[#FBF7EF] dark:bg-[#262118] p-3 text-xs flex items-start gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                          <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-[#F59E0B] shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <div className="font-bold text-[#B45309] dark:text-[#F59E0B]">
                              ملاحظة تقارب عددي (غير دقيق — لا يُعد علاقة صحيحة):
                            </div>
                            <div>
                              {activePairAnalysis.proximity.labelAr} (نسبة الانحراف:{' '}
                              <span className="font-mono tabular-nums">
                                {activePairAnalysis.proximity.relativeErrorPct}%
                              </span>
                              ).
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* تفاصيل النتيجة المختارة */}
          {selectedEntry && (
            <section
              className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-5"
              aria-label="تفاصيل الكلمة المطابقة"
            >
              {/* الترويسة: اللفظ الأصلي والتكرار الإجمالي */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E8E2D6] dark:border-[#23302D]">
                <div className="space-y-1">
                  <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                    اللفظ القرآني الأصلي · المفتاح الإحصائي ({levelLabel}):{' '}
                    <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      {selectedEntry.key}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-3 flex-wrap">
                    <span className="text-3xl font-quran text-[#0F1419] dark:text-[#F4F0E7]">
                      {selectedEntry.primaryOriginalForm}
                    </span>
                    <span className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                      التكرار الإجمالي لهذه الكلمة:{' '}
                      {selectedEntry.repositoryTotalCount.toLocaleString('en-US')}
                    </span>
                    {selectedEntry.matchedCount !== selectedEntry.repositoryTotalCount && (
                      <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        (المطابق للاستعلام: {selectedEntry.matchedCount.toLocaleString('en-US')})
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedWordKey(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>إغلاق التفاصيل</span>
                </button>
              </div>

              {/* الصيغ الأصلية المرتبطة بها في المستودع */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  الصيغ الأصلية المرتبطة بها في المستودع (
                  {selectedEntry.record.rawForms.length.toLocaleString('en-US')})
                </h4>

                {selectedEntry.record.isMergedCollision && (
                  <div className="p-3 rounded-[6px] border border-[#B45309]/40 bg-[#FBF7EF] dark:bg-[#262118] text-xs text-[#0F1419] dark:text-[#F4F0E7] space-y-1">
                    <div className="font-bold text-[#B45309] dark:text-[#F59E0B]">
                      تضم هذه المفردة الإملائية {selectedEntry.record.graphicVariants.length} صيغ رسومية في المستودع:
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {selectedEntry.record.graphicVariants.map(v => (
                        <span key={v.graphicKey} className="inline-flex items-baseline gap-1">
                          <span className="font-quran text-sm">{v.graphicKey}</span>
                          <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            ({v.count.toLocaleString('en-US')})
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {selectedEntry.record.rawForms.map(rf => (
                    <div
                      key={rf.rawText}
                      className="px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#121C1B] inline-flex items-baseline gap-1.5"
                    >
                      <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
                        {rf.rawText}
                      </span>
                      <span className="font-mono tabular-nums text-xs text-[#53605E] dark:text-[#B7C1BC]">
                        ({rf.count.toLocaleString('en-US')})
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* جدول السور والآيات وموضع الكلمة داخل الآية */}
              <div className="space-y-3 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    مواضع الورود المطابقة في القرآن (
                    {selectedEntry.matchedOccurrences.length.toLocaleString('en-US')} موضع)
                  </h4>

                  {totalOccPages > 1 && (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setOccurrencesPage(p => Math.max(1, p - 1))}
                        disabled={safeOccPage <= 1}
                        className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        aria-label="الصفحة السابقة"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        صفحة {safeOccPage.toLocaleString('en-US')} من{' '}
                        {totalOccPages.toLocaleString('en-US')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOccurrencesPage(p => Math.min(totalOccPages, p + 1))}
                        disabled={safeOccPage >= totalOccPages}
                        className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        aria-label="الصفحة التالية"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">#</th>
                        <th className="py-2 px-3 font-semibold">السورة</th>
                        <th className="py-2 px-3 font-semibold">الآية</th>
                        <th className="py-2 px-3 font-semibold">ترتيب الكلمة داخل الآية</th>
                        <th className="py-2 px-3 font-semibold">اللفظ القرآني الأصلي</th>
                        {onOpenInReader && (
                          <th className="py-2 px-3 font-semibold">قارئ المصحف</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                      {pagedOccurrences.map((occ, idx) => {
                        const rowNumber =
                          (safeOccPage - 1) * OCCURRENCES_PAGE_SIZE + idx + 1;
                        const sName = surahNamesMap.get(occ.surah);
                        return (
                          <tr
                            key={occ.id}
                            className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/60"
                          >
                            <td className="py-2 px-3 font-mono tabular-nums text-[#7B8885]">
                              {rowNumber.toLocaleString('en-US')}
                            </td>
                            <td className="py-2 px-3 text-[#0F1419] dark:text-[#F4F0E7]">
                              {sName ? `${sName} (${occ.surah})` : `سورة ${occ.surah}`}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                              {occ.ayah.toLocaleString('en-US')}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                              {occ.wordIndex.toLocaleString('en-US')}
                            </td>
                            <td className="py-2 px-3 font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                              {occ.rawText}
                            </td>
                            {onOpenInReader && (
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() => onOpenInReader(occ.surah, occ.ayah)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  <span>فتح الآية في قارئ المصحف</span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
