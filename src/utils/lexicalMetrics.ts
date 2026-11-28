import { QuranSurahCorpus } from '../types';
import {
  StatisticalStandardProfile,
  WordStatisticalRules,
} from '../types/statisticalStandards';
import { toCanonicalLexicalLemma, cleanQuranicWord, LexicalTokenStage } from './arabic';
import { normalizeOrthographicText, DEFAULT_ORTHOGRAPHIC_RULES } from '../search';
import {
  BASELINE_STANDARD_PROFILE,
  DEFAULT_WORD_RULES,
  getTerminalCategories,
  tokenizeStatisticalUnitsDetailed,
} from './statisticalStandardsEngine';
import { 
  ARABIC_PREPOSITIONS, 
  ARABIC_CONJUNCTIONS, 
  ARABIC_PARTICLES, 
  ARABIC_PRONOUNS_AND_RELATIVES 
} from './lexicalFilters';

export interface ZipfPoint {
  rank: number;
  word: string;
  count: number;
  logRank: number;
  logCount: number;
  theoreticalZipf: number;
  olsZipf?: number | null;
  tiedWords?: string[];
  tiedCount?: number;
  rankPositionStart?: number;
  rankPositionEnd?: number;
}

export interface ZipfTierPoint {
  rank: number;
  count: number;
  logRank: number;
  logCount: number;
  theoreticalZipf: number;
  olsZipf?: number | null;
  word: string;
  tiedWords: string[];
  tiedCount: number;
  rankPositionStart: number;
  rankPositionEnd: number;
}

export interface WordVariantCount {
  variant: string;
  count: number;
}

export interface SurahLexicalAnalysis {
  surahNumber: number;
  surahName: string;
  totalTokens: number; // N (total word occurrences)
  uniqueTypes: number; // V (distinct vocabulary count)
  ttr: number; // Type-Token Ratio (V / N * 100)
  guiraudIndex: number; // V / sqrt(N)
  shannonEntropy: number; // H in bits
  normalizedEntropy: number; // H / log2(V)
  hapaxCount: number; // Words appearing exactly once
  hapaxPercentage: number;
  topWords: { 
    word: string; 
    count: number; 
    percentage: number; 
    rank: number;
    variants?: WordVariantCount[];
  }[];
  zipfCurve: ZipfPoint[]; // All unique types across all valid ranks (no truncation)
  zipfTiers?: ZipfTierPoint[]; // Aggregated frequency tiers for clean, high-performance charting
  zipfSlope: number | null; // OLS linear regression slope beta (negative)
  zipfIntercept?: number | null; // OLS linear regression intercept alpha
  powerLawExponent?: number | null; // Positive power-law exponent s = -beta
  zipfR2: number | null; // Coefficient of determination (0 to 1, or null if inestimable)
  regressionPointsCount?: number; // Exact count of data points in regression
  zipfTiersCount?: number; // Count of distinct frequency levels
  zipfFitQuality?: 'inestimable' | 'strong' | 'moderate' | 'weak';
  zipfStatusMessage?: string;
  stopwordsExcludedCount?: number;
  unifyLemmas?: boolean;
  rawWordCounts?: Record<string, number>;
  rawWordVariants?: Record<string, Record<string, number>>;
}

export interface QuranGlobalLexicalStats {
  totalTokens: number;
  uniqueTypes: number;
  ttr: number;
  globalEntropy: number;
  topWords: { 
    word: string; 
    count: number; 
    percentage: number; 
    rank: number;
    variants?: WordVariantCount[];
  }[];
  surahRankings: {
    surahNumber: number;
    surahName: string;
    totalTokens: number;
    uniqueTypes: number;
    ttr: number;
    entropy: number;
    guiraudIndex: number;
  }[];
}

// Combined Stopwords / Function Words Set
const ALL_STOPWORDS_SET = new Set<string>([
  ...Array.from(ARABIC_PREPOSITIONS),
  ...Array.from(ARABIC_CONJUNCTIONS),
  ...Array.from(ARABIC_PARTICLES),
  ...Array.from(ARABIC_PRONOUNS_AND_RELATIVES)
]);

export function isArabicFunctionWord(
  word: string,
  options?: {
    inputStage?: LexicalTokenStage;
    surfaceL3?: string;
    stripDiacritics?: boolean;
    normalizeAlifs?: boolean;
    normalizeTaaMarbuta?: boolean;
    unifyLemmas?: boolean;
  }
): boolean {
  if (!word) return false;
  const clean = word.trim();
  if (!clean) return false;

  const stage: LexicalTokenStage = options?.inputStage ?? 'raw';
  const stripDiacritics = options?.stripDiacritics ?? true;
  const normalizeAlifs = options?.normalizeAlifs ?? true;
  const normalizeTaaMarbuta = options?.normalizeTaaMarbuta ?? false;
  const unifyLemmas = options?.unifyLemmas;

  const matchesStopwordSet = (candidate: string): boolean => {
    if (!candidate) return false;
    if (ALL_STOPWORDS_SET.has(candidate)) return true;

    // When diacritics are explicitly preserved, never strip vocalization harakat to force stopword matches
    if (!stripDiacritics) {
      if (normalizeAlifs) {
        const waslaFolded = candidate.replace(/\u0671/g, 'ا');
        if (ALL_STOPWORDS_SET.has(waslaFolded)) return true;
      }
      return false;
    }

    // Alef Wasla (ٱ -> ا) is recognized for closed-class function words (e.g., ٱلذى, تٱلله)
    // without collapsing distinct hamza letters (أ/إ/آ) into bare alef (protecting إنا vs أنا, كان vs كأن).
    const waslaFolded = candidate.replace(/\u0671/g, 'ا');
    if (ALL_STOPWORDS_SET.has(waslaFolded)) return true;

    const normalized = normalizeOrthographicText(waslaFolded, {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyAlef: false,
      unifyTaaMarbutaAndHaa: normalizeTaaMarbuta,
      unifyAlifMaqsuraAndYaa: true,
      unifyHamzaSeats: false,
    }).text;
    return ALL_STOPWORDS_SET.has(normalized);
  };

  if (stage === 'l5') {
    // لا يُعاد تطبيع مفتاح L5 محسوب مسبقاً أبداً (حماية وَهَمَّ -> وهم وهَمَّ -> هَمَّ)
    if (clean === 'هَمَّ') return false;
    // صيانة اتساق استبعاد «تالله» عند توحيدها إلى «الله» في L5 دون إعادة إدخالها
    if (clean === 'الله' && options?.surfaceL3 && matchesStopwordSet(options.surfaceL3)) {
      return true;
    }
    return matchesStopwordSet(clean);
  }

  if (stage === 'l3') {
    return matchesStopwordSet(clean);
  }

  // stage === 'raw'
  if (!stripDiacritics) {
    if (options?.surfaceL3 && matchesStopwordSet(options.surfaceL3)) {
      return true;
    }
    return matchesStopwordSet(clean);
  }

  if (unifyLemmas === false) {
    const surfaceL3 = options?.surfaceL3 ?? cleanQuranicWord(clean, { normalizeAlifs });
    return surfaceL3 ? matchesStopwordSet(surfaceL3) : false;
  }

  // استخراج L5 من التوكن الخام المشكول مع حماية الفعلين هَمَّ ووَهَمَّ
  const lemma = toCanonicalLexicalLemma(clean, { inputStage: 'raw', normalizeAlifs });
  if (lemma === 'هَمَّ' || lemma === 'وهم') {
    return false;
  }
  const surfaceL3 = options?.surfaceL3 ?? cleanQuranicWord(clean, { normalizeAlifs });
  if (surfaceL3 && matchesStopwordSet(surfaceL3)) {
    return true;
  }
  return matchesStopwordSet(lemma);
}

// Bounded LRU Caches for fast repeated queries without unbounded memory growth
const MAX_TOKEN_CACHE_ENTRIES = 25000;
const MAX_SURAH_CACHE_ENTRIES = 456;
const MAX_GLOBAL_CACHE_ENTRIES = 16;

const cleanWordCache = new Map<string, string>();
const lemmaCache = new Map<string, string>();
const surahAnalysisCache = new Map<string, SurahLexicalAnalysis>();
const globalLexiconCache = new Map<string, QuranGlobalLexicalStats>();
const corpusContentFingerprintCache = new WeakMap<QuranSurahCorpus[], string>();
const surahContentFingerprintCache = new WeakMap<QuranSurahCorpus, string>();

export function setBoundedCacheEntry<K, V>(
  cache: Map<K, V>,
  key: K,
  value: V,
  maxSize: number
): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, value);
}

export function clearLexicalMetricsCache(): void {
  cleanWordCache.clear();
  lemmaCache.clear();
  surahAnalysisCache.clear();
  globalLexiconCache.clear();
}

export function getCorpusId(surahOrCorpus?: QuranSurahCorpus | QuranSurahCorpus[]): 'kufi' | 'madani' {
  if (!surahOrCorpus) return 'kufi';
  if (Array.isArray(surahOrCorpus)) {
    if (surahOrCorpus.length === 0) return 'kufi';
    const first = surahOrCorpus[0];
    if (first.mushaf) return first.mushaf;
    if (first.ayahs?.[0]?.numberInHafs !== undefined) return 'madani';
    return 'kufi';
  }
  if (surahOrCorpus.mushaf) return surahOrCorpus.mushaf;
  if (surahOrCorpus.ayahs?.[0]?.numberInHafs !== undefined) return 'madani';
  return 'kufi';
}

function fnv1aHashString(input: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function getSurahContentFingerprint(surah?: QuranSurahCorpus): string {
  if (!surah) return 'empty';
  const cached = surahContentFingerprintCache.get(surah);
  if (cached) return cached;

  const ayahs = surah.ayahs || [];
  let hash = 0x811c9dc5;
  hash = fnv1aHashString(`${surah.number}:${ayahs.length}:`, hash);
  for (let i = 0; i < ayahs.length; i++) {
    const a = ayahs[i];
    const txt = a.textUthmani || a.textSimple || '';
    hash = fnv1aHashString(`${a.numberInSurah}|${txt}\n`, hash);
  }
  const fp = `${ayahs.length}_${hash.toString(16)}`;
  surahContentFingerprintCache.set(surah, fp);
  return fp;
}

export function getCorpusContentFingerprint(corpus?: QuranSurahCorpus[]): string {
  if (!corpus || corpus.length === 0) return 'empty';
  const cached = corpusContentFingerprintCache.get(corpus);
  if (cached) return cached;

  let hash = 0x811c9dc5;
  let totalAyahs = 0;
  for (let i = 0; i < corpus.length; i++) {
    const s = corpus[i];
    totalAyahs += s.ayahs?.length || 0;
    hash = fnv1aHashString(getSurahContentFingerprint(s), hash);
  }
  const fp = `${corpus.length}_${totalAyahs}_${hash.toString(16)}`;
  corpusContentFingerprintCache.set(corpus, fp);
  return fp;
}

export type LexicalStandardInput =
  | StatisticalStandardProfile
  | WordStatisticalRules['tokenizationStrategy'];

export function resolveLexicalProfile(
  standardOrStrategy?: LexicalStandardInput
): StatisticalStandardProfile {
  if (!standardOrStrategy) {
    return BASELINE_STANDARD_PROFILE;
  }
  if (typeof standardOrStrategy === 'string') {
    if (standardOrStrategy === BASELINE_STANDARD_PROFILE.wordRules.tokenizationStrategy) {
      return BASELINE_STANDARD_PROFILE;
    }
    return {
      ...BASELINE_STANDARD_PROFILE,
      wordRules: {
        ...BASELINE_STANDARD_PROFILE.wordRules,
        tokenizationStrategy: standardOrStrategy,
      },
    };
  }
  return standardOrStrategy;
}

/**
 * Computes a deterministic signature of ONLY the profile parameters that actually
 * affect lexical tokenization & word normalization (ignoring unrelated letter-only rules).
 */
export function getEffectiveLexicalRulesSignature(
  profile: StatisticalStandardProfile,
  options?: { includeSpecialCategorySymbols?: boolean }
): string {
  const rules = profile.wordRules || DEFAULT_WORD_RULES;
  const parts = [
    rules.tokenizationStrategy || 'whitespace',
    rules.stripDiacriticsInLexical ? '1' : '0',
    rules.normalizeAlifsInLexical ? '1' : '0',
    rules.normalizeTaaMarbutaToHaaInLexical ? '1' : '0',
    rules.preserveStandaloneHamzaInLexical ? '1' : '0',
    rules.lemmatizationEnabled !== false ? '1' : '0',
  ];
  if (options?.includeSpecialCategorySymbols) {
    const terminalSymbols = getTerminalCategories(profile)
      .map(c => c.symbol)
      .join('');
    parts.push(terminalSymbols);
  }
  return parts.join(':');
}

export function buildSurahLexicalCacheKey(
  surah: QuranSurahCorpus,
  excludeStopwords: boolean,
  unifyLemmas: boolean,
  corpusId: string,
  profile: StatisticalStandardProfile
): string {
  const effectiveUnify = unifyLemmas && profile.wordRules?.lemmatizationEnabled !== false;
  const rulesSig = getEffectiveLexicalRulesSignature(profile);
  const surahFp = getSurahContentFingerprint(surah);
  return `${corpusId}_s${surah.number}_${excludeStopwords ? 1 : 0}_${effectiveUnify ? 1 : 0}_${rulesSig}_${surahFp}`;
}

export function buildGlobalLexicalCacheKey(
  corpus: QuranSurahCorpus[],
  excludeStopwords: boolean,
  unifyLemmas: boolean,
  corpusId: string,
  profile: StatisticalStandardProfile
): string {
  const effectiveUnify = unifyLemmas && profile.wordRules?.lemmatizationEnabled !== false;
  const rulesSig = getEffectiveLexicalRulesSignature(profile);
  const corpusFp = getCorpusContentFingerprint(corpus);
  return `${corpusId}_global_${excludeStopwords ? 1 : 0}_${effectiveUnify ? 1 : 0}_${rulesSig}_${corpusFp}`;
}

function isDefaultWordNormalizationRules(rules?: WordStatisticalRules): boolean {
  if (!rules) return true;
  return (
    rules.stripDiacriticsInLexical === DEFAULT_WORD_RULES.stripDiacriticsInLexical &&
    rules.normalizeAlifsInLexical === DEFAULT_WORD_RULES.normalizeAlifsInLexical &&
    rules.normalizeTaaMarbutaToHaaInLexical === DEFAULT_WORD_RULES.normalizeTaaMarbutaToHaaInLexical &&
    rules.preserveStandaloneHamzaInLexical === DEFAULT_WORD_RULES.preserveStandaloneHamzaInLexical
  );
}

/**
 * Central lexical token normalizer driven by active StatisticalStandardProfile.wordRules
 * and active special category symbols. Used across lexicalMetrics, lexicalWorker, and verseHeatmapAnalysis.
 */
export function normalizeLexicalTokenWithStandard(
  rawToken: string,
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE,
  options?: {
    unifyLemmas?: boolean;
    preserveSpecialCategorySymbols?: boolean;
  }
): { clean: string; lemma: string } {
  if (!rawToken) return { clean: '', lemma: '' };
  const rules = profile.wordRules || DEFAULT_WORD_RULES;
  const unifyLemmas = (options?.unifyLemmas ?? false) && rules.lemmatizationEnabled !== false;
  const specialChars = options?.preserveSpecialCategorySymbols
    ? getTerminalCategories(profile)
        .map(c => c.symbol)
        .filter(sym => sym.length === 1 && !/[\u0621-\u064A]/.test(sym))
    : [];
  const hasSpecialGlyphInToken = specialChars.some(ch => rawToken.includes(ch));

  if (isDefaultWordNormalizationRules(rules) && !hasSpecialGlyphInToken) {
    const clean = getCachedCleanWord(rawToken);
    if (!clean) return { clean: '', lemma: '' };
    const lemma = unifyLemmas ? getCachedLemma(rawToken, true) : clean;
    return { clean, lemma };
  }

  if (rules.stripDiacriticsInLexical) {
    let clean = cleanQuranicWord(rawToken, {
      normalizeAlifs: rules.normalizeAlifsInLexical,
      allowedExtraChars: specialChars,
    });
    if (!clean) {
      return { clean: '', lemma: '' };
    }
    if (rules.normalizeTaaMarbutaToHaaInLexical) {
      clean = clean.replace(/ة/g, 'ه');
    }
    if (!rules.preserveStandaloneHamzaInLexical) {
      clean = clean.replace(/ء/g, '');
    }
    clean = clean.trim();
    if (!clean) {
      return { clean: '', lemma: '' };
    }

    let lemma = clean;
    if (unifyLemmas && !hasSpecialGlyphInToken) {
      lemma = toCanonicalLexicalLemma(rawToken, {
        inputStage: 'raw',
        normalizeAlifs: rules.normalizeAlifsInLexical,
      });
      if (rules.normalizeTaaMarbutaToHaaInLexical) {
        lemma = lemma.replace(/ة/g, 'ه');
      }
      if (!rules.preserveStandaloneHamzaInLexical) {
        lemma = lemma.replace(/ء/g, '');
      }
      lemma = lemma.trim() || clean;
    }

    return { clean, lemma };
  }

  // Strip invisible/waqf/sila marks while preserving vocalization diacritics and special category glyphs
  let text = rawToken
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/[\u06D6-\u06ED\u0610-\u061A\u06DF-\u06E8\u0640\u06E5\u06E6]/g, '')
    .replace(/[ۥۦ]/g, '')
    .replace(/ے/g, 'ي');

  const escapedSpecial = specialChars
    .map(ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('');

  if (rules.normalizeAlifsInLexical) {
    text = text.replace(/\u0671/g, 'ا');
  }
  const allowedWithMarksRe = new RegExp(`[^\\u0621-\\u064A\\u0671\\u064B-\\u065F\\u0670${escapedSpecial}]`, 'g');
  text = text.replace(allowedWithMarksRe, '').trim();

  if (rules.normalizeTaaMarbutaToHaaInLexical) {
    text = text.replace(/ة/g, 'ه');
  }
  if (!rules.preserveStandaloneHamzaInLexical) {
    text = text.replace(/ء/g, '');
  }

  text = text.trim();
  const hasArabicOrSpecialRe = new RegExp(`[\\u0621-\\u064A\\u0671${escapedSpecial}]`);
  if (!text || !hasArabicOrSpecialRe.test(text)) {
    return { clean: '', lemma: '' };
  }

  return { clean: text, lemma: text };
}

function getCachedCleanWord(raw: string): string {
  let res = cleanWordCache.get(raw);
  if (res === undefined) {
    res = cleanQuranicWord(raw);
    setBoundedCacheEntry(cleanWordCache, raw, res, MAX_TOKEN_CACHE_ENTRIES);
  }
  return res;
}

function getCachedLemma(rawToken: string, unify: boolean): string {
  if (!unify) {
    // استخدام الصيغة السطحية للكلمة بعد تنظيف محافظ وتطبيع إملائي معلن دون اشتقاق غير موثوق
    return rawToken;
  }
  let res = lemmaCache.get(rawToken);
  if (res === undefined) {
    res = toCanonicalLexicalLemma(rawToken, { inputStage: 'raw' });
    setBoundedCacheEntry(lemmaCache, rawToken, res, MAX_TOKEN_CACHE_ENTRIES);
  }
  return res;
}

export function analyzeSurahLexiconAdvanced(
  surah: QuranSurahCorpus, 
  excludeStopwords: boolean = false,
  unifyLemmas: boolean = true,
  corpusId?: string,
  standardOrStrategy: LexicalStandardInput = 'whitespace'
): SurahLexicalAnalysis {
  const resolvedProfile = resolveLexicalProfile(standardOrStrategy);
  const effectiveUnifyLemmas = unifyLemmas && resolvedProfile.wordRules?.lemmatizationEnabled !== false;
  const ayahs = surah.ayahs || [];
  const cid = corpusId || surah.mushaf || getCorpusId(surah);
  const cacheKey = buildSurahLexicalCacheKey(surah, excludeStopwords, effectiveUnifyLemmas, cid, resolvedProfile);
  const cached = surahAnalysisCache.get(cacheKey);
  if (cached) {
    // Refresh LRU position
    setBoundedCacheEntry(surahAnalysisCache, cacheKey, cached, MAX_SURAH_CACHE_ENTRIES);
    return cached;
  }

  const wordCounts: Record<string, number> = {};
  const wordVariants: Record<string, Record<string, number>> = {};
  let totalTokens = 0;
  let stopwordsExcludedCount = 0;

  const activeWordRules = resolvedProfile.wordRules || DEFAULT_WORD_RULES;
  const isMorphClitics = activeWordRules.tokenizationStrategy === 'morphological_clitics';
  const stripDiacritics = activeWordRules.stripDiacriticsInLexical;
  const normalizeAlifs = activeWordRules.normalizeAlifsInLexical;
  const normalizeTaaMarbuta = activeWordRules.normalizeTaaMarbutaToHaaInLexical;

  const processToken = (rawTok: string) => {
    const { clean, lemma } = normalizeLexicalTokenWithStandard(rawTok, resolvedProfile, {
      unifyLemmas: effectiveUnifyLemmas,
    });
    if (!clean || clean.length < 1 || !lemma || lemma.length < 1) return;

    if (
      excludeStopwords &&
      (effectiveUnifyLemmas && stripDiacritics
        ? isArabicFunctionWord(lemma, {
            inputStage: 'l5',
            surfaceL3: clean,
            stripDiacritics,
            normalizeAlifs,
            normalizeTaaMarbuta,
            unifyLemmas: true,
          })
        : isArabicFunctionWord(clean, {
            inputStage: 'l3',
            surfaceL3: clean,
            stripDiacritics,
            normalizeAlifs,
            normalizeTaaMarbuta,
            unifyLemmas: false,
          }))
    ) {
      stopwordsExcludedCount++;
      return;
    }

    wordCounts[lemma] = (wordCounts[lemma] || 0) + 1;
    totalTokens++;

    if (!wordVariants[lemma]) {
      wordVariants[lemma] = {};
    }
    wordVariants[lemma][clean] = (wordVariants[lemma][clean] || 0) + 1;
  };

  ayahs.forEach(ayah => {
    const text = ayah.textUthmani || ayah.textSimple || '';
    const units = tokenizeStatisticalUnitsDetailed(text, resolvedProfile);
    units.forEach(unit => {
      if (unit.isDetachedPrefix && isMorphClitics) return;
      processToken(unit.text);
    });
  });

  const uniqueTypes = Object.keys(wordCounts).length;
  const ttr = totalTokens > 0 ? Number(((uniqueTypes / totalTokens) * 100).toFixed(1)) : 0;
  const guiraudIndex = totalTokens > 0 ? Number((uniqueTypes / Math.sqrt(totalTokens)).toFixed(2)) : 0;

  // Shannon Information Entropy: H = - sum(p * log2(p))
  let shannonEntropy = 0;
  let hapaxCount = 0;
  const sortedWords = Object.entries(wordCounts)
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], 'ar');
    });

  sortedWords.forEach(([_, count]) => {
    if (count === 1) hapaxCount++;
    const p = count / (totalTokens || 1);
    if (p > 0) {
      shannonEntropy += -p * Math.log2(p);
    }
  });

  const normalizedEntropy = uniqueTypes > 1 
    ? Number((shannonEntropy / Math.log2(uniqueTypes)).toFixed(3)) 
    : 1;

  const hapaxPercentage = uniqueTypes > 0 
    ? Number(((hapaxCount / uniqueTypes) * 100).toFixed(1)) 
    : 0;

  // 1. Group consecutive words with identical frequency to compute average rank (الرتبة المتوسطة)
  interface FrequencyGroup {
    count: number;
    startPos: number; // 1-based start position
    endPos: number;   // 1-based end position
    avgRank: number;  // (startPos + endPos) / 2
    words: string[];  // words in this group
  }

  const frequencyGroups: FrequencyGroup[] = [];
  let gStart = 0;
  while (gStart < sortedWords.length) {
    const count = sortedWords[gStart][1];
    let gEnd = gStart;
    while (gEnd < sortedWords.length && sortedWords[gEnd][1] === count) {
      gEnd++;
    }
    const startPos = gStart + 1;
    const endPos = gEnd;
    const avgRank = (startPos + endPos) / 2;
    const words = sortedWords.slice(gStart, gEnd).map(x => x[0]);
    frequencyGroups.push({ count, startPos, endPos, avgRank, words });
    gStart = gEnd;
  }

  // 2. Build full zipfCurve representing ALL unique types (no silent truncation to 50!)
  const f1 = sortedWords[0] ? sortedWords[0][1] : 1;
  const zipfCurve: ZipfPoint[] = [];

  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
  const nPoints = sortedWords.length;

  frequencyGroups.forEach(grp => {
    const { count, startPos, endPos, avgRank, words } = grp;
    const logRank = Number(Math.log10(avgRank).toFixed(4));
    const logCount = Number(Math.log10(count).toFixed(4));
    const theoreticalZipf = Number((f1 / avgRank).toFixed(2));

    words.forEach(word => {
      zipfCurve.push({
        rank: avgRank,
        word,
        count,
        logRank,
        logCount,
        theoreticalZipf,
        tiedWords: words,
        tiedCount: words.length,
        rankPositionStart: startPos,
        rankPositionEnd: endPos
      });

      // Accumulate for OLS regression over all unique lexical types
      sumX += logRank;
      sumY += logCount;
      sumXY += logRank * logCount;
      sumX2 += logRank * logRank;
      sumY2 += logCount * logCount;
    });
  });

  // 3. OLS linear regression on log-log coordinates: log10(f) = alpha + beta * log10(r)
  // لا توجد أي قيمة افتراضية ثابتة مضللة (مثل 0.95 أو -1.00)
  let zipfSlope: number | null = null;
  let zipfIntercept: number | null = null;
  let powerLawExponent: number | null = null;
  let zipfR2: number | null = null;
  let zipfFitQuality: 'inestimable' | 'strong' | 'moderate' | 'weak' = 'inestimable';
  let zipfStatusMessage: string = 'غير قابل للتقدير (البيانات أو التباين غير كافٍ)';

  if (nPoints >= 3) {
    const denomX = nPoints * sumX2 - sumX * sumX;
    const denomY = nPoints * sumY2 - sumY * sumY;

    // اشتراط وجود تباين إحصائي موجب في كل من الرتب والتكرارات (عدم تماثل التكرارات)
    if (denomX > 1e-9 && denomY > 1e-9) {
      const numeratorXY = nPoints * sumXY - sumX * sumY;
      const slope = numeratorXY / denomX;
      const intercept = (sumY - slope * sumX) / nPoints;
      const r2 = Math.max(0, Math.min(1, Math.pow(numeratorXY, 2) / (denomX * denomY)));

      zipfSlope = Number(slope.toFixed(3));
      zipfIntercept = Number(intercept.toFixed(3));
      powerLawExponent = Number((-slope).toFixed(3));
      zipfR2 = Number(r2.toFixed(3));

      if (frequencyGroups.length < 3) {
        zipfFitQuality = 'weak';
        zipfStatusMessage = `ملاءمة وصفية بين مستويين تكراريين فقط (${frequencyGroups.length} مستويات تكرار)، ولا تعكس توزيع قوة`;
      } else if (zipfR2 >= 0.85) {
        zipfFitQuality = 'strong';
        zipfStatusMessage = 'ملاءمة خطية قوية للوغاريتمات (انحدار وصفي OLS)';
      } else if (zipfR2 >= 0.65) {
        zipfFitQuality = 'moderate';
        zipfStatusMessage = 'ملاءمة خطية معتدلة للوغاريتمات (انحدار وصفي OLS)';
      } else {
        zipfFitQuality = 'weak';
        zipfStatusMessage = 'ملاءمة خطية ضعيفة للوغاريتمات (انحدار وصفي OLS)';
      }

      // Add olsZipf values to zipfCurve points
      const cEst = Math.pow(10, intercept);
      zipfCurve.forEach(p => {
        p.olsZipf = Number((cEst * Math.pow(p.rank, slope)).toFixed(2));
      });
    } else {
      zipfFitQuality = 'inestimable';
      zipfStatusMessage = denomY <= 1e-9 
        ? 'غير قابل للتقدير (تكرارات الكلمات متماثلة تماماً، لا يوجد تباين إحصائي في التكرار)'
        : 'غير قابل للتقدير (الرتب غير كافية لإنشاء تباين إحصائي)';
    }
  } else {
    zipfFitQuality = 'inestimable';
    zipfStatusMessage = 'غير قابل للتقدير (عدد المفردات أقل من الحد الأدنى المطلوب للاستدلال الإحصائي: 3 مفردات)';
  }

  // 4. Aggregated frequency tiers for clean, high-performance charting without redundant SVG nodes
  const zipfTiers: ZipfTierPoint[] = frequencyGroups.map(grp => {
    const logRank = Number(Math.log10(grp.avgRank).toFixed(4));
    const logCount = Number(Math.log10(grp.count).toFixed(4));
    const theoreticalZipf = Number((f1 / grp.avgRank).toFixed(2));
    const olsZipf = (zipfSlope !== null && zipfIntercept !== null)
      ? Number((Math.pow(10, zipfIntercept) * Math.pow(grp.avgRank, zipfSlope)).toFixed(2))
      : null;

    return {
      rank: grp.avgRank,
      count: grp.count,
      logRank,
      logCount,
      theoreticalZipf,
      olsZipf,
      word: grp.words[0],
      tiedWords: grp.words,
      tiedCount: grp.words.length,
      rankPositionStart: grp.startPos,
      rankPositionEnd: grp.endPos
    };
  });

  const rankMap = new Map<string, number>();
  zipfCurve.forEach(p => rankMap.set(p.word, p.rank));

  const topWords = sortedWords.slice(0, 30).map(([word, count]) => {
    const vMap = wordVariants[word];
    const variants: WordVariantCount[] | undefined = vMap && Object.keys(vMap).length > 1
      ? Object.entries(vMap)
          .map(([variant, vCount]) => ({ variant, count: vCount }))
          .sort((a, b) => b.count - a.count)
      : undefined;

    return {
      word,
      count,
      percentage: totalTokens > 0 ? Number(((count / totalTokens) * 100).toFixed(2)) : 0,
      rank: rankMap.get(word) || 1,
      variants
    };
  });

  const result: SurahLexicalAnalysis = {
    surahNumber: surah.number,
    surahName: surah.name,
    totalTokens,
    uniqueTypes,
    ttr,
    guiraudIndex,
    shannonEntropy: Number(shannonEntropy.toFixed(2)),
    normalizedEntropy,
    hapaxCount,
    hapaxPercentage,
    topWords,
    zipfCurve,
    zipfTiers,
    zipfSlope,
    zipfIntercept,
    powerLawExponent,
    zipfR2,
    regressionPointsCount: nPoints,
    zipfTiersCount: frequencyGroups.length,
    zipfFitQuality,
    zipfStatusMessage,
    stopwordsExcludedCount,
    unifyLemmas: effectiveUnifyLemmas,
    rawWordCounts: wordCounts,
    rawWordVariants: wordVariants
  };

  setBoundedCacheEntry(surahAnalysisCache, cacheKey, result, MAX_SURAH_CACHE_ENTRIES);
  return result;
}

export function computeGlobalQuranLexicon(
  corpus: QuranSurahCorpus[],
  excludeStopwords: boolean = false,
  unifyLemmas: boolean = true,
  corpusId?: string,
  standardOrStrategy: LexicalStandardInput = 'whitespace'
): QuranGlobalLexicalStats {
  const resolvedProfile = resolveLexicalProfile(standardOrStrategy);
  const effectiveUnifyLemmas = unifyLemmas && resolvedProfile.wordRules?.lemmatizationEnabled !== false;
  const cid = corpusId || getCorpusId(corpus);
  const globalCacheKey = buildGlobalLexicalCacheKey(corpus, excludeStopwords, effectiveUnifyLemmas, cid, resolvedProfile);
  const cachedGlobal = globalLexiconCache.get(globalCacheKey);
  if (cachedGlobal) {
    setBoundedCacheEntry(globalLexiconCache, globalCacheKey, cachedGlobal, MAX_GLOBAL_CACHE_ENTRIES);
    return cachedGlobal;
  }

  const globalCounts: Record<string, number> = {};
  const globalVariants: Record<string, Record<string, number>> = {};
  let totalTokens = 0;
  const surahRankings: QuranGlobalLexicalStats['surahRankings'] = [];

  corpus.forEach(surah => {
    const analysis = analyzeSurahLexiconAdvanced(surah, excludeStopwords, effectiveUnifyLemmas, cid, resolvedProfile);
    surahRankings.push({
      surahNumber: surah.number,
      surahName: surah.name,
      totalTokens: analysis.totalTokens,
      uniqueTypes: analysis.uniqueTypes,
      ttr: analysis.ttr,
      entropy: analysis.shannonEntropy,
      guiraudIndex: analysis.guiraudIndex
    });

    if (analysis.rawWordCounts) {
      for (const [w, count] of Object.entries(analysis.rawWordCounts)) {
        globalCounts[w] = (globalCounts[w] || 0) + count;
        totalTokens += count;
      }
    }
    if (analysis.rawWordVariants) {
      for (const [lemma, vMap] of Object.entries(analysis.rawWordVariants)) {
        if (!globalVariants[lemma]) {
          globalVariants[lemma] = {};
        }
        for (const [clean, cCount] of Object.entries(vMap)) {
          globalVariants[lemma][clean] = (globalVariants[lemma][clean] || 0) + cCount;
        }
      }
    }
  });

  const uniqueTypes = Object.keys(globalCounts).length;
  const ttr = totalTokens > 0 ? Number(((uniqueTypes / totalTokens) * 100).toFixed(2)) : 0;

  let globalEntropy = 0;
  const sortedGlobal = Object.entries(globalCounts).sort((a, b) => b[1] - a[1]);
  sortedGlobal.forEach(([_, count]) => {
    const p = count / (totalTokens || 1);
    if (p > 0) globalEntropy += -p * Math.log2(p);
  });

  const topWords = sortedGlobal.slice(0, 30).map(([word, count], idx) => {
    const vMap = globalVariants[word];
    const variants: WordVariantCount[] | undefined = vMap && Object.keys(vMap).length > 1
      ? Object.entries(vMap)
          .map(([variant, vCount]) => ({ variant, count: vCount }))
          .sort((a, b) => b.count - a.count)
      : undefined;

    return {
      word,
      count,
      percentage: Number(((count / totalTokens) * 100).toFixed(2)),
      rank: idx + 1,
      variants
    };
  });

  const result: QuranGlobalLexicalStats = {
    totalTokens,
    uniqueTypes,
    ttr,
    globalEntropy: Number(globalEntropy.toFixed(2)),
    topWords,
    surahRankings: surahRankings.sort((a, b) => b.ttr - a.ttr)
  };

  setBoundedCacheEntry(globalLexiconCache, globalCacheKey, result, MAX_GLOBAL_CACHE_ENTRIES);
  return result;
}

