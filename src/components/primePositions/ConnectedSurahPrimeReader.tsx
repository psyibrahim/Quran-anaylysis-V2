import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Eye, Hash, MapPin } from 'lucide-react';
import { IndexedVerse, IndexedWord, QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  PrimeCoordinateMode,
  PrimeVerseItem,
  PrimeWordItem,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { getSharedSearchEngine, SearchOptions } from '../../search';
import { useUnifiedSearchState } from '../../hooks/useUnifiedSearchState';
import { VerseNumberMedallion } from '../ui/VerseNumberMedallion';

interface ConnectedSurahPrimeReaderProps {
  mode: 'words' | 'verses';
  index: QuranicPositionIndex;
  surahNumber: number;
  coordinateMode: PrimeCoordinateMode;
  primeWords?: PrimeWordItem[];
  primeVerses?: PrimeVerseItem[];
  activeFilterQuery?: string;
  onSurahChange?: (surahNumber: number) => void;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
  initialShowAllCoordinates?: boolean;
  initialSelectedVerseGlobalIndex?: number | null;
  initialSelectedWordGlobalIndex?: number | null;
}

export function shouldShowPrimeCoordinateBadge(
  showAllCoordinates: boolean,
  selectedGlobalIndex: number | null,
  itemGlobalIndex: number
): boolean {
  return showAllCoordinates || selectedGlobalIndex === itemGlobalIndex;
}

export function toggleSelectedPrimeIndex(
  currentSelected: number | null,
  targetGlobalIndex: number
): number | null {
  return currentSelected === targetGlobalIndex ? null : targetGlobalIndex;
}

const BASMALAH_TEXT = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

export const ConnectedSurahPrimeReader: React.FC<ConnectedSurahPrimeReaderProps> = ({
  mode,
  index,
  surahNumber,
  coordinateMode,
  primeWords = [],
  primeVerses = [],
  activeFilterQuery = '',
  onSurahChange,
  onOpenInReader,
  initialShowAllCoordinates = false,
  initialSelectedVerseGlobalIndex = null,
  initialSelectedWordGlobalIndex = null,
}) => {
  const [fontSize, setFontSize] = useState<number>(22);
  const [showAllCoordinates, setShowAllCoordinates] = useState<boolean>(initialShowAllCoordinates);
  const [selectedWordGlobalIndex, setSelectedWordGlobalIndex] = useState<number | null>(
    initialSelectedWordGlobalIndex
  );
  const [selectedVerseGlobalIndex, setSelectedVerseGlobalIndex] = useState<number | null>(
    initialSelectedVerseGlobalIndex
  );

  const bounds = useMemo(() => index.getSurahBounds(surahNumber), [index, surahNumber]);

  const surahVerses: IndexedVerse[] = useMemo(() => {
    if (!bounds) return [];
    return index.verses.slice(bounds.startVerse - 1, bounds.endVerse);
  }, [index, bounds]);

  const primeWordMap = useMemo(() => {
    const map = new Map<number, PrimeWordItem>();
    for (const item of primeWords) {
      if (item.word.surahNumber === surahNumber) {
        map.set(item.word.globalIndex, item);
      }
    }
    return map;
  }, [primeWords, surahNumber]);

  const primeVerseMap = useMemo(() => {
    const map = new Map<number, PrimeVerseItem>();
    for (const item of primeVerses) {
      if (item.verse.surahNumber === surahNumber) {
        map.set(item.verse.globalIndex, item);
      }
    }
    return map;
  }, [primeVerses, surahNumber]);

  const unifiedSearch = useUnifiedSearchState();
  const activeTextSearchOptions = useMemo<SearchOptions>(
    () =>
      unifiedSearch.searchMode === 'mushaf_rasm'
        ? {
            mode: 'mushaf_rasm',
            mushafRasmRules: unifiedSearch.mushafRasmRules,
            dotlessSearch: false,
          }
        : {
            mode: 'orthographic',
            orthographicRules: unifiedSearch.orthographicRules,
            dotlessSearch: false,
          },
    [
      unifiedSearch.searchMode,
      unifiedSearch.orthographicRules,
      unifiedSearch.mushafRasmRules,
    ]
  );

  const normalizedFilter = activeFilterQuery.trim();

  // Clear selected item when surah / coordinateMode / mode changes (keep showAllCoordinates independent)
  useEffect(() => {
    setSelectedWordGlobalIndex(null);
    setSelectedVerseGlobalIndex(null);
  }, [mode, surahNumber, coordinateMode]);

  const selectedWordItem =
    selectedWordGlobalIndex !== null ? primeWordMap.get(selectedWordGlobalIndex) ?? null : null;
  const selectedVerseItem =
    selectedVerseGlobalIndex !== null ? primeVerseMap.get(selectedVerseGlobalIndex) ?? null : null;

  const isWarsh = index.mushafType === 'madani';
  const quranFontClass = isWarsh ? 'font-quran-warsh' : 'font-quran-hafs';
  const mushafLabel = isWarsh
    ? 'مصحف ورش عن نافع (العد المدني)'
    : 'مصحف حفص عن عاصم (العد الكوفي)';

  const showOpeningBasmalah =
    surahNumber !== 9 && !(surahNumber === 1 && index.mushafType === 'kufi');

  const matchesActiveFilterWord = (item: PrimeWordItem): boolean => {
    if (!normalizedFilter) return false;
    if (/^\d+$/.test(normalizedFilter)) {
      const n = parseInt(normalizedFilter, 10);
      return (
        item.localPosition === n ||
        item.globalPosition === n ||
        item.verse.verseNumberInSurah === n
      );
    }
    const engine = getSharedSearchEngine();
    return (
      engine.isTextMatch(item.word.token, activeFilterQuery, activeTextSearchOptions) ||
      engine.isTextMatch(item.word.normalizedText, activeFilterQuery, activeTextSearchOptions) ||
      engine.isTextMatch(item.word.canonicalText, activeFilterQuery, activeTextSearchOptions)
    );
  };

  const matchesActiveFilterVerse = (item: PrimeVerseItem): boolean => {
    if (!normalizedFilter) return false;
    if (/^\d+$/.test(normalizedFilter)) {
      const n = parseInt(normalizedFilter, 10);
      return item.localPosition === n || item.globalPosition === n;
    }
    return getSharedSearchEngine().isTextMatch(
      item.verse.textUthmani,
      activeFilterQuery,
      activeTextSearchOptions
    );
  };

  if (!bounds) {
    return (
      <div className="p-6 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-center text-sm text-[#162E2D] dark:text-[#B7C1BC]">
        تعذر العثور على بيانات السورة المحددة.
      </div>
    );
  }

  return (
    <div
      className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden"
      data-testid="connected-surah-reader"
    >
      {/* Connected Reader Header */}
      <div className="px-4 py-3.5 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold font-heading text-[#122B2A] dark:text-[#F4F0E7]">
              {formatSurahName(bounds.surahName)}
            </h3>
            <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-[4px] border border-[#C5A16A]/50 bg-[#FAF8F2] dark:bg-[#172322] text-[#8C6B37] dark:text-[#C5A16A]">
              عرض السورة متصلة · #{bounds.surahNumber}
            </span>
          </div>
          <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC] font-sans-arabic">
            {mushafLabel} ·{' '}
            <span className="font-mono tabular-nums">
              {bounds.totalVerses.toLocaleString()} آية ·{' '}
              {mode === 'words'
                ? `${primeWordMap.size.toLocaleString()} كلمة أولية (${coordinateMode === 'local' ? 'محلياً' : 'عاماً'}) من ${bounds.totalWords.toLocaleString()}`
                : `${primeVerseMap.size.toLocaleString()} آية أولية (${coordinateMode === 'local' ? 'محلياً' : 'عاماً'})`}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSurahChange && (
            <select
              value={surahNumber}
              onChange={(e) => onSurahChange(parseInt(e.target.value, 10))}
              aria-label="تغيير السورة في العرض المتصل"
              className="w-full sm:w-auto max-w-full px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
            >
              {index.surahBounds.map((b) => (
                <option key={b.surahNumber} value={b.surahNumber}>
                  {b.surahNumber}. {formatSurahName(b.surahName)}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            data-testid="toggle-all-coordinates-btn"
            aria-pressed={showAllCoordinates}
            onClick={() => setShowAllCoordinates((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-sans-arabic cursor-pointer transition-colors whitespace-nowrap ${
              showAllCoordinates
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
            }`}
          >
            <Hash className="w-3.5 h-3.5 shrink-0" />
            <span>{showAllCoordinates ? 'إخفاء الإحداثيات' : 'إظهار الإحداثيات'}</span>
          </button>

          <div className="inline-flex items-center p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-mono">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(18, s - 2))}
              className="px-2 py-1 text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#122B2A] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="تصغير خط السورة"
            >
              A-
            </button>
            <span className="px-1 text-[11px] font-bold text-[#122B2A] dark:text-[#F4F0E7] tabular-nums">
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(34, s + 2))}
              className="px-2 py-1 text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#122B2A] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="تكبير خط السورة"
            >
              A+
            </button>
          </div>
        </div>
      </div>

      {/* Selected Prime Element Inspector Strip */}
      <div className="px-4 py-3 sm:px-6 bg-[#FAF8F2] dark:bg-[#141F1E] border-b border-[#DED8C9] dark:border-[#33433F]">
        {mode === 'words' ? (
          selectedWordItem ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1 text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>الموضع المحدد:</span>
                </span>
                <span className={`${quranFontClass} text-xl text-[#122B2A] dark:text-[#F4F0E7] px-2 py-0.5 rounded-[4px] bg-[#F5F2E9] dark:bg-[#172322] border border-[#C5A16A]/50`}>
                  {selectedWordItem.word.token}
                </span>
                <span className="font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                  محلي #{selectedWordItem.localPosition.toLocaleString()}
                </span>
                <span className="text-[#C5A16A]">·</span>
                <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                  عام #{selectedWordItem.globalPosition.toLocaleString()}
                </span>
                <span className="text-[#C5A16A]">·</span>
                <span className="text-[#162E2D] dark:text-[#B7C1BC]">
                  الآية {selectedWordItem.verse.verseNumberInSurah} · {selectedWordItem.word.charCount} أحرف
                  (كلمة {selectedWordItem.word.indexInVerse} من {selectedWordItem.word.totalWordsInVerse})
                </span>
                <span className="text-[#C5A16A] hidden sm:inline">·</span>
                <span className="text-[#4D6260] dark:text-[#8B9B96]">{selectedWordItem.reasonText}</span>
              </div>

              <button
                type="button"
                onClick={() =>
                  onOpenInReader(
                    selectedWordItem.verse.surahNumber,
                    selectedWordItem.verse.verseNumberInSurah
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] text-[#FAF8F2] font-bold cursor-pointer transition-colors shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>فتح الآية في المصحف</span>
              </button>
            </div>
          ) : (
            <div className="text-xs text-[#4D6260] dark:text-[#8B9B96] flex items-center gap-2">
              <Eye className="w-3.5 h-3.5 text-[#1A5C5C] shrink-0" />
              <span>
                {primeWordMap.size > 0
                  ? 'انقر على أي كلمة مظللة لإظهار موضعها الأولي فوقها وعرض إحداثياتها.'
                  : `لا توجد كلمات ذات مواضع أولية في هذه السورة ضمن هذا الإحداثي (${coordinateMode === 'local' ? 'محلي' : 'عام'}).`}
              </span>
            </div>
          )
        ) : selectedVerseItem ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1 text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>الآية المحددة:</span>
              </span>
              <span className="font-mono tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                الآية #{selectedVerseItem.localPosition.toLocaleString()}
              </span>
              <span className="text-[#C5A16A]">·</span>
              <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                الموضع العام #{selectedVerseItem.globalPosition.toLocaleString()}
              </span>
              <span className="text-[#C5A16A]">·</span>
              <span className="font-mono tabular-nums text-[#162E2D] dark:text-[#B7C1BC]">
                {selectedVerseItem.verse.wordCount} كلمة / {selectedVerseItem.verse.charCount} حرفاً
              </span>
              <span className="text-[#C5A16A] hidden sm:inline">·</span>
              <span className="text-[#4D6260] dark:text-[#8B9B96]">{selectedVerseItem.reasonText}</span>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenInReader(
                  selectedVerseItem.verse.surahNumber,
                  selectedVerseItem.verse.verseNumberInSurah
                )
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] text-[#FAF8F2] font-bold cursor-pointer transition-colors shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>فتح في المصحف</span>
            </button>
          </div>
        ) : (
          <div className="text-xs text-[#4D6260] dark:text-[#8B9B96] flex items-center gap-2">
            <Eye className="w-3.5 h-3.5 text-[#1A5C5C] shrink-0" />
            <span>
              {primeVerseMap.size > 0
                ? 'انقر على أي آية مظللة لإظهار رقم موضعها فوقها وعرض إحداثياتها.'
                : `لا توجد آيات بمواضع أولية في هذه السورة ضمن هذا الإحداثي (${coordinateMode === 'local' ? 'محلي' : 'عام'}).`}
            </span>
          </div>
        )}
      </div>

      {/* Connected Reading Canvas */}
      <div className="p-4 pt-8 sm:p-8 sm:pt-10 bg-[#FAF8F2] dark:bg-[#101817]">
        {showOpeningBasmalah && (
          <div className="pb-5 mb-5 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 text-center space-y-1">
            <p className={`${quranFontClass} text-xl sm:text-2xl text-[#1A5C5C] dark:text-[#C5A16A] leading-relaxed`}>
              {BASMALAH_TEXT}
            </p>
            <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] font-sans-arabic">
              بسملة الافتتاح (لا تدخل في ترقيم مواضع السورة)
            </p>
          </div>
        )}

        <div
          dir="rtl"
          className={`${quranFontClass} text-justify text-right leading-[2.95] sm:leading-[3.2] text-[#122B2A] dark:text-[#F4F0E7]`}
          style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
        >
          {surahVerses.map((verse, vIdx) => {
            if (mode === 'verses') {
              const primeVerse = primeVerseMap.get(verse.globalIndex);
              const isSelected = Boolean(primeVerse && selectedVerseGlobalIndex === verse.globalIndex);
              const isFilterMatch = Boolean(primeVerse && matchesActiveFilterVerse(primeVerse));
              const showVerseBadge = Boolean(
                primeVerse &&
                  shouldShowPrimeCoordinateBadge(
                    showAllCoordinates,
                    selectedVerseGlobalIndex,
                    verse.globalIndex
                  )
              );
              const firstSpaceIdx = verse.textUthmani.indexOf(' ');
              const firstWord =
                firstSpaceIdx === -1
                  ? verse.textUthmani
                  : verse.textUthmani.slice(0, firstSpaceIdx);
              const restOfVerse =
                firstSpaceIdx === -1 ? '' : verse.textUthmani.slice(firstSpaceIdx);

              return (
                <React.Fragment key={verse.globalIndex}>
                  {vIdx > 0 ? ' ' : ''}
                  {primeVerse ? (
                    <span
                      role="button"
                      tabIndex={0}
                      data-testid={`prime-verse-span-${verse.globalIndex}`}
                      onClick={() =>
                        setSelectedVerseGlobalIndex((prev) =>
                          toggleSelectedPrimeIndex(prev, verse.globalIndex)
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedVerseGlobalIndex((prev) =>
                            toggleSelectedPrimeIndex(prev, verse.globalIndex)
                          );
                        }
                      }}
                      title={`${primeVerse.reasonText} · محلي #${primeVerse.localPosition} · عام #${primeVerse.globalPosition}`}
                      className={`inline box-decoration-clone rounded-[4px] px-1 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2]'
                          : isFilterMatch
                            ? 'bg-[#C5A16A]/35 text-[#122B2A] dark:text-[#F4F0E7] underline decoration-[#1A5C5C] decoration-2 underline-offset-[6px]'
                            : 'bg-[#1A5C5C]/12 dark:bg-[#2B7470]/25 hover:bg-[#1A5C5C]/22 text-[#122B2A] dark:text-[#F4F0E7] underline decoration-[#1A5C5C]/45 decoration-1 underline-offset-[6px]'
                      }`}
                    >
                      <span className="relative inline">
                        {showVerseBadge && (
                          <span
                            aria-hidden="true"
                            data-testid={`prime-coord-badge-${verse.globalIndex}`}
                            className={`pointer-events-none select-none absolute right-0 -top-[0.55em] z-10 inline-flex items-center leading-none font-mono font-bold text-[0.58em] tabular-nums px-[0.42em] py-[0.16em] rounded-[4px] whitespace-nowrap ${
                              isSelected
                                ? 'bg-[#122B2A] dark:bg-[#FAF8F2] text-[#FAF8F2] dark:text-[#122B2A] border border-[#C5A16A]'
                                : 'bg-[#F5F2E9] dark:bg-[#172322] text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/70'
                            }`}
                          >
                            #{primeVerse.matchedPosition}
                          </span>
                        )}
                        {firstWord}
                      </span>
                      {restOfVerse}
                    </span>
                  ) : (
                    <span>{verse.textUthmani}</span>
                  )}
                  <span className="inline-flex items-center leading-none mx-1.5 align-middle">
                    <VerseNumberMedallion
                      number={verse.verseNumberInSurah}
                      isHovered={isSelected}
                    />
                  </span>
                </React.Fragment>
              );
            }

            // mode === 'words': group words sharing orthographicWordIndex so analytical splits do not insert gaps
            const wordGroups: IndexedWord[][] = [];
            for (const w of verse.words) {
              const prevGroup = wordGroups[wordGroups.length - 1];
              if (
                prevGroup &&
                w.orthographicWordIndex !== undefined &&
                prevGroup[0].orthographicWordIndex === w.orthographicWordIndex
              ) {
                prevGroup.push(w);
              } else {
                wordGroups.push([w]);
              }
            }

            return (
              <React.Fragment key={verse.globalIndex}>
                {vIdx > 0 ? ' ' : ''}
                {wordGroups.map((grp, gIdx) => {
                  const isMultiPart = grp.length > 1;
                  return (
                    <React.Fragment key={`${verse.globalIndex}-g-${gIdx}`}>
                      {gIdx > 0 ? ' ' : ''}
                      {grp.map((w) => {
                        const primeWord = primeWordMap.get(w.globalIndex);
                        if (!primeWord) {
                          return <span key={w.globalIndex}>{w.token}</span>;
                        }
                        const isSelected = selectedWordGlobalIndex === w.globalIndex;
                        const isFilterMatch = matchesActiveFilterWord(primeWord);
                        const showWordBadge = shouldShowPrimeCoordinateBadge(
                          showAllCoordinates,
                          selectedWordGlobalIndex,
                          w.globalIndex
                        );
                        return (
                          <span
                            key={w.globalIndex}
                            role="button"
                            tabIndex={0}
                            data-testid={`prime-word-span-${w.globalIndex}`}
                            onClick={() =>
                              setSelectedWordGlobalIndex((prev) =>
                                toggleSelectedPrimeIndex(prev, w.globalIndex)
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedWordGlobalIndex((prev) =>
                                  toggleSelectedPrimeIndex(prev, w.globalIndex)
                                );
                              }
                            }}
                            title={`الآية ${verse.verseNumberInSurah} · محلي #${primeWord.localPosition} · عام #${primeWord.globalPosition} · ${primeWord.reasonText}`}
                            className={`relative inline box-decoration-clone rounded-[4px] ${
                              isMultiPart ? '' : 'px-0.5'
                            } cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2]'
                                : isFilterMatch
                                  ? 'bg-[#C5A16A]/35 text-[#122B2A] dark:text-[#F4F0E7] underline decoration-[#C5A16A] decoration-2 underline-offset-[6px]'
                                  : 'bg-[#1A5C5C]/12 dark:bg-[#2B7470]/25 hover:bg-[#1A5C5C]/22 text-[#122B2A] dark:text-[#F4F0E7] underline decoration-[#1A5C5C]/55 decoration-1 underline-offset-[6px]'
                            }`}
                          >
                            {showWordBadge && (
                              <span
                                aria-hidden="true"
                                data-testid={`prime-word-coord-badge-${w.globalIndex}`}
                                className={`pointer-events-none select-none absolute left-1/2 -translate-x-1/2 -top-[0.55em] z-10 inline-flex items-center leading-none font-mono font-bold text-[0.54em] tabular-nums px-[0.35em] py-[0.14em] rounded-[4px] whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-[#122B2A] dark:bg-[#FAF8F2] text-[#FAF8F2] dark:text-[#122B2A] border border-[#C5A16A]'
                                    : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/70'
                                }`}
                              >
                                #{primeWord.matchedPosition}
                              </span>
                            )}
                            {w.token}
                          </span>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
                <span className="inline-flex items-center leading-none mx-1.5 align-middle">
                  <VerseNumberMedallion number={verse.verseNumberInSurah} />
                </span>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Subtle Footer Legend */}
      <div className="px-4 py-2.5 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-t border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
        <span>
          {mode === 'words'
            ? 'انقر على أي كلمة مظللة لاستعراض موضعيها المحلي والعام وسبب أوليتها والانتقال إلى موضعها في المصحف.'
            : 'انقر على أي آية مظللة لاستعراض إحداثياتها الكاملة والانتقال إلى موضعها في المصحف.'}
        </span>
        <span className="font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
          {coordinateMode === 'local' ? 'ترقيم محلي داخل السورة' : 'ترقيم عام في المصحف'}
        </span>
      </div>
    </div>
  );
};
