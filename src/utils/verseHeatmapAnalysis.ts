import { QuranAyah } from '../types';
import {
  StatisticalStandardProfile,
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  isAnalyticalSplitActive,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnitsDetailed
} from './statisticalStandardsEngine';

export type HeatmapMetricKey = 
  | 'wordCount' 
  | 'frequencyScore' 
  | 'avgFrequencyScore' 
  | 'topKeywordsCount' 
  | 'charCount'
  | 'lexicalDensity';

export interface VerseWordItem {
  raw: string;
  clean: string;
  countInSurah: number;
  isTopKeyword: boolean;
  isHapax: boolean; // appears only once in the surah
  isDetachedPrefix?: boolean;
  isDetachedConjunctionWaw?: boolean;
}

export interface VerseHeatmapItem {
  verseNumber: number;
  juz: number;
  page: number;
  textUthmani: string;
  textSimple: string;
  snippet: string;
  words: VerseWordItem[];
  wordCount: number; // Original Quranic words (excluding standalone waqf marks)
  analyticalUnitCount: number; // Analytical units under active profile (including detached clitics, excluding waqf marks)
  detachedPrefixesCount: number;
  charCount: number;
  lexicalDensity: number; // chars per word/unit according to active strategy
  frequencyScore: number; // sum of surah frequencies of lexical words in this verse
  avgFrequencyScore: number; // frequencyScore / lexical words count
  uniqueWordsCount: number; // unique lexical vocabulary items in this verse
  topKeywordsCount: number;
  rareWordsCount: number; // lexical words appearing only once
  
  // Normalized values (calculated based on chosen active metric)
  metricValue: number;
  normalizedScore: number; // 0.0 to 1.0
  intensityTier: 'low' | 'moderate' | 'high' | 'peak';
  rankInSurah: number; // 1 = highest intensity
  percentile: number; // 0 to 100%
}

export interface HeatmapAnalysisResult {
  items: VerseHeatmapItem[];
  metricKey: HeatmapMetricKey;
  totalVerses: number;
  totalWords: number; // Original Quranic words
  totalAnalyticalUnits: number; // Analytical units under active profile
  detachedPrefixesCount: number;
  uniqueVocabularyCount: number;
  minVal: number;
  maxVal: number;
  avgVal: number;
  stdDev: number;
  peakVerseNumber: number;
  lowestVerseNumber: number;
  topVerses: VerseHeatmapItem[];
  bottomVerses: VerseHeatmapItem[];
  topKeywords: Array<{ clean: string; sampleRaw: string; count: number }>;
}

export function cleanArabicWord(word: string): string {
  if (!word) return '';
  // Strip diacritics / tashkeel and quranic symbols
  let cleaned = word.replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '');
  // Strip punctuation and special Quranic stop signs
  cleaned = cleaned.replace(/[.,،:؛!؟"'\(\)«»\-_\/\\\[\]۝۩۞]/g, '');
  // Normalize letters for lemma grouping
  cleaned = cleaned.replace(/[أإآٱ]/g, 'ا');
  cleaned = cleaned.replace(/ة/g, 'ه');
  cleaned = cleaned.replace(/ى/g, 'ي');
  return cleaned.trim();
}

export function analyzeSurahVerseHeatmap(
  ayahs: QuranAyah[],
  metricKey: HeatmapMetricKey = 'wordCount',
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE
): HeatmapAnalysisResult {
  if (!ayahs || ayahs.length === 0) {
    return {
      items: [],
      metricKey,
      totalVerses: 0,
      totalWords: 0,
      totalAnalyticalUnits: 0,
      detachedPrefixesCount: 0,
      uniqueVocabularyCount: 0,
      minVal: 0,
      maxVal: 0,
      avgVal: 0,
      stdDev: 0,
      peakVerseNumber: 1,
      lowestVerseNumber: 1,
      topVerses: [],
      bottomVerses: [],
      topKeywords: []
    };
  }

  const isSplitActive = isAnalyticalSplitActive(profile);
  const isMorphClitics = profile.wordRules.tokenizationStrategy === 'morphological_clitics';

  // 1. Build Surah-Wide Lexical Vocabulary Frequency Map
  // Under morphological_clitics, detached functional prefixes (clitics) are excluded from lexical vocabulary statistics.
  // Under waw_conjunction, detached conjunction Waw is counted as an independent lexical/statistical unit.
  const vocabFreq = new Map<string, { count: number; sampleRaw: string }>();

  ayahs.forEach(ayah => {
    const rawText = ayah.textUthmani || ayah.textSimple || '';
    const detailedUnits = tokenizeStatisticalUnitsDetailed(rawText, profile);
    detailedUnits.forEach(unit => {
      if (unit.isDetachedPrefix && isMorphClitics) return;
      const clean = cleanArabicWord(unit.text);
      if (!clean) return;
      const existing = vocabFreq.get(clean);
      if (existing) {
        existing.count++;
      } else {
        vocabFreq.set(clean, { count: 1, sampleRaw: unit.text });
      }
    });
  });

  // Top 10 Lexical Keywords in the Surah
  const sortedKeywords = Array.from(vocabFreq.entries())
    .map(([clean, data]) => ({ clean, sampleRaw: data.sampleRaw, count: data.count }))
    .sort((a, b) => b.count - a.count);

  const top10KeywordsSet = new Set(sortedKeywords.slice(0, 10).map(k => k.clean));

  // 2. Process each Ayah
  let totalSurahWords = 0;
  let totalSurahAnalyticalUnits = 0;
  let totalSurahDetachedPrefixes = 0;

  const rawItems = ayahs.map((ayah) => {
    const rawText = ayah.textUthmani || ayah.textSimple || '';
    const originalWords = tokenizeOriginalQuranWords(rawText);
    const detailedUnits = tokenizeStatisticalUnitsDetailed(rawText, profile);

    const originalWordsCount = originalWords.length;
    const analyticalUnitCount = detailedUnits.length;
    const ayahDetachedPrefixesCount = detailedUnits.filter(u => u.isDetachedPrefix).length;

    totalSurahWords += originalWordsCount;
    totalSurahAnalyticalUnits += analyticalUnitCount;
    totalSurahDetachedPrefixes += ayahDetachedPrefixesCount;

    // Calculate characters according to active statistical profile
    const charCount = analyzeTextWithStandard(rawText, profile).totalUnits;
    const densityDenominator = isSplitActive ? analyticalUnitCount : originalWordsCount;
    const lexicalDensity = densityDenominator > 0
      ? Number((charCount / densityDenominator).toFixed(2))
      : 0;

    const verseWordItems: VerseWordItem[] = [];
    let frequencyScore = 0;
    let lexicalTokensCount = 0;
    let topKeywordsCount = 0;
    let rareWordsCount = 0;
    const distinctSet = new Set<string>();

    detailedUnits.forEach(unit => {
      const clean = cleanArabicWord(unit.text);
      if (!clean) return;

      if (unit.isDetachedPrefix && isMorphClitics) {
        verseWordItems.push({
          raw: unit.text,
          clean,
          countInSurah: 0,
          isTopKeyword: false,
          isHapax: false,
          isDetachedPrefix: true,
          isDetachedConjunctionWaw: false
        });
        return;
      }

      const freq = vocabFreq.get(clean)?.count || 0;
      if (freq === 0) return;

      lexicalTokensCount++;
      frequencyScore += freq;
      distinctSet.add(clean);
      const isTopKeyword = top10KeywordsSet.has(clean);
      if (isTopKeyword) topKeywordsCount++;
      if (freq === 1) rareWordsCount++;

      verseWordItems.push({
        raw: unit.text,
        clean,
        countInSurah: freq,
        isTopKeyword,
        isHapax: freq === 1,
        isDetachedPrefix: false,
        isDetachedConjunctionWaw: unit.splitKind === 'waw_conjunction'
      });
    });

    const avgFrequencyScore = lexicalTokensCount > 0
      ? Number((frequencyScore / lexicalTokensCount).toFixed(2))
      : 0;
    const snippet = originalWords.slice(0, 8).join(' ') + (originalWords.length > 8 ? '...' : '');

    return {
      verseNumber: ayah.numberInSurah,
      juz: ayah.juz || 1,
      page: ayah.page || 1,
      textUthmani: ayah.textUthmani,
      textSimple: ayah.textSimple,
      snippet,
      words: verseWordItems,
      wordCount: originalWordsCount,
      analyticalUnitCount,
      detachedPrefixesCount: ayahDetachedPrefixesCount,
      charCount,
      lexicalDensity,
      frequencyScore,
      avgFrequencyScore,
      uniqueWordsCount: distinctSet.size,
      topKeywordsCount,
      rareWordsCount,
      metricValue: 0,
      normalizedScore: 0,
      intensityTier: 'low' as const,
      rankInSurah: 0,
      percentile: 0
    };
  });

  // 3. Extract Chosen Metric Values and Compute Statistical Distribution
  const metricValues = rawItems.map(item => {
    switch (metricKey) {
      case 'wordCount': return isSplitActive ? item.analyticalUnitCount : item.wordCount;
      case 'frequencyScore': return item.frequencyScore;
      case 'avgFrequencyScore': return item.avgFrequencyScore;
      case 'topKeywordsCount': return item.topKeywordsCount;
      case 'charCount': return item.charCount;
      case 'lexicalDensity': return item.lexicalDensity;
      default: return isSplitActive ? item.analyticalUnitCount : item.wordCount;
    }
  });

  const minVal = Math.min(...metricValues);
  const maxVal = Math.max(...metricValues);
  const sum = metricValues.reduce((acc, v) => acc + v, 0);
  const avgVal = Number((sum / Math.max(1, metricValues.length)).toFixed(2));

  // Variance & Standard Deviation
  const variance = metricValues.reduce((acc, v) => acc + Math.pow(v - avgVal, 2), 0) / Math.max(1, metricValues.length);
  const stdDev = Number(Math.sqrt(variance).toFixed(2));

  const range = maxVal - minVal;

  // 4. Rank items for ordinal ranking
  const sortedIndices = metricValues
    .map((val, idx) => ({ val, idx, verseNum: rawItems[idx].verseNumber }))
    .sort((a, b) => b.val - a.val || a.verseNum - b.verseNum);

  const rankMap = new Map<number, number>();
  sortedIndices.forEach((s, rank) => {
    rankMap.set(s.idx, rank + 1);
  });

  // 5. Finalize normalized items
  const items: VerseHeatmapItem[] = rawItems.map((item, idx) => {
    const val = metricValues[idx];
    const normalizedScore = range > 0 ? Number(((val - minVal) / range).toFixed(3)) : 0.5;
    const rankInSurah = rankMap.get(idx) || (idx + 1);
    const percentile = Number((((rawItems.length - rankInSurah + 1) / rawItems.length) * 100).toFixed(1));

    let intensityTier: 'low' | 'moderate' | 'high' | 'peak' = 'low';
    if (normalizedScore >= 0.85) {
      intensityTier = 'peak';
    } else if (normalizedScore >= 0.60) {
      intensityTier = 'high';
    } else if (normalizedScore >= 0.30) {
      intensityTier = 'moderate';
    } else {
      intensityTier = 'low';
    }

    return {
      ...item,
      metricValue: val,
      normalizedScore,
      intensityTier,
      rankInSurah,
      percentile
    };
  });

  // Hotspots and Lowest items
  const sortedByIntensity = [...items].sort((a, b) => b.metricValue - a.metricValue);
  const topVerses = sortedByIntensity.slice(0, 5);
  const bottomVerses = [...items].sort((a, b) => a.metricValue - b.metricValue).slice(0, 5);
  const peakVerseNumber = topVerses[0]?.verseNumber || 1;
  const lowestVerseNumber = bottomVerses[0]?.verseNumber || 1;

  return {
    items,
    metricKey,
    totalVerses: ayahs.length,
    totalWords: totalSurahWords,
    totalAnalyticalUnits: totalSurahAnalyticalUnits,
    detachedPrefixesCount: totalSurahDetachedPrefixes,
    uniqueVocabularyCount: vocabFreq.size,
    minVal,
    maxVal,
    avgVal,
    stdDev,
    peakVerseNumber,
    lowestVerseNumber,
    topVerses,
    bottomVerses,
    topKeywords: sortedKeywords.slice(0, 10)
  };
}
