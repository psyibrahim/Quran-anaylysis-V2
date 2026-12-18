import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  GitCompare,
  Info,
  LayoutGrid,
  LayoutList,
  Play,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  assessHierarchicalRepetition,
  assessRelationIntegrity,
  assessSmallSampleSensitivity,
  BASELINE_METHODOLOGY_NOTE,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  describeEvaluationDenominator,
  evaluateNumericalRelation,
  getPropertiesForElementKind,
  getPropertyDescriptor,
  normalizeSmallSampleThreshold,
  NumericPropertyDescriptor,
  NumericPropertyKey,
  PrimeCoordinateMode,
  PrimeElementKind,
  PrimeScope,
  RELATION_OPERATORS,
  RelationEvaluationResult,
  RelationIntegrityStatus,
  RelationOperator,
  RelationQueryConfig,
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
  buildRelationWarningExplanation,
  buildSmallSampleExplanation,
} from './warningExplanations';
import {
  findMatchingPresetDetail,
  formatRelationQuestion,
  OPERATOR_UX_META,
  PROPERTY_UX_META,
  RELATION_PRESET_DETAILS,
} from './relationDescriptions';

function getRelationIntegrityToneClasses(status: RelationIntegrityStatus): string {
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

function formatSignedPercentagePoints(diff: number): string {
  if (Math.abs(diff) < 0.0005) {
    return '0.00';
  }
  const absFormatted = Math.abs(diff).toFixed(2);
  return diff > 0 ? `+${absFormatted}` : `−${absFormatted}`;
}

export const RELATION_PRESET_EXAMPLES: Array<{ label: string; config: RelationQueryConfig }> =
  RELATION_PRESET_DETAILS.map((p) => ({
    label: p.label,
    config: p.config,
  }));

export function createInitialRelationConfig(): RelationQueryConfig {
  return {
    elementKind: 'word',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    propertyA: 'word_local_pos',
    propertyB: 'word_char_count',
    operator: 'eq',
  };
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

interface PrimeRelationsDetectorProps {
  index: QuranicPositionIndex;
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
  propertyA?: NumericPropertyKey;
  onPropertyAChange?: (property: NumericPropertyKey) => void;
  propertyB?: NumericPropertyKey;
  onPropertyBChange?: (property: NumericPropertyKey) => void;
  operator?: RelationOperator;
  onOperatorChange?: (operator: RelationOperator) => void;
  committedConfig?: RelationQueryConfig;
  onCommittedConfigChange?: (config: RelationQueryConfig) => void;
  resultTab?: 'matched' | 'unmatched';
  onResultTabChange?: (tab: 'matched' | 'unmatched') => void;
  page?: number;
  onPageChange?: (page: number) => void;
  showBaselineComparison?: boolean;
  onShowBaselineComparisonChange?: (show: boolean) => void;
  smallSampleThreshold?: number;
  onSmallSampleThresholdChange?: (threshold: number) => void;
  activePreset?: RelationQueryConfig | null;
  hideSidebarControls?: boolean;
  defaultShowBaselineComparison?: boolean;
  initialSmallSampleThreshold?: number;
}

const PAGE_SIZE = 20;

export const PrimeRelationsDetector: React.FC<PrimeRelationsDetectorProps> = ({
  index,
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
  propertyA: controlledPropertyA,
  onPropertyAChange,
  propertyB: controlledPropertyB,
  onPropertyBChange,
  operator: controlledOperator,
  onOperatorChange,
  committedConfig: controlledCommittedConfig,
  onCommittedConfigChange,
  resultTab: controlledResultTab,
  onResultTabChange,
  page: controlledPage,
  onPageChange,
  showBaselineComparison: controlledShowBaselineComparison,
  onShowBaselineComparisonChange,
  smallSampleThreshold: controlledSmallSampleThreshold,
  onSmallSampleThresholdChange,
  activePreset,
  hideSidebarControls = false,
  defaultShowBaselineComparison = true,
  initialSmallSampleThreshold,
}) => {
  const { isLight } = useTheme();

  const [internalElementKind, setInternalElementKind] = useState<PrimeElementKind>(
    () => activePreset?.elementKind ?? 'word'
  );
  const [internalScope, setInternalScope] = useState<PrimeScope>(
    () => activePreset?.scope ?? 'surah'
  );
  const [internalSurahNumber, setInternalSurahNumber] = useState<number>(
    () => activePreset?.surahNumber ?? 1
  );
  const [internalCoordinateMode, setInternalCoordinateMode] = useState<PrimeCoordinateMode>(
    () => activePreset?.coordinateMode ?? 'local'
  );
  const [internalOnlyPrime, setInternalOnlyPrime] = useState<boolean>(
    () => activePreset?.onlyPrimePositioned ?? true
  );
  const [internalPropertyA, setInternalPropertyA] = useState<NumericPropertyKey>(
    () => activePreset?.propertyA ?? 'word_local_pos'
  );
  const [internalPropertyB, setInternalPropertyB] = useState<NumericPropertyKey>(
    () => activePreset?.propertyB ?? 'word_char_count'
  );
  const [internalOperator, setInternalOperator] = useState<RelationOperator>(
    () => activePreset?.operator ?? 'eq'
  );

  const elementKind = controlledElementKind ?? internalElementKind;
  const setElementKind = onElementKindChange ?? setInternalElementKind;
  const scope = controlledScope ?? internalScope;
  const setScope = onScopeChange ?? setInternalScope;
  const surahNumber = controlledSurahNumber ?? internalSurahNumber;
  const setSurahNumber = onSurahChange ?? setInternalSurahNumber;
  const coordinateMode = controlledCoordinateMode ?? internalCoordinateMode;
  const setCoordinateMode = onCoordinateModeChange ?? setInternalCoordinateMode;
  const onlyPrimePositioned = controlledOnlyPrime ?? internalOnlyPrime;
  const setOnlyPrimePositioned = onOnlyPrimePositionedChange ?? setInternalOnlyPrime;
  const propertyA = controlledPropertyA ?? internalPropertyA;
  const setPropertyA = onPropertyAChange ?? setInternalPropertyA;
  const propertyB = controlledPropertyB ?? internalPropertyB;
  const setPropertyB = onPropertyBChange ?? setInternalPropertyB;
  const operator = controlledOperator ?? internalOperator;
  const setOperator = onOperatorChange ?? setInternalOperator;

  const [internalCommittedConfig, setInternalCommittedConfig] = useState<RelationQueryConfig>(
    () => activePreset ?? createInitialRelationConfig()
  );
  const committedConfig = controlledCommittedConfig ?? internalCommittedConfig;
  const setCommittedConfig = onCommittedConfigChange ?? setInternalCommittedConfig;

  const [internalResultTab, setInternalResultTab] = useState<'matched' | 'unmatched'>('matched');
  const resultTab = controlledResultTab ?? internalResultTab;
  const setResultTab = onResultTabChange ?? setInternalResultTab;

  const [casesViewMode, setCasesViewMode] = useState<'table' | 'cards'>('table');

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

  const availableProperties = useMemo(
    () => getPropertiesForElementKind(elementKind),
    [elementKind]
  );

  const groupedProperties = useMemo(
    () => groupPropertiesByEntity(availableProperties),
    [availableProperties]
  );

  useEffect(() => {
    const props = getPropertiesForElementKind(elementKind);
    const keys = new Set(props.map((p) => p.key));
    if (!keys.has(propertyA)) {
      setPropertyA(props[0].key);
    }
    if (!keys.has(propertyB)) {
      setPropertyB(props[Math.min(1, props.length - 1)].key);
    }
  }, [elementKind, propertyA, propertyB]);

  useEffect(() => {
    if (!activePreset) return;
    setPropertyA(activePreset.propertyA);
    setPropertyB(activePreset.propertyB);
    setOperator(activePreset.operator);
    setCommittedConfig(activePreset);
    setPage(1);
    setResultTab('matched');
  }, [activePreset]);

  const handleElementKindChange = (nextKind: PrimeElementKind) => {
    setElementKind(nextKind);
    const props = getPropertiesForElementKind(nextKind);
    const keys = new Set(props.map((p) => p.key));
    if (!keys.has(propertyA)) {
      setPropertyA(props[0].key);
    }
    if (!keys.has(propertyB)) {
      setPropertyB(props[Math.min(1, props.length - 1)].key);
    }
  };

  // Populate draft ONLY — never auto-run without explicit user click
  const applyPresetExample = (preset: RelationQueryConfig) => {
    setElementKind(preset.elementKind);
    setScope(preset.scope);
    setSurahNumber(preset.surahNumber ?? 1);
    setCoordinateMode(preset.coordinateMode);
    setOnlyPrimePositioned(preset.onlyPrimePositioned);
    setPropertyA(preset.propertyA);
    setPropertyB(preset.propertyB);
    setOperator(preset.operator);
  };

  const draftConfig: RelationQueryConfig = useMemo(
    () => ({
      elementKind,
      scope,
      surahNumber: scope === 'surah' ? surahNumber : undefined,
      coordinateMode,
      onlyPrimePositioned,
      propertyA,
      propertyB,
      operator,
    }),
    [
      elementKind,
      scope,
      surahNumber,
      coordinateMode,
      onlyPrimePositioned,
      propertyA,
      propertyB,
      operator,
    ]
  );

  const draftIntegrity = useMemo(() => assessRelationIntegrity(draftConfig), [draftConfig]);
  const isDraftInvalid = draftIntegrity.status === 'invalid_input';

  const handleRun = () => {
    if (isDraftInvalid) return;
    setCommittedConfig(draftConfig);
    setPage(1);
  };

  const prevPaginationDepsRef = useRef({ resultTab, committedConfig, index });
  useEffect(() => {
    const prev = prevPaginationDepsRef.current;
    if (
      prev.resultTab !== resultTab ||
      prev.committedConfig !== committedConfig ||
      prev.index !== index
    ) {
      prevPaginationDepsRef.current = { resultTab, committedConfig, index };
      setPage(1);
    }
  }, [resultTab, committedConfig, index]);

  const requestedOffset = (page - 1) * PAGE_SIZE;

  const hasPendingChanges = useMemo(
    () =>
      elementKind !== committedConfig.elementKind ||
      scope !== committedConfig.scope ||
      (scope === 'surah' && (surahNumber ?? 1) !== (committedConfig.surahNumber ?? 1)) ||
      coordinateMode !== committedConfig.coordinateMode ||
      onlyPrimePositioned !== committedConfig.onlyPrimePositioned ||
      propertyA !== committedConfig.propertyA ||
      propertyB !== committedConfig.propertyB ||
      operator !== committedConfig.operator,
    [
      elementKind,
      scope,
      surahNumber,
      coordinateMode,
      onlyPrimePositioned,
      propertyA,
      propertyB,
      operator,
      committedConfig,
    ]
  );

  const lookupSurahName = (num: number): string => {
    const bounds = index.getSurahBounds(num);
    return bounds ? formatSurahName(bounds.surahName) : `السورة رقم ${num}`;
  };

  const draftFormulation = useMemo(
    () => formatRelationQuestion(draftConfig, lookupSurahName),
    [draftConfig, index]
  );

  const committedFormulation = useMemo(
    () => formatRelationQuestion(committedConfig, lookupSurahName),
    [committedConfig, index]
  );

  const activePresetDetail = useMemo(
    () => findMatchingPresetDetail(draftConfig),
    [draftConfig]
  );

  const propAMeta = PROPERTY_UX_META[propertyA];
  const propBMeta = PROPERTY_UX_META[propertyB];
  const operatorMeta = OPERATOR_UX_META[operator];

  const evaluation: RelationEvaluationResult = useMemo(
    () =>
      evaluateNumericalRelation(index, committedConfig, {
        collectBucket: resultTab,
        offset: requestedOffset,
        limit: PAGE_SIZE,
        includeContextSnippet: committedConfig.elementKind === 'verse',
      }),
    [index, committedConfig, resultTab, requestedOffset]
  );

  const baselineComparison = useMemo(() => {
    if (!showBaselineComparison || !committedConfig.onlyPrimePositioned) {
      return undefined;
    }
    return evaluateNumericalRelation(index, committedConfig, {
      collectBucket: 'none',
      includeBaselineComparison: true,
    }).baselineComparison;
  }, [index, committedConfig, showBaselineComparison]);

  const denomInfo = useMemo(
    () =>
      describeEvaluationDenominator({
        onlyPrimePositioned: committedConfig.onlyPrimePositioned,
        totalCount: evaluation.totalCount,
        matchedCount: evaluation.matchedCount,
        rate: evaluation.matchPercentage,
      }),
    [
      committedConfig.onlyPrimePositioned,
      evaluation.totalCount,
      evaluation.matchedCount,
      evaluation.matchPercentage,
    ]
  );

  const isInvalidInput = evaluation.integrity.status === 'invalid_input';
  const isBlockedBaseline =
    baselineComparison?.status === 'invalid_definition' ||
    baselineComparison?.status === 'circular_definition' ||
    baselineComparison?.status === 'tautological_definition';

  const smallSampleItems = useMemo(() => {
    if (isInvalidInput) return [];
    const items: Array<{ label: string; sampleSize: number; shift: number }> = [];

    const mainAssessment = assessSmallSampleSensitivity(
      evaluation.totalCount,
      smallSampleThreshold,
      denomInfo.denominatorShortLabel
    );
    if (mainAssessment.isSmallSample && mainAssessment.singleItemShiftPercentagePoints !== null) {
      items.push({
        label: denomInfo.denominatorShortLabel,
        sampleSize: mainAssessment.sampleSize,
        shift: mainAssessment.singleItemShiftPercentagePoints,
      });
    }

    if (baselineComparison && !isBlockedBaseline && baselineComparison.nonPrimeGroup.hasEnoughElements) {
      const nonPrimeAssessment = assessSmallSampleSensitivity(
        baselineComparison.nonPrimeGroup.totalCount,
        smallSampleThreshold,
        'المواضع غير الأولية'
      );
      if (
        nonPrimeAssessment.isSmallSample &&
        nonPrimeAssessment.singleItemShiftPercentagePoints !== null
      ) {
        items.push({
          label: 'المواضع غير الأولية',
          sampleSize: nonPrimeAssessment.sampleSize,
          shift: nonPrimeAssessment.singleItemShiftPercentagePoints,
        });
      }
    }

    return items;
  }, [
    isInvalidInput,
    evaluation.totalCount,
    smallSampleThreshold,
    denomInfo.denominatorShortLabel,
    baselineComparison,
    isBlockedBaseline,
  ]);

  const hierarchyAssessment = useMemo(() => {
    if (isInvalidInput) return null;
    const usedProps: NumericPropertyKey[] =
      committedConfig.operator === 'second_is_prime'
        ? [committedConfig.propertyB]
        : [committedConfig.propertyA, committedConfig.propertyB];
    return assessHierarchicalRepetition(committedConfig.elementKind, usedProps);
  }, [isInvalidInput, committedConfig]);

  const hasBaselineDiff = Boolean(
    baselineComparison?.isComparable && baselineComparison.differencePercentagePoints !== null
  );

  const activeTotalCount =
    resultTab === 'matched' ? evaluation.matchedCount : evaluation.unmatchedCount;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedItems =
    resultTab === 'matched' ? evaluation.matchedItems : evaluation.unmatchedItems;

  const isWarsh = index.mushafType === 'madani';
  const quranFontClass = isWarsh ? 'font-quran-warsh' : 'font-quran-hafs';

  const statusLabel = evaluation.integrity.isIndependentDiscovery
    ? 'علاقة مستقلة منطقياً'
    : evaluation.integrity.label;

  const hasResultWarnings =
    !evaluation.integrity.isIndependentDiscovery ||
    smallSampleItems.length > 0 ||
    Boolean(hierarchyAssessment?.hasInheritedProperties) ||
    Boolean(isBlockedBaseline);

  const applyDraftRelationUpdate = (
    updater: (prev: RelationQueryConfig) => RelationQueryConfig
  ) => {
    const next = updater(draftConfig);
    if (next.elementKind !== elementKind) {
      handleElementKindChange(next.elementKind);
    }
    if (next.scope !== scope) {
      setScope(next.scope);
    }
    if (next.surahNumber !== undefined && next.surahNumber !== surahNumber) {
      setSurahNumber(next.surahNumber);
    }
    if (next.coordinateMode !== coordinateMode) {
      setCoordinateMode(next.coordinateMode);
    }
    if (next.onlyPrimePositioned !== onlyPrimePositioned) {
      setOnlyPrimePositioned(next.onlyPrimePositioned);
    }
    if (next.propertyA !== propertyA) {
      setPropertyA(next.propertyA);
    }
    if (next.propertyB !== propertyB) {
      setPropertyB(next.propertyB);
    }
    if (next.operator !== operator) {
      setOperator(next.operator);
    }
  };

  const draftWarningExplanation = buildRelationWarningExplanation({
    config: draftConfig,
    integrity: draftIntegrity,
    onUpdateConfig: applyDraftRelationUpdate,
  });

  const resultWarningExplanation = buildRelationWarningExplanation({
    config: committedConfig,
    integrity: evaluation.integrity,
    onUpdateConfig: applyDraftRelationUpdate,
  });

  const smallSampleExplanation =
    smallSampleItems.length > 0
      ? buildSmallSampleExplanation({
          sampleSize: smallSampleItems[0].sampleSize,
          threshold: smallSampleThreshold,
          shiftPoints: smallSampleItems[0].shift,
          groupLabel: smallSampleItems.map((i) => i.label).join(' و'),
          scope: committedConfig.scope,
          onExpandToQuran: () => setScope('quran'),
        })
      : null;

  const hierarchyExplanation = hierarchyAssessment
    ? buildHierarchyExplanation({
        assessment: hierarchyAssessment,
        onChangeElementKind: (kind) => handleElementKindChange(kind),
      })
    : null;

  const selectClass =
    'w-full px-2.5 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]';

  const renderPropertyOptions = (selectedKey: NumericPropertyKey) => {
    const hasSelectedInAvailable = availableProperties.some((p) => p.key === selectedKey);
    const fallbackDesc = getPropertyDescriptor(selectedKey);
    return (
      <>
        {!hasSelectedInAvailable && (
          <option value={selectedKey}>
            {PROPERTY_UX_META[selectedKey]?.plainLabel ?? fallbackDesc.label} (غير متاحة لهذا المستوى)
          </option>
        )}
        {groupedProperties.map((group) => (
          <optgroup key={group.groupLabel} label={group.groupLabel}>
            {group.items.map((p) => (
              <option key={p.key} value={p.key}>
                {PROPERTY_UX_META[p.key]?.plainLabel ?? p.label}
              </option>
            ))}
          </optgroup>
        ))}
      </>
    );
  };

  const propATooltip = propAMeta
    ? `${propAMeta.description} — ${propAMeta.example}${propAMeta.distinction ? ` (${propAMeta.distinction})` : ''}`
    : '';
  const propBTooltip = propBMeta
    ? `${propBMeta.description} — ${propBMeta.example}${propBMeta.distinction ? ` (${propBMeta.distinction})` : ''}`
    : '';
  const operatorTooltip = operatorMeta
    ? `${operatorMeta.questionMeaning} — ${operatorMeta.example}${operatorMeta.note ? ` (${operatorMeta.note})` : ''}`
    : '';

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* 1. 4-Card KPI Summary Strip (LettersLab Reference Style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="إجمالي العناصر المشمولة بالفحص وفق المقام النشط"
        >
          <div className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] mb-1">
            العناصر المفحوصة ({denomInfo.denominatorShortLabel})
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
            {isInvalidInput
              ? 'غير متاح'
              : !denomInfo.hasElements
                ? '0 — المقام = 0'
                : evaluation.totalCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 truncate">
            {committedFormulation.scopeSummary}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="عدد العناصر التي تحققت فيها العلاقة العددية المختارة"
        >
          <div className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] mb-1">
            الحالات المتطابقة
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
            {isInvalidInput
              ? 'غير متاح'
              : !denomInfo.hasElements
                ? 'غير متاح — لا توجد عناصر كافية للحساب (المقام = 0)'
                : `${evaluation.matchedCount.toLocaleString()} / ${evaluation.totalCount.toLocaleString()}`}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {evaluation.integrity.isIndependentDiscovery ? 'علاقة مستقلة' : evaluation.integrity.label}
          </div>
        </div>

        <div
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
          title="عدد العناصر التي لم تتحقق فيها العلاقة العددية المختارة"
        >
          <div className="text-[10px] font-bold text-[#8C6B37] dark:text-[#C5A16A] mb-1">
            غير المتطابقة
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
            {isInvalidInput ? 'غير متاح' : evaluation.unmatchedCount.toLocaleString()}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] mt-0.5 truncate">
            {committedFormulation.mathFormula}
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
          title="نسبة التطابق الإجمالية والفرق الوصفي عن خط الأساس غير الأولي"
        >
          <div className="text-[10px] font-bold text-[#F4F0E7]/80 mb-1 flex items-center gap-1">
            <GitCompare className="w-3 h-3 text-[#C5A16A] shrink-0" />
            <span>نسبة التطابق ({denomInfo.denominatorShortLabel})</span>
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-[#F4F0E7]">
            {isInvalidInput || !denomInfo.hasElements
              ? 'غير متاحة'
              : `${evaluation.matchPercentage.toFixed(2)}%${
                  evaluation.integrity.isIndependentDiscovery ? ' تطابق' : ' خام'
                }`}
          </div>
          {hasBaselineDiff && baselineComparison?.differencePercentagePoints !== null ? (
            <div
              data-testid="relation-baseline-diff-summary"
              className="text-[10px] font-mono tabular-nums text-[#C5A16A] font-bold mt-0.5"
            >
              الفرق: {formatSignedPercentagePoints(baselineComparison.differencePercentagePoints)} نقطة مئوية
            </div>
          ) : (
            <div className="text-[10px] text-[#F4F0E7]/75 mt-0.5">
              {statusLabel}
            </div>
          )}
        </div>
      </div>

      {/* 2. Integrated Horizontal Scope & Settings Toolbar */}
      {!hideSidebarControls && (
        <div
          data-testid="prime-settings-relations"
          className="p-3 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {/* Element Kind */}
              <div
                className="flex items-center gap-1 p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B]"
                title="تحديد الوحدة القرآنية التي يُحسب لها التطابق والخصائص المتاحة"
              >
                {([
                  { value: 'surah', label: 'السور' },
                  { value: 'verse', label: 'الآيات' },
                  { value: 'word', label: 'الكلمات' },
                  { value: 'letter', label: 'الحروف' },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleElementKindChange(opt.value)}
                    className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      elementKind === opt.value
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
                  onClick={() => setScope('surah')}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    scope === 'surah'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  داخل سورة
                </button>
                <button
                  type="button"
                  onClick={() => setScope('quran')}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    scope === 'quran'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  القرآن كاملاً
                </button>
              </div>

              {scope === 'surah' && (
                <select
                  value={surahNumber}
                  onChange={(e) => setSurahNumber(parseInt(e.target.value, 10))}
                  aria-label="سورة كاشف العلاقات"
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
                title="المحلي يعدّ من أول السورة، والعام يعدّ من أول المصحف"
              >
                <button
                  type="button"
                  onClick={() => setCoordinateMode('local')}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    coordinateMode === 'local'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  الموضع المحلي
                </button>
                <button
                  type="button"
                  onClick={() => setCoordinateMode('global')}
                  className={`px-2.5 py-1 rounded-[4px] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    coordinateMode === 'global'
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] font-bold shadow-xs'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  الموضع العام
                </button>
              </div>

              <label
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                title="قصر الفحص على العناصر الواقعة في مواضع أولية فقط"
              >
                <input
                  type="checkbox"
                  checked={onlyPrimePositioned}
                  onChange={(e) => setOnlyPrimePositioned(e.target.checked)}
                  className="accent-[#1A5C5C]"
                />
                <span>المواضع الأولية فقط</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* 3. Quick Presets Ribbon (Populate Draft Only — Never Auto-Run) */}
      <div className="p-2.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs flex items-center gap-1.5 overflow-x-auto scrollbar-none">
        <span className="text-[11px] font-bold whitespace-nowrap text-[#53605E] dark:text-[#B7C1BC] ml-1 shrink-0">
          قوالب جاهزة:
        </span>
        {RELATION_PRESET_DETAILS.map((preset) => {
          const isSelected = activePresetDetail?.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`relation-preset-${preset.id}`}
              onClick={() => applyPresetExample(preset.config)}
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

      {/* 4. Visual Everyday-Arabic Relation Builder */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2 bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span>كاشف العلاقات العددية</span>
            <span
              title="اختبر ما إذا كانت هناك علاقة رياضية بين خاصيتين في السور أو الآيات أو الكلمات أو الحروف"
              className="text-[#53605E] dark:text-[#8B9B96] cursor-help inline-flex items-center"
            >
              <Info className="w-3.5 h-3.5" />
            </span>
          </div>

          <span className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#8B9B96]">
            {draftFormulation.mathFormula}
          </span>
        </div>

        {/* 3-Part Visual Builder Row */}
        <div className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-3 border-b border-[#DED8C9] dark:border-[#33433F]">
          <div className="space-y-1 min-w-0">
            <label
              htmlFor="relation-property-a"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]"
              title={propATooltip}
            >
              <span>الخاصية الأولى</span>
              {propATooltip && (
                <Info className="w-3.5 h-3.5 text-[#53605E] dark:text-[#8B9B96] cursor-help shrink-0" />
              )}
            </label>
            <select
              id="relation-property-a"
              value={propertyA}
              onChange={(e) => setPropertyA(e.target.value as NumericPropertyKey)}
              className={selectClass}
              title={propATooltip}
            >
              {renderPropertyOptions(propertyA)}
            </select>
          </div>

          <div className="space-y-1 min-w-0">
            <label
              htmlFor="relation-operator"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]"
              title={operatorTooltip}
            >
              <span>العلاقة بينهما</span>
              {operatorTooltip && (
                <Info className="w-3.5 h-3.5 text-[#53605E] dark:text-[#8B9B96] cursor-help shrink-0" />
              )}
            </label>
            <select
              id="relation-operator"
              value={operator}
              onChange={(e) => setOperator(e.target.value as RelationOperator)}
              className={selectClass}
              title={operatorTooltip}
            >
              {RELATION_OPERATORS.map((op) => (
                <option key={op.value} value={op.value}>
                  {OPERATOR_UX_META[op.value]?.plainLabel ?? op.label}
                </option>
              ))}
            </select>
            {operator === 'second_is_prime' && operatorMeta?.note && (
              <p className="text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                {operatorMeta.note}
              </p>
            )}
          </div>

          <div className="space-y-1 min-w-0">
            <label
              htmlFor="relation-property-b"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]"
              title={propBTooltip}
            >
              <span>الخاصية الثانية</span>
              {propBTooltip && (
                <Info className="w-3.5 h-3.5 text-[#53605E] dark:text-[#8B9B96] cursor-help shrink-0" />
              )}
            </label>
            <select
              id="relation-property-b"
              value={propertyB}
              onChange={(e) => setPropertyB(e.target.value as NumericPropertyKey)}
              className={selectClass}
              title={propBTooltip}
            >
              {renderPropertyOptions(propertyB)}
            </select>
          </div>
        </div>

        {/* Live Sentence Preview + CTA + Advanced Details */}
        <div className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div
              data-testid="relation-draft-formulation"
              className="px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] flex-1 min-w-0"
            >
              <p className="text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] leading-relaxed">
                {draftFormulation.fullSentence}
              </p>
            </div>

            <ResearchButton
              variant="primary"
              size="md"
              icon={<Play className="w-4 h-4" />}
              onClick={handleRun}
              disabled={isDraftInvalid}
            >
              فحص العلاقة العددية
            </ResearchButton>
          </div>

          {!draftIntegrity.isIndependentDiscovery && draftWarningExplanation && (
            <PlainWarningCard
              dataTestId="draft-relation-integrity-warning"
              tone={draftIntegrity.status === 'prefilter_circular' ? 'warning' : 'error'}
              prefixLabel={`${draftIntegrity.label}:`}
              explanation={draftWarningExplanation}
            />
          )}

          {hasPendingChanges && (
            <div
              data-testid="relation-pending-changes-notice"
              className="px-3 py-2 rounded-[6px] border border-[#C5A16A]/55 bg-[#F5F2E9] dark:bg-[#121C1B] text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A]"
            >
              توجد تعديلات في المسودة لم تُفحص بعد — اضغط «فحص العلاقة العددية» لتحديث النتائج.
            </div>
          )}

          {/* Collapsible Advanced Settings */}
          <details
            data-testid="relation-advanced-settings"
            className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 text-xs"
          >
            <summary className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0]">
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>إعدادات متقدمة</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </summary>

            <div className="mt-2.5 pt-2.5 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 flex flex-wrap items-center gap-5">
              <label
                className="inline-flex items-center gap-2 text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer"
                title="تقارن نسبة تحقق العلاقة في المواضع الأولية بنسبة تحققها في المواضع غير الأولية داخل النطاق نفسه"
              >
                <input
                  type="checkbox"
                  data-testid="relation-baseline-toggle"
                  checked={showBaselineComparison}
                  onChange={(e) => setShowBaselineComparison(e.target.checked)}
                  disabled={!onlyPrimePositioned && !committedConfig.onlyPrimePositioned}
                  className="accent-[#1A5C5C]"
                />
                <span
                  className={
                    !onlyPrimePositioned && !committedConfig.onlyPrimePositioned ? 'opacity-60' : ''
                  }
                >
                  المقارنة المرجعية بخط الأساس
                </span>
              </label>

              <label
                htmlFor="relation-small-sample-threshold"
                className="inline-flex items-center gap-2 text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]"
                title={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}
              >
                <span>حد العينة الصغيرة (≤):</span>
                <input
                  id="relation-small-sample-threshold"
                  type="number"
                  data-testid="relation-small-sample-threshold-input"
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
      </section>

      {/* 5. Results Workspace */}
      <section
        className={`rounded-[8px] border bg-[#FBF9F2] dark:bg-[#172322] shadow-xs overflow-hidden ${
          hasPendingChanges
            ? 'border-[#C5A16A]/65'
            : 'border-[#DED8C9] dark:border-[#33433F]'
        }`}
      >
        {hasPendingChanges && (
          <div className="px-4 py-2 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#C5A16A]/45 text-xs text-[#8C6B37] dark:text-[#C5A16A] font-medium">
            نتائج الفحص السابق — لا تعكس التعديلات الجديدة في المسودة بعد.
          </div>
        )}

        {/* Tested Summary & Integrity Badge */}
        <div
          data-testid="relation-results-what-tested"
          className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F2]/60 dark:bg-[#121C1B]/50"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs sm:leading-[var(--text-sm--line-height)] font-bold text-[#122B2A] dark:text-[#F4F0E7]">
              {committedFormulation.fullSentence}
            </p>
            <div className="text-[11px] text-[#53605E] dark:text-[#8B9B96] flex flex-wrap items-center gap-2">
              <span>{committedFormulation.scopeSummary}</span>
              <span className="text-[#C5A16A]">·</span>
              <span>المقام: {denomInfo.denominatorLabel}</span>
            </div>
          </div>

          <span
            data-testid="relation-result-badge"
            title={
              evaluation.integrity.isIndependentDiscovery
                ? 'الخاصيتان متمايزتان ولا تعتمد النتيجة على التصفية المسبقة.'
                : evaluation.integrity.summary
            }
            className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[4px] border font-bold shrink-0 ${getRelationIntegrityToneClasses(
              evaluation.integrity.status
            )}`}
          >
            {evaluation.integrity.isIndependentDiscovery ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>

        {/* Baseline Comparison (Compact) */}
        <div className="border-b border-[#DED8C9] dark:border-[#33433F]">
          {baselineComparison ? (
            <BaselineComparisonPanel
              comparison={baselineComparison}
              testId="relation-baseline-comparison"
              subjectLabel="العلاقة"
              smallSampleThreshold={smallSampleThreshold}
              hideSmallSampleNotices
              hideMethodologyDetails
              onDisablePrimeFilter={() => setOnlyPrimePositioned(false)}
            />
          ) : (
            <div className="px-4 py-2.5 text-xs text-[#4D6260] dark:text-[#8B9B96]">
              {!committedConfig.onlyPrimePositioned
                ? 'المقارنة بين المواضع الأولية وغير الأولية غير مفعّلة لأن الاختبار الحالي يشمل جميع العناصر دون تصفية بالأولية.'
                : 'المقارنة المرجعية بخط الأساس معطّلة حالياً من «الإعدادات المتقدمة».'}
            </div>
          )}
        </div>

        {/* Limits & Warnings (Concise Badges Only) */}
        <div
          data-testid="relation-limits-section"
          className="px-4 py-2.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2]/60 dark:bg-[#121C1B]/50 space-y-2 text-xs"
        >
          {!hasResultWarnings && (
            <div className="flex items-center justify-between gap-2 text-[#15803D] dark:text-[#22C55E]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>فحص سليم من التكرار الدائري والهرمي</span>
              </span>
            </div>
          )}

          {!evaluation.integrity.isIndependentDiscovery && resultWarningExplanation && (
            <PlainWarningCard
              dataTestId="relation-integrity-banner"
              tone={evaluation.integrity.status === 'prefilter_circular' ? 'warning' : 'error'}
              prefixLabel={
                evaluation.integrity.status === 'prefilter_circular'
                  ? 'نتيجة دائرية أو مقيدة بالتصفية المسبقة:'
                  : evaluation.integrity.status === 'tautological'
                    ? 'تنبيه علاقة حتمية أو متطابقة بالتعريف:'
                    : 'تنبيه مدخلات غير صالحة:'
              }
              explanation={resultWarningExplanation}
              compact
            />
          )}

          {smallSampleItems.length > 0 && smallSampleExplanation && (
            <PlainWarningCard
              dataTestId="relation-small-sample-warning"
              tone="warning"
              iconKind="circle"
              compact
              explanation={smallSampleExplanation}
              detailsLabel="لماذا نُنبّه عند العينة الصغيرة؟ عرض الشرح والمثال"
              extraSummaryContent={
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {smallSampleItems.map((item, idx) => (
                    <span key={`${item.label}-${idx}`}>
                      <strong className="text-[#8C6B37] dark:text-[#C5A16A]">
                        عينة صغيرة ({item.label}):
                      </strong>{' '}
                      المقام ={' '}
                      <span className="font-mono tabular-nums">
                        {item.sampleSize.toLocaleString()}
                      </span>{' '}
                      (تغيّر عنصر واحد يبدّل النسبة بـ {item.shift.toFixed(2)} نقطة مئوية)
                    </span>
                  ))}
                </div>
              }
            />
          )}

          {hierarchyAssessment?.hasInheritedProperties &&
            hierarchyAssessment.warningMessage &&
            hierarchyExplanation && (
              <PlainWarningCard
                dataTestId="relation-hierarchy-warning"
                tone="info"
                iconKind="layers"
                compact
                prefixLabel={`${hierarchyAssessment.warningTitle}:`}
                explanation={hierarchyExplanation}
                detailsLabel="لماذا يحدث التكرار الهرمي؟ عرض الشرح والمثال"
              />
            )}

          <details data-testid="relation-methodology-details" className="text-[11px] text-[#53605E] dark:text-[#8B9B96]">
            <summary className="inline-flex items-center gap-1 cursor-pointer font-bold hover:text-[#1A5C5C] dark:hover:text-[#79A9A0]">
              <Info className="w-3 h-3 shrink-0" />
              <span>تفاصيل منهجية</span>
            </summary>
            <div className="mt-2 pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 space-y-1 leading-relaxed text-[#162E2D] dark:text-[#B7C1BC]">
              <p>{evaluation.integrity.summary}</p>
              <p>{baselineComparison?.methodologyNote || BASELINE_METHODOLOGY_NOTE}</p>
              <p>{DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}</p>
            </div>
          </details>
        </div>

        {/* Cases Header + Matched/Unmatched + Table/Cards Toggle */}
        <div className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              سجل الحالات المفحوصة
            </span>
            <SegmentedControl<'matched' | 'unmatched'>
              size="sm"
              value={resultTab}
              onChange={setResultTab}
              options={[
                {
                  value: 'matched',
                  label: 'الحالات المتطابقة',
                  count: evaluation.matchedCount.toLocaleString(),
                },
                {
                  value: 'unmatched',
                  label: 'الحالات غير المتطابقة',
                  count: evaluation.unmatchedCount.toLocaleString(),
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

        {pagedItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
            لا توجد حالات ضمن هذه الفئة لهذه العلاقة.
          </div>
        ) : casesViewMode === 'cards' ? (
          <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {pagedItems.map((item, idx) => (
              <div
                key={`${item.globalPosition}-${idx}`}
                className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className={`${quranFontClass} text-xl text-[#0F1419] dark:text-[#F4F0E7]`}>
                      {item.displayText}
                    </div>
                    <div className="text-[11px] font-bold text-[#53605E] dark:text-[#8B9B96]">
                      {formatSurahName(item.surahName)}
                      {item.verseNumber ? ` (${item.verseNumber})` : ''}
                    </div>
                  </div>
                  <div className="text-left font-mono tabular-nums text-[11px]">
                    <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      محلي #{item.localPosition.toLocaleString()}
                    </div>
                    <div className="text-[#1A5C5C] dark:text-[#79A9A0]">
                      عام #{item.globalPosition.toLocaleString()}
                    </div>
                  </div>
                </div>

                {committedConfig.elementKind === 'verse' && item.contextSnippet && (
                  <p
                    data-testid={`relation-case-verse-snippet-${item.globalPosition}`}
                    className={`${quranFontClass} text-base leading-[1.9] text-[#122B2A] dark:text-[#F4F0E7]`}
                    dir="rtl"
                    title={item.contextSnippet}
                  >
                    {formatVerseSnippet(item.contextSnippet, 7)}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 text-[11px]">
                  <span className="font-mono tabular-nums font-bold text-[#122B2A] dark:text-[#F4F0E7]">
                    {item.valueA.toLocaleString()} · {item.valueB.toLocaleString()} ({item.detailText})
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenInReader(item.surahNumber, item.verseNumber ?? 1)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] font-bold cursor-pointer shrink-0"
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>المصحف</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto max-w-full">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#162E2D] dark:text-[#B7C1BC]">
                  <th className="py-2.5 px-3 font-bold">العنصر</th>
                  <th className="py-2.5 px-3 font-bold">السورة والآية</th>
                  <th className="py-2.5 px-3 font-bold">الموضع المحلي</th>
                  <th className="py-2.5 px-3 font-bold">الموضع العام</th>
                  <th className="py-2.5 px-3 font-bold">القيمة ١</th>
                  <th className="py-2.5 px-3 font-bold">القيمة ٢</th>
                  <th className="py-2.5 px-3 font-bold">التحقق الحسابي</th>
                  <th className="py-2.5 px-3 font-bold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DED8C9]/60 dark:divide-[#33433F]/60">
                {pagedItems.map((item, idx) => (
                  <tr
                    key={`${item.globalPosition}-${idx}`}
                    className="hover:bg-[#F5F2E9]/70 dark:hover:bg-[#121C1B]/60"
                  >
                    <td className="py-2.5 px-3">
                      <div className={`${quranFontClass} text-base text-[#122B2A] dark:text-[#F4F0E7]`}>
                        {item.displayText}
                      </div>
                      {committedConfig.elementKind === 'verse' && item.contextSnippet && (
                        <div
                          data-testid={`relation-case-verse-snippet-${item.globalPosition}`}
                          className={`${quranFontClass} text-sm text-[#4D6260] dark:text-[#B7C1BC] leading-relaxed mt-0.5 max-w-xs`}
                          dir="rtl"
                          title={item.contextSnippet}
                        >
                          {formatVerseSnippet(item.contextSnippet, 6)}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      {formatSurahName(item.surahName)}
                      {item.verseNumber ? ` (${item.verseNumber})` : ''}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                      #{item.localPosition.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      #{item.globalPosition.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold">
                      {item.valueA.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums font-bold">
                      {item.valueB.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-[#162E2D] dark:text-[#B7C1BC]">
                      {item.detailText}
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => onOpenInReader(item.surahNumber, item.verseNumber ?? 1)}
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
    </div>
  );
};
