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
import { SearchModeControl } from '../../../components/search/SearchModeControl';
import {
  FrequencyLevel,
  OrthographicPolicyConfig,
  Riwayah,
  WordFrequencyRepository,
} from '../types';
import { executeComprehensiveQuranSearch } from '../comprehensiveSearch';
import {
  buildTopWordsDisplayRows,
  CustomDisplayFormGroup,
  previewCustomFormGroup,
  TopWordsBreakdownMode,
  TopWordsDisplayRow,
} from '../labAnalytics';
import { NormalizationOptionsControl } from './NormalizationOptionsControl';

export interface TopWordsRankingCardProps {
  riwayah: Riwayah;
  level: FrequencyLevel;
  activeRepository: WordFrequencyRepository;
  graphicRepository: WordFrequencyRepository;
  appliedPolicy: OrthographicPolicyConfig;
  previousPolicy: OrthographicPolicyConfig | null;
  onApplyPolicy: (nextPolicy: OrthographicPolicyConfig) => void;
  onRevertToPreviousPolicy: () => void;
  topWordsLimit: number;
  onChangeTopWordsLimit: (limit: number) => void;
  onInspectWord: (key: string) => void;
}

export const TopWordsRankingCard: React.FC<TopWordsRankingCardProps> = ({
  riwayah,
  level,
  activeRepository,
  graphicRepository,
  appliedPolicy,
  previousPolicy,
  onApplyPolicy,
  onRevertToPreviousPolicy,
  topWordsLimit,
  onChangeTopWordsLimit,
  onInspectWord,
}) => {
  const unifiedSearch = useUnifiedSearchState('orthographic');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [breakdownMode, setBreakdownMode] =
    useState<TopWordsBreakdownMode>('repository_keys');
  const [groupingEnabled, setGroupingEnabled] = useState(false);
  const [customGroups, setCustomGroups] = useState<CustomDisplayFormGroup[]>([]);
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});

  // لوحة إعدادات التصنيف وبناء مجموعة الدمج المؤقتة
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftMemberKeys, setDraftMemberKeys] = useState<string[]>([]);
  const [searchQueryInput, setSearchQueryInput] = useState('');
  const [submittedSearchQuery, setSubmittedSearchQuery] = useState('');

  // عزل كامل عند تغيير الرواية أو المستوى الإحصائي أو سياسة التطبيع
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

  // البحث داخل المستودع النشط عبر المحرك المركزي نفسه (بالنمطين الإملائي والعثماني)
  const formSearchResult = useMemo(() => {
    if (!submittedSearchQuery.trim()) return null;
    return executeComprehensiveQuranSearch({
      query: submittedSearchQuery,
      riwayah,
      repository: activeRepository,
      searchMode: unifiedSearch.searchMode,
      orthographicRules: unifiedSearch.orthographicRules,
      mushafRasmRules: unifiedSearch.mushafRasmRules,
    });
  }, [
    submittedSearchQuery,
    riwayah,
    activeRepository,
    unifiedSearch.searchMode,
    unifiedSearch.orthographicRules,
    unifiedSearch.mushafRasmRules,
  ]);

  // المفاتيح المحجوزة في مجموعات أخرى معتمدة (لعدم الازدواجية في العدّ)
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
      }),
    [activeRepository, topWordsLimit, groupingEnabled, customGroups, breakdownMode]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedSearchQuery(searchQueryInput.trim());
  };

  const handleInsertRasmChar = (ch: string) => {
    const el = searchInputRef.current;
    if (!el) {
      setSearchQueryInput(prev => prev + ch);
      return;
    }
    const start = el.selectionStart ?? searchQueryInput.length;
    const end = el.selectionEnd ?? searchQueryInput.length;
    const nextValue =
      searchQueryInput.slice(0, start) + ch + searchQueryInput.slice(end);
    setSearchQueryInput(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + ch.length, start + ch.length);
    });
  };

  const toggleDraftKey = (key: string) => {
    if (keysClaimedByOtherGroups.has(key)) return;
    setDraftMemberKeys(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const handleSelectAllSearchHits = () => {
    if (!formSearchResult) return;
    setDraftMemberKeys(prev => {
      const next = new Set(prev);
      for (const entry of formSearchResult.entries) {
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

  return (
    <section
      className="lg:col-span-7 rounded-[8px] border border-[#DED8C9] dark:border-[#23302D] bg-[#FBF9F2] dark:bg-[#172322] p-4 space-y-3 min-w-0"
      data-testid="top-words-ranking-card"
    >
      {/* الترويسة الأصلية للبطاقة + خيارات العرض والتجميع */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
            أكثر الكلمات تكراراً
          </h2>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            مرتبة تنازلياً حسب التكرار الفعلي في {riwayah === 'hafs' ? 'حفص' : 'ورش'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[25, 50, 100].map(lim => (
            <button
              key={lim}
              type="button"
              onClick={() => onChangeTopWordsLimit(lim)}
              className={`px-2.5 py-1 rounded-[5px] text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                topWordsLimit === lim
                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                  : 'bg-[#EFECE2] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC]'
              }`}
            >
              {lim}
            </button>
          ))}
        </div>
      </div>

      {/* شريط التحكم في التصنيف وعرض الصيغ منفصلة أو مدمجة اختيارياً */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] text-[11px]">
        <div
          className="inline-flex flex-wrap items-center gap-1"
          role="group"
          aria-label="سياسة عرض وتجميع الصيغ في جدول أكثر الكلمات تكراراً"
        >
          <button
            type="button"
            onClick={() => {
              setGroupingEnabled(false);
              setBreakdownMode('repository_keys');
            }}
            aria-pressed={!groupingEnabled && breakdownMode === 'repository_keys'}
            className={`px-2.5 py-1 rounded-[5px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              !groupingEnabled && breakdownMode === 'repository_keys'
                ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                : 'bg-[#EFECE2] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            عرض مستقل (تعطيل الدمج)
          </button>

          <button
            type="button"
            onClick={() => {
              setGroupingEnabled(false);
              setBreakdownMode('raw_forms');
            }}
            aria-pressed={!groupingEnabled && breakdownMode === 'raw_forms'}
            className={`px-2.5 py-1 rounded-[5px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              !groupingEnabled && breakdownMode === 'raw_forms'
                ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                : 'bg-[#EFECE2] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            الصيغ القرآنية الأصلية منفصلة
          </button>

          {customGroups.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBreakdownMode('repository_keys');
                setGroupingEnabled(true);
              }}
              aria-pressed={groupingEnabled}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                groupingEnabled
                  ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                  : 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>تفعيل الدمج ({customGroups.length})</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsBuilderOpen(v => !v)}
            aria-expanded={isBuilderOpen}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] font-bold border cursor-pointer transition-colors whitespace-nowrap ${
              isBuilderOpen
                ? 'border-[#1A5C5C] bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A]'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]'
            }`}
          >
            <Plus className="w-3 h-3" />
            <span>دمج صيغ مخصص</span>
          </button>

          <NormalizationOptionsControl
            riwayah={riwayah}
            graphicRepository={graphicRepository}
            appliedPolicy={appliedPolicy}
            previousPolicy={previousPolicy}
            onApplyPolicy={onApplyPolicy}
            onRevertToPrevious={onRevertToPreviousPolicy}
            buttonLabel="التطبيع"
            compact
          />
        </div>
      </div>

      {/* لوحة بناء ومعاينة مجموعة الدمج الاختيارية المؤقتة */}
      {isBuilderOpen && (
        <div
          className="rounded-[6px] border border-[#1A5C5C]/35 dark:border-[#C5A16A]/35 bg-[#FFFFFF] dark:bg-[#121C1B] p-3.5 space-y-3"
          data-testid="top-words-group-builder"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-[#E8E2D6] dark:border-[#23302D]">
            <div>
              <h3 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                {editingGroupId
                  ? 'تعديل مجموعة الدمج المؤقتة'
                  : 'إنشاء مجموعة دمج اختيارية (مؤقتة للعرض والتحليل فقط)'}
              </h3>
              <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                ابحث بالنمط الإملائي أو العثماني أو اختر من صفوف الجدول أدناه، ثم عاين المجموع قبل الاعتماد. لا تتغير مفاتيح المستودع الأصلية.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancelDraft}
              aria-label="إغلاق لوحة الدمج"
              className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* ضوابط نمط البحث المركزية */}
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

          {/* نموذج البحث عن صيغ لإدخالها في المجموعة */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQueryInput}
                onChange={e => setSearchQueryInput(e.target.value)}
                placeholder="ابحث عن صيغ لإضافتها للمجموعة (مثال: الله)..."
                className="w-full pr-8 pl-3 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
              />
            </div>
            <button
              type="submit"
              disabled={!searchQueryInput.trim()}
              className="px-3 py-1.5 rounded-[5px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              بحث عن الصيغ
            </button>
          </form>

          {/* نتائج البحث لاختيار الصيغ منها */}
          {formSearchResult && (
            <div className="space-y-2 rounded-[5px] border border-[#E8E2D6] dark:border-[#23302D] bg-[#FAF8F2] dark:bg-[#172322] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[#53605E] dark:text-[#B7C1BC]">
                  الصيغ المطابقة لـ «{submittedSearchQuery}» (
                  {formSearchResult.entries.length.toLocaleString('en-US')}):
                </span>
                {formSearchResult.entries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectAllSearchHits}
                    className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                  >
                    إضافة جميع النتائج للمعاينة
                  </button>
                )}
              </div>

              {formSearchResult.entries.length === 0 ? (
                <div className="text-[11px] text-[#7B8885]">
                  لا توجد صيغ مطابقة في هذا المستوى والنمط.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                  {formSearchResult.entries.slice(0, 60).map(entry => {
                    const selected = draftKeySet.has(entry.key);
                    const claimedElsewhere = keysClaimedByOtherGroups.has(entry.key);
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        disabled={claimedElsewhere}
                        onClick={() => toggleDraftKey(entry.key)}
                        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] border text-xs transition-colors ${
                          claimedElsewhere
                            ? 'opacity-45 cursor-not-allowed border-[#DED8C9] bg-[#EFECE2]'
                            : selected
                              ? 'border-[#1A5C5C] bg-[#1A5C5C] text-white dark:bg-[#2B7470] cursor-pointer'
                              : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] hover:border-[#1A5C5C] cursor-pointer'
                        }`}
                      >
                        {selected ? (
                          <Check className="w-3 h-3 shrink-0" />
                        ) : (
                          <Plus className="w-3 h-3 shrink-0" />
                        )}
                        <span className="font-quran text-sm">{entry.key}</span>
                        <span className="font-mono tabular-nums text-[10px] opacity-85">
                          ({entry.repositoryTotalCount.toLocaleString('en-US')})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* معاينة الصيغ الداخلة في المجموعة قبل الاعتماد */}
          <div
            className="rounded-[5px] border border-[#DED8C9] dark:border-[#235251] bg-[#FAF8F2]/80 dark:bg-[#172322]/70 p-3 space-y-2.5"
            data-testid="top-words-group-preview"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                معاينة المجموعة قبل الاعتماد ({draftPreview.membersCount.toLocaleString('en-US')} صيغة)
              </span>
              <span className="font-mono tabular-nums text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                المجموع المتوقع: {draftPreview.totalCount.toLocaleString('en-US')} (
                {draftPreview.sharePercent.toFixed(2)}%)
              </span>
            </div>

            <input
              type="text"
              value={draftLabel}
              onChange={e => setDraftLabel(e.target.value)}
              placeholder="اسم المجموعة في الجدول (اختياري، مثل: صيغ لفظ الجلالة المختارة)..."
              className="w-full px-2.5 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#0F1419] dark:text-[#F4F0E7]"
            />

            {draftPreview.membersCount === 0 ? (
              <div className="text-[11px] text-[#7B8885]">
                اختر صيغةً أو أكثر من نتائج البحث أعلاه أو عبر زر «+ للمجموعة» في الجدول لمعاينة مجموعها.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {draftPreview.members.map(m => (
                  <span
                    key={m.key}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs"
                  >
                    <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      {m.key}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#1A5C5C] dark:text-[#C5A16A]">
                      {m.count.toLocaleString('en-US')}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleDraftKey(m.key)}
                      aria-label={`استبعاد ${m.key}`}
                      className="text-rose-700 dark:text-rose-400 hover:opacity-80 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCancelDraft}
                className="px-3 py-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-semibold text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={draftPreview.membersCount === 0}
                onClick={handleCommitDraftGroup}
                className="px-3 py-1.5 rounded-[5px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {editingGroupId ? 'حفظ تعديل المجموعة' : 'اعتماد الدمج في الجدول'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* شريط المجموعات المعتمدة حالياً مع خيار التعديل أو الفصل السريع */}
      {customGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
            المجموعات المنشأة:
          </span>
          {customGroups.map(grp => {
            const preview = previewCustomFormGroup(
              activeRepository,
              grp.label,
              grp.memberKeys
            );
            return (
              <span
                key={grp.id}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#235251] bg-[#FFFFFF] dark:bg-[#121C1B]"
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
                  title="تعديل صيغ المجموعة"
                  className="text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveCustomGroup(grp.id)}
                  title="فصل المجموعة وإلغاء دمجها"
                  className="text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  <Unlink2 className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* جدول أكثر الكلمات تكراراً */}
      <div className="overflow-x-auto border border-[#E8E2D6] dark:border-[#23302D] rounded-[6px]">
        <table className="w-full text-right border-collapse text-xs">
          <thead className="bg-[#F1ECE0] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#23302D] text-[#53605E] dark:text-[#B7C1BC]">
            <tr>
              <th className="py-2 px-3 font-semibold">#</th>
              <th className="py-2 px-3 font-semibold">
                {breakdownMode === 'raw_forms' && !groupingEnabled
                  ? 'الصيغة القرآنية الأصلية'
                  : 'المفتاح الإحصائي'}
              </th>
              <th className="py-2 px-3 font-semibold">التكرار</th>
              <th className="py-2 px-3 font-semibold">النسبة</th>
              <th className="py-2 px-3 font-semibold">
                {breakdownMode === 'raw_forms' && !groupingEnabled
                  ? 'المفتاح المرتبط'
                  : 'أبرز صيغة قرآنية'}
              </th>
              <th className="py-2 px-3 font-semibold">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
            {displayRows.map((row, idx) => {
              const isExpanded = !!expandedGroupIds[row.rowId];
              const isInDraft = !row.isCustomGroup && draftKeySet.has(row.sourceRecordKey);
              const claimedElsewhere =
                !row.isCustomGroup && keysClaimedByOtherGroups.has(row.sourceRecordKey);

              return (
                <React.Fragment key={row.rowId}>
                  <tr
                    className={
                      row.isCustomGroup
                        ? 'bg-[#E8F1EF]/55 dark:bg-[#183130]/70 hover:bg-[#E8F1EF] dark:hover:bg-[#183130]'
                        : 'hover:bg-[#FAF7EF] dark:hover:bg-[#1F2E2D]/50'
                    }
                  >
                    <td className="py-2 px-3 font-mono tabular-nums text-[#7B8885]">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-quran text-base text-[#0F1419] dark:text-[#F4F0E7]">
                          {row.displayKey}
                        </span>
                        {row.isCustomGroup && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedGroupIds(prev => ({
                                ...prev,
                                [row.rowId]: !isExpanded,
                              }))
                            }
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[4px] bg-[#1A5C5C]/12 dark:bg-[#C5A16A]/15 text-[10px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] cursor-pointer"
                          >
                            <span>مجموعة ({row.members.length} صيغ)</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      {row.count.toLocaleString('en-US')}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                      {row.sharePercent.toFixed(2)}%
                    </td>
                    <td className="py-2 px-3 font-quran text-sm text-[#53605E] dark:text-[#B7C1BC]">
                      {row.primaryRawForm}
                    </td>
                    <td className="py-2 px-3">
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
                              onClick={() => onInspectWord(row.sourceRecordKey)}
                              className="text-xs font-semibold text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                            >
                              المواضع والعلاقات
                            </button>
                            {isBuilderOpen &&
                              breakdownMode === 'repository_keys' &&
                              !claimedElsewhere && (
                                <button
                                  type="button"
                                  onClick={() => toggleDraftKey(row.sourceRecordKey)}
                                  className="text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:underline cursor-pointer"
                                >
                                  {isInDraft ? '✓ بالمعاينة' : '+ للمجموعة'}
                                </button>
                              )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* تفاصيل الصيغ الأصلية المكونة للمجموعة عند التوسيع */}
                  {row.isCustomGroup && isExpanded && (
                    <tr className="bg-[#FAF8F2] dark:bg-[#121C1B]/80">
                      <td colSpan={6} className="py-2 px-4">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="font-semibold text-[#53605E] dark:text-[#B7C1BC]">
                            الصيغ الأصلية وتكراراتها الحقيقية (دون حذف من المستودع):
                          </span>
                          {row.members.map(m => (
                            <button
                              key={m.key}
                              type="button"
                              onClick={() => onInspectWord(m.key)}
                              className="inline-flex items-baseline gap-1 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] hover:border-[#1A5C5C] cursor-pointer"
                            >
                              <span className="font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                                {m.key}
                              </span>
                              <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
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
