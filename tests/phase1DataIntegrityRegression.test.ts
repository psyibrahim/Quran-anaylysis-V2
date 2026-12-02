import test from 'node:test';
import assert from 'node:assert/strict';

import surahsData from '../src/data/surahs.json';
import letterStatsData from '../src/data/letterStats.json';
import macroStatsData from '../src/data/macroStats.json';
import quranCorpusData from '../src/data/quranCorpus.json';

import surahsMadaniData from '../src/data/madani/surahs_madani.json';
import letterStatsMadaniData from '../src/data/madani/letterStats_madani.json';
import macroStatsMadaniData from '../src/data/madani/macroStats_madani.json';
import quranCorpusMadaniData from '../src/data/madani/quranCorpus_madani.json';

import {
  LetterStatsData,
  MacroStatsData,
  MushafType,
  QuranSurahCorpus,
  SurahData
} from '../src/types';
import {
  ARABIC_PHONETIC_PROFILES,
  analyzeSurahTajweed,
  calculatePhoneticStats,
  isExpectedMuqattaatOpeningWord,
  normalizeMuqattaatSkeleton
} from '../src/utils/phonetics';
import {
  BASELINE_STANDARD_PROFILE,
  BUILT_IN_PROFILES,
  INDEPENDENT_HAMZA_PROFILE,
  getTerminalCategories
} from '../src/utils/statisticalStandardsEngine';

const DOTLESS_RASAM_PROFILE = BUILT_IN_PROFILES.find(p => p.id === 'preset_dotless_categories')!;
import { getEffectiveSurahsAndStats } from '../src/utils/statisticalStandardsIntegration';
import {
  calculateCompositeSimilarity,
  calculatePhoneticSimilarity,
  calculateVocabularySimilarity,
  getClosestSurahsByCriterion,
  SimilarityCriterionId
} from '../src/utils/similarityMetrics';
import { computeSimilarityMatrix, extractSurahFeatures } from '../src/utils/similarityMatrixEngine';
import { computeHawameemReport } from '../src/utils/hawameemData';
import { SAHABA_CLUSTERS, computeClusterStats } from '../src/data/sahabaClusters';
import { SCATTER_METRICS, getSurahMetricValue } from '../src/utils/scatterMetrics';
import { StatisticalStandardProfile } from '../src/types/statisticalStandards';

const kufiSurahs = surahsData as SurahData[];
const kufiLetterStats = letterStatsData as LetterStatsData;
const kufiMacroStats = macroStatsData as MacroStatsData;
const kufiCorpus = quranCorpusData as QuranSurahCorpus[];

const madaniSurahs = surahsMadaniData as SurahData[];
const madaniLetterStats = letterStatsMadaniData as LetterStatsData;
const madaniMacroStats = macroStatsMadaniData as MacroStatsData;
const madaniCorpus = quranCorpusMadaniData as QuranSurahCorpus[];

const MUQATTAAT_SURAHS = [
  2, 3, 7, 10, 11, 12, 13, 14, 15, 19, 20, 26, 27, 28, 29, 30, 31, 32, 36, 38,
  40, 41, 42, 43, 44, 45, 46, 50, 68
];

test('Phase 1 Regression Suite: Data & Calculation Integrity', async (t) => {
  // =========================================================================
  // Task 1: Phonetic Radar — No Silent Dropping, Full Denominator, Explicit Unclassified Breakdown
  // =========================================================================
  await t.test('Task 1: Phonetic stats preserve full statistical denominator across all 8 presets & both Mushafs', () => {
    const datasets: Array<{
      mushaf: MushafType;
      corpus: QuranSurahCorpus[];
      surahs: SurahData[];
      letterStats: LetterStatsData;
      macroStats: MacroStatsData;
    }> = [
      {
        mushaf: 'kufi',
        corpus: kufiCorpus,
        surahs: kufiSurahs,
        letterStats: kufiLetterStats,
        macroStats: kufiMacroStats
      },
      {
        mushaf: 'madani',
        corpus: madaniCorpus,
        surahs: madaniSurahs,
        letterStats: madaniLetterStats,
        macroStats: madaniMacroStats
      }
    ];

    assert.ok(ARABIC_PHONETIC_PROFILES['ء'], 'Standalone Hamza (ء) must have explicit phonetic profile');
    assert.equal(ARABIC_PHONETIC_PROFILES['ء'].generalMakhraj, 'حلق');
    assert.equal(ARABIC_PHONETIC_PROFILES['ء'].voice, 'جهر');
    assert.equal(ARABIC_PHONETIC_PROFILES['ء'].strength, 'شدة');

    for (const ds of datasets) {
      for (const profile of BUILT_IN_PROFILES) {
        const effective = getEffectiveSurahsAndStats(
          ds.corpus,
          ds.surahs,
          ds.letterStats,
          profile,
          ds.mushaf,
          ds.macroStats
        );

        const globalCounts: Record<string, number> = {};
        Object.entries(effective.letterStats.globalStats).forEach(([sym, stat]) => {
          globalCounts[sym] = stat.totalOccurrences || 0;
        });
        const expectedTotal = Object.values(globalCounts).reduce((a, b) => a + b, 0);
        const phonetics = calculatePhoneticStats(globalCounts);

        assert.equal(
          phonetics.totalLetters,
          expectedTotal,
          `${ds.mushaf}/${profile.id}: totalLetters must equal sum of all plainCounts (${expectedTotal}), got ${phonetics.totalLetters}`
        );
        assert.equal(
          phonetics.classifiedLetters + phonetics.unclassifiedLetters,
          phonetics.totalLetters,
          `${ds.mushaf}/${profile.id}: classified + unclassified must equal totalLetters`
        );
        assert.ok(
          Math.abs(phonetics.classifiedCoveragePercentage + phonetics.unclassifiedPercentage - 100) <= 0.05,
          `${ds.mushaf}/${profile.id}: classified% + unclassified% must sum to 100%`
        );

        // Halq + Lisan + Shafatan + Jawf must equal classified coverage % (not 100% if unclassified > 0)
        const makharijPctSum =
          phonetics.makharij.halq.percentage +
          phonetics.makharij.lisan.percentage +
          phonetics.makharij.shafatan.percentage +
          phonetics.makharij.jawf.percentage;
        const makharijCountSum =
          phonetics.makharij.halq.count +
          phonetics.makharij.lisan.count +
          phonetics.makharij.shafatan.count +
          phonetics.makharij.jawf.count;

        assert.equal(makharijCountSum, phonetics.classifiedLetters);
        assert.ok(
          Math.abs(makharijPctSum - phonetics.classifiedCoveragePercentage) <= 0.1,
          `${ds.mushaf}/${profile.id}: makharij% sum (${makharijPctSum}) must match classifiedCoveragePercentage (${phonetics.classifiedCoveragePercentage})`
        );

        if (profile.id === 'preset_baseline_28' || profile.id === 'preset_unified_alif_family') {
          assert.equal(phonetics.unclassifiedLetters, 0);
          assert.equal(phonetics.unclassifiedBreakdown.length, 0);
        }

        if (profile.id === 'preset_independent_hamza_29' || profile.id === 'preset_hamza_by_seat') {
          assert.equal(
            phonetics.unclassifiedLetters,
            0,
            `${ds.mushaf}/${profile.id}: standalone ء must be classified, expected 0 unclassified`
          );
        }

        if (profile.id === 'preset_dotless_categories') {
          const symbols = phonetics.unclassifiedBreakdown.map(u => u.symbol);
          for (const expectedSym of ['ٮ', 'ڡ', 'لا', 'ى']) {
            assert.ok(
              symbols.includes(expectedSym),
              `${ds.mushaf}/preset_dotless_categories must expose unclassified symbol ${expectedSym}`
            );
          }
          assert.ok(phonetics.unclassifiedLetters > 60000);
        }
      }
    }

    // Synthetic unmapped custom symbol must appear cleanly in denominator and breakdown
    const customStats = calculatePhoneticStats({ 'ا': 50, 'ب': 30, '٭': 20 });
    assert.equal(customStats.totalLetters, 100);
    assert.equal(customStats.classifiedLetters, 80);
    assert.equal(customStats.unclassifiedLetters, 20);
    assert.equal(customStats.classifiedCoveragePercentage, 80);
    assert.equal(customStats.unclassifiedPercentage, 20);
    assert.equal(customStats.unclassifiedBreakdown[0].symbol, '٭');
    assert.equal(customStats.unclassifiedBreakdown[0].count, 20);
  });

  // =========================================================================
  // Task 2: Muqatta'at & Riwayah Guard — Explicit Hafs, Warsh Blocked, No Silent Default
  // =========================================================================
  await t.test('Task 2: Muqattaat detection works with explicit Hafs, blocks Warsh, and rejects missing Riwayah identity', () => {
    const normalizeWs = (s: string) => s.trim().split(/\s+/).filter(Boolean);

    // Explicitly verify Surah Ash-Shura (42) in Kufi (Hafs) with explicit identity
    const kufi42 = kufiCorpus.find(s => s.number === 42)!;
    const madani42 = madaniCorpus.find(s => s.number === 42)!;
    const analysisKufi42 = analyzeSurahTajweed(kufi42.ayahs, 42, { riwayah: 'hafs' });
    const analysisKufi42ByMushaf = analyzeSurahTajweed(kufi42.ayahs, 42, { mushaf: 'kufi' });

    assert.equal(analysisKufi42.isSupported, true);
    assert.equal(analysisKufi42.riwayah, 'hafs');
    assert.equal(analysisKufi42ByMushaf.isSupported, true);
    assert.equal(analysisKufi42ByMushaf.allEvents.length, analysisKufi42.allEvents.length);

    const kufi42HarfiLazim = analysisKufi42.allEvents.filter(e => e.nameArabic === 'مد لازم حرفي');
    const kufi42HarfiTabii = analysisKufi42.allEvents.filter(e => e.nameArabic === 'مد طبيعي حرفي (حي طهر)');

    assert.deepEqual(
      kufi42HarfiLazim.map(e => `${e.verseNumber}:${e.letter}`),
      ['1:م', '2:ع', '2:س', '2:ق'],
      'Explicit Hafs S42 must detect م in ayah 1 and ع، س، ق in ayah 2'
    );
    assert.deepEqual(
      kufi42HarfiTabii.map(e => `${e.verseNumber}:${e.letter}`),
      ['1:ح'],
      'Explicit Hafs S42 must detect ح in ayah 1'
    );

    // Warsh (warsh / madani) must NEVER run Hafs Tajweed rules
    for (const warshOpts of [{ riwayah: 'warsh' as const }, { mushaf: 'madani' as const }]) {
      const analysisMadani42 = analyzeSurahTajweed(madani42.ayahs, 42, warshOpts);
      assert.equal(analysisMadani42.isSupported, false, 'Warsh must not run Hafs Tajweed engine');
      assert.equal(analysisMadani42.riwayah, 'warsh');
      assert.equal(analysisMadani42.allEvents.length, 0);
      assert.equal(analysisMadani42.madd.total, 0);
      assert.ok(analysisMadani42.unsupportedReason && analysisMadani42.unsupportedReason.includes('ورش'));
    }

    // Absence of Riwayah identity must NEVER silently default to Hafs
    for (const missingCall of [
      () => analyzeSurahTajweed(kufi42.ayahs, 42),
      () => analyzeSurahTajweed(kufi42.ayahs, 42, {}),
      () => analyzeSurahTajweed(kufi42.ayahs, 42, { riwayah: undefined }),
      () => analyzeSurahTajweed(kufi42.ayahs, 42, { riwayah: '' }),
      () => analyzeSurahTajweed(kufi42.ayahs, 42, { riwayah: 'unspecified' }),
      () => analyzeSurahTajweed(madani42.ayahs, 42)
    ]) {
      const missingRes = missingCall();
      assert.equal(missingRes.isSupported, false, 'Missing or unspecified riwayah must not default to Hafs');
      assert.equal(missingRes.riwayah, 'unspecified');
      assert.equal(missingRes.allEvents.length, 0);
      assert.equal(missingRes.madd.total, 0);
      assert.ok(missingRes.unsupportedReason);
    }

    // Verify all 29 Muqatta'at surahs: Hafs detects Harfi Madd, Warsh remains blocked, skeleton parity holds
    for (const surahNum of MUQATTAAT_SURAHS) {
      const sKufi = kufiCorpus.find(s => s.number === surahNum)!;
      const sMadani = madaniCorpus.find(s => s.number === surahNum)!;
      const aKufi = analyzeSurahTajweed(sKufi.ayahs, surahNum, { riwayah: 'hafs' });
      const aMadani = analyzeSurahTajweed(sMadani.ayahs, surahNum, { riwayah: 'warsh' });

      assert.equal(aKufi.isSupported, true);
      const kufiLazim = aKufi.allEvents.filter(e => e.nameArabic === 'مد لازم حرفي');
      const kufiTabii = aKufi.allEvents.filter(e => e.nameArabic === 'مد طبيعي حرفي (حي طهر)');
      assert.ok(
        kufiLazim.length + kufiTabii.length > 0,
        `Kufi Surah ${surahNum} must detect at least 1 Muqattaat Madd event`
      );

      assert.equal(aMadani.isSupported, false, `Warsh Surah ${surahNum} must not run Hafs rules`);
      assert.equal(aMadani.allEvents.length, 0);

      // Opening word skeleton matches across both corpora
      const firstKufiWord = normalizeWs(sKufi.ayahs[0].textUthmani || '')[0];
      const firstMadaniWord = normalizeWs(sMadani.ayahs[0].textUthmani || '')[0];
      assert.equal(
        normalizeMuqattaatSkeleton(firstKufiWord),
        normalizeMuqattaatSkeleton(firstMadaniWord),
        `Surah ${surahNum} opening skeleton parity`
      );
      assert.equal(isExpectedMuqattaatOpeningWord(surahNum, 1, 0, firstKufiWord), true);
      assert.equal(isExpectedMuqattaatOpeningWord(surahNum, 1, 0, firstMadaniWord), true);
    }

    // Structural Ash-Shura (42) Madani merged ayah 1 word index 1 (عسق) recognition
    const madani42Words = normalizeWs(madani42.ayahs[0].textUthmani || '');
    assert.equal(isExpectedMuqattaatOpeningWord(42, 1, 1, madani42Words[1]), true);

    // Negative checks: non-Muqatta'at surahs in Hafs must not emit Harfi events, and Warsh stays blocked
    for (const nonMuqSurah of [1, 4, 18, 112]) {
      const sK = kufiCorpus.find(s => s.number === nonMuqSurah)!;
      const sM = madaniCorpus.find(s => s.number === nonMuqSurah)!;
      const resK = analyzeSurahTajweed(sK.ayahs, nonMuqSurah, { riwayah: 'hafs' });
      assert.equal(resK.isSupported, true);
      assert.equal(resK.allEvents.filter(e => e.nameArabic.includes('حرفي')).length, 0);

      const resM = analyzeSurahTajweed(sM.ayahs, nonMuqSurah, { mushaf: 'madani' });
      assert.equal(resM.isSupported, false);
      assert.equal(resM.allEvents.length, 0);
    }

    // Wrong verse / wrong word index inside Surah 42 or 2 must return false
    assert.equal(isExpectedMuqattaatOpeningWord(42, 3, 0, 'عٓسٓقٓ'), false);
    assert.equal(isExpectedMuqattaatOpeningWord(42, 1, 2, 'عٓسٓقٓ'), false);
    assert.equal(isExpectedMuqattaatOpeningWord(2, 2, 0, 'الٓمٓ'), false);
    assert.equal(isExpectedMuqattaatOpeningWord(2, 1, 0, 'ذَٰلِكَ'), false);
  });

  // =========================================================================
  // Task 3: Similarity Matrix — Exact Parity Across All Layers, Profiles & Mushafs
  // =========================================================================
  await t.test('Task 3: Similarity matrix matches reference pairwise functions across criteria, standards & Mushafs', () => {
    const wawCliticsProfile: StatisticalStandardProfile = {
      ...BASELINE_STANDARD_PROFILE,
      id: 'test_waw_conjunction',
      name: 'اختبار فصل الواو',
      wordRules: {
        ...BASELINE_STANDARD_PROFILE.wordRules,
        tokenizationStrategy: 'waw_conjunction'
      }
    };
    const morphCliticsProfile: StatisticalStandardProfile = {
      ...BASELINE_STANDARD_PROFILE,
      id: 'test_morphological_clitics',
      name: 'اختبار فصل اللواصق',
      wordRules: {
        ...BASELINE_STANDARD_PROFILE.wordRules,
        tokenizationStrategy: 'morphological_clitics'
      }
    };

    const criteriaToVerify: SimilarityCriterionId[] = [
      'letters',
      'phonetics',
      'verse_endings',
      'diacritics',
      'cadence',
      'vocabulary',
      'composite'
    ];

    const scenarios: Array<{
      mushaf: MushafType;
      corpus: QuranSurahCorpus[];
      surahs: SurahData[];
      letterStats: LetterStatsData;
      macroStats: MacroStatsData;
      profile: StatisticalStandardProfile;
    }> = [
      {
        mushaf: 'kufi',
        corpus: kufiCorpus,
        surahs: kufiSurahs,
        letterStats: kufiLetterStats,
        macroStats: kufiMacroStats,
        profile: BASELINE_STANDARD_PROFILE
      },
      {
        mushaf: 'kufi',
        corpus: kufiCorpus,
        surahs: kufiSurahs,
        letterStats: kufiLetterStats,
        macroStats: kufiMacroStats,
        profile: DOTLESS_RASAM_PROFILE
      },
      {
        mushaf: 'kufi',
        corpus: kufiCorpus,
        surahs: kufiSurahs,
        letterStats: kufiLetterStats,
        macroStats: kufiMacroStats,
        profile: wawCliticsProfile
      },
      {
        mushaf: 'kufi',
        corpus: kufiCorpus,
        surahs: kufiSurahs,
        letterStats: kufiLetterStats,
        macroStats: kufiMacroStats,
        profile: morphCliticsProfile
      },
      {
        mushaf: 'madani',
        corpus: madaniCorpus,
        surahs: madaniSurahs,
        letterStats: madaniLetterStats,
        macroStats: madaniMacroStats,
        profile: INDEPENDENT_HAMZA_PROFILE
      },
      {
        mushaf: 'madani',
        corpus: madaniCorpus,
        surahs: madaniSurahs,
        letterStats: madaniLetterStats,
        macroStats: madaniMacroStats,
        profile: morphCliticsProfile
      }
    ];

    // Check WeakMap cache isolation on same surahs array reference with different profiles
    const sharedArray = kufiSurahs;
    const baseVocabMat = computeSimilarityMatrix('vocabulary', sharedArray, undefined, undefined, BASELINE_STANDARD_PROFILE, 'kufi');
    const morphVocabMat = computeSimilarityMatrix('vocabulary', sharedArray, undefined, undefined, morphCliticsProfile, 'kufi');
    assert.notEqual(
      baseVocabMat[0][1],
      morphVocabMat[0][1],
      'Same surahs array with different wordRules must NOT collide in WeakMap cache'
    );

    const samplePairs: Array<[number, number]> = [
      [0, 1],    // S1 vs S2
      [39, 40],  // S40 vs S41
      [111, 112] // S112 vs S113
    ];

    for (const sc of scenarios) {
      const effective = getEffectiveSurahsAndStats(
        sc.corpus,
        sc.surahs,
        sc.letterStats,
        sc.profile,
        sc.mushaf,
        sc.macroStats
      );
      const categorySymbols = getTerminalCategories(sc.profile).map(c => c.symbol);
      const features = extractSurahFeatures(effective.surahs, sc.profile, sc.mushaf);

      for (const criterion of criteriaToVerify) {
        const mat = computeSimilarityMatrix(
          criterion,
          effective.surahs,
          effective.similarityMatrix,
          features,
          sc.profile,
          sc.mushaf
        );

        // Compare against getClosestSurahsByCriterion for Surah 1 & Surah 40
        for (const anchorIdx of [0, 39]) {
          const anchor = effective.surahs[anchorIdx];
          const closest = getClosestSurahsByCriterion(anchor, effective.surahs, criterion, {
            limit: 113,
            similarityMatrix: criterion === 'letters' ? mat : effective.similarityMatrix,
            categorySymbols,
            mushaf: sc.mushaf,
            profile: sc.profile
          });
          for (const item of closest) {
            if (item.isValid === false) continue;
            const j = effective.surahs.findIndex(s => s.number === item.surah.number);
            const rawVal = mat[anchorIdx][j];
            const matPct = criterion === 'letters'
              ? Number((rawVal * 100).toFixed(1))
              : Number(rawVal.toFixed(1));
            assert.ok(
              Math.abs(matPct - item.similarity) <= 0.15,
              `${sc.mushaf}/${sc.profile.id}/${criterion} S${anchor.number}-S${item.surah.number}: matrix% (${matPct}) must match reference (${item.similarity})`
            );
          }
        }

        // Direct formula parity checks on sample pairs for phonetics, vocabulary, composite
        if (criterion === 'vocabulary') {
          for (const [i, j] of samplePairs) {
            const direct = calculateVocabularySimilarity(
              effective.surahs[i],
              effective.surahs[j],
              { mushaf: sc.mushaf, profile: sc.profile }
            ).similarity;
            assert.ok(Math.abs(mat[i][j] - direct) <= 0.05);
          }
        }
        if (criterion === 'phonetics') {
          for (const [i, j] of samplePairs) {
            const direct = calculatePhoneticSimilarity(effective.surahs[i], effective.surahs[j]).similarity;
            assert.ok(Math.abs(mat[i][j] - direct) <= 0.05);
          }
        }
        if (criterion === 'composite') {
          for (const [i, j] of samplePairs) {
            const direct = calculateCompositeSimilarity(
              effective.surahs[i],
              effective.surahs[j],
              effective.surahs,
              categorySymbols,
              { mushaf: sc.mushaf, profile: sc.profile }
            );
            assert.ok(Math.abs(mat[i][j] - direct) <= 0.15);
          }
        }
      }
    }
  });

  // =========================================================================
  // Task 4: Dynamic Calculations & Absence of Kufi Hardcoded Fallbacks
  // =========================================================================
  await t.test('Task 4: Hawameem, Sahaba clusters, and Scatter reference lines derive dynamically', () => {
    // Hawameem: Kufi vs Madani vs empty fallback (must be 0, never 326048/4138/26732)
    const hawKufi = computeHawameemReport(kufiSurahs, kufiLetterStats);
    const hawMadani = computeHawameemReport(madaniSurahs, madaniLetterStats);
    assert.notEqual(hawKufi.quranGlobalHaPlusMeemPct, 0);
    assert.notEqual(hawMadani.totalHawameemLetters, hawKufi.totalHawameemLetters);

    const hawEmpty = computeHawameemReport([], { letters: [], letterNames: {}, globalStats: {} });
    assert.equal(hawEmpty.quranGlobalHaPct, 0);
    assert.equal(hawEmpty.quranGlobalMeemPct, 0);
    assert.equal(hawEmpty.quranGlobalHaPlusMeemPct, 0);

    // Dotless preset on Hawameem: deviations & 7x7 matrix must reflect active terminal categories, not hardcoded 28
    const effDotlessKufi = getEffectiveSurahsAndStats(
      kufiCorpus,
      kufiSurahs,
      kufiLetterStats,
      DOTLESS_RASAM_PROFILE,
      'kufi',
      kufiMacroStats
    );
    const hawDotless = computeHawameemReport(effDotlessKufi.surahs, effDotlessKufi.letterStats);
    assert.equal(
      Object.keys(hawDotless.hawameemLettersStats[0].letterDeviations).length,
      effDotlessKufi.letterStats.letters.length,
      `Hawameem letter deviations must match active ${effDotlessKufi.letterStats.letters.length} categories`
    );

    // Sahaba Clusters: Kufi vs Madani vs empty (must be 0%, never fallback to 6236/77797/323015)
    const c7Kufi = computeClusterStats(SAHABA_CLUSTERS[6], kufiSurahs, undefined, 'kufi', BASELINE_STANDARD_PROFILE);
    const c7Madani = computeClusterStats(SAHABA_CLUSTERS[6], madaniSurahs, undefined, 'madani', BASELINE_STANDARD_PROFILE);
    assert.notEqual(c7Kufi.totalAyahs, c7Madani.totalAyahs);

    const emptyCluster = computeClusterStats(SAHABA_CLUSTERS[6], [], undefined, 'kufi', BASELINE_STANDARD_PROFILE);
    assert.equal(emptyCluster.percentageOfQuranAyahs, 0);
    assert.equal(emptyCluster.percentageOfQuranWords, 0);
    assert.equal(emptyCluster.percentageOfQuranChars, 0);

    // Scatter reference lines respond dynamically to active corpus context
    const madaniMeanAyahs = madaniSurahs.reduce((s, x) => s + x.totalAyahs, 0) / madaniSurahs.length;
    const madaniMeanWords = madaniSurahs.reduce((s, x) => s + x.totalWords, 0) / madaniSurahs.length;
    const madaniRefs = SCATTER_METRICS.totalAyahs.getReferenceLines!(madaniMeanWords, 234, {
      meanAyahs: madaniMeanAyahs,
      totalAyahs: madaniSurahs.reduce((s, x) => s + x.totalAyahs, 0),
      totalSurahs: madaniSurahs.length
    });
    assert.equal(madaniRefs[0].value, Number(madaniMeanAyahs.toFixed(1)));
    assert.ok(madaniRefs[0].description.includes('6,214') || madaniRefs[0].description.includes('6214'));

    // Empty/no context returns empty reference lines for corpus-dependent metrics
    assert.deepEqual(SCATTER_METRICS.totalAyahs.getReferenceLines!(1, 1), []);
    assert.ok(Number.isFinite(getSurahMetricValue(madaniSurahs[0], 'ratioToMean', { meanWords: madaniMeanWords, medianWords: 200 })));
  });
});
