/**
 * Quranic Lexical Analysis and Custom Filtering Engine
 * Provides granular user-controlled filtering, normalization, and stopword exclusion
 * for Surah Lexical Comparison and Vocabulary Diversity (TTR).
 */

import { QuranAyah, QuranSurahCorpus, SurahData } from '../types';
import {
  cleanQuranicWord,
  toCanonicalLexicalLemma,
  INTRINSIC_WAW_WORDS,
  INTRINSIC_FA_WORDS,
  INTRINSIC_BA_WORDS,
  INTRINSIC_LAM_WORDS,
  PROTECTED_FROM_AL,
  isProtectedIntrinsicWord,
} from './arabic';

import type { StatisticalStandardProfile, WordStatisticalRules } from '../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  DEFAULT_WORD_RULES,
  isAnalyticalSplitActive,
  isGenuineArabicWordToken,
  tokenizeStatisticalUnitsDetailed,
} from './statisticalStandardsEngine';

export {
  INTRINSIC_WAW_WORDS,
  INTRINSIC_FA_WORDS,
  INTRINSIC_BA_WORDS,
  INTRINSIC_LAM_WORDS,
  PROTECTED_FROM_AL,
  isProtectedIntrinsicWord,
};

export interface LexicalFilterOptions {
  // --- 1. أدوات وحروف المعاني (Stopwords & Connectors) ---
  excludePrepositions: boolean;       // حروف الجر: في، على، من، إلى، عن، حتى، لدن...
  excludeConjunctions: boolean;      // حروف العطف والربط: و، فـ، ثم، أو، أم، بل، لكن...
  excludeParticles: boolean;         // أدوات التوكيد والشرط والنفي: إن، أن، ما، لا، إلا، إذا، إذ، لم، لن، قد...
  excludePronounsAndNouns: boolean;   // الضمائر وأسماء الإشارة والموصول: هو، هي، هم، هذا، ذلك، الذي، الذين...

  // --- 2. توحيد السوابق والزوائد (Prefix Normalization) ---
  stripWawPrefix: boolean;           // إلحاق واو العطف: اعتبار "والله" و"الله"، "وقال" و"قال" كلمة واحدة
  stripFaPrefix: boolean;            // إلحاق فاء العطف: اعتبار "فالله" و"الله"، "فقال" و"قال" كلمة واحدة
  stripBaPrefix: boolean;            // إلحاق باء الجر: اعتبار "بالله" و"الله" كلمة واحدة
  stripLamPrefix: boolean;           // إلحاق لام الجر/الابتداء: اعتبار "لله" و"الله" كلمة واحدة
  stripAlPrefix: boolean;            // تجريد "الـ" التعريفية: اعتبار "الكتاب" و"كتاب" كلمة واحدة

  // --- 3. توحيد الرسم الإملائي (Orthographic Normalization) ---
  normalizeAlef: boolean;            // توحيد الألفات (أ، إ، آ، ٱ -> ا)
  normalizeTaaMarbuta: boolean;      // توحيد التاء المربوطة (ة -> ه)
  normalizeYaa: boolean;             // توحيد الياء والألف المقصورة (ى -> ي)

  // --- 4. ضوابط الطول والكمية ---
  minWordLength: number;             // الحد الأدنى لطول الكلمة (عدد الحروف)
  topWordsCount: number;             // عدد الكلمات المعروضة (5, 10, 15, 20)
  sortBy: 'frequency' | 'alphabetical'; // معيار الترتيب: حسب التكرار أو أبجدياً

  // --- 5. استبعاد مخصص (Custom Exclusions) ---
  customExcludedWords: string[];     // كلمات يدخلها المستخدم بنفسه لإقصائها

  // --- 6. نمط حساب مؤشر التنوع المعجمي (TTR Mode) ---
  ttrCalculationMode: 'raw' | 'filtered'; // حساب التنوع على كامل النص الأصلي أو على المفردات المصفاة
}

/**
 * Default options (L3 standard orthography):
 * تعطيل تجريد السوابق افتراضياً صيانةً لبنية الكلمات القرآنية وجذورها من التشويه السطحي.
 */
export const DEFAULT_LEXICAL_OPTIONS: LexicalFilterOptions = {
  excludePrepositions: false,
  excludeConjunctions: false,
  excludeParticles: false,
  excludePronounsAndNouns: false,

  // تعطيل تجريد السوابق والزوائد افتراضياً (الوضع القياسي L3)
  stripWawPrefix: false,
  stripFaPrefix: false,
  stripBaPrefix: false,
  stripLamPrefix: false,
  stripAlPrefix: false,

  normalizeAlef: false,
  normalizeTaaMarbuta: false,
  normalizeYaa: false,

  minWordLength: 1,
  topWordsCount: 10,
  sortBy: 'frequency',

  customExcludedWords: [],
  ttrCalculationMode: 'raw',
};

// ==========================================
// مجموعات الأدوات وحروف المعاني في لغة القرآن
// ==========================================

export const ARABIC_PREPOSITIONS = new Set([
  'في', 'فى', 'من', 'على', 'علي', 'إلى', 'إلي', 'الى', 'الي', 'عن', 'حتى', 'حتي', 'مع', 'منذ', 'مذ', 'خلا', 'عدا', 'حاشا', 
  'رب', 'لدن', 'لدى', 'لدي', 'تالله'
]);

export const ARABIC_CONJUNCTIONS = new Set([
  'و', 'ف', 'ثم', 'أو', 'او', 'أم', 'ام', 'بل', 'لكن', 'لا', 'إما', 'اما', 'حيث', 'حيثما'
]);

export const ARABIC_PARTICLES = new Set([
  'إن', 'أن', 'ان', 'إنما', 'أنما', 'انما', 'كأن', 'كأنما', 'ليت', 'لعل', 
  'إذا', 'اذا', 'إذ', 'اذ', 'ما', 'لا', 'إلا', 'الا', 'غير', 'سوى', 'سوي', 
  'لم', 'لن', 'لما', 'كي', 'لكيلا', 'إذن', 'اذن', 'لو', 'لولا', 'لوما', 
  'قد', 'سوف', 'هل', 'أ', 'نعم', 'بلى', 'بلي', 'ألا', 'الا', 'أما', 'اما', 'إي', 'اي', 'كلا', 
  'أي', 'اي', 'أيها', 'ايها', 'أيتها', 'ايتها', 'يا', 'إياك', 'اياك', 'إياكم', 'اياكم', 'إيانا', 'ايانا'
]);

export const ARABIC_PRONOUNS_AND_RELATIVES = new Set([
  'هو', 'هي', 'هى', 'هما', 'هم', 'هن', 'أنا', 'انا', 'نحن', 'أنت', 'انت', 'أنتما', 'انتما', 'أنتم', 'انتم', 'أنتن', 'انتن',
  'هذا', 'هذه', 'هذان', 'هاتان', 'هؤلاء', 'ذلك', 'ذلكم', 'ذلكما', 'تلك', 'أولئك', 'اولئك', 'هنا', 'هنالك',
  'الذي', 'الذى', 'التي', 'التى', 'اللذان', 'اللتان', 'الذين', 'اللاتي', 'اللاتى', 'اللواتي', 'اللواتى', 'الأولى', 'الاولى'
]);

/**
 * كلمات وظيفية يتصادم تطبيعها الألفي مع كلمات معجمية عادية عالية الشيوع (مثل: كأن -> كان).
 */
const FUNCTION_WORD_COLLISION_GUARD = new Set(['كأن']);

const normalizedStopwordSetCache = new WeakMap<ReadonlySet<string>, Map<string, Set<string>>>();

function getNormalizedStopwordSet(
  baseSet: ReadonlySet<string>,
  options: Pick<LexicalFilterOptions, 'normalizeAlef' | 'normalizeTaaMarbuta' | 'normalizeYaa'>
): Set<string> {
  const key = `${options.normalizeAlef ? 1 : 0}${options.normalizeTaaMarbuta ? 1 : 0}${options.normalizeYaa ? 1 : 0}`;
  let byOpts = normalizedStopwordSetCache.get(baseSet);
  if (!byOpts) {
    byOpts = new Map();
    normalizedStopwordSetCache.set(baseSet, byOpts);
  }
  let cached = byOpts.get(key);
  if (cached) return cached;

  cached = new Set<string>();
  for (const sw of baseSet) {
    if (FUNCTION_WORD_COLLISION_GUARD.has(sw) && options.normalizeAlef) {
      cached.add(sw);
      continue;
    }
    cached.add(normalizeOrthography(sw, options));
  }
  byOpts.set(key, cached);
  return cached;
}

/**
 * تنظيف وتحويل الكلمة من الرسم العثماني إلى الإملاء القياسي الحديث الصرف.
 * يعتمد على cleanQuranicWord لمعالجة الألف الخنجرية وهمزة الوصل والواوات العثمانية
 * دون المساس ببنية الكلمة أو بنيتها الصرفية.
 */
export function cleanArabicWord(word: string): string {
  if (!word) return '';
  return cleanQuranicWord(word);
}

function ensureCleanedArabicWord(word: string): string {
  if (!word) return '';
  const trimmed = word.trim();
  if (!trimmed) return '';
  if (/^[\u0621-\u064A]+$/.test(trimmed) && trimmed !== 'فى') {
    return trimmed;
  }
  return cleanArabicWord(trimmed);
}

/**
 * Normalize orthography (Alef variants, Taa Marbuta, Yaa, and Uthmani orthography mappings)
 */
export function normalizeOrthography(
  word: string, 
  options: Pick<LexicalFilterOptions, 'normalizeAlef' | 'normalizeTaaMarbuta' | 'normalizeYaa'>
): string {
  let result = word;

  // 1. Uthmani Waw-based endings and Open Taa mappings for word matching
  result = result
    .replace(/^الصلوة$/g, 'الصلاة')
    .replace(/^صلوة$/g, 'صلاة')
    .replace(/^الزكوة$/g, 'الزكاة')
    .replace(/^زكوة$/g, 'زكاة')
    .replace(/^الحيوة$/g, 'الحياة')
    .replace(/^حيوة$/g, 'حياة')
    .replace(/^مشكوة$/g, 'مشكاة')
    .replace(/^النجوة$/g, 'النجاة')
    .replace(/^نجوة$/g, 'نجاة')
    .replace(/^الغدوة$/g, 'الغداة')
    .replace(/^منوة$/g, 'مناة')
    .replace(/^الربوا$/g, 'الربا')
    .replace(/^ربوا$/g, 'ربا')
    .replace(/^رحمت$/g, 'رحمة')
    .replace(/^نعمت$/g, 'نعمة')
    .replace(/^امرأت$/g, 'امرأة')
    .replace(/^امرات$/g, 'امرأة')
    .replace(/^سنت$/g, 'سنة')
    .replace(/^لعنت$/g, 'لعنة')
    .replace(/^فطرت$/g, 'فطرة')
    .replace(/^شجرت$/g, 'شجرة')
    .replace(/^قرت$/g, 'قرة')
    .replace(/^جنت$/g, 'جنة')
    .replace(/^معصيت$/g, 'معصية')
    .replace(/^كلمت$/g, 'كلمة')
    .replace(/^ابنت$/g, 'ابنة');

  if (options.normalizeAlef) {
    result = result.replace(/[إأآٱ]/g, 'ا');
  }
  if (options.normalizeTaaMarbuta) {
    result = result.replace(/ة/g, 'ه');
  }
  if (options.normalizeYaa) {
    result = result.replace(/ى/g, 'ي');
  }
  return result;
}

/**
 * Strip conjunctions/prepositions prefixes ('و', 'ف', 'ب', 'ل', 'ال')
 * with special attention to "الله" and "والله" / "بالله" / "لله" / "فالله".
 */
export function stripWordPrefixes(word: string, options: LexicalFilterOptions): string {
  if (!word) return '';
  let current = word;

  // 0. توحيد لفظ الجلالة وسوابقه يُفعّل فقط عندما يطلب المستخدم تجريد السوابق الموافق
  const anyPrefixStrippingActive =
    options.stripWawPrefix ||
    options.stripFaPrefix ||
    options.stripBaPrefix ||
    options.stripLamPrefix;

  if (anyPrefixStrippingActive) {
    const cleanNorm = current.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي');
    const allahTargets: string[] = [];
    if (options.stripWawPrefix) allahTargets.push('والله');
    if (options.stripFaPrefix) allahTargets.push('فالله');
    if (options.stripBaPrefix) allahTargets.push('بالله');
    if (options.stripLamPrefix) allahTargets.push('لله');
    if (options.stripWawPrefix && options.stripLamPrefix) allahTargets.push('ولله');
    if (options.stripFaPrefix && options.stripLamPrefix) allahTargets.push('فلله');
    if (options.stripWawPrefix && options.stripBaPrefix) allahTargets.push('وبالله');
    if (options.stripFaPrefix && options.stripBaPrefix) allahTargets.push('فبالله');

    if (allahTargets.includes(cleanNorm)) {
      return 'الله';
    }
    if (options.stripWawPrefix && cleanNorm === 'واللهم') {
      return 'اللهم';
    }
  }

  // Handle special case of "لله" -> "الله" when stripLamPrefix is active
  if (options.stripLamPrefix && (current === 'لله' || current === 'ولله' || current === 'فلله')) {
    if (current === 'ولله' && options.stripWawPrefix) return 'الله';
    if (current === 'فلله' && options.stripFaPrefix) return 'الله';
    if (current === 'لله') return 'الله';
  }


  // 1. Strip 'و' prefix
  if (options.stripWawPrefix && current.startsWith('و') && current.length >= 3) {
    const candidate = current.slice(1);
    if (!isProtectedIntrinsicWord(current, INTRINSIC_WAW_WORDS, { normalizeYaa: options.normalizeYaa })) {
      current = candidate;
    }
  }

  // 2. Strip 'ف' prefix
  if (options.stripFaPrefix && current.startsWith('ف') && current.length >= 3) {
    const candidate = current.slice(1);
    if (!isProtectedIntrinsicWord(current, INTRINSIC_FA_WORDS, { normalizeYaa: options.normalizeYaa })) {
      current = candidate;
    }
  }

  // 3. Strip 'ب' prefix
  if (options.stripBaPrefix && current.startsWith('ب') && current.length >= 3) {
    const candidate = current.slice(1);
    if (!isProtectedIntrinsicWord(current, INTRINSIC_BA_WORDS, { normalizeYaa: options.normalizeYaa })) {
      current = candidate;
    }
  }

  // 4. Strip 'ل' prefix (مع مراعاة إدغام لام الجر في أل التعريف: مثل للناس -> الناس، ثم فحص الحماية قبل تجريد أل)
  if (options.stripLamPrefix && current.startsWith('لل') && current.length >= 4) {
    current = 'ال' + current.slice(2);
  } else if (options.stripLamPrefix && current.startsWith('ل') && current.length >= 3) {
    if (current === 'لله') {
      current = 'الله';
    } else {
      const candidate = current.slice(1);
      if (!isProtectedIntrinsicWord(current, INTRINSIC_LAM_WORDS, { normalizeYaa: options.normalizeYaa })) {
        current = candidate;
      }
    }
  }

  // 5. Strip 'ال' prefix
  if (options.stripAlPrefix && current.startsWith('ال') && current.length >= 4) {
    if (!isProtectedIntrinsicWord(current, PROTECTED_FROM_AL, { normalizeYaa: options.normalizeYaa })) {
      current = current.slice(2);
    }
  }

  return current;
}

/**
 * Determine whether a processed word should be excluded based on active options.
 * Compares both the word and custom/stopword exclusion entries under the same active options.
 */
export function isWordExcluded(word: string, options: LexicalFilterOptions): boolean {
  const cleanedWord = ensureCleanedArabicWord(word);
  if (!cleanedWord) return true;
  const normalizedWord = normalizeOrthography(cleanedWord, options);
  if (!normalizedWord || normalizedWord.length < options.minWordLength) {
    return true;
  }

  // Check custom user excluded words through the exact compatible pipeline
  if (options.customExcludedWords.length > 0) {
    for (let i = 0; i < options.customExcludedWords.length; i++) {
      const cleanedCustom = ensureCleanedArabicWord(options.customExcludedWords[i]);
      if (!cleanedCustom) continue;
      const strippedCustom = stripWordPrefixes(cleanedCustom, options);
      const normalizedCustom = normalizeOrthography(strippedCustom, options);
      if (normalizedCustom && normalizedCustom === normalizedWord) {
        return true;
      }
    }
  }

  // Check Prepositions
  if (options.excludePrepositions && getNormalizedStopwordSet(ARABIC_PREPOSITIONS, options).has(normalizedWord)) {
    return true;
  }

  // Check Conjunctions
  if (options.excludeConjunctions && getNormalizedStopwordSet(ARABIC_CONJUNCTIONS, options).has(normalizedWord)) {
    return true;
  }

  // Check Particles
  if (options.excludeParticles && getNormalizedStopwordSet(ARABIC_PARTICLES, options).has(normalizedWord)) {
    return true;
  }

  // Check Pronouns and Relatives
  if (options.excludePronounsAndNouns && getNormalizedStopwordSet(ARABIC_PRONOUNS_AND_RELATIVES, options).has(normalizedWord)) {
    return true;
  }

  return false;
}

export interface MergedVariantInfo {
  variant: string;
  count: number;
}

export interface WordFrequencyItem {
  word: string;
  count: number;
  percentage: number;
  mergedVariants?: MergedVariantInfo[];
  matchedLemmas?: string[];
}

export interface LexicalAnalysisResult {
  surahNumber: number;
  totalOriginalTokens: number;
  totalFilteredTokens: number;
  uniqueOriginalWords: number;
  uniqueFilteredWords: number;
  rawTTR: number;
  filteredTTR: number;
  activeTTR: number;
  topWords: WordFrequencyItem[];
  allFilteredWords?: WordFrequencyItem[];
  excludedTokensCount: number;
}

/**
 * Analyzes words of a Surah using the provided corpus and customizable options.
 */
export function analyzeSurahLexicon(
  surahNumber: number,
  corpusSurah: QuranSurahCorpus | undefined,
  options: LexicalFilterOptions
): LexicalAnalysisResult {
  if (!corpusSurah || !corpusSurah.ayahs || corpusSurah.ayahs.length === 0) {
    return {
      surahNumber,
      totalOriginalTokens: 0,
      totalFilteredTokens: 0,
      uniqueOriginalWords: 0,
      uniqueFilteredWords: 0,
      rawTTR: 0,
      filteredTTR: 0,
      activeTTR: 0,
      topWords: [],
      excludedTokensCount: 0,
    };
  }

  // Extract all words from the surah's verses
  const rawWords: string[] = [];
  corpusSurah.ayahs.forEach(ayah => {
    const text = (ayah.textUthmani || ayah.textSimple || '').trim();
    if (!text) return;
    const tokens = text.split(/\s+/);
    tokens.forEach(tok => {
      const cleaned = cleanArabicWord(tok);
      if (cleaned.length > 0) {
        rawWords.push(cleaned);
      }
    });
  });

  const totalOriginalTokens = rawWords.length;
  const originalWordCounts: Record<string, number> = {};
  rawWords.forEach(w => {
    originalWordCounts[w] = (originalWordCounts[w] || 0) + 1;
  });
  const uniqueOriginalWords = Object.keys(originalWordCounts).length;
  const rawTTR = totalOriginalTokens > 0 
    ? Number(((uniqueOriginalWords / totalOriginalTokens) * 100).toFixed(2)) 
    : 0;

  // Process words through normalization and filtering pipeline
  const filteredWordMap: Record<string, { count: number; variants: Record<string, number> }> = {};
  let totalFilteredTokens = 0;
  let excludedTokensCount = 0;

  rawWords.forEach(originalWord => {
    // 1. Normalization & Prefix Stripping
    let processed = stripWordPrefixes(originalWord, options);
    processed = normalizeOrthography(processed, options);

    // 2. Exclusion Check
    if (isWordExcluded(processed, options)) {
      excludedTokensCount++;
      return;
    }

    // Word passed all filters!
    totalFilteredTokens++;
    if (!filteredWordMap[processed]) {
      filteredWordMap[processed] = { count: 0, variants: {} };
    }
    filteredWordMap[processed].count += 1;
    filteredWordMap[processed].variants[originalWord] = (filteredWordMap[processed].variants[originalWord] || 0) + 1;
  });

  const uniqueFilteredWords = Object.keys(filteredWordMap).length;
  const filteredTTR = totalFilteredTokens > 0
    ? Number(((uniqueFilteredWords / totalFilteredTokens) * 100).toFixed(2))
    : 0;

  const activeTTR = options.ttrCalculationMode === 'filtered' ? filteredTTR : rawTTR;

  // Sort and extract Top Words
  const allFilteredEntries = Object.entries(filteredWordMap).map(([word, data]) => {
    const variantList: MergedVariantInfo[] = Object.entries(data.variants)
      .map(([variant, count]) => ({ variant, count }))
      .sort((a, b) => b.count - a.count);

    return {
      word,
      count: data.count,
      percentage: totalFilteredTokens > 0 ? Number(((data.count / totalFilteredTokens) * 100).toFixed(2)) : 0,
      mergedVariants: variantList.length > 1 ? variantList : undefined,
    };
  });

  if (options.sortBy === 'alphabetical') {
    allFilteredEntries.sort((a, b) => a.word.localeCompare(b.word, 'ar'));
  } else {
    // Frequency descending
    allFilteredEntries.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.word.localeCompare(b.word, 'ar');
    });
  }

  const topWords = allFilteredEntries.slice(0, options.topWordsCount);

  return {
    surahNumber,
    totalOriginalTokens,
    totalFilteredTokens,
    uniqueOriginalWords,
    uniqueFilteredWords,
    rawTTR,
    filteredTTR,
    activeTTR,
    topWords,
    allFilteredWords: allFilteredEntries,
    excludedTokensCount,
  };
}

/**
 * Compute shared / common vocabulary across selected surahs from their full filtered vocabularies
 * (applying maxShared limit ONLY at the final step after intersection, frequency aggregation, and sorting).
 */
export function computeSharedVocabulary(
  surahResults: LexicalAnalysisResult[],
  _surahsMeta: SurahData[],
  maxShared = 10
): { word: string; counts: number[]; percentages: number[]; variantsSummary?: string }[] {
  if (!surahResults || surahResults.length < 2) return [];

  // 1. Obtain full filtered vocabulary per surah (fallback to topWords only for partial synthetic inputs)
  const vocabMaps = surahResults.map(res => {
    const map = new Map<string, WordFrequencyItem>();
    const fullList = res.allFilteredWords ?? res.topWords;
    for (let i = 0; i < fullList.length; i++) {
      const item = fullList[i];
      map.set(item.word, item);
    }
    return map;
  });

  const firstMap = vocabMaps[0];
  const shared: {
    word: string;
    counts: number[];
    percentages: number[];
    variantsSummary?: string;
    totalCount: number;
    minCount: number;
  }[] = [];

  // 2. Intersect across all selected surahs and 3. collect counts, percentages, and variants
  for (const [targetWord, firstItem] of firstMap.entries()) {
    let presentInAll = true;
    for (let i = 1; i < vocabMaps.length; i++) {
      if (!vocabMaps[i].has(targetWord)) {
        presentInAll = false;
        break;
      }
    }
    if (!presentInAll) continue;

    const counts: number[] = [];
    const percentages: number[] = [];
    const allVariants = new Set<string>();
    let totalCount = 0;
    let minCount = Infinity;

    for (let i = 0; i < vocabMaps.length; i++) {
      const match = i === 0 ? firstItem : vocabMaps[i].get(targetWord)!;
      counts.push(match.count);
      percentages.push(match.percentage);
      totalCount += match.count;
      if (match.count < minCount) minCount = match.count;
      if (match.mergedVariants) {
        for (let vIdx = 0; vIdx < match.mergedVariants.length; vIdx++) {
          allVariants.add(match.mergedVariants[vIdx].variant);
        }
      }
    }

    const variantsSummary = allVariants.size > 1 ? Array.from(allVariants).join('، ') : undefined;

    shared.push({
      word: targetWord,
      counts,
      percentages,
      variantsSummary,
      totalCount,
      minCount: minCount === Infinity ? 0 : minCount,
    });
  }

  // 4. Sort intersecting words deterministically (total count desc, min count desc, Arabic alphabetical)
  shared.sort((a, b) => {
    if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
    if (b.minCount !== a.minCount) return b.minCount - a.minCount;
    return a.word.localeCompare(b.word, 'ar');
  });

  // 5. Apply display limit at the very end only
  return shared.slice(0, maxShared).map(({ word, counts, percentages, variantsSummary }) => ({
    word,
    counts,
    percentages,
    variantsSummary,
  }));
}

export interface MatchedUnitDetail {
  tokenIndex: number;
  surface: string;
  clean: string;
  processed: string;
}

export interface MatchedAyahResult {
  ayah: QuranAyah;
  occurrencesCount: number;
  matchedTokenIndices: number[];
  matchedUnits?: MatchedUnitDetail[];
}

export interface FindMatchingAyahsMatchContext {
  wordItem?: Pick<WordFrequencyItem, 'word' | 'mergedVariants' | 'matchedLemmas'>;
  isTargetProcessedKey?: boolean;
}

export function resolveProfileAndWordRulesForMatching(
  profileOrRules?: StatisticalStandardProfile | Partial<WordStatisticalRules>
): { profile: StatisticalStandardProfile; wordRules: WordStatisticalRules } {
  if (!profileOrRules) {
    return {
      profile: BASELINE_STANDARD_PROFILE,
      wordRules: BASELINE_STANDARD_PROFILE.wordRules,
    };
  }
  if ('wordRules' in profileOrRules && profileOrRules.wordRules) {
    const wordRules: WordStatisticalRules = {
      ...DEFAULT_WORD_RULES,
      ...profileOrRules.wordRules,
    };
    return {
      profile: {
        ...(profileOrRules as StatisticalStandardProfile),
        wordRules,
      },
      wordRules,
    };
  }
  const wordRules: WordStatisticalRules = {
    ...DEFAULT_WORD_RULES,
    ...(profileOrRules as Partial<WordStatisticalRules>),
  };
  return {
    profile: {
      ...BASELINE_STANDARD_PROFILE,
      wordRules,
    },
    wordRules,
  };
}

export function resolveEffectiveLexicalOptionsForWordRules(
  options: LexicalFilterOptions | undefined,
  wordRules: WordStatisticalRules
): LexicalFilterOptions {
  const base = options ?? DEFAULT_LEXICAL_OPTIONS;
  return {
    ...base,
    normalizeTaaMarbuta:
      base.normalizeTaaMarbuta || wordRules.normalizeTaaMarbutaToHaaInLexical,
  };
}

export function resolveEffectiveNormLevelForWordRules(
  normLevel: LexicalNormalizationLevel | undefined,
  wordRules: WordStatisticalRules
): LexicalNormalizationLevel {
  return wordRules.lemmatizationEnabled !== false && normLevel === 'L5' ? 'L5' : 'L3';
}

export function normalizeLexicalUnitWithWordRules(
  rawToken: string,
  wordRules: WordStatisticalRules = DEFAULT_WORD_RULES,
  unifyLemmas = false
): { clean: string; lemma: string } {
  if (!rawToken) return { clean: '', lemma: '' };
  const effectiveUnify = unifyLemmas && wordRules.lemmatizationEnabled !== false;

  if (wordRules.stripDiacriticsInLexical) {
    let clean = cleanQuranicWord(rawToken, {
      normalizeAlifs: wordRules.normalizeAlifsInLexical,
    });
    if (!clean) {
      return { clean: '', lemma: '' };
    }
    if (wordRules.normalizeTaaMarbutaToHaaInLexical) {
      clean = clean.replace(/ة/g, 'ه');
    }
    if (!wordRules.preserveStandaloneHamzaInLexical) {
      clean = clean.replace(/ء/g, '');
    }
    clean = clean.trim();
    if (!clean) {
      return { clean: '', lemma: '' };
    }

    let lemma = clean;
    if (effectiveUnify) {
      lemma = toCanonicalLexicalLemma(rawToken, {
        inputStage: 'raw',
        normalizeAlifs: wordRules.normalizeAlifsInLexical,
      });
      if (wordRules.normalizeTaaMarbutaToHaaInLexical) {
        lemma = lemma.replace(/ة/g, 'ه');
      }
      if (!wordRules.preserveStandaloneHamzaInLexical) {
        lemma = lemma.replace(/ء/g, '');
      }
      lemma = lemma.trim() || clean;
    }

    return { clean, lemma };
  }

  let text = rawToken
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/[\u06D6-\u06ED\u0610-\u061A\u06DF-\u06E8\u0640\u06E5\u06E6]/g, '')
    .replace(/[ۥۦ]/g, '')
    .replace(/ے/g, 'ي');

  if (wordRules.normalizeAlifsInLexical) {
    text = text.replace(/\u0671/g, 'ا');
  }
  text = text.replace(/[^\u0621-\u064A\u0671\u064B-\u065F\u0670]/g, '').trim();

  if (wordRules.normalizeTaaMarbutaToHaaInLexical) {
    text = text.replace(/ة/g, 'ه');
  }
  if (!wordRules.preserveStandaloneHamzaInLexical) {
    text = text.replace(/ء/g, '');
  }

  text = text.trim();
  if (!text || !/[\u0621-\u064A\u0671]/.test(text)) {
    return { clean: '', lemma: '' };
  }

  return { clean: text, lemma: text };
}

export function stripWordPrefixesForWordRules(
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
      return current.replace(/^[وفبل][\u064B-\u065F\u0670]*/, m =>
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

function hasVocalizationMarksForLexical(text: string): boolean {
  return /[\u064B-\u065F\u0670\u06EA\u06EC]/.test(
    text.replace(/[\uFEFF\u200B-\u200D\u06D6-\u06E9\u06EB\u06ED\u0640]/g, '')
  );
}

export function normalizeLexicalQueryForWordRules(
  rawText: string,
  wordRules: WordStatisticalRules,
  effectiveOptions: LexicalFilterOptions,
  normLevel: LexicalNormalizationLevel,
  mode: 'corpus' | 'query' = 'query'
): { baseWord: string; processed: string; cleanSurface: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { baseWord: '', processed: '', cleanSurface: '' };
  }

  const effectiveLevel = resolveEffectiveNormLevelForWordRules(normLevel, wordRules);
  let cleanSurface = '';
  let baseWord = '';

  if (mode === 'query' && effectiveLevel === 'L5' && wordRules.stripDiacriticsInLexical) {
    const vocalized = hasVocalizationMarksForLexical(trimmed);
    const l3Surface = normalizeLexicalUnitWithWordRules(trimmed, wordRules, false).clean;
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
      const normalized = normalizeLexicalUnitWithWordRules(trimmed, wordRules, true);
      cleanSurface = normalized.clean;
      baseWord = normalized.lemma;
    }
  } else {
    const normalized = normalizeLexicalUnitWithWordRules(trimmed, wordRules, effectiveLevel === 'L5');
    cleanSurface = normalized.clean;
    baseWord = effectiveLevel === 'L5' ? normalized.lemma : normalized.clean;
  }

  if (!baseWord) {
    return { baseWord: '', processed: '', cleanSurface: '' };
  }

  const stripped = stripWordPrefixesForWordRules(baseWord, effectiveOptions, wordRules);
  const processed = normalizeOrthography(stripped, effectiveOptions);
  return { baseWord, processed, cleanSurface };
}

export function isLexicalTokenExcludedForWordRules(
  processedWord: string,
  options: LexicalFilterOptions,
  wordRules: WordStatisticalRules,
  normLevel: LexicalNormalizationLevel,
  surfaceCleanWord?: string,
  baseWord?: string
): boolean {
  if (!processedWord || processedWord.length < options.minWordLength) {
    return true;
  }

  if (options.customExcludedWords.length > 0) {
    for (let i = 0; i < options.customExcludedWords.length; i++) {
      const { processed: normalizedCustom } = normalizeLexicalQueryForWordRules(
        options.customExcludedWords[i],
        wordRules,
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
    const normalizedSet = getNormalizedStopwordSet(baseSet, options);
    if (normalizedSet.has(processedWord)) {
      return true;
    }
    if (!wordRules.stripDiacriticsInLexical) {
      return false;
    }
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

  const effectiveLevel = resolveEffectiveNormLevelForWordRules(normLevel, wordRules);
  if (
    effectiveLevel === 'L5' &&
    wordRules.stripDiacriticsInLexical &&
    surfaceCleanWord &&
    (baseWord === 'الله' || processedWord === 'الله') &&
    (surfaceCleanWord === 'تالله' || surfaceCleanWord === 'تٱلله')
  ) {
    const preL5Surface = normalizeOrthography(
      stripWordPrefixesForWordRules(surfaceCleanWord, options, wordRules),
      options
    );
    if (isLexicalTokenExcludedForWordRules(preL5Surface, options, wordRules, 'L3')) {
      return true;
    }
  }

  return false;
}

/**
 * Finds exclusively the verses within a surah containing the target word or its merged variants,
 * strictly respecting activeProfile.wordRules, tokenizationStrategy, L3/L5, and LexicalFilterOptions.
 */
export function findMatchingAyahsForWord(
  ayahs: QuranAyah[] | undefined,
  targetWord: string,
  options?: LexicalFilterOptions,
  mergedVariants?: MergedVariantInfo[],
  normalizationLevel: LexicalNormalizationLevel = 'L3',
  matchedLemmas?: string[],
  activeProfileOrWordRules?: StatisticalStandardProfile | Partial<WordStatisticalRules>,
  matchContext?: FindMatchingAyahsMatchContext
): {
  matchingAyahs: MatchedAyahResult[];
  totalOccurrences: number;
} {
  const matchingAyahs: MatchedAyahResult[] = [];
  let totalOccurrences = 0;

  if (!ayahs || ayahs.length === 0 || !targetWord) {
    return { matchingAyahs, totalOccurrences };
  }

  const trimmedTarget = targetWord.trim();
  if (!trimmedTarget) {
    return { matchingAyahs, totalOccurrences };
  }

  const { profile, wordRules } = resolveProfileAndWordRulesForMatching(activeProfileOrWordRules);
  const effectiveLevel = resolveEffectiveNormLevelForWordRules(normalizationLevel, wordRules);
  const effectiveOptions = resolveEffectiveLexicalOptionsForWordRules(options, wordRules);
  const isSplitActive = isAnalyticalSplitActive(profile);
  const isMorphClitics = wordRules.tokenizationStrategy === 'morphological_clitics';

  const wordItem = matchContext?.wordItem;
  const effectiveMergedVariants = mergedVariants ?? wordItem?.mergedVariants;
  const effectiveMatchedLemmas = matchedLemmas ?? wordItem?.matchedLemmas;

  const finalizeDirectLemma = (lemmaInput: string): string => {
    let lemma = toCanonicalLexicalLemma(lemmaInput, {
      inputStage: 'l5',
      normalizeAlifs: wordRules.normalizeAlifsInLexical,
    });
    if (wordRules.normalizeTaaMarbutaToHaaInLexical) {
      lemma = lemma.replace(/ة/g, 'ه');
    }
    if (!wordRules.preserveStandaloneHamzaInLexical) {
      lemma = lemma.replace(/ء/g, '');
    }
    const stripped = stripWordPrefixesForWordRules(lemma, effectiveOptions, wordRules);
    return normalizeOrthography(stripped, effectiveOptions);
  };

  const allowedProcessedKeys = new Set<string>();

  if (effectiveLevel === 'L5') {
    if (effectiveMatchedLemmas && effectiveMatchedLemmas.length > 0) {
      const isProcessedWordItem = Boolean(
        wordItem && (matchContext?.isTargetProcessedKey || trimmedTarget === wordItem.word)
      );
      const isMultiProcessedKeys =
        isProcessedWordItem &&
        matchContext?.isTargetProcessedKey === true &&
        effectiveMatchedLemmas.length > 1 &&
        effectiveMatchedLemmas.some(
          lemmaStr => Boolean(lemmaStr) && finalizeDirectLemma(lemmaStr) !== wordItem!.word
        );

      effectiveMatchedLemmas.forEach(lemmaStr => {
        if (!lemmaStr) return;
        if (isMultiProcessedKeys || (isProcessedWordItem && lemmaStr === wordItem!.word)) {
          allowedProcessedKeys.add(lemmaStr);
        } else {
          const finalized = finalizeDirectLemma(lemmaStr);
          if (finalized) allowedProcessedKeys.add(finalized);
        }
      });
    } else if (wordItem && (matchContext?.isTargetProcessedKey || trimmedTarget === wordItem.word)) {
      allowedProcessedKeys.add(wordItem.word);
    } else {
      const { processed } = normalizeLexicalQueryForWordRules(
        trimmedTarget,
        wordRules,
        effectiveOptions,
        'L5',
        'query'
      );
      if (processed) {
        allowedProcessedKeys.add(processed);
      }
    }
  } else {
    const isSingleBucketKey =
      Boolean(wordItem) &&
      (matchContext?.isTargetProcessedKey || trimmedTarget === wordItem!.word) &&
      (!effectiveMergedVariants || effectiveMergedVariants.length === 0);

    if (isSingleBucketKey && wordItem) {
      allowedProcessedKeys.add(wordItem.word);
    } else if (wordItem && effectiveMergedVariants && effectiveMergedVariants.length > 0) {
      effectiveMergedVariants.forEach(v => {
        if (!v.variant) return;
        const { clean } = normalizeLexicalUnitWithWordRules(v.variant, wordRules, false);
        if (!clean) return;
        const stripped = stripWordPrefixesForWordRules(clean, effectiveOptions, wordRules);
        const processed = normalizeOrthography(stripped, effectiveOptions);
        if (processed) allowedProcessedKeys.add(processed);
      });
      if (allowedProcessedKeys.size === 0 && trimmedTarget === wordItem.word) {
        allowedProcessedKeys.add(wordItem.word);
      }
    } else {
      const { processed } = normalizeLexicalQueryForWordRules(
        trimmedTarget,
        wordRules,
        effectiveOptions,
        'L3',
        'query'
      );
      if (processed) {
        allowedProcessedKeys.add(processed);
      }
      if (effectiveMergedVariants && effectiveMergedVariants.length > 0) {
        effectiveMergedVariants.forEach(v => {
          if (!v.variant) return;
          const { clean } = normalizeLexicalUnitWithWordRules(v.variant, wordRules, false);
          if (!clean) return;
          const stripped = stripWordPrefixesForWordRules(clean, effectiveOptions, wordRules);
          const processedVar = normalizeOrthography(stripped, effectiveOptions);
          if (processedVar) allowedProcessedKeys.add(processedVar);
        });
      }
    }
  }

  if (allowedProcessedKeys.size === 0) {
    return { matchingAyahs, totalOccurrences };
  }

  for (let aIdx = 0; aIdx < ayahs.length; aIdx++) {
    const ayah = ayahs[aIdx];
    const rawText = (ayah.textUthmani || ayah.textSimple || '').trim();
    if (!rawText) continue;

    const wsTokens = rawText.split(/\s+/);
    const matchedIndices: number[] = [];
    const matchedIndicesSet = new Set<number>();
    const matchedUnits: MatchedUnitDetail[] = [];
    let ayahOccurrences = 0;

    for (let wsIdx = 0; wsIdx < wsTokens.length; wsIdx++) {
      const rawWsToken = wsTokens[wsIdx];
      if (!rawWsToken || !isGenuineArabicWordToken(rawWsToken)) {
        continue;
      }

      const units = isSplitActive
        ? tokenizeStatisticalUnitsDetailed(rawWsToken, profile)
        : [{ text: rawWsToken, isDetachedPrefix: false }];

      for (let uIdx = 0; uIdx < units.length; uIdx++) {
        const unit = units[uIdx];
        if (unit.isDetachedPrefix && isMorphClitics) {
          continue;
        }

        const { clean, lemma } = normalizeLexicalUnitWithWordRules(
          unit.text,
          wordRules,
          effectiveLevel === 'L5'
        );
        const baseWord = effectiveLevel === 'L5' ? lemma : clean;
        if (!clean || !baseWord) continue;

        const stripped = stripWordPrefixesForWordRules(baseWord, effectiveOptions, wordRules);
        const processed = normalizeOrthography(stripped, effectiveOptions);

        if (
          isLexicalTokenExcludedForWordRules(
            processed,
            effectiveOptions,
            wordRules,
            effectiveLevel,
            clean,
            baseWord
          )
        ) {
          continue;
        }

        if (allowedProcessedKeys.has(processed)) {
          if (!matchedIndicesSet.has(wsIdx)) {
            matchedIndicesSet.add(wsIdx);
            matchedIndices.push(wsIdx);
          }
          matchedUnits.push({
            tokenIndex: wsIdx,
            surface: unit.text,
            clean,
            processed,
          });
          ayahOccurrences++;
        }
      }
    }

    if (ayahOccurrences > 0) {
      matchingAyahs.push({
        ayah,
        occurrencesCount: ayahOccurrences,
        matchedTokenIndices: matchedIndices,
        matchedUnits,
      });
      totalOccurrences += ayahOccurrences;
    }
  }

  return {
    matchingAyahs,
    totalOccurrences,
  };
}

// =========================================================================
// مقاييس التنوع المعجمي المعتمدة (HD-D, MTLD, Shannon Entropy, Hapax_V)
// =========================================================================

export type LexicalNormalizationLevel = 'L3' | 'L5';

export interface MTLDResult {
  mtld: number | null;
  forward: number | null;
  backward: number | null;
  completedForward: number;
  completedBackward: number;
  isEligible: boolean;
}

export interface EntropyAndHapaxResult {
  totalTokens: number;
  uniqueTypes: number;
  entropyBits: number;
  hapaxCount: number;
  /** نسبة الفرائد إلى المفردات الفريدة (V1 / V × 100) — المؤشر المعتمد لذيل التوزيع */
  hapaxOverTypesPct: number;
  /** نسبة الفرائد إلى إجمالي التوكنات (V1 / N × 100) — مؤشر ثانوي مسمّى بوضوح */
  hapaxOverTokensPct: number;
}

/**
 * استخراج توكنات السورة وفق مستوى التطبيع الصريح:
 * - L3 (الافتراضي): التنظيف القياسي الإملائي (cleanQuranicWord) دون تجريد السوابق أو دمج الأدوات.
 * - L5 (اختياري صريح): التوحيد المعجمي المحدود (toCanonicalLexicalLemma) للفظ الجلالة وأدوات الربط والإشارة.
 */
export function tokenizeSurahCorpus(
  corpusSurah: QuranSurahCorpus | undefined,
  level: LexicalNormalizationLevel = 'L3'
): string[] {
  if (!corpusSurah || !Array.isArray(corpusSurah.ayahs)) return [];
  const tokens: string[] = [];
  for (let i = 0; i < corpusSurah.ayahs.length; i++) {
    const ayah = corpusSurah.ayahs[i];
    const text = (ayah.textUthmani || ayah.textSimple || '').trim();
    if (!text) continue;
    const rawParts = text.split(/\s+/);
    for (let j = 0; j < rawParts.length; j++) {
      const rawToken = rawParts[j];
      const cleaned = cleanArabicWord(rawToken);
      if (!cleaned) continue;
      tokens.push(level === 'L5' ? toCanonicalLexicalLemma(rawToken, { inputStage: 'raw' }) : cleaned);
    }
  }
  return tokens;
}

/**
 * حساب مؤشر التنوع المعجمي فوق الهندسي HD-D (McCarthy & Jarvis, 2010):
 * HD-D(m) = (1/m) * Σ [ 1 - C(N - f_w, m) / C(N, m) ] * 100
 * يُرجع null إذا كان N < m (الوحدة النصية أقصر من حجم العينة المرجعية).
 */
export function computeHDD(
  freqSource: Map<string, number> | Record<string, number>,
  totalTokens: number,
  sampleSize: number = 42
): number | null {
  if (!Number.isFinite(totalTokens) || totalTokens <= 0 || sampleSize <= 0 || totalTokens < sampleSize) {
    return null;
  }

  const counts = freqSource instanceof Map
    ? Array.from(freqSource.values())
    : Object.values(freqSource);

  let expectedUnique = 0;
  for (let i = 0; i < counts.length; i++) {
    const f = counts[i];
    if (!Number.isFinite(f) || f <= 0) continue;

    const rem = totalTokens - f;
    let pZero = 0;
    if (rem >= sampleSize) {
      let ratio = 1;
      for (let t = 0; t < sampleSize; t++) {
        ratio *= (rem - t) / (totalTokens - t);
      }
      pZero = ratio;
    }
    expectedUnique += 1 - pZero;
  }

  return (expectedUnique / sampleSize) * 100;
}

/**
 * حساب MTLD ثنائي الاتجاه (عتبة θ = 0.72):
 * - الفحص الأمامي ثم الخلفي بتراكم المقاطع حتى TTR_seg <= θ.
 * - العامل المتبقي: F_rem = (1 - (V_rem / L_rem)) / (1 - θ) إذا كان V_rem < L_rem، وإلا 0.
 * - سياسة عدم الأهلية: إذا لم يكتمل عامل واحد على الأقل في كل من الاتجاهين، يُرجع mtld = null.
 */
export function computeMTLD(
  tokens: string[],
  threshold: number = 0.72
): MTLDResult {
  const n = tokens.length;
  if (n === 0 || threshold <= 0 || threshold >= 1) {
    return {
      mtld: null,
      forward: null,
      backward: null,
      completedForward: 0,
      completedBackward: 0,
      isEligible: false,
    };
  }

  const scanDirection = (reverse: boolean): { value: number | null; completed: number } => {
    let completed = 0;
    let segLen = 0;
    const segTypes = new Set<string>();

    for (let idx = 0; idx < n; idx++) {
      const token = tokens[reverse ? n - 1 - idx : idx];
      segLen += 1;
      segTypes.add(token);
      if (segTypes.size / segLen <= threshold) {
        completed += 1;
        segLen = 0;
        segTypes.clear();
      }
    }

    let remFactor = 0;
    if (segLen > 0) {
      const remTTR = segTypes.size / segLen;
      remFactor = remTTR < 1 ? (1 - remTTR) / (1 - threshold) : 0;
    }

    const totalFactors = completed + remFactor;
    return {
      value: totalFactors > 0 ? n / totalFactors : null,
      completed,
    };
  };

  const fwd = scanDirection(false);
  const bwd = scanDirection(true);
  const isEligible =
    fwd.completed >= 1 &&
    bwd.completed >= 1 &&
    fwd.value !== null &&
    bwd.value !== null;

  return {
    mtld: isEligible ? (fwd.value! + bwd.value!) / 2 : null,
    forward: fwd.value,
    backward: bwd.value,
    completedForward: fwd.completed,
    completedBackward: bwd.completed,
    isEligible,
  };
}

/**
 * حساب إنتروبيا شانون المعجمية (بالبت) ونسبة الفرائد Hapax_V% (V1/V) و Hapax_N% (V1/N).
 */
export function computeLexicalEntropyAndHapax(
  freqSource: Map<string, number> | Record<string, number>,
  totalTokens: number
): EntropyAndHapaxResult {
  if (!Number.isFinite(totalTokens) || totalTokens <= 0) {
    return {
      totalTokens: 0,
      uniqueTypes: 0,
      entropyBits: 0,
      hapaxCount: 0,
      hapaxOverTypesPct: 0,
      hapaxOverTokensPct: 0,
    };
  }

  const counts = freqSource instanceof Map
    ? Array.from(freqSource.values())
    : Object.values(freqSource);

  let entropyBits = 0;
  let hapaxCount = 0;
  let uniqueTypes = 0;

  for (let i = 0; i < counts.length; i++) {
    const c = counts[i];
    if (!Number.isFinite(c) || c <= 0) continue;
    uniqueTypes += 1;
    if (c === 1) hapaxCount += 1;
    const p = c / totalTokens;
    entropyBits -= p * Math.log2(p);
  }

  return {
    totalTokens,
    uniqueTypes,
    entropyBits,
    hapaxCount,
    hapaxOverTypesPct: uniqueTypes > 0 ? (hapaxCount / uniqueTypes) * 100 : 0,
    hapaxOverTokensPct: (hapaxCount / totalTokens) * 100,
  };
}

