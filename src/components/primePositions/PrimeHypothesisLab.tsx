import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FlaskConical,
  Info,
  LayoutGrid,
  LayoutList,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  assessHierarchicalRepetition,
  assessHypothesisIntegrity,
  assessSmallSampleSensitivity,
  BASELINE_METHODOLOGY_NOTE,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  deleteSavedHypothesisEntryWithResult,
  describeEvaluationDenominator,
  evaluateHypothesis,
  formatHypothesisStatement,
  getPropertiesForElementKind,
  getPropertyDescriptor,
  HYPOTHESIS_OPERATORS,
  HypothesisCondition,
  HypothesisConditionOperator,
  HypothesisDefinition,
  HypothesisEvaluationResult,
  HypothesisIntegrityStatus,
  loadSavedHypothesesDetailed,
  normalizeSmallSampleThreshold,
  NumericPropertyDescriptor,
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
import { PlainWarningCard } from './PlainWarningCard';
import { formatVerseSnippet } from './verseSnippet';
import {
  buildHierarchyExplanation,
  buildHypothesisIssueExplanation,
  buildSmallSampleExplanation,
} from './warningExplanations';
import { PROPERTY_UX_META } from './relationDescriptions';
import {
  describeHypothesisKind,
  formatHypothesisNaturalPreview,
  formatHypothesisPlainInterpretation,
  formatSingleConditionNatural,
  getHypothesisOperatorMeta,
  HYPOTHESIS_PRESET_DETAILS,
  isHypothesisIssueBlockingError,
  LOGICAL_OPERATOR_UX_META,
} from './hypothesisDescriptions';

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

function groupPropertiesByEntity(
  props: NumericPropertyDescriptor[]
): Array<{ groupLabel: string; items: NumericPropertyDescriptor[] }> {
  const order = ['خصائص الحرف', 'خصائص الكلمة', 'خصائص الآية', 'خصائص السورة'];
  const map = new Map<string, NumericPropertyDescriptor[]>();
  for (const p of props) {
    const groupLabel = PROPERTY_UX_META[p.key]?.groupLabel ?? `خصائص ${p.entityLabel}`;
    const list = map.get(groupLabel);
    if (list) {
      list.push(p);
    } else {
      map.set(groupLabel, [p]);
    }
  }
  return Array.from(map.entries())
    .sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map(([groupLabel, items]) => ({ groupLabel, items }));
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
  const { isLight } = useTheme();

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
  const [loadNotice, setLoadNotice] = useState<string | null>(
    initialLoadReport.errorMessage ?? null
  );

  const [internalCaseTab, setInternalCaseTab] = useState<'matched' | 'failed'>('matched');
  const caseTab = controlledCaseTab ?? internalCaseTab;
  const setCaseTab = onCaseTabChange ?? setInternalCaseTab;

  const [casesViewMode, setCasesViewMode] = useState<'cards' | 'table'>('cards');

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

  const groupedAvailableProps = useMemo(
    () => groupPropertiesByEntity(availableProps),
    [availableProps]
  );

  const lookupSurahName = (num: number): string => {
    const b = index.getSurahBounds(num);
    return b ? formatSurahName(b.surahName) : `السورة رقم ${num}`;
  };

  const previewStatement = useMemo(
    () =>
      formatHypothesisStatement(draft, (num) => {
        const b = index.getSurahBounds(num);
        return b ? formatSurahName(b.surahName) : `سورة ${num}`;
      }),
    [draft, index]
  );

  const draftIntegrity = useMemo(() => assessHypothesisIntegrity(draft), [draft]);
  const isDraftInvalid = draftIntegrity.status === 'invalid_input';

  const draftNaturalPreview = useMemo(
    () => formatHypothesisNaturalPreview(draft, draftIntegrity, lookupSurahName),
    [draft, draftIntegrity, index]
  );

  const draftKindInfo = useMemo(() => describeHypothesisKind(draft), [draft]);

  const activePresetDetail = useMemo(
    () => HYPOTHESIS_PRESET_DETAILS.find((p) => p.matchesShape(draft)) ?? null,
    [draft]
  );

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
        includeContextSnippet: committed.elementKind === 'verse',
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

  const committedNaturalPreview = useMemo(
    () => formatHypothesisNaturalPreview(committed, result.integrity, lookupSurahName),
    [committed, result.integrity, index]
  );

  const committedInterpretation = useMemo(
    () =>
      formatHypothesisPlainInterpretation({
        committed,
        result,
        hasElements: denomInfo.hasElements,
        denominatorLabel: denomInfo.denominatorLabel,
      }),
    [committed, result, denomInfo.hasElements, denomInfo.denominatorLabel]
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

  const syncSidebarFromHypothesis = (hyp: HypothesisDefinition) => {
    onElementKindChange?.(hyp.elementKind);
    onScopeChange?.(hyp.scope);
    if (hyp.surahNumber !== undefined) onSurahChange?.(hyp.surahNumber);
    onCoordinateModeChange?.(hyp.coordinateMode);
    onOnlyPrimePositionedChange?.(hyp.onlyPrimePositioned);
  };

  const applyDraftHypothesisUpdate = (
    updater: (prev: HypothesisDefinition) => HypothesisDefinition
  ) => {
    const next = updater(draft);
    syncSidebarFromHypothesis(next);
    setDraft(next);
  };

  const handleApplyPreset = (presetHyp: HypothesisDefinition) => {
    const next = cloneHypothesisDefinition(presetHyp);
    syncSidebarFromHypothesis(next);
    setDraft(next);
  };

  const handleElementKindChange = (kind: PrimeElementKind) => {
    onElementKindChange?.(kind);
    setDraft((prev) => updateHypothesisElementKind(prev, kind));
  };

  const handleAddCondition = () => {
    const props = getPropertiesForElementKind(draft.elementKind);
    const usedProps = new Set(draft.conditions.map((c) => c.property));
    const nextProp = props.find((p) => !usedProps.has(p.key))?.key ?? props[0].key;
    const newCond: HypothesisCondition = {
      id: createConditionId(),
      property: nextProp,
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

  const handleMoveCondition = (idx: number, direction: 'up' | 'down') => {
    setDraft((prev) => {
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.conditions.length) {
        return prev;
      }
      const nextConditions = [...prev.conditions];
      const moved = nextConditions[idx];
      nextConditions[idx] = nextConditions[targetIdx];
      nextConditions[targetIdx] = moved;
      return {
        ...prev,
        conditions: nextConditions,
      };
    });
  };

  const handleRunDraft = () => {
    if (isDraftInvalid) return;
    setCommitted({
      ...cloneHypothesisDefinition(draft),
      surahNumber: draft.scope === 'surah' ? (draft.surahNumber ?? 1) : undefined,
    });
    setPage(1);
  };

  const handleSaveHypothesis = () => {
    if (isDraftInvalid) return;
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

  const selectClass =
    'w-full px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]';

  const renderPropertyOptions = (selectedKey: NumericPropertyKey, disabledKey?: NumericPropertyKey) => {
    const hasSelectedInAvailable = availableProps.some((p) => p.key === selectedKey);
    const fallbackDesc = getPropertyDescriptor(selectedKey);
    return (
      <>
        {!hasSelectedInAvailable && (
          <option value={selectedKey}>
            {PROPERTY_UX_META[selectedKey]?.plainLabel ?? fallbackDesc.label} (غير متاحة لهذا المستوى)
          </option>
        )}
        {groupedAvailableProps.map((group) => (
          <optgroup key={group.groupLabel} label={group.groupLabel}>
            {group.items.map((p) => {
              const isSelf = disabledKey !== undefined && p.key === disabledKey;
              const label = PROPERTY_UX_META[p.key]?.plainLabel ?? p.label;
              return (
                <option key={p.key} value={p.key} disabled={isSelf}>
                  {isSelf ? `${label} (نفس الخاصية — غير متاح للمقارنة)` : label}
                </option>
              );
            })}
          </optgroup>
        ))}
      </>
    );
  };

  const completedConditionCount = draftNaturalPreview.conditionSummaries.filter(
    (c) => !c.isIncompleteOrInvalid
  ).length;
  const incompleteConditionCount =
    draftNaturalPreview.conditionSummaries.length - completedConditionCount;
  const activeLogicalMeta = LOGICAL_OPERATOR_UX_META[draft.logicalOperator];
  const hasResultWarnings =
    !result.integrity.isIndependentDiscovery ||
    Boolean(smallSampleAssessment?.isSmallSample) ||
    Boolean(hierarchyAssessment?.hasInheritedProperties);

  const draftPrimaryExplanation =
    !draftIntegrity.isIndependentDiscovery && draftIntegrity.issues.length > 0
      ? buildHypothesisIssueExplanation({
          hypothesis: draft,
          issue: draftIntegrity.issues[0],
          onUpdateHypothesis: applyDraftHypothesisUpdate,
        })
      : null;

  const resultPrimaryExplanation =
    !result.integrity.isIndependentDiscovery && result.integrity.issues.length > 0
      ? buildHypothesisIssueExplanation({
          hypothesis: committed,
          issue: result.integrity.issues[0],
          onUpdateHypothesis: applyDraftHypothesisUpdate,
        })
      : null;

  const smallSampleExplanation =
    smallSampleAssessment?.isSmallSample &&
    smallSampleAssessment.singleItemShiftPercentagePoints !== null
      ? buildSmallSampleExplanation({
          sampleSize: smallSampleAssessment.sampleSize,
          threshold: smallSampleThreshold,
          shiftPoints: smallSampleAssessment.singleItemShiftPercentagePoints,
          groupLabel: denomInfo.denominatorLabel,
          scope: committed.scope,
          onExpandToQuran: () =>
            applyDraftHypothesisUpdate((prev) => ({
              ...prev,
              scope: 'quran',
            })),
        })
      : null;

  const hierarchyExplanation = hierarchyAssessment
    ? buildHierarchyExplanation({
        assessment: hierarchyAssessment,
        onChangeElementKind: (kind) => handleElementKindChange(kind),
      })
    : null;

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* 1. 4-Card KPI Summary Strip (LettersLab Reference Style) */}
      <div
        data-testid="hypothesis-results-what-found"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
      >
        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="عدد العناصر التي خضعت للاختبار ضمن المقام النشط"
        >
          <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
            المفحوص ({denomInfo.denominatorShortLabel}):
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
            {result.integrity.status === 'invalid_input'
              ? 'غير متاح'
              : !denomInfo.hasElements
                ? '0 (المقام = 0)'
                : result.totalEvaluated.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 truncate">
            {committedNaturalPreview.populationMeta.scopeLabel}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="العناصر التي استوفت شروط الفرضية المنفذة"
        >
          <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-1">
            الحالات المحققة ونسبة المطابقة
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
            {result.integrity.status === 'invalid_input'
              ? 'غير متاحة'
              : !denomInfo.hasElements
                ? 'غير متاح — لا توجد عناصر كافية للحساب'
                : `${result.matchedCount.toLocaleString()} (${result.matchRate.toFixed(2)}%${
                    result.integrity.isIndependentDiscovery ? ' مطابقة' : ' خام'
                  })`}
          </div>
          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 truncate">
            {committedNaturalPreview.kindInfo.kindLabel}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="العناصر التي لم تنطبق عليها الفرضية المنفذة"
        >
          <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1">
            الحالات المخالفة (الاستثناءات)
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
            {result.integrity.status === 'invalid_input'
              ? 'غير متاح'
              : result.failedCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            من أصل {result.totalEvaluated.toLocaleString()}
          </div>
        </div>

        {/* 4th Highlight Card */}
        <div
          style={{
            backgroundColor: isLight ? '#1A5C5C' : '#1D4E4A',
            borderColor: isLight ? '#B8935F' : '#C5A16A',
            color: '#F4F0E7',
          }}
          className="p-3 rounded-[8px] border shadow-xs"
          title={result.integrity.summary}
        >
          <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
            <FlaskConical className="w-3 h-3 text-[#C5A16A] shrink-0" />
            <span>حالة الفرضية والمعدل</span>
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#F4F0E7]">
            {result.integrity.status !== 'invalid_input' && denomInfo.hasElements
              ? `${result.matchRate.toFixed(2)}%`
              : 'غير متاحة'}
          </div>
          <div className="text-[10px] text-[#C5A16A] font-bold mt-0.5 truncate">
            {result.integrity.isIndependentDiscovery
              ? 'فرضية مستقلة · مختبرة بصورة مستقلة'
              : result.integrity.status === 'invalid_input'
                ? result.integrity.label
                : `لا يُعد اكتشافاً مستقلاً — ${result.integrity.label}`}
          </div>
        </div>
      </div>

      {/* 2. Integrated Horizontal Scope Toolbar */}
      <div
        data-testid="hypothesis-scope-section"
        className="space-y-2.5"
      >
        {!hideSidebarControls && (
          <div
            data-testid="prime-settings-hypotheses"
            className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {/* Element Kind */}
                <div
                  className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                  title="تحديد نوع العنصر القرآني الذي ستُفحص فرضيته"
                >
                  {([
                    { value: 'surah', label: 'سورة' },
                    { value: 'verse', label: 'آية' },
                    { value: 'word', label: 'كلمة' },
                    { value: 'letter', label: 'حرف' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleElementKindChange(opt.value)}
                      className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        draft.elementKind === opt.value
                          ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                          : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Scope */}
                <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
                  <button
                    type="button"
                    onClick={() => {
                      onScopeChange?.('surah');
                      setDraft((prev) => ({ ...prev, scope: 'surah' }));
                    }}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      draft.scope === 'surah'
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    سورة محددة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onScopeChange?.('quran');
                      setDraft((prev) => ({ ...prev, scope: 'quran' }));
                    }}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      draft.scope === 'quran'
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    القرآن كاملاً
                  </button>
                </div>

                {draft.scope === 'surah' && (
                  <select
                    value={draft.surahNumber ?? 1}
                    onChange={(e) => {
                      const nextNum = parseInt(e.target.value, 10);
                      onSurahChange?.(nextNum);
                      setDraft((prev) => ({ ...prev, surahNumber: nextNum }));
                    }}
                    aria-label="سورة مختبر الفرضيات"
                    className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                  >
                    {index.surahBounds.map((b) => (
                      <option key={b.surahNumber} value={b.surahNumber}>
                        {b.surahNumber}. {formatSurahName(b.surahName)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Coordinate Mode */}
                <div
                  className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                  title="المحلي يعدّ من أول كل سورة، والعام يعدّ من أول المصحف"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onCoordinateModeChange?.('local');
                      setDraft((prev) => ({ ...prev, coordinateMode: 'local' }));
                    }}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      draft.coordinateMode === 'local'
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    الموضع المحلي
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCoordinateModeChange?.('global');
                      setDraft((prev) => ({ ...prev, coordinateMode: 'global' }));
                    }}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      draft.coordinateMode === 'global'
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    الموضع العام
                  </button>
                </div>

                <label
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                  title="قصر الفحص على العناصر ذات المواضع الأولية فقط"
                >
                  <input
                    type="checkbox"
                    checked={draft.onlyPrimePositioned}
                    onChange={(e) => {
                      onOnlyPrimePositionedChange?.(e.target.checked);
                      setDraft((prev) => ({ ...prev, onlyPrimePositioned: e.target.checked }));
                    }}
                    className="accent-[#1A5C5C]"
                  />
                  <span>ذات موضع أولي فقط</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* 3. Quick Presets Ribbon (Populate Draft Only) */}
        <div
          data-testid="hypothesis-presets"
          className="p-2.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs flex items-center gap-1.5 overflow-x-auto scrollbar-none"
        >
          <span className="text-[11px] font-bold whitespace-nowrap text-[#53605E] dark:text-[#B7C1BC] ml-1 shrink-0">
            قوالب جاهزة:
          </span>
          {HYPOTHESIS_PRESET_DETAILS.map((preset) => {
            const isSelected = activePresetDetail?.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`hypothesis-preset-${preset.id}`}
                onClick={() => handleApplyPreset(preset.createDraft())}
                title={`${preset.whatItTests} — ${preset.whyUseful}`}
                className={`px-2.5 py-1 rounded-[5px] text-xs whitespace-nowrap shrink-0 cursor-pointer border border-b-2 transition-all ${
                  isSelected
                    ? 'bg-[#1A5C5C] text-[#F7F4EA] border-[#1A5C5C] border-b-[#C5A16A] font-bold'
                    : 'bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] border-[#DED8C9] dark:border-[#33433F] border-b-[#B8935F]/70 hover:border-[#1A5C5C]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Visual Everyday-Arabic Hypothesis Builder */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs overflow-hidden">
        {/* Definition Bar */}
        <div
          data-testid="hypothesis-definition-section"
          className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70"
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] shrink-0">
              <FlaskConical className="w-4 h-4 shrink-0" />
              <span>مختبر الفرضيات</span>
            </span>
            <input
              id="hypothesis-title-input"
              type="text"
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="مثال: الكلمات ذات المواضع الأولية داخل السورة يكون عدد حروفها أولياً"
              title="عنوان تنظيمي اختياري لتمييز الفرضية عند الحفظ ولا يدخل في الحساب الرياضي"
              className="w-full px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              title={draftKindInfo.summary}
              className="text-[11px] font-bold px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-[#1A5C5C] dark:text-[#79A9A0]"
            >
              {draftKindInfo.kindLabel}
            </span>
            <span
              data-testid="hypothesis-result-badge"
              className={`text-[11px] font-mono tabular-nums px-2 py-1 rounded-[4px] border font-bold ${
                result.integrity.isIndependentDiscovery
                  ? 'border-[#C5A16A]/50 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A]'
                  : getIntegrityToneClasses(result.integrity.status)
              }`}
            >
              {result.integrity.status === 'invalid_input'
                ? result.integrity.label
                : !denomInfo.hasElements
                  ? `${result.integrity.isIndependentDiscovery ? 'مستقلة' : result.integrity.label} · المقام = 0`
                  : `${result.matchRate.toFixed(2)}%`}
            </span>
          </div>
        </div>

        {/* Conditions List */}
        <div
          data-testid="hypothesis-conditions-section"
          className="p-4 bg-[#FAF8F2]/60 dark:bg-[#121C1B]/50 border-b border-[#DED8C9] dark:border-[#33433F] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              <span>شروط الفرضية ({draft.conditions.length})</span>
              <span
                title="يمكنك إضافة أكثر من شرط وربطها بقاعدة (و) لتحققها جميعاً أو (أو) لتحقق أحدها"
                className="text-[#53605E] dark:text-[#8B9B96] cursor-help"
              >
                <Info className="w-3.5 h-3.5" />
              </span>
            </div>

            <div
              className="flex items-center gap-2"
              title={`${activeLogicalMeta.shortTitle}: ${activeLogicalMeta.explanation} — ${activeLogicalMeta.example}`}
            >
              <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                الربط:
              </span>
              <SegmentedControl<'AND' | 'OR'>
                size="sm"
                value={draft.logicalOperator}
                onChange={(val) => setDraft((prev) => ({ ...prev, logicalOperator: val }))}
                options={[
                  { value: 'AND', label: 'و (AND)' },
                  { value: 'OR', label: 'أو (OR)' },
                ]}
              />
            </div>
          </div>

          <div className="space-y-2">
            {draft.conditions.map((cond, idx) => {
              const opDef =
                HYPOTHESIS_OPERATORS.find((o) => o.value === cond.operator) ||
                HYPOTHESIS_OPERATORS[0];
              const propMeta = PROPERTY_UX_META[cond.property];
              const opMeta = getHypothesisOperatorMeta(cond.operator);
              const isFlaggedCondition = draftIntegrity.affectedConditionIds.includes(cond.id);
              const conditionIssue = draftIntegrity.issues.find((i) => i.conditionId === cond.id);
              const condSummary = formatSingleConditionNatural(cond, idx, draftIntegrity);
              const isDivisorInvalid = conditionIssue?.code === 'invalid_divisor';
              const isTargetValueInvalid = conditionIssue?.code === 'invalid_target_value';
              const isSamePropInvalid = conditionIssue?.code === 'self_property_comparison';
              const selectedTargetProp: NumericPropertyKey =
                cond.targetProperty ??
                availableProps.find((p) => p.key !== cond.property)?.key ??
                availableProps[0].key;
              const targetPropMeta = PROPERTY_UX_META[selectedTargetProp];

              const propTooltip = propMeta
                ? `${propMeta.description} — ${propMeta.example}${propMeta.distinction ? ` (${propMeta.distinction})` : ''}`
                : '';
              const opTooltip = `${opMeta.questionMeaning} — ${opMeta.example}${opMeta.inputHint ? ` (${opMeta.inputHint})` : ''}`;

              return (
                <React.Fragment key={cond.id}>
                  <div
                    data-testid={`hypothesis-condition-card-${idx}`}
                    className={`rounded-[6px] border p-3 space-y-2.5 transition-colors ${
                      isHypothesisIssueBlockingError(conditionIssue?.code)
                        ? 'border-[#BE123C]/55 bg-[#FFF5F6] dark:bg-[#231418]'
                        : isFlaggedCondition
                          ? 'border-[#B45309]/45 bg-[#FEF9EC] dark:bg-[#221D13]'
                          : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#DED8C9]/60 dark:border-[#33433F]/60">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 dark:bg-[#2B7470]/25 text-[#1A5C5C] dark:text-[#79A9A0] text-[11px] font-bold font-mono tabular-nums">
                          #{idx + 1}
                        </span>
                        <span
                          className={`text-xs font-bold leading-snug ${
                            condSummary.isIncompleteOrInvalid
                              ? 'text-[#BE123C] dark:text-[#FDA4AF]'
                              : 'text-[#0F1419] dark:text-[#F4F0E7]'
                          }`}
                        >
                          {condSummary.text}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {draft.conditions.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMoveCondition(idx, 'up')}
                              disabled={idx === 0}
                              aria-label={`تحريك الشرط ${idx + 1} للأعلى`}
                              title="تحريك للأعلى"
                              className="p-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C] disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveCondition(idx, 'down')}
                              disabled={idx === draft.conditions.length - 1}
                              aria-label={`تحريك الشرط ${idx + 1} للأسفل`}
                              title="تحريك للأسفل"
                              className="p-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:border-[#1A5C5C] disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveCondition(cond.id)}
                              aria-label="حذف الشرط"
                              title="حذف الشرط"
                              className="p-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#BE123C] dark:text-[#F43F5E] hover:bg-[#BE123C]/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div
                      className={`grid grid-cols-1 gap-2.5 ${
                        opDef.needsDivisor || opDef.needsTargetValue || opDef.needsTargetProperty
                          ? 'lg:grid-cols-3'
                          : 'lg:grid-cols-2'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <label
                          className="flex items-center gap-1 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]"
                          title={propTooltip}
                        >
                          <span>الخاصية</span>
                          {propTooltip && <Info className="w-3 h-3 cursor-help shrink-0" />}
                        </label>
                        <select
                          value={cond.property}
                          onChange={(e) =>
                            handleUpdateCondition(cond.id, {
                              property: e.target.value as NumericPropertyKey,
                            })
                          }
                          className={selectClass}
                          title={propTooltip}
                        >
                          {renderPropertyOptions(cond.property)}
                        </select>
                      </div>

                      <div className="space-y-1 min-w-0">
                        <label
                          className="flex items-center gap-1 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]"
                          title={opTooltip}
                        >
                          <span>الشرط الرياضي</span>
                          <Info className="w-3 h-3 cursor-help shrink-0" />
                        </label>
                        <select
                          value={cond.operator}
                          onChange={(e) =>
                            handleUpdateCondition(cond.id, {
                              operator: e.target.value as HypothesisConditionOperator,
                            })
                          }
                          className={selectClass}
                          title={opTooltip}
                        >
                          {HYPOTHESIS_OPERATORS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {getHypothesisOperatorMeta(o.value).plainLabel}
                            </option>
                          ))}
                        </select>
                      </div>

                      {(opDef.needsDivisor ||
                        opDef.needsTargetValue ||
                        opDef.needsTargetProperty) && (
                        <div className="space-y-1 min-w-0">
                          {opDef.needsDivisor && (
                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                                القاسم (≥ 1)
                              </label>
                              <input
                                type="number"
                                min={1}
                                step={1}
                                aria-label="القاسم"
                                title={opMeta.inputHint}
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
                                className={`w-full px-2.5 py-1.5 rounded-[6px] border bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] ${
                                  isDivisorInvalid
                                    ? 'border-[#BE123C] dark:border-[#F43F5E]'
                                    : 'border-[#DED8C9] dark:border-[#33433F]'
                                }`}
                              />
                            </div>
                          )}

                          {opDef.needsTargetValue && (
                            <div className="space-y-1">
                              <label className="block text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]">
                                {cond.operator === 'mod_eq' ? 'الباقي المطلوب' : 'القيمة'}
                              </label>
                              <input
                                type="number"
                                step={1}
                                aria-label="القيمة"
                                title={opMeta.inputHint}
                                value={
                                  cond.targetValue === undefined ||
                                  !Number.isFinite(cond.targetValue)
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
                                className={`w-full px-2.5 py-1.5 rounded-[6px] border bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] ${
                                  isTargetValueInvalid
                                    ? 'border-[#BE123C] dark:border-[#F43F5E]'
                                    : 'border-[#DED8C9] dark:border-[#33433F]'
                                }`}
                              />
                            </div>
                          )}

                          {opDef.needsTargetProperty && (
                            <div className="space-y-1">
                              <label
                                className="flex items-center gap-1 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC]"
                                title={targetPropMeta?.description}
                              >
                                <span>الخاصية المقابلة</span>
                                {targetPropMeta && <Info className="w-3 h-3 cursor-help shrink-0" />}
                              </label>
                              <select
                                value={selectedTargetProp}
                                onChange={(e) =>
                                  handleUpdateCondition(cond.id, {
                                    targetProperty: e.target.value as NumericPropertyKey,
                                  })
                                }
                                className={`${selectClass} ${
                                  isSamePropInvalid ? 'border-[#BE123C] dark:border-[#F43F5E]' : ''
                                }`}
                              >
                                {renderPropertyOptions(selectedTargetProp, cond.property)}
                              </select>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {conditionIssue && (
                      <PlainWarningCard
                        dataTestId={`hypothesis-condition-warning-${idx}`}
                        tone={isHypothesisIssueBlockingError(conditionIssue.code) ? 'error' : 'warning'}
                        explanation={buildHypothesisIssueExplanation({
                          hypothesis: draft,
                          issue: conditionIssue,
                          onUpdateHypothesis: applyDraftHypothesisUpdate,
                        })}
                        compact
                      />
                    )}
                  </div>

                  {idx < draft.conditions.length - 1 && (
                    <div
                      data-testid={`hypothesis-condition-connector-${idx}`}
                      className="flex items-center gap-2 px-2 text-[11px] font-bold text-[#1A5C5C] dark:text-[#79A9A0]"
                    >
                      <span className="h-px flex-1 bg-[#DED8C9] dark:bg-[#33433F]" />
                      <span className="px-2.5 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
                        {draft.logicalOperator === 'AND' ? 'و (AND)' : 'أو (OR)'}
                      </span>
                      <span className="h-px flex-1 bg-[#DED8C9] dark:bg-[#33433F]" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              data-testid="hypothesis-add-condition"
              onClick={handleAddCondition}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#1A5C5C]/45 dark:border-[#79A9A0]/45 text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] hover:bg-[#1A5C5C]/10 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة شرط</span>
            </button>

            <span className="text-[11px] text-[#53605E] dark:text-[#8B9B96]">
              الشروط: {draft.conditions.length} · المكتملة: {completedConditionCount}
              {incompleteConditionCount > 0 ? ` · غير المكتملة: ${incompleteConditionCount}` : ''}
            </span>
          </div>
        </div>

        {/* Live Preview + Validation + Primary Actions */}
        <div data-testid="hypothesis-prerunning-summary" className="p-4 space-y-3">
          <div
            data-testid="hypothesis-draft-preview"
            className="px-3.5 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] space-y-1.5"
          >
            <p className="text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] leading-relaxed">
              {draftNaturalPreview.fullPreviewSentence}
            </p>
            <div className="text-[11px] text-[#53605E] dark:text-[#8B9B96] flex flex-wrap items-center justify-between gap-2">
              <span>{previewStatement}</span>
              <span>
                المقام: {draft.onlyPrimePositioned ? 'المجموعة الأولية فقط' : 'كامل النطاق المحدد'}
              </span>
            </div>
          </div>

          {!draftIntegrity.isIndependentDiscovery && draftPrimaryExplanation && (
            <PlainWarningCard
              dataTestId="draft-integrity-warning"
              tone={
                isDraftInvalid
                  ? 'error'
                  : draftIntegrity.status === 'prefilter_circular'
                    ? 'warning'
                    : 'error'
              }
              prefixLabel={
                isDraftInvalid
                  ? `يتعذر تشغيل الفرضية حالياً (${draftIntegrity.label}):`
                  : `${draftIntegrity.label}:`
              }
              explanation={draftPrimaryExplanation}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <ResearchButton
                variant="primary"
                icon={<Play className="w-3.5 h-3.5" />}
                onClick={handleRunDraft}
                disabled={isDraftInvalid}
              >
                تشغيل اختبار الفرضية
              </ResearchButton>

              <ResearchButton
                variant="gold"
                icon={<Save className="w-3.5 h-3.5" />}
                onClick={handleSaveHypothesis}
                disabled={isDraftInvalid}
              >
                حفظ الفرضية مع النتائج
              </ResearchButton>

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

            {/* Collapsible Advanced Settings */}
            <details
              data-testid="hypothesis-advanced-settings"
              className="text-xs"
            >
              <summary className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0]">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>إعدادات متقدمة</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </summary>

              <div className="mt-2 pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex flex-wrap items-center gap-4">
                <label
                  className="inline-flex items-center gap-2 text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer"
                  title="يقارن نسبة تحقق الفرضية في المواضع الأولية مع المواضع غير الأولية في النطاق نفسه"
                >
                  <input
                    type="checkbox"
                    data-testid="hypothesis-baseline-toggle"
                    checked={showBaselineComparison}
                    onChange={(e) => setShowBaselineComparison(e.target.checked)}
                    disabled={!draft.onlyPrimePositioned && !committed.onlyPrimePositioned}
                    className="accent-[#1A5C5C]"
                  />
                  <span
                    className={
                      !draft.onlyPrimePositioned && !committed.onlyPrimePositioned ? 'opacity-60' : ''
                    }
                  >
                    مقارنة مرجعية بخط الأساس
                  </span>
                </label>

                <label
                  className="inline-flex items-center gap-2 text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]"
                  title={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}
                >
                  <span>حد العينة الصغيرة (≤):</span>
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
              </div>
            </details>
          </div>

          {hasPendingChanges && (
            <div
              data-testid="hypothesis-pending-changes-notice"
              className="px-3 py-2 rounded-[6px] border border-[#C5A16A]/55 bg-[#F5F2E9] dark:bg-[#121C1B] text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A]"
            >
              توجد تعديلات في المسودة لم تُختبر بعد — اضغط «تشغيل اختبار الفرضية» لتحديث النتائج.
            </div>
          )}
        </div>
      </section>

      {/* 5. Results Workspace (Strictly Bound to `committed`) */}
      <section
        className={`rounded-[8px] border bg-[#FBF9F2] dark:bg-[#172322] shadow-xs overflow-hidden ${
          hasPendingChanges
            ? 'border-[#C5A16A]/65'
            : 'border-[#DED8C9] dark:border-[#33433F]'
        }`}
      >
        {hasPendingChanges && (
          <div className="px-4 py-2 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#C5A16A]/45 text-xs text-[#8C6B37] dark:text-[#C5A16A] font-medium">
            نتائج الفحص السابق — لا تعكس التعديلات الحالية في المسودة.
          </div>
        )}

        {/* Tested Hypothesis Summary */}
        <div
          data-testid="hypothesis-results-what-tested"
          className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2]/60 dark:bg-[#121C1B]/50 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="space-y-0.5 min-w-0">
            {committed.title.trim() && (
              <div className="text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                {committed.title.trim()}
              </div>
            )}
            <p className="text-xs sm:leading-[var(--text-sm--line-height)] font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              {committedNaturalPreview.fullPreviewSentence}
            </p>
            <div className="text-[11px] text-[#53605E] dark:text-[#8B9B96]">
              {result.statementText}
            </div>
          </div>

          <span
            data-testid="hypothesis-results-interpretation"
            title={`${committedInterpretation.exceptionMeaning} — ${committedInterpretation.methodologicalBoundary}`}
            className="text-[11px] px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] cursor-help shrink-0 max-w-full"
          >
            {committedInterpretation.logicInterpretation}
          </span>
        </div>

        {/* Integrity & Limits */}
        <div className="border-b border-[#DED8C9] dark:border-[#33433F]">
          {result.integrity.isIndependentDiscovery || !resultPrimaryExplanation ? (
            <div
              data-testid="hypothesis-integrity-banner"
              className={`px-4 py-2.5 text-xs flex items-center justify-between gap-2 ${getIntegrityToneClasses(
                result.integrity.status
              )}`}
            >
              <div className="flex items-center gap-2 font-bold min-w-0">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>حالة الفرضية: {result.integrity.label}</span>
              </div>
              {!hasResultWarnings && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>سليم</span>
                </span>
              )}
            </div>
          ) : (
            <div className="p-2.5 bg-[#FAF8F2]/60 dark:bg-[#121C1B]/50">
              <PlainWarningCard
                dataTestId="hypothesis-integrity-banner"
                tone={
                  result.integrity.status === 'prefilter_circular'
                    ? 'warning'
                    : 'error'
                }
                prefixLabel={`حالة الفرضية: ${result.integrity.label} —`}
                explanation={resultPrimaryExplanation}
                compact
              />
            </div>
          )}

          {smallSampleAssessment?.isSmallSample &&
            smallSampleAssessment.warningMessage &&
            smallSampleExplanation && (
              <div className="px-2.5 py-2 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70">
                <PlainWarningCard
                  dataTestId="hypothesis-small-sample-warning"
                  tone="warning"
                  iconKind="circle"
                  compact
                  explanation={smallSampleExplanation}
                  detailsLabel="لماذا نُنبّه عند العينة الصغيرة؟ عرض الشرح والمثال"
                  extraSummaryContent={
                    <p className="leading-relaxed">
                      <strong className="text-[#8C6B37] dark:text-[#C5A16A]">
                        تنبيه عينة صغيرة:
                      </strong>{' '}
                      {smallSampleAssessment.warningMessage}
                    </p>
                  }
                />
              </div>
            )}

          {hierarchyAssessment?.hasInheritedProperties &&
            hierarchyAssessment.warningMessage &&
            hierarchyExplanation && (
              <div className="px-2.5 py-2 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#14201F]">
                <PlainWarningCard
                  dataTestId="hypothesis-hierarchy-warning"
                  tone="info"
                  iconKind="layers"
                  compact
                  prefixLabel={`${hierarchyAssessment.warningTitle}:`}
                  explanation={hierarchyExplanation}
                  detailsLabel="لماذا يحدث التكرار الهرمي؟ عرض الشرح والمثال"
                />
              </div>
            )}

          {baselineComparison ? (
            <BaselineComparisonPanel
              comparison={baselineComparison}
              testId="hypothesis-baseline-comparison"
              subjectLabel="الفرضية"
              smallSampleThreshold={smallSampleThreshold}
              onDisablePrimeFilter={() =>
                applyDraftHypothesisUpdate((prev) => ({
                  ...prev,
                  onlyPrimePositioned: false,
                }))
              }
            />
          ) : (
            <div className="px-4 py-2 border-t border-[#DED8C9] dark:border-[#33433F] text-xs text-[#53605E] dark:text-[#8B9B96]">
              {!committed.onlyPrimePositioned
                ? 'المقارنة المرجعية بخط الأساس غير متاحة لأن الفرضية المنفذة تشمل جميع العناصر دون تصفية بالمواضع الأولية.'
                : 'المقارنة المرجعية بخط الأساس معطّلة حالياً من «الإعدادات المتقدمة للاختبار».'}
            </div>
          )}

          <details
            data-testid="hypothesis-methodology-details"
            className="px-4 py-2 border-t border-[#DED8C9]/80 dark:border-[#33433F]/80 text-[11px] text-[#53605E] dark:text-[#8B9B96]"
          >
            <summary className="inline-flex items-center gap-1 cursor-pointer font-bold hover:text-[#1A5C5C] dark:hover:text-[#79A9A0]">
              <Info className="w-3 h-3 shrink-0" />
              <span>تفاصيل منهجية</span>
            </summary>
            <div className="mt-2 pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-1 leading-relaxed text-[#162E2D] dark:text-[#B7C1BC]">
              <p>{result.integrity.summary}</p>
              <p>{baselineComparison?.methodologyNote || BASELINE_METHODOLOGY_NOTE}</p>
              <p>{DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}</p>
            </div>
          </details>
        </div>

        {/* Cases Header + Matched/Failed + Cards/Table Toggle */}
        <div className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              سجل الحالات المفحوصة
            </span>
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

          <div className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]">
            <button
              type="button"
              onClick={() => setCasesViewMode('cards')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs cursor-pointer transition-colors ${
                casesViewMode === 'cards'
                  ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>بطاقات</span>
            </button>
            <button
              type="button"
              onClick={() => setCasesViewMode('table')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs cursor-pointer transition-colors ${
                casesViewMode === 'table'
                  ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>جدول</span>
            </button>
          </div>
        </div>

        {pagedCases.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
            لا توجد حالات في هذا القسم ({caseTab === 'matched' ? 'المحققة' : 'المخالفة'}).
          </div>
        ) : casesViewMode === 'table' ? (
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC]">
                  <th className="py-2.5 px-3 font-bold">العنصر</th>
                  <th className="py-2.5 px-3 font-bold">السورة والآية</th>
                  <th className="py-2.5 px-3 font-bold">الموضع المحلي</th>
                  <th className="py-2.5 px-3 font-bold">الموضع العام</th>
                  <th className="py-2.5 px-3 font-bold">تفاصيل الشروط</th>
                  <th className="py-2.5 px-3 font-bold">الحالة</th>
                  <th className="py-2.5 px-3 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                {pagedCases.map((rec, idx) => (
                  <tr
                    key={`${rec.globalPosition}-${idx}`}
                    className="hover:bg-[#F5F2E9]/70 dark:hover:bg-[#121C1B]/60"
                  >
                    <td className="py-2.5 px-3">
                      <div className={`${quranFontClass} text-base text-[#0F1419] dark:text-[#F4F0E7]`}>
                        {rec.displayText}
                      </div>
                      {committed.elementKind === 'verse' && rec.contextSnippet && (
                        <div
                          data-testid={`hypothesis-case-verse-snippet-${rec.globalPosition}`}
                          className={`${quranFontClass} text-sm text-[#4D6260] dark:text-[#B7C1BC] leading-relaxed mt-0.5 max-w-xs`}
                          dir="rtl"
                          title={rec.contextSnippet}
                        >
                          {formatVerseSnippet(rec.contextSnippet, 6)}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {formatSurahName(rec.surahName)}
                      {rec.verseNumber ? ` (${rec.verseNumber})` : ''}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                      #{rec.localPosition.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      #{rec.globalPosition.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[11px]">
                      {rec.conditionEvaluations.map((ev) => ev.detailText).join(' · ')}
                    </td>
                    <td className="py-2.5 px-3 font-bold">
                      <span
                        className={
                          rec.passed
                            ? 'text-[#15803D] dark:text-[#22C55E]'
                            : 'text-[#BE123C] dark:text-[#F43F5E]'
                        }
                      >
                        {rec.passed ? 'محقق للفرضية' : 'مخالف للفرضية'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => onOpenInReader(rec.surahNumber, rec.verseNumber ?? 1)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] font-bold cursor-pointer whitespace-nowrap"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>المصحف</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="divide-y divide-[#DED8C9]/70 dark:divide-[#33433F]/70">
            {pagedCases.map((rec, idx) => (
              <div
                key={`${rec.globalPosition}-${idx}`}
                className="px-4 py-3 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className={`${quranFontClass} text-lg text-[#0F1419] dark:text-[#F4F0E7]`}>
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

                {committed.elementKind === 'verse' && rec.contextSnippet && (
                  <p
                    data-testid={`hypothesis-case-verse-snippet-${rec.globalPosition}`}
                    className={`${quranFontClass} text-base leading-[1.95] text-[#122B2A] dark:text-[#F4F0E7]`}
                    dir="rtl"
                    title={rec.contextSnippet}
                  >
                    {formatVerseSnippet(rec.contextSnippet, 8)}
                  </p>
                )}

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

        <div className="px-4 py-3 bg-[#FAF8F2] dark:bg-[#121C1B]">
          <PaginationBar
            page={safePage}
            totalPages={totalPages}
            totalItems={activeTotalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      </section>

      {/* 6. Saved Hypotheses Archive */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
            الفرضيات المحفوظة وإعادة الاختبار
          </h3>
          <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded-[4px] border border-[#C5A16A]/45 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A]">
            {savedList.length} محفوظة
          </span>
        </div>

        {loadNotice && (
          <div
            data-testid="saved-hypotheses-load-notice"
            role="alert"
            className="px-4 py-2 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FEF3C7]/60 dark:bg-[#78350F]/25 text-xs text-[#92400E] dark:text-[#FBBF24] flex items-center gap-2"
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
            className={`px-4 py-2 border-b border-[#DED8C9] dark:border-[#33433F] text-xs font-bold flex items-center gap-2 ${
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
          <p className="p-5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
            لم تُحفظ فرضيات بعد.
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
                  className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                        {entry.hypothesis.title}
                      </span>
                      {entry.isLegacy && (
                        <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A]">
                          · سجل قديم
                        </span>
                      )}
                    </div>
                    <div className="text-[#162E2D] dark:text-[#B7C1BC]">{displayStatement}</div>
                    <div className="font-mono tabular-nums text-[11px] text-[#53605E] dark:text-[#8B9B96] flex flex-wrap items-center gap-2">
                      <span>المصحف: {entry.lastRun.mushafType}</span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>المعيار: {entry.lastRun.profileName}</span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>الموضع: {coordLabel}</span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>التصفية: {filterLabel}</span>
                      <span className="text-[#C5A16A]">·</span>
                      <span>
                        الشروط: {entry.hypothesis.conditions.length} (
                        {entry.hypothesis.logicalOperator})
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
