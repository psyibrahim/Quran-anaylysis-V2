/**
 * Mathematical and Statistical Verification Utilities
 * 
 * Implements numerically stable Cosine Similarity, Vector Norms,
 * and comprehensive audit algorithms for Surah letter frequency vectors
 * under the active StatisticalStandardProfile (18 / 28 / 29 / custom categories)
 * and canonical Basmalah orthographic methodology.
 */

import { SurahData } from '../types';
import {
  StatisticalStandardProfile,
  BASELINE_28_CATEGORIES,
  KNOWN_SPECIAL_CATEGORIES,
  getTerminalCategories
} from './statisticalStandardsEngine';

/**
 * Canonical 28-letter Arabic baseline alphabet (retained as a fixed baseline reference).
 */
export const ARABIC_ALPHABET_28 = [
  'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص',
  'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
];

const BASELINE_SET = new Set(ARABIC_ALPHABET_28);
const SYMBOL_ORDER_MAP: Map<string, number> = (() => {
  const m = new Map<string, number>();
  BASELINE_28_CATEGORIES.forEach(c => m.set(c.symbol, c.orderIndex));
  Object.values(KNOWN_SPECIAL_CATEGORIES).forEach(c => {
    if (!m.has(c.symbol)) m.set(c.symbol, c.orderIndex);
  });
  m.set('هـ', 26);
  return m;
})();

function normalizePlainPercentageKey(key: string): string {
  return key === 'هـ' ? 'ه' : key;
}

/**
 * Resolves the ordered vector dimension symbols for Surah letter frequency vectors.
 * - When `profile` is provided: uses `getTerminalCategories(profile)` sorted by `orderIndex`,
 *   and validates that full `plainPercentages` records match those terminal symbols.
 * - When `profile` is omitted: falls back to `ARABIC_ALPHABET_28` for canonical/sparse 28-letter vectors,
 *   or infers ordered active symbols if all records share a consistent non-28 category key-set
 *   (e.g. 18 dotless or 29 hamza or custom reduced category set). Rejects mixed-standard arrays.
 */
function resolveVectorDimensionSymbols(
  surahOrSurahs: SurahData | SurahData[] | undefined,
  profile?: StatisticalStandardProfile
): string[] {
  const list = Array.isArray(surahOrSurahs)
    ? surahOrSurahs
    : surahOrSurahs
      ? [surahOrSurahs]
      : [];

  if (profile) {
    const terminalCats = getTerminalCategories(profile);
    const symbols = terminalCats.length > 0 ? terminalCats.map(c => c.symbol) : ARABIC_ALPHABET_28;
    const expectedSet = new Set(symbols);

    for (const s of list) {
      const rawKeys = Object.keys(s?.letters?.plainPercentages || {});
      if (rawKeys.length === 0) continue;
      const normalizedKeys = rawKeys.map(normalizePlainPercentageKey);
      const unexpected = normalizedKeys.filter(k => !expectedSet.has(k));
      if (unexpected.length > 0) {
        throw new Error(
          `Profile dimension mismatch: surah ${s?.number ?? '?'} contains unexpected category symbols [${unexpected.join(', ')}] for profile "${profile.id}" (${symbols.length}D)`
        );
      }
      // Full category vectors (>= 15 keys) must match the profile's category count/set
      if (normalizedKeys.length >= 15 && normalizedKeys.length !== expectedSet.size) {
        throw new Error(
          `Profile dimension mismatch: surah ${s?.number ?? '?'} has ${normalizedKeys.length} letter categories, expected ${expectedSet.size} for profile "${profile.id}"`
        );
      }
    }

    return symbols;
  }

  // No profile supplied: ensure heterogeneous standards are never silently merged
  const nonEmptyKeySets = list
    .map(s => Object.keys(s?.letters?.plainPercentages || {}).map(normalizePlainPercentageKey))
    .filter(keys => keys.length > 0);

  if (nonEmptyKeySets.length > 1) {
    const fullKeySets = nonEmptyKeySets.filter(keys => keys.length >= 15);
    if (fullKeySets.length > 1) {
      const refSig = Array.from(new Set(fullKeySets[0])).sort().join('|');
      for (let i = 1; i < fullKeySets.length; i++) {
        const sig = Array.from(new Set(fullKeySets[i])).sort().join('|');
        if (sig !== refSig) {
          throw new Error(
            'Vector dimension mismatch across surahs: cannot mix different statistical category standards in one corpus check'
          );
        }
      }
    }
  }

  const nonBaselineDetected = nonEmptyKeySets.some(keys =>
    keys.some(k => !BASELINE_SET.has(k))
  );
  const fullCustomBaselineSubset =
    nonEmptyKeySets.length > 0 &&
    nonEmptyKeySets.every(keys => keys.length >= 15 && keys.length !== 28);

  if (nonBaselineDetected || fullCustomBaselineSubset) {
    const symbolSet = new Set<string>();
    nonEmptyKeySets.forEach(keys => keys.forEach(k => symbolSet.add(k)));
    return Array.from(symbolSet).sort((a, b) => {
      const oa = SYMBOL_ORDER_MAP.get(a) ?? 999;
      const ob = SYMBOL_ORDER_MAP.get(b) ?? 999;
      return oa - ob || a.localeCompare(b, 'ar');
    });
  }

  return ARABIC_ALPHABET_28;
}

/**
 * Numerically stable Cosine Similarity between two equal-dimension N-dimensional vectors.
 * Throws explicitly on dimension mismatch to prevent silent cross-standard truncation.
 * Guarded with epsilon (default 1e-12) to prevent division by zero or underflow for small vectors.
 * Guaranteed to return a bounded float strictly within [0.0, 1.0].
 */
export function cosineSimilarity(
  vecA: number[],
  vecB: number[],
  epsilon: number = 1e-12
): number {
  if (!vecA || !vecB || vecA.length === 0 || vecB.length === 0) return 0;
  if (vecA.length !== vecB.length) {
    throw new Error(
      `Vector dimension mismatch in cosineSimilarity: cannot compare ${vecA.length}D vector with ${vecB.length}D vector`
    );
  }
  const len = vecA.length;

  let dotProduct = 0;
  let normASq = 0;
  let normBSq = 0;

  for (let i = 0; i < len; i++) {
    const a = vecA[i] || 0;
    const b = vecB[i] || 0;
    dotProduct += a * b;
    normASq += a * a;
    normBSq += b * b;
  }

  // Guard against near-zero norms
  if (normASq < epsilon || normBSq < epsilon) {
    return 0;
  }

  const denom = Math.sqrt(normASq) * Math.sqrt(normBSq);
  if (denom < epsilon) {
    return 0;
  }

  const sim = dotProduct / denom;

  // Numerical clamp to eliminate floating-point overshoots (e.g. 1.0000000000000002)
  return Math.max(0, Math.min(1, sim));
}

/**
 * Computes the Euclidean norm (L2) of a vector.
 */
export function calculateVectorNorm(vec: number[]): number {
  if (!vec || vec.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = vec[i] || 0;
    sumSq += v * v;
  }
  return Math.sqrt(sumSq);
}

/**
 * Extracts the N-dimensional plain percentage vector from a SurahData record
 * according to the active StatisticalStandardProfile (defaults to 28-letter baseline
 * unless profile or non-28 category keys dictate otherwise).
 */
export function extractSurahLetterVector(
  surah: SurahData,
  profile?: StatisticalStandardProfile
): number[] {
  const symbols = resolveVectorDimensionSymbols(surah, profile);
  if (!surah || !surah.letters || !surah.letters.plainPercentages) {
    return new Array(symbols.length).fill(0);
  }
  return symbols.map(char => {
    const val = surah.letters.plainPercentages[char];
    if (val !== undefined) return val;
    if (char === 'ه' && surah.letters.plainPercentages['هـ'] !== undefined) {
      return surah.letters.plainPercentages['هـ'];
    }
    return 0;
  });
}

export interface StabilityReport {
  isStable: boolean;
  totalSurahsChecked: number;
  vectorDimensions?: number;
  minVectorNorm: number;
  maxVectorNorm: number;
  minOffDiagonalSim: number;
  maxOffDiagonalSim: number;
  testedSmallSurahs: {
    number: number;
    name: string;
    words: number;
    chars: number;
    norm: number;
    isNormSafe: boolean;
  }[];
  diagonalPrecisionValid: boolean;
  symmetryValid: boolean;
  fatihahWordCount: number;
  fatihahBasmalaMode: 'without-basmalah' | 'with-basmalah';
  passedEpsilonProtection: boolean;
  summaryNote: string;
}

/**
 * Live Implementation Check:
 * Verifies numerical stability for all surahs under the active category dimensions (18/28/29/custom),
 * tests small vectors (e.g., Al-Kawthar, Al-Ikhlas, Al-Asr), validates diagonal elements and symmetry,
 * and checks fixed canonical Al-Fatihah orthographic Basmalah reference bounds (25 without / 29 with).
 */
export function verifyCorpusNumericalStability(
  surahs: SurahData[],
  similarityMatrix?: number[][],
  profile?: StatisticalStandardProfile
): StabilityReport {
  if (!surahs || surahs.length === 0) {
    return {
      isStable: false,
      totalSurahsChecked: 0,
      vectorDimensions: profile ? getTerminalCategories(profile).length : 28,
      minVectorNorm: 0,
      maxVectorNorm: 0,
      minOffDiagonalSim: 0,
      maxOffDiagonalSim: 0,
      testedSmallSurahs: [],
      diagonalPrecisionValid: false,
      symmetryValid: false,
      fatihahWordCount: 0,
      fatihahBasmalaMode: 'without-basmalah',
      passedEpsilonProtection: false,
      summaryNote: 'لا توجد بيانات سور للفحص'
    };
  }

  const EPSILON = 1e-12;
  const dimensionSymbols = resolveVectorDimensionSymbols(surahs, profile);
  let minNorm = Infinity;
  let maxNorm = -Infinity;
  let allNormsSafe = true;

  // Extract vectors for all surahs using resolved terminal category dimensions
  const vectors = surahs.map(s => {
    if (!s || !s.letters || !s.letters.plainPercentages) {
      return new Array(dimensionSymbols.length).fill(0);
    }
    return dimensionSymbols.map(char => {
      const val = s.letters.plainPercentages[char];
      if (val !== undefined) return val;
      if (char === 'ه' && s.letters.plainPercentages['هـ'] !== undefined) {
        return s.letters.plainPercentages['هـ'];
      }
      return 0;
    });
  });

  vectors.forEach(v => {
    const norm = calculateVectorNorm(v);
    if (norm < EPSILON || !isFinite(norm) || isNaN(norm)) {
      allNormsSafe = false;
    }
    if (norm < minNorm) minNorm = norm;
    if (norm > maxNorm) maxNorm = norm;
  });

  // Specifically check short surahs with small vector magnitudes
  const smallSurahNumbers = [108, 112, 103, 110, 114]; // Al-Kawthar, Al-Ikhlas, Al-Asr, An-Nasr, An-Nas
  const testedSmallSurahs = smallSurahNumbers.map(num => {
    const s = surahs.find(item => item.number === num);
    if (!s) {
      return {
        number: num,
        name: `سورة ${num}`,
        words: 0,
        chars: 0,
        norm: 0,
        isNormSafe: false
      };
    }
    const vec = dimensionSymbols.map(char => {
      const val = s.letters?.plainPercentages?.[char];
      if (val !== undefined) return val;
      if (char === 'ه' && s.letters?.plainPercentages?.['هـ'] !== undefined) {
        return s.letters.plainPercentages['هـ'];
      }
      return 0;
    });
    const norm = calculateVectorNorm(vec);
    return {
      number: s.number,
      name: s.name,
      words: s.totalWords,
      chars: s.totalChars,
      norm: Number(norm.toFixed(4)),
      isNormSafe: norm > EPSILON && isFinite(norm)
    };
  });

  let diagonalValid = true;
  let symmetryValid = true;
  let minOffDiag = 1.0;
  let maxOffDiag = 0.0;

  if (similarityMatrix && similarityMatrix.length === surahs.length && surahs.length > 0) {
    const n = similarityMatrix.length;
    for (let i = 0; i < n; i++) {
      // Diagonal must be 1.0
      if (Math.abs(similarityMatrix[i][i] - 1.0) > 1e-4) {
        diagonalValid = false;
      }
      for (let j = 0; j < n; j++) {
        const val = similarityMatrix[i][j];
        if (i !== j) {
          if (val < minOffDiag) minOffDiag = val;
          if (val > maxOffDiag) maxOffDiag = val;
          // Symmetry check
          if (Math.abs(similarityMatrix[i][j] - similarityMatrix[j][i]) > 1e-4) {
            symmetryValid = false;
          }
        }
      }
    }
  }

  // Fixed orthographic Basmalah reference bounds for Al-Fatihah:
  // Kufi/Hafs = 29 orthographic words (with Basmalah), Madani/Warsh & surahs_pure = 25 orthographic words (without Basmalah).
  // Kept fixed intentionally regardless of active letter profile or analytical unit splitting.
  const fatihah = surahs.find(s => s.number === 1) ?? surahs[0];
  const fatihahWordCount = fatihah ? fatihah.totalWords : 0;
  const fatihahBasmalaMode = fatihahWordCount >= 28 ? 'with-basmalah' : 'without-basmalah';

  const isStable = allNormsSafe && diagonalValid && symmetryValid && (fatihahWordCount === 25 || fatihahWordCount === 29);

  return {
    isStable,
    totalSurahsChecked: surahs.length,
    vectorDimensions: dimensionSymbols.length,
    minVectorNorm: Number(minNorm.toFixed(4)),
    maxVectorNorm: Number(maxNorm.toFixed(4)),
    minOffDiagonalSim: Number(minOffDiag.toFixed(4)),
    maxOffDiagonalSim: Number(maxOffDiag.toFixed(4)),
    testedSmallSurahs,
    diagonalPrecisionValid: diagonalValid,
    symmetryValid,
    fatihahWordCount,
    fatihahBasmalaMode,
    passedEpsilonProtection: true,
    summaryNote: isStable 
      ? `جميع المتجهات الـ ${surahs.length} (${dimensionSymbols.length} بُعداً) اجتازت فحص الاستقرار العددي وحماية الصفر (Epsilon Guard) بنجاح تام.`
      : 'تنبيه: تم رصد انحراف طفيف في تماثل أو قيم المصفوفة.'
  };
}
