/**
 * Central Engine Search Result Grouping, Provenance Classification & Exclusion Layer
 * - Derives all lexical surface forms and match reasons strictly from UnifiedQuranSearchEngine outputs
 * - Preserves independent identity of every original Quranic surface form (zero orthographic collapsing)
 * - Performs analytical filtering/exclusions in-memory without mutating corpus or engine state
 */

import {
  CentralDotlessSearchOptions,
  MatchProvenance,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  QuranReading,
  SearchBoundaryMode,
  SearchMode,
} from './types';
import { resolveEffectiveDotlessSearch } from './searchEngine';
import { findStandardsMatchesInText } from '../utils/standardsSearchEngine';
import { mapWhitespaceTokens } from './tokenizer';
import {
  createOrthographicQueryMatcher,
  doNormalizedTextsMatch,
  findMatchesWithQueryMatcher,
  hasExplicitWrittenDiacritics,
  normalizeOrthographicText,
} from './orthographicNormalizer';
import {
  cloneStrictHamzaConfig,
  isStrictHamzaConfig,
} from './hamzaEquivalence';
import {
  DEFAULT_ORTHOGRAPHIC_RULES,
  resolveMushafRasmRules,
  resolveOrthographicRules,
} from './presetsStorage';
import { decomposeRasmClusters, matchRasmClusters } from './mushafRasmMatcher';
import { parseSearchQuery } from './queryParser';
import {
  DEFAULT_DETACHED_WAW_SLICES,
  DETACHED_WAW_GROUP_LABEL,
  findDetachedWawPrefixMatchesInText,
  getRawSliceDiacriticMask,
  parseDetachedWawBoundaryQuery,
} from './wawPrefixSearch';

export type MatchReasonId =
  | 'literal_exact'
  | 'unify_alef'
  | 'unify_hamza_seats'
  | 'unify_taa_haa'
  | 'unify_yaa_maqsura'
  | 'ignore_diacritics_and_marks'
  | 'rasm_literal_exact'
  | 'rasm_harakat_ignored'
  | 'rasm_dagger_alif'
  | 'rasm_unify_alef'
  | 'rasm_unify_hamza_seats'
  | 'rasm_unify_alif_maqsura'
  | 'rasm_unify_taa'
  | 'dotless_exact'
  | 'dotless_dots_folded'
  | 'dotless_noon_folded'
  | 'dotless_dagger_alif_ignored'
  | 'dotless_hamza_or_alef_folded'
  | 'dotless_diacritics_ignored';

export interface MatchClassification {
  scope: 'whole_word' | 'partial_word';
  scopeLabel: string;
  reasonIds: MatchReasonId[];
  reasonLabels: string[];
}

export interface AyahMetaLookupEntry {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  juz?: number;
  page?: number;
}

export interface ClassifiedOccurrence {
  id: string;
  provenance: MatchProvenance;
  surfaceForm: string;
  tokenSpanStart: number;
  tokenSpanEnd: number;
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  juz?: number;
  page?: number;
  termIndex: number;
  queryTerm: string;
  classification: MatchClassification;
}

export interface GroupedSurfaceForm {
  surfaceForm: string;
  isDetachedWawGroup?: boolean;
  totalCount: number;
  activeCount: number;
  excludedOccurrenceCount: number;
  isFormExcluded: boolean;
  occurrences: ClassifiedOccurrence[];
  activeOccurrences: ClassifiedOccurrence[];
  surahCount: number;
  activeSurahCount: number;
  primaryScope: 'whole_word' | 'partial_word' | 'mixed';
  scopeSummaryLabel: string;
  reasonSummaryLabels: string[];
  firstCanonicalOrder: {
    surahNumber: number;
    ayahNumber: number;
    rawMatchStart: number;
  };
}

export type ResultsSortBy =
  | 'frequency_desc'
  | 'frequency_asc'
  | 'mushaf_order'
  | 'arabic_alpha';

export interface GroupedResultsSummary {
  forms: GroupedSurfaceForm[];
  excludedFormsList: GroupedSurfaceForm[];
  excludedIndividualOccurrences: ClassifiedOccurrence[];
  stats: {
    totalFormsBefore: number;
    totalFormsAfter: number;
    totalMatchesBefore: number;
    totalMatchesAfter: number;
    uniquePositionsBefore?: number;
    uniquePositionsAfter?: number;
    totalAyahsBefore: number;
    totalAyahsAfter: number;
    totalSurahsBefore: number;
    totalSurahsAfter: number;
    excludedFormsCount: number;
    excludedOccurrencesCount: number;
  };
}

const WAQF_AND_CONTROL_REGEX = /[\u06D6-\u06DC\u06DE-\u06E0\u06E9\uFEFF\u200E\u200F]/g;

export function stripWaqfAndControlMarks(text: string): string {
  return text.replace(WAQF_AND_CONTROL_REGEX, '').replace(/\s+/g, ' ').trim();
}

export function buildOccurrenceId(match: MatchProvenance): string {
  const termIdx = typeof match.termIndex === 'number' ? match.termIndex : 0;
  return `${match.surahNumber}:${match.ayahNumber}:${match.rawMatchStart}:${match.rawMatchEnd}:${termIdx}`;
}

function countUniqueRawIntervals(
  spans: ReadonlyArray<{ surahNumber: number; ayahNumber: number; rawMatchStart: number; rawMatchEnd: number }>
): number {
  if (spans.length === 0) return 0;
  const byAyah = new Map<string, Array<{ start: number; end: number }>>();
  for (const span of spans) {
    const key = `${span.surahNumber}:${span.ayahNumber}`;
    let list = byAyah.get(key);
    if (!list) {
      list = [];
      byAyah.set(key, list);
    }
    list.push({ start: span.rawMatchStart, end: span.rawMatchEnd });
  }
  let uniqueCount = 0;
  for (const intervals of byAyah.values()) {
    intervals.sort((a, b) => a.start - b.start || b.end - a.end);
    let currentEnd = -1;
    for (const iv of intervals) {
      if (currentEnd === -1 || iv.start >= currentEnd) {
        uniqueCount++;
        currentEnd = iv.end;
      } else if (iv.end > currentEnd) {
        currentEnd = iv.end;
      }
    }
  }
  return uniqueCount;
}

export interface LexicalSurfaceSpan {
  surfaceForm: string;
  tokenSpanStart: number;
  tokenSpanEnd: number;
}

/**
 * Extracts the complete original lexical word(s) intersecting [rawMatchStart, rawMatchEnd)
 * using UTF-16 whitespace tokens, stripping only standalone waqf/control marks so original
 * spelling, hamza seats, letters, and harakat remain strictly distinct.
 */
export function extractLexicalSurfaceSpan(
  rawAyahText: string,
  rawMatchStart: number,
  rawMatchEnd: number
): LexicalSurfaceSpan {
  const wsTokens = mapWhitespaceTokens(rawAyahText);
  const overlapping = wsTokens.filter(
    tok =>
      tok.startOffset < rawMatchEnd &&
      tok.endOffset > rawMatchStart &&
      stripWaqfAndControlMarks(tok.text).length > 0
  );

  if (overlapping.length === 0) {
    const fallback = stripWaqfAndControlMarks(rawAyahText.slice(rawMatchStart, rawMatchEnd));
    return {
      surfaceForm: fallback || rawAyahText.slice(rawMatchStart, rawMatchEnd).trim(),
      tokenSpanStart: rawMatchStart,
      tokenSpanEnd: rawMatchEnd,
    };
  }

  return {
    surfaceForm: overlapping.map(tok => stripWaqfAndControlMarks(tok.text)).join(' '),
    tokenSpanStart: overlapping[0].startOffset,
    tokenSpanEnd: overlapping[overlapping.length - 1].endOffset,
  };
}

const REASON_LABELS: Record<MatchReasonId, string> = {
  literal_exact: 'تطابق حرفي مباشر',
  unify_alef: 'توحيد الألفات (أ إ آ ٱ)',
  unify_hamza_seats: 'توحيد كراسي الهمزة',
  unify_taa_haa: 'توحيد التاء المربوطة والهاء',
  unify_yaa_maqsura: 'توحيد الألف المقصورة والياء',
  ignore_diacritics_and_marks: 'تجاهل التشكيل والضبط',
  rasm_literal_exact: 'تطابق الرسم والشكل حرفيًا',
  rasm_harakat_ignored: 'رسم المصحف (مع تجاهل الحركات)',
  rasm_dagger_alif: 'رسم المصحف (تضمن ألفًا خنجرية)',
  rasm_unify_alef: 'رسم المصحف: توحيد الألفات (ا ٱ أ إ آ)',
  rasm_unify_hamza_seats: 'رسم المصحف: توحيد كراسي الهمزة',
  rasm_unify_alif_maqsura: 'رسم المصحف: توحيد الألف المقصورة مع الألف (ى ↔ ا)',
  rasm_unify_taa: 'رسم المصحف: توحيد التاء المفتوحة والمربوطة (ت ↔ ة)',
  dotless_exact: 'تطابق بلا تنقيط مباشر',
  dotless_dots_folded: 'تجريد النقاط وتوحيد الرسم',
  dotless_noon_folded: 'توحيد النون في الرسم بلا تنقيط',
  dotless_dagger_alif_ignored: 'تجاهل الألف الخنجرية (ـٰ)',
  dotless_hamza_or_alef_folded: 'توحيد الألف والهمزة في الرسم بلا تنقيط',
  dotless_diacritics_ignored: 'تجاهل التشكيل والضبط',
};

const DOTLESS_MARKS_REGEX = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const DOTLESS_DAGGER_ALIF_REGEX = /\u0670/;
const DOTLESS_NOON_REGEX = /[نں]/;
const DOTLESS_ALEF_HAMZA_REGEX = /[اأإآٱءؤئ]/;

function stripMarksForDotlessDiff(text: string): string {
  return text.replace(DOTLESS_MARKS_REGEX, '');
}

function classifyDotlessMatchReasons(cleanMatched: string, cleanQuery: string): MatchReasonId[] {
  const reasonIds: MatchReasonId[] = [];
  if (cleanMatched === cleanQuery) {
    return ['dotless_exact'];
  }

  const matchedHasDagger = DOTLESS_DAGGER_ALIF_REGEX.test(cleanMatched);
  const queryHasDagger = DOTLESS_DAGGER_ALIF_REGEX.test(cleanQuery);
  if (matchedHasDagger && !queryHasDagger) {
    reasonIds.push('dotless_dagger_alif_ignored');
  }

  const bareMatched = stripMarksForDotlessDiff(cleanMatched);
  const bareQuery = stripMarksForDotlessDiff(cleanQuery);

  if (bareMatched !== bareQuery) {
    const matchedHasAlefHamza = DOTLESS_ALEF_HAMZA_REGEX.test(bareMatched);
    const queryHasAlefHamza = DOTLESS_ALEF_HAMZA_REGEX.test(bareQuery);
    const sameNoonSkeleton =
      DOTLESS_NOON_REGEX.test(bareMatched) !== DOTLESS_NOON_REGEX.test(bareQuery) ||
      (DOTLESS_NOON_REGEX.test(bareMatched) && bareMatched.includes('ن') !== bareQuery.includes('ن')) ||
      (DOTLESS_NOON_REGEX.test(bareQuery) && bareMatched.includes('ں') !== bareQuery.includes('ں'));

    if (sameNoonSkeleton) {
      reasonIds.push('dotless_noon_folded');
    }
    if (matchedHasAlefHamza || queryHasAlefHamza) {
      const stripAlefHamza = (s: string) => s.replace(/[اأإآٱءؤئ]/g, 'ا');
      const stripAlefHamzaAndNoon = (s: string) =>
        stripAlefHamza(s).replace(/[نں]/g, 'ن');
      if (stripAlefHamza(bareMatched) === stripAlefHamza(bareQuery)) {
        reasonIds.push('dotless_hamza_or_alef_folded');
      } else if (stripAlefHamzaAndNoon(bareMatched) !== stripAlefHamzaAndNoon(bareQuery)) {
        reasonIds.push('dotless_dots_folded');
      }
    } else if (
      bareMatched.replace(/[نں]/g, 'ن') !== bareQuery.replace(/[نں]/g, 'ن')
    ) {
      reasonIds.push('dotless_dots_folded');
    }
  } else if (cleanMatched !== cleanQuery && !matchedHasDagger) {
    reasonIds.push('dotless_diacritics_ignored');
  }

  if (reasonIds.length === 0) {
    reasonIds.push('dotless_diacritics_ignored');
  }

  return reasonIds;
}

const RASM_ABLATABLE_RULES: Array<{
  key: Exclude<keyof MushafRasmRulesConfig, 'matchScope'>;
  reasonId: MatchReasonId;
}> = [
  { key: 'unifyAlef', reasonId: 'rasm_unify_alef' },
  { key: 'unifyHamzaSeats', reasonId: 'rasm_unify_hamza_seats' },
  { key: 'unifyAlifMaqsuraWithAlef', reasonId: 'rasm_unify_alif_maqsura' },
  { key: 'unifyTaaMaftuhaAndMarbuta', reasonId: 'rasm_unify_taa' },
];

const ORTHO_ABLATABLE_RULES: Array<{
  key: Exclude<keyof OrthographicRulesConfig, 'matchScope' | 'hamzaConfig'>;
  reasonId: MatchReasonId;
}> = [
  { key: 'unifyAlef', reasonId: 'unify_alef' },
  { key: 'unifyHamzaSeats', reasonId: 'unify_hamza_seats' },
  { key: 'unifyTaaMarbutaAndHaa', reasonId: 'unify_taa_haa' },
  { key: 'unifyAlifMaqsuraAndYaa', reasonId: 'unify_yaa_maqsura' },
  { key: 'ignoreDiacriticsAndMarks', reasonId: 'ignore_diacritics_and_marks' },
];

/**
 * Classifies WHY a match succeeded by directly probing the central engine's normalizer
 * and Rasm cluster rules against the actual matched slice and full lexical token.
 */
export function classifyMatchWithEngine(
  match: MatchProvenance,
  surfaceSpan: LexicalSurfaceSpan,
  mode: SearchMode,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  mushafRasmRules?: Partial<MushafRasmRulesConfig>,
  boundaryMode?: SearchBoundaryMode,
  dotlessSearch?: boolean | CentralDotlessSearchOptions
): MatchClassification {
  const cleanMatched = stripWaqfAndControlMarks(match.matchedSlice);
  const cleanQuery = stripWaqfAndControlMarks(match.query);
  const effectiveBoundaryMode: SearchBoundaryMode = boundaryMode ?? 'none';

  const effectiveDotless = resolveEffectiveDotlessSearch(dotlessSearch);
  if (effectiveDotless) {
    const bareFull = stripMarksForDotlessDiff(surfaceSpan.surfaceForm).replace(/\s+/g, '');
    const bareMatched = stripMarksForDotlessDiff(cleanMatched).replace(/\s+/g, '');
    const isWholeWord =
      (effectiveBoundaryMode === 'whole_word') ||
      (bareFull.length > 0 && bareFull === bareMatched);
    const reasonIds = classifyDotlessMatchReasons(cleanMatched, cleanQuery);
    return {
      scope: isWholeWord ? 'whole_word' : 'partial_word',
      scopeLabel: isWholeWord ? 'بلا تنقيط · كلمة كاملة' : 'بلا تنقيط · جزء من كلمة',
      reasonIds,
      reasonLabels: reasonIds.map(id => REASON_LABELS[id]),
    };
  }

  if (mode === 'mushaf_rasm') {
    const fullClusters = decomposeRasmClusters(surfaceSpan.surfaceForm);
    const matchedClusters = decomposeRasmClusters(cleanMatched);
    const resolvedRasm = resolveMushafRasmRules(mushafRasmRules);
    const isWholeWord =
      resolvedRasm.matchScope === 'whole_word' ||
      (fullClusters.length > 0 && matchedClusters.length === fullClusters.length);

    const reasonIds: MatchReasonId[] = [];
    const queryClusters = decomposeRasmClusters(cleanQuery);
    const queryHasDagger = queryClusters.some(c => c.hasDaggerAlif);
    const matchedHasDagger = matchedClusters.some(c => c.hasDaggerAlif);

    if (matchedHasDagger && !queryHasDagger) {
      reasonIds.push('rasm_dagger_alif');
    }

    if (cleanMatched === cleanQuery) {
      reasonIds.push('rasm_literal_exact');
    } else {
      for (const ruleEntry of RASM_ABLATABLE_RULES) {
        if (!resolvedRasm[ruleEntry.key]) continue;
        const ablatedRasm: MushafRasmRulesConfig = {
          ...resolvedRasm,
          [ruleEntry.key]: false,
        };
        if (
          matchRasmClusters(matchedClusters, queryClusters, ablatedRasm, {
            boundaryMode: effectiveBoundaryMode,
          }).length === 0
        ) {
          reasonIds.push(ruleEntry.reasonId);
        }
      }

      if (reasonIds.length === 0) {
        reasonIds.push('rasm_harakat_ignored');
      }
    }

    return {
      scope: isWholeWord ? 'whole_word' : 'partial_word',
      scopeLabel: isWholeWord ? 'رسم المصحف · كلمة كاملة' : 'رسم المصحف · جزء من كلمة',
      reasonIds,
      reasonLabels: reasonIds.map(id => REASON_LABELS[id]),
    };
  }

  const rules = resolveOrthographicRules(orthographicRules ?? DEFAULT_ORTHOGRAPHIC_RULES);
  const normFull = normalizeOrthographicText(surfaceSpan.surfaceForm, rules).text;
  const normMatchedRes = normalizeOrthographicText(cleanMatched, rules);
  const normMatched = normMatchedRes.text;
  const isWholeWord =
    rules.matchScope === 'whole_word' ||
    (normFull.length > 0 && normFull === normMatched);

  const reasonIds: MatchReasonId[] = [];

  if (cleanMatched === cleanQuery) {
    reasonIds.push('literal_exact');
  } else {
    for (const ruleEntry of ORTHO_ABLATABLE_RULES) {
      if (ruleEntry.key === 'ignoreDiacriticsAndMarks') {
        if (!rules.ignoreDiacriticsAndMarks) continue;
        const ablatedRules: OrthographicRulesConfig = {
          ...rules,
          ignoreDiacriticsAndMarks: false,
        };
        if (
          !doNormalizedTextsMatch(cleanMatched, cleanQuery, ablatedRules, {
            checkDiacritics: true,
            requireFullLength: true,
          })
        ) {
          reasonIds.push(ruleEntry.reasonId);
        }
        continue;
      }

      if (ruleEntry.key === 'unifyHamzaSeats') {
        const hasHamzaCustomization = rules.hamzaConfig
          ? !isStrictHamzaConfig(rules.hamzaConfig)
          : false;
        if (!hasHamzaCustomization) continue;
        const ablatedRules: OrthographicRulesConfig = {
          ...rules,
          unifyHamzaSeats: false,
          hamzaConfig: cloneStrictHamzaConfig(),
        };
        if (
          !doNormalizedTextsMatch(cleanMatched, cleanQuery, ablatedRules, {
            checkDiacritics: false,
            requireFullLength: true,
          })
        ) {
          reasonIds.push(ruleEntry.reasonId);
        }
        continue;
      }

      if (!rules[ruleEntry.key]) continue;
      const ablatedRules: OrthographicRulesConfig = {
        ...rules,
        [ruleEntry.key]: false,
      };
      if (
        !doNormalizedTextsMatch(cleanMatched, cleanQuery, ablatedRules, {
          checkDiacritics: false,
          requireFullLength: true,
        })
      ) {
        reasonIds.push(ruleEntry.reasonId);
      }
    }

    if (reasonIds.length === 0) {
      const normQueryRes = normalizeOrthographicText(cleanQuery, rules);
      const mSlots = normMatchedRes.slotDiacritics || [];
      const qSlots = normQueryRes.slotDiacritics || [];
      let hasDiacriticDiff = mSlots.length !== qSlots.length;
      if (!hasDiacriticDiff) {
        for (let i = 0; i < mSlots.length; i++) {
          if (mSlots[i] !== qSlots[i]) {
            hasDiacriticDiff = true;
            break;
          }
        }
      }
      if (hasDiacriticDiff) {
        reasonIds.push('ignore_diacritics_and_marks');
      } else {
        // Fallback for non-identical surface/query difference not attributable to any active ruleId
        reasonIds.push('literal_exact');
      }
    }
  }

  return {
    scope: isWholeWord ? 'whole_word' : 'partial_word',
    scopeLabel: isWholeWord ? 'تطابق كامل' : 'تطابق جزئي داخل الكلمة',
    reasonIds,
    reasonLabels: reasonIds.map(id => REASON_LABELS[id]),
  };
}

export interface ContextualSnippet {
  prefixEllipsis: boolean;
  beforeText: string;
  matchedText: string;
  afterText: string;
  suffixEllipsis: boolean;
  highlightSpans: Array<{
    rawStart: number;
    rawEnd: number;
    term?: string;
    termIndex?: number;
  }>;
}

/**
 * Builds a clean Arabic-ligature-safe contextual snippet around [tokenSpanStart, tokenSpanEnd)
 * aligned to whitespace token boundaries for clean context truncation, while computing exact
 * relative [rawStart, rawEnd) highlight spans inside matchedText when provenance bounds are given.
 */
export function buildContextualSnippet(
  rawAyahText: string,
  tokenSpanStart: number,
  tokenSpanEnd: number,
  contextWordsRadius = 6,
  exactMatch?: {
    rawMatchStart: number;
    rawMatchEnd: number;
    termIndex?: number;
    queryTerm?: string;
  }
): ContextualSnippet {
  const wsTokens = mapWhitespaceTokens(rawAyahText);
  if (wsTokens.length === 0) {
    const slice = rawAyahText.slice(tokenSpanStart, tokenSpanEnd);
    const relStart = exactMatch ? Math.max(0, exactMatch.rawMatchStart - tokenSpanStart) : 0;
    const relEnd = exactMatch ? Math.min(slice.length, exactMatch.rawMatchEnd - tokenSpanStart) : slice.length;
    return {
      prefixEllipsis: false,
      beforeText: '',
      matchedText: slice,
      afterText: '',
      suffixEllipsis: false,
      highlightSpans:
        relEnd > relStart
          ? [
              {
                rawStart: relStart,
                rawEnd: relEnd,
                term: exactMatch?.queryTerm,
                termIndex: exactMatch?.termIndex,
              },
            ]
          : [],
    };
  }

  let firstMatchIdx = wsTokens.findIndex(
    tok => tok.startOffset < tokenSpanEnd && tok.endOffset > tokenSpanStart
  );
  if (firstMatchIdx === -1) firstMatchIdx = 0;

  let lastMatchIdx = firstMatchIdx;
  for (let i = firstMatchIdx; i < wsTokens.length; i++) {
    if (wsTokens[i].startOffset < tokenSpanEnd && wsTokens[i].endOffset > tokenSpanStart) {
      lastMatchIdx = i;
    }
  }

  const windowStartIdx = Math.max(0, firstMatchIdx - contextWordsRadius);
  const windowEndIdx = Math.min(wsTokens.length - 1, lastMatchIdx + contextWordsRadius);

  const beforeTokens = wsTokens.slice(windowStartIdx, firstMatchIdx);
  const matchedTokens = wsTokens.slice(firstMatchIdx, lastMatchIdx + 1);
  const afterTokens = wsTokens.slice(lastMatchIdx + 1, windowEndIdx + 1);

  const matchedStartOffset = matchedTokens[0].startOffset;
  const matchedEndOffset = matchedTokens[matchedTokens.length - 1].endOffset;
  const matchedText = rawAyahText.slice(matchedStartOffset, matchedEndOffset);

  const absStart = exactMatch ? exactMatch.rawMatchStart : tokenSpanStart;
  const absEnd = exactMatch ? exactMatch.rawMatchEnd : tokenSpanEnd;
  const relStart = Math.max(0, absStart - matchedStartOffset);
  const relEnd = Math.min(matchedText.length, absEnd - matchedStartOffset);

  return {
    prefixEllipsis: windowStartIdx > 0,
    beforeText: beforeTokens.map(t => t.text).join(' '),
    matchedText,
    afterText: afterTokens.map(t => t.text).join(' '),
    suffixEllipsis: windowEndIdx < wsTokens.length - 1,
    highlightSpans:
      relEnd > relStart
        ? [
            {
              rawStart: relStart,
              rawEnd: relEnd,
              term: exactMatch?.queryTerm,
              termIndex: exactMatch?.termIndex,
            },
          ]
        : [],
  };
}

export interface GroupAndClassifyInput {
  matches: MatchProvenance[];
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  boundaryMode?: SearchBoundaryMode;
  termBoundaryModes?: SearchBoundaryMode[];
  reading?: QuranReading;
  ayahMetaMap?: Map<string, AyahMetaLookupEntry>;
  excludedForms?: Set<string>;
  excludedOccurrenceIds?: Set<string>;
  sortBy?: ResultsSortBy;
  filterText?: string;
  dotlessSearch?: boolean | CentralDotlessSearchOptions;
  /** Whether detached initial waw prefix matches are included for 'و ' queries */
  includeDetachedWaw?: boolean;
}

const ARABIC_COLLATOR = new Intl.Collator('ar', { sensitivity: 'base' });

export interface SurfaceFormFilterOptions {
  mode: SearchMode;
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  dotlessSearch?: boolean | CentralDotlessSearchOptions;
  /** Whether detached initial waw prefix matches are included for 'و ' queries */
  includeDetachedWaw?: boolean;
  /** Optional explicit flag when evaluating the unified detached-waw group ('الواو المفصولة') */
  isDetachedWawGroup?: boolean;
  /** Optional raw matched slices present in the unified detached-waw group (e.g. ['وَ', 'وَّ']) */
  detachedWawSlices?: readonly string[];
}

export function getDetachedWawGroupSlices(
  group: Pick<GroupedSurfaceForm, 'isDetachedWawGroup' | 'activeOccurrences'>
): string[] | undefined {
  if (!group.isDetachedWawGroup) return undefined;
  const set = new Set<string>();
  for (let i = 0; i < group.activeOccurrences.length; i++) {
    set.add(group.activeOccurrences[i].provenance.matchedSlice);
  }
  return Array.from(set);
}

/**
 * Evaluates whether a grouped lexical surfaceForm matches the sidebar internal filter
 * using the exact active search mode and matching/normalization rules (zero overrides).
 */
export function matchesSurfaceFormFilter(
  surfaceForm: string,
  filterText: string,
  options: SurfaceFormFilterOptions
): boolean {
  const parsed = parseSearchQuery(filterText, { mode: options.mode });
  if (parsed.kind === 'empty') return true;
  if (parsed.kind === 'invalid') return false;
  if (!surfaceForm) return false;

  const effectiveDotless = resolveEffectiveDotlessSearch(options.dotlessSearch);
  const orthoRules = resolveOrthographicRules(
    options.orthographicRules ?? DEFAULT_ORTHOGRAPHIC_RULES
  );

  // Check logical detached-waw boundary queries ('و ') identically to UnifiedQuranSearchEngine
  const resolveBoundary = (termIndex: number): SearchBoundaryMode =>
    parsed.parsedTerms?.[termIndex]?.boundaryMode ??
    parsed.termBoundaryModes?.[termIndex] ??
    parsed.boundaryMode ??
    (parsed.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none');

  const includeDetachedWaw = options.includeDetachedWaw === true;
  const isUnifiedDetachedWaw =
    options.isDetachedWawGroup === true || surfaceForm === DETACHED_WAW_GROUP_LABEL;

  if (
    !includeDetachedWaw &&
    isUnifiedDetachedWaw &&
    parsed.terms.every((term, termIndex) =>
      parseDetachedWawBoundaryQuery(term, resolveBoundary(termIndex)) !== null
    )
  ) {
    return false;
  }

  if (
    includeDetachedWaw &&
    parsed.terms.some((term, termIndex) =>
      parseDetachedWawBoundaryQuery(term, resolveBoundary(termIndex)) !== null
    )
  ) {
    return parsed.terms.some((term, termIndex) => {
      const boundaryMode = resolveBoundary(termIndex);
      const wawQuery = parseDetachedWawBoundaryQuery(term, boundaryMode);
      if (wawQuery) {
        const checkWrittenDiacritics =
          !effectiveDotless &&
          options.mode === 'orthographic' &&
          !orthoRules.ignoreDiacriticsAndMarks;
        if (isUnifiedDetachedWaw) {
          if (!checkWrittenDiacritics || wawQuery.requiredDiacriticMask === 0) {
            return true;
          }
          const req = wawQuery.requiredDiacriticMask;
          const slices = options.detachedWawSlices ?? DEFAULT_DETACHED_WAW_SLICES;
          return slices.some(
            slice => (getRawSliceDiacriticMask(slice) & req) === req
          );
        }
        if (
          findDetachedWawPrefixMatchesInText(surfaceForm, wawQuery, checkWrittenDiacritics)
            .length > 0
        ) {
          return true;
        }
        // Union with traditional word-final boundary match (e.g. أَوْ, هُوَ)
      }
      if (effectiveDotless) {
        const scopeWholeWord =
          options.mode === 'mushaf_rasm'
            ? options.mushafRasmRules?.matchScope === 'whole_word'
            : options.orthographicRules?.matchScope === 'whole_word';
        return (
          findStandardsMatchesInText(surfaceForm, term, effectiveDotless.profile, {
            boundaryMode: scopeWholeWord ? 'whole_word' : boundaryMode,
            forceDotless: true,
            dotlessMatchMode: effectiveDotless.dotlessMatchMode,
            standaloneHamzaMode: effectiveDotless.standaloneHamzaMode,
          }).length > 0
        );
      }
      if (options.mode === 'mushaf_rasm') {
        const queryClusters = decomposeRasmClusters(term);
        if (queryClusters.length === 0) return false;
        return (
          matchRasmClusters(
            decomposeRasmClusters(surfaceForm),
            queryClusters,
            options.mushafRasmRules,
            { boundaryMode }
          ).length > 0
        );
      }
      const normTarget = normalizeOrthographicText(surfaceForm, orthoRules);
      const wholeWordOnly = orthoRules.matchScope === 'whole_word';
      const endsAtWordBoundary =
        !wholeWordOnly && boundaryMode === 'ends_at_word_boundary';
      const normQuery = normalizeOrthographicText(term, orthoRules);
      if (!normQuery.text) return false;
      const checkWrittenDiacritics =
        !orthoRules.ignoreDiacriticsAndMarks &&
        hasExplicitWrittenDiacritics(normQuery.slotDiacritics);
      const matcher = createOrthographicQueryMatcher(normQuery, orthoRules, {
        wholeWordOnly,
        endsAtWordBoundary,
        checkWrittenDiacritics,
      });
      return findMatchesWithQueryMatcher(normTarget, matcher).length > 0;
    });
  }

  if (effectiveDotless) {
    const scopeWholeWord =
      options.mode === 'mushaf_rasm'
        ? options.mushafRasmRules?.matchScope === 'whole_word'
        : options.orthographicRules?.matchScope === 'whole_word';
    return parsed.terms.some((term, termIndex) => {
      const parsedBoundary: SearchBoundaryMode = resolveBoundary(termIndex);
      const boundaryMode: SearchBoundaryMode = scopeWholeWord
        ? 'whole_word'
        : parsedBoundary;
      return (
        findStandardsMatchesInText(surfaceForm, term, effectiveDotless.profile, {
          boundaryMode,
          forceDotless: true,
          dotlessMatchMode: effectiveDotless.dotlessMatchMode,
          standaloneHamzaMode: effectiveDotless.standaloneHamzaMode,
        }).length > 0
      );
    });
  }

  if (options.mode === 'mushaf_rasm') {
    const targetClusters = decomposeRasmClusters(surfaceForm);
    return parsed.terms.some((term, termIndex) => {
      const boundaryMode: SearchBoundaryMode = resolveBoundary(termIndex);
      const queryClusters = decomposeRasmClusters(term);
      if (queryClusters.length === 0) return false;
      return (
        matchRasmClusters(targetClusters, queryClusters, options.mushafRasmRules, {
          boundaryMode,
        }).length > 0
      );
    });
  }

  const normTarget = normalizeOrthographicText(surfaceForm, orthoRules);
  const wholeWordOnly = orthoRules.matchScope === 'whole_word';

  return parsed.terms.some((term, termIndex) => {
    const boundaryMode: SearchBoundaryMode = resolveBoundary(termIndex);
    const endsAtWordBoundary =
      !wholeWordOnly && boundaryMode === 'ends_at_word_boundary';
    const normQuery = normalizeOrthographicText(term, orthoRules);
    if (!normQuery.text) return false;
    const checkWrittenDiacritics =
      !orthoRules.ignoreDiacriticsAndMarks &&
      hasExplicitWrittenDiacritics(normQuery.slotDiacritics);
    const matcher = createOrthographicQueryMatcher(normQuery, orthoRules, {
      wholeWordOnly,
      endsAtWordBoundary,
      checkWrittenDiacritics,
    });
    return findMatchesWithQueryMatcher(normTarget, matcher).length > 0;
  });
}

/**
 * Classifies, groups, filters, and computes before/after exclusion counts
 * from UnifiedQuranSearchEngine matches.
 */
export function groupAndClassifyMatches(input: GroupAndClassifyInput): GroupedResultsSummary {
  const {
    matches,
    mode,
    orthographicRules,
    mushafRasmRules,
    boundaryMode,
    termBoundaryModes,
    ayahMetaMap,
    excludedForms = new Set<string>(),
    excludedOccurrenceIds = new Set<string>(),
    sortBy = 'frequency_desc',
    filterText = '',
    dotlessSearch,
    includeDetachedWaw = false,
  } = input;

  const effectiveDotless = resolveEffectiveDotlessSearch(dotlessSearch);
  const dotlessKey = effectiveDotless
    ? `dotless:${effectiveDotless.dotlessMatchMode}:${effectiveDotless.standaloneHamzaMode}:${effectiveDotless.profile.id}:${effectiveDotless.profile.hash || ''}`
    : 'dotted';
  const detachedWawKey = includeDetachedWaw ? 'dw:1' : 'dw:0';
  const effectiveBoundaryMode: SearchBoundaryMode = boundaryMode ?? 'none';
  const classificationCache = new Map<string, MatchClassification>();
  const formBuckets = new Map<string, ClassifiedOccurrence[]>();
  const detachedWawGroupKeys = new Set<string>();

  const totalAyahsBeforeSet = new Set<string>();
  const totalSurahsBeforeSet = new Set<number>();
  const totalAyahsAfterSet = new Set<string>();
  const totalSurahsAfterSet = new Set<number>();

  for (const match of matches) {
    const surfaceSpan = extractLexicalSurfaceSpan(
      match.rawAyahText,
      match.rawMatchStart,
      match.rawMatchEnd
    );
    const termIndex = typeof match.termIndex === 'number' ? match.termIndex : 0;
    const matchBoundaryMode: SearchBoundaryMode =
      termBoundaryModes?.[termIndex] ?? effectiveBoundaryMode;
    const cacheKey = `${dotlessKey}|${detachedWawKey}|${surfaceSpan.surfaceForm}|${match.matchedSlice}|${match.query}|${matchBoundaryMode}`;
    let classification = classificationCache.get(cacheKey);
    if (!classification) {
      classification = classifyMatchWithEngine(
        match,
        surfaceSpan,
        mode,
        orthographicRules,
        mushafRasmRules,
        matchBoundaryMode,
        dotlessSearch
      );
      classificationCache.set(cacheKey, classification);
    }

    const metaKey = `${match.surahNumber}:${match.ayahNumber}`;
    const meta = ayahMetaMap?.get(metaKey);

    const classified: ClassifiedOccurrence = {
      id: buildOccurrenceId(match),
      provenance: match,
      surfaceForm: surfaceSpan.surfaceForm,
      tokenSpanStart: surfaceSpan.tokenSpanStart,
      tokenSpanEnd: surfaceSpan.tokenSpanEnd,
      surahNumber: match.surahNumber,
      surahName: meta?.surahName || `سورة ${match.surahNumber}`,
      ayahNumber: match.ayahNumber,
      juz: meta?.juz,
      page: meta?.page,
      termIndex,
      queryTerm: match.query,
      classification,
    };

    totalAyahsBeforeSet.add(metaKey);
    totalSurahsBeforeSet.add(match.surahNumber);

    // ONLY structurally detached initial waw matches (wawPrefix === true) merge into
    // «الواو المفصولة». Traditional word-final waw matches (e.g. أَوْ, هُوَ) keep their
    // original Quranic surface forms.
    const isDetachedWawMatch = match.wawPrefix === true;
    const groupKey = isDetachedWawMatch
      ? DETACHED_WAW_GROUP_LABEL
      : surfaceSpan.surfaceForm;

    if (isDetachedWawMatch) {
      detachedWawGroupKeys.add(groupKey);
    }

    const bucket = formBuckets.get(groupKey) || [];
    bucket.push(classified);
    formBuckets.set(groupKey, bucket);
  }

  const allGroups: GroupedSurfaceForm[] = [];
  const excludedFormsList: GroupedSurfaceForm[] = [];
  const excludedIndividualOccurrences: ClassifiedOccurrence[] = [];

  let totalMatchesAfter = 0;
  let totalFormsAfter = 0;
  let excludedFormsCount = 0;
  let excludedOccurrencesCount = 0;
  const allActiveProvenance: MatchProvenance[] = [];

  for (const [surfaceForm, rawOccurrences] of formBuckets.entries()) {
    const occurrences = [...rawOccurrences].sort(
      (a, b) =>
        a.surahNumber - b.surahNumber ||
        a.ayahNumber - b.ayahNumber ||
        a.provenance.rawMatchStart - b.provenance.rawMatchStart ||
        a.termIndex - b.termIndex
    );

    const isFormExcluded = excludedForms.has(surfaceForm);
    const activeOccurrences: ClassifiedOccurrence[] = [];

    for (const occ of occurrences) {
      const isIndividuallyExcluded = excludedOccurrenceIds.has(occ.id);
      if (isFormExcluded || isIndividuallyExcluded) {
        excludedOccurrencesCount++;
        if (!isFormExcluded && isIndividuallyExcluded) {
          excludedIndividualOccurrences.push(occ);
        }
      } else {
        activeOccurrences.push(occ);
        allActiveProvenance.push(occ.provenance);
        totalMatchesAfter++;
        totalAyahsAfterSet.add(`${occ.surahNumber}:${occ.ayahNumber}`);
        totalSurahsAfterSet.add(occ.surahNumber);
      }
    }

    const allSurahs = new Set(occurrences.map(o => o.surahNumber));
    const activeSurahs = new Set(activeOccurrences.map(o => o.surahNumber));
    const wholeCount = occurrences.filter(o => o.classification.scope === 'whole_word').length;
    const partialCount = occurrences.length - wholeCount;

    let primaryScope: 'whole_word' | 'partial_word' | 'mixed' = 'whole_word';
    let scopeSummaryLabel = occurrences[0].classification.scopeLabel;
    if (wholeCount > 0 && partialCount > 0) {
      primaryScope = 'mixed';
      scopeSummaryLabel = effectiveDotless
        ? 'بلا تنقيط · كامل وجزئي'
        : mode === 'mushaf_rasm'
          ? 'رسم المصحف · كامل وجزئي'
          : 'تطابق كامل وجزئي';
    } else if (partialCount > 0) {
      primaryScope = 'partial_word';
    }

    const reasonSet = new Set<string>();
    for (const occ of occurrences) {
      for (const lbl of occ.classification.reasonLabels) {
        reasonSet.add(lbl);
      }
    }

    const group: GroupedSurfaceForm = {
      surfaceForm,
      ...(detachedWawGroupKeys.has(surfaceForm) ? { isDetachedWawGroup: true } : {}),
      totalCount: occurrences.length,
      activeCount: activeOccurrences.length,
      excludedOccurrenceCount: occurrences.length - activeOccurrences.length,
      isFormExcluded,
      occurrences,
      activeOccurrences,
      surahCount: allSurahs.size,
      activeSurahCount: activeSurahs.size,
      primaryScope,
      scopeSummaryLabel,
      reasonSummaryLabels: Array.from(reasonSet),
      firstCanonicalOrder: {
        surahNumber: occurrences[0].surahNumber,
        ayahNumber: occurrences[0].ayahNumber,
        rawMatchStart: occurrences[0].provenance.rawMatchStart,
      },
    };

    if (isFormExcluded) {
      excludedFormsCount++;
      excludedFormsList.push(group);
    } else if (activeOccurrences.length > 0) {
      totalFormsAfter++;
      allGroups.push(group);
    }
  }

  // Optional internal filter inside the results list (aligned with active mode & rules)
  const trimmedFilter = filterText.trim();
  const visibleForms = trimmedFilter
    ? allGroups.filter(group =>
        matchesSurfaceFormFilter(group.surfaceForm, filterText, {
          mode,
          orthographicRules,
          mushafRasmRules,
          dotlessSearch,
          includeDetachedWaw,
          isDetachedWawGroup: group.isDetachedWawGroup,
          detachedWawSlices: getDetachedWawGroupSlices(group),
        })
      )
    : allGroups;

  const sortedForms = [...visibleForms].sort((a, b) => {
    switch (sortBy) {
      case 'frequency_asc':
        return (
          a.activeCount - b.activeCount ||
          a.firstCanonicalOrder.surahNumber - b.firstCanonicalOrder.surahNumber ||
          a.firstCanonicalOrder.ayahNumber - b.firstCanonicalOrder.ayahNumber
        );
      case 'mushaf_order':
        return (
          a.firstCanonicalOrder.surahNumber - b.firstCanonicalOrder.surahNumber ||
          a.firstCanonicalOrder.ayahNumber - b.firstCanonicalOrder.ayahNumber ||
          a.firstCanonicalOrder.rawMatchStart - b.firstCanonicalOrder.rawMatchStart
        );
      case 'arabic_alpha':
        return ARABIC_COLLATOR.compare(a.surfaceForm, b.surfaceForm);
      case 'frequency_desc':
      default:
        return (
          b.activeCount - a.activeCount ||
          a.firstCanonicalOrder.surahNumber - b.firstCanonicalOrder.surahNumber ||
          a.firstCanonicalOrder.ayahNumber - b.firstCanonicalOrder.ayahNumber
        );
    }
  });

  excludedFormsList.sort((a, b) => b.totalCount - a.totalCount);
  excludedIndividualOccurrences.sort(
    (a, b) =>
      a.surahNumber - b.surahNumber ||
      a.ayahNumber - b.ayahNumber ||
      a.provenance.rawMatchStart - b.provenance.rawMatchStart
  );

  return {
    forms: sortedForms,
    excludedFormsList,
    excludedIndividualOccurrences,
    stats: {
      totalFormsBefore: formBuckets.size,
      totalFormsAfter,
      totalMatchesBefore: matches.length,
      totalMatchesAfter,
      uniquePositionsBefore: countUniqueRawIntervals(matches),
      uniquePositionsAfter: countUniqueRawIntervals(allActiveProvenance),
      totalAyahsBefore: totalAyahsBeforeSet.size,
      totalAyahsAfter: totalAyahsAfterSet.size,
      totalSurahsBefore: totalSurahsBeforeSet.size,
      totalSurahsAfter: totalSurahsAfterSet.size,
      excludedFormsCount,
      excludedOccurrencesCount,
    },
  };
}
