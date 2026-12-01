import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  GitCompare,
  Layers,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  assessHierarchicalRepetition,
  assessRelationIntegrity,
  assessSmallSampleSensitivity,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  describeEvaluationDenominator,
  evaluateNumericalRelation,
  getPropertiesForElementKind,
  normalizeSmallSampleThreshold,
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

export const RELATION_PRESET_EXAMPLES: Array<{ label: string; config: RelationQueryConfig }> = [
  {
    label: 'موضع الكلمة الأولي المحلي = عدد حروفها',
    config: {
      elementKind: 'word',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'word_local_pos',
      propertyB: 'word_char_count',
      operator: 'eq',
    },
  },
  {
    label: 'آية بموضع أولي: عدد كلماتها وعدد حروفها أوليان',
    config: {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'verse_word_count',
      propertyB: 'verse_char_count',
      operator: 'both_prime',
    },
  },
  {
    label: 'رقم السورة = رقم الآية الأولي',
    config: {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'surah_number',
      propertyB: 'verse_local_pos',
      operator: 'eq',
    },
  },
  {
    label: 'الحرف بموضع أولي يختم كلمته (ترتيبه = عدد حروفها)',
    config: {
      elementKind: 'letter',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'letter_index_in_word',
      propertyB: 'word_char_count',
      operator: 'eq',
    },
  },
];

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
  const [propertyA, setPropertyA] = useState<NumericPropertyKey>(
    () => activePreset?.propertyA ?? 'word_local_pos'
  );
  const [propertyB, setPropertyB] = useState<NumericPropertyKey>(
    () => activePreset?.propertyB ?? 'word_char_count'
  );
  const [operator, setOperator] = useState<RelationOperator>(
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

  const [committedConfig, setCommittedConfig] = useState<RelationQueryConfig>(
    () =>
      activePreset ?? {
        elementKind: 'word',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'word_local_pos',
        propertyB: 'word_char_count',
        operator: 'eq',
      }
  );

  const [resultTab, setResultTab] = useState<'matched' | 'unmatched'>('matched');
  const [page, setPage] = useState(1);
  const [showBaselineComparison, setShowBaselineComparison] = useState<boolean>(
    defaultShowBaselineComparison
  );
  const [smallSampleThreshold, setSmallSampleThreshold] = useState<number>(() =>
    normalizeSmallSampleThreshold(initialSmallSampleThreshold)
  );

  const availableProperties = useMemo(
    () => getPropertiesForElementKind(elementKind),
    [elementKind]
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

  const applyPresetExample = (preset: RelationQueryConfig) => {
    setElementKind(preset.elementKind);
    setScope(preset.scope);
    setSurahNumber(preset.surahNumber ?? 1);
    setCoordinateMode(preset.coordinateMode);
    setOnlyPrimePositioned(preset.onlyPrimePositioned);
    setPropertyA(preset.propertyA);
    setPropertyB(preset.propertyB);
    setOperator(preset.operator);
    setCommittedConfig(preset);
    setPage(1);
    setResultTab('matched');
  };

  const handleRun = () => {
    setCommittedConfig({
      elementKind,
      scope,
      surahNumber: scope === 'surah' ? surahNumber : undefined,
      coordinateMode,
      onlyPrimePositioned,
      propertyA,
      propertyB,
      operator,
    });
    setPage(1);
  };

  useEffect(() => {
    setPage(1);
  }, [resultTab, committedConfig, index]);

  const requestedOffset = (page - 1) * PAGE_SIZE;

  const draftIntegrity = useMemo(
    () =>
      assessRelationIntegrity({
        elementKind,
        scope,
        surahNumber: scope === 'surah' ? surahNumber : undefined,
        coordinateMode,
        onlyPrimePositioned,
        propertyA,
        propertyB,
        operator,
      }),
    [elementKind, scope, surahNumber, coordinateMode, onlyPrimePositioned, propertyA, propertyB, operator]
  );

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

  const smallSampleAssessment = useMemo(
    () =>
      evaluation.integrity.status === 'invalid_input'
        ? null
        : assessSmallSampleSensitivity(
            evaluation.totalCount,
            smallSampleThreshold,
            denomInfo.denominatorLabel
          ),
    [evaluation.integrity.status, evaluation.totalCount, smallSampleThreshold, denomInfo.denominatorLabel]
  );

  const hierarchyAssessment = useMemo(() => {
    if (evaluation.integrity.status === 'invalid_input') return null;
    const usedProps: NumericPropertyKey[] =
      committedConfig.operator === 'second_is_prime'
        ? [committedConfig.propertyB]
        : [committedConfig.propertyA, committedConfig.propertyB];
    return assessHierarchicalRepetition(committedConfig.elementKind, usedProps);
  }, [evaluation.integrity.status, committedConfig]);

  const activeTotalCount =
    resultTab === 'matched' ? evaluation.matchedCount : evaluation.unmatchedCount;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedItems =
    resultTab === 'matched' ? evaluation.matchedItems : evaluation.unmatchedItems;

  const isWarsh = index.mushafType === 'madani';
  const quranFontClass = isWarsh ? 'font-quran-warsh' : 'font-quran-hafs';

  return (
    <div className="space-y-4">
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        <div className="px-4 py-4 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 className="text-lg font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
              كاشف العلاقات العددية بين المواضع والخصائص
            </h2>
            <p className="text-xs text-[#162E2D] dark:text-[#B7C1BC]">
              اختبار العلاقات الرياضية بين أي خاصيتين عدديتين للعناصر القرآنية وسياقها الهرمي مع عرض الحالات المتطابقة وغير المتطابقة
            </p>
          </div>
          <span
            data-testid="relation-result-badge"
            className={`text-xs font-mono tabular-nums px-2.5 py-1 rounded-[4px] border font-bold shrink-0 ${
              evaluation.integrity.isIndependentDiscovery
                ? 'border-[#C5A16A]/50 bg-[#F5F2E9] dark:bg-[#121C1B] text-[#8C6B37] dark:text-[#C5A16A]'
                : getRelationIntegrityToneClasses(evaluation.integrity.status)
            }`}
          >
            {evaluation.integrity.status === 'invalid_input'
              ? evaluation.integrity.label
              : !denomInfo.hasElements
                ? `${
                    evaluation.integrity.isIndependentDiscovery
                      ? 'علاقة مستقلة منطقياً'
                      : evaluation.integrity.label
                  } · غير متاح — لا توجد عناصر كافية للحساب (المقام = 0)`
                : evaluation.integrity.isIndependentDiscovery
                  ? `علاقة مستقلة منطقياً · ${evaluation.matchPercentage.toFixed(2)}% تطابق (${denomInfo.ratioText} ${denomInfo.denominatorShortLabel})`
                  : `${evaluation.integrity.label} · ${evaluation.matchPercentage.toFixed(2)}% خام (${denomInfo.ratioText} ${denomInfo.denominatorShortLabel})`}
          </span>
        </div>

        {/* Presets & Scope Controls (hidden when hosted in sidebar workspace) */}
        {!hideSidebarControls && (
          <>
            <div className="px-4 py-3 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] space-y-2">
              <div className="text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
                أمثلة استرشادية لتهيئة الاختبار:
              </div>
              <div className="flex flex-wrap gap-2">
                {RELATION_PRESET_EXAMPLES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPresetExample(preset.config)}
                    className="px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] hover:border-[#1A5C5C] text-xs text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="px-4 py-4 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5 min-w-0">
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">مستوى التحليل:</label>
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
              </div>

              <div className="space-y-1.5 min-w-0">
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">نطاق الفحص:</label>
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
                <label className="block text-xs font-bold text-[#162E2D] dark:text-[#B7C1BC]">مرجعية الموضع والتصفية:</label>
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
              </div>
            </div>
          </>
        )}

        {/* Property A, Operator, Property B Band */}
        <div className="px-4 py-4 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] border-b border-[#DED8C9] dark:border-[#33433F] grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1 min-w-0">
            <label className="block text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]">
              الخاصية الأولى:
            </label>
            <select
              value={propertyA}
              onChange={(e) => setPropertyA(e.target.value as NumericPropertyKey)}
              className="w-full px-2.5 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs text-[#122B2A] dark:text-[#F4F0E7]"
            >
              {availableProperties.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 min-w-0">
            <label className="block text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]">
              العلاقة الرياضية:
            </label>
            <select
              value={operator}
              onChange={(e) => setOperator(e.target.value as RelationOperator)}
              className="w-full px-2.5 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs text-[#122B2A] dark:text-[#F4F0E7]"
            >
              {RELATION_OPERATORS.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 min-w-0">
            <label className="block text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]">
              الخاصية الثانية:
            </label>
            <select
              value={propertyB}
              onChange={(e) => setPropertyB(e.target.value as NumericPropertyKey)}
              className="w-full px-2.5 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs text-[#122B2A] dark:text-[#F4F0E7]"
            >
              {availableProperties.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live Integrity Preview */}
        {!draftIntegrity.isIndependentDiscovery && (
          <div className="px-4 pt-3 sm:px-6">
            <div
              data-testid="draft-relation-integrity-warning"
              className={`px-3 py-2 rounded-[6px] border text-xs flex items-start gap-2 ${getRelationIntegrityToneClasses(
                draftIntegrity.status
              )}`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <div className="font-bold">{draftIntegrity.label}</div>
                <p className="leading-relaxed opacity-95">{draftIntegrity.summary}</p>
              </div>
            </div>
          </div>
        )}

        {/* Action & Compact Results Telemetry */}
        <div className="px-4 py-3.5 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <ResearchButton variant="primary" icon={<Play className="w-3.5 h-3.5" />} onClick={handleRun}>
              فحص العلاقة العددية
            </ResearchButton>

            <label className="inline-flex items-center gap-1.5 text-xs text-[#122B2A] dark:text-[#F4F0E7] cursor-pointer px-1">
              <input
                type="checkbox"
                data-testid="relation-baseline-toggle"
                checked={showBaselineComparison}
                onChange={(e) => setShowBaselineComparison(e.target.checked)}
                disabled={!onlyPrimePositioned && !committedConfig.onlyPrimePositioned}
                className="accent-[#1A5C5C]"
              />
              <span className={!onlyPrimePositioned && !committedConfig.onlyPrimePositioned ? 'opacity-60' : ''}>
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

          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <span>
              المفحوص ({denomInfo.denominatorShortLabel}):{' '}
              <strong className="text-[#122B2A] dark:text-[#F4F0E7]">{evaluation.totalCount.toLocaleString()}</strong>
            </span>
            <span>
              المتطابقة:{' '}
              <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{evaluation.matchedCount.toLocaleString()}</strong>{' '}
              <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
                (
                {evaluation.integrity.status !== 'invalid_input' && denomInfo.hasElements
                  ? `${evaluation.matchPercentage.toFixed(2)}%`
                  : 'غير متاحة'}
                )
              </span>
            </span>
            <span>
              غير المتطابقة:{' '}
              <strong className="text-[#8C6B37] dark:text-[#C5A16A]">{evaluation.unmatchedCount.toLocaleString()}</strong>
            </span>
          </div>
        </div>

        {hasPendingChanges && (
          <div className="px-4 pb-3.5 sm:px-6">
            <div
              data-testid="relation-pending-changes-notice"
              className="px-3 py-2 rounded-[6px] border border-[#C5A16A]/55 bg-[#F5F2E9] dark:bg-[#121C1B] text-xs text-[#8C6B37] dark:text-[#C5A16A]"
            >
              توجد تعديلات في إعدادات العلاقة أو نطاقها لم تُطبَّق بعد؛ النتائج المعروضة أدناه تخص التشغيل السابق حتى تضغط «فحص العلاقة العددية».
            </div>
          </div>
        )}
      </section>

      {/* Results Switcher & Table */}
      <section className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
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

        {/* Methodological Integrity Classification Strip */}
        <div
          data-testid="relation-integrity-banner"
          className={`px-4 py-3 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] text-xs flex items-start gap-2.5 ${getRelationIntegrityToneClasses(
            evaluation.integrity.status
          )}`}
        >
          {evaluation.integrity.isIndependentDiscovery ? (
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0">
            <div className="font-bold">
              حالة العلاقة: {evaluation.integrity.label}
              {evaluation.integrity.status === 'invalid_input'
                ? ' — يرجى تصحيح المدخلات غير الصالحة'
                : !denomInfo.hasElements
                  ? ` — النسبة غير متاحة (المقام = 0 ${denomInfo.denominatorShortLabel})`
                  : evaluation.integrity.isIndependentDiscovery
                    ? ` (${evaluation.matchPercentage.toFixed(2)}% تطابق — ${evaluation.matchedCount.toLocaleString()} من ${evaluation.totalCount.toLocaleString()} ${denomInfo.denominatorShortLabel})`
                    : ` (${evaluation.matchPercentage.toFixed(2)}% خام — ${evaluation.matchedCount.toLocaleString()} من ${evaluation.totalCount.toLocaleString()} ${denomInfo.denominatorShortLabel} — النتيجة غير معتبرة اكتشافاً مستقلاً)`}
            </div>
            {evaluation.integrity.issues.length > 0 ? (
              <ul className="space-y-0.5 list-disc pr-4 opacity-95">
                {evaluation.integrity.issues.map((issue, idx) => (
                  <li key={`${issue.code}-${idx}`}>{issue.message}</li>
                ))}
              </ul>
            ) : (
              <p className="opacity-90">{evaluation.integrity.summary}</p>
            )}
          </div>
        </div>

        {smallSampleAssessment?.isSmallSample && smallSampleAssessment.warningMessage && (
          <div
            data-testid="relation-small-sample-warning"
            className="px-4 py-3 sm:px-6 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70 text-xs text-[#122B2A] dark:text-[#F4F0E7] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#8C6B37] dark:text-[#C5A16A]" />
            <div className="space-y-1 min-w-0">
              <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                تنبيه حساسية العينة الصغيرة (المقام = {evaluation.totalCount.toLocaleString()}{' '}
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
            data-testid="relation-hierarchy-warning"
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
            testId="relation-baseline-comparison"
            subjectLabel="العلاقة"
            smallSampleThreshold={smallSampleThreshold}
          />
        )}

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
