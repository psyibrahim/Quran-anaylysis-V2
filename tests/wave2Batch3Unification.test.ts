import test from 'node:test';
import assert from 'node:assert/strict';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import madaniCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import kufiSurahsRaw from '../src/data/surahs.json';
import pureSurahsRaw from '../src/data/surahs_pure.json';
import madaniSurahsRaw from '../src/data/madani/surahs_madani.json';
import kufiStatsRaw from '../src/data/letterStats.json';
import kufiMacroRaw from '../src/data/macroStats.json';
import kufiSimRaw from '../src/data/similarityMatrix.json';

import type { QuranSurahCorpus, SurahData, LetterStatsData, GlobalMacroStats } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
  getTerminalCategories
} from '../src/utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../src/utils/statisticalStandardsIntegration';

import {
  analyzeSurahLexiconAdvanced,
  computeGlobalQuranLexicon,
  clearLexicalMetricsCache,
  buildSurahLexicalCacheKey,
  buildGlobalLexicalCacheKey,
  normalizeLexicalTokenWithStandard,
  setBoundedCacheEntry
} from '../src/utils/lexicalMetrics';
import {
  LexicalWorkerSession,
  clearClientLexicalCaches,
  getClientLexicalCacheStats
} from '../src/hooks/useLexicalWorker';
import type { LexicalWorkerRequest, LexicalWorkerResponse } from '../src/workers/lexicalWorker';

import { analyzeVerseLetterDistribution } from '../src/utils/verseLetterAnalysis';
import { analyzeSurahVerseHeatmap, cleanArabicWord } from '../src/utils/verseHeatmapAnalysis';
import {
  getCachedQuranicPositionIndex,
  clearQuranicPositionIndexCache,
  decomposeWordToken
} from '../src/utils/quranicPositionIndex';
import {
  ARABIC_ALPHABET_28,
  calculateVectorNorm,
  extractSurahLetterVector,
  verifyCorpusNumericalStability,
  cosineSimilarity
} from '../src/utils/mathMetrics';

const kufiCorpus = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const madaniCorpus = madaniCorpusRaw as unknown as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsRaw as unknown as SurahData[];
const pureSurahs = pureSurahsRaw as unknown as SurahData[];
const madaniSurahs = madaniSurahsRaw as unknown as SurahData[];
const kufiStats = kufiStatsRaw as unknown as LetterStatsData;
const kufiMacro = kufiMacroRaw as unknown as GlobalMacroStats;
const kufiSim = kufiSimRaw as unknown as number[][];

// ============================================================================
// PART A: lexicalMetrics + lexicalWorker + LexicalWorkerSession (Cache & Ordering)
// ============================================================================

test('Batch 3.A1: Lexical normalization & cache isolation across rule mutations with identical id/name', () => {
  clearLexicalMetricsCache();
  const baqarah = kufiCorpus[1];

  const baseRes = analyzeSurahLexiconAdvanced(baqarah, false, false, 'kufi', BASELINE_STANDARD_PROFILE);

  // Mutate wordRules while keeping id and name identical to BASELINE_STANDARD_PROFILE
  const mutatedTaaMarbuta: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      normalizeTaaMarbutaToHaaInLexical: true
    }
  };
  const mutatedNoStrip: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      stripDiacriticsInLexical: false
    }
  };
  const mutatedClitics: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'morphological_clitics'
    }
  };
  const mutatedWaw: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'waw_conjunction'
    }
  };

  const kBase = buildSurahLexicalCacheKey(baqarah, false, false, 'kufi', BASELINE_STANDARD_PROFILE);
  const kTaa = buildSurahLexicalCacheKey(baqarah, false, false, 'kufi', mutatedTaaMarbuta);
  const kNoStrip = buildSurahLexicalCacheKey(baqarah, false, false, 'kufi', mutatedNoStrip);
  const kClitics = buildSurahLexicalCacheKey(baqarah, false, false, 'kufi', mutatedClitics);
  const kWaw = buildSurahLexicalCacheKey(baqarah, false, false, 'kufi', mutatedWaw);

  assert.notEqual(kBase, kTaa);
  assert.notEqual(kBase, kNoStrip);
  assert.notEqual(kBase, kClitics);
  assert.notEqual(kBase, kWaw);
  assert.notEqual(kTaa, kNoStrip);

  const resTaa = analyzeSurahLexiconAdvanced(baqarah, false, false, 'kufi', mutatedTaaMarbuta);
  const resNoStrip = analyzeSurahLexiconAdvanced(baqarah, false, false, 'kufi', mutatedNoStrip);
  const resClitics = analyzeSurahLexiconAdvanced(baqarah, false, false, 'kufi', mutatedClitics);
  const resWaw = analyzeSurahLexiconAdvanced(baqarah, false, false, 'kufi', mutatedWaw);

  // Under morphological_clitics, detached functional clitics are excluded from lexical stem count (6116 stems, fewer merged types)
  // Under waw_conjunction, detached conjunction Waw counts as an independent lexical unit (> 6116)
  assert.equal(baseRes.totalTokens, 6116);
  assert.equal(resClitics.totalTokens, 6116);
  assert.ok(resClitics.uniqueTypes < baseRes.uniqueTypes, 'Stripping clitic prefixes merges stem types');
  assert.ok(resWaw.totalTokens > 6116, 'Detached conjunction Waw increases lexical token count');
  assert.notEqual(resTaa.uniqueTypes, baseRes.uniqueTypes);
  assert.ok(resNoStrip.uniqueTypes > baseRes.uniqueTypes, 'Preserving diacritics must increase unique vocabulary types');

  // Verify global corpus baseline L5 and L3 preservation
  const gL5 = computeGlobalQuranLexicon(kufiCorpus, false, true, 'kufi', BASELINE_STANDARD_PROFILE);
  const gL3 = computeGlobalQuranLexicon(kufiCorpus, false, false, 'kufi', BASELINE_STANDARD_PROFILE);
  assert.equal(gL5.totalTokens, 77430);
  assert.equal(gL5.uniqueTypes, 14845);
  assert.equal(gL3.uniqueTypes, 14878);

  // Verify global key isolation on wordRules change
  const gTaaKey = buildGlobalLexicalCacheKey(kufiCorpus, false, false, 'kufi', mutatedTaaMarbuta);
  const gBaseKey = buildGlobalLexicalCacheKey(kufiCorpus, false, false, 'kufi', BASELINE_STANDARD_PROFILE);
  assert.notEqual(gTaaKey, gBaseKey);
});

test('Batch 3.A2: Bounded LRU cache helper and LexicalWorkerSession reject late responses & recover on ERROR', async () => {
  clearClientLexicalCaches();

  // Bounded LRU eviction check
  const boundedMap = new Map<string, number>();
  for (let i = 0; i < 10; i++) {
    setBoundedCacheEntry(boundedMap, `k${i}`, i, 4);
  }
  assert.equal(boundedMap.size, 4);
  assert.deepEqual(Array.from(boundedMap.keys()), ['k6', 'k7', 'k8', 'k9']);

  const cacheStats = getClientLexicalCacheStats();
  assert.equal(cacheStats.maxSurahCacheSize, 456);
  assert.equal(cacheStats.maxGlobalCacheSize, 16);

  // LexicalWorkerSession out-of-order rejection, multi-request calculating state, & ERROR fallback
  const surahResults: number[] = [];
  const globalResults: number[] = [];
  const calcStates: boolean[] = [];

  const session = new LexicalWorkerSession({
    onSurahResult: r => surahResults.push(r.surahNumber),
    onGlobalResult: r => globalResults.push(r.totalTokens),
    onCalculatingChange: c => calcStates.push(c)
  });

  const fatihah = kufiCorpus[0];
  const baqarah = kufiCorpus[1];
  const k1 = buildSurahLexicalCacheKey(fatihah, false, true, 'kufi', BASELINE_STANDARD_PROFILE);
  const k2 = buildSurahLexicalCacheKey(baqarah, false, true, 'kufi', BASELINE_STANDARD_PROFILE);
  const gKey = buildGlobalLexicalCacheKey(kufiCorpus, false, true, 'kufi', BASELINE_STANDARD_PROFILE);

  const req1 = session.registerSurahRequest(k1, true);
  const req2 = session.registerSurahRequest(k2, true);
  const reqGlobal = session.registerGlobalRequest(gKey, true);
  const reqBgPrewarm = session.registerSurahRequest('bg_perm', false);

  assert.equal(session.hasPendingPrimary(), true);
  assert.equal(calcStates[calcStates.length - 1], true);

  const baqarahAnalysis = analyzeSurahLexiconAdvanced(baqarah, false, true, 'kufi', BASELINE_STANDARD_PROFILE);
  const fatihahAnalysis = analyzeSurahLexiconAdvanced(fatihah, false, true, 'kufi', BASELINE_STANDARD_PROFILE);

  // Newer req2 finishes FIRST
  session.handleWorkerMessage({ type: 'SURAH_ANALYZED', id: req2, result: baqarahAnalysis });
  assert.deepEqual(surahResults, [2]);
  // Global is still pending, so calculating must STILL be true!
  assert.equal(session.hasPendingPrimary(), true);
  assert.equal(calcStates[calcStates.length - 1], true);

  // Stale/late req1 arrives AFTER req2 — MUST NOT overwrite UI result [2]!
  session.handleWorkerMessage({ type: 'SURAH_ANALYZED', id: req1, result: fatihahAnalysis });
  assert.deepEqual(surahResults, [2], 'Late Surah 1 response must not overwrite newer Surah 2 result');

  // Background prewarm finishes — must not clear calculating while global primary is pending
  session.handleWorkerMessage({ type: 'SURAH_ANALYZED', id: reqBgPrewarm, result: fatihahAnalysis });
  assert.equal(session.hasPendingPrimary(), true);

  // Global finishes
  const globalAnalysis = computeGlobalQuranLexicon(kufiCorpus, false, true, 'kufi', BASELINE_STANDARD_PROFILE);
  session.handleWorkerMessage({ type: 'GLOBAL_COMPUTED', id: reqGlobal, result: globalAnalysis });
  assert.deepEqual(globalResults, [77430]);
  assert.equal(session.hasPendingPrimary(), false);
  assert.equal(calcStates[calcStates.length - 1], false);

  // Test ERROR fallback on primary request
  let fallbackTriggered = false;
  const kErr = 'err_test_key';
  const reqErr = session.registerSurahRequest(kErr, true, () => {
    fallbackTriggered = true;
  });
  session.handleWorkerMessage({ type: 'ERROR', id: reqErr, error: 'simulated worker error' });
  assert.equal(fallbackTriggered, true);
  assert.equal(session.hasPendingPrimary(), false);

  // Test epoch isolation across clearClientLexicalCaches()
  const reqBeforeClear = session.registerSurahRequest(k1, true);
  clearClientLexicalCaches();
  session.handleWorkerMessage({ type: 'SURAH_ANALYZED', id: reqBeforeClear, result: fatihahAnalysis });
  assert.deepEqual(surahResults, [2], 'In-flight response from before clearClientLexicalCaches must be ignored');
});

test('Batch 3.A3: lexicalWorker handles full StatisticalStandardProfile without dropping wordRules', async () => {
  const sent: LexicalWorkerResponse[] = [];
  const origSelf = (globalThis as any).self;
  (globalThis as any).self = {
    postMessage: (msg: LexicalWorkerResponse) => sent.push(msg)
  };

  try {
    await import('../src/workers/lexicalWorker');
    const handler = (globalThis as any).self.onmessage as (e: { data: LexicalWorkerRequest }) => void;
    assert.equal(typeof handler, 'function');

    const baqarah = kufiCorpus[1];
    const mutatedNoDiacriticsStrip: StatisticalStandardProfile = {
      ...BASELINE_STANDARD_PROFILE,
      wordRules: {
        ...BASELINE_STANDARD_PROFILE.wordRules,
        stripDiacriticsInLexical: false
      }
    };

    handler({
      data: {
        type: 'ANALYZE_SURAH',
        id: 'w1',
        surah: baqarah,
        excludeStopwords: false,
        unifyLemmas: false,
        corpusId: 'kufi',
        profile: BASELINE_STANDARD_PROFILE
      }
    });
    handler({
      data: {
        type: 'ANALYZE_SURAH',
        id: 'w2',
        surah: baqarah,
        excludeStopwords: false,
        unifyLemmas: false,
        corpusId: 'kufi',
        profile: mutatedNoDiacriticsStrip
      }
    });

    assert.equal(sent.length, 2);
    assert.equal(sent[0].type, 'SURAH_ANALYZED');
    assert.equal(sent[1].type, 'SURAH_ANALYZED');
    if (sent[0].type === 'SURAH_ANALYZED' && sent[1].type === 'SURAH_ANALYZED') {
      assert.ok(
        sent[1].result.uniqueTypes > sent[0].result.uniqueTypes,
        'Worker must respect full profile.wordRules even when profile.id and tokenizationStrategy are identical'
      );
    }
  } finally {
    if (origSelf === undefined) {
      delete (globalThis as any).self;
    } else {
      (globalThis as any).self = origSelf;
    }
  }
});

// ============================================================================
// PART B: verseLetterAnalysis & verseHeatmapAnalysis
// ============================================================================

test('Batch 3.B1: verseLetterAnalysis matches central engine across Al-Baqarah, special categories, and mutated rules', () => {
  const baqarahAyahs = kufiCorpus[1].ayahs;

  // Baseline Al-Baqarah must equal analyzeTextWithStandard total (25,887, not old buggy 25,864)
  const expectedBaqarahTotal = baqarahAyahs.reduce(
    (sum, a) => sum + analyzeTextWithStandard(a.textUthmani, BASELINE_STANDARD_PROFILE).totalUnits,
    0
  );
  assert.equal(expectedBaqarahTotal, 25887);

  const distAll = analyzeVerseLetterDistribution(baqarahAyahs, 'ALL', 'verse-order', BASELINE_STANDARD_PROFILE);
  assert.equal(distAll.totalOccurrences, 25887);
  assert.equal(
    distAll.items.reduce((s, it) => s + it.wordCount, 0),
    6116
  );

  // Mutate rule keeping id === 'preset_baseline_28' (exclude Alif \u0627 -> total must drop)
  const mutatedBaselineId: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    mappingRules: {
      ...BASELINE_STANDARD_PROFILE.mappingRules,
      '\u0627': {
        sourceGrapheme: '\u0627',
        sourceName: 'ألف',
        action: 'exclude',
        description: 'استبعاد اختباري للألف'
      }
    }
  };
  const distMutated = analyzeVerseLetterDistribution(baqarahAyahs, 'ALL', 'verse-order', mutatedBaselineId);
  assert.ok(
    distMutated.totalOccurrences < 25887,
    'Mutated rules keeping id=preset_baseline_28 must NOT hit fast-path bypass'
  );

  // HAMZA_BY_SEAT_PROFILE querying independent hamza 'ء'
  const distHamza = analyzeVerseLetterDistribution(baqarahAyahs, 'ء', 'verse-order', HAMZA_BY_SEAT_PROFILE);
  const expectedHamzaTotal = baqarahAyahs.reduce(
    (sum, a) => sum + (analyzeTextWithStandard(a.textUthmani, HAMZA_BY_SEAT_PROFILE).categoryCounts['hamza'] || 0),
    0
  );
  assert.equal(distHamza.totalOccurrences, expectedHamzaTotal);
  assert.ok(distHamza.totalOccurrences > 0);

  // DOTLESS_CATEGORIES_PROFILE querying dotless baa 'ٮ'
  const distDotless = analyzeVerseLetterDistribution(baqarahAyahs, 'ٮ', 'verse-order', DOTLESS_CATEGORIES_PROFILE);
  const expectedDotlessTotal = baqarahAyahs.reduce(
    (sum, a) => sum + (analyzeTextWithStandard(a.textUthmani, DOTLESS_CATEGORIES_PROFILE).categoryCounts['baa_dotless'] || 0),
    0
  );
  assert.equal(distDotless.totalOccurrences, expectedDotlessTotal);
  assert.ok(distDotless.totalOccurrences > 0);

  // morphological_clitics: wordCount = 6116 (orthographic), analyticalUnitCount = 6383
  const cliticsProfile: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'morphological_clitics'
    }
  };
  const distClitics = analyzeVerseLetterDistribution(baqarahAyahs, 'ALL', 'verse-order', cliticsProfile);
  assert.equal(distClitics.items.reduce((s, it) => s + it.wordCount, 0), 6116);
  assert.equal(distClitics.items.reduce((s, it) => s + it.analyticalUnitCount, 0), 6383);
});

test('Batch 3.B2: verseHeatmapAnalysis respects wordRules, Uthmani dagger alif/maddah, and special category symbols', () => {
  // Dagger alif & maddah integrity
  assert.equal(cleanArabicWord('ٱلْكِتَٰبُ', BASELINE_STANDARD_PROFILE), 'الكتاب');
  assert.equal(cleanArabicWord('الٓمٓ', BASELINE_STANDARD_PROFILE), 'الم');

  // Special non-canonical category glyph preserved when present in active profile
  assert.equal(cleanArabicWord('ٮِسْمِ', DOTLESS_CATEGORIES_PROFILE), 'ٮسم');

  // wordRules mutations update cleanArabicWord and heatmap output
  const taaNormalizedProfile: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      normalizeTaaMarbutaToHaaInLexical: true
    }
  };
  assert.equal(cleanArabicWord('رَحْمَةُ', BASELINE_STANDARD_PROFILE), 'رحمة');
  assert.equal(cleanArabicWord('رَحْمَةُ', taaNormalizedProfile), 'رحمه');

  const noAlifNormProfile: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      normalizeAlifsInLexical: false
    }
  };
  assert.equal(cleanArabicWord('أَنْزَلَ', noAlifNormProfile), 'أنزل');

  const syntheticAyahs = [
    {
      numberInSurah: 1,
      numberInQuran: 1,
      textUthmani: 'رَحْمَةُ رَحْمَهْ',
      textSimple: 'رحمة رحمه',
      juz: 1,
      page: 1
    }
  ];
  const hmDefault = analyzeSurahVerseHeatmap(syntheticAyahs, 'wordCount', BASELINE_STANDARD_PROFILE);
  const hmTaaNorm = analyzeSurahVerseHeatmap(syntheticAyahs, 'wordCount', taaNormalizedProfile);
  assert.equal(hmDefault.uniqueVocabularyCount, 2);
  assert.equal(hmTaaNorm.uniqueVocabularyCount, 1);
});

// ============================================================================
// PART C: quranicPositionIndex (Positions, Stale ID/Hash Isolation, Mushafs)
// ============================================================================

test('Batch 3.C1: quranicPositionIndex reflects active standard at actual positions and ignores stale id/hash', () => {
  clearQuranicPositionIndexCache();

  // 1. Baseline Kufi & Madani canonical integrity
  const idxKufi = getCachedQuranicPositionIndex(kufiCorpus, BASELINE_STANDARD_PROFILE);
  const idxMadani = getCachedQuranicPositionIndex(madaniCorpus, BASELINE_STANDARD_PROFILE);
  assert.equal(idxKufi.totalWords, 77430);
  assert.equal(idxKufi.totalChars, 325754);
  assert.equal(idxMadani.totalWords, 77425);

  // 2. DOTLESS_CATEGORIES_PROFILE: inspect actual character & word positions
  const idxDotless = getCachedQuranicPositionIndex(kufiCorpus, DOTLESS_CATEGORIES_PROFILE);
  const pos1Dotless = idxDotless.getCharPosition(1); // 'ب' in بِسْمِ
  assert.ok(pos1Dotless);
  assert.equal(pos1Dotless.canonicalLetter, 'ٮ');
  assert.equal(pos1Dotless.word.canonicalText, 'ٮسم');
  assert.equal(pos1Dotless.grapheme, 'ب');

  // 3. HAMZA_BY_SEAT_PROFILE: inspect standalone hamza in word position (e.g. سُورَة البقرة آية 1/2/6 أو السماء)
  const hamzaUnits = decomposeWordToken('ٱلسَّمَآءِ', 1, 1, 1, HAMZA_BY_SEAT_PROFILE);
  assert.equal(hamzaUnits[hamzaUnits.length - 1].canonical, 'ء');

  // 4. Stale id AND stale hash trap: mutate mappingRules while keeping BOTH id AND hash untouched!
  const staleTrapProfile: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    // Deliberately keep BOTH id: 'preset_baseline_28' AND old BASELINE hash!
    mappingRules: {
      ...BASELINE_STANDARD_PROFILE.mappingRules,
      '\u0628': {
        sourceGrapheme: '\u0628',
        sourceName: 'باء',
        action: 'exclude',
        description: 'استبعاد الباء لاختبار بطلان المعرف والهاش القديمين'
      }
    }
  };
  assert.equal(staleTrapProfile.id, BASELINE_STANDARD_PROFILE.id);
  assert.equal(staleTrapProfile.hash, BASELINE_STANDARD_PROFILE.hash);

  const idxStaleTrap = getCachedQuranicPositionIndex(kufiCorpus, staleTrapProfile);
  assert.notEqual(idxStaleTrap, idxKufi, 'Cache MUST NOT return baseline index when rules changed despite stale id/hash');
  assert.ok(idxStaleTrap.totalChars < idxKufi.totalChars);
  // Char 1 in Kufi Fatihah 'بِسْمِ' now skips excluded 'ب' and starts on 'س'!
  const trapPos1 = idxStaleTrap.getCharPosition(1);
  assert.ok(trapPos1);
  assert.equal(trapPos1.canonicalLetter, 'س');
  assert.equal(trapPos1.word.canonicalText, 'سم');

  // 5. Distinct corpus content without .mushaf metadata must NOT collide in cache
  const miniCorpusA: QuranSurahCorpus[] = [
    {
      number: 1,
      name: 'الفاتحة',
      ayahs: [{ numberInSurah: 1, numberInQuran: 1, textUthmani: 'بِسْمِ ٱللَّهِ', textSimple: 'بسم الله', juz: 1, page: 1 }]
    }
  ];
  const miniCorpusB: QuranSurahCorpus[] = [
    {
      number: 1,
      name: 'الفاتحة',
      ayahs: [{ numberInSurah: 1, numberInQuran: 1, textUthmani: 'ٱلْحَمْدُ لِلَّهِ', textSimple: 'الحمد لله', juz: 1, page: 1 }]
    }
  ];
  const idxA = getCachedQuranicPositionIndex(miniCorpusA, BASELINE_STANDARD_PROFILE);
  const idxB = getCachedQuranicPositionIndex(miniCorpusB, BASELINE_STANDARD_PROFILE);
  assert.notEqual(idxA, idxB);
  assert.equal(idxA.getWordPosition(1)?.word.canonicalText, 'بسم');
  assert.equal(idxB.getWordPosition(1)?.word.canonicalText, 'الحمد');
});

// ============================================================================
// PART D: mathMetrics (18 / 28 / 29 categories + Fixed Al-Fatihah Bounds)
// ============================================================================

test('Batch 3.D1: mathMetrics supports 18/28/29 dimensions accurately while preserving ARABIC_ALPHABET_28 & Fatihah bounds', () => {
  assert.equal(ARABIC_ALPHABET_28.length, 28);

  // 1. Baseline 28-D (Kufi + Similarity Matrix)
  const report28 = verifyCorpusNumericalStability(kufiSurahs, kufiSim, BASELINE_STANDARD_PROFILE);
  assert.equal(report28.isStable, true);
  assert.equal(report28.vectorDimensions, 28);
  assert.equal(report28.fatihahWordCount, 29);
  assert.equal(report28.fatihahBasmalaMode, 'with-basmalah');
  assert.equal(extractSurahLetterVector(kufiSurahs[0], BASELINE_STANDARD_PROFILE).length, 28);

  // 2. Madani & Pure Al-Fatihah orthographic reference bounds (25 without-basmalah)
  const reportMadani = verifyCorpusNumericalStability(madaniSurahs, undefined, BASELINE_STANDARD_PROFILE);
  assert.equal(reportMadani.isStable, true);
  assert.equal(reportMadani.fatihahWordCount, 25);
  assert.equal(reportMadani.fatihahBasmalaMode, 'without-basmalah');

  const reportPure = verifyCorpusNumericalStability(pureSurahs, undefined, BASELINE_STANDARD_PROFILE);
  assert.equal(reportPure.isStable, true);
  assert.equal(reportPure.fatihahWordCount, 25);
  assert.equal(reportPure.fatihahBasmalaMode, 'without-basmalah');

  // 3. Dotless 18-D profile
  const dotlessEff = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    DOTLESS_CATEGORIES_PROFILE,
    'kufi',
    kufiMacro
  );
  const vec18WithProfile = extractSurahLetterVector(dotlessEff.surahs[0], DOTLESS_CATEGORIES_PROFILE);
  const vec18Inferred = extractSurahLetterVector(dotlessEff.surahs[0]);
  assert.equal(vec18WithProfile.length, 18);
  assert.equal(vec18Inferred.length, 18);
  assert.deepEqual(vec18Inferred, vec18WithProfile);
  assert.ok(Math.abs(cosineSimilarity(vec18WithProfile, vec18Inferred) - 1.0) < 1e-12);

  const report18 = verifyCorpusNumericalStability(dotlessEff.surahs, undefined, DOTLESS_CATEGORIES_PROFILE);
  assert.equal(report18.isStable, true);
  assert.equal(report18.vectorDimensions, 18);
  assert.equal(report18.fatihahWordCount, 29);
  assert.equal(report18.fatihahBasmalaMode, 'with-basmalah');

  // 4. Hamza-by-seat 29-D profile
  const hamzaEff = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    HAMZA_BY_SEAT_PROFILE,
    'kufi',
    kufiMacro
  );
  assert.equal(getTerminalCategories(HAMZA_BY_SEAT_PROFILE).length, 29);
  const vec29WithProfile = extractSurahLetterVector(hamzaEff.surahs[1], HAMZA_BY_SEAT_PROFILE);
  const vec29Inferred = extractSurahLetterVector(hamzaEff.surahs[1]);
  assert.equal(vec29WithProfile.length, 29);
  assert.deepEqual(vec29Inferred, vec29WithProfile);

  const report29 = verifyCorpusNumericalStability(hamzaEff.surahs, undefined, HAMZA_BY_SEAT_PROFILE);
  assert.equal(report29.isStable, true);
  assert.equal(report29.vectorDimensions, 29);
  assert.equal(report29.fatihahWordCount, 29);

  // 5. Even under morphological_clitics, surahs[0].totalWords remains orthographic 29 (while analyticalUnits = 30)
  const cliticProfile: StatisticalStandardProfile = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'test_math_clitics',
    isBuiltIn: false,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'morphological_clitics'
    }
  };
  cliticProfile.hash = computeStatisticalProfileHash(cliticProfile);
  const cliticEff = getEffectiveSurahsAndStats(kufiCorpus, kufiSurahs, kufiStats, cliticProfile, 'kufi', kufiMacro);
  assert.equal(cliticEff.surahs[0].totalWords, 29);
  assert.equal(cliticEff.surahs[0].totalAnalyticalUnits, 30);
  const reportClitics = verifyCorpusNumericalStability(cliticEff.surahs, undefined, cliticProfile);
  assert.equal(reportClitics.isStable, true);
  assert.equal(reportClitics.fatihahWordCount, 29);
});

test('Batch 3.D2: mathMetrics downstream operations handle 18D/29D/28D properly and reject cross-dimension mixing', () => {
  // 1. 18-D downstream usage (DOTLESS_CATEGORIES_PROFILE)
  const dotlessEff = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    DOTLESS_CATEGORIES_PROFILE,
    'kufi',
    kufiMacro
  );
  const vec18Fatihah = extractSurahLetterVector(dotlessEff.surahs[0], DOTLESS_CATEGORIES_PROFILE);
  const vec18Baqarah = extractSurahLetterVector(dotlessEff.surahs[1], DOTLESS_CATEGORIES_PROFILE);
  assert.equal(vec18Fatihah.length, 18);
  assert.equal(vec18Baqarah.length, 18);
  assert.ok(calculateVectorNorm(vec18Fatihah) > 0);
  const sim18 = cosineSimilarity(vec18Fatihah, vec18Baqarah);
  assert.ok(sim18 > 0.5 && sim18 < 1.0);

  // Build 18-D pairwise similarity matrix for the first 3 surahs and run verifyCorpusNumericalStability
  const sample18 = dotlessEff.surahs.slice(0, 3);
  const vecs18 = sample18.map(s => extractSurahLetterVector(s, DOTLESS_CATEGORIES_PROFILE));
  const mat18 = vecs18.map(a => vecs18.map(b => cosineSimilarity(a, b)));
  const stability18 = verifyCorpusNumericalStability(sample18, mat18, DOTLESS_CATEGORIES_PROFILE);
  assert.equal(stability18.vectorDimensions, 18);
  assert.equal(stability18.diagonalPrecisionValid, true);
  assert.equal(stability18.symmetryValid, true);
  assert.equal(stability18.isStable, true);

  // 2. 29-D downstream usage (HAMZA_BY_SEAT_PROFILE)
  const hamzaEff = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    HAMZA_BY_SEAT_PROFILE,
    'kufi',
    kufiMacro
  );
  const vec29Fatihah = extractSurahLetterVector(hamzaEff.surahs[0], HAMZA_BY_SEAT_PROFILE);
  const vec29Baqarah = extractSurahLetterVector(hamzaEff.surahs[1], HAMZA_BY_SEAT_PROFILE);
  assert.equal(vec29Fatihah.length, 29);
  assert.equal(vec29Baqarah.length, 29);
  assert.ok(calculateVectorNorm(vec29Baqarah) > 0);
  const sim29 = cosineSimilarity(vec29Fatihah, vec29Baqarah);
  assert.ok(sim29 > 0.5 && sim29 < 1.0);

  const sample29 = hamzaEff.surahs.slice(0, 3);
  const vecs29 = sample29.map(s => extractSurahLetterVector(s, HAMZA_BY_SEAT_PROFILE));
  const mat29 = vecs29.map(a => vecs29.map(b => cosineSimilarity(a, b)));
  const stability29 = verifyCorpusNumericalStability(sample29, mat29, HAMZA_BY_SEAT_PROFILE);
  assert.equal(stability29.vectorDimensions, 29);
  assert.equal(stability29.diagonalPrecisionValid, true);
  assert.equal(stability29.symmetryValid, true);
  assert.equal(stability29.isStable, true);

  // 3. 28-D baseline backward compatibility (including sparse canonical mock without profile)
  const vec28Fatihah = extractSurahLetterVector(kufiSurahs[0]);
  const vec28Baqarah = extractSurahLetterVector(kufiSurahs[1]);
  assert.equal(vec28Fatihah.length, 28);
  assert.equal(vec28Baqarah.length, 28);
  assert.ok(Math.abs(cosineSimilarity(vec28Fatihah, vec28Baqarah) - kufiSim[0][1]) < 1e-4);

  const sparseCanonicalSurah = {
    number: 1,
    name: 'اختبار',
    letters: { plainPercentages: { 'ا': 50, 'ل': 50 } }
  } as unknown as SurahData;
  const sparseVec = extractSurahLetterVector(sparseCanonicalSurah);
  assert.equal(sparseVec.length, 28);
  assert.equal(sparseVec[ARABIC_ALPHABET_28.indexOf('ا')], 50);
  assert.equal(sparseVec[ARABIC_ALPHABET_28.indexOf('ل')], 50);

  // 4. Reject mixing / comparing vectors of different dimensions without explicit handling
  assert.throws(() => cosineSimilarity(vec18Fatihah, vec28Fatihah), /Vector dimension mismatch/);
  assert.throws(() => cosineSimilarity(vec18Fatihah, vec29Fatihah), /Vector dimension mismatch/);
  assert.throws(() => cosineSimilarity(vec28Fatihah, vec29Fatihah), /Vector dimension mismatch/);

  // Reject mismatched profile vs surah plainPercentages keys
  assert.throws(
    () => extractSurahLetterVector(dotlessEff.surahs[0], BASELINE_STANDARD_PROFILE),
    /Profile dimension mismatch/
  );
  assert.throws(
    () => extractSurahLetterVector(kufiSurahs[0], DOTLESS_CATEGORIES_PROFILE),
    /Profile dimension mismatch/
  );
  assert.throws(
    () => extractSurahLetterVector(hamzaEff.surahs[0], BASELINE_STANDARD_PROFILE),
    /Profile dimension mismatch/
  );

  // Reject mixed-dimension corpus array without profile
  assert.throws(
    () => verifyCorpusNumericalStability([dotlessEff.surahs[0], kufiSurahs[1]]),
    /Vector dimension mismatch across surahs/
  );
});

