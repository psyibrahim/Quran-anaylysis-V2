import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import madaniCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import kufiSurahsRaw from '../src/data/surahs_fatihah.json';
import madaniSurahsRaw from '../src/data/madani/surahs_madani.json';

import type { QuranSurahCorpus, SurahData } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

import {
  BASELINE_STANDARD_PROFILE,
  computeStatisticalProfileHash,
} from '../src/utils/statisticalStandardsEngine';
import {
  DEFAULT_LEXICAL_OPTIONS,
  LexicalFilterOptions,
  tokenizeSurahCorpus,
} from '../src/utils/lexicalFilters';
import {
  buildSurahsTokenizationMap,
  computeSahabaClustersAnalysis,
  normalizeQueryOrTokenWithRules,
  resolveEffectiveLexicalOptions,
  searchCustomWordInClusters,
} from '../src/components/SahabaClusterWordsAnalysis';

const kufiCorpus = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const madaniCorpus = madaniCorpusRaw as unknown as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsRaw as unknown as SurahData[];
const madaniSurahs = madaniSurahsRaw as unknown as SurahData[];

function makeProfileWithRules(
  overrides: Partial<StatisticalStandardProfile['wordRules']>,
  idSuffix: string
): StatisticalStandardProfile {
  const base: Omit<StatisticalStandardProfile, 'hash'> = {
    ...BASELINE_STANDARD_PROFILE,
    id: `batch4b_${idSuffix}`,
    name: `معيار اختبار 4B (${idSuffix})`,
    isBuiltIn: false,
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      ...overrides,
    },
  };
  return { ...base, hash: computeStatisticalProfileHash(base) };
}

describe('Phase 2C Batch 4B — SahabaClusterWordsAnalysis Unification & Consistency', () => {
  test('1. N and V remain strictly paired in raw mode and filtered mode (never mixing N_raw with V_filtered)', () => {
    const tokenMap = buildSurahsTokenizationMap(kufiCorpus, BASELINE_STANDARD_PROFILE);

    // Filter out prepositions + conjunctions while keeping ttrCalculationMode = 'raw'
    const rawModeWithFilters: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      excludePrepositions: true,
      excludeConjunctions: true,
      ttrCalculationMode: 'raw',
    };

    const resRawMode = computeSahabaClustersAnalysis({
      surahs: kufiSurahs,
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: resolveEffectiveLexicalOptions(rawModeWithFilters, BASELINE_STANDARD_PROFILE),
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L3',
    });

    const c1Raw = resRawMode[0]; // C1: Surahs 2, 3, 4
    assert.ok(c1Raw.excludedTokensCount > 0, 'Prepositions/conjunctions must be excluded in filtered stream');
    assert.ok(c1Raw.totalFilteredTokens < c1Raw.totalOriginalTokens);
    assert.ok(c1Raw.uniqueFilteredWords < c1Raw.uniqueOriginalWords);

    // In 'raw' mode, display pair MUST be (N_raw, V_raw) matching rawTTR!
    assert.strictEqual(c1Raw.displayTotalTokens, c1Raw.totalOriginalTokens);
    assert.strictEqual(c1Raw.displayUniqueWords, c1Raw.uniqueOriginalWords);
    assert.strictEqual(c1Raw.activeTTR, c1Raw.rawTTR);
    assert.strictEqual(
      c1Raw.activeTTR,
      Number(((c1Raw.displayUniqueWords / c1Raw.displayTotalTokens) * 100).toFixed(2))
    );
    // Percentages in topWords must still use filtered total (data.count / N_filtered)
    const top0 = c1Raw.topWords[0];
    assert.strictEqual(
      top0.percentage,
      Number(((top0.count / c1Raw.totalFilteredTokens) * 100).toFixed(2))
    );

    // Now switch to 'filtered' mode: display pair MUST be (N_filtered, V_filtered) matching filteredTTR!
    const filteredModeOpts: LexicalFilterOptions = {
      ...rawModeWithFilters,
      ttrCalculationMode: 'filtered',
    };
    const resFilteredMode = computeSahabaClustersAnalysis({
      surahs: kufiSurahs,
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: resolveEffectiveLexicalOptions(filteredModeOpts, BASELINE_STANDARD_PROFILE),
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L3',
    });

    const c1Filtered = resFilteredMode[0];
    assert.strictEqual(c1Filtered.displayTotalTokens, c1Filtered.totalFilteredTokens);
    assert.strictEqual(c1Filtered.displayUniqueWords, c1Filtered.uniqueFilteredWords);
    assert.strictEqual(c1Filtered.activeTTR, c1Filtered.filteredTTR);
    assert.strictEqual(
      c1Filtered.activeTTR,
      Number(((c1Filtered.displayUniqueWords / c1Filtered.displayTotalTokens) * 100).toFixed(2))
    );
  });

  test('2. Spelling words stay strictly separate from analytical units under waw_conjunction & morphological_clitics', () => {
    const wawProfile = makeProfileWithRules({ tokenizationStrategy: 'waw_conjunction' }, 'waw');
    const cliticProfile = makeProfileWithRules({ tokenizationStrategy: 'morphological_clitics' }, 'clitics');

    const baseMap = buildSurahsTokenizationMap(kufiCorpus, BASELINE_STANDARD_PROFILE);
    const wawMap = buildSurahsTokenizationMap(kufiCorpus, wawProfile);
    const cliticMap = buildSurahsTokenizationMap(kufiCorpus, cliticProfile);

    const baseC1 = computeSahabaClustersAnalysis({
      surahs: kufiSurahs,
      surahsTokenMap: baseMap,
      effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L3',
    })[0];

    const wawC1 = computeSahabaClustersAnalysis({
      surahs: kufiSurahs,
      surahsTokenMap: wawMap,
      effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
      activeProfile: wawProfile,
      effectiveNormLevel: 'L3',
    })[0];

    const cliticC1 = computeSahabaClustersAnalysis({
      surahs: kufiSurahs,
      surahsTokenMap: cliticMap,
      effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
      activeProfile: cliticProfile,
      effectiveNormLevel: 'L3',
    })[0];

    // Original spelling words remain identical across all tokenization strategies
    assert.strictEqual(baseC1.totalSpellingWords, 13344);
    assert.strictEqual(wawC1.totalSpellingWords, 13344);
    assert.strictEqual(cliticC1.totalSpellingWords, 13344);

    // waw_conjunction splits detached 'و' as analytical units so N_raw > totalSpellingWords
    assert.ok(wawC1.totalAnalyticalUnits > wawC1.totalSpellingWords);
    assert.strictEqual(wawC1.totalOriginalTokens, wawC1.totalAnalyticalUnits);
    assert.strictEqual(wawC1.displayTotalTokens, wawC1.totalOriginalTokens);
    assert.strictEqual(
      wawC1.rawTTR,
      Number(((wawC1.uniqueOriginalWords / wawC1.totalOriginalTokens) * 100).toFixed(2))
    );

    // morphological_clitics separates detached functional clitics from counted lexical units without leaking 'و'/'ب'/'ف'/'ل'
    assert.ok(cliticC1.detachedPrefixesCount > 0);
    assert.strictEqual(
      cliticC1.totalAnalyticalUnits,
      cliticC1.totalOriginalTokens + cliticC1.detachedPrefixesCount
    );
    assert.strictEqual(cliticC1.allEntries.some(e => e.word === 'ب' || e.word === 'ل'), false);
    assert.ok(cliticC1.uniqueOriginalWords < baseC1.uniqueOriginalWords);
    assert.strictEqual(
      cliticC1.rawTTR,
      Number(((cliticC1.uniqueOriginalWords / cliticC1.totalOriginalTokens) * 100).toFixed(2))
    );
  });

  test('3. Preserves diacritics across L3, L5, filters, and custom search when stripDiacriticsInLexical=false', () => {
    const keepDiacriticsProfile = makeProfileWithRules(
      { stripDiacriticsInLexical: false },
      'keep_diacritics'
    );
    const tokenMap = buildSurahsTokenizationMap(kufiCorpus, keepDiacriticsProfile);

    // Verify L3 and L5 BOTH preserve vocalization diacritics without hidden stripping
    const optsPreps: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      excludePrepositions: true,
      ttrCalculationMode: 'filtered',
    };

    const resL3 = computeSahabaClustersAnalysis({
      surahs: kufiSurahs,
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: optsPreps,
      activeProfile: keepDiacriticsProfile,
      effectiveNormLevel: 'L3',
    });

    const resL5 = computeSahabaClustersAnalysis({
      surahs: kufiSurahs,
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: optsPreps,
      activeProfile: keepDiacriticsProfile,
      effectiveNormLevel: 'L5',
    });

    const c7L3 = resL3[6]; // C7 has short surahs with clear vocalized forms
    const c7L5 = resL5[6];

    assert.ok(
      c7L3.allEntries.some(e => /[\u064B-\u065F]/.test(e.word)),
      'L3 must preserve vocalization marks when stripDiacriticsInLexical=false'
    );
    assert.ok(
      c7L5.allEntries.some(e => /[\u064B-\u065F]/.test(e.word)),
      'L5 must NOT silently strip vocalization marks when stripDiacriticsInLexical=false'
    );
    // Vocalized 'مِنْ' must NOT be silently stripped to unvocalized 'من' in stopword exclusion
    assert.strictEqual(c7L3.excludedTokensCount, 0);

    // Custom search must respect vocalization marks without stripping them!
    const exactWithMarks = searchCustomWordInClusters({
      query: 'مِنْ',
      clustersAnalysisData: resL3,
      activeProfile: keepDiacriticsProfile,
      effectiveLexicalOptions: optsPreps,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    const exactWithoutMarks = searchCustomWordInClusters({
      query: 'من',
      clustersAnalysisData: resL3,
      activeProfile: keepDiacriticsProfile,
      effectiveLexicalOptions: optsPreps,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });

    assert.ok(exactWithMarks && exactWithMarks.totalOccurrences > 0, 'Vocalized query "مِنْ" must match vocalized tokens');
    assert.strictEqual(
      exactWithoutMarks?.totalOccurrences ?? 0,
      0,
      'Unvocalized query "من" must NOT falsely match vocalized tokens when diacritics are preserved'
    );
  });

  test('4. Disabling alef normalization (normalizeAlifsInLexical=false & normalizeAlef=false) is strictly honored in analysis and custom search', () => {
    const noAlifProfile = makeProfileWithRules(
      { stripDiacriticsInLexical: true, normalizeAlifsInLexical: false },
      'no_alif_norm'
    );

    const syntheticCorpus: QuranSurahCorpus[] = [
      {
        number: 2,
        name: 'سورة اختبار',
        ayahs: [
          {
            numberInSurah: 1,
            numberInQuran: 1,
            textUthmani: 'ٱلْكِتَٰبُ الكتاب أَذِنَ إِذًا اِذًا أَوْ او',
            textSimple: 'الكتاب الكتاب أذن إذا اذا أو او',
            juz: 1,
            page: 1,
          },
        ],
      },
    ];
    const syntheticSurahs: SurahData[] = [
      kufiSurahs.find(s => s.number === 2)!,
    ];

    const tokenMap = buildSurahsTokenizationMap(syntheticCorpus, noAlifProfile);
    const noAlifOpts: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      normalizeAlef: false,
      customExcludedWords: ['الكتاب'],
    };

    const clusters = computeSahabaClustersAnalysis({
      surahs: syntheticSurahs,
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: noAlifOpts,
      activeProfile: noAlifProfile,
      effectiveNormLevel: 'L3',
    });

    const c1Words = new Map(clusters[0].allEntries.map(e => [e.word, e.count]));
    // 'الكتاب' excluded by customExcludedWords, while 'ٱلكتاب' MUST stay distinct and NOT be excluded!
    assert.strictEqual(c1Words.has('الكتاب'), false);
    assert.strictEqual(c1Words.get('ٱلكتاب'), 1);

    // Search for 'أذن' must NOT collapse to 'إذن' or 'اذن'
    const searchAdhan = searchCustomWordInClusters({
      query: 'أذن',
      clustersAnalysisData: clusters,
      activeProfile: noAlifProfile,
      effectiveLexicalOptions: noAlifOpts,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    assert.strictEqual(searchAdhan?.totalOccurrences, 1);

    // Search for 'أو' must NOT collapse to plain-alef 'او'
    const searchAw = searchCustomWordInClusters({
      query: 'أو',
      clustersAnalysisData: clusters,
      activeProfile: noAlifProfile,
      effectiveLexicalOptions: noAlifOpts,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    assert.strictEqual(searchAw?.totalOccurrences, 1);

    // Real corpus Warsh check: 'أو' and plain-alef 'او' remain distinct when normalizeAlef=false,
    // and merge only when normalizeAlef=true
    const warshNoAlifMap = buildSurahsTokenizationMap(madaniCorpus, noAlifProfile);
    const warshResNoAlef = computeSahabaClustersAnalysis({
      surahs: madaniSurahs,
      surahsTokenMap: warshNoAlifMap,
      effectiveLexicalOptions: { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: false },
      activeProfile: noAlifProfile,
      effectiveNormLevel: 'L3',
    });
    const warshResWithAlef = computeSahabaClustersAnalysis({
      surahs: madaniSurahs,
      surahsTokenMap: warshNoAlifMap,
      effectiveLexicalOptions: { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: true },
      activeProfile: noAlifProfile,
      effectiveNormLevel: 'L3',
    });
    const warshAwWithHamza = searchCustomWordInClusters({
      query: 'أو',
      clustersAnalysisData: warshResNoAlef,
      activeProfile: noAlifProfile,
      effectiveLexicalOptions: { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: false },
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    const warshAwPlain = searchCustomWordInClusters({
      query: 'او',
      clustersAnalysisData: warshResNoAlef,
      activeProfile: noAlifProfile,
      effectiveLexicalOptions: { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: false },
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    const warshAwMerged = searchCustomWordInClusters({
      query: 'أو',
      clustersAnalysisData: warshResWithAlef,
      activeProfile: noAlifProfile,
      effectiveLexicalOptions: { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: true },
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    assert.ok((warshAwWithHamza?.totalOccurrences ?? 0) > 0);
    assert.ok((warshAwPlain?.totalOccurrences ?? 0) > 0);
    assert.strictEqual(
      warshAwMerged?.totalOccurrences,
      (warshAwWithHamza?.totalOccurrences ?? 0) + (warshAwPlain?.totalOccurrences ?? 0)
    );
  });

  test('5. Respects L3 vs L5, lemmatizationEnabled=false, Taa-Allah exclusion guard, and full Hafs/Warsh parity', () => {
    // Full parity across all 7 clusters in Hafs & Warsh with tokenizeSurahCorpus('L5')
    for (const [label, corpus, surahs] of [
      ['Hafs', kufiCorpus, kufiSurahs],
      ['Warsh', madaniCorpus, madaniSurahs],
    ] as const) {
      const tokenMap = buildSurahsTokenizationMap(corpus, BASELINE_STANDARD_PROFILE);
      const resL5 = computeSahabaClustersAnalysis({
        surahs,
        surahsTokenMap: tokenMap,
        effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
        activeProfile: BASELINE_STANDARD_PROFILE,
        effectiveNormLevel: 'L5',
      });

      resL5.forEach((cRes, idx) => {
        let refN = 0;
        const refSet = new Set<string>();
        for (const sNum of cRes.clusterDef.surahNumbers) {
          const toks = tokenizeSurahCorpus(corpus.find(s => s.number === sNum), 'L5');
          refN += toks.length;
          toks.forEach(t => refSet.add(t));
        }
        assert.strictEqual(cRes.totalOriginalTokens, refN, `${label} C${idx + 1} L5 N parity`);
        assert.strictEqual(cRes.uniqueOriginalWords, refSet.size, `${label} C${idx + 1} L5 V parity`);
      });
    }

    // lemmatizationEnabled: false forces L3 behavior even if UI normLevel is 'L5'
    const noLemmaProfile = makeProfileWithRules({ lemmatizationEnabled: false }, 'no_lemma');
    const yusufOnlyCorpus = [kufiCorpus.find(s => s.number === 12)!];
    const yusufSurahArr = kufiSurahs.filter(s => s.number === 12);
    const noLemmaMap = buildSurahsTokenizationMap(yusufOnlyCorpus, noLemmaProfile);
    const noLemmaRes = computeSahabaClustersAnalysis({
      surahs: yusufSurahArr,
      surahsTokenMap: noLemmaMap,
      effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
      activeProfile: noLemmaProfile,
      effectiveNormLevel: 'L5', // requested L5, but profile forbids lemmatization
    });
    const c3Entries = new Map(noLemmaRes[2].allEntries.map(e => [e.word, e.count]));
    assert.ok((c3Entries.get('والله') ?? 0) > 0, 'When lemmatizationEnabled=false, "والله" must stay separate from "الله"');

    // L5 + excludePrepositions must exclude 'تالله' instead of turning it into 'الله'
    const baselineMap = buildSurahsTokenizationMap(yusufOnlyCorpus, BASELINE_STANDARD_PROFILE);
    const l5NoPrep = computeSahabaClustersAnalysis({
      surahs: yusufSurahArr,
      surahsTokenMap: baselineMap,
      effectiveLexicalOptions: { ...DEFAULT_LEXICAL_OPTIONS, excludePrepositions: true },
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L5',
    });
    const l5All = computeSahabaClustersAnalysis({
      surahs: yusufSurahArr,
      surahsTokenMap: baselineMap,
      effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L5',
    });
    const allahCountAll = l5All[2].allEntries.find(e => e.word === 'الله')?.count ?? 0;
    const allahCountNoPrep = l5NoPrep[2].allEntries.find(e => e.word === 'الله')?.count ?? 0;
    assert.ok(allahCountNoPrep < allahCountAll, 'تالله (preposition) in Yusuf must be excluded under L5+excludePrepositions');
  });

  test('6 & 7. Target query and candidate tokens use identical wordRules-aware normalization (no forced normalizeYaa or hamza mismatch)', () => {
    const hamzaDropTaaProfile = makeProfileWithRules(
      {
        normalizeTaaMarbutaToHaaInLexical: true,
        preserveStandaloneHamzaInLexical: false,
      },
      'taa_no_hamza'
    );

    const syntheticCorpus: QuranSurahCorpus[] = [
      {
        number: 2,
        name: 'سورة اختبار',
        ayahs: [
          {
            numberInSurah: 1,
            numberInQuran: 1,
            textUthmani: 'ٱلسَّمَآءِ رَحْمَةٌ مُوسَىٰ مُوسِي عَلَىٰ عَلِيٌّ',
            textSimple: 'السماء رحمة موسى موسي على علي',
            juz: 1,
            page: 1,
          },
        ],
      },
    ];
    const syntheticSurahs = [kufiSurahs.find(s => s.number === 2)!];

    const tokenMap = buildSurahsTokenizationMap(syntheticCorpus, hamzaDropTaaProfile);
    const effOpts = resolveEffectiveLexicalOptions(
      { ...DEFAULT_LEXICAL_OPTIONS, normalizeYaa: false },
      hamzaDropTaaProfile
    );

    const clusters = computeSahabaClustersAnalysis({
      surahs: syntheticSurahs,
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: effOpts,
      activeProfile: hamzaDropTaaProfile,
      effectiveNormLevel: 'L3',
    });

    // Verify query normalization parity with candidate tokens
    const qSama = normalizeQueryOrTokenWithRules('السماء', hamzaDropTaaProfile, effOpts, 'L3', 'query');
    const qRahma = normalizeQueryOrTokenWithRules('رحمة', hamzaDropTaaProfile, effOpts, 'L3', 'query');
    assert.strictEqual(qSama.processed, 'السما', 'preserveStandaloneHamzaInLexical=false must strip ء from query too');
    assert.strictEqual(qRahma.processed, 'رحمه', 'normalizeTaaMarbutaToHaaInLexical=true must apply to query too');

    const searchSama = searchCustomWordInClusters({
      query: 'السماء',
      clustersAnalysisData: clusters,
      activeProfile: hamzaDropTaaProfile,
      effectiveLexicalOptions: effOpts,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    assert.strictEqual(searchSama?.totalOccurrences, 1);

    // When normalizeYaa=false, 'موسى' must NOT falsely match 'موسي', and 'على' must NOT falsely match 'علي'
    const searchMusaAlifMaqsura = searchCustomWordInClusters({
      query: 'موسى',
      clustersAnalysisData: clusters,
      activeProfile: hamzaDropTaaProfile,
      effectiveLexicalOptions: effOpts,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    assert.strictEqual(searchMusaAlifMaqsura?.totalOccurrences, 1);

    const searchAla = searchCustomWordInClusters({
      query: 'على',
      clustersAnalysisData: clusters,
      activeProfile: hamzaDropTaaProfile,
      effectiveLexicalOptions: effOpts,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    });
    assert.strictEqual(searchAla?.totalOccurrences, 1);

    // When ttrCalculationMode='raw' + excludeParticles, custom search denominator still uses N_filtered (matching filtered entries)
    const tokenMapFull = buildSurahsTokenizationMap([kufiCorpus.find(s => s.number === 2)!], BASELINE_STANDARD_PROFILE);
    const optsFilteredDenom = resolveEffectiveLexicalOptions(
      { ...DEFAULT_LEXICAL_OPTIONS, excludePrepositions: true, ttrCalculationMode: 'raw' },
      BASELINE_STANDARD_PROFILE
    );
    const cFull = computeSahabaClustersAnalysis({
      surahs: syntheticSurahs,
      surahsTokenMap: tokenMapFull,
      effectiveLexicalOptions: optsFilteredDenom,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L3',
    });
    const searchAllah = searchCustomWordInClusters({
      query: 'الله',
      clustersAnalysisData: cFull,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveLexicalOptions: optsFilteredDenom,
      effectiveNormLevel: 'L3',
      searchMatchMode: 'exact',
    })!;
    const expectedPct = Number(((searchAllah.perCluster[0].count / cFull[0].totalFilteredTokens) * 100).toFixed(2));
    assert.strictEqual(searchAllah.perCluster[0].percentage, expectedPct);
  });

  test('8. Strictly forbids root grouping and avoids collisions between distinct lexical words in both L3 and L5', () => {
    const rootCohortCorpus: QuranSurahCorpus[] = [
      {
        number: 2,
        name: 'اختبار المعجم',
        ayahs: [
          {
            numberInSurah: 1,
            numberInQuran: 1,
            textUthmani: 'كَتَبَ كِتَٰبٌ كَاتِبٌ مَكْتُوبٌ عِلْمٌ عَلِيمٌ يَعْلَمُونَ ٱلْعَٰلَمِينَ وَهَمَّ وَهُمْ',
            textSimple: 'كتب كتاب كاتب مكتوب علم عليم يعلمون العالمين وهم وهم',
            juz: 1,
            page: 1,
          },
        ],
      },
    ];
    const syntheticSurahs = [kufiSurahs.find(s => s.number === 2)!];
    const tokenMap = buildSurahsTokenizationMap(rootCohortCorpus, BASELINE_STANDARD_PROFILE);

    for (const normLevel of ['L3', 'L5'] as const) {
      const res = computeSahabaClustersAnalysis({
        surahs: syntheticSurahs,
        surahsTokenMap: tokenMap,
        effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
        activeProfile: BASELINE_STANDARD_PROFILE,
        effectiveNormLevel: normLevel,
      });

      // 8 distinct root-cohort derivations + ('وهم' in L3, or 'وهم'+'هم' in L5)
      const expectedUnique = normLevel === 'L3' ? 9 : 10;
      assert.strictEqual(res[0].uniqueOriginalWords, expectedUnique, `${normLevel} must keep all ${expectedUnique} lexical types distinct`);
      assert.strictEqual(res[0].uniqueFilteredWords, expectedUnique);

      // Searching 'كتب' exact must ONLY match 'كتب' (count=1), NEVER 'كتاب'/'كاتب'/'مكتوب'
      const searchKataba = searchCustomWordInClusters({
        query: 'كتب',
        clustersAnalysisData: res,
        activeProfile: BASELINE_STANDARD_PROFILE,
        effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
        effectiveNormLevel: normLevel,
        searchMatchMode: 'exact',
      });
      assert.strictEqual(searchKataba?.totalOccurrences, 1);
    }

    // In L5, unvocalized query 'وهم' matches verb 'وَهَمَّ' (count=1) without colliding with pronoun 'هم'
    const resL5 = computeSahabaClustersAnalysis({
      surahs: syntheticSurahs,
      surahsTokenMap: tokenMap,
      effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveNormLevel: 'L5',
    });
    const searchWahamma = searchCustomWordInClusters({
      query: 'وهم',
      clustersAnalysisData: resL5,
      activeProfile: BASELINE_STANDARD_PROFILE,
      effectiveLexicalOptions: DEFAULT_LEXICAL_OPTIONS,
      effectiveNormLevel: 'L5',
      searchMatchMode: 'exact',
    });
    assert.strictEqual(searchWahamma?.totalOccurrences, 1);
  });
});
