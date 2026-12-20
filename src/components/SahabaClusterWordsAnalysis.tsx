// src/components/SahabaClusterWordsAnalysis.tsx
// التنوع المعجمي وبصمة الكلمات عبر العناقيد السبعة (HD-D, MTLD, Entropy, Hapax_V, L3/L5)

import React, { useState, useMemo, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from 'recharts';
import { Sparkles, ChevronRight, Info, SlidersHorizontal, Search, X } from 'lucide-react';
import { SurahData, QuranSurahCorpus, QuranAyah } from '../types';
import { SAHABA_CLUSTERS } from '../data/sahabaClusters';
import { useTheme } from '../context/ThemeContext';
import { useQuranCorpus } from '../context/QuranCorpusContext';
import { useStatisticalStandards } from '../context/StatisticalStandardsContext';
import { StatisticalStandardProfile, WordStatisticalRules } from '../types/statisticalStandards';
import {
  getWordTokenizationLabel,
  isAnalyticalSplitActive,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnitsDetailed,
} from '../utils/statisticalStandardsEngine';
import {
  LexicalFilterOptions,
  LexicalNormalizationLevel,
  DEFAULT_LEXICAL_OPTIONS,
  ARABIC_PREPOSITIONS,
  ARABIC_CONJUNCTIONS,
  ARABIC_PARTICLES,
  ARABIC_PRONOUNS_AND_RELATIVES,
  INTRINSIC_WAW_WORDS,
  INTRINSIC_FA_WORDS,
  INTRINSIC_BA_WORDS,
  INTRINSIC_LAM_WORDS,
  PROTECTED_FROM_AL,
  isProtectedIntrinsicWord,
  stripWordPrefixes,
  normalizeOrthography,
  computeHDD,
  computeMTLD,
  computeLexicalEntropyAndHapax,
  MergedVariantInfo,
  WordFrequencyItem,
} from '../utils/lexicalFilters';
import { toCanonicalLexicalLemma } from '../utils/arabic';
import { normalizeLexicalTokenWithStandard } from '../utils/lexicalMetrics';
import {
  getLexicalNormalizationLabel,
  LEXICAL_NORMALIZATION_LEVELS,
} from '../utils/lexicalNormalizationMeta';
import { parseSearchQuery } from '../search';
import { LexicalFilterControlPanel } from './LexicalFilterControlPanel';
import { LexicalNormalizationExplainer } from './LexicalNormalizationExplainer';
import { WordVersesModal } from './WordVersesModal';

interface SahabaClusterWordsAnalysisProps {
  surahs: SurahData[];
  onSelectSurah?: (surah: SurahData) => void;
  onOpenInReader?: (surahNumber: number) => void;
  onLexicalExportStateChange?: (state: {
    results: ClusterLexicalAnalysisResult[];
    options: LexicalFilterOptions;
    normLevel: LexicalNormalizationLevel;
  }) => void;
}

export interface ClusterTopWord extends WordFrequencyItem {
  clusterId: number;
  percentageInCluster: number;
  surahOccurrenceCount: number;
  surahsList: number[];
}

export interface ClusterRawTokenEntry {
  raw: string;
  clean: string;
  lemma: string;
}

export interface SurahTokenizationBundle {
  spellingWordsCount: number;
  analyticalUnitsCount: number;
  detachedPrefixesCount: number;
  tokens: ClusterRawTokenEntry[];
}

export interface ClusterLexicalAnalysisResult {
  clusterDef: (typeof SAHABA_CLUSTERS)[number];
  shortTraditional: string;
  clusterSurahs: SurahData[];
  totalSurahs: number;
  totalSpellingWords: number;
  totalAnalyticalUnits: number;
  detachedPrefixesCount: number;
  totalOriginalTokens: number;
  totalFilteredTokens: number;
  displayTotalTokens: number;
  displayUniqueWords: number;
  excludedTokensCount: number;
  uniqueOriginalWords: number;
  uniqueFilteredWords: number;
  rawTTR: number;
  filteredTTR: number;
  activeTTR: number;
  hdd42: number | null;
  hddEligibleSurahsCount: number;
  mtldConcat: number | null;
  mtldSurahWeighted: number | null;
  mtldEligibleSurahsCount: number;
  entropyBits: number;
  hapaxCount: number;
  hapaxOverTypesPct: number;
  hapaxOverTokensPct: number;
  topWords: ClusterTopWord[];
  allEntries: ClusterTopWord[];
  totalAvailableUniqueWords: number;
}

const CLUSTER_FUNCTION_WORD_COLLISION_GUARD = new Set(['كأن']);

function buildClusterNormalizedStopwordSet(
  baseSet: ReadonlySet<string>,
  options: Pick<LexicalFilterOptions, 'normalizeAlef' | 'normalizeTaaMarbuta' | 'normalizeYaa'>
): Set<string> {
  const result = new Set<string>();
  for (const sw of baseSet) {
    if (CLUSTER_FUNCTION_WORD_COLLISION_GUARD.has(sw) && options.normalizeAlef) {
      result.add(sw);
      continue;
    }
    result.add(normalizeOrthography(sw, options));
  }
  return result;
}

export function resolveEffectiveLexicalOptions(
  lexicalOptions: LexicalFilterOptions,
  activeProfile: StatisticalStandardProfile
): LexicalFilterOptions {
  return {
    ...lexicalOptions,
    normalizeTaaMarbuta:
      lexicalOptions.normalizeTaaMarbuta || activeProfile.wordRules.normalizeTaaMarbutaToHaaInLexical,
  };
}

export function stripWordPrefixesRespectingWordRules(
  word: string,
  options: LexicalFilterOptions,
  wordRules: WordStatisticalRules
): string {
  if (!word) return '';
  const anyPrefixStripping =
    options.stripWawPrefix ||
    options.stripFaPrefix ||
    options.stripBaPrefix ||
    options.stripLamPrefix ||
    options.stripAlPrefix;

  if (!anyPrefixStripping) {
    return word;
  }

  if (wordRules.stripDiacriticsInLexical && wordRules.normalizeAlifsInLexical) {
    return stripWordPrefixes(word, options);
  }

  let current = word;
  const trimLeadingMarks = (str: string): string =>
    wordRules.stripDiacriticsInLexical ? str : str.replace(/^[\u064B-\u065F\u0670]+/, '');
  const countBaseLetters = (str: string): number =>
    wordRules.stripDiacriticsInLexical
      ? str.length
      : str.replace(/[\u064B-\u065F\u0670]/g, '').length;

  const anyCliticStripping =
    options.stripWawPrefix ||
    options.stripFaPrefix ||
    options.stripBaPrefix ||
    options.stripLamPrefix;

  if (anyCliticStripping) {
    const bareNorm = current
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[إأآٱ]/g, 'ا')
      .replace(/ى/g, 'ي');
    const allahTargets: string[] = [];
    if (options.stripWawPrefix) allahTargets.push('والله');
    if (options.stripFaPrefix) allahTargets.push('فالله');
    if (options.stripBaPrefix) allahTargets.push('بالله');
    if (options.stripLamPrefix) allahTargets.push('لله');
    if (options.stripWawPrefix && options.stripLamPrefix) allahTargets.push('ولله');
    if (options.stripFaPrefix && options.stripLamPrefix) allahTargets.push('فلله');
    if (options.stripWawPrefix && options.stripBaPrefix) allahTargets.push('وبالله');
    if (options.stripFaPrefix && options.stripBaPrefix) allahTargets.push('فبالله');

    if (allahTargets.includes(bareNorm)) {
      const alefChar = wordRules.normalizeAlifsInLexical ? 'ا' : 'ٱ';
      if (wordRules.stripDiacriticsInLexical) {
        return bareNorm === 'لله' || bareNorm === 'ولله' || bareNorm === 'فلله'
          ? 'الله'
          : current.replace(/^[وفبل]+/, '');
      }
      if (bareNorm === 'ولله' || bareNorm === 'فلله' || bareNorm === 'وبالله' || bareNorm === 'فبالله') {
        const afterTwo = current.replace(/^[وف][\u064B-\u065F\u0670]*[بل][\u064B-\u065F\u0670]*/, '');
        return bareNorm.endsWith('لله') ? alefChar + afterTwo : afterTwo;
      }
      return current.replace(/^[وفبل][\u064B-\u065F\u0670]*/, (m) =>
        bareNorm === 'لله' ? alefChar + m.slice(1) : ''
      );
    }
    if (options.stripWawPrefix && bareNorm === 'واللهم') {
      return trimLeadingMarks(current.slice(1));
    }
  }

  if (options.stripWawPrefix && current.startsWith('و') && countBaseLetters(current) >= 3) {
    if (!isProtectedIntrinsicWord(current, INTRINSIC_WAW_WORDS, { normalizeYaa: options.normalizeYaa })) {
      current = trimLeadingMarks(current.slice(1));
    }
  }

  if (options.stripFaPrefix && current.startsWith('ف') && countBaseLetters(current) >= 3) {
    if (!isProtectedIntrinsicWord(current, INTRINSIC_FA_WORDS, { normalizeYaa: options.normalizeYaa })) {
      current = trimLeadingMarks(current.slice(1));
    }
  }

  if (options.stripBaPrefix && current.startsWith('ب') && countBaseLetters(current) >= 3) {
    if (!isProtectedIntrinsicWord(current, INTRINSIC_BA_WORDS, { normalizeYaa: options.normalizeYaa })) {
      current = trimLeadingMarks(current.slice(1));
    }
  }

  if (options.stripLamPrefix && countBaseLetters(current) >= 3) {
    const bare = current.replace(/[\u064B-\u065F\u0670]/g, '');
    if (bare === 'لله') {
      current = wordRules.stripDiacriticsInLexical ? 'الله' : 'ا' + current.slice(1);
    } else if (/^ل[\u064B-\u065F\u0670]*ل/.test(current) && countBaseLetters(current) >= 4) {
      const afterFirstLam = trimLeadingMarks(current.slice(1));
      const alefPrefix = wordRules.normalizeAlifsInLexical ? 'ا' : 'ٱ';
      current = alefPrefix + afterFirstLam;
    } else if (current.startsWith('ل')) {
      if (!isProtectedIntrinsicWord(current, INTRINSIC_LAM_WORDS, { normalizeYaa: options.normalizeYaa })) {
        current = trimLeadingMarks(current.slice(1));
      }
    }
  }

  if (options.stripAlPrefix && countBaseLetters(current) >= 4) {
    const alMatch = current.match(/^[\u0627\u0671][\u064B-\u065F\u0670]*ل[\u064B-\u065F\u0670]*/);
    if (alMatch && !isProtectedIntrinsicWord(current, PROTECTED_FROM_AL, { normalizeYaa: options.normalizeYaa })) {
      current = current.slice(alMatch[0].length);
    }
  }

  return current;
}

function hasInputVocalizationMarks(text: string): boolean {
  return /[\u064B-\u065F\u0670\u06EA\u06EC]/.test(
    text.replace(/[\uFEFF\u200B-\u200D\u06D6-\u06E9\u06EB\u06ED\u0640]/g, '')
  );
}

export function normalizeQueryOrTokenWithRules(
  rawText: string,
  activeProfile: StatisticalStandardProfile,
  effectiveOptions: LexicalFilterOptions,
  normLevel: LexicalNormalizationLevel,
  mode: 'corpus' | 'query' = 'query'
): { baseWord: string; processed: string; cleanSurface: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { baseWord: '', processed: '', cleanSurface: '' };
  }

  const wordRules = activeProfile.wordRules;
  const effectiveLevel: LexicalNormalizationLevel =
    wordRules.lemmatizationEnabled !== false ? normLevel : 'L3';

  let cleanSurface = '';
  let baseWord = '';

  if (mode === 'query' && effectiveLevel === 'L5' && wordRules.stripDiacriticsInLexical) {
    const vocalized = hasInputVocalizationMarks(trimmed);
    const l3Surface = normalizeLexicalTokenWithStandard(trimmed, activeProfile, { unifyLemmas: false }).clean;
    cleanSurface = l3Surface;

    if (!vocalized && (trimmed === 'وهم' || trimmed === 'فهم')) {
      baseWord = trimmed;
      if (wordRules.normalizeTaaMarbutaToHaaInLexical) {
        baseWord = baseWord.replace(/ة/g, 'ه');
      }
      if (!wordRules.preserveStandaloneHamzaInLexical) {
        baseWord = baseWord.replace(/ء/g, '');
      }
    } else if (!vocalized) {
      let lemma = toCanonicalLexicalLemma(trimmed, {
        inputStage: 'l3',
        normalizeAlifs: wordRules.normalizeAlifsInLexical,
      });
      if (wordRules.normalizeTaaMarbutaToHaaInLexical) {
        lemma = lemma.replace(/ة/g, 'ه');
      }
      if (!wordRules.preserveStandaloneHamzaInLexical) {
        lemma = lemma.replace(/ء/g, '');
      }
      baseWord = lemma.trim() || l3Surface;
    } else {
      const normalized = normalizeLexicalTokenWithStandard(trimmed, activeProfile, { unifyLemmas: true });
      cleanSurface = normalized.clean;
      baseWord = normalized.lemma;
    }
  } else {
    const normalized = normalizeLexicalTokenWithStandard(trimmed, activeProfile, {
      unifyLemmas: effectiveLevel === 'L5',
    });
    cleanSurface = normalized.clean;
    baseWord = effectiveLevel === 'L5' ? normalized.lemma : normalized.clean;
  }

  if (!baseWord) {
    return { baseWord: '', processed: '', cleanSurface: '' };
  }

  const stripped = stripWordPrefixesRespectingWordRules(baseWord, effectiveOptions, wordRules);
  const processed = normalizeOrthography(stripped, effectiveOptions);
  return { baseWord, processed, cleanSurface };
}

export function isClusterTokenExcluded(
  processedWord: string,
  options: LexicalFilterOptions,
  activeProfile: StatisticalStandardProfile,
  normLevel: LexicalNormalizationLevel,
  surfaceCleanWord?: string,
  baseWord?: string
): boolean {
  if (!processedWord || processedWord.length < options.minWordLength) {
    return true;
  }

  const wordRules = activeProfile.wordRules;

  // Custom user exclusions run through the exact active token normalization pipeline
  if (options.customExcludedWords.length > 0) {
    for (let i = 0; i < options.customExcludedWords.length; i++) {
      const { processed: normalizedCustom } = normalizeQueryOrTokenWithRules(
        options.customExcludedWords[i],
        activeProfile,
        options,
        normLevel,
        'query'
      );
      if (normalizedCustom && normalizedCustom === processedWord) {
        return true;
      }
    }
  }

  const matchesStopwordCategory = (baseSet: ReadonlySet<string>): boolean => {
    const normalizedSet = buildClusterNormalizedStopwordSet(baseSet, options);
    if (normalizedSet.has(processedWord)) {
      return true;
    }
    // Preserve diacritics strictly when stripDiacriticsInLexical is false
    if (!wordRules.stripDiacriticsInLexical) {
      return false;
    }
    // Fold only Alef Wasla (ٱ -> ا) for closed-class stopwords (e.g., ٱلذى, تٱلله)
    // without folding distinct hamza letters (أ/إ/آ) when normalizeAlifs/normalizeAlef is disabled.
    if (!wordRules.normalizeAlifsInLexical && !options.normalizeAlef) {
      const waslaFolded = processedWord.replace(/\u0671/g, 'ا');
      if (normalizedSet.has(waslaFolded)) {
        return true;
      }
    }
    return false;
  };

  if (options.excludePrepositions && matchesStopwordCategory(ARABIC_PREPOSITIONS)) {
    return true;
  }
  if (options.excludeConjunctions && matchesStopwordCategory(ARABIC_CONJUNCTIONS)) {
    return true;
  }
  if (options.excludeParticles && matchesStopwordCategory(ARABIC_PARTICLES)) {
    return true;
  }
  if (options.excludePronounsAndNouns && matchesStopwordCategory(ARABIC_PRONOUNS_AND_RELATIVES)) {
    return true;
  }

  // صيانة اتساق استبعاد «تالله» عند توحيدها إلى «الله» في L5 دون إعادة إدخالها
  const effectiveLevel: LexicalNormalizationLevel =
    wordRules.lemmatizationEnabled !== false ? normLevel : 'L3';
  if (
    effectiveLevel === 'L5' &&
    wordRules.stripDiacriticsInLexical &&
    surfaceCleanWord &&
    (baseWord === 'الله' || processedWord === 'الله') &&
    (surfaceCleanWord === 'تالله' || surfaceCleanWord === 'تٱلله')
  ) {
    const preL5Surface = normalizeOrthography(
      stripWordPrefixesRespectingWordRules(surfaceCleanWord, options, wordRules),
      options
    );
    if (isClusterTokenExcluded(preL5Surface, options, activeProfile, 'L3')) {
      return true;
    }
  }

  return false;
}

export function buildSurahsTokenizationMap(
  corpus: QuranSurahCorpus[],
  activeProfile: StatisticalStandardProfile
): Map<number, SurahTokenizationBundle> {
  const wordRules = activeProfile.wordRules;
  const isSplitActive = isAnalyticalSplitActive(activeProfile);
  const isMorphClitics = wordRules.tokenizationStrategy === 'morphological_clitics';
  const isLemmatizationAllowed = wordRules.lemmatizationEnabled !== false;

  const map = new Map<number, SurahTokenizationBundle>();
  corpus.forEach(cSurah => {
    let spellingWordsCount = 0;
    let analyticalUnitsCount = 0;
    let detachedPrefixesCount = 0;
    const tokens: ClusterRawTokenEntry[] = [];

    if (cSurah.ayahs) {
      cSurah.ayahs.forEach(ayah => {
        const text = ayah.textUthmani || ayah.textSimple || '';
        const originalWords = tokenizeOriginalQuranWords(text);
        spellingWordsCount += originalWords.length;

        if (isSplitActive) {
          const units = tokenizeStatisticalUnitsDetailed(text, activeProfile);
          analyticalUnitsCount += units.length;
          units.forEach(unit => {
            if (unit.isDetachedPrefix && isMorphClitics) {
              detachedPrefixesCount += 1;
              return;
            }
            const { clean, lemma } = normalizeLexicalTokenWithStandard(unit.text, activeProfile, {
              unifyLemmas: isLemmatizationAllowed,
            });
            if (clean.length > 0 && lemma.length > 0) {
              tokens.push({ raw: unit.text, clean, lemma });
            }
          });
        } else {
          analyticalUnitsCount += originalWords.length;
          originalWords.forEach(tok => {
            const { clean, lemma } = normalizeLexicalTokenWithStandard(tok, activeProfile, {
              unifyLemmas: isLemmatizationAllowed,
            });
            if (clean.length > 0 && lemma.length > 0) {
              tokens.push({ raw: tok, clean, lemma });
            }
          });
        }
      });
    }

    map.set(cSurah.number, {
      spellingWordsCount,
      analyticalUnitsCount,
      detachedPrefixesCount,
      tokens,
    });
  });

  return map;
}

export function computeSahabaClustersAnalysis(params: {
  surahs: SurahData[];
  surahsTokenMap: Map<number, SurahTokenizationBundle>;
  effectiveLexicalOptions: LexicalFilterOptions;
  activeProfile: StatisticalStandardProfile;
  effectiveNormLevel: LexicalNormalizationLevel;
}): ClusterLexicalAnalysisResult[] {
  const { surahs, surahsTokenMap, effectiveLexicalOptions, activeProfile, effectiveNormLevel } = params;
  const wordRules = activeProfile.wordRules;

  return SAHABA_CLUSTERS.map(cDef => {
    const clusterSurahs = surahs.filter(s => cDef.surahNumbers.includes(s.number));
    const shortTraditional = cDef.traditionalLabel.includes('ثَلَاثَ عَشْرَةَ')
      ? 'ثلاث عشرة + ق'
      : cDef.traditionalLabel;

    let totalSpellingWords = 0;
    let totalAnalyticalUnits = 0;
    let detachedPrefixesCount = 0;
    let totalOriginalTokens = 0;
    let totalFilteredTokens = 0;
    let excludedTokensCount = 0;

    const filteredWordMap = new Map<
      string,
      { count: number; surahsSet: Set<number>; variants: Record<string, number> }
    >();
    const activeFreqMap = new Map<string, number>();

    const originalWordSet = new Set<string>();
    const clusterActiveTokens: string[] = [];

    let mtldWeightedSum = 0;
    let mtldWeightedTokens = 0;
    let mtldEligibleSurahsCount = 0;
    let hddEligibleSurahsCount = 0;

    clusterSurahs.forEach(s => {
      const bundle = surahsTokenMap.get(s.number);
      const rawTokens = bundle?.tokens || [];
      totalSpellingWords += bundle?.spellingWordsCount || 0;
      totalAnalyticalUnits += bundle?.analyticalUnitsCount || 0;
      detachedPrefixesCount += bundle?.detachedPrefixesCount || 0;
      totalOriginalTokens += rawTokens.length;

      const surahActiveTokens: string[] = [];

      rawTokens.forEach(({ clean, lemma }) => {
        const baseWord = effectiveNormLevel === 'L5' ? lemma : clean;
        originalWordSet.add(baseWord);

        const stripped = stripWordPrefixesRespectingWordRules(baseWord, effectiveLexicalOptions, wordRules);
        const processed = normalizeOrthography(stripped, effectiveLexicalOptions);

        if (
          isClusterTokenExcluded(
            processed,
            effectiveLexicalOptions,
            activeProfile,
            effectiveNormLevel,
            clean,
            baseWord
          )
        ) {
          excludedTokensCount++;
          return;
        }

        totalFilteredTokens++;
        surahActiveTokens.push(processed);
        clusterActiveTokens.push(processed);
        activeFreqMap.set(processed, (activeFreqMap.get(processed) || 0) + 1);

        const existing = filteredWordMap.get(processed);
        if (existing) {
          existing.count += 1;
          existing.surahsSet.add(s.number);
          existing.variants[clean] = (existing.variants[clean] || 0) + 1;
        } else {
          filteredWordMap.set(processed, {
            count: 1,
            surahsSet: new Set([s.number]),
            variants: { [clean]: 1 },
          });
        }
      });

      if (surahActiveTokens.length >= 42) {
        hddEligibleSurahsCount += 1;
      }
      const surahMtld = computeMTLD(surahActiveTokens, 0.72);
      if (surahMtld.isEligible && surahMtld.mtld !== null) {
        mtldEligibleSurahsCount += 1;
        mtldWeightedSum += surahActiveTokens.length * surahMtld.mtld;
        mtldWeightedTokens += surahActiveTokens.length;
      }
    });

    const uniqueOriginalWords = originalWordSet.size;
    const rawTTR =
      totalOriginalTokens > 0
        ? Number(((uniqueOriginalWords / totalOriginalTokens) * 100).toFixed(2))
        : 0;

    const uniqueFilteredWords = filteredWordMap.size;
    const filteredTTR =
      totalFilteredTokens > 0
        ? Number(((uniqueFilteredWords / totalFilteredTokens) * 100).toFixed(2))
        : 0;

    const isFilteredMode = effectiveLexicalOptions.ttrCalculationMode === 'filtered';
    const activeTTR = isFilteredMode ? filteredTTR : rawTTR;
    const displayTotalTokens = isFilteredMode ? totalFilteredTokens : totalOriginalTokens;
    const displayUniqueWords = isFilteredMode ? uniqueFilteredWords : uniqueOriginalWords;

    const hdd42Raw = computeHDD(activeFreqMap, totalFilteredTokens, 42);
    const hdd42 = hdd42Raw !== null ? Number(hdd42Raw.toFixed(2)) : null;

    const mtldConcatRes = computeMTLD(clusterActiveTokens, 0.72);
    const mtldConcat =
      mtldConcatRes.isEligible && mtldConcatRes.mtld !== null
        ? Number(mtldConcatRes.mtld.toFixed(2))
        : null;

    const mtldSurahWeighted =
      mtldWeightedTokens > 0 ? Number((mtldWeightedSum / mtldWeightedTokens).toFixed(2)) : null;

    const entropyHapax = computeLexicalEntropyAndHapax(activeFreqMap, totalFilteredTokens);

    const allFilteredEntries: ClusterTopWord[] = Array.from(filteredWordMap.entries()).map(
      ([word, data]) => {
        const variantList: MergedVariantInfo[] = Object.entries(data.variants)
          .map(([variant, count]) => ({ variant, count }))
          .sort((a, b) => b.count - a.count);

        const pct =
          totalFilteredTokens > 0
            ? Number(((data.count / totalFilteredTokens) * 100).toFixed(2))
            : 0;

        return {
          word,
          count: data.count,
          percentage: pct,
          clusterId: cDef.id,
          percentageInCluster: pct,
          surahOccurrenceCount: data.surahsSet.size,
          surahsList: Array.from(data.surahsSet),
          mergedVariants: variantList.length > 1 ? variantList : undefined,
        };
      }
    );

    if (effectiveLexicalOptions.sortBy === 'alphabetical') {
      allFilteredEntries.sort((a, b) => a.word.localeCompare(b.word, 'ar'));
    } else {
      allFilteredEntries.sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.word.localeCompare(b.word, 'ar');
      });
    }

    const topWords = allFilteredEntries.slice(0, effectiveLexicalOptions.topWordsCount);

    return {
      clusterDef: cDef,
      shortTraditional,
      clusterSurahs,
      totalSurahs: clusterSurahs.length,
      totalSpellingWords,
      totalAnalyticalUnits,
      detachedPrefixesCount,
      totalOriginalTokens,
      totalFilteredTokens,
      displayTotalTokens,
      displayUniqueWords,
      excludedTokensCount,
      uniqueOriginalWords,
      uniqueFilteredWords,
      rawTTR,
      filteredTTR,
      activeTTR,
      hdd42,
      hddEligibleSurahsCount,
      mtldConcat,
      mtldSurahWeighted,
      mtldEligibleSurahsCount,
      entropyBits: Number(entropyHapax.entropyBits.toFixed(3)),
      hapaxCount: entropyHapax.hapaxCount,
      hapaxOverTypesPct: Number(entropyHapax.hapaxOverTypesPct.toFixed(2)),
      hapaxOverTokensPct: Number(entropyHapax.hapaxOverTokensPct.toFixed(2)),
      topWords,
      allEntries: allFilteredEntries,
      totalAvailableUniqueWords: allFilteredEntries.length,
    };
  });
}

export function searchCustomWordInClusters(params: {
  query: string;
  clustersAnalysisData: ClusterLexicalAnalysisResult[];
  activeProfile: StatisticalStandardProfile;
  effectiveLexicalOptions: LexicalFilterOptions;
  effectiveNormLevel: LexicalNormalizationLevel;
  searchMatchMode: 'exact' | 'contains';
}) {
  const {
    query,
    clustersAnalysisData,
    activeProfile,
    effectiveLexicalOptions,
    effectiveNormLevel,
    searchMatchMode,
  } = params;

  const trimmedQuery = query.trim();
  const parsed = parseSearchQuery(query);
  if (parsed.kind === 'empty' || parsed.kind === 'invalid') return null;

  const rawTermSpecs =
    parsed.parsedTerms && parsed.parsedTerms.length > 0
      ? parsed.parsedTerms
      : parsed.terms.map(term => ({
          raw: term,
          term,
          isTrailingSpaceTerminated: false,
          boundaryMode: 'none' as const,
        }));

  const normalizedSpecs = rawTermSpecs
    .map(spec => {
      const { processed } = normalizeQueryOrTokenWithRules(
        spec.term,
        activeProfile,
        effectiveLexicalOptions,
        effectiveNormLevel,
        'query'
      );
      return {
        queryKey: processed,
        endsAtWordBoundary: spec.boundaryMode === 'ends_at_word_boundary',
      };
    })
    .filter(spec => Boolean(spec.queryKey));

  if (normalizedSpecs.length === 0) return null;
  const queryKey = normalizedSpecs.map(s => s.queryKey).join(' / ');

  const perCluster = clustersAnalysisData.map(c => {
    const matched = c.allEntries.filter(entry =>
      normalizedSpecs.some(spec =>
        searchMatchMode === 'exact'
          ? entry.word === spec.queryKey
          : spec.endsAtWordBoundary
          ? entry.word.endsWith(spec.queryKey)
          : entry.word.includes(spec.queryKey)
      )
    );

    const count = matched.reduce((sum, item) => sum + item.count, 0);
    const surahSet = new Set<number>();
    const variantTotals = new Map<string, number>();

    matched.forEach(item => {
      item.surahsList.forEach(sNum => surahSet.add(sNum));
      if (item.mergedVariants && item.mergedVariants.length > 0) {
        item.mergedVariants.forEach(v => {
          variantTotals.set(v.variant, (variantTotals.get(v.variant) || 0) + v.count);
        });
      } else {
        variantTotals.set(item.word, (variantTotals.get(item.word) || 0) + item.count);
      }
    });

    const mergedVariants: MergedVariantInfo[] = Array.from(variantTotals.entries())
      .map(([variant, vCount]) => ({ variant, count: vCount }))
      .sort((a, b) => b.count - a.count);

    const denominatorTokens = c.totalFilteredTokens;
    const percentage =
      denominatorTokens > 0
        ? Number(((count / denominatorTokens) * 100).toFixed(2))
        : 0;
    const per1k =
      denominatorTokens > 0
        ? Number(((count / denominatorTokens) * 1000).toFixed(2))
        : 0;

    const clickableWordObj: ClusterTopWord = {
      word:
        matched.length === 1
          ? matched[0].word
          : effectiveNormLevel === 'L5'
            ? queryKey
            : mergedVariants[0]?.variant || queryKey,
      count,
      percentage,
      clusterId: c.clusterDef.id,
      percentageInCluster: percentage,
      surahOccurrenceCount: surahSet.size,
      surahsList: Array.from(surahSet),
      mergedVariants: mergedVariants.length > 0 ? mergedVariants : undefined,
      matchedLemmas:
        effectiveNormLevel === 'L5' && matched.length > 0
          ? matched.map(m => m.word)
          : undefined,
      matchedLemmasProvenance:
        effectiveNormLevel === 'L5' && matched.length > 0
          ? 'processed_keys'
          : undefined,
    };

    return {
      clusterId: c.clusterDef.id,
      clusterLabel: `C${c.clusterDef.id}`,
      clusterName: c.clusterDef.name,
      shortTraditional: c.shortTraditional,
      color: c.clusterDef.color,
      totalSurahs: c.totalSurahs,
      matchedSurahsCount: surahSet.size,
      count,
      percentage,
      per1k,
      mergedVariants,
      clickableWordObj,
    };
  });

  const totalOccurrences = perCluster.reduce((sum, r) => sum + r.count, 0);
  const totalMatchedSurahs = perCluster.reduce((sum, r) => sum + r.matchedSurahsCount, 0);
  const peakCountCluster = perCluster.reduce(
    (best, cur) => (cur.count > best.count ? cur : best),
    perCluster[0]
  );
  const peakDensityCluster = perCluster.reduce(
    (best, cur) => (cur.per1k > best.per1k ? cur : best),
    perCluster[0]
  );

  return {
    query: trimmedQuery,
    queryKey,
    perCluster,
    totalOccurrences,
    totalMatchedSurahs,
    peakCountCluster,
    peakDensityCluster,
  };
}

export const SahabaClusterWordsAnalysis: React.FC<SahabaClusterWordsAnalysisProps> = ({
  surahs,
  onOpenInReader,
  onLexicalExportStateChange,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const { corpus, activeMushaf } = useQuranCorpus();
  const { activeProfile, isBaselineActive } = useStatisticalStandards();
  const wordRules = activeProfile.wordRules;
  const isLemmatizationAllowed = wordRules.lemmatizationEnabled !== false;

  const [selectedClusterId, setSelectedClusterId] = useState<number>(1);
  const [viewFormat, setViewFormat] = useState<'grid' | 'drilldown' | 'comparison'>('grid');
  const [normalizationLevel, setNormalizationLevel] = useState<LexicalNormalizationLevel>('L3');
  const effectiveNormLevel: LexicalNormalizationLevel = isLemmatizationAllowed ? normalizationLevel : 'L3';
  const [isFiltersOpen, setIsFiltersOpen] = useState<boolean>(false);
  const [showGuardNote, setShowGuardNote] = useState<boolean>(false);
  const [customWordSearch, setCustomWordSearch] = useState<string>('');
  const [searchMatchMode, setSearchMatchMode] = useState<'exact' | 'contains'>('exact');
  const [searchChartMetric, setSearchChartMetric] = useState<'count' | 'per1k'>('count');

  const [lexicalOptions, setLexicalOptions] = useState<LexicalFilterOptions>(DEFAULT_LEXICAL_OPTIONS);

  const effectiveLexicalOptions = useMemo<LexicalFilterOptions>(
    () => resolveEffectiveLexicalOptions(lexicalOptions, activeProfile),
    [lexicalOptions, activeProfile]
  );

  const activeFilterCount = useMemo(() => {
    let count = effectiveNormLevel === 'L5' ? 1 : 0;
    const keys = Object.keys(DEFAULT_LEXICAL_OPTIONS) as (keyof LexicalFilterOptions)[];
    for (const k of keys) {
      if (effectiveLexicalOptions[k] !== DEFAULT_LEXICAL_OPTIONS[k]) count++;
    }
    if (wordRules.tokenizationStrategy !== 'whitespace') count++;
    if (!wordRules.stripDiacriticsInLexical) count++;
    if (!wordRules.normalizeAlifsInLexical) count++;
    if (!wordRules.preserveStandaloneHamzaInLexical) count++;
    if (!wordRules.lemmatizationEnabled) count++;
    return count;
  }, [effectiveLexicalOptions, effectiveNormLevel, wordRules]);

  const [selectedWordForModal, setSelectedWordForModal] = useState<{
    word: string;
    wordItem?: WordFrequencyItem;
    surahNumber: number;
    surahName: string;
    totalSurahAyahs: number;
    corpusSurah?: QuranSurahCorpus;
  } | null>(null);

  const surahsRawTokens = useMemo(
    () => buildSurahsTokenizationMap(corpus, activeProfile),
    [corpus, activeProfile]
  );

  const clustersAnalysisData = useMemo(
    () =>
      computeSahabaClustersAnalysis({
        surahs,
        surahsTokenMap: surahsRawTokens,
        effectiveLexicalOptions,
        activeProfile,
        effectiveNormLevel,
      }),
    [surahs, surahsRawTokens, effectiveLexicalOptions, activeProfile, effectiveNormLevel]
  );

  useEffect(() => {
    onLexicalExportStateChange?.({
      results: clustersAnalysisData,
      options: effectiveLexicalOptions,
      normLevel: effectiveNormLevel,
    });
  }, [onLexicalExportStateChange, clustersAnalysisData, effectiveLexicalOptions, effectiveNormLevel]);

  const customWordClusterResults = useMemo(
    () =>
      searchCustomWordInClusters({
        query: customWordSearch,
        clustersAnalysisData,
        activeProfile,
        effectiveLexicalOptions,
        effectiveNormLevel,
        searchMatchMode,
      }),
    [
      customWordSearch,
      clustersAnalysisData,
      activeProfile,
      effectiveLexicalOptions,
      effectiveNormLevel,
      searchMatchMode,
    ]
  );

  const activeClusterData = useMemo(() => {
    return (
      clustersAnalysisData.find(c => c.clusterDef.id === selectedClusterId) ||
      clustersAnalysisData[0]
    );
  }, [clustersAnalysisData, selectedClusterId]);

  const chartData = useMemo(() => {
    return activeClusterData.topWords.map(w => ({
      word: w.word,
      count: w.count,
      percentage: w.percentage,
      surahCount: w.surahOccurrenceCount,
      color: activeClusterData.clusterDef.color,
      mergedVariants: w.mergedVariants,
    }));
  }, [activeClusterData]);

  const comparisonData = useMemo(() => {
    return clustersAnalysisData.map(c => ({
      clusterName: c.clusterDef.name,
      traditionalLabel: c.shortTraditional,
      color: c.clusterDef.color,
      id: c.clusterDef.id,
      totalSurahs: c.totalSurahs,
      totalTokens: c.displayTotalTokens,
      uniqueWords: c.displayUniqueWords,
      hdd42: c.hdd42,
      mtldConcat: c.mtldConcat,
      mtldSurahWeighted: c.mtldSurahWeighted,
      mtldEligibleSurahsCount: c.mtldEligibleSurahsCount,
      entropyBits: c.entropyBits,
      hapaxOverTypesPct: c.hapaxOverTypesPct,
      ttr: c.activeTTR,
      topWords: c.topWords,
    }));
  }, [clustersAnalysisData]);

  const handleWordClick = (wordObj: ClusterTopWord) => {
    const cluster =
      clustersAnalysisData.find(c => c.clusterDef.id === wordObj.clusterId) || activeClusterData;

    const clusterAyahs: QuranAyah[] = [];
    let totalClusterAyahs = 0;

    cluster.clusterSurahs.forEach(s => {
      const cSurah = corpus.find(c => c.number === s.number);
      if (cSurah && cSurah.ayahs) {
        totalClusterAyahs += cSurah.ayahs.length;
        cSurah.ayahs.forEach(ayah => {
          clusterAyahs.push({
            ...ayah,
            surahNumber: s.number,
            surahName: s.name,
          });
        });
      }
    });

    const compositeCorpusSurah: QuranSurahCorpus = {
      number: cluster.clusterDef.id,
      name: `${cluster.clusterDef.name} (${cluster.shortTraditional})`,
      englishName: cluster.clusterDef.name,
      englishNameTranslation: cluster.shortTraditional,
      revelationType: 'Meccan',
      isMeccan: true,
      totalAyahs: totalClusterAyahs,
      hasIndependentBasmalah: false,
      ayahs: clusterAyahs,
    };

    setSelectedWordForModal({
      word: wordObj.word,
      wordItem: wordObj,
      surahNumber: cluster.clusterDef.id,
      surahName: `${cluster.clusterDef.name} (${cluster.shortTraditional})`,
      totalSurahAyahs: totalClusterAyahs,
      corpusSurah: compositeCorpusSurah,
    });
  };

  const tooltipStyle = {
    backgroundColor: isLight ? '#FBF9F2' : '#121C1B',
    borderColor: isLight ? '#DED8C9' : '#33433F',
    color: isLight ? '#0F1419' : '#F4F0E7',
    borderRadius: '8px',
    boxShadow: isLight ? '0 4px 12px rgba(0, 0, 0, 0.06)' : '0 4px 12px rgba(0, 0, 0, 0.45)',
    fontFamily: 'IBM Plex Mono, ui-monospace, monospace',
    fontSize: 'var(--font-small-base)',
    direction: 'rtl' as const,
  };

  const cardClass = isLight
    ? 'bg-[#FBF9F2] border-[#DED8C9]'
    : 'bg-[#172322] border-[#33433F]';
  const wellClass = isLight
    ? 'bg-[#F7F4EA] border-[#DED8C9]'
    : 'bg-[#121C1B] border-[#33433F]';

  const axisTickFill = isLight ? '#0F1419' : '#C7CEC9';
  const axisStroke = isLight ? '#53605E' : '#A8BCB9';
  const gridStroke = isLight ? '#E8E2D6' : '#23302D';

  return (
    <div className="space-y-3">
      {/* Compact Unified Toolbar */}
      <div className={`p-3 rounded-[8px] border transition-colors space-y-2 ${cardClass}`}>
        <div className="flex flex-col gap-2.5">
          <div className="flex items-start sm:items-center gap-2 min-w-0 w-full">
            <Sparkles className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0 mt-0.5 sm:mt-0" />
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                التنوع المعجمي وبصمة الكلمات ({activeMushaf === 'madani' ? 'ورش' : 'حفص'} · {getLexicalNormalizationLabel(effectiveNormLevel)})
              </h3>
              <p className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                HD-D (m=42) · MTLD (θ=0.72) · H · Hapax_V · {getWordTokenizationLabel(wordRules.tokenizationStrategy)}
                {!isBaselineActive ? ` · ${activeProfile.name}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 min-w-0 w-full">
            {/* Normalization Level Switch */}
            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border font-sans-arabic text-[11px] ${wellClass}`}>
              <button
                type="button"
                onClick={() => setNormalizationLevel('L3')}
                title={LEXICAL_NORMALIZATION_LEVELS.L3.shortDefinition}
                className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                  effectiveNormLevel === 'L3'
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                    : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                }`}
              >
                {LEXICAL_NORMALIZATION_LEVELS.L3.label}
              </button>
              <button
                type="button"
                disabled={!isLemmatizationAllowed}
                onClick={() => isLemmatizationAllowed && setNormalizationLevel('L5')}
                title={
                  isLemmatizationAllowed
                    ? LEXICAL_NORMALIZATION_LEVELS.L5.shortDefinition
                    : `${LEXICAL_NORMALIZATION_LEVELS.L5.label} معطّل في قواعد الكلمات للمعيار النشط`
                }
                className={`px-2 py-1 rounded-[4px] transition-colors whitespace-nowrap ${
                  !isLemmatizationAllowed
                    ? 'opacity-45 cursor-not-allowed text-[#7B8885]'
                    : effectiveNormLevel === 'L5'
                      ? 'bg-[#8C6B37] dark:bg-[#C5A16A] text-[#F4F0E7] dark:text-[#101817] font-bold cursor-pointer'
                      : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer'
                }`}
              >
                {LEXICAL_NORMALIZATION_LEVELS.L5.label}
              </button>
            </div>

            {/* View Switch */}
            <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[6px] border font-mono text-[11px] ${wellClass}`}>
              {(
                [
                  { id: 'grid', label: '7 لوحات' },
                  { id: 'drilldown', label: 'تحليل العنقود' },
                  { id: 'comparison', label: 'جدول مقارن' },
                ] as const
              ).map(v => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewFormat(v.id)}
                  className={`px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                    viewFormat === v.id
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            {/* Inline Filters Panel Toggle */}
            <button
              type="button"
              aria-expanded={isFiltersOpen}
              onClick={() => setIsFiltersOpen(prev => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-[11px] font-mono cursor-pointer whitespace-nowrap transition-colors ${
                isFiltersOpen
                  ? 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7] font-bold'
                  : isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#0F1419] hover:border-[#1A5C5C]/50'
                    : 'bg-[#121C1B] border-[#33433F] text-[#F4F0E7] hover:border-[#2B7470]/60'
              }`}
            >
              <SlidersHorizontal className={`w-3.5 h-3.5 ${isFiltersOpen ? 'text-[#F4F0E7]' : 'text-[#1A5C5C] dark:text-[#79A9A0]'}`} />
              <span>فلاتر وضوابط المعجم</span>
              {activeFilterCount > 0 && (
                <span className="font-mono text-[10px] font-bold tabular-nums opacity-90">
                  ({activeFilterCount})
                </span>
              )}
            </button>

            {/* On-demand Normalization Explainer Toggle */}
            <button
              type="button"
              aria-expanded={showGuardNote}
              onClick={() => setShowGuardNote(prev => !prev)}
              title="شرح الفرق بين مستويي التطبيع المعجمي بالأمثلة القرآنية"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border text-[11px] font-sans-arabic cursor-pointer whitespace-nowrap transition-colors ${
                showGuardNote
                  ? 'bg-[#1A5C5C] dark:bg-[#2B7470] border-[#1A5C5C] dark:border-[#2B7470] text-[#F4F0E7] font-bold'
                  : isLight
                    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419]'
                    : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7]'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>شرح المستويين</span>
            </button>
          </div>
        </div>

        <LexicalNormalizationExplainer
          activeLevel={effectiveNormLevel}
          controlledExpanded={showGuardNote}
          onToggleExpanded={() => setShowGuardNote(prev => !prev)}
        />
      </div>

      {/* Inline Central-Engine-Synced Lexical Filters (No Side Drawer) */}
      {isFiltersOpen && (
        <LexicalFilterControlPanel
          options={lexicalOptions}
          onChange={setLexicalOptions}
          activeSurahsCount={surahs.length}
          embedded={true}
          normalizationLevel={effectiveNormLevel}
          onChangeNormalizationLevel={setNormalizationLevel}
        />
      )}

      {/* ========================================================================= */}
      {/* MODE 1: 7-CLUSTER COMPACT GRID (4 cols on xl) */}
      {/* ========================================================================= */}
      {viewFormat === 'grid' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {clustersAnalysisData.map(c => {
            const def = c.clusterDef;
            const isSelected = selectedClusterId === def.id;

            return (
              <div
                key={def.id}
                className={`rounded-[8px] p-3 border transition-colors flex flex-col justify-between gap-2.5 ${cardClass} ${
                  isSelected
                    ? isLight
                      ? 'ring-1 ring-[#1A5C5C] border-[#1A5C5C]'
                      : 'ring-1 ring-[#C5A16A] border-[#C5A16A]'
                    : ''
                }`}
              >
                <div className="space-y-2">
                  {/* Card Header */}
                  <div
                    className={`flex items-start justify-between gap-2 border-b pb-2 ${
                      isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: def.color }}
                          aria-hidden="true"
                        />
                        <h4 className="font-bold text-xs sm:leading-[var(--text-sm--line-height)] font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          C{def.id} · {c.shortTraditional}
                        </h4>
                      </div>
                      <span className="text-[10px] font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9] block mt-0.5">
                        {c.displayTotalTokens.toLocaleString('en-US')} توكن · {c.displayUniqueWords.toLocaleString('en-US')} نوع
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClusterId(def.id);
                        setViewFormat('drilldown');
                      }}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-[4px] border transition-colors cursor-pointer inline-flex items-center gap-0.5 shrink-0 ${
                        isLight
                          ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] text-[#1A5C5C] border-[#DED8C9]'
                          : 'bg-[#121C1B] hover:bg-[#192826] text-[#79A9A0] border-[#33433F]'
                      }`}
                    >
                      <span>تفصيل</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>

                  {/* 4-Metric Lexical Ribbon */}
                  <div className={`grid grid-cols-2 gap-1.5 p-2 rounded-[6px] border text-[10px] font-mono tabular-nums ${wellClass}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#A8BCB9]">HD-D₄₂</span>
                      <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">
                        {c.hdd42 !== null ? `${c.hdd42}%` : '—'}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#A8BCB9]">MTLD</span>
                      <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                        {c.mtldConcat !== null ? c.mtldConcat : '—'}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#53605E] dark:text-[#A8BCB9]">H (بت)</span>
                      <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{c.entropyBits}</strong>
                    </div>
                    <div
                      className="flex items-center justify-between"
                      title={`Hapax_V = ${c.hapaxCount} / ${c.uniqueFilteredWords} · TTR = ${c.activeTTR}%`}
                    >
                      <span className="text-[#53605E] dark:text-[#A8BCB9]">Hapax_V</span>
                      <strong className="text-[#8C6B37] dark:text-[#C5A16A]">{c.hapaxOverTypesPct}%</strong>
                    </div>
                    <div
                      className={`col-span-2 pt-1 border-t flex items-center justify-between text-[9.5px] ${
                        isLight ? 'border-[#E8E2D6] text-[#53605E]' : 'border-[#23302D] text-[#A8BCB9]'
                      }`}
                    >
                      <span>
                        سور MTLD: {c.mtldEligibleSurahsCount}/{c.totalSurahs}
                        {c.mtldSurahWeighted !== null ? ` (${c.mtldSurahWeighted})` : ''}
                      </span>
                      <span>TTR: {c.activeTTR}%</span>
                    </div>
                  </div>

                  {/* Top Words Compact List */}
                  <div className="space-y-1">
                    {c.topWords.length === 0 ? (
                      <div className="p-3 text-center text-xs font-mono text-[#53605E] dark:text-[#A8BCB9]">
                        لا توجد كلمات مطابقة.
                      </div>
                    ) : (
                      c.topWords.map((wordObj, idx) => {
                        const maxCount = c.topWords[0]?.count || 1;
                        const barWidth = `${Math.max(8, Math.round((wordObj.count / maxCount) * 100))}%`;

                        return (
                          <button
                            key={wordObj.word}
                            type="button"
                            onClick={() => handleWordClick(wordObj)}
                            title="انقر لعرض الآيات المطابقة"
                            className={`w-full relative overflow-hidden rounded-[4px] px-2 py-1 flex items-center justify-between text-xs font-mono tabular-nums transition-colors cursor-pointer text-right border ${
                              isLight
                                ? 'bg-[#F7F4EA]/60 hover:bg-[#EFECE2] border-[#E8E2D6]'
                                : 'bg-[#121C1B]/80 hover:bg-[#192826] border-[#23302D]'
                            }`}
                          >
                            <div
                              className="absolute top-0 right-0 bottom-0 opacity-12 pointer-events-none"
                              style={{
                                width: barWidth,
                                backgroundColor: isLight ? '#1A5C5C' : '#2B7470',
                              }}
                            />
                            <div className="relative z-10 flex items-center gap-1.5 min-w-0">
                              <span className="text-[10px] w-4 text-[#53605E] dark:text-[#A8BCB9]">
                                {idx + 1}.
                              </span>
                              <span className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] truncate">
                                {wordObj.word}
                              </span>
                              {wordObj.mergedVariants && wordObj.mergedVariants.length > 1 && (
                                <span
                                  className="text-[9px] px-1 rounded-[2px] bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#79A9A0]"
                                  title={`مدمج من ${wordObj.mergedVariants.length} صيغ`}
                                >
                                  +{wordObj.mergedVariants.length - 1}
                                </span>
                              )}
                            </div>

                            <div className="relative z-10 flex items-center gap-2 text-[10.5px] shrink-0">
                              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                                {wordObj.count.toLocaleString('en-US')}
                              </strong>
                              <span className="text-[#53605E] dark:text-[#A8BCB9] w-10 text-left">
                                {wordObj.percentage}%
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div
                  className={`pt-1.5 border-t flex items-center justify-between text-[10px] font-mono tabular-nums ${
                    isLight ? 'border-[#E8E2D6] text-[#53605E]' : 'border-[#23302D] text-[#A8BCB9]'
                  }`}
                >
                  <span>
                    الأبرز:{' '}
                    <strong className="font-heading text-[#1A5C5C] dark:text-[#C5A16A]">
                      {c.topWords[0]?.word || '—'}
                    </strong>
                  </span>
                  <span>
                    تغطي {c.topWords.reduce((s, w) => s + w.percentage, 0).toFixed(1)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 2: DRILLDOWN (CUSTOM WORD SEARCH ACROSS 7 CLUSTERS + SINGLE CLUSTER) */}
      {/* ========================================================================= */}
      {viewFormat === 'drilldown' && (
        <div className={`p-3.5 rounded-[8px] border transition-colors space-y-3 ${cardClass}`}>
          {/* Custom Word Search Bar Across All 7 Clusters */}
          <div className={`p-2.5 rounded-[6px] border space-y-2 ${wellClass}`}>
            <div className="flex flex-col md:flex-row md:items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#53605E] dark:text-[#A8BCB9] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="cluster-custom-word-search"
                  type="text"
                  dir="rtl"
                  value={customWordSearch}
                  onChange={e => setCustomWordSearch(e.target.value)}
                  placeholder="ابحث عن كلمة مخصصة لرؤية تكرارها في كل عنقود (مثل: الله، الجنة، النار، موسى، الصلاة)..."
                  className={`w-full pr-8 pl-8 py-1.5 rounded-[6px] border text-xs font-sans-arabic outline-none transition-colors ${
                    isLight
                      ? 'bg-[#FBF9F2] border-[#DED8C9] text-[#0F1419] placeholder:text-[#7B8885] focus:border-[#1A5C5C]'
                      : 'bg-[#172322] border-[#33433F] text-[#F4F0E7] placeholder:text-[#8B9B96] focus:border-[#2B7470]'
                  }`}
                />
                {customWordSearch && (
                  <button
                    type="button"
                    onClick={() => setCustomWordSearch('')}
                    aria-label="مسح البحث عن الكلمة"
                    className="absolute left-2 top-1/2 -translate-y-1/2 p-0.5 text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] dark:hover:text-[#F4F0E7] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full font-sans-arabic text-[11px]">
                <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[5px] border ${isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                  <button
                    type="button"
                    onClick={() => setSearchMatchMode('exact')}
                    className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                      searchMatchMode === 'exact'
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                        : 'text-[#53605E] dark:text-[#A8BCB9]'
                    }`}
                  >
                    كلمة مطابقة
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchMatchMode('contains')}
                    className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                      searchMatchMode === 'contains'
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                        : 'text-[#53605E] dark:text-[#A8BCB9]'
                    }`}
                  >
                    يحتوي اللفظ
                  </button>
                </div>

                {customWordClusterResults && (
                  <div className={`inline-flex items-center gap-0.5 p-0.5 rounded-[5px] border ${isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#172322] border-[#33433F]'}`}>
                    <button
                      type="button"
                      onClick={() => setSearchChartMetric('count')}
                      className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                        searchChartMetric === 'count'
                          ? 'bg-[#8C6B37] dark:bg-[#C5A16A] text-[#F4F0E7] dark:text-[#101817] font-bold'
                          : 'text-[#53605E] dark:text-[#A8BCB9]'
                      }`}
                    >
                      التكرار
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchChartMetric('per1k')}
                      className={`px-2 py-1 rounded-[4px] transition-colors cursor-pointer whitespace-nowrap ${
                        searchChartMetric === 'per1k'
                          ? 'bg-[#8C6B37] dark:bg-[#C5A16A] text-[#F4F0E7] dark:text-[#101817] font-bold'
                          : 'text-[#53605E] dark:text-[#A8BCB9]'
                      }`}
                    >
                      لكل 1000 كلمة
                    </button>
                  </div>
                )}
              </div>
            </div>

            {customWordClusterResults && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] font-bold">
                    نتائج «{customWordClusterResults.query}»:
                  </span>
                  <span>
                    الإجمالي: <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{customWordClusterResults.totalOccurrences.toLocaleString('en-US')}</strong> تكراراً
                  </span>
                  <span>·</span>
                  <span>في {customWordClusterResults.totalMatchedSurahs} سورة</span>
                  {customWordClusterResults.totalOccurrences > 0 && (
                    <>
                      <span>·</span>
                      <span>
                        أعلى تكرار: <strong className="text-[#8C6B37] dark:text-[#C5A16A]">{customWordClusterResults.peakCountCluster.clusterLabel} ({customWordClusterResults.peakCountCluster.count.toLocaleString('en-US')})</strong>
                      </span>
                      <span>·</span>
                      <span>
                        أعلى كثافة: <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{customWordClusterResults.peakDensityCluster.clusterLabel} ({customWordClusterResults.peakDensityCluster.per1k}/1k)</strong>
                      </span>
                    </>
                  )}
                </div>
                {customWordClusterResults.totalOccurrences === 0 && (
                  <span className="font-sans-arabic text-[#8C6B37] dark:text-[#C5A16A]">
                    لا توجد مطابقات — تحقق من الفلاتر النشطة أو جرّب وضع «يحتوي اللفظ».
                  </span>
                )}
              </div>
            )}
          </div>

          {customWordClusterResults ? (
            /* CUSTOM SEARCH ACROSS ALL 7 CLUSTERS */
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
              <div className="xl:col-span-7 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-sans-arabic">
                  <h4 className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    توزيع «{customWordClusterResults.query}» عبر العناقيد السبعة (C1–C7)
                  </h4>
                  <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                    {searchChartMetric === 'count' ? 'عدد التكرارات' : 'التكرار لكل 1,000 كلمة'}
                  </span>
                </div>
                <div className="h-72 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={customWordClusterResults.perCluster}
                      margin={{ top: 10, right: 16, left: -10, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="clusterLabel"
                        stroke={axisStroke}
                        tick={{
                          fill: axisTickFill,
                          fontFamily: 'IBM Plex Mono',
                          fontWeight: 'bold',
                          fontSize: 12,
                        }}
                      />
                      <YAxis stroke={axisStroke} fontSize={10} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val: any, _name: any, item: any) => {
                          const p = item.payload;
                          const variantsPreview =
                            p.mergedVariants && p.mergedVariants.length > 0
                              ? ` (${p.mergedVariants
                                  .slice(0, 4)
                                  .map((v: MergedVariantInfo) => `${v.variant}: ${v.count}`)
                                  .join('، ')})`
                              : '';
                          return [
                            `${p.count.toLocaleString('en-US')} تكرار · ${p.per1k}/1k كلمة · ${p.percentage}% · ${p.matchedSurahsCount}/${p.totalSurahs} سور${variantsPreview}`,
                            `${p.clusterName}`,
                          ];
                        }}
                        labelFormatter={label => `العنقود: ${label}`}
                      />
                      <Bar dataKey={searchChartMetric} radius={[4, 4, 0, 0]}>
                        {customWordClusterResults.perCluster.map((entry, idx) => (
                          <Cell
                            key={`cell-search-${entry.clusterId}-${idx}`}
                            fill={
                              entry.clusterId === customWordClusterResults.peakCountCluster.clusterId &&
                              entry.count > 0
                                ? isLight
                                  ? '#8C6B37'
                                  : '#C5A16A'
                                : entry.color
                            }
                            className={entry.count > 0 ? 'cursor-pointer hover:opacity-85' : 'opacity-40'}
                            onClick={() => {
                              if (entry.count > 0) handleWordClick(entry.clickableWordObj);
                            }}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5 font-mono tabular-nums">
                {customWordClusterResults.perCluster.map(row => (
                  <button
                    key={row.clusterId}
                    type="button"
                    disabled={row.count === 0}
                    onClick={() => row.count > 0 && handleWordClick(row.clickableWordObj)}
                    title={row.count > 0 ? 'انقر لعرض الآيات المطابقة في هذا العنقود' : 'لا توجد مطابقات في هذا العنقود'}
                    className={`p-2 rounded-[6px] border text-right transition-colors flex items-center justify-between gap-2 ${
                      row.count > 0
                        ? isLight
                          ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9] cursor-pointer'
                          : 'bg-[#121C1B] hover:bg-[#192826] border-[#33433F] cursor-pointer'
                        : isLight
                          ? 'bg-[#FBF9F2] border-[#E8E2D6] opacity-55 cursor-default'
                          : 'bg-[#172322] border-[#23302D] opacity-55 cursor-default'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0"
                          style={{ backgroundColor: row.color }}
                          aria-hidden="true"
                        />
                        <span className="font-heading font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          {row.clusterLabel} · {row.shortTraditional}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5 truncate">
                        {row.matchedSurahsCount}/{row.totalSurahs} سور · {row.per1k}/1k كلمة
                        {row.mergedVariants.length > 1 &&
                          ` · صيغ: ${row.mergedVariants
                            .slice(0, 3)
                            .map(v => `${v.variant}(${v.count})`)
                            .join('، ')}`}
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <strong className="text-sm text-[#1A5C5C] dark:text-[#C5A16A] block leading-tight">
                        {row.count.toLocaleString('en-US')}
                      </strong>
                      <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9]">
                        {row.percentage}%
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* DEFAULT SINGLE-CLUSTER TOP WORDS DRILLDOWN */
            <>
              {/* Cluster Selector & Metrics Header */}
              <div
                className={`flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 border-b pb-3 ${
                  isLight ? 'border-[#E8E2D6]' : 'border-[#23302D]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: activeClusterData.clusterDef.color }}
                      aria-hidden="true"
                    />
                    <h4 className="text-sm font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                      {activeClusterData.clusterDef.name} ({activeClusterData.shortTraditional})
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#A8BCB9] mt-1">
                    <span>{activeClusterData.displayTotalTokens.toLocaleString('en-US')} توكن</span>
                    <span className="text-[#B8935F]">·</span>
                    <span>{activeClusterData.displayUniqueWords.toLocaleString('en-US')} نوع</span>
                    <span className="text-[#B8935F]">·</span>
                    <span className="text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                      HD-D₄₂: {activeClusterData.hdd42 !== null ? `${activeClusterData.hdd42}%` : '—'}
                    </span>
                    <span className="text-[#B8935F]">·</span>
                    <span>MTLD: {activeClusterData.mtldConcat ?? '—'}</span>
                    <span className="text-[#B8935F]">·</span>
                    <span>H: {activeClusterData.entropyBits}</span>
                    <span className="text-[#B8935F]">·</span>
                    <span className="text-[#8C6B37] dark:text-[#C5A16A]">
                      Hapax_V: {activeClusterData.hapaxOverTypesPct}%
                    </span>
                  </div>
                </div>

                <div className={`grid grid-cols-7 gap-1 p-1 rounded-[6px] border shrink-0 ${wellClass}`}>
                  {clustersAnalysisData.map(c => {
                    const isSelected = selectedClusterId === c.clusterDef.id;
                    return (
                      <button
                        key={c.clusterDef.id}
                        type="button"
                        onClick={() => setSelectedClusterId(c.clusterDef.id)}
                        className={`px-2 py-1 rounded-[4px] text-[11px] font-mono tabular-nums whitespace-nowrap transition-colors cursor-pointer text-center ${
                          isSelected
                            ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                            : 'text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                        }`}
                        title={`${c.clusterDef.name} (${c.shortTraditional})`}
                      >
                        C{c.clusterDef.id}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Horizontal 12-col Split: Bar Chart + Interactive Word Cards */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
                <div className="xl:col-span-7 h-72 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="word"
                        stroke={axisStroke}
                        tick={{
                          fill: axisTickFill,
                          fontFamily: 'Amiri',
                          fontWeight: 'bold',
                          fontSize: 13,
                        }}
                      />
                      <YAxis stroke={axisStroke} fontSize={10} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val: any, _name: any, item: any) => {
                          const p = item.payload;
                          const variantsStr = p.mergedVariants
                            ? ` (مدمج: ${p.mergedVariants.map((v: any) => v.variant).join('، ')})`
                            : '';
                          return [
                            `${Number(val).toLocaleString('en-US')} تكرار (${p.percentage}%) في ${p.surahCount} سورة${variantsStr}`,
                            `${p.word}`,
                          ];
                        }}
                        labelFormatter={label => `المفردة: ${label}`}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {chartData.map((entry, index) => (
                          <Cell
                            key={`cell-word-${index}`}
                            fill={
                              index === 0
                                ? isLight
                                  ? '#8C6B37'
                                  : '#C5A16A'
                                : isLight
                                  ? '#1A5C5C'
                                  : '#2B7470'
                            }
                            className="cursor-pointer hover:opacity-85"
                            onClick={() => {
                              const targetWordObj = activeClusterData.topWords[index];
                              if (targetWordObj) handleWordClick(targetWordObj);
                            }}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="xl:col-span-5 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 gap-1.5 font-mono tabular-nums">
                  {activeClusterData.topWords.map((w, idx) => (
                    <button
                      key={w.word}
                      type="button"
                      onClick={() => handleWordClick(w)}
                      title="انقر لعرض الآيات المطابقة"
                      className={`p-2 rounded-[6px] border text-right cursor-pointer transition-colors ${
                        isLight
                          ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] border-[#DED8C9]'
                          : 'bg-[#121C1B] hover:bg-[#192826] border-[#33433F]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] truncate">
                          {w.word}
                        </span>
                        <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9]">
                          #{idx + 1}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[11px] mt-1">
                        <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">
                          {w.count.toLocaleString('en-US')}
                        </strong>
                        <span className="text-[#53605E] dark:text-[#A8BCB9]">{w.percentage}%</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 3: COMPARISON TABLE */}
      {/* ========================================================================= */}
      {viewFormat === 'comparison' && (
        <div className={`rounded-[8px] overflow-x-auto border transition-colors ${cardClass}`}>
          <table className="w-full text-right text-xs font-mono tabular-nums min-w-[820px] border-collapse">
            <thead>
              <tr
                className={`border-b ${
                  isLight
                    ? 'bg-[#F7F4EA] text-[#0F1419] border-[#DED8C9]'
                    : 'bg-[#121C1B] text-[#C5A16A] border-[#33433F]'
                }`}
              >
                <th className="py-2.5 px-3 font-bold">العنقود</th>
                <th className="py-2.5 px-3 font-bold">المسمى</th>
                <th className="py-2.5 px-3 font-bold text-center">التوكنات</th>
                <th className="py-2.5 px-3 font-bold text-center">الأنواع</th>
                <th className="py-2.5 px-3 font-bold text-center text-[#1A5C5C] dark:text-[#79A9A0]">
                  HD-D₄₂ %
                </th>
                <th className="py-2.5 px-3 font-bold text-center">MTLD تجميعي</th>
                <th className="py-2.5 px-3 font-bold text-center">MTLD سور مؤهلة</th>
                <th className="py-2.5 px-3 font-bold text-center">H (بت)</th>
                <th className="py-2.5 px-3 font-bold text-center">Hapax_V %</th>
                <th className="py-2.5 px-3 font-bold text-center">TTR %</th>
                <th className="py-2.5 px-3 font-bold">أبرز 3 كلمات</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-[#E8E2D6]' : 'divide-[#23302D]'}`}>
              {comparisonData.map(c => (
                <tr
                  key={c.id}
                  className={`transition-colors ${
                    isLight ? 'hover:bg-[#F7F4EA]' : 'hover:bg-[#121C1B]'
                  }`}
                >
                  <td className="py-2 px-3 font-bold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClusterId(c.id);
                        setViewFormat('drilldown');
                      }}
                      className="inline-flex items-center gap-1.5 hover:underline cursor-pointer text-[#0F1419] dark:text-[#F4F0E7]"
                    >
                      <span
                        className="w-2 h-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: c.color }}
                        aria-hidden="true"
                      />
                      <span>{c.clusterName}</span>
                    </button>
                  </td>
                  <td className="py-2 px-3 font-heading text-[#53605E] dark:text-[#A8BCB9] whitespace-nowrap">
                    {c.traditionalLabel}
                  </td>
                  <td className="py-2 px-3 text-center text-[#0F1419] dark:text-[#F4F0E7]">
                    {c.totalTokens.toLocaleString('en-US')}
                  </td>
                  <td className="py-2 px-3 text-center text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                    {c.uniqueWords.toLocaleString('en-US')}
                  </td>
                  <td className="py-2 px-3 text-center text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                    {c.hdd42 !== null ? `${c.hdd42}%` : '—'}
                  </td>
                  <td className="py-2 px-3 text-center font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    {c.mtldConcat ?? '—'}
                  </td>
                  <td className="py-2 px-3 text-center text-[#53605E] dark:text-[#A8BCB9]">
                    {c.mtldSurahWeighted !== null
                      ? `${c.mtldSurahWeighted} (${c.mtldEligibleSurahsCount}/${c.totalSurahs})`
                      : `— (0/${c.totalSurahs})`}
                  </td>
                  <td className="py-2 px-3 text-center text-[#0F1419] dark:text-[#F4F0E7]">
                    {c.entropyBits}
                  </td>
                  <td className="py-2 px-3 text-center font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                    {c.hapaxOverTypesPct}%
                  </td>
                  <td className="py-2 px-3 text-center text-[#53605E] dark:text-[#A8BCB9]">
                    {c.ttr}%
                  </td>
                  <td className="py-2 px-3 font-heading">
                    <div className="flex flex-wrap gap-1">
                      {c.topWords.slice(0, 3).map(w => (
                        <button
                          key={w.word}
                          type="button"
                          onClick={() => handleWordClick(w)}
                          title="انقر لعرض الآيات"
                          className={`px-1.5 py-0.5 rounded-[4px] border text-[11px] font-heading transition-colors cursor-pointer whitespace-nowrap ${
                            isLight
                              ? 'bg-[#F7F4EA] hover:bg-[#EFECE2] text-[#0F1419] border-[#DED8C9]'
                              : 'bg-[#121C1B] hover:bg-[#192826] text-[#F4F0E7] border-[#33433F]'
                          }`}
                        >
                          {w.word} ({w.count.toLocaleString('en-US')})
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Word Verses Modal */}
      {selectedWordForModal && (
        <WordVersesModal
          isOpen={!!selectedWordForModal}
          onClose={() => setSelectedWordForModal(null)}
          word={selectedWordForModal.word}
          surahName={selectedWordForModal.surahName}
          surahNumber={selectedWordForModal.surahNumber}
          totalSurahAyahs={selectedWordForModal.totalSurahAyahs}
          wordItem={selectedWordForModal.wordItem}
          corpusSurah={selectedWordForModal.corpusSurah}
          lexicalOptions={effectiveLexicalOptions}
          normalizationLevel={effectiveNormLevel}
          activeProfile={activeProfile}
          onOpenInReader={onOpenInReader}
          designVariant="rhyme-reference"
        />
      )}
    </div>
  );
};
