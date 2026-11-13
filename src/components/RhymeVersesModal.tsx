import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Search,
  Copy,
  Check,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Music,
  Filter
} from 'lucide-react';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useTheme } from '../context/ThemeContext';
import { formatSurahName } from '../utils/arabic';
import { getSharedSearchEngine, HighlightSpanInput, mapWhitespaceTokens, parseSearchQuery } from '../search';
import { useUnifiedSearchState } from '../hooks/useUnifiedSearchState';
import { HighlightedQuranText } from './search/HighlightedQuranText';
import { SearchModeControl } from './search/SearchModeControl';
import { 
  getMatchingAyahsForRhyme, 
  RhymeFilterCriteria, 
  MatchedRhymeAyah 
} from '../utils/verseEndings';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { Modal } from './overlay/Modal';


export interface RhymeVersesModalProps {
  isOpen: boolean;
  onClose: () => void;
  rhymeTitle: string;
  rhymeValue: string;
  rhymeType?: 'pattern' | 'letter' | 'family';
  surahNumber: number;
  surahName?: string;
  expectedCount?: number;
  expectedPercentage?: number;
  onOpenInReader?: (surahNumber: number) => void;
}

export const RhymeVersesModal: React.FC<RhymeVersesModalProps> = ({
  isOpen,
  onClose,
  rhymeTitle,
  rhymeValue,
  rhymeType = 'pattern',
  surahNumber,
  surahName: fallbackSurahName,
  expectedCount,
  expectedPercentage,
  onOpenInReader,
}) => {
  const { corpus, activeMushaf } = useQuranCorpus();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const unifiedSearch = useUnifiedSearchState('orthographic');
  const searchEngine = useMemo(() => getSharedSearchEngine(), []);

  const [activeSubFilter, setActiveSubFilter] = useState<string>('الكل');
  const [internalSearch, setInternalSearch] = useState<string>('');
  const debouncedInternalSearch = useDebouncedValue(internalSearch, 250);
  const activeInternalSearch = internalSearch ? debouncedInternalSearch : '';
  const [fontSize, setFontSize] = useState<number>(22);
  const [copiedAyahNum, setCopiedAyahNum] = useState<number | null>(null);


  // Reset internal states when opened with a new rhyme or surah
  useEffect(() => {
    if (isOpen) {
      setActiveSubFilter('الكل');
      setInternalSearch('');
      setCopiedAyahNum(null);
    }
  }, [isOpen, rhymeValue, surahNumber]);

  // Extract the target surah from the ACTIVE corpus (strictly respecting active Mushaf: Kufi or Madani)
  const currentSurah = useMemo(() => {
    return corpus.find(s => s.number === surahNumber);
  }, [corpus, surahNumber]);

  const surahDisplayName = currentSurah?.name || fallbackSurahName || `سورة ${surahNumber}`;
  const totalVerses = currentSurah?.ayahs?.length || 0;

  // Extract matching ayahs using the rigorous classifier
  const criteria: RhymeFilterCriteria = useMemo(() => ({
    type: rhymeType,
    value: rhymeValue,
    subValue: activeSubFilter
  }), [rhymeType, rhymeValue, activeSubFilter]);

  const { matchedAyahs, subVariants } = useMemo(() => {
    if (!currentSurah || !currentSurah.ayahs || !rhymeValue) {
      return { matchedAyahs: [] as MatchedRhymeAyah[], subVariants: [] };
    }
    return getMatchingAyahsForRhyme(currentSurah.ayahs, criteria);
  }, [currentSurah, criteria, rhymeValue]);

  // Filter with internal keyword search (Unified Two-Mode Quranic Search Engine)
  const filteredAyahs = useMemo(() => {
    const q = activeInternalSearch.trim();
    if (!q) return matchedAyahs;

    if (/^\d+$/.test(q)) {
      return matchedAyahs.filter(item => String(item.ayah.numberInSurah).includes(q));
    }

    const parsedInternal = parseSearchQuery(q);
    if (parsedInternal.kind === 'invalid') {
      return [];
    }

    return matchedAyahs.filter(item => {
      const text = item.ayah.textUthmani || item.ayah.textSimple || '';
      return searchEngine.isTextMatch(text, q, {
        mode: unifiedSearch.searchMode,
        orthographicRules: unifiedSearch.orthographicRules,
        mushafRasmRules: unifiedSearch.mushafRasmRules,
      });
    });
  }, [matchedAyahs, activeInternalSearch, searchEngine, unifiedSearch.searchMode, unifiedSearch.orthographicRules, unifiedSearch.mushafRasmRules]);

  const internalSearchParsed = useMemo(() => {
    const q = internalSearch.trim();
    if (!q || /^\d+$/.test(q)) return null;
    return parseSearchQuery(q);
  }, [internalSearch]);

  const matchCount = matchedAyahs.length;
  const matchPercentage = totalVerses > 0 
    ? Number(((matchCount / totalVerses) * 100).toFixed(1)) 
    : (expectedPercentage || 0);

  const handleCopyAyah = (ayah: any) => {
    const textToCopy = `${ayah.textUthmani || ayah.textSimple} [${surahDisplayName}: ${ayah.numberInSurah}]`;
    navigator.clipboard.writeText(textToCopy);
    setCopiedAyahNum(ayah.numberInSurah);
    setTimeout(() => setCopiedAyahNum(null), 2000);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="4xl"
      ariaLabel={`شواهد قافية ${rhymeTitle || rhymeValue} في ${surahDisplayName}`}
      className={isLight ? 'bg-[#FAF8F2] border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'}
    >
        {/* Modal Header */}
            <div className={`p-3.5 sm:p-5 border-b shrink-0 transition-colors ${
              isLight 
                ? 'bg-[#FBF9F2] border-[#DED8C9]' 
                : 'bg-[#162322] border-[#33433F]'
            }`}>
              <div className="flex items-start justify-between gap-3">
                {/* Rhyme & Surah Identity */}
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 shrink-0 mt-0.5">
                    <Music className="w-5 h-5" />
                  </div>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-[#53605E] dark:text-[#A8BCB9]">
                        قافية ونهاية فاصلة:
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md font-heading font-bold text-base bg-[#1A5C5C] text-white shadow-xs">
                        {rhymeTitle || rhymeValue}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-xs font-bold border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A]">
                        {formatSurahName(surahDisplayName)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-mono border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        {activeMushaf === 'madani' ? 'مصحف ورش (العد المدني)' : 'مصحف حفص (العد الكوفي)'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mt-1.5 text-xs text-[#53605E] dark:text-[#A8BCB9] font-mono">
                      <span>إجمالي السورة: <strong>{totalVerses} آية</strong></span>
                      <span>•</span>
                      <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                        المطابقة: {matchCount} آية ({matchPercentage}%)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Top Action Controls */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Font Zoom Controls */}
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

                  {/* Close button */}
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

              {/* Sub-variants tabs & Search Toolbar */}
              <div className="mt-3.5 pt-3 border-t border-[#DED8C9]/80 dark:border-[#33433F]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                {/* Sub-variant Pills (if multiple endings exist, e.g. ـون vs ـين) */}
                <div className="flex items-center gap-1.5 flex-wrap">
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

            {/* Modal Body: Scrollable Verses List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5">
              {filteredAyahs.length === 0 ? (
                <div className="py-16 text-center text-sm font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] space-y-2">
                  <div className="w-12 h-12 rounded-full bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] flex items-center justify-center mx-auto mb-3">
                    <Filter className="w-6 h-6" />
                  </div>
                  <p className="font-bold text-base text-[#0F1419] dark:text-[#F4F0E7]">
                    لم يتم العثور على آيات مطابقة
                  </p>
                  <p className="text-xs max-w-sm mx-auto leading-relaxed">
                    لا توجد آيات مطابقة لهذه القافية أو لمعايير البحث الحالية في {formatSurahName(surahDisplayName)}.
                  </p>
                </div>
              ) : (
                filteredAyahs.map((item) => {
                  const ayah = item.ayah;
                  const isCopied = copiedAyahNum === ayah.numberInSurah;
                  const textUthmani = ayah.textUthmani || ayah.textSimple || '';
                  
                  // Split into words with exact UTF-16 spans so we can highlight both search hits & final rhyming word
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
                      key={ayah.numberInSurah}
                      className={`p-3.5 sm:p-4 rounded-xl border transition-all ${
                        isLight
                          ? 'bg-[#FBF9F2] border-[#DED8C9] hover:border-[#1A5C5C]/50 hover:shadow-xs'
                          : 'bg-[#152221] border-[#33433F] hover:border-[#79A9A0]/50 hover:shadow-xs'
                      }`}
                    >
                      {/* Verse Meta Row */}
                      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#DED8C9]/60 dark:border-[#33433F]/60 text-xs font-mono">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-md bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 font-bold flex items-center justify-center text-xs">
                            {ayah.numberInSurah}
                          </span>
                          <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            الآية {ayah.numberInSurah}
                          </span>
                          <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                            (الجزء {ayah.juz} • الصفحة {ayah.page})
                          </span>
                          {item.harakah && (
                            <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] bg-[#F7F4EA] dark:bg-[#1E2D2C] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]">
                              ضبط الفاصلة: {item.harakah}
                            </span>
                          )}
                        </div>

                        {/* Actions: Copy & Jump to Reader */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyAyah(ayah)}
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
                                onOpenInReader(surahNumber);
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

                      {/* Full Quranic Text with safe visual highlight on the final rhyming word & search hits */}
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
                                    ? `مطابقة البحث • نهاية الفاصلة: ${item.rhymeEnding || rhymeValue}`
                                    : `نهاية الفاصلة: ${item.rhymeEnding || rhymeValue}`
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

