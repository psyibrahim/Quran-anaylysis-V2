import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Eye, Hash, MapPin } from 'lucide-react';
import { IndexedVerse, IndexedWord, QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  PrimeCoordinateMode,
  PrimeVerseItem,
  PrimeWordItem,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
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
}) => {
  const [fontSize, setFontSize] = useState<number>(22);
  const [showPositionNumbers, setShowPositionNumbers] = useState<boolean>(true);
  const [selectedWordGlobalIndex, setSelectedWordGlobalIndex] = useState<number | null>(null);
  const [selectedVerseGlobalIndex, setSelectedVerseGlobalIndex] = useState<number | null>(null);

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

  const normalizedFilter = activeFilterQuery.trim();

  // Keep selected item synchronized when surah / coordinateMode / mode changes
  useEffect(() => {
    if (mode === 'words') {
      const firstInSurah = primeWords.find((w) => w.word.surahNumber === surahNumber);
      setSelectedWordGlobalIndex(firstInSurah ? firstInSurah.word.globalIndex : null);
    } else {
      const firstVerse = primeVerses.find((v) => v.verse.surahNumber === surahNumber);
      setSelectedVerseGlobalIndex(firstVerse ? firstVerse.verse.globalIndex : null);
    }
  }, [mode, surahNumber, coordinateMode, primeWords, primeVerses]);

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
    return (
      item.word.token.includes(normalizedFilter) ||
      item.word.normalizedText.includes(normalizedFilter) ||
      item.word.canonicalText.includes(normalizedFilter)
    );
  };

  const matchesActiveFilterVerse = (item: PrimeVerseItem): boolean => {
    if (!normalizedFilter) return false;
    if (/^\d+$/.test(normalizedFilter)) {
      const n = parseInt(normalizedFilter, 10);
      return item.localPosition === n || item.globalPosition === n;
    }
    return item.verse.textUthmani.includes(normalizedFilter);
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
            onClick={() => setShowPositionNumbers((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-sans-arabic cursor-pointer transition-colors ${
              showPositionNumbers
                ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
            }`}
          >
            <Hash className="w-3.5 h-3.5" />
            <span>أرقام المواضع</span>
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
              <Eye className="w-3.5 h-3.5 text-[#1A5C5C]" />
              <span>لا توجد كلمات ذات مواضع أولية في هذه السورة ضمن هذا الإحداثي ({coordinateMode === 'local' ? 'محلي' : 'عام'}).</span>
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
            <Eye className="w-3.5 h-3.5 text-[#1A5C5C]" />
            <span>لا توجد آيات بمواضع أولية في هذه السورة ضمن هذا الإحداثي ({coordinateMode === 'local' ? 'محلي' : 'عام'}).</span>
          </div>
        )}
      </div>

      {/* Connected Reading Canvas */}
      <div className="p-5 sm:p-8 bg-[#FAF8F2] dark:bg-[#101817]">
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
          className={`${quranFontClass} text-right leading-[2.6] sm:leading-[2.85] text-[#122B2A] dark:text-[#F4F0E7]`}
          style={{ fontSize: `${fontSize}px` }}
        >
          {surahVerses.map((verse, vIdx) => {
            if (mode === 'verses') {
              const primeVerse = primeVerseMap.get(verse.globalIndex);
              const isSelected = primeVerse && selectedVerseGlobalIndex === verse.globalIndex;
              const isFilterMatch = primeVerse && matchesActiveFilterVerse(primeVerse);

              return (
                <React.Fragment key={verse.globalIndex}>
                  {vIdx > 0 ? ' ' : ''}
                  {primeVerse ? (
                    <button
                      type="button"
                      onClick={() => setSelectedVerseGlobalIndex(verse.globalIndex)}
                      title={`${primeVerse.reasonText} · محلي #${primeVerse.localPosition} · عام #${primeVerse.globalPosition}`}
                      className={`inline text-right rounded-[4px] px-1 py-0.5 cursor-pointer transition-colors align-baseline ${
                        isSelected
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2]'
                          : isFilterMatch
                            ? 'bg-[#C5A16A]/35 text-[#122B2A] dark:text-[#F4F0E7] underline decoration-[#1A5C5C] decoration-2'
                            : 'bg-[#1A5C5C]/12 dark:bg-[#2B7470]/25 hover:bg-[#1A5C5C]/22 text-[#122B2A] dark:text-[#F4F0E7] border-b border-[#1A5C5C]/50'
                      }`}
                    >
                      {verse.textUthmani}
                      {showPositionNumbers && (
                        <span
                          className={`inline-block font-mono text-[10px] tabular-nums mr-1.5 px-1 py-0.2 rounded-[3px] align-middle ${
                            isSelected
                              ? 'bg-[#FAF8F2]/20 text-[#FAF8F2]'
                              : 'bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/40'
                          }`}
                        >
                          #{primeVerse.matchedPosition}
                        </span>
                      )}
                    </button>
                  ) : (
                    <span>{verse.textUthmani}</span>
                  )}
                  <span className="inline-block mx-1.5 align-middle">
                    <VerseNumberMedallion
                      number={verse.verseNumberInSurah}
                      isHovered={Boolean(isSelected)}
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
                {wordGroups.map((grp, gIdx) => (
                  <React.Fragment key={`${verse.globalIndex}-g-${gIdx}`}>
                    {gIdx > 0 ? ' ' : ''}
                    {grp.map((w) => {
                      const primeWord = primeWordMap.get(w.globalIndex);
                      if (!primeWord) {
                        return <span key={w.globalIndex}>{w.token}</span>;
                      }
                      const isSelected = selectedWordGlobalIndex === w.globalIndex;
                      const isFilterMatch = matchesActiveFilterWord(primeWord);
                      return (
                        <button
                          key={w.globalIndex}
                          type="button"
                          onClick={() => setSelectedWordGlobalIndex(w.globalIndex)}
                          title={`الآية ${verse.verseNumberInSurah} · محلي #${primeWord.localPosition} · عام #${primeWord.globalPosition} · ${primeWord.reasonText}`}
                          className={`inline rounded-[4px] px-1 py-0.5 cursor-pointer transition-colors align-baseline ${
                            isSelected
                              ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2]'
                              : isFilterMatch
                                ? 'bg-[#C5A16A]/35 text-[#122B2A] dark:text-[#F4F0E7] border-b-2 border-[#C5A16A]'
                                : 'bg-[#1A5C5C]/12 dark:bg-[#2B7470]/25 hover:bg-[#1A5C5C]/22 text-[#122B2A] dark:text-[#F4F0E7] border-b border-[#1A5C5C]/60'
                          }`}
                        >
                          {w.token}
                          {showPositionNumbers && (
                            <span
                              className={`inline-block font-mono text-[10px] tabular-nums mr-1 px-1 rounded-[3px] align-middle ${
                                isSelected
                                  ? 'bg-[#FAF8F2]/20 text-[#FAF8F2]'
                                  : 'bg-[#FAF8F2] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A] border border-[#C5A16A]/45'
                              }`}
                            >
                              #{primeWord.matchedPosition}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </React.Fragment>
                ))}
                <span className="inline-block mx-1.5 align-middle">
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
