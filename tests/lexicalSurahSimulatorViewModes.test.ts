import { test, describe } from 'node:test';
import assert from 'node:assert';
import { computeSurahFrequencyProfile } from '../src/utils/surahFrequencyCalculator';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
import corpus from '../src/data/quranCorpus.json';

describe('Lexical Surah Simulator View Modes (Continuous 1-114 vs Two Independent Curves 1-57 / 58-114)', () => {

  test('1. Continuous Mode: 114 Surahs sequentially from 1 to 114 with all points (including zero counts)', () => {
    // Single word test with known occurrences
    const words = ['الدنيا'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    const profile = summary.wordProfiles[0];
    assert.strictEqual(profile.points.length, 114, 'Continuous curve must contain all 114 Surahs');

    // Verify sequential integrity
    for (let i = 0; i < 114; i++) {
      assert.strictEqual(profile.points[i].surahNumber, i + 1);
      assert.ok(typeof profile.points[i].totalCount === 'number');
      assert.ok(profile.points[i].totalCount >= 0);
    }

    // Zero-count surahs must be present with totalCount === 0
    const zeroSurahs = profile.points.filter(pt => pt.totalCount === 0);
    assert.ok(zeroSurahs.length > 0, 'Must have surahs where word is not present');
    for (const pt of zeroSurahs) {
      assert.strictEqual(pt.totalCount, 0, 'Zero surah point must have totalCount === 0');
      assert.ok(pt.surahNumber >= 1 && pt.surahNumber <= 114);
      assert.ok(pt.surahName.length > 0);
    }
  });

  test('2. Two Independent Curves Mode: Exactly 57 Surahs in Half 1 (1-57) and 57 in Half 2 (58-114)', () => {
    const words = ['الصلاة', 'الزكاة'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    for (const prof of summary.wordProfiles) {
      const half1 = prof.points.slice(0, 57);
      const half2 = prof.points.slice(57, 114);

      assert.strictEqual(half1.length, 57, 'Half 1 must contain exactly 57 Surahs');
      assert.strictEqual(half2.length, 57, 'Half 2 must contain exactly 57 Surahs');

      // Half 1: 1 (Al-Fatihah) to 57 (Al-Hadid)
      assert.strictEqual(half1[0].surahNumber, 1);
      assert.ok(half1[0].surahName.includes('الفاتحة'));
      assert.strictEqual(half1[56].surahNumber, 57);
      assert.ok(half1[56].surahName.includes('الحديد'));

      // Half 2: 58 (Al-Mujadilah) to 114 (An-Nas)
      assert.strictEqual(half2[0].surahNumber, 58);
      assert.ok(half2[0].surahName.includes('المجادلة'));
      assert.strictEqual(half2[56].surahNumber, 114);
      assert.ok(half2[56].surahName.includes('الناس'));
    }
  });

  test('3. Data Invariance: Sum of Half 1 + Half 2 equals Continuous 1-114 sum for every word', () => {
    const words = ['الرحمن', 'الرحيم'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    for (const prof of summary.wordProfiles) {
      const continuousSum = prof.points.reduce((acc, p) => acc + p.totalCount, 0);
      const half1Sum = prof.points.slice(0, 57).reduce((acc, p) => acc + p.totalCount, 0);
      const half2Sum = prof.points.slice(57, 114).reduce((acc, p) => acc + p.totalCount, 0);

      assert.strictEqual(half1Sum + half2Sum, continuousSum);
      assert.strictEqual(continuousSum, prof.totalOccurrences);
    }
  });

  test('4. Unified Y Scale: Identical Y ceiling and ticks across all words and both halves', () => {
    const words = ['الدنيا', 'الآخرة'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    assert.ok(summary.unifiedYMax >= 2);
    // Every point in Half 1, Half 2, and Continuous must not exceed unifiedYMax
    for (const prof of summary.wordProfiles) {
      for (const pt of prof.points) {
        assert.ok(pt.totalCount <= summary.unifiedYMax, `Point ${pt.surahNumber} (${pt.totalCount}) exceeds unified max (${summary.unifiedYMax})`);
      }
    }
  });

  test('5. Multi-Word Comparison Integrity: Independent profiles per word', () => {
    const words = ['الليل', 'النهار'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    assert.strictEqual(summary.wordProfiles.length, 2);
    assert.strictEqual(summary.wordProfiles[0].word, 'الليل');
    assert.strictEqual(summary.wordProfiles[1].word, 'النهار');

    // Both words have complete 114 points
    assert.strictEqual(summary.wordProfiles[0].points.length, 114);
    assert.strictEqual(summary.wordProfiles[1].points.length, 114);

    // Pairwise comparison computed
    assert.strictEqual(summary.pairwiseComparisons.length, 1);
    const pair = summary.pairwiseComparisons[0];
    assert.strictEqual(pair.wordA, 'الليل');
    assert.strictEqual(pair.wordB, 'النهار');
    assert.ok(pair.cooccurringSurahs > 0);
  });
});
