import {
  GraphemeCluster,
  MushafSymbolToken,
  PerformanceSignals,
  QuranWordUnit,
  SymbolKind,
  WordFeatureMetadata,
  WordNormalizationLevels,
} from './types';

/**
 * Explicit allowlist of Waqf & structural Mushaf symbols isolated from word streams.
 * NEVER uses a broad Unicode range like [\u06D6-\u06ED] so meaningful characters
 * (U+06DF, U+06E0, U+06E2, U+06E3, U+06E5, U+06E6, U+06E7, U+06E8, U+06EA, U+06EB, U+06EC, U+06ED)
 * are never stripped or lost.
 */
export const EXPLICIT_WAQF_AND_STRUCTURAL_ALLOWLIST: Readonly<Record<string, SymbolKind>> = {
  '\u06D6': 'waqf_mark', // ۖ
  '\u06D7': 'waqf_mark', // ۗ
  '\u06D8': 'waqf_mark', // ۘ
  '\u06D9': 'waqf_mark', // ۙ
  '\u06DA': 'waqf_mark', // ۚ
  '\u06DB': 'waqf_mark', // ۛ
  '\u06DE': 'rub_hizb',  // ۞
  '\u06E9': 'sajdah',    // ۩
};

/**
 * U+06DC (ۜ) is dual-purpose in the corpus:
 *  - Standalone token (e.g. 18:1, 36:52, 69:28, 75:27, 83:14) = Sakt mark (sakt_standalone)
 *  - Intra-word above Sad (e.g. وَيَبْصُۜطُ 2:245, بَصْۜطَةًۭ 7:69) = pronunciation/rasm indicator (preserved)
 */
export const SAKTA_OR_SEEN_MARK = '\u06DC';
export const RLM_CONTROL_CHAR = '\u200F';
export const BOM_CONTROL_CHAR = '\uFEFF';

const ARABIC_BASE_CHAR_RE = /[\u0621-\u064A\u0671\u06D2]/;
const ARABIC_COMBINING_MARK_RE = /[\u064B-\u065F\u0670\u06DC\u06DF-\u06E8\u06EA-\u06ED]/;

/**
 * Detect whether trailing U+06DF (۟) sits specifically on an alif al-jama'ah suffix (وا۟ / وآ۟).
 * Strictly NEVER generalizes U+06DF elsewhere (e.g. أُو۟لَٰٓئِكَ, مِا۟ئَةٍ, ا۟خَرَ, اُ۟عْبُدُواْ).
 */
export function isWawAlJamaahPosition(cleanWord: string): boolean {
  // Trailing position after waw (+ optional vowel/sukun/maddah) + alif (+ optional maddah) + U+06DF
  return /و[\u064E\u064F\u0652\u0653]*ا[\u0653]?\u06DF$/.test(cleanWord);
}

/**
 * Normalize waw al-jamaah trailing ۟ -> ْ only at verified trailing positions.
 */
function normalizeWawAlJamaahSukun(cleanWord: string): { text: string; matched: boolean } {
  if (!isWawAlJamaahPosition(cleanWord)) {
    return { text: cleanWord, matched: false };
  }
  return {
    text: cleanWord.replace(/\u06DF$/, '\u0652'),
    matched: true,
  };
}

/**
 * Grapheme cluster splitter preserving base letter, combining marks, and exact UTF-16 offsets.
 */
export function extractGraphemes(word: string): GraphemeCluster[] {
  const clusters: GraphemeCluster[] = [];
  let i = 0;

  while (i < word.length) {
    const ch = word[i];
    if (ARABIC_COMBINING_MARK_RE.test(ch) && clusters.length > 0) {
      const prev = clusters[clusters.length - 1];
      prev.marks.push(ch);
      prev.utf16End = i + 1;
      prev.rawSlice = word.slice(prev.utf16Start, prev.utf16End);
      i++;
      continue;
    }

    const start = i;
    let end = i + 1;
    while (end < word.length && ARABIC_COMBINING_MARK_RE.test(word[end])) {
      end++;
    }

    clusters.push({
      base: ch,
      marks: word.slice(start + 1, end).split(''),
      rawSlice: word.slice(start, end),
      utf16Start: start,
      utf16End: end,
    });
    i = end;
  }

  return clusters;
}

/**
 * Strip explicitly allowlisted Waqf / structural symbols from a single raw whitespace token,
 * leaving intra-word U+06DC and all Quranic annotation marks intact.
 */
function stripAllowlistedSymbolsFromToken(
  rawToken: string,
  tokenStartOffset: number,
  anchorWordIndex: number
): {
  cleanQuranic: string;
  attachedSymbols: MushafSymbolToken[];
} {
  const attachedSymbols: MushafSymbolToken[] = [];
  let cleanChars = '';

  for (let i = 0; i < rawToken.length; i++) {
    const ch = rawToken[i];
    if (ch === RLM_CONTROL_CHAR || ch === BOM_CONTROL_CHAR) {
      continue;
    }

    const allowKind = EXPLICIT_WAQF_AND_STRUCTURAL_ALLOWLIST[ch];
    if (allowKind) {
      attachedSymbols.push({
        raw: ch,
        codePoint: 'U+' + ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'),
        symbolKind: allowKind,
        attachment: 'trailing_attached',
        anchorWordIndex,
        rawStartOffset: tokenStartOffset + i,
        rawEndOffset: tokenStartOffset + i + 1,
      });
      continue;
    }

    // Intra-word U+06DC (e.g. وَيَبْصُۜطُ) is preserved!
    cleanChars += ch;
  }

  return { cleanQuranic: cleanChars, attachedSymbols };
}

function isStandaloneAllowlistedToken(rawToken: string): SymbolKind | null {
  const withoutControls = rawToken.replace(/[\u200F\uFEFF]/g, '');
  if (!withoutControls) return null;

  if (withoutControls === SAKTA_OR_SEEN_MARK) {
    return 'sakt_standalone';
  }

  // Standalone token containing ONLY allowlisted structural symbols (no Arabic base letters)
  if (!ARABIC_BASE_CHAR_RE.test(withoutControls)) {
    let firstKind: SymbolKind | null = null;
    for (const ch of withoutControls) {
      const k = EXPLICIT_WAQF_AND_STRUCTURAL_ALLOWLIST[ch];
      if (!k) return null;
      if (!firstKind) firstKind = k;
    }
    return firstKind;
  }

  return null;
}

/**
 * Extract performance/phonetic signals (Silat Meem Al-Jam', Madd Badal marker, Iqlab/Idgham)
 * strictly separated from core text comparison.
 */
export function extractPerformanceSignals(cleanQuranic: string): PerformanceSignals {
  // Silat Meem Al-Jam': meem + damma + small waw (U+06E5) (+ optional maddah) at word end
  const hasSilatMeemJam = /م\u064F\u06E5\u0653?$/.test(cleanQuranic);

  // Madd Badal orthographic/performance representation (initial hamza/alif + maddah or dagger alif)
  const hasMaddBadalMarker =
    /^(?:ء[\u064E\u064F\u0650]?ا|ا[\u0670\u0653]|آ)/.test(cleanQuranic) ||
    /ء[\u064E\u064F\u0650]?\u0653?ا/.test(cleanQuranic);

  const tajweedMarks: string[] = [];
  if (cleanQuranic.includes('\u06E2')) tajweedMarks.push('\u06E2');
  if (cleanQuranic.includes('\u06ED')) tajweedMarks.push('\u06ED');

  return {
    hasSilatMeemJam,
    hasMaddBadalMarker,
    hasTajweedIqlabIdgham: tajweedMarks.length > 0,
    tajweedMarks,
  };
}

/**
 * Compute positional feature flags on cleanQuranic word without losing characters.
 */
export function extractWordFeatures(cleanQuranic: string, graphemes: GraphemeCluster[]): WordFeatureMetadata {
  const daggerAlifBaseIndices: number[] = [];
  let hasNonInitial06EA = false;
  let hasInitial06EA = false;
  let hasNonInitial06EC = false;
  let hasInitial06EC = false;

  graphemes.forEach((g, idx) => {
    if (g.marks.includes('\u0670')) {
      daggerAlifBaseIndices.push(idx);
    }
    if (g.marks.includes('\u06EA')) {
      if (idx === 0 && g.base === 'ا') hasInitial06EA = true;
      else hasNonInitial06EA = true;
    }
    if (g.marks.includes('\u06EC')) {
      if (idx === 0 && g.base === 'ا') hasInitial06EC = true;
      else hasNonInitial06EC = true;
    }
  });

  const has06ECBeforeVowelAtStart = /^ا\u06EC[\u064E\u064F\u0650]/.test(cleanQuranic);
  const { matched: hasWawAlJamaahSukun } = normalizeWawAlJamaahSukun(cleanQuranic);
  const hasNonWawAlJamaah06DF = cleanQuranic.includes('\u06DF') && !hasWawAlJamaahSukun;

  let waslaVocalization: 'a' | 'i' | 'u' | null = null;
  const initialWaslaMatch = cleanQuranic.match(/^ا([\u064E\u064F\u0650])?[\u06EA\u06EC]/);
  if (initialWaslaMatch && !has06ECBeforeVowelAtStart) {
    const v = initialWaslaMatch[1];
    waslaVocalization = v === '\u064E' ? 'a' : v === '\u0650' ? 'i' : v === '\u064F' ? 'u' : null;
  }

  return {
    hasDaggerAlif: daggerAlifBaseIndices.length > 0,
    daggerAlifBaseIndices,
    hasNonInitial06EA,
    hasInitial06EA,
    hasNonInitial06EC,
    hasInitial06EC,
    has06ECBeforeVowelAtStart,
    hasSmallYaa06E6: cleanQuranic.includes('\u06E6'),
    hasSmallYaa06E7: cleanQuranic.includes('\u06E7'),
    hasSmallWaw06E5: cleanQuranic.includes('\u06E5'),
    hasWawAlJamaahSukun,
    hasNonWawAlJamaah06DF,
    hasIntraWord06DC: cleanQuranic.includes(SAKTA_OR_SEEN_MARK),
    has06E3SmallSeen: cleanQuranic.includes('\u06E3'),
    has06E0RectZero: cleanQuranic.includes('\u06E0'),
    has06EBIsmaam: cleanQuranic.includes('\u06EB'),
    waslaVocalization,
  };
}

/**
 * Build L1, L2, L3, and isolated L4AlignmentHint for a single clean Quranic word.
 */
export function normalizeWordLayers(cleanQuranic: string): {
  normalized: WordNormalizationLevels;
  l4AlignmentHint: string;
} {
  const l1 = cleanQuranic;

  // L2: Canonical Script Equivalence (strictly verified encodings only)
  // 1) Normalize Warsh yeh barree U+06D2 -> ي
  // 2) Normalize Warsh small yaa U+06E7 -> ي (preserved in metadata via features.hasSmallYaa06E7)
  // 3) Remove tatweel U+0640 used solely as typographical hamza/kashida stretcher
  // 4) Strip contextual tanween tajweed markers U+06E2 (ۢ) and U+06ED (ۭ) into performanceSignals
  // 5) Normalize Madani tanween codepoints (ٗ U+0657 -> ً, ٞ U+065E -> ٌ, ٖ U+0656 -> ٍ)
  // 6) Normalize trailing alif al-jamaah U+06DF -> U+0652 ONLY at verified وا۟ positions
  // 7) Normalize Madani initial hamzat wasl ا[َُِ]?[۪۬] -> ٱ (NOT when اَ۬ as in 2:13 اَ۬لَآ!)
  let l2 = l1
    .replace(/\u06D2/g, '\u064A')
    .replace(/\u06E7/g, '\u064A')
    .replace(/\u0640+/g, '')
    .replace(/[\u06E2\u06ED]/g, '')
    .replace(/\u0657/g, '\u064B')
    .replace(/\u065E/g, '\u064C')
    .replace(/\u0656/g, '\u064D');

  l2 = normalizeWawAlJamaahSukun(l2).text;

  // Initial Madani wasl: ا followed by optional vowel then ۬ (U+06EC) or ۪ (U+06EA)
  // Exclude اَ۬ (where ۬ precedes vowel, as in 2:13 اَ۬لَآ)
  if (/^ا[\u064E\u064F\u0650]?[\u06EA\u06EC]/.test(l2) && !/^ا\u06EC[\u064E\u064F\u0650]/.test(l2)) {
    l2 = l2.replace(/^ا[\u064E\u064F\u0650]?[\u06EA\u06EC]/, '\u0671');
  } else if (/^ا[\u064E\u064F\u0650]?\u06DF/.test(l2)) {
    // Also check initial اُ۟ as in اُ۟عْبُدُواْ / اِ۟سْجُدُواْ vs Hafs ٱعْبُدُوا۟ / ٱسْجُدُوا۟
    // Keep ۟ if it's word-initial without explicit alif-wasla agreement? Wait: in Madani اُ۟عْبُدُواْ has ا + vowel + ۟ for wasl-with-damma/kasra!
    // Wait: we DO NOT generalize ۟ -> wasl blindly in L2 (Decision 3); keep it intact in L2 so it differs transparently in L2 and unifies in L4 for alignment!
  }

  // L3: Consonantal & Rasm Skeleton (preserves hamza seats ء أ إ ؤ ئ, alif maqsura ى, taa marbuta ة, ٱ)
  // Strips harakat/shaddah/sukun/maddah/tanween/dagger-alif/small-letters/performance-marks
  // while keeping intra-word ۜ, ۣ, ۨ, ۠, ۟ (non-jamaah), ۫, non-initial ۬, and hamza markers ٔ ٕ
  const l3 = l2
    .replace(/[\u064B-\u0653\u0670\u06E5\u06E6\u06EA]/g, '')
    .replace(/\u06DF$/g, '') // safe only if trailing after normalization
    .replace(/[\u0654\u0655]/g, 'ء'); // preserve explicit floating hamza seats as ء in skeleton

  // L4: Lossy Alignment Heuristic ONLY (NEVER exposed to classification)
  const l4AlignmentHint = l3
    .replace(/[\u06DC\u06DF\u06E0\u06E3\u06E8\u06EB\u06EC]/g, '')
    .replace(/[\u0671\u0622\u0623\u0625\u0621]/g, '\u0627') // ٱ آ أ إ ء -> ا
    .replace(/\u0624/g, '\u0648') // ؤ -> و
    .replace(/[\u0626\u0649]/g, '\u064A') // ئ ى -> ي
    .replace(/\u0629/g, '\u0647') // ة -> ه
    .replace(/[^\u0621-\u064A]/g, '');

  return {
    normalized: { l1, l2, l3 },
    l4AlignmentHint,
  };
}

/**
 * Tokenize an Ayah string into QuranWordUnit[] and standalone MushafSymbolToken[]
 * preserving exact UTF-16 character offsets in the original text.
 */
export function tokenizeAyahText(
  ayahText: string,
  sourceAyahNumber: number
): {
  words: QuranWordUnit[];
  standaloneSymbols: MushafSymbolToken[];
} {
  const words: QuranWordUnit[] = [];
  const standaloneSymbols: MushafSymbolToken[] = [];

  const tokenRegex = /\S+/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(ayahText)) !== null) {
    const rawToken = match[0];
    const start = match.index;
    const end = start + rawToken.length;

    const standaloneKind = isStandaloneAllowlistedToken(rawToken);
    if (standaloneKind !== null) {
      standaloneSymbols.push({
        raw: rawToken,
        codePoint: 'U+' + rawToken.replace(/\u200F/g, '').codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'),
        symbolKind: standaloneKind,
        attachment: 'standalone',
        anchorWordIndex: words.length - 1, // anchored to preceding word (or -1 if before word 0, e.g. ۞)
        rawStartOffset: start,
        rawEndOffset: end,
      });
      continue;
    }

    const wordIndex = words.length;
    const { cleanQuranic, attachedSymbols } = stripAllowlistedSymbolsFromToken(rawToken, start, wordIndex);

    // If after stripping allowlisted symbols nothing Arabic remains, treat as symbol
    if (!cleanQuranic) {
      standaloneSymbols.push(...attachedSymbols);
      continue;
    }

    const graphemes = extractGraphemes(cleanQuranic);
    const features = extractWordFeatures(cleanQuranic, graphemes);
    const performanceSignals = extractPerformanceSignals(cleanQuranic);
    const { normalized, l4AlignmentHint } = normalizeWordLayers(cleanQuranic);

    words.push({
      wordIndex,
      sourceAyahNumber,
      rawToken,
      cleanQuranic,
      rawStartOffset: start,
      rawEndOffset: end,
      normalized,
      l4AlignmentHint,
      attachedSymbols,
      performanceSignals,
      graphemes,
      features,
    });
  }

  return { words, standaloneSymbols };
}
