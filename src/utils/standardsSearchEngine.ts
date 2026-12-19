/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Independent Statistical Standards Search Engine
 * -----------------------------------------------
 * Completely isolated from Central Search (`src/search/searchEngine.ts`) and
 * completely independent of QuranReader display preferences (`dotlessDisplay.ts`).
 *
 * Sole source of truth for dotless matching: `CANONICAL_DOTLESS_CHAR_MAP`
 * ensures all 13 Arabic dotted letter groups always fold identically under
 * `DOTLESS_CATEGORIES_PROFILE` even if a working draft edits `mappingRules`.
 * Non-dotless profiles continue to rely strictly on `resolveTerminalCategory`
 * from `src/utils/statisticalStandardsEngine.ts`.
 */

import { QuranSurahCorpus } from '../types';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import {
  findCategoryByIdOrSymbol,
  resolveTerminalCategory,
} from './statisticalStandardsEngine';
import {
  isDotlessCategoriesStandardActive,
  resolveDotlessNoonGlyph,
} from './dotlessDisplay';
import { parseSearchQuery } from '../search/queryParser';
import type { ParsedSearchQuery, SearchBoundaryMode } from '../search/types';

export type StandardsDotlessMatchMode = 'category' | 'reader_dotless' | 'merged_noon';

export type StandardsDaggerAlifMode = 'ignore' | 'as_alif';

export type StandardsStandaloneHamzaMode = 'profile' | 'distinct';

export type StandardsSearchDotsMode = 'dotless' | 'dotted';

export interface StandardsLabSearchPreferences {
  searchDotsMode: StandardsSearchDotsMode;
  dotlessMatchMode: StandardsDotlessMatchMode;
  daggerAlifMode: StandardsDaggerAlifMode;
}

export const STANDARDS_LAB_SEARCH_PREFS_STORAGE_KEYS = {
  searchDotsMode: 'quran_standards_lab_search_dots_mode',
  dotlessMatchMode: 'quran_standards_lab_dotless_noon_mode',
  daggerAlifMode: 'quran_standards_lab_dagger_alif_mode',
} as const;

export const DEFAULT_STANDARDS_LAB_SEARCH_PREFS: StandardsLabSearchPreferences = {
  searchDotsMode: 'dotted',
  dotlessMatchMode: 'reader_dotless',
  daggerAlifMode: 'as_alif',
};

/**
 * Single canonical dotless-stripping map covering all 13 Arabic dotted letter groups.
 * Used exclusively by dotless search (`DOTLESS_CATEGORIES_PROFILE`) so that no
 * working draft edit or rule tweak can silently drop dot equivalence (e.g. ش <-> س).
 *
 * Excluded from this map by design because they are policy-governed separately:
 * - `ن` / `ں` (controlled by `dotlessMatchMode`: reader_dotless | merged_noon | category)
 * - `ٰ` (dagger alif U+0670, controlled by `daggerAlifMode`: as_alif | ignore)
 * - `ء` (standalone hamza U+0621, controlled by `standaloneHamzaMode`: distinct | profile)
 */
export const CANONICAL_DOTLESS_CHAR_MAP: Readonly<Record<string, string>> = Object.freeze({
  // 1. ب / ت / ث -> ٮ
  '\u0628': '\u066E',
  '\u062A': '\u066E',
  '\u062B': '\u066E',
  '\u066E': '\u066E',
  // 2. ج / ح / خ -> ح
  '\u062C': '\u062D',
  '\u062D': '\u062D',
  '\u062E': '\u062D',
  // 3. د / ذ -> د
  '\u062F': '\u062F',
  '\u0630': '\u062F',
  // 4. ر / ز -> ر
  '\u0631': '\u0631',
  '\u0632': '\u0631',
  // 5. س / ش -> س
  '\u0633': '\u0633',
  '\u0634': '\u0633',
  // 6. ص / ض -> ص
  '\u0635': '\u0635',
  '\u0636': '\u0635',
  // 7. ط / ظ -> ط
  '\u0637': '\u0637',
  '\u0638': '\u0637',
  // 8. ع / غ -> ع
  '\u0639': '\u0639',
  '\u063A': '\u0639',
  // 9. ف / ق -> ڡ
  '\u0641': '\u06A1',
  '\u0642': '\u06A1',
  '\u06A1': '\u06A1',
  // 10. ة / ه -> ه
  '\u0629': '\u0647',
  '\u0647': '\u0647',
  // 11. ي / ى / ئ / ۦ / ۧ / ے / ێ -> ى
  '\u064A': '\u0649',
  '\u0649': '\u0649',
  '\u0626': '\u0649',
  '\u06E6': '\u0649',
  '\u06E7': '\u0649',
  '\u06D2': '\u0649',
  '\u06CE': '\u0649',
  // 12. ؤ / و -> و
  '\u0624': '\u0648',
  '\u0648': '\u0648',
  // 13. أ / إ / آ / ٱ / ا -> ا
  '\u0623': '\u0627',
  '\u0625': '\u0627',
  '\u0622': '\u0627',
  '\u0671': '\u0627',
  '\u0627': '\u0627',
});

export function loadStandardsLabSearchPreferences(
  storage?: Pick<Storage, 'getItem'> | null
): StandardsLabSearchPreferences {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return { ...DEFAULT_STANDARDS_LAB_SEARCH_PREFS };
  try {
    const rawDots = target.getItem(
      STANDARDS_LAB_SEARCH_PREFS_STORAGE_KEYS.searchDotsMode
    );
    const rawNoon = target.getItem(
      STANDARDS_LAB_SEARCH_PREFS_STORAGE_KEYS.dotlessMatchMode
    );
    const rawDagger = target.getItem(
      STANDARDS_LAB_SEARCH_PREFS_STORAGE_KEYS.daggerAlifMode
    );
    const searchDotsMode: StandardsSearchDotsMode =
      rawDots === 'dotted' || rawDots === 'dotless'
        ? rawDots
        : DEFAULT_STANDARDS_LAB_SEARCH_PREFS.searchDotsMode;
    const dotlessMatchMode: StandardsDotlessMatchMode =
      rawNoon === 'category' || rawNoon === 'reader_dotless' || rawNoon === 'merged_noon'
        ? rawNoon
        : DEFAULT_STANDARDS_LAB_SEARCH_PREFS.dotlessMatchMode;
    const daggerAlifMode: StandardsDaggerAlifMode =
      rawDagger === 'ignore' || rawDagger === 'as_alif'
        ? rawDagger
        : DEFAULT_STANDARDS_LAB_SEARCH_PREFS.daggerAlifMode;
    return { searchDotsMode, dotlessMatchMode, daggerAlifMode };
  } catch {
    return { ...DEFAULT_STANDARDS_LAB_SEARCH_PREFS };
  }
}

export function saveStandardsLabSearchPreferences(
  prefs: StandardsLabSearchPreferences,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(
      STANDARDS_LAB_SEARCH_PREFS_STORAGE_KEYS.searchDotsMode,
      prefs.searchDotsMode
    );
    target.setItem(
      STANDARDS_LAB_SEARCH_PREFS_STORAGE_KEYS.dotlessMatchMode,
      prefs.dotlessMatchMode
    );
    target.setItem(
      STANDARDS_LAB_SEARCH_PREFS_STORAGE_KEYS.daggerAlifMode,
      prefs.daggerAlifMode
    );
  } catch {
    // Safely ignore restricted storage errors
  }
}

export interface StandardsNormalizedText {
  /** Normalized string produced strictly under the active statistical standard */
  text: string;
  /** UTF-16 start offset in rawText for each normalized character */
  offsetMap: number[];
  /** UTF-16 exclusive end offset in rawText for each normalized character */
  rawSpanEnds: number[];
}

export interface StandardsMatchOptions {
  /** Optional explicit boundary mode overriding query parser inference */
  boundaryMode?: SearchBoundaryMode;
  /**
   * Matching mode when the active standard is `DOTLESS_CATEGORIES_PROFILE`:
   * - `'category'` (default): strict statistical categories (`ن` stays distinct from `ٮ`).
   * - `'reader_dotless'`: aligns with the Reader's contextual dotless noon (`ٮ` medial/initial, `ں` final/isolated).
   * - `'merged_noon'`: merges `ن` (and `ں`) with `ب`/`ت`/`ث` in ALL positions (`ٮ`).
   */
  dotlessMatchMode?: StandardsDotlessMatchMode;
  /**
   * Dagger alif (`ٰ` U+0670) handling when the active standard is `DOTLESS_CATEGORIES_PROFILE`:
   * - `'ignore'` (default for backwards compatibility): ignores dagger alif as a combining mark.
   * - `'as_alif'`: treats dagger alif as a real alif (`ا`) letter to preserve sequence length.
   */
  daggerAlifMode?: StandardsDaggerAlifMode;
  /**
   * Standalone hamza (`ء` U+0621) handling when the active standard is `DOTLESS_CATEGORIES_PROFILE`:
   * - `'profile'` (default for backwards compatibility): follows the statistical profile mapping (`ء` -> `ا`).
   * - `'distinct'`: keeps standalone hamza (`ء`) independent from alif (`ا`).
   */
  standaloneHamzaMode?: StandardsStandaloneHamzaMode;
  /**
   * When true, overlays canonical dot stripping on top of ANY active statistical
   * standard's mapping and contextual rules for search only (never altering counting).
   */
  forceDotless?: boolean;
}

export interface StandardsTextMatchSpan {
  rawStart: number;
  rawEnd: number;
  matchedSlice: string;
  term: string;
  termIndex: number;
}

export interface StandardsSearchOptions extends StandardsMatchOptions {
  /** Restrict search to specific surah numbers (1..114) */
  surahFilter?: number[];
  /** Optional cap on returned match items (totalMatches remains exact) */
  maxReturnedMatches?: number;
}

export interface StandardsMatchProvenance {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  rawAyahText: string;
  rawMatchStart: number;
  rawMatchEnd: number;
  matchedSlice: string;
  term: string;
  transformedTerm: string;
  termIndex: number;
}

export interface StandardsTermSearchResult {
  term: string;
  transformedTerm: string;
  termIndex: number;
  kind: 'single_word' | 'phrase';
  boundaryMode: SearchBoundaryMode;
  totalMatches: number;
  uniqueAyahsCount: number;
  matches: StandardsMatchProvenance[];
}

export interface StandardsSearchResultSet {
  query: string;
  parsedQuery: ParsedSearchQuery;
  profileId: string;
  profileName: string;
  profileHash: string;
  transformedQueryTerms: string[];
  totalMatches: number;
  uniqueAyahsCount: number;
  matches: StandardsMatchProvenance[];
  termResults: StandardsTermSearchResult[];
  executionTimeMs: number;
}

interface CachedAyahEntry {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  rawText: string;
  normalized: StandardsNormalizedText;
}

const MAX_PROFILE_CACHE_PER_CORPUS = 12;
const corpusProfileCache = new WeakMap<
  QuranSurahCorpus[],
  Map<string, CachedAyahEntry[]>
>();

/**
 * Matches the contextual sila rule in `analyzeTextWithStandard`
 * (`src/utils/statisticalStandardsEngine.ts`).
 */
const SILA_WORD_END_REGEX =
  /([مهـ][\u064B-\u065F]*)([\u06E5\u06E6])[\u0653]*(?=\s|[\u06D6-\u06ED\u06DF-\u06E4\u0610-\u061A]|$)/g;

function isTashkeelMarkCode(code: number): boolean {
  return (
    (code >= 0x064b && code <= 0x0652) ||
    (code >= 0x0653 && code <= 0x065f) ||
    (code >= 0x0610 && code <= 0x061a)
  );
}

function isWaqfSignCode(code: number): boolean {
  return (
    (code >= 0x06d6 && code <= 0x06dc) ||
    (code >= 0x06df && code <= 0x06e1) ||
    code === 0x06e4 ||
    code === 0x06e8 ||
    code === 0x06e9
  );
}

function isAnnotationMarkCode(code: number): boolean {
  return code === 0x06e2 || code === 0x06e3 || (code >= 0x06ea && code <= 0x06ed);
}

function isInvisibleControlCode(code: number): boolean {
  return code === 0xfeff || code === 0x200b || code === 0x200c || code === 0x200d || code === 0x200e || code === 0x200f;
}

/**
 * Returns true if the character is a combining diacritic or tatweel that
 * visually belongs to the preceding base letter when slicing the raw text
 * for exact highlighting.
 */
function isTrailingAttachedMark(ch: string): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  if (
    code === 0x0654 ||
    code === 0x0655 ||
    code === 0x0670 ||
    code === 0x06e5 ||
    code === 0x06e6 ||
    code === 0x06e7
  ) {
    return false;
  }
  return (
    (code >= 0x064b && code <= 0x0653) ||
    (code >= 0x0656 && code <= 0x065f) ||
    code === 0x06e2 ||
    code === 0x06e3 ||
    code === 0x06e8 ||
    (code >= 0x06ea && code <= 0x06ed)
  );
}

function applyCanonicalDotlessOverlay(text: string): string {
  if (!text) return text;
  let changed = false;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const mapped = CANONICAL_DOTLESS_CHAR_MAP[ch];
    if (mapped !== undefined && mapped !== ch) {
      out += mapped;
      changed = true;
    } else {
      out += ch;
    }
  }
  return changed ? out : text;
}

export function resolveEffectiveDotlessMatchMode(
  profile: StatisticalStandardProfile,
  requestedMode?: StandardsDotlessMatchMode,
  forceDotless = false
): StandardsDotlessMatchMode {
  if (!forceDotless && !isDotlessCategoriesStandardActive(profile)) return 'category';
  if (requestedMode === 'reader_dotless' || requestedMode === 'merged_noon') {
    return requestedMode;
  }
  return 'category';
}

export function resolveEffectiveDaggerAlifMode(
  profile: StatisticalStandardProfile,
  requestedMode?: StandardsDaggerAlifMode,
  forceDotless = false
): StandardsDaggerAlifMode {
  return requestedMode === 'as_alif' && (forceDotless || isDotlessCategoriesStandardActive(profile))
    ? 'as_alif'
    : 'ignore';
}

export function resolveEffectiveStandaloneHamzaMode(
  profile: StatisticalStandardProfile,
  requestedMode?: StandardsStandaloneHamzaMode,
  forceDotless = false
): StandardsStandaloneHamzaMode {
  return requestedMode === 'distinct' && (forceDotless || isDotlessCategoriesStandardActive(profile))
    ? 'distinct'
    : 'profile';
}

function getProfileCacheKey(
  profile: StatisticalStandardProfile,
  dotlessMatchMode: StandardsDotlessMatchMode,
  daggerAlifMode: StandardsDaggerAlifMode = 'ignore',
  standaloneHamzaMode: StandardsStandaloneHamzaMode = 'profile',
  forceDotless = false
): string {
  return `${profile.id}:${profile.hash || ''}:${dotlessMatchMode}:${daggerAlifMode}:${standaloneHamzaMode}:${forceDotless ? 'overlay' : 'base'}`;
}

function isRuleEnabled(
  profile: StatisticalStandardProfile,
  id: string,
  type: string,
  fallback: boolean
): boolean {
  const found = profile.contextualRules?.find((r) => r.id === id || r.type === type);
  return found ? Boolean(found.enabled) : fallback;
}

/**
 * Collects UTF-16 indices of contextual sila marks excluded by the active
 * standard (reusing the exact same regex rule as `analyzeTextWithStandard`).
 */
function findContextuallyExcludedSilaUtf16Indices(
  rawText: string,
  enabled: boolean
): Set<number> | null {
  if (!enabled || (!rawText.includes('\u06E5') && !rawText.includes('\u06E6'))) {
    return null;
  }
  const indices = new Set<number>();
  SILA_WORD_END_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = SILA_WORD_END_REGEX.exec(rawText)) !== null) {
    indices.add(match.index + match[1].length);
  }
  return indices.size > 0 ? indices : null;
}

/**
 * Resolves the normalized output symbol(s) for a single character strictly
 * from the active `StatisticalStandardProfile` using the standards engine's
 * canonical transitive resolver (`resolveTerminalCategory`).
 *
 * Returns:
 * - `string` (possibly empty if excluded by the rule) when mapped/known
 * - `null` when the character is not registered in the profile
 */
function resolveMappedOutputForChar(
  ch: string,
  profile: StatisticalStandardProfile,
  maddahExpansionActive: boolean
): string | null {
  const rule = profile.mappingRules ? profile.mappingRules[ch] : undefined;

  if (ch === '\u0622') {
    if (rule?.action === 'exclude') return '';
    const resolution = resolveTerminalCategory(ch, profile);
    const glyph = resolution.terminalCategory?.symbol || 'ا';
    if (maddahExpansionActive) {
      if (rule?.producedUnits && rule.producedUnits.length > 0) {
        return rule.producedUnits.join('');
      }
      return `${glyph}${glyph}`;
    }
    return glyph;
  }

  if (rule) {
    if (rule.action === 'exclude') return '';
    const resolution = resolveTerminalCategory(ch, profile);
    const glyph = resolution.terminalCategory?.symbol || ch;
    if (rule.action === 'map_multi') {
      return rule.producedUnits && rule.producedUnits.length > 0
        ? rule.producedUnits.join('')
        : `${glyph}${glyph}`;
    }
    return glyph;
  }

  // If the character itself is a registered category ID/symbol (e.g. 'ٮ' or 'ڡ'
  // typed directly by the user), resolve it transitively through the profile
  // instead of allowing resolveTerminalCategory's fallback to 'alif'.
  const directCat = findCategoryByIdOrSymbol(ch, profile);
  if (directCat) {
    const resolution = resolveTerminalCategory(ch, profile);
    return resolution.terminalCategory?.symbol || directCat.symbol || ch;
  }

  return null;
}

/**
 * Normalizes any Quranic text or user search query strictly according to the
 * active `StatisticalStandardProfile`, preserving exact UTF-16 [start, end)
 * provenance back to `rawText`.
 *
 * Key properties:
 * - Never mutates `rawText`.
 * - Reuses `resolveTerminalCategory` from `statisticalStandardsEngine.ts`
 *   (no parallel dotless mapping table).
 * - Preserves single-space word boundaries for phrase and trailing-space matching.
 * - Ignores reader display preferences completely.
 */
export function normalizeTextForStatisticalStandard(
  rawText: string,
  profile: StatisticalStandardProfile,
  dotlessMatchMode: StandardsDotlessMatchMode = 'category',
  daggerAlifMode: StandardsDaggerAlifMode = 'ignore',
  standaloneHamzaMode: StandardsStandaloneHamzaMode = 'profile',
  forceDotless = false
): StandardsNormalizedText {
  if (!rawText) {
    return { text: '', offsetMap: [], rawSpanEnds: [] };
  }

  const effectiveDotlessMode = resolveEffectiveDotlessMatchMode(
    profile,
    dotlessMatchMode,
    forceDotless
  );
  const effectiveDaggerAlifMode = resolveEffectiveDaggerAlifMode(
    profile,
    daggerAlifMode,
    forceDotless
  );
  const effectiveStandaloneHamzaMode = resolveEffectiveStandaloneHamzaMode(
    profile,
    standaloneHamzaMode,
    forceDotless
  );

  const isDotlessActive = isDotlessCategoriesStandardActive(profile);
  const applyDotlessOverlay = Boolean(forceDotless || isDotlessActive);
  const noonRule = profile.mappingRules?.['\u0646'];
  const noonIsNative =
    isDotlessActive ||
    !noonRule ||
    (noonRule.action === 'map_single' && noonRule.targetCategoryId === 'noon');

  const silaRuleActive = isRuleEnabled(
    profile,
    'rule_small_waw_ya_sila',
    'small_waw_ya_sila',
    true
  );
  const shaddahGeminationActive = isRuleEnabled(
    profile,
    'rule_shaddah_gemination',
    'shaddah_gemination',
    false
  );
  const maddahExpansionActive = isRuleEnabled(
    profile,
    'rule_maddah_expansion',
    'maddah_expansion',
    false
  );

  const silaExcluded = findContextuallyExcludedSilaUtf16Indices(rawText, silaRuleActive);

  const stripTashkeel = profile.excludedPolicy?.stripTashkeel ?? true;
  const stripTatweel = profile.excludedPolicy?.stripTatweel ?? true;
  const stripWaqfSigns = profile.excludedPolicy?.stripWaqfSigns ?? true;
  const stripAnnotationMarks =
    profile.excludedPolicy?.stripQuranicAnnotationMarks ?? true;

  const outChars: string[] = [];
  const offsetMap: number[] = [];
  const rawSpanEnds: number[] = [];

  let pendingSpaceStart = -1;
  let lastNonSpaceChar = '';

  const extendLastEnd = (endPos: number) => {
    if (outChars.length > 0 && lastNonSpaceChar !== '' && pendingSpaceStart === -1) {
      // Do not extend a space placeholder into trailing diacritics
      let idx = outChars.length - 1;
      if (outChars[idx] === ' ') return;
      if (rawSpanEnds[idx] < endPos) {
        rawSpanEnds[idx] = endPos;
      }
      // If a multi-char expansion produced multiple chars from the same base, keep them aligned
      const baseStart = offsetMap[idx];
      while (idx > 0 && offsetMap[idx - 1] === baseStart && outChars[idx - 1] !== ' ') {
        idx--;
        if (rawSpanEnds[idx] < endPos) {
          rawSpanEnds[idx] = endPos;
        }
      }
    }
  };

  const emitUnit = (glyphs: string, rawStart: number, rawEnd: number) => {
    if (!glyphs) return;
    if (pendingSpaceStart !== -1 && outChars.length > 0) {
      outChars.push(' ');
      offsetMap.push(pendingSpaceStart);
      rawSpanEnds.push(rawStart);
    }
    pendingSpaceStart = -1;

    for (let k = 0; k < glyphs.length; k++) {
      outChars.push(glyphs[k]);
      offsetMap.push(rawStart);
      rawSpanEnds.push(rawEnd);
    }
    lastNonSpaceChar = glyphs[glyphs.length - 1];
  };

  for (let i = 0; i < rawText.length; ) {
    const codePoint = rawText.codePointAt(i) ?? rawText.charCodeAt(i);
    const charLen = codePoint > 0xffff ? 2 : 1;
    const ch = rawText.slice(i, i + charLen);
    const nextIdx = i + charLen;

    // 1. Invisible directional/BOM control marks
    if (charLen === 1 && isInvisibleControlCode(codePoint)) {
      extendLastEnd(nextIdx);
      i = nextIdx;
      continue;
    }

    // 2. Whitespace acts as a single word delimiter
    if (/\s/.test(ch)) {
      if (outChars.length > 0 && pendingSpaceStart === -1) {
        pendingSpaceStart = i;
      }
      i = nextIdx;
      continue;
    }

    // 3. Tatweel / Kashida
    if (ch === '\u0640' && stripTatweel) {
      extendLastEnd(nextIdx);
      i = nextIdx;
      continue;
    }

    // 4. Shaddah handling (matches statistical standard contextual rule)
    if (ch === '\u0651') {
      if (
        shaddahGeminationActive &&
        outChars.length > 0 &&
        lastNonSpaceChar !== '' &&
        pendingSpaceStart === -1
      ) {
        const baseRawStart = offsetMap[outChars.length - 1];
        emitUnit(lastNonSpaceChar, baseRawStart, nextIdx);
        extendLastEnd(nextIdx);
      } else {
        extendLastEnd(nextIdx);
      }
      i = nextIdx;
      continue;
    }

    // 5. Tashkeel / Harakat (excluding Dagger Alif U+0670, handled by mapping rules)
    if (charLen === 1 && isTashkeelMarkCode(codePoint) && codePoint !== 0x0670) {
      if (stripTashkeel) {
        extendLastEnd(nextIdx);
        i = nextIdx;
        continue;
      }
    }

    // 6. Quranic Waqf & structural signs
    if (charLen === 1 && isWaqfSignCode(codePoint)) {
      if (stripWaqfSigns) {
        // Standalone waqf marks separate adjacent words cleanly when no space surrounds them
        if (outChars.length > 0 && pendingSpaceStart === -1 && (codePoint >= 0x06d6 && codePoint <= 0x06dc || codePoint === 0x06e9)) {
          pendingSpaceStart = i;
        } else {
          extendLastEnd(nextIdx);
        }
        i = nextIdx;
        continue;
      }
    }

    // 7. Intra-word Quranic annotation / tajweed combining marks
    if (charLen === 1 && isAnnotationMarkCode(codePoint)) {
      if (stripAnnotationMarks) {
        extendLastEnd(nextIdx);
        i = nextIdx;
        continue;
      }
    }

    // 8. Contextual small waw / yaa sila at word boundaries
    if (silaExcluded && silaExcluded.has(i)) {
      extendLastEnd(nextIdx);
      i = nextIdx;
      continue;
    }

    // 8.5. Dotless noon handling (strictly scoped to dotless mode; preserves custom noon remappings)
    if (noonIsNative && effectiveDotlessMode === 'reader_dotless' && ch === '\u0646') {
      emitUnit(resolveDotlessNoonGlyph(rawText, i), i, nextIdx);
      i = nextIdx;
      continue;
    }
    if (
      noonIsNative &&
      effectiveDotlessMode === 'merged_noon' &&
      (ch === '\u0646' || ch === '\u06BA')
    ) {
      emitUnit('\u066E', i, nextIdx);
      i = nextIdx;
      continue;
    }

    // 8.6. Dagger alif (U+0670) preserved as alif when requested to protect sequence length
    if (effectiveDaggerAlifMode === 'as_alif' && ch === '\u0670') {
      emitUnit('ا', i, nextIdx);
      i = nextIdx;
      continue;
    }

    // 8.7. Standalone hamza (U+0621) kept distinct from alif when requested
    if (effectiveStandaloneHamzaMode === 'distinct' && ch === '\u0621') {
      emitUnit('\u0621', i, nextIdx);
      i = nextIdx;
      continue;
    }

    // 8.8. Canonical dotless stripping map for all 13 Arabic dotted letter groups
    // under DOTLESS_CATEGORIES_PROFILE (even if a working draft edits mappingRules).
    if (isDotlessActive) {
      const canonicalDotless = CANONICAL_DOTLESS_CHAR_MAP[ch];
      if (canonicalDotless !== undefined) {
        if (ch === '\u0622' && maddahExpansionActive) {
          emitUnit(`${canonicalDotless}${canonicalDotless}`, i, nextIdx);
        } else {
          emitUnit(canonicalDotless, i, nextIdx);
        }
        i = nextIdx;
        continue;
      }
    } else if (applyDotlessOverlay && ch === '\u0629') {
      // Preserve custom remappings of ة (e.g. exclude or merge to another letter),
      // while folding standard taa/haa/taa_marbuta rules to dotless haa (ه)
      // so overlaid dotless queries (سورة, ٮسوره, رٮ) match Arabic dotless rasm.
      const taaRule = profile.mappingRules?.['\u0629'];
      const isStandardTaaMarbutaRule =
        !taaRule ||
        (taaRule.action === 'map_single' &&
          (taaRule.targetCategoryId === 'taa' ||
            taaRule.targetCategoryId === 'haa' ||
            taaRule.targetCategoryId === 'taa_marbuta'));
      if (isStandardTaaMarbutaRule) {
        emitUnit('ه', i, nextIdx);
        i = nextIdx;
        continue;
      }
    }

    // 9. Canonical statistical standard mapping rule (handles custom merges, hamza, dagger alif, etc.)
    const mapped = resolveMappedOutputForChar(ch, profile, maddahExpansionActive);
    if (mapped !== null) {
      if (mapped === '') {
        extendLastEnd(nextIdx);
      } else {
        const finalMapped = applyDotlessOverlay
          ? applyCanonicalDotlessOverlay(mapped)
          : mapped;
        emitUnit(finalMapped, i, nextIdx);
      }
      i = nextIdx;
      continue;
    }

    // 10. Unmapped character (e.g. 'ں' U+06BA, punctuation, digits)
    // Preserve verbatim inside word/query instead of silently collapsing to 'alif'.
    emitUnit(applyDotlessOverlay ? applyCanonicalDotlessOverlay(ch) : ch, i, nextIdx);
    i = nextIdx;
  }

  return {
    text: outChars.join(''),
    offsetMap,
    rawSpanEnds,
  };
}

/**
 * Maps a normalized [normStart, normEnd) interval back to exact UTF-16
 * [rawStart, rawEnd) indices inside the original `rawText`, keeping trailing
 * combining harakat attached to the matched letters.
 */
function mapNormalizedRangeToRaw(
  normStart: number,
  normEnd: number,
  normalized: StandardsNormalizedText,
  rawText: string
): { rawStart: number; rawEnd: number } {
  if (normStart >= normEnd || normalized.offsetMap.length === 0) {
    return { rawStart: 0, rawEnd: 0 };
  }

  const clampedStart = Math.max(0, Math.min(normStart, normalized.offsetMap.length - 1));
  const lastNormIdx = Math.max(0, Math.min(normEnd - 1, normalized.offsetMap.length - 1));

  const rawStart = normalized.offsetMap[clampedStart];
  let rawEnd = normalized.rawSpanEnds[lastNormIdx];

  const nextNormRawStart =
    lastNormIdx + 1 < normalized.offsetMap.length &&
    normalized.offsetMap[lastNormIdx + 1] >= rawEnd
      ? normalized.offsetMap[lastNormIdx + 1]
      : rawText.length;

  while (rawEnd < nextNormRawStart && isTrailingAttachedMark(rawText[rawEnd])) {
    rawEnd++;
  }

  return {
    rawStart: Math.max(0, Math.min(rawStart, rawText.length)),
    rawEnd: Math.max(rawStart, Math.min(rawEnd, rawText.length)),
  };
}

function findNormalizedRanges(
  targetText: string,
  queryText: string,
  boundaryMode: SearchBoundaryMode
): Array<{ start: number; end: number }> {
  const qLen = queryText.length;
  const tLen = targetText.length;
  if (qLen === 0 || qLen > tLen) return [];

  const wholeWordOnly = boundaryMode === 'whole_word';
  const endsAtWordBoundary = !wholeWordOnly && boundaryMode === 'ends_at_word_boundary';

  const ranges: Array<{ start: number; end: number }> = [];
  let pos = 0;

  while (pos <= tLen - qLen) {
    const idx = targetText.indexOf(queryText, pos);
    if (idx === -1) break;

    const end = idx + qLen;
    if (wholeWordOnly) {
      const startOk = idx === 0 || targetText[idx - 1] === ' ';
      const endOk = end === tLen || targetText[end] === ' ';
      if (!startOk || !endOk) {
        pos = idx + 1;
        continue;
      }
    } else if (endsAtWordBoundary) {
      const endOk = end === tLen || targetText[end] === ' ';
      if (!endOk) {
        pos = idx + 1;
        continue;
      }
    }

    ranges.push({ start: idx, end });
    pos = end;
  }

  return ranges;
}

function resolveTermBoundaryMode(
  parsed: ParsedSearchQuery,
  termIndex: number,
  options?: StandardsMatchOptions
): SearchBoundaryMode {
  return (
    options?.boundaryMode ??
    parsed.parsedTerms?.[termIndex]?.boundaryMode ??
    parsed.termBoundaryModes?.[termIndex] ??
    parsed.boundaryMode ??
    (parsed.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none')
  );
}

function buildNormalizedQueryCandidates(
  term: string,
  profile: StatisticalStandardProfile,
  dotlessMatchMode: StandardsDotlessMatchMode,
  boundaryMode: SearchBoundaryMode,
  daggerAlifMode: StandardsDaggerAlifMode = 'ignore',
  standaloneHamzaMode: StandardsStandaloneHamzaMode = 'profile',
  forceDotless = false
): { primary: string; candidates: string[] } {
  const normQuery = normalizeTextForStatisticalStandard(
    term,
    profile,
    dotlessMatchMode,
    daggerAlifMode,
    standaloneHamzaMode,
    forceDotless
  );
  const primary = normQuery.text;
  if (!primary) return { primary: '', candidates: [] };

  const candidates = [primary];
  // In partial reader-dotless search, a trailing raw Arabic noon ('ن' U+0646)
  // can match either a final/isolated dotless noon ('ں' U+06BA) or a medial
  // dotless noon ('ٮ' U+066E) inside a longer word (e.g. "يوقن" / "ىوڡن" -> "يُوقِنُونَ").
  // Explicit 'ں' (U+06BA) typed by the user remains strictly final/isolated.
  if (
    dotlessMatchMode === 'reader_dotless' &&
    boundaryMode === 'none' &&
    primary.endsWith('\u06BA') &&
    normQuery.offsetMap.length > 0
  ) {
    const lastRawStart = normQuery.offsetMap[normQuery.offsetMap.length - 1];
    if (term[lastRawStart] === '\u0646') {
      const medialVariant = primary.slice(0, -1) + '\u066E';
      if (medialVariant !== primary) {
        candidates.push(medialVariant);
      }
    }
  }

  return { primary, candidates };
}

/**
 * Finds all matches of `query` inside `targetText` strictly under the rules of
 * the given `StatisticalStandardProfile`, returning UTF-16 spans in the
 * original `targetText`.
 */
export function findStandardsMatchesInText(
  targetText: string,
  query: string,
  profile: StatisticalStandardProfile,
  options?: StandardsMatchOptions
): StandardsTextMatchSpan[] {
  if (!targetText) return [];
  const parsed = parseSearchQuery(query);
  if (parsed.kind === 'empty' || parsed.kind === 'invalid') return [];

  const forceDotless = Boolean(options?.forceDotless);
  const effectiveDotlessMode = resolveEffectiveDotlessMatchMode(
    profile,
    options?.dotlessMatchMode,
    forceDotless
  );
  const effectiveDaggerAlifMode = resolveEffectiveDaggerAlifMode(
    profile,
    options?.daggerAlifMode,
    forceDotless
  );
  const effectiveStandaloneHamzaMode = resolveEffectiveStandaloneHamzaMode(
    profile,
    options?.standaloneHamzaMode,
    forceDotless
  );
  const normTarget = normalizeTextForStatisticalStandard(
    targetText,
    profile,
    effectiveDotlessMode,
    effectiveDaggerAlifMode,
    effectiveStandaloneHamzaMode,
    forceDotless
  );
  if (!normTarget.text) return [];

  const spans: StandardsTextMatchSpan[] = [];

  parsed.terms.forEach((term, termIndex) => {
    const boundaryMode = resolveTermBoundaryMode(parsed, termIndex, options);
    const { candidates } = buildNormalizedQueryCandidates(
      term,
      profile,
      effectiveDotlessMode,
      boundaryMode,
      effectiveDaggerAlifMode,
      effectiveStandaloneHamzaMode,
      forceDotless
    );
    if (candidates.length === 0) return;

    const seenSpanKeys = new Set<string>();
    const termSpans: StandardsTextMatchSpan[] = [];

    for (const candidate of candidates) {
      const ranges = findNormalizedRanges(normTarget.text, candidate, boundaryMode);
      for (const r of ranges) {
        const { rawStart, rawEnd } = mapNormalizedRangeToRaw(
          r.start,
          r.end,
          normTarget,
          targetText
        );
        const spanKey = `${rawStart}:${rawEnd}`;
        if (seenSpanKeys.has(spanKey)) continue;
        seenSpanKeys.add(spanKey);

        termSpans.push({
          rawStart,
          rawEnd,
          matchedSlice: targetText.slice(rawStart, rawEnd),
          term,
          termIndex,
        });
      }
    }

    if (candidates.length > 1 && termSpans.length > 1) {
      termSpans.sort((a, b) => a.rawStart - b.rawStart || b.rawEnd - a.rawEnd);
    }
    spans.push(...termSpans);
  });

  if (parsed.terms.length > 1 && spans.length > 1) {
    spans.sort((a, b) => a.rawStart - b.rawStart || b.rawEnd - a.rawEnd);
  }

  return spans;
}

/**
 * Boolean helper matching `targetText` against `query` under `profile`.
 * Preserves empty-query => true and invalid-query => false contract used by
 * Statistical Standards Lab tables and filters.
 */
export function isStandardsTextMatch(
  targetText: string,
  query: string,
  profile: StatisticalStandardProfile,
  options?: StandardsMatchOptions
): boolean {
  const parsed = parseSearchQuery(query);
  if (parsed.kind === 'empty') return true;
  if (parsed.kind === 'invalid') return false;
  if (!targetText) return false;

  const forceDotless = Boolean(options?.forceDotless);
  const effectiveDotlessMode = resolveEffectiveDotlessMatchMode(
    profile,
    options?.dotlessMatchMode,
    forceDotless
  );
  const effectiveDaggerAlifMode = resolveEffectiveDaggerAlifMode(
    profile,
    options?.daggerAlifMode,
    forceDotless
  );
  const effectiveStandaloneHamzaMode = resolveEffectiveStandaloneHamzaMode(
    profile,
    options?.standaloneHamzaMode,
    forceDotless
  );
  const normTarget = normalizeTextForStatisticalStandard(
    targetText,
    profile,
    effectiveDotlessMode,
    effectiveDaggerAlifMode,
    effectiveStandaloneHamzaMode,
    forceDotless
  );
  if (!normTarget.text) return false;

  return parsed.terms.some((term, termIndex) => {
    const boundaryMode = resolveTermBoundaryMode(parsed, termIndex, options);
    const { candidates } = buildNormalizedQueryCandidates(
      term,
      profile,
      effectiveDotlessMode,
      boundaryMode,
      effectiveDaggerAlifMode,
      effectiveStandaloneHamzaMode,
      forceDotless
    );
    return candidates.some(
      (candidate) =>
        findNormalizedRanges(normTarget.text, candidate, boundaryMode).length > 0
    );
  });
}

function getCachedCorpusEntries(
  corpus: QuranSurahCorpus[],
  profile: StatisticalStandardProfile,
  dotlessMatchMode: StandardsDotlessMatchMode,
  daggerAlifMode: StandardsDaggerAlifMode = 'ignore',
  standaloneHamzaMode: StandardsStandaloneHamzaMode = 'profile',
  forceDotless = false
): CachedAyahEntry[] {
  let profileMap = corpusProfileCache.get(corpus);
  if (!profileMap) {
    profileMap = new Map<string, CachedAyahEntry[]>();
    corpusProfileCache.set(corpus, profileMap);
  }

  const key = getProfileCacheKey(
    profile,
    dotlessMatchMode,
    daggerAlifMode,
    standaloneHamzaMode,
    forceDotless
  );
  const existing = profileMap.get(key);
  if (existing) {
    // Refresh LRU order
    profileMap.delete(key);
    profileMap.set(key, existing);
    return existing;
  }

  const entries: CachedAyahEntry[] = [];
  for (const surah of corpus) {
    for (const ayah of surah.ayahs) {
      const rawText = ayah.textUthmani || ayah.textSimple || '';
      entries.push({
        surahNumber: surah.number,
        surahName: surah.name,
        ayahNumber: ayah.numberInSurah,
        rawText,
        normalized: normalizeTextForStatisticalStandard(
          rawText,
          profile,
          dotlessMatchMode,
          daggerAlifMode,
          standaloneHamzaMode,
          forceDotless
        ),
      });
    }
  }

  if (profileMap.size >= MAX_PROFILE_CACHE_PER_CORPUS) {
    const oldestKey = profileMap.keys().next().value;
    if (oldestKey !== undefined) {
      profileMap.delete(oldestKey);
    }
  }
  profileMap.set(key, entries);
  return entries;
}

/**
 * Searches an entire Quran corpus (Hafs or Warsh) strictly under the active
 * `StatisticalStandardProfile`.
 *
 * Completely independent of Central Search (`getSharedSearchEngine()`) and
 * completely independent of QuranReader display settings.
 */
export function searchCorpusWithStandard(
  corpus: QuranSurahCorpus[],
  query: string,
  profile: StatisticalStandardProfile,
  options?: StandardsSearchOptions
): StandardsSearchResultSet {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const parsedQuery = parseSearchQuery(query);
  const surahFilterSet =
    options?.surahFilter && options.surahFilter.length > 0
      ? new Set(options.surahFilter)
      : null;
  const maxReturned =
    typeof options?.maxReturnedMatches === 'number' && Number.isFinite(options.maxReturnedMatches)
      ? Math.max(0, Math.floor(options.maxReturnedMatches))
      : undefined;

  if (parsedQuery.kind === 'empty' || parsedQuery.kind === 'invalid') {
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      query,
      parsedQuery,
      profileId: profile.id,
      profileName: profile.name,
      profileHash: profile.hash,
      transformedQueryTerms: [],
      totalMatches: 0,
      uniqueAyahsCount: 0,
      matches: [],
      termResults: [],
      executionTimeMs: Number((t1 - t0).toFixed(2)),
    };
  }

  const forceDotless = Boolean(options?.forceDotless);
  const effectiveDotlessMode = resolveEffectiveDotlessMatchMode(
    profile,
    options?.dotlessMatchMode,
    forceDotless
  );
  const effectiveDaggerAlifMode = resolveEffectiveDaggerAlifMode(
    profile,
    options?.daggerAlifMode,
    forceDotless
  );
  const effectiveStandaloneHamzaMode = resolveEffectiveStandaloneHamzaMode(
    profile,
    options?.standaloneHamzaMode,
    forceDotless
  );
  const entries = getCachedCorpusEntries(
    corpus,
    profile,
    effectiveDotlessMode,
    effectiveDaggerAlifMode,
    effectiveStandaloneHamzaMode,
    forceDotless
  );
  const transformedQueryTerms: string[] = [];
  const termResults: StandardsTermSearchResult[] = [];
  const allMatches: StandardsMatchProvenance[] = [];
  const unionAyahs = new Set<string>();
  let totalMatches = 0;

  parsedQuery.terms.forEach((term, termIndex) => {
    const boundaryMode = resolveTermBoundaryMode(parsedQuery, termIndex, options);
    const { primary: transformedTerm, candidates } = buildNormalizedQueryCandidates(
      term,
      profile,
      effectiveDotlessMode,
      boundaryMode,
      effectiveDaggerAlifMode,
      effectiveStandaloneHamzaMode,
      forceDotless
    );
    transformedQueryTerms.push(transformedTerm);

    const termMatches: StandardsMatchProvenance[] = [];
    const termAyahs = new Set<string>();

    if (candidates.length > 0) {
      for (const entry of entries) {
        if (surahFilterSet && !surahFilterSet.has(entry.surahNumber)) continue;

        const ayahKey = `${entry.surahNumber}:${entry.ayahNumber}`;
        const seenSpanKeys = new Set<string>();
        const ayahMatches: StandardsMatchProvenance[] = [];

        for (const candidate of candidates) {
          const ranges = findNormalizedRanges(
            entry.normalized.text,
            candidate,
            boundaryMode
          );
          if (ranges.length === 0) continue;

          for (const r of ranges) {
            const { rawStart, rawEnd } = mapNormalizedRangeToRaw(
              r.start,
              r.end,
              entry.normalized,
              entry.rawText
            );
            const spanKey = `${rawStart}:${rawEnd}`;
            if (seenSpanKeys.has(spanKey)) continue;
            seenSpanKeys.add(spanKey);

            ayahMatches.push({
              surahNumber: entry.surahNumber,
              surahName: entry.surahName,
              ayahNumber: entry.ayahNumber,
              rawAyahText: entry.rawText,
              rawMatchStart: rawStart,
              rawMatchEnd: rawEnd,
              matchedSlice: entry.rawText.slice(rawStart, rawEnd),
              term,
              transformedTerm,
              termIndex,
            });
          }
        }

        if (ayahMatches.length === 0) continue;
        if (candidates.length > 1 && ayahMatches.length > 1) {
          ayahMatches.sort(
            (a, b) => a.rawMatchStart - b.rawMatchStart || b.rawMatchEnd - a.rawMatchEnd
          );
        }

        termAyahs.add(ayahKey);
        unionAyahs.add(ayahKey);
        for (const matchItem of ayahMatches) {
          termMatches.push(matchItem);
          allMatches.push(matchItem);
          totalMatches++;
        }
      }
    }

    termResults.push({
      term,
      transformedTerm,
      termIndex,
      kind: term.includes(' ') ? 'phrase' : 'single_word',
      boundaryMode,
      totalMatches: termMatches.length,
      uniqueAyahsCount: termAyahs.size,
      matches: termMatches,
    });
  });

  if (parsedQuery.terms.length > 1 && allMatches.length > 1) {
    allMatches.sort(
      (a, b) =>
        a.surahNumber - b.surahNumber ||
        a.ayahNumber - b.ayahNumber ||
        a.rawMatchStart - b.rawMatchStart
    );
  }

  const returnedMatches =
    maxReturned !== undefined ? allMatches.slice(0, maxReturned) : allMatches;

  let returnedTermResults = termResults;
  if (maxReturned !== undefined) {
    const byTerm = new Map<number, StandardsMatchProvenance[]>();
    for (const m of returnedMatches) {
      let bucket = byTerm.get(m.termIndex);
      if (!bucket) {
        bucket = [];
        byTerm.set(m.termIndex, bucket);
      }
      bucket.push(m);
    }
    returnedTermResults = termResults.map((tr) => ({
      ...tr,
      matches: byTerm.get(tr.termIndex) ?? [],
    }));
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    query,
    parsedQuery,
    profileId: profile.id,
    profileName: profile.name,
    profileHash: profile.hash,
    transformedQueryTerms,
    totalMatches,
    uniqueAyahsCount: unionAyahs.size,
    matches: returnedMatches,
    termResults: returnedTermResults,
    executionTimeMs: Number((t1 - t0).toFixed(2)),
  };
}
