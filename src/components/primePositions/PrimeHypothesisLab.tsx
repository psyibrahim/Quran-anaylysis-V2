import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  FlaskConical,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  assessHierarchicalRepetition,
  assessHypothesisIntegrity,
  assessSmallSampleSensitivity,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  deleteSavedHypothesisEntryWithResult,
  describeEvaluationDenominator,
  evaluateHypothesis,
  formatHypothesisStatement,
  getPropertiesForElementKind,
  HYPOTHESIS_OPERATORS,
  HypothesisCondition,
  HypothesisConditionOperator,
  HypothesisDefinition,
  HypothesisEvaluationResult,
  HypothesisIntegrityStatus,
  loadSavedHypothesesDetailed,
  normalizeSmallSampleThreshold,
  NumericPropertyKey,
  PrimeCoordinateMode,
  PrimeElementKind,
  PrimeScope,
  SavedHypothesisEntry,
  saveHypothesisEntryWithResult,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ResearchButton } from '../ui/ResearchButton';
import { PaginationBar } from './PaginationBar';
import { BaselineComparisonPanel } from './BaselineComparisonPanel';

interface PrimeHypothesisLabProps {
  index: QuranicPositionIndex;
  activeMushafLabel: string;
  activeProfileId: string;
  activeProfileName: string;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
  elementKind?: PrimeElementKind;
  onElementKindChange?: (kind: PrimeElementKind) => void;
  scope?: PrimeScope;
  onScopeChange?: (scope: PrimeScope) => void;
  surahNumber?: number;
  onSurahChange?: (surahNumber: number) => void;
  coordinateMode?: PrimeCoordinateMode;
  onCoordinateModeChange?: (mode: PrimeCoordinateMode) => void;
  onlyPrimePositioned?: boolean;
  onOnlyPrimePositionedChange?: (onlyPrime: boolean) => void;
  draft?: HypothesisDefinition;
  onDraftChange?: React.Dispatch<React.SetStateAction<HypothesisDefinition>>;
  committed?: HypothesisDefinition;
  onCommittedChange?: React.Dispatch<React.SetStateAction<HypothesisDefinition>>;
  caseTab?: 'matched' | 'failed';
  onCaseTabChange?: (tab: 'matched' | 'failed') => void;
  page?: number;
  onPageChange?: (page: number) => void;
  showBaselineComparison?: boolean;
  onShowBaselineComparisonChange?: (show: boolean) => void;
  smallSampleThreshold?: number;
  onSmallSampleThresholdChange?: (threshold: number) => void;
  hideSidebarControls?: boolean;
  initialHypothesis?: HypothesisDefinition;
  defaultShowBaselineComparison?: boolean;
  initialSmallSampleThreshold?: number;
}

const PAGE_SIZE = 20;

function createConditionId(): string {
  return `cond_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getIntegrityToneClasses(status: HypothesisIntegrityStatus): string {
  switch (status) {
    case 'independent':
      return 'border-[#15803D]/35 bg-[#15803D]/8 text-[#15803D] dark:text-[#22C55E]';
    case 'prefilter_circular':
      return 'border-[#B45309]/45 bg-[#FEF3C7]/60 dark:bg-[#78350F]/25 text-[#92400E] dark:text-[#FBBF24]';
    case 'tautological':
      return 'border-[#BE123C]/40 bg-[#FFE4E6]/55 dark:bg-[#881337]/25 text-[#9F1239] dark:text-[#FDA4AF]';
    case 'invalid_input':
      return 'border-[#BE123C]/55 bg-[#FFE4E6]/75 dark:bg-[#881337]/35 text-[#9F1239] dark:text-[#FDA4AF]';
  }
}

export type PersistenceFeedback = {
  kind: 'save_success' | 'save_error' | 'delete_success' | 'delete_error';
  message: string;
};

export function buildSavedHypothesisEntry(params: {
  index: QuranicPositionIndex;
  hypothesis: HypothesisDefinition;
  evaluated: HypothesisEvaluationResult;
  activeMushafLabel: string;
  activeProfileId: string;
  activeProfileName: string;
  savedAt?: string;
}): SavedHypothesisEntry {
  const {
    index,
    hypothesis,
    evaluated,
    activeMushafLabel,
    activeProfileId,
    activeProfileName,
    savedAt,
  } = params;
  const nowIso = savedAt ?? new Date().toISOString();
  const surahBounds =
    hypothesis.scope === 'surah'
      ? index.getSurahBounds(hypothesis.surahNumber ?? 1)
      : undefined;

  return {
    hypothesis: {
      ...hypothesis,
      title: hypothesis.title.trim() || evaluated.statementText.slice(0, 72),
    },
    savedAt: nowIso,
    lastRun: {
      mushafType: activeMushafLabel,
      mushafId: index.mushafType,
      profileId: activeProfileId,
      profileName: activeProfileName,
      ...(surahBounds ? { surahName: formatSurahName(surahBounds.surahName) } : {}),
      statementText: evaluated.statementText,
      integrityStatus: evaluated.integrity.status,
      integrityLabel: evaluated.integrity.label,
      totalEvaluated: evaluated.totalEvaluated,
      matchedCount: evaluated.matchedCount,
      failedCount: evaluated.failedCount,
      matchRate: evaluated.matchRate,
      executedAt: nowIso,
    },
  };
}

export function performSaveHypothesis(
  entry: SavedHypothesisEntry,
  currentSavedList: SavedHypothesisEntry[]
): { ok: boolean; entries: SavedHypothesisEntry[]; feedback: PersistenceFeedback } {
  const res = saveHypothesisEntryWithResult(entry);
  if (!res.ok) {
    return {
      ok: false,
      entries: currentSavedList,
      feedback: {
        kind: 'save_error',
        message: res.errorMessage || 'تعذر حفظ الفرضية في التخزين المحلي.',
      },
    };
  }
  return {
    ok: true,
    entries: res.entries,
    feedback: {
      kind: 'save_success',
      message: 'تم حفظ الفرضية ونتائج تشغيلها وسياقها بنجاح.',
    },
  };
}

export function performDeleteHypothesis(
  id: string,
  currentSavedList: SavedHypothesisEntry[]
): { ok: boolean; entries: SavedHypothesisEntry[]; feedback: PersistenceFeedback } {
  const res = deleteSavedHypothesisEntryWithResult(id);
  if (!res.ok) {
    return {
      ok: false,
      entries: currentSavedList,
      feedback: {
        kind: 'delete_error',
        message: res.errorMessage || 'تعذر حذف الفرضية من السجل؛ بقي السجل كما هو.',
      },
    };
  }
  return {
    ok: true,
    entries: res.entries,
    feedback: {
      kind: 'delete_success',
      message: 'تم حذف الفرضية من السجل بنجاح.',
    },
  };
}

function areHypothesisConfigsEqual(a: HypothesisDefinition, b: HypothesisDefinition): boolean {
  if (
    a.elementKind !== b.elementKind ||
    a.scope !== b.scope ||
    a.coordinateMode !== b.coordinateMode ||
    a.onlyPrimePositioned !== b.onlyPrimePositioned ||
    a.logicalOperator !== b.logicalOperator ||
    a.conditions.length !== b.conditions.length
  ) {
    return false;
  }
  if (a.scope === 'surah' && (a.surahNumber ?? 1) !== (b.surahNumber ?? 1)) {
    return false;
  }
  for (let i = 0; i < a.conditions.length; i++) {
    const ca = a.conditions[i];
    const cb = b.conditions[i];
    if (
      ca.id !== cb.id ||
      ca.property !== cb.property ||
      ca.operator !== cb.operator ||
      !Object.is(ca.targetValue, cb.targetValue) ||
      !Object.is(ca.divisor, cb.divisor) ||
      ca.targetProperty !== cb.targetProperty
    ) {
      return false;
    }
  }
  return true;
}

export function createInitialHypothesis(): HypothesisDefinition {
  return {
    id: `hyp_${Date.now()}`,
    title: 'أولية عدد حروف الكلمة عند أولية موضعها المحلي',
    elementKind: 'word',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    logicalOperator: 'AND',
    conditions: [
      {
        id: 'cond_default_1',
        property: 'word_char_count',
        operator: 'is_prime',
      },
    ],
  };
}

export function cloneHypothesisDefinition(hyp: HypothesisDefinition): HypothesisDefinition {
  return {
    ...hyp,
    conditions: hyp.conditions.map((c) => ({ ...c })),
  };
}

export function updateHypothesisElementKind(
  prev: HypothesisDefinition,
  kind: PrimeElementKind
): HypothesisDefinition {
  const props = getPropertiesForElementKind(kind);
  const validKeys = new Set(props.map((p) => p.key));
  const fallbackProp = props[0].key;
  return {
    ...prev,
    elementKind: kind,
    conditions: prev.conditions.map((c) => {
      const nextProp = validKeys.has(c.property) ? c.property : fallbackProp;
      const rawTarget =
        c.targetProperty && validKeys.has(c.targetProperty)
          ? c.targetProperty
          : fallbackProp;
      const distinctTarget =
        rawTarget === nextProp
          ? props.find((p) => p.key !== nextProp)?.key ?? rawTarget
          : rawTarget;
      return {
        ...c,
        property: nextProp,
        ...(c.operator === 'eq_property' || c.targetProperty !== undefined
          ? { targetProperty: distinctTarget }
          : {}),
      };
    }),
  };
}

export const PrimeHypothesisLab: React.FC<PrimeHypothesisLabProps> = ({
  index,
  activeMushafLabel,
  activeProfileId,
  activeProfileName,
  onOpenInReader,
  elementKind: controlledElementKind,
  onElementKindChange,
  scope: controlledScope,
  onScopeChange,
  surahNumber: controlledSurahNumber,
  onSurahChange,
  coordinateMode: controlledCoordinateMode,
  onCoordinateModeChange,
  onlyPrimePositioned: controlledOnlyPrime,
  onOnlyPrimePositionedChange,
  draft: controlledDraft,
  onDraftChange,
  committed: controlledCommitted,
  onCommittedChange,
  caseTab: controlledCaseTab,
  onCaseTabChange,
  page: controlledPage,
  onPageChange,
  showBaselineComparison: controlledShowBaselineComparison,
  onShowBaselineComparisonChange,
  smallSampleThreshold: controlledSmallSampleThreshold,
  onSmallSampleThresholdChange,
  hideSidebarControls = false,
  initialHypothesis,
  defaultShowBaselineComparison = true,
  initialSmallSampleThreshold,
}) => {
  const [internalDraft, setInternalDraft] = useState<HypothesisDefinition>(
    () => initialHypothesis ?? createInitialHypothesis()
  );
  const draft = controlledDraft ?? internalDraft;
  const setDraft = onDraftChange ?? setInternalDraft;

  const [internalCommitted, setInternalCommitted] = useState<HypothesisDefinition>(
    () => initialHypothesis ?? createInitialHypothesis()
  );
  const committed = controlledCommitted ?? internalCommitted;
  const setCommitted = onCommittedChange ?? setInternalCommitted;

  const [initialLoadReport] = useState(() => loadSavedHypothesesDetailed());
  const [savedList, setSavedList] = useState<SavedHypothesisEntry[]>(initialLoadReport.entries);
  const [loadNotice, setLoadNotice] = useState<string | null>(initialLoadReport.errorMessage ?? null);

  const [internalCaseTab, setInternalCaseTab] = useState<'matched' | 'failed'>('matched');
  const caseTab = controlledCaseTab ?? internalCaseTab;
  const setCaseTab = onCaseTabChange ?? setInternalCaseTab;

  const [internalPage, setInternalPage] = useState(1);
  const page = controlledPage ?? internalPage;
  const setPage = onPageChange ?? setInternalPage;

  const [internalShowBaselineComparison, setInternalShowBaselineComparison] = useState<boolean>(
    defaultShowBaselineComparison
  );
  const showBaselineComparison =
    controlledShowBaselineComparison ?? internalShowBaselineComparison;
  const setShowBaselineComparison =
    onShowBaselineComparisonChange ?? setInternalShowBaselineComparison;

  const [internalSmallSampleThreshold, setInternalSmallSampleThreshold] = useState<number>(() =>
    normalizeSmallSampleThreshold(initialSmallSampleThreshold)
  );
  const smallSampleThreshold =
    controlledSmallSampleThreshold ?? internalSmallSampleThreshold;
  const setSmallSampleThreshold =
    onSmallSampleThresholdChange ?? setInternalSmallSampleThreshold;

  const [persistenceFeedback, setPersistenceFeedback] = useState<PersistenceFeedback | null>(null);

  // Sync sidebar-controlled target parameters into draft when provided without controlledDraft
  useEffect(() => {
    if (
      controlledDraft !== undefined ||
      (controlledElementKind === undefined &&
        controlledScope === undefined &&
        controlledSurahNumber === undefined &&
        controlledCoordinateMode === undefined &&
        controlledOnlyPrime === undefined)
    ) {
      return;
    }
    setDraft((prev) => {
      const nextKind = controlledElementKind ?? prev.elementKind;
      const props = getPropertiesForElementKind(nextKind);
      const validKeys = new Set(props.map((p) => p.key));
      const fallbackProp = props[0].key;
      return {
        ...prev,
        elementKind: nextKind,
        scope: controlledScope ?? prev.scope,
        surahNumber: controlledSurahNumber ?? prev.surahNumber,
        coordinateMode: controlledCoordinateMode ?? prev.coordinateMode,
        onlyPrimePositioned: controlledOnlyPrime ?? prev.onlyPrimePositioned,
        conditions:
          nextKind !== prev.elementKind
            ? prev.conditions.map((c) => ({
                ...c,
                property: validKeys.has(c.property) ? c.property : fallbackProp,
                targetProperty:
                  c.targetProperty && validKeys.has(c.targetProperty)
                    ? c.targetProperty
                    : fallbackProp,
              }))
            : prev.conditions,
      };
    });
  }, [
    controlledDraft,
    controlledElementKind,
    controlledScope,
    controlledSurahNumber,
    controlledCoordinateMode,
    controlledOnlyPrime,
  ]);

  const availableProps = useMemo(
    () => getPropertiesForElementKind(draft.elementKind),
    [draft.elementKind]
  );

  const previewStatement = useMemo(
    () =>
      formatHypothesisStatement(draft, (num) => {
        const b = index.getSurahBounds(num);
        return b ? formatSurahName(b.surahName) : `سورة ${num}`;
      }),
    [draft, index]
  );

  const draftIntegrity = useMemo(() => assessHypothesisIntegrity(draft), [draft]);
  const hasPendingChanges = useMemo(
    () => !areHypothesisConfigsEqual(draft, committed),
    [draft, committed]
  );

  const prevPaginationDepsRef = useRef({ caseTab, committed, index });
  useEffect(() => {
    const prev = prevPaginationDepsRef.current;
    if (
      prev.caseTab !== caseTab ||
      prev.committed !== committed ||
      prev.index !== index
    ) {
      prevPaginationDepsRef.current = { caseTab, committed, index };
      setPage(1);
    }
  }, [caseTab, committed, index]);

  const requestedOffset = (page - 1) * PAGE_SIZE;

  const result: HypothesisEvaluationResult = useMemo(
    () =>
      evaluateHypothesis(index, committed, {
        collectBucket: caseTab,
        offset: requestedOffset,
        limit: PAGE_SIZE,
        includeContextSnippet: false,
      }),
    [index, committed, caseTab, requestedOffset]
  );

  const baselineComparison = useMemo(() => {
    if (!showBaselineComparison || !committed.onlyPrimePositioned) {
      return undefined;
    }
    return evaluateHypothesis(index, committed, {
      collectBucket: 'none',
      includeBaselineComparison: true,
    }).baselineComparison;
  }, [index, committed, showBaselineComparison]);

  const denomInfo = useMemo(
    () =>
      describeEvaluationDenominator({
        onlyPrimePositioned: committed.onlyPrimePositioned,
        totalCount: result.totalEvaluated,
        matchedCount: result.matchedCount,
        rate: result.matchRate,
      }),
    [committed.onlyPrimePositioned, result.totalEvaluated, result.matchedCount, result.matchRate]
  );

  const smallSampleAssessment = useMemo(
    () =>
      result.integrity.status === 'invalid_input'
        ? null
        : assessSmallSampleSensitivity(
            result.totalEvaluated,
            smallSampleThreshold,
            denomInfo.denominatorLabel
          ),
    [result.integrity.status, result.totalEvaluated, smallSampleThreshold, denomInfo.denominatorLabel]
  );

  const hierarchyAssessment = useMemo(() => {
    if (result.integrity.status === 'invalid_input') return null;
    const usedProps: NumericPropertyKey[] = [];
    for (const c of committed.conditions) {
      usedProps.push(c.property);
      if (c.operator === 'eq_property' && c.targetProperty) {
        usedProps.push(c.targetProperty);
      }
    }
    return assessHierarchicalRepetition(committed.elementKind, usedProps);
  }, [result.integrity.status, committed]);

  const handleElementKindChange = (kind: PrimeElementKind) => {
    onElementKindChange?.(kind);
    setDraft((prev) => updateHypothesisElementKind(prev, kind));
  };

  const handleAddCondition = () => {
    const props = getPropertiesForElementKind(draft.elementKind);
    const newCond: HypothesisCondition = {
      id: createConditionId(),
      property: props[0].key,
      operator: 'is_prime',
    };
    setDraft((prev) => ({
      ...prev,
      conditions: [...prev.conditions, newCond],
    }));
  };

  const handleUpdateCondition = (id: string, patch: Partial<HypothesisCondition>) => {
    setDraft((prev) => {
      const props = getPropertiesForElementKind(prev.elementKind);
      return {
        ...prev,
        conditions: prev.conditions.map((c) => {
          if (c.id !== id) return c;
          const next = { ...c, ...patch };
          if (patch.operator !== undefined) {
            const opMeta = HYPOTHESIS_OPERATORS.find((o) => o.value === patch.operator);
            if (opMeta?.needsDivisor && !('divisor' in patch) && next.divisor === undefined) {
              next.divisor = 2;
            }
            if (opMeta?.needsTargetValue && !('targetValue' in patch) && next.targetValue === undefined) {
              next.targetValue = 0;
            }
          }
          if (next.operator === 'eq_property') {
            const currentTarget = next.targetProperty ?? next.property;
            if (currentTarget === next.property) {
              const alt = props.find((p) => p.key !== next.property);
              if (alt) {
                next.targetProperty = alt.key;
              }
            }
          }
          return next;
        }),
      };
    });
  };

  const handleRemoveCondition = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      conditions:
        prev.conditions.length > 1
          ? prev.conditions.filter((c) => c.id !== id)
          : prev.conditions,
    }));
  };

  const handleRunDraft = () => {
    setCommitted({
      ...cloneHypothesisDefinition(draft),
      surahNumber: draft.scope === 'surah' ? (draft.surahNumber ?? 1) : undefined,
    });
    setPage(1);
  };

  const handleSaveHypothesis = () => {
    const evaluated = evaluateHypothesis(index, draft, { collectBucket: 'none' });
    setCommitted(cloneHypothesisDefinition(draft));
    const entry = buildSavedHypothesisEntry({
      index,
      hypothesis: draft,
      evaluated,
      activeMushafLabel,
      activeProfileId,
      activeProfileName,
    });
    const outcome = performSaveHypothesis(entry, savedList);
    setSavedList(outcome.entries);
    setPersistenceFeedback(outcome.feedback);
    if (outcome.ok) setLoadNotice(null);
  };

  const syncSidebarFromHypothesis = (hyp: HypothesisDefinition) => {
    onElementKindChange?.(hyp.elementKind);
    onScopeChange?.(hyp.scope);
    if (hyp.surahNumber !== undefined) onSurahChange?.(hyp.surahNumber);
    onCoordinateModeChange?.(hyp.coordinateMode);
    onOnlyPrimePositionedChange?.(hyp.onlyPrimePositioned);
  };

  const handleRetestSaved = (entry: SavedHypothesisEntry) => {
    const hyp = cloneHypothesisDefinition(entry.hypothesis);
    syncSidebarFromHypothesis(hyp);
    setDraft(hyp);
    setCommitted(cloneHypothesisDefinition(hyp));
    const evaluated = evaluateHypothesis(index, hyp, { collectBucket: 'none' });
    const updatedEntry = buildSavedHypothesisEntry({
      index,
      hypothesis: hyp,
      evaluated,
      activeMushafLabel,
      activeProfileId,
      activeProfileName,
      savedAt: entry.savedAt || new Date().toISOString(),
    });
    const outcome = performSaveHypothesis(updatedEntry, savedList);
    setSavedList(outcome.entries);
    setPersistenceFeedback(outcome.feedback);
    if (outcome.ok) setLoadNotice(null);
    setPage(1);
  };

  const handleDeleteSaved = (id: string) => {
    const outcome = performDeleteHypothesis(id, savedList);
    setSavedList(outcome.entries);
    setPersistenceFeedback(outcome.feedback);
    if (outcome.ok) setLoadNotice(null);
  };

  const activeTotalCount = caseTab === 'matched' ? result.matchedCount : result.failedCount;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedCases = caseTab === 'matched' ? result.matchedCases : result.failedCases;

  const isWarsh = index.mushafType === 'madani';
  const quranFontClass = isWarsh ? 'font-quran-warsh' : 'font-quran-hafs';

  return (
    <div className="space-y-4">
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        <div className="px-4 py-4 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 className="text-lg font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
              مختبر الفرضيات العددية
            </h2>
            <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
              بناء فرضيات مركبة بشروط رياضية متعددة واختبارها بدقة مع عرض الحالات المحققة والحالات المخالفة دون إخفاء
            </p>
          </div>
          <span
            data-testid="hypothesis-result-badge"
            className={`text-xs font-mono tabular-nums px-2.5 py-1 rounded-[4px] border font-bold shrink-0 ${
              result.integrity.isIndependentDiscovery
                ? 'border-[#C5A16A]/50 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A]'
                : getIntegrityToneClasses(result.integrity.status)
            }`}
          >
            {result.integrity.status === 'invalid_input'
              ? result.integrity.label
              : !denomInfo.hasElements
                ? `${
                    result.integrity.isIndependentDiscovery
                      ? 'فرضية مستقلة منطقياً'
                      : result.integrity.label
                  } · غير متاح — لا توجد عناصر كافية للحساب (المقام = 0)`
                : result.integrity.isIndependentDiscovery
                  ? `فرضية مستقلة منطقياً · ${result.matchRate.toFixed(2)}% مطابقة (${denomInfo.ratioText} ${denomInfo.denominatorShortLabel})`
                  : `${result.integrity.label} (لا يُعد اكتشافاً مستقلاً · ${denomInfo.ratioText} ${denomInfo.denominatorShortLabel})`}
          </span>
        </div>

        {/* Title & Scope Controls */}
        <div className="px-4 py-4 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC] mb-1">
              عنوان الفرضية (اختياري عند الحفظ):
            </label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="مثال: الكلمات ذات المواضع الأولية داخل السورة يكون عدد حروفها أولياً"
              className="w-full px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
            />
          </div>

          {!hideSidebarControls && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5 min-w-0">
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">نوع العنصر:</label>
                <SegmentedControl<PrimeElementKind>
                  size="sm"
                  fullWidth
                  value={draft.elementKind}
                  onChange={handleElementKindChange}
                  options={[
                    { value: 'surah', label: 'سورة' },
                    { value: 'verse', label: 'آية' },
                    { value: 'word', label: 'كلمة' },
                    { value: 'letter', label: 'حرف' },
                  ]}
                />
              </div>

              <div className="space-y-1.5 min-w-0">
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">نطاق الاختبار:</label>
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl<PrimeScope>
                    size="sm"
                    value={draft.scope}
                    onChange={(val) => setDraft((prev) => ({ ...prev, scope: val }))}
                    options={[
                      { value: 'quran', label: 'القرآن كاملاً' },
                      { value: 'surah', label: 'سورة محددة' },
                    ]}
                  />
                  {draft.scope === 'surah' && (
                    <select
                      value={draft.surahNumber ?? 1}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, surahNumber: parseInt(e.target.value, 10) }))
                      }
                      className="w-full sm:w-auto sm:flex-1 max-w-full px-2 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7]"
                    >
                      {index.surahBounds.map((b) => (
                        <option key={b.surahNumber} value={b.surahNumber}>
                          {b.surahNumber}. {formatSurahName(b.surahName)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">نوع الموضع والتصفية:</label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <SegmentedControl<PrimeCoordinateMode>
                    size="sm"
                    value={draft.coordinateMode}
                    onChange={(val) => setDraft((prev) => ({ ...prev, coordinateMode: val }))}
                    options={[
                      { value: 'local', label: 'محلي' },
                      { value: 'global', label: 'عام' },
                    ]}
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.onlyPrimePositioned}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, onlyPrimePositioned: e.target.checked }))
                      }
                      className="accent-[#1A5C5C]"
                    />
                    <span>ذات موضع أولي فقط</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Multi-Condition Builder Band */}
        <div className="px-4 py-4 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]">
              الشروط الرياضية للفرضية ({draft.conditions.length}):
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">الربط المنطقي:</span>
              <SegmentedControl<'AND' | 'OR'>
                size="sm"
                value={draft.logicalOperator}
                onChange={(val) => setDraft((prev) => ({ ...prev, logicalOperator: val }))}
                options={[
                  { value: 'AND', label: 'و (AND)' },
                  { value: 'OR', label: 'أو (OR)' },
                ]}
              />
              <button
                type="button"
                onClick={handleAddCondition}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#FAF8F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] hover:border-[#1A5C5C] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة شرط</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#DED8C9] dark:divide-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
            {draft.conditions.map((cond, idx) => {
              const opDef =
                HYPOTHESIS_OPERATORS.find((o) => o.value === cond.operator) ||
                HYPOTHESIS_OPERATORS[0];
              const isFlaggedCondition = draftIntegrity.affectedConditionIds.includes(cond.id);
              const conditionIssue = draftIntegrity.issues.find((i) => i.conditionId === cond.id);
              return (
                <div
                  key={cond.id}
                  className={`p-2.5 space-y-1.5 ${
                    isFlaggedCondition ? 'bg-[#FEF3C7]/35 dark:bg-[#78350F]/15' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono text-[#4D6260] dark:text-[#8B9B96] w-6">
                      #{idx + 1}
                    </span>

                    <select
                      value={cond.property}
                      onChange={(e) =>
                        handleUpdateCondition(cond.id, {
                          property: e.target.value as NumericPropertyKey,
                        })
                      }
                      className="w-full sm:w-auto sm:flex-1 max-w-full px-2 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7]"
                    >
                      {availableProps.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={cond.operator}
                      onChange={(e) =>
                        handleUpdateCondition(cond.id, {
                          operator: e.target.value as HypothesisConditionOperator,
                        })
                      }
                      className="w-full sm:w-auto max-w-full px-2 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7]"
                    >
                      {HYPOTHESIS_OPERATORS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>

                    {opDef.needsDivisor && (
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">على:</span>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          aria-label="القاسم"
                          value={
                            cond.divisor === undefined || !Number.isFinite(cond.divisor)
                              ? ''
                              : cond.divisor
                          }
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            if (raw === '') {
                              handleUpdateCondition(cond.id, { divisor: undefined });
                            } else {
                              const parsed = Number(raw);
                              handleUpdateCondition(cond.id, {
                                divisor: Number.isFinite(parsed) ? parsed : Number.NaN,
                              });
                            }
                          }}
                          className={`w-20 px-2 py-1.5 rounded-[6px] border bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7] ${
                            conditionIssue?.code === 'invalid_divisor'
                              ? 'border-[#BE123C] dark:border-[#F43F5E]'
                              : 'border-[#DED8C9] dark:border-[#33433F]'
                          }`}
                        />
                      </div>
                    )}

                    {opDef.needsTargetValue && (
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">القيمة:</span>
                        <input
                          type="number"
                          step={1}
                          aria-label="القيمة"
                          value={
                            cond.targetValue === undefined || !Number.isFinite(cond.targetValue)
                              ? ''
                              : cond.targetValue
                          }
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            if (raw === '') {
                              handleUpdateCondition(cond.id, { targetValue: undefined });
                            } else {
                              const parsed = Number(raw);
                              handleUpdateCondition(cond.id, {
                                targetValue: Number.isFinite(parsed) ? parsed : Number.NaN,
                              });
                            }
                          }}
                          className={`w-24 px-2 py-1.5 rounded-[6px] border bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7] ${
                            conditionIssue?.code === 'invalid_target_value'
                              ? 'border-[#BE123C] dark:border-[#F43F5E]'
                              : 'border-[#DED8C9] dark:border-[#33433F]'
                          }`}
                        />
                      </div>
                    )}

                    {opDef.needsTargetProperty && (
                      <select
                        value={
                          cond.targetProperty ??
                          availableProps.find((p) => p.key !== cond.property)?.key ??
                          availableProps[0].key
                        }
                        onChange={(e) =>
                          handleUpdateCondition(cond.id, {
                            targetProperty: e.target.value as NumericPropertyKey,
                          })
                        }
                        className="w-full sm:w-auto sm:flex-1 max-w-full px-2 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs text-[#122B2A] dark:text-[#F4F0E7]"
                      >
                        {availableProps.map((p) => (
                          <option
                            key={p.key}
                            value={p.key}
                            disabled={p.key === cond.property}
                          >
                            {p.key === cond.property
                              ? `${p.label} (نفس الخاصية — غير متاح للمقارنة)`
                              : p.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {draft.conditions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCondition(cond.id)}
                        aria-label="حذف الشرط"
                        className="p-1.5 rounded-[5px] text-[#BE123C] dark:text-[#F43F5E] hover:bg-[#BE123C]/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {conditionIssue && (
                    <p className="text-[11px] text-[#92400E] dark:text-[#FBBF24] pr-8">
                      {conditionIssue.message}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Neutral Statement Preview + Integrity Preview + Actions */}
        <div className="px-4 py-3.5 sm:px-6 space-y-3">
          <div className="text-xs text-[#122B2A] dark:text-[#F4F0E7] leading-relaxed">
            <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0] ml-1">صياغة الفرضية:</span>
            <span>{previewStatement}</span>
          </div>

          {!draftIntegrity.isIndependentDiscovery && (
            <div
              data-testid="draft-integrity-warning"
              className={`px-3 py-2 rounded-[6px] border text-xs flex items-start gap-2 ${getIntegrityToneClasses(
                draftIntegrity.status
              )}`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <div className="font-bold">{draftIntegrity.label}</div>
                <p className="leading-relaxed opacity-95">{draftIntegrity.summary}</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70">
            <div className="flex flex-wrap items-center gap-2">
              <ResearchButton
                variant="primary"
                icon={<Play className="w-3.5 h-3.5" />}
                onClick={handleRunDraft}
              >
                تشغيل اختبار الفرضية
              </ResearchButton>

              <ResearchButton
                variant="gold"
                icon={<Save className="w-3.5 h-3.5" />}
                onClick={handleSaveHypothesis}
              >
                حفظ الفرضية مع النتائج
              </ResearchButton>

              <label className="inline-flex items-center gap-1.5 text-xs text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer px-1">
                <input
                  type="checkbox"
                  data-testid="hypothesis-baseline-toggle"
                  checked={showBaselineComparison}
                  onChange={(e) => setShowBaselineComparison(e.target.checked)}
                  disabled={!draft.onlyPrimePositioned && !committed.onlyPrimePositioned}
                  className="accent-[#1A5C5C]"
                />
                <span className={!draft.onlyPrimePositioned && !committed.onlyPrimePositioned ? 'opacity-60' : ''}>
                  مقارنة مرجعية بخط الأساس (الأولية مقابل غير الأولية)
                </span>
              </label>

              <label
                className="inline-flex items-center gap-1.5 text-[11px] text-[#4D6260] dark:text-[#8B9B96] px-1"
                title={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}
              >
                <span>حد تنبيه العينة التفسيري (≤):</span>
                <input
                  type="number"
                  data-testid="hypothesis-small-sample-threshold-input"
                  min={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.minThreshold}
                  max={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.maxThreshold}
                  step={1}
                  value={smallSampleThreshold}
                  onChange={(e) =>
                    setSmallSampleThreshold(normalizeSmallSampleThreshold(Number(e.target.value)))
                  }
                  className="w-16 px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]"
                />
              </label>

              {persistenceFeedback &&
                (persistenceFeedback.kind === 'save_success' ||
                  persistenceFeedback.kind === 'save_error') && (
                  <span
                    data-testid="hypothesis-save-feedback"
                    role={persistenceFeedback.kind === 'save_error' ? 'alert' : 'status'}
                    className={`text-xs font-bold ${
                      persistenceFeedback.kind === 'save_success'
                        ? 'text-[#15803D] dark:text-[#22C55E]'
                        : 'text-[#BE123C] dark:text-[#F43F5E]'
                    }`}
                  >
                    {persistenceFeedback.message}
                  </span>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
              <span>
                المفحوص ({denomInfo.denominatorShortLabel}):{' '}
                <strong>{result.totalEvaluated.toLocaleString()}</strong>
              </span>
              <span>
                المحققة:{' '}
                <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">
                  {result.matchedCount.toLocaleString()}
                </strong>{' '}
                <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
                  (
                  {result.integrity.status !== 'invalid_input' && denomInfo.hasElements
                    ? `${result.matchRate.toFixed(2)}%`
                    : 'غير متاحة'}
                  )
                </span>
              </span>
              <span>
                المخالفة:{' '}
                <strong className="text-[#8C6B37] dark:text-[#C5A16A]">
                  {result.failedCount.toLocaleString()}
                </strong>
              </span>
            </div>
          </div>

          {hasPendingChanges && (
            <div
              data-testid="hypothesis-pending-changes-notice"
              className="px-3 py-2 rounded-[6px] border border-[#C5A16A]/55 bg-[#F5F2E9] dark:bg-[#121C1B] text-xs text-[#8C6B37] dark:text-[#C5A16A]"
            >
              توجد تعديلات في إعدادات الفرضية أو نطاقها لم تُطبَّق بعد؛ النتائج المعروضة أدناه تخص التشغيل السابق حتى تضغط «تشغيل اختبار الفرضية».
            </div>
          )}
        </div>
      </section>

      {/* Evaluation Cases (Exposes BOTH Matched AND Failed / Counterexamples) */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        <div className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-[#122B2A] dark:text-[#F4F0E7]">
              <FlaskConical className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <span>نتائج التحقق العددي</span>
            </div>
            <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC] mt-0.5">
              {result.statementText}
            </p>
          </div>

          <SegmentedControl<'matched' | 'failed'>
            size="sm"
            value={caseTab}
            onChange={setCaseTab}
            options={[
              {
                value: 'matched',
                label: 'الحالات المحققة',
                count: result.matchedCount.toLocaleString(),
              },
              {
                value: 'failed',
                label: 'الحالات المخالفة (الاستثناءات)',
                count: result.failedCount.toLocaleString(),
              },
            ]}
          />
        </div>

        {/* Methodological Integrity Classification Strip */}
        <div
          data-testid="hypothesis-integrity-banner"
          className={`px-4 py-3 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] text-xs flex items-start gap-2.5 ${getIntegrityToneClasses(
            result.integrity.status
          )}`}
        >
          {result.integrity.isIndependentDiscovery ? (
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0">
            <div className="font-bold">
              حالة الفرضية: {result.integrity.label}
              {result.integrity.status === 'invalid_input'
                ? ' — يرجى تصحيح المدخلات غير الصالحة'
                : !denomInfo.hasElements
                  ? ` — النسبة غير متاحة (المقام = 0 ${denomInfo.denominatorShortLabel})`
                  : result.integrity.isIndependentDiscovery
                    ? ` (${result.matchRate.toFixed(2)}% مطابقة — ${result.matchedCount.toLocaleString()} من ${result.totalEvaluated.toLocaleString()} ${denomInfo.denominatorShortLabel})`
                    : ` (${result.matchedCount.toLocaleString()} من ${result.totalEvaluated.toLocaleString()} ${denomInfo.denominatorShortLabel} — النتيجة غير معتبرة اكتشافاً مستقلاً)`}
            </div>
            {result.integrity.issues.length > 0 ? (
              <ul className="space-y-0.5 list-disc pr-4 opacity-95">
                {result.integrity.issues.map((issue, idx) => (
                  <li key={`${issue.code}-${idx}`}>{issue.message}</li>
                ))}
              </ul>
            ) : (
              <p className="opacity-90">{result.integrity.summary}</p>
            )}
          </div>
        </div>

        {smallSampleAssessment?.isSmallSample && smallSampleAssessment.warningMessage && (
          <div
            data-testid="hypothesis-small-sample-warning"
            className="px-4 py-3 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70 text-xs text-[#122B2A] dark:text-[#F4F0E7] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#8C6B37] dark:text-[#C5A16A]" />
            <div className="space-y-1 min-w-0">
              <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                تنبيه حساسية العينة الصغيرة (المقام = {result.totalEvaluated.toLocaleString()}{' '}
                {denomInfo.denominatorShortLabel})
              </div>
              <p className="leading-relaxed text-[#162E2D] dark:text-[#B7C1BC]">
                {smallSampleAssessment.warningMessage}
              </p>
              <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
                {smallSampleAssessment.rationale}
              </p>
            </div>
          </div>
        )}

        {hierarchyAssessment?.hasInheritedProperties && hierarchyAssessment.warningMessage && (
          <div
            data-testid="hypothesis-hierarchy-warning"
            className="px-4 py-3 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#14201F] text-xs text-[#122B2A] dark:text-[#F4F0E7] flex items-start gap-2.5"
          >
            <Layers className="w-4 h-4 shrink-0 mt-0.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
            <div className="space-y-1 min-w-0">
              <div className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                {hierarchyAssessment.warningTitle}
              </div>
              <p className="leading-relaxed text-[#162E2D] dark:text-[#B7C1BC]">
                {hierarchyAssessment.warningMessage}
              </p>
            </div>
          </div>
        )}

        {baselineComparison && (
          <BaselineComparisonPanel
            comparison={baselineComparison}
            testId="hypothesis-baseline-comparison"
            subjectLabel="الفرضية"
            smallSampleThreshold={smallSampleThreshold}
          />
        )}

        {pagedCases.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#162E2D] dark:text-[#B7C1BC]">
            لا توجد حالات في هذا القسم ({caseTab === 'matched' ? 'المحققة' : 'المخالفة'}).
          </div>
        ) : (
          <div className="divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70">
            {pagedCases.map((rec, idx) => (
              <div
                key={`${rec.globalPosition}-${idx}`}
                className="px-4 py-3.5 sm:px-6 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className={`${quranFontClass} text-lg text-[#122B2A] dark:text-[#F4F0E7]`}>
                      {rec.displayText}
                    </span>
                    <span className="text-[#C5A16A]">·</span>
                    <span className="font-bold text-[#162E2D] dark:text-[#B7C1BC]">
                      {formatSurahName(rec.surahName)}
                      {rec.verseNumber ? ` (${rec.verseNumber})` : ''}
                    </span>
                    <span className="text-[#C5A16A]">·</span>
                    <span className="font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                      محلي #{rec.localPosition.toLocaleString()}
                    </span>
                    <span className="text-[#C5A16A]">·</span>
                    <span className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      عام #{rec.globalPosition.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-bold ${
                        rec.passed
                          ? 'text-[#15803D] dark:text-[#22C55E]'
                          : 'text-[#BE123C] dark:text-[#F43F5E]'
                      }`}
                    >
                      {rec.passed ? 'محقق للفرضية' : 'مخالف للفرضية'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenInReader(rec.surahNumber, rec.verseNumber ?? 1)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] font-bold cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>المصحف</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 font-mono tabular-nums text-[11px]">
                  {rec.conditionEvaluations.map((ev) => (
                    <span
                      key={ev.conditionId}
                      className={`px-2 py-0.5 rounded-[4px] border ${
                        ev.passed
                          ? 'border-[#15803D]/30 bg-[#15803D]/5 text-[#15803D] dark:text-[#22C55E]'
                          : 'border-[#BE123C]/30 bg-[#BE123C]/5 text-[#BE123C] dark:text-[#F43F5E]'
                      }`}
                    >
                      {ev.detailText}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="px-4 py-3 sm:px-6 bg-[#FAF8F2] dark:bg-[#121C1B]">
          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={activeTotalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      </section>

      {/* Saved Hypotheses Archive */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        <div className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
              الفرضيات المحفوظة وإعادة الاختبار
            </h3>
            <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
              استرجاع الفرضيات المحفوظة وإعادة تشغيلها على المصحف والمعيار الإحصائي النشط حالياً
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded-[4px] border border-[#C5A16A]/45 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A]">
            {savedList.length} محفوظة
          </span>
        </div>

        {loadNotice && (
          <div
            data-testid="saved-hypotheses-load-notice"
            role="alert"
            className="px-4 py-2.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FEF3C7]/60 dark:bg-[#78350F]/25 text-xs text-[#92400E] dark:text-[#FBBF24] flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadNotice}</span>
          </div>
        )}

        {persistenceFeedback && (
          <div
            data-testid="saved-hypotheses-feedback"
            role={
              persistenceFeedback.kind === 'save_error' ||
              persistenceFeedback.kind === 'delete_error'
                ? 'alert'
                : 'status'
            }
            className={`px-4 py-2.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] text-xs font-bold flex items-center gap-2 ${
              persistenceFeedback.kind === 'save_error' ||
              persistenceFeedback.kind === 'delete_error'
                ? 'bg-[#FFE4E6]/55 dark:bg-[#881337]/25 text-[#9F1239] dark:text-[#FDA4AF]'
                : 'bg-[#15803D]/8 text-[#15803D] dark:text-[#22C55E]'
            }`}
          >
            {persistenceFeedback.kind === 'save_error' ||
            persistenceFeedback.kind === 'delete_error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            )}
            <span>{persistenceFeedback.message}</span>
          </div>
        )}

        {savedList.length === 0 ? (
          <p className="p-6 text-xs text-[#162E2D] dark:text-[#B7C1BC]">
            لم تُحفظ فرضيات بعد. اضغط «حفظ الفرضية مع النتائج» للاحتفاظ بأي فرضية وإعادة اختبارها لاحقاً.
          </p>
        ) : (
          <div className="divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70">
            {savedList.map((entry) => {
              const savedIntegrity = assessHypothesisIntegrity(entry.hypothesis);
              const surahLookup = (num: number) => {
                if (entry.lastRun.surahName && entry.hypothesis.surahNumber === num) {
                  return entry.lastRun.surahName;
                }
                const b = index.getSurahBounds(num);
                return b ? formatSurahName(b.surahName) : `السورة ${num}`;
              };
              const displayStatement =
                entry.lastRun.statementText ||
                formatHypothesisStatement(entry.hypothesis, surahLookup);
              const coordLabel = entry.hypothesis.coordinateMode === 'local' ? 'محلي' : 'عام';
              const filterLabel = entry.hypothesis.onlyPrimePositioned
                ? 'ذات موضع أولي فقط'
                : 'جميع العناصر';
              return (
                <div
                  key={entry.hypothesis.id}
                  data-testid={`saved-hypothesis-row-${entry.hypothesis.id}`}
                  className="px-4 py-3.5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#122B2A] dark:text-[#F4F0E7]">
                        {entry.hypothesis.title}
                      </span>
                      {entry.isLegacy && (
                        <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A]">
                          · سجل قديم
                        </span>
                      )}
                    </div>
                    <div className="text-[#162E2D] dark:text-[#B7C1BC]">
                      {displayStatement}
                    </div>
                    <div className="font-mono tabular-nums text-[11px] text-[#4D6260] dark:text-[#8B9B96] flex flex-wrap items-center gap-2">
                      <span>المصحف: {entry.lastRun.mushafType}</span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>المعيار: {entry.lastRun.profileName}</span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>الموضع: {coordLabel}</span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>التصفية: {filterLabel}</span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>
                        الشروط: {entry.hypothesis.conditions.length} ({entry.hypothesis.logicalOperator})
                      </span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>
                        {entry.lastRun.totalEvaluated <= 0
                          ? 'غير متاح (المقام = 0)'
                          : savedIntegrity.isIndependentDiscovery
                            ? `محقق ${entry.lastRun.matchedCount.toLocaleString()} / ${entry.lastRun.totalEvaluated.toLocaleString()} ${
                                entry.hypothesis.onlyPrimePositioned
                                  ? 'من المجموعة الأولية'
                                  : 'من كامل النطاق'
                              } (${entry.lastRun.matchRate.toFixed(2)}%)`
                            : `${savedIntegrity.label} (محقق ${entry.lastRun.matchedCount.toLocaleString()} / ${entry.lastRun.totalEvaluated.toLocaleString()} ${
                                entry.hypothesis.onlyPrimePositioned
                                  ? 'من المجموعة الأولية'
                                  : 'من كامل النطاق'
                              })`}
                      </span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>مخالف {entry.lastRun.failedCount.toLocaleString()}</span>
                    </div>
                  </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRetestSaved(entry)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إعادة الاختبار الآن</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const hyp = cloneHypothesisDefinition(entry.hypothesis);
                      syncSidebarFromHypothesis(hyp);
                      setDraft(hyp);
                      setCommitted(cloneHypothesisDefinition(hyp));
                    }}
                    className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer"
                  >
                    تحميل
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSaved(entry.hypothesis.id)}
                    aria-label="حذف الفرضية المحفوظة"
                    className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-[#BE123C] dark:text-[#F43F5E] hover:bg-[#BE123C]/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
