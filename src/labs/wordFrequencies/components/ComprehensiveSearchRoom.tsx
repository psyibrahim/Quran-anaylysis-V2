import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  GitCompare,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useUnifiedSearchState } from '../../../hooks/useUnifiedSearchState';
import { SearchModeControl } from '../../../components/search/SearchModeControl';
import {
  FrequencyLevel,
  Riwayah,
  WordFrequencyRepository,
  WordOccurrence,
} from '../types';
import {
  ComprehensiveSearchResult,
  ComprehensiveSearchWordEntry,
  executeComprehensiveQuranSearch,
} from '../comprehensiveSearch';
import { getOccurrencesForKey } from '../repositoryBuilder';
import {
  AggregatedResearchGroup,
  aggregateResearchGroup,
  compareAggregatedGroups,
  ResearchFormEntry,
} from '../frequencyComparison';

export type UnifiedSearchController = ReturnType<typeof useUnifiedSearchState>;

export interface ComprehensiveSearchRoomProps {
  riwayah: Riwayah;
  onChangeRiwayah: (next: Riwayah) => void;
  activeRepository: WordFrequencyRepository;
  level: FrequencyLevel;
  surahNamesMap: ReadonlyMap<number, string>;
  queryInput: string;
  onQueryInputChange: (val: string) => void;
  submittedQuery: string;
  onSubmitQuery: (query: string) => void;
  onClearAll: () => void;
  unifiedSearch?: UnifiedSearchController;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

interface ExtraGroupState {
  id: string;
  name: string;
  queryInput: string;
  submittedQuery: string;
  selectedForms: ResearchFormEntry[];
  excludedForms: ResearchFormEntry[];
  wordsPage: number;
}

interface DetailViewState {
  title: string;
  subtitle: string;
  totalCount: number;
  forms: ResearchFormEntry[];
  occurrences: readonly WordOccurrence[];
}

const WORDS_PAGE_SIZE = 36;
const OCCURRENCES_PAGE_SIZE = 25;

const ARABIC_GROUP_LETTERS = ['ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي'];

function toResearchFormEntry(entry: ComprehensiveSearchWordEntry): ResearchFormEntry {
  return {
    key: entry.key,
    originalForm: entry.primaryOriginalForm,
    matchedCount: entry.matchedCount,
    repositoryTotalCount: entry.repositoryTotalCount,
    rawFormsCount: entry.rawFormsCount,
    matchedOccurrences: entry.matchedOccurrences,
  };
}

function refreshFormsForRepository(
  forms: ResearchFormEntry[],
  searchEntries: readonly ComprehensiveSearchWordEntry[],
  repository: WordFrequencyRepository
): ResearchFormEntry[] {
  if (forms.length === 0) return forms;
  const searchMap = new Map(searchEntries.map(e => [e.key, e]));
  const next: ResearchFormEntry[] = [];

  for (const form of forms) {
    const matchedEntry = searchMap.get(form.key);
    if (matchedEntry) {
      next.push(toResearchFormEntry(matchedEntry));
      continue;
    }
    const repoRec = repository.recordsByKey.get(form.key);
    if (repoRec && form.matchedCount === form.repositoryTotalCount) {
      const occurrences = getOccurrencesForKey(repository, repoRec.key);
      next.push({
        key: repoRec.key,
        originalForm: repoRec.rawForms[0]?.rawText ?? repoRec.key,
        matchedCount: repoRec.count,
        repositoryTotalCount: repoRec.count,
        rawFormsCount: repoRec.rawForms.length,
        matchedOccurrences: occurrences,
      });
    }
  }
  return next;
}

export const ComprehensiveSearchRoom: React.FC<ComprehensiveSearchRoomProps> = ({
  riwayah,
  onChangeRiwayah,
  activeRepository,
  level,
  surahNamesMap,
  queryInput,
  onQueryInputChange,
  submittedQuery,
  onSubmitQuery,
  onClearAll,
  unifiedSearch: unifiedSearchProp,
  onOpenInReader,
}) => {
  const fallbackUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = unifiedSearchProp ?? fallbackUnifiedSearch;
  const inputRefsMap = useRef<Record<string, HTMLInputElement | null>>({});
  const lastFocusedGroupIdRef = useRef<string>('group_a');
  const detailPanelRef = useRef<HTMLElement>(null);

  // المجموعة الأولى (أ): تستخدم استعلام المختبر المتزامن
  const [groupASelectedForms, setGroupASelectedForms] = useState<ResearchFormEntry[]>([]);
  const [groupAExcludedForms, setGroupAExcludedForms] = useState<ResearchFormEntry[]>([]);
  const [groupAWordsPage, setGroupAWordsPage] = useState(1);

  // الأطراف الإضافية بدءاً بالطرف الثاني (المجموعة ب) دون حد ثابت لعدد الأطراف
  const [extraGroups, setExtraGroups] = useState<ExtraGroupState[]>([
    {
      id: 'group_b',
      name: 'المجموعة ب (الطرف الثاني)',
      queryInput: '',
      submittedQuery: '',
      selectedForms: [],
      excludedForms: [],
      wordsPage: 1,
    },
  ]);

  // الطرفان المختاران للمعاينة الثنائية التفصيلية عند وجود أكثر من طرفين
  const [comparePairIdA, setComparePairIdA] = useState<string>('group_a');
  const [comparePairIdB, setComparePairIdB] = useState<string>('group_b');

  // لوحة تفاصيل الصيغ والمواضع عند الطلب (لصيغة واحدة أو لمجموعة كاملة)
  const [detailTarget, setDetailTarget] = useState<{
    kind: 'form' | 'group';
    groupId: string;
    formKey?: string;
  } | null>(null);
  const [occurrencesPage, setOccurrencesPage] = useState(1);

  const prevRiwayahRef = useRef<Riwayah>(riwayah);
  const prevRepoSignatureRef = useRef<string>(`${riwayah}::${activeRepository.policyId}`);

  // تنفيذ البحث لكل طرف على كامل المصحف عبر المحرك المركزي نفسه
  const groupASearchResult = useMemo(() => {
    return executeComprehensiveQuranSearch({
      query: submittedQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    submittedQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const extraSearchResultsMap = useMemo(() => {
    const map = new Map<string, ComprehensiveSearchResult>();
    for (const grp of extraGroups) {
      map.set(
        grp.id,
        executeComprehensiveQuranSearch({
          query: grp.submittedQuery,
          riwayah,
          repository: activeRepository,
          searchMode: unifiedSearch.searchMode,
          orthographicRules: unifiedSearch.orthographicRules,
          mushafRasmRules: unifiedSearch.mushafRasmRules,
        })
      );
    }
    return map;
  }, [
    extraGroups,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  // عزل كامل عند تغيير الرواية، وتحديث القيم عند تغيير المستوى أو سياسة التطبيع
  useEffect(() => {
    const currentSig = `${riwayah}::${activeRepository.policyId}`;
    if (prevRiwayahRef.current !== riwayah) {
      prevRiwayahRef.current = riwayah;
      prevRepoSignatureRef.current = currentSig;
      setGroupASelectedForms([]);
      setGroupAExcludedForms([]);
      setGroupAWordsPage(1);
      setExtraGroups(prev =>
        prev.map(g => ({
          ...g,
          selectedForms: [],
          excludedForms: [],
          wordsPage: 1,
        }))
      );
      setDetailTarget(null);
      setOccurrencesPage(1);
      return;
    }

    if (prevRepoSignatureRef.current !== currentSig) {
      prevRepoSignatureRef.current = currentSig;
      setGroupASelectedForms(prev =>
        refreshFormsForRepository(prev, groupASearchResult.entries, activeRepository)
      );
      setGroupAExcludedForms(prev =>
        refreshFormsForRepository(prev, groupASearchResult.entries, activeRepository)
      );
      setExtraGroups(prev =>
        prev.map(g => {
          const sr = extraSearchResultsMap.get(g.id);
          const entries = sr?.entries ?? [];
          return {
            ...g,
            selectedForms: refreshFormsForRepository(
              g.selectedForms,
              entries,
              activeRepository
            ),
            excludedForms: refreshFormsForRepository(
              g.excludedForms,
              entries,
              activeRepository
            ),
          };
        })
      );
    }
  }, [riwayah, activeRepository, groupASearchResult.entries, extraSearchResultsMap]);

  // تجميع كل مجموعة في جلسة المقارنة فقط (دون تعديل المستودع)
  const aggregatedGroupA: AggregatedResearchGroup = useMemo(
    () => aggregateResearchGroup('group_a', 'المجموعة أ', groupASelectedForms),
    [groupASelectedForms]
  );

  const aggregatedExtraGroups: AggregatedResearchGroup[] = useMemo(
    () =>
      extraGroups.map(g =>
        aggregateResearchGroup(g.id, g.name, g.selectedForms)
      ),
    [extraGroups]
  );

  const allAggregatedGroups: AggregatedResearchGroup[] = useMemo(
    () => [aggregatedGroupA, ...aggregatedExtraGroups],
    [aggregatedGroupA, aggregatedExtraGroups]
  );

  const groupSlotConfigs = useMemo(() => {
    return [
      {
        id: 'group_a',
        name: 'المجموعة أ',
        placeholder: 'ابحث عن الكلمة الأولى في كامل المصحف (مثال: الله)...',
        queryInput,
        submittedQuery,
        selectedForms: groupASelectedForms,
        excludedForms: groupAExcludedForms,
        wordsPage: groupAWordsPage,
        searchResult: groupASearchResult,
        aggregated: aggregatedGroupA,
        isRemovable: false,
      },
      ...extraGroups.map((g, idx) => ({
        id: g.id,
        name: g.name,
        placeholder:
          idx === 0
            ? 'ابحث عن الطرف الثاني في كامل المصحف (مثال: الرحمن)...'
            : 'ابحث في كامل المصحف لإضافة صيغ لهذا الطرف...',
        queryInput: g.queryInput,
        submittedQuery: g.submittedQuery,
        selectedForms: g.selectedForms,
        excludedForms: g.excludedForms,
        wordsPage: g.wordsPage,
        searchResult:
          extraSearchResultsMap.get(g.id) ??
          executeComprehensiveQuranSearch({
            query: '',
            riwayah,
            repository: activeRepository,
            searchMode: unifiedSearch.searchMode,
          }),
        aggregated: aggregatedExtraGroups[idx],
        isRemovable: idx > 0,
      })),
    ];
  }, [
    queryInput,
    submittedQuery,
    groupASelectedForms,
    groupAExcludedForms,
    groupAWordsPage,
    groupASearchResult,
    aggregatedGroupA,
    extraGroups,
    extraSearchResultsMap,
    aggregatedExtraGroups,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
  ]);

  // مقارنة المجموعات/الأطراف ببعضها عبر محرك المقارنة الحسابي العام
  const groupsComparison = useMemo(
    () => compareAggregatedGroups(allAggregatedGroups, comparePairIdA, comparePairIdB),
    [allAggregatedGroups, comparePairIdA, comparePairIdB]
  );

  useEffect(() => {
    const activeIds = groupsComparison.activeGroups.map(g => g.id);
    if (activeIds.length < 2) return;
    const validSet = new Set(activeIds);
    const nextA = validSet.has(comparePairIdA) ? comparePairIdA : activeIds[0];
    const nextB =
      validSet.has(comparePairIdB) && comparePairIdB !== nextA
        ? comparePairIdB
        : activeIds.find(id => id !== nextA) ?? activeIds[1];
    if (nextA !== comparePairIdA) setComparePairIdA(nextA);
    if (nextB !== comparePairIdB) setComparePairIdB(nextB);
  }, [groupsComparison.activeGroups, comparePairIdA, comparePairIdB]);

  // دوال التحكم باستعلام وبطاقات كل طرف
  const updateGroupQueryInput = (groupId: string, val: string) => {
    if (groupId === 'group_a') {
      onQueryInputChange(val);
      return;
    }
    setExtraGroups(prev =>
      prev.map(g => (g.id === groupId ? { ...g, queryInput: val } : g))
    );
  };

  const submitGroupQuery = (groupId: string, query: string) => {
    const trimmed = query.trim();
    if (groupId === 'group_a') {
      setGroupAWordsPage(1);
      onSubmitQuery(trimmed);
      return;
    }
    setExtraGroups(prev =>
      prev.map(g =>
        g.id === groupId ? { ...g, submittedQuery: trimmed, wordsPage: 1 } : g
      )
    );
  };

  const clearGroupSearch = (groupId: string) => {
    if (groupId === 'group_a') {
      setGroupAWordsPage(1);
      onClearAll();
      return;
    }
    setExtraGroups(prev =>
      prev.map(g =>
        g.id === groupId
          ? { ...g, queryInput: '', submittedQuery: '', wordsPage: 1 }
          : g
      )
    );
  };

  const setGroupWordsPage = (groupId: string, updater: (p: number) => number) => {
    if (groupId === 'group_a') {
      setGroupAWordsPage(updater);
      return;
    }
    setExtraGroups(prev =>
      prev.map(g =>
        g.id === groupId ? { ...g, wordsPage: updater(g.wordsPage) } : g
      )
    );
  };

  const toggleFormInGroup = (groupId: string, entry: ComprehensiveSearchWordEntry) => {
    const formEntry = toResearchFormEntry(entry);
    const applyToggle = (
      selected: ResearchFormEntry[],
      excluded: ResearchFormEntry[]
    ): { selected: ResearchFormEntry[]; excluded: ResearchFormEntry[] } => {
      const exists = selected.some(f => f.key === formEntry.key);
      if (exists) {
        return {
          selected: selected.filter(f => f.key !== formEntry.key),
          excluded: excluded.some(f => f.key === formEntry.key)
            ? excluded
            : [...excluded, formEntry],
        };
      }
      return {
        selected: [...selected, formEntry],
        excluded: excluded.filter(f => f.key !== formEntry.key),
      };
    };

    if (groupId === 'group_a') {
      const next = applyToggle(groupASelectedForms, groupAExcludedForms);
      setGroupASelectedForms(next.selected);
      setGroupAExcludedForms(next.excluded);
      return;
    }
    setExtraGroups(prev =>
      prev.map(g => {
        if (g.id !== groupId) return g;
        const next = applyToggle(g.selectedForms, g.excludedForms);
        return { ...g, selectedForms: next.selected, excludedForms: next.excluded };
      })
    );
  };

  const excludeFormFromGroup = (groupId: string, formKey: string) => {
    if (groupId === 'group_a') {
      const target = groupASelectedForms.find(f => f.key === formKey);
      if (!target) return;
      setGroupASelectedForms(prev => prev.filter(f => f.key !== formKey));
      setGroupAExcludedForms(prev =>
        prev.some(f => f.key === formKey) ? prev : [...prev, target]
      );
      return;
    }
    setExtraGroups(prev =>
      prev.map(g => {
        if (g.id !== groupId) return g;
        const target = g.selectedForms.find(f => f.key === formKey);
        if (!target) return g;
        return {
          ...g,
          selectedForms: g.selectedForms.filter(f => f.key !== formKey),
          excludedForms: g.excludedForms.some(f => f.key === formKey)
            ? g.excludedForms
            : [...g.excludedForms, target],
        };
      })
    );
  };

  const restoreFormInGroup = (groupId: string, formKey: string) => {
    if (groupId === 'group_a') {
      const target = groupAExcludedForms.find(f => f.key === formKey);
      if (!target) return;
      setGroupAExcludedForms(prev => prev.filter(f => f.key !== formKey));
      setGroupASelectedForms(prev =>
        prev.some(f => f.key === formKey) ? prev : [...prev, target]
      );
      return;
    }
    setExtraGroups(prev =>
      prev.map(g => {
        if (g.id !== groupId) return g;
        const target = g.excludedForms.find(f => f.key === formKey);
        if (!target) return g;
        return {
          ...g,
          excludedForms: g.excludedForms.filter(f => f.key !== formKey),
          selectedForms: g.selectedForms.some(f => f.key === formKey)
            ? g.selectedForms
            : [...g.selectedForms, target],
        };
      })
    );
  };

  const restoreAllExcludedInGroup = (groupId: string) => {
    if (groupId === 'group_a') {
      if (groupAExcludedForms.length === 0) return;
      setGroupASelectedForms(prev => {
        const seen = new Set(prev.map(f => f.key));
        return [...prev, ...groupAExcludedForms.filter(f => !seen.has(f.key))];
      });
      setGroupAExcludedForms([]);
      return;
    }
    setExtraGroups(prev =>
      prev.map(g => {
        if (g.id !== groupId || g.excludedForms.length === 0) return g;
        const seen = new Set(g.selectedForms.map(f => f.key));
        return {
          ...g,
          selectedForms: [
            ...g.selectedForms,
            ...g.excludedForms.filter(f => !seen.has(f.key)),
          ],
          excludedForms: [],
        };
      })
    );
  };

  const selectAllResultsInGroup = (
    groupId: string,
    entries: readonly ComprehensiveSearchWordEntry[]
  ) => {
    const addMissing = (prev: ResearchFormEntry[]): ResearchFormEntry[] => {
      const byKey = new Map(prev.map(f => [f.key, f]));
      for (const e of entries) {
        byKey.set(e.key, toResearchFormEntry(e));
      }
      return Array.from(byKey.values());
    };
    const entryKeys = new Set(entries.map(e => e.key));

    if (groupId === 'group_a') {
      setGroupASelectedForms(addMissing);
      setGroupAExcludedForms(prev => prev.filter(f => !entryKeys.has(f.key)));
      return;
    }
    setExtraGroups(prev =>
      prev.map(g =>
        g.id === groupId
          ? {
              ...g,
              selectedForms: addMissing(g.selectedForms),
              excludedForms: g.excludedForms.filter(f => !entryKeys.has(f.key)),
            }
          : g
      )
    );
  };

  const clearGroupSelection = (groupId: string) => {
    if (groupId === 'group_a') {
      setGroupASelectedForms([]);
      setGroupAExcludedForms([]);
    } else {
      setExtraGroups(prev =>
        prev.map(g =>
          g.id === groupId
            ? { ...g, selectedForms: [], excludedForms: [] }
            : g
        )
      );
    }
    if (detailTarget?.groupId === groupId) {
      setDetailTarget(null);
    }
  };

  const handleAddComparisonSide = () => {
    const nextIndex = extraGroups.length;
    const letter =
      ARABIC_GROUP_LETTERS[nextIndex - 1] ?? String(nextIndex + 2);
    const id = `group_${Date.now()}_${nextIndex}`;
    setExtraGroups(prev => [
      ...prev,
      {
        id,
        name: `المجموعة ${letter}`,
        queryInput: '',
        submittedQuery: '',
        selectedForms: [],
        excludedForms: [],
        wordsPage: 1,
      },
    ]);
  };

  const handleRemoveComparisonSide = (groupId: string) => {
    setExtraGroups(prev => prev.filter(g => g.id !== groupId));
    if (detailTarget?.groupId === groupId) {
      setDetailTarget(null);
    }
  };

  const handleInsertRasmChar = (ch: string) => {
    const targetGroupId = lastFocusedGroupIdRef.current || 'group_a';
    const targetCfg =
      groupSlotConfigs.find(g => g.id === targetGroupId) ?? groupSlotConfigs[0];
    const currentValue = targetCfg.queryInput;
    const el = inputRefsMap.current[targetCfg.id];
    if (!el) {
      updateGroupQueryInput(targetCfg.id, currentValue + ch);
      return;
    }
    const start = el.selectionStart ?? currentValue.length;
    const end = el.selectionEnd ?? currentValue.length;
    const nextValue = currentValue.slice(0, start) + ch + currentValue.slice(end);
    updateGroupQueryInput(targetCfg.id, nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + ch.length, start + ch.length);
    });
  };

  const openFormDetails = (groupId: string, formKey: string) => {
    setDetailTarget(prev =>
      prev?.kind === 'form' &&
      prev.groupId === groupId &&
      prev.formKey === formKey
        ? null
        : { kind: 'form', groupId, formKey }
    );
    setOccurrencesPage(1);
    requestAnimationFrame(() => {
      detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const openGroupDetails = (groupId: string) => {
    setDetailTarget(prev =>
      prev?.kind === 'group' && prev.groupId === groupId
        ? null
        : { kind: 'group', groupId }
    );
    setOccurrencesPage(1);
    requestAnimationFrame(() => {
      detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  // حساب تفاصيل الصيغة أو المجموعة المطلوب عرض مواضعها
  const detailView: DetailViewState | null = useMemo(() => {
    if (!detailTarget) return null;
    const cfg = groupSlotConfigs.find(g => g.id === detailTarget.groupId);
    if (!cfg) return null;

    if (detailTarget.kind === 'group') {
      if (cfg.aggregated.formsCount === 0) return null;
      return {
        title: `تفاصيل ومواضع ${cfg.name}`,
        subtitle: `تضم ${cfg.aggregated.formsCount.toLocaleString('en-US')} صيغة مستقلة بإجمالي ${cfg.aggregated.totalCount.toLocaleString('en-US')} تكرار في ${cfg.aggregated.uniqueAyahsCount.toLocaleString('en-US')} آية`,
        totalCount: cfg.aggregated.totalCount,
        forms: [...cfg.aggregated.forms],
        occurrences: cfg.aggregated.combinedOccurrences,
      };
    }

    const formKey = detailTarget.formKey;
    if (!formKey) return null;
    const fromSearch = cfg.searchResult.entries.find(e => e.key === formKey);
    if (fromSearch) {
      return {
        title: `مواضع الصيغة «${fromSearch.key}» (${cfg.name})`,
        subtitle:
          fromSearch.primaryOriginalForm !== fromSearch.key
            ? `الصيغة القرآنية الأصلية: ${fromSearch.primaryOriginalForm} · عدد الصيغ الأصلية: ${fromSearch.rawFormsCount.toLocaleString('en-US')}`
            : `صيغة قرآنية مستقلة · عدد الصيغ الأصلية: ${fromSearch.rawFormsCount.toLocaleString('en-US')}`,
        totalCount: fromSearch.matchedCount,
        forms: [toResearchFormEntry(fromSearch)],
        occurrences: fromSearch.matchedOccurrences,
      };
    }

    const fromSelected = cfg.selectedForms.find(f => f.key === formKey);
    if (fromSelected) {
      return {
        title: `مواضع الصيغة «${fromSelected.key}» (${cfg.name})`,
        subtitle: `صيغة محفوظة ضمن ${cfg.name}`,
        totalCount: fromSelected.matchedCount,
        forms: [fromSelected],
        occurrences: fromSelected.matchedOccurrences,
      };
    }
    return null;
  }, [detailTarget, groupSlotConfigs]);

  const totalDetailOccPages = detailView
    ? Math.max(1, Math.ceil(detailView.occurrences.length / OCCURRENCES_PAGE_SIZE))
    : 1;
  const safeDetailOccPage = Math.min(occurrencesPage, totalDetailOccPages);
  const pagedDetailOccurrences = useMemo(() => {
    if (!detailView) return [];
    const start = (safeDetailOccPage - 1) * OCCURRENCES_PAGE_SIZE;
    return detailView.occurrences.slice(start, start + OCCURRENCES_PAGE_SIZE);
  }, [detailView, safeDetailOccPage]);

  const levelLabel = level === 'graphic' ? 'اللفظي الرسومي' : 'اللفظي الإملائي';
  const activePair = groupsComparison.pairAnalysis;

  return (
    <div className="space-y-5" dir="rtl" data-testid="comprehensive-search-room">
      {/* الترويسة وإعدادات البحث المركزي المشتركة */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
          <div className="space-y-1 min-w-0">
            <h2 className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              البحث القرآني الشامل — بناء المجموعات البحثية والمقارنة من كامل المصحف
            </h2>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              ابحث في كامل المصحف لتكوين مجموعة من الصيغ القرآنية وحساب مجموع تكراراتها جلسياً دون دمج مفاتيح المستودع، ثم قارنها بكلمة أو مجموعة أخرى من كامل القرآن الكريم.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC]">
              الرواية:
            </span>
            <div
              className="inline-flex items-center p-1 rounded-[6px] bg-[#EFECE2] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#235251]"
              role="group"
              aria-label="اختيار الرواية في البحث الشامل"
            >
              <button
                type="button"
                onClick={() => onChangeRiwayah('hafs')}
                aria-pressed={riwayah === 'hafs'}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  riwayah === 'hafs'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                حفص (الكوفي)
              </button>
              <button
                type="button"
                onClick={() => onChangeRiwayah('warsh')}
                aria-pressed={riwayah === 'warsh'}
                className={`px-3 py-1 rounded-[5px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  riwayah === 'warsh'
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                    : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                ورش (المدني)
              </button>
            </div>
          </div>
        </div>

        {/* نمطا البحث وقواعد المحرك المركزي نفسها المستخدمة في قارئ المصحف */}
        <SearchModeControl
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
          onInsertRasmChar={handleInsertRasmChar}
        />

        {/* سطر السياق الإحصائي */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              المستوى الإحصائي النشط:{' '}
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{levelLabel}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              نمط البحث المركزي:{' '}
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                {unifiedSearch.searchMode === 'mushaf_rasm'
                  ? 'رسم المصحف العثماني'
                  : 'الرسم الإملائي'}
              </strong>
            </span>
          </div>

          <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
            {activeRepository.policyId}
          </span>
        </div>
      </section>

      {/* شريط المجموعات والأطراف + زر إضافة طرف مقارنة */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
          <Layers className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
          <span>
            أطراف المقارنة ({groupSlotConfigs.length.toLocaleString('en-US')}) — كل طرف يبحث في كامل المصحف ويُجمع مستقلاً عن المستودع
          </span>
        </div>

        <button
          type="button"
          onClick={handleAddComparisonSide}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#1A5C5C] dark:border-[#C5A16A] text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>إضافة طرف مقارنة</span>
        </button>
      </div>

      {/* بناء المجموعة الأولى والطرف الثاني (وبقية الأطراف عند إضافتها) */}
      <div className="space-y-4">
        {groupSlotConfigs.map((group, groupIndex) => {
          const hasSubmitted = group.submittedQuery.trim().length > 0;
          const isInvalid = group.searchResult.parsedQuery.kind === 'invalid';
          const selectedKeysSet = new Set(group.selectedForms.map(f => f.key));
          const excludedKeysSet = new Set(group.excludedForms.map(f => f.key));
          const totalPages = Math.max(
            1,
            Math.ceil(group.searchResult.entries.length / WORDS_PAGE_SIZE)
          );
          const safePage = Math.min(group.wordsPage, totalPages);
          const pagedEntries = group.searchResult.entries.slice(
            (safePage - 1) * WORDS_PAGE_SIZE,
            safePage * WORDS_PAGE_SIZE
          );

          return (
            <section
              key={group.id}
              data-testid={`research-group-panel-${group.id}`}
              className="rounded-[8px] border border-[#DED8C9] dark:border-[#235251] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4"
            >
              {/* ترويسة المجموعة ومؤشراتها المجمّعة */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-[4px] bg-[#1A5C5C] dark:bg-[#2B7470] text-white text-[11px] font-mono font-bold">
                      {groupIndex + 1}
                    </span>
                    <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      {group.name}
                    </h3>
                  </div>
                  <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                    {groupIndex === 0
                      ? 'ابحث في القرآن واختر الصيغ الممثِّلة لهذه المفردة البحثية لجمع تكراراتها في قيمة واحدة.'
                      : 'ابحث في كامل المصحف عن كلمة واحدة أو عدة صيغ لتكون طرفاً مستقلاً للمقارنة.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                    الصيغ: <strong>{group.aggregated.formsCount.toLocaleString('en-US')}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-[5px] border border-[#1A5C5C]/40 dark:border-[#C5A16A]/40 bg-[#E8F1EF]/80 dark:bg-[#183130] text-xs font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                    مجموع المجموعة:{' '}
                    <strong>{group.aggregated.totalCount.toLocaleString('en-US')}</strong>
                  </span>
                  {group.aggregated.formsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => openGroupDetails(group.id)}
                      className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      تفاصيل الصيغ والمواضع
                    </button>
                  )}
                  {(group.selectedForms.length > 0 || group.excludedForms.length > 0) && (
                    <button
                      type="button"
                      onClick={() => clearGroupSelection(group.id)}
                      className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap"
                    >
                      مسح المجموعة
                    </button>
                  )}
                  {group.isRemovable && (
                    <button
                      type="button"
                      onClick={() => handleRemoveComparisonSide(group.id)}
                      aria-label={`حذف ${group.name}`}
                      className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* نموذج البحث الخاص بهذا الطرف في كامل المصحف */}
              <form
                onSubmit={e => {
                  e.preventDefault();
                  submitGroupQuery(group.id, group.queryInput);
                }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#7B8885] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={el => {
                      inputRefsMap.current[group.id] = el;
                    }}
                    id={groupIndex === 0 ? 'wf-comprehensive-search-input' : `wf-group-input-${group.id}`}
                    type="text"
                    value={group.queryInput}
                    onFocus={() => {
                      lastFocusedGroupIdRef.current = group.id;
                    }}
                    onChange={e => updateGroupQueryInput(group.id, e.target.value)}
                    placeholder={group.placeholder}
                    className="w-full pr-9 pl-9 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-sm text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A]"
                  />
                  {group.queryInput && (
                    <button
                      type="button"
                      onClick={() => clearGroupSearch(group.id)}
                      aria-label="مسح نص البحث"
                      className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    disabled={!group.queryInput.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#235F5B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>بحث</span>
                  </button>

                  {(group.queryInput || hasSubmitted) && (
                    <button
                      type="button"
                      onClick={() => clearGroupSearch(group.id)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>مسح</span>
                    </button>
                  )}
                </div>
              </form>

              {/* نتائج البحث لهذا الطرف بصيغة بطاقات صغيرة مستقلة */}
              {hasSubmitted && isInvalid && (
                <div className="rounded-[6px] border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
                  {group.searchResult.parsedQuery.error || 'صيغة استعلام البحث غير صالحة.'}
                </div>
              )}

              {hasSubmitted && !isInvalid && group.searchResult.entries.length === 0 && (
                <div className="rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/60 dark:bg-[#121C1B]/50 p-4 text-center text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  لم يُعثر على صيغ مطابقة للاستعلام «{group.submittedQuery}» في{' '}
                  {riwayah === 'hafs' ? 'حفص' : 'ورش'}.
                </div>
              )}

              {hasSubmitted && !isInvalid && group.searchResult.entries.length > 0 && (
                <div className="space-y-3" aria-label={`نتائج البحث في ${group.name}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-[#53605E] dark:text-[#B7C1BC]">
                      نتائج البحث عن «<strong className="text-[#0F1419] dark:text-[#F4F0E7]">{group.submittedQuery}</strong>»:{' '}
                      <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        {group.searchResult.matchedWordsCount.toLocaleString('en-US')}
                      </span>{' '}
                      صيغة ({group.searchResult.totalMatchedOccurrencesCount.toLocaleString('en-US')} موضع)
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          selectAllResultsInGroup(group.id, group.searchResult.entries)
                        }
                        className="px-2.5 py-1 rounded-[5px] text-xs font-bold bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#235F5B] text-white cursor-pointer whitespace-nowrap"
                      >
                        تحديد الكل
                      </button>

                      <button
                        type="button"
                        onClick={() => clearGroupSelection(group.id)}
                        disabled={
                          group.selectedForms.length === 0 &&
                          group.excludedForms.length === 0
                        }
                        className="px-2.5 py-1 rounded-[5px] text-xs font-semibold border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        إلغاء التحديد
                      </button>

                      {totalPages > 1 && (
                        <div className="flex items-center gap-1 pr-1 border-r border-[#DED8C9] dark:border-[#33433F]">
                          <button
                            type="button"
                            disabled={safePage <= 1}
                            onClick={() =>
                              setGroupWordsPage(group.id, p => Math.max(1, p - 1))
                            }
                            className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                            aria-label="الصفحة السابقة"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                            {safePage} / {totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={safePage >= totalPages}
                            onClick={() =>
                              setGroupWordsPage(group.id, p => Math.min(totalPages, p + 1))
                            }
                            className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                            aria-label="الصفحة التالية"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* بطاقات صغيرة مضغوطة — بدون جدول لنتائج البحث */}
                  <div
                    className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2"
                    data-testid="search-results-cards"
                    role="list"
                  >
                    {pagedEntries.map(entry => {
                      const isSelected = selectedKeysSet.has(entry.key);
                      const isExcluded = excludedKeysSet.has(entry.key);
                      const isInspecting =
                        detailTarget?.kind === 'form' &&
                        detailTarget.groupId === group.id &&
                        detailTarget.formKey === entry.key;
                      const differsFromRepoTotal =
                        entry.matchedCount !== entry.repositoryTotalCount;

                      return (
                        <div
                          key={entry.key}
                          role="listitem"
                          data-selected={isSelected ? 'true' : 'false'}
                          onClick={() => toggleFormInGroup(group.id, entry)}
                          className={`rounded-[6px] border p-2.5 flex flex-col justify-between gap-2 transition-colors cursor-pointer select-none ${
                            isSelected
                              ? 'border-[#1A5C5C] dark:border-[#C5A16A] bg-[#E8F1EF]/75 dark:bg-[#183130]'
                              : isExcluded
                                ? 'border-dashed border-[#B45309]/50 dark:border-[#F59E0B]/45 bg-[#FAF8F2] dark:bg-[#121C1B] hover:border-[#1A5C5C]'
                                : 'border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] hover:border-[#1A5C5C]/60 dark:hover:border-[#C5A16A]/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="min-w-0">
                              <div className="font-quran text-lg leading-snug text-[#0F1419] dark:text-[#F4F0E7] truncate">
                                {entry.key}
                              </div>
                              {entry.primaryOriginalForm !== entry.key && (
                                <div className="font-quran text-[11px] leading-tight text-[#7B8885] dark:text-[#8B9B96] truncate">
                                  ({entry.primaryOriginalForm})
                                </div>
                              )}
                            </div>

                            <div className="text-left shrink-0">
                              <div className="font-mono tabular-nums text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                                {entry.matchedCount.toLocaleString('en-US')}
                              </div>
                              {differsFromRepoTotal && (
                                <div className="font-mono tabular-nums text-[10px] text-[#7B8885]">
                                  /{entry.repositoryTotalCount.toLocaleString('en-US')}
                                </div>
                              )}
                            </div>
                          </div>

                          <div
                            className="pt-1.5 border-t border-[#E8E2D6]/80 dark:border-[#23302D] flex items-center justify-between gap-1.5"
                            onClick={e => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => toggleFormInGroup(group.id, entry)}
                              aria-pressed={isSelected}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                                  : 'bg-[#F1ECE0] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A]'
                              }`}
                            >
                              {isSelected ? (
                                <>
                                  <Check className="w-3 h-3 shrink-0" />
                                  <span>إزالة</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3 shrink-0" />
                                  <span>{isExcluded ? 'إعادة' : 'إضافة'}</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => openFormDetails(group.id, entry.key)}
                              aria-expanded={isInspecting}
                              className={`inline-flex items-center gap-0.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                isInspecting
                                  ? 'text-[#1A5C5C] dark:text-[#C5A16A] underline'
                                  : 'text-[#7B8885] dark:text-[#8B9B96] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A]'
                              }`}
                            >
                              <span>المواضع</span>
                              {isInspecting ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* الصيغ المكونة حالياً لهذه المجموعة (مع إمكانية الإقصاء والمحافظة على النتائج) */}
              {group.aggregated.formsCount > 0 && (
                <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                      الصيغ المكوّنة لـ «{group.name}» (مجموع التكرارات ={' '}
                      <span className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        {group.aggregated.totalCount.toLocaleString('en-US')}
                      </span>
                      ):
                    </span>
                    <span className="text-[11px] text-[#7B8885]">
                      تجميع جلسي للمقارنة فقط دون تعديل مفاتيح المستودع
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.aggregated.forms.map(form => (
                      <div
                        key={form.key}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] border border-[#1A5C5C]/30 dark:border-[#235251] bg-[#FAF8F2] dark:bg-[#172322] text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => openFormDetails(group.id, form.key)}
                          className="inline-flex items-baseline gap-1 hover:underline cursor-pointer"
                          title="عرض مواضع هذه الصيغة"
                        >
                          <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                            {form.key}
                          </span>
                          <span className="font-mono tabular-nums text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                            ({form.matchedCount.toLocaleString('en-US')})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => excludeFormFromGroup(group.id, form.key)}
                          className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer pr-1 border-r border-[#DED8C9] dark:border-[#33433F]"
                        >
                          إقصاء
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* الصيغ المستبعدة مع إعادة الإضافة الفورية */}
              {group.excludedForms.length > 0 && (
                <div className="rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] p-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                      صيغ مستبعدة من {group.name} ({group.excludedForms.length.toLocaleString('en-US')}):
                    </span>
                    <button
                      type="button"
                      onClick={() => restoreAllExcludedInGroup(group.id)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>إعادة الكل</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.excludedForms.map(form => (
                      <button
                        key={form.key}
                        type="button"
                        onClick={() => restoreFormInGroup(group.id, form.key)}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] hover:border-[#1A5C5C] text-xs cursor-pointer"
                      >
                        <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                          {form.key}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#7B8885]">
                          ({form.matchedCount.toLocaleString('en-US')})
                        </span>
                        <span className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                          + إعادة
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* نتيجة المقارنة بين مجموع المجموعة الأولى ومجموع الطرف الثاني (أو الأطراف المضافة) */}
      <section
        className="rounded-[8px] border border-[#1A5C5C]/45 dark:border-[#C5A16A]/45 bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4"
        data-testid="group-comparison-results"
        aria-label="نتيجة المقارنة بين المجموعات"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
            <h3 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              المقارنة الترددية بين المجموعات والأطراف البحثية
            </h3>
          </div>

          {groupsComparison.activeGroups.length > 2 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                aria-label="الطرف الأول في المقارنة"
                value={comparePairIdA}
                onChange={e => {
                  const nextA = e.target.value;
                  if (nextA === comparePairIdB) setComparePairIdB(comparePairIdA);
                  setComparePairIdA(nextA);
                }}
                className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] font-semibold text-[#0F1419] dark:text-[#F4F0E7]"
              >
                {groupsComparison.activeGroups.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.totalCount.toLocaleString('en-US')})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setComparePairIdA(comparePairIdB);
                  setComparePairIdB(comparePairIdA);
                }}
                aria-label="تبديل طرفي المقارنة"
                className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#EFECE2] dark:bg-[#121C1B] cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>

              <select
                aria-label="الطرف الثاني في المقارنة"
                value={comparePairIdB}
                onChange={e => {
                  const nextB = e.target.value;
                  if (nextB === comparePairIdA) setComparePairIdA(comparePairIdB);
                  setComparePairIdB(nextB);
                }}
                className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] font-semibold text-[#0F1419] dark:text-[#F4F0E7]"
              >
                {groupsComparison.activeGroups.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.totalCount.toLocaleString('en-US')})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {groupsComparison.activeGroups.length < 2 || !activePair ? (
          <div className="rounded-[6px] border border-dashed border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF]/70 dark:bg-[#121C1B]/60 p-6 text-center space-y-1.5">
            <BookOpen className="w-6 h-6 mx-auto text-[#B8935F] opacity-85" />
            <p className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              كوّن المجموعة الأولى واختر الطرف الثاني من كامل المصحف لإظهار المقارنة
            </p>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] max-w-xl mx-auto">
              ابحث في «المجموعة أ» وحدد صيغها، ثم ابحث في «المجموعة ب (الطرف الثاني)» عن أي كلمة أو مجموعة من كامل المصحف وحددها لتُقارن القيمتان تلقائياً.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* بطاقات ملخص الطرفين والفروق والنسب ومعامل التكرار */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(() => {
                const grpA = groupsComparison.activeGroups.find(
                  g => g.id === activePair.wordA.key
                );
                const grpB = groupsComparison.activeGroups.find(
                  g => g.id === activePair.wordB.key
                );
                return (
                  <>
                    <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3.5 space-y-1.5">
                      <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                        {activePair.wordA.originalForm}
                      </div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        {activePair.wordA.count.toLocaleString('en-US')}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                        {activePair.shareAPercentOfPair.toFixed(2)}% من مجموع الطرفين ·{' '}
                        {grpA?.formsCount.toLocaleString('en-US') ?? 1} صيغة
                      </div>
                      {grpA && (
                        <button
                          type="button"
                          onClick={() => openGroupDetails(grpA.id)}
                          className="text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                        >
                          عرض الصيغ والمواضع ({grpA.uniqueAyahsCount.toLocaleString('en-US')} آية)
                        </button>
                      )}
                    </div>

                    <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3.5 space-y-1.5">
                      <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                        {activePair.wordB.originalForm}
                      </div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        {activePair.wordB.count.toLocaleString('en-US')}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                        {activePair.shareBPercentOfPair.toFixed(2)}% من مجموع الطرفين ·{' '}
                        {grpB?.formsCount.toLocaleString('en-US') ?? 1} صيغة
                      </div>
                      {grpB && (
                        <button
                          type="button"
                          onClick={() => openGroupDetails(grpB.id)}
                          className="text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                        >
                          عرض الصيغ والمواضع ({grpB.uniqueAyahsCount.toLocaleString('en-US')} آية)
                        </button>
                      )}
                    </div>

                    <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3.5 space-y-1.5">
                      <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                        الفرق العددي والنسبة المختزلة
                      </div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                        {activePair.absoluteDifference.toLocaleString('en-US')}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                        النسبة المختزلة:{' '}
                        <span dir="ltr">
                          {activePair.exactRelation.numerator} :{' '}
                          {activePair.exactRelation.denominator}
                        </span>{' '}
                        (ق.م.أ = {activePair.exactRelation.gcd.toLocaleString('en-US')})
                      </div>
                    </div>

                    <div className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] p-3.5 space-y-1.5">
                      <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                        معامل التكرار بين الطرفين
                      </div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                        {activePair.ratioAToB !== null
                          ? `×${activePair.ratioAToB.toFixed(4)}`
                          : '—'}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#7B8885]">
                        المعكوس (الثاني ÷ الأول):{' '}
                        {activePair.ratioBToA !== null
                          ? `×${activePair.ratioBToA.toFixed(4)}`
                          : '—'}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>

            {/* شريط التمثيل النسبي بين الطرفين */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                <span>
                  {activePair.wordA.originalForm}: {activePair.shareAPercentOfPair.toFixed(2)}%
                </span>
                <span>
                  {activePair.wordB.originalForm}: {activePair.shareBPercentOfPair.toFixed(2)}%
                </span>
              </div>
              <div className="w-full h-2.5 rounded-[4px] overflow-hidden bg-[#E8E2D6] dark:bg-[#23302D] flex">
                <div
                  className="h-full bg-[#1A5C5C] dark:bg-[#2B7470]"
                  style={{ width: `${activePair.shareAPercentOfPair}%` }}
                />
                <div
                  className="h-full bg-[#B8935F] dark:bg-[#C5A16A]"
                  style={{ width: `${activePair.shareBPercentOfPair}%` }}
                />
              </div>
            </div>

            {/* نتيجة تصنيف العلاقة العددية الدقيقة */}
            <div
              className={`rounded-[6px] border p-3.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                activePair.exactRelation.isExact
                  ? 'border-[#1A5C5C]/40 bg-[#E8F1EF]/75 dark:bg-[#183130] text-[#0F1419] dark:text-[#F4F0E7]'
                  : 'border-[#E8E2D6] dark:border-[#23302D] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC]'
              }`}
            >
              <div>
                <span className="font-bold">العلاقة العددية الدقيقة: </span>
                <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                  {activePair.exactRelation.labelAr}
                </span>
              </div>
              {activePair.exactRelation.formulaAr && (
                <span className="font-mono tabular-nums font-bold" dir="ltr">
                  {activePair.exactRelation.formulaAr}
                </span>
              )}
            </div>

            {/* فصل واضح للتقارب العددي غير الدقيق عند عدم وجود علاقة صحيحة */}
            {activePair.proximity && (
              <div className="rounded-[6px] border border-[#B45309]/40 bg-[#FBF7EF] dark:bg-[#262118] p-3 text-xs flex items-start gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-[#F59E0B] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-bold text-[#B45309] dark:text-[#F59E0B]">
                    ملاحظة تقارب عددي (غير دقيق — لا يُعد علاقة صحيحة):
                  </div>
                  <div>
                    {activePair.proximity.labelAr} (نسبة الانحراف:{' '}
                    <span className="font-mono tabular-nums">
                      {activePair.proximity.relativeErrorPct}%
                    </span>
                    ).
                  </div>
                </div>
              </div>
            )}

            {/* ملخص ترتيب المجموعات والعلاقات المكتشفة بين المجموعات عند وجود 3 أطراف فأكثر */}
            {groupsComparison.activeGroups.length >= 3 && (
              <div className="space-y-3 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  ترتيب الأطراف والمجموعات مقارنةً ببعضها ({groupsComparison.activeGroups.length.toLocaleString('en-US')} أطراف)
                </h4>

                <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead className="bg-[#F1ECE0] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">الترتيب</th>
                        <th className="py-2 px-3 font-semibold">الطرف / المجموعة</th>
                        <th className="py-2 px-3 font-semibold text-left">مجموع التكرار</th>
                        <th className="py-2 px-3 font-semibold text-left">النسبة</th>
                        <th className="py-2 px-3 font-semibold text-left">الفرق عن الأعلى</th>
                        <th className="py-2 px-3 font-semibold text-left">معامل التكرار (÷ الأدنى)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                      {groupsComparison.groupAnalysis.items.map(item => (
                        <tr key={item.key}>
                          <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#53605E]">
                            #{item.rank}
                          </td>
                          <td className="py-2 px-3 font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                            {item.originalForm}
                          </td>
                          <td className="py-2 px-3 text-left font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                            {item.count.toLocaleString('en-US')}
                          </td>
                          <td className="py-2 px-3 text-left font-mono tabular-nums">
                            {item.shareOfGroupPercent.toFixed(2)}%
                          </td>
                          <td className="py-2 px-3 text-left font-mono tabular-nums">
                            {item.diffFromMax === 0
                              ? '0 (الأعلى)'
                              : `-${item.diffFromMax.toLocaleString('en-US')}`}
                          </td>
                          <td className="py-2 px-3 text-left font-mono tabular-nums">
                            ×{item.factorRelativeToMin.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {groupsComparison.groupAnalysis.discoveredExactRelations.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {groupsComparison.groupAnalysis.discoveredExactRelations.map(rel => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => {
                          setComparePairIdA(rel.wordA.key);
                          setComparePairIdB(rel.wordB.key);
                        }}
                        className="px-3 py-1.5 rounded-[5px] border border-[#1A5C5C]/35 bg-[#FFFFFF] dark:bg-[#121C1B] text-xs cursor-pointer hover:border-[#1A5C5C]"
                      >
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {rel.wordA.originalForm} ↔ {rel.wordB.originalForm}:
                        </span>{' '}
                        <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                          {rel.analysis.exactRelation.labelAr}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* لوحة تفاصيل الصيغ والمواضع عند الطلب */}
      {detailView && (
        <section
          ref={detailPanelRef}
          className="rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 sm:p-5 space-y-4"
          aria-label="تفاصيل الصيغ والمواضع"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E8E2D6] dark:border-[#23302D]">
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                {detailView.title}
              </h4>
              <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                {detailView.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDetailTarget(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق التفاصيل</span>
            </button>
          </div>

          {detailView.forms.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {detailView.forms.map(f => (
                <span
                  key={f.key}
                  className="inline-flex items-baseline gap-1.5 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs"
                >
                  <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                    {f.key}
                  </span>
                  <span className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A] font-bold">
                    ({f.matchedCount.toLocaleString('en-US')})
                  </span>
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              المواضع القرآنية ({detailView.occurrences.length.toLocaleString('en-US')} موضع)
            </span>

            {totalDetailOccPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOccurrencesPage(p => Math.max(1, p - 1))}
                  disabled={safeDetailOccPage <= 1}
                  className="p-1 rounded border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
                  aria-label="الصفحة السابقة"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                  صفحة {safeDetailOccPage.toLocaleString('en-US')} من{' '}
                  {totalDetailOccPages.toLocaleString('en-US')}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setOccurrencesPage(p => Math.min(totalDetailOccPages, p + 1))
                  }
                  disabled={safeDetailOccPage >= totalDetailOccPages}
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
                  <th className="py-2 px-3 font-semibold">#</th>
                  <th className="py-2 px-3 font-semibold">السورة</th>
                  <th className="py-2 px-3 font-semibold">الآية</th>
                  <th className="py-2 px-3 font-semibold">ترتيب الكلمة</th>
                  <th className="py-2 px-3 font-semibold">اللفظ القرآني الأصلي</th>
                  {onOpenInReader && (
                    <th className="py-2 px-3 font-semibold">قارئ المصحف</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                {pagedDetailOccurrences.map((occ, idx) => {
                  const rowNum =
                    (safeDetailOccPage - 1) * OCCURRENCES_PAGE_SIZE + idx + 1;
                  const sName = surahNamesMap.get(occ.surah);
                  return (
                    <tr
                      key={occ.id}
                      className="hover:bg-[#FAF7EF] dark:hover:bg-[#172322]/60"
                    >
                      <td className="py-2 px-3 font-mono tabular-nums text-[#7B8885]">
                        {rowNum.toLocaleString('en-US')}
                      </td>
                      <td className="py-2 px-3 text-[#0F1419] dark:text-[#F4F0E7]">
                        {sName ? `${sName} (${occ.surah})` : `سورة ${occ.surah}`}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        {occ.ayah.toLocaleString('en-US')}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                        {occ.wordIndex.toLocaleString('en-US')}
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
                            <span>فتح الآية في قارئ المصحف</span>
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
        </section>
      )}
    </div>
  );
};
