import { test, describe } from 'node:test';
import assert from 'node:assert';
import { 
  QURAN_60_AHZAB, 
  getHizbForVerse, 
  getHizbMetadata 
} from '../src/data/quranHizbBoundaries';
import { 
  computeHizbFrequencyProfile 
} from '../src/utils/hizbFrequencyCalculator';
import {
  computeUnifiedWordComparison,
  DEFAULT_ORTHOGRAPHIC_RULES
} from '../src/search';
import corpus from '../src/data/quranCorpus.json';
import madaniCorpus from '../src/data/madani/quranCorpus_madani.json';

describe('Lexical Hizb Simulator & 60 Ahzab Architecture Test Suite', () => {

  test('1. Canonical 60 Ahzab Boundaries & Ordering Integrity', () => {
    assert.strictEqual(QURAN_60_AHZAB.length, 60, 'Must have exactly 60 Ahzab');

    // Verify sequential integrity
    for (let i = 0; i < 60; i++) {
      const h = QURAN_60_AHZAB[i];
      assert.strictEqual(h.hizb, i + 1, `Hizb index must be ${i + 1}`);
      assert.strictEqual(h.juz, Math.floor(i / 2) + 1, `Juz number must be ${Math.floor(i / 2) + 1}`);
      assert.ok(h.surahNumber >= 1 && h.surahNumber <= 114, 'Surah number must be between 1 and 114');
      assert.ok(h.startAyah >= 1, 'startAyah must be >= 1');
      assert.ok(h.firstWords && h.firstWords.length > 0, 'Must have first words defined');

      // Monotonic progression
      if (i > 0) {
        const prev = QURAN_60_AHZAB[i - 1];
        const isProgressing = 
          h.surahNumber > prev.surahNumber || 
          (h.surahNumber === prev.surahNumber && h.startAyah > prev.startAyah);
        assert.ok(isProgressing, `Hizb ${h.hizb} must strictly progress after Hizb ${prev.hizb}`);
      }
    }

    // Specific landmark checks
    assert.strictEqual(QURAN_60_AHZAB[0].surahNumber, 1, 'Hizb 1 starts in Surah 1');
    assert.strictEqual(QURAN_60_AHZAB[0].startAyah, 1, 'Hizb 1 starts at Ayah 1');
    assert.strictEqual(QURAN_60_AHZAB[1].surahNumber, 2, 'Hizb 2 starts in Surah 2');
    assert.strictEqual(QURAN_60_AHZAB[1].startAyah, 75, 'Hizb 2 starts at Ayah 75 (أفتطمعون)');
    assert.strictEqual(QURAN_60_AHZAB[2].surahNumber, 2, 'Hizb 3 starts in Surah 2');
    assert.strictEqual(QURAN_60_AHZAB[2].startAyah, 142, 'Hizb 3 starts at Ayah 142 (سيقول السفهاء)');
    assert.strictEqual(QURAN_60_AHZAB[58].surahNumber, 78, 'Hizb 59 starts in Surah 78 (النبأ)');
    assert.strictEqual(QURAN_60_AHZAB[59].surahNumber, 87, 'Hizb 60 starts in Surah 87 (الأعلى)');
  });

  test('2. Deterministic Verse-to-Hizb Mapping across Quran', () => {
    // Al-Fatihah
    assert.strictEqual(getHizbForVerse(1, 1), 1);
    assert.strictEqual(getHizbForVerse(1, 7), 1);

    // Al-Baqarah (spans Hizb 1, 2, 3, 4, 5)
    assert.strictEqual(getHizbForVerse(2, 1), 1);
    assert.strictEqual(getHizbForVerse(2, 74), 1);
    assert.strictEqual(getHizbForVerse(2, 75), 2);
    assert.strictEqual(getHizbForVerse(2, 141), 2);
    assert.strictEqual(getHizbForVerse(2, 142), 3);
    assert.strictEqual(getHizbForVerse(2, 202), 3);
    assert.strictEqual(getHizbForVerse(2, 203), 4);
    assert.strictEqual(getHizbForVerse(2, 252), 4);
    assert.strictEqual(getHizbForVerse(2, 253), 5);
    assert.strictEqual(getHizbForVerse(2, 286), 5);

    // End of Quran
    assert.strictEqual(getHizbForVerse(78, 1), 59);
    assert.strictEqual(getHizbForVerse(86, 17), 59);
    assert.strictEqual(getHizbForVerse(87, 1), 60);
    assert.strictEqual(getHizbForVerse(114, 6), 60);
  });

  test('3. Mathematical Invariant: 60 Ahzab Sum equals Comparison Report Total Occurrences', () => {
    const words = ['الدنيا', 'الآخرة'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);

    const summary = computeHizbFrequencyProfile(report.matchingAyahs, words, corpus as any);

    assert.strictEqual(summary.wordProfiles.length, 2);

    for (const profile of summary.wordProfiles) {
      const expectedTotal = report.singleStats.find(s => s.query === profile.word)?.totalOccurrences || 0;
      const actualSum = profile.points.reduce((acc, p) => acc + p.totalCount, 0);

      assert.strictEqual(
        actualSum, 
        expectedTotal, 
        `Word «${profile.word}» sum across 60 Ahzab (${actualSum}) must strictly match report total (${expectedTotal})`
      );
      assert.strictEqual(profile.totalOccurrences, expectedTotal);
    }
  });

  test('4. Mathematical Invariant: Meccan + Medinan equals Total in Every Single Hizb', () => {
    const words = ['رحمة', 'عذاب'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeHizbFrequencyProfile(report.matchingAyahs, words, corpus as any);

    for (const profile of summary.wordProfiles) {
      let sumMeccan = 0;
      let sumMedinan = 0;

      for (const pt of profile.points) {
        assert.strictEqual(
          pt.meccanCount + pt.medinanCount, 
          pt.totalCount, 
          `Hizb ${pt.hizbNumber} for «${profile.word}»: meccan (${pt.meccanCount}) + medinan (${pt.medinanCount}) must equal total (${pt.totalCount})`
        );
        sumMeccan += pt.meccanCount;
        sumMedinan += pt.medinanCount;
      }

      assert.strictEqual(sumMeccan, profile.meccanTotal);
      assert.strictEqual(sumMedinan, profile.medinanTotal);
      assert.strictEqual(sumMeccan + sumMedinan, profile.totalOccurrences);
    }
  });

  test('5. Exclusion Propagation: Excluded Variants & Instances are removed from Ahzab', () => {
    const words = ['كتاب'];
    
    // Step A: Baseline report with no exclusions
    const baseReport = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const baseSummary = computeHizbFrequencyProfile(baseReport.matchingAyahs, words, corpus as any);
    const baseTotal = baseSummary.wordProfiles[0].totalOccurrences;

    // Step B: Exclude a prominent variant ('الكتاب')
    const variantToExclude = 'الكتاب';
    const excludedReport = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [variantToExclude], []);
    const excludedSummary = computeHizbFrequencyProfile(excludedReport.matchingAyahs, words, corpus as any);
    const excludedTotal = excludedSummary.wordProfiles[0].totalOccurrences;

    assert.ok(
      excludedTotal < baseTotal, 
      `Total occurrences with excluded variant (${excludedTotal}) must be less than baseline (${baseTotal})`
    );

    // Verify the excluded variant is absent from all points
    for (const pt of excludedSummary.wordProfiles[0].points) {
      assert.strictEqual(
        pt.matchedVariants[variantToExclude] || 0, 
        0, 
        `Variant ${variantToExclude} must not appear in any Hizb`
      );
    }

    // Step C: Exclude a specific individual instance
    const firstMatch = baseReport.matchingAyahs[0];
    const firstOccur = firstMatch.matchedWords['كتاب'][0];
    const instanceKey = `${firstMatch.surahNumber}:${firstMatch.verseNumber}:${firstOccur.wordIndex}`;
    
    const instanceExcludedReport = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], [instanceKey]);
    const instanceSummary = computeHizbFrequencyProfile(instanceExcludedReport.matchingAyahs, words, corpus as any);
    
    assert.strictEqual(
      instanceSummary.wordProfiles[0].totalOccurrences, 
      baseTotal - 1, 
      'Single excluded instance must decrease total by exactly 1'
    );
  });

  test('6. Strictly Unified Vertical Scale across All Word Curves', () => {
    // Test with unequal words: 'الله' (very high frequency) and 'زيتون' (low frequency)
    const words = ['الله', 'زيتون'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' }, 'hafs', 'all', [], []);
    const summary = computeHizbFrequencyProfile(report.matchingAyahs, words, corpus as any);

    const allahProfile = summary.wordProfiles.find(p => p.word === 'الله')!;
    const zaytoonProfile = summary.wordProfiles.find(p => p.word === 'زيتون')!;

    assert.ok(allahProfile.totalOccurrences > 1000, 'Allah must occur frequently');
    assert.ok(zaytoonProfile.totalOccurrences < 20, 'Zaytoon must occur rarely');

    // Both words must share the exact same global unified peak and scale
    assert.strictEqual(
      summary.unifiedYMax, 
      Math.max(summary.maxFrequencyAcrossAllWords, 1),
      'Unified Y Max must match global maximum across all words'
    );

    // Verify every point of both words is <= unifiedYMax
    for (const pt of allahProfile.points) {
      assert.ok(pt.totalCount <= summary.unifiedYMax);
    }
    for (const pt of zaytoonProfile.points) {
      assert.ok(pt.totalCount <= summary.unifiedYMax);
    }
  });

  test('7. Clean Handling of Zero-Frequency Words', () => {
    const words = ['كلمةغيرموجودةإطلاقاً'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' }, 'hafs', 'all', [], []);
    const summary = computeHizbFrequencyProfile(report.matchingAyahs, words, corpus as any);

    const prof = summary.wordProfiles[0];
    assert.strictEqual(prof.totalOccurrences, 0);
    assert.strictEqual(prof.ahzabPresentCount, 0);
    assert.strictEqual(prof.avgPerHizb, 0);
    assert.strictEqual(prof.points.length, 60);

    for (const pt of prof.points) {
      assert.strictEqual(pt.totalCount, 0);
      assert.strictEqual(pt.meccanCount, 0);
      assert.strictEqual(pt.medinanCount, 0);
    }

    assert.strictEqual(summary.maxFrequencyAcrossAllWords, 0);
    assert.strictEqual(summary.unifiedYMax, 1); // Minimum fallback of 1 to prevent division by zero
  });

  test('8. Madani (Warsh) Corpus Compatibility', () => {
    const words = ['الدنيا', 'الآخرة'];
    const report = computeUnifiedWordComparison(madaniCorpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'warsh', 'all', [], []);
    const summary = computeHizbFrequencyProfile(report.matchingAyahs, words, madaniCorpus as any);

    assert.strictEqual(summary.wordProfiles.length, 2);
    for (const prof of summary.wordProfiles) {
      const sum = prof.points.reduce((acc, p) => acc + p.totalCount, 0);
      assert.strictEqual(sum, prof.totalOccurrences);
      assert.ok(prof.totalOccurrences > 0);
    }
  });

});
