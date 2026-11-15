/**
 * Quranic Lexical Analysis and Custom Filtering Engine
 * Provides granular user-controlled filtering, normalization, and stopword exclusion
 * for Surah Lexical Comparison and Vocabulary Diversity (TTR).
 */

import { QuranAyah, QuranSurahCorpus, SurahData } from '../types';
import {
  cleanQuranicWord,
  toCanonicalLexicalLemma,
} from './arabic';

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
  'و', 'ف', 'ثم', 'أو', 'أم', 'بل', 'لكن', 'لا', 'إما', 'حيث', 'حيثما'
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
  'الذي', 'الذى', 'التي', 'التى', 'اللذان', 'اللتان', 'الذين', 'اللاتي', 'اللاتى', 'اللواتي', 'اللواتى', 'الأولى', 'الاولى', 'الاولى'
]);

// كلمات أصلية تبدأ بالواو أو الفاء أو الباء أو اللام ويجب الحفاظ عليها من الحذف الخاطئ
const INTRINSIC_WAW_WORDS = new Set([
  'ويل', 'وقت', 'وجه', 'وجوه', 'وحي', 'وحى', 'واد', 'وادي', 'وادى', 'وزن', 'ورق', 'ورد', 'وسط', 'وسع', 
  'وتر', 'وجد', 'واحد', 'واحدة', 'والد', 'والدة', 'ولد', 'ولدا', 'وعد', 'وعيد', 'وقود', 
  'وراء', 'وفاقا', 'وثاق', 'وثقى', 'وثقي', 'وزر', 'وزير', 'وقار', 'وقارا', 'وعظ', 'وعظة', 'وهن', 'وهب', 'وهاب'
]);

const INTRINSIC_FA_WORDS = new Set([
  'في', 'فى', 'فوق', 'فم', 'فمه', 'فلق', 'فوز', 'فائز', 'فاسق', 'فاسقين', 'فرعون', 'فرد', 
  'فردوس', 'فرات', 'فلك', 'فلكا', 'فئة', 'فئه', 'فئتين', 'فوج', 'فصل', 'فضة', 'فضه', 'فضل', 'فجر', 'فتح'
]);

const INTRINSIC_BA_WORDS = new Set([
  'بين', 'بيت', 'بيوت', 'باب', 'أبواب', 'بحر', 'بحار', 'بعث', 'بعض', 'بعد', 'بصر', 
  'بصير', 'بطن', 'بطون', 'بشر', 'بشير', 'بل', 'بلد', 'بلدة', 'بني', 'بنين', 'بنت', 
  'بنات', 'بأس', 'بئر', 'بطل', 'بكر', 'بكرة', 'بر', 'برهان', 'براءة', 'بروج', 'برد', 'بردا', 'برق',
  'بعل', 'بعلا', 'بعلى', 'بعلي', 'بعلها', 'بعولتهن', 'بعيد', 'بعيدا', 'بغتة', 'بغيا', 'بغل', 'بغال', 'بضع', 'بضاعة', 'بخل', 'بخلوا'
]);

const INTRINSIC_LAM_WORDS = new Set([
  'لا', 'لو', 'لم', 'لن', 'لما', 'لولا', 'لوما', 'لدن', 'لكن', 'لكنه', 'ليس', 'ليل', 'ليلة', 'ليلا', 'لوح', 'لوط', 'لحم', 
  'لحية', 'لباس', 'لبن', 'لسان', 'لهب', 'لقمان', 'لؤلؤ', 'لظى',
  'لعل', 'لعلي', 'لعلى', 'لعلهم', 'لعلك', 'لعلكم', 'لعلنا', 'لعله', 'لعلها',
  'لدى', 'لديه', 'لديهم', 'لدينا', 'لماذا', 'لهو', 'لغو', 'لحاف', 'لمزة', 'لمز'
]);

// كلمات مصانة من تجريد "الـ" لأن الألف واللام فيها أصلية من جذر الكلمة أو علم خاص
const PROTECTED_FROM_AL = new Set([
  'الله', 'إله', 'الذي', 'التي', 'الذين', 'اللاتي', 'اللواتي', 'اللوائي', 'الأولى', 'الآن',
  'العلى', 'العلىٰ', 'العليا', 'الأعلى', 'الأعلىٰ', 'الأعلون', 'الأعلين',
  'اليسع', 'إلياس', 'اللات', 'العزى'
]);

/**
 * تنظيف وتحويل الكلمة من الرسم العثماني إلى الإملاء القياسي الحديث الصرف.
 * يعتمد على cleanQuranicWord لمعالجة الألف الخنجرية وهمزة الوصل والواوات العثمانية
 * دون المساس ببنية الكلمة أو جذرها.
 */
export function cleanArabicWord(word: string): string {
  if (!word) return '';
  return cleanQuranicWord(word);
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
    if (!INTRINSIC_WAW_WORDS.has(current)) {
      current = candidate;
    }
  }

  // 2. Strip 'ف' prefix
  if (options.stripFaPrefix && current.startsWith('ف') && current.length >= 3) {
    const candidate = current.slice(1);
    if (!INTRINSIC_FA_WORDS.has(current)) {
      current = candidate;
    }
  }

  // 3. Strip 'ب' prefix
  if (options.stripBaPrefix && current.startsWith('ب') && current.length >= 3) {
    const candidate = current.slice(1);
    if (!INTRINSIC_BA_WORDS.has(current)) {
      current = candidate;
    }
  }

  // 4. Strip 'ل' prefix (مع مراعاة إدغام لام الجر في أل التعريف: مثل للناس -> ناس أو الناس، للنساء -> نساء أو النساء)
  if (options.stripLamPrefix && current.startsWith('لل') && current.length >= 4) {
    if (options.stripAlPrefix) {
      current = current.slice(2);
    } else {
      current = 'ال' + current.slice(2);
    }
  } else if (options.stripLamPrefix && current.startsWith('ل') && current.length >= 3) {
    if (current === 'لله') {
      current = 'الله';
    } else {
      const candidate = current.slice(1);
      if (!INTRINSIC_LAM_WORDS.has(current)) {
        current = candidate;
      }
    }
  }

  // 5. Strip 'ال' prefix
  if (options.stripAlPrefix && current.startsWith('ال') && current.length >= 4) {
    if (!PROTECTED_FROM_AL.has(current)) {
      current = current.slice(2);
    }
  }

  return current;
}

/**
 * Determine whether a processed word should be excluded based on active options
 */
export function isWordExcluded(word: string, options: LexicalFilterOptions): boolean {
  if (!word || word.length < options.minWordLength) {
    return true;
  }

  // Check custom user excluded words
  if (options.customExcludedWords.length > 0) {
    const cleanCustom = options.customExcludedWords.map(w => cleanArabicWord(w).trim());
    if (cleanCustom.includes(word)) {
      return true;
    }
  }

  // Check Prepositions
  if (options.excludePrepositions && ARABIC_PREPOSITIONS.has(word)) {
    return true;
  }

  // Check Conjunctions
  if (options.excludeConjunctions && ARABIC_CONJUNCTIONS.has(word)) {
    return true;
  }

  // Check Particles
  if (options.excludeParticles && ARABIC_PARTICLES.has(word)) {
    return true;
  }

  // Check Pronouns and Relatives
  if (options.excludePronounsAndNouns && ARABIC_PRONOUNS_AND_RELATIVES.has(word)) {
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
    excludedTokensCount,
  };
}

/**
 * Compute shared / common vocabulary across selected surahs given their analysis results.
 */
export function computeSharedVocabulary(
  surahResults: LexicalAnalysisResult[],
  surahsMeta: SurahData[],
  maxShared = 10
): { word: string; counts: number[]; percentages: number[]; variantsSummary?: string }[] {
  if (surahResults.length < 2) return [];

  const firstTop = surahResults[0].topWords;
  const shared: { word: string; counts: number[]; percentages: number[]; variantsSummary?: string }[] = [];

  firstTop.forEach(item => {
    const targetWord = item.word;
    const presentInAll = surahResults.every(res => 
      res.topWords.some(w => w.word === targetWord)
    );

    if (presentInAll) {
      const counts = surahResults.map(res => {
        const match = res.topWords.find(w => w.word === targetWord);
        return match ? match.count : 0;
      });
      const percentages = surahResults.map(res => {
        const match = res.topWords.find(w => w.word === targetWord);
        return match ? match.percentage : 0;
      });

      // Check if any surah has merged variants
      const allVariants = new Set<string>();
      surahResults.forEach(res => {
        const match = res.topWords.find(w => w.word === targetWord);
        if (match && match.mergedVariants) {
          match.mergedVariants.forEach(v => allVariants.add(v.variant));
        }
      });

      const variantsSummary = allVariants.size > 1 ? Array.from(allVariants).join('، ') : undefined;

      shared.push({
        word: targetWord,
        counts,
        percentages,
        variantsSummary,
      });
    }
  });

  return shared.slice(0, maxShared);
}

export interface MatchedAyahResult {
  ayah: QuranAyah;
  occurrencesCount: number;
  matchedTokenIndices: number[];
}

/**
 * Finds exclusively the verses within a surah containing the target word or its merged variants.
 * Strictly filters out verses that do NOT contain the word.
 */
export function findMatchingAyahsForWord(
  ayahs: QuranAyah[] | undefined,
  targetWord: string,
  options?: LexicalFilterOptions,
  mergedVariants?: MergedVariantInfo[],
  normalizationLevel: LexicalNormalizationLevel = 'L3',
  matchedLemmas?: string[]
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

  // مسار L5 الصريح: المقارنة تتم حصراً بين مفاتيح L5 المحسوبة من التوكنات الخام المشكولة
  // دون الخلط مع مفاتيح L3 السطحية أو إعادة تأويل مفتاح L5 غير المشكول
  if (normalizationLevel === 'L5') {
    const hasVocalizationMarks = (text: string) =>
      /[\u064B-\u065F\u0670\u06EA\u06EC]/.test(
        text.replace(/[\uFEFF\u200B-\u200D\u06D6-\u06E9\u06EB\u06ED\u0640]/g, '')
      );
    const finalizeL5 = (lemma: string): string =>
      options ? normalizeOrthography(stripWordPrefixes(lemma, options), options) : lemma;

    const targetStage = hasVocalizationMarks(trimmedTarget) ? 'raw' : 'l5';
    const targetL5 = finalizeL5(
      toCanonicalLexicalLemma(trimmedTarget, { inputStage: targetStage })
    );
    if (!targetL5) {
      return { matchingAyahs, totalOccurrences };
    }

    const allowedL5Set = new Set<string>(
      matchedLemmas && matchedLemmas.length > 0
        ? matchedLemmas.map(l => finalizeL5(toCanonicalLexicalLemma(l, { inputStage: 'l5' })))
        : [targetL5]
    );

    const isYaaCompatible = (a: string, b: string): boolean => {
      if (a === b) return true;
      if (a === 'على' || b === 'على' || a === 'علي' || b === 'علي') return false;
      return a.replace(/ى$/g, 'ي') === b.replace(/ى$/g, 'ي');
    };

    ayahs.forEach(ayah => {
      const tokens = (ayah.textUthmani || ayah.textSimple || '').trim().split(/\s+/);
      const matchedIndices: number[] = [];
      let ayahOccurrences = 0;

      tokens.forEach((rawToken, idx) => {
        if (!rawToken) return;
        const stdWord = cleanArabicWord(rawToken);
        if (!stdWord) return;

        const tokenL5 = finalizeL5(toCanonicalLexicalLemma(rawToken, { inputStage: 'raw' }));
        if (!tokenL5) return;

        let isMatch = allowedL5Set.has(tokenL5);
        if (!isMatch) {
          for (const allowed of allowedL5Set) {
            if (isYaaCompatible(tokenL5, allowed)) {
              isMatch = true;
              break;
            }
          }
        }

        if (isMatch) {
          matchedIndices.push(idx);
          ayahOccurrences++;
        }
      });

      if (ayahOccurrences > 0) {
        matchingAyahs.push({
          ayah,
          occurrencesCount: ayahOccurrences,
          matchedTokenIndices: matchedIndices,
        });
        totalOccurrences += ayahOccurrences;
      }
    });

    return {
      matchingAyahs,
      totalOccurrences,
    };
  }

  const cleanTarget = cleanArabicWord(trimmedTarget);
  if (!cleanTarget) {
    return { matchingAyahs, totalOccurrences };
  }

  // Pre-compute lookup sets for surface variants (L3 surface level only)
  const variantSet = new Set<string>();

  const addVariants = (w: string) => {
    if (!w) return;
    variantSet.add(w);
    const cleaned = cleanArabicWord(w);
    if (cleaned) {
      variantSet.add(cleaned);
      // Uthmani Dotless Yaa (ى) vs Modern Dotted Yaa (ي) compatibility:
      variantSet.add(cleaned.replace(/ى/g, 'ي'));
      variantSet.add(cleaned.replace(/ي/g, 'ى'));
      variantSet.add(cleaned.replace(/ى$/g, 'ي'));
      variantSet.add(cleaned.replace(/ي$/g, 'ى'));
      // Alef Hamza variants (إ, أ, آ ↔ ا)
      if (cleaned.startsWith('ا') || cleaned.startsWith('إ') || cleaned.startsWith('أ') || cleaned.startsWith('آ')) {
        const rest = cleaned.slice(1);
        ['ا', 'إ', 'أ', 'آ'].forEach(alef => {
          variantSet.add(alef + rest);
          variantSet.add(alef + rest.replace(/ى/g, 'ي'));
          variantSet.add(alef + rest.replace(/ي/g, 'ى'));
        });
      }
      if (options?.normalizeTaaMarbuta) {
        variantSet.add(cleaned.replace(/ة/g, 'ه'));
        variantSet.add(cleaned.replace(/ه$/g, 'ة'));
      }
    }
  };

  addVariants(targetWord);
  addVariants(cleanTarget);

  if (mergedVariants && mergedVariants.length > 0) {
    mergedVariants.forEach(v => {
      addVariants(v.variant);
    });
  }

  // Normalized form of the target according to current lexical options
  const normalizedTarget = options 
    ? normalizeOrthography(stripWordPrefixes(cleanTarget, options), options)
    : cleanTarget;

  ayahs.forEach(ayah => {
    // ALWAYS use the exact same canonical token stream as rendered in the UI
    const tokens = (ayah.textUthmani || ayah.textSimple || '').trim().split(/\s+/);
    const matchedIndices: number[] = [];
    let ayahOccurrences = 0;

    tokens.forEach((rawToken, idx) => {
      if (!rawToken) return;
      const stdWord = cleanArabicWord(rawToken);
      if (!stdWord) return; // Skip punctuation, waqf symbols, or non-letter tokens

      // حماية صارمة لمنع التداخل والخلط بين الكلمات (Strict Tokenization Boundaries):
      if (cleanTarget === 'على' || cleanTarget.replace(/ى/g, 'ي') === 'علي') {
        if (
          stdWord === 'العلى' || stdWord === 'العليا' || stdWord === 'الاعلى' || stdWord === 'الأعلى' ||
          stdWord === 'لعلى' || stdWord === 'لعلي' || stdWord.startsWith('لعل') ||
          stdWord.startsWith('عليم') || stdWord.startsWith('عليهم') || stdWord.startsWith('عليكم') ||
          stdWord === 'علانية' || stdWord === 'علوا' || stdWord === 'علو'
        ) {
          return;
        }
      }

      if (cleanTarget === 'نساء' || cleanTarget === 'النساء') {
        if (
          stdWord.includes('انسان') || stdWord.includes('إنسان') ||
          stdWord.startsWith('ينس') || stdWord.startsWith('ننس')
        ) {
          return;
        }
      }

      let isMatch = false;

      // 1. If mergedVariants is provided (from analyzeSurahLexicon), match against the known variants
      if (mergedVariants && mergedVariants.length > 0) {
        if (
          variantSet.has(stdWord) ||
          variantSet.has(rawToken) ||
          variantSet.has(stdWord.replace(/ى/g, 'ي')) ||
          variantSet.has(stdWord.replace(/ي/g, 'ى')) ||
          variantSet.has(stdWord.replace(/ى$/g, 'ي')) ||
          variantSet.has(stdWord.replace(/ي$/g, 'ى')) ||
          (options?.normalizeTaaMarbuta && (
            variantSet.has(stdWord.replace(/ة/g, 'ه')) ||
            variantSet.has(stdWord.replace(/ه$/g, 'ة'))
          )) ||
          stdWord === cleanTarget ||
          stdWord === targetWord ||
          stdWord.replace(/ى/g, 'ي') === cleanTarget.replace(/ى/g, 'ي')
        ) {
          isMatch = true;
        }
      } else {
        // Direct or variant match in L3 mode (no implicit L5 lemma expansion)
        if (
          stdWord === cleanTarget ||
          stdWord === targetWord ||
          variantSet.has(stdWord) ||
          variantSet.has(stdWord.replace(/ى/g, 'ي')) ||
          variantSet.has(stdWord.replace(/ي/g, 'ى')) ||
          stdWord.replace(/ى/g, 'ي') === cleanTarget.replace(/ى/g, 'ي') ||
          stdWord.replace(/ي/g, 'ى') === cleanTarget.replace(/ي/g, 'ى') ||
          stdWord.replace(/ى$/g, 'ي') === cleanTarget.replace(/ى$/g, 'ي') ||
          stdWord.replace(/ي$/g, 'ى') === cleanTarget.replace(/ي$/g, 'ى') ||
          stdWord.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي') === cleanTarget.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي') ||
          (options?.normalizeTaaMarbuta && (
            stdWord.replace(/ة/g, 'ه') === cleanTarget.replace(/ة/g, 'ه') ||
            stdWord.replace(/ه$/g, 'ة') === cleanTarget.replace(/ه$/g, 'ة')
          ))
        ) {
          isMatch = true;
        }

        // 2. Normalized pipeline match (prefix stripping + orthography options)
        if (!isMatch && options) {
          const stripped = stripWordPrefixes(stdWord, options);
          const processed = normalizeOrthography(stripped, options);

          if (
            processed === normalizedTarget ||
            processed === cleanTarget ||
            processed.replace(/ى/g, 'ي') === normalizedTarget.replace(/ى/g, 'ي') ||
            processed.replace(/ى/g, 'ي') === cleanTarget.replace(/ى/g, 'ي') ||
            processed.replace(/ى$/g, 'ي') === normalizedTarget.replace(/ى$/g, 'ي') ||
            processed.replace(/ى$/g, 'ي') === cleanTarget.replace(/ى$/g, 'ي') ||
            (options.normalizeTaaMarbuta && (
              processed.replace(/ة/g, 'ه') === normalizedTarget.replace(/ة/g, 'ه')
            ))
          ) {
            isMatch = true;
          } else if (options.normalizeAlef) {
            const alefProcessed = processed.replace(/[إأآٱ]/g, 'ا');
            const alefTarget = normalizedTarget.replace(/[إأآٱ]/g, 'ا');
            if (alefProcessed === alefTarget) {
              isMatch = true;
            }
          }
        }
      }

      if (isMatch) {
        matchedIndices.push(idx);
        ayahOccurrences++;
      }
    });

    // STRICT CONSTRAINT: Only include this ayah if the word actually appears in it!
    if (ayahOccurrences > 0) {
      matchingAyahs.push({
        ayah,
        occurrencesCount: ayahOccurrences,
        matchedTokenIndices: matchedIndices,
      });
      totalOccurrences += ayahOccurrences;
    }
  });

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

