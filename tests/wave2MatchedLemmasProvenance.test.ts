import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import kufiSurahsRaw from '../src/data/surahs_fatihah.json';
import type { QuranAyah, QuranSurahCorpus, SurahData } from '../src/types';

import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import {
  DEFAULT_LEXICAL_OPTIONS,
  LexicalFilterOptions,
  WordFrequencyItem,
  findMatchingAyahsForWord,
  resolveEffectiveLexicalOptionsForWordRules,
} from '../src/utils/lexicalFilters';
import { analyzeSurahLexiconWithStandard } from '../src/components/LexicalFilterControlPanel';
import {
  buildSurahsTokenizationMap,
  computeSahabaClustersAnalysis,
  searchCustomWordInClusters,
} from '../src/components/SahabaClusterWordsAnalysis';

const kufiCorpus = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsRaw as unknown as SurahData[];

function makeSyntheticAyah(num: number, textUthmani: string): QuranAyah {
  return {
    number: num,
    numberInSurah: num,
    textUthmani,
    textSimple: textUthmani,
    juz: 1,
    manzil: 1,
    page: 1,
    ruku: 1,
    hizbQuarter: 1,
    sajda: false,
  };
}

function makeSyntheticBaqarahCorpus(ayahTexts: string[]): {
  surahCorpus: QuranSurahCorpus;
  surahData: SurahData;
} {
  const baseCorpus = kufiCorpus.find(s => s.number === 2)!;
  const baseSurah = kufiSurahs.find(s => s.number === 2)!;
  const ayahs = ayahTexts.map((txt, idx) => makeSyntheticAyah(idx + 1, txt));
  return {
    surahCorpus: {
      ...baseCorpus,
      totalAyahs: ayahs.length,
      ayahs,
    },
    surahData: {
      ...baseSurah,
      totalAyahs: ayahs.length,
    },
  };
}

describe('Phase 2C Wave 2 — Explicit matchedLemmasProvenance (no heuristic guessing)', () => {
  const baqarahCorpus = kufiCorpus.find(s => s.number === 2)!;
  const baqarahSurah = kufiSurahs.find(s => s.number === 2)!;

  test('Case 1 (Compound Prefixes): "بِوَضْعٍ ضَعْ" with stripWawPrefix+stripBaPrefix searching "ضع" preserves both matches via processed_keys provenance', () => {
    const { surahCorpus, surahData } = makeSyntheticBaqarahCorpus(['بِوَضْعٍ ضَعْ']);
    const optsWawBa: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripWawPrefix: true,
      stripBaPrefix: true,
    };
    const effectiveOpts = resolveEffectiveLexicalOptionsForWordRules(
      optsWawBa,
      BASELINE_STANDARD_PROFILE.wordRules
    );

    const tokenMap = buildSurahsTokenizationMap([surahCorpus], BASELINE_STANDARD_PROFILE);
    const clusterRes = computeSahabaClustersAnalysis({
      surahs: [surahData],
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: effectiveOpts,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L5',
    });

    const searchSummary = searchCustomWordInClusters({
      query: 'ضع',
      clustersAnalysisData: clusterRes,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveLexicalOptions: effectiveOpts,
      effectiveNormLevel: 'L5',
      searchMatchMode: 'contains',
    });

    assert.ok(searchSummary, 'Expected non-null cluster search summary');
    const c1Match = searchSummary.perCluster.find(c => c.clusterId === 1)!;
    assert.strictEqual(c1Match.count, 2, 'Cluster search must count both بِوَضْعٍ (وضع) and ضَعْ (ضع)');
    assert.strictEqual(c1Match.clickableWordObj.word, 'ضع');
    assert.strictEqual(c1Match.clickableWordObj.matchedLemmasProvenance, 'processed_keys');
    assert.deepStrictEqual(
      [...(c1Match.clickableWordObj.matchedLemmas || [])].sort(),
      ['ضع', 'وضع'].sort()
    );

    const retrieval = findMatchingAyahsForWord(
      surahCorpus.ayahs,
      c1Match.clickableWordObj.word,
      effectiveOpts,
      c1Match.clickableWordObj.mergedVariants,
      'L5',
      c1Match.clickableWordObj.matchedLemmas,
      BASELINE_STANDARD_PROFILE,
      {
        wordItem: c1Match.clickableWordObj,
        isTargetProcessedKey: true,
        matchedLemmasProvenance: c1Match.clickableWordObj.matchedLemmasProvenance,
      }
    );

    assert.strictEqual(
      retrieval.totalOccurrences,
      2,
      'findMatchingAyahsForWord must retrieve both بِوَضْعٍ and ضَعْ without double-stripping و from وضع'
    );
    assert.deepStrictEqual(
      retrieval.matchingAyahs[0].matchedUnits?.map(u => u.processed),
      ['وضع', 'ضع']
    );
  });

  test('Case 2 (Single Pre-Processed Key): matchedLemmas with 1 processed_keys item is never re-stripped or re-normalized', () => {
    // 2a. End-to-end producer searchCustomWordInClusters producing single-element matchedLemmas
    const { surahCorpus, surahData } = makeSyntheticBaqarahCorpus(['بِوَضْعٍ']);
    const optsWawBa: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripWawPrefix: true,
      stripBaPrefix: true,
    };
    const effectiveOpts = resolveEffectiveLexicalOptionsForWordRules(
      optsWawBa,
      BASELINE_STANDARD_PROFILE.wordRules
    );
    const tokenMap = buildSurahsTokenizationMap([surahCorpus], BASELINE_STANDARD_PROFILE);
    const clusterRes = computeSahabaClustersAnalysis({
      surahs: [surahData],
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: effectiveOpts,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L5',
    });

    const singleExact = searchCustomWordInClusters({
      query: 'بوضع',
      clustersAnalysisData: clusterRes,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveLexicalOptions: effectiveOpts,
      effectiveNormLevel: 'L5',
      searchMatchMode: 'exact',
    })!;
    const c1 = singleExact.perCluster.find(c => c.clusterId === 1)!;
    assert.strictEqual(c1.count, 1);
    assert.strictEqual(c1.clickableWordObj.word, 'وضع');
    assert.deepStrictEqual(c1.clickableWordObj.matchedLemmas, ['وضع']);
    assert.strictEqual(c1.clickableWordObj.matchedLemmasProvenance, 'processed_keys');

    const singleRetrieval = findMatchingAyahsForWord(
      surahCorpus.ayahs,
      c1.clickableWordObj.word,
      effectiveOpts,
      c1.clickableWordObj.mergedVariants,
      'L5',
      c1.clickableWordObj.matchedLemmas,
      BASELINE_STANDARD_PROFILE,
      {
        wordItem: c1.clickableWordObj,
        isTargetProcessedKey: true,
        matchedLemmasProvenance: c1.clickableWordObj.matchedLemmasProvenance,
      }
    );
    assert.strictEqual(singleRetrieval.totalOccurrences, 1);
    assert.strictEqual(singleRetrieval.matchingAyahs[0].matchedUnits?.[0].processed, 'وضع');

    // 2b. Explicit WordFrequencyItem with 1 pre-processed key different from wordItem.word (فهم vs فهمناها under stripFaPrefix)
    const faAyahs = [makeSyntheticAyah(1, 'فَفَهَّمْنَٰهَا سُلَيْمَٰنَ')];
    const optsFa: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, stripFaPrefix: true };
    const singleProcessedItem: WordFrequencyItem = {
      word: 'فهم',
      count: 1,
      percentage: 100,
      matchedLemmas: ['فهمناها'],
      matchedLemmasProvenance: 'processed_keys',
    };
    const resProcessed = findMatchingAyahsForWord(
      faAyahs,
      singleProcessedItem.word,
      optsFa,
      undefined,
      'L5',
      singleProcessedItem.matchedLemmas,
      BASELINE_STANDARD_PROFILE,
      { wordItem: singleProcessedItem, isTargetProcessedKey: true }
    );
    assert.strictEqual(
      resProcessed.totalOccurrences,
      1,
      'Single processed_keys item must bypass second stripFaPrefix pass'
    );

    // Same key marked explicitly as unprocessed_lemmas passes through finalizeDirectLemma once (strips leading ف -> همناها -> 0 matches)
    const resUnprocessed = findMatchingAyahsForWord(
      faAyahs,
      singleProcessedItem.word,
      optsFa,
      undefined,
      'L5',
      ['فهمناها'],
      BASELINE_STANDARD_PROFILE,
      {
        wordItem: { ...singleProcessedItem, matchedLemmasProvenance: 'unprocessed_lemmas' },
        isTargetProcessedKey: true,
        matchedLemmasProvenance: 'unprocessed_lemmas',
      }
    );
    assert.strictEqual(resUnprocessed.totalOccurrences, 0);
  });

  test('Case 3 (Unprocessed Keys): analyzeSurahLexiconWithStandard keys carry unprocessed_lemmas provenance and normalize once', () => {
    const { surahCorpus } = makeSyntheticBaqarahCorpus(['وَضَعَ فَفَهَّمْنَٰهَا عَلَى النَّاسِ']);
    const opts: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripWawPrefix: true,
      stripFaPrefix: true,
      stripAlPrefix: true,
      normalizeYaa: true,
      topWordsCount: 100,
    };

    const std = analyzeSurahLexiconWithStandard(2, surahCorpus, opts, BASELINE_STANDARD_PROFILE, 'L5');
    for (const expectedKey of ['ضع', 'فهمناها', 'علي', 'ناس']) {
      const item = std.allFilteredWords?.find(w => w.word === expectedKey);
      assert.ok(item, `Expected "${expectedKey}" in analyzeSurahLexiconWithStandard output`);
      assert.strictEqual(item.matchedLemmasProvenance, 'unprocessed_lemmas');

      const retrieved = findMatchingAyahsForWord(
        surahCorpus.ayahs,
        item.word,
        std.effectiveOptions,
        item.mergedVariants,
        'L5',
        item.matchedLemmas,
        BASELINE_STANDARD_PROFILE,
        {
          wordItem: item,
          isTargetProcessedKey: true,
          matchedLemmasProvenance: item.matchedLemmasProvenance,
        }
      );
      assert.strictEqual(retrieved.totalOccurrences, item.count);
      assert.strictEqual(retrieved.matchingAyahs[0].matchedUnits?.[0].processed, expectedKey);
    }

    // Confirm raw lemmas in item.matchedLemmas (e.g. وضع -> ضع, على -> علي, الناس -> ناس) were transformed once
    const aliItem = std.allFilteredWords!.find(w => w.word === 'علي')!;
    assert.deepStrictEqual(aliItem.matchedLemmas, ['على']);
    const nasItem = std.allFilteredWords!.find(w => w.word === 'ناس')!;
    assert.deepStrictEqual(nasItem.matchedLemmas, ['الناس']);
    const daaItem = std.allFilteredWords!.find(w => w.word === 'ضع')!;
    assert.deepStrictEqual(daaItem.matchedLemmas, ['وضع']);
  });

  test('Case 4 (Non-Regression): Al-Baqarah end-to-end producer->retrieval parity across L5 stripAlPrefix, normalizeYaa, combined rules, cluster search, and L3', () => {
    const runAndVerifyStandard = (opts: LexicalFilterOptions, level: 'L3' | 'L5', words: string[]) => {
      const std = analyzeSurahLexiconWithStandard(2, baqarahCorpus, { ...opts, topWordsCount: 500 }, BASELINE_STANDARD_PROFILE, level);
      for (const w of words) {
        const item = std.allFilteredWords?.find(entry => entry.word === w);
        assert.ok(item, `Expected "${w}" at ${level}`);
        if (level === 'L5') {
          assert.strictEqual(item.matchedLemmasProvenance, 'unprocessed_lemmas');
        } else {
          assert.strictEqual(item.matchedLemmas, undefined);
          assert.strictEqual(item.matchedLemmasProvenance, undefined);
        }
        const matched = findMatchingAyahsForWord(
          baqarahCorpus.ayahs,
          item.word,
          std.effectiveOptions,
          item.mergedVariants,
          level,
          item.matchedLemmas,
          BASELINE_STANDARD_PROFILE,
          {
            wordItem: item,
            isTargetProcessedKey: true,
            matchedLemmasProvenance: item.matchedLemmasProvenance,
          }
        );
        assert.strictEqual(matched.totalOccurrences, item.count, `Mismatch at ${level} for "${w}"`);
      }
    };

    // 4a. L5 + stripAlPrefix
    runAndVerifyStandard({ ...DEFAULT_LEXICAL_OPTIONS, stripAlPrefix: true }, 'L5', ['ناس', 'أرض', 'الله']);

    // 4b. L5 + normalizeYaa
    runAndVerifyStandard({ ...DEFAULT_LEXICAL_OPTIONS, normalizeYaa: true }, 'L5', ['علي', 'موسي', 'هدي', 'الله']);

    // 4c. Combined prefixes + orthographic normalization (standard + SahabaClusterWordsAnalysis)
    const comboOpts: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripWawPrefix: true,
      stripFaPrefix: true,
      stripBaPrefix: true,
      stripLamPrefix: true,
      stripAlPrefix: true,
      normalizeAlef: true,
      normalizeYaa: true,
      normalizeTaaMarbuta: true,
    };
    runAndVerifyStandard(comboOpts, 'L5', ['ناس', 'علي', 'صلاه', 'الله', 'ارض']);

    const effComboOpts = resolveEffectiveLexicalOptionsForWordRules(comboOpts, BASELINE_STANDARD_PROFILE.wordRules);
    const tokenMap = buildSurahsTokenizationMap([baqarahCorpus], BASELINE_STANDARD_PROFILE);
    const clusterCombo = computeSahabaClustersAnalysis({
      surahs: [baqarahSurah],
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: effComboOpts,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L5',
    });

    for (const q of ['علم', 'وضع', 'رحم']) {
      const searchRes = searchCustomWordInClusters({
        query: q,
        clustersAnalysisData: clusterCombo,
        activeProfile: BASELINE_STANDARD_PROFILE,
        effectiveLexicalOptions: effComboOpts,
        effectiveNormLevel: 'L5',
        searchMatchMode: 'contains',
      });
      const c1 = searchRes?.perCluster.find(c => c.clusterId === 1);
      if (c1 && c1.count > 0) {
        assert.strictEqual(c1.clickableWordObj.matchedLemmasProvenance, 'processed_keys');
        const check = findMatchingAyahsForWord(
          baqarahCorpus.ayahs,
          c1.clickableWordObj.word,
          effComboOpts,
          c1.clickableWordObj.mergedVariants,
          'L5',
          c1.clickableWordObj.matchedLemmas,
          BASELINE_STANDARD_PROFILE,
          {
            wordItem: c1.clickableWordObj,
            isTargetProcessedKey: true,
            matchedLemmasProvenance: c1.clickableWordObj.matchedLemmasProvenance,
          }
        );
        assert.strictEqual(check.totalOccurrences, c1.count, `Combined cluster search parity failed for "${q}"`);
      }
    }

    // 4d. Non-L5 (L3) paths remain intact (default L3 + L3 with options)
    runAndVerifyStandard(DEFAULT_LEXICAL_OPTIONS, 'L3', ['الناس', 'على', 'الله', 'الكتاب', 'كتاب']);
    runAndVerifyStandard({ ...DEFAULT_LEXICAL_OPTIONS, stripAlPrefix: true, normalizeYaa: true }, 'L3', ['ناس', 'علي', 'الله', 'كتاب']);
  });
});
