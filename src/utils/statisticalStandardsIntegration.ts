/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Central Statistical Standards Integration Layer - Surah Fingerprint Lab
 * Dynamically computes or returns canonical precomputed statistics for Surahs
 * based on the active StatisticalStandardProfile.
 * 
 * Guarantees:
 * 1. 100% zero-regression fidelity on preset_baseline_28 (returns precomputed data directly).
 * 2. Deterministic dynamic recalculation on custom/non-baseline profiles.
 * 3. Zero mutation of raw Quranic corpora or static dataset files.
 * 4. Radical decoupling of Mushaf source (Hafs vs Warsh) and Statistical Standard.
 */

import {
  QuranSurahCorpus,
  SurahData,
  LetterStatsData,
  GlobalLetterStat,
  LetterFingerprint,
  MacroStatsData,
  VerseEnding
} from '../types';
import {
  StatisticalStandardProfile,
  BASELINE_STANDARD_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  analyzeTextWithStandard,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnits,
  tokenizeStatisticalUnitsDetailed,
  isAnalyticalSplitActive,
  getTerminalCategories,
  computeStatisticalProfileHash
} from './statisticalStandardsEngine';
import { cleanQuranicWord } from './arabic';

export interface EffectiveStandardsResult {
  surahs: SurahData[];
  letterStats: LetterStatsData;
  macroStats: MacroStatsData;
  isDynamic: boolean;
  profile: StatisticalStandardProfile;
}

// In-memory memoization cache indexed by `${mushafType}_${datasetVariant}_${profileId}_${profileHash}`
const integrationCache = new Map<string, EffectiveStandardsResult>();

// In-memory memoization cache for dynamically calculated similarity matrices
const matrixCache = new Map<string, number[][]>();

/**
 * Returns true only when the given profile is byte-for-byte the canonical baseline preset.
 * A clone with the same id but different rules (different hash) must NOT take the fast path.
 */
function isCanonicalBaselineProfile(profile: StatisticalStandardProfile | undefined): boolean {
  return !!profile
    && profile.id === BASELINE_STANDARD_PROFILE.id
    && profile.hash === BASELINE_STANDARD_PROFILE.hash
    && (profile.wordRules?.tokenizationStrategy ?? 'whitespace') === 'whitespace';
}

function selectSurahAyahExtremes(
  surahAyahs: QuranSurahCorpus['ayahs'],
  baseAyahs: SurahData['ayahs'],
  profile: StatisticalStandardProfile,
  isBaseline: boolean,
  includeAnalyticalUnits: boolean
): {
  shortestAyah: SurahData['ayahs']['shortestAyah'];
  longestAyah: SurahData['ayahs']['longestAyah'];
  totalWords: number;
  totalAnalyticalUnits: number;
} {
  let minWords = Infinity;
  let minBaseChars = Infinity;
  let maxWords = -1;
  let maxBaseChars = -1;
  let shortestFound = baseAyahs.shortestAyah;
  let longestFound = baseAyahs.longestAyah;
  let totalWords = 0;
  let totalAnalyticalUnits = 0;

  for (let i = 0; i < surahAyahs.length; i++) {
    const a = surahAyahs[i];
    const raw = a.textUthmani || a.textSimple || '';
    const aChars = analyzeTextWithStandard(raw, profile).totalUnits;
    const aBaseChars = isBaseline
      ? aChars
      : analyzeTextWithStandard(raw, BASELINE_STANDARD_PROFILE).totalUnits;
    const aOriginalWords = tokenizeOriginalQuranWords(raw).length;
    const aAnalyticalUnits = includeAnalyticalUnits
      ? tokenizeStatisticalUnits(raw, profile).length
      : aOriginalWords;
    totalWords += aOriginalWords;
    totalAnalyticalUnits += aAnalyticalUnits;

    if (aOriginalWords < minWords || (aOriginalWords === minWords && aBaseChars < minBaseChars)) {
      minWords = aOriginalWords;
      minBaseChars = aBaseChars;
      shortestFound = {
        numberInSurah: a.numberInSurah,
        textPlain: a.textSimple,
        textUthmani: a.textUthmani,
        wordCount: aOriginalWords,
        ...(includeAnalyticalUnits ? { analyticalUnitCount: aAnalyticalUnits } : {}),
        charCount: aChars,
        ending: baseAyahs.shortestAyah?.numberInSurah === a.numberInSurah
          ? baseAyahs.shortestAyah.ending
          : undefined
      };
    }
    if (aOriginalWords > maxWords || (aOriginalWords === maxWords && aBaseChars > maxBaseChars)) {
      maxWords = aOriginalWords;
      maxBaseChars = aBaseChars;
      longestFound = {
        numberInSurah: a.numberInSurah,
        textPlain: a.textSimple,
        textUthmani: a.textUthmani,
        wordCount: aOriginalWords,
        ...(includeAnalyticalUnits ? { analyticalUnitCount: aAnalyticalUnits } : {}),
        charCount: aChars,
        ending: baseAyahs.longestAyah?.numberInSurah === a.numberInSurah
          ? baseAyahs.longestAyah.ending
          : undefined
      };
    }
  }

  return {
    shortestAyah: shortestFound,
    longestAyah: longestFound,
    totalWords,
    totalAnalyticalUnits
  };
}

function normalizeCanonicalSurahsWordCount(baseSurahs: SurahData[]): SurahData[] {
  let changed = false;
  const normalized = baseSurahs.map(surah => {
    const shortest = surah.ayahs?.shortestAyah;
    const longest = surah.ayahs?.longestAyah;
    if (!shortest || !longest) return surah;

    const shortText = shortest.textUthmani || shortest.textPlain || '';
    const longText = longest.textUthmani || longest.textPlain || '';
    const shortWords = shortText ? tokenizeOriginalQuranWords(shortText).length : shortest.wordCount;
    const longWords = longText ? tokenizeOriginalQuranWords(longText).length : longest.wordCount;

    if (shortWords === shortest.wordCount && longWords === longest.wordCount) {
      return surah;
    }

    changed = true;
    return {
      ...surah,
      ayahs: {
        ...surah.ayahs,
        shortestAyah: shortWords !== shortest.wordCount ? { ...shortest, wordCount: shortWords } : shortest,
        longestAyah: longWords !== longest.wordCount ? { ...longest, wordCount: longWords } : longest
      }
    };
  });

  return changed ? normalized : baseSurahs;
}

function reconcileCanonicalWarshAyahExtremes(
  baseSurahs: SurahData[],
  corpus: QuranSurahCorpus[]
): SurahData[] {
  const corpusMap = new Map<number, QuranSurahCorpus>();
  corpus.forEach(s => corpusMap.set(s.number, s));

  let changed = false;
  const reconciled = baseSurahs.map(surah => {
    const sCorpus = corpusMap.get(surah.number);
    const surahAyahs = sCorpus?.ayahs || [];
    if (surahAyahs.length === 0 || !surah.ayahs) {
      return normalizeCanonicalSurahsWordCount([surah])[0];
    }

    const { shortestAyah, longestAyah } = selectSurahAyahExtremes(
      surahAyahs,
      surah.ayahs,
      BASELINE_STANDARD_PROFILE,
      true,
      false
    );

    const prevShort = surah.ayahs.shortestAyah;
    const prevLong = surah.ayahs.longestAyah;
    if (
      prevShort?.numberInSurah === shortestAyah?.numberInSurah &&
      prevShort?.wordCount === shortestAyah?.wordCount &&
      prevShort?.charCount === shortestAyah?.charCount &&
      prevLong?.numberInSurah === longestAyah?.numberInSurah &&
      prevLong?.wordCount === longestAyah?.wordCount &&
      prevLong?.charCount === longestAyah?.charCount
    ) {
      return surah;
    }

    changed = true;
    return {
      ...surah,
      ayahs: {
        ...surah.ayahs,
        shortestAyah,
        longestAyah
      }
    };
  });

  return changed ? reconciled : baseSurahs;
}

/**
 * Clears the integration cache (useful for testing or profile reset)
 */
export function clearStandardsIntegrationCache(): void {
  integrationCache.clear();
  matrixCache.clear();
}

/**
 * Clears the similarity matrix cache specifically
 */
export function clearSimilarityMatrixCache(): void {
  matrixCache.clear();
}

/**
 * Detects whether the current base dataset represents:
 * - 'fatihah': Standard Hafs mode where Basmalah is counted as Ayah 1 (7 ayahs, 139 chars)
 * - 'pure': Hafs Pure mode where Basmalah in Fatihah is excluded (6 ayahs, 120 chars)
 * - 'standard': Standard canonical dataset where all ayahs are preserved without slicing
 *              (e.g., Warsh Madani dataset which naturally has 7 ayahs of 120 chars without independent Basmalah).
 */
export function detectDatasetVariant(
  baseSurahs?: SurahData[],
  explicitMushafType?: string,
  corpus?: QuranSurahCorpus[]
): 'fatihah' | 'pure' | 'standard' {
  if (!baseSurahs || baseSurahs.length === 0) return 'standard';

  // 1. Determine mushaf type if available
  const mushaf = explicitMushafType || 
    ((corpus && corpus.length > 0) ? detectMushafType(corpus, baseSurahs) : 
     ((baseSurahs[0] as any)?.mushaf || (baseSurahs[1]?.totalAyahs === 285 ? 'madani' : undefined)));

  // In the Madani (Warsh) tradition, Basmalah is not counted as an independent verse of Al-Fatiha.
  // Surah 1 has 7 ayahs naturally (Ayah 1 is "الحمد لله رب العالمين"), with 120 characters total.
  // It is never a "pure" (Basmalah-excluded) variant and must never slice off Ayah 1.
  if (mushaf === 'madani') {
    return 'standard';
  }

  const s1 = baseSurahs[0];
  if (s1 && s1.number === 1) {
    // Explicit metadata check if present
    if ((s1 as any).hasIndependentBasmalah === false) {
      return 'pure';
    }
    if ((s1 as any).hasIndependentBasmalah === true) {
      return 'fatihah';
    }

    // Check if Surah 2 is Madani (285 ayahs) vs Kufi (286 ayahs)
    if (baseSurahs[1] && baseSurahs[1].totalAyahs === 285) {
      return 'standard';
    }

    // In Hafs (Kufi):
    // - Pure mode has 6 ayahs in Surah 1 (Basmalah excluded as an ayah)
    // - Fatihah mode has 7 ayahs in Surah 1 (Basmalah counted as Ayah 1, totalChars: 139)
    if (s1.totalAyahs === 6) {
      return 'pure';
    }

    if (s1.totalAyahs === 7) {
      // If 7 ayahs and totalChars includes Basmalah (139 chars)
      if (s1.totalChars && s1.totalChars > 130) {
        return 'fatihah';
      }
      // If 7 ayahs and 120 chars, this is a 7-ayah Fatihah without independent Basmalah (like Madani).
      // It must NOT be classified as pure (which would slice Ayah 1).
      return 'standard';
    }
  }

  return 'standard';
}

/**
 * Constructs MacroStatsData from a list of SurahData objects under the active standard
 */
export function buildMacroStatsFromSurahs(
  surahs: SurahData[],
  profile: StatisticalStandardProfile,
  version: string = '1.0.0-reconciled'
): MacroStatsData {
  const meccanSurahs = surahs.filter(s => s.isMeccan);
  const medinanSurahs = surahs.filter(s => !s.isMeccan);

  const computeGroup = (group: SurahData[], label: string) => {
    const count = group.length || 1;
    const totalVerses = group.reduce((sum, s) => sum + (s.totalAyahs || 0), 0);
    const totalWords = group.reduce((sum, s) => sum + (s.totalWords || 0), 0);
    const totalAnalyticalUnits = group.reduce((sum, s) => sum + (s.totalAnalyticalUnits ?? s.totalWords ?? 0), 0);
    const totalChars = group.reduce((sum, s) => sum + (s.totalChars || 0), 0);

    const avgAyahLengthWords = Number((group.reduce((sum, s) => sum + (s.avgAyahLengthWords || 0), 0) / count).toFixed(2));
    const avgAyahLengthAnalyticalUnits = Number((group.reduce((sum, s) => sum + (s.avgAyahLengthAnalyticalUnits ?? s.avgAyahLengthWords ?? 0), 0) / count).toFixed(2));
    const avgAyahLengthChars = Number((group.reduce((sum, s) => sum + (s.avgAyahLengthChars || 0), 0) / count).toFixed(2));
    const avgVocabDiversity = Number((group.reduce((sum, s) => sum + (s.vocabularyDiversity || 0), 0) / count).toFixed(2));
    const avgAnalyticalVocabDiversity = Number((group.reduce((sum, s) => sum + (s.analyticalVocabularyDiversity ?? s.vocabularyDiversity ?? 0), 0) / count).toFixed(2));
    const avgWordLength = Number((group.reduce((sum, s) => sum + (s.avgWordLength || 0), 0) / count).toFixed(2));

    const letterPercentages: Record<string, number> = {};
    const categories = getTerminalCategories(profile);
    categories.forEach(c => {
      const avgP = group.reduce((sum, s) => sum + (s.letters?.plainPercentages?.[c.symbol] || 0), 0) / count;
      letterPercentages[c.symbol] = Number(avgP.toFixed(2));
    });

    const rhymeCount: Record<string, number> = {};
    group.forEach(s => {
      if (s.ayahs?.verseEndings) {
        s.ayahs.verseEndings.forEach(e => {
          rhymeCount[e.pattern] = (rhymeCount[e.pattern] || 0) + e.count;
        });
      }
    });

    const topRhymes: VerseEnding[] = Object.entries(rhymeCount)
      .map(([pattern, c]) => ({
        pattern,
        count: c,
        percentage: totalVerses > 0 ? Number(((c / totalVerses) * 100).toFixed(2)) : 0
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return {
      label,
      surahsCount: group.length,
      totalVerses,
      totalWords,
      totalAnalyticalUnits,
      totalChars,
      avgAyahLengthWords,
      avgAyahLengthAnalyticalUnits,
      avgAyahLengthChars,
      avgVocabDiversity,
      avgAnalyticalVocabDiversity,
      avgWordLength,
      avgVersesPerSurah: Number((totalVerses / count).toFixed(1)),
      letterPercentages,
      topRhymes
    };
  };

  const meccan = computeGroup(meccanSurahs, 'مكي');
  const medinan = computeGroup(medinanSurahs, 'مدني');

  return {
    meccan,
    medinan,
    totalSurahs: surahs.length,
    totalQuranVerses: meccan.totalVerses + medinan.totalVerses,
    totalQuranWords: meccan.totalWords + medinan.totalWords,
    totalQuranAnalyticalUnits: (meccan.totalAnalyticalUnits ?? meccan.totalWords) + (medinan.totalAnalyticalUnits ?? medinan.totalWords),
    totalQuranChars: meccan.totalChars + medinan.totalChars
  };
}

/**
 * Computes letter category statistics for a single Surah using the active profile.
 */
export function computeSurahLetterStatsDynamic(
  surahCorpus: QuranSurahCorpus,
  profile: StatisticalStandardProfile,
  isPureFatihah: boolean = false
): {
  plainCounts: Record<string, number>;
  plainPercentages: Record<string, number>;
  totalUnits: number;
} {
  const terminalCategories = getTerminalCategories(profile);
  const symbolCounts: Record<string, number> = {};

  terminalCategories.forEach(c => {
    symbolCounts[c.symbol] = 0;
  });

  let totalUnits = 0;
  const rawAyahs = surahCorpus.ayahs || [];
  const firstText = rawAyahs[0]?.textSimple || rawAyahs[0]?.textUthmani || '';
  const isBasmalahFirstAyah = firstText.replace(/[\u064B-\u065F\u0670\uFEFF\s]/g, '').startsWith('بسم');
  const ayahs = (isPureFatihah && surahCorpus.number === 1 && isBasmalahFirstAyah) ? rawAyahs.slice(1) : rawAyahs;

  for (let i = 0; i < ayahs.length; i++) {
    const rawText = ayahs[i].textUthmani || ayahs[i].textSimple || '';
    if (!rawText) continue;

    const analysis = analyzeTextWithStandard(rawText, profile);
    totalUnits += analysis.totalUnits;

    // Aggregate by terminal category symbol
    for (let j = 0; j < terminalCategories.length; j++) {
      const cat = terminalCategories[j];
      const count = analysis.categoryCounts[cat.id] || 0;
      symbolCounts[cat.symbol] = (symbolCounts[cat.symbol] || 0) + count;
    }
  }

  const plainPercentages: Record<string, number> = {};
  for (const sym of Object.keys(symbolCounts)) {
    const count = symbolCounts[sym] || 0;
    plainPercentages[sym] = totalUnits > 0
      ? Number(((count / totalUnits) * 100).toFixed(2))
      : 0;
  }

  return {
    plainCounts: symbolCounts,
    plainPercentages,
    totalUnits
  };
}

export function detectMushafType(corpus: QuranSurahCorpus[], baseSurahs?: SurahData[]): 'kufi' | 'madani' {
  if (corpus?.[0]?.mushaf === 'madani' || corpus?.[0]?.mushaf === 'kufi') {
    return corpus[0].mushaf;
  }
  if ((baseSurahs?.[0] as any)?.mushaf === 'madani' || (baseSurahs?.[0] as any)?.mushaf === 'kufi') {
    return (baseSurahs![0] as any).mushaf;
  }
  const firstAyah = corpus?.[0]?.ayahs?.[0]?.textSimple || '';
  if (firstAyah.includes('الحمد') && !firstAyah.includes('بسم')) {
    return 'madani';
  }
  if (corpus?.[1]?.ayahs?.length === 285 || (baseSurahs?.[1] && baseSurahs[1].totalAyahs === 285)) {
    return 'madani';
  }
  return 'kufi';
}

/**
 * Resolves the effective Surahs dataset and LetterStatsData according to the active profile.
 * When the baseline profile is active, it directly returns the precomputed canonical datasets
 * with zero performance overhead.
 */
export function getEffectiveSurahsAndStats(
  corpus: QuranSurahCorpus[],
  baseSurahs: SurahData[],
  baseLetterStats: LetterStatsData,
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE,
  explicitMushafType?: string,
  baseMacroStats?: MacroStatsData
): EffectiveStandardsResult {
  const isBaseline = isCanonicalBaselineProfile(profile);
  const hasCorpus = Array.isArray(corpus) && corpus.length > 0;
  const hasBaseSurahs = Array.isArray(baseSurahs) && baseSurahs.length > 0;
  const hasValidBaseLetterStats = !!(
    baseLetterStats?.globalStats && Object.keys(baseLetterStats.globalStats).length > 0
  );

  // Guard against incomplete inputs before reading or writing cache
  if (!hasCorpus || !hasBaseSurahs) {
    const safeSurahs = hasBaseSurahs ? normalizeCanonicalSurahsWordCount(baseSurahs) : [];
    const safeLetterStats: LetterStatsData = hasValidBaseLetterStats
      ? baseLetterStats
      : { letters: [], letterNames: {}, globalStats: {} };
    const safeMacro = baseMacroStats || buildMacroStatsFromSurahs(safeSurahs, profile);
    return {
      surahs: safeSurahs,
      letterStats: safeLetterStats,
      macroStats: safeMacro,
      isDynamic: false,
      profile
    };
  }

  // Memoization cache key based on mushaf, datasetVariant (fatihah vs pure), profile id, hash, and tokenization strategy
  const mushafType = explicitMushafType || detectMushafType(corpus, baseSurahs);
  const datasetVariant = detectDatasetVariant(baseSurahs, mushafType, corpus);
  const effectiveHash = profile.hash || computeStatisticalProfileHash(profile);
  const tokStrategy = profile.wordRules?.tokenizationStrategy || 'whitespace';
  const cacheKey = `${mushafType}_${datasetVariant}_${profile.id}_${effectiveHash}_${tokStrategy}`;
  const canCache = !isBaseline || hasValidBaseLetterStats;

  if (canCache) {
    const cached = integrationCache.get(cacheKey);
    if (cached) {
      return cached;
    }
  }

  // C-01: The fast path is only valid when the active profile is byte-for-byte the
  // canonical baseline (same id AND same hash). A cloned profile with the same id but
  // different letter-assignment rules must always be recomputed dynamically.
  // Zero-regression shortcut: when the canonical Baseline profile is active, check that
  // the stored dataset was generated with the SAME convention the engine applies.
  // Canonical alif totals per mushaf/variant (all reconciled from the engines):
  //   Kufi (Hafs) Fatihah = 55,714 | Kufi Pure = 55,711 | Madani (Warsh) = 55,177
  if (isBaseline && hasValidBaseLetterStats) {
    const alifOccurrences = baseLetterStats?.globalStats?.['ا']?.totalOccurrences;
    const canonicalAlifTotals: Record<string, number[]> = {
      kufi: [55714, 55711],
      madani: [55177]
    };
    const expectedAlif = canonicalAlifTotals[mushafType]
      || [...canonicalAlifTotals.kufi, ...canonicalAlifTotals.madani];
    const isReconciledBaseline = alifOccurrences !== undefined
      && expectedAlif.includes(alifOccurrences);

    if (isReconciledBaseline) {
      const normalizedSurahs = mushafType === 'madani'
        ? reconcileCanonicalWarshAyahExtremes(baseSurahs, corpus)
        : normalizeCanonicalSurahsWordCount(baseSurahs);
      const effectiveMacro = baseMacroStats || buildMacroStatsFromSurahs(normalizedSurahs, profile);
      const result: EffectiveStandardsResult = {
        surahs: normalizedSurahs,
        letterStats: baseLetterStats,
        macroStats: effectiveMacro,
        isDynamic: false,
        profile
      };
      integrationCache.set(cacheKey, result);
      return result;
    }
  }

  // 3. Compute dynamic surahs and global letter statistics
  const isPure = datasetVariant === 'pure';
  const categories = getTerminalCategories(profile);
  const letterSymbols = categories.map(c => c.symbol);
  const letterNames: Record<string, string> = {};
  categories.forEach(c => {
    letterNames[c.symbol] = c.label;
  });

  const globalOccurrences: Record<string, number> = {};
  const surahsWithZeroMap: Record<string, Array<{ number: number; name: string }>> = {};

  letterSymbols.forEach(sym => {
    globalOccurrences[sym] = 0;
    surahsWithZeroMap[sym] = [];
  });

  let grandTotalUnits = 0;

  // Build corpus map for rapid O(1) lookup
  const corpusMap = new Map<number, QuranSurahCorpus>();
  corpus.forEach(s => corpusMap.set(s.number, s));

  // Compute stats for each surah
  const dynamicSurahs: SurahData[] = baseSurahs.map(baseSurah => {
    const sCorpus = corpusMap.get(baseSurah.number);
    if (!sCorpus) return baseSurah;

    const isPureFatihah = isPure && baseSurah.number === 1;
    const { plainCounts, plainPercentages, totalUnits } = computeSurahLetterStatsDynamic(
      sCorpus,
      profile,
      isPureFatihah
    );
    grandTotalUnits += totalUnits;

    // Track zero occurrences and global counts
    const absentLetters: string[] = [];
    letterSymbols.forEach(sym => {
      const count = plainCounts[sym] || 0;
      globalOccurrences[sym] = (globalOccurrences[sym] || 0) + count;
      if (count === 0) {
        absentLetters.push(sym);
        surahsWithZeroMap[sym].push({
          number: baseSurah.number,
          name: baseSurah.name
        });
      }
    });

    const updatedFingerprint: LetterFingerprint = {
      ...baseSurah.letters,
      plainCounts,
      plainPercentages,
      absentLetters,
      absentCount: absentLetters.length,
      totalLettersPlain: totalUnits
    };

    // Recompute shortest and longest ayah and analytical units under the active standard
    let updatedAyahsRecord = baseSurah.ayahs;
    let surahOriginalWordsTotal = 0;
    let surahAnalyticalUnitsTotal = 0;
    const rawAyahs = sCorpus.ayahs || [];
    const firstText = rawAyahs[0]?.textSimple || rawAyahs[0]?.textUthmani || '';
    const isBasmalahFirstAyah = firstText.replace(/[\u064B-\u065F\u0670\uFEFF\s]/g, '').startsWith('بسم');
    const surahAyahs = (isPureFatihah && isBasmalahFirstAyah) ? rawAyahs.slice(1) : rawAyahs;

    if (surahAyahs.length > 0 && baseSurah.ayahs) {
      const extremes = selectSurahAyahExtremes(
        surahAyahs,
        baseSurah.ayahs,
        profile,
        isBaseline,
        true
      );
      surahOriginalWordsTotal = extremes.totalWords;
      surahAnalyticalUnitsTotal = extremes.totalAnalyticalUnits;
      updatedAyahsRecord = {
        ...baseSurah.ayahs,
        shortestAyah: extremes.shortestAyah,
        longestAyah: extremes.longestAyah
      };
    } else {
      surahOriginalWordsTotal = baseSurah.totalWords;
      surahAnalyticalUnitsTotal = baseSurah.totalWords;
    }

    const totalWords = surahOriginalWordsTotal || baseSurah.totalWords;
    const totalAnalyticalUnits = surahAnalyticalUnitsTotal || totalWords;

    let uniqueAnalyticalUnitsCount = baseSurah.uniqueWordsCount;
    let analyticalVocabularyDiversity = baseSurah.vocabularyDiversity;
    if (isAnalyticalSplitActive(profile) && surahAyahs.length > 0) {
      const uniqueUnitSet = new Set<string>();
      const excludeMorphPrefixes = profile.wordRules.tokenizationStrategy === 'morphological_clitics';
      for (let i = 0; i < surahAyahs.length; i++) {
        const raw = surahAyahs[i].textUthmani || surahAyahs[i].textSimple || '';
        const unitsDetailed = tokenizeStatisticalUnitsDetailed(raw, profile);
        for (let u = 0; u < unitsDetailed.length; u++) {
          const item = unitsDetailed[u];
          if (excludeMorphPrefixes && item.isDetachedPrefix) continue;
          const cleaned = cleanQuranicWord(item.text);
          if (cleaned) uniqueUnitSet.add(cleaned);
        }
      }
      uniqueAnalyticalUnitsCount = uniqueUnitSet.size;
      analyticalVocabularyDiversity = totalAnalyticalUnits > 0
        ? Number(((uniqueAnalyticalUnitsCount / totalAnalyticalUnits) * 100).toFixed(2))
        : baseSurah.vocabularyDiversity;
    }

    return {
      ...baseSurah,
      totalWords,
      totalAnalyticalUnits,
      uniqueAnalyticalUnitsCount,
      analyticalVocabularyDiversity,
      totalChars: totalUnits,
      avgAyahLengthWords: baseSurah.totalAyahs > 0
        ? Number((totalWords / baseSurah.totalAyahs).toFixed(2))
        : baseSurah.avgAyahLengthWords,
      avgAyahLengthAnalyticalUnits: baseSurah.totalAyahs > 0
        ? Number((totalAnalyticalUnits / baseSurah.totalAyahs).toFixed(2))
        : baseSurah.avgAyahLengthWords,
      avgAyahLengthChars: baseSurah.totalAyahs > 0
        ? Number((totalUnits / baseSurah.totalAyahs).toFixed(2))
        : baseSurah.avgAyahLengthChars,
      avgWordLength: totalWords > 0
        ? Number((totalUnits / totalWords).toFixed(2))
        : baseSurah.avgWordLength,
      avgAnalyticalUnitLength: totalAnalyticalUnits > 0
        ? Number((totalUnits / totalAnalyticalUnits).toFixed(2))
        : baseSurah.avgWordLength,
      letters: updatedFingerprint,
      ayahs: updatedAyahsRecord
    };
  });

  // Build dynamic LetterStatsData
  const globalStats: Record<string, GlobalLetterStat> = {};
  letterSymbols.forEach(sym => {
    const totalOccurrences = globalOccurrences[sym] || 0;
    const percentage = grandTotalUnits > 0
      ? Number(((totalOccurrences / grandTotalUnits) * 100).toFixed(2))
      : 0;

    let maxSurah = { number: 1, name: '', percentage: -1, count: 0 };
    let minSurah = { number: 1, name: '', percentage: 999999, count: 0 };

    for (let s = 0; s < dynamicSurahs.length; s++) {
      const surah = dynamicSurahs[s];
      const p = surah.letters.plainPercentages[sym] || 0;
      const c = surah.letters.plainCounts[sym] || 0;
      if (p > maxSurah.percentage) {
        maxSurah = { number: surah.number, name: surah.name, percentage: p, count: c };
      }
      if (p < minSurah.percentage) {
        minSurah = { number: surah.number, name: surah.name, percentage: p, count: c };
      }
    }

    globalStats[sym] = {
      letter: sym,
      name: letterNames[sym] || sym,
      maxSurah: maxSurah.percentage === -1 ? { number: 1, name: '', percentage: 0, count: 0 } : maxSurah,
      minSurah: minSurah.percentage === 999999 ? { number: 1, name: '', percentage: 0, count: 0 } : minSurah,
      totalOccurrences,
      percentage,
      surahsWithZero: surahsWithZeroMap[sym] || [],
      surahsWithZeroCount: (surahsWithZeroMap[sym] || []).length
    };
  });

  const dynamicLetterStats: LetterStatsData = {
    letters: letterSymbols,
    letterNames,
    globalStats
  };

  const dynamicMacroStats = buildMacroStatsFromSurahs(dynamicSurahs, profile);

  const result: EffectiveStandardsResult = {
    surahs: dynamicSurahs,
    letterStats: dynamicLetterStats,
    macroStats: dynamicMacroStats,
    isDynamic: true,
    profile
  };

  // Cache result for sub-millisecond retrieval on future renders only when inputs were valid/complete
  if (canCache) {
    integrationCache.set(cacheKey, result);
  }

  return result;
}

/**
 * Computes or retrieves the effective 114x114 similarity matrix for the active statistical profile.
 * - When on baseline 28-letter profile: returns baseSimilarityMatrix with 100% zero-regression fidelity.
 * - When on a non-baseline or custom profile: calculates Cosine Similarity between all pairs of Surahs
 *   across all category symbols in the active profile (e.g. 29 letters for independent Hamza).
 * - Values are numbers between 0.0 and 1.0 (with 1.0 on the diagonal and rounded to 4 decimals),
 *   exactly matching the format and precision of the canonical precomputed matrix.
 */
export function getEffectiveSimilarityMatrix(
  surahs: SurahData[],
  baseSimilarityMatrix: number[][],
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE,
  mushafType: string = 'kufi'
): number[][] {
  if (!Array.isArray(surahs) || surahs.length === 0) {
    return baseSimilarityMatrix || [];
  }

  const datasetVariant = detectDatasetVariant(surahs, mushafType);
  const effectiveHash = profile.hash || computeStatisticalProfileHash(profile);
  const tokStrategy = profile.wordRules?.tokenizationStrategy || 'whitespace';
  const cacheKey = `${mushafType}_${datasetVariant}_${profile.id}_${effectiveHash}_${tokStrategy}`;
  const isBaseline = isCanonicalBaselineProfile(profile);
  const hasBaseMatrix = Array.isArray(baseSimilarityMatrix) && baseSimilarityMatrix.length > 0;
  const canCacheMatrix = !isBaseline || hasBaseMatrix;

  if (canCacheMatrix) {
    const cached = matrixCache.get(cacheKey);
    if (cached) {
      return cached;
    }
  }

  // C-01: same rule as the letter-statistics fast path. A look-alike profile with the
  // baseline id but different assignment rules (different hash) must recompute.
  if (isBaseline && hasBaseMatrix) {
    matrixCache.set(cacheKey, baseSimilarityMatrix);
    return baseSimilarityMatrix;
  }

  const n = surahs.length;
  const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const categorySymbols = getTerminalCategories(profile).map(c => c.symbol);
  const numCats = categorySymbols.length;

  // Pre-extract percentage vectors and compute norms for rapid arithmetic
  const vectors: Float64Array[] = new Array(n);
  const norms: Float64Array = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const v = new Float64Array(numCats);
    const p = surahs[i].letters?.plainPercentages || {};
    let sumSq = 0;
    for (let c = 0; c < numCats; c++) {
      const val = p[categorySymbols[c]] || 0;
      v[c] = val;
      sumSq += val * val;
    }
    vectors[i] = v;
    norms[i] = Math.sqrt(sumSq);
  }

  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1.0;
    const v1 = vectors[i];
    const norm1 = norms[i];

    for (let j = i + 1; j < n; j++) {
      const v2 = vectors[j];
      const norm2 = norms[j];

      if (norm1 === 0 || norm2 === 0) {
        matrix[i][j] = 0;
        matrix[j][i] = 0;
        continue;
      }

      let dot = 0;
      for (let c = 0; c < numCats; c++) {
        dot += v1[c] * v2[c];
      }

      const cosine = dot / (norm1 * norm2);
      // Format to 4 decimal places matching canonical similarity matrix format (e.g. 0.9454)
      const val = Number(cosine.toFixed(4));
      matrix[i][j] = val;
      matrix[j][i] = val;
    }
  }

  if (canCacheMatrix) {
    matrixCache.set(cacheKey, matrix);
  }
  return matrix;
}

export interface RankedCategoryItem {
  rank: number;
  id: string;
  symbol: string;
  label: string;
  count: number;
  percentage: number;
  orderIndex: number;
  isZero: boolean;
}

export interface RankedCategoriesResult {
  items: RankedCategoryItem[];
  symbolsDescending: string[];
  totalUnits: number;
  profileId: string;
}

/**
 * Dynamically computes the ranked list of categories for a standard from highest frequency to lowest.
 * 
 * Rules:
 * 1. Derives terminal categories and their identity strictly from activeProfile.
 * 2. Re-computes / extracts category occurrences from the effective letterStats / surahs data.
 * 3. Reflects all transitive / chained assignments applied in the active standard.
 * 4. Displays labels and symbols defined by the active standard (not always canonical).
 * 5. Places zero-frequency categories at the very end of the ranking.
 * 6. Breaks ties deterministically using the standard's category orderIndex, then Arabic collation.
 * 7. Sum of occurrences strictly equals the active standard's total statistical units.
 */
export function computeRankedCategoriesByStandard(
  profile: StatisticalStandardProfile,
  letterStats?: LetterStatsData,
  surahs?: SurahData[]
): RankedCategoriesResult {
  const terminalCats = getTerminalCategories(profile);
  
  // Extract occurrences for each terminal category
  let totalUnits = 0;
  const countsBySymbol: Record<string, number> = {};

  terminalCats.forEach(cat => {
    // Priority 1: letterStats.globalStats
    let count: number | undefined = letterStats?.globalStats?.[cat.symbol]?.totalOccurrences;
    // Priority 2: sum over surahs if globalStats doesn't have it
    if (count === undefined && surahs && surahs.length > 0) {
      count = surahs.reduce((sum, s) => sum + (s.letters?.plainCounts?.[cat.symbol] || 0), 0);
    }
    const finalCount = count || 0;
    countsBySymbol[cat.symbol] = finalCount;
    totalUnits += finalCount;
  });

  // Build items
  const items: RankedCategoryItem[] = terminalCats.map((cat, idx) => {
    const count = countsBySymbol[cat.symbol] || 0;
    const percentage = totalUnits > 0
      ? Number(((count / totalUnits) * 100).toFixed(2))
      : 0;
    return {
      rank: 0,
      id: cat.id,
      symbol: cat.symbol,
      label: cat.label || letterStats?.letterNames?.[cat.symbol] || cat.symbol,
      count,
      percentage,
      orderIndex: cat.orderIndex ?? idx,
      isZero: count === 0
    };
  });

  // Sort descending:
  // Rule 5: Zero-frequency categories at the end
  // Rule 2: Descending by occurrence
  // Rule 6: Deterministic tie-breaker
  items.sort((a, b) => {
    if (a.count > 0 && b.count === 0) return -1;
    if (b.count > 0 && a.count === 0) return 1;
    const diff = b.count - a.count;
    if (diff !== 0) return diff;
    if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
    return a.symbol.localeCompare(b.symbol, 'ar');
  });

  // Assign 1-based ranks
  items.forEach((item, index) => {
    item.rank = index + 1;
  });

  return {
    items,
    symbolsDescending: items.map(i => i.symbol),
    totalUnits,
    profileId: profile.id
  };
}
