/**
 * طبقة تكامل غرفة «البحث القرآني الشامل» داخل مختبر الترددات القرآنية
 * - تعيد استخدام محرك البحث المركزي ودواله دون نسخ قواعد التطبيع أو تعديل المحرك
 * - تفصل بوضوح بين الكلمة المفردة والعبارة المتتابعة (المسافة = عبارة متتابعة، / = فصل استعلامات مستقل)
 * - تحفظ هوية كل عنصر على حدة وتمنع احتساب المواضع المتداخلة فيزيائياً أكثر من مرة في الإجمالي المدمج
 */

import {
  countUniquePhysicalSpans,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  MatchProvenance,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  ParsedSearchQuery,
  parseSearchQuery,
  SearchMode,
  SearchResultSet,
  stripWaqfAndControlMarks,
} from '../../search';
import {
  OccurrenceRegistry,
  RawFormCount,
  Riwayah,
  WordFrequencyRecord,
  WordFrequencyRepository,
  WordOccurrence,
} from './types';

export interface ComprehensiveSearchInput {
  readonly query: string;
  readonly riwayah: Riwayah;
  readonly repository: WordFrequencyRepository;
  readonly searchMode: SearchMode;
  readonly orthographicRules?: Partial<OrthographicRulesConfig>;
  readonly mushafRasmRules?: Partial<MushafRasmRulesConfig>;
}

export interface ComprehensiveSearchSpan {
  readonly spanId: string;
  readonly termIndex: number;
  readonly queryTerm: string;
  readonly kind: 'single_word' | 'phrase';
  readonly surah: number;
  readonly ayah: number;
  readonly rawMatchStart: number;
  readonly rawMatchEnd: number;
  readonly rawAyahText: string;
  readonly rawText: string;
  readonly wordIndices: readonly number[];
  readonly occurrenceId?: number;
  readonly wordKey?: string;
}

export interface ComprehensiveSearchWordEntry {
  readonly key: string;
  readonly primaryOriginalForm: string;
  readonly matchedCount: number;
  readonly repositoryTotalCount: number;
  readonly rawFormsCount: number;
  readonly matchedRawFormsCount: number;
  readonly record: WordFrequencyRecord;
  readonly matchedOccurrences: readonly WordOccurrence[];
  readonly matchedRawForms: readonly RawFormCount[];
  readonly matchedSpans?: readonly ComprehensiveSearchSpan[];
}

export interface ComprehensivePhraseOccurrence {
  readonly id: string;
  readonly termIndex: number;
  readonly queryTerm: string;
  readonly surah: number;
  readonly ayah: number;
  readonly rawAyahText: string;
  readonly rawMatchStart: number;
  readonly rawMatchEnd: number;
  readonly rawText: string;
  readonly wordIndices: readonly number[];
}

export interface ComprehensiveSearchPhraseEntry {
  readonly id: string;
  readonly key: string;
  readonly termIndex: number;
  readonly queryTerm: string;
  readonly primaryOriginalForm: string;
  readonly matchedCount: number;
  readonly uniqueAyahsCount: number;
  readonly rawFormsCount: number;
  readonly matchedOccurrences: readonly ComprehensivePhraseOccurrence[];
  readonly matchedRawForms: readonly RawFormCount[];
  readonly matchedSpans: readonly ComprehensiveSearchSpan[];
}

export interface ComprehensiveQueryItemResult {
  readonly termIndex: number;
  readonly term: string;
  readonly kind: 'single_word' | 'phrase';
  readonly matchesCount: number;
  readonly uniqueAyahsCount: number;
  readonly wordEntries: readonly ComprehensiveSearchWordEntry[];
  readonly phraseEntry: ComprehensiveSearchPhraseEntry | null;
  readonly spans: readonly ComprehensiveSearchSpan[];
}

export interface ComprehensiveSearchResult {
  readonly query: string;
  readonly parsedQuery: ParsedSearchQuery;
  readonly riwayah: Riwayah;
  readonly searchMode: SearchMode;
  readonly level: WordFrequencyRepository['level'];
  readonly policyId: string;
  readonly entries: readonly ComprehensiveSearchWordEntry[];
  readonly phraseEntries: readonly ComprehensiveSearchPhraseEntry[];
  readonly queryItems: readonly ComprehensiveQueryItemResult[];
  readonly allSpans: readonly ComprehensiveSearchSpan[];
  readonly matchedWordsCount: number;
  readonly matchedPhrasesCount: number;
  readonly matchedElementsCount: number;
  readonly totalMatchedOccurrencesCount: number;
  readonly totalRepositoryRecordsCount: number;
  readonly uniqueAyahsCount: number;
  readonly rawEngineMatchesCount: number;
  readonly executionTimeMs: number;
  readonly searchResultSet: SearchResultSet | null;
}

const registryLookupCache = new WeakMap<OccurrenceRegistry, Map<string, number>>();
const repoRecordByOccCache = new WeakMap<WordFrequencyRepository, WordFrequencyRecord[]>();

export function getOccurrenceLookupMap(registry: OccurrenceRegistry): Map<string, number> {
  let cached = registryLookupCache.get(registry);
  if (cached) return cached;

  const map = new Map<string, number>();
  for (const occ of registry.occurrences) {
    map.set(`${occ.surah}:${occ.ayah}:${occ.wordIndex}`, occ.id);
  }
  registryLookupCache.set(registry, map);
  return map;
}

export function getOccurrenceToRecordArray(
  repository: WordFrequencyRepository
): WordFrequencyRecord[] {
  let cached = repoRecordByOccCache.get(repository);
  if (cached) return cached;

  const arr = new Array<WordFrequencyRecord>(repository.registry.totalWords);
  for (const rec of repository.sortedByCountDesc) {
    for (const id of rec.occurrenceIds) {
      arr[id] = rec;
    }
  }
  repoRecordByOccCache.set(repository, arr);
  return arr;
}

interface WordBucket {
  record: WordFrequencyRecord;
  occurrences: WordOccurrence[];
  rawFormCounts: Map<string, number>;
  spansByOccId: Map<number, ComprehensiveSearchSpan>;
}

function buildWordEntriesFromBuckets(
  buckets: Map<string, WordBucket>
): ComprehensiveSearchWordEntry[] {
  const entries: ComprehensiveSearchWordEntry[] = [];
  for (const bucket of buckets.values()) {
    bucket.occurrences.sort((a, b) => a.id - b.id);

    const matchedRawForms: RawFormCount[] = Array.from(bucket.rawFormCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([rawText, count]) => ({ rawText, count }));

    const matchedSpans = Array.from(bucket.spansByOccId.values()).sort(
      (a, b) =>
        a.surah - b.surah ||
        a.ayah - b.ayah ||
        a.rawMatchStart - b.rawMatchStart
    );

    const matchedCount = bucket.occurrences.length;

    entries.push({
      key: bucket.record.key,
      primaryOriginalForm:
        matchedRawForms[0]?.rawText ??
        bucket.record.rawForms[0]?.rawText ??
        bucket.record.key,
      matchedCount,
      repositoryTotalCount: bucket.record.count,
      rawFormsCount: bucket.record.rawForms.length,
      matchedRawFormsCount: matchedRawForms.length,
      record: bucket.record,
      matchedOccurrences: bucket.occurrences,
      matchedRawForms,
      matchedSpans,
    });
  }

  entries.sort(
    (a, b) =>
      b.matchedCount - a.matchedCount ||
      b.repositoryTotalCount - a.repositoryTotalCount ||
      a.key.localeCompare(b.key)
  );
  return entries;
}

function buildSpanForSingleMatch(
  match: MatchProvenance,
  occ: WordOccurrence,
  recordKey: string,
  termIndex: number,
  queryTerm: string
): ComprehensiveSearchSpan {
  return {
    spanId: `word:${termIndex}:${occ.id}`,
    termIndex,
    queryTerm,
    kind: 'single_word',
    surah: match.surahNumber,
    ayah: match.ayahNumber,
    rawMatchStart: match.rawMatchStart,
    rawMatchEnd: match.rawMatchEnd,
    rawAyahText: match.rawAyahText,
    rawText: occ.rawText,
    wordIndices: [occ.wordIndex],
    occurrenceId: occ.id,
    wordKey: recordKey,
  };
}

export function executeComprehensiveQuranSearch(
  input: ComprehensiveSearchInput
): ComprehensiveSearchResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const {
    query,
    riwayah,
    repository,
    searchMode,
    orthographicRules = DEFAULT_ORTHOGRAPHIC_RULES,
    mushafRasmRules = DEFAULT_MUSHAF_RASM_RULES,
  } = input;

  if (repository.riwayah !== riwayah) {
    throw new Error(
      `تضارب الرواية بين البحث (${riwayah}) ومستودع الترددات (${repository.riwayah}).`
    );
  }

  const parsedQuery = parseSearchQuery(query, { mode: searchMode });
  if (parsedQuery.kind === 'empty' || parsedQuery.kind === 'invalid') {
    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      query,
      parsedQuery,
      riwayah,
      searchMode,
      level: repository.level,
      policyId: repository.policyId,
      entries: [],
      phraseEntries: [],
      queryItems: [],
      allSpans: [],
      matchedWordsCount: 0,
      matchedPhrasesCount: 0,
      matchedElementsCount: 0,
      totalMatchedOccurrencesCount: 0,
      totalRepositoryRecordsCount: 0,
      uniqueAyahsCount: 0,
      rawEngineMatchesCount: 0,
      executionTimeMs: Number((end - start).toFixed(2)),
      searchResultSet: null,
    };
  }

  const engine = getSharedSearchEngine();
  const searchResultSet = engine.search(query, {
    mode: searchMode,
    reading: riwayah,
    orthographicRules,
    mushafRasmRules,
  });

  const occLookup = getOccurrenceLookupMap(repository.registry);
  const occToRecord = getOccurrenceToRecordArray(repository);

  const globalSeenOccIds = new Set<number>();
  const globalWordBuckets = new Map<string, WordBucket>();
  const uniqueAyahKeys = new Set<string>();
  const phraseEntries: ComprehensiveSearchPhraseEntry[] = [];
  const queryItems: ComprehensiveQueryItemResult[] = [];
  const allSpans: ComprehensiveSearchSpan[] = [];

  searchResultSet.termResults.forEach((termResult, idx) => {
    const termIndex = termResult.termIndex ?? idx;
    const term = termResult.term;
    const itemAyahKeys = new Set<string>();

    if (termResult.kind === 'phrase') {
      const seenPhraseSpans = new Set<string>();
      const phraseOccurrences: ComprehensivePhraseOccurrence[] = [];
      const phraseSpans: ComprehensiveSearchSpan[] = [];
      const rawFormCounts = new Map<string, number>();

      for (const match of termResult.matches) {
        const spanSig = `${match.surahNumber}:${match.ayahNumber}:${match.rawMatchStart}:${match.rawMatchEnd}`;
        if (seenPhraseSpans.has(spanSig)) continue;
        seenPhraseSpans.add(spanSig);

        const cleanRaw =
          stripWaqfAndControlMarks(match.matchedSlice) || match.matchedSlice.trim();
        const occId = `phrase:${termIndex}:${spanSig}`;
        const ayahKey = `${match.surahNumber}:${match.ayahNumber}`;
        uniqueAyahKeys.add(ayahKey);
        itemAyahKeys.add(ayahKey);

        rawFormCounts.set(cleanRaw, (rawFormCounts.get(cleanRaw) || 0) + 1);

        const phraseOcc: ComprehensivePhraseOccurrence = {
          id: occId,
          termIndex,
          queryTerm: term,
          surah: match.surahNumber,
          ayah: match.ayahNumber,
          rawAyahText: match.rawAyahText,
          rawMatchStart: match.rawMatchStart,
          rawMatchEnd: match.rawMatchEnd,
          rawText: cleanRaw,
          wordIndices: match.matchedWordIndices,
        };
        phraseOccurrences.push(phraseOcc);

        const span: ComprehensiveSearchSpan = {
          spanId: occId,
          termIndex,
          queryTerm: term,
          kind: 'phrase',
          surah: match.surahNumber,
          ayah: match.ayahNumber,
          rawMatchStart: match.rawMatchStart,
          rawMatchEnd: match.rawMatchEnd,
          rawAyahText: match.rawAyahText,
          rawText: cleanRaw,
          wordIndices: match.matchedWordIndices,
        };
        phraseSpans.push(span);
        allSpans.push(span);
      }

      const matchedRawForms: RawFormCount[] = Array.from(rawFormCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([rawText, count]) => ({ rawText, count }));

      const phraseEntry: ComprehensiveSearchPhraseEntry = {
        id: `phrase:${termIndex}:${term}`,
        key: term,
        termIndex,
        queryTerm: term,
        primaryOriginalForm: matchedRawForms[0]?.rawText ?? term,
        matchedCount: phraseOccurrences.length,
        uniqueAyahsCount: itemAyahKeys.size,
        rawFormsCount: matchedRawForms.length,
        matchedOccurrences: phraseOccurrences,
        matchedRawForms,
        matchedSpans: phraseSpans,
      };

      if (phraseEntry.matchedCount > 0) {
        phraseEntries.push(phraseEntry);
      }

      queryItems.push({
        termIndex,
        term,
        kind: 'phrase',
        matchesCount: phraseEntry.matchedCount,
        uniqueAyahsCount: itemAyahKeys.size,
        wordEntries: [],
        phraseEntry: phraseEntry.matchedCount > 0 ? phraseEntry : null,
        spans: phraseSpans,
      });
      return;
    }

    // Single word term
    const itemSeenOccIds = new Set<number>();
    const itemBuckets = new Map<string, WordBucket>();
    const itemSpans: ComprehensiveSearchSpan[] = [];

    for (const match of termResult.matches) {
      for (const wordIndex of match.matchedWordIndices) {
        const occId = occLookup.get(`${match.surahNumber}:${match.ayahNumber}:${wordIndex}`);
        if (occId === undefined) continue;

        const occ = repository.registry.getOccurrence(occId);
        const record = occToRecord[occId];
        if (!occ || !record) continue;

        const ayahKey = `${occ.surah}:${occ.ayah}`;
        uniqueAyahKeys.add(ayahKey);
        itemAyahKeys.add(ayahKey);

        if (!itemSeenOccIds.has(occId)) {
          itemSeenOccIds.add(occId);
          const itemSpan = buildSpanForSingleMatch(match, occ, record.key, termIndex, term);
          itemSpans.push(itemSpan);

          let iBucket = itemBuckets.get(record.key);
          if (!iBucket) {
            iBucket = {
              record,
              occurrences: [],
              rawFormCounts: new Map<string, number>(),
              spansByOccId: new Map<number, ComprehensiveSearchSpan>(),
            };
            itemBuckets.set(record.key, iBucket);
          }
          iBucket.occurrences.push(occ);
          iBucket.rawFormCounts.set(occ.rawText, (iBucket.rawFormCounts.get(occ.rawText) || 0) + 1);
          iBucket.spansByOccId.set(occId, itemSpan);
        }

        if (!globalSeenOccIds.has(occId)) {
          globalSeenOccIds.add(occId);
          const globalSpan = buildSpanForSingleMatch(match, occ, record.key, termIndex, term);
          allSpans.push(globalSpan);

          let gBucket = globalWordBuckets.get(record.key);
          if (!gBucket) {
            gBucket = {
              record,
              occurrences: [],
              rawFormCounts: new Map<string, number>(),
              spansByOccId: new Map<number, ComprehensiveSearchSpan>(),
            };
            globalWordBuckets.set(record.key, gBucket);
          }
          gBucket.occurrences.push(occ);
          gBucket.rawFormCounts.set(occ.rawText, (gBucket.rawFormCounts.get(occ.rawText) || 0) + 1);
          gBucket.spansByOccId.set(occId, globalSpan);
        }
      }
    }

    const itemWordEntries = buildWordEntriesFromBuckets(itemBuckets);
    queryItems.push({
      termIndex,
      term,
      kind: 'single_word',
      matchesCount: itemSeenOccIds.size,
      uniqueAyahsCount: itemAyahKeys.size,
      wordEntries: itemWordEntries,
      phraseEntry: null,
      spans: itemSpans,
    });
  });

  const entries = buildWordEntriesFromBuckets(globalWordBuckets);

  let totalRepositoryRecordsCount = 0;
  let wordMatchesSum = 0;
  for (const entry of entries) {
    wordMatchesSum += entry.matchedCount;
    totalRepositoryRecordsCount += entry.repositoryTotalCount;
  }

  const totalMatchedOccurrencesCount =
    phraseEntries.length === 0
      ? wordMatchesSum
      : countUniquePhysicalSpans(
          allSpans.map(s => ({
            surahNumber: s.surah,
            ayahNumber: s.ayah,
            rawMatchStart: s.rawMatchStart,
            rawMatchEnd: s.rawMatchEnd,
            rawAyahText: s.rawAyahText,
          })),
          { alignToTokenBounds: true }
        );

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    query,
    parsedQuery,
    riwayah,
    searchMode,
    level: repository.level,
    policyId: repository.policyId,
    entries,
    phraseEntries,
    queryItems,
    allSpans,
    matchedWordsCount: entries.length,
    matchedPhrasesCount: phraseEntries.length,
    matchedElementsCount: entries.length + phraseEntries.length,
    totalMatchedOccurrencesCount,
    totalRepositoryRecordsCount,
    uniqueAyahsCount: uniqueAyahKeys.size,
    rawEngineMatchesCount: searchResultSet.totalMatches,
    executionTimeMs: Number((end - start).toFixed(2)),
    searchResultSet,
  };
}
