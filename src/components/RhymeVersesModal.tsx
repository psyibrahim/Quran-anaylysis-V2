import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Search,
  Copy,
  Check,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Music,
  Filter,
  ChevronRight,
  ChevronLeft
} from 'lucide-react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import { ARABIC_LETTER_NAMES, formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, HighlightSpanInput, mapWhitespaceTokens, parseSearchQuery } from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import {
  getMatchingAyahsForRhyme,
  RhymeFilterCriteria,
  MatchedRhymeAyah
} from '../utils/verseEndings';
import { Level1StandardConfig } from '../types/verseEndingsStandards';
import {
  classifyLevel1VerseEnding,
  filterAyahsByLevel1Category,
  getAyahFeatures
} from '../utils/verseEndingsLevel1Engine';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { Modal } from './overlay/Modal';

export interface RhymeVersesModalProps {
  isOpen: boolean;
  onClose: () => void;
  rhymeTitle: string;
  rhymeValue: string;
  rhymeType?: 'pattern' | 'ending' | 'letter' | 'level1_custom' | 'level1_subkey';
  level1Config?: Level1StandardConfig;
  scope?: 'surah' | 'corpus';
  surahNumber: number;
  surahName?: string;
  expectedCount?: number;
  expectedPercentage?: number;
  onOpenInReader?: (surahNumber: number) => void;
}

const PAGE_SIZE = 30;

export const RhymeVersesModal: React.FC<RhymeVersesModalProps> = ({
  isOpen,
  onClose,
  rhymeTitle,
  rhymeValue,
  rhymeType = 'pattern',
  level1Config,
  scope,
  surahNumber,
  surahName: fallbackSurahName,
  expectedPercentage,
  onOpenInReader,
}) => {
  const { corpus, activeMushaf } = useQuranCorpus();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const effectiveScope: 'surah' | 'corpus' = scope || (surahNumber === 0 ? 'corpus' : 'surah');

  const unifiedSearch = useUnifiedSearchState('orthographic');
  const searchEngine = useMemo(() => getSharedSearchEngine(), []);

  const [activeSubFilter, setActiveSubFilter] = useState<string>('الكل');
  const [selectedSurahFilter, setSelectedSurahFilter] = useState<number | 'all'>('all');
  const [internalSearch, setInternalSearch] = useState<string>('');
  const debouncedInternalSearch = useDebouncedValue(internalSearch, 250);
  const activeInternalSearch = internalSearch ? debouncedInternalSearch : '';
  const [fontSize, setFontSize] = useState<number>(22);
  const [copiedAyahKey, setCopiedAyahKey] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    if (isOpen) {
      setActiveSubFilter('الكل');
      setSelectedSurahFilter('all');
      setInternalSearch('');
      setCopiedAyahKey(null);
      setCurrentPage(1);
    }
  }, [isOpen, rhymeValue, surahNumber, effectiveScope]);

  const currentSurah = useMemo(() => {
    if (effectiveScope === 'corpus') return undefined;
    return corpus.find(s => s.number === surahNumber);
  }, [corpus, surahNumber, effectiveScope]);

  const surahDisplayName = effectiveScope === 'corpus'
    ? 'المصحف الكامل (114 سورة)'
    : (currentSurah?.name || fallbackSurahName || `سورة ${surahNumber}`);

  const totalScopeVerses = useMemo(() => {
    if (effectiveScope === 'corpus') {
      return corpus.reduce((acc, s) => acc + (s.ayahs?.length || 0), 0);
    }
    return currentSurah?.ayahs?.length || 0;
  }, [effectiveScope, corpus, currentSurah]);

  const isCustomLevel1Mode = Boolean(level1Config && (rhymeType === 'level1_custom' || rhymeType === 'letter'));

  const baseCriteria: RhymeFilterCriteria = useMemo(() => ({
    type: rhymeType === 'level1_custom' || rhymeType === 'level1_subkey' ? 'letter' : rhymeType,
    value: rhymeValue,
    subValue: effectiveScope === 'corpus' ? 'الكل' : activeSubFilter
  }), [rhymeType, rhymeValue, activeSubFilter, effectiveScope]);

  const { matchedAyahs, subVariants, corpusSurahCounts } = useMemo(() => {
    if (!rhymeValue) {
      return {
        matchedAyahs: [] as MatchedRhymeAyah[],
        subVariants: [] as { label: string; count: number }[],
        corpusSurahCounts: [] as { surahNumber: number; surahName: string; count: number }[]
      };
    }

    if (effectiveScope === 'corpus') {
      const allMatches: (MatchedRhymeAyah & { subKey?: string })[] = [];
      const corpusEndingCounts: Record<string, number> = {};

      for (const s of corpus) {
        const res =
          isCustomLevel1Mode && level1Config
            ? filterAyahsByLevel1Category(s.ayahs || [], level1Config, rhymeValue)
            : getMatchingAyahsForRhyme(s.ayahs || [], baseCriteria);
        for (const item of res.matchedAyahs) {
          const subVariantKey = (item as { subKey?: string }).subKey || item.rhymeEnding;
          allMatches.push({
            ...item,
            surahNumber: s.number,
            surahName: s.name
          });
          corpusEndingCounts[subVariantKey] = (corpusEndingCounts[subVariantKey] || 0) + 1;
        }
      }

      let corpusSubVariants: { label: string; count: number }[] = [];
      if (rhymeType === 'letter' || rhymeType === 'level1_custom') {
        const entries = Object.entries(corpusEndingCounts).filter(([, cnt]) => cnt > 0);
        if (entries.length > 1) {
          corpusSubVariants = [
            { label: 'الكل', count: allMatches.length },
            ...entries
              .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
              .map(([ending, count]) => ({ label: ending, count }))
          ];
        }
      }

      const activeMatches = activeSubFilter && activeSubFilter !== 'الكل'
        ? allMatches.filter(item => (item.subKey || item.rhymeEnding) === activeSubFilter)
        : allMatches;

      const surahMap = new Map<number, { surahNumber: number; surahName: string; count: number }>();
      for (const item of activeMatches) {
        const sNum = item.surahNumber || 0;
        const prev = surahMap.get(sNum);
        if (prev) prev.count++;
        else surahMap.set(sNum, { surahNumber: sNum, surahName: item.surahName || '', count: 1 });
      }

      return {
        matchedAyahs: activeMatches,
        subVariants: corpusSubVariants,
        corpusSurahCounts: Array.from(surahMap.values()).sort((a, b) => a.surahNumber - b.surahNumber)
      };
    }

    if (!currentSurah || !currentSurah.ayahs) {
      return {
        matchedAyahs: [] as MatchedRhymeAyah[],
        subVariants: [] as { label: string; count: number }[],
        corpusSurahCounts: [] as { surahNumber: number; surahName: string; count: number }[]
      };
    }

    if (rhymeType === 'level1_subkey' && level1Config) {
      const subMatches: MatchedRhymeAyah[] = [];
      for (const ayah of currentSurah.ayahs) {
        const classified = classifyLevel1VerseEnding(getAyahFeatures(ayah), level1Config);
        if (classified.subKey === rhymeValue) {
          subMatches.push({
            ayah,
            lastWord: classified.lastWord,
            rawLastWord: classified.rawLastWord,
            rhymeEnding: classified.subKey,
            rhymeLetter: classified.parentGroup,
            rhymeLetterName: ARABIC_LETTER_NAMES[classified.parentGroup] || classified.parentGroup,
            harakah: classified.harakah,
            surahNumber: currentSurah.number,
            surahName: currentSurah.name
          });
        }
      }
      return {
        matchedAyahs: subMatches,
        subVariants: [] as { label: string; count: number }[],
        corpusSurahCounts: [] as { surahNumber: number; surahName: string; count: number }[]
      };
    }

    const res =
      isCustomLevel1Mode && level1Config
        ? filterAyahsByLevel1Category(currentSurah.ayahs, level1Config, rhymeValue, activeSubFilter)
        : getMatchingAyahsForRhyme(currentSurah.ayahs, baseCriteria);
    return {
      matchedAyahs: res.matchedAyahs.map(item => ({
        ...item,
        surahNumber: currentSurah.number,
        surahName: currentSurah.name
      })),
      subVariants: res.subVariants,
      corpusSurahCounts: [] as { surahNumber: number; surahName: string; count: number }[]
    };
  }, [effectiveScope, corpus, currentSurah, baseCriteria, rhymeValue, rhymeType, activeSubFilter, isCustomLevel1Mode, level1Config]);

  const filteredAyahs = useMemo(() => {
    let base = matchedAyahs;
    if (effectiveScope === 'corpus' && selectedSurahFilter !== 'all') {
      base = base.filter(item => item.surahNumber === selectedSurahFilter);
    }

    const q = activeInternalSearch.trim();
    if (!q) return base;

    if (/^\d+$/.test(q)) {
      return base.filter(item => String(item.ayah.numberInSurah).includes(q));
    }

    const parsedInternal = parseSearchQuery(q);
    if (parsedInternal.kind === 'invalid') {
      return [];
    }

    return base.filter(item => {
      const text = item.ayah.textUthmani || item.ayah.textSimple || '';
      return searchEngine.isTextMatch(text, q, {
        mode: unifiedSearch.searchMode,
        orthographicRules: unifiedSearch.orthographicRules,
        mushafRasmRules: unifiedSearch.mushafRasmRules,
      });
    });
  }, [
    matchedAyahs,
    effectiveScope,
    selectedSurahFilter,
    activeInternalSearch,
    searchEngine,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeInternalSearch, activeSubFilter, selectedSurahFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAyahs.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAyahs = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAyahs.slice(start, start + PAGE_SIZE);
  }, [filteredAyahs, safePage]);

  const internalSearchParsed = useMemo(() => {
    const q = internalSearch.trim();
    if (!q || /^\d+$/.test(q)) return null;
    return parseSearchQuery(q);
  }, [internalSearch]);

  const matchCount = matchedAyahs.length;
  const matchPercentage = totalScopeVerses > 0
    ? Number(((matchCount / totalScopeVerses) * 100).toFixed(effectiveScope === 'corpus' ? 2 : 1))
    : (expectedPercentage || 0);

  const handleCopyAyah = (item: MatchedRhymeAyah) => {
    const ayah = item.ayah;
    const sName = item.surahName || surahDisplayName;
    const textToCopy = `${ayah.textUthmani || ayah.textSimple} [${sName}: ${ayah.numberInSurah}]`;
    navigator.clipboard.writeText(textToCopy);
    const key = `${item.surahNumber || surahNumber}:${ayah.numberInSurah}`;
    setCopiedAyahKey(key);
    setTimeout(() => setCopiedAyahKey(null), 2000);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="4xl"
      ariaLabel={`شواهد فاصلة ${rhymeTitle || rhymeValue} في ${surahDisplayName}`}
      className={isLight ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'}
    >
      {/* Modal Header */}
      <div className={`p-3.5 sm:p-5 border-b shrink-0 transition-colors ${
        isLight
          ? 'bg-[#FBF9F2] border-[#DED8C9]'
          : 'bg-[#162322] border-[#33433F]'
      }`}>
        <div className="flex items-start justify-between gap-3">
          {/* Rhyme & Scope Identity */}
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 shrink-0 mt-0.5">
              <Music className="w-5 h-5" />
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono text-[#53605E] dark:text-[#A8BCB9]">
                  {rhymeType === 'level1_custom' || rhymeType === 'level1_subkey'
                    ? 'المستوى الأول (المعيار النشط):'
                    : rhymeType === 'letter'
                      ? 'المستوى الأول (حرف الروي):'
                      : 'المستوى الثاني (النهاية الصوتية):'}
                </span>
                <span className="px-2.5 py-0.5 rounded-md font-heading font-bold text-base bg-[#1A5C5C] text-white shadow-xs">
                  {rhymeTitle || rhymeValue}
                </span>
                <span className="px-2 py-0.5 rounded-md text-xs font-bold border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                  {effectiveScope === 'corpus' ? surahDisplayName : formatSurahName(surahDisplayName)}
                </span>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  {activeMushaf === 'madani' ? 'مصحف ورش (العد المدني)' : 'مصحف حفص (العد الكوفي)'}
                </span>
              </div>

              <div className="flex items-center gap-2 mt-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono flex-wrap">
                <span>الإجمالي في النطاق: <strong>{totalScopeVerses.toLocaleString('en-US')} آية</strong></span>
                <span>•</span>
                <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                  المطابقة: {matchCount.toLocaleString('en-US')} آية ({matchPercentage}%)
                </span>
                {effectiveScope === 'corpus' && corpusSurahCounts.length > 0 && (
                  <>
                    <span>•</span>
                    <span>في {corpusSurahCounts.length} سورة</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Top Action Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className={`hidden sm:flex items-center px-1.5 py-0.5 rounded-lg border text-xs ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#101817] border-[#33433F]'
            }`}>
              <button
                type="button"
                onClick={() => setFontSize(s => Math.max(16, s - 2))}
                disabled={fontSize <= 16}
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30 transition-colors cursor-pointer"
                title="تصغير خط الآيات"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold w-5 text-center">{fontSize}</span>
              <button
                type="button"
                onClick={() => setFontSize(s => Math.min(32, s + 2))}
                disabled={fontSize >= 32}
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-30 transition-colors cursor-pointer"
                title="تكبير خط الآيات"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isLight
                  ? 'border-[#DED8C9] hover:bg-[#EFECE2] text-[#53605E]'
                  : 'border-[#33433F] hover:bg-[#1E2D2C] text-[#A8BCB9]'
              }`}
              title="إغلاق النافذة (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters & Search Toolbar */}
        <div className="mt-3.5 pt-3 border-t border-[#DED8C9]/80 dark:border-[#33433F]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {effectiveScope === 'corpus' && corpusSurahCounts.length > 1 && (
              <select
                value={selectedSurahFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedSurahFilter(val === 'all' ? 'all' : Number(val));
                }}
                aria-label="تصفية المواضع حسب السورة"
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border outline-none cursor-pointer ${
                  isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    : 'bg-[#101817] border-[#33433F] text-[#F4F0E7]'
                }`}
              >
                <option value="all">كل السور ({corpusSurahCounts.length})</option>
                {corpusSurahCounts.map(sc => (
                  <option key={sc.surahNumber} value={sc.surahNumber}>
                    {sc.surahNumber}. {formatSurahName(sc.surahName)} ({sc.count})
                  </option>
                ))}
              </select>
            )}

            {subVariants.length > 1 && subVariants.map((variant) => {
              const isSelected = activeSubFilter === variant.label;
              return (
                <button
                  key={variant.label}
                  type="button"
                  onClick={() => setActiveSubFilter(variant.label)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] shadow-xs'
                      : isLight
                        ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                        : 'bg-[#121C1B] hover:bg-[#1E2D2C] border-[#33433F] text-[#A8BCB9]'
                  }`}
                >
                  <span>{variant.label}</span>
                  <span className={`text-[10px] px-1 rounded-full ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-black/10 dark:bg-white/10 text-inherit'
                  }`}>
                    {variant.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Search in Filtered Verses */}
          <div className="relative min-w-[220px]">
            <input
              type="text"
              value={internalSearch}
              onChange={(e) => setInternalSearch(e.target.value)}
              placeholder="ابحث بكلمة أو عبارة أو ( / ) أو رقم الآية..."
              className={`w-full px-3 py-1.5 pl-8 rounded-lg text-xs border outline-none font-sans-arabic transition-colors ${
                isLight
                  ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] placeholder-[#7B8885] focus:border-[#1A5C5C]'
                  : 'bg-[#101817] border-[#33433F] text-[#F4F0E7] placeholder-[#6F7F7B] focus:border-[#79A9A0]'
              }`}
            />
            <Search className="w-3.5 h-3.5 text-[#8C9895] absolute left-2.5 top-2.5" />
          </div>
        </div>

        {internalSearchParsed?.kind === 'invalid' && (
          <p className="mt-2 text-[11px] font-sans-arabic text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-2.5 py-1">
            {internalSearchParsed.error}
          </p>
        )}

        <div className="mt-2.5">
          <SearchModeControl
            compact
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
            onInsertRasmChar={(ch) => setInternalSearch(prev => prev + ch)}
          />
        </div>
      </div>

      {/* Pagination Bar if needed */}
      {filteredAyahs.length > PAGE_SIZE && (
        <div className={`px-4 sm:px-6 py-2 border-b flex items-center justify-between gap-2 text-xs font-mono ${
          isLight ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]' : 'bg-[#101817] border-[#33433F] text-[#A8BCB9]'
        }`}>
          <span>
            عرض {((safePage - 1) * PAGE_SIZE) + 1}–{Math.min(safePage * PAGE_SIZE, filteredAyahs.length)} من أصل {filteredAyahs.length.toLocaleString('en-US')} آية
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="px-2 py-1 rounded border border-current/25 disabled:opacity-35 cursor-pointer flex items-center gap-1"
            >
              <ChevronRight className="w-3.5 h-3.5" />
              <span>السابق</span>
            </button>
            <span className="px-2 font-bold">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              className="px-2 py-1 rounded border border-current/25 disabled:opacity-35 cursor-pointer flex items-center gap-1"
            >
              <span>التالي</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Modal Body: Scrollable Verses List */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5">
        {paginatedAyahs.length === 0 ? (
          <div className="py-16 text-center text-sm font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] space-y-2">
            <div className="w-12 h-12 rounded-full bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] flex items-center justify-center mx-auto mb-3">
              <Filter className="w-6 h-6" />
            </div>
            <p className="font-bold text-base text-[#0F1419] dark:text-[#F4F0E7]">
              لم يتم العثور على آيات مطابقة
            </p>
            <p className="text-xs max-w-sm mx-auto leading-relaxed">
              لا توجد آيات مطابقة لهذه الفاصلة أو لمعايير البحث الحالية في {effectiveScope === 'corpus' ? surahDisplayName : formatSurahName(surahDisplayName)}.
            </p>
          </div>
        ) : (
          paginatedAyahs.map((item) => {
            const ayah = item.ayah;
            const itemSurahNum = item.surahNumber || surahNumber;
            const itemSurahName = item.surahName || surahDisplayName;
            const ayahKey = `${itemSurahNum}:${ayah.numberInSurah}`;
            const isCopied = copiedAyahKey === ayahKey;
            const textUthmani = ayah.textUthmani || ayah.textSimple || '';

            const mappedTokens = mapWhitespaceTokens(textUthmani);
            const tokens = mappedTokens.map(t => t.text);
            const lastTokenIdx = tokens.length - 1;
            let internalSpans: HighlightSpanInput[] = [];
            if (activeInternalSearch.trim() && !/^\d+$/.test(activeInternalSearch.trim())) {
              internalSpans = searchEngine.findMatchesInText(textUthmani, activeInternalSearch, {
                mode: unifiedSearch.searchMode,
                orthographicRules: unifiedSearch.orthographicRules,
                mushafRasmRules: unifiedSearch.mushafRasmRules,
              });
            }

            return (
              <div
                key={ayahKey}
                className={`p-3.5 sm:p-4 rounded-xl border transition-all ${
                  isLight
                    ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]/50 hover:shadow-xs'
                    : 'bg-[#152221] border-[#33433F] hover:border-[#79A9A0]/50 hover:shadow-xs'
                }`}
              >
                {/* Verse Meta Row */}
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#DED8C9]/60 dark:border-[#33433F]/60 text-xs font-mono flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-1.5 min-w-6 h-6 rounded-md bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 font-bold flex items-center justify-center text-xs">
                      {effectiveScope === 'corpus' ? `${itemSurahNum}:${ayah.numberInSurah}` : ayah.numberInSurah}
                    </span>
                    <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      {effectiveScope === 'corpus' ? `${formatSurahName(itemSurahName)} • الآية ${ayah.numberInSurah}` : `الآية ${ayah.numberInSurah}`}
                    </span>
                    <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                      (الجزء {ayah.juz} • الصفحة {ayah.page})
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25">
                      {item.rhymeEnding}
                    </span>
                    {item.harakah && (
                      <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] bg-[#F7F4EA] dark:bg-[#1E2D2C] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]">
                        الضبط: {item.harakah}
                      </span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyAyah(item)}
                      className={`px-2 py-1 rounded-md border text-xs flex items-center gap-1 transition-colors cursor-pointer ${
                        isCopied
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : isLight
                            ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] text-[#53605E]'
                            : 'bg-[#101817] hover:bg-[#1E2D2C] border-[#33433F] text-[#A8BCB9]'
                      }`}
                      title="نسخ نص الآية"
                    >
                      {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span className="text-[10px] hidden xs:inline">{isCopied ? 'تم النسخ' : 'نسخ'}</span>
                    </button>

                    {onOpenInReader && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenInReader(itemSurahNum);
                        }}
                        className={`px-2 py-1 rounded-md border text-xs flex items-center gap-1 transition-colors cursor-pointer ${
                          isLight
                            ? 'bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 border-[#1A5C5C]/30 text-[#1A5C5C]'
                            : 'bg-[#1A5C5C]/25 hover:bg-[#1A5C5C]/40 border-[#1A5C5C]/40 text-[#79A9A0]'
                        }`}
                        title="فتح السورة في القارئ القرآني"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="text-[10px] hidden xs:inline">في القارئ</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Full Quranic Text */}
                <div
                  className="font-quran leading-[2.2] sm:leading-[2.4] text-right select-text"
                  style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                >
                  {tokens.map((word, wIdx) => {
                    const isLastWord = wIdx === lastTokenIdx;
                    const tokSpan = mappedTokens[wIdx];
                    const tokenInternalSpans = tokSpan && internalSpans.length > 0
                      ? internalSpans
                          .filter(sp => sp.rawStart < tokSpan.endOffset && sp.rawEnd > tokSpan.startOffset)
                          .map(sp => ({
                            rawStart: Math.max(0, sp.rawStart - tokSpan.startOffset),
                            rawEnd: Math.min(word.length, sp.rawEnd - tokSpan.startOffset),
                            term: sp.term,
                            termIndex: sp.termIndex,
                          }))
                          .filter(sp => sp.rawEnd > sp.rawStart)
                      : [];
                    const isSearchHit = tokenInternalSpans.length > 0;
                    if (isLastWord) {
                      return (
                        <span
                          key={wIdx}
                          className={`inline-block px-1.5 py-0.5 mx-0.5 rounded-md font-bold transition-all shadow-2xs ${
                            isLight
                              ? 'bg-[#1A5C5C]/15 text-[#1A5C5C] border border-[#1A5C5C]/30'
                              : 'bg-[#2B7470]/30 text-[#79A9A0] border border-[#2B7470]/50'
                          }`}
                          title={
                            isSearchHit
                              ? `مطابقة البحث • نمط الفاصلة: ${item.rhymeEnding || rhymeValue}`
                              : `نمط الفاصلة: ${item.rhymeEnding || rhymeValue}`
                          }
                        >
                          {isSearchHit ? (
                            <HighlightedQuranText text={word} spans={tokenInternalSpans} />
                          ) : (
                            word
                          )}
                        </span>
                      );
                    }
                    if (isSearchHit) {
                      return (
                        <React.Fragment key={wIdx}>
                          <HighlightedQuranText text={word} spans={tokenInternalSpans} />
                          {wIdx < tokens.length - 1 ? ' ' : ''}
                        </React.Fragment>
                      );
                    }
                    return <span key={wIdx}>{word} </span>;
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Footer */}
      <div className={`p-3 sm:p-3.5 px-3.5 sm:px-5 border-t shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs font-mono transition-colors ${
        isLight
          ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#7B8885]'
          : 'bg-[#162322] border-[#33433F] text-[#8B9B96]'
      }`}>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
          <span className="text-xs">بيانات القرآن المعتمدة للرواية النشطة ({activeMushaf === 'madani' ? 'ورش' : 'حفص'})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 rounded-md bg-[#1A5C5C] hover:bg-[#206561] text-white font-sans-arabic font-bold text-xs transition-colors cursor-pointer shrink-0 mr-auto sm:mr-0"
        >
          إغلاق
        </button>
      </div>
    </Modal>
  );
};

export default RhymeVersesModal;
