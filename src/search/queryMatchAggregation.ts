/**
 * Central Query Match Aggregation & Physical Span Deduplication
 * - Enforces single unified query-element preservation across all tools
 * - Prevents double counting when multiple '/' query elements match overlapping physical spans
 *   (e.g. a single word overlapping a consecutive phrase span, or two sub-word matches on the same token)
 */

import {
  MatchProvenance,
  ParsedSearchQuery,
  QuranReading,
  SearchMode,
  SearchOptions,
  SearchResultSet,
} from './types';
import { getFullUniquePositionCounts, getSharedSearchEngine } from './searchEngine';
import { extractLexicalSurfaceSpan } from './searchResultGrouping';

export interface PhysicalSpanLike {
  readonly surahNumber: number;
  readonly ayahNumber?: number;
  readonly verseNumber?: number;
  readonly rawMatchStart: number;
  readonly rawMatchEnd: number;
  readonly rawAyahText?: string;
}

export interface SpanDeduplicationOptions {
  /** Align raw sub-word/phrase offsets to full whitespace-token lexical bounds before merging */
  readonly alignToTokenBounds?: boolean;
}

interface RawInterval {
  readonly start: number;
  readonly end: number;
}

function resolveSpanInterval(
  span: PhysicalSpanLike,
  alignToTokenBounds: boolean
): RawInterval {
  if (alignToTokenBounds && span.rawAyahText) {
    const lexical = extractLexicalSurfaceSpan(
      span.rawAyahText,
      span.rawMatchStart,
      span.rawMatchEnd
    );
    return {
      start: lexical.tokenSpanStart,
      end: lexical.tokenSpanEnd,
    };
  }
  return {
    start: span.rawMatchStart,
    end: span.rawMatchEnd,
  };
}

/**
 * Deduplicates physical overlapping spans within each (surah, ayah) using UTF-16 intervals.
 * Disjoint positions (even adjacent words separated by whitespace) stay separate.
 */
export function deduplicatePhysicalSpans<T extends PhysicalSpanLike>(
  spans: readonly T[],
  options?: SpanDeduplicationOptions
): T[] {
  if (spans.length === 0) return [];
  const align = Boolean(options?.alignToTokenBounds);

  const byAyah = new Map<string, Array<{ span: T; start: number; end: number }>>();
  for (const span of spans) {
    const ayahNum = span.ayahNumber ?? span.verseNumber ?? 0;
    const key = `${span.surahNumber}:${ayahNum}`;
    const iv = resolveSpanInterval(span, align);
    let bucket = byAyah.get(key);
    if (!bucket) {
      bucket = [];
      byAyah.set(key, bucket);
    }
    bucket.push({ span, start: iv.start, end: iv.end });
  }

  const merged: T[] = [];
  for (const entries of byAyah.values()) {
    entries.sort((a, b) => a.start - b.start || b.end - a.end);
    let currentEnd = -1;
    for (const item of entries) {
      if (currentEnd === -1 || item.start >= currentEnd) {
        merged.push(item.span);
        currentEnd = item.end;
      } else if (item.end > currentEnd) {
        currentEnd = item.end;
      }
    }
  }

  merged.sort((a, b) => {
    const ayahA = a.ayahNumber ?? a.verseNumber ?? 0;
    const ayahB = b.ayahNumber ?? b.verseNumber ?? 0;
    return (
      a.surahNumber - b.surahNumber ||
      ayahA - ayahB ||
      a.rawMatchStart - b.rawMatchStart ||
      a.rawMatchEnd - b.rawMatchEnd
    );
  });

  return merged;
}

/**
 * Counts unique physical positions across spans, collapsing overlaps within each ayah.
 */
export function countUniquePhysicalSpans(
  spans: readonly PhysicalSpanLike[],
  options?: SpanDeduplicationOptions
): number {
  if (spans.length === 0) return 0;
  const align = Boolean(options?.alignToTokenBounds);

  const byAyah = new Map<string, RawInterval[]>();
  for (const span of spans) {
    const ayahNum = span.ayahNumber ?? span.verseNumber ?? 0;
    const key = `${span.surahNumber}:${ayahNum}`;
    const iv = resolveSpanInterval(span, align);
    let list = byAyah.get(key);
    if (!list) {
      list = [];
      byAyah.set(key, list);
    }
    list.push(iv);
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

export interface CentralQueryElementSummary {
  readonly termIndex: number;
  readonly term: string;
  readonly kind: 'single_word' | 'phrase';
  readonly totalMatches: number;
  readonly uniquePositionsCount: number;
  readonly uniqueAyahsCount: number;
  readonly matches: readonly MatchProvenance[];
  readonly variants: ReadonlyArray<{ surface: string; count: number }>;
}

export interface CentralAggregatedQueryResult {
  readonly query: string;
  readonly parsedQuery: ParsedSearchQuery;
  readonly mode: SearchMode;
  readonly reading: QuranReading;
  readonly isValid: boolean;
  readonly error?: string;
  readonly items: readonly CentralQueryElementSummary[];
  readonly totalRawItemMatches: number;
  readonly uniquePositionsCount: number;
  readonly uniqueAyahsCount: number;
  readonly searchResultSet: SearchResultSet;
}

/**
 * Aggregates a SearchResultSet from UnifiedQuranSearchEngine into independent '/' query elements
 * plus span-deduplicated combined totals.
 */
export function aggregateSearchResultSet(
  resultSet: SearchResultSet,
  options?: SpanDeduplicationOptions
): CentralAggregatedQueryResult {
  const align = options?.alignToTokenBounds ?? false;
  const fullCounts = getFullUniquePositionCounts(resultSet);

  const items: CentralQueryElementSummary[] = resultSet.termResults.map((tr, idx) => {
    const termIndex = tr.termIndex ?? idx;
    const precomputed = fullCounts
      ? (align
          ? fullCounts.byTermTokenAligned.get(termIndex)
          : fullCounts.byTermRaw.get(termIndex))
      : undefined;
    return {
      termIndex,
      term: tr.term,
      kind: tr.kind,
      totalMatches: tr.totalMatches,
      uniquePositionsCount:
        precomputed ?? countUniquePhysicalSpans(tr.matches, { alignToTokenBounds: align }),
      uniqueAyahsCount: tr.uniqueAyahsCount,
      matches: tr.matches,
      variants: tr.variants,
    };
  });

  const uniquePositionsCount =
    (fullCounts
      ? (align ? fullCounts.overallTokenAligned : fullCounts.overallRaw)
      : undefined) ??
    countUniquePhysicalSpans(resultSet.matches, {
      alignToTokenBounds: align,
    });

  return {
    query: resultSet.query,
    parsedQuery: resultSet.parsedQuery,
    mode: resultSet.mode,
    reading: resultSet.reading,
    isValid: resultSet.parsedQuery.kind !== 'invalid',
    error: resultSet.parsedQuery.error,
    items,
    totalRawItemMatches: resultSet.totalMatches,
    uniquePositionsCount,
    uniqueAyahsCount: resultSet.uniqueAyahsCount,
    searchResultSet: resultSet,
  };
}

/**
 * Evaluates a query strictly through the central UnifiedQuranSearchEngine and returns
 * per-element breakdown + merged span-deduplicated counts.
 */
export function evaluateCentralQuery(
  query: string,
  options: SearchOptions,
  dedupOptions?: SpanDeduplicationOptions
): CentralAggregatedQueryResult {
  const engine = getSharedSearchEngine();
  const resultSet = engine.search(query, options);
  return aggregateSearchResultSet(resultSet, dedupOptions);
}
