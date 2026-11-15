/**
 * طبقة تكامل غرفة «البحث القرآني الشامل» داخل مختبر الترددات القرآنية
 * - تعيد استخدام محرك البحث المركزي ودواله دون نسخ قواعد التطبيع أو تعديل المحرك
 * - تربط كل موضع مطابق بسجله في مستودع الترددات النشط دون دمج الكلمات المختلفة
 * - تمنع احتساب أي موضع أكثر من مرة عند تكرار ظهوره عبر أكثر من مسار مطابقة
 */

import {
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  ParsedSearchQuery,
  parseSearchQuery,
  SearchMode,
  SearchResultSet,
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
}

export interface ComprehensiveSearchResult {
  readonly query: string;
  readonly parsedQuery: ParsedSearchQuery;
  readonly riwayah: Riwayah;
  readonly searchMode: SearchMode;
  readonly level: WordFrequencyRepository['level'];
  readonly policyId: string;
  readonly entries: readonly ComprehensiveSearchWordEntry[];
  readonly matchedWordsCount: number;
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

  const parsedQuery = parseSearchQuery(query);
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
      matchedWordsCount: 0,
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

  const seenOccurrenceIds = new Set<number>();
  const uniqueAyahKeys = new Set<string>();

  interface Bucket {
    record: WordFrequencyRecord;
    occurrences: WordOccurrence[];
    rawFormCounts: Map<string, number>;
  }

  const buckets = new Map<string, Bucket>();

  for (const match of searchResultSet.matches) {
    for (const wordIndex of match.matchedWordIndices) {
      const occId = occLookup.get(`${match.surahNumber}:${match.ayahNumber}:${wordIndex}`);
      if (occId === undefined || seenOccurrenceIds.has(occId)) continue;

      seenOccurrenceIds.add(occId);
      const occ = repository.registry.getOccurrence(occId);
      const record = occToRecord[occId];
      if (!occ || !record) continue;

      uniqueAyahKeys.add(`${occ.surah}:${occ.ayah}`);

      let bucket = buckets.get(record.key);
      if (!bucket) {
        bucket = {
          record,
          occurrences: [],
          rawFormCounts: new Map<string, number>(),
        };
        buckets.set(record.key, bucket);
      }

      bucket.occurrences.push(occ);
      bucket.rawFormCounts.set(occ.rawText, (bucket.rawFormCounts.get(occ.rawText) || 0) + 1);
    }
  }

  const entries: ComprehensiveSearchWordEntry[] = [];
  let totalMatchedOccurrencesCount = 0;
  let totalRepositoryRecordsCount = 0;

  for (const bucket of buckets.values()) {
    bucket.occurrences.sort((a, b) => a.id - b.id);

    const matchedRawForms: RawFormCount[] = Array.from(bucket.rawFormCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([rawText, count]) => ({ rawText, count }));

    const matchedCount = bucket.occurrences.length;
    totalMatchedOccurrencesCount += matchedCount;
    totalRepositoryRecordsCount += bucket.record.count;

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
    });
  }

  entries.sort(
    (a, b) =>
      b.matchedCount - a.matchedCount ||
      b.repositoryTotalCount - a.repositoryTotalCount ||
      a.key.localeCompare(b.key)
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
    matchedWordsCount: entries.length,
    totalMatchedOccurrencesCount,
    totalRepositoryRecordsCount,
    uniqueAyahsCount: uniqueAyahKeys.size,
    rawEngineMatchesCount: searchResultSet.totalMatches,
    executionTimeMs: Number((end - start).toFixed(2)),
    searchResultSet,
  };
}
