import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  BarChart3,
  Search,
  GitFork,
  ExternalLink,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  X,
  RotateCcw,
} from 'lucide-react';
import { useSafeQuranCorpus } from '../../../context/QuranCorpusContext';
import { useUnifiedSearchState } from '../../../hooks/useUnifiedSearchState';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { SearchModeControl } from '../../../components/search/SearchModeControl';
import {
  FrequencyLevel,
  FrequencyRelationType,
  OrthographicPolicyConfig,
  Riwayah,
  WordOccurrence,
} from '../types';
import {
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  isSamePolicy,
} from '../orthographicPolicy';
import {
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
} from '../corpusLoader';
import { getOccurrencesForKey } from '../repositoryBuilder';
import { DEFAULT_RELATION_REGISTRY } from '../relationMatcher';
import {
  buildWordFamilyGroups,
  executeGroupedComprehensiveSearch,
  familyGroupToExplorerFormItems,
  findGroupedFrequencyRelationsForCount,
  MergedExplorerFormItem,
  mergeExplorerFormItems,
  RelationGroupingMode,
} from '../wordFamilyGrouping';
import { computeGroupedFrequencyDistributionSummary } from '../labAnalytics';
import { NormalizationOptionsControl } from './NormalizationOptionsControl';
import { TopWordsRankingCard } from './TopWordsRankingCard';
import { FormOccurrencesModal } from './FormOccurrencesModal';

type LabSection = 'overview' | 'explorer' | 'relations';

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
  const [explorerQueryInput, setExplorerQueryInput] = useState('');
  const [explorerSubmittedQuery, setExplorerSubmittedQuery] = useState('');
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>('');
  const [excludedExplorerFormKeys, setExcludedExplorerFormKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [showAllExplorerFilterChips, setShowAllExplorerFilterChips] = useState<boolean>(false);
  const [showAllExplorerRawForms, setShowAllExplorerRawForms] = useState<boolean>(false);
  const [topWordsLimit, setTopWordsLimit] = useState<number>(TOP_WORDS_PAGE_SIZE);
  const [occurrencesPage, setOccurrencesPage] = useState<number>(1);
  const [relationType, setRelationType] = useState<FrequencyRelationType>('equal');
  const [comprehensiveQueryInput, setComprehensiveQueryInput] = useState<string>('');
  const [comprehensiveSubmittedQuery, setComprehensiveSubmittedQuery] = useState<string>('');
  const [excludedRelationFormKeys, setExcludedRelationFormKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [showAllRelationFilterChips, setShowAllRelationFilterChips] = useState<boolean>(false);
  const [groupingMode, setGroupingMode] = useState<RelationGroupingMode>('affixes');
  const [modalOccurrencesState, setModalOccurrencesState] = useState<{
    title: string;
    occurrences: readonly WordOccurrence[];
  } | null>(null);

  const unifiedSearch = useUnifiedSearchState('orthographic');
  const explorerSearchInputRef = useRef<HTMLInputElement | null>(null);
  const relationSearchInputRef = useRef<HTMLInputElement | null>(null);
  const debouncedExplorerQuery = useDebouncedValue(explorerQueryInput.trim(), 250);

  useEffect(() => {
    if (debouncedExplorerQuery === explorerQueryInput.trim()) {
      setExplorerSubmittedQuery(debouncedExplorerQuery);
    }
  }, [debouncedExplorerQuery, explorerQueryInput]);

  // المستودع الرسومي الثابت للرواية المختارة
  const graphicRepository = useMemo(
    () => getSharedGraphicRepository(riwayah),
    [riwayah]
  );

  // المستودع النشط حسب الرواية والمستوى وسياسة التطبيع
  const activeRepository = useMemo(() => {
    if (level === 'graphic') {
      return graphicRepository;
    }
    return getSharedOrthographicRepository(riwayah, appliedPolicy);
  }, [riwayah, level, appliedPolicy, graphicRepository]);

  // خريطة أسماء السور
  const surahNamesMap = useMemo(() => {
    if (corpusCtx?.surahs?.length) {
      return new Map(corpusCtx.surahs.map(s => [s.number, s.name]));
    }
    return SURAH_SHORT_NAMES_FALLBACK;
  }, [corpusCtx?.surahs]);

  // مجموعات الصيغ الموحدة المشتركة بين الغرف الثلاث
  const activeFamilyGroups = useMemo(
    () =>
      buildWordFamilyGroups(
        activeRepository,
        unifiedSearch.searchMode,
        groupingMode,
        unifiedSearch.orthographicRules,
        unifiedSearch.mushafRasmRules
      ),
    [
      activeRepository,
      unifiedSearch.searchMode,
      groupingMode,
      unifiedSearch.orthographicRules,
      unifiedSearch.mushafRasmRules,
    ]
  );

  const selectedFamilyGroup = useMemo(() => {
    if (selectedFamilyId) {
      const exact = activeFamilyGroups.find(g => g.id === selectedFamilyId);
      if (exact) return exact;
    }
    return (
      activeFamilyGroups.find(g => g.totalCount === 25) ||
      activeFamilyGroups[0]
    );
  }, [activeFamilyGroups, selectedFamilyId]);

  useEffect(() => {
    setExcludedExplorerFormKeys(new Set());
    setShowAllExplorerFilterChips(false);
    setShowAllExplorerRawForms(false);
    setOccurrencesPage(1);
  }, [
    explorerSubmittedQuery,
    selectedFamilyGroup?.id,
    activeRepository.policyId,
    riwayah,
    level,
    groupingMode,
    unifiedSearch.searchMode,
  ]);

  useEffect(() => {
    setExcludedRelationFormKeys(new Set());
    setShowAllRelationFilterChips(false);
  }, [comprehensiveSubmittedQuery, riwayah, groupingMode, level, activeRepository.policyId]);

  useEffect(() => {
    setModalOccurrencesState(null);
  }, [riwayah, level, activeRepository.policyId]);

  const openFormOccurrencesModal = (
    title: string,
    occurrences: readonly WordOccurrence[]
  ) => {
    setModalOccurrencesState({ title, occurrences });
  };

  const resolveOccurrencesForKeys = (keys: readonly string[]): WordOccurrence[] => {
    const occMap = new Map<number, WordOccurrence>();
    for (const k of keys) {
      const occs = getOccurrencesForKey(activeRepository, k);
      for (const occ of occs) {
        if (!occMap.has(occ.id)) {
          occMap.set(occ.id, occ);
        }
      }
    }
    return Array.from(occMap.values()).sort((a, b) => a.id - b.id);
  };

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

  // ملخص التوزيع الترددي للمفردات وفق المنهجية الموحدة
  const distributionSummary = useMemo(
    () =>
      computeGroupedFrequencyDistributionSummary(
        activeFamilyGroups,
        activeRepository.totalWords
      ),
    [activeFamilyGroups, activeRepository.totalWords]
  );

  // البحث الموحد في مستكشف الكلمات
  const groupedExplorerSearch = useMemo(() => {
    if (!explorerSubmittedQuery.trim()) return null;
    return executeGroupedComprehensiveSearch({
      query: explorerSubmittedQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      groupingMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    explorerSubmittedQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const explorerFormItems: readonly MergedExplorerFormItem[] = useMemo(() => {
    if (explorerSubmittedQuery.trim() && groupedExplorerSearch) {
      return groupedExplorerSearch.scopedEntries.map(entry => ({
        key: entry.key,
        count: entry.matchedCount,
        primaryRawForm: entry.primaryOriginalForm,
        record: entry.record,
        matchedOccurrences: entry.matchedOccurrences,
        matchedRawForms: entry.matchedRawForms,
      }));
    }
    if (selectedFamilyGroup) {
      return familyGroupToExplorerFormItems(selectedFamilyGroup, activeRepository);
    }
    return [];
  }, [
    explorerSubmittedQuery,
    groupedExplorerSearch,
    selectedFamilyGroup,
    activeRepository,
  ]);

  const mergedExplorerSummary = useMemo(
    () => mergeExplorerFormItems(explorerFormItems, excludedExplorerFormKeys),
    [explorerFormItems, excludedExplorerFormKeys]
  );

  const totalOccurrencePages = Math.max(
    1,
    Math.ceil(mergedExplorerSummary.mergedOccurrences.length / OCCURRENCES_PAGE_SIZE)
  );
  const pagedOccurrences = useMemo(() => {
    const start = (occurrencesPage - 1) * OCCURRENCES_PAGE_SIZE;
    return mergedExplorerSummary.mergedOccurrences.slice(start, start + OCCURRENCES_PAGE_SIZE);
  }, [mergedExplorerSummary.mergedOccurrences, occurrencesPage]);

  // البحث الموحد في العلاقات الترددية
  const groupedRelationSearch = useMemo(() => {
    return executeGroupedComprehensiveSearch({
      query: comprehensiveSubmittedQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      groupingMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    comprehensiveSubmittedQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    groupingMode,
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
        groupingMode,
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
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const relationDefinitions = DEFAULT_RELATION_REGISTRY.list();
  const topFamilyGroup = activeFamilyGroups[0];

  const inspectWord = (key: string, targetSection: LabSection = 'explorer') => {
    setOccurrencesPage(1);
    if (targetSection === 'relations') {
      setComprehensiveQueryInput(key);
      setComprehensiveSubmittedQuery(key);
      setExcludedRelationFormKeys(new Set());
    } else if (targetSection === 'explorer') {
      setExplorerQueryInput(key);
      setExplorerSubmittedQuery(key);
      setExcludedExplorerFormKeys(new Set());
    }
    setActiveSection(targetSection);
  };

  const inspectFamily = (groupId: string, targetSection: LabSection = 'explorer') => {
    const grp = activeFamilyGroups.find(g => g.id === groupId);
    setOccurrencesPage(1);
    if (targetSection === 'explorer') {
      setExplorerQueryInput('');
      setExplorerSubmittedQuery('');
      setSelectedFamilyId(groupId);
      setExcludedExplorerFormKeys(new Set());
    } else if (targetSection === 'relations' && grp) {
      setComprehensiveQueryInput(grp.displayKey);
      setComprehensiveSubmittedQuery(grp.displayKey);
      setExcludedRelationFormKeys(new Set());
    }
    setActiveSection(targetSection);
  };

  const openCurrentExplorerInRelations = () => {
    const targetQuery =
      explorerSubmittedQuery.trim() || selectedFamilyGroup?.displayKey || '';
    if (!targetQuery) return;
    setComprehensiveQueryInput(targetQuery);
    setComprehensiveSubmittedQuery(targetQuery);
    setExcludedRelationFormKeys(
      explorerSubmittedQuery.trim()
        ? new Set(excludedExplorerFormKeys)
        : new Set()
    );
    setActiveSection('relations');
  };

  const handleInsertRasmCharToActiveRoom = (ch: string) => {
    if (activeSection === 'relations') {
      const el = relationSearchInputRef.current;
      if (!el) {
        setComprehensiveQueryInput(prev => prev + ch);
        return;
      }
      const start = el.selectionStart ?? comprehensiveQueryInput.length;
      const end = el.selectionEnd ?? comprehensiveQueryInput.length;
      setComprehensiveQueryInput(
        comprehensiveQueryInput.slice(0, start) + ch + comprehensiveQueryInput.slice(end)
      );
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + ch.length, start + ch.length);
      });
      return;
    }

    if (activeSection === 'overview') {
      setActiveSection('explorer');
    }

    const el = explorerSearchInputRef.current;
    if (!el) {
      setExplorerQueryInput(prev => prev + ch);
      return;
    }
    const start = el.selectionStart ?? explorerQueryInput.length;
    const end = el.selectionEnd ?? explorerQueryInput.length;
    setExplorerQueryInput(
      explorerQueryInput.slice(0, start) + ch + explorerQueryInput.slice(end)
    );
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + ch.length, start + ch.length);
    });
  };

  const toggleExplorerFormFilter = (key: string) => {
    setExcludedExplorerFormKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
    setOccurrencesPage(1);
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
      {/* الترويسة الموحدة الهادئة + الشريط العلوي الواحد */}
      <header className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap shrink-0">
              مختبر الترددات القرآنية
            </h1>

            {/* ثلاث تبويبات نظيفة */}
            <nav
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]"
              role="tablist"
              aria-label="أقسام مختبر الترددات القرآنية"
            >
              {(
                [
                  { id: 'overview', label: 'نظرة عامة', icon: BarChart3 },
                  { id: 'explorer', label: 'مستكشف الكلمات', icon: Search },
                  { id: 'relations', label: 'العلاقات الترددية', icon: GitFork },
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
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    <tab.icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NormalizationOptionsControl
              riwayah={riwayah}
              graphicRepository={graphicRepository}
              appliedPolicy={appliedPolicy}
              previousPolicy={previousPolicy}
              onApplyPolicy={handleApplyPolicy}
              onRevertToPrevious={handleRevertToPreviousPolicy}
              level={level}
              onChangeLevel={setLevel}
              buttonLabel="إعدادات التطبيع"
              compact
            />
          </div>
        </div>

        {/* شريط علوي واحد هادئ يتحكم في الغرف الثلاث معاً */}
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pt-3 border-t border-[#E8E2D6] dark:border-[#23302D]">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* الرواية */}
            <div
              className="inline-flex items-center p-0.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]"
              role="group"
              aria-label="اختيار الرواية"
            >
              <button
                type="button"
                onClick={() => handleChangeRiwayah('hafs')}
                className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  riwayah === 'hafs'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                حفص
              </button>
              <button
                type="button"
                onClick={() => handleChangeRiwayah('warsh')}
                className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  riwayah === 'warsh'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                ورش
              </button>
            </div>

            {/* منهجية المطابقة الموحدة */}
            <div
              className="inline-flex items-center p-0.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]"
              role="group"
              aria-label="منهجية المطابقة"
              data-testid="shared-grouping-toggle"
            >
              <button
                type="button"
                onClick={() => setGroupingMode('affixes')}
                aria-pressed={groupingMode === 'affixes'}
                className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  groupingMode === 'affixes'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                الكلمة بلواصقها وضمائرها
              </button>
              <button
                type="button"
                onClick={() => setGroupingMode('partial')}
                aria-pressed={groupingMode === 'partial'}
                className={`px-3 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  groupingMode === 'partial'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                الاحتواء الجزئي
              </button>
            </div>
          </div>

          {/* نمط البحث وإعداداته */}
          <div className="min-w-0 xl:flex-1 xl:max-w-2xl">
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
              onInsertRasmChar={
                activeSection === 'explorer' || activeSection === 'relations'
                  ? handleInsertRasmCharToActiveRoom
                  : undefined
              }
            />
          </div>
        </div>
      </header>

      {/* ١. نظرة عامة */}
      {activeSection === 'overview' && (
        <div className="space-y-5" data-testid="overview-section">
          {/* ثلاث بطاقات متوازنة */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">إجمالي الكلمات</div>
              <div className="text-3xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-1.5">
                {activeRepository.totalWords.toLocaleString('en-US')}
              </div>
              <div className="text-xs text-[#7B8885] dark:text-[#7D8C87] mt-1.5 font-mono tabular-nums">
                {activeRepository.registry.totalAyahs.toLocaleString('en-US')} آية قرآنية
              </div>
            </div>

            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">عدد المفردات</div>
              <div className="text-3xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] mt-1.5">
                {activeFamilyGroups.length.toLocaleString('en-US')}
              </div>
              <div className="text-xs text-[#7B8885] dark:text-[#7D8C87] mt-1.5">
                وفق «{groupingMode === 'affixes' ? 'اللواصق والضمائر' : 'الاحتواء الجزئي'}»
                <span className="text-[#B8935F] mx-1.5">·</span>
                <span className="font-mono tabular-nums">
                  {activeRepository.uniqueKeysCount.toLocaleString('en-US')} صيغة
                </span>
              </div>
            </div>

            <div className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5">
              <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">أكثر كلمة تكراراً</div>
              <div className="flex items-baseline gap-2.5 mt-1.5">
                {topFamilyGroup ? (
                  <button
                    type="button"
                    onClick={() =>
                      openFormOccurrencesModal(
                        topFamilyGroup.displayKey,
                        resolveOccurrencesForKeys(topFamilyGroup.forms.map(f => f.key))
                      )
                    }
                    title="عرض المواضع في القرآن الكريم"
                    className="text-3xl font-quran text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer transition-colors"
                  >
                    {topFamilyGroup.displayKey}
                  </button>
                ) : (
                  <span className="text-3xl font-quran text-[#0F1419] dark:text-[#F4F0E7]">
                    —
                  </span>
                )}
                <span className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                  ({topFamilyGroup?.totalCount.toLocaleString('en-US') ?? '0'})
                </span>
              </div>
              <div className="text-xs text-[#7B8885] dark:text-[#7D8C87] mt-1.5 font-mono tabular-nums">
                {topFamilyGroup
                  ? `${((topFamilyGroup.totalCount / activeRepository.totalWords) * 100).toFixed(2)}% من النص`
                  : ''}
              </div>
            </div>
          </div>

          {/* ملخص التوزيع الترددي + جدول أكثر الكلمات تكراراً */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  ملخص التوزيع الترددي للمفردات
                </h2>
                {groupingMode === 'partial' && (
                  <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-1">
                    في وضع الاحتواء الجزئي قد تدخل الكلمة في أكثر من مجموعة متداخلة.
                  </p>
                )}
              </div>

              <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                {distributionSummary.map(bucket => (
                  <div key={bucket.id} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0F1419] dark:text-[#F4F0E7]">
                        {bucket.labelAr}
                      </span>
                      <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        {bucket.uniqueWordsCount.toLocaleString('en-US')} ({bucket.wordsSharePercent}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-[4px] bg-[#E8E2D6] dark:bg-[#23302D] overflow-hidden">
                      <div
                        className="h-full bg-[#1A5C5C] dark:bg-[#C5A16A]"
                        style={{ width: `${Math.min(100, bucket.wordsSharePercent)}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#7B8885] dark:text-[#7D8C87]">
                      {bucket.totalOccurrencesCount.toLocaleString('en-US')} موضع ({bucket.occurrencesSharePercent}%)
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <TopWordsRankingCard
              riwayah={riwayah}
              level={level}
              activeRepository={activeRepository}
              topWordsLimit={topWordsLimit}
              onChangeTopWordsLimit={setTopWordsLimit}
              onInspectWord={key => inspectWord(key, 'explorer')}
              onInspectFamily={groupId => inspectFamily(groupId, 'explorer')}
              unifiedSearch={unifiedSearch}
              groupingMode={groupingMode}
              onChangeGroupingMode={setGroupingMode}
              activeFamilyGroups={activeFamilyGroups}
              onOpenFormOccurrences={openFormOccurrencesModal}
            />
          </div>
        </div>
      )}

      {/* ٢. مستكشف الكلمات */}
      {activeSection === 'explorer' && (
        <div className="space-y-5" data-testid="explorer-section">
          {/* شريط البحث النظيف */}
          <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5">
            <form
              onSubmit={e => {
                e.preventDefault();
                setExplorerSubmittedQuery(explorerQueryInput.trim());
              }}
              className="flex flex-col md:flex-row md:items-center gap-3"
            >
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={explorerSearchInputRef}
                  id="wf-explorer-search"
                  type="text"
                  value={explorerQueryInput}
                  onChange={e => setExplorerQueryInput(e.target.value)}
                  placeholder="ابحث عن كلمة قرآنية (مثل: آدم، عيسى، دنيا، ملائكة)..."
                  className="w-full pr-9 pl-8 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-sm text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
                />
                {explorerQueryInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setExplorerQueryInput('');
                      setExplorerSubmittedQuery('');
                    }}
                    aria-label="مسح البحث"
                    className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={!explorerQueryInput.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>بحث</span>
                </button>

                <div className="flex items-center gap-1.5 text-xs text-[#7B8885] dark:text-[#7D8C87]">
                  {(['آدم', 'عيسى', 'دنيا', 'ملائكة'] as const).map(sample => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setExplorerQueryInput(sample);
                        setExplorerSubmittedQuery(sample);
                      }}
                      className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] hover:border-[#1A5C5C] font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer whitespace-nowrap"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            </form>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* قائمة الصيغ / المجموعات */}
            <aside className="lg:col-span-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 space-y-3 min-w-0">
              {explorerSubmittedQuery.trim() ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      نتائج «{explorerSubmittedQuery}»
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                      {explorerFormItems.length.toLocaleString('en-US')} صيغة
                    </span>
                  </div>

                  {groupedExplorerSearch?.baseResult.parsedQuery.kind === 'invalid' ? (
                    <div className="rounded-[6px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
                      {groupedExplorerSearch.baseResult.parsedQuery.error || 'صيغة البحث غير صالحة.'}
                    </div>
                  ) : explorerFormItems.length === 0 ? (
                    <div className="py-6 px-3 text-center space-y-2.5 text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                      <div>
                        {groupedExplorerSearch &&
                        groupedExplorerSearch.baseResult.entries.length > 0 &&
                        groupingMode === 'affixes'
                          ? `لم يُعثر على صيغ باللواصق والضمائر، رغم وجود ${groupedExplorerSearch.baseResult.entries.length.toLocaleString('en-US')} صيغة بالاحتواء الجزئي.`
                          : `لا توجد نتائج مطابقة في ${riwayah === 'hafs' ? 'حفص' : 'ورش'}.`}
                      </div>
                      {groupedExplorerSearch &&
                        groupedExplorerSearch.baseResult.entries.length > 0 &&
                        groupingMode === 'affixes' && (
                          <button
                            type="button"
                            onClick={() => setGroupingMode('partial')}
                            className="px-3 py-1.5 rounded-[6px] border border-[#1A5C5C] dark:border-[#C5A16A] text-[#1A5C5C] dark:text-[#C5A16A] font-semibold hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer"
                          >
                            التبديل إلى الاحتواء الجزئي
                          </button>
                        )}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B] max-h-[540px] overflow-y-auto">
                      {explorerFormItems.slice(0, 60).map(item => {
                        const included = !excludedExplorerFormKeys.has(item.key);
                        return (
                          <div
                            key={item.key}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                              included
                                ? 'bg-[#E8F1EF]/55 dark:bg-[#183130]/70 text-[#0F1419] dark:text-[#F4F0E7]'
                                : 'opacity-50 hover:bg-[#F7F4EA] dark:hover:bg-[#172322]/70'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openFormOccurrencesModal(item.key, item.matchedOccurrences)
                              }
                              title="عرض المواضع في القرآن الكريم"
                              className="flex-1 min-w-0 flex items-center justify-between gap-2 text-right cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] transition-colors"
                            >
                              <span
                                className={`font-quran text-base truncate ${included ? '' : 'line-through'}`}
                              >
                                {item.key}
                              </span>
                              <span className="font-mono tabular-nums text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                                {item.count.toLocaleString('en-US')}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleExplorerFormFilter(item.key)}
                              aria-pressed={!included}
                              aria-label={included ? `إقصاء ${item.key}` : `استعادة ${item.key}`}
                              title={included ? 'إقصاء الصيغة' : 'استعادة الصيغة'}
                              className={`p-1 rounded-[4px] transition-colors cursor-pointer shrink-0 ${
                                included
                                  ? 'text-[#7B8885] hover:text-rose-700 hover:bg-rose-50 dark:text-[#8B9B96] dark:hover:text-rose-300 dark:hover:bg-rose-950/40'
                                  : 'text-[#1A5C5C] hover:bg-[#E8F1EF] dark:text-[#C5A16A] dark:hover:bg-[#183130]'
                              }`}
                            >
                              {included ? (
                                <X className="w-3.5 h-3.5" />
                              ) : (
                                <RotateCcw className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      أبرز الكلمات والمجموعات
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                      {Math.min(60, activeFamilyGroups.length)} من{' '}
                      {activeFamilyGroups.length.toLocaleString('en-US')}
                    </span>
                  </div>

                  <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B] max-h-[540px] overflow-y-auto">
                    {activeFamilyGroups.slice(0, 60).map(grp => {
                      const isCurrent = selectedFamilyGroup?.id === grp.id;
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => {
                            setSelectedFamilyId(grp.id);
                            setExcludedExplorerFormKeys(new Set());
                            setOccurrencesPage(1);
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-right cursor-pointer transition-colors ${
                            isCurrent
                              ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                              : 'hover:bg-[#F7F4EA] dark:hover:bg-[#172322]/70'
                          }`}
                        >
                          <div className="min-w-0 flex items-baseline gap-2">
                            <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] truncate">
                              {grp.displayKey}
                            </span>
                            {grp.forms.length > 1 && (
                              <span className="text-[11px] text-[#7B8885] dark:text-[#7D8C87] shrink-0">
                                ({grp.forms.length} صيغ)
                              </span>
                            )}
                          </div>
                          <span className="font-mono tabular-nums text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] shrink-0">
                            {grp.totalCount.toLocaleString('en-US')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </aside>

            {/* تفاصيل الكلمة والمواضع */}
            <section className="lg:col-span-8 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 space-y-5 min-w-0">
              {explorerFormItems.length > 0 ? (
                <>
                  {/* رأس الكلمة المدمجة */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E8E2D6] dark:border-[#23302D]">
                    <div className="flex items-baseline gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          openFormOccurrencesModal(
                            explorerSubmittedQuery.trim() || selectedFamilyGroup?.displayKey || '',
                            mergedExplorerSummary.mergedOccurrences
                          )
                        }
                        title="عرض المواضع في القرآن الكريم"
                        className="text-3xl font-quran text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer transition-colors"
                      >
                        {explorerSubmittedQuery.trim() || selectedFamilyGroup?.displayKey}
                      </button>
                      <span
                        className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]"
                        data-testid="explorer-merged-count"
                      >
                        {mergedExplorerSummary.activeCount.toLocaleString('en-US')} مرة
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#7B8885]">
                        ({((mergedExplorerSummary.activeCount / activeRepository.totalWords) * 100).toFixed(2)}%)
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={openCurrentExplorerInRelations}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-xs font-bold border border-[#1A5C5C] dark:border-[#C5A16A] text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <GitFork className="w-3.5 h-3.5" />
                      <span>العلاقات الترددية</span>
                    </button>
                  </div>

                  {/* تصفية الصيغ المجمعة */}
                  <div className="space-y-2.5" data-testid="explorer-quick-filter">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                        الصيغ المطابقة ({mergedExplorerSummary.activeFormsCount.toLocaleString('en-US')} من{' '}
                        {mergedExplorerSummary.totalFormsCount.toLocaleString('en-US')})
                      </span>

                      <div className="flex items-center gap-3 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            setExcludedExplorerFormKeys(new Set());
                            setOccurrencesPage(1);
                          }}
                          disabled={excludedExplorerFormKeys.size === 0}
                          className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          تحديد الكل
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExcludedExplorerFormKeys(
                              new Set(explorerFormItems.map(i => i.key))
                            );
                            setOccurrencesPage(1);
                          }}
                          disabled={mergedExplorerSummary.activeFormsCount === 0}
                          className="font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          إلغاء الكل
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(showAllExplorerFilterChips
                        ? explorerFormItems
                        : explorerFormItems.slice(0, 36)
                      ).map(item => {
                        const included = !excludedExplorerFormKeys.has(item.key);
                        return (
                          <div
                            key={item.key}
                            className={`inline-flex items-center rounded-[4px] border text-xs transition-colors ${
                              included
                                ? 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#E8F1EF]/65 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/60 text-[#7B8885] opacity-60'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openFormOccurrencesModal(item.key, item.matchedOccurrences)
                              }
                              title="عرض المواضع في القرآن الكريم"
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] transition-colors ${
                                included ? '' : 'line-through'
                              }`}
                            >
                              <span className="font-quran text-sm">{item.key}</span>
                              <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                                ({item.count.toLocaleString('en-US')})
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleExplorerFormFilter(item.key)}
                              aria-pressed={!included}
                              aria-label={included ? `إقصاء ${item.key}` : `استعادة ${item.key}`}
                              title={included ? 'إقصاء الصيغة' : 'استعادة الصيغة'}
                              className={`pl-1.5 pr-1 py-1 border-r border-[#DED8C9]/70 dark:border-[#33433F]/70 transition-colors cursor-pointer ${
                                included
                                  ? 'text-[#7B8885] hover:text-rose-700 dark:text-[#8B9B96] dark:hover:text-rose-300'
                                  : 'text-[#1A5C5C] hover:text-[#134747] dark:text-[#C5A16A]'
                              }`}
                            >
                              {included ? (
                                <X className="w-3 h-3" />
                              ) : (
                                <RotateCcw className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                      {explorerFormItems.length > 36 && (
                        <button
                          type="button"
                          onClick={() => setShowAllExplorerFilterChips(v => !v)}
                          className="px-2.5 py-1 rounded-[4px] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                        >
                          {showAllExplorerFilterChips
                            ? 'عرض أقل'
                            : `+ ${(explorerFormItems.length - 36).toLocaleString('en-US')} صيغة`}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* الصيغ القرآنية الأصلية */}
                  <div className="space-y-2.5 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                    <h3 className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                      الصيغ القرآنية الأصلية ({mergedExplorerSummary.mergedRawForms.length.toLocaleString('en-US')})
                    </h3>

                    {mergedExplorerSummary.activeFormsCount === 0 ? (
                      <div className="py-4 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                        اختر صيغةً على الأقل لعرض الصيغ والمواضع.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                        {(showAllExplorerRawForms
                          ? mergedExplorerSummary.mergedRawForms
                          : mergedExplorerSummary.mergedRawForms.slice(0, 30)
                        ).map(rf => (
                          <button
                            key={rf.rawText}
                            type="button"
                            onClick={() =>
                              openFormOccurrencesModal(
                                rf.rawText,
                                mergedExplorerSummary.mergedOccurrences.filter(
                                  occ => occ.rawText === rf.rawText
                                )
                              )
                            }
                            title="عرض المواضع في القرآن الكريم"
                            className="inline-flex items-baseline gap-1.5 border-b border-[#E8E2D6] dark:border-[#23302D] pb-0.5 hover:border-[#1A5C5C] dark:hover:border-[#C5A16A] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer transition-colors"
                          >
                            <span className="font-quran text-lg text-inherit">
                              {rf.rawText}
                            </span>
                            <span className="font-mono tabular-nums text-xs text-[#53605E] dark:text-[#B7C1BC]">
                              ({rf.count.toLocaleString('en-US')})
                            </span>
                          </button>
                        ))}
                        {mergedExplorerSummary.mergedRawForms.length > 30 && (
                          <button
                            type="button"
                            onClick={() => setShowAllExplorerRawForms(v => !v)}
                            className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                          >
                            {showAllExplorerRawForms
                              ? 'عرض أقل'
                              : `+ ${(mergedExplorerSummary.mergedRawForms.length - 30).toLocaleString('en-US')} صيغة أخرى`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* جدول المواضع في المصحف */}
                  {mergedExplorerSummary.activeFormsCount > 0 && (
                    <div className="space-y-3 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          المواضع في المصحف ({mergedExplorerSummary.mergedOccurrences.length.toLocaleString('en-US')})
                        </h3>
                        {totalOccurrencePages > 1 && (
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => setOccurrencesPage(p => Math.max(1, p - 1))}
                              disabled={occurrencesPage <= 1}
                              className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
                              aria-label="الصفحة السابقة"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                              {occurrencesPage} / {totalOccurrencePages}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setOccurrencesPage(p => Math.min(totalOccurrencePages, p + 1))
                              }
                              disabled={occurrencesPage >= totalOccurrencePages}
                              className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
                              aria-label="الصفحة التالية"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                        <table
                          className="w-full text-right border-collapse text-xs"
                          data-testid="explorer-occurrences-table"
                        >
                          <thead className="bg-[#F1ECE0]/80 dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                            <tr>
                              <th className="py-2.5 px-3 font-semibold">السورة</th>
                              <th className="py-2.5 px-3 font-semibold">الآية</th>
                              <th className="py-2.5 px-3 font-semibold">الترتيب</th>
                              <th className="py-2.5 px-3 font-semibold">اللفظ</th>
                              {onOpenInReader && (
                                <th className="py-2.5 px-3 font-semibold">القارئ</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                            {pagedOccurrences.map(occ => {
                              const sName = surahNamesMap.get(occ.surah);
                              return (
                                <tr
                                  key={occ.id}
                                  className="hover:bg-[#F7F4EA]/70 dark:hover:bg-[#172322]/60 transition-colors"
                                >
                                  <td className="py-2.5 px-3 text-[#0F1419] dark:text-[#F4F0E7]">
                                    {sName ? `${sName} (${occ.surah})` : `سورة ${occ.surah}`}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                                    {occ.ayah}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                                    {occ.wordIndex}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <button
                                      type="button"
                                      onClick={() => openFormOccurrencesModal(occ.rawText, [occ])}
                                      title="عرض الآية كاملة في نافذة منبثقة"
                                      className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer transition-colors"
                                    >
                                      {occ.rawText}
                                    </button>
                                  </td>
                                  {onOpenInReader && (
                                    <td className="py-2.5 px-3">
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
                  )}
                </>
              ) : (
                <div className="py-10 text-center text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  اختر كلمة من القائمة أو ابحث في الشريط أعلاه لعرض صيغها ومواضعها.
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ٣. العلاقات الترددية */}
      {activeSection === 'relations' && (
        <div className="space-y-5" data-testid="relations-section">
          <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 space-y-5">
            {/* شريط بحث واحد مع أزرار العلاقة العددية */}
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <form
                onSubmit={e => {
                  e.preventDefault();
                  setComprehensiveSubmittedQuery(comprehensiveQueryInput.trim());
                }}
                className="flex-1 flex items-center gap-2 min-w-0"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={relationSearchInputRef}
                    id="wf-relation-search"
                    type="text"
                    value={comprehensiveQueryInput}
                    onChange={e => setComprehensiveQueryInput(e.target.value)}
                    placeholder="ابحث عن كلمة لمطابقة علاقاتها الترددية (مثل: آدم، عيسى، دنيا)..."
                    className="w-full pr-9 pl-8 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-sm text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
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
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>بحث</span>
                </button>
              </form>

              <div
                className="inline-flex items-center p-0.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] shrink-0"
                role="group"
                aria-label="نوع العلاقة العددية"
              >
                {relationDefinitions.map(def => {
                  const active = relationType === def.type;
                  return (
                    <button
                      key={def.type}
                      type="button"
                      onClick={() => setRelationType(def.type)}
                      className={`px-3.5 py-2 rounded-[4px] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                          : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                      }`}
                    >
                      {def.labelAr}
                    </button>
                  );
                })}
              </div>
            </div>

            {!comprehensiveSubmittedQuery.trim() ? (
              <div className="py-10 px-4 text-center space-y-3 border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/50">
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  أدخل كلمة للبحث عن نظائرها المساوية أو النصفية أو المضاعفة في التكرار.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="text-[#7B8885] dark:text-[#7D8C87]">أمثلة:</span>
                  {(['آدم', 'عيسى', 'دنيا'] as const).map(sample => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setComprehensiveQueryInput(sample);
                        setComprehensiveSubmittedQuery(sample);
                      }}
                      className="px-3 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] hover:border-[#1A5C5C] font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            ) : relationSearchResult.parsedQuery.kind === 'invalid' ? (
              <div className="rounded-[6px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
                {relationSearchResult.parsedQuery.error || 'صيغة البحث غير صالحة.'}
              </div>
            ) : relationScopedEntries.length === 0 ? (
              <div className="py-8 text-center space-y-2.5 text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                <div>
                  {relationSearchResult.entries.length > 0 && groupingMode === 'affixes'
                    ? `لم يُعثر على صيغ باللواصق والضمائر، رغم وجود ${relationSearchResult.entries.length.toLocaleString('en-US')} صيغة بالاحتواء الجزئي.`
                    : `لم يُعثر على صيغ مطابقة في ${riwayah === 'hafs' ? 'حفص' : 'ورش'}.`}
                </div>
                {relationSearchResult.entries.length > 0 && groupingMode === 'affixes' && (
                  <button
                    type="button"
                    onClick={() => setGroupingMode('partial')}
                    className="px-3 py-1.5 rounded-[6px] border border-[#1A5C5C] dark:border-[#C5A16A] text-[#1A5C5C] dark:text-[#C5A16A] font-semibold hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer"
                  >
                    التبديل إلى الاحتواء الجزئي
                  </button>
                )}
              </div>
            ) : (
              <div className="pt-4 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-4">
                {/* تصفية الصيغ */}
                <div className="space-y-2" data-testid="relations-quick-filter">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                      الصيغ المرجعية ({activeRelationEntries.length.toLocaleString('en-US')} من{' '}
                      {relationScopedEntries.length.toLocaleString('en-US')})
                    </span>

                    <div className="flex items-center gap-3 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setExcludedRelationFormKeys(new Set())}
                        disabled={excludedRelationFormKeys.size === 0}
                        className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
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
                        className="font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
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
                        <div
                          key={entry.key}
                          className={`inline-flex items-center rounded-[4px] border text-xs transition-colors ${
                            included
                              ? 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#E8F1EF]/65 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/60 text-[#7B8885] opacity-60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openFormOccurrencesModal(entry.key, entry.matchedOccurrences)
                            }
                            title="عرض المواضع في القرآن الكريم"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] transition-colors ${
                              included ? '' : 'line-through'
                            }`}
                          >
                            <span className="font-quran text-sm">{entry.key}</span>
                            <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                              ({entry.matchedCount.toLocaleString('en-US')})
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleRelationFormFilter(entry.key)}
                            aria-pressed={!included}
                            aria-label={included ? `إقصاء ${entry.key}` : `استعادة ${entry.key}`}
                            title={included ? 'إقصاء الصيغة' : 'استعادة الصيغة'}
                            className={`pl-1.5 pr-1 py-1 border-r border-[#DED8C9]/70 dark:border-[#33433F]/70 transition-colors cursor-pointer ${
                              included
                                ? 'text-[#7B8885] hover:text-rose-700 dark:text-[#8B9B96] dark:hover:text-rose-300'
                                : 'text-[#1A5C5C] hover:text-[#134747] dark:text-[#C5A16A]'
                            }`}
                          >
                            {included ? (
                              <X className="w-3 h-3" />
                            ) : (
                              <RotateCcw className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                    {relationScopedEntries.length > 36 && (
                      <button
                        type="button"
                        onClick={() => setShowAllRelationFilterChips(v => !v)}
                        className="px-2.5 py-1 rounded-[4px] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                      >
                        {showAllRelationFilterChips
                          ? 'عرض أقل'
                          : `+ ${(relationScopedEntries.length - 36).toLocaleString('en-US')} صيغة`}
                      </button>
                    )}
                  </div>
                </div>

                {/* سطر الملخص المرجعي */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F1ECE0]/70 dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#23302D] rounded-[6px] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7]">
                      «{comprehensiveSubmittedQuery}»
                    </span>
                    <span className="text-[#B8935F]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      المجموع = {relationTargetTotalCount.toLocaleString('en-US')}
                    </span>
                  </div>

                  <div className="text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    {activeRelationEntries.length === 0 ? (
                      <span className="text-[#B45309] dark:text-[#F59E0B] font-sans-arabic font-semibold">
                        اختر صيغةً واحدة على الأقل
                      </span>
                    ) : !relationResult || relationResult.expectedCount === null ? (
                      <span className="text-[#B45309] dark:text-[#F59E0B] font-sans-arabic font-semibold">
                        العدد فردي ولا يقبل القسمة الصحيحة على 2
                      </span>
                    ) : (
                      <span>
                        المطلوب = <strong>{relationResult.expectedCount.toLocaleString('en-US')}</strong>
                        <span className="text-[#B8935F] mx-2">·</span>
                        النتائج: <strong>{relationResult.matches.length.toLocaleString('en-US')}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {activeRelationEntries.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                    فعّل صيغةً على الأقل لعرض العلاقات الترددية.
                  </div>
                ) : relationResult && relationResult.matches.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                    {relationResult.expectedCount === null
                      ? `المجموع (${relationResult.targetCount}) فردي، ولا توجد علاقة نصف عددية صحيحة.`
                      : `لا توجد كلمات بتكرار ${relationResult.expectedCount.toLocaleString('en-US')} في ${riwayah === 'hafs' ? 'حفص' : 'ورش'}.`}
                  </div>
                ) : (
                  relationResult && (
                    <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                      <table
                        className="w-full text-right border-collapse text-xs"
                        data-testid="relations-results-table"
                      >
                        <thead className="bg-[#F1ECE0]/80 dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                          <tr>
                            <th className="py-2.5 px-3 font-semibold">الكلمة المطابقة</th>
                            <th className="py-2.5 px-3 font-semibold">التكرار</th>
                            <th className="py-2.5 px-3 font-semibold">المعادلة</th>
                            <th className="py-2.5 px-3 font-semibold">الصيغ المجمعة</th>
                            <th className="py-2.5 px-3 font-semibold">استعراض</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                          {relationResult.matches.slice(0, 80).map(match => (
                            <tr
                              key={match.id}
                              className="hover:bg-[#F7F4EA]/70 dark:hover:bg-[#172322]/60 transition-colors"
                            >
                              <td className="py-2.5 px-3 align-top">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openFormOccurrencesModal(
                                      match.displayKey,
                                      resolveOccurrencesForKeys(match.forms.map(f => f.key))
                                    )
                                  }
                                  title="عرض المواضع في القرآن الكريم"
                                  className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer text-right transition-colors"
                                >
                                  {match.displayKey}
                                </button>
                                {match.forms.length > 1 && (
                                  <div className="text-[10px] font-mono tabular-nums text-[#7B8885]">
                                    {match.forms.length} صيغ
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A] align-top whitespace-nowrap">
                                {match.totalCount.toLocaleString('en-US')}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] align-top whitespace-nowrap">
                                {relationType === 'equal' &&
                                  `${match.totalCount} = ${relationResult.targetCount}`}
                                {relationType === 'half' &&
                                  `${match.totalCount} = ${relationResult.targetCount} ÷ 2`}
                                {relationType === 'double' &&
                                  `${match.totalCount} = ${relationResult.targetCount} × 2`}
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[#0F1419] dark:text-[#F4F0E7]">
                                  {match.forms.map((form, idx) => (
                                    <span
                                      key={form.key}
                                      className="inline-flex items-baseline gap-1"
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openFormOccurrencesModal(
                                            form.key,
                                            resolveOccurrencesForKeys([form.key])
                                          )
                                        }
                                        title="عرض المواضع في القرآن الكريم"
                                        className="font-quran text-sm hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer transition-colors"
                                      >
                                        {form.key}
                                      </button>
                                      <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                                        ({form.count.toLocaleString('en-US')})
                                      </span>
                                      {idx < match.forms.length - 1 && (
                                        <span className="text-[#B8935F]">·</span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <button
                                  type="button"
                                  onClick={() => inspectFamily(match.id, 'explorer')}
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

      <FormOccurrencesModal
        isOpen={Boolean(modalOccurrencesState)}
        onClose={() => setModalOccurrencesState(null)}
        title={modalOccurrencesState?.title ?? ''}
        occurrences={modalOccurrencesState?.occurrences ?? []}
        riwayah={riwayah}
        surahNamesMap={surahNamesMap}
      />
    </div>
  );
};
