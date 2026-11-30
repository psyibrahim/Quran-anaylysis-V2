import React, { useMemo, useState } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { getCachedQuranicPositionIndex } from '../../utils/quranicPositionIndex';
import {
  PrimeCoordinateMode,
  PrimeElementKind,
  PrimeScope,
  RelationQueryConfig,
} from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { PrimeSurahsSection, SurahSortKey } from './PrimeSurahsSection';
import { PrimeVersesSection, VersesViewMode } from './PrimeVersesSection';
import { PrimeWordsSection, WordsViewMode } from './PrimeWordsSection';
import { PrimeLettersSection } from './PrimeLettersSection';
import { DistFilter, DistSortKey, PrimeDistributionMap } from './PrimeDistributionMap';
import { PrimeRelationsDetector } from './PrimeRelationsDetector';
import { PrimeHypothesisLab } from './PrimeHypothesisLab';
import {
  PRIME_LAB_CORE_SECTIONS,
  PRIME_LAB_EXPLORATION_TOOLS,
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

  // Navigation & mobile collapsible sidebar drawer
  const [activeSection, setActiveSection] = useState<PrimeLabSection>('surahs');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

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
  const [relPreset, setRelPreset] = useState<RelationQueryConfig | null>(null);

  // Tool C: Hypotheses Lab
  const [hypElementKind, setHypElementKind] = useState<PrimeElementKind>('word');
  const [hypScope, setHypScope] = useState<PrimeScope>('surah');
  const [hypSurahNumber, setHypSurahNumber] = useState<number>(1);
  const [hypCoordinateMode, setHypCoordinateMode] = useState<PrimeCoordinateMode>('local');
  const [hypOnlyPrime, setHypOnlyPrime] = useState<boolean>(true);

  const handleOpenInReader = (surahNumber: number, verseNumber?: number) => {
    jumpToReaderVerse(surahNumber, verseNumber);
    if (onOpenInReader) {
      onOpenInReader(surahNumber, verseNumber);
    }
  };

  const handleInspectSurahVerses = (surahNum: number) => {
    setSharedScope('surah');
    setSharedSurahNumber(surahNum);
    setActiveSection('verses');
    setMobileSidebarOpen(false);
  };

  const handleNavigateFromDistribution = (
    kind: Exclude<PrimeElementKind, 'surah'>,
    surahNum: number
  ) => {
    setSharedScope('surah');
    setSharedSurahNumber(surahNum);
    setActiveSection(kind === 'verse' ? 'verses' : kind === 'word' ? 'words' : 'letters');
    setMobileSidebarOpen(false);
  };

  const handleSectionChange = (next: PrimeLabSection) => {
    setActiveSection(next);
    setMobileSidebarOpen(false);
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

  const handleApplyRelationPreset = (preset: RelationQueryConfig) => {
    setRelElementKind(preset.elementKind);
    setRelScope(preset.scope);
    setRelSurahNumber(preset.surahNumber ?? 1);
    setRelCoordinateMode(preset.coordinateMode);
    setRelOnlyPrime(preset.onlyPrimePositioned);
    setRelPreset({ ...preset });
  };

  const activeSectionMeta =
    [...PRIME_LAB_CORE_SECTIONS, ...PRIME_LAB_EXPLORATION_TOOLS].find(
      (s) => s.id === activeSection
    ) ?? PRIME_LAB_CORE_SECTIONS[0];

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
      const b = index.getSurahBounds(hypSurahNumber);
      return `${hypScope === 'surah' && b ? formatSurahName(b.surahName) : 'المصحف كاملاً'} · ${
        hypCoordinateMode === 'local' ? 'محلي' : 'عام'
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
    hypScope,
    hypSurahNumber,
    hypCoordinateMode,
  ]);

  return (
    <div
      className="w-full min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row bg-[#FAF8F2] dark:bg-[#101817] text-[#122B2A] dark:text-[#F4F0E7] select-text"
      dir="rtl"
    >
      {/* Mobile / Narrow-Zoom Collapsible Sidebar Trigger Bar (< lg) */}
      <div className="lg:hidden px-3 py-2.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen((prev) => !prev)}
          aria-expanded={mobileSidebarOpen}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-xs font-bold text-[#1A5C5C] dark:text-[#79A9A0] cursor-pointer shrink-0"
        >
          {mobileSidebarOpen ? (
            <PanelRightClose className="w-4 h-4" />
          ) : (
            <PanelRightOpen className="w-4 h-4" />
          )}
          <span>{mobileSidebarOpen ? 'إخفاء القائمة والفلاتر' : 'القائمة والفلاتر'}</span>
        </button>

        <div className="text-xs font-bold text-[#122B2A] dark:text-[#F4F0E7] truncate">
          {activeSectionMeta.label}
        </div>
      </div>

      {/* Right Workspace Sidebar (First in RTL flex = Right edge; fixed 296-308px on lg+) */}
      <aside
        aria-label="الشريط الجانبي لمختبر المواضع الأولية"
        className={`${
          mobileSidebarOpen ? 'block border-b' : 'hidden'
        } lg:block lg:border-b-0 w-full lg:w-[296px] xl:w-[308px] shrink-0 lg:border-l border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto`}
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
          onRelElementKindChange={setRelElementKind}
          relScope={relScope}
          onRelScopeChange={setRelScope}
          relSurahNumber={relSurahNumber}
          onRelSurahChange={setRelSurahNumber}
          relCoordinateMode={relCoordinateMode}
          onRelCoordinateModeChange={setRelCoordinateMode}
          relOnlyPrime={relOnlyPrime}
          onRelOnlyPrimeChange={setRelOnlyPrime}
          onApplyRelationPreset={handleApplyRelationPreset}
          hypElementKind={hypElementKind}
          onHypElementKindChange={setHypElementKind}
          hypScope={hypScope}
          onHypScopeChange={setHypScope}
          hypSurahNumber={hypSurahNumber}
          onHypSurahChange={setHypSurahNumber}
          hypCoordinateMode={hypCoordinateMode}
          onHypCoordinateModeChange={setHypCoordinateMode}
          hypOnlyPrime={hypOnlyPrime}
          onHypOnlyPrimeChange={setHypOnlyPrime}
        />
      </aside>

      {/* Expansive Main Workspace Canvas (Fills 100% remaining screen width) */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Single-Line Breadcrumb & Active Scope Context Bar */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="text-[#4D6260] dark:text-[#8B9B96]">فهرس المواضع الأولية</span>
            <span className="text-[#C5A16A]">/</span>
            <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{activeSectionMeta.label}</strong>
            <span className="text-[#C5A16A]">·</span>
            <span className="text-[#162E2D] dark:text-[#B7C1BC]">{contextScopeSummary}</span>
          </div>

          <div className="text-[11px] text-[#4D6260] dark:text-[#8B9B96] truncate">
            {activeMeta.name} · <span className="font-mono">{activeProfile.hash}</span>
          </div>
        </div>

        {/* Full-Width Active Section Content */}
        <div className="p-3 sm:p-5 lg:p-6 flex-1 min-w-0">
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
              onElementKindChange={setRelElementKind}
              scope={relScope}
              onScopeChange={setRelScope}
              surahNumber={relSurahNumber}
              onSurahChange={setRelSurahNumber}
              coordinateMode={relCoordinateMode}
              onCoordinateModeChange={setRelCoordinateMode}
              onlyPrimePositioned={relOnlyPrime}
              onOnlyPrimePositionedChange={setRelOnlyPrime}
              activePreset={relPreset}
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
              elementKind={hypElementKind}
              onElementKindChange={setHypElementKind}
              scope={hypScope}
              onScopeChange={setHypScope}
              surahNumber={hypSurahNumber}
              onSurahChange={setHypSurahNumber}
              coordinateMode={hypCoordinateMode}
              onCoordinateModeChange={setHypCoordinateMode}
              onlyPrimePositioned={hypOnlyPrime}
              onOnlyPrimePositionedChange={setHypOnlyPrime}
              hideSidebarControls
            />
          )}
        </div>
      </div>
    </div>
  );
};
