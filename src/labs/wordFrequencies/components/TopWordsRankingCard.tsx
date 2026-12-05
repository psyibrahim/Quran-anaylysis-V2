import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Pencil,
  Plus,
  Search,
  Unlink2,
  X,
} from 'lucide-react';
import { useUnifiedSearchState } from '../../../hooks/useUnifiedSearchState';
import {
  FrequencyLevel,
  OrthographicPolicyConfig,
  Riwayah,
  WordFrequencyRepository,
  WordOccurrence,
} from '../types';
import { getOccurrencesForKey } from '../repositoryBuilder';
import {
  executeGroupedComprehensiveSearch,
  RelationGroupingMode,
  WordFamilyGroup,
} from '../wordFamilyGrouping';
import {
  buildTopWordsDisplayRows,
  CustomDisplayFormGroup,
  previewCustomFormGroup,
  TopWordsBreakdownMode,
  TopWordsDisplayRow,
} from '../labAnalytics';

export interface TopWordsRankingCardProps {
  riwayah: Riwayah;
  level: FrequencyLevel;
  activeRepository: WordFrequencyRepository;
  graphicRepository?: WordFrequencyRepository;
  appliedPolicy?: OrthographicPolicyConfig;
  previousPolicy?: OrthographicPolicyConfig | null;
  onApplyPolicy?: (nextPolicy: OrthographicPolicyConfig) => void;
  onRevertToPreviousPolicy?: () => void;
  topWordsLimit: number;
  onChangeTopWordsLimit: (limit: number) => void;
  onInspectWord: (key: string) => void;
  onInspectFamily?: (groupId: string) => void;
  unifiedSearch?: ReturnType<typeof useUnifiedSearchState>;
  groupingMode?: RelationGroupingMode;
  onChangeGroupingMode?: (mode: RelationGroupingMode) => void;
  activeFamilyGroups?: readonly WordFamilyGroup[];
  baseRepository?: WordFrequencyRepository;
  baseFamilyGroups?: readonly WordFamilyGroup[];
  onOpenFormOccurrences?: (title: string, occurrences: readonly WordOccurrence[]) => void;
}

export const TopWordsRankingCard: React.FC<TopWordsRankingCardProps> = ({
  riwayah,
  level,
  activeRepository,
  topWordsLimit,
  onChangeTopWordsLimit,
  onInspectWord,
  onInspectFamily,
  unifiedSearch: externalUnifiedSearch,
  groupingMode: externalGroupingMode,
  onChangeGroupingMode,
  activeFamilyGroups,
  baseRepository,
  baseFamilyGroups,
  onOpenFormOccurrences,
}) => {
  const localUnifiedSearch = useUnifiedSearchState('orthographic');
  const unifiedSearch = externalUnifiedSearch ?? localUnifiedSearch;
  const [localGroupingMode] = useState<RelationGroupingMode>('affixes');
  const groupingMode = externalGroupingMode ?? localGroupingMode;

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [breakdownMode, setBreakdownMode] = useState<TopWordsBreakdownMode>(
    activeFamilyGroups ? 'grouped_families' : 'repository_keys'
  );
  const [groupingEnabled, setGroupingEnabled] = useState(false);
  const [customGroups, setCustomGroups] = useState<CustomDisplayFormGroup[]>([]);
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});

  // لوحة بناء مجموعة دمج اختيارية (مخفية افتراضياً لراحة العين)
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftMemberKeys, setDraftMemberKeys] = useState<string[]>([]);
  const [searchQueryInput, setSearchQueryInput] = useState('');
  const [submittedSearchQuery, setSubmittedSearchQuery] = useState('');

  // عزل كامل عند تغيير الرواية أو المستوى أو سياسة التطبيع
  useEffect(() => {
    setCustomGroups([]);
    setGroupingEnabled(false);
    setExpandedGroupIds({});
    setEditingGroupId(null);
    setDraftLabel('');
    setDraftMemberKeys([]);
    setSearchQueryInput('');
    setSubmittedSearchQuery('');
  }, [riwayah, level, activeRepository.policyId]);

  const groupedFormSearch = useMemo(() => {
    if (!submittedSearchQuery.trim()) return null;
    return executeGroupedComprehensiveSearch({
      query: submittedSearchQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      groupingMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    submittedSearchQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    groupingMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  const formSearchEntries = groupedFormSearch?.scopedEntries ?? [];

  const keysClaimedByOtherGroups = useMemo(() => {
    const claimed = new Set<string>();
    for (const grp of customGroups) {
      if (grp.id === editingGroupId) continue;
      for (const k of grp.memberKeys) claimed.add(k);
    }
    return claimed;
  }, [customGroups, editingGroupId]);

  const draftPreview = useMemo(
    () => previewCustomFormGroup(activeRepository, draftLabel, draftMemberKeys),
    [activeRepository, draftLabel, draftMemberKeys]
  );

  const displayRows: readonly TopWordsDisplayRow[] = useMemo(
    () =>
      buildTopWordsDisplayRows(activeRepository, {
        limit: topWordsLimit,
        groupingEnabled,
        customGroups,
        breakdownMode,
        familyGroups: activeFamilyGroups,
      }),
    [activeRepository, topWordsLimit, groupingEnabled, customGroups, breakdownMode, activeFamilyGroups]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextSubmitted =
      unifiedSearch.searchMode === 'mushaf_rasm'
        ? searchQueryInput.trim()
          ? searchQueryInput
          : ''
        : searchQueryInput.trim();
    setSubmittedSearchQuery(nextSubmitted);
  };

  const toggleDraftKey = (key: string) => {
    if (keysClaimedByOtherGroups.has(key)) return;
    setDraftMemberKeys(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const handleSelectAllSearchHits = () => {
    if (!groupedFormSearch) return;
    setDraftMemberKeys(prev => {
      const next = new Set(prev);
      for (const entry of formSearchEntries) {
        if (!keysClaimedByOtherGroups.has(entry.key)) {
          next.add(entry.key);
        }
      }
      return Array.from(next);
    });
  };

  const handleCommitDraftGroup = () => {
    if (draftPreview.membersCount === 0) return;
    const finalKeys = draftPreview.members.map(m => m.key);
    const finalLabel = draftPreview.label;

    if (editingGroupId) {
      setCustomGroups(prev =>
        prev.map(g =>
          g.id === editingGroupId
            ? { ...g, label: finalLabel, memberKeys: finalKeys }
            : g
        )
      );
    } else {
      const newId = `top_grp_${Date.now()}_${customGroups.length + 1}`;
      setCustomGroups(prev => [
        ...prev,
        { id: newId, label: finalLabel, memberKeys: finalKeys },
      ]);
    }

    setBreakdownMode('repository_keys');
    setGroupingEnabled(true);
    setEditingGroupId(null);
    setDraftLabel('');
    setDraftMemberKeys([]);
    setIsBuilderOpen(false);
  };

  const handleStartEditGroup = (groupId: string) => {
    const rawId = groupId.startsWith('group:') ? groupId.slice(6) : groupId;
    const found = customGroups.find(g => g.id === rawId);
    if (!found) return;
    setEditingGroupId(found.id);
    setDraftLabel(found.label);
    setDraftMemberKeys([...found.memberKeys]);
    setIsBuilderOpen(true);
  };

  const handleRemoveCustomGroup = (groupId: string) => {
    const rawId = groupId.startsWith('group:') ? groupId.slice(6) : groupId;
    setCustomGroups(prev => {
      const next = prev.filter(g => g.id !== rawId);
      if (next.length === 0) {
        setGroupingEnabled(false);
      }
      return next;
    });
    if (editingGroupId === rawId) {
      setEditingGroupId(null);
      setDraftLabel('');
      setDraftMemberKeys([]);
    }
  };

  const handleCancelDraft = () => {
    setEditingGroupId(null);
    setDraftLabel('');
    setDraftMemberKeys([]);
    setIsBuilderOpen(false);
  };

  const draftKeySet = useMemo(() => new Set(draftMemberKeys), [draftMemberKeys]);

  const modalLookupRepo = baseRepository ?? activeRepository;

  const resolveKeyOccurrences = (key: string): WordOccurrence[] =>
    getOccurrencesForKey(modalLookupRepo, key);

  const resolveRowOccurrences = (row: TopWordsDisplayRow): WordOccurrence[] => {
    if (row.isCustomGroup || row.isFamilyGroup) {
      const baseGroup =
        row.isFamilyGroup && row.familyGroupId && baseFamilyGroups
          ? baseFamilyGroups.find(g => g.id === row.familyGroupId)
          : undefined;
      const memberKeys = baseGroup
        ? baseGroup.forms.map(m => m.key)
        : row.members.map(m => m.key);
      const occMap = new Map<number, WordOccurrence>();
      for (const key of memberKeys) {
        for (const occ of getOccurrencesForKey(modalLookupRepo, key)) {
          if (!occMap.has(occ.id)) occMap.set(occ.id, occ);
        }
      }
      return Array.from(occMap.values()).sort((a, b) => a.id - b.id);
    }
    const keyOccs = getOccurrencesForKey(modalLookupRepo, row.sourceRecordKey);
    if (breakdownMode === 'raw_forms') {
      return keyOccs.filter(occ => occ.rawText === row.displayKey);
    }
    return keyOccs;
  };

  return (
    <section
      className="lg:col-span-7 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-5 space-y-4 min-w-0"
      data-testid="top-words-ranking-card"
    >
      {/* ترويسة هادئة مع عدد الصفوف */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
          أكثر الكلمات تكراراً
        </h2>

        <div className="inline-flex items-center gap-1 p-0.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
          {[25, 50, 100].map(lim => (
            <button
              key={lim}
              type="button"
              onClick={() => onChangeTopWordsLimit(lim)}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-mono tabular-nums cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                topWordsLimit === lim
                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              {lim}
            </button>
          ))}
        </div>
      </div>

      {/* شريط عرض مبسط في سطر واحد */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E8E2D6] dark:border-[#23302D] text-[11px]">
        <div
          className="inline-flex flex-wrap items-center p-0.5 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]"
          role="group"
          aria-label="نمط عرض الكلمات"
        >
          {activeFamilyGroups && (
            <button
              type="button"
              onClick={() => {
                setGroupingEnabled(false);
                setBreakdownMode('grouped_families');
              }}
              aria-pressed={!groupingEnabled && breakdownMode === 'grouped_families'}
              className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                !groupingEnabled && breakdownMode === 'grouped_families'
                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              التجميع الموحد
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setGroupingEnabled(false);
              setBreakdownMode('repository_keys');
            }}
            aria-pressed={!groupingEnabled && breakdownMode === 'repository_keys'}
            className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              !groupingEnabled && breakdownMode === 'repository_keys'
                ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            صيغ مستقلة
          </button>

          <button
            type="button"
            onClick={() => {
              setGroupingEnabled(false);
              setBreakdownMode('raw_forms');
            }}
            aria-pressed={!groupingEnabled && breakdownMode === 'raw_forms'}
            className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              !groupingEnabled && breakdownMode === 'raw_forms'
                ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            الصيغ الأصلية
          </button>

          {customGroups.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBreakdownMode('repository_keys');
                setGroupingEnabled(true);
              }}
              aria-pressed={groupingEnabled}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                groupingEnabled
                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                  : 'text-[#1A5C5C] dark:text-[#C5A16A]'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>مخصص ({customGroups.length})</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsBuilderOpen(v => !v)}
          aria-expanded={isBuilderOpen}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            isBuilderOpen
              ? 'border-[#1A5C5C] bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A]'
              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
          }`}
        >
          <Plus className="w-3 h-3" />
          <span>دمج مخصص</span>
        </button>
      </div>

      {/* لوحة دمج اختيارية هادئة تظهر فقط عند فتحها */}
      {isBuilderOpen && (
        <div
          className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] p-3.5 space-y-3"
          data-testid="top-words-group-builder"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E8E2D6] dark:border-[#23302D]">
            <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              {editingGroupId ? 'تعديل المجموعة المخصصة' : 'دمج صيغ مختارة للعرض'}
            </h3>
            <button
              type="button"
              onClick={handleCancelDraft}
              aria-label="إغلاق لوحة الدمج"
              className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQueryInput}
                onChange={e => {
                  const val = e.target.value;
                  setSearchQueryInput(val);
                  if (!val.trim()) setSubmittedSearchQuery('');
                }}
                placeholder="ابحث عن صيغ لإضافتها..."
                className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
              />
            </div>
            <button
              type="submit"
              disabled={!searchQueryInput.trim()}
              className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              بحث
            </button>
          </form>

          {groupedFormSearch && (
            <div className="space-y-2 rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-2.5">
              {groupedFormSearch.baseResult.parsedQuery.kind === 'invalid' ? (
                <div
                  role="alert"
                  className="rounded-[6px] border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200"
                >
                  {groupedFormSearch.baseResult.parsedQuery.error ||
                    'صيغة البحث غير صالحة.'}
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#53605E] dark:text-[#B7C1BC]">
                      النتائج ({formSearchEntries.length.toLocaleString('en-US')})
                    </span>
                    {formSearchEntries.length > 0 && (
                      <button
                        type="button"
                        onClick={handleSelectAllSearchHits}
                        className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                      >
                        إضافة الكل
                      </button>
                    )}
                  </div>

                  {formSearchEntries.length === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7B8885]">
                      <span>
                        {groupedFormSearch.scopedPhraseEntries.length > 0
                          ? 'هذه اللوحة مخصصة لضم الصيغ المفردة؛ لبحث العبارات المتتابعة استخدم قسم «مستكشف الكلمات» أو «العلاقات الترددية».'
                          : 'لا توجد نتائج مطابقة وفق المنهجية الحالية.'}
                      </span>
                      {groupedFormSearch.baseResult.entries.length > 0 &&
                        groupingMode === 'affixes' &&
                        onChangeGroupingMode && (
                          <button
                            type="button"
                            onClick={() => onChangeGroupingMode('partial')}
                            className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                          >
                            تجربة الاحتواء الجزئي
                          </button>
                        )}
                    </div>
                  ) : (
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                  {formSearchEntries.slice(0, 60).map(entry => {
                    const selected = draftKeySet.has(entry.key);
                    const claimedElsewhere = keysClaimedByOtherGroups.has(entry.key);
                    return (
                      <div
                        key={entry.key}
                        className={`inline-flex items-center rounded-[4px] border text-xs transition-colors ${
                          claimedElsewhere
                            ? 'opacity-45 border-[#DED8C9] bg-[#EFECE2]'
                            : selected
                              ? 'border-[#1A5C5C] bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B]'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={claimedElsewhere}
                          onClick={() => toggleDraftKey(entry.key)}
                          aria-label={selected ? `إقصاء ${entry.key}` : `إضافة ${entry.key}`}
                          title={selected ? 'إقصاء من المجموعة' : 'إضافة إلى المجموعة'}
                          className={`px-1.5 py-1 flex items-center justify-center ${
                            claimedElsewhere ? 'cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          {selected ? (
                            <Check className="w-3 h-3 shrink-0" />
                          ) : (
                            <Plus className="w-3 h-3 shrink-0" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenFormOccurrences
                              ? onOpenFormOccurrences(entry.key, entry.matchedOccurrences)
                              : !claimedElsewhere && toggleDraftKey(entry.key)
                          }
                          title="عرض المواضع في القرآن الكريم"
                          className="inline-flex items-center gap-1 pl-2 py-1 cursor-pointer hover:underline"
                        >
                          <span className="font-quran text-sm">{entry.key}</span>
                          <span className="font-mono tabular-nums text-[10px] opacity-85">
                            ({entry.repositoryTotalCount.toLocaleString('en-US')})
                          </span>
                        </button>
                      </div>
                    );
                  })}
                  </div>
                  )}
                </>
              )}
            </div>
          )}

          <div
            className="rounded-[6px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-3 space-y-2"
            data-testid="top-words-group-preview"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                المعاينة ({draftPreview.membersCount.toLocaleString('en-US')} صيغ)
              </span>
              <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                {draftPreview.totalCount.toLocaleString('en-US')} ({draftPreview.sharePercent.toFixed(2)}%)
              </span>
            </div>

            <input
              type="text"
              value={draftLabel}
              onChange={e => setDraftLabel(e.target.value)}
              placeholder="اسم المجموعة (اختياري)..."
              className="w-full px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7]"
            />

            {draftPreview.membersCount > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {draftPreview.members.map(m => (
                  <span
                    key={m.key}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs"
                  >
                    {onOpenFormOccurrences ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenFormOccurrences(m.key, resolveKeyOccurrences(m.key))
                        }
                        title="عرض المواضع في القرآن الكريم"
                        className="font-quran text-sm hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer"
                      >
                        {m.key}
                      </button>
                    ) : (
                      <span className="font-quran text-sm">{m.key}</span>
                    )}
                    <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                      {m.count.toLocaleString('en-US')}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleDraftKey(m.key)}
                      aria-label={`استبعاد ${m.key}`}
                      className="text-rose-700 dark:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCancelDraft}
                className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={draftPreview.membersCount === 0}
                onClick={handleCommitDraftGroup}
                className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {editingGroupId ? 'حفظ' : 'اعتماد'}
              </button>
            </div>
          </div>
        </div>
      )}

      {customGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {customGroups.map(grp => {
            const preview = previewCustomFormGroup(
              activeRepository,
              grp.label,
              grp.memberKeys
            );
            return (
              <span
                key={grp.id}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B]"
              >
                <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  {preview.label}
                </span>
                <span className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">
                  ({preview.totalCount.toLocaleString('en-US')})
                </span>
                <button
                  type="button"
                  onClick={() => handleStartEditGroup(grp.id)}
                  title="تعديل"
                  className="text-[#1A5C5C] dark:text-[#C5A16A] cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveCustomGroup(grp.id)}
                  title="إلغاء"
                  className="text-rose-700 dark:text-rose-400 cursor-pointer"
                >
                  <Unlink2 className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* جدول أكثر الكلمات تكراراً */}
      <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px] bg-[#FFFFFF] dark:bg-[#121C1B]">
        <table className="w-full text-right border-collapse text-xs">
          <thead className="bg-[#F1ECE0]/80 dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
            <tr>
              <th className="py-2.5 px-3 font-semibold">#</th>
              <th className="py-2.5 px-3 font-semibold">
                {breakdownMode === 'raw_forms' && !groupingEnabled
                  ? 'الصيغة القرآنية'
                  : 'الكلمة'}
              </th>
              <th className="py-2.5 px-3 font-semibold">التكرار</th>
              <th className="py-2.5 px-3 font-semibold">النسبة</th>
              <th className="py-2.5 px-3 font-semibold hidden sm:table-cell">الصيغة الأبرز</th>
              <th className="py-2.5 px-3 font-semibold">استعراض</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
            {displayRows.map((row, idx) => {
              const isExpanded = !!expandedGroupIds[row.rowId];
              const isInDraft = !row.isCustomGroup && draftKeySet.has(row.sourceRecordKey);
              const claimedElsewhere =
                !row.isCustomGroup && keysClaimedByOtherGroups.has(row.sourceRecordKey);
              const hasMultipleForms =
                (row.isCustomGroup || row.isFamilyGroup) && row.members.length > 1;

              return (
                <React.Fragment key={row.rowId}>
                  <tr
                    className={
                      row.isCustomGroup
                        ? 'bg-[#E8F1EF]/55 dark:bg-[#183130]/70 hover:bg-[#E8F1EF] dark:hover:bg-[#183130]'
                        : 'hover:bg-[#F7F4EA]/70 dark:hover:bg-[#172322]/60 transition-colors'
                    }
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#7B8885]">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenFormOccurrences ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenFormOccurrences(
                                row.displayKey,
                                resolveRowOccurrences(row)
                              )
                            }
                            title="عرض المواضع في القرآن الكريم"
                            className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:underline cursor-pointer text-right transition-colors"
                          >
                            {row.displayKey}
                          </button>
                        ) : (
                          <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                            {row.displayKey}
                          </span>
                        )}
                        {hasMultipleForms && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedGroupIds(prev => ({
                                ...prev,
                                [row.rowId]: !isExpanded,
                              }))
                            }
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                          >
                            <span>({row.members.length} صيغ)</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      {row.count.toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      {row.sharePercent.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-3 font-quran text-sm text-[#53605E] dark:text-[#B7C1BC] hidden sm:table-cell">
                      {row.primaryRawForm}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="inline-flex items-center gap-2 whitespace-nowrap">
                        {row.isCustomGroup ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEditGroup(row.rowId)}
                              className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                            >
                              تعديل
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomGroup(row.rowId)}
                              className="text-xs font-semibold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                            >
                              فصل
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                row.isFamilyGroup && row.familyGroupId && onInspectFamily
                                  ? onInspectFamily(row.familyGroupId)
                                  : onInspectWord(row.sourceRecordKey)
                              }
                              className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                            >
                              المواضع
                            </button>
                            {isBuilderOpen &&
                              breakdownMode === 'repository_keys' &&
                              !claimedElsewhere && (
                                <button
                                  type="button"
                                  onClick={() => toggleDraftKey(row.sourceRecordKey)}
                                  className="text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:underline cursor-pointer"
                                >
                                  {isInDraft ? '✓ مضافة' : '+ إضافة'}
                                </button>
                              )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>

                  {hasMultipleForms && isExpanded && (
                    <tr className="bg-[#FBF9F2] dark:bg-[#172322]/70">
                      <td colSpan={6} className="py-2 px-4">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                          {row.members.map(m => (
                            <button
                              key={m.key}
                              type="button"
                              onClick={() =>
                                onOpenFormOccurrences
                                  ? onOpenFormOccurrences(m.key, resolveKeyOccurrences(m.key))
                                  : onInspectWord(m.key)
                              }
                              title="عرض المواضع في القرآن الكريم"
                              className="inline-flex items-baseline gap-1 hover:underline cursor-pointer"
                            >
                              <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                {m.key}
                              </span>
                              <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                                ({m.count.toLocaleString('en-US')})
                              </span>
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
