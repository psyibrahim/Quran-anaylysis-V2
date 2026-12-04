import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AppearanceProvider } from './context/AppearanceContext';
import { AppearanceModal } from './components/AppearanceModal';
import { QuranCorpusProvider, useQuranCorpus } from './context/QuranCorpusContext';
import { Navbar } from './components/Navbar';
import { QuranReader } from './components/QuranReader';
import { SurahExplorer } from './components/SurahExplorer';
import { LettersLab } from './components/LettersLab';
import { SurahComparator } from './components/SurahComparator';
import { SimilarityClusters } from './components/SimilarityClusters';
import { MeccanMedinanLab } from './components/MeccanMedinanLab';
import { MushafComparisonLab } from './components/MushafComparisonLab';
import { MushafDiffTable } from './components/MushafDiffTable';
import { VerseEndingsLab } from './components/VerseEndingsLab';
import { LexicalRichnessLab } from './components/LexicalRichnessLab';
import { WordComparatorLab } from './components/WordComparatorLab';
import { OpeningsAndFamiliesLab } from './components/OpeningsAndFamiliesLab';
import { QuranicPositionExplorer } from './components/QuranicPositionExplorer';
import { PrimePositionsLab } from './components/primePositions/PrimePositionsLab';
import { StatisticalStandardsLab } from './components/StatisticalStandardsLab';
import { SurahDetailModal, SurahDetailTabId } from './components/SurahDetailModal';
import { Dashboard } from './components/Dashboard';
import { MutashabihatLab } from './components/mutashabihat/MutashabihatLab';
import { WordFrequenciesLab, WORD_FREQUENCIES_LEGACY_STORAGE_KEYS } from './labs/wordFrequencies';
import { StatisticalStandardsProvider, useStatisticalStandards } from './context/StatisticalStandardsContext';
import { getEffectiveSurahsAndStats, getEffectiveSimilarityMatrix } from './utils/statisticalStandardsIntegration';
import { ActiveTab, SurahData } from './types';
import { formatSurahName } from './utils/arabic';
import { ArrowRight, X } from 'lucide-react';
import { ToolGuideProvider } from './context/ToolGuideContext';
import { ToolGuideModal } from './components/toolGuide/ToolGuideModal';
import { OverlayProvider } from './components/overlay/OverlayContext';
import { QueryDrawerProvider } from './context/QueryDrawerContext';
import { QueryDrawer } from './components/QueryDrawer';
import { MethodologyReferencePage } from './components/methodology/MethodologyReferencePage';
import { HomeView } from './components/HomeView';
import {
  UiExperienceMode,
  loadUiExperienceMode,
  saveUiExperienceMode,
} from './utils/uiExperienceMode';

function AppContent() {
  const [uiExperienceMode, setUiExperienceMode] = useState<UiExperienceMode>(() => loadUiExperienceMode());
  const isClassicReader = uiExperienceMode === 'classic-reader';
  const [activeView, setActiveView] = useState<'home' | 'lab'>('home');
  const [activeTab, setActiveTab] = useState<ActiveTab>('quran-reader');
  const [hasEnteredLab, setHasEnteredLab] = useState<boolean>(false);
  const [homeResetNonce, setHomeResetNonce] = useState<number>(0);

  // Clear any legacy preference keys from localStorage so the application always starts clean
  useEffect(() => {
    try {
      const keysToRemove = [
        'quran_active_mushaf',
        'quran_fatihah_basmalah',
        'quran_app_active_tab',
        'quran_mushaf_view_mode',
        'quran_letters_subtab',
        'quran_alphabet_sort_mode',
        'quran_letters_heatmap_filter',
        'quran_letters_heatmap_metric',
        'quran_letters_alphabet_metric',
        'quran_cumulative_chart_mode',
        'quran_cumulative_surah_ids',
        'quran_cumulative_metric_mode',
        'quran_cumulative_order_mode',
        'quran_cumulative_letter',
        'quran_preferred_surah_metrics',
        ...WORD_FREQUENCIES_LEGACY_STORAGE_KEYS
      ];
      keysToRemove.forEach(key => localStorage.removeItem(key));
    } catch {}
  }, []);

  type ToolFamily = 
    | 'dashboard'
    | 'quran-reader' 
    | 'explorer' 
    | 'position-explorer'
    | 'prime-positions'
    | 'comparator' 
    | 'letters' 
    | 'verse-endings'
    | 'lexical-richness'
    | 'word-comparator'
    | 'openings-families'
    | 'similarity' 
    | 'meccan-medinan' 
    | 'mushaf'
    | 'standards'
    | 'mutashabihat'
    | 'word-frequencies';

  function getToolFamily(tab: ActiveTab): ToolFamily {
    if (tab === 'dashboard') return 'dashboard';
    if (tab === 'quran-reader') return 'quran-reader';
    if (tab === 'explorer') return 'explorer';
    if (tab === 'position-explorer') return 'position-explorer';
    if (tab === 'prime-positions') return 'prime-positions';
    if (tab === 'comparator') return 'comparator';
    if (tab === 'meccan-medinan') return 'meccan-medinan';
    if (tab === 'verse-endings') return 'verse-endings';
    if (tab === 'lexical-richness') return 'lexical-richness';
    if (tab === 'word-frequencies') return 'word-frequencies';
    if (tab === 'word-comparator') return 'word-comparator';
    if (tab === 'openings-families') return 'openings-families';
    if (tab === 'statistical-standards') return 'standards';
    if (tab === 'mutashabihat-lab') return 'mutashabihat';
    if (tab.startsWith('letters-')) return 'letters';
    if (tab.startsWith('similarity-')) return 'similarity';
    if (tab.startsWith('mushaf-')) return 'mushaf';
    return 'quran-reader';
  }


  const [visitedFamilies, setVisitedFamilies] = useState<Set<ToolFamily>>(() => new Set<ToolFamily>());
interface QuickReturnState {
  tab: ActiveTab;
  tabLabel: string;
  scrollY: number;
  readerSurah?: number;
  comparatorSurahs?: number[];
  selectedSurahNumber?: number | null;
  selectedSurahSubTab?: SurahDetailTabId;
}

const TAB_LABELS: Record<ActiveTab, string> = {
  'quran-reader': 'قراءة المصحف',
  'explorer': 'فهرس السور',
  'position-explorer': 'فهرس المواضع القرآنية',
  'prime-positions': 'فهرس المواضع الأولية',
  'dashboard': 'لوحة الإحصاءات',
  'comparator': 'مقارنة السور',
  'mushaf-direct': 'مقارنة آيات المصحفين',
  'mushaf-diff-table': 'جدول فوارق المصاحف',
  'meccan-medinan': 'مقارنة المكي والمدني',
  'letters-heatmap': 'خريطة الحروف',
  'letters-comparator': 'مقارنة تكرار الحروف',
  'letters-extremes': 'القيم القصوى للحروف',
  'letters-phonetics': 'مخارج وأصوات الحروف',
  'letters-diacritics': 'حركات التشكيل',
  'letters-cumulative': 'التوزيع التراكمي',
  'verse-endings': 'فواصل الآيات والإيقاع',
  'openings-families': 'عوائل السور وفواتح الحروف',
  'lexical-richness': 'مختبر زيف، والتنوع المعجمي',
  'word-frequencies': 'مختبر الترددات القرآنية',
  'word-comparator': 'مقارنة الكلمات',
  'similarity-matrix': 'مصفوفة تشابه السور',
  'similarity-clusters': 'عناقيد وتصنيف السور',
  'similarity-closest': 'أقرب السور',
  'statistical-standards': 'مختبر المعايير الإحصائية',
  'mutashabihat-lab': 'مختبر المتشابهات القرآنية'
};

  const [quickReturn, setQuickReturn] = useState<QuickReturnState | null>(null);
  const [selectedSurahNumber, setSelectedSurahNumber] = useState<number | null>(null);
  const [surahDetailInitialTab, setSurahDetailInitialTab] = useState<SurahDetailTabId>('letters');
  const surahDetailSubTabRef = React.useRef<SurahDetailTabId>('letters');
  const [comparatorSurahs, setComparatorSurahs] = useState<number[]>([1, 2]);
  const [isMethodologyOpen, setIsMethodologyOpen] = useState(false);
  const methodologySavedScrollYRef = React.useRef(0);
  const { theme } = useTheme();
  
  // Live reactive data from QuranCorpusProvider (respects methodology options)
  const { 
    activeMushaf,
    activeMeta,
    corpus,
    surahs: baseSurahs, 
    letterStats: baseLetterStats, 
    similarityMatrix, 
    macroStats: baseMacroStats,
    selectedReaderSurah,
    setSelectedReaderSurah,
    jumpToReaderVerse
  } = useQuranCorpus();

  const { activeProfile } = useStatisticalStandards();

  // Dynamically resolve the effective surahs, letter statistics, and macro statistics based on the active statistical standard profile
  const { surahs, letterStats, macroStats: effectiveMacroStats, isDynamic } = useMemo(() => {
    return getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf, baseMacroStats);
  }, [corpus, baseSurahs, baseLetterStats, activeProfile, activeMushaf, baseMacroStats]);

  // Dynamically resolve the effective similarity matrix based on the active statistical standard profile and active Mushaf
  const effectiveSimilarityMatrix = useMemo(() => {
    return getEffectiveSimilarityMatrix(surahs, similarityMatrix, activeProfile, activeMushaf);
  }, [surahs, similarityMatrix, activeProfile, activeMushaf]);

  // Dynamically resolve the selected surah from the current active dataset
  const selectedSurah = useMemo(() => {
    if (!selectedSurahNumber) return null;
    return surahs.find(s => s.number === selectedSurahNumber) || null;
  }, [selectedSurahNumber, surahs]);

  const markFamilyVisited = useCallback((tab: ActiveTab) => {
    const family = getToolFamily(tab);
    setVisitedFamilies(prev => {
      if (prev.has(family)) return prev;
      const next = new Set(prev);
      next.add(family);
      return next;
    });
  }, []);

  const saveQuickReturn = useCallback(() => {
    const activeSurahObj = selectedSurahNumber != null
      ? surahs.find(s => s.number === selectedSurahNumber)
      : null;
    setQuickReturn({
      tab: activeTab,
      tabLabel: activeSurahObj
        ? `بصمة ${formatSurahName(activeSurahObj.name)}`
        : (TAB_LABELS[activeTab] || 'الأداة السابقة'),
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
      readerSurah: selectedReaderSurah,
      comparatorSurahs: [...comparatorSurahs],
      selectedSurahNumber: selectedSurahNumber,
      selectedSurahSubTab: selectedSurahNumber != null ? surahDetailSubTabRef.current : undefined
    });
  }, [activeTab, selectedReaderSurah, comparatorSurahs, selectedSurahNumber, surahs]);

  const handleQuickNavigate = useCallback((targetTab: ActiveTab) => {
    saveQuickReturn();
    setSelectedSurahNumber(null);
    markFamilyVisited(targetTab);
    setActiveTab(targetTab);
    setActiveView('lab');
    setHasEnteredLab(true);
  }, [saveQuickReturn, markFamilyVisited]);

  const handleReturnToPrevious = useCallback(() => {
    if (!quickReturn) return;
    const {
      tab,
      scrollY,
      readerSurah,
      comparatorSurahs: prevComp,
      selectedSurahNumber: prevSurah,
      selectedSurahSubTab: prevSubTab
    } = quickReturn;
    setQuickReturn(null);
    if (readerSurah !== undefined) {
      setSelectedReaderSurah(readerSurah);
    }
    if (prevComp) {
      setComparatorSurahs(prevComp);
    }
    if (prevSubTab) {
      setSurahDetailInitialTab(prevSubTab);
      surahDetailSubTabRef.current = prevSubTab;
    }
    setSelectedSurahNumber(prevSurah ?? null);
    markFamilyVisited(tab);
    setActiveTab(tab);
    setActiveView('lab');
    setHasEnteredLab(true);
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: scrollY, behavior: 'smooth' });
      }
    }, 50);
  }, [quickReturn, setSelectedReaderSurah, markFamilyVisited]);

  // Jump to Quran Reader for a specific surah (and optional specific ayah)
  const handleOpenInReader = useCallback((surahNumber: number, verseNumber?: number) => {
    if (activeTab !== 'quran-reader' || selectedSurahNumber !== null) {
      saveQuickReturn();
    }
    jumpToReaderVerse(surahNumber, verseNumber);
    setSelectedSurahNumber(null);
    markFamilyVisited('quran-reader');
    setActiveTab('quran-reader');
    setActiveView('lab');
    setHasEnteredLab(true);
  }, [activeTab, selectedSurahNumber, saveQuickReturn, jumpToReaderVerse, markFamilyVisited]);

  const handleOpenMethodology = useCallback(() => {
    if (typeof window !== 'undefined') {
      methodologySavedScrollYRef.current = window.scrollY;
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setIsMethodologyOpen(true);
  }, []);

  const handleCloseMethodology = useCallback(() => {
    setIsMethodologyOpen(false);
    const savedY = methodologySavedScrollYRef.current;
    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: savedY, behavior: 'auto' });
      }
    }, 20);
  }, []);

  const handleChangeUiExperienceMode = useCallback((nextMode: UiExperienceMode) => {
    setUiExperienceMode(nextMode);
    saveUiExperienceMode(nextMode);
    if (nextMode === 'classic-reader') {
      setIsMethodologyOpen(false);
      setQuickReturn(null);
      setSelectedSurahNumber(null);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleGoHome = useCallback(() => {
    setIsMethodologyOpen(false);
    setQuickReturn(null);
    setSelectedSurahNumber(null);
    setActiveView('home');
    setHomeResetNonce(prev => prev + 1);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleTabChange = useCallback((tab: ActiveTab) => {
    setIsMethodologyOpen(false);
    setQuickReturn(null);
    setSelectedSurahNumber(null);
    markFamilyVisited(tab);
    setActiveTab(tab);
    setActiveView('lab');
    setHasEnteredLab(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [markFamilyVisited]);

  // Trigger compare from anywhere
  const handleCompareWith = useCallback((surahNumber: number) => {
    if (activeTab !== 'comparator') {
      saveQuickReturn();
    }
    setSelectedSurahNumber(curr => {
      if (curr && curr !== surahNumber) {
        setComparatorSurahs([curr, surahNumber]);
      } else {
        setComparatorSurahs([surahNumber, surahNumber === 1 ? 2 : 1]);
      }
      return null;
    });
    markFamilyVisited('comparator');
    setActiveTab('comparator');
    setActiveView('lab');
    setHasEnteredLab(true);
  }, [activeTab, saveQuickReturn, markFamilyVisited]);

  const handleCompareDirect = useCallback((surahA: number, surahB: number) => {
    if (activeTab !== 'comparator') {
      saveQuickReturn();
    }
    setComparatorSurahs([surahA, surahB]);
    setSelectedSurahNumber(null);
    markFamilyVisited('comparator');
    setActiveTab('comparator');
    setActiveView('lab');
    setHasEnteredLab(true);
  }, [activeTab, saveQuickReturn, markFamilyVisited]);

  const handleSelectSurah = useCallback((s: SurahData) => {
    setSurahDetailInitialTab('letters');
    surahDetailSubTabRef.current = 'letters';
    setSelectedSurahNumber(s.number);
  }, []);

  const handleSelectSurahNumber = useCallback((surahNumber: number) => {
    setSurahDetailInitialTab('letters');
    surahDetailSubTabRef.current = 'letters';
    setSelectedSurahNumber(surahNumber);
  }, []);

  // Derived active flags and sub-views for consolidated components
  const isLettersActive = activeTab.startsWith('letters-');
  const activeLettersView = useMemo<'heatmap' | 'comparator' | 'alphabet' | 'phonetics' | 'diacritics' | 'cumulative' | null>(() => {
    switch (activeTab) {
      case 'letters-heatmap': return 'heatmap';
      case 'letters-comparator': return 'comparator';
      case 'letters-extremes': return 'alphabet';
      case 'letters-phonetics': return 'phonetics';
      case 'letters-diacritics': return 'diacritics';
      case 'letters-cumulative': return 'cumulative';
      default: return null;
    }
  }, [activeTab]);
  const [lastLettersView, setLastLettersView] = useState<'heatmap' | 'comparator' | 'alphabet' | 'phonetics' | 'diacritics' | 'cumulative'>('heatmap');
  useEffect(() => {
    if (activeLettersView !== null) {
      setLastLettersView(activeLettersView);
    }
  }, [activeLettersView]);
  const lettersView = activeLettersView ?? lastLettersView;

  const isSimilarityActive = activeTab.startsWith('similarity-');
  const similarityView = useMemo<'matrix' | 'closest' | 'clusters-list'>(() => {
    switch (activeTab) {
      case 'similarity-closest': return 'closest';
      case 'similarity-clusters': return 'clusters-list';
      default: return 'matrix';
    }
  }, [activeTab]);

  const isMushafActive = activeTab.startsWith('mushaf-');

  const isHomeViewportLocked = !isClassicReader && activeView === 'home' && !isMethodologyOpen && !selectedSurah;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('home-viewport-locked', isHomeViewportLocked);
    return () => {
      document.documentElement.classList.remove('home-viewport-locked');
    };
  }, [isHomeViewportLocked]);

  return (
    <div className={`${isHomeViewportLocked ? 'fixed inset-0 z-0 overflow-hidden' : 'min-h-screen overflow-x-clip'} font-sans-arabic antialiased flex flex-col transition-colors duration-150 w-full max-w-full ${
      theme === 'light' 
        ? 'bg-[#F7F4EA] text-[#0F1419] selection:bg-[#1A5C5C]/20 selection:text-[#1A5C5C]' 
        : 'bg-[#101817] text-[#F4F0E7] selection:bg-[#2B7470]/35 selection:text-[#F4F0E7]'
    }`}>
      
      {/* Top App Navbar */}
      <Navbar 
        activeTab={activeTab} 
        setActiveTab={handleTabChange}
        isHome={activeView === 'home'}
        onGoHome={handleGoHome}
        totalSurahs={effectiveMacroStats.totalSurahs}
        totalAyahs={effectiveMacroStats.totalQuranVerses}
        totalWords={effectiveMacroStats.totalQuranWords}
        selectedSurahName={selectedSurah ? formatSurahName(selectedSurah.name) : undefined}
        onBackFromAnalysis={() => setSelectedSurahNumber(null)}
        isMethodologyOpen={isMethodologyOpen}
        onOpenMethodology={handleOpenMethodology}
        onCloseMethodology={handleCloseMethodology}
        uiExperienceMode={uiExperienceMode}
        onChangeUiExperienceMode={handleChangeUiExperienceMode}
      />

      {/* Standalone Full-Page Academic Methodology Reference */}
      {!isClassicReader && isMethodologyOpen && (
        <MethodologyReferencePage
          onBack={handleCloseMethodology}
          currentAppTab={activeTab}
          currentAppTabLabel={activeView === 'home' ? 'الواجهة الرئيسية (Home)' : TAB_LABELS[activeTab]}
        />
      )}

      {/* Main App Content Body (kept mounted so user workspace state is preserved) */}
      <main
        style={(!isClassicReader && isMethodologyOpen) ? { display: 'none' } : undefined}
        className={`flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 lg:px-6 min-w-0 ${
          isHomeViewportLocked
            ? 'min-h-0 flex flex-col py-1 sm:py-1.5 overflow-hidden'
            : 'block pt-4 pb-16'
        }`}
      >
        
        {/* Home Hub View (initial landing screen & central lab launcher) */}
        {!isClassicReader && activeView === 'home' && !selectedSurah && (
          <HomeView
            macroStats={effectiveMacroStats}
            activeMushaf={activeMushaf}
            lastActiveTab={activeTab}
            hasEnteredLab={hasEnteredLab}
            homeResetNonce={homeResetNonce}
            onSelectTool={handleTabChange}
            onOpenMethodology={handleOpenMethodology}
          />
        )}

        {/* Quick Return Bar (appears after fast portal jumps - sticky so it remains reachable while scrolled down) */}
        {!isClassicReader && activeView === 'lab' && !selectedSurah && quickReturn && (activeTab !== quickReturn.tab || quickReturn.selectedSurahNumber != null) && (
          <div className="sticky top-2 z-30 mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 p-2.5 sm:px-4 sm:py-2.5 rounded-[8px] bg-[#EFECE2]/95 dark:bg-[#122B2A]/95 backdrop-blur-xs border border-[#1A5C5C]/30 dark:border-[#B8935F]/40 shadow-sm w-full">
            <div className="flex items-center gap-2 text-sm font-medium text-[#53605E] dark:text-[#A8BCB9] min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#1A5C5C] dark:bg-[#B8935F] shrink-0"></span>
              <span className="truncate">انتقلت سريعاً من: <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{quickReturn.tabLabel}</strong></span>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <button
                type="button"
                onClick={handleReturnToPrevious}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-white dark:bg-[#2B7470] dark:text-[#F4F0E7] hover:bg-[#134646] dark:hover:bg-[#348884] shadow-xs cursor-pointer transition-colors"
                title={`العودة إلى ${quickReturn.tabLabel}`}
              >
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-0" />
                <span>العودة إلى {quickReturn.tabLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setQuickReturn(null)}
                className="p-1 rounded text-xs text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#1C3331] cursor-pointer"
                title="إغلاق التنبيه والبقاء هنا"
                aria-label="إغلاق شريط العودة"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Full-screen Surah Detailed Analysis View (when opened) */}
        {!isClassicReader && selectedSurah && (
          <SurahDetailModal 
            surah={selectedSurah}
            onClose={() => setSelectedSurahNumber(null)}
            onBack={() => setSelectedSurahNumber(null)}
            onCompareWith={handleCompareWith}
            onOpenInReader={handleOpenInReader}
            allSurahs={surahs}
            similarityMatrix={effectiveSimilarityMatrix}
            onSelectSurah={(s) => setSelectedSurahNumber(s.number)}
            initialTab={surahDetailInitialTab}
            onTabChange={(tab) => {
              surahDetailSubTabRef.current = tab;
            }}
          />
        )}

        {/* Main Labs View: Kept-Alive, Fast-Switching Tab Containers */}
        <div style={{ display: isClassicReader || (activeView === 'lab' && !selectedSurah) ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
          {/* 0. لوحة الإحصاءات العامة (Dashboard) */}
          {visitedFamilies.has('dashboard') && (
            <div style={{ display: !isClassicReader && activeTab === 'dashboard' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <Dashboard 
                surahs={surahs}
                letterStats={letterStats}
                macroStats={effectiveMacroStats}
                onSelectSurah={handleSelectSurah}
                onOpenInReader={handleOpenInReader}
                onNavigateTab={handleQuickNavigate}
              />
            </div>
          )}

          {/* 1. قراءة المصحف */}
          {(isClassicReader || visitedFamilies.has('quran-reader')) && (
            <div style={{ display: isClassicReader || activeTab === 'quran-reader' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <QuranReader 
                surahs={surahs}
                onSelectSurahForAnalysis={isClassicReader ? undefined : handleSelectSurahNumber} 
                onNavigateTab={isClassicReader ? undefined : handleQuickNavigate}
                onCompareWith={isClassicReader ? undefined : handleCompareWith}
              />
            </div>
          )}

          {/* 2. فهرس السور */}
          {visitedFamilies.has('explorer') && (
            <div style={{ display: !isClassicReader && activeTab === 'explorer' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <SurahExplorer 
                surahs={surahs}
                onSelectSurah={handleSelectSurah}
                onCompareWith={handleCompareWith}
                onOpenInReader={handleOpenInReader}
                onOpenDashboard={quickReturn?.tab === 'dashboard' ? undefined : () => handleQuickNavigate('dashboard')}
              />
            </div>
          )}

          {/* 2.1 فهرس المواضع القرآنية (جديد) */}
          {visitedFamilies.has('position-explorer') && (
            <div style={{ display: !isClassicReader && activeTab === 'position-explorer' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <QuranicPositionExplorer 
                onOpenInReader={handleOpenInReader}
              />
            </div>
          )}

          {/* 2.2 فهرس المواضع الأولية */}
          {visitedFamilies.has('prime-positions') && (
            <div style={{ display: !isClassicReader && activeTab === 'prime-positions' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <PrimePositionsLab
                onOpenInReader={handleOpenInReader}
              />
            </div>
          )}

          {/* 3. مقارنة السور */}
          {visitedFamilies.has('comparator') && (
            <div style={{ display: !isClassicReader && activeTab === 'comparator' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <SurahComparator 
                surahs={surahs}
                letterStats={letterStats}
                initialSurahIds={comparatorSurahs}
                onSelectSurah={handleSelectSurah}
                onOpenInReader={handleOpenInReader}
              />
            </div>
          )}

          {/* 4. أدوات الحروف والتشكيل (حاوية واحدة مشتركة تنتقل فورياً 0ms) */}
          {visitedFamilies.has('letters') && (
            <div style={{ display: !isClassicReader && isLettersActive ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <LettersLab 
                view={lettersView}
                surahs={surahs}
                letterStats={letterStats}
                onSelectSurah={handleSelectSurah}
                onOpenInReader={handleOpenInReader}
              />
            </div>
          )}

          {/* 5. مختبر فواصل الآيات والإيقاع الصوتي (جديد) */}
          {visitedFamilies.has('verse-endings') && (
            <div style={{ display: !isClassicReader && activeTab === 'verse-endings' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <VerseEndingsLab 
                onSelectSurah={handleSelectSurahNumber}
                onOpenInReader={handleOpenInReader}
              />
            </div>
          )}

          {/* 6. مختبر زيف، والتنوع المعجمي */}
          {visitedFamilies.has('lexical-richness') && (
            <div style={{ display: !isClassicReader && activeTab === 'lexical-richness' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <LexicalRichnessLab 
                onSelectSurah={handleSelectSurahNumber}
              />
            </div>
          )}

          {/* 6.2 أداة مقارنة الكلمات البحثية المحايدة */}
          {visitedFamilies.has('word-comparator') && (
            <div style={{ display: !isClassicReader && activeTab === 'word-comparator' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <WordComparatorLab 
                onOpenInReader={handleOpenInReader}
                onSelectSurah={handleSelectSurahNumber}
              />
            </div>
          )}

          {/* 7. مختبر عوائل السور وفواتح الحروف المقطعة (جديد وشامل) */}
          {visitedFamilies.has('openings-families') && (
            <div style={{ display: !isClassicReader && activeTab === 'openings-families' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <OpeningsAndFamiliesLab 
                surahs={surahs}
                letterStats={letterStats}
                onSelectSurah={handleSelectSurah}
                onOpenInReader={handleOpenInReader}
                onCompareWith={handleCompareWith}
              />
            </div>
          )}

          {/* 8. أدوات التشابه والعناقيد */}
          {visitedFamilies.has('similarity') && (
            <div style={{ display: !isClassicReader && isSimilarityActive ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <SimilarityClusters 
                view={similarityView}
                surahs={surahs}
                similarityMatrix={effectiveSimilarityMatrix}
                onSelectSurah={handleSelectSurah}
                onCompare={handleCompareDirect}
              />
            </div>
          )}

          {/* 9. مقارنة المكي والمدني */}
          {visitedFamilies.has('meccan-medinan') && (
            <div style={{ display: !isClassicReader && activeTab === 'meccan-medinan' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <MeccanMedinanLab 
                macroStats={effectiveMacroStats}
                letterStats={letterStats}
              />
            </div>
          )}

          {/* 10. أدوات مقارنة المصحفين */}
          {visitedFamilies.has('mushaf') && (
            <div style={{ display: !isClassicReader && isMushafActive ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <div style={{ display: !isClassicReader && activeTab === 'mushaf-direct' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
                <MushafComparisonLab
                  isActive={!isClassicReader && !isMethodologyOpen && !selectedSurah && activeTab === 'mushaf-direct'}
                />
              </div>
              <div style={{ display: !isClassicReader && activeTab === 'mushaf-diff-table' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
                <MushafDiffTable onOpenSurah={(surahNum) => {
                  setSelectedReaderSurah(surahNum);
                  handleQuickNavigate('mushaf-direct');
                }} />
              </div>
            </div>
          )}

          {/* 11. مختبر المعايير الإحصائية (مركز التحكم المركزي) */}
          {visitedFamilies.has('standards') && (
            <div style={{ display: !isClassicReader && activeTab === 'statistical-standards' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <StatisticalStandardsLab />
            </div>
          )}

          {/* 12. مختبر المتشابهات القرآنية */}
          {visitedFamilies.has('mutashabihat') && (
            <div style={{ display: !isClassicReader && activeTab === 'mutashabihat-lab' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <MutashabihatLab onOpenInReader={handleOpenInReader} />
            </div>
          )}

          {/* 13. مختبر الترددات القرآنية */}
          {visitedFamilies.has('word-frequencies') && (
            <div style={{ display: !isClassicReader && activeTab === 'word-frequencies' ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
              <WordFrequenciesLab onOpenInReader={handleOpenInReader} />
            </div>
          )}
        </div>

      </main>

      {/* Scholarly Research Footer */}
      <footer className={`shrink-0 ${isHomeViewportLocked ? 'min-h-8 py-1' : 'min-h-10 py-1.5'} px-4 sm:px-6 text-[11px] flex flex-wrap items-center justify-between gap-2 border-t font-sans-arabic transition-colors duration-150 ${
        theme === 'light' 
          ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E]' 
          : 'bg-[#121C1B] border-[#33433F] text-[#B7C1BC]'
      }`}>
        <div className="flex items-center gap-3 flex-wrap">
          <span className={`flex items-center gap-1.5 font-bold ${theme === 'light' ? 'text-[#0F1419]' : 'text-[#F4F0E7]'}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-[#1A5C5C] dark:bg-[#2B7470]"></span>
            {isClassicReader ? 'بصمة السور · قارئ المصحف الشريف' : 'بصمة السور · البحث الإحصائي والرياضي'}
          </span>
          <span className="hidden md:inline text-[#B8935F]">·</span>
          <span className="hidden md:inline text-[11px] font-mono">
            {activeMeta?.canonicalName || 'المصحف العثماني'} ({(activeMeta?.totalVerses ?? baseSurahs.reduce((sum, s) => sum + (s.totalAyahs || 0), 0)).toLocaleString()} آية)
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono">
          <span className="flex items-center gap-1 font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#B8935F]"></span>
            {activeMushaf === 'madani' ? 'المصحف المدني (ورش)' : 'المصحف الكوفي (حفص)'}
          </span>
          <span className="hidden sm:inline text-[#7B8885]">· 114 سورة</span>
        </div>
      </footer>

      {/* Appearance Settings Modal */}
      <AppearanceModal />

      {/* Interactive Tool Guides & Explanations Modal */}
      {!isClassicReader && <ToolGuideModal />}

      {/* Query & Methodology Side Drawer */}
      {!isClassicReader && <QueryDrawer />}

    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppearanceProvider>
        <OverlayProvider>
          <StatisticalStandardsProvider>
            <QuranCorpusProvider>
              <ToolGuideProvider>
                <QueryDrawerProvider>
                  <AppContent />
                </QueryDrawerProvider>
              </ToolGuideProvider>
            </QuranCorpusProvider>
          </StatisticalStandardsProvider>
        </OverlayProvider>
      </AppearanceProvider>
    </ThemeProvider>
  );
}

