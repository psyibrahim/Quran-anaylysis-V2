import { QuranLocation, DiffToken, LocationDiffAnalysis, DiffTokenStatus } from '../types/mutashabihat';
import { cleanQuranicWord } from './arabic';

/**
 * الطبقة الثانية: التطبيع المحافظ (Conservative Normalization)
 * المفتاح المعتمد للمقارنة النصية الدقيقة ومحاذاة التوكنات (LCS Diffing)
 * 
 * القواعد الصارمة:
 * 1. الحفاظ الصارم على هوية التاء المربوطة (ة) ومنع تحويلها إلى هاء (ه).
 * 2. الحفاظ الصارم على تمييز صور الهمزات (ء، أ، إ، آ، ؤ، ئ) لمنع مساواة كان بكأن وبدا ببدأ وسئل بسيل.
 * 3. الحفاظ على الفرق بين الألف المقصورة (ى) والياء (ي).
 * 4. إزالة الكشيدة/التطويل (\u0640).
 * 5. معالجة الهمزة العثمانية المركبة فوق الكشيدة أو النبرة (ـ\u0654 -> ئ).
 * 6. معالجة الألف الخنجرية (\u0670): على الياء/المقصورة تؤكد المقصورة دون تكرار (موسىٰ -> موسى)، وفي وسط الكلمة تعيد الألف المعجمية (كِتَٰب -> كتاب، ٱلصَّٰبِـِٔينَ -> الصابئين).
 * 7. تحويل همزة الوصل (\u0671) إلى ألف مجردة (ا).
 * 8. تجريد التشكيل والرموز المصحفية والتنوين وعلامات الوقف والضبط.
 */
export function normalizeTokenConservative(token: string): string {
  if (!token) return '';
  return token
    .replace(/[\uFEFF\u200B-\u200D]/g, '')
    .replace(/[ۖۗۚۛۜ۝۞۩]/g, '')
    .replace(/[.,/#!$%^&*;:{}=\-_~()؟،؛«»"'\uFD3E\uFD3F]/g, '')
    // معالجة الهمزة المركبة فوق الكشيدة العثمانية إلى همزة على نبرة
    .replace(/ـ\u0654/g, 'ئ')
    // إزالة الكشيدة والتطويل
    .replace(/\u0640/g, '')
    // الألف الخنجرية على الياء أو الألف المقصورة تؤكد بقاء المقصورة
    .replace(/([ىي])\u0670/g, '$1')
    // الألف الخنجرية في متن الكلمات لتمثيل الألف المعجمية الصحيحة
    .replace(/\u0670/g, 'ا')
    // همزة الوصل
    .replace(/\u0671/g, 'ا')
    // تجريد حركات التشكيل والتنوين وعلامات الضبط المصحفي
    .replace(/[\u064B-\u065F\u06D6-\u06ED\u08F0-\u08FF\uFE70-\uFEFF\u0610-\u061A]/g, '')
    .trim();
}

/**
 * الطبقة الثالثة: التطبيع الموسع (Expanded Search Normalization)
 * مخصصة حصراً لعمليات البحث والاستكشاف الميسر، ولا تستخدم بمفردها لإثبات تطابق لفظي
 */
export function normalizeTokenExpanded(token: string): { normalized: string; transformations: string[] } {
  if (!token) return { normalized: '', transformations: [] };
  const conservative = normalizeTokenConservative(token);
  const transformations: string[] = [];
  let exp = conservative;

  // 1. توحيد التاء المربوطة بالهاء
  if (exp.includes('ة')) {
    exp = exp.replace(/ة/g, 'ه');
    transformations.push('توحيد التاء المربوطة بالهاء (ة -> ه)');
  }

  // 2. توحيد سائر أشكال الهمزات
  if (/[أإآءؤئ]/.test(exp)) {
    exp = exp
      .replace(/[أإآء]/g, 'ا')
      .replace(/ئ/g, 'ي')
      .replace(/ؤ/g, 'و');
    transformations.push('توحيد صور الهمزات للألف والياء والواو');
  }

  // 3. توحيد الألف المقصورة والياء
  if (exp.includes('ى')) {
    exp = exp.replace(/ى/g, 'ي');
    transformations.push('توحيد الألف المقصورة والياء (ى -> ي)');
  }

  return { normalized: exp.trim(), transformations };
}

/**
 * مفتاح المقارنة الأساسي المعتمد في المنظومة - مرتبط مباشرة بطبقة التطبيع المحافظ
 */
export function normalizeTokenForComparison(token: string): string {
  return normalizeTokenConservative(token);
}

/**
 * Split Uthmani text into words while keeping authentic Quranic glyphs
 */
export function tokenizeQuranText(text: string): string[] {
  if (!text) return [];
  return text.trim().split(/\s+/).filter(Boolean);
}

/**
 * Standard Longest Common Subsequence (LCS) table between two string arrays
 */
function computeLCS(tokensA: string[], tokensB: string[]): number[][] {
  const m = tokensA.length;
  const n = tokensB.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    const normA = normalizeTokenForComparison(tokensA[i - 1]);
    for (let j = 1; j <= n; j++) {
      const normB = normalizeTokenForComparison(tokensB[j - 1]);
      if (normA === normB && normA.length > 0) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }
  return dp;
}

/**
 * Pairwise alignment between two Quranic locations
 */
export function comparePairLocations(
  locA: QuranLocation,
  locB: QuranLocation
): {
  tokensA: DiffToken[];
  tokensB: DiffToken[];
  sharedPhrases: string[];
  differences: Array<{ wordA?: string; wordB?: string; type: DiffTokenStatus; index: number }>;
} {
  const wordsA = tokenizeQuranText(locA.textUthmani);
  const wordsB = tokenizeQuranText(locB.textUthmani);

  const dp = computeLCS(wordsA, wordsB);
  let i = wordsA.length;
  let j = wordsB.length;

  const resultA: DiffToken[] = [];
  const resultB: DiffToken[] = [];
  const diffs: Array<{ wordA?: string; wordB?: string; type: DiffTokenStatus; index: number }> = [];

  // Backtrack from end to start
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && normalizeTokenForComparison(wordsA[i - 1]) === normalizeTokenForComparison(wordsB[j - 1])) {
      resultA.unshift({
        text: wordsA[i - 1],
        normalized: normalizeTokenForComparison(wordsA[i - 1]),
        status: 'shared',
        tokenIndex: i - 1,
        symbolTag: '='
      });
      resultB.unshift({
        text: wordsB[j - 1],
        normalized: normalizeTokenForComparison(wordsB[j - 1]),
        status: 'shared',
        tokenIndex: j - 1,
        symbolTag: '='
      });
      i--;
      j--;
    } else if (i > 0 && j > 0 && dp[i - 1][j - 1] >= dp[i - 1][j] && dp[i - 1][j - 1] >= dp[i][j - 1]) {
      // Direct word substitution
      const tokenA = wordsA[i - 1];
      const tokenB = wordsB[j - 1];
      resultA.unshift({
        text: tokenA,
        normalized: normalizeTokenForComparison(tokenA),
        status: 'substituted',
        tokenIndex: i - 1,
        partnerWord: tokenB,
        symbolTag: '≠'
      });
      resultB.unshift({
        text: tokenB,
        normalized: normalizeTokenForComparison(tokenB),
        status: 'substituted',
        tokenIndex: j - 1,
        partnerWord: tokenA,
        symbolTag: '≠'
      });
      diffs.unshift({ wordA: tokenA, wordB: tokenB, type: 'substituted', index: i - 1 });
      i--;
      j--;
    } else if (i > 0 && (j === 0 || dp[i - 1][j] >= dp[i][j - 1])) {
      // Word added in A (or missing in B)
      const tokenA = wordsA[i - 1];
      resultA.unshift({
        text: tokenA,
        normalized: normalizeTokenForComparison(tokenA),
        status: 'added',
        tokenIndex: i - 1,
        symbolTag: '+'
      });
      diffs.unshift({ wordA: tokenA, type: 'added', index: i - 1 });
      i--;
    } else if (j > 0) {
      // Word added in B (or missing in A)
      const tokenB = wordsB[j - 1];
      resultB.unshift({
        text: tokenB,
        normalized: normalizeTokenForComparison(tokenB),
        status: 'added',
        tokenIndex: j - 1,
        symbolTag: '+'
      });
      diffs.unshift({ wordB: tokenB, type: 'added', index: j - 1 });
      j--;
    }
  }

  // Extract shared continuous phrases
  const sharedPhrases: string[] = [];
  let currentPhrase: string[] = [];
  resultA.forEach(t => {
    if (t.status === 'shared') {
      currentPhrase.push(t.text);
    } else {
      if (currentPhrase.length >= 2) {
        sharedPhrases.push(currentPhrase.join(' '));
      }
      currentPhrase = [];
    }
  });
  if (currentPhrase.length >= 2) {
    sharedPhrases.push(currentPhrase.join(' '));
  }

  return {
    tokensA: resultA,
    tokensB: resultB,
    sharedPhrases,
    differences: diffs
  };
}

/**
 * Multi-location alignment across all occurrences in a group
 */
export function analyzeAllGroupLocations(
  locations: QuranLocation[],
  commonPhrase?: string
): LocationDiffAnalysis[] {
  if (!locations || locations.length === 0) return [];

  // Normalize common phrase tokens if available
  const commonTokens = commonPhrase ? tokenizeQuranText(commonPhrase).map(normalizeTokenForComparison) : [];
  const commonSet = new Set(commonTokens);

  // If we have 2 locations, use pairwise alignment
  if (locations.length === 2) {
    const pair = comparePairLocations(locations[0], locations[1]);
    return [
      {
        location: locations[0],
        tokens: pair.tokensA,
        sharedCount: pair.tokensA.filter(t => t.status === 'shared').length,
        diffCount: pair.tokensA.filter(t => t.status === 'substituted').length,
        additionsCount: pair.tokensA.filter(t => t.status === 'added').length
      },
      {
        location: locations[1],
        tokens: pair.tokensB,
        sharedCount: pair.tokensB.filter(t => t.status === 'shared').length,
        diffCount: pair.tokensB.filter(t => t.status === 'substituted').length,
        additionsCount: pair.tokensB.filter(t => t.status === 'added').length
      }
    ];
  }

  // If more than 2 locations: align each location against the common tokens or majority tokens
  // First calculate token frequencies across all locations
  const allWordLists = locations.map(loc => tokenizeQuranText(loc.textUthmani));
  const normalizedLists = allWordLists.map(list => list.map(normalizeTokenForComparison));

  // Count in how many locations each normalized word appears
  const locationOccurrencesCount: Record<string, number> = {};
  normalizedLists.forEach(list => {
    const uniqueInVerse = new Set(list);
    uniqueInVerse.forEach(w => {
      locationOccurrencesCount[w] = (locationOccurrencesCount[w] || 0) + 1;
    });
  });

  const totalLocs = locations.length;

  return locations.map((loc, locIndex) => {
    const words = allWordLists[locIndex];
    const tokens: DiffToken[] = words.map((w, wIdx) => {
      const norm = normalizeTokenForComparison(w);
      const appearances = locationOccurrencesCount[norm] || 0;
      const isCommonPhraseWord = commonSet.has(norm);

      let status: DiffTokenStatus = 'shared';
      let symbolTag = '=';

      if (appearances === totalLocs || isCommonPhraseWord) {
        status = 'shared';
        symbolTag = '=';
      } else if (appearances === 1) {
        status = 'added';
        symbolTag = '+';
      } else {
        status = 'substituted';
        symbolTag = '≠';
      }

      return {
        text: w,
        normalized: norm,
        status,
        tokenIndex: wIdx,
        symbolTag
      };
    });

    return {
      location: loc,
      tokens,
      sharedCount: tokens.filter(t => t.status === 'shared').length,
      diffCount: tokens.filter(t => t.status === 'substituted').length,
      additionsCount: tokens.filter(t => t.status === 'added').length
    };
  });
}
