import React, { useMemo } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Compass,
  FlaskConical,
  GitCompare,
  Hash,
  Layers,
  Map as MapIcon,
  Search,
  SlidersHorizontal,
  Type,
} from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  extractPrimeLetters,
  PrimeCoordinateMode,
  PrimeElementKind,
  PrimeScope,
  RelationQueryConfig,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { SurahSortKey } from './PrimeSurahsSection';
import { VersesViewMode } from './PrimeVersesSection';
import { WordsViewMode } from './PrimeWordsSection';
import { DistFilter, DistSortKey } from './PrimeDistributionMap';
import { RELATION_PRESET_EXAMPLES } from './PrimeRelationsDetector';

export type PrimeLabSection =
  | 'surahs'
  | 'verses'
  | 'words'
  | 'letters'
  | 'distribution'
  | 'relations'
  | 'hypotheses';

export const PRIME_LAB_CORE_SECTIONS: Array<{
  id: PrimeLabSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'surahs', label: '١. السور', icon: Compass },
  { id: 'verses', label: '٢. الآيات', icon: BookOpen },
  { id: 'words', label: '٣. الكلمات', icon: Layers },
  { id: 'letters', label: '٤. الحروف', icon: Type },
];

export const PRIME_LAB_EXPLORATION_TOOLS: Array<{
  id: PrimeLabSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'distribution', label: 'خريطة التوزيع الأولي', icon: MapIcon },
  { id: 'relations', label: 'كاشف العلاقات العددية', icon: GitCompare },
  { id: 'hypotheses', label: 'مختبر الفرضيات', icon: FlaskConical },
];

interface PrimeSidebarControlsProps {
  index: QuranicPositionIndex;
  activeMushafLabel: string;
  activeProfileName: string;
  activeSection: PrimeLabSection;
  onSectionChange: (section: PrimeLabSection) => void;
  // Shared scope & coordinates
  sharedScope: PrimeScope;
  onSharedScopeChange: (scope: PrimeScope) => void;
  sharedSurahNumber: number;
  onSharedSurahChange: (surahNumber: number) => void;
  sharedCoordinateMode: PrimeCoordinateMode;
  onSharedCoordinateModeChange: (mode: PrimeCoordinateMode) => void;
  // Section 1: Surahs
  surahSearch: string;
  onSurahSearchChange: (val: string) => void;
  surahRevelation: 'all' | 'meccan' | 'medinan';
  onSurahRevelationChange: (val: 'all' | 'meccan' | 'medinan') => void;
  surahSortBy: SurahSortKey;
  surahSortDir: 'asc' | 'desc';
  onSurahSortClick: (key: SurahSortKey) => void;
  // Section 2: Verses
  versesViewMode: VersesViewMode;
  onVersesViewModeChange: (mode: VersesViewMode) => void;
  versesFilter: string;
  onVersesFilterChange: (val: string) => void;
  // Section 3: Words
  wordsViewMode: WordsViewMode;
  onWordsViewModeChange: (mode: WordsViewMode) => void;
  wordsFilter: string;
  onWordsFilterChange: (val: string) => void;
  wordsSurahFilter: number;
  onWordsSurahFilterChange: (surahNum: number) => void;
  // Section 4: Letters
  lettersCanonical: string;
  onLettersCanonicalChange: (canonical: string) => void;
  lettersFilter: string;
  onLettersFilterChange: (val: string) => void;
  // Tool A: Distribution
  distElementKind: Exclude<PrimeElementKind, 'surah'>;
  onDistElementKindChange: (kind: Exclude<PrimeElementKind, 'surah'>) => void;
  distFilter: DistFilter;
  onDistFilterChange: (filter: DistFilter) => void;
  distSortBy: DistSortKey;
  distSortDir: 'asc' | 'desc';
  onDistSortClick: (key: DistSortKey) => void;
  // Tool B: Relations
  relElementKind: PrimeElementKind;
  onRelElementKindChange: (kind: PrimeElementKind) => void;
  relScope: PrimeScope;
  onRelScopeChange: (scope: PrimeScope) => void;
  relSurahNumber: number;
  onRelSurahChange: (surahNum: number) => void;
  relCoordinateMode: PrimeCoordinateMode;
  onRelCoordinateModeChange: (mode: PrimeCoordinateMode) => void;
  relOnlyPrime: boolean;
  onRelOnlyPrimeChange: (onlyPrime: boolean) => void;
  onApplyRelationPreset: (config: RelationQueryConfig) => void;
  // Tool C: Hypotheses
  hypElementKind: PrimeElementKind;
  onHypElementKindChange: (kind: PrimeElementKind) => void;
  hypScope: PrimeScope;
  onHypScopeChange: (scope: PrimeScope) => void;
  hypSurahNumber: number;
  onHypSurahChange: (surahNum: number) => void;
  hypCoordinateMode: PrimeCoordinateMode;
  onHypCoordinateModeChange: (mode: PrimeCoordinateMode) => void;
  hypOnlyPrime: boolean;
  onHypOnlyPrimeChange: (onlyPrime: boolean) => void;
}

export const PrimeSidebarControls: React.FC<PrimeSidebarControlsProps> = ({
  index,
  activeMushafLabel,
  activeProfileName,
  activeSection,
  onSectionChange,
  sharedScope,
  onSharedScopeChange,
  sharedSurahNumber,
  onSharedSurahChange,
  sharedCoordinateMode,
  onSharedCoordinateModeChange,
  surahSearch,
  onSurahSearchChange,
  surahRevelation,
  onSurahRevelationChange,
  surahSortBy,
  surahSortDir,
  onSurahSortClick,
  versesViewMode,
  onVersesViewModeChange,
  versesFilter,
  onVersesFilterChange,
  wordsViewMode,
  onWordsViewModeChange,
  wordsFilter,
  onWordsFilterChange,
  wordsSurahFilter,
  onWordsSurahFilterChange,
  lettersCanonical,
  onLettersCanonicalChange,
  lettersFilter,
  onLettersFilterChange,
  distElementKind,
  onDistElementKindChange,
  distFilter,
  onDistFilterChange,
  distSortBy,
  distSortDir,
  onDistSortClick,
  relElementKind,
  onRelElementKindChange,
  relScope,
  onRelScopeChange,
  relSurahNumber,
  onRelSurahChange,
  relCoordinateMode,
  onRelCoordinateModeChange,
  relOnlyPrime,
  onRelOnlyPrimeChange,
  onApplyRelationPreset,
  hypElementKind,
  onHypElementKindChange,
  hypScope,
  onHypScopeChange,
  hypSurahNumber,
  onHypSurahChange,
  hypCoordinateMode,
  onHypCoordinateModeChange,
  hypOnlyPrime,
  onHypOnlyPrimeChange,
}) => {
  const availableLetters = useMemo(() => {
    if (activeSection !== 'letters') return [];
    const items = extractPrimeLetters(index, sharedScope, sharedCoordinateMode, sharedSurahNumber);
    const counts = new Map<string, { canonical: string; name: string; count: number }>();
    for (const it of items) {
      const c = it.letter.canonical;
      const existing = counts.get(c);
      if (existing) {
        existing.count++;
      } else {
        counts.set(c, { canonical: c, name: it.letter.letterName, count: 1 });
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [activeSection, index, sharedScope, sharedCoordinateMode, sharedSurahNumber]);

  const inputClass =
    'w-full px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-[11px] text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]';

  const labelClass = 'text-[10px] font-bold text-[#4D6260] dark:text-[#8B9B96]';

  const segBtnClass = (active: boolean) =>
    `flex-1 px-1.5 py-1 rounded-[4px] text-[11px] font-sans-arabic text-center cursor-pointer transition-colors whitespace-nowrap truncate ${
      active
        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] font-bold'
        : 'text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#122B2A] dark:hover:text-[#F4F0E7]'
    }`;

  const renderSharedScopeAndSurah = (scopeLabels: [string, string]) => (
    <div className="space-y-1.5">
      <div className={labelClass}>نطاق البحث</div>
      <div className="flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 gap-0.5">
        <button
          type="button"
          onClick={() => onSharedScopeChange('surah')}
          className={segBtnClass(sharedScope === 'surah')}
        >
          {scopeLabels[0]}
        </button>
        <button
          type="button"
          onClick={() => onSharedScopeChange('quran')}
          className={segBtnClass(sharedScope === 'quran')}
        >
          {scopeLabels[1]}
        </button>
      </div>

      {sharedScope === 'surah' && (
        <select
          value={sharedSurahNumber}
          onChange={(e) => onSharedSurahChange(parseInt(e.target.value, 10))}
          aria-label="اختيار السورة"
          className={`${inputClass} font-bold`}
        >
          {index.surahBounds.map((b) => (
            <option key={b.surahNumber} value={b.surahNumber}>
              {b.surahNumber}. {formatSurahName(b.surahName)} ({b.totalVerses} آية)
            </option>
          ))}
        </select>
      )}
    </div>
  );

  const renderCoordinateToggle = (
    value: PrimeCoordinateMode,
    onChange: (mode: PrimeCoordinateMode) => void,
    label = 'مرجعية الترقيم'
  ) => (
    <div className="space-y-1.5">
      <div className={labelClass}>{label}</div>
      <div className="flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 gap-0.5">
        <button
          type="button"
          onClick={() => onChange('local')}
          className={segBtnClass(value === 'local')}
        >
          الموضع المحلي
        </button>
        <button
          type="button"
          onClick={() => onChange('global')}
          className={segBtnClass(value === 'global')}
        >
          الموضع العام
        </button>
      </div>
    </div>
  );

  return (
    <div className="divide-y divide-[#DED8C9] dark:divide-[#33433F]">
      {/* Zone 1: Compact Identity & Active Mushaf Summary */}
      <div className="px-3 py-2.5 space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="p-1 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 shrink-0">
            <Hash className="w-3.5 h-3.5" />
          </span>
          <h1 className="text-sm font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7] truncate">
            فهرس المواضع الأولية
          </h1>
        </div>
        <div
          className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] truncate"
          title={`${activeMushafLabel} · ${activeProfileName}`}
        >
          <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{activeMushafLabel}</span>
          <span className="mx-1 text-[#C5A16A]">·</span>
          <span>{activeProfileName}</span>
        </div>
        <div className="font-mono tabular-nums text-[10px] text-[#4D6260] dark:text-[#8B9B96] flex items-center gap-1 whitespace-nowrap truncate">
          <span>{index.totalVerses.toLocaleString()} آية</span>
          <span className="text-[#C5A16A]">·</span>
          <span>{index.totalWords.toLocaleString()} كلمة</span>
          <span className="text-[#C5A16A]">·</span>
          <span>{index.totalChars.toLocaleString()} حرف</span>
        </div>
      </div>

      {/* Zone 2: Compact 2-Column Navigation (7 Labs Sections) */}
      <nav aria-label="أقسام مختبر المواضع الأولية" className="px-3 py-2.5 space-y-2">
        <div className="space-y-1">
          <div className="text-[10px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
            الأقسام الأساسية
          </div>
          <div className="grid grid-cols-2 gap-1">
            {PRIME_LAB_CORE_SECTIONS.map((sec) => {
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => onSectionChange(sec.id)}
                  title={sec.label}
                  className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[5px] text-[11px] font-sans-arabic border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                      : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9]/70 dark:border-[#33433F]/70 hover:border-[#1A5C5C] hover:text-[#122B2A] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  <sec.icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1 pt-1.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60">
          <div className="text-[10px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
            أدوات الاستكشاف والتحليل
          </div>
          <div className="grid grid-cols-2 gap-1">
            {PRIME_LAB_EXPLORATION_TOOLS.map((tool, idx) => {
              const active = activeSection === tool.id;
              const isSpanFull = idx === PRIME_LAB_EXPLORATION_TOOLS.length - 1;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSectionChange(tool.id)}
                  title={tool.label}
                  className={`${
                    isSpanFull ? 'col-span-2' : ''
                  } flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[5px] text-[11px] font-sans-arabic border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#C5A16A] text-[#122B2A] border-[#B8935F] font-bold'
                      : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9]/70 dark:border-[#33433F]/70 hover:border-[#B8935F] hover:text-[#122B2A] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  <tool.icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tool.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Zone 3: Compact Contextual Controls & Filters for the Active Section */}
      <div className="px-3 py-2.5 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#122B2A] dark:text-[#F4F0E7]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
          <span>ضوابط وفلاتر القسم النشط</span>
        </div>

        {/* 1. Surahs Filters */}
        {activeSection === 'surahs' && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={surahSearch}
                onChange={(e) => onSurahSearchChange(e.target.value)}
                placeholder="تصفية باسم السورة أو رقمها..."
                className={`${inputClass} pr-7`}
              />
            </div>

            <div className="space-y-1">
              <div className={labelClass}>نوع النزول</div>
              <div className="flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 gap-0.5">
                {([
                  { id: 'all', label: 'الكل' },
                  { id: 'meccan', label: 'مكية' },
                  { id: 'medinan', label: 'مدنية' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSurahRevelationChange(opt.id)}
                    className={segBtnClass(surahRevelation === opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className={labelClass}>ترتيب السور</span>
                <span className="text-[10px] text-[#4D6260] dark:text-[#8B9B96]">
                  {surahSortDir === 'asc' ? 'تصاعدي' : 'تنازلي'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {([
                  { key: 'number', label: 'رقم السورة' },
                  { key: 'verses', label: 'الآيات' },
                  { key: 'words', label: 'الكلمات' },
                  { key: 'chars', label: 'الحروف' },
                ] as const).map((btn) => {
                  const active = surahSortBy === btn.key;
                  return (
                    <button
                      key={btn.key}
                      type="button"
                      onClick={() => onSurahSortClick(btn.key)}
                      className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded-[5px] text-[11px] border cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                          : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                      }`}
                    >
                      <span>{btn.label}</span>
                      {active && <ArrowUpDown className="w-3 h-3 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 2. Verses Filters */}
        {activeSection === 'verses' && (
          <div className="space-y-2">
            {renderSharedScopeAndSurah(['داخل سورة محددة', 'القرآن كاملاً'])}
            {renderCoordinateToggle(sharedCoordinateMode, onSharedCoordinateModeChange, 'نوع الموضع المفحوص')}

            <div className="space-y-1">
              <div className={labelClass}>نمط العرض</div>
              <div className="flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => onVersesViewModeChange('list')}
                  className={segBtnClass(versesViewMode === 'list')}
                >
                  عرض تسلسلي
                </button>
                <button
                  type="button"
                  onClick={() => onVersesViewModeChange('connected')}
                  className={segBtnClass(versesViewMode === 'connected')}
                >
                  عرض السورة متصلة
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={versesFilter}
                onChange={(e) => onVersesFilterChange(e.target.value)}
                placeholder="بحث برقم الآية أو نصها أو السورة..."
                className={`${inputClass} pr-7`}
              />
            </div>
          </div>
        )}

        {/* 3. Words Filters */}
        {activeSection === 'words' && (
          <div className="space-y-2">
            {renderSharedScopeAndSurah(['بحث داخل سورة', 'بحث في القرآن كاملاً'])}
            {renderCoordinateToggle(sharedCoordinateMode, onSharedCoordinateModeChange, 'الموضع المفحوص')}

            <div className="space-y-1">
              <div className={labelClass}>نمط العرض والتجميع</div>
              <div className="grid grid-cols-2 gap-1">
                {([
                  { value: 'list', label: 'عرض تسلسلي' },
                  { value: 'connected', label: 'السورة متصلة' },
                  { value: 'by-surah', label: 'حسب السورة' },
                  { value: 'by-word', label: 'حسب الكلمة' },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onWordsViewModeChange(opt.value)}
                    className={`px-2 py-1 rounded-[5px] text-[11px] border cursor-pointer transition-colors whitespace-nowrap truncate ${
                      wordsViewMode === opt.value
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {sharedScope === 'quran' && wordsViewMode !== 'connected' && (
              <div className="space-y-1">
                <div className={labelClass}>تصفية حسب السورة</div>
                <select
                  value={wordsSurahFilter}
                  onChange={(e) => onWordsSurahFilterChange(parseInt(e.target.value, 10))}
                  aria-label="تصفية حسب السورة"
                  className={inputClass}
                >
                  <option value={0}>جميع السور (114)</option>
                  {index.surahBounds.map((b) => (
                    <option key={b.surahNumber} value={b.surahNumber}>
                      {b.surahNumber}. {formatSurahName(b.surahName)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={wordsFilter}
                onChange={(e) => onWordsFilterChange(e.target.value)}
                placeholder="تصفية بنص الكلمة أو الموضع..."
                className={`${inputClass} pr-7`}
              />
            </div>
          </div>
        )}

        {/* 4. Letters Filters */}
        {activeSection === 'letters' && (
          <div className="space-y-2">
            {renderSharedScopeAndSurah(['بحث داخل سورة', 'بحث في القرآن كاملاً'])}
            {renderCoordinateToggle(sharedCoordinateMode, onSharedCoordinateModeChange, 'الموضع المفحوص')}

            <div className="space-y-1">
              <div className={labelClass}>الحرف المعياري</div>
              <select
                value={lettersCanonical}
                onChange={(e) => onLettersCanonicalChange(e.target.value)}
                aria-label="تصفية حسب الحرف المعياري"
                className={inputClass}
              >
                <option value="all">جميع الحروف ({availableLetters.length})</option>
                {availableLetters.map((l) => (
                  <option key={l.canonical} value={l.canonical}>
                    {l.canonical} — {l.name} ({l.count.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={lettersFilter}
                onChange={(e) => onLettersFilterChange(e.target.value)}
                placeholder="بحث برقم الموضع أو الكلمة..."
                className={`${inputClass} pr-7`}
              />
            </div>
          </div>
        )}

        {/* 5. Distribution Map Filters */}
        {activeSection === 'distribution' && (
          <div className="space-y-2">
            <div className="space-y-1">
              <div className={labelClass}>مستوى التحليل</div>
              <div className="flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 gap-0.5">
                {([
                  { value: 'verse', label: 'الآيات' },
                  { value: 'word', label: 'الكلمات' },
                  { value: 'letter', label: 'الحروف' },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onDistElementKindChange(opt.value)}
                    className={segBtnClass(distElementKind === opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {renderCoordinateToggle(sharedCoordinateMode, onSharedCoordinateModeChange, 'مرجعية الترقيم')}

            <div className="space-y-1">
              <div className={labelClass}>تصفية السور</div>
              <div className="grid grid-cols-2 gap-1">
                {([
                  { id: 'all', label: 'جميع السور (114)' },
                  { id: 'prime-surahs', label: 'الأولية (30)' },
                  { id: 'meccan', label: 'المكية' },
                  { id: 'medinan', label: 'المدنية' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onDistFilterChange(opt.id)}
                    className={`px-2 py-1 rounded-[5px] text-[11px] border cursor-pointer whitespace-nowrap truncate ${
                      distFilter === opt.id
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className={labelClass}>ترتيب الجدول</span>
                <span className="text-[10px] text-[#4D6260] dark:text-[#8B9B96]">
                  {distSortDir === 'asc' ? 'تصاعدي' : 'تنازلي'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {([
                  { key: 'surah', label: 'رقم السورة' },
                  { key: 'count', label: 'عدد الأولية' },
                  { key: 'percentage', label: 'النسبة %' },
                  { key: 'total', label: 'إجمالي السورة' },
                ] as const).map((btn) => {
                  const active = distSortBy === btn.key;
                  return (
                    <button
                      key={btn.key}
                      type="button"
                      onClick={() => onDistSortClick(btn.key)}
                      className={`inline-flex items-center justify-center gap-1 px-2 py-1 rounded-[5px] text-[11px] border cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                          : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                      }`}
                    >
                      <span>{btn.label}</span>
                      {active && <ArrowUpDown className="w-3 h-3 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 6. Relations Detector Sidebar Controls */}
        {activeSection === 'relations' && (
          <div className="space-y-2">
            <div className="space-y-1">
              <div className={labelClass}>مستوى التحليل</div>
              <div className="grid grid-cols-2 gap-1">
                {([
                  { value: 'surah', label: 'السور' },
                  { value: 'verse', label: 'الآيات' },
                  { value: 'word', label: 'الكلمات' },
                  { value: 'letter', label: 'الحروف' },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onRelElementKindChange(opt.value)}
                    className={`px-2 py-1 rounded-[5px] text-[11px] border cursor-pointer whitespace-nowrap ${
                      relElementKind === opt.value
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className={labelClass}>نطاق الفحص</div>
              <div className="flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => onRelScopeChange('quran')}
                  className={segBtnClass(relScope === 'quran')}
                >
                  القرآن كاملاً
                </button>
                <button
                  type="button"
                  onClick={() => onRelScopeChange('surah')}
                  className={segBtnClass(relScope === 'surah')}
                >
                  سورة محددة
                </button>
              </div>
              {relScope === 'surah' && (
                <select
                  value={relSurahNumber}
                  onChange={(e) => onRelSurahChange(parseInt(e.target.value, 10))}
                  aria-label="سورة كاشف العلاقات"
                  className={inputClass}
                >
                  {index.surahBounds.map((b) => (
                    <option key={b.surahNumber} value={b.surahNumber}>
                      {b.surahNumber}. {formatSurahName(b.surahName)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {renderCoordinateToggle(relCoordinateMode, onRelCoordinateModeChange)}

            <label className="flex items-center gap-2 text-[11px] text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer">
              <input
                type="checkbox"
                checked={relOnlyPrime}
                onChange={(e) => onRelOnlyPrimeChange(e.target.checked)}
                className="accent-[#1A5C5C]"
              />
              <span>المواضع الأولية فقط</span>
            </label>

            <div className="space-y-1 pt-1.5 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
              <div className={labelClass}>أمثلة استرشادية سريعة</div>
              <div className="grid grid-cols-2 gap-1">
                {RELATION_PRESET_EXAMPLES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    title={preset.label}
                    onClick={() => onApplyRelationPreset(preset.config)}
                    className="text-right px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] hover:border-[#1A5C5C] text-[10px] text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer leading-tight line-clamp-2"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 7. Hypothesis Lab Sidebar Controls */}
        {activeSection === 'hypotheses' && (
          <div className="space-y-2">
            <div className="space-y-1">
              <div className={labelClass}>نوع العنصر</div>
              <div className="grid grid-cols-2 gap-1">
                {([
                  { value: 'surah', label: 'سورة' },
                  { value: 'verse', label: 'آية' },
                  { value: 'word', label: 'كلمة' },
                  { value: 'letter', label: 'حرف' },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onHypElementKindChange(opt.value)}
                    className={`px-2 py-1 rounded-[5px] text-[11px] border cursor-pointer whitespace-nowrap ${
                      hypElementKind === opt.value
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className={labelClass}>نطاق الاختبار</div>
              <div className="flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => onHypScopeChange('quran')}
                  className={segBtnClass(hypScope === 'quran')}
                >
                  القرآن كاملاً
                </button>
                <button
                  type="button"
                  onClick={() => onHypScopeChange('surah')}
                  className={segBtnClass(hypScope === 'surah')}
                >
                  سورة محددة
                </button>
              </div>
              {hypScope === 'surah' && (
                <select
                  value={hypSurahNumber}
                  onChange={(e) => onHypSurahChange(parseInt(e.target.value, 10))}
                  aria-label="سورة مختبر الفرضيات"
                  className={inputClass}
                >
                  {index.surahBounds.map((b) => (
                    <option key={b.surahNumber} value={b.surahNumber}>
                      {b.surahNumber}. {formatSurahName(b.surahName)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {renderCoordinateToggle(hypCoordinateMode, onHypCoordinateModeChange, 'نوع الموضع')}

            <label className="flex items-center gap-2 text-[11px] text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer">
              <input
                type="checkbox"
                checked={hypOnlyPrime}
                onChange={(e) => onHypOnlyPrimeChange(e.target.checked)}
                className="accent-[#1A5C5C]"
              />
              <span>ذات موضع أولي فقط</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
