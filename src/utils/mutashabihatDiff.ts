import {
  QuranLocation,
  DiffToken,
  DiffLogicalUnitKind,
  LocationDiffAnalysis,
  DiffTokenStatus,
} from '../types/mutashabihat';
import { analyzeWawToken } from './statisticalStandardsEngine';

/**
 * Explicit list of verified non-lexical Quranic marks present in Hafs / Warsh corpora
 * that should be excluded from word alignment and diff highlight spans ONLY when standalone
 * or trailing (never mutating textUthmani):
 * - U+06D6 (ۖ)  صَلى / فاصلة وقف ورش (also precedes U+06E9 in Warsh sajdah tokens)
 * - U+06D7 (ۗ)  قَلى
 * - U+06D8 (ۘ)  ميم الوقف اللازم
 * - U+06D9 (ۙ)  لا (عدم الوقف)
 * - U+06DA (ۚ)  جيم الوقف الجائز
 * - U+06DB (ۛ)  تعانق الوقف
 * - U+06DC (ۜ)  علامة السكت عند استقلالها (تبقى محفوظة وسط الكلمة في 2:245 و7:69)
 * - U+06DE (۞)  بداية ربع الحزب
 * - U+06E9 (۩)  موضع السجدة
 *
 * Intentionally excludes U+0610–U+061A (0 occurrences; U+0618–U+061A are small vowel marks)
 * and U+06DD (0 occurrences in both corpora).
 */
export const NON_LEXICAL_TRAILING_MARKS = [
  '\u06D6',
  '\u06D7',
  '\u06D8',
  '\u06D9',
  '\u06DA',
  '\u06DB',
  '\u06DC',
  '\u06DE',
  '\u06E9',
] as const;

const TRAILING_WAQF_MARKS_RE = new RegExp(`[${NON_LEXICAL_TRAILING_MARKS.join('')}]+$`);

export interface LogicalComparisonUnit {
  /** Verbatim slice from raw textUthmani */
  text: string;
  /** Conservative normalized key (strictly non-empty) */
  normalized: string;
  /** Role of this unit within its parent whitespace token */
  kind: DiffLogicalUnitKind;
  /** 0-indexed parent whitespace token index (matches /\S+/g) */
  tokenIndex: number;
  /** 0-indexed position in the filtered logical unit stream */
  unitIndex: number;
  /** Exact UTF-16 [start, end) offset inside unmodified textUthmani */
  start: number;
  end: number;
  /** Exact UTF-16 [start, end) offset of the full parent lexical word (without trailing waqf) */
  parentStart: number;
  parentEnd: number;
  /** True when the parent token was split into waw_prefix + word_body */
  hasDetachedWaw: boolean;
}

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
 * Builds non-destructive logical comparison units from unmodified textUthmani:
 * 1. Standalone waqf/sajdah/symbol tokens (normalizeTokenConservative length === 0) are EXCLUDED
 *    from alignment and diff highlighting while remaining verbatim in textUthmani.
 * 2. Trailing glued waqf/sajdah marks (e.g. Warsh وَوَحْيِنَاۖ or يَسْجُدُونَۖ۩) are excluded from the
 *    comparison/highlight span without altering the source text.
 * 3. Uses `analyzeWawToken` as the SINGLE source of truth for detached initial waw prefixes.
 *    - When `wawPrefix === true` and `prefix + body === lexicalWord`, emits two logical units:
 *      `waw_prefix` (preserving fatha/shaddah/marks via actual prefix.length) + `word_body`.
 *    - When `wawPrefix === false`, keeps the word intact as a single `'word'` unit.
 * 4. Every unit's [start, end) range satisfies `textUthmani.slice(start, end) === unit.text`.
 */
export function buildLogicalComparisonUnits(textUthmani: string): LogicalComparisonUnit[] {
  if (!textUthmani) return [];
  const units: LogicalComparisonUnit[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = regex.exec(textUthmani)) !== null) {
    const rawToken = match[0];
    const tokStart = match.index;
    const currentTokenIdx = tokenIndex++;

    // Exclude standalone waqf marks, sajdah symbols, and pure non-lexical symbols
    const rawNorm = normalizeTokenConservative(rawToken);
    if (rawNorm.length === 0) {
      continue;
    }

    // Trim glued trailing waqf/sajdah marks from the comparison & highlight span only
    const lexicalText = rawToken.replace(TRAILING_WAQF_MARKS_RE, '');
    const lexicalNorm = lexicalText === rawToken ? rawNorm : normalizeTokenConservative(lexicalText);
    if (lexicalText.length === 0 || lexicalNorm.length === 0) {
      continue;
    }

    const parentStart = tokStart;
    const parentEnd = tokStart + lexicalText.length;

    const waw = analyzeWawToken(lexicalText);
    if (waw.wawPrefix && waw.segments.length === 2) {
      const [prefix, body] = waw.segments;
      const prefixNorm = normalizeTokenConservative(prefix);
      const bodyNorm = normalizeTokenConservative(body);
      if (
        prefix.length > 0 &&
        body.length > 0 &&
        prefix + body === lexicalText &&
        prefixNorm.length > 0 &&
        bodyNorm.length > 0
      ) {
        const prefixStart = parentStart;
        const prefixEnd = parentStart + prefix.length;
        units.push({
          text: prefix,
          normalized: prefixNorm,
          kind: 'waw_prefix',
          tokenIndex: currentTokenIdx,
          unitIndex: units.length,
          start: prefixStart,
          end: prefixEnd,
          parentStart,
          parentEnd,
          hasDetachedWaw: true,
        });
        units.push({
          text: body,
          normalized: bodyNorm,
          kind: 'word_body',
          tokenIndex: currentTokenIdx,
          unitIndex: units.length,
          start: prefixEnd,
          end: parentEnd,
          parentStart,
          parentEnd,
          hasDetachedWaw: true,
        });
        continue;
      }
    }

    units.push({
      text: lexicalText,
      normalized: lexicalNorm,
      kind: 'word',
      tokenIndex: currentTokenIdx,
      unitIndex: units.length,
      start: parentStart,
      end: parentEnd,
      parentStart,
      parentEnd,
      hasDetachedWaw: false,
    });
  }

  return units;
}

function unitsCanMatchAt(
  unitsA: LogicalComparisonUnit[],
  idxA: number,
  unitsB: LogicalComparisonUnit[],
  idxB: number
): boolean {
  const unitA = unitsA[idxA];
  const unitB = unitsB[idxB];
  if (!unitA || !unitB) return false;
  if (unitA.normalized.length === 0 || unitB.normalized.length === 0) return false;
  if ((unitA.kind === 'waw_prefix') !== (unitB.kind === 'waw_prefix')) return false;
  if (unitA.normalized !== unitB.normalized) return false;
  // Detached waw_prefix is only structurally shared when its immediately following word_body also matches
  if (unitA.kind === 'waw_prefix') {
    const bodyA = unitsA[idxA + 1];
    const bodyB = unitsB[idxB + 1];
    if (!bodyA || !bodyB || bodyA.kind !== 'word_body' || bodyB.kind !== 'word_body') return false;
    return bodyA.normalized === bodyB.normalized;
  }
  return true;
}

function unitsCanSubstitute(unitA: LogicalComparisonUnit, unitB: LogicalComparisonUnit): boolean {
  // Never pair a detached waw_prefix as a lexical substitution
  if (unitA.kind === 'waw_prefix' || unitB.kind === 'waw_prefix') {
    return false;
  }
  return true;
}

/**
 * Standard Longest Common Subsequence (LCS) table between two logical unit arrays
 */
function computeLCS(unitsA: LogicalComparisonUnit[], unitsB: LogicalComparisonUnit[]): number[][] {
  const m = unitsA.length;
  const n = unitsB.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (unitsCanMatchAt(unitsA, i - 1, unitsB, j - 1)) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }
  return dp;
}

function toDiffToken(
  unit: LogicalComparisonUnit,
  status: DiffTokenStatus,
  symbolTag: string,
  partnerWord?: string
): DiffToken {
  const tok: DiffToken = {
    text: unit.text,
    normalized: unit.normalized,
    status,
    tokenIndex: unit.tokenIndex,
    unitIndex: unit.unitIndex,
    kind: unit.kind,
    start: unit.start,
    end: unit.end,
    symbolTag,
  };
  if (partnerWord !== undefined) {
    tok.partnerWord = partnerWord;
  }
  return tok;
}

/**
 * Pairwise alignment between two Quranic locations using logical comparison units.
 * - Excludes zero-normalized waqf marks from LCS & difference classification.
 * - Compares detached waw prefixes (`waw_prefix`) independently from word bodies (`word_body`).
 * - Preserves authentic textUthmani slices & exact UTF-16 ranges.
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
  const unitsA = buildLogicalComparisonUnits(locA.textUthmani);
  const unitsB = buildLogicalComparisonUnits(locB.textUthmani);

  const dp = computeLCS(unitsA, unitsB);
  let i = unitsA.length;
  let j = unitsB.length;

  const resultA: DiffToken[] = [];
  const resultB: DiffToken[] = [];
  const diffs: Array<{ wordA?: string; wordB?: string; type: DiffTokenStatus; index: number }> = [];

  // Backtrack from end to start with strict non-empty match guard and body-coupled waw_prefix pairing
  let lastSharedA = -1;
  let lastSharedB = -1;
  while (i > 0 || j > 0) {
    if (
      i > 0 &&
      j > 0 &&
      unitsCanMatchAt(unitsA, i - 1, unitsB, j - 1) &&
      (unitsA[i - 1].kind !== 'waw_prefix' || (lastSharedA === i && lastSharedB === j))
    ) {
      lastSharedA = i - 1;
      lastSharedB = j - 1;
      resultA.unshift(toDiffToken(unitsA[i - 1], 'shared', '='));
      resultB.unshift(toDiffToken(unitsB[j - 1], 'shared', '='));
      i--;
      j--;
    } else if (
      i > 0 &&
      j > 0 &&
      unitsCanSubstitute(unitsA[i - 1], unitsB[j - 1]) &&
      dp[i - 1][j - 1] >= dp[i - 1][j] &&
      dp[i - 1][j - 1] >= dp[i][j - 1]
    ) {
      // Direct lexical substitution (only when both are lexical words/bodies)
      const unitA = unitsA[i - 1];
      const unitB = unitsB[j - 1];
      resultA.unshift(toDiffToken(unitA, 'substituted', '≠', unitB.text));
      resultB.unshift(toDiffToken(unitB, 'substituted', '≠', unitA.text));
      diffs.unshift({ wordA: unitA.text, wordB: unitB.text, type: 'substituted', index: unitA.tokenIndex });
      i--;
      j--;
    } else if (i > 0 && (j === 0 || dp[i - 1][j] >= dp[i][j - 1])) {
      // Unit present in A and absent in B
      const unitA = unitsA[i - 1];
      resultA.unshift(toDiffToken(unitA, 'added', '+'));
      diffs.unshift({ wordA: unitA.text, type: 'added', index: unitA.tokenIndex });
      i--;
    } else if (j > 0) {
      // Unit present in B and absent in A
      const unitB = unitsB[j - 1];
      resultB.unshift(toDiffToken(unitB, 'added', '+'));
      diffs.unshift({ wordB: unitB.text, type: 'added', index: unitB.tokenIndex });
      j--;
    }
  }

  // Extract shared continuous phrases (rejoining adjacent waw_prefix + word_body without inserting a space)
  const sharedPhrases: string[] = [];
  let currentParts: Array<{ text: string; isWawPrefix: boolean; tokenIndex: number }> = [];

  const flushPhrase = () => {
    if (currentParts.length >= 2) {
      let phrase = '';
      for (let k = 0; k < currentParts.length; k++) {
        const part = currentParts[k];
        const prev = k > 0 ? currentParts[k - 1] : null;
        if (prev && !(prev.isWawPrefix && prev.tokenIndex === part.tokenIndex)) {
          phrase += ' ';
        }
        phrase += part.text;
      }
      if (phrase) sharedPhrases.push(phrase);
    }
    currentParts = [];
  };

  for (const t of resultA) {
    if (t.status === 'shared') {
      currentParts.push({
        text: t.text,
        isWawPrefix: t.kind === 'waw_prefix',
        tokenIndex: t.tokenIndex,
      });
    } else {
      flushPhrase();
    }
  }
  flushPhrase();

  return {
    tokensA: resultA,
    tokensB: resultB,
    sharedPhrases,
    differences: diffs,
  };
}

/**
 * Multi-location alignment across all occurrences in a group using logical comparison units.
 */
export function analyzeAllGroupLocations(
  locations: QuranLocation[],
  commonPhrase?: string
): LocationDiffAnalysis[] {
  if (!locations || locations.length === 0) return [];

  // Normalize common phrase logical units if available
  const commonUnits = commonPhrase ? buildLogicalComparisonUnits(commonPhrase) : [];
  const commonSet = new Set(commonUnits.map(u => u.normalized));

  // If we have 2 locations, use pairwise alignment
  if (locations.length === 2) {
    const pair = comparePairLocations(locations[0], locations[1]);
    return [
      {
        location: locations[0],
        tokens: pair.tokensA,
        sharedCount: pair.tokensA.filter(t => t.status === 'shared').length,
        diffCount: pair.tokensA.filter(t => t.status === 'substituted').length,
        additionsCount: pair.tokensA.filter(t => t.status === 'added').length,
      },
      {
        location: locations[1],
        tokens: pair.tokensB,
        sharedCount: pair.tokensB.filter(t => t.status === 'shared').length,
        diffCount: pair.tokensB.filter(t => t.status === 'substituted').length,
        additionsCount: pair.tokensB.filter(t => t.status === 'added').length,
      },
    ];
  }

  // More than 2 locations: frequency across logical units (waqf excluded, waw prefix independent)
  const allUnitLists = locations.map(loc => buildLogicalComparisonUnits(loc.textUthmani));

  const locationOccurrencesCount: Record<string, number> = {};
  allUnitLists.forEach(list => {
    const uniqueInVerse = new Set(list.map(u => u.normalized));
    uniqueInVerse.forEach(w => {
      if (w.length > 0) {
        locationOccurrencesCount[w] = (locationOccurrencesCount[w] || 0) + 1;
      }
    });
  });

  const totalLocs = locations.length;

  return locations.map((loc, locIndex) => {
    const units = allUnitLists[locIndex];
    const tokens: DiffToken[] = units.map(u => {
      const appearances = locationOccurrencesCount[u.normalized] || 0;
      const isCommonPhraseUnit = commonSet.has(u.normalized);

      let status: DiffTokenStatus = 'shared';
      let symbolTag = '=';

      if (appearances === totalLocs || isCommonPhraseUnit) {
        status = 'shared';
        symbolTag = '=';
      } else if (appearances === 1) {
        status = 'added';
        symbolTag = '+';
      } else {
        status = 'substituted';
        symbolTag = '≠';
      }

      return toDiffToken(u, status, symbolTag);
    });

    return {
      location: loc,
      tokens,
      sharedCount: tokens.filter(t => t.status === 'shared').length,
      diffCount: tokens.filter(t => t.status === 'substituted').length,
      additionsCount: tokens.filter(t => t.status === 'added').length,
    };
  });
}
