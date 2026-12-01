import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  GitCompare,
  Info,
  Layers,
  Play,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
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
import {
  describeTargetPopulation,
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

  // Load guiding example into DRAFT only — never auto-run without explicit user click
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

  const draftTargetSummary = useMemo(
    () => describeTargetPopulation(draftConfig, lookupSurahName),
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
        includeContextSnippet: false,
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

  const conciseIntegritySummary = evaluation.integrity.isIndependentDiscovery
    ? 'الخاصيتان متمايزتان ولا تعتمد النتيجة على التصفية المسبقة.'
    : evaluation.integrity.summary;

  const hasResultWarnings =
    !evaluation.integrity.isIndependentDiscovery ||
    smallSampleItems.length > 0 ||
    Boolean(hierarchyAssessment?.hasInheritedProperties) ||
    Boolean(isBlockedBaseline);

  const selectClass =
    'w-full px-2.5 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs text-[#122B2A] dark:text-[#F4F0E7] focus-visible:outline-2 focus-visible:outline-[#1A5C5C]';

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

  return (
    <div className="space-y-5">
      {/* =====================================================================
          SETUP WORKSPACE: Steps 1 -> 5 + Basic/Advanced Settings + Run Action
         ===================================================================== */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        {/* Step 1: What do you want to test? + Guiding Learning Examples */}
        <div className="px-4 py-4 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] space-y-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
              <GitCompare className="w-3.5 h-3.5 shrink-0" />
              <span>كاشف العلاقات العددية</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
              ١. ماذا تريد أن تختبر؟
            </h2>
            <p className="text-xs sm:text-[13px] text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed">
              اختبر ما إذا كانت هناك علاقة عددية بين خاصيتين من خصائص السور أو الآيات أو الكلمات أو الحروف.
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
              أمثلة استرشادية لتعلّم فكرة الاختبار (اختر مثالاً لتعبئة الإعدادات ثم عدّلها أو شغّل الفحص):
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {RELATION_PRESET_DETAILS.map((preset) => {
                const isSelected = activePresetDetail?.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`relation-preset-${preset.id}`}
                    onClick={() => applyPresetExample(preset.config)}
                    className={`text-right px-3 py-2.5 rounded-[6px] border transition-colors cursor-pointer space-y-1 ${
                      isSelected
                        ? 'border-[#1A5C5C] dark:border-[#79A9A0] bg-[#1A5C5C]/8 dark:bg-[#2B7470]/20'
                        : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] hover:border-[#1A5C5C]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] leading-snug">
                      {preset.label}
                    </div>
                    <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-relaxed">
                      {preset.whatItTests}
                    </p>
                  </button>
                );
              })}
            </div>

            {activePresetDetail && (
              <div
                data-testid="relation-preset-explanation"
                className="px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70 text-xs text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed"
              >
                <span className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                  الغرض من المثال المختار:{' '}
                </span>
                <span>{activePresetDetail.whyUseful}</span>{' '}
                <span className="text-[#4D6260] dark:text-[#8B9B96]">
                  يمكنك تعديل أي خطوة أدناه بحرية قبل الضغط على «فحص العلاقة العددية».
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Basic Settings: Full interactive controls in standalone mode, or live scope summary when hosted in sidebar */}
        {!hideSidebarControls ? (
          <div
            data-testid="relation-basic-settings"
            className="px-4 py-4 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2]/60 dark:bg-[#121C1B]/50 space-y-3"
          >
            <div className="text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]">
              الإعدادات الأساسية: على أي عناصر نُجري الاختبار؟
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5 min-w-0">
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">
                  مستوى العنصر:
                </label>
                <SegmentedControl<PrimeElementKind>
                  size="sm"
                  fullWidth
                  value={elementKind}
                  onChange={handleElementKindChange}
                  options={[
                    { value: 'surah', label: 'السور' },
                    { value: 'verse', label: 'الآيات' },
                    { value: 'word', label: 'الكلمات' },
                    { value: 'letter', label: 'الحروف' },
                  ]}
                />
                <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-snug">
                  يحدد الوحدة التي يُحسب لها التطابق والخصائص المتاحة لها.
                </p>
              </div>

              <div className="space-y-1.5 min-w-0">
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">
                  نطاق التحليل:
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl<PrimeScope>
                    size="sm"
                    value={scope}
                    onChange={setScope}
                    options={[
                      { value: 'quran', label: 'القرآن كاملاً' },
                      { value: 'surah', label: 'سورة محددة' },
                    ]}
                  />
                  {scope === 'surah' && (
                    <select
                      value={surahNumber}
                      onChange={(e) => setSurahNumber(parseInt(e.target.value, 10))}
                      aria-label="سورة التحليل"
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
                <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-snug">
                  يحصر الفحص في سورة واحدة أو يشمل المصحف كله (114 سورة).
                </p>
              </div>

              <div className="space-y-1.5 min-w-0">
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">
                  مرجعية الموضع والتصفية:
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <SegmentedControl<PrimeCoordinateMode>
                    size="sm"
                    value={coordinateMode}
                    onChange={setCoordinateMode}
                    options={[
                      { value: 'local', label: 'محلي' },
                      { value: 'global', label: 'عام' },
                    ]}
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyPrimePositioned}
                      onChange={(e) => setOnlyPrimePositioned(e.target.checked)}
                      className="accent-[#1A5C5C]"
                    />
                    <span>المواضع الأولية فقط</span>
                  </label>
                </div>
                <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-snug">
                  المحلي يعدّ من أول السورة والعام من أول المصحف؛ والتصفية تقصر الاختبار على المواضع الأولية.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div
            data-testid="relation-scope-summary-strip"
            className="px-4 py-2.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2]/65 dark:bg-[#121C1B]/50 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#162E2D] dark:text-[#B7C1BC]">
              <span className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">
                نطاق العناصر المشمولة بالاختبار:
              </span>
              <span>المستوى: {draftTargetSummary.elementLabel}</span>
              <span className="text-[#C5A16A]" aria-hidden="true">·</span>
              <span>النطاق: {draftTargetSummary.scopeLabel}</span>
              <span className="text-[#C5A16A]" aria-hidden="true">·</span>
              <span>المرجعية: {draftTargetSummary.coordinateLabel}</span>
              <span className="text-[#C5A16A]" aria-hidden="true">·</span>
              <span>التصفية: {draftTargetSummary.filterLabel}</span>
            </div>
            <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
              يمكن تعديل هذه الإعدادات الأساسية من اللوحة الجانبية.
            </span>
          </div>
        )}

        {/* Steps 2, 3, 4: Property A -> Operator -> Property B with Plain-Arabic Explanations */}
        <div className="px-4 py-4 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/65 dark:bg-[#121C1B]/70 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Step 2: Property A */}
          <div className="space-y-2 min-w-0">
            <label
              htmlFor="relation-property-a"
              className="block text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]"
            >
              ٢. اختر الخاصية الأولى (الطرف الأول):
            </label>
            <select
              id="relation-property-a"
              value={propertyA}
              onChange={(e) => setPropertyA(e.target.value as NumericPropertyKey)}
              className={selectClass}
            >
              {renderPropertyOptions(propertyA)}
            </select>
            {propAMeta && (
              <div className="space-y-1 text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-relaxed">
                <p className="text-[#162E2D] dark:text-[#B7C1BC]">{propAMeta.description}</p>
                <p>{propAMeta.example}</p>
                {propAMeta.distinction && (
                  <p className="text-[#8C6B37] dark:text-[#C5A16A]">{propAMeta.distinction}</p>
                )}
              </div>
            )}
          </div>

          {/* Step 3: Relation Operator */}
          <div className="space-y-2 min-w-0">
            <label
              htmlFor="relation-operator"
              className="block text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]"
            >
              ٣. اختر العلاقة الرياضية:
            </label>
            <select
              id="relation-operator"
              value={operator}
              onChange={(e) => setOperator(e.target.value as RelationOperator)}
              className={selectClass}
            >
              {RELATION_OPERATORS.map((op) => (
                <option key={op.value} value={op.value}>
                  {OPERATOR_UX_META[op.value]?.plainLabel ?? op.label}
                </option>
              ))}
            </select>
            {operatorMeta && (
              <div className="space-y-1 text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-relaxed">
                <p className="text-[#162E2D] dark:text-[#B7C1BC]">{operatorMeta.questionMeaning}</p>
                <p>{operatorMeta.example}</p>
                {operatorMeta.note && (
                  <p className="text-[#8C6B37] dark:text-[#C5A16A]">{operatorMeta.note}</p>
                )}
              </div>
            )}
          </div>

          {/* Step 4: Property B */}
          <div className="space-y-2 min-w-0">
            <label
              htmlFor="relation-property-b"
              className="block text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]"
            >
              ٤. اختر الخاصية الثانية (الطرف الثاني):
            </label>
            <select
              id="relation-property-b"
              value={propertyB}
              onChange={(e) => setPropertyB(e.target.value as NumericPropertyKey)}
              className={selectClass}
            >
              {renderPropertyOptions(propertyB)}
            </select>
            {propBMeta && (
              <div className="space-y-1 text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-relaxed">
                <p className="text-[#162E2D] dark:text-[#B7C1BC]">{propBMeta.description}</p>
                <p>{propBMeta.example}</p>
                {propBMeta.distinction && (
                  <p className="text-[#8C6B37] dark:text-[#C5A16A]">{propBMeta.distinction}</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Step 5: Dynamic Arabic Formulation Preview + Run Action + Collapsible Advanced Settings */}
        <div className="px-4 py-4 sm:px-6 space-y-3.5">
          <div
            data-testid="relation-draft-formulation"
            className="px-3.5 py-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] space-y-1.5"
          >
            <div className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
              ٥. صياغة العلاقة قبل الاختبار
            </div>
            <p className="text-sm font-bold text-[#122B2A] dark:text-[#F4F0E7] leading-relaxed">
              {draftFormulation.fullSentence}
            </p>
            <div className="text-xs text-[#4D6260] dark:text-[#8B9B96]">
              <span>الصيغة الرياضية: </span>
              <span className="font-mono text-[#162E2D] dark:text-[#B7C1BC]">
                {draftFormulation.mathFormula}
              </span>
            </div>
          </div>

          {/* Draft validation / methodological preview warnings before running */}
          {!draftIntegrity.isIndependentDiscovery && (
            <div
              data-testid="draft-relation-integrity-warning"
              className={`px-3 py-2.5 rounded-[6px] border text-xs flex items-start gap-2 ${getRelationIntegrityToneClasses(
                draftIntegrity.status
              )}`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5 leading-relaxed">
                <div>
                  <strong>تنبيه قبل التشغيل ({draftIntegrity.label}):</strong>{' '}
                  {draftIntegrity.summary}
                </div>
                {isDraftInvalid && (
                  <div>
                    أصلح هذا الإعداد في الخطوات أعلاه ليتمكن المحرك من تشغيل اختبار صالح.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Primary CTA Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <ResearchButton
                variant="primary"
                size="md"
                icon={<Play className="w-4 h-4" />}
                onClick={handleRun}
                disabled={isDraftInvalid}
              >
                فحص العلاقة العددية
              </ResearchButton>

              {hasPendingChanges && !isDraftInvalid && (
                <span className="text-xs font-medium text-[#8C6B37] dark:text-[#C5A16A]">
                  لديك تعديلات جديدة في المسودة لم تُختبر بعد.
                </span>
              )}
            </div>
          </div>

          {hasPendingChanges && (
            <div
              data-testid="relation-pending-changes-notice"
              className="px-3 py-2 rounded-[6px] border border-[#C5A16A]/55 bg-[#F5F2E9] dark:bg-[#121C1B] text-xs text-[#8C6B37] dark:text-[#C5A16A]"
            >
              توجد تعديلات غير مطبّقة في المسودة؛ النتائج المعروضة أدناه ما زالت تخص الفحص السابق حتى تضغط «فحص العلاقة العددية».
            </div>
          )}

          {/* Collapsible Advanced Settings (always mounted in DOM for tests & immediate interaction when opened) */}
          <details
            data-testid="relation-advanced-settings"
            className="pt-2 border-t border-[#DED8C9]/80 dark:border-[#33433F]/80 text-xs"
          >
            <summary className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] focus-visible:outline-2 focus-visible:outline-[#1A5C5C]">
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>إعدادات متقدمة (المقارنة المرجعية وحد تنبيه العينة)</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </summary>

            <div className="mt-3 pt-3 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer">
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
                      !onlyPrimePositioned && !committedConfig.onlyPrimePositioned
                        ? 'opacity-60'
                        : ''
                    }
                  >
                    المقارنة المرجعية بخط الأساس
                  </span>
                </label>
                <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-relaxed">
                  تقارن نسبة تحقق العلاقة في المواضع الأولية بنسبة تحققها في المواضع غير الأولية داخل النطاق نفسه (عند تفعيل التصفية بالمواضع الأولية).
                </p>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="relation-small-sample-threshold"
                  className="inline-flex items-center gap-2 text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]"
                >
                  <span>حد تنبيه العينة الصغيرة (≤):</span>
                  <input
                    id="relation-small-sample-threshold"
                    type="number"
                    data-testid="relation-small-sample-threshold-input"
                    min={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.minThreshold}
                    max={DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.maxThreshold}
                    step={1}
                    value={smallSampleThreshold}
                    onChange={(e) =>
                      setSmallSampleThreshold(
                        normalizeSmallSampleThreshold(Number(e.target.value))
                      )
                    }
                    className="w-16 px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-xs font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]"
                  />
                </label>
                <p className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] leading-relaxed">
                  يُظهر تنبيهاً عندما يكون عدد العناصر المفحوصة صغيراً بحيث يغيّر العنصر الواحد النسبة بشكل ملموس.
                </p>
              </div>
            </div>
          </details>
        </div>
      </section>

      {/* =====================================================================
          RESULTS WORKSPACE: Organized Around 4 Clear Questions + Cases Table
         ===================================================================== */}
      <section
        className={`rounded-[8px] border bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden ${
          hasPendingChanges
            ? 'border-[#C5A16A]/65'
            : 'border-[#DED8C9] dark:border-[#33433F]'
        }`}
      >
        {hasPendingChanges && (
          <div className="px-4 py-2 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#C5A16A]/45 text-xs text-[#8C6B37] dark:text-[#C5A16A] font-medium">
            نتائج الفحص السابق — هذه النتائج تخص الإعدادات السابقة ولا تعكس التعديلات الجديدة في المسودة حتى تضغط «فحص العلاقة العددية».
          </div>
        )}

        {/* Question A: What did we test? */}
        <div
          data-testid="relation-results-what-tested"
          className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2]/60 dark:bg-[#121C1B]/50 space-y-1.5"
        >
          <div className="text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
            أ. ماذا اختبرنا؟
          </div>
          <p className="text-sm font-bold text-[#122B2A] dark:text-[#F4F0E7] leading-relaxed">
            {committedFormulation.fullSentence}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4D6260] dark:text-[#8B9B96]">
            <span>{committedFormulation.scopeSummary}</span>
            <span className="text-[#C5A16A]" aria-hidden="true">·</span>
            <span>الصيغة: <span className="font-mono">{committedFormulation.mathFormula}</span></span>
            <span className="text-[#C5A16A]" aria-hidden="true">·</span>
            <span>المقام: {denomInfo.denominatorLabel}</span>
          </div>
        </div>

        {/* Question B: What was the result? */}
        <div
          data-testid="relation-integrity-banner"
          className="px-4 py-4 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
              ب. ماذا كانت النتيجة؟
            </div>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                data-testid="relation-result-badge"
                className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[4px] border font-bold ${getRelationIntegrityToneClasses(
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
          </div>

          <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed">
            {conciseIntegritySummary}
          </p>

          {/* Primary KPI Strip (No duplicate numbers) */}
          <div
            className={`grid grid-cols-1 gap-2.5 ${
              hasBaselineDiff ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            <div className="px-3 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B]">
              <div className="text-[11px] font-medium text-[#4D6260] dark:text-[#8B9B96]">
                العناصر المطابقة / إجمالي المفحوصة ({denomInfo.denominatorShortLabel})
              </div>
              <div className="mt-1 text-sm font-mono tabular-nums font-bold text-[#122B2A] dark:text-[#F4F0E7]">
                {isInvalidInput
                  ? 'غير متاح'
                  : !denomInfo.hasElements
                    ? 'غير متاح — لا توجد عناصر كافية للحساب (المقام = 0)'
                    : `${evaluation.matchedCount.toLocaleString()} / ${evaluation.totalCount.toLocaleString()}`}
              </div>
            </div>

            <div className="px-3 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B]">
              <div className="text-[11px] font-medium text-[#4D6260] dark:text-[#8B9B96]">
                نسبة التطابق ({denomInfo.denominatorShortLabel})
              </div>
              <div className="mt-1 text-sm font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                {isInvalidInput || !denomInfo.hasElements
                  ? 'غير متاحة'
                  : `${evaluation.matchPercentage.toFixed(2)}%${
                      evaluation.integrity.isIndependentDiscovery ? ' تطابق' : ' خام'
                    }`}
              </div>
            </div>

            {hasBaselineDiff && baselineComparison?.differencePercentagePoints !== null && (
              <div
                data-testid="relation-baseline-diff-summary"
                className="px-3 py-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B]"
              >
                <div className="text-[11px] font-medium text-[#4D6260] dark:text-[#8B9B96]">
                  الفرق الوصفي بين النسبتين (الأولية − غير الأولية)
                </div>
                <div className="mt-1 text-sm font-mono tabular-nums font-bold text-[#122B2A] dark:text-[#F4F0E7]">
                  {formatSignedPercentagePoints(baselineComparison.differencePercentagePoints)} نقطة مئوية
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Question C: How do we compare the result? */}
        <div className="border-b border-[#DED8C9] dark:border-[#33433F]">
          <div className="px-4 pt-3.5 pb-1.5 sm:px-6 bg-[#F5F2E9]/60 dark:bg-[#121C1B]/70 space-y-1">
            <div className="text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
              ج. كيف نقارن النتيجة؟
            </div>
            {baselineComparison ? (
              <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed">
                يوضح الجدول التالي نسبة تحقق العلاقة نفسها في المواضع الأولية مقارنةً بالمواضع غير الأولية وفي المجتمع الكامل؛ والفرق المعروض وصفي فقط ولا يعني علاقة سببية أو دلالة إحصائية.
              </p>
            ) : (
              <p className="text-xs text-[#4D6260] dark:text-[#8B9B96] leading-relaxed pb-2">
                {!committedConfig.onlyPrimePositioned
                  ? 'المقارنة بين المواضع الأولية وغير الأولية غير مفعّلة لأن الاختبار الحالي يشمل جميع العناصر دون تصفية بالأولية.'
                  : 'المقارنة المرجعية بخط الأساس معطّلة حالياً من «الإعدادات المتقدمة».'}
              </p>
            )}
          </div>

          {baselineComparison && (
            <BaselineComparisonPanel
              comparison={baselineComparison}
              testId="relation-baseline-comparison"
              subjectLabel="العلاقة"
              smallSampleThreshold={smallSampleThreshold}
              hideDiffSummary
              hideSmallSampleNotices
              hideMethodologyDetails
            />
          )}
        </div>

        {/* Question D: What are the limits of this result? */}
        <div
          data-testid="relation-limits-section"
          className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2]/70 dark:bg-[#121C1B]/50 space-y-2.5"
        >
          <div className="text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
            د. ما حدود هذه النتيجة؟
          </div>

          {!hasResultWarnings && (
            <div className="flex items-center gap-2 text-xs text-[#15803D] dark:text-[#22C55E]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                لا توجد تحذيرات دائرية أو عينة صغيرة أو تبعية هرمية في هذا الاختبار؛ مع بقاء النتيجة وصفية ضمن نطاقها.
              </span>
            </div>
          )}

          {!evaluation.integrity.isIndependentDiscovery && (
            <div
              data-testid="relation-limit-integrity-card"
              className={`px-3 py-2 rounded-[6px] border text-xs flex items-start gap-2 ${getRelationIntegrityToneClasses(
                evaluation.integrity.status
              )}`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5 leading-relaxed">
                <div className="font-bold">
                  {evaluation.integrity.status === 'prefilter_circular'
                    ? 'تنبيه علاقة دائرية بسبب التصفية المسبقة'
                    : evaluation.integrity.status === 'tautological'
                      ? 'تنبيه علاقة حتمية أو متطابقة بالتعريف'
                      : 'تنبيه مدخلات غير صالحة'}
                </div>
                <p>{evaluation.integrity.summary}</p>
              </div>
            </div>
          )}

          {/* Deduplicated Small-Sample Alert */}
          {smallSampleItems.length > 0 && (
            <div
              data-testid="relation-small-sample-warning"
              className="px-3 py-2 rounded-[6px] border border-[#C5A16A]/50 bg-[#F5F2E9]/80 dark:bg-[#121C1B]/80 text-xs text-[#122B2A] dark:text-[#F4F0E7] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#8C6B37] dark:text-[#C5A16A]" />
              <div className="space-y-0.5 min-w-0">
                {smallSampleItems.map((item, idx) => (
                  <p key={`${item.label}-${idx}`} className="leading-relaxed">
                    <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                      عينة صغيرة ({item.label}):
                    </span>{' '}
                    المقام ={' '}
                    <span className="font-mono tabular-nums font-bold">
                      {item.sampleSize.toLocaleString()}
                    </span>{' '}
                    — تغيّر عنصر واحد يبدّل النسبة بمقدار{' '}
                    <span className="font-mono tabular-nums font-bold">
                      {item.shift.toFixed(2)} نقطة مئوية
                    </span>
                    .
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Concise Hierarchical Dependency Notice */}
          {hierarchyAssessment?.hasInheritedProperties && (
            <div
              data-testid="relation-hierarchy-warning"
              className="px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#14201F] text-xs text-[#162E2D] dark:text-[#B7C1BC] flex items-start gap-2"
            >
              <Layers className="w-4 h-4 shrink-0 mt-0.5 text-[#1A5C5C] dark:text-[#79A9A0]" />
              <p className="leading-relaxed">
                <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">تجميع هرمي:</strong> الحساب على مستوى «
                {hierarchyAssessment.evaluationLevelLabel}» بخصائص موروثة من مستوى أعلى (
                {hierarchyAssessment.inheritedProperties.map((p) => p.shortLabel).join('، ')})؛ لذا فإن تكرارها عبر العناصر التابعة لا يُعدّ ملاحظات مستقلة.
              </p>
            </div>
          )}

          {/* Single Collapsible Methodological Details Section */}
          <details
            data-testid="relation-methodology-details"
            className="text-xs text-[#4D6260] dark:text-[#8B9B96] pt-1"
          >
            <summary className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-[#162E2D] dark:text-[#B7C1BC] hover:text-[#1A5C5C] dark:hover:text-[#79A9A0] focus-visible:outline-2 focus-visible:outline-[#1A5C5C]">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>تفاصيل منهجية وحدود التفسير</span>
            </summary>
            <div className="mt-2.5 pt-2.5 border-t border-[#DED8C9]/80 dark:border-[#33433F]/80 space-y-2 leading-relaxed text-[#162E2D] dark:text-[#B7C1BC]">
              <div>
                <span className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">الاستقلال المنطقي وسلامة التعريف: </span>
                <span>{evaluation.integrity.summary}</span>
                {evaluation.integrity.issues.length > 1 && (
                  <ul className="mt-1 list-disc pr-4 space-y-0.5">
                    {evaluation.integrity.issues.map((issue, idx) => (
                      <li key={`${issue.code}-${idx}`}>{issue.message}</li>
                    ))}
                  </ul>
                )}
              </div>

              {hierarchyAssessment?.hasInheritedProperties && hierarchyAssessment.warningMessage && (
                <div>
                  <span className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">التبعية البنيوية والهرمية: </span>
                  <span>{hierarchyAssessment.warningMessage}</span>
                </div>
              )}

              <div>
                <span className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">طبيعة خط الأساس وحدود الاستدلال: </span>
                <span>{baselineComparison?.methodologyNote || BASELINE_METHODOLOGY_NOTE}</span>
              </div>

              <div>
                <span className="font-bold text-[#122B2A] dark:text-[#F4F0E7]">
                  حد تنبيه العينة الصغيرة (الحد النشط ≤ {smallSampleThreshold.toLocaleString()}):{' '}
                </span>
                <span>{DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale}</span>
              </div>
            </div>
          </details>
        </div>

        {/* Elements Table Header & Filter */}
        <div className="px-4 py-3.5 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#122B2A] dark:text-[#F4F0E7]">
            <GitCompare className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
            <span>سجل الحالات المفحوصة</span>
          </div>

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

        {pagedItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#162E2D] dark:text-[#B7C1BC]">
            لا توجد حالات ضمن هذه الفئة لهذه العلاقة.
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
                    <td className={`py-2.5 px-3 ${quranFontClass} text-base text-[#122B2A] dark:text-[#F4F0E7]`}>
                      {item.displayText}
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
    </div>
  );
};
