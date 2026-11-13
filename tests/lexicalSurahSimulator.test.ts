import { test, describe } from 'node:test';
import assert from 'node:assert';
import { computeSurahFrequencyProfile } from '../src/utils/surahFrequencyCalculator';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
import corpus from '../src/data/quranCorpus.json';

describe('Lexical Surah Simulator (114 Surahs) Verification Suite', () => {

  test('1. Exact 114 Surahs integrity, order, and sequential mapping', () => {
    const words = ['الدنيا'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    assert.strictEqual(summary.wordProfiles.length, 1);
    const profile = summary.wordProfiles[0];

    assert.strictEqual(profile.points.length, 114, 'Must have exactly 114 Surahs');

    // Check monotonic order 1 to 114
    for (let i = 0; i < 114; i++) {
      const pt = profile.points[i];
      assert.strictEqual(pt.surahNumber, i + 1, `Surah at index ${i} must be number ${i + 1}`);
      assert.ok(pt.surahName && pt.surahName.length > 0, `Surah ${i + 1} must have a valid name`);
      assert.ok(typeof pt.totalAyahs === 'number' && pt.totalAyahs > 0, `Surah ${i + 1} must have ayah count`);
      assert.ok(typeof pt.totalCount === 'number' && pt.totalCount >= 0, `Surah ${i + 1} totalCount must be >= 0`);
    }

    // Check first and last surahs
    assert.strictEqual(profile.points[0].surahNumber, 1);
    assert.ok(profile.points[0].surahName.includes('الفاتحة'));
    assert.strictEqual(profile.points[113].surahNumber, 114);
    assert.ok(profile.points[113].surahName.includes('الناس'));
  });

  test('2. Mathematical Sum Invariant: sum of 114 Surah counts strictly equals report totalOccurrences', () => {
    const words = ['الدنيا', 'الآخرة'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    assert.strictEqual(summary.wordProfiles.length, 2);

    for (const prof of summary.wordProfiles) {
      const expectedTotal = report.singleStats.find(s => s.query === prof.word)?.totalOccurrences || 0;
      const actualSum = prof.points.reduce((acc, p) => acc + p.totalCount, 0);

      assert.strictEqual(
        actualSum,
        expectedTotal,
        `Word «${prof.word}» sum across 114 Surahs (${actualSum}) must strictly equal report total (${expectedTotal})`
      );
      assert.strictEqual(prof.totalOccurrences, expectedTotal);
    }
  });

  test('3. Surahs with zero occurrences must have totalCount === 0 and not be omitted', () => {
    const words = ['زنجبيلا']; // Occurs only in Al-Insan (Surah 76:17)
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    const prof = summary.wordProfiles[0];
    assert.strictEqual(prof.points.length, 114);

    // Surah 76 (Al-Insan)
    const surah76 = prof.points[75];
    assert.strictEqual(surah76.surahNumber, 76);
    assert.strictEqual(surah76.totalCount, 1);

    // Surah 1 (Al-Fatihah) must be 0
    assert.strictEqual(prof.points[0].totalCount, 0);

    // Surahs present count must be exactly 1
    assert.strictEqual(prof.surahsPresentCount, 1);
    assert.strictEqual(prof.peakSurahs.length, 1);
    assert.strictEqual(prof.peakSurahs[0].surahNumber, 76);
    assert.strictEqual(prof.minNonZeroSurahs.length, 1);
    assert.strictEqual(prof.minNonZeroSurahs[0].surahNumber, 76);
  });

  test('4. Two-Halves partition spans Surahs 1-57 and 58-114 perfectly', () => {
    const words = ['الله'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    const prof = summary.wordProfiles[0];
    const firstHalf = prof.points.slice(0, 57);
    const secondHalf = prof.points.slice(57, 114);

    assert.strictEqual(firstHalf.length, 57);
    assert.strictEqual(secondHalf.length, 57);

    assert.strictEqual(firstHalf[0].surahNumber, 1);
    assert.strictEqual(firstHalf[56].surahNumber, 57); // Al-Hadid (57)
    assert.strictEqual(secondHalf[0].surahNumber, 58); // Al-Mujadilah (58)
    assert.strictEqual(secondHalf[56].surahNumber, 114); // An-Nas (114)

    const sumHalves = firstHalf.reduce((a, b) => a + b.totalCount, 0) + secondHalf.reduce((a, b) => a + b.totalCount, 0);
    assert.strictEqual(sumHalves, prof.totalOccurrences);
  });

  test('5. Unified Y Max scale is shared across all compared words and bounds max frequency', () => {
    const words = ['الدنيا', 'الآخرة'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    assert.ok(summary.unifiedYMax >= summary.maxFrequencyAcrossAllWords);
    assert.ok(summary.unifiedYMax >= 2);

    for (const prof of summary.wordProfiles) {
      for (const pt of prof.points) {
        assert.ok(pt.totalCount <= summary.unifiedYMax);
      }
    }
  });

  test('6. Responsive to exclusions: excluded instances do not appear in Surah counts', () => {
    const words = ['الدنيا'];
    // Base comparison
    const baseReport = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const baseSummary = computeSurahFrequencyProfile(baseReport.matchingAyahs, words, corpus as any);
    const baseSurah2Count = baseSummary.wordProfiles[0].points[1].totalCount; // Al-Baqarah (Surah 2)

    // Now exclude one specific instance in Surah 2
    const firstSurah2Ayah = baseReport.matchingAyahs.find(ay => ay.surahNumber === 2 && ay.matchedWords['الدنيا']?.length > 0);
    assert.ok(firstSurah2Ayah, 'Must have an ayah in Surah 2');

    const occur = firstSurah2Ayah.matchedWords['الدنيا'][0];
    const excludedKey = `${firstSurah2Ayah.surahNumber}:${firstSurah2Ayah.verseNumber}:${occur.wordIndex}`;
    const excludedReport = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], [excludedKey]);
    const excludedSummary = computeSurahFrequencyProfile(excludedReport.matchingAyahs, words, corpus as any);
    const newSurah2Count = excludedSummary.wordProfiles[0].points[1].totalCount;

    assert.strictEqual(newSurah2Count, baseSurah2Count - 1);
    assert.strictEqual(excludedSummary.wordProfiles[0].totalOccurrences, baseSummary.wordProfiles[0].totalOccurrences - 1);
  });

  test('7. Pairwise comparisons across Surahs compute dominant and co-occurring Surahs correctly', () => {
    const words = ['الدنيا', 'الآخرة'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    assert.strictEqual(summary.pairwiseComparisons.length, 1);
    const pair = summary.pairwiseComparisons[0];

    assert.strictEqual(pair.wordA, 'الدنيا');
    assert.strictEqual(pair.wordB, 'الآخرة');
    assert.ok(pair.cooccurringSurahs > 0, 'Al-Dunya and Al-Akhirah must co-occur in multiple Surahs');
    assert.ok(pair.aDominantSurahs + pair.bDominantSurahs + pair.equalSurahs <= 114);
  });

  test('8. UI Component and Sub-unit Switcher Exports are intact', async () => {
    const componentModule = await import('../src/components/LexicalSurahSimulator');
    assert.ok(componentModule.LexicalSurahSimulator, 'LexicalSurahSimulator component must be exported');
  });
});
