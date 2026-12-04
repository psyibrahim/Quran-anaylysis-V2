import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { QuranSurahCorpus, SurahData, LetterGlobalStats } from '../src/types';
import { analyzeSurahPhoneticUnits } from '../src/utils/phoneticUnits';
import {
  clearHafsCorpusPhoneticComparisonCache,
  getOrComputeHafsCorpusPhoneticSummary,
} from '../src/utils/phoneticUnitsAdapter';
import {
  BAYNIYYAH_CONSONANTS,
  HALQ_CONSONANTS,
  HAMS_CONSONANTS,
  INFITAH_CONSONANTS,
  ISTIFAL_CONSONANTS,
  ISTIILA_CONSONANTS,
  ITBAQ_CONSONANTS,
  JAHR_CONSONANTS,
  LISAN_CONSONANTS,
  OPERATIONAL_CONSONANTS_28,
  QALQALAH_INTRINSIC_CONSONANTS,
  RAKHAWAH_CONSONANTS,
  SAFEER_CONSONANTS,
  SHAFATAN_CONSONANTS,
  SHIDDAH_CONSONANTS,
  buildPhoneticRadarAndMakharijAnalysis,
} from '../src/utils/phoneticRadarAdapter';
import { calculatePhoneticStats } from '../src/utils/phonetics';
import { calculatePhoneticSimilarity } from '../src/utils/similarityMetrics';
import { extractSurahFeatures } from '../src/utils/similarityMatrixEngine';
import { BUILT_IN_PROFILES } from '../src/utils/statisticalStandardsEngine';
import { getEffectiveSurahsAndStats } from '../src/utils/statisticalStandardsIntegration';

function loadJson<T>(relPath: string): T {
  const fullPath = path.resolve(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

const rawCorpus = loadJson<any>('src/data/quranCorpus.json');
const HAFS_CORPUS: QuranSurahCorpus[] = Array.isArray(rawCorpus)
  ? rawCorpus
  : rawCorpus.surahs;
const HAFS_SURAHS = loadJson<SurahData[]>('src/data/surahs_fatihah.json');
const HAFS_LETTER_STATS = loadJson<{ globalStats: Record<string, LetterGlobalStats> }>(
  'src/data/letterStats_fatihah.json'
);
const MADANI_SURAHS = loadJson<SurahData[]>('src/data/madani/surahs_madani.json');

function getSurahAyahs(surahNumber: number) {
  const found = HAFS_CORPUS.find((s) => s.number === surahNumber);
  assert.ok(found, `Surah ${surahNumber} must exist in Hafs corpus`);
  return found.ayahs;
}

test('1. Closed 28-consonant inventory and strictly disjoint trait/makhraj partitions', () => {
  assert.equal(OPERATIONAL_CONSONANTS_28.length, 28);
  assert.equal(OPERATIONAL_CONSONANTS_28.includes('ا' as any), false);

  const checkPartition = (label: string, groups: ReadonlyArray<readonly string[]>) => {
    const combined = groups.flat();
    const unique = new Set(combined);
    assert.equal(combined.length, 28, `${label}: combined count must equal 28`);
    assert.equal(unique.size, 28, `${label}: must contain no duplicates`);
    for (const c of OPERATIONAL_CONSONANTS_28) {
      assert.ok(unique.has(c), `${label}: missing operational consonant ${c}`);
    }
  };

  assert.equal(SHIDDAH_CONSONANTS.length, 8);
  assert.equal(BAYNIYYAH_CONSONANTS.length, 5);
  assert.equal(RAKHAWAH_CONSONANTS.length, 15);
  checkPartition('Strength', [SHIDDAH_CONSONANTS, BAYNIYYAH_CONSONANTS, RAKHAWAH_CONSONANTS]);

  assert.equal(HAMS_CONSONANTS.length, 10);
  assert.equal(JAHR_CONSONANTS.length, 18);
  checkPartition('Voice', [HAMS_CONSONANTS, JAHR_CONSONANTS]);

  assert.equal(ISTIILA_CONSONANTS.length, 7);
  assert.equal(ISTIFAL_CONSONANTS.length, 21);
  checkPartition('Elevation', [ISTIILA_CONSONANTS, ISTIFAL_CONSONANTS]);

  assert.equal(ITBAQ_CONSONANTS.length, 4);
  assert.equal(INFITAH_CONSONANTS.length, 24);
  checkPartition('Occlusion', [ITBAQ_CONSONANTS, INFITAH_CONSONANTS]);

  assert.equal(HALQ_CONSONANTS.length, 6);
  assert.equal(LISAN_CONSONANTS.length, 18);
  assert.equal(SHAFATAN_CONSONANTS.length, 4);
  checkPartition('Makharij consonants', [HALQ_CONSONANTS, LISAN_CONSONANTS, SHAFATAN_CONSONANTS]);

  assert.equal(SAFEER_CONSONANTS.length, 3);
  assert.equal(QALQALAH_INTRINSIC_CONSONANTS.length, 5);
});

test('2. 114-surah aggregation parity with individual surahs + shared cache reuse', () => {
  clearHafsCorpusPhoneticComparisonCache();

  for (const [radarPauseMode, pauseMode] of [
    ['verse_endings', 'waqf'],
    ['continuous', 'wasl'],
  ] as const) {
    // First call via Radar Adapter populates shared cache
    const model = buildPhoneticRadarAndMakharijAnalysis({
      surahNumber: 1,
      hafsCorpus: HAFS_CORPUS,
      riwayah: 'hafs',
      radarPauseMode,
    });
    assert.equal(model.isSupported, true);
    assert.ok(model.quranAverage);

    // Second call via Tab 3 summary helper must hit exact cached object immediately
    const t0 = performance.now();
    const cachedSummary = getOrComputeHafsCorpusPhoneticSummary(HAFS_CORPUS, {
      riwayah: 'hafs',
      radarPauseMode,
    });
    const elapsedMs = performance.now() - t0;
    assert.ok(elapsedMs < 5, `Expected cached lookup < 5ms, got ${elapsedMs}ms`);
    assert.equal(cachedSummary.isAvailable, true);
    assert.equal(cachedSummary.totalSurahsAnalyzed, 114);

    // Compute exact sum from all 114 surahs individually
    const expectedCons: Record<string, number> = {};
    let expectedWaslRealized = 0;
    let expectedLV = 0;
    let expectedLeenW = 0;
    let expectedLeenY = 0;
    let expectedWords = 0;
    let expectedEmitted = 0;

    for (const s of HAFS_CORPUS) {
      const r = analyzeSurahPhoneticUnits(s.ayahs, s.number, {
        riwayah: 'hafs',
        pauseMode,
        startMode: 'ibtida',
        excludeMuqattaat: true,
      });
      expectedWords += r.totalWordsProcessed;
      expectedEmitted += r.summary.totalUnitsEmitted;
      expectedWaslRealized += r.summary.byKind.hamzat_wasl_realized;
      expectedLV += r.summary.byKind.long_vowel;
      expectedLeenW += r.summary.leenCounts['و'] || 0;
      expectedLeenY += r.summary.leenCounts['ي'] || 0;
      for (const [k, v] of Object.entries(r.summary.consonantCounts)) {
        expectedCons[k] = (expectedCons[k] || 0) + v;
      }
    }

    assert.deepEqual(cachedSummary.consonantCounts, expectedCons);
    assert.equal(model.quranAverage.denominators.totalWordsProcessed, expectedWords);
    assert.equal(model.quranAverage.denominators.totalUnitsEmitted, expectedEmitted);
    assert.equal(model.quranAverage.hamzaBreakdown.hamzatWaslRealizedCount, expectedWaslRealized);
    assert.equal(
      model.quranAverage.hamzaBreakdown.effectiveHamzaCount,
      (expectedCons['ء'] || 0) + expectedWaslRealized
    );
    assert.equal(model.quranAverage.makharij.jawf.count, expectedLV);
    assert.equal(model.quranAverage.separateIndicators.leen.waw, expectedLeenW);
    assert.equal(model.quranAverage.separateIndicators.leen.yaa, expectedLeenY);
    assert.equal(model.quranAverage.coverage.unmappedConsonantsCount, 0);
  }
});

test('3. Exact 100% closure on traits and exclusive makharij and zero double counting', () => {
  const testSurahs = [1, 2, 18, 75, 101, 104, 108, 112];

  for (const radarPauseMode of ['verse_endings', 'continuous'] as const) {
    for (const surahNumber of testSurahs) {
      const model = buildPhoneticRadarAndMakharijAnalysis({
        surahNumber,
        hafsCorpus: HAFS_CORPUS,
        riwayah: 'hafs',
        radarPauseMode,
      });
      assert.equal(model.isSupported, true);
      assert.ok(model.surah && model.quranAverage);

      for (const [label, side] of [
        [`surah-${surahNumber}-${radarPauseMode}`, model.surah],
        [`quran-${surahNumber}-${radarPauseMode}`, model.quranAverage],
      ] as const) {
        const dCons = side.denominators.consonantUnits;
        const dMakh = side.denominators.makharijUnits;

        // No double counting between consonant, long_vowel, leen, hamzat_wasl_realized
        assert.equal(
          dCons,
          side.denominators.engineConsonantUnits + side.hamzaBreakdown.hamzatWaslRealizedCount,
          `${label}: D_cons must equal engine consonants + hamzat_wasl_realized`
        );
        assert.equal(
          dMakh,
          dCons + side.makharij.jawf.count + side.separateIndicators.leen.total,
          `${label}: D_makharij must equal D_cons + jawf + leen`
        );
        assert.equal(side.coverage.unmappedConsonantsCount, 0, `${label}: zero unmapped consonants`);

        // 100% strength closure
        const strength = side.traits.strength;
        assert.equal(
          strength.shiddah.count + strength.bayniyyah.count + strength.rakhawah.count,
          dCons,
          `${label}: strength integer closure`
        );
        assert.ok(
          Math.abs(
            strength.shiddah.exactPercentage +
              strength.bayniyyah.exactPercentage +
              strength.rakhawah.exactPercentage -
              100
          ) < 1e-9,
          `${label}: strength exact 100% closure`
        );

        // 100% voice closure
        const voice = side.traits.voice;
        assert.equal(voice.hams.count + voice.jahr.count, dCons, `${label}: voice integer closure`);
        assert.ok(
          Math.abs(voice.hams.exactPercentage + voice.jahr.exactPercentage - 100) < 1e-9,
          `${label}: voice exact 100% closure`
        );

        // 100% elevation & occlusion closures
        assert.equal(
          side.traits.elevation.istiila.count + side.traits.elevation.istifal.count,
          dCons
        );
        assert.equal(
          side.traits.occlusion.itbaq.count + side.traits.occlusion.infitah.count,
          dCons
        );

        // 100% exclusive 4-makharij closure (Khayshoom NOT subtracted & NOT added)
        const m = side.makharij;
        assert.equal(
          m.jawf.count + m.halq.count + m.lisan.count + m.shafatan.count,
          dMakh,
          `${label}: exclusive 4 makharij integer closure`
        );
        assert.ok(
          Math.abs(
            m.jawf.exactPercentage +
              m.halq.exactPercentage +
              m.lisan.exactPercentage +
              m.shafatan.exactPercentage -
              100
          ) < 1e-9,
          `${label}: exclusive 4 makharij exact 100% closure`
        );

        // Verify Leen allocation into Lisan and Shafatan
        assert.equal(m.lisan.count, m.lisan.consonantsCount + side.separateIndicators.leen.yaa);
        assert.equal(
          m.shafatan.count,
          m.shafatan.consonantsCount + side.separateIndicators.leen.waw
        );
        assert.equal(side.separateIndicators.khayshoom.isNonExclusive, true);
      }

      assert.equal(model.radarAxes.length, 8);
      assert.equal(model.makharijBars.length, 4);
    }
  }
});

test('4. hamzat_wasl_realized merges into hamza/halq only in adapter without mutating raw engine', () => {
  const rawWaqf = analyzeSurahPhoneticUnits(getSurahAyahs(1), 1, {
    riwayah: 'hafs',
    pauseMode: 'waqf',
    startMode: 'ibtida',
    excludeMuqattaat: true,
  });
  const waqfModel = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const waslModel = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });

  // Raw engine consonantCounts['ء'] must remain 3 (excluding hamzat_wasl_realized)
  assert.equal(rawWaqf.summary.consonantCounts['ء'], 3);
  assert.equal(rawWaqf.summary.byKind.hamzat_wasl_realized, 3);

  assert.ok(waqfModel.surah && waslModel.surah);
  assert.equal(waqfModel.surah.hamzaBreakdown.standaloneAndChairCount, 3);
  assert.equal(waqfModel.surah.hamzaBreakdown.hamzatWaslRealizedCount, 3);
  assert.equal(waqfModel.surah.hamzaBreakdown.effectiveHamzaCount, 6);
  assert.equal(waqfModel.surah.effectiveConsonantCounts['ء'], 6);
  assert.equal(waqfModel.surah.makharij.halq.hamzatWaslRealizedCount, 3);

  assert.equal(waslModel.surah.hamzaBreakdown.standaloneAndChairCount, 3);
  assert.equal(waslModel.surah.hamzaBreakdown.hamzatWaslRealizedCount, 0);
  assert.equal(waslModel.surah.hamzaBreakdown.effectiveHamzaCount, 3);
  assert.equal(waslModel.surah.effectiveConsonantCounts['ء'], 3);
  assert.equal(waslModel.surah.makharij.halq.hamzatWaslRealizedCount, 0);

  // Halq & Shiddah & Jahr drop by exact 3 units between waqf and wasl in Fatihah
  assert.equal(waqfModel.surah.makharij.halq.count - waslModel.surah.makharij.halq.count, 3);
  assert.equal(
    waqfModel.surah.traits.strength.shiddah.count - waslModel.surah.traits.strength.shiddah.count,
    3
  );
  assert.equal(
    waqfModel.surah.traits.voice.jahr.count - waslModel.surah.traits.voice.jahr.count,
    3
  );
});

test('5. Taa Marbuta shifts accurately between Waqf and Wasl (Surahs 101 and 104) and Al-Insan 76', () => {
  // Surah 101 (Al-Qariah): ayahs 1-3 end with ٱلْقَارِعَةُ, plus other taa marbutas inside surah
  const qariahWaqf = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 101,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const qariahWasl = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 101,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });
  assert.ok(qariahWaqf.surah && qariahWasl.surah);
  assert.ok(qariahWaqf.surah.effectiveConsonantCounts['ه'] > qariahWasl.surah.effectiveConsonantCounts['ه']);
  assert.ok(qariahWasl.surah.effectiveConsonantCounts['ت'] > qariahWaqf.surah.effectiveConsonantCounts['ت']);

  // Direct subset check on 101:1-3
  const sub101 = getSurahAyahs(101).slice(0, 3);
  const sub101Waqf = buildPhoneticRadarAndMakharijAnalysis({
    surahAyahs: sub101,
    surahNumber: 101,
    hafsCorpus: undefined,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const sub101Wasl = buildPhoneticRadarAndMakharijAnalysis({
    surahAyahs: sub101,
    surahNumber: 101,
    hafsCorpus: undefined,
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });
  assert.ok(sub101Waqf.surah && sub101Wasl.surah);
  assert.equal(sub101Waqf.quranAverage, null); // no fake average when corpus omitted
  assert.equal(sub101Waqf.surah.effectiveConsonantCounts['ه'], 3);
  assert.equal(sub101Waqf.surah.effectiveConsonantCounts['ت'], 0);
  assert.equal(sub101Wasl.surah.effectiveConsonantCounts['ه'], 0);
  assert.equal(sub101Wasl.surah.effectiveConsonantCounts['ت'], 3);

  // Surah 104:1-3 check (ة at ayah 1 end + silah sughra at ayahs 2-3 ends)
  const sub104 = getSurahAyahs(104).slice(0, 3);
  const sub104Waqf = buildPhoneticRadarAndMakharijAnalysis({
    surahAyahs: sub104,
    surahNumber: 104,
    hafsCorpus: undefined,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const sub104Wasl = buildPhoneticRadarAndMakharijAnalysis({
    surahAyahs: sub104,
    surahNumber: 104,
    hafsCorpus: undefined,
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });
  assert.ok(sub104Waqf.surah && sub104Wasl.surah);
  assert.equal(sub104Waqf.surah.effectiveConsonantCounts['ه'], 5);
  assert.equal(sub104Waqf.surah.effectiveConsonantCounts['ت'], 1);
  assert.equal(sub104Wasl.surah.effectiveConsonantCounts['ه'], 4);
  assert.equal(sub104Wasl.surah.effectiveConsonantCounts['ت'], 2);
  assert.equal(sub104Wasl.surah.makharij.jawf.count - sub104Waqf.surah.makharij.jawf.count, 2);

  // Surah 76 (Al-Insan): sifr mustateel قَوَارِيرَا۠ and أَنَا۠ drop in wasl
  const insanWaqf = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 76,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  const insanWasl = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 76,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'continuous',
  });
  assert.ok(insanWaqf.surah && insanWasl.surah);
  assert.ok(insanWaqf.surah.makharij.jawf.alifCount > insanWasl.surah.makharij.jawf.alifCount);
});

test('6. Complete isolation from Statistical Standards and strict Warsh/Madani rejection', () => {
  const baseline = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });

  // Simulate switching across all built-in statistical profiles (including merged hamza, dotless, laam-alif)
  for (const profile of BUILT_IN_PROFILES) {
    const effective = getEffectiveSurahsAndStats(
      HAFS_CORPUS,
      HAFS_SURAHS,
      HAFS_LETTER_STATS,
      profile,
      'kufi'
    );
    assert.ok(effective.surahs.length === 114);
    const modelUnderProfile = buildPhoneticRadarAndMakharijAnalysis({
      surahNumber: 1,
      hafsCorpus: HAFS_CORPUS,
      riwayah: 'hafs',
      radarPauseMode: 'verse_endings',
    });
    assert.deepEqual(modelUnderProfile, baseline);
  }

  // Unsupported riwayat must emit NO analytic data
  for (const badRiwayah of ['warsh', 'unspecified'] as const) {
    const blocked = buildPhoneticRadarAndMakharijAnalysis({
      surahNumber: 1,
      hafsCorpus: HAFS_CORPUS,
      riwayah: badRiwayah,
      radarPauseMode: 'verse_endings',
    });
    assert.equal(blocked.isSupported, false);
    assert.equal(blocked.surah, null);
    assert.equal(blocked.quranAverage, null);
    assert.equal(blocked.radarAxes.length, 0);
    assert.equal(blocked.makharijBars.length, 0);
    assert.ok(blocked.unsupportedReason && blocked.unsupportedReason.includes('حفص'));
  }

  // Madani corpus contamination must also be rejected cleanly
  const madaniFakeCorpus = MADANI_SURAHS.map((s) => ({
    number: s.number,
    name: s.name,
    mushaf: 'madani' as const,
    ayahs: [],
  })) as unknown as QuranSurahCorpus[];

  const madaniBlocked = buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: madaniFakeCorpus,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });
  assert.equal(madaniBlocked.isSupported, false);
  assert.equal(madaniBlocked.surah, null);
  assert.equal(madaniBlocked.quranAverage, null);
});

test('7. Zero regression on protected legacy consumers (calculatePhoneticStats, similarityMetrics, similarityMatrixEngine)', () => {
  const s1 = HAFS_SURAHS[0];
  const s2 = HAFS_SURAHS[1];
  const legacyBefore = calculatePhoneticStats(s1.letters.plainCounts);
  const simBefore = calculatePhoneticSimilarity(s1, s2);
  const vecBefore = extractSurahFeatures(HAFS_SURAHS);

  buildPhoneticRadarAndMakharijAnalysis({
    surahNumber: 1,
    hafsCorpus: HAFS_CORPUS,
    riwayah: 'hafs',
    radarPauseMode: 'verse_endings',
  });

  assert.deepEqual(calculatePhoneticStats(s1.letters.plainCounts), legacyBefore);
  assert.deepEqual(calculatePhoneticSimilarity(s1, s2), simBefore);
  assert.deepEqual(extractSurahFeatures(HAFS_SURAHS), vecBefore);
});
