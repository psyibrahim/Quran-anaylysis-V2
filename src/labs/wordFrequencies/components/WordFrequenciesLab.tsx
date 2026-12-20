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
  Info,
} from 'lucide-react';
import { useSafeQuranCorpus } from '../../../context/QuranCorpusContext';
import { useSafeStatisticalStandards } from '../../../context/StatisticalStandardsContext';
import { getWordTokenizationLabel } from '../../../utils/statisticalStandardsEngine';
import { useUnifiedSearchState } from '../../../hooks/useUnifiedSearchState';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { SearchModeControl } from '../../../components/search/SearchModeControl';
import { ExportMenu } from '../../../components/export/ExportMenu';
import {
  buildWordFrequenciesExportPayload,
  type ExportScopeOption,
} from '../../../export';
import {
  ExtendedRelationCriterion,
  FrequencyLevel,
  OrthographicPolicyConfig,
  RatioDirection,
  Riwayah,
  WordOccurrence,
} from '../types';
import {
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  isSamePolicy,
} from '../orthographicPolicy';
import {
  clearLegacyWordFrequenciesStorage,
  createInitialWordFrequenciesLabState,
  isDefaultWordFrequenciesPolicyAndLevel,
  resetWordFrequenciesPolicyAndLevel,
} from '../labState';
import {
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
} from '../corpusLoader';
import { getOccurrencesForKey } from '../repositoryBuilder';
import { DEFAULT_RELATION_REGISTRY } from '../relationMatcher';
import type { ComprehensiveSearchPhraseEntry } from '../comprehensiveSearch';
import {
  buildWordFamilyGroups,
  compareTwoSearchSelections,
  compareTwoWordSelections,
  comprehensivePhraseOccsToSpanItems,
  computeMergedSearchSpansCount,
  CooccurrenceSortMode,
  executeGroupedComprehensiveSearch,
  familyGroupToExplorerFormItems,
  findExtendedGroupedFrequencyRelations,
  findGroupedAyahCooccurrences,
  findGroupedFrequencyRelationsForCount,
  MergedExplorerFormItem,
  mergeExplorerFormItems,
  parseRelationNumericInput,
  RelationGroupingMode,
  resolveCooccurrenceOccurrences,
  SearchSpanItem,
} from '../wordFamilyGrouping';
import { computeGroupedFrequencyDistributionSummary } from '../labAnalytics';
import {
  buildEffectiveRepositoryWithExclusions,
  createEmptySessionExclusions,
  hasActiveSessionExclusions,
  restoreScopeInSessionExclusions,
  SessionWordExclusions,
  toggleExcludedKeyInSession,
  toggleExcludedOccurrencesInSession,
  toggleExcludedRawFormInSession,
} from '../sessionExclusions';
import { NormalizationOptionsControl } from './NormalizationOptionsControl';
import { TopWordsRankingCard } from './TopWordsRankingCard';
import { FormOccurrencesModal } from './FormOccurrencesModal';
import { CooccurrenceRatioInfoModal } from './CooccurrenceRatioInfoModal';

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
  const standardsCtx = useSafeStatisticalStandards();
  const activeTokenizationStrategy =
    standardsCtx?.activeProfile?.wordRules?.tokenizationStrategy ?? 'whitespace';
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

  const [initialCoreState] = useState(() => createInitialWordFrequenciesLabState());
  const [level, setLevel] = useState<FrequencyLevel>(initialCoreState.level);
  const [appliedPolicy, setAppliedPolicy] = useState<OrthographicPolicyConfig>(
    initialCoreState.policy
  );
  const [previousPolicy, setPreviousPolicy] =
    useState<OrthographicPolicyConfig | null>(null);

  useEffect(() => {
    clearLegacyWordFrequenciesStorage();
  }, []);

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
  const [relationCriterion, setRelationCriterion] = useState<ExtendedRelationCriterion>('equal');
  const [ratioDirection, setRatioDirection] = useState<RatioDirection>('multiply');
  const [ratioFactor, setRatioFactor] = useState<number>(3);
  const [complementTarget, setComplementTarget] = useState<number>(114);
  const [relationTolerance, setRelationTolerance] = useState<number>(0);
  const [cooccurrenceSortBy, setCooccurrenceSortBy] =
    useState<CooccurrenceSortMode>('shared_count');
  const [cooccurrenceExcludeParticles, setCooccurrenceExcludeParticles] =
    useState<boolean>(true);
  const [comprehensiveQueryInput, setComprehensiveQueryInput] = useState<string>('');
  const [comprehensiveSubmittedQuery, setComprehensiveSubmittedQuery] = useState<string>('');
  const [excludedRelationFormKeys, setExcludedRelationFormKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [excludedRelationOccurrenceIds, setExcludedRelationOccurrenceIds] = useState<Set<number>>(
    () => new Set()
  );
  const [excludedRelationSpanIds, setExcludedRelationSpanIds] = useState<Set<string>>(
    () => new Set()
  );
  const [excludedRelationItemIndices, setExcludedRelationItemIndices] = useState<Set<number>>(
    () => new Set()
  );
  const [showAllRelationFilterChips, setShowAllRelationFilterChips] = useState<boolean>(false);
  const [compareQueryInput, setCompareQueryInput] = useState<string>('');
  const [compareSubmittedQuery, setCompareSubmittedQuery] = useState<string>('');
  const [excludedCompareFormKeys, setExcludedCompareFormKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [excludedCompareOccurrenceIds, setExcludedCompareOccurrenceIds] = useState<Set<number>>(
    () => new Set()
  );
  const [excludedCompareSpanIds, setExcludedCompareSpanIds] = useState<Set<string>>(
    () => new Set()
  );
  const [excludedExplorerItemIndices, setExcludedExplorerItemIndices] = useState<Set<number>>(
    () => new Set()
  );
  const [showAllCompareFilterChips, setShowAllCompareFilterChips] = useState<boolean>(false);
  const [groupingMode, setGroupingMode] = useState<RelationGroupingMode>('affixes');
  const [modalOccurrencesState, setModalOccurrencesState] = useState<{
    title: string;
    occurrences: readonly WordOccurrence[];
    spanItems?: readonly SearchSpanItem[];
    scope: 'readonly' | 'relations-target' | 'relations-compare';
  } | null>(null);
  const [sessionExclusions, setSessionExclusions] = useState<SessionWordExclusions>(() =>
    createEmptySessionExclusions()
  );
  const [cooccurrenceInfoOpen, setCooccurrenceInfoOpen] = useState<boolean>(false);

  const unifiedSearch = useUnifiedSearchState(initialCoreState.searchMode);
  const explorerSearchInputRef = useRef<HTMLInputElement | null>(null);
  const relationSearchInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedExplorerInput = explorerQueryInput.trim() ? explorerQueryInput : '';
  const debouncedExplorerQuery = useDebouncedValue(resolvedExplorerInput, 250);

  useEffect(() => {
    if (debouncedExplorerQuery === resolvedExplorerInput) {
      setExplorerSubmittedQuery(debouncedExplorerQuery);
    }
  }, [debouncedExplorerQuery, resolvedExplorerInput]);

  // المستودع الرسومي الثابت للرواية المختارة
  const graphicRepository = useMemo(
    () => getSharedGraphicRepository(riwayah),
    [riwayah]
  );

  // المستودع الأساسي المرجعي للرواية والمستوى وسياسة التطبيع (غير قابل للتعديل)
  const baseRepository = useMemo(() => {
    if (level === 'graphic') {
      return graphicRepository;
    }
    return getSharedOrthographicRepository(riwayah, appliedPolicy);
  }, [riwayah, level, appliedPolicy, graphicRepository]);

  // المستودع الفعلي لجلسة التحليل الحالية بعد تطبيق الإقصاءات الدقيقة
  const activeRepository = useMemo(
    () => buildEffectiveRepositoryWithExclusions(baseRepository, sessionExclusions),
    [baseRepository, sessionExclusions]
  );

  useEffect(() => {
    setSessionExclusions(createEmptySessionExclusions());
  }, [riwayah]);

  useEffect(() => {
    setSessionExclusions(prev =>
      prev.excludedKeys.size === 0 ? prev : { ...prev, excludedKeys: new Set<string>() }
    );
  }, [level, baseRepository.policyId]);

  // خريطة أسماء السور
  const surahNamesMap = useMemo(() => {
    if (corpusCtx?.surahs?.length) {
      return new Map(corpusCtx.surahs.map(s => [s.number, s.name]));
    }
    return SURAH_SHORT_NAMES_FALLBACK;
  }, [corpusCtx?.surahs]);

  const baseFamilyGroups = useMemo(
    () =>
      buildWordFamilyGroups(
        baseRepository,
        unifiedSearch.searchMode,
        groupingMode,
        unifiedSearch.orthographicRules,
        unifiedSearch.mushafRasmRules
      ),
    [
      baseRepository,
      unifiedSearch.searchMode,
      groupingMode,
      unifiedSearch.orthographicRules,
      unifiedSearch.mushafRasmRules,
    ]
  );

  // مجموعات الصيغ الموحدة المشتركة بين الغرف الثلاث (متزامنة مع إقصاءات الجلسة)
  const activeFamilyGroups = useMemo(() => {
    if (!hasActiveSessionExclusions(sessionExclusions)) {
      return baseFamilyGroups;
    }
    return buildWordFamilyGroups(
      activeRepository,
      unifiedSearch.searchMode,
      groupingMode,
      unifiedSearch.orthographicRules,
      unifiedSearch.mushafRasmRules
    );
  }, [
    activeRepository,
    baseFamilyGroups,
    sessionExclusions,
    unifiedSearch.searchMode,
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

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
    setExcludedExplorerItemIndices(new Set());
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
    setExcludedRelationOccurrenceIds(new Set());
    setExcludedRelationSpanIds(new Set());
    setExcludedRelationItemIndices(new Set());
    setShowAllRelationFilterChips(false);
  }, [comprehensiveSubmittedQuery, riwayah, groupingMode, level, activeRepository.policyId]);

  useEffect(() => {
    setExcludedCompareFormKeys(new Set());
    setExcludedCompareOccurrenceIds(new Set());
    setExcludedCompareSpanIds(new Set());
    setShowAllCompareFilterChips(false);
  }, [compareSubmittedQuery, riwayah, groupingMode, level, activeRepository.policyId]);

  useEffect(() => {
    setModalOccurrencesState(null);
  }, [riwayah, level, activeRepository.policyId]);

  const openFormOccurrencesModal = (
    title: string,
    occurrences: readonly WordOccurrence[],
    scope: 'readonly' | 'relations-target' | 'relations-compare' = 'readonly',
    spanItems?: readonly SearchSpanItem[]
  ) => {
    setModalOccurrencesState({ title, occurrences, spanItems, scope });
  };

  const resolveOccurrencesForKeys = (keys: readonly string[]): WordOccurrence[] => {
    const occMap = new Map<number, WordOccurrence>();
    for (const k of keys) {
      const occs = getOccurrencesForKey(baseRepository, k);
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

  const handleResetToDefaultOrthographic = () => {
    const defaults = resetWordFrequenciesPolicyAndLevel();
    if (!isSamePolicy(appliedPolicy, defaults.policy)) {
      setPreviousPolicy(appliedPolicy);
    }
    setLevel(defaults.level);
    setAppliedPolicy(defaults.policy);
  };

  const isOrthographicDefaultActive = isDefaultWordFrequenciesPolicyAndLevel(
    level,
    appliedPolicy
  );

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

  const baseGroupedExplorerSearch = useMemo(() => {
    if (!explorerSubmittedQuery.trim()) return null;
    if (!hasActiveSessionExclusions(sessionExclusions)) {
      return groupedExplorerSearch;
    }
    return executeGroupedComprehensiveSearch({
      query: explorerSubmittedQuery,
      riwayah,
      repository: baseRepository,
      searchMode: unifiedSearch.searchMode,
      groupingMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    explorerSubmittedQuery,
    sessionExclusions,
    groupedExplorerSearch,
    riwayah,
    baseRepository,
    unifiedSearch.searchMode,
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const resolveExplorerBaseOccurrences = (
    key: string,
    fallback: readonly WordOccurrence[]
  ): readonly WordOccurrence[] => {
    if (explorerSubmittedQuery.trim() && baseGroupedExplorerSearch) {
      const found = baseGroupedExplorerSearch.scopedEntries.find(e => e.key === key);
      if (found) return found.matchedOccurrences;
    }
    if (!explorerSubmittedQuery.trim()) {
      return resolveOccurrencesForKeys([key]);
    }
    return fallback;
  };

  const wordEntryToSearchSpans = (
    entry: {
      readonly key: string;
      readonly matchedOccurrences: readonly WordOccurrence[];
      readonly matchedSpans?: ReadonlyArray<{
        readonly spanId: string;
        readonly surah: number;
        readonly ayah: number;
        readonly rawMatchStart: number;
        readonly rawMatchEnd: number;
        readonly rawAyahText: string;
        readonly rawText: string;
        readonly wordIndices: readonly number[];
        readonly occurrenceId?: number;
      }>;
    }
  ): SearchSpanItem[] => {
    if (entry.matchedSpans && entry.matchedSpans.length > 0) {
      return entry.matchedSpans.map(sp => ({
        spanId: sp.spanId,
        surah: sp.surah,
        ayah: sp.ayah,
        rawMatchStart: sp.rawMatchStart,
        rawMatchEnd: sp.rawMatchEnd,
        rawAyahText: sp.rawAyahText,
        rawText: sp.rawText,
        wordIndices: sp.wordIndices,
        occurrenceId: sp.occurrenceId,
      }));
    }
    return entry.matchedOccurrences.map(occ => ({
      spanId: `occ:${occ.id}`,
      surah: occ.surah,
      ayah: occ.ayah,
      rawMatchStart: -1,
      rawMatchEnd: -1,
      rawText: occ.rawText,
      wordIndices: [occ.wordIndex],
      occurrenceId: occ.id,
    }));
  };

  const explorerQueryItems = useMemo(() => {
    if (!explorerSubmittedQuery.trim() || !groupedExplorerSearch) return [];
    return groupedExplorerSearch.scopedQueryItems;
  }, [explorerSubmittedQuery, groupedExplorerSearch]);

  const explorerPhraseEntries: readonly ComprehensiveSearchPhraseEntry[] = useMemo(() => {
    if (!explorerSubmittedQuery.trim() || !groupedExplorerSearch) return [];
    if (excludedExplorerItemIndices.size === 0) {
      return groupedExplorerSearch.scopedPhraseEntries;
    }
    return groupedExplorerSearch.scopedPhraseEntries.filter(
      p => !excludedExplorerItemIndices.has(p.termIndex)
    );
  }, [explorerSubmittedQuery, groupedExplorerSearch, excludedExplorerItemIndices]);

  const explorerScopedWordEntries = useMemo(() => {
    if (!explorerSubmittedQuery.trim() || !groupedExplorerSearch) return [];
    if (excludedExplorerItemIndices.size === 0) {
      return groupedExplorerSearch.scopedEntries;
    }
    const map = new Map<string, (typeof groupedExplorerSearch.scopedEntries)[number]>();
    for (const qItem of groupedExplorerSearch.scopedQueryItems) {
      if (qItem.kind !== 'single_word' || excludedExplorerItemIndices.has(qItem.termIndex)) continue;
      for (const e of qItem.scopedWordEntries) {
        if (!map.has(e.key)) map.set(e.key, e);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        b.matchedCount - a.matchedCount ||
        b.repositoryTotalCount - a.repositoryTotalCount ||
        a.key.localeCompare(b.key)
    );
  }, [explorerSubmittedQuery, groupedExplorerSearch, excludedExplorerItemIndices]);

  const explorerFormItems: readonly MergedExplorerFormItem[] = useMemo(() => {
    if (explorerSubmittedQuery.trim() && groupedExplorerSearch) {
      return explorerScopedWordEntries.map(entry => ({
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
    explorerScopedWordEntries,
    selectedFamilyGroup,
    activeRepository,
  ]);

  const explorerDisplayForms = useMemo(() => {
    const wordChips = explorerFormItems.map(item => ({
      id: `word:${item.key}`,
      key: item.key,
      kind: 'single_word' as const,
      count: item.count,
      matchedOccurrences: item.matchedOccurrences,
      spanItems: wordEntryToSearchSpans({
        key: item.key,
        matchedOccurrences: item.matchedOccurrences,
        matchedSpans: explorerScopedWordEntries.find(e => e.key === item.key)?.matchedSpans,
      }),
    }));
    const phraseChips = explorerPhraseEntries.map(p => ({
      id: p.id,
      key: p.key,
      kind: 'phrase' as const,
      count: p.matchedCount,
      matchedOccurrences: [] as readonly WordOccurrence[],
      spanItems: comprehensivePhraseOccsToSpanItems(p.matchedOccurrences),
    }));
    return [...phraseChips, ...wordChips];
  }, [explorerFormItems, explorerScopedWordEntries, explorerPhraseEntries]);

  const mergedExplorerSummary = useMemo(
    () => mergeExplorerFormItems(explorerFormItems, excludedExplorerFormKeys),
    [explorerFormItems, excludedExplorerFormKeys]
  );

  const explorerActivePhraseEntries = useMemo(
    () => explorerPhraseEntries.filter(p => !excludedExplorerFormKeys.has(p.key)),
    [explorerPhraseEntries, excludedExplorerFormKeys]
  );

  const explorerHasPhrases = explorerPhraseEntries.length > 0;

  const explorerActiveSpans: readonly SearchSpanItem[] = useMemo(() => {
    const spans: SearchSpanItem[] = [];
    for (const p of explorerActivePhraseEntries) {
      spans.push(...comprehensivePhraseOccsToSpanItems(p.matchedOccurrences));
    }
    if (explorerSubmittedQuery.trim()) {
      for (const e of explorerScopedWordEntries) {
        if (excludedExplorerFormKeys.has(e.key)) continue;
        spans.push(...wordEntryToSearchSpans(e));
      }
    }
    return spans;
  }, [
    explorerActivePhraseEntries,
    explorerSubmittedQuery,
    explorerScopedWordEntries,
    excludedExplorerFormKeys,
  ]);

  const explorerActiveCount = useMemo(() => {
    if (explorerSubmittedQuery.trim() && explorerHasPhrases) {
      return computeMergedSearchSpansCount(explorerActiveSpans);
    }
    return mergedExplorerSummary.activeCount;
  }, [
    explorerSubmittedQuery,
    explorerHasPhrases,
    explorerActiveSpans,
    mergedExplorerSummary.activeCount,
  ]);

  const explorerActiveFormsCount =
    mergedExplorerSummary.activeFormsCount + explorerActivePhraseEntries.length;
  const explorerTotalFormsCount =
    mergedExplorerSummary.totalFormsCount + explorerPhraseEntries.length;

  const explorerMergedRawForms = useMemo(() => {
    if (explorerActivePhraseEntries.length === 0) {
      return mergedExplorerSummary.mergedRawForms;
    }
    const counts = new Map<string, number>();
    for (const rf of mergedExplorerSummary.mergedRawForms) {
      counts.set(rf.rawText, (counts.get(rf.rawText) || 0) + rf.count);
    }
    for (const p of explorerActivePhraseEntries) {
      for (const rf of p.matchedRawForms) {
        counts.set(rf.rawText, (counts.get(rf.rawText) || 0) + rf.count);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([rawText, count]) => ({ rawText, count }));
  }, [mergedExplorerSummary.mergedRawForms, explorerActivePhraseEntries]);

  interface ExplorerUnifiedOccurrenceRow {
    readonly rowKey: string;
    readonly surah: number;
    readonly ayah: number;
    readonly wordOrderLabel: string;
    readonly sortStart: number;
    readonly rawText: string;
    readonly legacyOcc?: WordOccurrence;
    readonly spanItem: SearchSpanItem;
  }

  const explorerUnifiedRows: readonly ExplorerUnifiedOccurrenceRow[] = useMemo(() => {
    if (explorerActivePhraseEntries.length === 0) {
      return mergedExplorerSummary.mergedOccurrences.map(occ => ({
        rowKey: `occ:${occ.id}`,
        surah: occ.surah,
        ayah: occ.ayah,
        wordOrderLabel: String(occ.wordIndex),
        sortStart: occ.wordIndex,
        rawText: occ.rawText,
        legacyOcc: occ,
        spanItem: {
          spanId: `occ:${occ.id}`,
          surah: occ.surah,
          ayah: occ.ayah,
          rawMatchStart: -1,
          rawMatchEnd: -1,
          rawText: occ.rawText,
          wordIndices: [occ.wordIndex],
          occurrenceId: occ.id,
        },
      }));
    }

    const rows: ExplorerUnifiedOccurrenceRow[] = [];
    for (const p of explorerActivePhraseEntries) {
      for (const pOcc of p.matchedOccurrences) {
        const orderLabel =
          pOcc.wordIndices.length > 1
            ? `${pOcc.wordIndices[0]}–${pOcc.wordIndices[pOcc.wordIndices.length - 1]}`
            : String(pOcc.wordIndices[0] ?? 1);
        rows.push({
          rowKey: pOcc.id,
          surah: pOcc.surah,
          ayah: pOcc.ayah,
          wordOrderLabel: orderLabel,
          sortStart: pOcc.wordIndices[0] ?? 0,
          rawText: pOcc.rawText,
          spanItem: {
            spanId: pOcc.id,
            surah: pOcc.surah,
            ayah: pOcc.ayah,
            rawMatchStart: pOcc.rawMatchStart,
            rawMatchEnd: pOcc.rawMatchEnd,
            rawAyahText: pOcc.rawAyahText,
            rawText: pOcc.rawText,
            wordIndices: pOcc.wordIndices,
          },
        });
      }
    }
    for (const occ of mergedExplorerSummary.mergedOccurrences) {
      rows.push({
        rowKey: `occ:${occ.id}`,
        surah: occ.surah,
        ayah: occ.ayah,
        wordOrderLabel: String(occ.wordIndex),
        sortStart: occ.wordIndex,
        rawText: occ.rawText,
        legacyOcc: occ,
        spanItem: {
          spanId: `occ:${occ.id}`,
          surah: occ.surah,
          ayah: occ.ayah,
          rawMatchStart: -1,
          rawMatchEnd: -1,
          rawText: occ.rawText,
          wordIndices: [occ.wordIndex],
          occurrenceId: occ.id,
        },
      });
    }
    rows.sort(
      (a, b) =>
        a.surah - b.surah ||
        a.ayah - b.ayah ||
        a.sortStart - b.sortStart ||
        a.rowKey.localeCompare(b.rowKey)
    );
    return rows;
  }, [explorerActivePhraseEntries, mergedExplorerSummary.mergedOccurrences]);

  const totalOccurrencePages = Math.max(
    1,
    Math.ceil(explorerUnifiedRows.length / OCCURRENCES_PAGE_SIZE)
  );
  const pagedOccurrences = useMemo(() => {
    const start = (occurrencesPage - 1) * OCCURRENCES_PAGE_SIZE;
    return explorerUnifiedRows.slice(start, start + OCCURRENCES_PAGE_SIZE);
  }, [explorerUnifiedRows, occurrencesPage]);

  const submittedRelationNumber = useMemo(
    () => parseRelationNumericInput(comprehensiveSubmittedQuery),
    [comprehensiveSubmittedQuery]
  );
  const isNumericRelationMode = submittedRelationNumber !== null;

  // البحث الموحد في العلاقات الترددية
  const groupedRelationSearch = useMemo(() => {
    return executeGroupedComprehensiveSearch({
      query: isNumericRelationMode ? '' : comprehensiveSubmittedQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      groupingMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    isNumericRelationMode,
    comprehensiveSubmittedQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const relationSearchResult = groupedRelationSearch.baseResult;
  const relationQueryItems = groupedRelationSearch.scopedQueryItems;

  const relationScopedEntries = useMemo(() => {
    if (excludedRelationItemIndices.size === 0) {
      return groupedRelationSearch.scopedEntries;
    }
    const map = new Map<string, (typeof groupedRelationSearch.scopedEntries)[number]>();
    for (const qItem of relationQueryItems) {
      if (qItem.kind !== 'single_word' || excludedRelationItemIndices.has(qItem.termIndex)) continue;
      for (const e of qItem.scopedWordEntries) {
        if (!map.has(e.key)) map.set(e.key, e);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        b.matchedCount - a.matchedCount ||
        b.repositoryTotalCount - a.repositoryTotalCount ||
        a.key.localeCompare(b.key)
    );
  }, [groupedRelationSearch.scopedEntries, relationQueryItems, excludedRelationItemIndices]);

  const relationScopedPhraseEntries = useMemo(() => {
    if (excludedRelationItemIndices.size === 0) {
      return groupedRelationSearch.scopedPhraseEntries;
    }
    return groupedRelationSearch.scopedPhraseEntries.filter(
      p => !excludedRelationItemIndices.has(p.termIndex)
    );
  }, [groupedRelationSearch.scopedPhraseEntries, excludedRelationItemIndices]);

  const relationDisplayEntries = useMemo(() => {
    const wordChips = relationScopedEntries.map(entry => ({
      id: entry.key,
      key: entry.key,
      kind: 'single_word' as const,
      matchedCount: entry.matchedCount,
      matchedOccurrences: entry.matchedOccurrences,
      spanItems: wordEntryToSearchSpans(entry),
    }));
    const phraseChips = relationScopedPhraseEntries.map(p => ({
      id: p.id,
      key: p.key,
      kind: 'phrase' as const,
      matchedCount: p.matchedCount,
      matchedOccurrences: [] as readonly WordOccurrence[],
      spanItems: comprehensivePhraseOccsToSpanItems(p.matchedOccurrences),
    }));
    return [...phraseChips, ...wordChips];
  }, [relationScopedEntries, relationScopedPhraseEntries]);

  const activeRelationEntries = useMemo(
    () => relationScopedEntries.filter(entry => !excludedRelationFormKeys.has(entry.key)),
    [relationScopedEntries, excludedRelationFormKeys]
  );

  const activeRelationPhraseEntries = useMemo(
    () => relationScopedPhraseEntries.filter(p => !excludedRelationFormKeys.has(p.key)),
    [relationScopedPhraseEntries, excludedRelationFormKeys]
  );

  const allActiveFormRelationOccurrences = useMemo(() => {
    const occMap = new Map<number, WordOccurrence>();
    for (const entry of activeRelationEntries) {
      for (const occ of entry.matchedOccurrences) {
        if (!occMap.has(occ.id)) {
          occMap.set(occ.id, occ);
        }
      }
    }
    return Array.from(occMap.values()).sort((a, b) => a.id - b.id);
  }, [activeRelationEntries]);

  const activeRelationOccurrences = useMemo(() => {
    if (excludedRelationOccurrenceIds.size === 0) {
      return allActiveFormRelationOccurrences;
    }
    return allActiveFormRelationOccurrences.filter(
      occ => !excludedRelationOccurrenceIds.has(occ.id)
    );
  }, [allActiveFormRelationOccurrences, excludedRelationOccurrenceIds]);

  const allActiveFormRelationSpans: readonly SearchSpanItem[] = useMemo(() => {
    const spans: SearchSpanItem[] = [];
    for (const p of activeRelationPhraseEntries) {
      spans.push(...comprehensivePhraseOccsToSpanItems(p.matchedOccurrences));
    }
    for (const entry of activeRelationEntries) {
      spans.push(...wordEntryToSearchSpans(entry));
    }
    return spans;
  }, [activeRelationPhraseEntries, activeRelationEntries]);

  const activeRelationSpans: readonly SearchSpanItem[] = useMemo(() => {
    if (
      excludedRelationSpanIds.size === 0 &&
      excludedRelationOccurrenceIds.size === 0
    ) {
      return allActiveFormRelationSpans;
    }
    return allActiveFormRelationSpans.filter(sp => {
      if (excludedRelationSpanIds.has(sp.spanId)) return false;
      if (sp.occurrenceId !== undefined && excludedRelationOccurrenceIds.has(sp.occurrenceId)) {
        return false;
      }
      return true;
    });
  }, [allActiveFormRelationSpans, excludedRelationSpanIds, excludedRelationOccurrenceIds]);

  const relationHasPhrases = relationScopedPhraseEntries.length > 0;

  const relationTargetTotalCount = useMemo(() => {
    if (relationHasPhrases || excludedRelationSpanIds.size > 0) {
      return computeMergedSearchSpansCount(activeRelationSpans);
    }
    return activeRelationEntries.reduce((sum, entry) => {
      if (excludedRelationOccurrenceIds.size === 0) {
        return sum + entry.matchedCount;
      }
      let count = 0;
      for (const occ of entry.matchedOccurrences) {
        if (!excludedRelationOccurrenceIds.has(occ.id)) count++;
      }
      return sum + count;
    }, 0);
  }, [
    relationHasPhrases,
    excludedRelationSpanIds.size,
    activeRelationSpans,
    activeRelationEntries,
    excludedRelationOccurrenceIds,
  ]);

  const effectiveRelationTargetCount = isNumericRelationMode
    ? (submittedRelationNumber ?? 0)
    : relationTargetTotalCount;

  const effectiveNumericTolerance =
    relationCriterion === 'near'
      ? Math.max(1, Math.trunc(relationTolerance || 2))
      : Math.max(0, Math.trunc(relationTolerance || 0));

  const numericRelationResult = useMemo(() => {
    const hasActiveForm =
      activeRelationEntries.length > 0 || activeRelationPhraseEntries.length > 0;
    const hasValidTarget = isNumericRelationMode
      ? (submittedRelationNumber ?? 0) > 0
      : hasActiveForm && relationTargetTotalCount > 0;

    if (
      relationCriterion === 'cooccurrence' ||
      relationCriterion === 'compare' ||
      !hasValidTarget
    ) {
      return null;
    }
    try {
      const excludedKeys = isNumericRelationMode
        ? undefined
        : new Set<string>(activeRelationEntries.map(e => e.key));
      if (
        (relationCriterion === 'equal' ||
          relationCriterion === 'half' ||
          relationCriterion === 'double') &&
        effectiveNumericTolerance === 0
      ) {
        const base = findGroupedFrequencyRelationsForCount({
          repository: activeRepository,
          targetCount: effectiveRelationTargetCount,
          relationType: relationCriterion,
          searchMode: unifiedSearch.searchMode,
          groupingMode,
          orthographicRules: unifiedSearch.orthographicRules,
          mushafRasmRules: unifiedSearch.mushafRasmRules,
          excludedKeys,
          registry: DEFAULT_RELATION_REGISTRY,
        });
        return {
          targetCount: base.targetCount,
          expectedCount: base.expectedCount,
          effectiveTolerance: 0,
          isExactMatchOnly: true,
          matches: base.matches.map(group => ({ group, delta: 0 })),
        };
      }

      return findExtendedGroupedFrequencyRelations({
        repository: activeRepository,
        targetCount: effectiveRelationTargetCount,
        criterion: relationCriterion,
        searchMode: unifiedSearch.searchMode,
        groupingMode,
        orthographicRules: unifiedSearch.orthographicRules,
        mushafRasmRules: unifiedSearch.mushafRasmRules,
        excludedKeys,
        ratioDirection,
        ratioFactor,
        complementTarget,
        tolerance: effectiveNumericTolerance,
      });
    } catch {
      return null;
    }
  }, [
    activeRepository,
    activeRelationEntries,
    activeRelationPhraseEntries.length,
    effectiveRelationTargetCount,
    isNumericRelationMode,
    submittedRelationNumber,
    relationTargetTotalCount,
    relationCriterion,
    effectiveNumericTolerance,
    ratioDirection,
    ratioFactor,
    complementTarget,
    unifiedSearch.searchMode,
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const cooccurrenceResult = useMemo(() => {
    if (relationCriterion !== 'cooccurrence' || activeRelationSpans.length === 0) {
      return null;
    }
    return findGroupedAyahCooccurrences({
      repository: activeRepository,
      targetOccurrences: activeRelationOccurrences,
      targetSpans: activeRelationSpans,
      searchMode: unifiedSearch.searchMode,
      groupingMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
      excludedKeys: new Set(activeRelationEntries.map(e => e.key)),
      excludeCommonParticles: cooccurrenceExcludeParticles,
      sortBy: cooccurrenceSortBy,
    });
  }, [
    relationCriterion,
    activeRepository,
    activeRelationOccurrences,
    activeRelationSpans,
    activeRelationEntries,
    unifiedSearch.searchMode,
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
    cooccurrenceExcludeParticles,
    cooccurrenceSortBy,
  ]);

  const groupedCompareSearch = useMemo(() => {
    if (relationCriterion !== 'compare' || !compareSubmittedQuery.trim()) {
      return null;
    }
    return executeGroupedComprehensiveSearch({
      query: compareSubmittedQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      groupingMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    relationCriterion,
    compareSubmittedQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const compareScopedEntries = groupedCompareSearch?.scopedEntries ?? [];
  const compareScopedPhraseEntries = groupedCompareSearch?.scopedPhraseEntries ?? [];

  const compareDisplayEntries = useMemo(() => {
    const wordChips = compareScopedEntries.map(entry => ({
      id: entry.key,
      key: entry.key,
      kind: 'single_word' as const,
      matchedCount: entry.matchedCount,
      matchedOccurrences: entry.matchedOccurrences,
      spanItems: wordEntryToSearchSpans(entry),
    }));
    const phraseChips = compareScopedPhraseEntries.map(p => ({
      id: p.id,
      key: p.key,
      kind: 'phrase' as const,
      matchedCount: p.matchedCount,
      matchedOccurrences: [] as readonly WordOccurrence[],
      spanItems: comprehensivePhraseOccsToSpanItems(p.matchedOccurrences),
    }));
    return [...phraseChips, ...wordChips];
  }, [compareScopedEntries, compareScopedPhraseEntries]);

  const activeCompareEntries = useMemo(
    () => compareScopedEntries.filter(entry => !excludedCompareFormKeys.has(entry.key)),
    [compareScopedEntries, excludedCompareFormKeys]
  );

  const activeComparePhraseEntries = useMemo(
    () => compareScopedPhraseEntries.filter(p => !excludedCompareFormKeys.has(p.key)),
    [compareScopedPhraseEntries, excludedCompareFormKeys]
  );

  const allActiveFormCompareOccurrences = useMemo(() => {
    const occMap = new Map<number, WordOccurrence>();
    for (const entry of activeCompareEntries) {
      for (const occ of entry.matchedOccurrences) {
        if (!occMap.has(occ.id)) {
          occMap.set(occ.id, occ);
        }
      }
    }
    return Array.from(occMap.values()).sort((a, b) => a.id - b.id);
  }, [activeCompareEntries]);

  const activeCompareOccurrences = useMemo(() => {
    if (excludedCompareOccurrenceIds.size === 0) {
      return allActiveFormCompareOccurrences;
    }
    return allActiveFormCompareOccurrences.filter(
      occ => !excludedCompareOccurrenceIds.has(occ.id)
    );
  }, [allActiveFormCompareOccurrences, excludedCompareOccurrenceIds]);

  const allActiveFormCompareSpans: readonly SearchSpanItem[] = useMemo(() => {
    const spans: SearchSpanItem[] = [];
    for (const p of activeComparePhraseEntries) {
      spans.push(...comprehensivePhraseOccsToSpanItems(p.matchedOccurrences));
    }
    for (const entry of activeCompareEntries) {
      spans.push(...wordEntryToSearchSpans(entry));
    }
    return spans;
  }, [activeComparePhraseEntries, activeCompareEntries]);

  const activeCompareSpans: readonly SearchSpanItem[] = useMemo(() => {
    if (
      excludedCompareSpanIds.size === 0 &&
      excludedCompareOccurrenceIds.size === 0
    ) {
      return allActiveFormCompareSpans;
    }
    return allActiveFormCompareSpans.filter(sp => {
      if (excludedCompareSpanIds.has(sp.spanId)) return false;
      if (sp.occurrenceId !== undefined && excludedCompareOccurrenceIds.has(sp.occurrenceId)) {
        return false;
      }
      return true;
    });
  }, [allActiveFormCompareSpans, excludedCompareSpanIds, excludedCompareOccurrenceIds]);

  const twoWordComparisonResult = useMemo(() => {
    if (relationCriterion !== 'compare' || !compareSubmittedQuery.trim()) {
      return null;
    }
    return compareTwoSearchSelections(
      activeRelationSpans,
      activeCompareSpans,
      activeRelationOccurrences,
      activeCompareOccurrences
    );
  }, [
    relationCriterion,
    compareSubmittedQuery,
    activeRelationSpans,
    activeCompareSpans,
    activeRelationOccurrences,
    activeCompareOccurrences,
  ]);

  const topFamilyGroup = activeFamilyGroups[0];

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const relationLabels: Record<ExtendedRelationCriterion, string> = {
      equal: 'تساوي التكرار',
      half: 'نصف التكرار',
      double: 'ضعف التكرار',
      ratio: 'نسبة مخصصة',
      complement: 'التكملة العددية',
      near: 'تقارب عددي',
      cooccurrence: 'المصاحبة في الآيات',
      compare: 'مقارنة بين كلمتين',
    };

    const getSurahName = (num: number) => surahNamesMap.get(num) ?? `سورة ${num}`;

    const sessionExclList: Array<{ type: string; label: string; detail?: string }> = [];
    if (sessionExclusions.excludedKeys.size > 0) {
      sessionExclList.push({
        type: 'session_key',
        label: 'مفاتيح مستبعدة في الجلسة',
        detail: Array.from(sessionExclusions.excludedKeys).join('، '),
      });
    }
    if (sessionExclusions.excludedRawForms.size > 0) {
      sessionExclList.push({
        type: 'session_raw_form',
        label: 'أشكال قرآنية مستبعدة في الجلسة',
        detail: Array.from(sessionExclusions.excludedRawForms).join('، '),
      });
    }
    if (sessionExclusions.excludedOccurrenceIds.size > 0) {
      sessionExclList.push({
        type: 'session_occurrence',
        label: 'مواضع فردية مستبعدة في الجلسة',
        detail: `${sessionExclusions.excludedOccurrenceIds.size} موضعاً مستبعداً`,
      });
    }

    const buildForScope = (scope: 'all' | 'filtered') =>
      buildWordFrequenciesExportPayload({
        activeSection,
        scope,
        riwayah,
        level,
        policyId: activeRepository.policyId,
        appliedPolicy,
        searchMode: unifiedSearch.searchMode,
        groupingMode,
        tokenizationStrategyLabel: getWordTokenizationLabel(activeTokenizationStrategy),
        totalAyahs: activeRepository.registry.totalAyahs,
        totalWords: activeRepository.totalWords,
        uniqueKeysCount: activeRepository.uniqueKeysCount,
        surahNameByNumber: getSurahName,
        sessionExclusions: sessionExclList,
        topWordsLimit,
        distributionSummary,
        familyGroups: activeFamilyGroups,
        wordRecords: activeRepository.sortedByCountDesc,
        collisionGroups: activeRepository.collisionGroups,
        explorerSubmittedQuery,
        selectedFamilyGroup,
        explorerForms: explorerDisplayForms.map(f => ({
          id: f.id,
          key: f.key,
          kind: f.kind,
          count: f.count,
          isExcluded: excludedExplorerFormKeys.has(f.key),
          occurrencesCount: f.spanItems.length || f.matchedOccurrences.length,
        })),
        explorerRawForms: explorerMergedRawForms,
        explorerOccurrences: explorerUnifiedRows.map(row => ({
          rowKey: row.rowKey,
          surah: row.surah,
          ayah: row.ayah,
          wordOrderLabel: row.wordOrderLabel,
          rawText: row.rawText,
          kind: row.legacyOcc ? 'single_word' : 'phrase',
        })),
        explorerActiveCount,
        explorerActiveFormsCount,
        explorerTotalFormsCount,
        explorerExcludedFormKeys: Array.from(excludedExplorerFormKeys),
        explorerExcludedItemIndices: Array.from(excludedExplorerItemIndices),
        relationCriterion,
        relationCriterionLabel: relationLabels[relationCriterion] ?? relationCriterion,
        relationQuery: comprehensiveSubmittedQuery,
        compareQuery: compareSubmittedQuery,
        relationTargetTotalCount,
        effectiveRelationTargetCount,
        effectiveNumericTolerance,
        ratioDirection,
        ratioFactor,
        complementTarget,
        cooccurrenceSortBy,
        cooccurrenceExcludeParticles,
        relationExcludedFormKeys: Array.from(excludedRelationFormKeys),
        compareExcludedFormKeys: Array.from(excludedCompareFormKeys),
        numericRelationResult,
        cooccurrenceResult,
        twoWordComparisonResult,
      });

    if (activeSection === 'overview') {
      return [
        {
          scope: 'all',
          label: 'البيانات الكاملة للنظرة العامة',
          count: activeFamilyGroups.length,
          totalAvailableCount: activeFamilyGroups.length,
          description: 'توزيع الفئات + جميع الصيغ المجمّعة + جميع الأشكال اللفظية + مجموعات الدمج الإملائي.',
          buildPayload: () => buildForScope('all'),
        },
        {
          scope: 'filtered',
          label: `الحد المعروض حالياً (أعلى ${Math.min(topWordsLimit, activeFamilyGroups.length)} صيغة)`,
          count: Math.min(topWordsLimit, activeFamilyGroups.length),
          totalAvailableCount: activeFamilyGroups.length,
          description: 'توزيع الفئات + أعلى الصيغ والأشكال اللفظية ضمن حد العرض المختار حالياً.',
          buildPayload: () => buildForScope('filtered'),
        },
      ];
    }

    if (activeSection === 'explorer') {
      return [
        {
          scope: 'all',
          label: 'جميع مواضع المستكشف (دون اقتطاع صفحات)',
          count: explorerUnifiedRows.length,
          totalAvailableCount: explorerUnifiedRows.length,
          description: 'يشمل جميع الصيغ المطابقة والأشكال القرآنية الأصلية وكافة المواضع عبر كل الصفحات.',
          buildPayload: () => buildForScope('all'),
        },
      ];
    }

    const relCount =
      relationCriterion === 'cooccurrence'
        ? cooccurrenceResult?.matches.length ?? 0
        : relationCriterion === 'compare'
        ? Math.max(1, twoWordComparisonResult?.sharedOccurrences.length ?? 0)
        : numericRelationResult?.matches.length ?? 0;

    return [
      {
        scope: 'all',
        label: `نتائج العلاقات الترددية (${relationLabels[relationCriterion] ?? relationCriterion})`,
        count: relCount,
        totalAvailableCount: relCount,
        description: 'يصدّر النتائج الكاملة وفق المعيار والفلاتر والاستبعادات النشطة حالياً.',
        buildPayload: () => buildForScope('all'),
      },
    ];
  }, [
    activeFamilyGroups,
    activeRepository,
    activeSection,
    activeTokenizationStrategy,
    appliedPolicy,
    compareSubmittedQuery,
    complementTarget,
    comprehensiveSubmittedQuery,
    cooccurrenceExcludeParticles,
    cooccurrenceResult,
    cooccurrenceSortBy,
    distributionSummary,
    effectiveNumericTolerance,
    effectiveRelationTargetCount,
    excludedCompareFormKeys,
    excludedExplorerFormKeys,
    excludedExplorerItemIndices,
    excludedRelationFormKeys,
    explorerActiveCount,
    explorerActiveFormsCount,
    explorerDisplayForms,
    explorerMergedRawForms,
    explorerSubmittedQuery,
    explorerTotalFormsCount,
    explorerUnifiedRows,
    groupingMode,
    level,
    numericRelationResult,
    ratioDirection,
    ratioFactor,
    relationCriterion,
    relationTargetTotalCount,
    riwayah,
    selectedFamilyGroup,
    sessionExclusions,
    surahNamesMap,
    topWordsLimit,
    twoWordComparisonResult,
    unifiedSearch.searchMode,
  ]);

  const inspectWord = (key: string, targetSection: LabSection = 'explorer') => {
    setOccurrencesPage(1);
    if (targetSection === 'relations') {
      setComprehensiveQueryInput(key);
      setComprehensiveSubmittedQuery(key);
      setExcludedRelationFormKeys(new Set());
      setExcludedRelationOccurrenceIds(new Set());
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
      setExcludedRelationOccurrenceIds(new Set());
    }
    setActiveSection(targetSection);
  };

  const openCurrentExplorerInRelations = () => {
    const targetQuery = explorerSubmittedQuery.trim()
      ? explorerSubmittedQuery
      : selectedFamilyGroup?.displayKey || '';
    if (!targetQuery) return;
    setComprehensiveQueryInput(targetQuery);
    setComprehensiveSubmittedQuery(targetQuery);
    setExcludedRelationFormKeys(
      explorerSubmittedQuery.trim()
        ? new Set(excludedExplorerFormKeys)
        : new Set()
    );
    setExcludedRelationOccurrenceIds(new Set());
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

  const toggleCompareFormFilter = (key: string) => {
    setExcludedCompareFormKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleExcludedOccurrenceSet = (
    setter: React.Dispatch<React.SetStateAction<Set<number>>>,
    occurrenceIds: readonly number[]
  ) => {
    if (occurrenceIds.length === 0) return;
    setter(prev => {
      const next = new Set(prev);
      const allExcluded = occurrenceIds.every(id => next.has(id));
      if (allExcluded) {
        for (const id of occurrenceIds) next.delete(id);
      } else {
        for (const id of occurrenceIds) next.add(id);
      }
      return next;
    });
  };

  const clearExcludedOccurrenceSet = (
    setter: React.Dispatch<React.SetStateAction<Set<number>>>,
    occurrenceIds: readonly number[]
  ) => {
    if (occurrenceIds.length === 0) return;
    setter(prev => {
      const next = new Set(prev);
      for (const id of occurrenceIds) next.delete(id);
      return next;
    });
  };

  const toggleExcludedSpanSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    spanIds: readonly string[]
  ) => {
    if (spanIds.length === 0) return;
    setter(prev => {
      const next = new Set(prev);
      const allExcluded = spanIds.every(id => next.has(id));
      if (allExcluded) {
        for (const id of spanIds) next.delete(id);
      } else {
        for (const id of spanIds) next.add(id);
      }
      return next;
    });
  };

  const clearExcludedSpanSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    spanIds: readonly string[]
  ) => {
    if (spanIds.length === 0) return;
    setter(prev => {
      const next = new Set(prev);
      for (const id of spanIds) next.delete(id);
      return next;
    });
  };

  const toggleExcludedItemIndex = (
    setter: React.Dispatch<React.SetStateAction<Set<number>>>,
    termIndex: number
  ) => {
    setter(prev => {
      const next = new Set(prev);
      if (next.has(termIndex)) {
        next.delete(termIndex);
      } else {
        next.add(termIndex);
      }
      return next;
    });
  };

  const renderNumericRelationsResults = () => (
    <>
      {/* سطر الملخص المرجعي للعلاقات العددية */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 bg-[#F1ECE0]/70 dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#23302D] rounded-[6px] px-4 py-3"
        data-testid={isNumericRelationMode ? 'relations-numeric-banner' : undefined}
      >
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {isNumericRelationMode ? (
            <>
              <span className="text-xs px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] font-semibold">
                بحث برقم مباشر
              </span>
              <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                العدد المرجعي = {effectiveRelationTargetCount.toLocaleString('en-US')}
              </span>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  openFormOccurrencesModal(
                    comprehensiveSubmittedQuery,
                    allActiveFormRelationOccurrences,
                    'relations-target',
                    allActiveFormRelationSpans
                  )
                }
                title="عرض المواضع في القرآن الكريم"
                className="font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer"
              >
                «{comprehensiveSubmittedQuery}»
              </button>
              <span className="text-[#B8935F]" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                المجموع = {relationTargetTotalCount.toLocaleString('en-US')}
              </span>
            </>
          )}
        </div>

        <div className="text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
          {!isNumericRelationMode &&
          activeRelationEntries.length === 0 &&
          activeRelationPhraseEntries.length === 0 ? (
            <span className="text-[#B45309] dark:text-[#F59E0B] font-sans-arabic font-semibold">
              اختر صيغةً واحدة على الأقل
            </span>
          ) : !numericRelationResult || numericRelationResult.expectedCount === null ? (
            <span className="text-[#B45309] dark:text-[#F59E0B] font-sans-arabic font-semibold">
              {relationCriterion === 'complement'
                ? `المجموع (${effectiveRelationTargetCount}) يساوي أو يتجاوز الهدف (${complementTarget})`
                : relationCriterion === 'ratio' && ratioDirection === 'divide'
                  ? `العدد (${effectiveRelationTargetCount}) لا يقبل القسمة الصحيحة على ${ratioFactor}`
                  : 'العدد فردي ولا يقبل القسمة الصحيحة على 2'}
            </span>
          ) : (
            <span>
              المطلوب ={' '}
              <strong>
                {numericRelationResult.expectedCount.toLocaleString('en-US')}
              </strong>
              {numericRelationResult.effectiveTolerance > 0 && (
                <span className="text-[#53605E] dark:text-[#B7C1BC] mr-1">
                  (±{numericRelationResult.effectiveTolerance})
                </span>
              )}
              <span className="text-[#B8935F] mx-2">·</span>
              النتائج:{' '}
              <strong>
                {numericRelationResult.matches.length.toLocaleString('en-US')}
              </strong>
            </span>
          )}
        </div>
      </div>

      {!isNumericRelationMode &&
      activeRelationEntries.length === 0 &&
      activeRelationPhraseEntries.length === 0 ? (
        <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
          فعّل صيغةً على الأقل لعرض العلاقات الترددية.
        </div>
      ) : numericRelationResult && numericRelationResult.matches.length === 0 ? (
        <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
          {numericRelationResult.expectedCount === null
            ? 'لا توجد نتيجة صحيحة موجبة لهذا الحساب ضمن الدقة المطلوبة (يمكنك تفعيل هامش تقارب اختياري إن رغبت).'
            : `لا توجد كلمات بتكرار ${numericRelationResult.expectedCount.toLocaleString('en-US')} في ${riwayah === 'hafs' ? 'حفص' : 'ورش'}.`}
        </div>
      ) : (
        numericRelationResult && (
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
                {numericRelationResult.matches.slice(0, 80).map(({ group: match, delta }) => (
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
                      {delta !== 0 && (
                        <span className="text-[11px] font-normal text-[#7B8885] mr-1">
                          ({delta > 0 ? `+${delta}` : delta})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] align-top whitespace-nowrap">
                      {relationCriterion === 'equal' &&
                        `${match.totalCount} = ${numericRelationResult.targetCount}`}
                      {relationCriterion === 'half' &&
                        `${match.totalCount} ≈ ${numericRelationResult.targetCount} ÷ 2`}
                      {relationCriterion === 'double' &&
                        `${match.totalCount} = ${numericRelationResult.targetCount} × 2`}
                      {relationCriterion === 'ratio' &&
                        `${match.totalCount} ${delta === 0 ? '=' : '≈'} ${numericRelationResult.targetCount} ${ratioDirection === 'multiply' ? '×' : '÷'} ${ratioFactor}`}
                      {relationCriterion === 'complement' &&
                        `${numericRelationResult.targetCount} + ${match.totalCount} = ${numericRelationResult.targetCount + match.totalCount}`}
                      {relationCriterion === 'near' &&
                        `${match.totalCount} ≈ ${numericRelationResult.targetCount} (${delta > 0 ? `+${delta}` : delta === 0 ? '±0' : delta})`}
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
    </>
  );

  return (
    <div className="w-full max-w-full min-w-0 space-y-5" dir="rtl">
      {/* الترويسة الموحدة الهادئة + الشريط العلوي الواحد */}
      <header className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 min-w-0">
            <h1 className="font-cat-large-h1-resp font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap shrink-0">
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isOrthographicDefaultActive && (
              <button
                type="button"
                onClick={handleResetToDefaultOrthographic}
                data-testid="lab-reset-orthographic-default"
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#1A5C5C]/40 bg-[#1A5C5C]/10 px-3 py-1.5 text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="إعادة ضبط التطبيع والمستوى إلى الوضع الإملائي الافتراضي"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>استعادة الوضع الإملائي</span>
              </button>
            )}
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
            <ExportMenu scopes={exportScopes} variant="secondary" size="sm" />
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

        {activeTokenizationStrategy !== 'whitespace' && (
          <div
            className="mt-3 p-3 rounded-[6px] border border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs leading-relaxed"
            data-testid="word-frequencies-tokenization-notice"
          >
            <strong>تنبيه منهجي:</strong> يعتمد «مختبر الترددات القرآنية» على المستودع الرسمي المفصول بالفراغات (التوكنات الإملائية والرسم العثماني)، ولا يطبّق معيار «{getWordTokenizationLabel(activeTokenizationStrategy)}» على جداول التكرار أو الصيغ أو الشواهد؛ لذا تبقى إحصاءاته على التقطيع الإملائي الرسمي.
          </div>
        )}
      </header>

      {/* شريط إقصاءات الجلسة الدقيق (يبقى ظاهراً عبر الأقسام مع إمكانية الاستعادة الفورية) */}
      {hasActiveSessionExclusions(sessionExclusions) && (
        <div
          className="rounded-[8px] border border-[#B8935F]/45 bg-[#FBF9F2] dark:bg-[#172322] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          data-testid="session-exclusions-bar"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] shrink-0">
              إقصاءات الجلسة النشطة:
            </span>
            {Array.from<string>(sessionExclusions.excludedKeys).map(k => (
              <button
                key={`ex-key:${k}`}
                type="button"
                onClick={() => setSessionExclusions(prev => toggleExcludedKeyInSession(prev, k))}
                title={`استعادة صيغة ${k}`}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] cursor-pointer"
              >
                <span className="font-quran text-sm">{k}</span>
                <span className="text-[10px] text-[#7B8885]">(صيغة)</span>
                <RotateCcw className="w-3 h-3 text-[#1A5C5C] dark:text-[#C5A16A]" />
              </button>
            ))}
            {Array.from<string>(sessionExclusions.excludedRawForms).map(rf => (
              <button
                key={`ex-raw:${rf}`}
                type="button"
                onClick={() =>
                  setSessionExclusions(prev => toggleExcludedRawFormInSession(prev, rf))
                }
                title={`استعادة كلمة ${rf}`}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] cursor-pointer"
              >
                <span className="font-quran text-sm">{rf}</span>
                <span className="text-[10px] text-[#7B8885]">(كلمة)</span>
                <RotateCcw className="w-3 h-3 text-[#1A5C5C] dark:text-[#C5A16A]" />
              </button>
            ))}
            {sessionExclusions.excludedOccurrenceIds.size > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSessionExclusions(prev => ({
                    ...prev,
                    excludedOccurrenceIds: new Set<number>(),
                  }))
                }
                title="استعادة المواضع الفردية المستبعدة"
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C] cursor-pointer"
              >
                <span className="font-mono tabular-nums">
                  {sessionExclusions.excludedOccurrenceIds.size.toLocaleString('en-US')} موضع فردي
                </span>
                <RotateCcw className="w-3 h-3 text-[#1A5C5C] dark:text-[#C5A16A]" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSessionExclusions(createEmptySessionExclusions())}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-[11px] font-bold cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>استعادة كافة الإقصاءات</span>
          </button>
        </div>
      )}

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
                    onClick={() => {
                      const baseGrp = baseFamilyGroups.find(g => g.id === topFamilyGroup.id);
                      const keys = (baseGrp ?? topFamilyGroup).forms.map(f => f.key);
                      openFormOccurrencesModal(
                        topFamilyGroup.displayKey,
                        resolveOccurrencesForKeys(keys)
                      );
                    }}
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
                {topFamilyGroup && activeRepository.totalWords > 0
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
              baseRepository={baseRepository}
              baseFamilyGroups={baseFamilyGroups}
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
                setExplorerSubmittedQuery(
                  explorerQueryInput.trim() ? explorerQueryInput : ''
                );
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
                      {explorerDisplayForms.length.toLocaleString('en-US')} عنصر
                    </span>
                  </div>

                  {groupedExplorerSearch?.baseResult.parsedQuery.kind === 'invalid' ? (
                    <div className="rounded-[6px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
                      {groupedExplorerSearch.baseResult.parsedQuery.error || 'صيغة البحث غير صالحة.'}
                    </div>
                  ) : explorerDisplayForms.length === 0 ? (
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
                      {explorerDisplayForms.slice(0, 60).map(item => {
                        const included = !excludedExplorerFormKeys.has(item.key);
                        return (
                          <div
                            key={item.id}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 transition-colors ${
                              included
                                ? 'bg-[#E8F1EF]/55 dark:bg-[#183130]/70 text-[#0F1419] dark:text-[#F4F0E7]'
                                : 'opacity-50 hover:bg-[#F7F4EA] dark:hover:bg-[#172322]/70'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openFormOccurrencesModal(
                                  item.key,
                                  item.kind === 'phrase'
                                    ? []
                                    : resolveExplorerBaseOccurrences(item.key, item.matchedOccurrences),
                                  'readonly',
                                  item.spanItems
                                )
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
              {explorerDisplayForms.length > 0 || explorerQueryItems.length > 0 ? (
                <>
                  {/* رأس الكلمة المدمجة */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E8E2D6] dark:border-[#23302D]">
                    <div className="flex items-baseline gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          if (!explorerSubmittedQuery.trim() && selectedFamilyGroup) {
                            const baseGrp = baseFamilyGroups.find(
                              g => g.id === selectedFamilyGroup.id
                            );
                            const keys = (baseGrp ?? selectedFamilyGroup).forms
                              .map(f => f.key)
                              .filter(k => !excludedExplorerFormKeys.has(k));
                            openFormOccurrencesModal(
                              selectedFamilyGroup.displayKey,
                              resolveOccurrencesForKeys(keys)
                            );
                            return;
                          }
                          if (explorerSubmittedQuery.trim() && explorerHasPhrases) {
                            openFormOccurrencesModal(
                              explorerSubmittedQuery.trim(),
                              mergedExplorerSummary.mergedOccurrences,
                              'readonly',
                              explorerActiveSpans
                            );
                            return;
                          }
                          if (explorerSubmittedQuery.trim() && baseGroupedExplorerSearch) {
                            const baseItems: MergedExplorerFormItem[] =
                              baseGroupedExplorerSearch.scopedEntries.map(entry => ({
                                key: entry.key,
                                count: entry.matchedCount,
                                primaryRawForm: entry.primaryOriginalForm,
                                record: entry.record,
                                matchedOccurrences: entry.matchedOccurrences,
                                matchedRawForms: entry.matchedRawForms,
                              }));
                            const baseMerged = mergeExplorerFormItems(
                              baseItems,
                              excludedExplorerFormKeys
                            );
                            openFormOccurrencesModal(
                              explorerSubmittedQuery.trim(),
                              baseMerged.mergedOccurrences
                            );
                            return;
                          }
                          openFormOccurrencesModal(
                            explorerSubmittedQuery.trim() || selectedFamilyGroup?.displayKey || '',
                            mergedExplorerSummary.mergedOccurrences
                          );
                        }}
                        title="عرض المواضع في القرآن الكريم"
                        className="text-3xl font-quran text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer transition-colors"
                      >
                        {explorerSubmittedQuery.trim() || selectedFamilyGroup?.displayKey}
                      </button>
                      <span
                        className="text-lg font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]"
                        data-testid="explorer-merged-count"
                      >
                        {explorerActiveCount.toLocaleString('en-US')} مرة
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#7B8885]">
                        (
                        {activeRepository.totalWords > 0
                          ? ((explorerActiveCount / activeRepository.totalWords) * 100).toFixed(2)
                          : '0.00'}
                        %)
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

                  {/* تفصيل عناصر الاستعلام المفصولة بـ / مع استقلال الإحصاء والإقصاء */}
                  {explorerSubmittedQuery.trim() && explorerQueryItems.length > 1 && (
                    <div
                      className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#E8E2D6] dark:border-[#23302D]"
                      data-testid="explorer-query-items-strip"
                    >
                      <span className="text-[11px] font-semibold text-[#53605E] dark:text-[#B7C1BC] ml-1">
                        عناصر الاستعلام ({explorerQueryItems.length}):
                      </span>
                      {explorerQueryItems.map(qItem => {
                        const included = !excludedExplorerItemIndices.has(qItem.termIndex);
                        const itemSpans = qItem.scopedSpans.map(sp => ({
                          spanId: sp.spanId,
                          surah: sp.surah,
                          ayah: sp.ayah,
                          rawMatchStart: sp.rawMatchStart,
                          rawMatchEnd: sp.rawMatchEnd,
                          rawAyahText: sp.rawAyahText,
                          rawText: sp.rawText,
                          wordIndices: sp.wordIndices,
                          occurrenceId: sp.occurrenceId,
                        }));
                        const itemOccs = qItem.scopedWordEntries.flatMap(e => e.matchedOccurrences);
                        return (
                          <div
                            key={`ex-qi:${qItem.termIndex}`}
                            className={`inline-flex items-center rounded-[5px] border text-xs transition-colors ${
                              included
                                ? 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7]'
                                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/50 dark:bg-[#121C1B]/50 text-[#7B8885] opacity-60'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openFormOccurrencesModal(
                                  qItem.term,
                                  itemOccs,
                                  'readonly',
                                  itemSpans
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#C5A16A]"
                            >
                              <span className="text-[10px] px-1 py-0.5 rounded-[3px] bg-[#F1ECE0] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC]">
                                {qItem.kind === 'phrase' ? 'عبارة' : 'كلمة'}
                              </span>
                              <span className={`font-quran text-sm ${included ? '' : 'line-through'}`}>
                                {qItem.term}
                              </span>
                              <span className="font-mono tabular-nums text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                                {qItem.matchesCount.toLocaleString('en-US')}
                              </span>
                              <span className="text-[10px] font-mono tabular-nums text-[#7B8885]">
                                ({qItem.uniqueAyahsCount} آية)
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                toggleExcludedItemIndex(setExcludedExplorerItemIndices, qItem.termIndex)
                              }
                              aria-pressed={!included}
                              aria-label={included ? `إقصاء عنصر ${qItem.term}` : `استعادة عنصر ${qItem.term}`}
                              className="pl-1.5 pr-1 py-1 border-r border-[#DED8C9]/70 dark:border-[#33433F]/70 cursor-pointer text-[#7B8885] hover:text-rose-700"
                            >
                              {included ? <X className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* تصفية الصيغ المجمعة */}
                  <div className="space-y-2.5" data-testid="explorer-quick-filter">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                        الصيغ المطابقة ({explorerActiveFormsCount.toLocaleString('en-US')} من{' '}
                        {explorerTotalFormsCount.toLocaleString('en-US')})
                      </span>

                      <div className="flex items-center gap-3 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            setExcludedExplorerFormKeys(new Set());
                            setExcludedExplorerItemIndices(new Set());
                            setOccurrencesPage(1);
                          }}
                          disabled={
                            excludedExplorerFormKeys.size === 0 &&
                            excludedExplorerItemIndices.size === 0
                          }
                          className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          تحديد الكل
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExcludedExplorerFormKeys(
                              new Set(explorerDisplayForms.map(i => i.key))
                            );
                            setOccurrencesPage(1);
                          }}
                          disabled={explorerActiveFormsCount === 0}
                          className="font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        >
                          إلغاء الكل
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(showAllExplorerFilterChips
                        ? explorerDisplayForms
                        : explorerDisplayForms.slice(0, 36)
                      ).map(item => {
                        const included = !excludedExplorerFormKeys.has(item.key);
                        return (
                          <div
                            key={item.id}
                            className={`inline-flex items-center rounded-[4px] border text-xs transition-colors ${
                              included
                                ? 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#E8F1EF]/65 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/60 text-[#7B8885] opacity-60'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openFormOccurrencesModal(
                                  item.key,
                                  item.kind === 'phrase'
                                    ? []
                                    : resolveExplorerBaseOccurrences(item.key, item.matchedOccurrences),
                                  'readonly',
                                  item.spanItems
                                )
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
                      {explorerDisplayForms.length > 36 && (
                        <button
                          type="button"
                          onClick={() => setShowAllExplorerFilterChips(v => !v)}
                          className="px-2.5 py-1 rounded-[4px] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                        >
                          {showAllExplorerFilterChips
                            ? 'عرض أقل'
                            : `+ ${(explorerDisplayForms.length - 36).toLocaleString('en-US')} صيغة`}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* الصيغ القرآنية الأصلية */}
                  <div className="space-y-2.5 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                    <h3 className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                      الصيغ القرآنية الأصلية ({explorerMergedRawForms.length.toLocaleString('en-US')})
                    </h3>

                    {explorerActiveFormsCount === 0 ? (
                      <div className="py-4 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                        {explorerSubmittedQuery.trim() && explorerTotalFormsCount === 0
                          ? `لا توجد صيغ مطابقة لاستعلام «${explorerSubmittedQuery.trim()}» في ${riwayah === 'hafs' ? 'حفص' : 'ورش'}.`
                          : 'اختر صيغةً على الأقل لعرض الصيغ والمواضع.'}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                        {(showAllExplorerRawForms
                          ? explorerMergedRawForms
                          : explorerMergedRawForms.slice(0, 30)
                        ).map(rf => (
                          <button
                            key={rf.rawText}
                            type="button"
                            onClick={() => {
                              const matchingOccs = mergedExplorerSummary.mergedOccurrences.filter(
                                occ => occ.rawText === rf.rawText
                              );
                              const matchingSpans = explorerActiveSpans.filter(
                                sp => sp.rawText === rf.rawText
                              );
                              openFormOccurrencesModal(
                                rf.rawText,
                                matchingOccs,
                                'readonly',
                                matchingSpans.length > 0 ? matchingSpans : undefined
                              );
                            }}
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
                        {explorerMergedRawForms.length > 30 && (
                          <button
                            type="button"
                            onClick={() => setShowAllExplorerRawForms(v => !v)}
                            className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                          >
                            {showAllExplorerRawForms
                              ? 'عرض أقل'
                              : `+ ${(explorerMergedRawForms.length - 30).toLocaleString('en-US')} صيغة أخرى`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* جدول المواضع في المصحف */}
                  {explorerActiveFormsCount > 0 && (
                    <div className="space-y-3 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          المواضع في المصحف ({explorerUnifiedRows.length.toLocaleString('en-US')})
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
                            {pagedOccurrences.map(row => {
                              const sName = surahNamesMap.get(row.surah);
                              return (
                                <tr
                                  key={row.rowKey}
                                  className="hover:bg-[#F7F4EA]/70 dark:hover:bg-[#172322]/60 transition-colors"
                                >
                                  <td className="py-2.5 px-3 text-[#0F1419] dark:text-[#F4F0E7]">
                                    {sName ? `${sName} (${row.surah})` : `سورة ${row.surah}`}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                                    {row.ayah}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                                    {row.wordOrderLabel}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openFormOccurrencesModal(
                                          row.rawText,
                                          row.legacyOcc ? [row.legacyOcc] : [],
                                          'readonly',
                                          row.legacyOcc ? undefined : [row.spanItem]
                                        )
                                      }
                                      title="عرض الآية كاملة في نافذة منبثقة"
                                      className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer transition-colors"
                                    >
                                      {row.rawText}
                                    </button>
                                  </td>
                                  {onOpenInReader && (
                                    <td className="py-2.5 px-3">
                                      <button
                                        type="button"
                                        onClick={() => onOpenInReader(row.surah, row.ayah)}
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
            {/* شريط البحث وأزرار المعايير الترددية */}
            <div className="space-y-3">
              <div className="flex flex-col xl:flex-row xl:items-center gap-3">
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    const trimmed = comprehensiveQueryInput.trim();
                    if (
                      parseRelationNumericInput(trimmed) !== null &&
                      (relationCriterion === 'cooccurrence' || relationCriterion === 'compare')
                    ) {
                      setRelationCriterion('equal');
                    }
                    const nextSubmitted = trimmed ? comprehensiveQueryInput : '';
                    setComprehensiveSubmittedQuery(nextSubmitted);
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
                      placeholder="ابحث عن كلمة مرجعية أو أدخل رقماً (مثل: آدم، 25، 114)..."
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

                {/* شريط المعايير الموسع */}
                <div
                  className="inline-flex flex-wrap items-center p-0.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]"
                  role="group"
                  aria-label="نوع العلاقة العددية"
                  data-testid="relations-criterion-bar"
                >
                  {(
                    [
                      { id: 'equal', label: 'التساوي (=)' },
                      { id: 'half', label: 'النصف (½)' },
                      { id: 'double', label: 'الضعف (×2)' },
                      { id: 'ratio', label: 'مضاعف / جزء' },
                      { id: 'complement', label: 'تكامل (+)' },
                      { id: 'near', label: 'تقارب (±)' },
                      { id: 'cooccurrence', label: 'اقتران الآيات' },
                      { id: 'compare', label: 'مقارنة كلمتين' },
                    ] as const
                  ).map(item => {
                    const active = relationCriterion === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setRelationCriterion(item.id);
                          if (item.id === 'near' && relationTolerance === 0) {
                            setRelationTolerance(2);
                          }
                        }}
                        aria-pressed={active}
                        className={`px-3 py-1.5 rounded-[4px] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                            : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* منتقي المعامل السياقي الهادئ */}
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF]/70 dark:bg-[#121C1B]/60 px-3.5 py-2.5 text-xs"
                data-testid="relations-parameter-strip"
              >
                {relationCriterion === 'ratio' && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                      المعامل:
                    </span>
                    <div className="inline-flex items-center p-0.5 rounded-[5px] bg-[#F1ECE0] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F]">
                      <button
                        type="button"
                        onClick={() => setRatioDirection('multiply')}
                        className={`px-2.5 py-1 rounded-[4px] font-bold cursor-pointer whitespace-nowrap ${
                          ratioDirection === 'multiply'
                            ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                            : 'text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        مضاعف (×)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRatioDirection('divide')}
                        className={`px-2.5 py-1 rounded-[4px] font-bold cursor-pointer whitespace-nowrap ${
                          ratioDirection === 'divide'
                            ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                            : 'text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                      >
                        جزء (÷)
                      </button>
                    </div>
                    <div className="inline-flex items-center gap-1">
                      {[3, 4, 5, 7, 10].map(f => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setRatioFactor(f)}
                          className={`px-2 py-1 rounded-[4px] font-mono tabular-nums border cursor-pointer transition-colors ${
                            ratioFactor === f
                              ? 'border-[#1A5C5C] bg-[#E8F1EF] text-[#1A5C5C] dark:border-[#C5A16A] dark:bg-[#183130] dark:text-[#C5A16A] font-bold'
                              : 'border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                          }`}
                        >
                          {ratioDirection === 'multiply' ? `×${f}` : `÷${f}`}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={2}
                      max={500}
                      aria-label="معامل رقمي مخصص"
                      value={ratioFactor}
                      onChange={e =>
                        setRatioFactor(Math.max(2, Math.trunc(Number(e.target.value) || 2)))
                      }
                      className="w-16 px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] font-mono tabular-nums text-center text-[#0F1419] dark:text-[#F4F0E7]"
                    />
                  </div>
                )}

                {relationCriterion === 'complement' && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                      العدد المكمّل المستهدف:
                    </span>
                    <div className="inline-flex items-center gap-1">
                      {[114, 365, 100].map(target => (
                        <button
                          key={target}
                          type="button"
                          onClick={() => setComplementTarget(target)}
                          className={`px-2.5 py-1 rounded-[4px] font-mono tabular-nums border cursor-pointer transition-colors ${
                            complementTarget === target
                              ? 'border-[#1A5C5C] bg-[#E8F1EF] text-[#1A5C5C] dark:border-[#C5A16A] dark:bg-[#183130] dark:text-[#C5A16A] font-bold'
                              : 'border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                          }`}
                        >
                          {target}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      aria-label="العدد المرجعي للتكامل"
                      value={complementTarget}
                      onChange={e =>
                        setComplementTarget(
                          Math.max(1, Math.trunc(Number(e.target.value) || 114))
                        )
                      }
                      className="w-20 px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] font-mono tabular-nums text-center text-[#0F1419] dark:text-[#F4F0E7]"
                    />
                  </div>
                )}

                {relationCriterion === 'cooccurrence' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                    <div className="inline-flex items-center gap-2">
                      <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                        الترتيب:
                      </span>
                      <div className="inline-flex items-center p-0.5 rounded-[5px] bg-[#F1ECE0] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F]">
                        <button
                          type="button"
                          onClick={() => setCooccurrenceSortBy('shared_count')}
                          className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer whitespace-nowrap ${
                            cooccurrenceSortBy === 'shared_count'
                              ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                              : 'text-[#53605E] dark:text-[#B7C1BC]'
                          }`}
                        >
                          الأكثر آيات مشتركة
                        </button>
                        <button
                          type="button"
                          onClick={() => setCooccurrenceSortBy('jaccard')}
                          className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer whitespace-nowrap ${
                            cooccurrenceSortBy === 'jaccard'
                              ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                              : 'text-[#53605E] dark:text-[#B7C1BC]'
                          }`}
                        >
                          أعلى نسبة تلازم
                        </button>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 cursor-pointer text-[#0F1419] dark:text-[#F4F0E7] font-semibold">
                      <input
                        type="checkbox"
                        checked={cooccurrenceExcludeParticles}
                        onChange={e => setCooccurrenceExcludeParticles(e.target.checked)}
                        className="accent-[#1A5C5C] dark:accent-[#C5A16A] rounded cursor-pointer"
                      />
                      <span>استثناء الأدوات الشائعة</span>
                    </label>
                  </div>
                )}

                {relationCriterion === 'compare' && (
                  <form
                    onSubmit={e => {
                      e.preventDefault();
                      setCompareSubmittedQuery(
                        compareQueryInput.trim() ? compareQueryInput : ''
                      );
                    }}
                    className="flex flex-wrap items-center gap-2 w-full"
                  >
                    <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC] whitespace-nowrap">
                      الكلمة الثانية:
                    </span>
                    <div className="relative flex-1 min-w-[200px]">
                      <input
                        id="wf-relation-compare-search"
                        type="text"
                        value={compareQueryInput}
                        onChange={e => setCompareQueryInput(e.target.value)}
                        placeholder="أدخل الكلمة الثانية لحساب النسبة (مثل: عيسى، آخرة، نور)..."
                        className="w-full pr-3 pl-8 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
                      />
                      {compareQueryInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setCompareQueryInput('');
                            setCompareSubmittedQuery('');
                          }}
                          aria-label="مسح الكلمة الثانية"
                          className="p-1 text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={!compareQueryInput.trim()}
                      className="px-3 py-1.5 rounded-[5px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
                    >
                      مقارنة
                    </button>
                    <div className="flex items-center gap-1">
                      {(['عيسى', 'آخرة', 'نور'] as const).map(sample => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => {
                            setCompareQueryInput(sample);
                            setCompareSubmittedQuery(sample);
                          }}
                          className="px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] font-quran text-xs hover:border-[#1A5C5C] cursor-pointer"
                        >
                          {sample}
                        </button>
                      ))}
                    </div>
                  </form>
                )}

                {relationCriterion !== 'cooccurrence' && relationCriterion !== 'compare' && (
                  <div className="flex flex-wrap items-center gap-2 mr-auto">
                    <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                      هامش التقارب:
                    </span>
                    <div className="inline-flex items-center gap-1">
                      {(relationCriterion === 'near' ? [1, 2, 5] : [0, 1, 2, 5]).map(tol => {
                        const active = effectiveNumericTolerance === tol;
                        return (
                          <button
                            key={tol}
                            type="button"
                            onClick={() => setRelationTolerance(tol)}
                            aria-pressed={active}
                            className={`px-2.5 py-1 rounded-[4px] border font-mono tabular-nums cursor-pointer transition-colors whitespace-nowrap ${
                              active
                                ? 'border-[#1A5C5C] bg-[#E8F1EF] text-[#1A5C5C] dark:border-[#C5A16A] dark:bg-[#183130] dark:text-[#C5A16A] font-bold'
                                : 'border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC]'
                            }`}
                          >
                            {tol === 0 ? 'دقيق (±0)' : `±${tol}`}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="number"
                      min={relationCriterion === 'near' ? 1 : 0}
                      max={500}
                      aria-label="هامش تقارب مخصص"
                      value={effectiveNumericTolerance}
                      onChange={e => {
                        const minTol = relationCriterion === 'near' ? 1 : 0;
                        setRelationTolerance(
                          Math.max(minTol, Math.trunc(Number(e.target.value) || minTol))
                        );
                      }}
                      className="w-14 px-1.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] font-mono tabular-nums text-center text-[#0F1419] dark:text-[#F4F0E7]"
                    />
                  </div>
                )}
              </div>
            </div>

            {!comprehensiveSubmittedQuery.trim() ? (
              <div className="py-10 px-4 text-center space-y-3 border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/50">
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  أدخل كلمة مرجعية أو رقماً ترددياً لإيجاد الكلمات المطابقة لذلك التكرار أو لاستكشاف العلاقات العددية (التساوي، النصف، الضعف، المضاعفات والأجزاء، التكامل، التقارب) واقتران الآيات.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="text-[#7B8885] dark:text-[#7D8C87]">أمثلة:</span>
                  {(['آدم', 'عيسى', 'دنيا', '25', '114'] as const).map(sample => {
                    const isNumSample = parseRelationNumericInput(sample) !== null;
                    return (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          if (
                            isNumSample &&
                            (relationCriterion === 'cooccurrence' ||
                              relationCriterion === 'compare')
                          ) {
                            setRelationCriterion('equal');
                          }
                          setComprehensiveQueryInput(sample);
                          setComprehensiveSubmittedQuery(sample);
                        }}
                        className={`px-3 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] hover:border-[#1A5C5C] text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer ${
                          isNumSample ? 'font-mono tabular-nums text-xs font-bold' : 'font-quran text-sm'
                        }`}
                      >
                        {sample}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : isNumericRelationMode ? (
              <div className="pt-4 border-t border-[#E8E2D6] dark:border-[#23302D] space-y-4">
                {submittedRelationNumber === 0 ? (
                  <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                    أدخل رقماً صحيحاً أكبر من 0 (مثل 7 أو 25 أو 114) لعرض الكلمات التي تكررت بهذا العدد.
                  </div>
                ) : relationCriterion === 'cooccurrence' || relationCriterion === 'compare' ? (
                  <div className="py-6 px-4 text-center space-y-3 text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                    <p>
                      معيار «{relationCriterion === 'cooccurrence' ? 'اقتران الآيات' : 'مقارنة كلمتين'}» يتطلب كلمةً مرجعيةً في المصحف. للبحث بالرقم المباشر ({submittedRelationNumber?.toLocaleString('en-US')})، استخدم أحد المعايير العددية.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRelationCriterion('equal')}
                      className="px-3.5 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white font-bold cursor-pointer"
                    >
                      عرض الكلمات ذات التكرار {submittedRelationNumber?.toLocaleString('en-US')}
                    </button>
                  </div>
                ) : (
                  renderNumericRelationsResults()
                )}
              </div>
            ) : relationSearchResult.parsedQuery.kind === 'invalid' ? (
              <div className="rounded-[6px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
                {relationSearchResult.parsedQuery.error || 'صيغة البحث غير صالحة.'}
              </div>
            ) : relationDisplayEntries.length === 0 && relationQueryItems.length === 0 ? (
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
                {/* عناصر الاستعلام المستقلة عند استخدام الفاصل / */}
                {relationQueryItems.length > 1 && (
                  <div
                    className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#E8E2D6] dark:border-[#23302D]"
                    data-testid="relations-query-items-strip"
                  >
                    <span className="text-[11px] font-semibold text-[#53605E] dark:text-[#B7C1BC] ml-1">
                      عناصر الاستعلام ({relationQueryItems.length}):
                    </span>
                    {relationQueryItems.map(qItem => {
                      const included = !excludedRelationItemIndices.has(qItem.termIndex);
                      const itemSpans: SearchSpanItem[] = qItem.scopedSpans.map(sp => ({
                        spanId: sp.spanId,
                        surah: sp.surah,
                        ayah: sp.ayah,
                        rawMatchStart: sp.rawMatchStart,
                        rawMatchEnd: sp.rawMatchEnd,
                        rawAyahText: sp.rawAyahText,
                        rawText: sp.rawText,
                        wordIndices: sp.wordIndices,
                        occurrenceId: sp.occurrenceId,
                      }));
                      const itemOccs = qItem.scopedWordEntries.flatMap(e => e.matchedOccurrences);
                      return (
                        <div
                          key={`rel-qi:${qItem.termIndex}`}
                          className={`inline-flex items-center rounded-[5px] border text-xs transition-colors ${
                            included
                              ? 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7]'
                              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/50 dark:bg-[#121C1B]/50 text-[#7B8885] opacity-60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openFormOccurrencesModal(
                                qItem.term,
                                itemOccs,
                                'relations-target',
                                itemSpans
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#C5A16A]"
                          >
                            <span className="text-[10px] px-1 py-0.5 rounded-[3px] bg-[#F1ECE0] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC]">
                              {qItem.kind === 'phrase' ? 'عبارة' : 'كلمة'}
                            </span>
                            <span className={`font-quran text-sm ${included ? '' : 'line-through'}`}>
                              {qItem.term}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                              {qItem.matchesCount.toLocaleString('en-US')}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums text-[#7B8885]">
                              ({qItem.uniqueAyahsCount} آية)
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              toggleExcludedItemIndex(setExcludedRelationItemIndices, qItem.termIndex)
                            }
                            aria-pressed={!included}
                            aria-label={included ? `إقصاء عنصر ${qItem.term}` : `استعادة عنصر ${qItem.term}`}
                            className="pl-1.5 pr-1 py-1 border-r border-[#DED8C9]/70 dark:border-[#33433F]/70 cursor-pointer text-[#7B8885] hover:text-rose-700"
                          >
                            {included ? <X className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* تصفية الصيغ المرجعية */}
                <div className="space-y-2" data-testid="relations-quick-filter">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                      الصيغ المرجعية ({(activeRelationEntries.length + activeRelationPhraseEntries.length).toLocaleString('en-US')} من{' '}
                      {relationDisplayEntries.length.toLocaleString('en-US')})
                    </span>

                    <div className="flex items-center gap-3 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setExcludedRelationFormKeys(new Set());
                          setExcludedRelationOccurrenceIds(new Set());
                          setExcludedRelationSpanIds(new Set());
                          setExcludedRelationItemIndices(new Set());
                        }}
                        disabled={
                          excludedRelationFormKeys.size === 0 &&
                          excludedRelationOccurrenceIds.size === 0 &&
                          excludedRelationSpanIds.size === 0 &&
                          excludedRelationItemIndices.size === 0
                        }
                        className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        تحديد الكل
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExcludedRelationFormKeys(
                            new Set(relationDisplayEntries.map(e => e.key))
                          )
                        }
                        disabled={activeRelationEntries.length + activeRelationPhraseEntries.length === 0}
                        className="font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        إلغاء الكل
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(showAllRelationFilterChips
                      ? relationDisplayEntries
                      : relationDisplayEntries.slice(0, 36)
                    ).map(entry => {
                      const included = !excludedRelationFormKeys.has(entry.key);
                      const activeCountForEntry = entry.spanItems.reduce((cnt, sp) => {
                        const isEx =
                          excludedRelationSpanIds.has(sp.spanId) ||
                          (sp.occurrenceId !== undefined &&
                            excludedRelationOccurrenceIds.has(sp.occurrenceId));
                        return isEx ? cnt : cnt + 1;
                      }, 0);
                      const hasExcludedOccs = activeCountForEntry < entry.matchedCount;
                      return (
                        <div
                          key={entry.id}
                          className={`inline-flex items-center rounded-[4px] border text-xs transition-colors ${
                            included
                              ? 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#E8F1EF]/65 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/60 text-[#7B8885] opacity-60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openFormOccurrencesModal(
                                entry.key,
                                entry.matchedOccurrences,
                                'relations-target',
                                entry.spanItems
                              )
                            }
                            title="عرض المواضع في القرآن الكريم"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] transition-colors ${
                              included ? '' : 'line-through'
                            }`}
                          >
                            <span className="font-quran text-sm">{entry.key}</span>
                            <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                              (
                              {hasExcludedOccs
                                ? `${activeCountForEntry.toLocaleString('en-US')}/${entry.matchedCount.toLocaleString('en-US')}`
                                : entry.matchedCount.toLocaleString('en-US')}
                              )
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
                    {relationDisplayEntries.length > 36 && (
                      <button
                        type="button"
                        onClick={() => setShowAllRelationFilterChips(v => !v)}
                        className="px-2.5 py-1 rounded-[4px] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                      >
                        {showAllRelationFilterChips
                          ? 'عرض أقل'
                          : `+ ${(relationDisplayEntries.length - 36).toLocaleString('en-US')} صيغة`}
                      </button>
                    )}
                  </div>
                </div>

                {/* عرض النتائج بحسب المعيار المختار */}
                {relationCriterion === 'compare' ? (
                  <div className="space-y-4" data-testid="relations-compare-panel">
                    {!compareSubmittedQuery.trim() ? (
                      <div className="py-8 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                        أدخل الكلمة الثانية في الشريط أعلاه لحساب النسبة المختزلة والآيات المشتركة مع «{comprehensiveSubmittedQuery}».
                      </div>
                    ) : groupedCompareSearch?.baseResult.parsedQuery.kind === 'invalid' ? (
                      <div className="rounded-[6px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
                        {groupedCompareSearch.baseResult.parsedQuery.error ||
                          'صيغة الكلمة الثانية غير صالحة.'}
                      </div>
                    ) : compareDisplayEntries.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                        لم يُعثر على صيغ مطابقة للكلمة «{compareSubmittedQuery}» في{' '}
                        {riwayah === 'hafs' ? 'حفص' : 'ورش'}.
                      </div>
                    ) : (
                      <>
                        {/* صيغ الكلمة الثانية مع إقصاء X وفتح المواضع */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                              صيغ الكلمة الثانية «{compareSubmittedQuery}» (
                              {(activeCompareEntries.length + activeComparePhraseEntries.length).toLocaleString('en-US')} من{' '}
                              {compareDisplayEntries.length.toLocaleString('en-US')})
                            </span>
                            <div className="flex items-center gap-3 text-[11px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setExcludedCompareFormKeys(new Set());
                                  setExcludedCompareOccurrenceIds(new Set());
                                  setExcludedCompareSpanIds(new Set());
                                }}
                                disabled={
                                  excludedCompareFormKeys.size === 0 &&
                                  excludedCompareOccurrenceIds.size === 0 &&
                                  excludedCompareSpanIds.size === 0
                                }
                                className="font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                تحديد الكل
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setExcludedCompareFormKeys(
                                    new Set(compareDisplayEntries.map(e => e.key))
                                  )
                                }
                                disabled={activeCompareEntries.length + activeComparePhraseEntries.length === 0}
                                className="font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:underline disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                              >
                                إلغاء الكل
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {(showAllCompareFilterChips
                              ? compareDisplayEntries
                              : compareDisplayEntries.slice(0, 36)
                            ).map(entry => {
                              const included = !excludedCompareFormKeys.has(entry.key);
                              const activeCountForEntry = entry.spanItems.reduce((cnt, sp) => {
                                const isEx =
                                  excludedCompareSpanIds.has(sp.spanId) ||
                                  (sp.occurrenceId !== undefined &&
                                    excludedCompareOccurrenceIds.has(sp.occurrenceId));
                                return isEx ? cnt : cnt + 1;
                              }, 0);
                              const hasExcludedOccs = activeCountForEntry < entry.matchedCount;
                              return (
                                <div
                                  key={entry.id}
                                  className={`inline-flex items-center rounded-[4px] border text-xs transition-colors ${
                                    included
                                      ? 'border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#E8F1EF]/65 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                                      : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/60 text-[#7B8885] opacity-60'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openFormOccurrencesModal(
                                        entry.key,
                                        entry.matchedOccurrences,
                                        'relations-compare',
                                        entry.spanItems
                                      )
                                    }
                                    title="عرض المواضع في القرآن الكريم"
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 cursor-pointer hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] transition-colors ${
                                      included ? '' : 'line-through'
                                    }`}
                                  >
                                    <span className="font-quran text-sm">{entry.key}</span>
                                    <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                                      (
                                      {hasExcludedOccs
                                        ? `${activeCountForEntry.toLocaleString('en-US')}/${entry.matchedCount.toLocaleString('en-US')}`
                                        : entry.matchedCount.toLocaleString('en-US')}
                                      )
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleCompareFormFilter(entry.key)}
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
                            {compareDisplayEntries.length > 36 && (
                              <button
                                type="button"
                                onClick={() => setShowAllCompareFilterChips(v => !v)}
                                className="px-2.5 py-1 rounded-[4px] text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                              >
                                {showAllCompareFilterChips
                                  ? 'عرض أقل'
                                  : `+ ${(compareDisplayEntries.length - 36).toLocaleString('en-US')} صيغة`}
                              </button>
                            )}
                          </div>
                        </div>

                        {twoWordComparisonResult && (
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] p-4 space-y-1">
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                                الكلمة الأولى «{comprehensiveSubmittedQuery}»
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  openFormOccurrencesModal(
                                    comprehensiveSubmittedQuery,
                                    allActiveFormRelationOccurrences,
                                    'relations-target',
                                    allActiveFormRelationSpans
                                  )
                                }
                                title="عرض المواضع في القرآن الكريم"
                                className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                              >
                                {twoWordComparisonResult.countA.toLocaleString('en-US')}
                              </button>
                              <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                                {twoWordComparisonResult.ayahsCountA.toLocaleString('en-US')} آية
                              </div>
                            </div>

                            <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] p-4 space-y-1">
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                                الكلمة الثانية «{compareSubmittedQuery}»
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  openFormOccurrencesModal(
                                    compareSubmittedQuery,
                                    allActiveFormCompareOccurrences,
                                    'relations-compare',
                                    allActiveFormCompareSpans
                                  )
                                }
                                title="عرض المواضع في القرآن الكريم"
                                className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                              >
                                {twoWordComparisonResult.countB.toLocaleString('en-US')}
                              </button>
                              <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                                {twoWordComparisonResult.ayahsCountB.toLocaleString('en-US')} آية
                              </div>
                            </div>

                            <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] p-4 space-y-1">
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                                النسبة المختزلة والفارق
                              </div>
                              <div className="text-2xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                                {twoWordComparisonResult.ratioA} : {twoWordComparisonResult.ratioB}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                                الفارق: {twoWordComparisonResult.difference.toLocaleString('en-US')}
                                {twoWordComparisonResult.decimalRatioAtoB !== null &&
                                  ` · (${twoWordComparisonResult.decimalRatioAtoB}×)`}
                              </div>
                            </div>

                            <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] p-4 space-y-1">
                              <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                                الآيات المشتركة بينهما
                              </div>
                              {twoWordComparisonResult.sharedAyahsCount > 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openFormOccurrencesModal(
                                      `${comprehensiveSubmittedQuery} + ${compareSubmittedQuery}`,
                                      twoWordComparisonResult.sharedOccurrences,
                                      'readonly',
                                      twoWordComparisonResult.sharedSpans
                                    )
                                  }
                                  title="عرض الآيات المشتركة مع تظليل الكلمتين"
                                  className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                                >
                                  {twoWordComparisonResult.sharedAyahsCount.toLocaleString('en-US')} آية
                                </button>
                              ) : (
                                <div className="text-2xl font-bold font-mono tabular-nums text-[#7B8885]">
                                  0
                                </div>
                              )}
                              <div className="text-[11px] text-[#7B8885]">
                                {twoWordComparisonResult.sharedAyahsCount > 0
                                  ? 'اضغط لعرض الآيات مظللةً'
                                  : 'لم تجتمعا في آية واحدة'}
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ) : relationCriterion === 'cooccurrence' ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F1ECE0]/70 dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#23302D] rounded-[6px] px-4 py-3">
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        <button
                          type="button"
                          onClick={() =>
                            openFormOccurrencesModal(
                              comprehensiveSubmittedQuery,
                              allActiveFormRelationOccurrences,
                              'relations-target',
                              allActiveFormRelationSpans
                            )
                          }
                          title="عرض المواضع في القرآن الكريم"
                          className="font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer"
                        >
                          «{comprehensiveSubmittedQuery}»
                        </button>
                        <span className="text-[#B8935F]" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                          {(cooccurrenceResult?.targetAyahsCount ?? 0).toLocaleString('en-US')} آية مرجعية
                        </span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                        الكلمات المقترنة:{' '}
                        <strong>
                          {(cooccurrenceResult?.matches.length ?? 0).toLocaleString('en-US')}
                        </strong>
                      </div>
                    </div>

                    {activeRelationEntries.length === 0 && activeRelationPhraseEntries.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                        فعّل صيغةً على الأقل لعرض الاقتران في الآيات.
                      </div>
                    ) : !cooccurrenceResult || cooccurrenceResult.matches.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[#53605E] dark:text-[#B7C1BC] border border-dashed border-[#DED8C9] dark:border-[#33433F] rounded-[6px]">
                        لا توجد كلمات مقترنة ضمن الإعدادات الحالية.
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                        <table
                          className="w-full text-right border-collapse text-xs"
                          data-testid="relations-cooccurrence-table"
                        >
                          <thead className="bg-[#F1ECE0]/80 dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                            <tr>
                              <th className="py-2.5 px-3 font-semibold">الكلمة المقترنة</th>
                              <th className="py-2.5 px-3 font-semibold">الآيات المشتركة</th>
                              <th className="py-2.5 px-3 font-semibold">
                                <button
                                  type="button"
                                  onClick={() => setCooccurrenceInfoOpen(true)}
                                  data-testid="cooccurrence-ratio-info-trigger"
                                  title="ما معنى أن نسبة التلازم هناك نسبتين؟"
                                  className="inline-flex items-center gap-1.5 font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] underline decoration-dotted underline-offset-4 cursor-pointer transition-colors"
                                >
                                  <span>نسبة التلازم</span>
                                  <Info className="w-3.5 h-3.5 shrink-0" />
                                </button>
                              </th>
                              <th className="py-2.5 px-3 font-semibold">التكرار الكلي</th>
                              <th className="py-2.5 px-3 font-semibold">الصيغ المجمعة</th>
                              <th className="py-2.5 px-3 font-semibold">استعراض</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                            {cooccurrenceResult.matches.slice(0, 80).map(item => {
                              const openCooccurrenceModal = () => {
                                const sharedSet = new Set(item.sharedAyahKeys);
                                const candidateOccs = resolveOccurrencesForKeys(
                                  item.group.forms.map(f => f.key)
                                ).filter(occ => sharedSet.has(occ.surah * 1000 + occ.ayah));
                                const targetInShared = activeRelationSpans.filter(sp =>
                                  sharedSet.has(sp.surah * 1000 + sp.ayah)
                                );
                                const candidateSpans: SearchSpanItem[] = candidateOccs.map(occ => ({
                                  spanId: `cooc:${occ.id}`,
                                  surah: occ.surah,
                                  ayah: occ.ayah,
                                  rawMatchStart: -1,
                                  rawMatchEnd: -1,
                                  rawText: occ.rawText,
                                  wordIndices: [occ.wordIndex],
                                  occurrenceId: occ.id,
                                }));
                                openFormOccurrencesModal(
                                  `${comprehensiveSubmittedQuery} + ${item.group.displayKey}`,
                                  [...activeRelationOccurrences.filter(o => sharedSet.has(o.surah * 1000 + o.ayah)), ...candidateOccs],
                                  'readonly',
                                  [...targetInShared, ...candidateSpans]
                                );
                              };

                              return (
                                <tr
                                  key={item.group.id}
                                  className="hover:bg-[#F7F4EA]/70 dark:hover:bg-[#172322]/60 transition-colors"
                                >
                                  <td className="py-2.5 px-3 align-top">
                                    <button
                                      type="button"
                                      onClick={openCooccurrenceModal}
                                      title="عرض الآيات المشتركة مع تظليل الكلمتين"
                                      className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer text-right transition-colors"
                                    >
                                      {item.group.displayKey}
                                    </button>
                                  </td>
                                  <td className="py-2.5 px-3 align-top whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={openCooccurrenceModal}
                                      title="فتح الآيات المشتركة في نافذة منبثقة"
                                      className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                                    >
                                      {item.sharedAyahsCount.toLocaleString('en-US')} آية
                                    </button>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] align-top whitespace-nowrap">
                                    {item.targetOverlapPercent}% ({item.jaccardPercent}% تلازم)
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] align-top whitespace-nowrap">
                                    {item.group.totalCount.toLocaleString('en-US')}
                                  </td>
                                  <td className="py-2.5 px-3 align-top">
                                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[#0F1419] dark:text-[#F4F0E7]">
                                      {item.group.forms.slice(0, 8).map((form, idx) => (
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
                                          {idx < Math.min(item.group.forms.length, 8) - 1 && (
                                            <span className="text-[#B8935F]">·</span>
                                          )}
                                        </span>
                                      ))}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 align-top">
                                    <button
                                      type="button"
                                      onClick={() => inspectFamily(item.group.id, 'explorer')}
                                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
                                    >
                                      <span>عرض المواضع</span>
                                      <ArrowLeft className="w-3 h-3" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  renderNumericRelationsResults()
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
        spanItems={modalOccurrencesState?.spanItems}
        riwayah={riwayah}
        surahNamesMap={surahNamesMap}
        baseRepository={baseRepository}
        sessionExclusions={sessionExclusions}
        onToggleExcludeKey={key =>
          setSessionExclusions(prev => toggleExcludedKeyInSession(prev, key))
        }
        onToggleExcludeRawForm={rawText =>
          setSessionExclusions(prev => toggleExcludedRawFormInSession(prev, rawText))
        }
        onRestoreAllInScope={(keys, rawTexts, occIds) =>
          setSessionExclusions(prev =>
            restoreScopeInSessionExclusions(prev, keys, rawTexts, occIds)
          )
        }
        excludedOccurrenceIds={
          modalOccurrencesState?.scope === 'relations-target'
            ? excludedRelationOccurrenceIds
            : modalOccurrencesState?.scope === 'relations-compare'
              ? excludedCompareOccurrenceIds
              : sessionExclusions.excludedOccurrenceIds
        }
        onToggleExcludeOccurrences={
          modalOccurrencesState?.scope === 'relations-target'
            ? ids => toggleExcludedOccurrenceSet(setExcludedRelationOccurrenceIds, ids)
            : modalOccurrencesState?.scope === 'relations-compare'
              ? ids => toggleExcludedOccurrenceSet(setExcludedCompareOccurrenceIds, ids)
              : ids =>
                  setSessionExclusions(prev => toggleExcludedOccurrencesInSession(prev, ids))
        }
        onClearExcludedOccurrences={
          modalOccurrencesState?.scope === 'relations-target'
            ? ids => clearExcludedOccurrenceSet(setExcludedRelationOccurrenceIds, ids)
            : modalOccurrencesState?.scope === 'relations-compare'
              ? ids => clearExcludedOccurrenceSet(setExcludedCompareOccurrenceIds, ids)
              : ids =>
                  setSessionExclusions(prev =>
                    restoreScopeInSessionExclusions(prev, [], [], ids)
                  )
        }
        excludedSpanIds={
          modalOccurrencesState?.scope === 'relations-target'
            ? excludedRelationSpanIds
            : modalOccurrencesState?.scope === 'relations-compare'
              ? excludedCompareSpanIds
              : undefined
        }
        onToggleExcludeSpanIds={
          modalOccurrencesState?.scope === 'relations-target'
            ? ids => toggleExcludedSpanSet(setExcludedRelationSpanIds, ids)
            : modalOccurrencesState?.scope === 'relations-compare'
              ? ids => toggleExcludedSpanSet(setExcludedCompareSpanIds, ids)
              : undefined
        }
        onClearExcludedSpanIds={
          modalOccurrencesState?.scope === 'relations-target'
            ? ids => clearExcludedSpanSet(setExcludedRelationSpanIds, ids)
            : modalOccurrencesState?.scope === 'relations-compare'
              ? ids => clearExcludedSpanSet(setExcludedCompareSpanIds, ids)
              : undefined
        }
      />

      <CooccurrenceRatioInfoModal
        isOpen={cooccurrenceInfoOpen}
        onClose={() => setCooccurrenceInfoOpen(false)}
      />
    </div>
  );
};
