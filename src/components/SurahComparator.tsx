import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  GitCompare,
  ArrowLeftRight,
  Sparkles,
  BarChart3,
  Type,
  BookOpen,
  Activity,
  Plus,
  X,
  ArrowUpDown,
  Hash,
  Percent,
  ListOrdered,
  Search,
  ChevronDown,
  Check,
  Layers,
  SlidersHorizontal,
  RotateCcw
} from 'lucide-react';
import { Popover } from './overlay/Popover';
import { DropdownMenu } from './overlay/DropdownMenu';
import { ResearchLabShell, LabDrawer, ResearchLabNavItem } from './ui/ResearchLabShell';
import {
  MAX_COMPARATOR_SURAHS,
  COMPARATOR_PALETTE,
  ComparatorPaletteEntry,
  SurahColorMap,
  syncSurahColorMap,
  getSurahPalette,
  swapComparatorPair,
  applyBarPairUpdate,
  changeComparatorSurahAt,
  adjustBarPairOnRemove,
  buildLettersComparisonData,
} from '../utils/comparatorHelpers';

export { MAX_COMPARATOR_SURAHS, COMPARATOR_PALETTE };
export type { ComparatorPaletteEntry, SurahColorMap };
import { SurahData, QuranSurahCorpus, LetterStatsData } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { isAnalyticalSplitActive, getWordTokenizationLabel, getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { 
  LexicalFilterOptions, 
  LexicalNormalizationLevel,
  DEFAULT_LEXICAL_OPTIONS, 
  computeSharedVocabulary,
  WordFrequencyItem
} from '../utils/lexicalFilters';
import {
  LexicalFilterControlPanel,
  analyzeSurahLexiconWithStandard,
  resolveEffectiveNormalizationLevel,
  resolveEffectiveLexicalOptionsForProfile,
  getStandardLexicalRulesSignature,
} from './LexicalFilterControlPanel';
import { WordVersesModal } from './WordVersesModal';
import { RhymeVersesModal } from './RhymeVersesModal';
import { LetterComparisonBarChart } from './LetterComparisonBarChart';
import { 
  ARABIC_LETTERS, 
  ABJAD_HAWWAZ_LETTERS, 
  QURANIC_FREQ_LETTERS, 
  ArabicLetterOrderingMode, 
  ARABIC_LETTER_NAMES, 
  formatSurahName 
} from '../utils/arabic';
import { MathTooltip } from './MathTooltip';
import { ToolGuideButton } from './toolGuide/ToolGuideButton';
import { getSharedSearchEngine, parseSearchQuery } from '../search';
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer
} from 'recharts';

export interface SurahComparatorProps {
  surahs: SurahData[];
  initialSurahIds?: number[];
  initialSurahA?: number;
  initialSurahB?: number;
  initialSurahC?: number;
  onSelectSurah: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number) => void;
  letterStats?: LetterStatsData;
}

interface ComparatorSurahPickerProps {
  index: number;
  currentSurah: SurahData;
  allSurahs: SurahData[];
  onSelectSurah: (surahNumber: number) => void;
  palette: typeof COMPARATOR_PALETTE[0];
  isLight: boolean;
  useAnalyticalUnits?: boolean;
}

const ComparatorSurahPicker: React.FC<ComparatorSurahPickerProps> = ({
  index,
  currentSurah,
  allSurahs,
  onSelectSurah,
  palette,
  isLight,
  useAnalyticalUnits = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'meccan' | 'medinan'>('all');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isMountedRef = useRef<boolean>(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      const focusTimer = setTimeout(() => {
        if (!isMountedRef.current) return;
        searchInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(focusTimer);
    } else {
      setSearchQuery('');
      setFilterType('all');
    }
  }, [isOpen]);

  const filteredSurahs = useMemo(() => {
    let list = allSurahs;
    if (filterType === 'meccan') list = list.filter(s => s.isMeccan);
    if (filterType === 'medinan') list = list.filter(s => !s.isMeccan);
    if (searchQuery.trim()) {
      const parsed = parseSearchQuery(searchQuery);
      if (parsed.kind === 'invalid') return [];
      const engine = getSharedSearchEngine();
      list = list.filter(s => {
        const matchArabic =
          engine.isTextMatch(s.name, searchQuery, { mode: 'orthographic' }) ||
          engine.isTextMatch(formatSurahName(s.name), searchQuery, { mode: 'orthographic' });
        const matchNumOrEng = parsed.terms.some(term => {
          const t = term.toLowerCase();
          return (
            s.number.toString() === t ||
            (s.englishName && s.englishName.toLowerCase().includes(t))
          );
        });
        return matchArabic || matchNumOrEng;
      });
    }
    return list;
  }, [allSurahs, filterType, searchQuery]);

  return (
    <div className="relative w-full">
      {/* Compatible hidden select for accessibility and testing contracts */}
      <select
        id={`select-comparator-surah-${index}`}
        aria-label={`محدد السورة ${index + 1}`}
        value={currentSurah.number}
        onChange={(e) => onSelectSurah(Number(e.target.value))}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      >
        {allSurahs.map(s => {
          const wordCount = useAnalyticalUnits ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;
          return (
            <option key={s.number} value={s.number}>
              {s.number}. {formatSurahName(s.name)} ({s.totalAyahs} آية - {wordCount} {useAnalyticalUnits ? 'وحدة' : 'كلمة'})
            </option>
          );
        })}
      </select>

      {/* Styled Popover Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        id={`comparator-surah-trigger-${index}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`اختيار السورة ${index + 1}: ${formatSurahName(currentSurah.name)}`}
        onClick={() => setIsOpen(prev => !prev)}
        onKeyDown={(e) => {
          if ((e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') && !isOpen) {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        className={`w-full rounded-lg px-2.5 py-1.5 font-heading text-sm font-bold border transition-colors flex items-center justify-between text-right cursor-pointer focus:outline-hidden focus:ring-1 ${
          isLight 
            ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:bg-[#F2EDE1] focus:border-[#1A5C5C] focus:ring-[#1A5C5C]/20' 
            : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:bg-[#162725] focus:border-[#2B7470] focus:ring-[#2B7470]/20'
        }`}
      >
        <div className="flex items-center gap-1.5 truncate">
          <span className="font-mono text-xs opacity-75">{currentSurah.number}.</span>
          <span className="truncate">{formatSurahName(currentSurah.name)}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded font-normal font-mono ${
            currentSurah.isMeccan 
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400' 
              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
          }`}>
            {currentSurah.isMeccan ? 'مكية' : 'مدنية'}
          </span>
        </div>
        <ChevronDown className={`w-4 h-4 transition-transform duration-150 shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Central Popover Overlay */}
      <Popover
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        id={`comparator-surah-popover-${index}`}
        placement="bottom-start"
        width={310}
        className="p-2.5 text-xs"
        ariaLabel={`اختيار سورة للمقارنة (${index + 1})`}
      >
        {/* Search Input */}
        <div className="relative mb-2">
          <Search className={`w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 ${isLight ? 'text-[#8C8270]' : 'text-[#8E9F9C]'}`} />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                const first = document.querySelector<HTMLButtonElement>(`#comparator-surah-popover-${index} [role="option"]`);
                first?.focus();
              }
            }}
            placeholder="ابحث باسم السورة أو رقمها..."
            className={`w-full pr-8 pl-6 py-1.5 rounded text-xs border font-sans outline-hidden ${
              isLight 
                ? 'bg-white border-[#DED8C9] text-[#0F1419] focus:border-[#1A5C5C]' 
                : 'bg-[#101A19] border-[#33433F] text-[#F4F0E7] focus:border-[#2B7470]'
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
            >
              ×
            </button>
          )}
        </div>
        {searchQuery.trim() && (() => {
          const p = parseSearchQuery(searchQuery);
          return p.kind === 'invalid' ? (
            <p className="mb-2 text-[11px] font-bold text-rose-600 dark:text-rose-400">{p.error}</p>
          ) : null;
        })()}

        {/* Filter Type Tabs */}
        <div className="flex items-center gap-1 mb-2 font-mono text-[10px]">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`flex-1 py-1 rounded text-center transition-colors cursor-pointer ${
              filterType === 'all' 
                ? (isLight ? 'bg-[#1A5C5C] text-white font-bold' : 'bg-[#2B7470] text-white font-bold') 
                : (isLight ? 'bg-black/5 hover:bg-black/10 text-gray-700' : 'bg-white/5 hover:bg-white/10 text-gray-300')
            }`}
          >
            الكل ({allSurahs.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('meccan')}
            className={`flex-1 py-1 rounded text-center transition-colors cursor-pointer ${
              filterType === 'meccan' 
                ? (isLight ? 'bg-[#1A5C5C] text-white font-bold' : 'bg-[#2B7470] text-white font-bold') 
                : (isLight ? 'bg-black/5 hover:bg-black/10 text-gray-700' : 'bg-white/5 hover:bg-white/10 text-gray-300')
            }`}
          >
            مكية ({allSurahs.filter(s => s.isMeccan).length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('medinan')}
            className={`flex-1 py-1 rounded text-center transition-colors cursor-pointer ${
              filterType === 'medinan' 
                ? (isLight ? 'bg-[#1A5C5C] text-white font-bold' : 'bg-[#2B7470] text-white font-bold') 
                : (isLight ? 'bg-black/5 hover:bg-black/10 text-gray-700' : 'bg-white/5 hover:bg-white/10 text-gray-300')
            }`}
          >
            مدنية ({allSurahs.filter(s => !s.isMeccan).length})
          </button>
        </div>

        {/* Scrollable list */}
        <div className="max-h-56 overflow-y-auto space-y-0.5 divide-y divide-[#DED8C9]/30 dark:divide-[#33433F]/30" role="listbox">
          {filteredSurahs.length === 0 ? (
            <div className="py-4 text-center text-xs opacity-60">لا توجد سورة مطابقة للبحث</div>
          ) : (
            filteredSurahs.map(s => {
              const isSelected = s.number === currentSurah.number;
              return (
                <button
                  key={s.number}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectSurah(s.number);
                    setIsOpen(false);
                    triggerRef.current?.focus();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      const next = e.currentTarget.nextElementSibling as HTMLButtonElement | null;
                      if (next && next.focus) next.focus();
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      const prev = e.currentTarget.previousElementSibling as HTMLButtonElement | null;
                      if (prev && prev.focus) {
                        prev.focus();
                      } else {
                        searchInputRef.current?.focus();
                      }
                    }
                  }}
                  className={`w-full flex items-center justify-between p-1.5 rounded text-right transition-colors cursor-pointer ${
                    isSelected 
                      ? (isLight ? 'bg-[#1A5C5C]/15 font-bold text-[#1A5C5C]' : 'bg-[#2B7470]/25 font-bold text-[#79A9A0]') 
                      : (isLight ? 'hover:bg-black/5' : 'hover:bg-white/5')
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] shrink-0 ${
                      isSelected 
                        ? (isLight ? 'bg-[#1A5C5C] text-white' : 'bg-[#2B7470] text-white') 
                        : (isLight ? 'bg-[#ECE7DA] text-ink-700' : 'bg-[#1D2B29] text-ink-300')
                    }`}>
                      {s.number}
                    </span>
                    <span className="font-heading text-sm truncate">{formatSurahName(s.name)}</span>
                    <span className={`text-[10px] px-1 py-0.2 rounded font-mono ${
                      s.isMeccan ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    }`}>
                      {s.isMeccan ? 'مكية' : 'مدنية'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono opacity-75">
                    <span>{s.totalAyahs} آية</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </Popover>
    </div>
  );
};

interface ComparatorPresetsDropdownProps {
  onSelectPreset: (ids: number[]) => void;
  isLight: boolean;
}

const COMPARATOR_PRESET_GROUPS = [
  {
    category: 'مقارنات ثنائية (سورتان)',
    presets: [
      { name: 'الفاتحة ↔ الناس', ids: [1, 114], desc: 'بداية المصحف وخاتمته' },
      { name: 'البقرة ↔ آل عمران', ids: [2, 3], desc: 'الزهراوان' },
      { name: 'يوسف ↔ هود', ids: [12, 11], desc: 'قصص الأنبياء المتوازية' },
    ]
  },
  {
    category: 'مقارنات ثلاثية (3 سور)',
    presets: [
      { name: 'الفاتحة / الإخلاص / الناس', ids: [1, 112, 114], desc: 'أمهات السور والتوحيد' },
      { name: 'الكهف / مريم / طه', ids: [18, 19, 20], desc: 'السور النصفية والتاريخية' },
    ]
  },
  {
    category: 'مقارنات رباعية (4 سور)',
    presets: [
      { name: 'المعوذات الأربع', ids: [109, 112, 113, 114], desc: 'الكافرون والإخلاص والفلق والناس' },
    ]
  },
  {
    category: 'مقارنات خماسية (5 سور)',
    presets: [
      { name: 'المسبحات الخمس', ids: [57, 59, 61, 62, 64], desc: 'الحديد، الحشر، الصف، الجمعة، التغابن' },
    ]
  },
  {
    category: 'مقارنات موسعة (7 سور)',
    presets: [
      { name: 'الحواميم السبع', ids: [40, 41, 42, 43, 44, 45, 46], desc: 'غافر حتى الأحقاف (7 سور متتالية)' },
    ]
  }
];

const ComparatorPresetsDropdown: React.FC<ComparatorPresetsDropdownProps> = ({
  onSelectPreset,
  isLight
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="relative inline-block">
      <button
        ref={buttonRef}
        type="button"
        id="comparator-presets-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(prev => !prev)}
        className={`px-2.5 py-1 rounded text-[11px] flex items-center gap-1.5 transition-colors font-mono cursor-pointer border ${
          isLight
            ? 'bg-[#E8F1EF] hover:bg-[#DCE9E5] text-[#1A5C5C] border-[#1A5C5C]/30'
            : 'bg-[#183130] hover:bg-[#204947] text-[#79A9A0] border-[#2B7470]/40'
        }`}
        title="فتح قائمة النماذج الجاهزة المصنفة للمقارنة"
      >
        <Layers className="w-3.5 h-3.5" />
        <span>قائمة النماذج المصنفة</span>
        <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <DropdownMenu
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={buttonRef}
        id="comparator-presets-dropdown"
        placement="bottom-start"
        width={300}
        className="p-2 font-mono text-xs"
        ariaLabel="نماذج المقارنة المقترحة"
      >
        <div className="space-y-2.5">
          {COMPARATOR_PRESET_GROUPS.map((group, gIdx) => (
            <div key={gIdx} className="space-y-1">
              <div className={`text-[10px] font-bold px-1.5 pb-0.5 border-b ${
                isLight ? 'text-[#1A5C5C] border-[#DED8C9]/60' : 'text-[#79A9A0] border-[#33433F]/60'
              }`}>
                {group.category}
              </div>
              <div className="space-y-0.5">
                {group.presets.map((preset, pIdx) => (
                  <button
                    key={pIdx}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectPreset(preset.ids);
                      setIsOpen(false);
                      buttonRef.current?.focus();
                    }}
                    className={`w-full text-right p-1.5 rounded transition-colors flex flex-col cursor-pointer ${
                      isLight ? 'hover:bg-black/5' : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">{preset.name}</span>
                      <span className="text-[10px] opacity-70">({preset.ids.length} سور)</span>
                    </div>
                    <span className={`text-[10px] truncate ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
                      {preset.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DropdownMenu>
    </div>
  );
};

const SurahComparatorComponent: React.FC<SurahComparatorProps> = ({
  surahs,
  initialSurahIds,
  initialSurahA = 1,
  initialSurahB = 2,
  onSelectSurah,
  onOpenInReader,
  letterStats: propLetterStats
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  // Determine initial surahs (minimum 2, maximum 7)
  const getInitialList = (): number[] => {
    if (initialSurahIds && initialSurahIds.length >= 2) {
      return initialSurahIds.slice(0, MAX_COMPARATOR_SURAHS);
    }
    return [initialSurahA, initialSurahB];
  };

  const [selectedIds, setSelectedIds] = useState<number[]>(getInitialList);
  const [surahColorMap, setSurahColorMap] = useState<SurahColorMap>(() =>
    syncSurahColorMap(getInitialList(), {})
  );
  const [barPairIndices, setBarPairIndices] = useState<[number, number]>([0, 1]);
  const selectedIdsRef = useRef<number[]>(selectedIds);
  const barPairIndicesRef = useRef<[number, number]>(barPairIndices);
  const surahsRef = useRef<SurahData[]>(surahs);
  const initialConfigRef = useRef({ initialSurahIds, initialSurahA, initialSurahB });
  selectedIdsRef.current = selectedIds;
  barPairIndicesRef.current = barPairIndices;
  surahsRef.current = surahs;
  initialConfigRef.current = { initialSurahIds, initialSurahA, initialSurahB };
  const [activeView, setActiveView] = useState<'overview-radar' | 'letters' | 'words' | 'ayahs'>('overview-radar');
  const [letterViewMode, setLetterViewMode] = useState<'table' | 'bar-chart'>('table');
  const [isLexicalFilterDrawerOpen, setIsLexicalFilterDrawerOpen] = useState<boolean>(false);
  const [activeRadarLetter, setActiveRadarLetter] = useState<string>('ا');
  const [sortOption, setSortOption] = useState<'variance' | 'frequency' | 'alphabet'>('variance');
  const [letterSearch, setLetterSearch] = useState<string>('');

  // Access Quran corpus for deep lexical analysis
  const { corpus, letterStats: corpusLetterStats } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();
  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const tokenizationLabel = getWordTokenizationLabel(activeProfile.wordRules.tokenizationStrategy);
  const getSurahWords = (s: SurahData) =>
    isSplitActive ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;
  const getSurahTTR = (s: SurahData) =>
    isSplitActive ? (s.analyticalVocabularyDiversity ?? s.vocabularyDiversity) : s.vocabularyDiversity;
  const getSurahAvgAyahWords = (s: SurahData) =>
    isSplitActive
      ? (s.avgAyahLengthAnalyticalUnits ?? (s.totalAyahs > 0 ? Number((getSurahWords(s) / s.totalAyahs).toFixed(1)) : 0))
      : s.avgAyahLengthWords;
  const letterStats = propLetterStats || corpusLetterStats;

  // Active letters sequence from standard profile (terminal categories)
  const activeLetters = useMemo(() => {
    if (letterStats?.letters && letterStats.letters.length > 0) {
      return letterStats.letters;
    }
    const terminalCats = getTerminalCategories(activeProfile);
    return terminalCats.length > 0 ? terminalCats.map(c => c.symbol) : ARABIC_LETTERS;
  }, [letterStats, activeProfile]);

  // Customizable lexical options & normalization level configured by the user
  const [lexicalOptions, setLexicalOptions] = useState<LexicalFilterOptions>(DEFAULT_LEXICAL_OPTIONS);
  const [normalizationLevel, setNormalizationLevel] = useState<LexicalNormalizationLevel>('L3');

  const effectiveNormLevel = resolveEffectiveNormalizationLevel(normalizationLevel, activeProfile);
  const effectiveLexicalOptions = useMemo(
    () => resolveEffectiveLexicalOptionsForProfile(lexicalOptions, activeProfile),
    [lexicalOptions, activeProfile]
  );
  const lexicalRulesSignature = useMemo(
    () => getStandardLexicalRulesSignature(activeProfile, effectiveNormLevel, effectiveLexicalOptions),
    [activeProfile, effectiveNormLevel, effectiveLexicalOptions]
  );

  const activeLexicalFilterCount = useMemo(() => {
    let count = 0;
    const keys = Object.keys(DEFAULT_LEXICAL_OPTIONS) as (keyof LexicalFilterOptions)[];
    for (const k of keys) {
      if (k === 'customExcludedWords') {
        if (lexicalOptions.customExcludedWords.length > 0) count++;
        continue;
      }
      if (lexicalOptions[k] !== DEFAULT_LEXICAL_OPTIONS[k]) count++;
    }
    if (effectiveNormLevel === 'L5') count++;
    const wr = activeProfile.wordRules;
    if (wr.tokenizationStrategy !== 'whitespace') count++;
    if (!wr.stripDiacriticsInLexical) count++;
    if (!wr.normalizeAlifsInLexical) count++;
    if (wr.normalizeTaaMarbutaToHaaInLexical) count++;
    if (!wr.preserveStandaloneHamzaInLexical) count++;
    if (!wr.lemmatizationEnabled) count++;
    return count;
  }, [lexicalOptions, effectiveNormLevel, activeProfile]);

  // State for opening exclusively matching verses when clicking a word in top words
  const [selectedWordModalData, setSelectedWordModalData] = useState<{
    word: string;
    wordItem?: WordFrequencyItem;
    surah: SurahData;
    corpusSurah?: QuranSurahCorpus;
  } | null>(null);

  // State for opening matching verses when clicking a rhyme or verse ending
  const [selectedRhymeModalData, setSelectedRhymeModalData] = useState<{
    rhymeTitle: string;
    rhymeValue: string;
    surahNumber: number;
    surahName: string;
    expectedCount?: number;
    expectedPercentage?: number;
  } | null>(null);

  // Radar chart metric mode: 'percentage' vs 'count' (raw count)
  const [radarMetric, setRadarMetric] = useState<'percentage' | 'count'>('percentage');
  // Radar chart letter ordering mode: 'alphabet' | 'abjad' | 'quran-freq'
  const [radarLetterOrder, setRadarLetterOrder] = useState<ArabicLetterOrderingMode>('alphabet');

  // Dynamic Quranic frequency derived from active corpus dataset
  const dynamicQuranFreqLetters = useMemo(() => {
    if (!letterStats?.globalStats) {
      return QURANIC_FREQ_LETTERS;
    }
    const list = activeLetters.map(l => ({
      letter: l,
      count: letterStats.globalStats[l]?.totalOccurrences || 0
    })).sort((a, b) => b.count - a.count);
    return list.map(item => item.letter);
  }, [letterStats, activeLetters]);

  // Active letter sequence for the Radar Chart
  const activeRadarSequence = useMemo(() => {
    switch (radarLetterOrder) {
      case 'abjad': {
        const ordered = ABJAD_HAWWAZ_LETTERS.filter(l => activeLetters.includes(l));
        const extra = activeLetters.filter(l => !ordered.includes(l));
        return [...ordered, ...extra];
      }
      case 'quran-freq':
        return dynamicQuranFreqLetters;
      case 'alphabet':
      default:
        return activeLetters;
    }
  }, [radarLetterOrder, dynamicQuranFreqLetters, activeLetters]);

  // Quran-wide metadata for letters (rank, total count, and Quran-wide percentage)
  const quranLetterMetadata = useMemo(() => {
    const meta: Record<string, { rank: number; count: number; pct: number }> = {};
    const totalOccurrencesAll = activeLetters.reduce((sum, l) => {
      return sum + (letterStats?.globalStats?.[l]?.totalOccurrences || 0);
    }, 0);

    dynamicQuranFreqLetters.forEach((l, idx) => {
      const count = letterStats?.globalStats?.[l]?.totalOccurrences || 0;
      const pct = totalOccurrencesAll > 0 ? Number(((count / totalOccurrencesAll) * 100).toFixed(2)) : 0;
      meta[l] = {
        rank: idx + 1,
        count,
        pct
      };
    });
    return meta;
  }, [letterStats, dynamicQuranFreqLetters, activeLetters]);

  // Identity-bound color map kept synchronously aligned with selectedIds
  const effectiveColorMap = useMemo(
    () => syncSurahColorMap(selectedIds, surahColorMap),
    [selectedIds, surahColorMap]
  );

  useEffect(() => {
    setSurahColorMap(prev => syncSurahColorMap(selectedIds, prev));
  }, [selectedIds]);

  // Sync when initialSurahIds prop changes externally
  useEffect(() => {
    if (initialSurahIds && initialSurahIds.length >= 2) {
      const next = initialSurahIds.slice(0, MAX_COMPARATOR_SURAHS);
      selectedIdsRef.current = next;
      barPairIndicesRef.current = [0, 1];
      setSelectedIds(next);
      setBarPairIndices([0, 1]);
    }
  }, [initialSurahIds]);

  // Selected SurahData objects
  const selectedSurahs = useMemo(() => {
    return selectedIds.map(id => surahs.find(s => s.number === id) || surahs[0]);
  }, [selectedIds, surahs]);

  // Pairwise Cosine Similarity helper
  const calculateCosineSimilarity = (s1: SurahData, s2: SurahData): number => {
    let dot = 0, norm1 = 0, norm2 = 0;
    activeLetters.forEach(l => {
      const v1 = s1.letters.plainPercentages[l] || 0;
      const v2 = s2.letters.plainPercentages[l] || 0;
      dot += v1 * v2;
      norm1 += v1 * v1;
      norm2 += v2 * v2;
    });
    if (norm1 === 0 || norm2 === 0) return 0;
    return Number(((dot / (Math.sqrt(norm1) * Math.sqrt(norm2))) * 100).toFixed(1));
  };

  // All unique pairs between the selected Surahs
  const pairwiseSimilarities = useMemo(() => {
    const pairs: { s1: SurahData; s2: SurahData; idx1: number; idx2: number; similarity: number }[] = [];
    for (let i = 0; i < selectedSurahs.length; i++) {
      for (let j = i + 1; j < selectedSurahs.length; j++) {
        pairs.push({
          s1: selectedSurahs[i],
          s2: selectedSurahs[j],
          idx1: i,
          idx2: j,
          similarity: calculateCosineSimilarity(selectedSurahs[i], selectedSurahs[j]),
        });
      }
    }
    return pairs;
  }, [selectedSurahs, activeLetters]);

  // Average similarity across all pairs
  const averageSimilarity = useMemo(() => {
    if (pairwiseSimilarities.length === 0) return 0;
    const sum = pairwiseSimilarities.reduce((acc, p) => acc + p.similarity, 0);
    return Number((sum / pairwiseSimilarities.length).toFixed(1));
  }, [pairwiseSimilarities]);

  // Radar chart data for all selected surahs across active letter sequence
  const radarData = useMemo(() => {
    return activeRadarSequence.map(letter => {
      const entry: Record<string, any> = { letter };
      selectedSurahs.forEach(s => {
        const pct = s.letters.plainPercentages[letter] || 0;
        const count = s.letters.plainCounts[letter] || 0;
        entry[s.name] = radarMetric === 'count' ? count : pct;
        entry[`${s.name}_count`] = count;
        entry[`${s.name}_pct`] = pct;
      });
      return entry;
    });
  }, [selectedSurahs, radarMetric, activeRadarSequence]);

  // Letters comparison data with variance and dominant surah
  const lettersComparisonData = useMemo(() => {
    return buildLettersComparisonData({
      activeLetters,
      selectedSurahs,
      sortOption,
      letterSearch,
    });
  }, [selectedSurahs, activeLetters, sortOption, letterSearch]);

  // Dynamic Lexical Analysis for selected Surahs based on activeProfile.wordRules, L3/L5 & user-configured criteria
  const surahLexicalResults = useMemo(() => {
    if (activeView !== 'words') return [];
    return selectedSurahs.map(surah => {
      const corpusSurah = corpus.find(c => c.number === surah.number);
      return analyzeSurahLexiconWithStandard(
        surah.number,
        corpusSurah,
        effectiveLexicalOptions,
        activeProfile,
        effectiveNormLevel
      );
    });
  }, [selectedSurahs, corpus, effectiveLexicalOptions, activeProfile, effectiveNormLevel, lexicalRulesSignature, activeView]);

  // Shared / Common words across the selected Surahs respecting active criteria
  const sharedWords = useMemo(() => {
    if (activeView !== 'words' || surahLexicalResults.length === 0) return [];
    return computeSharedVocabulary(surahLexicalResults, selectedSurahs, 8);
  }, [surahLexicalResults, selectedSurahs, activeView]);

  const resolveSafePair = (pair: [number, number], count: number): [number, number] => {
    const safeA = pair[0] >= 0 && pair[0] < count ? pair[0] : 0;
    const fallbackB = safeA === 0 ? 1 : 0;
    const safeB =
      pair[1] >= 0 && pair[1] < count && pair[1] !== safeA
        ? pair[1]
        : Math.min(fallbackB, Math.max(0, count - 1));
    return [safeA, safeB];
  };

  // Add a new Surah to the comparison (up to 7)
  const handleAddSurah = () => {
    if (selectedIds.length >= MAX_COMPARATOR_SURAHS) return;
    const currentIds = selectedIdsRef.current;
    if (currentIds.length >= MAX_COMPARATOR_SURAHS) return;
    const latestSurahs = surahsRef.current;
    const available = latestSurahs.find(s => !currentIds.includes(s.number));
    const nextIds = [...currentIds, available ? available.number : latestSurahs[0].number];
    selectedIdsRef.current = nextIds;
    setSelectedIds(nextIds);
  };

  // Remove a Surah from comparison (minimum 2 remaining)
  const handleRemoveSurah = (index: number) => {
    const currentIds = selectedIdsRef.current;
    if (currentIds.length <= 2) return;
    const nextIds = currentIds.filter((_, i) => i !== index);
    if (nextIds.length === currentIds.length) return;
    selectedIdsRef.current = nextIds;
    setSelectedIds(nextIds);
    const nextPair = adjustBarPairOnRemove(barPairIndicesRef.current, index, nextIds.length);
    barPairIndicesRef.current = nextPair;
    setBarPairIndices(nextPair);
  };

  // Change a specific Surah (swaps slots if already present to prevent duplicates)
  const handleChangeSurah = (index: number, newNumber: number) => {
    const nextIds = changeComparatorSurahAt(selectedIdsRef.current, index, newNumber);
    selectedIdsRef.current = nextIds;
    setSelectedIds(nextIds);
  };

  // Atomically update two slots simultaneously (used by embedded bar chart swap & presets)
  const handleChangePair = (idxA: number, idxB: number, newA: number, newB: number) => {
    const nextIds = applyBarPairUpdate(selectedIdsRef.current, idxA, idxB, newA, newB);
    selectedIdsRef.current = nextIds;
    setSelectedIds(nextIds);
  };

  // Swap first two surahs
  const handleSwapTwo = () => {
    const nextIds = swapComparatorPair(selectedIdsRef.current, 0, 1);
    selectedIdsRef.current = nextIds;
    setSelectedIds(nextIds);
  };

  // Quick Presets
  const setPreset = (ids: number[]) => {
    if (!ids || ids.length < 2) return;
    const nextIds = ids.slice(0, MAX_COMPARATOR_SURAHS);
    selectedIdsRef.current = nextIds;
    barPairIndicesRef.current = [0, 1];
    setSelectedIds(nextIds);
    setBarPairIndices([0, 1]);
  };

  const initialListSnapshot = getInitialList();
  const hasComparatorChanges =
    selectedIds.length !== initialListSnapshot.length ||
    selectedIds.some((id, idx) => id !== initialListSnapshot[idx]) ||
    barPairIndices[0] !== 0 ||
    barPairIndices[1] !== 1 ||
    letterSearch.trim() !== '' ||
    sortOption !== 'variance';

  // Explicit comparator reset without touching lexical filters, Mushaf, or statistical standard
  const handleResetComparator = () => {
    const { initialSurahIds: initIds, initialSurahA: initA, initialSurahB: initB } = initialConfigRef.current;
    const initialList =
      initIds && initIds.length >= 2
        ? initIds.slice(0, MAX_COMPARATOR_SURAHS)
        : [initA, initB];
    selectedIdsRef.current = initialList;
    barPairIndicesRef.current = [0, 1];
    setSelectedIds(initialList);
    setSurahColorMap(syncSurahColorMap(initialList, {}));
    setBarPairIndices([0, 1]);
    setLetterSearch('');
    setSortOption('variance');
    setActiveRadarLetter(activeLetters[0] || 'ا');
  };

  const comparatorNavItems: ResearchLabNavItem[] = [
    {
      id: 'overview-radar',
      label: 'الملخص ومخطط الرادار',
      icon: <Activity className="w-3.5 h-3.5" />,
      count: `${selectedSurahs.length} سور`,
    },
    {
      id: 'letters',
      label: 'تباين وتكرار الحروف',
      icon: <Type className="w-3.5 h-3.5" />,
      count: `${activeLetters.length}`,
    },
    {
      id: 'words',
      label: 'الألفاظ والمعجم المشترك',
      icon: <BookOpen className="w-3.5 h-3.5" />,
      count: `${lexicalOptions.topWordsCount}`,
    },
    {
      id: 'ayahs',
      label: 'الآيات وفواصل القوافي',
      icon: <BarChart3 className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="space-y-4 w-full max-w-full min-w-0 pb-24">
      <ResearchLabShell
        title="المقارنة المتجهية المرنة"
        subtitle={`قارن بين سورتين أو أكثر (حتى ${MAX_COMPARATOR_SURAHS} سور) مع تحليل التباين الترددي والمعجمي وتطابق البصمة`}
        metaItems={[
          selectedIds.length === 2 ? 'مقارنة ثنائية (سورتان)' : `مقارنة متعددة (${selectedIds.length} سور)`,
          <span>
            التوافق الهجائي:{' '}
            <strong className="text-[#1A5C5C] dark:text-[#C5A16A]">
              {selectedSurahs.length === 2 ? `${pairwiseSimilarities[0]?.similarity ?? 0}%` : `${averageSimilarity}%`}
            </strong>
          </span>,
          selectedSurahs.map(s => formatSurahName(s.name)).join(' · '),
        ]}
        sidebarTitle="أبعاد المقارنة"
        navItems={comparatorNavItems}
        activeNavId={activeView}
        onSelectNav={(id) => setActiveView(id as 'overview-radar' | 'letters' | 'words' | 'ayahs')}
        sidebarFooter={`يمكنك مقارنة 2 إلى ${MAX_COMPARATOR_SURAHS} سور معاً وتعديل فلاتر المفردات من الدرج الجانبي دون تشتيت.`}
        headerControls={
          <div className="flex flex-wrap items-center gap-2">
            <ComparatorPresetsDropdown
              onSelectPreset={setPreset}
              isLight={isLight}
            />
            <button
              type="button"
              id="comparator-reset-button"
              onClick={handleResetComparator}
              className={`px-2.5 py-1 rounded text-[11px] flex items-center gap-1.5 transition-colors font-mono cursor-pointer border ${
                hasComparatorChanges
                  ? isLight
                    ? 'bg-[#FAF1EF] hover:bg-[#F3E2DE] text-[#824436] border-[#9E5D4E]/40 font-bold'
                    : 'bg-[#2C1A17] hover:bg-[#3A221E] text-[#C48475] border-[#9E5D4E]/50 font-bold'
                  : isLight
                    ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] text-[#53605E] border-[#DED8C9]'
                    : 'bg-[#121C1B] hover:bg-[#192826] text-[#A8BCB9] border-[#33433F]'
              }`}
              title="إعادة السور المختارة وإعدادات العرض في المقارن إلى الحالة الابتدائية دون المساس بفلاتر المفردات أو المصحف أو المعيار العام"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة ضبط المقارنة</span>
            </button>
          </div>
        }
        drawerActions={[
          {
            id: 'lexical-filters',
            label: 'فلاتر المفردات',
            icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
            activeCount: activeLexicalFilterCount,
            isActive: isLexicalFilterDrawerOpen,
            onClick: () => setIsLexicalFilterDrawerOpen(true),
            title: 'فتح لوحة تخصيص معايير توحيد وفلترة الألفاظ والتنوع المعجمي',
          },
        ]}
        toolGuide={
          <ToolGuideButton
            toolId="comparator"
            label="دليل الأداة"
            size="md"
            variant="outline"
            tooltipText="دليل وشرح أداة مقارنة السور"
          />
        }
        subBar={
          <div className={`rounded-[8px] p-3 space-y-3 border transition-colors ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
          }`}>
            {/* Dynamic Surah Selector Cards Grid */}
            <div className="grid [grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr))] gap-2.5 items-stretch">
              {selectedSurahs.map((surah, index) => {
                const palette = getSurahPalette(surah.number, effectiveColorMap, index);
                return (
                  <div
                    key={surah.number}
                    className={`p-2.5 rounded-[8px] border flex flex-col justify-between space-y-1.5 transition-all shadow-2xs ${
                      isLight
                        ? `bg-[#FBF9F2] ${palette.borderLight}`
                        : `bg-[#172322] ${palette.border}`
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <div className="flex items-center gap-1.5 font-bold">
                        <span className={`w-2.5 h-2.5 rounded-full inline-block ${palette.dot}`}></span>
                        <span className={isLight ? palette.textLight : palette.text}>
                          السورة ({index + 1})
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                          {surah.isMeccan ? 'مكية' : 'مدنية'} • {surah.totalAyahs} آية
                        </span>
                        {selectedSurahs.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSurah(index)}
                            title="إزالة هذه السورة من المقارنة"
                            className={`p-0.5 rounded-md transition-colors cursor-pointer ${
                              isLight
                                ? 'text-[#53605E] hover:text-rose-600 hover:bg-rose-50'
                                : 'text-[#A8BCB9] hover:text-rose-400 hover:bg-rose-950/40'
                            }`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <ComparatorSurahPicker
                      index={index}
                      currentSurah={surah}
                      allSurahs={surahs}
                      onSelectSurah={(newNumber) => handleChangeSurah(index, newNumber)}
                      palette={palette}
                      isLight={isLight}
                      useAnalyticalUnits={isSplitActive}
                    />

                    <div className="flex items-center justify-between text-[10px] font-mono pt-0.5">
                      <span className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                        {getSurahWords(surah).toLocaleString()} {isSplitActive ? 'وحدة' : 'كلمة'} • {surah.totalChars.toLocaleString()} حرف
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectSurah(surah)}
                        className={`underline cursor-pointer hover:opacity-80 ${isLight ? palette.textLight : palette.text}`}
                      >
                        بصمة السورة ←
                      </button>
                    </div>
                  </div>
                );
              })}

              {selectedSurahs.length < MAX_COMPARATOR_SURAHS && (
                <button
                  type="button"
                  onClick={handleAddSurah}
                  className={`p-3 rounded-[8px] border border-dashed flex flex-col items-center justify-center gap-1.5 font-mono text-xs transition-all min-h-[92px] group cursor-pointer ${
                    isLight
                      ? 'border-[#DED8C9] bg-[#F7F4EA]/50 hover:bg-[#E8F1EF] hover:border-[#1A5C5C] text-[#53605E] hover:text-[#1A5C5C]'
                      : 'border-[#33433F] bg-[#172322]/40 hover:bg-[#163331] hover:border-[#2B7470] text-[#A8BCB9] hover:text-[#C5A16A]'
                  }`}
                >
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform group-hover:scale-110 ${
                    isLight ? 'bg-white shadow-2xs text-[#1A5C5C]' : 'bg-[#121C1B] text-[#C5A16A]'
                  }`}>
                    <Plus className="w-3.5 h-3.5" />
                  </div>
                  <span className="font-bold">+ إضافة سورة ({selectedSurahs.length}/{MAX_COMPARATOR_SURAHS})</span>
                </button>
              )}
            </div>

            {/* Compact Quick Presets Strip */}
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs pt-2 border-t border-[#DED8C9] dark:border-[#33433F]">
              <span className={`text-[10px] ${isLight ? 'text-ink-700 font-bold' : 'text-ink-400'}`}>سريعة:</span>
              <button
                type="button"
                onClick={() => setPreset([1, 114])}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer ${
                  isLight ? 'bg-ink-100 hover:bg-ink-200 text-ink-700' : 'bg-ink-800/90 hover:bg-ink-700 text-ink-300'
                }`}
              >
                الفاتحة ↔ الناس (2)
              </button>
              <button
                type="button"
                onClick={() => setPreset([2, 3])}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer ${
                  isLight ? 'bg-ink-100 hover:bg-ink-200 text-ink-700' : 'bg-ink-800/90 hover:bg-ink-700 text-ink-300'
                }`}
              >
                البقرة ↔ آل عمران (2)
              </button>
              <button
                type="button"
                onClick={() => setPreset([1, 112, 114])}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer ${
                  isLight ? 'bg-ink-100 hover:bg-ink-200 text-ink-700' : 'bg-ink-800/90 hover:bg-ink-700 text-ink-300'
                }`}
              >
                الفاتحة / الإخلاص / الناس (3)
              </button>
              <button
                type="button"
                onClick={() => setPreset([18, 19, 20])}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer ${
                  isLight ? 'bg-ink-100 hover:bg-ink-200 text-ink-700' : 'bg-ink-800/90 hover:bg-ink-700 text-ink-300'
                }`}
              >
                الكهف / مريم / طه (3)
              </button>
              <button
                type="button"
                onClick={() => setPreset([109, 112, 113, 114])}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30'
                }`}
              >
                المعوذات الأربع (4)
              </button>
              <button
                type="button"
                onClick={() => setPreset([57, 59, 61, 62, 64])}
                className={`px-2 py-0.5 rounded text-[10px] transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-[#E8F1EF] hover:bg-[#DCE9E5] text-[#1A5C5C] border border-[#DED8C9]'
                    : 'bg-[#183130] hover:bg-[#204947] text-[#79A9A0] border border-[#2B7470]/40'
                }`}
              >
                المسبحات (5)
              </button>
              <button
                type="button"
                onClick={() => setPreset([40, 41, 42, 43, 44, 45, 46])}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 shadow-xs'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 shadow-xs'
                }`}
                title="مقارنة فورية لسور الحواميم السبع (غافر حتى الأحقاف)"
              >
                الحواميم السبع (7)
              </button>
            </div>
          </div>
        }
      >
        {/* VIEW 1 (DEFAULT): EXECUTIVE SUMMARY + PAIRWISE COSINE + POLAR RADAR */}
        {activeView === 'overview-radar' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Cosine Similarity Strip */}
            <div className={`rounded-[8px] p-3 border transition-colors ${
              isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
            }`}>
              {selectedSurahs.length === 2 ? (
                <div className={`p-3 rounded-[8px] border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-colors ${
                  isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                }`}>
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-2 font-heading text-base font-bold">
                      {(() => {
                        const p0 = selectedSurahs[0] ? getSurahPalette(selectedSurahs[0].number, effectiveColorMap, 0) : COMPARATOR_PALETTE[0];
                        const p1 = selectedSurahs[1] ? getSurahPalette(selectedSurahs[1].number, effectiveColorMap, 1) : COMPARATOR_PALETTE[1];
                        return (
                          <>
                            <span className={isLight ? p0.textLight : p0.textSub}>{formatSurahName(selectedSurahs[0]?.name || '')}</span>
                            <ArrowLeftRight className="w-4 h-4 text-[#B8935F] shrink-0" />
                            <span className={isLight ? p1.textLight : p1.textSub}>{formatSurahName(selectedSurahs[1]?.name || '')}</span>
                          </>
                        );
                      })()}
                    </div>
                    <div className="h-4 w-px bg-[#DED8C9] dark:bg-[#33433F] hidden sm:block"></div>
                    <span className={`text-xs font-mono ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                      التشابه الكوزيني لتوزيع الحروف الـ {activeLetters.length}:
                    </span>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center">
                    <MathTooltip metricId="cosineSimilarity" value={`${pairwiseSimilarities[0]?.similarity}%`}>
                      <div className="flex items-center gap-1.5 font-mono">
                        <span className="text-xl font-bold text-[#1A5C5C] dark:text-[#C5A16A] tabular-nums">
                          {pairwiseSimilarities[0]?.similarity}%
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                          (pairwiseSimilarities[0]?.similarity || 0) >= 98
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                            : (pairwiseSimilarities[0]?.similarity || 0) >= 90
                              ? 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30'
                              : 'bg-[#B8935F]/20 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30'
                        }`}>
                          {(pairwiseSimilarities[0]?.similarity || 0) >= 98 ? 'توافق هجائي مرتفع جداً' : (pairwiseSimilarities[0]?.similarity || 0) >= 90 ? 'توافق هجائي مرتفع' : 'توافق هجائي أقل'}
                        </span>
                      </div>
                    </MathTooltip>

                    <button
                      type="button"
                      onClick={handleSwapTwo}
                      title="تبديل موقع السورتين"
                      className={`p-1.5 rounded-lg border text-xs font-mono transition-colors flex items-center gap-1 cursor-pointer ${
                        isLight
                          ? 'bg-[#FFFFFF] border-[#DED8C9] text-[#0F1419] hover:bg-[#F1ECE0]'
                          : 'bg-[#172322] border-[#33433F] text-[#F4F0E7] hover:bg-[#19332F]'
                      }`}
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline text-[10px]">تبديل</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`text-[11px] font-mono font-bold ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                      مصفوفة التشابه الثنائي بين السور المختارة ({pairwiseSimilarities.length} تقاطع):
                    </span>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-mono ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>
                        متوسط التوافق الإجمالي:
                      </span>
                      <MathTooltip metricId="pairwiseAverageSimilarity" value={`${averageSimilarity}%`}>
                        <span className="px-2 py-0.5 rounded bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30 font-mono font-bold text-xs tabular-nums">
                          {averageSimilarity}%
                        </span>
                      </MathTooltip>
                    </div>
                  </div>

                  <div className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr))] gap-2 font-mono text-xs">
                    {pairwiseSimilarities.map((pair, pIdx) => {
                      const p1 = getSurahPalette(pair.s1.number, effectiveColorMap, pair.idx1);
                      const p2 = getSurahPalette(pair.s2.number, effectiveColorMap, pair.idx2);
                      return (
                        <div
                          key={pIdx}
                          className={`p-2 rounded-lg border flex flex-col justify-between gap-1 transition-colors ${
                            isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] truncate">
                            <span className={`font-heading font-bold truncate ${isLight ? p1.textLight : p1.text}`}>
                              {formatSurahName(pair.s1.name)}
                            </span>
                            <span className="text-[#B8935F] text-[10px]">↔</span>
                            <span className={`font-heading font-bold truncate ${isLight ? p2.textLight : p2.text}`}>
                              {formatSurahName(pair.s2.name)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-[#DED8C9] dark:border-[#33433F]">
                            <span className={`text-[10px] ${isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}`}>التوافق:</span>
                            <MathTooltip metricId="cosineSimilarity" value={`${pair.similarity}%`}>
                              <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] tabular-nums">{pair.similarity}%</span>
                            </MathTooltip>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Summary Metrics Comparison Strip */}
            <div className="grid [grid-template-columns:repeat(auto-fit,minmax(175px,1fr))] gap-2 font-mono">
              {[
                {
                  label: 'عدد الآيات',
                  metricId: undefined,
                  getter: (s: SurahData) => s.totalAyahs,
                  format: (v: number) => `${v} آية`,
                },
                {
                  label: isSplitActive ? 'عدد الوحدات' : 'عدد الكلمات',
                  metricId: undefined,
                  getter: (s: SurahData) => getSurahWords(s),
                  format: (v: number) => v.toLocaleString('en-US'),
                },
                {
                  label: 'عدد الحروف',
                  metricId: undefined,
                  getter: (s: SurahData) => s.totalChars,
                  format: (v: number) => v.toLocaleString('en-US'),
                },
                {
                  label: 'تنوع المفردات (TTR)',
                  metricId: 'ttr',
                  getter: (s: SurahData) => getSurahTTR(s),
                  format: (v: number) => `${v}%`,
                },
                {
                  label: 'متوسط طول الآية',
                  metricId: 'avgAyahLengthWords',
                  getter: (s: SurahData) => getSurahAvgAyahWords(s),
                  format: (v: number) => `${v} ${isSplitActive ? 'و' : 'ك'}`,
                },
                {
                  label: 'الحروف الغائبة',
                  metricId: 'absentLetters',
                  getter: (s: SurahData) => s.letters.absentCount,
                  format: (v: number) => `${v} ح`,
                },
              ].map((m, idx) => (
                <div
                  key={idx}
                  className={`p-2.5 rounded-[8px] border space-y-1.5 transition-colors ${
                    isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                  }`}
                >
                  <div className={`text-[10px] text-center font-mono uppercase truncate ${
                    isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'
                  }`}>
                    {m.metricId ? (
                      <MathTooltip metricId={m.metricId} showUnderline={true}>
                        <span>{m.label}</span>
                      </MathTooltip>
                    ) : (
                      m.label
                    )}
                  </div>

                  <div
                    className="grid gap-1.5 text-[11px] text-center pt-1.5 border-t border-[#DED8C9] dark:border-[#33433F] tabular-nums"
                    style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, 62px), 1fr))` }}
                  >
                    {selectedSurahs.map((s, sIdx) => {
                      const palette = getSurahPalette(s.number, effectiveColorMap, sIdx);
                      const val = m.getter(s);
                      return (
                        <div key={`${s.number}-${sIdx}`} className="flex items-center justify-center gap-1 min-w-0" title={`${formatSurahName(s.name)}: ${m.format(val)}`}>
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${palette.dot}`} />
                          {m.metricId ? (
                            <MathTooltip metricId={m.metricId} value={m.format(val)} showUnderline={false}>
                              <span className={`font-bold truncate ${isLight ? palette.textLight : palette.text}`}>
                                {m.format(val)}
                              </span>
                            </MathTooltip>
                          ) : (
                            <span className={`font-bold truncate ${isLight ? palette.textLight : palette.text}`}>
                              {m.format(val)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Polar Radar Chart & Docked Letter Inspector */}
            <div className={`sci-bg sci-border rounded-[8px] p-4 shadow-sm transition-colors ${
              isLight ? 'bg-white border-ink-200' : 'bg-[#101817] border-ink-800'
            }`}>
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className={`text-sm font-bold flex items-center gap-2 ${
                    isLight ? 'text-ink-900' : 'text-ink-100'
                  }`}>
                    <span className="w-1.5 h-4 rounded-xs bg-[#1A5C5C] dark:bg-[#2B7470]"></span>
                    <span>مخطط الرادار المتجهي للحروف ({activeLetters.length} حرفاً) ({selectedSurahs.length} سور)</span>
                  </h3>
                  <p className={`text-[11px] font-mono mt-0.5 ${isLight ? 'text-ink-500' : 'text-ink-400'}`}>
                    {radarMetric === 'count'
                      ? `مقارنة التعداد الحقيقي (العدد الخام) لـ ${selectedSurahs.length} سور عبر المحاور الـ ${activeLetters.length}`
                      : `مقارنة البصمة الترددية النسبية (%) لـ ${selectedSurahs.length} سور على شبكة قطبية متعددة الأبعاد`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className={`flex items-center gap-1 p-1 rounded-[8px] border font-mono transition-colors ${
                    isLight ? 'bg-ink-100 border-ink-300' : 'bg-black/40 border-ink-800'
                  }`}>
                    <button
                      type="button"
                      onClick={() => setRadarMetric('percentage')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                        radarMetric === 'percentage'
                          ? 'bg-[#1A5C5C] text-white font-bold shadow-sm'
                          : isLight
                            ? 'text-ink-600 hover:text-ink-900'
                            : 'text-ink-400 hover:text-ink-200'
                      }`}
                      title="عرض مخطط الرادار بالنسبة المئوية من حروف كل سورة"
                    >
                      <Percent className="w-3.5 h-3.5" />
                      <span>النسبة المئوية (%)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRadarMetric('count')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs transition-all cursor-pointer ${
                        radarMetric === 'count'
                          ? 'bg-[#1A5C5C] text-white font-bold shadow-sm'
                          : isLight
                            ? 'text-ink-600 hover:text-ink-900'
                            : 'text-ink-400 hover:text-ink-200'
                      }`}
                      title="عرض مخطط الرادار بالتعداد الحقيقي للأحرف (العدد الخام)"
                    >
                      <Hash className="w-3.5 h-3.5" />
                      <span>التعداد الحقيقي (العدد الخام)</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
                    {selectedSurahs.map((surah, sIdx) => {
                      const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                      return (
                        <div key={surah.number} className={`flex items-center gap-1.5 font-bold ${
                          isLight ? palette.textLight : palette.textSub
                        }`}>
                          <span className={`w-2.5 h-2.5 rounded-sm inline-block ${palette.dot}`}></span>
                          <span>{surah.name}</span>
                          {radarMetric === 'count' && (
                            <span className="text-[10px] font-normal opacity-80">
                              ({(surah.totalChars ?? surah.letters?.totalLettersPlain ?? 0).toLocaleString('en-US')} حرف)
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sub-bar: Letter Ordering Selector */}
              <div className={`p-2.5 rounded-[8px] border flex flex-col md:flex-row items-start md:items-center justify-between gap-3 mb-3 transition-colors ${
                isLight ? 'bg-ink-50 border-ink-300/80 shadow-2xs' : 'bg-black/30 border-ink-800'
              }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                    isLight ? 'bg-teal-50 text-[#1A5C5C] border-teal-200' : 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                  }`}>
                    <ListOrdered className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-bold font-mono ${isLight ? 'text-ink-900' : 'text-ink-200'}`}>
                        ترتيب محاور الرادار:
                      </span>
                      <span className={`text-[11px] font-mono px-2 py-0.5 rounded font-bold ${
                        radarLetterOrder === 'quran-freq'
                          ? isLight ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : radarLetterOrder === 'abjad'
                            ? isLight ? 'bg-[#E8F1EF] text-[#1A5C5C] border border-[#DED8C9]' : 'bg-[#183130] text-[#79A9A0] border border-[#2B7470]/40'
                            : isLight ? 'bg-teal-100 text-teal-950 border border-teal-300' : 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                      }`}>
                        {radarLetterOrder === 'alphabet' && 'الهجائي القياسي (ا ب ت ث...)'}
                        {radarLetterOrder === 'abjad' && 'الأبجدي التاريخي (أبجد هوز...)'}
                        {radarLetterOrder === 'quran-freq' && 'التواتر القرآني العام (ا ل ن م...)'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className={`flex items-center gap-1 p-1 rounded-lg border font-mono text-xs shrink-0 ${
                  isLight ? 'bg-ink-200/80 border-ink-300' : 'bg-black/40 border-ink-800'
                }`}>
                  <button
                    type="button"
                    onClick={() => setRadarLetterOrder('alphabet')}
                    className={`px-3 py-1.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                      radarLetterOrder === 'alphabet'
                        ? 'bg-[#1A5C5C] text-white font-bold shadow-xs'
                        : isLight ? 'text-ink-700 hover:text-ink-950 font-medium' : 'text-ink-400 hover:text-ink-200'
                    }`}
                  >
                    <span>هجائي</span>
                    <span className="text-[10px] opacity-80 font-sans">(ا ب ت)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRadarLetterOrder('abjad')}
                    className={`px-3 py-1.5 rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                      radarLetterOrder === 'abjad'
                        ? 'bg-[#1A5C5C] text-white font-bold shadow-xs'
                        : isLight ? 'text-ink-700 hover:text-ink-950 font-medium' : 'text-ink-400 hover:text-ink-200'
                    }`}
                  >
                    <span>أبجد هوز</span>
                    <span className="text-[10px] opacity-80 font-sans">(ا ب ج)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRadarLetterOrder('quran-freq')}
                    className={`px-3 py-1.5 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                      radarLetterOrder === 'quran-freq'
                        ? 'bg-[#1A5C5C] text-white font-bold shadow-xs'
                        : isLight ? 'text-ink-700 hover:text-ink-950 font-medium' : 'text-ink-400 hover:text-ink-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>تواتر قرآني</span>
                    <span className="text-[10px] opacity-80 font-sans">(ا ل ن م)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className={`lg:col-span-7 xl:col-span-8 p-3 rounded-[8px] border ${
                  isLight ? 'bg-ink-50/70 border-ink-200' : 'bg-black/20 border-ink-800'
                }`}>
                  <div className="flex items-center justify-between mb-2 px-1">
                    <span className="text-[11px] font-mono text-ink-400">
                      مرر المؤشر أو اضغط على أي حرف لتحديث لوحة الفحص الجانبية
                    </span>
                    <span className="text-[11px] font-mono text-[#1A5C5C] dark:text-teal-400 font-bold">
                      الحرف النشط: «{activeRadarLetter}»
                    </span>
                  </div>
                  <div className="h-[460px] w-full min-w-0 overflow-hidden" dir="ltr">
                    <ResponsiveContainer
                      key={`${radarLetterOrder}-${radarMetric}-${selectedSurahs.map(s => s.number).join('-')}`}
                      width="100%"
                      height="100%"
                    >
                      <RadarChart
                        cx="50%"
                        cy="50%"
                        outerRadius="78%"
                        data={radarData}
                        onMouseMove={(state: any) => {
                          if (state && state.activeLabel) {
                            setActiveRadarLetter(state.activeLabel);
                          }
                        }}
                        onClick={(state: any) => {
                          if (state && state.activeLabel) {
                            setActiveRadarLetter(state.activeLabel);
                          }
                        }}
                      >
                        <PolarGrid stroke={isLight ? '#C7CEC9' : '#3A4A47'} strokeDasharray="3 3" />
                        <PolarAngleAxis
                          dataKey="letter"
                          tick={{ fill: isLight ? '#121C1B' : '#97A8A3', fontSize: 13, fontFamily: 'Amiri', fontWeight: 'bold' }}
                        />
                        <PolarRadiusAxis
                          angle={30}
                          domain={[0, 'auto']}
                          stroke={isLight ? '#97A8A3' : '#53605E'}
                          fontSize={9}
                          tickFormatter={(val: any) => {
                            if (radarMetric === 'count') {
                              if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
                              return String(val);
                            }
                            return `${val}%`;
                          }}
                        />

                        {selectedSurahs.map((surah, sIdx) => {
                          const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                          const strokeColor = isLight ? palette.hexLight : palette.hexDark;
                          return (
                            <Radar
                              key={surah.number}
                              name={surah.name}
                              dataKey={surah.name}
                              stroke={strokeColor}
                              strokeWidth={selectedSurahs.length >= 5 ? 1.8 : 2}
                              fill={strokeColor}
                              fillOpacity={selectedSurahs.length >= 5 ? 0.1 : 0.2}
                            />
                          );
                        })}
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Docked Side Panel for Active Radar Letter */}
                <div className={`lg:col-span-5 xl:col-span-4 p-4 rounded-[8px] border transition-colors ${
                  isLight ? 'bg-white border-ink-200 shadow-xs' : 'bg-ink-900/90 border-ink-800 shadow-sm'
                }`}>
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-ink-700/30">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-11 h-11 rounded-[8px] font-heading font-bold text-2xl flex items-center justify-center bg-teal-500/20 text-[#1A5C5C] dark:text-teal-400 border border-teal-500/40 shadow-xs shrink-0">
                        {activeRadarLetter}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className={`text-sm font-bold truncate ${isLight ? 'text-ink-900' : 'text-ink-100'}`}>
                            حرف «{activeRadarLetter}» ({ARABIC_LETTER_NAMES[activeRadarLetter] || 'حرف'})
                          </h4>
                          {quranLetterMetadata[activeRadarLetter] && (
                            <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono font-bold shrink-0 ${
                              isLight ? 'bg-teal-100 text-teal-950 border border-teal-300' : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                            }`}>
                              رتبة #{quranLetterMetadata[activeRadarLetter].rank} بالمصحف
                            </span>
                          )}
                        </div>
                        <p className={`text-[11px] font-mono mt-0.5 truncate ${isLight ? 'text-ink-600' : 'text-ink-400'}`}>
                          {radarMetric === 'count' ? 'مقارنة التعداد الفعلي' : 'مقارنة النسبة المئوية'}
                          {quranLetterMetadata[activeRadarLetter] && (
                            <span className="opacity-80"> • {quranLetterMetadata[activeRadarLetter].count.toLocaleString('en-US')} بالمصحف</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5 font-mono">
                    {selectedSurahs.map((surah, sIdx) => {
                      const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                      const pct = surah.letters?.plainPercentages?.[activeRadarLetter] ?? 0;
                      const count = surah.letters?.plainCounts?.[activeRadarLetter] ?? 0;
                      const allValues = selectedSurahs.map(s =>
                        radarMetric === 'count'
                          ? (s.letters?.plainCounts?.[activeRadarLetter] ?? 0)
                          : (s.letters?.plainPercentages?.[activeRadarLetter] ?? 0)
                      );
                      const maxVal = Math.max(...allValues, 0.0001);
                      const currentVal = radarMetric === 'count' ? count : pct;
                      const barPct = Math.min(100, Math.max(4, Number(((currentVal / maxVal) * 100).toFixed(1))));
                      const isTop = currentVal === maxVal && maxVal > 0;

                      return (
                        <div
                          key={surah.number}
                          className={`p-2.5 rounded-lg border transition-all ${
                            isLight ? 'bg-ink-50 border-ink-200' : 'bg-black/30 border-ink-800/80'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${palette.dot}`} />
                              <span className={`font-bold truncate ${isLight ? palette.textLight : palette.textSub}`}>
                                {surah.name}
                              </span>
                              {isTop && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-sans border border-amber-500/40">
                                  الأعلى
                                </span>
                              )}
                            </div>

                            <div className="text-left shrink-0 font-bold tabular-nums">
                              {(() => {
                                const formattedPct = (typeof pct === 'number' ? pct : Number(pct || 0)).toFixed(2);
                                return radarMetric === 'count' ? (
                                  <span className={isLight ? palette.textLight : palette.textSub}>
                                    {count.toLocaleString('en-US')} <span className="text-[10px] font-normal text-ink-400 font-mono">({formattedPct}%)</span>
                                  </span>
                                ) : (
                                  <span className={isLight ? palette.textLight : palette.textSub}>
                                    {formattedPct}% <span className="text-[10px] font-normal text-ink-400 font-mono">({count.toLocaleString('en-US')})</span>
                                  </span>
                                );
                              })()}
                            </div>
                          </div>

                          <div className="w-full bg-ink-700/20 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${barPct}%`,
                                backgroundColor: isLight ? palette.hexLight : palette.hex,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-4 pt-3 border-t border-ink-700/30">
                    <div className="flex items-center justify-between mb-2 text-[11px] font-mono">
                      <span className={isLight ? 'text-ink-700 font-bold' : 'text-ink-300'}>
                        تثبيت حرف محدد:
                      </span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        isLight ? 'bg-ink-200 text-ink-800' : 'bg-ink-800 text-ink-300'
                      }`}>
                        {activeRadarSequence.length} حرفاً
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {activeRadarSequence.map((l, idx) => {
                        const isSelected = activeRadarLetter === l;
                        const qMeta = quranLetterMetadata[l];
                        const rankNum = idx + 1;
                        return (
                          <button
                            key={l}
                            type="button"
                            onClick={() => setActiveRadarLetter(l)}
                            className={`relative h-8 rounded text-xs font-heading flex flex-col items-center justify-center transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#1A5C5C] text-white font-bold shadow-xs scale-105 ring-2 ring-teal-400/50 z-10'
                                : isLight
                                  ? 'bg-ink-100 hover:bg-teal-50 text-ink-800 border border-ink-200'
                                  : 'bg-ink-800/80 hover:bg-ink-700 text-ink-200 border border-ink-700/50'
                            }`}
                            title={`حرف ${l} (${ARABIC_LETTER_NAMES[l] || l}) - الرتبة #${qMeta?.rank ?? rankNum} في المصحف`}
                          >
                            <span className="text-xs leading-none font-bold">{l}</span>
                            <span className={`text-[8px] font-mono leading-none mt-0.5 opacity-70 ${isSelected ? 'text-white' : isLight ? 'text-ink-600' : 'text-ink-400'}`}>
                              {radarLetterOrder === 'quran-freq' ? `#${rankNum}` : `${rankNum}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: UNIFIED LETTERS VIEW (PARALLEL VARIANCE TABLE OR BAR CHART) */}
        {activeView === 'letters' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            <div className={`p-2.5 rounded-[8px] border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
              isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
            }`}>
              <div className={`inline-flex p-0.5 rounded-[6px] border text-xs ${
                isLight ? 'bg-[#EFECE2] border-[#DED8C9]' : 'bg-[#121C1B] border-[#33433F]'
              }`}>
                <button
                  type="button"
                  onClick={() => setLetterViewMode('table')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] font-mono transition-colors cursor-pointer ${
                    letterViewMode === 'table'
                      ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs dark:bg-[#2B7470]'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#B7C1BC] hover:text-[#F4F0E7]'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>جدول التباين المتوازي (Δ)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLetterViewMode('bar-chart')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] font-mono transition-colors cursor-pointer ${
                    letterViewMode === 'bar-chart'
                      ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs dark:bg-[#2B7470]'
                      : isLight ? 'text-[#53605E] hover:text-[#0F1419]' : 'text-[#B7C1BC] hover:text-[#F4F0E7]'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>مخطط الأعمدة المقارن</span>
                </button>
              </div>

              {letterViewMode === 'table' && (
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <input
                    type="text"
                    value={letterSearch}
                    onChange={(e) => setLetterSearch(e.target.value)}
                    placeholder="تصفية حرف..."
                    className={`w-28 px-2.5 py-1 rounded-[5px] border text-xs outline-none ${
                      isLight ? 'bg-white border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                    }`}
                  />
                  <span className={`text-[10px] ${isLight ? 'text-[#0F1419] font-bold' : 'text-[#A8BCB9]'}`}>ترتيب:</span>
                  <button
                    type="button"
                    onClick={() => setSortOption('variance')}
                    className={`px-2 py-1 rounded text-[10px] transition-colors cursor-pointer ${
                      sortOption === 'variance'
                        ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs'
                        : isLight ? 'bg-[#F1ECE0] text-[#53605E] hover:text-[#0F1419]' : 'bg-[#121C1B] text-[#A8BCB9] hover:text-[#F4F0E7]'
                    }`}
                  >
                    أعلى تباين (Δ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortOption('frequency')}
                    className={`px-2 py-1 rounded text-[10px] transition-colors cursor-pointer ${
                      sortOption === 'frequency'
                        ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs'
                        : isLight ? 'bg-[#F1ECE0] text-[#53605E] hover:text-[#0F1419]' : 'bg-[#121C1B] text-[#A8BCB9] hover:text-[#F4F0E7]'
                    }`}
                  >
                    أعلى تكرار
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortOption('alphabet')}
                    className={`px-2 py-1 rounded text-[10px] transition-colors cursor-pointer ${
                      sortOption === 'alphabet'
                        ? 'bg-[#1A5C5C] text-white font-bold shadow-2xs'
                        : isLight ? 'bg-[#F1ECE0] text-[#53605E] hover:text-[#0F1419]' : 'bg-[#121C1B] text-[#A8BCB9] hover:text-[#F4F0E7]'
                    }`}
                  >
                    أبجدي
                  </button>
                </div>
              )}
            </div>

            {letterViewMode === 'table' && (
              <div className={`sci-bg sci-border rounded-[8px] overflow-hidden shadow-2xs space-y-0 transition-colors ${
                isLight ? 'bg-[#FFFFFF] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
              }`}>
                <div className="max-h-[580px] overflow-y-auto overflow-x-auto min-w-0">
                  <table className={`w-full text-right text-xs ${selectedSurahs.length >= 6 ? 'min-w-[960px]' : 'min-w-[700px]'}`}>
                    <thead className={`sticky top-0 border-b font-mono text-[10px] uppercase z-10 ${
                      isLight ? 'bg-[#EFECE2] text-[#1A5C5C] border-[#DED8C9]' : 'bg-[#121C1B] text-[#C5A16A] border-[#33433F]'
                    }`}>
                <tr>
                  <th className="p-2.5">الحرف</th>
                  
                  {/* Dynamic Column Header for Each Selected Surah */}
                  {selectedSurahs.map((surah, sIdx) => {
                    const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                    return (
                      <th key={surah.number} className={`p-2.5 ${isLight ? palette.textLight : palette.textSub}`}>
                        {surah.name} (% / تكرار)
                      </th>
                    );
                  })}

                  <th className="p-2.5 text-amber-400">
                    <MathTooltip metricId="letterVariance" showUnderline={true}>
                      <span>التباين الأقصى (Δ)</span>
                    </MathTooltip>
                  </th>
                  <th className="p-2.5">السورة المتصدرة</th>
                  <th className="p-2.5">التوزيع التناسبي</th>
                </tr>
              </thead>
              <tbody className={`divide-y font-mono text-[11px] ${
                isLight ? 'divide-ink-200 text-ink-700' : 'divide-ink-800/80 text-ink-300'
              }`}>
                {lettersComparisonData.map(row => {
                  return (
                    <tr 
                      key={row.letter} 
                      className={`transition-colors ${
                        isLight ? 'hover:bg-ink-50' : 'hover:bg-ink-800/40'
                      }`}
                    >
                      {/* Letter glyph */}
                      <td className={`p-2.5 font-heading font-bold text-base ${
                        isLight ? 'text-ink-900' : 'text-ink-100'
                      }`}>
                        {row.letter}
                      </td>
                      
                      {/* Percent & Count for each Surah */}
                      {selectedSurahs.map((surah, sIdx) => {
                        const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                        const p = row.values[sIdx];
                        const c = row.counts[sIdx];
                        const formattedP = (typeof p === 'number' ? p : Number(p || 0)).toFixed(2);
                        return (
                          <td key={surah.number} className="p-2.5">
                            <MathTooltip metricId="letterPercentage" value={`${formattedP}%`} showUnderline={false}>
                              <span className={`font-semibold ${isLight ? palette.textLight : palette.textSub}`}>
                                {formattedP}%
                              </span> 
                            </MathTooltip>
                            <span className={`text-[10px] mr-1 ${isLight ? 'text-ink-600 font-medium' : 'text-ink-400'}`}>
                              ({c})
                            </span>
                          </td>
                        );
                      })}

                      {/* Variance Δ */}
                      <td className="p-2.5">
                        {(() => {
                          const formattedVariance = (typeof row.variance === 'number' ? row.variance : Number(row.variance || 0)).toFixed(2);
                          return (
                            <MathTooltip metricId="letterVariance" value={`${formattedVariance}%`} showUnderline={false}>
                              <span className={`px-1.5 py-0.5 rounded font-bold ${
                                row.variance >= 2.0 
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' 
                                  : row.variance >= 1.0 
                                  ? 'text-amber-400' 
                                  : (isLight ? 'text-ink-500' : 'text-ink-400')
                              }`}>
                                {formattedVariance}%
                              </span>
                            </MathTooltip>
                          );
                        })()}
                      </td>

                      {/* Dominant Surah Badge */}
                      <td className="p-2.5">
                        {row.dominantSurah ? (
                          (() => {
                            const domPalette = getSurahPalette(row.dominantSurah.number, effectiveColorMap, row.dominantIndex);
                            return (
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isLight ? domPalette.bgBadgeLight : domPalette.bgBadge
                              }`}>
                                {row.dominantSurah.name}
                              </span>
                            );
                          })()
                        ) : (
                          <span className={`text-[10px] ${isLight ? 'text-ink-600 font-medium' : 'text-ink-400'}`}>
                            متقارب
                          </span>
                        )}
                      </td>

                      {/* Mini visual bars in parallel */}
                      <td className="p-2.5 min-w-[120px]">
                        <div className="space-y-1">
                          {selectedSurahs.map((surah, sIdx) => {
                            const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                            const p = row.values[sIdx];
                            const formattedP = (typeof p === 'number' ? p : Number(p || 0)).toFixed(2);
                            return (
                              <div 
                                key={surah.number} 
                                className={`h-1.5 rounded-full overflow-hidden flex ${
                                  isLight ? 'bg-ink-200' : 'bg-ink-800'
                                }`}
                              >
                                <div 
                                  className={`h-full rounded-full transition-all ${palette.bar}`} 
                                  style={{ width: `${Math.min(100, Math.max(0, p))}%` }}
                                  title={`${surah.name}: ${formattedP}%`}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </td>

                    </tr>
                  );
                })}
                  </tbody>
                </table>
              </div>
            </div>
            )}

            {letterViewMode === 'bar-chart' && (() => {
              const [safeIdxA, safeIdxB] = resolveSafePair(barPairIndices, selectedIds.length);

              const barSurahANum = selectedIds[safeIdxA] ?? 1;
              const barSurahBNum = selectedIds[safeIdxB] ?? (selectedIds[0] === 1 ? 112 : 1);
              const barPaletteA = getSurahPalette(barSurahANum, effectiveColorMap, safeIdxA);
              const barPaletteB = getSurahPalette(barSurahBNum, effectiveColorMap, safeIdxB);

              return (
                <div className="space-y-3">
                  {selectedSurahs.length > 2 && (
                    <div className={`p-2.5 rounded-[8px] border flex flex-wrap items-center justify-between gap-2 text-xs font-mono ${
                      isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'
                    }`}>
                      <span className={isLight ? 'text-[#53605E]' : 'text-[#A8BCB9]'}>
                        اختر السورتين المعروضتين في مخطط الأعمدة الثنائي من بين السور المختارة ({selectedSurahs.length}):
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="السورة الأولى في مخطط الأعمدة"
                          value={safeIdxA}
                          onChange={(e) => {
                            const nextA = Number(e.target.value);
                            setBarPairIndices(prevPair => {
                              const [, currentB] = resolveSafePair(prevPair, selectedIdsRef.current.length);
                              const nextPair: [number, number] = [nextA, currentB];
                              barPairIndicesRef.current = nextPair;
                              return nextPair;
                            });
                          }}
                          className={`px-2 py-1 rounded border text-xs outline-none ${
                            isLight ? 'bg-white border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                          }`}
                        >
                          {selectedSurahs.map((s, idx) => (
                            <option key={`bar-a-${s.number}-${idx}`} value={idx} disabled={idx === safeIdxB}>
                              ({idx + 1}) {formatSurahName(s.name)}
                            </option>
                          ))}
                        </select>
                        <span className="text-[#B8935F]">↔</span>
                        <select
                          aria-label="السورة الثانية في مخطط الأعمدة"
                          value={safeIdxB}
                          onChange={(e) => {
                            const nextB = Number(e.target.value);
                            setBarPairIndices(prevPair => {
                              const [currentA] = resolveSafePair(prevPair, selectedIdsRef.current.length);
                              const nextPair: [number, number] = [currentA, nextB];
                              barPairIndicesRef.current = nextPair;
                              return nextPair;
                            });
                          }}
                          className={`px-2 py-1 rounded border text-xs outline-none ${
                            isLight ? 'bg-white border-[#DED8C9] text-[#0F1419]' : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7]'
                          }`}
                        >
                          {selectedSurahs.map((s, idx) => (
                            <option key={`bar-b-${s.number}-${idx}`} value={idx} disabled={idx === safeIdxA}>
                              ({idx + 1}) {formatSurahName(s.name)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                  <LetterComparisonBarChart
                    surahs={surahs}
                    letterStats={letterStats}
                    surahANum={barSurahANum}
                    surahBNum={barSurahBNum}
                    paletteA={barPaletteA}
                    paletteB={barPaletteB}
                    onSurahAChange={(newNum) => {
                      const [currA] = resolveSafePair(barPairIndicesRef.current, selectedIdsRef.current.length);
                      handleChangeSurah(currA, newNum);
                    }}
                    onSurahBChange={(newNum) => {
                      const [, currB] = resolveSafePair(barPairIndicesRef.current, selectedIdsRef.current.length);
                      handleChangeSurah(currB, newNum);
                    }}
                    onPairChange={(newA, newB) => {
                      const [currA, currB] = resolveSafePair(barPairIndicesRef.current, selectedIdsRef.current.length);
                      handleChangePair(currA, currB, newA, newB);
                    }}
                    hideSurahSelectors={true}
                    onSelectSurah={onSelectSurah}
                    onOpenInReader={onOpenInReader}
                  />
                </div>
              );
            })()}
          </div>
        )}

      {/* VIEW 3: WORDS COMPARISON & SHARED VOCABULARY */}
      {activeView === 'words' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className={`sci-bg sci-border rounded-[8px] p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm transition-colors ${
            isLight ? 'bg-white border-ink-200' : 'bg-[#101817] border-ink-800'
          }`}>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className={`text-sm font-bold flex items-center gap-2 ${
                  isLight ? 'text-ink-900' : 'text-ink-100'
                }`}>
                  <span className="w-1.5 h-4 rounded-xs bg-[#1A5C5C] dark:bg-[#2B7470]"></span>
                  <span>مقارنة الألفاظ والتنوع المعجمي (Lexical Comparison & TTR)</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsLexicalFilterDrawerOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] border text-[11px] font-medium transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#1A5C5C] hover:border-[#1A5C5C]'
                      : 'bg-[#121C1B] border-[#33433F] text-[#79A9A0] hover:border-[#2B7470]'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>تعديل فلاتر المفردات</span>
                  {activeLexicalFilterCount > 0 && (
                    <span className="font-mono font-bold text-[10px] px-1 rounded bg-[#1A5C5C] text-white">
                      {activeLexicalFilterCount}
                    </span>
                  )}
                </button>
              </div>
              <p className={`text-[11px] font-mono ${isLight ? 'text-ink-500' : 'text-ink-400'}`}>
                قوائم الكلمات الـ {lexicalOptions.topWordsCount} الأكثر تكراراً وفق المعايير والفلترة المختارة مع نسبتها ومعدل التنوع
              </p>
            </div>
            
            {/* TTR badges for all selected surahs with mode awareness */}
            <div className="text-[11px] font-mono flex flex-wrap items-center gap-3">
              {selectedSurahs.map((surah, sIdx) => {
                const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                const lex = surahLexicalResults[sIdx];
                const ttrValue = lex ? lex.activeTTR : getSurahTTR(surah);
                const modeLabel =
                  effectiveLexicalOptions.ttrCalculationMode === 'filtered'
                    ? 'مُصفّى'
                    : 'شامل — قبل الاستبعاد';
                return (
                  <div key={surah.number} className="flex flex-col items-start sm:items-end">
                    <span className={isLight ? palette.textLight : palette.textSub}>
                      TTR {surah.name}: <strong>{ttrValue}%</strong> <span className="text-[10px] opacity-75">({modeLabel})</span>
                    </span>
                    {lex && (
                      <span className={`text-[9px] font-mono ${isLight ? 'text-ink-500' : 'text-ink-400'}`}>
                        N={lex.displayTotalTokens} · V={lex.displayUniqueWords}
                        {lex.excludedTokensCount > 0
                          ? ` · مستبعد ${lex.excludedTokensCount} (المُصفّى: ${lex.totalFilteredTokens} / ${lex.uniqueFilteredWords})`
                          : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {(isSplitActive ||
            effectiveNormLevel === 'L5' ||
            !activeProfile.wordRules.stripDiacriticsInLexical ||
            !activeProfile.wordRules.normalizeAlifsInLexical ||
            activeProfile.wordRules.normalizeTaaMarbutaToHaaInLexical ||
            !activeProfile.wordRules.preserveStandaloneHamzaInLexical) && (
            <div className={`p-3 rounded-[8px] border text-xs leading-relaxed ${
              isLight ? 'bg-teal-50/70 border-teal-200 text-teal-900' : 'bg-teal-950/30 border-teal-800/50 text-teal-200'
            }`}>
              <strong>عقد التحليل المعجمي النشط ({activeProfile.name}):</strong> تُقارن جميع السور المختارة هنا بالضوابط الموحدة نفسها: التقطيع ({tokenizationLabel})، والمستوى ({effectiveNormLevel})
              {!activeProfile.wordRules.stripDiacriticsInLexical ? '، مع الإبقاء على التشكيل' : ''}
              {!activeProfile.wordRules.normalizeAlifsInLexical ? '، مع التمييز بين صور الألف' : ''}
              {activeProfile.wordRules.normalizeTaaMarbutaToHaaInLexical ? '، وتوحيد (ة→ه)' : ''}
              {!activeProfile.wordRules.preserveStandaloneHamzaInLexical ? '، وإسقاط (ء)' : ''}.
            </div>
          )}

          {/* Interactive Hint Banner for Clicking Words */}
          <div className={`px-3 py-2 rounded-[8px] text-xs flex items-center justify-between gap-2 border transition-colors ${
            isLight ? 'bg-teal-50 text-teal-900 border-teal-200' : 'bg-teal-950/40 text-teal-200 border-teal-800/40'
          }`}>
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-teal-500 dark:text-teal-400 shrink-0" />
              <span>
                <strong>تصفح الآيات الحصرية:</strong> اضغط على أي كلمة في القوائم أدناه لعرض قائمة الآيات التي تحتوي على تلك الكلمة حصراً داخل تلك السورة دون بقية السورة.
              </span>
            </div>
            <span className="text-[10px] font-mono text-teal-500 dark:text-teal-400 opacity-80 hidden sm:inline">
              (انقر على أي بطاقة كلمة)
            </span>
          </div>

          {/* Dynamic Grid of Top Words for each Surah */}
          <div className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3">
            {selectedSurahs.map((surah, sIdx) => {
              const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
              const lex = surahLexicalResults[sIdx];
              const topList = lex ? lex.topWords : [];
              const totalFilteredTokens = lex ? lex.totalFilteredTokens : getSurahWords(surah);

              return (
                <div 
                  key={surah.number}
                  className={`sci-bg sci-border rounded-[8px] p-3.5 space-y-2.5 transition-colors ${
                    isLight ? 'bg-white border-ink-200' : 'bg-[#101817] border-ink-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b pb-2 border-ink-700/40">
                    <h4 className={`font-heading font-bold text-sm flex items-center gap-1.5 ${
                      isLight ? palette.textLight : palette.text
                    }`}>
                      <span className={`w-2 h-2 rounded-full ${palette.dot}`}></span>
                      أكثر كلمات {formatSurahName(surah.name)}
                    </h4>
                    <div className="text-[10px] font-mono text-ink-400 text-left">
                      <div>
                        {topList.length} من {lex?.uniqueFilteredWords ?? topList.length} مفردة ({totalFilteredTokens} وحدة مُصفّاة)
                      </div>
                      {isSplitActive && lex && (
                        <div className="text-[9px] opacity-80">
                          {lex.totalSpellingWords} إملائية ← {lex.totalAnalyticalUnits} تحليلية
                        </div>
                      )}
                    </div>
                  </div>

                  {topList.length === 0 ? (
                    <div className="p-4 text-center text-xs text-ink-400 italic">
                      لا توجد كلمات مطابقة للمعايير المحددة حالياً. جرّب تخفيف الفلاتر.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {topList.map((w, i) => (
                        <div 
                          key={i} 
                          onClick={() => {
                            const cSurah = corpus?.find(c => c.number === surah.number);
                            setSelectedWordModalData({
                              word: w.word,
                              wordItem: w,
                              surah,
                              corpusSurah: cSurah,
                            });
                          }}
                          className={`p-2.5 rounded-[8px] text-xs font-mono border transition-all space-y-1 cursor-pointer group hover:scale-[1.01] ${
                            isLight 
                              ? 'bg-ink-50 hover:bg-teal-50/70 border-ink-200 hover:border-teal-300 hover:shadow-xs' 
                              : 'bg-[#101817] hover:bg-[#172322] border-ink-800 hover:border-teal-500/50 hover:shadow-md'
                          }`}
                          title={`انقر لعرض الآيات التي تحتوي على «${w.word}» حصراً في ${formatSurahName(surah.name)}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`font-heading font-bold text-base group-hover:text-teal-400 transition-colors ${
                                isLight ? 'text-ink-900' : 'text-ink-100'
                              }`}>
                                {i + 1}. {w.word}
                              </span>
                              <span className="text-[10px] text-teal-400 font-sans opacity-0 group-hover:opacity-100 transition-opacity hidden sm:flex items-center gap-0.5">
                                <BookOpen className="w-3 h-3" />
                                <span>عرض الآيات</span>
                              </span>
                            </div>
                            <span className={`font-bold shrink-0 ${isLight ? palette.textLight : palette.textSub}`}>
                              {w.count} مرة ({w.percentage}%)
                            </span>
                          </div>

                          {/* Merged variants indicator (e.g. والله, بالله merged under الله) */}
                          {w.mergedVariants && w.mergedVariants.length > 1 && (
                            <div className="text-[10px] flex flex-wrap items-center gap-1 pt-1 border-t border-ink-700/30">
                              <span className="text-emerald-400 font-semibold text-[9px]">يشمل الصيغ:</span>
                              {w.mergedVariants.map((v, vIdx) => (
                                <span 
                                  key={vIdx} 
                                  className={`px-1.5 py-0.2 rounded text-[10px] ${
                                    isLight 
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                                      : 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40'
                                  }`}
                                >
                                  {v.variant} ({v.count})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Shared Vocabulary Box (if common words exist) */}
          {sharedWords.length > 0 && (
            <div className={`p-3.5 rounded-[8px] border space-y-2.5 transition-colors ${
              isLight ? 'bg-teal-50/50 border-teal-200' : 'bg-ink-900/40 border-teal-500/30'
            }`}>
              <div className="flex items-center justify-between">
                <h4 className={`font-heading font-bold text-sm flex items-center gap-1.5 ${
                  isLight ? 'text-[#1A5C5C]' : 'text-teal-300'
                }`}>
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  الألفاظ المشتركة بين السور المختارة (المعجم المتطابق)
                </h4>
                <span className={`text-[10px] font-mono ${isLight ? 'text-ink-500' : 'text-ink-400'}`}>
                  {sharedWords.length} ألفاظ متكررة في جميع السور المختارة (وفق المعايير الحالية)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {sharedWords.map((item, idx) => (
                  <div 
                    key={idx}
                    className={`p-2.5 rounded-lg border text-xs font-mono space-y-2 ${
                      isLight ? 'bg-white border-ink-200' : 'bg-[#101817] border-ink-800'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b pb-1 border-ink-700/40">
                      <span className={`font-heading font-bold text-sm ${isLight ? 'text-ink-900' : 'text-ink-100'}`}>
                        {item.word}
                      </span>
                      <span className="text-[10px] text-amber-400 font-bold">مشترك</span>
                    </div>

                    {item.variantsSummary && (
                      <div className="text-[9px] text-emerald-400">
                        الصيغ: {item.variantsSummary}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      {selectedSurahs.map((surah, sIdx) => {
                        const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                        const count = item.counts[sIdx];
                        return (
                          <button
                            key={surah.number}
                            type="button"
                            onClick={() => {
                              const cSurah = corpus?.find(c => c.number === surah.number);
                              const matchedWordItem =
                                surahLexicalResults[sIdx]?.allFilteredWords?.find(
                                  w => w.word === item.word
                                );
                              setSelectedWordModalData({
                                word: item.word,
                                wordItem: matchedWordItem,
                                surah,
                                corpusSurah: cSurah,
                              });
                            }}
                            className={`px-1.5 py-0.5 rounded border transition-all hover:scale-105 flex items-center gap-0.5 ${
                              isLight 
                                ? `${palette.textLight} hover:bg-teal-100 border-ink-200` 
                                : `${palette.textSub} hover:bg-ink-800 border-ink-700`
                            }`}
                            title={`عرض آيات ${formatSurahName(surah.name)} الحاوية للفظ «${item.word}» حصراً`}
                          >
                            <BookOpen className="w-2.5 h-2.5" />
                            <span>{surah.name}: {count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      {/* VIEW 4: AYAHS & RHYMES (MULTI-SURAH) */}
      {activeView === 'ayahs' && (
        <div className="space-y-3 animate-in fade-in duration-200">
          <div className={`sci-bg sci-border rounded-[8px] p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-sm transition-colors ${
            isLight ? 'bg-white border-ink-200' : 'bg-[#101817] border-ink-800'
          }`}>
            <div>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${
                isLight ? 'text-ink-900' : 'text-ink-100'
              }`}>
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400"></span>
                <span>مقارنة الآيات وهندسة فواصل القوافي (Verse Endings & Rhymes)</span>
              </h3>
              <p className={`text-[11px] font-mono ${isLight ? 'text-ink-500' : 'text-ink-400'}`}>
                تحليل القوافي وفواصل رؤوس الآيات الست الأكثر هيمنة على إيقاع السور المختارة
              </p>
            </div>

            {/* Average Verse Length across all surahs */}
            <div className="text-[11px] font-mono flex flex-wrap items-center gap-3">
              {selectedSurahs.map((surah, sIdx) => {
                const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
                return (
                  <span key={surah.number} className={isLight ? palette.textLight : palette.textSub}>
                    متوسط {surah.name}: <strong>{getSurahAvgAyahWords(surah)} {isSplitActive ? 'وحدة/آية' : 'ك/آية'}</strong>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Dynamic Grid for Rhymes */}
          <div className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3">
            {selectedSurahs.map((surah, sIdx) => {
              const palette = getSurahPalette(surah.number, effectiveColorMap, sIdx);
              return (
                <div 
                  key={surah.number}
                  className={`sci-bg sci-border rounded-[8px] p-3.5 space-y-2.5 transition-colors ${
                    isLight ? 'bg-white border-ink-200' : 'bg-[#101817] border-ink-800'
                  }`}
                >
                  <h4 className={`font-heading font-bold text-sm flex items-center gap-1.5 ${
                    isLight ? palette.textLight : palette.text
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${palette.dot}`}></span>
                    فواصل وقوافي {formatSurahName(surah.name)}
                  </h4>
                  <div className="space-y-1">
                    {(surah.ayahs?.verseEndings || []).slice(0, 6).map((r, i) => (
                      <div 
                        key={i} 
                        onClick={() => setSelectedRhymeModalData({
                          rhymeTitle: r.pattern,
                          rhymeValue: r.pattern,
                          surahNumber: surah.number,
                          surahName: surah.name,
                          expectedCount: r.count,
                          expectedPercentage: r.percentage
                        })}
                        className={`flex items-center justify-between p-2 rounded text-xs font-mono border transition-all cursor-pointer group hover:scale-[1.02] active:scale-95 shadow-2xs ${
                          isLight 
                            ? 'bg-ink-50 hover:bg-[#F4F9F7] border-ink-200 hover:border-[#1A5C5C]/50' 
                            : 'bg-[#101817] hover:bg-[#162725] border-ink-800 hover:border-[#79A9A0]/50'
                        }`}
                        title={`انقر لعرض آيات قافية «${r.pattern}» في ${formatSurahName(surah.name)} (${r.count} آية)`}
                      >
                        <span className={`font-heading font-bold text-sm ${isLight ? palette.textLight : palette.textSub} group-hover:text-[#1A5C5C] dark:group-hover:text-[#79A9A0] transition-colors`}>
                          {r.pattern}
                        </span>
                        <span className={isLight ? 'text-ink-600' : 'text-ink-300'}>
                          {r.count} آية ({r.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      </ResearchLabShell>

      {/* ON-DEMAND DRAWER: LEXICAL FILTER & NORMALIZATION CONTROL PANEL */}
      <LabDrawer
        isOpen={isLexicalFilterDrawerOpen}
        onClose={() => setIsLexicalFilterDrawerOpen(false)}
        title="فلاتر المفردات ومعايير التوحيد المعجمي"
        subtitle="اضبط استبعاد حروف المعاني، وتوحيد السوابق، وعدد الألفاظ العليا وطريقة حساب TTR."
        icon={<SlidersHorizontal className="w-4 h-4" />}
      >
        <LexicalFilterControlPanel
          options={lexicalOptions}
          onChange={setLexicalOptions}
          activeSurahsCount={selectedSurahs.length}
          normalizationLevel={effectiveNormLevel}
          onChangeNormalizationLevel={setNormalizationLevel}
          defaultExpanded
        />
      </LabDrawer>

      {/* EXCLUSIVE WORD VERSES MODAL */}
      {selectedWordModalData && (
        <WordVersesModal
          isOpen={Boolean(selectedWordModalData)}
          onClose={() => setSelectedWordModalData(null)}
          word={selectedWordModalData.word}
          wordItem={selectedWordModalData.wordItem}
          surahName={selectedWordModalData.surah.name}
          surahNumber={selectedWordModalData.surah.number}
          totalSurahAyahs={selectedWordModalData.surah.totalAyahs}
          corpusSurah={selectedWordModalData.corpusSurah}
          lexicalOptions={effectiveLexicalOptions}
          normalizationLevel={effectiveNormLevel}
          activeProfile={activeProfile}
          onOpenInReader={onOpenInReader}
        />
      )}

      {/* INTERACTIVE RHYME VERSES MODAL */}
      {selectedRhymeModalData && (
        <RhymeVersesModal
          isOpen={Boolean(selectedRhymeModalData)}
          onClose={() => setSelectedRhymeModalData(null)}
          rhymeTitle={selectedRhymeModalData.rhymeTitle}
          rhymeValue={selectedRhymeModalData.rhymeValue}
          rhymeType="pattern"
          surahNumber={selectedRhymeModalData.surahNumber}
          surahName={selectedRhymeModalData.surahName}
          expectedCount={selectedRhymeModalData.expectedCount}
          expectedPercentage={selectedRhymeModalData.expectedPercentage}
          onOpenInReader={onOpenInReader}
        />
      )}

    </div>
  );
};

export const SurahComparator = React.memo(SurahComparatorComponent);
