import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Info, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { getCachedQuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  getPropertiesForElementKind,
  HypothesisDefinition,
  NumericPropertyKey,
  PrimeCoordinateMode,
  PrimeElementKind,
  PrimeScope,
  RelationOperator,
  RelationQueryConfig,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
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
  updateHypothesisElementKind,
} from './PrimeHypothesisLab';
import {
  PRIME_LAB_GROUPS,
  PRIME_LAB_SECTIONS,
  PrimeLabSection,
  PrimeSidebarControls,
} from './PrimeSidebarControls';

interface PrimePositionsLabProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

export const PrimePositionsLab: React.FC<PrimePositionsLabProps> = ({
  onOpenInReader,
}) => {
  const { corpus, activeMeta, jumpToReaderVerse } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();

  // Reuse the canonical cached QuranicPositionIndex directly
  const index = useMemo(
    () => getCachedQuranicPositionIndex(corpus, activeProfile),
    [corpus, activeProfile]
  );

  // Navigation, previous section memory & mobile collapsible sidebar drawer
  const [activeSection, setActiveSection] = useState<PrimeLabSection>('surahs');
  const [previousSection, setPreviousSection] = useState<PrimeLabSection | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isToolGuideOpen, setIsToolGuideOpen] = useState(true);

  // Shared scope & coordinate state across extraction & distribution views
  const [sharedScope, setSharedScope] = useState<PrimeScope>('surah');
  const [sharedSurahNumber, setSharedSurahNumber] = useState<number>(1);
  const [sharedCoordinateMode, setSharedCoordinateMode] = useState<PrimeCoordinateMode>('local');

  // Section 1: Surahs
  const [surahSearch, setSurahSearch] = useState('');
  const [surahRevelation, setSurahRevelation] = useState<'all' | 'meccan' | 'medinan'>('all');
  const [surahSortBy, setSurahSortBy] = useState<SurahSortKey>('number');
  const [surahSortDir, setSurahSortDir] = useState<'asc' | 'desc'>('asc');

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

  // Tool B: Relations Detector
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

  // Tool C: Hypotheses Lab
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
    setMobileSidebarOpen(false);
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

  const handleSectionChange = (next: PrimeLabSection) => {
    navigateToSection(next);
  };

  const handleReturnToPreviousSection = () => {
    if (!previousSection || previousSection === activeSection) return;
    navigateToSection(previousSection);
  };

  const handleSurahSortClick = (key: SurahSortKey) => {
    if (surahSortBy === key) {
      setSurahSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSurahSortBy(key);
      setSurahSortDir(key === 'number' ? 'asc' : 'desc');
    }
  };

  const handleDistSortClick = (key: DistSortKey) => {
    if (distSortBy === key) {
      setDistSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setDistSortBy(key);
      setDistSortDir(key === 'surah' ? 'asc' : 'desc');
    }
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

  const handleApplyRelationPreset = (preset: RelationQueryConfig) => {
    setRelElementKind(preset.elementKind);
    setRelScope(preset.scope);
    setRelSurahNumber(preset.surahNumber ?? 1);
    setRelCoordinateMode(preset.coordinateMode);
    setRelOnlyPrime(preset.onlyPrimePositioned);
    setRelPropertyA(preset.propertyA);
    setRelPropertyB(preset.propertyB);
    setRelOperator(preset.operator);
  };

  const activeSectionMeta =
    PRIME_LAB_SECTIONS.find((s) => s.id === activeSection) ?? PRIME_LAB_SECTIONS[0];
  const activeGroupMeta =
    PRIME_LAB_GROUPS.find((g) => g.id === activeSectionMeta.groupId) ?? PRIME_LAB_GROUPS[0];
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

  return (
    <div
      className="w-full min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row bg-[#FAF8F2] dark:bg-[#101817] text-[#122B2A] dark:text-[#F4F0E7] select-text"
      dir="rtl"
    >
      {/* Mobile / Narrow-Zoom Collapsible Sidebar Trigger Bar (< lg) */}
      <div className="lg:hidden px-3 py-2.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen((prev) => !prev)}
          aria-expanded={mobileSidebarOpen}
          data-testid="prime-mobile-sidebar-toggle"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] cursor-pointer shrink-0"
        >
          {mobileSidebarOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <PanelRightOpen className="w-4 h-4" />
          )}
          <span>{mobileSidebarOpen ? 'إخفاء الأقسام والإعدادات' : 'الأقسام والإعدادات'}</span>
        </button>

        <div className="text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7]">
          {activeGroupMeta.title} · {activeSectionMeta.label}
        </div>
      </div>

      {/* Right Workspace Sidebar (First in RTL flex = Right edge; 308-324px on lg+, no internal scroll) */}
      <aside
        aria-label="الشريط الجانبي لمختبر المواضع الأولية"
        className={`${
          mobileSidebarOpen ? 'block border-b' : 'hidden'
        } lg:block lg:border-b-0 w-full lg:w-[308px] xl:w-[324px] shrink-0 lg:border-l border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] lg:self-start`}
      >
        <PrimeSidebarControls
          index={index}
          activeMushafLabel={activeMeta.canonicalName}
          activeProfileName={activeProfile.name}
          activeSection={activeSection}
          onSectionChange={handleSectionChange}
          sharedScope={sharedScope}
          onSharedScopeChange={(val) => {
            setSharedScope(val);
            setWordsSurahFilter(0);
          }}
          sharedSurahNumber={sharedSurahNumber}
          onSharedSurahChange={setSharedSurahNumber}
          sharedCoordinateMode={sharedCoordinateMode}
          onSharedCoordinateModeChange={setSharedCoordinateMode}
          surahSearch={surahSearch}
          onSurahSearchChange={setSurahSearch}
          surahRevelation={surahRevelation}
          onSurahRevelationChange={setSurahRevelation}
          surahSortBy={surahSortBy}
          surahSortDir={surahSortDir}
          onSurahSortClick={handleSurahSortClick}
          versesViewMode={versesViewMode}
          onVersesViewModeChange={setVersesViewMode}
          versesFilter={versesFilter}
          onVersesFilterChange={setVersesFilter}
          wordsViewMode={wordsViewMode}
          onWordsViewModeChange={setWordsViewMode}
          wordsFilter={wordsFilter}
          onWordsFilterChange={setWordsFilter}
          wordsSurahFilter={wordsSurahFilter}
          onWordsSurahFilterChange={setWordsSurahFilter}
          lettersCanonical={lettersCanonical}
          onLettersCanonicalChange={setLettersCanonical}
          lettersFilter={lettersFilter}
          onLettersFilterChange={setLettersFilter}
          distElementKind={distElementKind}
          onDistElementKindChange={setDistElementKind}
          distFilter={distFilter}
          onDistFilterChange={setDistFilter}
          distSortBy={distSortBy}
          distSortDir={distSortDir}
          onDistSortClick={handleDistSortClick}
          relElementKind={relElementKind}
          onRelElementKindChange={handleRelElementKindChange}
          relScope={relScope}
          onRelScopeChange={setRelScope}
          relSurahNumber={relSurahNumber}
          onRelSurahChange={setRelSurahNumber}
          relCoordinateMode={relCoordinateMode}
          onRelCoordinateModeChange={setRelCoordinateMode}
          relOnlyPrime={relOnlyPrime}
          onRelOnlyPrimeChange={setRelOnlyPrime}
          onApplyRelationPreset={handleApplyRelationPreset}
          hypElementKind={hypDraft.elementKind}
          onHypElementKindChange={(kind) =>
            setHypDraft((prev) => updateHypothesisElementKind(prev, kind))
          }
          hypScope={hypDraft.scope}
          onHypScopeChange={(val) => setHypDraft((prev) => ({ ...prev, scope: val }))}
          hypSurahNumber={hypDraft.surahNumber ?? 1}
          onHypSurahChange={(val) => setHypDraft((prev) => ({ ...prev, surahNumber: val }))}
          hypCoordinateMode={hypDraft.coordinateMode}
          onHypCoordinateModeChange={(val) =>
            setHypDraft((prev) => ({ ...prev, coordinateMode: val }))
          }
          hypOnlyPrime={hypDraft.onlyPrimePositioned}
          onHypOnlyPrimeChange={(val) =>
            setHypDraft((prev) => ({ ...prev, onlyPrimePositioned: val }))
          }
        />
      </aside>

      {/* Expansive Main Workspace Canvas (Fills 100% remaining screen width) */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Breadcrumb, Previous Section Return & Active Scope Context Bar */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="text-[#4D6260] dark:text-[#8B9B96]">فهرس المواضع الأولية</span>
            <span className="text-[#C5A16A]">/</span>
            <span className="text-[#4D6260] dark:text-[#8B9B96]">{activeGroupMeta.title}</span>
            <span className="text-[#C5A16A]">/</span>
            <strong className="text-[#1A5C5C] dark:text-[#79A9A0]" data-testid="prime-active-breadcrumb">
              {activeSectionMeta.label}
            </strong>
            <span className="text-[#C5A16A]">·</span>
            <span className="text-[#162E2D] dark:text-[#B7C1BC]">{contextScopeSummary}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {previousSectionMeta && (
              <button
                type="button"
                onClick={handleReturnToPreviousSection}
                data-testid="prime-back-to-previous"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] hover:border-[#1A5C5C] text-[11px] font-bold text-[#1A5C5C] dark:text-[#79A9A0] cursor-pointer transition-colors"
              >
                <ArrowRight className="w-3 h-3 shrink-0" />
                <span>العودة إلى: {previousSectionMeta.label}</span>
              </button>
            )}
            <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
              {activeMeta.name} · <span className="font-mono">{activeProfile.hash}</span>
            </div>
          </div>
        </div>

        {/* Full-Width Active Section Content */}
        <div className="p-3 sm:p-5 lg:p-6 flex-1 min-w-0 space-y-4">
          {/* Concise Entry Guide for Active Tool */}
          <section
            aria-label={`تعريف أداة ${activeSectionMeta.label}`}
            data-testid="prime-tool-guide"
            data-active-section={activeSection}
            className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden"
          >
            <div className="px-4 py-2.5 sm:px-5 flex flex-wrap items-center justify-between gap-2 bg-[#F5F2E9]/75 dark:bg-[#121C1B]/75">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="w-1.5 h-4 bg-[#1A5C5C] dark:bg-[#2B7470] shrink-0" />
                <Info className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
                <span className="text-xs font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7]">
                  أنت الآن في: {activeSectionMeta.label}
                </span>
                <span className="text-[#C5A16A]">·</span>
                <span className="text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
                  {activeGroupMeta.title}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsToolGuideOpen((prev) => !prev)}
                aria-expanded={isToolGuideOpen}
                data-testid="prime-tool-guide-toggle"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] hover:border-[#1A5C5C] text-[11px] font-bold text-[#162E2D] dark:text-[#B7C1BC] cursor-pointer transition-colors shrink-0"
              >
                <span>{isToolGuideOpen ? 'إخفاء التعريف' : 'عرض تعريف الأداة'}</span>
                {isToolGuideOpen ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            </div>

            {isToolGuideOpen && (
              <div className="px-4 py-3 sm:px-5 border-t border-[#DED8C9]/80 dark:border-[#33433F]/80 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                    ماذا تفعل هذه الأداة؟
                  </div>
                  <p className="text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed">
                    {activeSectionMeta.whatItDoes}
                  </p>
                </div>
                <div className="space-y-1 md:border-r md:border-[#DED8C9]/70 dark:md:border-[#33433F]/70 md:pr-4">
                  <div className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                    ما نوع النتيجة التي سأحصل عليها؟
                  </div>
                  <p className="text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed">
                    {activeSectionMeta.whatYouGet}
                  </p>
                </div>
              </div>
            )}
          </section>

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
              hideInlineFilters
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
              hideInlineFilters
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
              hideInlineFilters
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
              hideInlineFilters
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
              hideInlineFilters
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
              hideSidebarControls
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
              hideSidebarControls
            />
          )}
        </div>
      </div>
    </div>
  );
};
