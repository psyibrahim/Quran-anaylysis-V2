import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  BarChart3,
  Search,
  GitFork,
  SlidersHorizontal,
  ExternalLink,
  RotateCcw,
  AlertTriangle,
  Lock,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  X,
} from 'lucide-react';
import { useSafeQuranCorpus } from '../../../context/QuranCorpusContext';
import { useUnifiedSearchState } from '../../../hooks/useUnifiedSearchState';
import { SearchModeControl } from '../../../components/search/SearchModeControl';
import {
  FrequencyLevel,
  FrequencyRelationType,
  OrthographicPolicyConfig,
  Riwayah,
  WordFrequencyRecord,
} from '../types';
import {
  DEFAULT_CONSERVATIVE_POLICY,
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  buildPolicyId,
  isSamePolicy,
} from '../orthographicPolicy';
import {
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
} from '../corpusLoader';
import {
  findByKey,
  getCollisionReport,
  getOccurrencesForKey,
} from '../repositoryBuilder';
import {
  DEFAULT_RELATION_REGISTRY,
} from '../relationMatcher';
import {
  executeGroupedComprehensiveSearch,
  findGroupedFrequencyRelationsForCount,
  RelationGroupingMode,
} from '../wordFamilyGrouping';
import { DISABLED_LEXICAL_LEMMA_PROVIDER } from '../lexicalProvider';
import {
  computeFrequencyDistributionSummary,
  describePolicyInArabic,
  searchRepositoryRecords,
} from '../labAnalytics';
import { NormalizationOptionsControl } from './NormalizationOptionsControl';
import { ComprehensiveSearchRoom } from './ComprehensiveSearchRoom';
import { TopWordsRankingCard } from './TopWordsRankingCard';

type LabSection =
  | 'overview'
  | 'explorer'
  | 'relations'
  | 'normalization'
  | 'comprehensive_search';

export interface WordFrequenciesLabProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

const SURAH_SHORT_NAMES_FALLBACK = new Map<number, string>();

const TOP_WORDS_PAGE_SIZE = 25;
const OCCURRENCES_PAGE_SIZE = 40;

export const WordFrequenciesLab: React.FC<WordFrequenciesLabProps> = ({
  onOpenInReader,
}) => {
  const corpusCtx = useSafeQuranCorpus();
  const contextRiwayah: Riwayah =
    corpusCtx?.activeMushaf === 'madani' ? 'warsh' : 'hafs';

  const [localRiwayah, setLocalRiwayah] = useState<Riwayah>(contextRiwayah);
  const riwayah: Riwayah = corpusCtx ? contextRiwayah : localRiwayah;

  const handleChangeRiwayah = (next: Riwayah) => {
    setLocalRiwayah(next);
    if (corpusCtx) {
      corpusCtx.setActiveMushaf(next === 'warsh' ? 'madani' : 'kufi');
    }
  };

  const [level, setLevel] = useState<FrequencyLevel>('orthographic');
  const [appliedPolicy, setAppliedPolicy] = useState<OrthographicPolicyConfig>(
    DEFAULT_LAB_ORTHOGRAPHIC_POLICY
  );
  const [previousPolicy, setPreviousPolicy] =
    useState<OrthographicPolicyConfig | null>(null);

  const [activeSection, setActiveSection] = useState<LabSection>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [topWordsLimit, setTopWordsLimit] = useState<number>(TOP_WORDS_PAGE_SIZE);
  const [occurrencesPage, setOccurrencesPage] = useState<number>(1);
  const [relationType, setRelationType] = useState<FrequencyRelationType>('equal');
  const [comprehensiveQueryInput, setComprehensiveQueryInput] = useState<string>('');
  const [comprehensiveSubmittedQuery, setComprehensiveSubmittedQuery] = useState<string>('');
  const [excludedRelationFormKeys, setExcludedRelationFormKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [showAllRelationFilterChips, setShowAllRelationFilterChips] = useState<boolean>(false);
  const [relationGroupingMode, setRelationGroupingMode] =
    useState<RelationGroupingMode>('affixes');

  const unifiedSearch = useUnifiedSearchState('orthographic');
  const relationSearchInputRef = useRef<HTMLInputElement | null>(null);

  // المستودع الرسومي الثابت للرواية المختارة
  const graphicRepository = useMemo(
    () => getSharedGraphicRepository(riwayah),
    [riwayah]
  );

  // المستودع النشط حسب (الرواية، المستوى، policyId) — يمنع أي نتائج قديمة تلقائياً
  const activeRepository = useMemo(() => {
    if (level === 'graphic') {
      return graphicRepository;
    }
    return getSharedOrthographicRepository(riwayah, appliedPolicy);
  }, [riwayah, level, appliedPolicy, graphicRepository]);

  // خريطة أسماء السور للرواية النشطة
  const surahNamesMap = useMemo(() => {
    if (corpusCtx?.surahs?.length) {
      return new Map(corpusCtx.surahs.map(s => [s.number, s.name]));
    }
    return SURAH_SHORT_NAMES_FALLBACK;
  }, [corpusCtx?.surahs]);

  // منع بقاء مفتاح قديم بعد تغيير الرواية أو المستوى أو سياسة التطبيع
  const resolvedSelectedRecord: WordFrequencyRecord | undefined = useMemo(() => {
    if (selectedKey) {
      const exact = findByKey(activeRepository, selectedKey);
      if (exact) return exact;
    }
    // اختيار كلمة مرجعية متوسطة التكرار تلقائياً عند عدم وجود تحديد صالح
    return (
      activeRepository.sortedByCountDesc.find(r => r.count === 20) ||
      activeRepository.sortedByCountDesc[0]
    );
  }, [activeRepository, selectedKey]);

  useEffect(() => {
    setOccurrencesPage(1);
  }, [resolvedSelectedRecord?.key, activeRepository.policyId, riwayah, level]);

  const handleApplyPolicy = (nextPolicy: OrthographicPolicyConfig) => {
    if (isSamePolicy(nextPolicy, appliedPolicy)) return;
    setPreviousPolicy(appliedPolicy);
    setAppliedPolicy(nextPolicy);
    if (level !== 'orthographic') {
      setLevel('orthographic');
    }
  };

  const handleRevertToPreviousPolicy = () => {
    if (!previousPolicy) return;
    const prev = previousPolicy;
    setPreviousPolicy(appliedPolicy);
    setAppliedPolicy(prev);
    setLevel('orthographic');
  };

  useEffect(() => {
    setExcludedRelationFormKeys(new Set());
    setShowAllRelationFilterChips(false);
  }, [comprehensiveSubmittedQuery, riwayah, relationGroupingMode]);

  const handleResetToDefaultPolicy = () => {
    if (isSamePolicy(appliedPolicy, DEFAULT_LAB_ORTHOGRAPHIC_POLICY)) return;
    setPreviousPolicy(appliedPolicy);
    setAppliedPolicy({ ...DEFAULT_LAB_ORTHOGRAPHIC_POLICY });
    setLevel('orthographic');
  };

  const handleResetToConservative = () => {
    if (isSamePolicy(appliedPolicy, DEFAULT_CONSERVATIVE_POLICY)) return;
    setPreviousPolicy(appliedPolicy);
    setAppliedPolicy({ ...DEFAULT_CONSERVATIVE_POLICY });
    setLevel('orthographic');
  };

  const distributionSummary = useMemo(
    () => computeFrequencyDistributionSummary(activeRepository),
    [activeRepository]
  );

  const searchResults = useMemo(
    () => searchRepositoryRecords(activeRepository, searchQuery, 60),
    [activeRepository, searchQuery]
  );

  const selectedOccurrences = useMemo(() => {
    if (!resolvedSelectedRecord) return [];
    return getOccurrencesForKey(activeRepository, resolvedSelectedRecord.key);
  }, [activeRepository, resolvedSelectedRecord]);

  const totalOccurrencePages = Math.max(
    1,
    Math.ceil(selectedOccurrences.length / OCCURRENCES_PAGE_SIZE)
  );
  const pagedOccurrences = useMemo(() => {
    const start = (occurrencesPage - 1) * OCCURRENCES_PAGE_SIZE;
    return selectedOccurrences.slice(start, start + OCCURRENCES_PAGE_SIZE);
  }, [selectedOccurrences, occurrencesPage]);

  // البحث القرآني الشامل المغذي لقسم العلاقات الترددية (متزامن مع غرفة البحث الشامل ومراعٍ لتجميع اللواصق والضمائر)
  const groupedRelationSearch = useMemo(() => {
    return executeGroupedComprehensiveSearch({
      query: comprehensiveSubmittedQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      groupingMode: relationGroupingMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    comprehensiveSubmittedQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    relationGroupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const relationSearchResult = groupedRelationSearch.baseResult;
  const relationScopedEntries = groupedRelationSearch.scopedEntries;

  const activeRelationEntries = useMemo(
    () => relationScopedEntries.filter(entry => !excludedRelationFormKeys.has(entry.key)),
    [relationScopedEntries, excludedRelationFormKeys]
  );

  const relationTargetTotalCount = useMemo(
    () => activeRelationEntries.reduce((sum, entry) => sum + entry.matchedCount, 0),
    [activeRelationEntries]
  );

  const relationResult = useMemo(() => {
    if (activeRelationEntries.length === 0 || relationTargetTotalCount <= 0) {
      return null;
    }
    try {
      const excludedKeys = new Set<string>(activeRelationEntries.map(e => e.key));
      return findGroupedFrequencyRelationsForCount({
        repository: activeRepository,
        targetCount: relationTargetTotalCount,
        relationType,
        searchMode: unifiedSearch.searchMode,
        groupingMode: relationGroupingMode,
        orthographicRules: unifiedSearch.orthographicRules,
        mushafRasmRules: unifiedSearch.mushafRasmRules,
        excludedKeys,
        registry: DEFAULT_RELATION_REGISTRY,
      });
    } catch {
      return null;
    }
  }, [
    activeRepository,
    activeRelationEntries,
    relationTargetTotalCount,
    relationType,
    unifiedSearch.searchMode,
    relationGroupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const activeCollisions = useMemo(
    () => getCollisionReport(activeRepository),
    [activeRepository]
  );

  const policySummaryItems = useMemo(
    () => describePolicyInArabic(appliedPolicy),
    [appliedPolicy]
  );

  const relationDefinitions = DEFAULT_RELATION_REGISTRY.list();
  const topWord = activeRepository.sortedByCountDesc[0];
  const isDefaultPolicy = isSamePolicy(appliedPolicy, DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const isDefaultConservative = isSamePolicy(appliedPolicy, DEFAULT_CONSERVATIVE_POLICY);

  const inspectWord = (key: string, targetSection: LabSection = 'explorer') => {
    setSelectedKey(key);
    setOccurrencesPage(1);
    if (targetSection === 'relations') {
      setComprehensiveQueryInput(key);
      setComprehensiveSubmittedQuery(key);
      setExcludedRelationFormKeys(new Set());
    }
    setActiveSection(targetSection);
  };

  const handleInsertRelationRasmChar = (ch: string) => {
    const el = relationSearchInputRef.current;
    if (!el) {
      setComprehensiveQueryInput(prev => prev + ch);
      return;
    }
    const start = el.selectionStart ?? comprehensiveQueryInput.length;
    const end = el.selectionEnd ?? comprehensiveQueryInput.length;
    const nextVal =
      comprehensiveQueryInput.slice(0, start) + ch + comprehensiveQueryInput.slice(end);
    setComprehensiveQueryInput(nextVal);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + ch.length, start + ch.length);
    });
  };

  const toggleRelationFormFilter = (key: string) => {
    setExcludedRelationFormKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <div className="w-full max-w-full min-w-0 space-y-5" dir="rtl">
      {/* الترويسة وضوابط المختبر */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#121C1B] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
              مختبر الترددات القرآنية
            </h1>
            <p className="text-xs sm:text-sm text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              مستودع إحصائي مستقل لترددات الكلمات ومواضعها وعلاقاتها العددية وفق الرسم العثماني، مع فصل تام بين الروايتين والمستويات اللفظية.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 min-w-0">
            {/* مبدل الرواية */}
            <div
              className="inline-flex flex-wrap items-center p-1 rounded-[6px] bg-[#EFECE2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#235251] max-w-full"
              role="group"
              aria-label="اختيار الرواية"
            >
              <button
                type="button"
                onClick={() => handleChangeRiwayah('hafs')}
                className={`px-3 py-1.5 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  riwayah === 'hafs'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                حفص (الكوفي)
              </button>
              <button
                type="button"
                onClick={() => handleChangeRiwayah('warsh')}
                className={`px-3 py-1.5 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  riwayah === 'warsh'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                ورش (المدني)
              </button>
            </div>

            {/* مبدل المستوى الإحصائي */}
            <div
              className="inline-flex flex-wrap items-center p-1 rounded-[6px] bg-[#EFECE2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#235251] max-w-full"
              role="group"
              aria-label="المستوى الإحصائي"
            >
              <button
                type="button"
                onClick={() => setLevel('graphic')}
                className={`px-3 py-1.5 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  level === 'graphic'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                اللفظي الرسومي
              </button>
              <button
                type="button"
                onClick={() => setLevel('orthographic')}
                className={`px-3 py-1.5 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  level === 'orthographic'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                اللفظي الإملائي
              </button>
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] text-[#7B8885] dark:text-[#7D8C87] whitespace-nowrap shrink-0 select-none"
                title={DISABLED_LEXICAL_LEMMA_PROVIDER.reason}
              >
                <Lock className="w-3 h-3 shrink-0" />
                <span>المعجمي (معطل)</span>
              </span>
            </div>

            {/* زر إعدادات التطبيع المستقل */}
            <NormalizationOptionsControl
              riwayah={riwayah}
              graphicRepository={graphicRepository}
              appliedPolicy={appliedPolicy}
              previousPolicy={previousPolicy}
              onApplyPolicy={handleApplyPolicy}
              onRevertToPrevious={handleRevertToPreviousPolicy}
              compact
            />
          </div>
        </div>

        {/* سطر معلومات السياق الإحصائي الحالي (نص نظيف بلا كبسولات) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E8E2D6] dark:border-[#23302D] text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
              {riwayah === 'hafs' ? 'مصحف حفص (العد الكوفي)' : 'مصحف ورش (العد المدني)'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {level === 'graphic'
                ? 'المستوى السطحي الرسومي الثابت (غير خاضع لإعدادات التطبيع)'
                : isDefaultPolicy
                  ? 'المستوى السطحي الإملائي (الوضع الافتراضي)'
                  : isDefaultConservative
                    ? 'المستوى السطحي الإملائي (السياسة المحافظة)'
                    : 'المستوى السطحي الإملائي (سياسة مخصّصة)'}
            </span>
            {level === 'orthographic' && activeCollisions.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#B45309] dark:text-[#F59E0B] font-semibold">
                  يحتوي على {activeCollisions.length.toLocaleString('en-US')} مجموعة دمج إملائي
                </span>
              </>
            )}
          </div>
          <div className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87] truncate max-w-full">
            {activeRepository.policyId}
          </div>
        </div>

        {/* تبويبات الأقسام الأربعة */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1" role="tablist">
          {(
            [
              { id: 'overview', label: 'أ. نظرة عامة', icon: BarChart3 },
              { id: 'explorer', label: 'ب. مستكشف الكلمات', icon: Search },
              { id: 'relations', label: 'ج. العلاقات الترددية', icon: GitFork },
              { id: 'normalization', label: 'د. إعدادات التطبيع', icon: SlidersHorizontal },
              { id: 'comprehensive_search', label: 'هـ. البحث القرآني الشامل', icon: BookOpen },
            ] as const
          ).map(tab => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSection(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[6px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'bg-[#F1ECE0]/70 dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] border border-[#DED8C9] dark:border-[#23302D]'
                }`}
              >
                <tab.icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* أ. قسم النظرة العامة */}
      {activeSection === 'overview' && (
        <div className="space-y-5">
          {/* المؤشرات الأربعة */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">إجمالي الكلمات</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-1">
                {activeRepository.totalWords.toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] mt-1">
                {activeRepository.registry.totalAyahs.toLocaleString('en-US')} آية قرآنية
              </div>
            </div>

            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">عدد المفردات الإحصائية</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] mt-1">
                {activeRepository.uniqueKeysCount.toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] mt-1">
                صيغة إحصائية مستقلة في هذا المستوى
              </div>
            </div>

            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">أكثر كلمة تكراراً</div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-quran text-[#0F1419] dark:text-[#F4F0E7]">
                  {topWord?.key ?? '—'}
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                  ({topWord?.count.toLocaleString('en-US') ?? '0'})
                </span>
              </div>
              <div className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] mt-1 font-mono tabular-nums">
                {topWord
                  ? `${((topWord.count / activeRepository.totalWords) * 100).toFixed(2)}% من النص`
                  : ''}
              </div>
            </div>

            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">مجموعات الدمج الإملائي</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-1">
                {activeCollisions.length.toLocaleString('en-US')}
              </div>
              <div className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] mt-1">
                {level === 'graphic'
                  ? 'صفر دائماً في المستوى الرسومي'
                  : activeCollisions.length === 0
                    ? 'صفر تصادمات تحت السياسة النشطة'
                    : 'صيغ اندمجت حسب قواعد التطبيع'}
              </div>
            </div>
          </div>

          {/* ملخص التوزيع الترددي + أكثر الكلمات تكراراً */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* ملخص التوزيع الترددي */}
            <section className="lg:col-span-5 rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  ملخص التوزيع الترددي للمفردات
                </h2>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                  توزيع الصيغ الإحصائية وتكراراتها عبر شرائح التردد في الرواية المختارة.
                </p>
              </div>
              <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                {distributionSummary.map(bucket => (
                  <div key={bucket.id} className="py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                        {bucket.labelAr}
                      </span>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        {bucket.uniqueWordsCount.toLocaleString('en-US')} مفردة ({bucket.wordsSharePercent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-sm bg-[#E8E2D6] dark:bg-[#23302D] overflow-hidden">
                      <div
                        className="h-full bg-[#1A5C5C] dark:bg-[#C5A16A]"
                        style={{ width: `${Math.min(100, bucket.wordsSharePercent)}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                      مجموع مواضعها: {bucket.totalOccurrencesCount.toLocaleString('en-US')} كلمة ({bucket.occurrencesSharePercent}%)
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* جدول أكثر الكلمات تكراراً (مع تحكم التصنيف ودمج الصيغ المؤقت) */}
            <TopWordsRankingCard
              riwayah={riwayah}
              level={level}
              activeRepository={activeRepository}
              graphicRepository={graphicRepository}
              appliedPolicy={appliedPolicy}
              previousPolicy={previousPolicy}
              onApplyPolicy={handleApplyPolicy}
              onRevertToPreviousPolicy={handleRevertToPreviousPolicy}
              topWordsLimit={topWordsLimit}
              onChangeTopWordsLimit={setTopWordsLimit}
              onInspectWord={key => inspectWord(key, 'explorer')}
            />
          </div>
        </div>
      )}

      {/* ب. مستكشف الكلمات */}
      {activeSection === 'explorer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* عمود البحث والاختيار */}
          <section className="lg:col-span-4 rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 space-y-3 min-w-0">
            <div>
              <label
                htmlFor="wf-explorer-search"
                className="block text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]"
              >
                البحث عن كلمة
              </label>
              <div className="relative mt-2">
                <Search className="w-4 h-4 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="wf-explorer-search"
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="اكتب كلمة قرآنية (مثل: كتاب، مٰلك، الحمد)..."
                  className="w-full pr-9 pl-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-sm text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
                />
              </div>
            </div>

            <div className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] font-mono tabular-nums">
              عرض {searchResults.length.toLocaleString('en-US')} نتيجة من أصل{' '}
              {activeRepository.uniqueKeysCount.toLocaleString('en-US')} مفردة
            </div>

            {searchResults.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                لم يُعثر على كلمة مطابقة في {riwayah === 'hafs' ? 'حفص' : 'ورش'} بهذا المستوى.
              </div>
            ) : (
              <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                {searchResults.slice(0, 20).map(rec => {
                  const isCurrent = resolvedSelectedRecord?.key === rec.key;
                  return (
                    <button
                      key={rec.key}
                      type="button"
                      onClick={() => {
                        setSelectedKey(rec.key);
                        setOccurrencesPage(1);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-right cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                          : 'hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          {rec.key}
                        </div>
                        {rec.isMergedCollision && (
                          <div className="text-[10px] text-[#B45309] dark:text-[#F59E0B]">
                            مدمجة ({rec.graphicVariants.length} صيغ)
                          </div>
                        )}
                      </div>
                      <span className="font-mono tabular-nums text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                        {rec.count.toLocaleString('en-US')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* عمود تفاصيل الكلمة والمواضع */}
          <section className="lg:col-span-8 rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-5 min-w-0">
            {resolvedSelectedRecord ? (
              <>
                {/* ملخص الكلمة المحددة */}
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E8E2D6] dark:border-[#23302D]">
                  <div className="space-y-1">
                    <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      المفتاح الإحصائي المحدد ({level === 'graphic' ? 'الرسومي' : 'الإملائي'})
                    </div>
                    <div className="flex items-baseline gap-3 flex-wrap">
                      <span className="text-3xl font-quran text-[#0F1419] dark:text-[#F4F0E7]">
                        {resolvedSelectedRecord.key}
                      </span>
                      <span className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        {resolvedSelectedRecord.count.toLocaleString('en-US')} مرة
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#7B8885]">
                        ({((resolvedSelectedRecord.count / activeRepository.totalWords) * 100).toFixed(3)}%)
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => inspectWord(resolvedSelectedRecord.key, 'relations')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-xs font-bold border border-[#1A5C5C] dark:border-[#C5A16A] text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <GitFork className="w-3.5 h-3.5" />
                    <span>العلاقات الترددية لهذه الكلمة</span>
                  </button>
                </div>

                {/* الصيغ الأصلية والصيغ الرسومية المندرجة */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    الصيغ القرآنية الأصلية المندرجة تحت هذا المفتاح (
                    {resolvedSelectedRecord.rawForms.length.toLocaleString('en-US')})
                  </h3>
                  {resolvedSelectedRecord.isMergedCollision && (
                    <div className="p-3 rounded-[6px] border border-[#B45309]/40 bg-[#FBF7EF] dark:bg-[#262118] text-xs text-[#0F1419] dark:text-[#F4F0E7] space-y-1">
                      <div className="font-bold text-[#B45309] dark:text-[#F59E0B]">
                        اجتمعت تحت هذا المفتاح {resolvedSelectedRecord.graphicVariants.length} صيغ رسومية:
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {resolvedSelectedRecord.graphicVariants.map(v => (
                          <span key={v.graphicKey} className="inline-flex items-baseline gap-1">
                            <span className="font-quran text-sm">{v.graphicKey}</span>
                            <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                              ({v.count.toLocaleString('en-US')})
                            </span>
                          </span>
                        ))}
                      </div>
                      <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                        السبب: {resolvedSelectedRecord.mergeReasons.join(' · ')}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    {resolvedSelectedRecord.rawForms.slice(0, 24).map(rf => (
                      <div
                        key={rf.rawText}
                        className="inline-flex items-baseline gap-1.5 border-b border-[#E8E2D6] dark:border-[#23302D] pb-0.5"
                      >
                        <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
                          {rf.rawText}
                        </span>
                        <span className="font-mono tabular-nums text-xs text-[#53605E] dark:text-[#B7C1BC]">
                          ({rf.count.toLocaleString('en-US')})
                        </span>
                      </div>
                    ))}
                    {resolvedSelectedRecord.rawForms.length > 24 && (
                      <span className="text-xs text-[#7B8885]">
                        + {(resolvedSelectedRecord.rawForms.length - 24).toLocaleString('en-US')} صيغة أخرى
                      </span>
                    )}
                  </div>
                </div>

                {/* مواضع الكلمة في السور والآيات */}
                <div className="space-y-3 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      مواضع الكلمة في المصحف (
                      {selectedOccurrences.length.toLocaleString('en-US')} موضع)
                    </h3>
                    {totalOccurrencePages > 1 && (
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setOccurrencesPage(p => Math.max(1, p - 1))}
                          disabled={occurrencesPage <= 1}
                          className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
                          aria-label="الصفحة السابقة"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                          صفحة {occurrencesPage} من {totalOccurrencePages}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setOccurrencesPage(p => Math.min(totalOccurrencePages, p + 1))
                          }
                          disabled={occurrencesPage >= totalOccurrencePages}
                          className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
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
                          <th className="py-2 px-3 font-semibold">السورة</th>
                          <th className="py-2 px-3 font-semibold">الآية</th>
                          <th className="py-2 px-3 font-semibold">ترتيب الكلمة</th>
                          <th className="py-2 px-3 font-semibold">اللفظ الأصلي</th>
                          {onOpenInReader && (
                            <th className="py-2 px-3 font-semibold">قارئ القرآن</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                        {pagedOccurrences.map(occ => {
                          const sName = surahNamesMap.get(occ.surah);
                          return (
                            <tr
                              key={occ.id}
                              className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/60"
                            >
                              <td className="py-2 px-3 text-[#0F1419] dark:text-[#F4F0E7]">
                                {sName ? `${sName} (${occ.surah})` : `سورة ${occ.surah}`}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                                {occ.ayah}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                                {occ.wordIndex}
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
                                    <span>فتح الآية</span>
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
              </>
            ) : (
              <div className="py-8 text-center text-xs text-[#53605E] dark:text-[#B7C1BC]">
                اختر كلمة من القائمة لاستعراض تفاصيلها ومواضعها.
              </div>
            )}
          </section>
        </div>
      )}

      {/* ج. العلاقات الترددية */}
      {activeSection === 'relations' && (
        <div className="space-y-5" data-testid="relations-section">
          <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4">
            {/* شريط مدمج لاختيار نمط البحث الشامل وإعداداته (متزامن مع غرفة البحث الشامل) */}
            <div className="pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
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
                onInsertRasmChar={handleInsertRelationRasmChar}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <form
                onSubmit={e => {
                  e.preventDefault();
                  setComprehensiveSubmittedQuery(comprehensiveQueryInput.trim());
                }}
                className="lg:col-span-6 space-y-1.5"
              >
                <label
                  htmlFor="wf-relation-search"
                  className="block text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]"
                >
                  البحث القرآني الشامل للمرجع الترددي
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={relationSearchInputRef}
                      id="wf-relation-search"
                      type="text"
                      value={comprehensiveQueryInput}
                      onChange={e => setComprehensiveQueryInput(e.target.value)}
                      placeholder="ابحث في كامل المصحف (مثل: الله، رحمة، علم)..."
                      className="w-full pr-9 pl-8 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-sm text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
                    />
                    {comprehensiveQueryInput && (
                      <button
                        type="button"
                        onClick={() => {
                          setComprehensiveQueryInput('');
                          setComprehensiveSubmittedQuery('');
                        }}
                        aria-label="مسح البحث"
                        className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={!comprehensiveQueryInput.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#235F5B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>بحث</span>
                  </button>
                </div>
              </form>

              <div className="lg:col-span-6 flex flex-wrap items-center gap-2 lg:justify-end">
                {/* مبدل سريع بين منهج اللواصق والضمائر ومنهج الاحتواء الجزئي */}
                <div
                  className="inline-flex items-center p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B]"
                  role="group"
                  aria-label="منهج تجميع الصيغ"
                  data-testid="relations-grouping-toggle"
                >
                  <button
                    type="button"
                    onClick={() => setRelationGroupingMode('affixes')}
                    aria-pressed={relationGroupingMode === 'affixes'}
                    className={`px-2.5 py-1.5 rounded-[4px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      relationGroupingMode === 'affixes'
                        ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    الكلمة بلواصقها وضمائرها
                  </button>
                  <button
                    type="button"
                    onClick={() => setRelationGroupingMode('partial')}
                    aria-pressed={relationGroupingMode === 'partial'}
                    className={`px-2.5 py-1.5 rounded-[4px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      relationGroupingMode === 'partial'
                        ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    الاحتواء الجزئي
                  </button>
                </div>

                {relationDefinitions.map(def => {
                  const active = relationType === def.type;
                  return (
                    <button
                      key={def.type}
                      type="button"
                      onClick={() => setRelationType(def.type)}
                      className={`px-3.5 py-2 rounded-[6px] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                          : 'bg-[#EFECE2] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] border border-[#DED8C9] dark:border-[#33433F]'
                      }`}
                    >
                      {def.labelAr}
                    </button>
                  );
                })}
              </div>
            </div>

            {!comprehensiveSubmittedQuery.trim() ? (
              <div className="py-7 px-4 text-center space-y-3 border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/50">
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  أدخل كلمة أو صيغة واضغط «بحث» لاستخراج صيغها من كامل المصحف ومطابقة علاقاتها الترددية مع الصيغ المجمعة للكلمات الأخرى.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="text-[#7B8885] dark:text-[#7D8C87]">أمثلة سريعة:</span>
                  {(['آدم', 'عيسى', 'دنيا'] as const).map(sample => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setComprehensiveQueryInput(sample);
                        setComprehensiveSubmittedQuery(sample);
                      }}
                      className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] hover:border-[#1A5C5C] font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            ) : relationSearchResult.parsedQuery.kind === 'invalid' ? (
              <div className="rounded-[6px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
                {relationSearchResult.parsedQuery.error || 'صيغة استعلام البحث غير صالحة.'}
              </div>
            ) : relationScopedEntries.length === 0 ? (
              <div className="py-6 text-center space-y-2 text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                <div>
                  {relationSearchResult.entries.length > 0 && relationGroupingMode === 'affixes'
                    ? `لم يُعثر على صيغ باللواصق والضمائر للاستعلام «${comprehensiveSubmittedQuery}»، رغم وجود ${relationSearchResult.entries.length.toLocaleString('en-US')} صيغة بالاحتواء الجزئي.`
                    : `لم يُعثر على صيغ مطابقة للاستعلام «${comprehensiveSubmittedQuery}» في ${riwayah === 'hafs' ? 'حفص' : 'ورش'}.`}
                </div>
                {relationSearchResult.entries.length > 0 && relationGroupingMode === 'affixes' && (
                  <button
                    type="button"
                    onClick={() => setRelationGroupingMode('partial')}
                    className="px-3 py-1 rounded-[5px] border border-[#1A5C5C] dark:border-[#C5A16A] text-[#1A5C5C] dark:text-[#C5A16A] font-semibold hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer"
                  >
                    التبديل إلى الاحتواء الجزئي
                  </button>
                )}
              </div>
            ) : (
              <div className="pt-4 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-4">
                {/* شريط التصفية السريعة للصيغ المطابقة */}
                <div className="space-y-2" data-testid="relations-quick-filter">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                      تصفية سريعة للصيغ المطابقة (مفعّل{' '}
                      <span className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        {activeRelationEntries.length.toLocaleString('en-US')}
                      </span>{' '}
                      من{' '}
                      <span className="font-mono tabular-nums">
                        {relationScopedEntries.length.toLocaleString('en-US')}
                      </span>
                      ):
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExcludedRelationFormKeys(new Set())}
                        disabled={excludedRelationFormKeys.size === 0}
                        className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        تحديد الكل
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExcludedRelationFormKeys(
                            new Set(relationScopedEntries.map(e => e.key))
                          )
                        }
                        disabled={activeRelationEntries.length === 0}
                        className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        إلغاء الكل
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(showAllRelationFilterChips
                      ? relationScopedEntries
                      : relationScopedEntries.slice(0, 36)
                    ).map(entry => {
                      const included = !excludedRelationFormKeys.has(entry.key);
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => toggleRelationFormFilter(entry.key)}
                          aria-pressed={included}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border text-xs transition-colors cursor-pointer ${
                            included
                              ? 'border-[#1A5C5C]/50 dark:border-[#C5A16A]/50 bg-[#E8F1EF]/70 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/60 text-[#7B8885] dark:text-[#7D8C87] opacity-60 line-through'
                          }`}
                        >
                          <span className="font-quran text-sm">{entry.key}</span>
                          <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                            ({entry.matchedCount.toLocaleString('en-US')})
                          </span>
                        </button>
                      );
                    })}
                    {relationScopedEntries.length > 36 && (
                      <button
                        type="button"
                        onClick={() => setShowAllRelationFilterChips(v => !v)}
                        className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                      >
                        {showAllRelationFilterChips
                          ? 'عرض أقل'
                          : `عرض جميع الصيغ (${relationScopedEntries.length.toLocaleString('en-US')})`}
                      </button>
                    )}
                  </div>
                </div>

                {/* شريط الملخص المرجعي */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F1ECE0]/70 dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#23302D] rounded-[6px] p-3.5">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      الاستعلام المرجعي:
                    </span>
                    <span className="font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7]">
                      «{comprehensiveSubmittedQuery}»
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      المجموع المرجعي = {relationTargetTotalCount.toLocaleString('en-US')}
                    </span>
                  </div>

                  <div className="text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    {activeRelationEntries.length === 0 ? (
                      <span className="text-[#B45309] dark:text-[#F59E0B] font-sans-arabic font-semibold">
                        اختر صيغة واحدة على الأقل من التصفية السريعة أعلاه
                      </span>
                    ) : !relationResult || relationResult.expectedCount === null ? (
                      <span className="text-[#B45309] dark:text-[#F59E0B] font-sans-arabic font-semibold">
                        لا يقبل القسمة الصحيحة على 2 (تُرفض علاقة النصف بلا تقريب)
                      </span>
                    ) : (
                      <span>
                        التكرار المطلوب للمطابقة ={' '}
                        <strong>{relationResult.expectedCount.toLocaleString('en-US')}</strong> · عدد النتائج:{' '}
                        <strong>{relationResult.matches.length.toLocaleString('en-US')}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {activeRelationEntries.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                    تم إلغاء تحديد جميع الصيغ؛ فعّل صيغة أو اضغط «تحديد الكل» لعرض العلاقات الترددية.
                  </div>
                ) : relationResult && relationResult.matches.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                    {relationResult.expectedCount === null
                      ? `المجموع المرجعي (${relationResult.targetCount}) فردي، ولا توجد علاقة نصف عددية صحيحة.`
                      : `لا توجد كلمات أخرى في ${riwayah === 'hafs' ? 'حفص' : 'ورش'} بتكرار يساوي ${relationResult.expectedCount.toLocaleString('en-US')} في هذا المستوى.`}
                  </div>
                ) : (
                  relationResult && (
                    <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                      <table
                        className="w-full text-right border-collapse text-xs"
                        data-testid="relations-results-table"
                      >
                        <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                          <tr>
                            <th className="py-2 px-3 font-semibold">الكلمة المطابقة</th>
                            <th className="py-2 px-3 font-semibold">التكرار</th>
                            <th className="py-2 px-3 font-semibold">المعادلة العددية</th>
                            <th className="py-2 px-3 font-semibold">الصيغ المجمعة</th>
                            <th className="py-2 px-3 font-semibold">تفاصيل</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                          {relationResult.matches.slice(0, 80).map(match => (
                            <tr
                              key={match.id}
                              className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/60"
                            >
                              <td className="py-2 px-3 align-top">
                                <div className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                                  {match.displayKey}
                                </div>
                                {match.forms.length > 1 && (
                                  <div className="text-[10px] font-mono tabular-nums text-[#7B8885] dark:text-[#8B9B96]">
                                    {match.forms.length} صيغ مجمعة
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A] align-top whitespace-nowrap">
                                {match.totalCount.toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] align-top whitespace-nowrap">
                                {relationType === 'equal' &&
                                  `${match.totalCount} = ${relationResult.targetCount}`}
                                {relationType === 'half' &&
                                  `${match.totalCount} = ${relationResult.targetCount} ÷ 2`}
                                {relationType === 'double' &&
                                  `${match.totalCount} = ${relationResult.targetCount} × 2`}
                              </td>
                              <td className="py-2 px-3 align-top">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[#0F1419] dark:text-[#F4F0E7]">
                                  {match.forms.map((form, idx) => (
                                    <span
                                      key={form.key}
                                      className="inline-flex items-baseline gap-1"
                                    >
                                      <span className="font-quran text-sm">{form.key}</span>
                                      <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                                        ({form.count.toLocaleString('en-US')})
                                      </span>
                                      {idx < match.forms.length - 1 && (
                                        <span className="text-[#9AA5A1] dark:text-[#5B6B67]">·</span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-2 px-3 align-top">
                                <button
                                  type="button"
                                  onClick={() => inspectWord(match.primaryRecordKey, 'explorer')}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  <span>عرض المواضع</span>
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* د. إعدادات التطبيع */}
      {activeSection === 'normalization' && (
        <div className="space-y-5">
          <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E8E2D6] dark:border-[#23302D]">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  السياسة الإملائية النشطة
                </h2>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  تتحكم هذه السياسة في المستوى السطحي الإملائي فقط، ولا تمس النص القرآني الأصلي ولا المستوى الرسومي الثابت.
                </p>
                <div className="text-[11px] font-mono text-[#7B8885] dark:text-[#7D8C87] pt-1">
                  معرّف السياسة: {buildPolicyId(appliedPolicy)}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <NormalizationOptionsControl
                  riwayah={riwayah}
                  graphicRepository={graphicRepository}
                  appliedPolicy={appliedPolicy}
                  previousPolicy={previousPolicy}
                  onApplyPolicy={handleApplyPolicy}
                  onRevertToPrevious={handleRevertToPreviousPolicy}
                  buttonLabel="تعديل خيارات التطبيع ومعاينة التصادمات"
                />

                {previousPolicy && !isSamePolicy(previousPolicy, appliedPolicy) && (
                  <button
                    type="button"
                    onClick={handleRevertToPreviousPolicy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>العودة إلى السياسة السابقة</span>
                  </button>
                )}

                {!isDefaultPolicy && (
                  <button
                    type="button"
                    onClick={handleResetToDefaultPolicy}
                    className="px-3 py-2 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    استعادة الوضع الافتراضي
                  </button>
                )}

                {!isDefaultConservative && (
                  <button
                    type="button"
                    onClick={handleResetToConservative}
                    className="px-3 py-2 rounded-[6px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    استعادة الوضع المحافظ
                  </button>
                )}
              </div>
            </div>

            {/* جدول محاور السياسة النشطة */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {policySummaryItems.map(item => (
                <div
                  key={item.axisAr}
                  className="p-3 rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B]"
                >
                  <div className="text-[11px] font-semibold text-[#7B8885] dark:text-[#7D8C87]">
                    {item.axisAr}
                  </div>
                  <div className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mt-1">
                    {item.valueAr}
                  </div>
                </div>
              ))}
            </div>

            {/* حالة المستوى المعجمي المعطل */}
            <div className="flex items-start gap-2.5 p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#23302D] bg-[#EFECE2]/60 dark:bg-[#121C1B] text-xs text-[#53605E] dark:text-[#B7C1BC]">
              <Lock className="w-4 h-4 text-[#7B8885] mt-0.5 shrink-0" />
              <div>
                <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  المستوى المعجمي (Lemma) معطل:
                </span>{' '}
                {DISABLED_LEXICAL_LEMMA_PROVIDER.reason}
              </div>
            </div>

            {/* تقرير التصادمات الحالية إن وجدت */}
            {level === 'orthographic' && activeCollisions.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                <div className="flex items-center gap-2 text-xs font-bold text-[#B45309] dark:text-[#F59E0B]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    التصادمات النشطة تحت هذه السياسة ({activeCollisions.length.toLocaleString('en-US')} مجموعة دمج)
                  </span>
                </div>
                <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">المفتاح المدمج</th>
                        <th className="py-2 px-3 font-semibold">الصيغ المندمجة</th>
                        <th className="py-2 px-3 font-semibold">مجموع التكرار</th>
                        <th className="py-2 px-3 font-semibold">القاعدة المسؤولة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                      {activeCollisions.slice(0, 30).map(group => (
                        <tr key={group.normalizedKey}>
                          <td className="py-2 px-3 font-quran text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                            {group.normalizedKey}
                          </td>
                          <td className="py-2 px-3">
                            {group.variants.map(v => `${v.graphicKey} (${v.count})`).join(' + ')}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums font-bold">
                            {group.mergedCount.toLocaleString('en-US')}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            {group.reasons.join(' · ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* هـ. البحث القرآني الشامل */}
      {activeSection === 'comprehensive_search' && (
        <ComprehensiveSearchRoom
          riwayah={riwayah}
          onChangeRiwayah={handleChangeRiwayah}
          activeRepository={activeRepository}
          level={level}
          surahNamesMap={surahNamesMap}
          queryInput={comprehensiveQueryInput}
          onQueryInputChange={setComprehensiveQueryInput}
          submittedQuery={comprehensiveSubmittedQuery}
          onSubmitQuery={q => setComprehensiveSubmittedQuery(q)}
          onClearAll={() => {
            setComprehensiveQueryInput('');
            setComprehensiveSubmittedQuery('');
          }}
          unifiedSearch={unifiedSearch}
          onOpenInReader={onOpenInReader}
        />
      )}
    </div>
  );
};
