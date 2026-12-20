import React, { useState, useMemo } from 'react';
import { SurahData } from '../types';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { getTerminalCategories } from '../utils/statisticalStandardsEngine';
import { getEffectiveSimilarityMatrix } from '../utils/statisticalStandardsIntegration';
import {
  SIMILARITY_CRITERIA,
  SimilarityCriterionId,
  getClosestSurahsByCriterion,
  calculateLettersSimilarity,
  calculatePhoneticSimilarity,
  calculateVerseEndingsSimilarity,
  calculateDiacriticsSimilarity,
  calculateCadenceSimilarity,
  calculateVocabularySimilarity
} from '../utils/similarityMetrics';
import {
  GitCompare,
  Info,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { MathTooltip } from './MathTooltip';
import { formatSurahName } from '../utils/arabic';
import { ResearchCard } from './ui/ResearchCard';
import { SectionHeader } from './ui/SectionHeader';
import { SegmentedControl } from './ui/SegmentedControl';
import { ExportMenu } from './export/ExportMenu';
import {
  buildClosestSurahsExportPayload,
  type ExportScopeOption,
} from '../export';

interface SurahSimilarityExplorerProps {
  baseSurah: SurahData;
  allSurahs: SurahData[];
  onSelectSurah: (surah: SurahData) => void;
  onCompareWith: (targetSurahNumber: number) => void;
  titlePrefix?: string;
  similarityMatrix?: number[][];
}

export const SurahSimilarityExplorer: React.FC<SurahSimilarityExplorerProps> = ({
  baseSurah,
  allSurahs,
  onSelectSurah,
  onCompareWith,
  titlePrefix,
  similarityMatrix
}) => {
  const { activeProfile } = useStatisticalStandards();
  const corpusContext = useQuranCorpus();

  const [selectedCriterion, setSelectedCriterion] = useState<SimilarityCriterionId>('letters');
  const [filterRevelation, setFilterRevelation] = useState<'all' | 'meccan' | 'medinan'>('all');
  const [displayCount, setDisplayCount] = useState<5 | 10>(5);
  const [expandedSurahNumber, setExpandedSurahNumber] = useState<number | null>(null);

  // Active terminal category symbols aligned with active statistical profile
  const categorySymbols = useMemo(() => {
    return getTerminalCategories(activeProfile).map(c => c.symbol);
  }, [activeProfile]);

  // Resolve effective similarity matrix for letters criterion:
  // 1. Explicit prop from parent (e.g. SimilarityClusters or SurahDetailModal)
  // 2. Or dynamically computed from corpus context + active statistical standard profile
  const effectiveMatrix = useMemo(() => {
    if (similarityMatrix && similarityMatrix.length === 114) {
      return similarityMatrix;
    }
    if (corpusContext?.similarityMatrix) {
      return getEffectiveSimilarityMatrix(
        allSurahs,
        corpusContext.similarityMatrix,
        activeProfile,
        corpusContext.activeMushaf
      );
    }
    return null;
  }, [similarityMatrix, corpusContext, allSurahs, activeProfile]);

  const activeCriterionDef = useMemo(() => {
    return SIMILARITY_CRITERIA.find(c => c.id === selectedCriterion) || SIMILARITY_CRITERIA[0];
  }, [selectedCriterion]);

  // Query closest surahs using current criterion, active standard, and filters
  const closestResults = useMemo(() => {
    return getClosestSurahsByCriterion(baseSurah, allSurahs, selectedCriterion, {
      filterRevelation,
      limit: displayCount,
      similarityMatrix: effectiveMatrix ?? undefined,
      categorySymbols,
      mushaf: corpusContext?.activeMushaf,
      profile: activeProfile
    });
  }, [baseSurah, allSurahs, selectedCriterion, filterRevelation, displayCount, effectiveMatrix, categorySymbols, corpusContext?.activeMushaf, activeProfile]);

  // Breakdown metrics for the expanded comparison card
  const getPairwiseBreakdown = (target: SurahData) => {
    let lettersSim = 0;
    if (effectiveMatrix && effectiveMatrix[baseSurah.number - 1]) {
      const raw = effectiveMatrix[baseSurah.number - 1][target.number - 1];
      lettersSim = Number(((raw ?? 0) * 100).toFixed(1));
    } else {
      lettersSim = calculateLettersSimilarity(baseSurah, target, categorySymbols);
    }

    const phoneticsRes = calculatePhoneticSimilarity(baseSurah, target);
    const endingsRes = calculateVerseEndingsSimilarity(baseSurah, target);
    const diacriticsSim = calculateDiacriticsSimilarity(baseSurah, target);
    const cadenceSim = calculateCadenceSimilarity(baseSurah, target, allSurahs, corpusContext?.activeMushaf);
    const vocabRes = calculateVocabularySimilarity(baseSurah, target, {
      mushaf: corpusContext?.activeMushaf,
      profile: activeProfile
    });

    return {
      lettersSim,
      phoneticsSim: phoneticsRes.similarity,
      endingsSim: endingsRes.similarity,
      topEnding: endingsRes.topSharedEnding,
      diacriticsSim,
      cadenceSim,
      vocabSim: vocabRes.similarity,
      vocabValid: vocabRes.isValid,
      sharedWordsCount: vocabRes.sharedWordsCount ?? vocabRes.sharedTopWordsCount,
      rawTtrBase: vocabRes.rawTtr1,
      rawTtrTarget: vocabRes.rawTtr2,
      guiraudBase: vocabRes.guiraud1,
      guiraudTarget: vocabRes.guiraud2,
      commonWordsSample: vocabRes.commonWordsSample
    };
  };

  const exportMushafMeta = useMemo(
    () => ({
      id: corpusContext?.activeMushaf ?? 'kufi',
      name:
        corpusContext?.activeMeta?.name ||
        (corpusContext?.activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: corpusContext?.activeMeta?.riwayah,
    }),
    [corpusContext?.activeMushaf, corpusContext?.activeMeta?.name, corpusContext?.activeMeta?.riwayah]
  );

  const exportStandardMeta = useMemo(
    () => ({
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const computeFullPayload = (scope: 'filtered' | 'all') => () => {
      const fullRanked = getClosestSurahsByCriterion(baseSurah, allSurahs, selectedCriterion, {
        filterRevelation,
        limit: allSurahs.length,
        similarityMatrix: effectiveMatrix ?? undefined,
        categorySymbols,
        mushaf: corpusContext?.activeMushaf,
        profile: activeProfile,
      });
      const validRanked = fullRanked.filter(r => r.isValid !== false);
      const divergentList = [...validRanked].reverse().slice(0, 10);

      return buildClosestSurahsExportPayload({
        baseSurah,
        criterionId: selectedCriterion,
        criterionLabel: activeCriterionDef.label,
        criterionFormula: activeCriterionDef.formula,
        filterRevelation,
        displayCount,
        displayedResults: closestResults,
        allRankedResults: fullRanked,
        divergentResults: divergentList,
        getBreakdown: (target) => {
          const bd = getPairwiseBreakdown(target);
          return {
            lettersSim: bd.lettersSim,
            phoneticsSim: bd.phoneticsSim,
            endingsSim: bd.endingsSim,
            diacriticsSim: bd.diacriticsSim,
            cadenceSim: bd.cadenceSim,
            vocabSim: bd.vocabSim,
            vocabValid: bd.vocabValid !== false,
            sharedWordsCount: bd.sharedWordsCount ?? 0,
            topEnding: bd.topEnding || '',
            rawTtrTarget: bd.rawTtrTarget ?? 0,
            guiraudTarget: bd.guiraudTarget ?? 0,
          };
        },
        scope,
        mushaf: exportMushafMeta,
        statisticalStandard: exportStandardMeta,
      });
    };

    const candidateCount =
      filterRevelation === 'all'
        ? allSurahs.length - 1
        : allSurahs.filter(s => s.number !== baseSurah.number && (filterRevelation === 'meccan' ? s.isMeccan : !s.isMeccan)).length;

    return [
      {
        scope: 'filtered',
        label: `أقرب ${closestResults.length} سور معروضة + أكثر 10 تباينًا`,
        count: closestResults.length,
        totalAvailableCount: candidateCount,
        description: 'يصدّر النتائج الظاهرة حاليًا مع جدول منفصل لأكثر 10 سور تباينًا وتفصيل الأبعاد الستة.',
        buildPayload: computeFullPayload('filtered'),
      },
      {
        scope: 'all',
        label: `جميع السور المفحوصة (${candidateCount}) + أكثر 10 تباينًا`,
        count: candidateCount,
        totalAvailableCount: candidateCount,
        description: 'يصدّر الترتيب الكامل لجميع السور المرشحة ضمن التصفية النشطة مع تفصيل الأبعاد الستة.',
        buildPayload: computeFullPayload('all'),
      },
    ];
  }, [
    baseSurah,
    allSurahs,
    selectedCriterion,
    activeCriterionDef.label,
    activeCriterionDef.formula,
    filterRevelation,
    displayCount,
    closestResults,
    effectiveMatrix,
    categorySymbols,
    corpusContext?.activeMushaf,
    activeProfile,
    exportMushafMeta,
    exportStandardMeta,
  ]);

  return (
    <div className="space-y-4">
      {/* Criteria Selection, Quick Filters & Active Criterion Summary */}
      <ResearchCard withCorners padding="md" className="space-y-4">
        <SectionHeader
          title={`${titlePrefix || 'معايير قياس التشابه والعلاقات مع'} ${formatSurahName(baseSurah.name)}`}
          subtitle="اختر المعيار الإحصائي لمقارنة وتحديد السور المتقاربة توزيعياً"
          className="mb-0"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                size="sm"
                options={[
                  { value: 'all', label: 'الكل' },
                  { value: 'meccan', label: 'مكية' },
                  { value: 'medinan', label: 'مدنية' },
                ]}
                value={filterRevelation}
                onChange={setFilterRevelation}
              />
              <SegmentedControl
                size="sm"
                options={[
                  { value: '5', label: 'أقرب 5' },
                  { value: '10', label: 'أقرب 10' },
                ]}
                value={String(displayCount) as '5' | '10'}
                onChange={(val) => setDisplayCount(val === '10' ? 10 : 5)}
              />
              <ExportMenu scopes={exportScopes} variant="secondary" size="sm" />
            </div>
          }
        />

        {/* 6 Independent Criteria Selection Buttons Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {SIMILARITY_CRITERIA.map(criterion => {
            const Icon = criterion.icon;
            const isSelected = selectedCriterion === criterion.id;

            return (
              <button
                key={criterion.id}
                type="button"
                onClick={() => setSelectedCriterion(criterion.id)}
                className={`p-2.5 rounded-[6px] border text-right transition-colors flex flex-col justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? 'bg-[#E8F1EF] dark:bg-[#163331] border-[#1A5C5C] dark:border-[#2B7470]'
                    : 'bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]/60'
                }`}
              >
                <div className="flex items-center justify-between w-full gap-1.5">
                  <span
                    className={`p-1.5 rounded-[4px] ${
                      isSelected
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7]'
                        : 'bg-[#EDE8D8] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[10px] font-mono text-[#8C6B37] dark:text-[#C5A16A] font-medium truncate">
                    {criterion.badge}
                  </span>
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-xs font-bold font-sans-arabic leading-tight ${
                      isSelected
                        ? 'text-[#1A5C5C] dark:text-[#F4F0E7]'
                        : 'text-[#0F1419] dark:text-[#F4F0E7]'
                    }`}
                  >
                    {criterion.shortLabel}
                  </div>
                  <div className="text-[10px] font-sans-arabic text-[#7B8885] dark:text-[#8B9B96] mt-0.5 truncate">
                    {criterion.label}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Criterion Scientific Methodology Strip */}
        <div className="p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#101817] flex items-start gap-2.5 text-xs">
          <Info className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A] shrink-0 mt-0.5" />
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                معيار: {activeCriterionDef.label}
              </span>
              <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
              <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A]">
                {activeCriterionDef.badge}
              </span>
            </div>
            <p className="text-[11px] font-sans-arabic leading-relaxed text-[#53605E] dark:text-[#B7C1BC]">
              {activeCriterionDef.description}
            </p>
            <div className="text-[11px] font-mono text-[#1A5C5C] dark:text-[#79A9A0] pt-1 border-t border-[#DED8C9] dark:border-[#33433F]">
              <strong className="font-sans-arabic">المعادلة:</strong> {activeCriterionDef.formula}
            </div>
          </div>
        </div>
      </ResearchCard>

      {/* Results Cards Grid */}
      <ResearchCard padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DED8C9] dark:border-[#33433F]">
          <span className="text-xs font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
            أقرب {closestResults.length} سور بحسب {activeCriterionDef.shortLabel}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
            السور المفحوصة: {allSurahs.length - 1} سورة
          </span>
        </div>

        <div className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-2.5">
          {closestResults.map(result => {
            const target = result.surah;
            const isExpanded = expandedSurahNumber === target.number;
            const breakdown = isExpanded ? getPairwiseBreakdown(target) : null;

            const scoreColorClass =
              result.isValid === false
                ? 'text-[#7B8885] dark:text-[#8B9B96]'
                : result.similarity >= 85
                  ? 'text-[#1A5C5C] dark:text-[#79A9A0]'
                  : result.similarity >= 70
                    ? 'text-[#8C6B37] dark:text-[#C5A16A]'
                    : 'text-[#53605E] dark:text-[#B7C1BC]';

            const barFillClass =
              result.isValid === false
                ? 'bg-[#DED8C9] dark:bg-[#33433F]'
                : result.similarity >= 85
                  ? 'bg-[#1A5C5C] dark:bg-[#2B7470]'
                  : result.similarity >= 70
                    ? 'bg-[#B8935F] dark:bg-[#C5A16A]'
                    : 'bg-[#7B8885] dark:bg-[#8B9B96]';

            return (
              <div
                key={target.number}
                className={`p-3 rounded-[6px] border bg-[#F7F4EA] dark:bg-[#101817] flex flex-col justify-between transition-colors group ${
                  isExpanded
                    ? 'border-[#1A5C5C] dark:border-[#2B7470]'
                    : 'border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50 dark:hover:border-[#2B7470]/60'
                }`}
              >
                <div>
                  {/* Card Header: Rank & Similarity Score */}
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="px-1.5 py-0.5 rounded-[4px] text-[11px] font-bold font-mono tabular-nums bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7]">
                      #{result.rank}
                    </span>

                    <MathTooltip
                      metricId="cosineSimilarity"
                      value={result.isValid === false ? 'غير متاح' : `${Number(result.similarity).toFixed(1)}%`}
                    >
                      <span className={`text-sm font-mono tabular-nums font-bold ${scoreColorClass}`}>
                        {result.isValid === false ? 'غير متاح' : `${Number(result.similarity).toFixed(1)}%`}
                      </span>
                    </MathTooltip>
                  </div>

                  {/* Similarity Progress Bar */}
                  <div className="w-full h-1.5 rounded-[2px] overflow-hidden mb-2.5 bg-[#E8E2D6] dark:bg-[#23302D]">
                    <div
                      className={`h-full rounded-[2px] transition-all duration-300 ${barFillClass}`}
                      style={{ width: result.isValid === false ? '0%' : `${Math.max(5, Math.min(100, result.similarity))}%` }}
                    />
                  </div>

                  {/* Surah Name */}
                  <h5 className="font-heading font-bold text-base text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#C5A16A] transition-colors">
                    {formatSurahName(target.name)}
                  </h5>

                  {/* Surah Metadata (Zero pills, golden dot separators) */}
                  <div className="text-[11px] mt-1 font-sans-arabic text-[#53605E] dark:text-[#B7C1BC] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className={target.isMeccan ? 'text-[#8C6B37] dark:text-[#C5A16A] font-medium' : 'text-[#1A5C5C] dark:text-[#79A9A0] font-medium'}>
                      {target.isMeccan ? 'مكية' : 'مدنية'}
                    </span>
                    <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{target.totalAyahs} آية</span>
                    <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{target.totalWords} كلمة</span>
                  </div>

                  {/* Criterion-specific Highlight Note */}
                  <div className="pt-1.5 mt-2 border-t border-[#DED8C9] dark:border-[#33433F] text-[10px] font-mono text-[#1A5C5C] dark:text-[#C5A16A] truncate" title={result.detailValue}>
                    {result.detailValue}
                  </div>
                </div>

                {/* Expanded Pairwise Breakdown Panel */}
                {isExpanded && breakdown && (
                  <div className="my-2.5 p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[10px] space-y-1.5 font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    <div className="font-bold border-b border-[#DED8C9] dark:border-[#33433F] pb-1 text-center font-heading text-xs">
                      مقارنة الأبعاد الستة مع {formatSurahName(baseSurah.name)}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">
                        {activeProfile && activeProfile.id !== 'preset_baseline_28'
                          ? `فئات ${activeProfile.name.split('—')[0].trim()} (${categorySymbols?.length || 28}):`
                          : 'الحروف الـ 28:'}
                      </span>
                      <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{breakdown.lettersSim}%</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">المخارج والصفات:</span>
                      <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">{breakdown.phoneticsSim}%</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">فواصل الآيات:</span>
                      <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">{breakdown.endingsSim}%</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">التشكيل والحركات:</span>
                      <strong className="font-mono tabular-nums text-[#1A5C5C] dark:text-[#C5A16A]">{breakdown.diacriticsSim}%</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#53605E] dark:text-[#B7C1BC]">الإيقاع وطول الآيات:</span>
                      <strong className="font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">{breakdown.cadenceSim}%</strong>
                    </div>
                    <div className="pt-1 border-t border-dashed border-[#DED8C9] dark:border-[#33433F] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#53605E] dark:text-[#B7C1BC]">الاشتراك اللفظي:</span>
                        <strong className="font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                          {breakdown.vocabValid === false ? 'غير متاح' : `${Number(breakdown.vocabSim).toFixed(1)}%`}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[#1A5C5C] dark:text-[#79A9A0]">
                        <span>المفردات المشتركة:</span>
                        <span className="font-mono tabular-nums font-bold">
                          {breakdown.vocabValid === false ? 'غير متاح' : `${breakdown.sharedWordsCount} مفردة`}
                        </span>
                      </div>
                      {breakdown.commonWordsSample && breakdown.commonWordsSample.length > 0 && (
                        <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] truncate">
                          عينة: {breakdown.commonWordsSample.join('، ')}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 text-[#53605E] dark:text-[#B7C1BC]">
                        <span>جيراود (R):</span>
                        <span className="font-mono tabular-nums">{breakdown.guiraudBase} ↔ {breakdown.guiraudTarget}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[#53605E] dark:text-[#B7C1BC]">
                        <span>تنوع TTR:</span>
                        <span className="font-mono tabular-nums">{breakdown.rawTtrBase}% ↔ {breakdown.rawTtrTarget}%</span>
                      </div>
                    </div>
                    {breakdown.topEnding && (
                      <div className="pt-1 border-t border-[#DED8C9] dark:border-[#33433F] text-[10px] text-[#1A5C5C] dark:text-[#79A9A0]">
                        أبرز فاصلة مشتركة: <strong className="font-heading">{breakdown.topEnding}</strong>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Card Actions */}
                <div className="mt-2.5 pt-2 border-t border-[#DED8C9] dark:border-[#33433F] flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectSurah(target)}
                    className="flex-1 py-1.5 px-2 rounded-[4px] text-[11px] font-sans-arabic font-bold text-center transition-colors cursor-pointer bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#EDE8D8] dark:hover:bg-[#192826] text-[#0F1419] dark:text-[#F4F0E7] border border-[#DED8C9] dark:border-[#33433F]"
                    title="فتح بطاقة السورة وبصمتها الكاملة"
                  >
                    عرض البصمة
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedSurahNumber(isExpanded ? null : target.number)}
                    className={`p-1.5 rounded-[4px] text-xs transition-colors cursor-pointer border ${
                      isExpanded
                        ? 'bg-[#E8F1EF] dark:bg-[#163331] text-[#1A5C5C] dark:text-[#79A9A0] border-[#1A5C5C]/40 dark:border-[#2B7470]/60'
                        : 'bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#EDE8D8] dark:hover:bg-[#192826] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F]'
                    }`}
                    title="تحليل تفصيلي للأبعاد الستة"
                  >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => onCompareWith(target.number)}
                    className="p-1.5 rounded-[4px] text-xs transition-colors cursor-pointer bg-[#E8F1EF] dark:bg-[#163331] hover:bg-[#D5E6E3] dark:hover:bg-[#1C3E3B] text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30 dark:border-[#2B7470]/40"
                    title="مقارنة مباشرة في معمل المقارنة الثنائية"
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </ResearchCard>
    </div>
  );
};
