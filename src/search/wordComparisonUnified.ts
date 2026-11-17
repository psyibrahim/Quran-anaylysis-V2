/**
 * Unified Word Comparison Analytics Builder
 * Runs exclusively through UnifiedQuranSearchEngine (Two-Mode: 'orthographic' | 'mushaf_rasm').
 * Preserves co-occurrence distances, dispersion, variant breakdown, and per-instance exclusions.
 */

import {
  ExcludedWordInstance,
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
import { MushafRasmRulesConfig, OrthographicRulesConfig, QuranReading, SearchMode } from './types';
import { getSharedSearchEngine } from './searchEngine';
import { normalizeOrthographicText } from './orthographicNormalizer';
import { DEFAULT_ORTHOGRAPHIC_RULES } from './presetsStorage';
import { mapWhitespaceTokens } from './tokenizer';
import { parseSearchQuery } from './queryParser';
import { getCleanSurahName } from '../utils/arabic';

function formatSurahTitle(rawName: string): string {
  return getCleanSurahName(rawName) || rawName;
}

function cleanSurfaceDisplay(token: string): string {
  return token
    .replace(/[\u06D6-\u06DC\u06DE\u06DF\u06E0\u06E9\uFEFF\u200E\u200F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyAffixes(
  tokenRaw: string,
  queryWord: string
): {
  prefix: keyof WordAffixStats['prefixes'];
  suffix: keyof WordAffixStats['suffixes'];
} {
  const normToken = normalizeOrthographicText(tokenRaw, {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    unifyAlifMaqsuraAndYaa: true,
    unifyTaaMarbutaAndHaa: true,
  }).text;
  const normQuery = normalizeOrthographicText(queryWord, {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    unifyAlifMaqsuraAndYaa: true,
    unifyTaaMarbutaAndHaa: true,
  }).text;

  let baseQuery = normQuery;
  if (!/^[إأآ]/.test(queryWord.trim()) && normQuery.startsWith('ال') && normQuery.length >= 4) {
    baseQuery = normQuery.slice(2);
  }

  let prefix: keyof WordAffixStats['prefixes'] = 'bare';
  if (
    /^(وال|فال|بال|كال|لل|ولل|فلل|وبال|فبال|وكال|فكال)/.test(normToken)
  ) {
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
  const sanitizedWords: string[] = [];
  const invalidQueries: Array<{ query: string; error: string }> = [];
  for (const rawQ of queries) {
    const parsed = parseSearchQuery(rawQ);
    if (parsed.kind === 'empty') continue;
    if (parsed.kind === 'invalid') {
      invalidQueries.push({
        query: rawQ,
        error: parsed.error || 'استعلام غير صالح',
      });
      continue;
    }
    for (const t of parsed.terms) {
      sanitizedWords.push(t);
    }
  }

  if (sanitizedWords.length === 0 || !corpus || corpus.length === 0) {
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
    };
  }

  const engine = getSharedSearchEngine();
  const targetSurahs =
    scope === 'all'
      ? corpus
      : corpus.filter(s => (scope === 'meccan' ? s.isMeccan : !s.isMeccan));
  const surahFilter = targetSurahs.map(s => s.number);

  // Build lookup for surah & ayah metadata from the active UI corpus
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

  const isVariantExcludedForSlot = (slotIdx: number, vClean: string): boolean =>
    excludedVariantSet.has(`slot:${slotIdx}::${vClean}`) || excludedVariantSet.has(vClean);

  const isInstanceExcludedForSlot = (slotIdx: number, instanceKey: string): boolean =>
    excludedInstanceSet.has(`slot:${slotIdx}::${instanceKey}`) || excludedInstanceSet.has(instanceKey);

  const variantKeyForToken = (tok: string): string => {
    if (searchMode === 'mushaf_rasm') {
      return cleanSurfaceDisplay(tok) || tok;
    }
    return (
      normalizeOrthographicText(tok, orthographicRules).text ||
      cleanSurfaceDisplay(tok) ||
      tok
    );
  };

  type QueryAccumulator = {
    totalOccurrences: number;
    ayahNumbers: Set<string>;
    surahNumbers: Set<number>;
    meccanCount: number;
    medinanCount: number;
    firstOccurrence: { surah: number; surahName: string; ayah: number } | null;
    lastOccurrence: { surah: number; surahName: string; ayah: number } | null;
    prefixes: Record<string, number>;
    suffixes: Record<string, number>;
    variantMap: Record<string, { count: number; vocalizedSample: string }>;
  };

  const accumulators: QueryAccumulator[] = sanitizedWords.map(() => ({
    totalOccurrences: 0,
    ayahNumbers: new Set(),
    surahNumbers: new Set(),
    meccanCount: 0,
    medinanCount: 0,
    firstOccurrence: null,
    lastOccurrence: null,
    prefixes: {
      bare: 0, al: 0, wa: 0, fa: 0, bi: 0, li: 0, ka: 0, sa: 0, compound: 0, other: 0,
    },
    suffixes: {
      bare: 0, pronounHa: 0, pronounKa: 0, pronounYa: 0, pluralNun: 0, tanween: 0, other: 0,
    },
    variantMap: {},
  }));

  const surahWordCounts: Record<number, { counts: Record<string, number>; slotCounts: number[]; total: number }> = {};

  // Per-ayah aggregation: ayahKey -> matched & excluded tokens by slotIndex
  const ayahBuckets = new Map<
    string,
    {
      surahNumber: number;
      verseNumber: number;
      matchedSlots: WordOccurItem[][];
      excludedSlots: WordOccurItem[][];
    }
  >();

  // Whitespace-token cache per ayah and search-result cache per unique query word
  const wsTokensCache = new Map<string, ReturnType<typeof mapWhitespaceTokens>>();
  const searchResultCache = new Map<string, ReturnType<typeof engine.search>>();

  for (let slotIdx = 0; slotIdx < sanitizedWords.length; slotIdx++) {
    const qWord = sanitizedWords[slotIdx];
    let res = searchResultCache.get(qWord);
    if (!res) {
      res = engine.search(qWord, {
        mode: searchMode,
        reading,
        surahFilter,
        orthographicRules,
        mushafRasmRules,
      });
      searchResultCache.set(qWord, res);
    }

    const acc = accumulators[slotIdx];
    const seenTokIdxPerAyah = new Map<string, Set<number>>();
    const isPhraseQuery = qWord.includes(' ');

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

      let seenSet = seenTokIdxPerAyah.get(ayahKey);
      if (!seenSet) {
        seenSet = new Set<number>();
        seenTokIdxPerAyah.set(ayahKey, seenSet);
      }

      // Find all non-mark whitespace tokens overlapping this provenance [rawMatchStart, rawMatchEnd)
      const overlappingTokens = wsTokens.filter(
        t =>
          t.startOffset < m.rawMatchEnd &&
          t.endOffset > m.rawMatchStart &&
          cleanSurfaceDisplay(t.text).length > 0
      );
      if (overlappingTokens.length === 0) continue;

      if (isPhraseQuery) {
        const firstTok = overlappingTokens[0];
        if (seenSet.has(firstTok.index)) continue;
        seenSet.add(firstTok.index);

        const vClean = variantKeyForToken(m.matchedSlice);
        const phraseRaw = cleanSurfaceDisplay(m.matchedSlice) || m.matchedSlice;
        const occurrenceId = `${m.surahNumber}:${m.ayahNumber}:${firstTok.index}`;

        if (!acc.variantMap[vClean]) {
          acc.variantMap[vClean] = {
            count: 0,
            vocalizedSample: phraseRaw,
          };
        }

        const isVariantExcluded = isVariantExcludedForSlot(slotIdx, vClean);
        const isInstanceExcluded = overlappingTokens.some(t =>
          isInstanceExcludedForSlot(slotIdx, `${m.surahNumber}:${m.ayahNumber}:${t.index}`)
        );

        let bucket = ayahBuckets.get(ayahKey);
        if (!bucket) {
          bucket = {
            surahNumber: m.surahNumber,
            verseNumber: m.ayahNumber,
            matchedSlots: Array.from({ length: sanitizedWords.length }, () => []),
            excludedSlots: Array.from({ length: sanitizedWords.length }, () => []),
          };
          ayahBuckets.set(ayahKey, bucket);
        }

        if (isVariantExcluded || isInstanceExcluded) {
          for (const tok of overlappingTokens) {
            const cStart = Math.max(tok.startOffset, m.rawMatchStart);
            const cEnd = Math.min(tok.endOffset, m.rawMatchEnd);
            bucket.excludedSlots[slotIdx].push({
              wordIndex: tok.index,
              tokenRaw: phraseRaw,
              tokenClean: vClean,
              occurrenceId,
              slotIndex: slotIdx,
              isExcluded: true,
              exclusionType: isInstanceExcluded ? 'instance' : 'variant',
              rawMatchStart: cStart,
              rawMatchEnd: cEnd,
              matchSpans: cEnd > cStart ? [{ rawStart: cStart, rawEnd: cEnd }] : [],
            });
          }
          if (isVariantExcluded) {
            acc.variantMap[vClean].count++;
          }
          continue;
        }

        acc.variantMap[vClean].count++;

        for (const tok of overlappingTokens) {
          const cStart = Math.max(tok.startOffset, m.rawMatchStart);
          const cEnd = Math.min(tok.endOffset, m.rawMatchEnd);
          bucket.matchedSlots[slotIdx].push({
            wordIndex: tok.index,
            tokenRaw: phraseRaw,
            tokenClean: vClean,
            occurrenceId,
            slotIndex: slotIdx,
            rawMatchStart: cStart,
            rawMatchEnd: cEnd,
            matchSpans: cEnd > cStart ? [{ rawStart: cStart, rawEnd: cEnd }] : [],
          });
        }

        acc.totalOccurrences++;
        acc.ayahNumbers.add(ayahKey);
        acc.surahNumbers.add(m.surahNumber);

        const { prefix, suffix } = classifyAffixes(firstTok.text, qWord.split(' ')[0] || qWord);
        acc.prefixes[prefix] = (acc.prefixes[prefix] || 0) + 1;
        acc.suffixes[suffix] = (acc.suffixes[suffix] || 0) + 1;

        if (surahMeta.isMeccan) {
          acc.meccanCount++;
        } else {
          acc.medinanCount++;
        }

        const occLoc = {
          surah: m.surahNumber,
          surahName: formatSurahTitle(surahMeta.name),
          ayah: m.ayahNumber,
        };
        if (!acc.firstOccurrence) acc.firstOccurrence = occLoc;
        acc.lastOccurrence = occLoc;

        if (!surahWordCounts[m.surahNumber]) {
          surahWordCounts[m.surahNumber] = {
            counts: {},
            slotCounts: new Array(sanitizedWords.length).fill(0),
            total: 0,
          };
          for (const sw of sanitizedWords) {
            surahWordCounts[m.surahNumber].counts[sw] = 0;
          }
        }
        surahWordCounts[m.surahNumber].slotCounts[slotIdx]++;
        surahWordCounts[m.surahNumber].counts[qWord] =
          surahWordCounts[m.surahNumber].slotCounts[slotIdx];
        surahWordCounts[m.surahNumber].total++;
        continue;
      }

      for (const tok of overlappingTokens) {
        const cStart = Math.max(tok.startOffset, m.rawMatchStart);
        const cEnd = Math.min(tok.endOffset, m.rawMatchEnd);

        if (seenSet.has(tok.index)) {
          const existingBucket = ayahBuckets.get(ayahKey);
          if (existingBucket && cEnd > cStart) {
            const targetList = existingBucket.matchedSlots[slotIdx].some(it => it.wordIndex === tok.index)
              ? existingBucket.matchedSlots[slotIdx]
              : existingBucket.excludedSlots[slotIdx];
            const existingItem = targetList.find(it => it.wordIndex === tok.index);
            if (existingItem) {
              existingItem.matchSpans = existingItem.matchSpans || [];
              existingItem.matchSpans.push({ rawStart: cStart, rawEnd: cEnd });
            }
          }
          continue;
        }
        seenSet.add(tok.index);

        const vClean = variantKeyForToken(tok.text);
        const instanceKey = `${m.surahNumber}:${m.ayahNumber}:${tok.index}`;

        if (!acc.variantMap[vClean]) {
          acc.variantMap[vClean] = {
            count: 0,
            vocalizedSample: cleanSurfaceDisplay(tok.text) || tok.text,
          };
        }

        const isVariantExcluded = isVariantExcludedForSlot(slotIdx, vClean);
        const isInstanceExcluded = isInstanceExcludedForSlot(slotIdx, instanceKey);

        let bucket = ayahBuckets.get(ayahKey);
        if (!bucket) {
          bucket = {
            surahNumber: m.surahNumber,
            verseNumber: m.ayahNumber,
            matchedSlots: Array.from({ length: sanitizedWords.length }, () => []),
            excludedSlots: Array.from({ length: sanitizedWords.length }, () => []),
          };
          ayahBuckets.set(ayahKey, bucket);
        }

        const tokenSpans = cEnd > cStart ? [{ rawStart: cStart, rawEnd: cEnd }] : [];

        if (isVariantExcluded || isInstanceExcluded) {
          bucket.excludedSlots[slotIdx].push({
            wordIndex: tok.index,
            tokenRaw: tok.text,
            tokenClean: vClean,
            occurrenceId: instanceKey,
            slotIndex: slotIdx,
            isExcluded: true,
            exclusionType: isInstanceExcluded ? 'instance' : 'variant',
            rawMatchStart: cStart,
            rawMatchEnd: cEnd,
            matchSpans: tokenSpans,
          });
          if (isVariantExcluded) {
            acc.variantMap[vClean].count++;
          }
          continue;
        }

        acc.variantMap[vClean].count++;

        bucket.matchedSlots[slotIdx].push({
          wordIndex: tok.index,
          tokenRaw: tok.text,
          tokenClean: vClean,
          occurrenceId: instanceKey,
          slotIndex: slotIdx,
          rawMatchStart: cStart,
          rawMatchEnd: cEnd,
          matchSpans: tokenSpans,
        });

        acc.totalOccurrences++;
        acc.ayahNumbers.add(ayahKey);
        acc.surahNumbers.add(m.surahNumber);

        const { prefix, suffix } = classifyAffixes(tok.text, qWord);
        acc.prefixes[prefix] = (acc.prefixes[prefix] || 0) + 1;
        acc.suffixes[suffix] = (acc.suffixes[suffix] || 0) + 1;

        if (surahMeta.isMeccan) {
          acc.meccanCount++;
        } else {
          acc.medinanCount++;
        }

        const occLoc = {
          surah: m.surahNumber,
          surahName: formatSurahTitle(surahMeta.name),
          ayah: m.ayahNumber,
        };
        if (!acc.firstOccurrence) acc.firstOccurrence = occLoc;
        acc.lastOccurrence = occLoc;

        if (!surahWordCounts[m.surahNumber]) {
          surahWordCounts[m.surahNumber] = {
            counts: {},
            slotCounts: new Array(sanitizedWords.length).fill(0),
            total: 0,
          };
          for (const sw of sanitizedWords) {
            surahWordCounts[m.surahNumber].counts[sw] = 0;
          }
        }
        surahWordCounts[m.surahNumber].slotCounts[slotIdx]++;
        surahWordCounts[m.surahNumber].counts[qWord] =
          surahWordCounts[m.surahNumber].slotCounts[slotIdx];
        surahWordCounts[m.surahNumber].total++;
      }
    }
  }

  // Assemble matchingAyahs sorted canonically by (surahNumber, verseNumber)
  const matchingAyahs: WordAyahMatch[] = [];
  const sortedBuckets = Array.from(ayahBuckets.values()).sort(
    (a, b) => a.surahNumber - b.surahNumber || a.verseNumber - b.verseNumber
  );

  for (const b of sortedBuckets) {
    if (!b.matchedSlots.some(items => items.length > 0)) continue;
    const surahMeta = surahMetaMap.get(b.surahNumber)!;
    const ayahMeta = ayahMetaMap.get(`${b.surahNumber}:${b.verseNumber}`)!;

    const matchedWords: Record<string, WordOccurItem[]> = {};
    b.matchedSlots.forEach((items, slotIdx) => {
      if (items.length > 0) {
        const w = sanitizedWords[slotIdx];
        if (!matchedWords[w]) matchedWords[w] = items;
      }
    });

    const hasExcluded = b.excludedSlots.some(items => items.length > 0);
    const excludedWords: Record<string, WordOccurItem[]> = {};
    if (hasExcluded) {
      b.excludedSlots.forEach((items, slotIdx) => {
        if (items.length > 0) {
          const w = sanitizedWords[slotIdx];
          if (!excludedWords[w]) excludedWords[w] = items;
        }
      });
    }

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
      matchedSlots: b.matchedSlots,
      excludedSlots: hasExcluded ? b.excludedSlots : undefined,
    });
  }

  // Single-word stats (slot-independent)
  const singleStats: WordSingleStats[] = sanitizedWords.map((w, slotIdx) => {
    const acc = accumulators[slotIdx];
    const variants: WordFormVariant[] = Object.entries(acc.variantMap)
      .map(([surfaceClean, data]) => {
        const isExc = isVariantExcludedForSlot(slotIdx, surfaceClean);
        return {
          surfaceClean,
          surfaceVocalizedSample: data.vocalizedSample,
          count: data.count,
          percentage:
            acc.totalOccurrences > 0 && !isExc
              ? Number(((data.count / acc.totalOccurrences) * 100).toFixed(1))
              : 0,
          isExcluded: isExc,
        };
      })
      .sort((a, b) => {
        if (Boolean(a.isExcluded) !== Boolean(b.isExcluded)) {
          return a.isExcluded ? 1 : -1;
        }
        return b.count - a.count;
      });

    return {
      query: w,
      slotIndex: slotIdx,
      totalOccurrences: acc.totalOccurrences,
      ayahCount: acc.ayahNumbers.size,
      surahCount: acc.surahNumbers.size,
      meccanCount: acc.meccanCount,
      medinanCount: acc.medinanCount,
      firstOccurrence: acc.firstOccurrence,
      lastOccurrence: acc.lastOccurrence,
      variants,
    };
  });

  // Affix stats (slot-independent)
  const affixStats: WordAffixStats[] = sanitizedWords.map((w, slotIdx) => ({
    query: w,
    slotIndex: slotIdx,
    totalTokens: accumulators[slotIdx].totalOccurrences,
    prefixes: accumulators[slotIdx].prefixes as WordAffixStats['prefixes'],
    suffixes: accumulators[slotIdx].suffixes as WordAffixStats['suffixes'],
  }));

  // Co-occurrences & distances (slot-independent)
  const cooccurrences: WordPairCooccurrence[] = [];
  for (let i = 0; i < sanitizedWords.length; i++) {
    for (let j = i + 1; j < sanitizedWords.length; j++) {
      const wA = sanitizedWords[i];
      const wB = sanitizedWords[j];
      const sharedAyahs = matchingAyahs.filter(ay =>
        ay.matchedSlots
          ? ay.matchedSlots[i]?.length > 0 && ay.matchedSlots[j]?.length > 0
          : Boolean(ay.matchedWords[wA] && ay.matchedWords[wB])
      );

      const surahsA = accumulators[i].surahNumbers;
      const surahsB = accumulators[j].surahNumbers;
      let sharedSurahCount = 0;
      surahsA.forEach(sNum => {
        if (surahsB.has(sNum)) sharedSurahCount++;
      });

      const unionAyahs =
        accumulators[i].ayahNumbers.size +
        accumulators[j].ayahNumbers.size -
        sharedAyahs.length;
      const jaccard = unionAyahs > 0 ? sharedAyahs.length / unionAyahs : 0;

      let minDistance: number | null = null;
      let sumDistance = 0;
      let distanceCount = 0;
      let adjacentCount = 0;

      for (const ay of sharedAyahs) {
        const occA = ay.matchedSlots?.[i] ?? ay.matchedWords[wA] ?? [];
        const occB = ay.matchedSlots?.[j] ?? ay.matchedWords[wB] ?? [];
        let ayahMinDist: number | null = null;

        for (const itemA of occA) {
          for (const itemB of occB) {
            const dist = Math.max(0, Math.abs(itemA.wordIndex - itemB.wordIndex) - 1);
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
        wordA: wA,
        wordB: wB,
        slotA: i,
        slotB: j,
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

  // Dispersion across target surahs
  const dispersionSurahs: WordDispersionSurahItem[] = targetSurahs.map(surah => {
    const data = surahWordCounts[surah.number];
    const wordCounts: Record<string, number> = {};
    const slotCounts: number[] = [];
    let totalMatched = 0;
    let allPresent = sanitizedWords.length > 0;

    sanitizedWords.forEach((w, slotIdx) => {
      const c = data ? data.slotCounts[slotIdx] || 0 : 0;
      slotCounts.push(c);
      wordCounts[w] = c;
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

  // Surah breakdown rows
  const surahRows: SurahWordBreakdownRow[] = [];
  for (const surah of targetSurahs) {
    const data = surahWordCounts[surah.number];
    if (data && data.total > 0) {
      const counts: Record<string, number> = {};
      const slotCounts: number[] = [];
      let hasAll = true;
      sanitizedWords.forEach((w, slotIdx) => {
        const c = data.slotCounts[slotIdx] || 0;
        slotCounts.push(c);
        counts[w] = c;
        if (c === 0) hasAll = false;
      });

      surahRows.push({
        surahNumber: surah.number,
        surahName: formatSurahTitle(surah.name),
        isMeccan: surah.isMeccan,
        totalAyahs: surah.totalAyahs,
        totalWords: surah.ayahs.reduce(
          (sum, a) => sum + (a.textUthmani.split(/\s+/).length || 0),
          0
        ),
        counts,
        slotCounts,
        totalMatchedWords: data.total,
        hasAllWords: sanitizedWords.length > 1 ? hasAll : true,
      });
    }
  }
  surahRows.sort((a, b) => a.surahNumber - b.surahNumber);

  return {
    words: sanitizedWords,
    matchMode: searchMode,
    scope,
    singleStats,
    cooccurrences,
    affixStats,
    dispersionSurahs,
    surahRows,
    matchingAyahs,
    ...(invalidQueries.length > 0 ? { invalidQueries } : {}),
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
  lines.push(`"الألفاظ المقارنة","${report.words.join(' ، ')}"`);
  lines.push(`"نمط المطابقة","${modeLabel}"`);
  lines.push(`"نطاق السور",${report.scope}`);
  lines.push('');

  lines.push(`"=== 1. المؤشرات الإحصائية العامة للألفاظ ==="`);
  lines.push(`"اللفظ","إجمالي التكرار","عدد الآيات","عدد السور","الورود المكي","الورود المدني","أول موضع","آخر موضع"`);
  report.singleStats.forEach(s => {
    const first = s.firstOccurrence ? `${s.firstOccurrence.surahName} (${s.firstOccurrence.ayah})` : '-';
    const last = s.lastOccurrence ? `${s.lastOccurrence.surahName} (${s.lastOccurrence.ayah})` : '-';
    lines.push(`"${s.query}",${s.totalOccurrences},${s.ayahCount},${s.surahCount},${s.meccanCount},${s.medinanCount},"${first}","${last}"`);
  });
  lines.push('');

  if (report.cooccurrences.length > 0) {
    lines.push(`"=== 2. مصفوفة التزامن النصي ومسافات التقارب ==="`);
    lines.push(`"الزوج","الآيات المشتركة","السور المشتركة","معامل جاكارد","أدنى مسافة بالكلمات","متوسط المسافة بالكلمات","مرات التجاور المباشر"`);
    report.cooccurrences.forEach(co => {
      lines.push(`"${co.wordA} ⇄ ${co.wordB}",${co.sharedAyahCount},${co.sharedSurahCount},${co.jaccardSimilarity},${co.minDistance ?? '-'},${co.avgDistance ?? '-'},${co.adjacentCount}`);
    });
    lines.push('');
  }

  if (report.affixStats.length > 0) {
    lines.push(`"=== 3. تشريح السوابق واللواحق الصرفية ==="`);
    lines.push(`"اللفظ","المجردة تماماً","مع (الـ)","مع واو العطف","مع الفاء","مع الباء","مع اللام","مع الكاف","مع السين","مركبة","ضمائر الغيبة (ها/هم)","ضمائر الخطاب (ك)","ضمائر المتكلم (ي/نا)","جمع النون/الين","تنوين"`);
    report.affixStats.forEach(af => {
      const p = af.prefixes;
      const s = af.suffixes;
      lines.push(`"${af.query}",${p.bare},${p.al},${p.wa},${p.fa},${p.bi},${p.li},${p.ka},${p.sa},${p.compound},${s.pronounHa},${s.pronounKa},${s.pronounYa},${s.pluralNun},${s.tanween}`);
    });
    lines.push('');
  }

  lines.push(`"=== 4. توزيع التكرار عبر السور ==="`);
  const wordCols = report.words.map(w => `"${w}"`).join(',');
  lines.push(`"رقم السورة","اسم السورة","النزول","عدد الآيات","إجمالي الألفاظ",${wordCols}`);
  report.surahRows.forEach(sr => {
    const countsStr = report.words.map((w, idx) => sr.slotCounts?.[idx] ?? sr.counts[w] ?? 0).join(',');
    lines.push(`${sr.surahNumber},"${sr.surahName}",${sr.isMeccan ? 'مكية' : 'مدنية'},${sr.totalAyahs},${sr.totalMatchedWords},${countsStr}`);
  });
  lines.push('');

  lines.push(`"=== 5. شواهد الآيات القرآنية ==="`);
  lines.push(`"السورة","رقم الآية","الجزء","الصفحة","الألفاظ الحاضرة","نص الآية الكريمة"`);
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

