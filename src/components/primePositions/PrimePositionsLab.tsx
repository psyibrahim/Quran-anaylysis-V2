import React, { useMemo, useState } from 'react';
import {
  AlignJustify,
  ArrowRight,
  BarChart3,
  BookOpen,
  FlaskConical,
  GitCompare,
  Hash,
  Type,
} from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { useTheme } from '../../context/ThemeContext';
import { getHeatmapColorByPercentage } from '../../design/heatmapPalette';
import { getSharedSearchEngine } from '../../search';
import { getCachedQuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  assessHierarchicalRepetition,
  assessSmallSampleSensitivity,
  computePrimeDistribution,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  describeEvaluationDenominator,
  evaluateHypothesis,
  evaluateNumericalRelation,
  extractPrimeLetters,
  extractPrimeSurahs,
  extractPrimeVerses,
  extractPrimeWords,
  formatHypothesisStatement,
  getPropertiesForElementKind,
  HypothesisDefinition,
  loadSavedHypothesesDetailed,
  NumericPropertyKey,
  PrimeCoordinateMode,
  PrimeElementKind,
  PrimeScope,
  RelationOperator,
  RelationQueryConfig,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { ExportMenu } from '../export/ExportMenu';
import {
  buildPrimePositionsExportPayload,
  type ExportScopeOption,
} from '../../export';
import { formatRelationQuestion } from './relationDescriptions';
import { PrimeSurahsSection, SurahSortKey } from './PrimeSurahsSection';
import { PrimeVersesSection, VersesViewMode } from './PrimeVersesSection';
import { PrimeWordsSection, WordsViewMode } from './PrimeWordsSection';
import { PrimeLettersSection } from './PrimeLettersSection';
import { DistFilter, DistSortKey, PrimeDistributionMap } from './PrimeDistributionMap';
import {
  createInitialRelationConfig,
  PrimeRelationsDetector,
} from './PrimeRelationsDetector';
import {
  cloneHypothesisDefinition,
  createInitialHypothesis,
  PrimeHypothesisLab,
} from './PrimeHypothesisLab';
import {
  PRIME_LAB_SECTIONS,
  PrimeLabSection,
} from './PrimeSidebarControls';

interface PrimePositionsLabProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

function getSectionIcon(section: PrimeLabSection): React.ReactNode {
  switch (section) {
    case 'surahs':
      return <BookOpen className="w-3.5 h-3.5 shrink-0" />;
    case 'verses':
      return <AlignJustify className="w-3.5 h-3.5 shrink-0" />;
    case 'words':
      return <Type className="w-3.5 h-3.5 shrink-0" />;
    case 'letters':
      return <Hash className="w-3.5 h-3.5 shrink-0" />;
    case 'distribution':
      return <BarChart3 className="w-3.5 h-3.5 shrink-0" />;
    case 'relations':
      return <GitCompare className="w-3.5 h-3.5 shrink-0" />;
    case 'hypotheses':
      return <FlaskConical className="w-3.5 h-3.5 shrink-0" />;
  }
}

export const PrimePositionsLab: React.FC<PrimePositionsLabProps> = ({
  onOpenInReader,
}) => {
  const { corpus, activeMeta, activeMushaf, jumpToReaderVerse } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();
  const { isLight } = useTheme();

  // Reuse the canonical cached QuranicPositionIndex directly
  const index = useMemo(
    () => getCachedQuranicPositionIndex(corpus, activeProfile),
    [corpus, activeProfile]
  );

  // Horizontal tab navigation & previous section memory
  const [activeSection, setActiveSection] = useState<PrimeLabSection>('surahs');
  const [previousSection, setPreviousSection] = useState<PrimeLabSection | null>(null);

  // Shared scope & coordinate state across extraction & distribution views
  const [sharedScope, setSharedScope] = useState<PrimeScope>('surah');
  const [sharedSurahNumber, setSharedSurahNumber] = useState<number>(1);
  const [sharedCoordinateMode, setSharedCoordinateMode] = useState<PrimeCoordinateMode>('local');

  // Section 1: Surahs
  const [surahSearch, setSurahSearch] = useState('');
  const [surahRevelation, setSurahRevelation] = useState<'all' | 'meccan' | 'medinan'>('all');
  const [surahSortBy, setSurahSortBy] = useState<SurahSortKey>('number');
  const [surahSortDir, setSurahSortDir] = useState<'asc' | 'desc'>('asc');
  const [surahQuickNumber, setSurahQuickNumber] = useState<number | null>(null);

  // Section 2: Verses
  const [versesViewMode, setVersesViewMode] = useState<VersesViewMode>('list');
  const [versesFilter, setVersesFilter] = useState('');

  // Section 3: Words
  const [wordsViewMode, setWordsViewMode] = useState<WordsViewMode>('list');
  const [wordsFilter, setWordsFilter] = useState('');
  const [wordsSurahFilter, setWordsSurahFilter] = useState<number>(0);

  // Section 4: Letters
  const [lettersCanonical, setLettersCanonical] = useState<string>('all');
  const [lettersFilter, setLettersFilter] = useState('');

  // Tool A: Distribution Map
  const [distElementKind, setDistElementKind] = useState<Exclude<PrimeElementKind, 'surah'>>('word');
  const [distFilter, setDistFilter] = useState<DistFilter>('all');
  const [distSortBy, setDistSortBy] = useState<DistSortKey>('surah');
  const [distSortDir, setDistSortDir] = useState<'asc' | 'desc'>('asc');
  const [distTierFilter, setDistTierFilter] = useState<number | null>(null);
  const [distSmallSampleThreshold, setDistSmallSampleThreshold] = useState<number>(
    DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.threshold
  );

  // Tool B: Relations Detector (Draft + Committed preserved across navigation)
  const [relElementKind, setRelElementKind] = useState<PrimeElementKind>('word');
  const [relScope, setRelScope] = useState<PrimeScope>('surah');
  const [relSurahNumber, setRelSurahNumber] = useState<number>(1);
  const [relCoordinateMode, setRelCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [relOnlyPrime, setRelOnlyPrime] = useState<boolean>(true);
  const [relPropertyA, setRelPropertyA] = useState<NumericPropertyKey>('word_local_pos');
  const [relPropertyB, setRelPropertyB] = useState<NumericPropertyKey>('word_char_count');
  const [relOperator, setRelOperator] = useState<RelationOperator>('eq');
  const [relCommittedConfig, setRelCommittedConfig] = useState<RelationQueryConfig>(() =>
    createInitialRelationConfig()
  );
  const [relResultTab, setRelResultTab] = useState<'matched' | 'unmatched'>('matched');
  const [relPage, setRelPage] = useState<number>(1);
  const [relShowBaselineComparison, setRelShowBaselineComparison] = useState<boolean>(true);
  const [relSmallSampleThreshold, setRelSmallSampleThreshold] = useState<number>(
    DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.threshold
  );

  // Tool C: Hypotheses Lab (Draft + Committed preserved across navigation)
  const [hypDraft, setHypDraft] = useState<HypothesisDefinition>(() =>
    createInitialHypothesis()
  );
  const [hypCommitted, setHypCommitted] = useState<HypothesisDefinition>(() =>
    cloneHypothesisDefinition(hypDraft)
  );
  const [hypCaseTab, setHypCaseTab] = useState<'matched' | 'failed'>('matched');
  const [hypPage, setHypPage] = useState<number>(1);
  const [hypShowBaselineComparison, setHypShowBaselineComparison] = useState<boolean>(true);
  const [hypSmallSampleThreshold, setHypSmallSampleThreshold] = useState<number>(
    DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.threshold
  );

  const handleOpenInReader = (surahNumber: number, verseNumber?: number) => {
    jumpToReaderVerse(surahNumber, verseNumber);
    if (onOpenInReader) {
      onOpenInReader(surahNumber, verseNumber);
    }
  };

  const navigateToSection = (next: PrimeLabSection) => {
    if (next !== activeSection) {
      setPreviousSection(activeSection);
    }
    setActiveSection(next);
  };

  const handleInspectSurahVerses = (surahNum: number) => {
    setSharedScope('surah');
    setSharedSurahNumber(surahNum);
    navigateToSection('verses');
  };

  const handleNavigateFromDistribution = (
    kind: Exclude<PrimeElementKind, 'surah'>,
    surahNum: number
  ) => {
    setSharedScope('surah');
    setSharedSurahNumber(surahNum);
    navigateToSection(kind === 'verse' ? 'verses' : kind === 'word' ? 'words' : 'letters');
  };

  const handleReturnToPreviousSection = () => {
    if (!previousSection || previousSection === activeSection) return;
    navigateToSection(previousSection);
  };

  const handleRelElementKindChange = (nextKind: PrimeElementKind) => {
    setRelElementKind(nextKind);
    const props = getPropertiesForElementKind(nextKind);
    const keys = new Set(props.map((p) => p.key));
    if (!keys.has(relPropertyA)) {
      setRelPropertyA(props[0].key);
    }
    if (!keys.has(relPropertyB)) {
      setRelPropertyB(props[Math.min(1, props.length - 1)].key);
    }
  };

  const activeSectionMeta =
    PRIME_LAB_SECTIONS.find((s) => s.id === activeSection) ?? PRIME_LAB_SECTIONS[0];
  const previousSectionMeta =
    previousSection && previousSection !== activeSection
      ? PRIME_LAB_SECTIONS.find((s) => s.id === previousSection) ?? null
      : null;

  const activeSurahBounds = index.getSurahBounds(sharedSurahNumber);
  const contextScopeSummary = useMemo(() => {
    if (activeSection === 'surahs') {
      return 'السور الـ 114';
    }
    if (activeSection === 'distribution') {
      return sharedCoordinateMode === 'local' ? 'كثافة محلية · 114 سورة' : 'كثافة عامة · 114 سورة';
    }
    if (activeSection === 'relations') {
      const b = index.getSurahBounds(relSurahNumber);
      return `${relScope === 'surah' && b ? formatSurahName(b.surahName) : 'المصحف كاملاً'} · ${
        relCoordinateMode === 'local' ? 'محلي' : 'عام'
      }`;
    }
    if (activeSection === 'hypotheses') {
      const b = index.getSurahBounds(hypDraft.surahNumber ?? 1);
      return `${hypDraft.scope === 'surah' && b ? formatSurahName(b.surahName) : 'المصحف كاملاً'} · ${
        hypDraft.coordinateMode === 'local' ? 'محلي' : 'عام'
      }`;
    }
    return `${
      sharedScope === 'surah' && activeSurahBounds
        ? formatSurahName(activeSurahBounds.surahName)
        : 'المصحف كاملاً'
    } · ${sharedCoordinateMode === 'local' ? 'محلي' : 'عام'}`;
  }, [
    activeSection,
    sharedCoordinateMode,
    sharedScope,
    activeSurahBounds,
    index,
    relScope,
    relSurahNumber,
    relCoordinateMode,
    hypDraft.scope,
    hypDraft.surahNumber,
    hypDraft.coordinateMode,
  ]);

  const exportMushafMeta = useMemo(
    () => ({
      id: activeMushaf,
      name: activeMeta.canonicalName || activeMeta.name,
      riwayah: activeMeta.riwayah,
    }),
    [activeMushaf, activeMeta.canonicalName, activeMeta.name, activeMeta.riwayah]
  );

  const exportStandardMeta = useMemo(
    () => ({
      id: activeProfile.id,
      name: activeProfile.name,
      hash: activeProfile.hash,
    }),
    [activeProfile.id, activeProfile.name, activeProfile.hash]
  );

  const surahNameLookup = useMemo(
    () => (num: number) => {
      const b = index.getSurahBounds(num);
      return b ? formatSurahName(b.surahName) : `السورة ${num}`;
    },
    [index]
  );

  const exportScopes = useMemo<ExportScopeOption[]>(() => {
    const baseCommon = {
      activeSection,
      mushaf: exportMushafMeta,
      statisticalStandard: exportStandardMeta,
      index,
    };

    if (activeSection === 'surahs') {
      const allItems = extractPrimeSurahs(index);
      const q = surahSearch.trim();
      const engine = q && !/^\d+$/.test(q) ? getSharedSearchEngine() : null;
      const mult = surahSortDir === 'asc' ? 1 : -1;
      const filteredItems = allItems
        .filter((item) => {
          if (surahQuickNumber !== null && item.surahNumber !== surahQuickNumber) return false;
          if (surahRevelation === 'meccan' && !item.bounds.isMeccan) return false;
          if (surahRevelation === 'medinan' && item.bounds.isMeccan) return false;
          if (q) {
            if (/^\d+$/.test(q)) {
              if (String(item.surahNumber) !== q) return false;
            } else if (engine) {
              const cleanName = formatSurahName(item.bounds.surahName);
              if (
                !engine.isTextMatch(cleanName, surahSearch, { mode: 'orthographic', dotlessSearch: false }) &&
                !engine.isTextMatch(item.bounds.surahName, surahSearch, { mode: 'orthographic', dotlessSearch: false })
              ) {
                return false;
              }
            }
          }
          return true;
        })
        .sort((a, b) => {
          switch (surahSortBy) {
            case 'verses':
              return (a.bounds.totalVerses - b.bounds.totalVerses) * mult;
            case 'words':
              return (a.bounds.totalWords - b.bounds.totalWords) * mult;
            case 'chars':
              return (a.bounds.totalChars - b.bounds.totalChars) * mult;
            default:
              return (a.surahNumber - b.surahNumber) * mult;
          }
        });

      const hasFilter =
        surahQuickNumber !== null || surahRevelation !== 'all' || Boolean(q) || surahSortBy !== 'number' || surahSortDir !== 'asc';
      const state = {
        allItems,
        filteredItems,
        searchText: surahSearch,
        revelationFilter: surahRevelation,
        quickSurahNumber: surahQuickNumber,
        sortBy: surahSortBy,
        sortDir: surahSortDir,
      };
      const scopes: ExportScopeOption[] = [];
      if (hasFilter) {
        scopes.push({
          scope: 'filtered',
          label: `السور الأولية المصفّاة (${filteredItems.length})`,
          count: filteredItems.length,
          totalAvailableCount: allItems.length,
          disabled: filteredItems.length === 0,
          buildPayload: () =>
            buildPrimePositionsExportPayload({ ...baseCommon, scope: 'filtered', surahsState: state }),
        });
      }
      scopes.push({
        scope: 'all',
        label: `جميع السور الأولية (${allItems.length})`,
        count: allItems.length,
        totalAvailableCount: allItems.length,
        buildPayload: () =>
          buildPrimePositionsExportPayload({ ...baseCommon, scope: 'all', surahsState: state }),
      });
      return scopes;
    }

    if (activeSection === 'verses') {
      const allItems = extractPrimeVerses(index, sharedScope, sharedCoordinateMode, sharedSurahNumber);
      const q = versesFilter.trim();
      const filteredItems = !q
        ? allItems
        : /^\d+$/.test(q)
          ? allItems.filter((it) => {
              const n = parseInt(q, 10);
              return (
                it.localPosition === n ||
                it.globalPosition === n ||
                it.verse.verseNumberInSurah === n ||
                it.verse.surahNumber === n
              );
            })
          : (() => {
              const engine = getSharedSearchEngine();
              return allItems.filter(
                (it) =>
                  engine.isTextMatch(it.verse.textUthmani, versesFilter, { mode: 'orthographic', dotlessSearch: false }) ||
                  engine.isTextMatch(formatSurahName(it.verse.surahName), versesFilter, { mode: 'orthographic', dotlessSearch: false })
              );
            })();

      const state = {
        scope: sharedScope,
        surahNumber: sharedSurahNumber,
        coordinateMode: sharedCoordinateMode,
        viewMode: versesViewMode,
        filterText: versesFilter,
        allItems,
        filteredItems,
      };
      const scopes: ExportScopeOption[] = [];
      if (q) {
        scopes.push({
          scope: 'filtered',
          label: `الآيات المصفّاة (${filteredItems.length})`,
          count: filteredItems.length,
          totalAvailableCount: allItems.length,
          disabled: filteredItems.length === 0,
          buildPayload: () =>
            buildPrimePositionsExportPayload({ ...baseCommon, scope: 'filtered', versesState: state }),
        });
      }
      scopes.push({
        scope: 'all',
        label: `جميع الآيات الأولية بالنطاق (${allItems.length})`,
        count: allItems.length,
        totalAvailableCount: allItems.length,
        disabled: allItems.length === 0,
        buildPayload: () =>
          buildPrimePositionsExportPayload({ ...baseCommon, scope: 'all', versesState: state }),
      });
      return scopes;
    }

    if (activeSection === 'words') {
      const allItems = extractPrimeWords(index, sharedScope, sharedCoordinateMode, sharedSurahNumber);
      const q = wordsFilter.trim();
      const filteredItems = allItems.filter((it) => {
        if (sharedScope === 'quran' && wordsSurahFilter > 0 && it.word.surahNumber !== wordsSurahFilter) {
          return false;
        }
        if (!q) return true;
        if (/^\d+$/.test(q)) {
          const n = parseInt(q, 10);
          return it.localPosition === n || it.globalPosition === n || it.verse.verseNumberInSurah === n;
        }
        const engine = getSharedSearchEngine();
        return (
          engine.isTextMatch(it.word.token, wordsFilter, { mode: 'orthographic', dotlessSearch: false }) ||
          engine.isTextMatch(it.word.normalizedText, wordsFilter, { mode: 'orthographic', dotlessSearch: false }) ||
          engine.isTextMatch(it.word.canonicalText, wordsFilter, { mode: 'orthographic', dotlessSearch: false }) ||
          engine.isTextMatch(formatSurahName(it.verse.surahName), wordsFilter, { mode: 'orthographic', dotlessSearch: false })
        );
      });
      const hasFilter = Boolean(q) || (sharedScope === 'quran' && wordsSurahFilter > 0);
      const state = {
        scope: sharedScope,
        surahNumber: sharedSurahNumber,
        coordinateMode: sharedCoordinateMode,
        viewMode: wordsViewMode,
        filterText: wordsFilter,
        surahFilter: wordsSurahFilter,
        allItems,
        filteredItems,
      };
      const scopes: ExportScopeOption[] = [];
      if (hasFilter) {
        scopes.push({
          scope: 'filtered',
          label: `الكلمات المصفّاة (${filteredItems.length})`,
          count: filteredItems.length,
          totalAvailableCount: allItems.length,
          disabled: filteredItems.length === 0,
          buildPayload: () =>
            buildPrimePositionsExportPayload({ ...baseCommon, scope: 'filtered', wordsState: state }),
        });
      }
      scopes.push({
        scope: 'all',
        label: `جميع الكلمات الأولية بالنطاق (${allItems.length})`,
        count: allItems.length,
        totalAvailableCount: allItems.length,
        disabled: allItems.length === 0,
        buildPayload: () =>
          buildPrimePositionsExportPayload({ ...baseCommon, scope: 'all', wordsState: state }),
      });
      return scopes;
    }

    if (activeSection === 'letters') {
      const allItems = extractPrimeLetters(index, sharedScope, sharedCoordinateMode, sharedSurahNumber);
      const q = lettersFilter.trim();
      const engine = q && !/^\d+$/.test(q) ? getSharedSearchEngine() : null;
      const filteredItems = allItems.filter((it) => {
        if (lettersCanonical !== 'all' && it.letter.canonical !== lettersCanonical) return false;
        if (!q) return true;
        if (/^\d+$/.test(q)) {
          const n = parseInt(q, 10);
          return it.localPosition === n || it.globalPosition === n || it.verse.verseNumberInSurah === n;
        }
        if (!engine) return true;
        return (
          engine.isTextMatch(it.letter.grapheme, lettersFilter, { mode: 'orthographic', dotlessSearch: false }) ||
          engine.isTextMatch(it.letter.canonical, lettersFilter, { mode: 'orthographic', dotlessSearch: false }) ||
          engine.isTextMatch(it.letter.letterName, lettersFilter, { mode: 'orthographic', dotlessSearch: false }) ||
          engine.isTextMatch(it.word.token, lettersFilter, { mode: 'orthographic', dotlessSearch: false }) ||
          engine.isTextMatch(formatSurahName(it.verse.surahName), lettersFilter, { mode: 'orthographic', dotlessSearch: false })
        );
      });
      const hasFilter = lettersCanonical !== 'all' || Boolean(q);
      const state = {
        scope: sharedScope,
        surahNumber: sharedSurahNumber,
        coordinateMode: sharedCoordinateMode,
        selectedCanonical: lettersCanonical,
        filterText: lettersFilter,
        allItems,
        filteredItems,
      };
      const scopes: ExportScopeOption[] = [];
      if (hasFilter) {
        scopes.push({
          scope: 'filtered',
          label: `الوحدات الحرفية المصفّاة (${filteredItems.length})`,
          count: filteredItems.length,
          totalAvailableCount: allItems.length,
          disabled: filteredItems.length === 0,
          buildPayload: () =>
            buildPrimePositionsExportPayload({ ...baseCommon, scope: 'filtered', lettersState: state }),
        });
      }
      scopes.push({
        scope: 'all',
        label: `جميع الوحدات الحرفية بالنطاق (${allItems.length})`,
        count: allItems.length,
        totalAvailableCount: allItems.length,
        disabled: allItems.length === 0,
        buildPayload: () =>
          buildPrimePositionsExportPayload({ ...baseCommon, scope: 'all', lettersState: state }),
      });
      return scopes;
    }

    if (activeSection === 'distribution') {
      const summary = computePrimeDistribution(index, distElementKind, sharedCoordinateMode);
      const mult = distSortDir === 'asc' ? 1 : -1;
      const filteredRows = [...summary.rows]
        .filter((r) => {
          if (distFilter === 'prime-surahs' && !r.isSurahNumberPrime) return false;
          if (distFilter === 'meccan' && !r.isMeccan) return false;
          if (distFilter === 'medinan' && r.isMeccan) return false;
          if (distTierFilter !== null) {
            if (getHeatmapColorByPercentage(r.percentage, isLight).level !== distTierFilter) return false;
          }
          return true;
        })
        .sort((a, b) => {
          switch (distSortBy) {
            case 'count':
              return (a.primeCount - b.primeCount) * mult;
            case 'percentage':
              return (a.percentage - b.percentage) * mult;
            case 'total':
              return (a.totalInSurah - b.totalInSurah) * mult;
            default:
              return (a.surahNumber - b.surahNumber) * mult;
          }
        });
      const hasFilter = distFilter !== 'all' || distTierFilter !== null || distSortBy !== 'surah' || distSortDir !== 'asc';
      const state = {
        elementKind: distElementKind,
        coordinateMode: sharedCoordinateMode,
        filterMode: distFilter,
        tierFilter: distTierFilter,
        resolveTierLevel: (pct: number) => getHeatmapColorByPercentage(pct, isLight).level,
        sortBy: distSortBy,
        sortDir: distSortDir,
        smallSampleThreshold: distSmallSampleThreshold,
        summary,
        filteredRows,
      };
      const scopes: ExportScopeOption[] = [];
      if (hasFilter) {
        scopes.push({
          scope: 'filtered',
          label: `السور المصفّاة في التوزيع (${filteredRows.length})`,
          count: filteredRows.length,
          totalAvailableCount: summary.rows.length,
          disabled: filteredRows.length === 0,
          buildPayload: () =>
            buildPrimePositionsExportPayload({ ...baseCommon, scope: 'filtered', distributionState: state }),
        });
      }
      scopes.push({
        scope: 'all',
        label: `جميع السور في خريطة التوزيع (${summary.rows.length})`,
        count: summary.rows.length,
        totalAvailableCount: summary.rows.length,
        buildPayload: () =>
          buildPrimePositionsExportPayload({ ...baseCommon, scope: 'all', distributionState: state }),
      });
      return scopes;
    }

    if (activeSection === 'relations') {
      const quickCounts = evaluateNumericalRelation(index, relCommittedConfig, { collectBucket: 'none' });
      const activeTabCount =
        relResultTab === 'matched' ? quickCounts.matchedCount : quickCounts.unmatchedCount;
      const draftConfig: RelationQueryConfig = {
        elementKind: relElementKind,
        scope: relScope,
        surahNumber: relScope === 'surah' ? relSurahNumber : undefined,
        coordinateMode: relCoordinateMode,
        onlyPrimePositioned: relOnlyPrime,
        propertyA: relPropertyA,
        propertyB: relPropertyB,
        operator: relOperator,
      };
      const hasPendingDraftChanges =
        draftConfig.elementKind !== relCommittedConfig.elementKind ||
        draftConfig.scope !== relCommittedConfig.scope ||
        (draftConfig.surahNumber ?? 1) !== (relCommittedConfig.surahNumber ?? 1) ||
        draftConfig.coordinateMode !== relCommittedConfig.coordinateMode ||
        draftConfig.onlyPrimePositioned !== relCommittedConfig.onlyPrimePositioned ||
        draftConfig.propertyA !== relCommittedConfig.propertyA ||
        draftConfig.propertyB !== relCommittedConfig.propertyB ||
        draftConfig.operator !== relCommittedConfig.operator;

      const buildRelations = (scope: 'filtered' | 'all') => () => {
        const evaluation = evaluateNumericalRelation(index, relCommittedConfig, {
          collectBucket: 'all',
          includeContextSnippet: true,
          includeBaselineComparison: true,
        });
        const formulation = formatRelationQuestion(relCommittedConfig, surahNameLookup);
        const denominator = describeEvaluationDenominator({
          onlyPrimePositioned: relCommittedConfig.onlyPrimePositioned,
          totalCount: evaluation.totalCount,
          matchedCount: evaluation.matchedCount,
          rate: evaluation.matchPercentage,
        });
        const smallSampleAssessments = [
          assessSmallSampleSensitivity(evaluation.totalCount, relSmallSampleThreshold, 'المجموعة المفحوصة'),
          ...(evaluation.baselineComparison
            ? [
                assessSmallSampleSensitivity(
                  evaluation.baselineComparison.primeGroup.totalCount,
                  relSmallSampleThreshold,
                  'المواضع الأولية'
                ),
                assessSmallSampleSensitivity(
                  evaluation.baselineComparison.nonPrimeGroup.totalCount,
                  relSmallSampleThreshold,
                  'المواضع غير الأولية'
                ),
              ]
            : []),
        ];
        const hierarchyAssessment = assessHierarchicalRepetition(relCommittedConfig.elementKind, [
          relCommittedConfig.propertyA,
          relCommittedConfig.propertyB,
        ]);

        return buildPrimePositionsExportPayload({
          ...baseCommon,
          scope,
          relationsState: {
            draftConfig,
            committedConfig: relCommittedConfig,
            hasPendingDraftChanges,
            resultTab: relResultTab,
            showBaselineComparison: relShowBaselineComparison,
            smallSampleThreshold: relSmallSampleThreshold,
            formulationSentence: formulation.fullSentence,
            mathFormula: formulation.mathFormula,
            denominatorLabel: denominator.denominatorLabel,
            evaluation,
            baselineComparison: evaluation.baselineComparison,
            smallSampleAssessments,
            hierarchyAssessment,
          },
        });
      };

      return [
        {
          scope: 'filtered',
          label:
            relResultTab === 'matched'
              ? `التبويب النشط: المتطابقة (${activeTabCount})`
              : `التبويب النشط: غير المتطابقة (${activeTabCount})`,
          description: 'يتضمن تدقيق الاستقلال المنطقي والمقارنة المرجعية منفصلين عن الحالات.',
          count: Math.max(activeTabCount, 0),
          totalAvailableCount: quickCounts.totalCount,
          disabled: quickCounts.totalCount === 0,
          buildPayload: buildRelations('filtered'),
        },
        {
          scope: 'all',
          label: `كامل نتائج العلاقة (${quickCounts.totalCount})`,
          description: 'يصدّر المتطابقة وغير المتطابقة والتدقيق المنطقي وخط الأساس في أوراق منفصلة.',
          count: quickCounts.totalCount,
          totalAvailableCount: quickCounts.totalCount,
          disabled: quickCounts.totalCount === 0,
          buildPayload: buildRelations('all'),
        },
      ];
    }

    // activeSection === 'hypotheses'
    const quickHyp = evaluateHypothesis(index, hypCommitted, { collectBucket: 'none' });
    const activeCaseCount = hypCaseTab === 'matched' ? quickHyp.matchedCount : quickHyp.failedCount;
    const hasPendingDraftChanges = JSON.stringify(hypDraft) !== JSON.stringify(hypCommitted);

    const buildHypotheses = (scope: 'filtered' | 'all') => () => {
      const evaluation = evaluateHypothesis(index, hypCommitted, {
        collectBucket: 'all',
        includeContextSnippet: true,
        includeBaselineComparison: true,
      });
      const statementText = formatHypothesisStatement(hypCommitted, surahNameLookup);
      const denominator = describeEvaluationDenominator({
        onlyPrimePositioned: hypCommitted.onlyPrimePositioned,
        totalCount: evaluation.totalEvaluated,
        matchedCount: evaluation.matchedCount,
        rate: evaluation.matchRate,
      });
      const smallSampleAssessment = assessSmallSampleSensitivity(
        evaluation.totalEvaluated,
        hypSmallSampleThreshold,
        'مجتمع الفرضية'
      );
      const propKeys = hypCommitted.conditions.flatMap((c) =>
        c.targetProperty ? [c.property, c.targetProperty] : [c.property]
      );
      const hierarchyAssessment = assessHierarchicalRepetition(hypCommitted.elementKind, propKeys);
      const savedReport = loadSavedHypothesesDetailed();

      return buildPrimePositionsExportPayload({
        ...baseCommon,
        scope,
        hypothesesState: {
          draft: hypDraft,
          committed: hypCommitted,
          hasPendingDraftChanges,
          caseTab: hypCaseTab,
          showBaselineComparison: hypShowBaselineComparison,
          smallSampleThreshold: hypSmallSampleThreshold,
          statementText,
          denominatorLabel: denominator.denominatorLabel,
          evaluation,
          baselineComparison: evaluation.baselineComparison,
          smallSampleAssessment,
          hierarchyAssessment,
          savedHypotheses: savedReport.entries,
          savedLoadNotice: savedReport.errorMessage ?? null,
        },
      });
    };

    return [
      {
        scope: 'filtered',
        label:
          hypCaseTab === 'matched'
            ? `التبويب النشط: المحققة (${activeCaseCount})`
            : `التبويب النشط: المخالفة (${activeCaseCount})`,
        description: 'يفصل الفرضيات المستقلة عن الدائرية والتحصيلية ويضم الشروط والتدقيق والمحفوظات.',
        count: Math.max(activeCaseCount, 0),
        totalAvailableCount: quickHyp.totalEvaluated,
        disabled: quickHyp.totalEvaluated === 0,
        buildPayload: buildHypotheses('filtered'),
      },
      {
        scope: 'all',
        label: `كامل نتائج الفرضية والمحفوظات (${quickHyp.totalEvaluated})`,
        description: 'يصدّر المحققة والمخالفة والشروط والتدقيق وخط الأساس والمحفوظات مفصولة حسب الاستقلال.',
        count: quickHyp.totalEvaluated,
        totalAvailableCount: quickHyp.totalEvaluated,
        disabled: quickHyp.totalEvaluated === 0,
        buildPayload: buildHypotheses('all'),
      },
    ];
  }, [
    activeSection,
    exportMushafMeta,
    exportStandardMeta,
    index,
    isLight,
    surahNameLookup,
    surahSearch,
    surahRevelation,
    surahSortBy,
    surahSortDir,
    surahQuickNumber,
    sharedScope,
    sharedSurahNumber,
    sharedCoordinateMode,
    versesViewMode,
    versesFilter,
    wordsViewMode,
    wordsFilter,
    wordsSurahFilter,
    lettersCanonical,
    lettersFilter,
    distElementKind,
    distFilter,
    distSortBy,
    distSortDir,
    distTierFilter,
    distSmallSampleThreshold,
    relElementKind,
    relScope,
    relSurahNumber,
    relCoordinateMode,
    relOnlyPrime,
    relPropertyA,
    relPropertyB,
    relOperator,
    relCommittedConfig,
    relResultTab,
    relShowBaselineComparison,
    relSmallSampleThreshold,
    hypDraft,
    hypCommitted,
    hypCaseTab,
    hypShowBaselineComparison,
    hypSmallSampleThreshold,
  ]);

  return (
    <div
      className="space-y-4 text-[#0F1419] dark:text-[#F4F0E7] select-text w-full max-w-full min-w-0"
      dir="rtl"
    >
      {/* Unified Heritage Header & 7-Tab Navigation Shell (LettersLab Identity) */}
      <header className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs overflow-hidden">
        {/* Top Header Row */}
        <div className="px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="w-1.5 h-5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-[2px] shrink-0" />
            <h1
              className="font-cat-large-h3-resp font-heading font-bold text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap"
              title="استكشاف السور والآيات والكلمات والحروف الواقعة في مواضع أولية ودراسة علاقاتها العددية"
            >
              فهرس المواضع الأولية
            </h1>
            <span className="text-[#B8935F]">·</span>
            <strong
              data-testid="prime-active-breadcrumb"
              className="text-xs sm:leading-[var(--text-sm--line-height)] font-bold text-[#1A5C5C] dark:text-[#79A9A0]"
            >
              {activeSectionMeta.label}
            </strong>
            <span className="text-[#B8935F] hidden sm:inline">·</span>
            <span className="text-xs text-[#53605E] dark:text-[#B7C1BC] hidden sm:inline">
              {contextScopeSummary}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {previousSectionMeta && (
              <button
                type="button"
                onClick={handleReturnToPreviousSection}
                data-testid="prime-back-to-previous"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:border-[#1A5C5C] text-[11px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] cursor-pointer transition-colors"
              >
                <ArrowRight className="w-3 h-3 shrink-0" />
                <span>العودة إلى: {previousSectionMeta.label}</span>
              </button>
            )}
            <span
              className="text-[11px] text-[#53605E] dark:text-[#8B9B96]"
              title={`المصحف النشط: ${activeMeta.canonicalName} · معيار الإحصاء: ${activeProfile.name}`}
            >
              {activeMeta.name} · <span className="font-mono">{activeProfile.hash}</span>
            </span>
            <ExportMenu scopes={exportScopes} variant="secondary" size="sm" />
          </div>
        </div>

        {/* Single-Line Horizontal 7-Tab Navigation Bar */}
        <nav
          data-testid="prime-lab-navigation"
          aria-label="فروع فهرس المواضع الأولية"
          className="px-3 py-2 bg-[#F5F2E9]/70 dark:bg-[#121C1B]/70 flex items-center gap-1.5 overflow-x-auto scrollbar-none"
        >
          {PRIME_LAB_SECTIONS.map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                data-testid={`prime-nav-${sec.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => navigateToSection(sec.id)}
                title={`${sec.whatItDoes} — ${sec.whatYouGet}`}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  isActive
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F7F4EA] border-[#1A5C5C] dark:border-[#2B7470] border-b-2 border-b-[#C5A16A] font-bold shadow-xs'
                    : 'bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                {getSectionIcon(sec.id)}
                <span>{sec.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Active Section Workspace (Each renders its own inline horizontal toolbar & 4-card KPIs) */}
      <main className="min-w-0">
        {activeSection === 'surahs' && (
          <PrimeSurahsSection
            index={index}
            onOpenInReader={handleOpenInReader}
            onInspectSurah={handleInspectSurahVerses}
            sortBy={surahSortBy}
            onSortByChange={setSurahSortBy}
            sortDir={surahSortDir}
            onSortDirChange={setSurahSortDir}
            revelationFilter={surahRevelation}
            onRevelationFilterChange={setSurahRevelation}
            searchText={surahSearch}
            onSearchTextChange={setSurahSearch}
            quickSurahNumber={surahQuickNumber}
            onQuickSurahNumberChange={setSurahQuickNumber}
          />
        )}

        {activeSection === 'verses' && (
          <PrimeVersesSection
            index={index}
            scope={sharedScope}
            surahNumber={sharedSurahNumber}
            onScopeChange={setSharedScope}
            onSurahChange={setSharedSurahNumber}
            onOpenInReader={handleOpenInReader}
            coordinateMode={sharedCoordinateMode}
            onCoordinateModeChange={setSharedCoordinateMode}
            viewMode={versesViewMode}
            onViewModeChange={setVersesViewMode}
            filterText={versesFilter}
            onFilterTextChange={setVersesFilter}
          />
        )}

        {activeSection === 'words' && (
          <PrimeWordsSection
            index={index}
            scope={sharedScope}
            surahNumber={sharedSurahNumber}
            onScopeChange={setSharedScope}
            onSurahChange={setSharedSurahNumber}
            onOpenInReader={handleOpenInReader}
            coordinateMode={sharedCoordinateMode}
            onCoordinateModeChange={setSharedCoordinateMode}
            viewMode={wordsViewMode}
            onViewModeChange={setWordsViewMode}
            filterText={wordsFilter}
            onFilterTextChange={setWordsFilter}
            surahFilter={wordsSurahFilter}
            onSurahFilterChange={setWordsSurahFilter}
          />
        )}

        {activeSection === 'letters' && (
          <PrimeLettersSection
            index={index}
            scope={sharedScope}
            surahNumber={sharedSurahNumber}
            onScopeChange={setSharedScope}
            onSurahChange={setSharedSurahNumber}
            onOpenInReader={handleOpenInReader}
            coordinateMode={sharedCoordinateMode}
            onCoordinateModeChange={setSharedCoordinateMode}
            selectedCanonical={lettersCanonical}
            onSelectedCanonicalChange={setLettersCanonical}
            filterText={lettersFilter}
            onFilterTextChange={setLettersFilter}
          />
        )}

        {activeSection === 'distribution' && (
          <PrimeDistributionMap
            index={index}
            onNavigateToSurahResults={handleNavigateFromDistribution}
            onOpenInReader={handleOpenInReader}
            elementKind={distElementKind}
            onElementKindChange={setDistElementKind}
            coordinateMode={sharedCoordinateMode}
            onCoordinateModeChange={setSharedCoordinateMode}
            filterMode={distFilter}
            onFilterModeChange={setDistFilter}
            sortBy={distSortBy}
            onSortByChange={setDistSortBy}
            sortDir={distSortDir}
            onSortDirChange={setDistSortDir}
            tierFilter={distTierFilter}
            onTierFilterChange={setDistTierFilter}
            smallSampleThreshold={distSmallSampleThreshold}
            onSmallSampleThresholdChange={setDistSmallSampleThreshold}
          />
        )}

        {activeSection === 'relations' && (
          <PrimeRelationsDetector
            index={index}
            onOpenInReader={handleOpenInReader}
            elementKind={relElementKind}
            onElementKindChange={handleRelElementKindChange}
            scope={relScope}
            onScopeChange={setRelScope}
            surahNumber={relSurahNumber}
            onSurahChange={setRelSurahNumber}
            coordinateMode={relCoordinateMode}
            onCoordinateModeChange={setRelCoordinateMode}
            onlyPrimePositioned={relOnlyPrime}
            onOnlyPrimePositionedChange={setRelOnlyPrime}
            propertyA={relPropertyA}
            onPropertyAChange={setRelPropertyA}
            propertyB={relPropertyB}
            onPropertyBChange={setRelPropertyB}
            operator={relOperator}
            onOperatorChange={setRelOperator}
            committedConfig={relCommittedConfig}
            onCommittedConfigChange={setRelCommittedConfig}
            resultTab={relResultTab}
            onResultTabChange={setRelResultTab}
            page={relPage}
            onPageChange={setRelPage}
            showBaselineComparison={relShowBaselineComparison}
            onShowBaselineComparisonChange={setRelShowBaselineComparison}
            smallSampleThreshold={relSmallSampleThreshold}
            onSmallSampleThresholdChange={setRelSmallSampleThreshold}
          />
        )}

        {activeSection === 'hypotheses' && (
          <PrimeHypothesisLab
            index={index}
            activeMushafLabel={activeMeta.canonicalName}
            activeProfileId={activeProfile.id}
            activeProfileName={activeProfile.name}
            onOpenInReader={handleOpenInReader}
            draft={hypDraft}
            onDraftChange={setHypDraft}
            committed={hypCommitted}
            onCommittedChange={setHypCommitted}
            caseTab={hypCaseTab}
            onCaseTabChange={setHypCaseTab}
            page={hypPage}
            onPageChange={setHypPage}
            showBaselineComparison={hypShowBaselineComparison}
            onShowBaselineComparisonChange={setHypShowBaselineComparison}
            smallSampleThreshold={hypSmallSampleThreshold}
            onSmallSampleThresholdChange={setHypSmallSampleThreshold}
          />
        )}
      </main>
    </div>
  );
};
