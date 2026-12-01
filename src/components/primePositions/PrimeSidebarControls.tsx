import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  ChevronDown,
  ChevronUp,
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

export type PrimeLabGroupId = 'explore' | 'distribution' | 'advanced';

export interface PrimeLabSectionItem {
  id: PrimeLabSection;
  groupId: PrimeLabGroupId;
  label: string;
  shortDesc: string;
  whatItDoes: string;
  whatYouGet: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface PrimeLabGroup {
  id: PrimeLabGroupId;
  title: string;
  description: string;
  items: PrimeLabSectionItem[];
}

export const PRIME_LAB_GROUPS: PrimeLabGroup[] = [
  {
    id: 'explore',
    title: 'استكشاف المواضع الأولية',
    description: 'استكشف العناصر التي تقع أرقام مواضعها ضمن الأعداد الأولية',
    items: [
      {
        id: 'surahs',
        groupId: 'explore',
        label: 'السور',
        shortDesc: 'السور ذات الأرقام الأولية (2–113)',
        whatItDoes:
          'تعرض هذه الأداة سور القرآن الـ 30 التي تقع أرقام ترتيبها في المصحف ضمن الأعداد الأولية، مع إمكانية البحث والتصفية والفرز.',
        whatYouGet:
          'بطاقات واضحة لكل سورة تبيّن عدد آياتها وكلماتها وحروفها، مع زر لفتحها في المصحف أو الانتقال مباشرة إلى آياتها الأولية.',
        icon: Compass,
      },
      {
        id: 'verses',
        groupId: 'explore',
        label: 'الآيات',
        shortDesc: 'الآيات في مواضع أولية محلياً أو عاماً',
        whatItDoes:
          'تستخرج هذه الأداة الآيات التي تقع أرقامها ضمن الأعداد الأولية، سواء بحسب رقم الآية داخل السورة (الموضع المحلي) أو رقمها في المصحف كاملاً (الموضع العام).',
        whatYouGet:
          'قائمة بالآيات المطابقة مع أرقام مواضعها وأطوالها، أو قراءة السورة كاملة بشكل متصل مع تمييز الآيات الأولية وإمكانية فتح أي آية في المصحف.',
        icon: BookOpen,
      },
      {
        id: 'words',
        groupId: 'explore',
        label: 'الكلمات',
        shortDesc: 'الكلمات عند المواضع الأولية وتكراراتها',
        whatItDoes:
          'تستخرج هذه الأداة الكلمات الواقعة في مواضع أعدادها أولية داخل سورة محددة أو في المصحف كاملاً، مع خيارات للتجميع والقراءة المتصلة.',
        whatYouGet:
          'عرض تسلسلي للكلمات داخل آياتها، أو قراءة متصلة للسورة، أو تجميع الصيغ اللفظية المتكررة حسب السورة أو حسب الكلمة.',
        icon: Layers,
      },
      {
        id: 'letters',
        groupId: 'explore',
        label: 'الحروف',
        shortDesc: 'الوحدات الحرفية عند المواضع الأولية',
        whatItDoes:
          'تستخرج هذه الأداة الحروف (الوحدات الحرفية المعتمدة في المعيار الإحصائي النشط) التي تقع أرقام مواضعها ضمن الأعداد الأولية.',
        whatYouGet:
          'جدول تفصيلي يعرض الحرف المرسوم والحرف المعياري وموضعه في الكلمة والسورة والمصحف، مع إمكانية التصفية بحرف محدد.',
        icon: Type,
      },
    ],
  },
  {
    id: 'distribution',
    title: 'تحليل التوزيع',
    description: 'قارن انتشار المواضع الأولية بين سور القرآن',
    items: [
      {
        id: 'distribution',
        groupId: 'distribution',
        label: 'خريطة التوزيع الأولي',
        shortDesc: 'قارن انتشار المواضع الأولية بين سور القرآن',
        whatItDoes:
          'تقارن هذه الأداة انتشار المواضع الأولية (للآيات أو الكلمات أو الحروف) عبر سور القرآن الـ 114 على مقياس نسبي موحّد.',
        whatYouGet:
          'خريطة لونية تفاعلية وجدول مقارنة يميّز بين العدد المطلق، والنسبة داخل السورة، والنسبة من المصحف الكامل، مع انتقال مباشر لتفاصيل أي سورة.',
        icon: MapIcon,
      },
    ],
  },
  {
    id: 'advanced',
    title: 'البحث المتقدم',
    description: 'اختبر العلاقات والفرضيات الرياضية بين خصائص العناصر القرآنية',
    items: [
      {
        id: 'relations',
        groupId: 'advanced',
        label: 'كاشف العلاقات العددية',
        shortDesc: 'فحص علاقة رياضية بين خاصيتين عدديتين',
        whatItDoes:
          'تفحص هذه الأداة وجود علاقة رياضية (مثل المساواة أو الترتيب أو القسمة) بين خاصيتين عدديتين للسورة أو الآية أو الكلمة أو الحرف.',
        whatYouGet:
          'نسبة التطابق والمقارنة المرجعية مع العناصر غير الأولية (خط الأساس المرجعي)، وسجل الحالات المتطابقة والمخالفة مع تقييم سلامة العلاقة منطقياً.',
        icon: GitCompare,
      },
      {
        id: 'hypotheses',
        groupId: 'advanced',
        label: 'مختبر الفرضيات',
        shortDesc: 'بناء واختبار فرضية من شرط أو أكثر',
        whatItDoes:
          'تتيح هذه الأداة بناء فرضية عددية مكوّنة من شرط واحد أو عدة شروط (بربط «و» أو «أو») واختبارها على السور أو الآيات أو الكلمات أو الحروف.',
        whatYouGet:
          'نتيجة الاختبار كاملة مع نسبة التطابق والمقارنة المرجعية، وعرض الحالات المخالفة (الاستثناءات) بوضوح، وإمكانية حفظ الفرضية في سجل الباحث.',
        icon: FlaskConical,
      },
    ],
  },
];

export const PRIME_LAB_SECTIONS: PrimeLabSectionItem[] = PRIME_LAB_GROUPS.flatMap(
  (group) => group.items
);

export const PRIME_LAB_CORE_SECTIONS = PRIME_LAB_GROUPS[0].items;
export const PRIME_LAB_EXPLORATION_TOOLS = [
  ...PRIME_LAB_GROUPS[1].items,
  ...PRIME_LAB_GROUPS[2].items,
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
  const [secondaryOpenMap, setSecondaryOpenMap] = useState<Partial<Record<PrimeLabSection, boolean>>>({
    surahs: false,
    distribution: false,
    relations: false,
  });

  const isSecondaryOpen = (section: PrimeLabSection) => Boolean(secondaryOpenMap[section]);
  const toggleSecondary = (section: PrimeLabSection) =>
    setSecondaryOpenMap((prev) => ({ ...prev, [section]: !prev[section] }));

  const activeSectionMeta =
    PRIME_LAB_SECTIONS.find((s) => s.id === activeSection) ?? PRIME_LAB_SECTIONS[0];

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
    'w-full px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]';

  const labelClass = 'text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]';

  const segBtnClass = (active: boolean) =>
    `flex-1 px-2 py-1 rounded-[4px] text-[11px] font-sans-arabic text-center cursor-pointer transition-colors leading-snug ${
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

  const renderSecondaryCollapsible = (
    section: PrimeLabSection,
    title: string,
    children: React.ReactNode
  ) => {
    const open = isSecondaryOpen(section);
    return (
      <div className="pt-2 border-t border-[#DED8C9]/80 dark:border-[#33433F]/80 space-y-2">
        <button
          type="button"
          onClick={() => toggleSecondary(section)}
          aria-expanded={open}
          data-testid={`prime-secondary-toggle-${section}`}
          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] hover:border-[#1A5C5C] text-[11px] font-bold text-[#162E2D] dark:text-[#B7C1BC] cursor-pointer transition-colors"
        >
          <span>{title}</span>
          {open ? (
            <ChevronUp className="w-3.5 h-3.5 shrink-0 text-[#4D6260] dark:text-[#8B9B96]" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#4D6260] dark:text-[#8B9B96]" />
          )}
        </button>
        {open && <div className="space-y-2">{children}</div>}
      </div>
    );
  };

  return (
    <div className="flex flex-col">
      {/* Zone 1: Compact Identity & Active Mushaf Summary */}
      <div className="px-3.5 py-3 border-b border-[#DED8C9] dark:border-[#33433F] space-y-1">
        <div className="flex items-center gap-2">
          <span className="p-1 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25 shrink-0">
            <Hash className="w-3.5 h-3.5" />
          </span>
          <h1 className="text-sm font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7] leading-snug">
            فهرس المواضع الأولية
          </h1>
        </div>
        <div
          className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-snug"
          title={`${activeMushafLabel} · ${activeProfileName}`}
        >
          <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">{activeMushafLabel}</span>
          <span className="mx-1 text-[#C5A16A]">·</span>
          <span>{activeProfileName}</span>
        </div>
        <div className="font-mono tabular-nums text-[10.5px] text-[#4D6260] dark:text-[#8B9B96] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span>{index.totalVerses.toLocaleString()} آية</span>
          <span className="text-[#C5A16A]">·</span>
          <span>{index.totalWords.toLocaleString()} كلمة</span>
          <span className="text-[#C5A16A]">·</span>
          <span>{index.totalChars.toLocaleString()} حرف</span>
        </div>
      </div>

      {/* Zone 2: Clear 3-Group Lab Navigation (Strictly Separated from Settings) */}
      <nav
        aria-label="أقسام مختبر المواضع الأولية"
        data-testid="prime-lab-navigation"
        className="px-3.5 py-3 space-y-3"
      >
        {PRIME_LAB_GROUPS.map((group, groupIndex) => {
          const isSingleItemMatchingGroup =
            group.items.length === 1 && group.items[0].shortDesc === group.description;
          return (
            <div
              key={group.id}
              data-testid={`prime-nav-group-${group.id}`}
              className={
                groupIndex > 0
                  ? 'pt-3 border-t border-[#DED8C9] dark:border-[#33433F] space-y-1.5'
                  : 'space-y-1.5'
              }
            >
              <div className="space-y-0.5 px-0.5">
                <div className="text-xs font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
                  {group.title}
                </div>
                {!isSingleItemMatchingGroup && (
                  <p className="text-[11px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                    {group.description}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                {group.items.map((sec) => {
                  const active = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => onSectionChange(sec.id)}
                      aria-current={active ? 'page' : undefined}
                      data-testid={`prime-nav-${sec.id}`}
                      title={sec.shortDesc}
                      className={`w-full flex items-start gap-2 px-2.5 py-2 rounded-[6px] border text-right transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] dark:border-[#2B7470]'
                          : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9]/80 dark:border-[#33433F]/80 hover:border-[#1A5C5C] hover:text-[#122B2A] dark:hover:text-[#F4F0E7]'
                      }`}
                    >
                      <sec.icon
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          active ? 'text-[#FAF8F2]' : 'text-[#1A5C5C] dark:text-[#79A9A0]'
                        }`}
                      />
                      <span className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <span
                          className={`text-xs font-sans-arabic leading-snug ${
                            active ? 'font-bold' : 'font-medium'
                          }`}
                        >
                          {sec.label}
                        </span>
                        <span
                          className={`text-[10.5px] leading-snug ${
                            active
                              ? 'text-[#E8F1EF]'
                              : 'text-[#4D6260] dark:text-[#8B9B96]'
                          }`}
                        >
                          {sec.shortDesc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Zone 3: Distinct Active-Section Settings Panel */}
      <section
        aria-label={`إعدادات القسم النشط: ${activeSectionMeta.label}`}
        data-testid="prime-active-section-settings"
        className="px-3.5 py-3 border-t-2 border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0]/65 dark:bg-[#142825]/65 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#DED8C9]/80 dark:border-[#33433F]/80">
          <div className="flex items-start gap-1.5 min-w-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7] leading-snug">
                إعدادات: {activeSectionMeta.label}
              </div>
              <div className="text-[10.5px] text-[#4D6260] dark:text-[#8B9B96] leading-snug">
                خيارات خاصة بهذه الأداة فقط
              </div>
            </div>
          </div>
        </div>

        {/* 1. Surahs Filters */}
        {activeSection === 'surahs' && (
          <div className="space-y-2.5" data-testid="prime-settings-surahs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={surahSearch}
                onChange={(e) => onSurahSearchChange(e.target.value)}
                placeholder="تصفية باسم السورة أو رقمها..."
                className={`${inputClass} pr-8`}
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

            {renderSecondaryCollapsible(
              'surahs',
              'خيارات الترتيب',
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className={labelClass}>ترتيب السور حسب</span>
                  <span className="text-[10.5px] text-[#4D6260] dark:text-[#8B9B96]">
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
                        className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[5px] text-[11px] border cursor-pointer ${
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
            )}
          </div>
        )}

        {/* 2. Verses Filters */}
        {activeSection === 'verses' && (
          <div className="space-y-2.5" data-testid="prime-settings-verses">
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
              <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={versesFilter}
                onChange={(e) => onVersesFilterChange(e.target.value)}
                placeholder="بحث برقم الآية أو نصها أو السورة..."
                className={`${inputClass} pr-8`}
              />
            </div>
          </div>
        )}

        {/* 3. Words Filters */}
        {activeSection === 'words' && (
          <div className="space-y-2.5" data-testid="prime-settings-words">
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
                    className={`px-2 py-1.5 rounded-[5px] text-[11px] border cursor-pointer transition-colors leading-snug ${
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
              <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={wordsFilter}
                onChange={(e) => onWordsFilterChange(e.target.value)}
                placeholder="تصفية بنص الكلمة أو الموضع..."
                className={`${inputClass} pr-8`}
              />
            </div>
          </div>
        )}

        {/* 4. Letters Filters */}
        {activeSection === 'letters' && (
          <div className="space-y-2.5" data-testid="prime-settings-letters">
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
              <Search className="w-3.5 h-3.5 text-[#4D6260] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={lettersFilter}
                onChange={(e) => onLettersFilterChange(e.target.value)}
                placeholder="بحث برقم الموضع أو الكلمة..."
                className={`${inputClass} pr-8`}
              />
            </div>
          </div>
        )}

        {/* 5. Distribution Map Filters */}
        {activeSection === 'distribution' && (
          <div className="space-y-2.5" data-testid="prime-settings-distribution">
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

            {renderSecondaryCollapsible(
              'distribution',
              'تصفية السور وترتيب الجدول',
              <>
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
                        className={`px-2 py-1.5 rounded-[5px] text-[11px] border cursor-pointer leading-snug ${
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
                    <span className="text-[10.5px] text-[#4D6260] dark:text-[#8B9B96]">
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
                          className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-[5px] text-[11px] border cursor-pointer ${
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
              </>
            )}
          </div>
        )}

        {/* 6. Relations Detector Sidebar Controls */}
        {activeSection === 'relations' && (
          <div className="space-y-2.5" data-testid="prime-settings-relations">
            <div className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
              الإعدادات الأساسية لنطاق الاختبار
            </div>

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
                    className={`px-2 py-1.5 rounded-[5px] text-[11px] border cursor-pointer ${
                      relElementKind === opt.value
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                يحدد نوع الوحدة التي تُحسب لها العلاقة والخصائص المتاحة لها.
              </p>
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
              <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                يحصر الاختبار في سورة واحدة أو يشمل السور الـ 114 كاملةً.
              </p>
            </div>

            <div className="space-y-1">
              {renderCoordinateToggle(relCoordinateMode, onRelCoordinateModeChange)}
              <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                المحلي يعدّ الموضع من أول كل سورة، والعام يعدّه تراكمياً من أول المصحف.
              </p>
            </div>

            <div className="space-y-1">
              <label className="flex items-center gap-2 text-[11px] text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={relOnlyPrime}
                  onChange={(e) => onRelOnlyPrimeChange(e.target.checked)}
                  className="accent-[#1A5C5C]"
                />
                <span>المواضع الأولية فقط</span>
              </label>
              <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                يقصر الاختبار على المواضع الأولية ويتيح مقارنتها بالمواضع غير الأولية.
              </p>
            </div>

            {renderSecondaryCollapsible(
              'relations',
              `أمثلة استرشادية سريعة (${RELATION_PRESET_EXAMPLES.length})`,
              <div className="flex flex-col gap-1.5">
                <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                  اختر مثالاً لتعبئة المسودة ثم راجع الصياغة أو اضغط «فحص العلاقة العددية».
                </p>
                {RELATION_PRESET_EXAMPLES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onApplyRelationPreset(preset.config)}
                    className="text-right px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] hover:border-[#1A5C5C] text-[11px] text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer leading-snug"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 7. Hypothesis Lab Sidebar Controls */}
        {activeSection === 'hypotheses' && (
          <div className="space-y-2.5" data-testid="prime-settings-hypotheses">
            <div className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
              الإعدادات الأساسية لنطاق الفرضية
            </div>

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
                    className={`px-2 py-1.5 rounded-[5px] text-[11px] border cursor-pointer ${
                      hypElementKind === opt.value
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                يحدد الوحدة القرآنية التي تُختبر عليها الشروط والخصائص المتاحة لها.
              </p>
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
              <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                يحصر الاختبار في سورة واحدة أو يشمل سور القرآن الـ 114 كاملةً.
              </p>
            </div>

            <div className="space-y-1">
              {renderCoordinateToggle(hypCoordinateMode, onHypCoordinateModeChange, 'نوع الموضع')}
              <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                المحلي يبدأ العدّ من أول كل سورة، والعام يعدّ تراكمياً من أول المصحف.
              </p>
            </div>

            <div className="space-y-1">
              <label className="flex items-center gap-2 text-[11px] text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hypOnlyPrime}
                  onChange={(e) => onHypOnlyPrimeChange(e.target.checked)}
                  className="accent-[#1A5C5C]"
                />
                <span>ذات موضع أولي فقط</span>
              </label>
              <p className="text-[10.5px] leading-snug text-[#4D6260] dark:text-[#8B9B96]">
                يقصر الاختبار على المواضع الأولية ويتيح مقارنتها بالمواضع غير الأولية.
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
