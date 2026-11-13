/**
 * Unified Two-Mode Quranic Search Engine
 * Single central entry point for all search operations across Hafs and Warsh.
 */

import {
  MatchProvenance,
  NormalizedResult,
  OrthographicRulesConfig,
  QuranReading,
  QuranToken,
  RawSurahData,
  SearchOptions,
  SearchResultSet,
} from './types';
import { tokenizeAyah } from './tokenizer';
import { OffsetProvenanceBuilder } from './offsetMapping';
import { normalizeOrthographicText } from './orthographicNormalizer';
import {
  DEFAULT_ORTHOGRAPHIC_RULES,
  resolveOrthographicRules,
  serializeRulesSignature,
} from './presetsStorage';
import {
  decomposeRasmClusters,
  matchRasmClusters,
  RasmCluster,
} from './mushafRasmMatcher';
import hafsCorpusRaw from '../data/quranCorpus.json';
import warshCorpusRaw from '../data/madani/quranCorpus_madani.json';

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

export class UnifiedQuranSearchEngine {
  private hafsCorpus: RawSurahData[];
  private warshCorpus: RawSurahData[];

  private tokenCache = new Map<string, QuranToken[]>();
  private rasmCache: Record<QuranReading, AyahRasmEntry[] | null> = {
    hafs: null,
    warsh: null,
  };
  private orthoCache = new Map<string, AyahOrthoEntry[]>();
  private static readonly MAX_ORTHO_CACHE_ENTRIES = 8;

  constructor(hafsCorpus: RawSurahData[], warshCorpus: RawSurahData[]) {
    this.hafsCorpus = hafsCorpus;
    this.warshCorpus = warshCorpus;
  }

  public getCorpus(reading: QuranReading): RawSurahData[] {
    return reading === 'warsh' ? this.warshCorpus : this.hafsCorpus;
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

  private getOrthoEntries(
    reading: QuranReading,
    rules: OrthographicRulesConfig
  ): AyahOrthoEntry[] {
    // Match scope doesn't change the normalized text itself, only boundary checks
    const normSig = serializeRulesSignature({ ...rules, matchScope: 'partial' });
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

  public findMatchesInText(
    targetText: string,
    query: string,
    options: {
      mode: SearchOptions['mode'];
      orthographicRules?: Partial<OrthographicRulesConfig>;
    }
  ): Array<{ rawStart: number; rawEnd: number; matchedSlice: string }> {
    const trimmed = query.trim();
    if (!trimmed || !targetText) return [];

    if (options.mode === 'mushaf_rasm') {
      const qClusters = decomposeRasmClusters(trimmed);
      if (qClusters.length === 0) return [];
      const tClusters = decomposeRasmClusters(targetText);
      return matchRasmClusters(tClusters, qClusters).map(sp => ({
        rawStart: sp.rawStart,
        rawEnd: sp.rawEnd,
        matchedSlice: targetText.slice(sp.rawStart, sp.rawEnd),
      }));
    }

    const rules = resolveOrthographicRules(options.orthographicRules);
    const normQuery = normalizeOrthographicText(trimmed, rules).text;
    if (!normQuery) return [];
    const normTarget = normalizeOrthographicText(targetText, rules);
    if (!normTarget.text.includes(normQuery)) return [];

    const ranges = this.findNormalizedMatches(
      normTarget.text,
      normQuery,
      rules.matchScope === 'whole_word'
    );

    return ranges.map(r => {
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
    });
  }

  public isTextMatch(
    targetText: string,
    query: string,
    options: {
      mode: SearchOptions['mode'];
      orthographicRules?: Partial<OrthographicRulesConfig>;
    }
  ): boolean {
    const trimmed = query.trim();
    if (!trimmed) return true;
    if (!targetText) return false;
    return this.findMatchesInText(targetText, trimmed, options).length > 0;
  }

  private findNormalizedMatches(
    normText: string,
    normQuery: string,
    wholeWordOnly: boolean
  ): Array<{ start: number; end: number }> {
    const ranges: Array<{ start: number; end: number }> = [];
    let pos = 0;

    while (pos <= normText.length - normQuery.length) {
      const idx = normText.indexOf(normQuery, pos);
      if (idx === -1) break;

      const end = idx + normQuery.length;
      if (wholeWordOnly) {
        const startOk = idx === 0 || normText[idx - 1] === ' ';
        const endOk = end === normText.length || normText[end] === ' ';
        if (!startOk || !endOk) {
          pos = idx + 1;
          continue;
        }
      }

      ranges.push({ start: idx, end });
      pos = end;
    }

    return ranges;
  }

  public search(query: string, options: SearchOptions): SearchResultSet {
    const t0 = performance.now();
    const reading: QuranReading = options.reading || 'hafs';
    const mode = options.mode;
    const trimmed = query.trim();
    const surahFilterSet = options.surahFilter ? new Set(options.surahFilter) : null;
    const maxReturned = options.maxReturnedMatches;

    if (!trimmed) {
      return {
        query,
        mode,
        reading,
        totalMatches: 0,
        uniqueAyahsCount: 0,
        matches: [],
        executionTimeMs: 0,
      };
    }

    const matches: MatchProvenance[] = [];
    let totalMatches = 0;
    const uniqueAyahs = new Set<string>();

    if (mode === 'mushaf_rasm') {
      const qClusters = decomposeRasmClusters(trimmed);
      if (qClusters.length === 0) {
        return {
          query,
          mode,
          reading,
          totalMatches: 0,
          uniqueAyahsCount: 0,
          matches: [],
          executionTimeMs: performance.now() - t0,
        };
      }

      const entries = this.getRasmEntries(reading);
      for (const entry of entries) {
        if (surahFilterSet && !surahFilterSet.has(entry.surahNumber)) continue;
        const spans = matchRasmClusters(entry.clusters, qClusters);
        if (spans.length === 0) continue;

        uniqueAyahs.add(`${entry.surahNumber}:${entry.ayahNumber}`);
        for (const sp of spans) {
          totalMatches++;
          if (maxReturned === undefined || matches.length < maxReturned) {
            matches.push({
              reading,
              surahNumber: entry.surahNumber,
              ayahNumber: entry.ayahNumber,
              rawAyahText: entry.rawText,
              rawMatchStart: sp.rawStart,
              rawMatchEnd: sp.rawEnd,
              matchedSlice: entry.rawText.slice(sp.rawStart, sp.rawEnd),
              matchedWordIndices: sp.wordIndices,
              tokenIndices: sp.tokenIndices,
              mode,
              query,
            });
          }
        }
      }
    } else {
      const rules = resolveOrthographicRules(options.orthographicRules ?? DEFAULT_ORTHOGRAPHIC_RULES);
      const normQuery = normalizeOrthographicText(trimmed, rules).text;
      if (!normQuery) {
        return {
          query,
          mode,
          reading,
          totalMatches: 0,
          uniqueAyahsCount: 0,
          matches: [],
          executionTimeMs: performance.now() - t0,
        };
      }

      const wholeWordOnly = rules.matchScope === 'whole_word';
      const entries = this.getOrthoEntries(reading, rules);

      for (const entry of entries) {
        if (surahFilterSet && !surahFilterSet.has(entry.surahNumber)) continue;
        const normText = entry.normalized.text;
        if (!normText.includes(normQuery)) continue;

        const normRanges = this.findNormalizedMatches(normText, normQuery, wholeWordOnly);
        if (normRanges.length === 0) continue;

        uniqueAyahs.add(`${entry.surahNumber}:${entry.ayahNumber}`);

        const needFullProvenance = maxReturned === undefined || matches.length < maxReturned;
        if (!needFullProvenance) {
          totalMatches += normRanges.length;
          continue;
        }

        const tokens = this.getVerseTokens(entry.surahNumber, entry.ayahNumber, reading);
        for (const r of normRanges) {
          totalMatches++;
          if (maxReturned !== undefined && matches.length >= maxReturned) continue;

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

          matches.push({
            reading,
            surahNumber: entry.surahNumber,
            ayahNumber: entry.ayahNumber,
            rawAyahText: entry.rawText,
            rawMatchStart: rawStart,
            rawMatchEnd: rawEnd,
            matchedSlice: entry.rawText.slice(rawStart, rawEnd),
            matchedWordIndices: intersecting
              .map(tok => tok.wordIndex)
              .filter((idx): idx is number => idx !== null),
            tokenIndices: intersecting.map(tok => tok.rawTokenIndex),
            mode,
            query,
          });
        }
      }
    }

    return {
      query,
      mode,
      reading,
      totalMatches,
      uniqueAyahsCount: uniqueAyahs.size,
      matches,
      executionTimeMs: performance.now() - t0,
    };
  }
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
