/**
 * Unified Word Comparison Analytics Engine (QueryGroup-Centric Architecture)
 * - Runs exclusively through UnifiedQuranSearchEngine (Two-Mode: 'orthographic' | 'mushaf_rasm').
 * - Enforces explicit QueryGroup -> QueryItem -> Occurrence -> ComparisonStatistics hierarchy.
 * - Preserves '/' group cohesion (no group flattening), multi-word phrases, overlapping span
 *   deduplication (totalMatches vs uniquePositionsCount), and group/item-scoped exclusions.
 */

import {
  ComparisonSession,
  ComparisonStatistics,
  ExcludedWordInstance,
  Occurrence,
  QueryGroup,
  QueryGroupStatistics,
  QueryItem,
  QueryItemStatistics,
  QuranSurahCorpus,
  SurahWordBreakdownRow,
  WordAffixStats,
  WordAyahMatch,
  WordComparisonReport,
  WordDispersionSurahItem,
  WordFormVariant,
  WordOccurItem,
  WordPairCooccurrence,
  WordSingleStats,
} from '../types';
import {
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  QuranReading,
  RasmBoundaryMode,
  SearchBoundaryMode,
  SearchMode,
} from './types';
import { getSharedSearchEngine } from './searchEngine';
import { normalizeOrthographicText } from './orthographicNormalizer';
import { DEFAULT_ORTHOGRAPHIC_RULES } from './presetsStorage';
import { mapWhitespaceTokens, tokenizeAyah } from './tokenizer';
import { parseSearchQuery } from './queryParser';
import { stripWaqfAndControlMarks } from './searchResultGrouping';
import { HighlightSpanInput } from './highlightSpans';
import { countUniquePhysicalSpans } from './queryMatchAggregation';
import { getCleanSurahName } from '../utils/arabic';

function formatSurahTitle(rawName: string): string {
  return getCleanSurahName(rawName) || rawName;
}

export function classifyAffixes(
  tokenRaw: string,
  queryWord: string,
  rules?: Partial<OrthographicRulesConfig>
): {
  prefix: keyof WordAffixStats['prefixes'];
  suffix: keyof WordAffixStats['suffixes'];
} {
  const effectiveRules: OrthographicRulesConfig = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    unifyAlifMaqsuraAndYaa: true,
    unifyTaaMarbutaAndHaa: true,
    ...(rules || {}),
  };

  const normToken = normalizeOrthographicText(tokenRaw, effectiveRules).text;
  const normQuery = normalizeOrthographicText(queryWord, effectiveRules).text;

  let baseQuery = normQuery;
  if (!/^[إأآ]/.test(queryWord.trim()) && normQuery.startsWith('ال') && normQuery.length >= 4) {
    baseQuery = normQuery.slice(2);
  }

  let prefix: keyof WordAffixStats['prefixes'] = 'bare';
  if (/^(وال|فال|بال|كال|لل|ولل|فلل|وبال|فبال|وكال|فكال)/.test(normToken)) {
    prefix = 'compound';
  } else if (normToken.startsWith('ال')) {
    prefix = 'al';
  } else if (normToken.startsWith('و') && normToken !== baseQuery) {
    prefix = 'wa';
  } else if (normToken.startsWith('ف') && normToken !== baseQuery) {
    prefix = 'fa';
  } else if (normToken.startsWith('ب') && normToken !== baseQuery) {
    prefix = 'bi';
  } else if (normToken.startsWith('ل') && normToken !== baseQuery) {
    prefix = 'li';
  } else if (normToken.startsWith('ك') && normToken !== baseQuery) {
    prefix = 'ka';
  } else if (normToken.startsWith('س') && normToken !== baseQuery) {
    prefix = 'sa';
  }

  const cleanRaw = tokenRaw
    .replace(/[\u06D6-\u06E4\u06E8-\u06ED\u0610-\u061A\u0640\uFEFF\u200B-\u200F]/g, '')
    .trim();

  let suffix: keyof WordAffixStats['suffixes'] = 'bare';
  if (/[\u064B\u064C\u064D\u0656\u0657\u065E][\u0627\u0670\u0649\u064A]?$/.test(cleanRaw)) {
    suffix = 'tanween';
  } else if (
    (normToken.endsWith('ها') ||
      normToken.endsWith('هم') ||
      normToken.endsWith('هن') ||
      normToken.endsWith('هما') ||
      (normToken.endsWith('ه') && !baseQuery.endsWith('ه'))) &&
    !baseQuery.endsWith('ها') &&
    !baseQuery.endsWith('هم') &&
    !baseQuery.endsWith('هن')
  ) {
    suffix = 'pronounHa';
  } else if (
    (normToken.endsWith('كم') ||
      normToken.endsWith('كما') ||
      normToken.endsWith('كن') ||
      (normToken.endsWith('ك') && !baseQuery.endsWith('ك'))) &&
    !baseQuery.endsWith('كم') &&
    !baseQuery.endsWith('كن')
  ) {
    suffix = 'pronounKa';
  } else if (
    (normToken.endsWith('نا') || (normToken.endsWith('ي') && !baseQuery.endsWith('ي'))) &&
    !baseQuery.endsWith('نا')
  ) {
    suffix = 'pronounYa';
  } else {
    const isPluralYeen =
      normToken.endsWith('ين') &&
      !baseQuery.endsWith('ين') &&
      !/\u064E\u064A\u0652?\u0646[\u064B-\u0652]?$|\u064A\u0651[\u064B-\u0652]*\u0646[\u064B-\u0652]?$|\u0646[\u064F\u0650]$/.test(
        cleanRaw
      );
    const isPluralWoon =
      normToken.endsWith('ون') &&
      !baseQuery.endsWith('ون') &&
      !/\u064E\u0648\u0652?\u0646[\u064B-\u0652]?$|\u0648\u0651[\u064B-\u0652]*\u0646[\u064B-\u0652]?$|\u0646[\u064F\u0650]$/.test(
        cleanRaw
      );
    const isPluralAat = normToken.endsWith('ات') && !baseQuery.endsWith('ات');

    if (isPluralWoon || isPluralYeen || isPluralAat) {
      suffix = 'pluralNun';
    }
  }

  return { prefix, suffix };
}

/**
 * Deduplicates physical overlapping spans within each (surah, verse) using raw UTF-16 intervals.
 * Disjoint positions (even adjacent tokens separated by whitespace) stay separate.
 */
export function countMergedUniquePositions(
  occs: ReadonlyArray<{
    surahNumber: number;
    verseNumber: number;
    rawMatchStart: number;
    rawMatchEnd: number;
  }>
): number {
  return countUniquePhysicalSpans(occs);
}

/**
 * Exact word-gap distance between two match occurrences in the same verse.
 * Overlapping spans -> 0 words between; directly adjacent -> 0 words between.
 */
function computeOccurrenceWordGap(wordIndicesA: number[], wordIndicesB: number[]): number {
  if (wordIndicesA.length === 0 || wordIndicesB.length === 0) return 0;
  const aMin = wordIndicesA[0];
  const aMax = wordIndicesA[wordIndicesA.length - 1];
  const bMin = wordIndicesB[0];
  const bMax = wordIndicesB[wordIndicesB.length - 1];

  if (aMax >= bMin && bMax >= aMin) return 0;
  if (aMax < bMin) return Math.max(0, bMin - aMax - 1);
  return Math.max(0, aMin - bMax - 1);
}

function createEmptyPrefixes(): WordAffixStats['prefixes'] {
  return {
    bare: 0,
    al: 0,
    wa: 0,
    fa: 0,
    bi: 0,
    li: 0,
    ka: 0,
    sa: 0,
    compound: 0,
    other: 0,
  };
}

function createEmptySuffixes(): WordAffixStats['suffixes'] {
  return {
    bare: 0,
    pronounHa: 0,
    pronounKa: 0,
    pronounYa: 0,
    pluralNun: 0,
    tanween: 0,
    other: 0,
  };
}

export function buildComparisonQueryGroups(
  queries: string[],
  searchMode: SearchMode,
  orthographicRules: OrthographicRulesConfig
): {
  queryGroups: QueryGroup[];
  invalidQueries: Array<{ query: string; error: string }>;
} {
  const queryGroups: QueryGroup[] = [];
  const invalidQueries: Array<{ query: string; error: string }> = [];
  let globalIndex = 0;

  for (const rawQ of queries) {
    const parsed = parseSearchQuery(rawQ, { mode: searchMode });
    if (parsed.kind === 'empty') continue;

    if (parsed.kind === 'invalid') {
      invalidQueries.push({
        query: rawQ,
        error: parsed.error || 'استعلام غير صالح',
      });
      continue;
    }

    const groupIndex = queryGroups.length;
    const groupId = `group:${groupIndex}`;
    const items: QueryItem[] = parsed.terms.map((term, itemIndex) => {
      const normalizedQuery =
        searchMode === 'mushaf_rasm'
          ? stripWaqfAndControlMarks(term) || term
          : normalizeOrthographicText(term, orthographicRules).text || term;
      const itemBoundaryMode: SearchBoundaryMode =
        parsed.parsedTerms?.[itemIndex]?.boundaryMode ??
        parsed.termBoundaryModes?.[itemIndex] ??
        parsed.boundaryMode ??
        (parsed.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none');
      return {
        id: `g${groupIndex}:i${itemIndex}`,
        groupId,
        groupIndex,
        itemIndex,
        globalIndex: globalIndex++,
        rawQuery: term,
        normalizedQuery,
        kind: term.includes(' ') ? 'phrase' : 'single_word',
        wordCount: term.split(/\s+/).filter(Boolean).length,
        boundaryMode: itemBoundaryMode,
      };
    });

    const groupBoundaryMode: SearchBoundaryMode =
      parsed.boundaryMode ??
      (parsed.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none');

    queryGroups.push({
      id: groupId,
      groupIndex,
      label: `ك${groupIndex + 1}`,
      rawInput: rawQ,
      displayLabel: parsed.terms.join(' / '),
      boundaryMode: groupBoundaryMode,
      items,
      isValid: true,
    });
  }

  return { queryGroups, invalidQueries };
}

function buildEmptySession(
  reading: QuranReading,
  searchMode: SearchMode,
  scope: 'all' | 'meccan' | 'medinan',
  queryGroups: QueryGroup[],
  invalidQueries: Array<{ query: string; error: string }>
): ComparisonSession {
  return {
    sessionId: `${reading}:${searchMode}:${scope}:empty`,
    reading,
    mode: searchMode,
    scope,
    queryGroups,
    invalidQueries,
    occurrences: [],
    statistics: {
      groups: [],
      cooccurrences: [],
      affixStats: [],
      dispersionSurahs: [],
      surahRows: [],
      summary: {
        totalGroups: queryGroups.length,
        totalItems: queryGroups.reduce((s, g) => s + g.items.length, 0),
        totalMatches: 0,
        uniquePositionsCount: 0,
        overlappingPositionsCount: 0,
        uniqueAyahsCount: 0,
        uniqueSurahsCount: 0,
        excludedOccurrencesCount: 0,
      },
    },
    matchingAyahs: [],
  };
}

export function computeUnifiedWordComparison(
  corpus: QuranSurahCorpus[],
  queries: string[],
  searchMode: SearchMode,
  orthographicRules: OrthographicRulesConfig,
  reading: QuranReading,
  scope: 'all' | 'meccan' | 'medinan' = 'all',
  excludedVariants: string[] = [],
  excludedInstances: string[] = [],
  mushafRasmRules?: Partial<MushafRasmRulesConfig>
): WordComparisonReport {
  const { queryGroups, invalidQueries } = buildComparisonQueryGroups(
    queries,
    searchMode,
    orthographicRules
  );

  if (queryGroups.length === 0 || !corpus || corpus.length === 0) {
    const emptySession = buildEmptySession(reading, searchMode, scope, queryGroups, invalidQueries);
    return {
      words: [],
      matchMode: searchMode,
      scope,
      singleStats: [],
      cooccurrences: [],
      affixStats: [],
      dispersionSurahs: [],
      surahRows: [],
      matchingAyahs: [],
      ...(invalidQueries.length > 0 ? { invalidQueries } : {}),
      session: emptySession,
    };
  }

  const engine = getSharedSearchEngine();
  const targetSurahs =
    scope === 'all'
      ? corpus
      : corpus.filter(s => (scope === 'meccan' ? s.isMeccan : !s.isMeccan));
  const surahFilter = targetSurahs.map(s => s.number);

  const surahMetaMap = new Map<number, QuranSurahCorpus>();
  const ayahMetaMap = new Map<string, QuranSurahCorpus['ayahs'][number]>();
  for (const s of targetSurahs) {
    surahMetaMap.set(s.number, s);
    for (const a of s.ayahs) {
      ayahMetaMap.set(`${s.number}:${a.numberInSurah}`, a);
    }
  }

  const excludedVariantSet = new Set(excludedVariants);
  const excludedInstanceSet = new Set(excludedInstances);

  const isVariantExcludedForItem = (
    groupIndex: number,
    itemIndex: number,
    vClean: string
  ): boolean =>
    excludedVariantSet.has(`group:${groupIndex}:item:${itemIndex}::${vClean}`) ||
    excludedVariantSet.has(`group:${groupIndex}::${vClean}`) ||
    excludedVariantSet.has(`slot:${groupIndex}::${vClean}`) ||
    excludedVariantSet.has(vClean);

  const isInstanceExcludedForItem = (
    groupIndex: number,
    itemIndex: number,
    instanceKey: string,
    surahNumber: number,
    verseNumber: number,
    wordIndices: number[]
  ): boolean => {
    if (
      excludedInstanceSet.has(`group:${groupIndex}:item:${itemIndex}::${instanceKey}`) ||
      excludedInstanceSet.has(`group:${groupIndex}::${instanceKey}`) ||
      excludedInstanceSet.has(`slot:${groupIndex}::${instanceKey}`) ||
      excludedInstanceSet.has(instanceKey)
    ) {
      return true;
    }
    for (const wIdx of wordIndices) {
      const tokKey = `${surahNumber}:${verseNumber}:${wIdx}`;
      if (
        excludedInstanceSet.has(`group:${groupIndex}:item:${itemIndex}::${tokKey}`) ||
        excludedInstanceSet.has(`group:${groupIndex}::${tokKey}`) ||
        excludedInstanceSet.has(`slot:${groupIndex}::${tokKey}`) ||
        excludedInstanceSet.has(tokKey)
      ) {
        return true;
      }
    }
    return false;
  };

  const variantKeyForSlice = (slice: string): string => {
    const clean = stripWaqfAndControlMarks(slice) || slice;
    if (searchMode === 'mushaf_rasm') {
      return clean;
    }
    return normalizeOrthographicText(clean, orthographicRules).text || clean;
  };

  const wsTokensCache = new Map<string, ReturnType<typeof mapWhitespaceTokens>>();
  const searchResultCache = new Map<string, ReturnType<typeof engine.search>>();

  const occurrences: Occurrence[] = [];

  type AyahBucket = {
    surahNumber: number;
    verseNumber: number;
    matchedGroups: WordOccurItem[][];
    excludedGroups: WordOccurItem[][];
    matchedItemByKey: Map<string, WordOccurItem>;
    excludedItemByKey: Map<string, WordOccurItem>;
    itemMatchesInAyah: Record<string, WordOccurItem[]>;
    activeGroupOccurrences: Occurrence[][];
  };
  const ayahBuckets = new Map<string, AyahBucket>();

  const getOrCreateAyahBucket = (surahNumber: number, verseNumber: number): AyahBucket => {
    const key = `${surahNumber}:${verseNumber}`;
    let b = ayahBuckets.get(key);
    if (!b) {
      b = {
        surahNumber,
        verseNumber,
        matchedGroups: Array.from({ length: queryGroups.length }, () => []),
        excludedGroups: Array.from({ length: queryGroups.length }, () => []),
        matchedItemByKey: new Map<string, WordOccurItem>(),
        excludedItemByKey: new Map<string, WordOccurItem>(),
        itemMatchesInAyah: {},
        activeGroupOccurrences: Array.from({ length: queryGroups.length }, () => []),
      };
      ayahBuckets.set(key, b);
    }
    return b;
  };

  const mergeSpanIntoOccurItem = (
    target: WordOccurItem,
    wordIndicesToAdd: number[],
    cStart: number,
    cEnd: number,
    itemIndex: number,
    queryText: string
  ) => {
    for (const wIdx of wordIndicesToAdd) {
      if (!target.wordIndices.includes(wIdx)) {
        target.wordIndices.push(wIdx);
      }
    }
    if (target.wordIndices.length > 1) {
      target.wordIndices.sort((a, b) => a - b);
    }
    if (cEnd > cStart) {
      if (target.rawMatchEnd <= target.rawMatchStart) {
        target.rawMatchStart = cStart;
        target.rawMatchEnd = cEnd;
      } else {
        target.rawMatchStart = Math.min(target.rawMatchStart, cStart);
        target.rawMatchEnd = Math.max(target.rawMatchEnd, cEnd);
      }
      if (!target.matchSpans) {
        target.matchSpans = [];
      }
      const alreadyExists = target.matchSpans.some(
        s => s.rawStart === cStart && s.rawEnd === cEnd
      );
      if (!alreadyExists) {
        target.matchSpans.push({
          rawStart: cStart,
          rawEnd: cEnd,
          itemIndex,
          queryText,
        });
        target.matchSpans.sort((a, b) => a.rawStart - b.rawStart || a.rawEnd - b.rawEnd);
      }
    }
  };

  // Run every QueryGroup -> QueryItem strictly through the central UnifiedQuranSearchEngine
  for (const group of queryGroups) {
    const parsedGroup = parseSearchQuery(group.rawInput, { mode: searchMode });
    const groupBoundaryMode: SearchBoundaryMode =
      group.boundaryMode ??
      parsedGroup.boundaryMode ??
      (parsedGroup.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none');

    for (const item of group.items) {
      const itemBoundaryMode: SearchBoundaryMode =
        item.boundaryMode ??
        parsedGroup.parsedTerms?.[item.itemIndex]?.boundaryMode ??
        parsedGroup.termBoundaryModes?.[item.itemIndex] ??
        groupBoundaryMode;
      const cacheKey =
        itemBoundaryMode === 'ends_at_word_boundary'
          ? `${item.rawQuery}::END`
          : item.rawQuery;
      let res = searchResultCache.get(cacheKey);
      if (!res) {
        res = engine.search(item.rawQuery, {
          mode: searchMode,
          reading,
          surahFilter,
          orthographicRules,
          mushafRasmRules,
          boundaryMode: itemBoundaryMode,
          ...(searchMode === 'mushaf_rasm' ? { rasmBoundaryMode: itemBoundaryMode as RasmBoundaryMode } : {}),
        });
        searchResultCache.set(cacheKey, res);
      }

      const seenItemSpans = new Set<string>();

      for (const m of res.matches) {
        const ayahKey = `${m.surahNumber}:${m.ayahNumber}`;
        const surahMeta = surahMetaMap.get(m.surahNumber);
        const ayahMeta = ayahMetaMap.get(ayahKey);
        if (!surahMeta || !ayahMeta) continue;

        let wsTokens = wsTokensCache.get(ayahKey);
        if (!wsTokens) {
          wsTokens = mapWhitespaceTokens(ayahMeta.textUthmani || m.rawAyahText);
          wsTokensCache.set(ayahKey, wsTokens);
        }

        const overlappingTokens = wsTokens.filter(
          t =>
            t.startOffset < m.rawMatchEnd &&
            t.endOffset > m.rawMatchStart &&
            stripWaqfAndControlMarks(t.text).length > 0
        );
        if (overlappingTokens.length === 0) continue;

        const spanKey = `${ayahKey}:${m.rawMatchStart}:${m.rawMatchEnd}`;
        if (seenItemSpans.has(spanKey)) continue;
        seenItemSpans.add(spanKey);

        const firstTok = overlappingTokens[0];
        const lastTok = overlappingTokens[overlappingTokens.length - 1];
        const wordIndices = overlappingTokens.map(t => t.index);
        const occurrenceKey = `${m.surahNumber}:${m.ayahNumber}:${firstTok.index}`;
        const positionSignature = `${m.surahNumber}:${m.ayahNumber}:${firstTok.index}-${lastTok.index}:${m.rawMatchStart}-${m.rawMatchEnd}`;
        const tokenSpanKey = `${m.surahNumber}:${m.ayahNumber}:${firstTok.index}..${lastTok.index}`;
        const scopedInstanceKey = `group:${group.groupIndex}:item:${item.itemIndex}::${occurrenceKey}`;

        const tokenRaw =
          item.kind === 'phrase'
            ? stripWaqfAndControlMarks(m.matchedSlice) || m.matchedSlice
            : stripWaqfAndControlMarks(firstTok.text) || firstTok.text;

        const vClean =
          item.kind === 'phrase'
            ? variantKeyForSlice(m.matchedSlice)
            : variantKeyForSlice(firstTok.text);

        const isVariantExcluded = isVariantExcludedForItem(group.groupIndex, item.itemIndex, vClean);
        const isInstanceExcluded = isInstanceExcludedForItem(
          group.groupIndex,
          item.itemIndex,
          occurrenceKey,
          m.surahNumber,
          m.ayahNumber,
          wordIndices
        );
        const isExcluded = isVariantExcluded || isInstanceExcluded;
        const exclusionType = isInstanceExcluded
          ? 'instance'
          : isVariantExcluded
          ? 'variant'
          : undefined;

        const occ: Occurrence = {
          id: `${group.id}:${item.id}:${positionSignature}`,
          positionSignature,
          tokenSpanKey,
          occurrenceKey,
          scopedInstanceKey,
          groupId: group.id,
          groupIndex: group.groupIndex,
          itemId: item.id,
          itemIndex: item.itemIndex,
          queryText: item.rawQuery,
          kind: item.kind,
          surahNumber: m.surahNumber,
          surahName: formatSurahTitle(surahMeta.name),
          isMeccan: surahMeta.isMeccan,
          verseNumber: m.ayahNumber,
          wordIndex: firstTok.index,
          wordIndices,
          rawMatchStart: m.rawMatchStart,
          rawMatchEnd: m.rawMatchEnd,
          matchedSlice: m.matchedSlice,
          tokenRaw,
          tokenClean: vClean,
          isExcluded,
          exclusionType,
        };
        occurrences.push(occ);

        const bucket = getOrCreateAyahBucket(m.surahNumber, m.ayahNumber);
        const itemMapKey = `${group.groupIndex}:${item.itemIndex}`;

        if (isExcluded) {
          for (const tok of overlappingTokens) {
            const cStart = Math.max(tok.startOffset, m.rawMatchStart);
            const cEnd = Math.min(tok.endOffset, m.rawMatchEnd);
            const wordMergeKey = `${group.groupIndex}:${item.itemIndex}:${tok.index}`;
            const existing = bucket.excludedItemByKey.get(wordMergeKey);
            if (existing) {
              mergeSpanIntoOccurItem(
                existing,
                wordIndices,
                cStart,
                cEnd,
                item.itemIndex,
                item.rawQuery
              );
            } else {
              const excludedOccurItem: WordOccurItem = {
                wordIndex: tok.index,
                wordIndices: [...wordIndices],
                tokenRaw,
                tokenClean: vClean,
                occurrenceId: occurrenceKey,
                slotIndex: group.groupIndex,
                groupIndex: group.groupIndex,
                itemIndex: item.itemIndex,
                queryText: item.rawQuery,
                isExcluded: true,
                exclusionType,
                rawMatchStart: cStart,
                rawMatchEnd: cEnd,
                matchSpans:
                  cEnd > cStart
                    ? [
                        {
                          rawStart: cStart,
                          rawEnd: cEnd,
                          itemIndex: item.itemIndex,
                          queryText: item.rawQuery,
                        },
                      ]
                    : [],
              };
              bucket.excludedItemByKey.set(wordMergeKey, excludedOccurItem);
              bucket.excludedGroups[group.groupIndex].push(excludedOccurItem);
            }
          }
        } else {
          bucket.activeGroupOccurrences[group.groupIndex].push(occ);
          if (!bucket.itemMatchesInAyah[itemMapKey]) {
            bucket.itemMatchesInAyah[itemMapKey] = [];
          }
          for (const tok of overlappingTokens) {
            const cStart = Math.max(tok.startOffset, m.rawMatchStart);
            const cEnd = Math.min(tok.endOffset, m.rawMatchEnd);
            const wordMergeKey = `${group.groupIndex}:${item.itemIndex}:${tok.index}`;
            const existing = bucket.matchedItemByKey.get(wordMergeKey);
            if (existing) {
              mergeSpanIntoOccurItem(
                existing,
                wordIndices,
                cStart,
                cEnd,
                item.itemIndex,
                item.rawQuery
              );
            } else {
              const occurItem: WordOccurItem = {
                wordIndex: tok.index,
                wordIndices: [...wordIndices],
                tokenRaw,
                tokenClean: vClean,
                occurrenceId: occurrenceKey,
                slotIndex: group.groupIndex,
                groupIndex: group.groupIndex,
                itemIndex: item.itemIndex,
                queryText: item.rawQuery,
                rawMatchStart: cStart,
                rawMatchEnd: cEnd,
                matchSpans:
                  cEnd > cStart
                    ? [
                        {
                          rawStart: cStart,
                          rawEnd: cEnd,
                          itemIndex: item.itemIndex,
                          queryText: item.rawQuery,
                        },
                      ]
                    : [],
              };
              bucket.matchedItemByKey.set(wordMergeKey, occurItem);
              bucket.matchedGroups[group.groupIndex].push(occurItem);
              bucket.itemMatchesInAyah[itemMapKey].push(occurItem);
            }
          }
        }
      }
    }
  }

  // Canonical sort comparator for occurrences
  const compareOccurrences = (a: Occurrence, b: Occurrence): number =>
    a.surahNumber - b.surahNumber ||
    a.verseNumber - b.verseNumber ||
    a.rawMatchStart - b.rawMatchStart ||
    a.rawMatchEnd - b.rawMatchEnd ||
    a.groupIndex - b.groupIndex ||
    a.itemIndex - b.itemIndex;

  // Build per-group & per-item statistics strictly from canonical Occurrence list
  const groupStatsList: QueryGroupStatistics[] = [];
  const affixStats: WordAffixStats[] = [];
  const groupActiveOccurrencesList: Occurrence[][] = [];
  const groupAyahKeySets: Set<string>[] = [];
  const groupSurahSets: Set<number>[] = [];
  const surahGroupUniqueCounts: Record<number, number[]> = {};

  for (const group of queryGroups) {
    const groupOccs = occurrences
      .filter(o => o.groupIndex === group.groupIndex)
      .sort(compareOccurrences);
    const activeGroupOccs = groupOccs.filter(o => !o.isExcluded);
    groupActiveOccurrencesList.push(activeGroupOccs);

    const groupAyahSet = new Set<string>();
    const groupSurahSet = new Set<number>();
    const groupOccsBySurah = new Map<number, Occurrence[]>();

    let groupMeccanMatches = 0;
    let groupMedinanMatches = 0;
    const groupMeccanOccs: Occurrence[] = [];
    const groupMedinanOccs: Occurrence[] = [];

    const groupPrefixes = createEmptyPrefixes();
    const groupSuffixes = createEmptySuffixes();
    let phraseMatchesCount = 0;

    for (const occ of activeGroupOccs) {
      groupAyahSet.add(`${occ.surahNumber}:${occ.verseNumber}`);
      groupSurahSet.add(occ.surahNumber);

      let surahList = groupOccsBySurah.get(occ.surahNumber);
      if (!surahList) {
        surahList = [];
        groupOccsBySurah.set(occ.surahNumber, surahList);
      }
      surahList.push(occ);

      if (occ.isMeccan) {
        groupMeccanMatches++;
        groupMeccanOccs.push(occ);
      } else {
        groupMedinanMatches++;
        groupMedinanOccs.push(occ);
      }

      if (occ.kind === 'phrase') {
        phraseMatchesCount++;
      } else {
        const { prefix, suffix } = classifyAffixes(occ.tokenRaw, occ.queryText, orthographicRules);
        groupPrefixes[prefix] = (groupPrefixes[prefix] || 0) + 1;
        groupSuffixes[suffix] = (groupSuffixes[suffix] || 0) + 1;
      }
    }

    groupAyahKeySets.push(groupAyahSet);
    groupSurahSets.push(groupSurahSet);

    for (const [sNum, sOccs] of groupOccsBySurah.entries()) {
      if (!surahGroupUniqueCounts[sNum]) {
        surahGroupUniqueCounts[sNum] = new Array(queryGroups.length).fill(0);
      }
      surahGroupUniqueCounts[sNum][group.groupIndex] = countMergedUniquePositions(sOccs);
    }

    const groupTotalMatches = activeGroupOccs.length;
    const groupUniquePositionsCount = countMergedUniquePositions(activeGroupOccs);
    const groupUniqueMeccan = countMergedUniquePositions(groupMeccanOccs);
    const groupUniqueMedinan = countMergedUniquePositions(groupMedinanOccs);

    const firstOcc = activeGroupOccs[0] || null;
    const lastOcc = activeGroupOccs[activeGroupOccs.length - 1] || null;

    // Build per-item breakdown inside this QueryGroup
    const itemStatsList: QueryItemStatistics[] = [];
    const combinedVariants: WordFormVariant[] = [];

    for (const item of group.items) {
      const itemOccs = groupOccs.filter(o => o.itemIndex === item.itemIndex);
      const activeItemOccs = itemOccs.filter(o => !o.isExcluded);

      const itemAyahSet = new Set<string>();
      const itemSurahSet = new Set<number>();
      let itemMeccan = 0;
      let itemMedinan = 0;

      const itemVariantMap = new Map<
        string,
        { count: number; vocalizedSample: string; isExcluded: boolean }
      >();

      for (const occ of itemOccs) {
        const existing = itemVariantMap.get(occ.tokenClean);
        const varExcluded = isVariantExcludedForItem(group.groupIndex, item.itemIndex, occ.tokenClean);
        if (!existing) {
          itemVariantMap.set(occ.tokenClean, {
            count: !occ.isExcluded || varExcluded ? 1 : 0,
            vocalizedSample: occ.tokenRaw,
            isExcluded: varExcluded,
          });
        } else if (!occ.isExcluded || varExcluded) {
          existing.count++;
        }

        if (!occ.isExcluded) {
          itemAyahSet.add(`${occ.surahNumber}:${occ.verseNumber}`);
          itemSurahSet.add(occ.surahNumber);
          if (occ.isMeccan) itemMeccan++;
          else itemMedinan++;
        }
      }

      const itemTotalMatches = activeItemOccs.length;
      const itemUniquePositions = countMergedUniquePositions(activeItemOccs);

      const itemVariants: WordFormVariant[] = Array.from(itemVariantMap.entries())
        .map(([surfaceClean, data]) => ({
          surfaceClean,
          surfaceVocalizedSample: data.vocalizedSample,
          count: data.count,
          percentage:
            itemTotalMatches > 0 && !data.isExcluded
              ? Number(((data.count / itemTotalMatches) * 100).toFixed(1))
              : 0,
          isExcluded: data.isExcluded,
          groupIndex: group.groupIndex,
          itemIndex: item.itemIndex,
          queryText: item.rawQuery,
        }))
        .sort((a, b) => {
          if (Boolean(a.isExcluded) !== Boolean(b.isExcluded)) {
            return a.isExcluded ? 1 : -1;
          }
          return b.count - a.count;
        });

      const itemFirst = activeItemOccs[0] || null;
      const itemLast = activeItemOccs[activeItemOccs.length - 1] || null;

      itemStatsList.push({
        itemId: item.id,
        groupId: group.id,
        groupIndex: group.groupIndex,
        itemIndex: item.itemIndex,
        query: item.rawQuery,
        kind: item.kind,
        totalMatches: itemTotalMatches,
        uniquePositionsCount: itemUniquePositions,
        ayahCount: itemAyahSet.size,
        surahCount: itemSurahSet.size,
        meccanCount: itemMeccan,
        medinanCount: itemMedinan,
        firstOccurrence: itemFirst
          ? { surah: itemFirst.surahNumber, surahName: itemFirst.surahName, ayah: itemFirst.verseNumber }
          : null,
        lastOccurrence: itemLast
          ? { surah: itemLast.surahNumber, surahName: itemLast.surahName, ayah: itemLast.verseNumber }
          : null,
        variants: itemVariants,
      });

      for (const v of itemVariants) {
        combinedVariants.push({
          ...v,
          percentage:
            groupTotalMatches > 0 && !v.isExcluded
              ? Number(((v.count / groupTotalMatches) * 100).toFixed(1))
              : 0,
        });
      }
    }

    combinedVariants.sort((a, b) => {
      if (Boolean(a.isExcluded) !== Boolean(b.isExcluded)) {
        return a.isExcluded ? 1 : -1;
      }
      return b.count - a.count;
    });

    groupStatsList.push({
      groupId: group.id,
      groupIndex: group.groupIndex,
      label: group.label,
      displayLabel: group.displayLabel,
      totalMatches: groupTotalMatches,
      uniquePositionsCount: groupUniquePositionsCount,
      overlappingPositionsCount: groupTotalMatches - groupUniquePositionsCount,
      ayahCount: groupAyahSet.size,
      surahCount: groupSurahSet.size,
      meccanCount: groupMeccanMatches,
      medinanCount: groupMedinanMatches,
      uniqueMeccanPositionsCount: groupUniqueMeccan,
      uniqueMedinanPositionsCount: groupUniqueMedinan,
      firstOccurrence: firstOcc
        ? { surah: firstOcc.surahNumber, surahName: firstOcc.surahName, ayah: firstOcc.verseNumber }
        : null,
      lastOccurrence: lastOcc
        ? { surah: lastOcc.surahNumber, surahName: lastOcc.surahName, ayah: lastOcc.verseNumber }
        : null,
      variants: combinedVariants,
      items: itemStatsList,
    });

    affixStats.push({
      query: group.displayLabel,
      slotIndex: group.groupIndex,
      groupId: group.id,
      groupIndex: group.groupIndex,
      totalTokens: activeGroupOccs.length - phraseMatchesCount,
      phraseMatchesCount,
      prefixes: groupPrefixes,
      suffixes: groupSuffixes,
    });
  }

  // Assemble canonical deduplicated matchingAyahs sorted by (surahNumber, verseNumber)
  const matchingAyahs: WordAyahMatch[] = [];
  const sortedBuckets = Array.from(ayahBuckets.values()).sort(
    (a, b) => a.surahNumber - b.surahNumber || a.verseNumber - b.verseNumber
  );

  for (const b of sortedBuckets) {
    if (!b.matchedGroups.some(items => items.length > 0)) continue;
    const surahMeta = surahMetaMap.get(b.surahNumber)!;
    const ayahMeta = ayahMetaMap.get(`${b.surahNumber}:${b.verseNumber}`)!;

    const matchedWords: Record<string, WordOccurItem[]> = {};
    b.matchedGroups.forEach((items, gIdx) => {
      if (items.length > 0) {
        const label = queryGroups[gIdx].displayLabel;
        if (!matchedWords[label]) matchedWords[label] = items;
      }
    });

    const hasExcluded = b.excludedGroups.some(items => items.length > 0);
    const excludedWords: Record<string, WordOccurItem[]> = {};
    if (hasExcluded) {
      b.excludedGroups.forEach((items, gIdx) => {
        if (items.length > 0) {
          const label = queryGroups[gIdx].displayLabel;
          if (!excludedWords[label]) excludedWords[label] = items;
        }
      });
    }

    const groupUniquePositionsCount = b.activeGroupOccurrences.map(occs =>
      countMergedUniquePositions(occs)
    );
    const groupTotalMatchesCount = b.activeGroupOccurrences.map(occs => occs.length);

    matchingAyahs.push({
      surahNumber: b.surahNumber,
      surahName: formatSurahTitle(surahMeta.name),
      isMeccan: surahMeta.isMeccan,
      verseNumber: b.verseNumber,
      numberInHafs: (ayahMeta as { numberInHafs?: number[] }).numberInHafs,
      juz: ayahMeta.juz,
      page: ayahMeta.page,
      textUthmani: ayahMeta.textUthmani,
      matchedWords,
      excludedWords: hasExcluded ? excludedWords : undefined,
      matchedSlots: b.matchedGroups,
      excludedSlots: hasExcluded ? b.excludedGroups : undefined,
      groupUniquePositionsCount,
      groupTotalMatchesCount,
      itemMatchesInAyah: b.itemMatchesInAyah,
    });
  }

  // Group-level singleStats projection
  const singleStats: WordSingleStats[] = groupStatsList.map(gStat => ({
    query: gStat.displayLabel,
    slotIndex: gStat.groupIndex,
    groupId: gStat.groupId,
    groupIndex: gStat.groupIndex,
    label: gStat.label,
    boundaryMode: queryGroups[gStat.groupIndex]?.boundaryMode,
    totalOccurrences: gStat.uniquePositionsCount,
    totalMatches: gStat.totalMatches,
    uniquePositionsCount: gStat.uniquePositionsCount,
    overlappingPositionsCount: gStat.overlappingPositionsCount,
    ayahCount: gStat.ayahCount,
    surahCount: gStat.surahCount,
    meccanCount: gStat.meccanCount,
    medinanCount: gStat.medinanCount,
    uniqueMeccanPositionsCount: gStat.uniqueMeccanPositionsCount,
    uniqueMedinanPositionsCount: gStat.uniqueMedinanPositionsCount,
    firstOccurrence: gStat.firstOccurrence,
    lastOccurrence: gStat.lastOccurrence,
    variants: gStat.variants,
    items: gStat.items,
  }));

  // Co-occurrences strictly between distinct QueryGroups
  const cooccurrences: WordPairCooccurrence[] = [];
  for (let i = 0; i < queryGroups.length; i++) {
    for (let j = i + 1; j < queryGroups.length; j++) {
      const gA = queryGroups[i];
      const gB = queryGroups[j];

      const sharedAyahs = matchingAyahs.filter(ay =>
        ay.matchedSlots
          ? (ay.matchedSlots[i]?.length || 0) > 0 && (ay.matchedSlots[j]?.length || 0) > 0
          : Boolean(ay.matchedWords[gA.displayLabel] && ay.matchedWords[gB.displayLabel])
      );

      const surahsA = groupSurahSets[i];
      const surahsB = groupSurahSets[j];
      let sharedSurahCount = 0;
      surahsA.forEach(sNum => {
        if (surahsB.has(sNum)) sharedSurahCount++;
      });

      const unionAyahs = groupAyahKeySets[i].size + groupAyahKeySets[j].size - sharedAyahs.length;
      const jaccard = unionAyahs > 0 ? sharedAyahs.length / unionAyahs : 0;

      let minDistance: number | null = null;
      let sumDistance = 0;
      let distanceCount = 0;
      let adjacentCount = 0;

      for (const ay of sharedAyahs) {
        const ayahBucket = ayahBuckets.get(`${ay.surahNumber}:${ay.verseNumber}`);
        const occA = ayahBucket?.activeGroupOccurrences[i] || [];
        const occB = ayahBucket?.activeGroupOccurrences[j] || [];
        let ayahMinDist: number | null = null;

        for (const aOcc of occA) {
          for (const bOcc of occB) {
            const dist = computeOccurrenceWordGap(aOcc.wordIndices, bOcc.wordIndices);
            if (ayahMinDist === null || dist < ayahMinDist) {
              ayahMinDist = dist;
            }
          }
        }

        if (ayahMinDist !== null) {
          if (ayahMinDist === 0) adjacentCount++;
          if (minDistance === null || ayahMinDist < minDistance) minDistance = ayahMinDist;
          sumDistance += ayahMinDist;
          distanceCount++;
        }
      }

      cooccurrences.push({
        wordA: gA.displayLabel,
        wordB: gB.displayLabel,
        slotA: i,
        slotB: j,
        groupAId: gA.id,
        groupBId: gB.id,
        sharedAyahCount: sharedAyahs.length,
        sharedSurahCount,
        jaccardSimilarity: Number(jaccard.toFixed(4)),
        minDistance,
        avgDistance: distanceCount > 0 ? Number((sumDistance / distanceCount).toFixed(1)) : null,
        adjacentCount,
        sharedAyahs,
      });
    }
  }

  // Dispersion across target surahs (indexed by QueryGroup, using uniquePositionsCount)
  const dispersionSurahs: WordDispersionSurahItem[] = targetSurahs.map(surah => {
    const countsArr = surahGroupUniqueCounts[surah.number];
    const wordCounts: Record<string, number> = {};
    const slotCounts: number[] = [];
    let totalMatched = 0;
    let allPresent = queryGroups.length > 0;

    queryGroups.forEach((g, gIdx) => {
      const c = countsArr ? countsArr[gIdx] || 0 : 0;
      slotCounts.push(c);
      if (wordCounts[g.displayLabel] === undefined) {
        wordCounts[g.displayLabel] = c;
      }
      totalMatched += c;
      if (c === 0) allPresent = false;
    });

    return {
      surahNumber: surah.number,
      surahName: formatSurahTitle(surah.name),
      isMeccan: surah.isMeccan,
      totalAyahs: surah.totalAyahs,
      wordCounts,
      slotCounts,
      totalMatched,
      isShared: allPresent && totalMatched > 0,
    };
  });

  // Surah breakdown rows using central tokenizer word counts
  const surahRows: SurahWordBreakdownRow[] = [];
  for (const surah of targetSurahs) {
    const countsArr = surahGroupUniqueCounts[surah.number];
    const rowTotal = countsArr ? countsArr.reduce((acc, v) => acc + v, 0) : 0;
    if (countsArr && rowTotal > 0) {
      const counts: Record<string, number> = {};
      const slotCounts: number[] = [];
      let hasAll = true;
      queryGroups.forEach((g, gIdx) => {
        const c = countsArr[gIdx] || 0;
        slotCounts.push(c);
        if (counts[g.displayLabel] === undefined) {
          counts[g.displayLabel] = c;
        }
        if (c === 0) hasAll = false;
      });

      const totalWords = surah.ayahs.reduce(
        (sum, a) =>
          sum +
          tokenizeAyah(a.textUthmani, surah.number, a.numberInSurah).filter(t => t.type === 'word')
            .length,
        0
      );

      surahRows.push({
        surahNumber: surah.number,
        surahName: formatSurahTitle(surah.name),
        isMeccan: surah.isMeccan,
        totalAyahs: surah.totalAyahs,
        totalWords,
        counts,
        slotCounts,
        totalMatchedWords: rowTotal,
        hasAllWords: queryGroups.length > 1 ? hasAll : true,
      });
    }
  }
  surahRows.sort((a, b) => a.surahNumber - b.surahNumber);

  // Global session summary statistics
  const allActiveOccurrences = occurrences.filter(o => !o.isExcluded);
  const globalUniquePositions = countMergedUniquePositions(allActiveOccurrences);
  const globalUniqueAyahs = new Set(allActiveOccurrences.map(o => `${o.surahNumber}:${o.verseNumber}`));
  const globalUniqueSurahs = new Set(allActiveOccurrences.map(o => o.surahNumber));
  const excludedOccurrencesCount = occurrences.length - allActiveOccurrences.length;

  const statistics: ComparisonStatistics = {
    groups: groupStatsList,
    cooccurrences,
    affixStats,
    dispersionSurahs,
    surahRows,
    summary: {
      totalGroups: queryGroups.length,
      totalItems: queryGroups.reduce((s, g) => s + g.items.length, 0),
      totalMatches: allActiveOccurrences.length,
      uniquePositionsCount: globalUniquePositions,
      overlappingPositionsCount: allActiveOccurrences.length - globalUniquePositions,
      uniqueAyahsCount: globalUniqueAyahs.size,
      uniqueSurahsCount: globalUniqueSurahs.size,
      excludedOccurrencesCount,
    },
  };

  const session: ComparisonSession = {
    sessionId: `${reading}:${searchMode}:${scope}:${queryGroups
      .map(g =>
        g.items.length > 1
          ? g.items
              .map(it => `${it.rawQuery}${it.boundaryMode === 'ends_at_word_boundary' ? '::end' : ''}`)
              .join('/')
          : `${g.displayLabel}${g.boundaryMode === 'ends_at_word_boundary' ? '::end' : ''}`
      )
      .join('|')}`,
    reading,
    mode: searchMode,
    scope,
    queryGroups,
    invalidQueries,
    occurrences,
    statistics,
    matchingAyahs,
  };

  return {
    words: queryGroups.map(g => g.displayLabel),
    matchMode: searchMode,
    scope,
    singleStats,
    cooccurrences,
    affixStats,
    dispersionSurahs,
    surahRows,
    matchingAyahs,
    ...(invalidQueries.length > 0 ? { invalidQueries } : {}),
    session,
  };
}

export type { ExcludedWordInstance };

export function exportComparisonReportToCSV(report: WordComparisonReport): string {
  const lines: string[] = [];
  const modeLabel =
    report.matchMode === 'orthographic'
      ? 'البحث الإملائي'
      : report.matchMode === 'mushaf_rasm'
      ? 'رسم المصحف الحقيقي'
      : report.matchMode;

  lines.push(`"تقرير مقارنة الألفاظ القرآنية - منصة التحليل القرآني"`);
  lines.push(`"تاريخ التقرير",${new Date().toISOString().split('T')[0]}`);
  lines.push(`"مجموعات المقارنة","${report.words.join(' ، ')}"`);
  lines.push(`"نمط المطابقة","${modeLabel}"`);
  lines.push(`"نطاق السور",${report.scope}`);
  lines.push('');

  lines.push(`"=== 1. المؤشرات الإحصائية الإجمالية لمجموعات المقارنة ==="`);
  lines.push(
    `"المجموعة / العنصر","المواضع الفريدة","إجمالي التطابقات","عدد الآيات","عدد السور","الورود المكي","الورود المدني","أول موضع","آخر موضع"`
  );
  report.singleStats.forEach(s => {
    const first = s.firstOccurrence ? `${s.firstOccurrence.surahName} (${s.firstOccurrence.ayah})` : '-';
    const last = s.lastOccurrence ? `${s.lastOccurrence.surahName} (${s.lastOccurrence.ayah})` : '-';
    const uniquePos = s.uniquePositionsCount ?? s.totalOccurrences;
    const totalMatches = s.totalMatches ?? s.totalOccurrences;
    lines.push(
      `"${s.query}",${uniquePos},${totalMatches},${s.ayahCount},${s.surahCount},${s.meccanCount},${s.medinanCount},"${first}","${last}"`
    );
    if (s.items && s.items.length > 1) {
      s.items.forEach(item => {
        const iFirst = item.firstOccurrence
          ? `${item.firstOccurrence.surahName} (${item.firstOccurrence.ayah})`
          : '-';
        const iLast = item.lastOccurrence
          ? `${item.lastOccurrence.surahName} (${item.lastOccurrence.ayah})`
          : '-';
        lines.push(
          `"  ↳ عنصر: ${item.query}",${item.uniquePositionsCount},${item.totalMatches},${item.ayahCount},${item.surahCount},${item.meccanCount},${item.medinanCount},"${iFirst}","${iLast}"`
        );
      });
    }
  });
  lines.push('');

  if (report.cooccurrences.length > 0) {
    lines.push(`"=== 2. مصفوفة التزامن النصي ومسافات التقارب بين المجموعات ==="`);
    lines.push(
      `"الزوج","الآيات المشتركة","السور المشتركة","معامل جاكارد","أدنى مسافة بالكلمات","متوسط المسافة بالكلمات","مرات التجاور المباشر"`
    );
    report.cooccurrences.forEach(co => {
      lines.push(
        `"${co.wordA} ⇄ ${co.wordB}",${co.sharedAyahCount},${co.sharedSurahCount},${co.jaccardSimilarity},${co.minDistance ?? '-'},${co.avgDistance ?? '-'},${co.adjacentCount}`
      );
    });
    lines.push('');
  }

  if (report.affixStats.length > 0) {
    lines.push(`"=== 3. تشريح السوابق واللواحق الصرفية ==="`);
    lines.push(
      `"المجموعة","المجردة تماماً","مع (الـ)","مع واو العطف","مع الفاء","مع الباء","مع اللام","مع الكاف","مع السين","مركبة","ضمائر الغيبة (ها/هم)","ضمائر الخطاب (ك)","ضمائر المتكلم (ي/نا)","جمع النون/الين","تنوين"`
    );
    report.affixStats.forEach(af => {
      const p = af.prefixes;
      const s = af.suffixes;
      lines.push(
        `"${af.query}",${p.bare},${p.al},${p.wa},${p.fa},${p.bi},${p.li},${p.ka},${p.sa},${p.compound},${s.pronounHa},${s.pronounKa},${s.pronounYa},${s.pluralNun},${s.tanween}`
      );
    });
    lines.push('');
  }

  lines.push(`"=== 4. توزيع التكرار عبر السور ==="`);
  const wordCols = report.words.map(w => `"${w}"`).join(',');
  lines.push(`"رقم السورة","اسم السورة","النزول","عدد الآيات","إجمالي المواضع الفريدة",${wordCols}`);
  report.surahRows.forEach(sr => {
    const countsStr = report.words.map((w, idx) => sr.slotCounts?.[idx] ?? sr.counts[w] ?? 0).join(',');
    lines.push(
      `${sr.surahNumber},"${sr.surahName}",${sr.isMeccan ? 'مكية' : 'مدنية'},${sr.totalAyahs},${sr.totalMatchedWords},${countsStr}`
    );
  });
  lines.push('');

  lines.push(`"=== 5. شواهد الآيات القرآنية ==="`);
  lines.push(`"السورة","رقم الآية","الجزء","الصفحة","المجموعات الحاضرة","نص الآية الكريمة"`);
  report.matchingAyahs.forEach(ay => {
    const present = ay.matchedSlots
      ? report.words.filter((_, idx) => (ay.matchedSlots?.[idx]?.length || 0) > 0).join(' + ')
      : Object.keys(ay.matchedWords).join(' + ');
    const cleanText = ay.textUthmani.replace(/"/g, '""');
    lines.push(`"${ay.surahName}",${ay.verseNumber},${ay.juz},${ay.page},"${present}","${cleanText}"`);
  });

  return '\uFEFF' + lines.join('\n');
}

export function downloadCSVFile(csvContent: string, fileName: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const POPULAR_WORD_COMPARISON_PRESETS: Array<{ label: string; words: string[] }> = [
  { label: 'الدنيا والآخرة', words: ['الدنيا', 'الآخرة'] },
  { label: 'عيسى وآدم', words: ['عيسى', 'آدم'] },
  { label: 'الشمس والقمر', words: ['الشمس', 'القمر'] },
  { label: 'الجنة والنار', words: ['الجنة', 'النار'] },
  { label: 'الملائكة والشياطين', words: ['الملائكة', 'الشياطين'] },
  { label: 'الحياة والموت', words: ['الحياة', 'الموت'] },
  { label: 'النور والظلمات', words: ['النور', 'الظلمات'] },
  { label: 'البر والبحر', words: ['البر', 'البحر'] },
  { label: 'السماوات والأرض', words: ['السماوات', 'الأرض'] },
];

export type ComparisonVerseInspectionTarget =
  | {
      readonly kind: 'variant';
      readonly groupIndex: number;
      readonly itemIndex?: number;
      readonly surfaceClean: string;
      readonly queryText?: string;
      readonly title?: string;
    }
  | {
      readonly kind: 'item';
      readonly groupIndex: number;
      readonly itemIndex: number;
      readonly queryText: string;
      readonly title?: string;
    }
  | {
      readonly kind: 'group';
      readonly groupIndex: number;
      readonly queryText: string;
      readonly title?: string;
    };

export interface ComparisonTargetAyahEntry {
  readonly ayah: WordAyahMatch;
  readonly occurrences: readonly Occurrence[];
  readonly matchCount: number;
  readonly highlightSpans: readonly HighlightSpanInput[];
}

export interface ComparisonTargetVersesResult {
  readonly target: ComparisonVerseInspectionTarget;
  readonly totalMatches: number;
  readonly totalAyahs: number;
  readonly hasPhraseMatches: boolean;
  readonly verses: readonly ComparisonTargetAyahEntry[];
}

/**
 * استخلاص الآيات والمواضع المطابقة بدقة لعنصر/صيغة/مجموعة نقر عليها المستخدم
 * مباشرةً من مخرجات المحرك الموحّد (report.session.occurrences و report.matchingAyahs)
 * دون إعادة تنفيذ البحث أو توسيع النطاق إلى بقية عناصر المجموعة.
 */
export function resolveComparisonTargetVerses(
  report: WordComparisonReport,
  target: ComparisonVerseInspectionTarget
): ComparisonTargetVersesResult {
  const ayahMap = new Map<string, WordAyahMatch>();
  for (const ay of report.matchingAyahs) {
    ayahMap.set(`${ay.surahNumber}:${ay.verseNumber}`, ay);
  }

  const allOccs = report.session?.occurrences ?? [];
  const matchedOccs: Occurrence[] = [];

  for (const occ of allOccs) {
    if (occ.isExcluded) continue;
    if (occ.groupIndex !== target.groupIndex) continue;

    if (target.kind === 'variant') {
      if (target.itemIndex !== undefined && occ.itemIndex !== target.itemIndex) continue;
      if (occ.tokenClean !== target.surfaceClean) continue;
      matchedOccs.push(occ);
    } else if (target.kind === 'item') {
      if (occ.itemIndex !== target.itemIndex) continue;
      matchedOccs.push(occ);
    } else {
      matchedOccs.push(occ);
    }
  }

  matchedOccs.sort(
    (a, b) =>
      a.surahNumber - b.surahNumber ||
      a.verseNumber - b.verseNumber ||
      a.rawMatchStart - b.rawMatchStart ||
      a.rawMatchEnd - b.rawMatchEnd ||
      a.itemIndex - b.itemIndex
  );

  const groupedByAyah = new Map<string, { ayah: WordAyahMatch; occurrences: Occurrence[] }>();
  let hasPhraseMatches = false;

  for (const occ of matchedOccs) {
    const key = `${occ.surahNumber}:${occ.verseNumber}`;
    const ayah = ayahMap.get(key);
    if (!ayah) continue;

    if (occ.kind === 'phrase') {
      hasPhraseMatches = true;
    }

    let bucket = groupedByAyah.get(key);
    if (!bucket) {
      bucket = { ayah, occurrences: [] };
      groupedByAyah.set(key, bucket);
    }
    bucket.occurrences.push(occ);
  }

  const verses: ComparisonTargetAyahEntry[] = [];
  for (const { ayah, occurrences } of groupedByAyah.values()) {
    const highlightSpans: HighlightSpanInput[] = occurrences
      .filter(occ => occ.rawMatchEnd > occ.rawMatchStart)
      .map(occ => ({
        rawStart: occ.rawMatchStart,
        rawEnd: occ.rawMatchEnd,
        term: occ.queryText,
        termIndex: occ.groupIndex,
      }));

    verses.push({
      ayah,
      occurrences,
      matchCount: occurrences.length,
      highlightSpans,
    });
  }

  return {
    target,
    totalMatches: matchedOccs.length,
    totalAyahs: verses.length,
    hasPhraseMatches,
    verses,
  };
}

