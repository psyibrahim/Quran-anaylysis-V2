import React, { createContext, useContext, useState, useMemo, useEffect } from 'react';
import {
  QuranSurahCorpus,
  SurahData,
  LetterStatsData,
  MacroStatsData,
  MushafType,
  MushafMetadata,
  IndependentMushafDataset
} from '../types';

// ==========================================
// 1. KUFI DATASETS (مصحف حفص عن عاصم - العد الكوفي)
// ==========================================
import quranCorpusKufiRaw from '../data/quranCorpus.json';
import macroStatsPureRaw from '../data/macroStats_pure.json';

import surahsFatihahRaw from '../data/surahs_fatihah.json';
import letterStatsFatihahRaw from '../data/letterStats_fatihah.json';
import similarityMatrixFatihahRaw from '../data/similarityMatrix_fatihah.json';
import macroStatsFatihahRaw from '../data/macroStats_fatihah.json';

// ==========================================
// 2. MADANI DATASETS (مصحف ورش عن نافع - العد المدني)
// عبر Quranpedia API الرسمية (ID: 4)
// ==========================================
import quranCorpusMadaniRaw from '../data/madani/quranCorpus_madani.json';
import surahsMadaniRaw from '../data/madani/surahs_madani.json';
import letterStatsMadaniRaw from '../data/madani/letterStats_madani.json';
import similarityMatrixMadaniRaw from '../data/madani/similarityMatrix_madani.json';
import macroStatsMadaniRaw from '../data/madani/macroStats_madani.json';
import mushafMetaMadaniRaw from '../data/madani/mushafMeta_madani.json';
import { checkQuranpediaHealth } from '../services/quranpediaService';

// Helper to tag all surahs in corpus with explicit Mushaf identity
function enrichCorpusWithMushaf(rawCorpus: any[], mushafType: MushafType): QuranSurahCorpus[] {
  return (rawCorpus as QuranSurahCorpus[]).map(surah => ({
    ...surah,
    mushaf: mushafType,
  }));
}

interface QuranCorpusContextType {
  // Active Mushaf selection
  activeMushaf: MushafType;
  setActiveMushaf: (val: MushafType) => void;
  toggleActiveMushaf: () => void;
  activeMeta: MushafMetadata;
  isMushafLocked: boolean;
  setMushafLocked: (locked: boolean) => void;

  // Active dataset (100% radical separation based on activeMushaf)
  corpus: QuranSurahCorpus[];
  surahs: SurahData[];
  letterStats: LetterStatsData;
  similarityMatrix: number[][];
  macroStats: MacroStatsData;

  // Explicit independent datasets for direct dual-comparison
  kufiDataset: IndependentMushafDataset;
  madaniDataset: IndependentMushafDataset;

  // Derived per selected Mushaf (read-only): true for Kufi (Basmalah is Ayah 1 of Fatihah), false for Madani
  includeBasmalahInFatihah: boolean;
  /** @deprecated No-op: Fatihah Basmalah counting is governed exclusively by the active Mushaf dataset. */
  setIncludeBasmalahInFatihah: (val: boolean) => void;
  /** @deprecated No-op: Fatihah Basmalah counting is governed exclusively by the active Mushaf dataset. */
  toggleFatihahBasmalah: () => void;

  // Reader state
  selectedReaderSurah: number;
  setSelectedReaderSurah: (num: number) => void;
  targetReaderAyah: number | null;
  setTargetReaderAyah: (num: number | null) => void;
  targetReaderAyahNonce: number;
  jumpToReaderVerse: (surahNumber: number, verseNumber?: number) => void;
  readingMode: 'verses' | 'mushaf';
  setReadingMode: (mode: 'verses' | 'mushaf') => void;

  // Basmalah stats diff for Kufi
  statsDiff: {
    wordsDiff: number;
    lettersDiff: number;
    pureTotalWords: number;
    withFatihahTotalWords: number;
  };

  // Quranpedia API status
  quranpediaStatus: {
    online: boolean;
    latencyMs: number;
    statusText: string;
    checkedAt: string;
  };
  refreshQuranpediaStatus: () => Promise<void>;
}

export const QuranCorpusContext = createContext<QuranCorpusContextType | undefined>(undefined);

export const useSafeQuranCorpus = () => {
  return useContext(QuranCorpusContext);
};

export const QuranCorpusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // 1. Active Mushaf state ('kufi' | 'madani')
  const [isMushafLocked, setMushafLocked] = useState<boolean>(false);
  const [activeMushaf, setActiveMushafState] = useState<MushafType>('kufi');

  const setActiveMushaf = (type: MushafType) => {
    setActiveMushafState(type);
  };

  // ربط خط نص القرآن بالرواية النشطة: حفص → KFGQPC Uthmanic Hafs، ورش → KFGQPC Warsh
  useEffect(() => {
    document.documentElement.setAttribute(
      'data-riwaya',
      activeMushaf === 'madani' ? 'warsh' : 'hafs'
    );
  }, [activeMushaf]);

  const toggleActiveMushaf = () => {
    setActiveMushaf(activeMushaf === 'kufi' ? 'madani' : 'kufi');
  };

  // 2. Fatihah Basmalah follows the selected Mushaf's canonical dataset (no global manual boolean override)
  const includeBasmalahInFatihah = activeMushaf === 'kufi';

  const setIncludeBasmalahInFatihah = (_val: boolean) => {
    // Intentionally no-op: Kufi and Madani datasets each govern Fatihah Basmalah independently.
  };

  const toggleFatihahBasmalah = () => {
    // Intentionally no-op: Kufi and Madani datasets each govern Fatihah Basmalah independently.
  };

  // 3. Reader state
  const [selectedReaderSurah, setSelectedReaderSurah] = useState<number>(1);
  const [targetReaderAyah, setTargetReaderAyah] = useState<number | null>(null);
  const [targetReaderAyahNonce, setTargetReaderAyahNonce] = useState<number>(0);
  const [readingMode, setReadingMode] = useState<'verses' | 'mushaf'>('verses');

  const jumpToReaderVerse = (surahNumber: number, verseNumber?: number) => {
    setSelectedReaderSurah(surahNumber);
    if (verseNumber !== undefined) {
      setTargetReaderAyah(verseNumber);
      setTargetReaderAyahNonce(prev => prev + 1);
    }
  };

  // 4. Quranpedia API Connectivity Status
  const [quranpediaStatus, setQuranpediaStatus] = useState<{
    online: boolean;
    latencyMs: number;
    statusText: string;
    checkedAt: string;
  }>({
    online: true,
    latencyMs: 120,
    statusText: 'متصل ومزامن',
    checkedAt: new Date().toLocaleTimeString('ar-EG')
  });

  const refreshQuranpediaStatus = async () => {
    const res = await checkQuranpediaHealth();
    setQuranpediaStatus({
      ...res,
      checkedAt: new Date().toLocaleTimeString('ar-EG')
    });
  };

  useEffect(() => {
    refreshQuranpediaStatus();
  }, []);

  // =========================================================================
  // 5. RADICALLY INDEPENDENT KUFI DATASET
  // =========================================================================
  const kufiDataset: IndependentMushafDataset = useMemo(() => {
    const rawSurahs = surahsFatihahRaw as unknown as SurahData[];
    const surahs: SurahData[] = rawSurahs.map(s => ({ ...s, mushaf: 'kufi' as MushafType }));
    const letterStats = letterStatsFatihahRaw as unknown as LetterStatsData;
    const similarityMatrix = similarityMatrixFatihahRaw as number[][];
    const macroStats = macroStatsFatihahRaw as unknown as MacroStatsData;
    const corpus = enrichCorpusWithMushaf(quranCorpusKufiRaw, 'kufi');

    const totalVerses =
      macroStats?.totalQuranVerses ?? surahs.reduce((sum, s) => sum + (s.totalAyahs || 0), 0);
    const totalWords =
      macroStats?.totalQuranWords ?? surahs.reduce((sum, s) => sum + (s.totalWords || 0), 0);
    const totalChars =
      macroStats?.totalQuranChars ?? surahs.reduce((sum, s) => sum + (s.totalChars || 0), 0);

    const meta: MushafMetadata = {
      id: 'kufi',
      type: 'kufi',
      name: 'المصحف الكوفي',
      canonicalName: 'مصحف حفص عن عاصم (العد الكوفي)',
      riwayah: 'رواية حفص عن عاصم',
      countSystem: `العد الكوفي المعتمد (${totalVerses.toLocaleString('en-US')} آية)`,
      totalVerses,
      totalWords,
      totalChars,
      description: `المصحف برواية حفص عن عاصم بالعد الكوفي المتواتر. إجمالي آياته ${totalVerses} آية متضمنة العد الكوفي للآيات.`,
      rawi: 'حفص بن سليمان بن المغيرة الأسدي الكوفي عن عاصم بن أبي النَّجود الكوفي',
      source: 'المصحف المطبوع بمجمع الملك فهد (العد الكوفي)'
    };

    return {
      meta,
      corpus,
      surahs,
      letterStats,
      similarityMatrix,
      macroStats
    };
  }, []);

  // =========================================================================
  // 6. RADICALLY INDEPENDENT MADANI DATASET (Quranpedia API)
  // =========================================================================
  const madaniDataset: IndependentMushafDataset = useMemo(() => {
    const macroStats = macroStatsMadaniRaw as unknown as MacroStatsData;
    const rawSurahs = surahsMadaniRaw as unknown as SurahData[];
    const surahs: SurahData[] = rawSurahs.map(s => ({ ...s, mushaf: 'madani' as MushafType }));

    const totalVerses =
      macroStats?.totalQuranVerses ?? surahs.reduce((sum, s) => sum + (s.totalAyahs || 0), 0);
    const totalWords =
      macroStats?.totalQuranWords ?? surahs.reduce((sum, s) => sum + (s.totalWords || 0), 0);
    const totalChars =
      macroStats?.totalQuranChars ?? surahs.reduce((sum, s) => sum + (s.totalChars || 0), 0);

    const meta: MushafMetadata = {
      id: mushafMetaMadaniRaw.id || 4,
      type: 'madani',
      name: 'المصحف المدني',
      canonicalName: mushafMetaMadaniRaw.canonicalName || 'مصحف ورش عن نافع بالعد المدني',
      riwayah: mushafMetaMadaniRaw.riwayah || 'رواية ورش عن نافع بالعد المدني',
      countSystem:
        mushafMetaMadaniRaw.countSystem ||
        `العد المدني (المدني الأخير: ${totalVerses.toLocaleString('en-US')} آية)`,
      totalVerses,
      totalWords,
      totalChars,
      description: mushafMetaMadaniRaw.description || 'المصحف الشريف برواية ورش عن نافع المدني بالرسم العثماني المعتمد وفق العد المدني الأخير.',
      rawi: mushafMetaMadaniRaw.rawi || 'عثمان بن سعيد (ورش) عن نافع بن عبد الرحمن المدني',
      source: mushafMetaMadaniRaw.source || 'Quranpedia API (https://api.quranpedia.net/v1/mushafs/4)'
    };

    return {
      meta,
      corpus: enrichCorpusWithMushaf(quranCorpusMadaniRaw, 'madani'),
      surahs,
      letterStats: letterStatsMadaniRaw as unknown as LetterStatsData,
      similarityMatrix: similarityMatrixMadaniRaw as number[][],
      macroStats
    };
  }, []);

  // =========================================================================
  // 7. ACTIVE DATASET: Switches completely with ZERO shared calculations!
  // =========================================================================
  const activeDataset = activeMushaf === 'madani' ? madaniDataset : kufiDataset;

  const pureMacro = macroStatsPureRaw as unknown as MacroStatsData;
  const fatihahMacro = macroStatsFatihahRaw as unknown as MacroStatsData;
  const statsDiff = useMemo(() => ({
    wordsDiff: (fatihahMacro?.totalQuranWords || 0) - (pureMacro?.totalQuranWords || 0),
    lettersDiff: (fatihahMacro?.totalQuranChars || 0) - (pureMacro?.totalQuranChars || 0),
    pureTotalWords: pureMacro?.totalQuranWords || 0,
    withFatihahTotalWords: fatihahMacro?.totalQuranWords || 0
  }), []);

  return (
    <QuranCorpusContext.Provider
      value={{
        activeMushaf,
        setActiveMushaf,
        toggleActiveMushaf,
        isMushafLocked,
        setMushafLocked,
        activeMeta: activeDataset.meta,
        corpus: activeDataset.corpus,
        surahs: activeDataset.surahs,
        letterStats: activeDataset.letterStats,
        similarityMatrix: activeDataset.similarityMatrix,
        macroStats: activeDataset.macroStats,
        kufiDataset,
        madaniDataset,
        includeBasmalahInFatihah,
        setIncludeBasmalahInFatihah,
        toggleFatihahBasmalah,
        selectedReaderSurah,
        setSelectedReaderSurah,
        targetReaderAyah,
        setTargetReaderAyah,
        targetReaderAyahNonce,
        jumpToReaderVerse,
        readingMode,
        setReadingMode,
        statsDiff,
        quranpediaStatus,
        refreshQuranpediaStatus
      }}
    >
      {children}
    </QuranCorpusContext.Provider>
  );
};

export const useQuranCorpus = () => {
  const context = useContext(QuranCorpusContext);
  if (!context) {
    throw new Error('useQuranCorpus must be used within a QuranCorpusProvider');
  }
  return context;
};
