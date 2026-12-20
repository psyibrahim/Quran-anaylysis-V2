/**
 * Unified Two-Mode Quranic Search Engine
 * Single central entry point for all search operations across Hafs and Warsh.
 */

import {
  CentralDotlessSearchOptions,
  MatchProvenance,
  MushafRasmRulesConfig,
  NormalizedResult,
  OrthographicRulesConfig,
  ParsedSearchQuery,
  QuranReading,
  QuranToken,
  RasmBoundaryMode,
  RawSurahData,
  SearchBoundaryMode,
  SearchMode,
  SearchOptions,
  SearchResultSet,
  TermSearchResult,
} from './types';
import { mapWhitespaceTokens, tokenizeAyah } from './tokenizer';
import { OffsetProvenanceBuilder } from './offsetMapping';
import {
  createOrthographicQueryMatcher,
  findMatchesWithQueryMatcher,
  hasExplicitWrittenDiacritics,
  normalizeOrthographicText,
} from './orthographicNormalizer';
import {
  DEFAULT_ORTHOGRAPHIC_RULES,
  resolveMushafRasmRules,
  resolveOrthographicRules,
  serializeNormalizationRulesSignature,
} from './presetsStorage';
import {
  decomposeRasmClusters,
  matchRasmClusters,
  RasmCluster,
} from './mushafRasmMatcher';
import { parseSearchQuery } from './queryParser';
import {
  filterWawPrefixRanges,
  findDetachedWawPrefixMatchesInText,
  parseDetachedWawBoundaryQuery,
} from './wawPrefixSearch';
import {
  computeRawWawPrefixRanges,
  WawVisualSplitRange,
} from '../utils/wawVisualSplit';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
} from '../utils/statisticalStandardsEngine';
import type { StatisticalStandardProfile } from '../types/statisticalStandards';
import {
  DEFAULT_STANDARDS_LAB_SEARCH_PREFS,
  findStandardsMatchesInText,
  searchCorpusWithStandard,
  StandardsDotlessMatchMode,
  StandardsStandaloneHamzaMode,
} from '../utils/standardsSearchEngine';
import type { QuranSurahCorpus } from '../types';
import hafsCorpusRaw from '../data/quranCorpus.json';
import warshCorpusRaw from '../data/madani/quranCorpus_madani.json';

export interface GlobalDotlessSearchConfig {
  enabled: boolean;
  dotlessMatchMode: StandardsDotlessMatchMode;
  standaloneHamzaMode: StandardsStandaloneHamzaMode;
  activeProfile?: StatisticalStandardProfile | null;
}

const DEFAULT_GLOBAL_DOTLESS_SEARCH_CONFIG: GlobalDotlessSearchConfig = {
  enabled: false,
  dotlessMatchMode: DEFAULT_STANDARDS_LAB_SEARCH_PREFS.dotlessMatchMode,
  standaloneHamzaMode: 'distinct',
  activeProfile: null,
};

let globalDotlessSearchConfig: GlobalDotlessSearchConfig = {
  ...DEFAULT_GLOBAL_DOTLESS_SEARCH_CONFIG,
};

export function setGlobalDotlessSearchConfig(
  next: Partial<GlobalDotlessSearchConfig>
): GlobalDotlessSearchConfig {
  globalDotlessSearchConfig = {
    enabled: next.enabled ?? globalDotlessSearchConfig.enabled,
    dotlessMatchMode: next.dotlessMatchMode ?? globalDotlessSearchConfig.dotlessMatchMode,
    standaloneHamzaMode:
      next.standaloneHamzaMode ?? globalDotlessSearchConfig.standaloneHamzaMode,
    activeProfile:
      next.activeProfile !== undefined ? next.activeProfile : globalDotlessSearchConfig.activeProfile,
  };
  return { ...globalDotlessSearchConfig };
}

export function getGlobalDotlessSearchConfig(): GlobalDotlessSearchConfig {
  return { ...globalDotlessSearchConfig };
}

export function resetGlobalDotlessSearchConfig(): void {
  globalDotlessSearchConfig = { ...DEFAULT_GLOBAL_DOTLESS_SEARCH_CONFIG };
}

export interface ResolvedDotlessMatchConfig {
  dotlessMatchMode: StandardsDotlessMatchMode;
  standaloneHamzaMode: StandardsStandaloneHamzaMode;
  profile: StatisticalStandardProfile;
}

export function resolveEffectiveDotlessSearch(
  dotlessSearch?: boolean | CentralDotlessSearchOptions
): ResolvedDotlessMatchConfig | null {
  if (dotlessSearch === true) {
    const activeProfile =
      globalDotlessSearchConfig.activeProfile ?? DOTLESS_CATEGORIES_PROFILE ?? BASELINE_STANDARD_PROFILE;
    return {
      dotlessMatchMode: globalDotlessSearchConfig.dotlessMatchMode,
      standaloneHamzaMode: globalDotlessSearchConfig.standaloneHamzaMode,
      profile: activeProfile,
    };
  }
  if (dotlessSearch && typeof dotlessSearch === 'object' && dotlessSearch.enabled === true) {
    const activeProfile =
      dotlessSearch.activeProfile ??
      globalDotlessSearchConfig.activeProfile ??
      DOTLESS_CATEGORIES_PROFILE ??
      BASELINE_STANDARD_PROFILE;
    return {
      dotlessMatchMode:
        dotlessSearch.dotlessMatchMode ?? globalDotlessSearchConfig.dotlessMatchMode,
      standaloneHamzaMode:
        dotlessSearch.standaloneHamzaMode ?? globalDotlessSearchConfig.standaloneHamzaMode,
      profile: activeProfile,
    };
  }
  return null;
}

interface AyahOrthoEntry {
  surahNumber: number;
  ayahNumber: number;
  rawText: string;
  normalized: NormalizedResult;
}

interface AyahRasmEntry {
  surahNumber: number;
  ayahNumber: number;
  rawText: string;
  clusters: RasmCluster[];
}

interface AyahWawPrefixEntry {
  surahNumber: number;
  ayahNumber: number;
  rawText: string;
  ranges: WawVisualSplitRange[];
}

function cleanVariantSurface(slice: string): string {
  return slice
    .replace(/[\u06D6-\u06DC\u06DE\u06DF\u06E0\u06E9\uFEFF\u200E\u200F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export class UnifiedQuranSearchEngine {
  private hafsCorpus: RawSurahData[];
  private warshCorpus: RawSurahData[];

  private tokenCache = new Map<string, QuranToken[]>();
  private rasmCache: Record<QuranReading, AyahRasmEntry[] | null> = {
    hafs: null,
    warsh: null,
  };
  private wawPrefixIndexCache: Record<QuranReading, AyahWawPrefixEntry[] | null> = {
    hafs: null,
    warsh: null,
  };
  /**
   * Bounded LRU cache (capacity: MAX_ORTHO_CACHE_ENTRIES = 8) keyed by
   * `${reading}:${serializeNormalizationRulesSignature(rules)}`.
   * Stored AyahOrthoEntry arrays and their NormalizedResult payloads are internal read-only
   * snapshots shared across queries and must not be mutated externally.
   */
  private orthoCache = new Map<string, AyahOrthoEntry[]>();
  private static readonly MAX_ORTHO_CACHE_ENTRIES = 8;

  constructor(hafsCorpus: RawSurahData[], warshCorpus: RawSurahData[]) {
    this.hafsCorpus = hafsCorpus;
    this.warshCorpus = warshCorpus;
  }

  public getCorpus(reading: QuranReading): RawSurahData[] {
    return reading === 'warsh' ? this.warshCorpus : this.hafsCorpus;
  }

  public parseQuery(rawQuery: string, mode: SearchMode = 'orthographic'): ParsedSearchQuery {
    return parseSearchQuery(rawQuery, { mode });
  }

  public getVerseTokens(
    surahNumber: number,
    ayahNumber: number,
    reading: QuranReading = 'hafs'
  ): QuranToken[] {
    const key = `${reading}:${surahNumber}:${ayahNumber}`;
    const cached = this.tokenCache.get(key);
    if (cached) return cached;

    const corpus = this.getCorpus(reading);
    const surah = corpus.find(s => s.number === surahNumber);
    const ayah = surah?.ayahs.find(a => a.numberInSurah === ayahNumber);
    if (!ayah) return [];

    const tokens = tokenizeAyah(ayah.textUthmani, surahNumber, ayahNumber);
    this.tokenCache.set(key, tokens);
    return tokens;
  }

  private getRasmEntries(reading: QuranReading): AyahRasmEntry[] {
    const existing = this.rasmCache[reading];
    if (existing) return existing;

    const entries: AyahRasmEntry[] = [];
    for (const surah of this.getCorpus(reading)) {
      for (const ayah of surah.ayahs) {
        const tokens = this.getVerseTokens(surah.number, ayah.numberInSurah, reading);
        entries.push({
          surahNumber: surah.number,
          ayahNumber: ayah.numberInSurah,
          rawText: ayah.textUthmani,
          clusters: decomposeRasmClusters(ayah.textUthmani, tokens),
        });
      }
    }

    this.rasmCache[reading] = entries;
    return entries;
  }

  private getWawPrefixEntries(reading: QuranReading): AyahWawPrefixEntry[] {
    const existing = this.wawPrefixIndexCache[reading];
    if (existing) return existing;

    const entries: AyahWawPrefixEntry[] = [];
    for (const surah of this.getCorpus(reading)) {
      for (const ayah of surah.ayahs) {
        const ranges = computeRawWawPrefixRanges(ayah.textUthmani);
        if (ranges.length === 0) continue;
        entries.push({
          surahNumber: surah.number,
          ayahNumber: ayah.numberInSurah,
          rawText: ayah.textUthmani,
          ranges,
        });
      }
    }

    this.wawPrefixIndexCache[reading] = entries;
    return entries;
  }

  private getOrthoEntries(
    reading: QuranReading,
    rules: OrthographicRulesConfig
  ): AyahOrthoEntry[] {
    const normSig = serializeNormalizationRulesSignature(rules);
    const cacheKey = `${reading}:${normSig}`;
    const cached = this.orthoCache.get(cacheKey);
    if (cached) {
      this.orthoCache.delete(cacheKey);
      this.orthoCache.set(cacheKey, cached);
      return cached;
    }

    const entries: AyahOrthoEntry[] = [];
    for (const surah of this.getCorpus(reading)) {
      for (const ayah of surah.ayahs) {
        entries.push({
          surahNumber: surah.number,
          ayahNumber: ayah.numberInSurah,
          rawText: ayah.textUthmani,
          normalized: normalizeOrthographicText(ayah.textUthmani, rules),
        });
      }
    }

    if (this.orthoCache.size >= UnifiedQuranSearchEngine.MAX_ORTHO_CACHE_ENTRIES) {
      const oldestKey = this.orthoCache.keys().next().value;
      if (oldestKey) this.orthoCache.delete(oldestKey);
    }
    this.orthoCache.set(cacheKey, entries);
    return entries;
  }

  private findSingleTermMatchesInText(
    targetText: string,
    term: string,
    options: {
      mode: SearchOptions['mode'];
      orthographicRules?: Partial<OrthographicRulesConfig>;
      mushafRasmRules?: Partial<MushafRasmRulesConfig>;
      boundaryMode?: SearchBoundaryMode;
      rasmBoundaryMode?: RasmBoundaryMode;
      dotlessSearch?: boolean | CentralDotlessSearchOptions;
      includeDetachedWaw?: boolean;
    },
    preResolvedDotless?: ResolvedDotlessMatchConfig | null
  ): Array<{ rawStart: number; rawEnd: number; matchedSlice: string }> {
    const trimmed = term.trim();
    if (!trimmed || !targetText) return [];

    const effectiveBoundary = options.boundaryMode ?? options.rasmBoundaryMode ?? 'none';
    const dotlessConfig =
      preResolvedDotless !== undefined
        ? preResolvedDotless
        : resolveEffectiveDotlessSearch(options.dotlessSearch);

    // Logical detached-waw unit search (`و ` with trailing space -> ends_at_word_boundary):
    // Activated ONLY when caller explicitly passes `includeDetachedWaw: true`.
    // Union of structurally detached initial Waw prefixes AND traditional word-final Waw matches,
    // deduplicated by raw UTF-16 span [rawStart, rawEnd).
    const wawBoundaryQuery =
      options.includeDetachedWaw === true
        ? parseDetachedWawBoundaryQuery(trimmed, effectiveBoundary)
        : null;
    let detachedWawMatches: Array<{ rawStart: number; rawEnd: number; matchedSlice: string }> = [];
    if (wawBoundaryQuery) {
      const checkWrittenDiacritics =
        !dotlessConfig &&
        options.mode === 'orthographic' &&
        !resolveOrthographicRules(options.orthographicRules).ignoreDiacriticsAndMarks;
      detachedWawMatches = findDetachedWawPrefixMatchesInText(
        targetText,
        wawBoundaryQuery,
        checkWrittenDiacritics
      );
    }

    const mergeWithDetachedWaw = (
      traditional: Array<{ rawStart: number; rawEnd: number; matchedSlice: string }>
    ) => {
      if (detachedWawMatches.length === 0) return traditional;
      if (traditional.length === 0) return detachedWawMatches;
      const seen = new Set<string>();
      const merged: Array<{ rawStart: number; rawEnd: number; matchedSlice: string }> = [];
      for (const m of detachedWawMatches) {
        const key = `${m.rawStart}:${m.rawEnd}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(m);
        }
      }
      for (const m of traditional) {
        const key = `${m.rawStart}:${m.rawEnd}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(m);
        }
      }
      merged.sort((a, b) => a.rawStart - b.rawStart || a.rawEnd - b.rawEnd);
      return merged;
    };

    if (dotlessConfig) {
      const wholeWordScoped =
        options.mode === 'mushaf_rasm'
          ? resolveMushafRasmRules(options.mushafRasmRules).matchScope === 'whole_word'
          : resolveOrthographicRules(options.orthographicRules).matchScope === 'whole_word';
      const dotlessBoundary: SearchBoundaryMode = wholeWordScoped
        ? 'whole_word'
        : effectiveBoundary;
      return mergeWithDetachedWaw(
        findStandardsMatchesInText(
          targetText,
          trimmed,
          dotlessConfig.profile,
          {
            boundaryMode: dotlessBoundary,
            dotlessMatchMode: dotlessConfig.dotlessMatchMode,
            standaloneHamzaMode: dotlessConfig.standaloneHamzaMode,
            forceDotless: true,
          }
        ).map(sp => ({
          rawStart: sp.rawStart,
          rawEnd: sp.rawEnd,
          matchedSlice: sp.matchedSlice,
        }))
      );
    }

    if (options.mode === 'mushaf_rasm') {
      const qClusters = decomposeRasmClusters(trimmed);
      if (qClusters.length === 0) return detachedWawMatches;
      const tClusters = decomposeRasmClusters(targetText);
      return mergeWithDetachedWaw(
        matchRasmClusters(tClusters, qClusters, options.mushafRasmRules, {
          boundaryMode: effectiveBoundary,
        }).map(sp => ({
          rawStart: sp.rawStart,
          rawEnd: sp.rawEnd,
          matchedSlice: targetText.slice(sp.rawStart, sp.rawEnd),
        }))
      );
    }

    const rules = resolveOrthographicRules(options.orthographicRules);
    const normQuery = normalizeOrthographicText(trimmed, rules);
    if (!normQuery.text) return detachedWawMatches;
    const normTarget = normalizeOrthographicText(targetText, rules);

    const wholeWordOnly =
      rules.matchScope === 'whole_word' || effectiveBoundary === 'whole_word';
    const endsAtWordBoundary =
      !wholeWordOnly && effectiveBoundary === 'ends_at_word_boundary';
    const checkWrittenDiacritics =
      !rules.ignoreDiacriticsAndMarks && hasExplicitWrittenDiacritics(normQuery.slotDiacritics);
    const matcher = createOrthographicQueryMatcher(normQuery, rules, {
      wholeWordOnly,
      endsAtWordBoundary,
      checkWrittenDiacritics,
    });
    const ranges = findMatchesWithQueryMatcher(normTarget, matcher);

    return mergeWithDetachedWaw(
      ranges.map(r => {
        const { rawStart, rawEnd } = OffsetProvenanceBuilder.mapRangeToRaw(
          r.start,
          r.end,
          normTarget,
          targetText
        );
        return {
          rawStart,
          rawEnd,
          matchedSlice: targetText.slice(rawStart, rawEnd),
        };
      })
    );
  }

  private resolveTermBoundaryMode(
    parsed: ParsedSearchQuery,
    termIndex: number,
    options: { boundaryMode?: SearchBoundaryMode; rasmBoundaryMode?: RasmBoundaryMode }
  ): SearchBoundaryMode {
    return (
      options.boundaryMode ??
      options.rasmBoundaryMode ??
      parsed.parsedTerms?.[termIndex]?.boundaryMode ??
      parsed.termBoundaryModes?.[termIndex] ??
      parsed.boundaryMode ??
      (parsed.isTrailingSpaceTerminated ? 'ends_at_word_boundary' : 'none')
    );
  }

  public findMatchesInText(
    targetText: string,
    query: string,
    options: {
      mode: SearchOptions['mode'];
      orthographicRules?: Partial<OrthographicRulesConfig>;
      mushafRasmRules?: Partial<MushafRasmRulesConfig>;
      boundaryMode?: SearchBoundaryMode;
      rasmBoundaryMode?: RasmBoundaryMode;
      dotlessSearch?: boolean | CentralDotlessSearchOptions;
      includeDetachedWaw?: boolean;
    }
  ): Array<{ rawStart: number; rawEnd: number; matchedSlice: string; term: string; termIndex: number }> {
    if (!targetText) return [];
    const parsed = parseSearchQuery(query, { mode: options.mode });
    if (parsed.kind === 'empty' || parsed.kind === 'invalid') return [];

    const dotlessSnapshot = resolveEffectiveDotlessSearch(options.dotlessSearch);
    const spans: Array<{ rawStart: number; rawEnd: number; matchedSlice: string; term: string; termIndex: number }> = [];
    parsed.terms.forEach((term, termIndex) => {
      const termBoundary = this.resolveTermBoundaryMode(parsed, termIndex, options);
      const termOptions = {
        ...options,
        boundaryMode: termBoundary,
        ...(options.mode === 'mushaf_rasm' ? { rasmBoundaryMode: termBoundary } : {}),
      };
      const termSpans = this.findSingleTermMatchesInText(
        targetText,
        term,
        termOptions,
        dotlessSnapshot
      );
      for (const sp of termSpans) {
        spans.push({ ...sp, term, termIndex });
      }
    });

    if (parsed.terms.length > 1 && spans.length > 1) {
      spans.sort((a, b) => a.rawStart - b.rawStart || b.rawEnd - a.rawEnd);
    }
    return spans;
  }

  public isTextMatch(
    targetText: string,
    query: string,
    options: {
      mode: SearchOptions['mode'];
      orthographicRules?: Partial<OrthographicRulesConfig>;
      mushafRasmRules?: Partial<MushafRasmRulesConfig>;
      boundaryMode?: SearchBoundaryMode;
      rasmBoundaryMode?: RasmBoundaryMode;
      dotlessSearch?: boolean | CentralDotlessSearchOptions;
      includeDetachedWaw?: boolean;
    }
  ): boolean {
    const parsed = parseSearchQuery(query, { mode: options.mode });
    if (parsed.kind === 'empty') return true;
    if (parsed.kind === 'invalid') return false;
    if (!targetText) return false;
    const dotlessSnapshot = resolveEffectiveDotlessSearch(options.dotlessSearch);
    return parsed.terms.some((term, termIndex) => {
      const termBoundary = this.resolveTermBoundaryMode(parsed, termIndex, options);
      const termOptions = {
        ...options,
        boundaryMode: termBoundary,
        ...(options.mode === 'mushaf_rasm' ? { rasmBoundaryMode: termBoundary } : {}),
      };
      return (
        this.findSingleTermMatchesInText(targetText, term, termOptions, dotlessSnapshot).length > 0
      );
    });
  }

  private searchSingleTerm(
    term: string,
    termIndex: number,
    options: SearchOptions,
    surahFilterSet: Set<number> | null,
    preResolvedDotless?: ResolvedDotlessMatchConfig | null
  ): { result: TermSearchResult; ayahKeys: Set<string> } {
    const reading: QuranReading = options.reading || 'hafs';
    const mode = options.mode;
    const termKind: 'single_word' | 'phrase' = term.includes(' ') ? 'phrase' : 'single_word';

    const matches: MatchProvenance[] = [];
    let totalMatches = 0;
    const uniqueAyahs = new Set<string>();
    const variantCounts = new Map<string, number>();

    const recordVariant = (slice: string) => {
      const surface = cleanVariantSurface(slice) || slice;
      if (!surface) return;
      variantCounts.set(surface, (variantCounts.get(surface) || 0) + 1);
    };

    const effectiveBoundary = options.boundaryMode ?? options.rasmBoundaryMode ?? 'none';
    const dotlessConfig =
      preResolvedDotless !== undefined
        ? preResolvedDotless
        : resolveEffectiveDotlessSearch(options.dotlessSearch);

    const wawBoundaryQuery =
      options.includeDetachedWaw === true
        ? parseDetachedWawBoundaryQuery(term, effectiveBoundary)
        : null;
    const seenPositionKeys = wawBoundaryQuery ? new Set<string>() : null;
    const pushMatch = (m: MatchProvenance) => {
      if (seenPositionKeys) {
        const posKey = `${m.reading}:${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}:${m.rawMatchEnd}`;
        if (seenPositionKeys.has(posKey)) return;
        seenPositionKeys.add(posKey);
      }
      totalMatches++;
      uniqueAyahs.add(`${m.surahNumber}:${m.ayahNumber}`);
      recordVariant(m.matchedSlice);
      matches.push(m);
    };

    // Pass A (when query is detached-waw boundary e.g. 'و '):
    // Structural detached initial Waw prefixes (`wawPrefix: true`).
    if (wawBoundaryQuery) {
      const checkWrittenDiacritics =
        !dotlessConfig &&
        mode === 'orthographic' &&
        !resolveOrthographicRules(options.orthographicRules ?? DEFAULT_ORTHOGRAPHIC_RULES)
          .ignoreDiacriticsAndMarks;
      const entries = this.getWawPrefixEntries(reading);
      for (const entry of entries) {
        if (surahFilterSet && !surahFilterSet.has(entry.surahNumber)) continue;
        const matchedRanges = filterWawPrefixRanges(
          entry.rawText,
          entry.ranges,
          wawBoundaryQuery,
          checkWrittenDiacritics
        );
        if (matchedRanges.length === 0) continue;

        const tokens = this.getVerseTokens(entry.surahNumber, entry.ayahNumber, reading);
        for (const r of matchedRanges) {
          const intersecting = tokens.filter(
            tok =>
              tok.type !== 'control' &&
              tok.type !== 'standalone_mark' &&
              tok.startOffset < r.end &&
              tok.endOffset > r.start
          );
          const slice = entry.rawText.slice(r.start, r.end);
          pushMatch({
            reading,
            surahNumber: entry.surahNumber,
            ayahNumber: entry.ayahNumber,
            rawAyahText: entry.rawText,
            rawMatchStart: r.start,
            rawMatchEnd: r.end,
            matchedSlice: slice,
            matchedWordIndices: intersecting
              .map(tok => tok.wordIndex)
              .filter((idx): idx is number => idx !== null),
            tokenIndices: intersecting.map(tok => tok.rawTokenIndex),
            mode,
            query: term,
            termIndex,
            wawPrefix: true,
          });
        }
      }
    }

    // Pass B (always executed — unioned & deduplicated with Pass A for 'و '):
    // Traditional search matches (including word-final waw words like أَوْ and هُوَ).
    if (dotlessConfig) {
      const wholeWordScoped =
        mode === 'mushaf_rasm'
          ? resolveMushafRasmRules(options.mushafRasmRules).matchScope === 'whole_word'
          : resolveOrthographicRules(options.orthographicRules ?? DEFAULT_ORTHOGRAPHIC_RULES)
              .matchScope === 'whole_word';
      const dotlessBoundary: SearchBoundaryMode = wholeWordScoped
        ? 'whole_word'
        : effectiveBoundary;
      const dotlessResult = searchCorpusWithStandard(
        this.getCorpus(reading) as QuranSurahCorpus[],
        term,
        dotlessConfig.profile,
        {
          boundaryMode: dotlessBoundary,
          dotlessMatchMode: dotlessConfig.dotlessMatchMode,
          standaloneHamzaMode: dotlessConfig.standaloneHamzaMode,
          forceDotless: true,
          surahFilter: options.surahFilter,
        }
      );

      for (const m of dotlessResult.matches) {
        const tokens = this.getVerseTokens(m.surahNumber, m.ayahNumber, reading);
        const intersecting = tokens.filter(
          tok =>
            tok.type !== 'control' &&
            tok.type !== 'standalone_mark' &&
            tok.startOffset < m.rawMatchEnd &&
            tok.endOffset > m.rawMatchStart
        );
        pushMatch({
          reading,
          surahNumber: m.surahNumber,
          ayahNumber: m.ayahNumber,
          rawAyahText: m.rawAyahText,
          rawMatchStart: m.rawMatchStart,
          rawMatchEnd: m.rawMatchEnd,
          matchedSlice: m.matchedSlice,
          matchedWordIndices: intersecting
            .map(tok => tok.wordIndex)
            .filter((idx): idx is number => idx !== null),
          tokenIndices: intersecting.map(tok => tok.rawTokenIndex),
          mode,
          query: term,
          termIndex,
        });
      }
    } else if (mode === 'mushaf_rasm') {
      const qClusters = decomposeRasmClusters(term);
      if (qClusters.length > 0) {
        const entries = this.getRasmEntries(reading);
        for (const entry of entries) {
          if (surahFilterSet && !surahFilterSet.has(entry.surahNumber)) continue;
          const spans = matchRasmClusters(entry.clusters, qClusters, options.mushafRasmRules, {
            boundaryMode: effectiveBoundary,
          });
          if (spans.length === 0) continue;

          for (const sp of spans) {
            const slice = entry.rawText.slice(sp.rawStart, sp.rawEnd);
            pushMatch({
              reading,
              surahNumber: entry.surahNumber,
              ayahNumber: entry.ayahNumber,
              rawAyahText: entry.rawText,
              rawMatchStart: sp.rawStart,
              rawMatchEnd: sp.rawEnd,
              matchedSlice: slice,
              matchedWordIndices: sp.wordIndices,
              tokenIndices: sp.tokenIndices,
              mode,
              query: term,
              termIndex,
            });
          }
        }
      }
    } else {
      const rules = resolveOrthographicRules(options.orthographicRules ?? DEFAULT_ORTHOGRAPHIC_RULES);
      const normQuery = normalizeOrthographicText(term, rules);
      if (normQuery.text) {
        const wholeWordOnly =
          rules.matchScope === 'whole_word' || effectiveBoundary === 'whole_word';
        const endsAtWordBoundary =
          !wholeWordOnly && effectiveBoundary === 'ends_at_word_boundary';
        const checkWrittenDiacritics =
          !rules.ignoreDiacriticsAndMarks && hasExplicitWrittenDiacritics(normQuery.slotDiacritics);
        const matcher = createOrthographicQueryMatcher(normQuery, rules, {
          wholeWordOnly,
          endsAtWordBoundary,
          checkWrittenDiacritics,
        });
        const entries = this.getOrthoEntries(reading, rules);

        for (const entry of entries) {
          if (surahFilterSet && !surahFilterSet.has(entry.surahNumber)) continue;

          const normRanges = findMatchesWithQueryMatcher(entry.normalized, matcher);
          if (normRanges.length === 0) continue;

          const tokens = this.getVerseTokens(entry.surahNumber, entry.ayahNumber, reading);
          for (const r of normRanges) {
            const { rawStart, rawEnd } = OffsetProvenanceBuilder.mapRangeToRaw(
              r.start,
              r.end,
              entry.normalized,
              entry.rawText
            );
            const intersecting = tokens.filter(
              tok => tok.type !== 'control' && tok.type !== 'standalone_mark' &&
                tok.startOffset < rawEnd && tok.endOffset > rawStart
            );
            const slice = entry.rawText.slice(rawStart, rawEnd);

            pushMatch({
              reading,
              surahNumber: entry.surahNumber,
              ayahNumber: entry.ayahNumber,
              rawAyahText: entry.rawText,
              rawMatchStart: rawStart,
              rawMatchEnd: rawEnd,
              matchedSlice: slice,
              matchedWordIndices: intersecting
                .map(tok => tok.wordIndex)
                .filter((idx): idx is number => idx !== null),
              tokenIndices: intersecting.map(tok => tok.rawTokenIndex),
              mode,
              query: term,
              termIndex,
            });
          }
        }
      }
    }

    if (wawBoundaryQuery && matches.length > 1) {
      matches.sort(
        (a, b) =>
          a.surahNumber - b.surahNumber ||
          a.ayahNumber - b.ayahNumber ||
          a.rawMatchStart - b.rawMatchStart ||
          a.rawMatchEnd - b.rawMatchEnd
      );
    }

    const variants = Array.from(variantCounts.entries())
      .map(([surface, count]) => ({ surface, count }))
      .sort((a, b) => b.count - a.count);

    return {
      result: {
        term,
        termIndex,
        kind: termKind,
        boundaryMode: effectiveBoundary,
        totalMatches,
        uniqueAyahsCount: uniqueAyahs.size,
        matches,
        variants,
      },
      ayahKeys: uniqueAyahs,
    };
  }

  public search(query: string, options: SearchOptions): SearchResultSet {
    const t0 = performance.now();
    const reading: QuranReading = options.reading || 'hafs';
    const mode = options.mode;
    const parsedQuery = parseSearchQuery(query, { mode });
    const surahFilterSet = options.surahFilter ? new Set(options.surahFilter) : null;
    const rawMaxReturned = options.maxReturnedMatches;
    const maxReturned =
      typeof rawMaxReturned === 'number' && Number.isFinite(rawMaxReturned)
        ? Math.max(0, Math.floor(rawMaxReturned))
        : undefined;

    if (parsedQuery.kind === 'empty' || parsedQuery.kind === 'invalid') {
      return {
        query,
        parsedQuery,
        mode,
        reading,
        totalMatches: 0,
        uniqueAyahsCount: 0,
        matches: [],
        termResults: [],
        executionTimeMs: performance.now() - t0,
      };
    }

    const dotlessSnapshot = resolveEffectiveDotlessSearch(options.dotlessSearch);
    const termResults: TermSearchResult[] = [];
    const allMatches: MatchProvenance[] = [];
    const unionAyahs = new Set<string>();
    let totalMatches = 0;

    parsedQuery.terms.forEach((term, termIndex) => {
      const termBoundary = this.resolveTermBoundaryMode(parsedQuery, termIndex, options);
      const termOptions: SearchOptions = {
        ...options,
        boundaryMode: termBoundary,
        ...(mode === 'mushaf_rasm' ? { rasmBoundaryMode: termBoundary } : {}),
      };
      const { result, ayahKeys } = this.searchSingleTerm(
        term,
        termIndex,
        termOptions,
        surahFilterSet,
        dotlessSnapshot
      );
      termResults.push(result);
      totalMatches += result.totalMatches;
      ayahKeys.forEach(k => unionAyahs.add(k));
      for (const m of result.matches) {
        allMatches.push(m);
      }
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
      const matchesByTermIndex = new Map<number, MatchProvenance[]>();
      for (const m of returnedMatches) {
        const idx = m.termIndex ?? 0;
        let bucket = matchesByTermIndex.get(idx);
        if (!bucket) {
          bucket = [];
          matchesByTermIndex.set(idx, bucket);
        }
        bucket.push(m);
      }
      returnedTermResults = termResults.map((tr, idx) => ({
        ...tr,
        matches: matchesByTermIndex.get(tr.termIndex ?? idx) ?? [],
      }));
    }

    const resultSet: SearchResultSet = {
      query,
      parsedQuery,
      mode,
      reading,
      totalMatches,
      uniqueAyahsCount: unionAyahs.size,
      matches: returnedMatches,
      termResults: returnedTermResults,
      executionTimeMs: performance.now() - t0,
    };

    if (maxReturned !== undefined && maxReturned < allMatches.length) {
      const wsTokensCache = new Map<string, ReturnType<typeof mapWhitespaceTokens>>();
      const byTermRaw = new Map<number, number>();
      const byTermTokenAligned = new Map<number, number>();
      for (let i = 0; i < termResults.length; i++) {
        const tr = termResults[i];
        const termIdx = tr.termIndex ?? i;
        byTermRaw.set(termIdx, countUniquePhysicalIntervals(tr.matches, false, wsTokensCache));
        byTermTokenAligned.set(
          termIdx,
          countUniquePhysicalIntervals(tr.matches, true, wsTokensCache)
        );
      }
      const isSingleTerm = termResults.length === 1;
      const onlyTermIdx = isSingleTerm ? (termResults[0].termIndex ?? 0) : 0;
      fullUniquePositionCountsMap.set(resultSet, {
        overallRaw: isSingleTerm
          ? (byTermRaw.get(onlyTermIdx) ?? 0)
          : countUniquePhysicalIntervals(allMatches, false, wsTokensCache),
        overallTokenAligned: isSingleTerm
          ? (byTermTokenAligned.get(onlyTermIdx) ?? 0)
          : countUniquePhysicalIntervals(allMatches, true, wsTokensCache),
        byTermRaw,
        byTermTokenAligned,
      });
    }

    return resultSet;
  }
}

export interface FullUniquePositionCounts {
  readonly overallRaw: number;
  readonly overallTokenAligned: number;
  readonly byTermRaw: ReadonlyMap<number, number>;
  readonly byTermTokenAligned: ReadonlyMap<number, number>;
}

const fullUniquePositionCountsMap = new WeakMap<SearchResultSet, FullUniquePositionCounts>();

const FULL_SPAN_WAQF_CONTROL_REGEX = /[\u06D6-\u06DC\u06DE-\u06E0\u06E9\uFEFF\u200E\u200F]/g;

function hasNonControlContent(text: string): boolean {
  return text.replace(FULL_SPAN_WAQF_CONTROL_REGEX, '').trim().length > 0;
}

function countUniquePhysicalIntervals(
  spans: readonly MatchProvenance[],
  alignToTokenBounds: boolean,
  wsTokensCache: Map<string, ReturnType<typeof mapWhitespaceTokens>>
): number {
  if (spans.length === 0) return 0;

  const byAyah = new Map<string, Array<{ start: number; end: number }>>();
  for (const span of spans) {
    const key = `${span.surahNumber}:${span.ayahNumber}`;
    let start = span.rawMatchStart;
    let end = span.rawMatchEnd;

    if (alignToTokenBounds && span.rawAyahText) {
      let wsTokens = wsTokensCache.get(key);
      if (!wsTokens) {
        wsTokens = mapWhitespaceTokens(span.rawAyahText).filter(tok =>
          hasNonControlContent(tok.text)
        );
        wsTokensCache.set(key, wsTokens);
      }
      let firstStart = -1;
      let lastEnd = -1;
      for (const tok of wsTokens) {
        if (tok.startOffset >= span.rawMatchEnd) break;
        if (tok.endOffset > span.rawMatchStart) {
          if (firstStart === -1) firstStart = tok.startOffset;
          lastEnd = tok.endOffset;
        }
      }
      if (firstStart !== -1) {
        start = firstStart;
        end = lastEnd;
      }
    }

    let list = byAyah.get(key);
    if (!list) {
      list = [];
      byAyah.set(key, list);
    }
    list.push({ start, end });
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

export function getFullUniquePositionCounts(
  resultSet: SearchResultSet
): FullUniquePositionCounts | undefined {
  return fullUniquePositionCountsMap.get(resultSet);
}

let sharedEngine: UnifiedQuranSearchEngine | null = null;

export function getSharedSearchEngine(): UnifiedQuranSearchEngine {
  if (!sharedEngine) {
    sharedEngine = new UnifiedQuranSearchEngine(
      hafsCorpusRaw as RawSurahData[],
      warshCorpusRaw as RawSurahData[]
    );
  }
  return sharedEngine;
}
