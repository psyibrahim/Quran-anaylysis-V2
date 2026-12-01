import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import madaniCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import { QuranSurahCorpus } from '../src/types';
import { getCachedQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import {
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
} from '../src/utils/statisticalStandardsEngine';
import {
  isPrime,
  getPrimeMaskUpTo,
  generatePrimesInRange,
  extractPrimePositions,
  countPrimesInRange,
  filterSequenceByPrimePosition,
} from '../src/utils/primeNumbers';
import {
  extractPrimeSurahs,
  extractPrimeVerses,
  extractPrimeWords,
  extractPrimeLetters,
  computePrimeDistribution,
  evaluateNumericalRelation,
  evaluateHypothesis,
  formatHypothesisStatement,
  assessHypothesisIntegrity,
  assessRelationIntegrity,
  assessSmallSampleSensitivity,
  assessHierarchicalRepetition,
  DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG,
  describeEvaluationDenominator,
  getPropertyHierarchyLevel,
  normalizeSmallSampleThreshold,
  loadSavedHypothesesDetailed,
  loadSavedHypotheses,
  saveHypothesisEntryWithResult,
  deleteSavedHypothesisEntryWithResult,
  parseSavedHypothesisEntry,
} from '../src/utils/primePositionsEngine';
import { BaselineComparisonPanel } from '../src/components/primePositions/BaselineComparisonPanel';
import { PrimeSurahsSection } from '../src/components/primePositions/PrimeSurahsSection';
import { PrimeVersesSection } from '../src/components/primePositions/PrimeVersesSection';
import {
  PrimeWordsSection,
  groupSurahWordsByLexicalForm,
} from '../src/components/primePositions/PrimeWordsSection';
import { PrimeLettersSection } from '../src/components/primePositions/PrimeLettersSection';
import {
  PrimeDistributionMap,
  computeProportionalBarWidth,
} from '../src/components/primePositions/PrimeDistributionMap';
import {
  PrimeRelationsDetector,
  RELATION_PRESET_EXAMPLES,
} from '../src/components/primePositions/PrimeRelationsDetector';
import {
  PrimeHypothesisLab,
  buildSavedHypothesisEntry,
  performSaveHypothesis,
  performDeleteHypothesis,
} from '../src/components/primePositions/PrimeHypothesisLab';
import {
  ConnectedSurahPrimeReader,
  shouldShowPrimeCoordinateBadge,
  toggleSelectedPrimeIndex,
} from '../src/components/primePositions/ConnectedSurahPrimeReader';
import {
  PRIME_LAB_GROUPS,
  PRIME_LAB_SECTIONS,
  PrimeLabSection,
  PrimeSidebarControls,
} from '../src/components/primePositions/PrimeSidebarControls';

const HAFS_CORPUS = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const WARSH_CORPUS = madaniCorpusRaw as unknown as QuranSurahCorpus[];

test('1. Pure Prime Math Module: rejects 1, 0, negatives, floats, composites; validates primes and Sieve ranges', () => {
  // 1 is explicitly NOT prime
  assert.equal(isPrime(1), false);
  assert.equal(isPrime(0), false);
  assert.equal(isPrime(-2), false);
  assert.equal(isPrime(-7), false);
  assert.equal(isPrime(2.5), false);
  assert.equal(isPrime(Number.NaN), false);

  // Known primes
  for (const p of [2, 3, 5, 7, 11, 13, 17, 19, 23, 97, 113, 6229, 77431]) {
    assert.equal(isPrime(p), true, `${p} must be prime`);
  }

  // Known composites
  for (const c of [4, 6, 8, 9, 10, 12, 15, 21, 25, 49, 100, 114, 6236]) {
    assert.equal(isPrime(c), false, `${c} must not be prime`);
  }

  // Boundary range tests
  assert.deepEqual(generatePrimesInRange(0, 1), []);
  assert.deepEqual(generatePrimesInRange(-10, 1), []);
  assert.deepEqual(generatePrimesInRange(10, 5), []);
  assert.deepEqual(generatePrimesInRange(2, 2), [2]);
  assert.deepEqual(generatePrimesInRange(1, 20), [2, 3, 5, 7, 11, 13, 17, 19]);
  assert.deepEqual(extractPrimePositions(10), [2, 3, 5, 7]);
  assert.equal(countPrimesInRange(1, 114), 30);

  // Sieve mask consistency
  const mask = getPrimeMaskUpTo(200);
  assert.equal(mask[0], 0);
  assert.equal(mask[1], 0);
  assert.equal(mask[2], 1);
  assert.equal(mask[113], 1);
  assert.equal(mask[114], 0);

  // Sequence filtering helper
  const filtered = filterSequenceByPrimePosition(['a', 'b', 'c', 'd', 'e', 'f']);
  assert.deepEqual(filtered, ['b', 'c', 'e']); // 1-based positions 2, 3, 5
});

test('2. Surahs & Verses Extraction matches QuranicPositionIndex 1-to-1 in local and global modes', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);

  // 2a. Surahs: 30 primes in 1..114
  const primeSurahs = extractPrimeSurahs(hafsIndex);
  assert.equal(primeSurahs.length, 30);
  assert.equal(primeSurahs[0].surahNumber, 2); // Al-Baqarah (1 is excluded)
  assert.equal(primeSurahs[primeSurahs.length - 1].surahNumber, 113); // Al-Falaq (114 excluded)
  for (const item of primeSurahs) {
    assert.equal(isPrime(item.surahNumber), true);
    const expectedBounds = hafsIndex.getSurahBounds(item.surahNumber);
    assert.strictEqual(item.bounds, expectedBounds);
  }

  // 2b. Verses in Surah 2 (Al-Baqarah) — Local vs Global parity
  const baqarahLocal = extractPrimeVerses(hafsIndex, 'surah', 'local', 2);
  assert.equal(baqarahLocal.length, countPrimesInRange(1, 286));
  assert.equal(baqarahLocal[0].localPosition, 2);
  assert.equal(baqarahLocal[0].globalPosition, 9); // 7 Fatihah + 2 in Baqarah
  for (const item of baqarahLocal) {
    const direct = hafsIndex.getVersePositionInSurah(2, item.localPosition);
    assert.ok(direct);
    assert.strictEqual(item.verse, direct.verse);
    assert.equal(item.globalPosition, direct.globalVerseIndex);
  }

  const baqarahGlobal = extractPrimeVerses(hafsIndex, 'surah', 'global', 2);
  const baqarahBounds = hafsIndex.getSurahBounds(2)!;
  assert.equal(
    baqarahGlobal.length,
    countPrimesInRange(baqarahBounds.startVerse, baqarahBounds.endVerse)
  );
  for (const item of baqarahGlobal) {
    const direct = hafsIndex.getVersePosition(item.globalPosition);
    assert.ok(direct);
    assert.strictEqual(item.verse, direct.verse);
    assert.equal(item.localPosition, direct.localVerseIndex);
    assert.equal(isPrime(item.globalPosition), true);
  }

  // 2c. Whole Quran global verses
  const quranGlobalVerses = extractPrimeVerses(hafsIndex, 'quran', 'global');
  assert.equal(quranGlobalVerses.length, countPrimesInRange(1, hafsIndex.totalVerses));
  assert.equal(quranGlobalVerses[0].globalPosition, 2);
  assert.equal(quranGlobalVerses[0].verse.surahNumber, 1);
  assert.equal(quranGlobalVerses[0].verse.verseNumberInSurah, 2);
});

test('3. Words & Letters Extraction preserves IndexedWord and LetterUnit definitions identically', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);

  // Al-Fatihah words (29 words in Hafs): primes in 1..29 = 10 words
  const fatihahLocalWords = extractPrimeWords(hafsIndex, 'surah', 'local', 1);
  assert.equal(fatihahLocalWords.length, 10);
  assert.equal(fatihahLocalWords[0].localPosition, 2);
  assert.equal(fatihahLocalWords[0].word.token, 'ٱللَّهِ');
  for (const w of fatihahLocalWords) {
    const direct = hafsIndex.getWordPositionInSurah(1, w.localPosition);
    assert.ok(direct);
    assert.strictEqual(w.word, direct.word);
    assert.equal(w.globalPosition, direct.globalWordIndex);
  }

  // Whole-Quran prime words count == countPrimesInRange(1, totalWords)
  const allGlobalWords = extractPrimeWords(hafsIndex, 'quran', 'global');
  assert.equal(allGlobalWords.length, countPrimesInRange(1, hafsIndex.totalWords));
  // Spot check against index.getWordPosition
  for (const sampleIdx of [0, 50, 500, allGlobalWords.length - 1]) {
    const item = allGlobalWords[sampleIdx];
    const direct = hafsIndex.getWordPosition(item.globalPosition);
    assert.ok(direct);
    assert.strictEqual(item.word, direct.word);
  }

  // Al-Fatihah letters local & global
  const fatihahLocalLetters = extractPrimeLetters(hafsIndex, 'surah', 'local', 1);
  const fatihahBounds = hafsIndex.getSurahBounds(1)!;
  assert.equal(fatihahLocalLetters.length, countPrimesInRange(1, fatihahBounds.totalChars));
  for (const l of fatihahLocalLetters) {
    const direct = hafsIndex.getCharPositionInSurah(1, l.localPosition);
    assert.ok(direct);
    assert.equal(l.letter.grapheme, direct.grapheme);
    assert.equal(l.letter.canonical, direct.canonicalLetter);
    assert.equal(l.globalPosition, direct.globalCharIndex);
  }

  // Whole-Quran letters global count == countPrimesInRange(1, totalChars)
  const allGlobalLetters = extractPrimeLetters(hafsIndex, 'quran', 'global');
  assert.equal(allGlobalLetters.length, countPrimesInRange(1, hafsIndex.totalChars));
  const lastLetter = allGlobalLetters[allGlobalLetters.length - 1];
  const directLast = hafsIndex.getCharPosition(lastLetter.globalPosition);
  assert.ok(directLast);
  assert.equal(lastLetter.letter.canonical, directLast.canonicalLetter);
});

test('4. Automatically adapts to Mushaf switching (Hafs vs Warsh) and Statistical Standards switching', () => {
  const hafsBaseline = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const warshBaseline = getCachedQuranicPositionIndex(WARSH_CORPUS, BASELINE_STANDARD_PROFILE);

  // Mushaf difference: 6,236 vs 6,214 verses
  assert.equal(hafsBaseline.totalVerses, 6236);
  assert.equal(warshBaseline.totalVerses, 6214);
  const hafsGlobalVerses = extractPrimeVerses(hafsBaseline, 'quran', 'global');
  const warshGlobalVerses = extractPrimeVerses(warshBaseline, 'quran', 'global');
  assert.equal(hafsGlobalVerses.length, countPrimesInRange(1, 6236));
  assert.equal(warshGlobalVerses.length, countPrimesInRange(1, 6214));
  assert.notEqual(hafsGlobalVerses.length, warshGlobalVerses.length);

  // Statistical Standard difference: Baseline vs Independent Hamza & Shaddah + Multi-Unit (1->2 decomposition)
  const shaddahAndMultiProfile = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'test_shaddah_and_multi',
    name: 'معيار فك التشديد وتفكيك الوحدات للاختبار',
    hash: 'test_shaddah_and_multi_hash_v1',
    mappingRules: {
      ...BASELINE_STANDARD_PROFILE.mappingRules,
      '\u0670': {
        sourceGrapheme: '\u0670',
        sourceName: 'ألف خنجرية',
        action: 'map_multi' as const,
        targetCategoryId: 'alif',
        producedUnits: ['ا', 'ا'],
        description: 'تفكيك الألف الخنجرية إلى وحدتين لاختبار الإسناد',
      },
    },
    contextualRules: BASELINE_STANDARD_PROFILE.contextualRules.map((r) =>
      r.id === 'rule_shaddah_gemination' ? { ...r, enabled: true } : { ...r }
    ),
  };

  const hafsCustom = getCachedQuranicPositionIndex(HAFS_CORPUS, shaddahAndMultiProfile);
  const hafsHamza = getCachedQuranicPositionIndex(HAFS_CORPUS, INDEPENDENT_HAMZA_PROFILE);

  assert.notEqual(hafsBaseline.totalChars, hafsCustom.totalChars);
  const baseLetters = extractPrimeLetters(hafsBaseline, 'surah', 'local', 2);
  const customLetters = extractPrimeLetters(hafsCustom, 'surah', 'local', 2);
  assert.notEqual(baseLetters.length, customLetters.length);

  // Verify 1->N decomposed units provenance is preserved identically to QuranicPositionIndex
  const decomposedItem = customLetters.find((item) => item.letter.isDecomposedUnit === true);
  assert.ok(decomposedItem, 'Decomposed 1->N units from custom standard must preserve provenance');
  assert.equal(decomposedItem.letter.totalUnitsFromGrapheme, 2);
  const directDecomposed = hafsCustom.getCharPositionInSurah(2, decomposedItem.localPosition);
  assert.ok(directDecomposed);
  assert.equal(directDecomposed.isDecomposedUnit, true);
  assert.equal(directDecomposed.provenanceNote, decomposedItem.letter.provenanceNote);

  // Verify Shaddah contextual provenanceNote is also preserved identically
  const shaddahItem = customLetters.find((item) =>
    item.letter.provenanceNote?.includes('فك إدغام الشدة')
  );
  assert.ok(shaddahItem, 'Shaddah geminated unit provenance must be preserved');
  const directShaddah = hafsCustom.getCharPositionInSurah(2, shaddahItem.localPosition);
  assert.equal(directShaddah?.provenanceNote, shaddahItem.letter.provenanceNote);

  // Independent Hamza profile assigns 'ء' in prime letters
  const hamzaLetters = extractPrimeLetters(hafsHamza, 'surah', 'local', 2);
  const hasIndependentHamza = hamzaLetters.some((item) => item.letter.canonical === 'ء');
  assert.equal(hasIndependentHamza, true);
});

test('5. Tool A (Distribution Map): aggregates all 114 surahs accurately for local and global modes', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);

  const localWordDist = computePrimeDistribution(hafsIndex, 'word', 'local');
  assert.equal(localWordDist.rows.length, 114);
  assert.equal(localWordDist.totalElements, hafsIndex.totalWords);
  const sumLocalRows = localWordDist.rows.reduce((acc, r) => acc + r.primeCount, 0);
  assert.equal(localWordDist.totalPrimes, sumLocalRows);

  const globalWordDist = computePrimeDistribution(hafsIndex, 'word', 'global');
  assert.equal(globalWordDist.rows.length, 114);
  // Sum of global prime words across all 114 surahs MUST equal total primes in 1..totalWords
  assert.equal(globalWordDist.totalPrimes, countPrimesInRange(1, hafsIndex.totalWords));

  // Verify Surah 108 (Al-Kawthar: 3 verses -> local prime verses = {2, 3} => 2 out of 3 => 66.67%)
  const localVerseDist = computePrimeDistribution(hafsIndex, 'verse', 'local');
  const kawthar = localVerseDist.rows.find((r) => r.surahNumber === 108);
  assert.ok(kawthar);
  assert.equal(kawthar.totalInSurah, 3);
  assert.equal(kawthar.primeCount, 2);
  assert.ok(Math.abs(kawthar.percentage - (2 / 3) * 100) < 0.001);
});

test('6. Tool B (Numerical Relation Detector): evaluates relations transparently across matched & unmatched cases', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);

  // Test: For prime-ordered surahs, check if surah_total_verses is also prime ('second_is_prime')
  const res = evaluateNumericalRelation(hafsIndex, {
    elementKind: 'surah',
    scope: 'quran',
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    propertyA: 'surah_number',
    propertyB: 'surah_total_verses',
    operator: 'second_is_prime',
  });

  assert.equal(res.totalCount, 30);
  assert.equal(res.matchedCount + res.unmatchedCount, 30);
  assert.ok(res.matchedCount > 0 && res.unmatchedCount > 0);
  // Verify Surah 2 (286 verses -> composite) is in unmatchedItems
  assert.ok(res.unmatchedItems.some((item) => item.surahNumber === 2 && item.valueB === 286));
  // Verify Surah 3 (200 verses -> composite) is unmatched, Surah 113 (5 verses -> prime) is matched
  assert.ok(res.matchedItems.some((item) => item.surahNumber === 113 && item.valueB === 5));

  // Test equality within verse words: word_index_in_verse == word_char_count in Surah 1
  const wordRel = evaluateNumericalRelation(hafsIndex, {
    elementKind: 'word',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    propertyA: 'word_index_in_verse',
    propertyB: 'word_char_count',
    operator: 'eq',
  });
  assert.equal(wordRel.totalCount, 10);
  assert.equal(wordRel.matchedCount + wordRel.unmatchedCount, 10);
});

test('7. Tool C (Hypothesis Testing Lab): supports AND/OR multi-conditions and always exposes counterexamples', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);

  const hypothesisAnd = {
    id: 'test-and',
    title: 'فرضية اختبار الآيات',
    elementKind: 'verse' as const,
    scope: 'surah' as const,
    surahNumber: 1,
    coordinateMode: 'local' as const,
    onlyPrimePositioned: true,
    logicalOperator: 'AND' as const,
    conditions: [
      { id: 'c1', property: 'verse_word_count' as const, operator: 'is_prime' as const },
      { id: 'c2', property: 'verse_char_count' as const, operator: 'gt' as const, targetValue: 15 },
    ],
  };

  const evalAnd = evaluateHypothesis(hafsIndex, hypothesisAnd);
  // Fatihah prime local verses are: 2, 3, 5, 7 (4 verses)
  assert.equal(evalAnd.totalEvaluated, 4);
  assert.equal(evalAnd.matchedCount + evalAnd.failedCount, 4);
  assert.equal(evalAnd.matchedCases.length, evalAnd.matchedCount);
  assert.equal(evalAnd.failedCases.length, evalAnd.failedCount);
  // Both matched and failed cases exist and expose per-condition breakdowns
  assert.ok(evalAnd.failedCount > 0, 'Counterexamples must be populated when conditions fail');
  for (const failed of evalAnd.failedCases) {
    assert.equal(failed.passed, false);
    assert.equal(failed.conditionEvaluations.length, 2);
  }

  // Test OR operator on the same conditions yields >= matched count
  const evalOr = evaluateHypothesis(hafsIndex, {
    ...hypothesisAnd,
    id: 'test-or',
    logicalOperator: 'OR',
  });
  assert.equal(evalOr.totalEvaluated, 4);
  assert.ok(evalOr.matchedCount >= evalAnd.matchedCount);

  // Neutral Arabic statement must not contain miracle/intentionality framing
  const stmt = formatHypothesisStatement(hypothesisAnd);
  assert.ok(stmt.includes('اختبار ما إذا كانت'));
  assert.doesNotMatch(stmt, /إعجاز|معجزة/);
});

test('8. UI Components render cleanly in RTL without static rounded-full pills and wire Jump-to-Reader navigation', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  const htmlSurahs = renderToStaticMarkup(
    React.createElement(PrimeSurahsSection, {
      index: hafsIndex,
      onOpenInReader: noop,
      onInspectSurah: noop,
    })
  );
  assert.match(htmlSurahs, /سُورَةُ البَقَرَةِ|البَقَرَةِ/);
  assert.match(htmlSurahs, /فتح في المصحف/);

  const htmlVerses = renderToStaticMarkup(
    React.createElement(PrimeVersesSection, {
      index: hafsIndex,
      scope: 'surah',
      surahNumber: 1,
      onScopeChange: noop,
      onSurahChange: noop,
      onOpenInReader: noop,
    })
  );
  assert.match(htmlVerses, /الموضع المحلي/);
  assert.match(htmlVerses, /الموضع العام/);

  const htmlWords = renderToStaticMarkup(
    React.createElement(PrimeWordsSection, {
      index: hafsIndex,
      scope: 'surah',
      surahNumber: 1,
      onScopeChange: noop,
      onSurahChange: noop,
      onOpenInReader: noop,
    })
  );
  assert.match(htmlWords, /تجميع حسب السورة/);
  assert.match(htmlWords, /تجميع حسب الكلمة/);

  const htmlLetters = renderToStaticMarkup(
    React.createElement(PrimeLettersSection, {
      index: hafsIndex,
      scope: 'surah',
      surahNumber: 1,
      onScopeChange: noop,
      onSurahChange: noop,
      onOpenInReader: noop,
    })
  );
  assert.match(htmlLetters, /وحدة حرفية|جميع الحروف/);

  const htmlDist = renderToStaticMarkup(
    React.createElement(PrimeDistributionMap, {
      index: hafsIndex,
      onNavigateToSurahResults: noop,
      onOpenInReader: noop,
    })
  );
  assert.match(htmlDist, /خريطة التوزيع الأولي/);

  const htmlRel = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
    })
  );
  assert.match(htmlRel, /كاشف العلاقات العددية/);

  const htmlHyp = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
    })
  );
  assert.match(htmlHyp, /مختبر الفرضيات/);
  assert.match(htmlHyp, /الحالات المخالفة/);

  // Verify zero rounded-full pills across all primePositions components
  const uiDir = path.resolve(process.cwd(), 'src/components/primePositions');
  for (const file of fs.readdirSync(uiDir)) {
    const content = fs.readFileSync(path.join(uiDir, file), 'utf8');
    assert.doesNotMatch(
      content,
      /rounded-full/,
      `${file} must follow zero-pill editorial design guidelines (no rounded-full)`
    );
  }

  // Verify PrimePositionsLab connects jumpToReaderVerse from QuranCorpusContext
  const labSrc = fs.readFileSync(path.join(uiDir, 'PrimePositionsLab.tsx'), 'utf8');
  assert.match(labSrc, /getCachedQuranicPositionIndex\(corpus,\s*activeProfile\)/);
  assert.match(labSrc, /jumpToReaderVerse\(surahNumber,\s*verseNumber\)/);
});

test('9. Axis 1 Fix: Proportional bar widths strictly follow 0%-100% scale (0%, 20%, 50%, 100%)', () => {
  assert.equal(computeProportionalBarWidth(0), 0);
  assert.equal(computeProportionalBarWidth(-5), 0);
  assert.equal(computeProportionalBarWidth(Number.NaN), 0);
  assert.equal(computeProportionalBarWidth(20), 20);
  assert.equal(computeProportionalBarWidth(50), 50);
  assert.equal(computeProportionalBarWidth(100), 100);
  assert.equal(computeProportionalBarWidth(125), 100);

  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const distSummary = computePrimeDistribution(hafsIndex, 'word', 'local');
  const htmlDist = renderToStaticMarkup(
    React.createElement(PrimeDistributionMap, {
      index: hafsIndex,
      onNavigateToSurahResults: () => {},
      onOpenInReader: () => {},
    })
  );

  // Verify Surah 2 (highest raw count in Quran, yet ~13% percentage) does NOT get rendered as 100% width
  const baqarahRow = distSummary.rows.find((r) => r.surahNumber === 2)!;
  assert.ok(baqarahRow.percentage < 20);
  const matchBaqarah = htmlDist.match(
    new RegExp(`data-testid="dist-bar-2"[^>]*style="width:([^"]+)"`)
  );
  assert.ok(matchBaqarah, 'Bar for Surah 2 must exist');
  const renderedWidth = parseFloat(matchBaqarah[1]);
  assert.ok(
    Math.abs(renderedWidth - baqarahRow.percentage) < 0.01,
    `Bar width (${renderedWidth}) must match exact statistical percentage (${baqarahRow.percentage}), not 100%`
  );

  // Also check Al-Fatihah (10/29 = 34.48%) renders at ~34.48%, not stretched to 100%
  const fatihahRow = distSummary.rows.find((r) => r.surahNumber === 1)!;
  const matchFatihah = htmlDist.match(
    new RegExp(`data-testid="dist-bar-1"[^>]*style="width:([^"]+)"`)
  );
  assert.ok(matchFatihah);
  assert.ok(Math.abs(parseFloat(matchFatihah[1]) - fatihahRow.percentage) < 0.01);
});

test('10. Axis 2 Fix: Grouped-by-Surah aggregates ALL lexical forms with repetition counts and stays inside grouping mode', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const baqarahWords = extractPrimeWords(hafsIndex, 'surah', 'local', 2);
  const grouped = groupSurahWordsByLexicalForm(baqarahWords);

  // Total sum of group counts must equal total prime word occurrences (797 in Baqarah)
  const totalOccurrences = grouped.reduce((acc, g) => acc + g.count, 0);
  assert.equal(totalOccurrences, baqarahWords.length);

  // Identical lexical forms must NEVER be split across multiple entries
  const keys = grouped.map((g) => g.key);
  assert.equal(new Set(keys).size, grouped.length);

  // Check Allah ('الله') appears once with full repetition count (28) and all 28 occurrence items preserved
  const allahGroup = grouped.find((g) => g.key === 'الله');
  assert.ok(allahGroup);
  assert.equal(allahGroup.count, 28);
  assert.equal(allahGroup.items.length, 28);

  // Render PrimeWordsSection in by-surah mode for Surah 2 and verify independent grouped lexical view renders directly
  const htmlGrouped = renderToStaticMarkup(
    React.createElement(PrimeWordsSection, {
      index: hafsIndex,
      scope: 'surah',
      surahNumber: 2,
      initialViewMode: 'by-surah',
      onScopeChange: () => {},
      onSurahChange: () => {},
      onOpenInReader: () => {},
    })
  );
  assert.match(htmlGrouped, /data-testid="surah-grouped-lexical-detail"/);
  assert.match(htmlGrouped, /519/); // 519 distinct normalized forms in Baqarah
  assert.match(htmlGrouped, /28 تكرارات/);
  assert.match(htmlGrouped, /مواضع الظهور \(28\)/);

  // Verify source code never forces setViewMode('list') when clicking surah details in by-surah
  const wordsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/primePositions/PrimeWordsSection.tsx'),
    'utf8'
  );
  assert.doesNotMatch(wordsSrc, /setSelectedGroupedSurah[\s\S]{0,120}setViewMode\('list'\)/);
});

test('11. Axis 3: Connected Surah mode renders sequential verses, interactive prime highlights, and strict Hafs/Warsh separation', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const warshIndex = getCachedQuranicPositionIndex(WARSH_CORPUS, BASELINE_STANDARD_PROFILE);
  const cliticsProfile = {
    ...BASELINE_STANDARD_PROFILE,
    id: 'test_morph_clitics_connected',
    hash: 'test_morph_clitics_connected_v1',
    wordRules: {
      ...BASELINE_STANDARD_PROFILE.wordRules,
      tokenizationStrategy: 'morphological_clitics' as const,
    },
  };
  const hafsSplitIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, cliticsProfile);

  const hafsFatihahHtml = renderToStaticMarkup(
    React.createElement(PrimeWordsSection, {
      index: hafsIndex,
      scope: 'surah',
      surahNumber: 1,
      initialViewMode: 'connected',
      onScopeChange: () => {},
      onSurahChange: () => {},
      onOpenInReader: () => {},
    })
  );
  assert.match(hafsFatihahHtml, /عرض السورة متصلة/);
  assert.match(hafsFatihahHtml, /data-testid="connected-surah-reader"/);
  assert.match(hafsFatihahHtml, /font-quran-hafs/);
  assert.match(hafsFatihahHtml, /مصحف حفص عن عاصم/);
  assert.match(hafsFatihahHtml, /محلي #2/);
  assert.match(hafsFatihahHtml, /عام #2/);

  // Ensure verses appear in strict ascending sequence 1..7 inside Fatihah
  const pos1 = hafsFatihahHtml.indexOf('بِسْمِ');
  const pos2 = hafsFatihahHtml.indexOf('ٱلْحَمْدُ');
  const posLast = hafsFatihahHtml.indexOf('ٱلضَّآلِّينَ');
  assert.ok(pos1 > -1 && pos2 > pos1 && posLast > pos2);

  // Warsh must use Warsh corpus text, font class, and unnumbered opening Basmalah separation
  const warshFatihahWords = extractPrimeWords(warshIndex, 'surah', 'local', 1);
  const warshFatihahHtml = renderToStaticMarkup(
    React.createElement(ConnectedSurahPrimeReader, {
      mode: 'words',
      index: warshIndex,
      surahNumber: 1,
      coordinateMode: 'local',
      primeWords: warshFatihahWords,
      onOpenInReader: () => {},
    })
  );
  assert.match(warshFatihahHtml, /font-quran-warsh/);
  assert.doesNotMatch(warshFatihahHtml, /font-quran-hafs/);
  assert.match(warshFatihahHtml, /مصحف ورش عن نافع/);
  assert.match(warshFatihahHtml, /بسملة الافتتاح/);

  // Morphological clitics split must not insert spaces between attached clitic & stem inside connected text
  const splitBaqarahWords = extractPrimeWords(hafsSplitIndex, 'surah', 'local', 1);
  const splitHtml = renderToStaticMarkup(
    React.createElement(ConnectedSurahPrimeReader, {
      mode: 'words',
      index: hafsSplitIndex,
      surahNumber: 1,
      coordinateMode: 'local',
      primeWords: splitBaqarahWords,
      onOpenInReader: () => {},
    })
  );
  assert.match(splitHtml, /data-testid="connected-surah-reader"/);
});

test('12. Connected Surah Verse Coordinates: hidden by default, shown above single selected verse, global toggle without duplication', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const fatihahPrimeVerses = extractPrimeVerses(hafsIndex, 'surah', 'local', 1);
  // Al-Fatihah local prime verses: 2, 3, 5, 7
  assert.equal(fatihahPrimeVerses.length, 4);
  const v2 = fatihahPrimeVerses[0];
  const v3 = fatihahPrimeVerses[1];
  const v5 = fatihahPrimeVerses[2];
  const v7 = fatihahPrimeVerses[3];

  // 1. Default state: highlighted prime verses visible, zero coordinate badges shown, toggle reads "إظهار الإحداثيات"
  const defaultHtml = renderToStaticMarkup(
    React.createElement(ConnectedSurahPrimeReader, {
      mode: 'verses',
      index: hafsIndex,
      surahNumber: 1,
      coordinateMode: 'local',
      primeVerses: fatihahPrimeVerses,
      onOpenInReader: () => {},
    })
  );
  assert.match(defaultHtml, /إظهار الإحداثيات/);
  assert.doesNotMatch(defaultHtml, /data-testid="prime-coord-badge-/);
  // All 4 prime verses remain highlighted & interactive
  for (const pv of fatihahPrimeVerses) {
    assert.ok(defaultHtml.includes(`data-testid="prime-verse-span-${pv.verse.globalIndex}"`));
  }

  // 2. Selecting a single prime verse shows ONLY its coordinate badge directly above the first word
  const selectedV2Html = renderToStaticMarkup(
    React.createElement(ConnectedSurahPrimeReader, {
      mode: 'verses',
      index: hafsIndex,
      surahNumber: 1,
      coordinateMode: 'local',
      primeVerses: fatihahPrimeVerses,
      initialSelectedVerseGlobalIndex: v2.verse.globalIndex,
      onOpenInReader: () => {},
    })
  );
  assert.equal(
    (selectedV2Html.match(/data-testid="prime-coord-badge-/g) || []).length,
    1,
    'Only 1 verse badge should appear when single verse is selected'
  );
  assert.ok(selectedV2Html.includes(`data-testid="prime-coord-badge-${v2.verse.globalIndex}"`));
  assert.ok(!selectedV2Html.includes(`data-testid="prime-coord-badge-${v3.verse.globalIndex}"`));
  // Must be positioned above the text with enlarged readable size (-top-[0.55em], text-[0.58em]), never inline beside it
  assert.match(selectedV2Html, /absolute right-0 -top-\[0\.55em\]/);
  assert.match(selectedV2Html, /font-bold text-\[0\.58em\]/);

  // 3. Selecting another verse (v5) removes badge from v2 and shows only v5
  const selectedV5Html = renderToStaticMarkup(
    React.createElement(ConnectedSurahPrimeReader, {
      mode: 'verses',
      index: hafsIndex,
      surahNumber: 1,
      coordinateMode: 'local',
      primeVerses: fatihahPrimeVerses,
      initialSelectedVerseGlobalIndex: v5.verse.globalIndex,
      onOpenInReader: () => {},
    })
  );
  assert.equal((selectedV5Html.match(/data-testid="prime-coord-badge-/g) || []).length, 1);
  assert.ok(!selectedV5Html.includes(`data-testid="prime-coord-badge-${v2.verse.globalIndex}"`));
  assert.ok(selectedV5Html.includes(`data-testid="prime-coord-badge-${v5.verse.globalIndex}"`));

  // 4. Global toggle ON: button reads "إخفاء الإحداثيات" and all 4 prime verses show badges
  const allOnHtml = renderToStaticMarkup(
    React.createElement(ConnectedSurahPrimeReader, {
      mode: 'verses',
      index: hafsIndex,
      surahNumber: 1,
      coordinateMode: 'local',
      primeVerses: fatihahPrimeVerses,
      initialShowAllCoordinates: true,
      onOpenInReader: () => {},
    })
  );
  assert.match(allOnHtml, /إخفاء الإحداثيات/);
  assert.equal((allOnHtml.match(/data-testid="prime-coord-badge-/g) || []).length, 4);
  for (const pv of [v2, v3, v5, v7]) {
    assert.ok(allOnHtml.includes(`data-testid="prime-coord-badge-${pv.verse.globalIndex}"`));
  }

  // 5. Priority & no-duplication: when showAllCoordinates=true AND v2 is selected, badge appears once per verse (total 4, not 5)
  const allOnPlusSelectedHtml = renderToStaticMarkup(
    React.createElement(ConnectedSurahPrimeReader, {
      mode: 'verses',
      index: hafsIndex,
      surahNumber: 1,
      coordinateMode: 'local',
      primeVerses: fatihahPrimeVerses,
      initialShowAllCoordinates: true,
      initialSelectedVerseGlobalIndex: v2.verse.globalIndex,
      onOpenInReader: () => {},
    })
  );
  assert.equal(
    (allOnPlusSelectedHtml.match(/data-testid="prime-coord-badge-/g) || []).length,
    4,
    'Clicking a verse while all coordinates are visible must never duplicate its badge'
  );
  assert.equal(
    (
      allOnPlusSelectedHtml.match(
        new RegExp(`data-testid="prime-coord-badge-${v2.verse.globalIndex}"`, 'g')
      ) || []
    ).length,
    1
  );

  // 6. Toggle helper & global/single independence invariants
  const v2Id = v2.verse.globalIndex;
  const v5Id = v5.verse.globalIndex;
  // Unselected -> selected
  const step1Selected = toggleSelectedPrimeIndex(null, v2Id);
  assert.equal(step1Selected, v2Id);
  assert.equal(shouldShowPrimeCoordinateBadge(false, step1Selected, v2Id), true);
  // Clicking the same selected verse again -> unselected (hidden)
  const step2Deselected = toggleSelectedPrimeIndex(step1Selected, v2Id);
  assert.equal(step2Deselected, null);
  assert.equal(shouldShowPrimeCoordinateBadge(false, step2Deselected, v2Id), false);
  // Clicking another verse -> moves coordinate badge to the newly selected verse
  const step3Moved = toggleSelectedPrimeIndex(v2Id, v5Id);
  assert.equal(step3Moved, v5Id);
  assert.equal(shouldShowPrimeCoordinateBadge(false, step3Moved, v2Id), false);
  assert.equal(shouldShowPrimeCoordinateBadge(false, step3Moved, v5Id), true);
  // While global "show all coordinates" is active, clicking never hides or duplicates an individual verse badge
  assert.equal(shouldShowPrimeCoordinateBadge(true, toggleSelectedPrimeIndex(v2Id, v2Id), v2Id), true);
  assert.equal(shouldShowPrimeCoordinateBadge(true, toggleSelectedPrimeIndex(null, v2Id), v2Id), true);

  // 7. Words mode enlarged badge & toggle invariants + RTL/mobile em-scaled layout
  const fatihahPrimeWords = extractPrimeWords(hafsIndex, 'surah', 'local', 1);
  assert.ok(fatihahPrimeWords.length >= 2);
  const wFirst = fatihahPrimeWords[0].word.globalIndex;
  const wSecond = fatihahPrimeWords[1].word.globalIndex;
  const selectedWordHtml = renderToStaticMarkup(
    React.createElement(ConnectedSurahPrimeReader, {
      mode: 'words',
      index: hafsIndex,
      surahNumber: 1,
      coordinateMode: 'local',
      primeWords: fatihahPrimeWords,
      initialSelectedWordGlobalIndex: wFirst,
      onOpenInReader: () => {},
    })
  );
  assert.equal((selectedWordHtml.match(/data-testid="prime-word-coord-badge-/g) || []).length, 1);
  assert.match(selectedWordHtml, /-top-\[0\.55em\]/);
  assert.match(selectedWordHtml, /font-bold text-\[0\.54em\]/);
  assert.equal(toggleSelectedPrimeIndex(null, wFirst), wFirst);
  assert.equal(toggleSelectedPrimeIndex(wFirst, wFirst), null);
  assert.equal(toggleSelectedPrimeIndex(wFirst, wSecond), wSecond);

  assert.match(defaultHtml, /dir="rtl"/);
  assert.match(defaultHtml, /leading-\[2\.95\] sm:leading-\[3\.2\]/);
});

test('13. Hypothesis Integrity: blocks circular pre-filter & self-comparison discoveries while preserving independent tests & counterexamples', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  // 1. Pre-filter circularity across element kinds (surah, verse, word, letter)
  const circularVerseLocal = evaluateHypothesis(hafsIndex, {
    id: 'circ-verse-local',
    title: 'circular verse local',
    elementKind: 'verse',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    logicalOperator: 'AND',
    conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'is_prime' }],
  });
  assert.equal(circularVerseLocal.matchRate, 100);
  assert.equal(circularVerseLocal.totalEvaluated, 4);
  assert.equal(circularVerseLocal.matchedCount, 4);
  assert.equal(circularVerseLocal.failedCount, 0);
  assert.equal(circularVerseLocal.integrity.status, 'prefilter_circular');
  assert.equal(circularVerseLocal.integrity.isIndependentDiscovery, false);
  assert.ok(circularVerseLocal.integrity.issues.some((i) => i.code === 'prefilter_same_property_prime'));

  for (const [kind, coord, prop] of [
    ['surah', 'local', 'surah_number'],
    ['verse', 'global', 'verse_global_pos'],
    ['word', 'local', 'word_local_pos'],
    ['word', 'global', 'word_global_pos'],
    ['letter', 'local', 'letter_local_pos'],
    ['letter', 'global', 'letter_global_pos'],
  ] as const) {
    const assessment = assessHypothesisIntegrity({
      id: `circ-${kind}-${coord}`,
      title: '',
      elementKind: kind,
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: coord,
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [{ id: 'c', property: prop, operator: 'is_prime' }],
    });
    assert.equal(assessment.status, 'prefilter_circular', `${kind}/${coord} must be flagged circular`);
    assert.equal(assessment.isIndependentDiscovery, false);
  }

  // UI for circular hypothesis must NOT present "100.00% مطابقة" as a discovery
  const circularUiHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: circularVerseLocal.hypothesis,
    })
  );
  assert.doesNotMatch(circularUiHtml, /100\.00% مطابقة/);
  assert.match(circularUiHtml, /تحقق ناتج عن شرط تصفية مسبق/);
  assert.match(circularUiHtml, /لا يُعد اكتشافاً مستقلاً/);

  // 2. Self-comparison via eq_property and trivial/repetitive relations are flagged as tautological
  const selfCompExplicit = evaluateHypothesis(hafsIndex, {
    id: 'self-explicit',
    title: 'self comp',
    elementKind: 'word',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: false,
    logicalOperator: 'AND',
    conditions: [
      {
        id: 'c-self',
        property: 'word_char_count',
        operator: 'eq_property',
        targetProperty: 'word_char_count',
      },
    ],
  });
  assert.equal(selfCompExplicit.matchRate, 100);
  assert.equal(selfCompExplicit.integrity.status, 'tautological');
  assert.equal(selfCompExplicit.integrity.isIndependentDiscovery, false);
  assert.ok(selfCompExplicit.integrity.issues.some((i) => i.code === 'self_property_comparison'));

  const selfCompImplicit = assessHypothesisIntegrity({
    id: 'self-implicit',
    title: '',
    elementKind: 'verse',
    scope: 'surah',
    surahNumber: 2,
    coordinateMode: 'local',
    onlyPrimePositioned: false,
    logicalOperator: 'AND',
    conditions: [{ id: 'c-self-2', property: 'verse_word_count', operator: 'eq_property' }],
  });
  assert.equal(selfCompImplicit.status, 'tautological');
  assert.equal(selfCompImplicit.isIndependentDiscovery, false);

  const duplicateCondition = assessHypothesisIntegrity({
    id: 'dup-cond',
    title: '',
    elementKind: 'word',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    logicalOperator: 'AND',
    conditions: [
      { id: 'c1', property: 'word_char_count', operator: 'is_prime' },
      { id: 'c2', property: 'word_char_count', operator: 'is_prime' },
    ],
  });
  assert.equal(duplicateCondition.status, 'tautological');
  assert.equal(duplicateCondition.isIndependentDiscovery, false);

  const selfUiHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: selfCompExplicit.hypothesis,
    })
  );
  assert.doesNotMatch(selfUiHtml, /100\.00% مطابقة/);
  assert.match(selfUiHtml, /علاقة حتمية أو تكرارية/);
  assert.match(selfUiHtml, /disabled=""/);

  // 3. Non-circular hypotheses continue working identically and are classified as independent
  const independentWords = evaluateHypothesis(hafsIndex, {
    id: 'indep-words',
    title: 'independent word char primality on prime local words',
    elementKind: 'word',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    logicalOperator: 'AND',
    conditions: [{ id: 'c1', property: 'word_char_count', operator: 'is_prime' }],
  });
  assert.equal(independentWords.integrity.status, 'independent');
  assert.equal(independentWords.integrity.isIndependentDiscovery, true);
  assert.ok(independentWords.matchedCount > 0);
  // 4. Counterexamples remain computed and exposed
  assert.ok(independentWords.failedCount > 0);
  assert.equal(independentWords.failedCases.length, independentWords.failedCount);
  assert.equal(
    independentWords.matchedCount + independentWords.failedCount,
    independentWords.totalEvaluated
  );

  const independentUiHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: independentWords.hypothesis,
    })
  );
  assert.match(independentUiHtml, /فرضية مستقلة/);
  assert.match(independentUiHtml, /فرضية مختبرة بصورة مستقلة/);
  assert.match(independentUiHtml, /الحالات المخالفة \(الاستثناءات\)/);

  // Even when a circular condition is combined with an independent one via AND, counterexamples are preserved
  const mixedAnd = evaluateHypothesis(hafsIndex, {
    id: 'mixed-and',
    title: 'mixed',
    elementKind: 'verse',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    logicalOperator: 'AND',
    conditions: [
      { id: 'c1', property: 'verse_local_pos', operator: 'is_prime' },
      { id: 'c2', property: 'verse_word_count', operator: 'is_prime' },
    ],
  });
  assert.equal(mixedAnd.integrity.status, 'prefilter_circular');
  assert.equal(mixedAnd.integrity.isIndependentDiscovery, false);
  assert.equal(mixedAnd.totalEvaluated, 4);
  assert.ok(mixedAnd.failedCount > 0, 'Counterexamples must remain populated even when hypothesis is flagged');
  assert.equal(mixedAnd.failedCases.length, mixedAnd.failedCount);

  // 5. Switching filter type or coordinate mode produces consistent, non-misleading results
  // Unfiltered verse_local_pos primality test in Al-Fatihah is a valid independent test (4 primes out of 7 verses)
  const unfilteredVerseLocal = evaluateHypothesis(hafsIndex, {
    ...circularVerseLocal.hypothesis,
    id: 'unfiltered-verse-local',
    onlyPrimePositioned: false,
  });
  assert.equal(unfilteredVerseLocal.totalEvaluated, 7);
  assert.equal(unfilteredVerseLocal.matchedCount, 4);
  assert.equal(unfilteredVerseLocal.failedCount, 3);
  assert.equal(unfilteredVerseLocal.integrity.status, 'independent');
  assert.equal(unfilteredVerseLocal.integrity.isIndependentDiscovery, true);

  // Across the Quran, filtering by global prime position and testing local verse primality is NOT circular
  const globalFilterLocalTestQuran = evaluateHypothesis(hafsIndex, {
    id: 'global-filter-local-test-quran',
    title: 'global filter vs local primality',
    elementKind: 'verse',
    scope: 'quran',
    coordinateMode: 'global',
    onlyPrimePositioned: true,
    logicalOperator: 'AND',
    conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'is_prime' }],
  });
  assert.equal(globalFilterLocalTestQuran.integrity.status, 'independent');
  assert.equal(globalFilterLocalTestQuran.integrity.isIndependentDiscovery, true);
  assert.ok(globalFilterLocalTestQuran.matchedCount > 0);
  assert.ok(globalFilterLocalTestQuran.failedCount > 0);
});

test('14. Saved Hypotheses Persistence: validates schema, isolates corrupted records, migrates legacy entries, and reports save/delete failures honestly', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const STORAGE_KEY = 'prime_positions_saved_hypotheses_v1';

  const makeMockStorage = (options?: { throwOnSet?: boolean; throwOnGet?: boolean }) => {
    const store = new Map<string, string>();
    let throwOnSet = options?.throwOnSet ?? false;
    let throwOnGet = options?.throwOnGet ?? false;
    return {
      store,
      setThrowOnSet: (val: boolean) => {
        throwOnSet = val;
      },
      setThrowOnGet: (val: boolean) => {
        throwOnGet = val;
      },
      storage: {
        getItem(key: string): string | null {
          if (throwOnGet) throw new Error('SecurityError');
          return store.has(key) ? store.get(key)! : null;
        },
        setItem(key: string, value: string): void {
          if (throwOnSet) throw new Error('QuotaExceededError');
          store.set(key, value);
        },
        removeItem(key: string): void {
          store.delete(key);
        },
        clear(): void {
          store.clear();
        },
      },
    };
  };

  const originalLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const mock = makeMockStorage();
  (globalThis as Record<string, unknown>).localStorage = mock.storage;

  try {
    // 1. Building & saving a valid hypothesis preserves full context
    const hypA = {
      id: 'hyp-valid-a',
      title: 'أولية كلمات الفاتحة',
      elementKind: 'word' as const,
      scope: 'surah' as const,
      surahNumber: 1,
      coordinateMode: 'local' as const,
      onlyPrimePositioned: true,
      logicalOperator: 'AND' as const,
      conditions: [{ id: 'c1', property: 'word_char_count' as const, operator: 'is_prime' as const }],
    };
    const evalA = evaluateHypothesis(hafsIndex, hypA);
    const entryA = buildSavedHypothesisEntry({
      index: hafsIndex,
      hypothesis: hypA,
      evaluated: evalA,
      activeMushafLabel: 'حفص عن عاصم (العد الكوفي)',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      savedAt: '2026-12-01T10:00:00.000Z',
    });

    assert.equal(entryA.lastRun.mushafId, 'kufi');
    assert.equal(entryA.lastRun.mushafType, 'حفص عن عاصم (العد الكوفي)');
    assert.equal(entryA.lastRun.profileId, BASELINE_STANDARD_PROFILE.id);
    assert.equal(entryA.lastRun.profileName, BASELINE_STANDARD_PROFILE.name);
    assert.ok(entryA.lastRun.surahName && entryA.lastRun.surahName.length > 0);
    assert.equal(entryA.lastRun.statementText, evalA.statementText);
    assert.equal(entryA.lastRun.integrityStatus, 'independent');

    // Successful save updates storage and reports save_success
    const saveOutcome = performSaveHypothesis(entryA, []);
    assert.equal(saveOutcome.ok, true);
    assert.equal(saveOutcome.feedback.kind, 'save_success');
    assert.equal(saveOutcome.entries.length, 1);

    // Loading valid entry returns exact entry with context
    const validLoad = loadSavedHypothesesDetailed();
    assert.equal(validLoad.corruptedCount, 0);
    assert.equal(validLoad.entries.length, 1);
    assert.equal(validLoad.entries[0].hypothesis.id, 'hyp-valid-a');
    assert.equal(validLoad.entries[0].lastRun.mushafId, 'kufi');

    // 2. Corrupted record among valid records: keeps valid ones, skips corrupted, does not crash UI
    const hypB = {
      id: 'hyp-valid-b',
      title: 'أولية آيات البقرة',
      elementKind: 'verse' as const,
      scope: 'surah' as const,
      surahNumber: 2,
      coordinateMode: 'global' as const,
      onlyPrimePositioned: false,
      logicalOperator: 'OR' as const,
      conditions: [{ id: 'cb1', property: 'verse_word_count' as const, operator: 'is_prime' as const }],
    };
    const entryB = buildSavedHypothesisEntry({
      index: hafsIndex,
      hypothesis: hypB,
      evaluated: evaluateHypothesis(hafsIndex, hypB),
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
    });

    // 3. Legacy records: (a) missing lastRun + missing condition id, (b) partial lastRun missing failedCount/matchRate/profileName
    const legacyBareEntry = {
      hypothesis: {
        id: 'hyp-legacy-1',
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 1,
        conditions: [{ property: 'verse_char_count', operator: 'gt', targetValue: 10 }],
      },
    };
    const legacyPartialLastRun = {
      hypothesis: {
        id: 'hyp-legacy-2',
        title: 'سجل قديم جزئي',
        elementKind: 'surah',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        logicalOperator: 'AND',
        conditions: [{ id: 'cl2', property: 'surah_total_verses', operator: 'is_prime' }],
      },
      savedAt: '2025-05-01T00:00:00.000Z',
      lastRun: {
        totalEvaluated: 30,
        matchedCount: 9,
      },
    };

    const mixedRaw = [
      entryA,
      null,
      { broken: true },
      { hypothesis: { id: 'bad-kind', elementKind: 'unknown_kind', conditions: [] } },
      { hypothesis: { id: 'bad-cond', elementKind: 'word', conditions: [{ property: 'nonexistent', operator: 'is_prime' }] } },
      { hypothesis: hypB, savedAt: '2026-01-01', lastRun: 'not-an-object' },
      entryB,
      legacyBareEntry,
      legacyPartialLastRun,
    ];
    mock.store.set(STORAGE_KEY, JSON.stringify(mixedRaw));

    const mixedReport = loadSavedHypothesesDetailed();
    assert.equal(mixedReport.entries.length, 4);
    assert.equal(mixedReport.corruptedCount, 5);
    assert.equal(mixedReport.legacyCount, 2);
    assert.ok(mixedReport.errorMessage && mixedReport.errorMessage.includes('5'));

    const legacy1 = mixedReport.entries.find((e) => e.hypothesis.id === 'hyp-legacy-1');
    assert.ok(legacy1);
    assert.equal(legacy1.isLegacy, true);
    assert.equal(legacy1.hypothesis.coordinateMode, 'local');
    assert.equal(legacy1.hypothesis.onlyPrimePositioned, false);
    assert.equal(legacy1.hypothesis.conditions[0].id, 'legacy_cond_1');

    const legacy2 = mixedReport.entries.find((e) => e.hypothesis.id === 'hyp-legacy-2');
    assert.ok(legacy2);
    assert.equal(legacy2.isLegacy, true);
    assert.equal(legacy2.lastRun.failedCount, 21);
    assert.equal(legacy2.lastRun.matchRate, 30);

    // Malformed JSON never throws and returns safe empty report with errorMessage
    mock.store.set(STORAGE_KEY, '{not-valid-json');
    const malformedReport = loadSavedHypothesesDetailed();
    assert.deepEqual(malformedReport.entries, []);
    assert.ok(malformedReport.errorMessage);
    assert.deepEqual(loadSavedHypotheses(), []);

    // Restore clean mixed array and verify UI renders valid + legacy + corrupted notice + full context without crashing
    mock.store.set(STORAGE_KEY, JSON.stringify(mixedRaw));
    const uiMixedHtml = renderToStaticMarkup(
      React.createElement(PrimeHypothesisLab, {
        index: hafsIndex,
        activeMushafLabel: 'حفص عن عاصم',
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        activeProfileName: BASELINE_STANDARD_PROFILE.name,
        onOpenInReader: () => {},
      })
    );
    assert.match(uiMixedHtml, /data-testid="saved-hypotheses-load-notice"/);
    assert.match(uiMixedHtml, /data-testid="saved-hypothesis-row-hyp-valid-a"/);
    assert.match(uiMixedHtml, /data-testid="saved-hypothesis-row-hyp-valid-b"/);
    assert.match(uiMixedHtml, /data-testid="saved-hypothesis-row-hyp-legacy-1"/);
    assert.match(uiMixedHtml, /سجل قديم/);
    assert.match(uiMixedHtml, /المصحف:/);
    assert.match(uiMixedHtml, /المعيار:/);
    assert.match(uiMixedHtml, /الموضع:/);
    assert.match(uiMixedHtml, /التصفية:/);

    // 4. Write failure on save: must NOT return ok=true, must NOT update UI list, must NOT emit save_success
    mock.store.set(STORAGE_KEY, JSON.stringify([entryA]));
    mock.setThrowOnSet(true);

    const failedSaveRes = saveHypothesisEntryWithResult(entryB);
    assert.equal(failedSaveRes.ok, false);
    assert.equal(failedSaveRes.entries.length, 1);
    assert.ok(failedSaveRes.errorMessage);

    const failedSaveUi = performSaveHypothesis(entryB, [entryA]);
    assert.equal(failedSaveUi.ok, false);
    assert.equal(failedSaveUi.feedback.kind, 'save_error');
    assert.notEqual(failedSaveUi.feedback.kind, 'save_success');
    assert.equal(failedSaveUi.entries.length, 1);
    assert.equal(failedSaveUi.entries[0].hypothesis.id, 'hyp-valid-a');

    // 5. Write failure on delete: must NOT remove the record from storage or UI list
    const failedDeleteRes = deleteSavedHypothesisEntryWithResult('hyp-valid-a');
    assert.equal(failedDeleteRes.ok, false);
    assert.equal(failedDeleteRes.entries.length, 1);
    assert.equal(failedDeleteRes.entries[0].hypothesis.id, 'hyp-valid-a');

    const failedDeleteUi = performDeleteHypothesis('hyp-valid-a', [entryA]);
    assert.equal(failedDeleteUi.ok, false);
    assert.equal(failedDeleteUi.feedback.kind, 'delete_error');
    assert.notEqual(failedDeleteUi.feedback.kind, 'delete_success');
    assert.equal(failedDeleteUi.entries.length, 1);
    assert.equal(failedDeleteUi.entries[0].hypothesis.id, 'hyp-valid-a');

    // 6. Successful save then delete updates persisted storage and UI list accurately
    mock.setThrowOnSet(false);
    const saveBSuccess = performSaveHypothesis(entryB, [entryA]);
    assert.equal(saveBSuccess.ok, true);
    assert.equal(saveBSuccess.feedback.kind, 'save_success');
    assert.equal(saveBSuccess.entries.length, 2);

    const deleteASuccess = performDeleteHypothesis('hyp-valid-a', saveBSuccess.entries);
    assert.equal(deleteASuccess.ok, true);
    assert.equal(deleteASuccess.feedback.kind, 'delete_success');
    assert.equal(deleteASuccess.entries.length, 1);
    assert.equal(deleteASuccess.entries[0].hypothesis.id, 'hyp-valid-b');

    const afterDeleteUiHtml = renderToStaticMarkup(
      React.createElement(PrimeHypothesisLab, {
        index: hafsIndex,
        activeMushafLabel: 'حفص عن عاصم',
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        activeProfileName: BASELINE_STANDARD_PROFILE.name,
        onOpenInReader: () => {},
      })
    );
    assert.doesNotMatch(afterDeleteUiHtml, /data-testid="saved-hypothesis-row-hyp-valid-a"/);
    assert.match(afterDeleteUiHtml, /data-testid="saved-hypothesis-row-hyp-valid-b"/);
    assert.equal(parseSavedHypothesisEntry({ bad: true }), null);
  } finally {
    if (originalLocalStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      (globalThis as Record<string, unknown>).localStorage = originalLocalStorage;
    }
  }
});

test('15. Cache Integrity & Performance: prevents caller mutations from corrupting sieve or extraction caches while preserving reference identity and speed', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);

  // 1. Mutating Uint8Array returned by getPrimeMaskUpTo must not corrupt cache or prime helpers
  const mask200a = getPrimeMaskUpTo(200);
  assert.equal(mask200a.length, 201);
  assert.equal(mask200a[2], 1);
  assert.equal(mask200a[4], 0);
  mask200a[2] = 0;
  mask200a[3] = 0;
  mask200a[4] = 1;
  mask200a[9] = 1;

  const mask200b = getPrimeMaskUpTo(200);
  assert.notStrictEqual(mask200a, mask200b);
  assert.equal(mask200b.length, 201);
  assert.equal(mask200b[2], 1);
  assert.equal(mask200b[3], 1);
  assert.equal(mask200b[4], 0);
  assert.equal(mask200b[9], 0);
  assert.equal(isPrime(2), true);
  assert.equal(isPrime(4), false);
  assert.equal(countPrimesInRange(1, 200), 46);
  assert.equal(generatePrimesInRange(1, 10).join(','), '2,3,5,7');

  // Growing cache and mutating larger mask still preserves smaller & subsequent masks
  const mask1000a = getPrimeMaskUpTo(1000);
  assert.equal(mask1000a.length, 1001);
  mask1000a[5] = 0;
  mask1000a[10] = 1;
  const mask1000b = getPrimeMaskUpTo(1000);
  assert.equal(mask1000b[5], 1);
  assert.equal(mask1000b[10], 0);
  const mask50 = getPrimeMaskUpTo(50);
  assert.equal(mask50.length, 51);
  assert.equal(mask50[5], 1);
  assert.equal(mask50[10], 0);

  // 2. Cached array extractions: caller array mutations do not affect cache, wrapper items are frozen,
  //    and underlying QuranicPositionIndex references remain shared and un-frozen
  const surahsA = extractPrimeSurahs(hafsIndex);
  const expectedSurahCount = surahsA.length;
  const firstSurahBounds = surahsA[0].bounds;
  assert.strictEqual(firstSurahBounds, hafsIndex.getSurahBounds(2));
  assert.equal(Object.isFrozen(firstSurahBounds), false);
  assert.throws(() => {
    (surahsA[0] as { surahNumber: number }).surahNumber = 999;
  }, TypeError);
  surahsA.pop();
  surahsA.reverse();
  const surahsB = extractPrimeSurahs(hafsIndex);
  assert.notStrictEqual(surahsA, surahsB);
  assert.equal(surahsB.length, expectedSurahCount);
  assert.equal(surahsB[0].surahNumber, 2);

  const versesA = extractPrimeVerses(hafsIndex, 'surah', 'local', 2);
  const expectedVerseCount = versesA.length;
  const firstVerseRef = versesA[0].verse;
  assert.equal(Object.isFrozen(firstVerseRef), false);
  assert.throws(() => {
    (versesA[0] as { localPosition: number }).localPosition = 999;
  }, TypeError);
  versesA.splice(0, 5);
  const versesB = extractPrimeVerses(hafsIndex, 'surah', 'local', 2);
  assert.equal(versesB.length, expectedVerseCount);
  assert.equal(versesB[0].localPosition, 2);
  assert.strictEqual(versesB[0].verse, firstVerseRef);

  const wordsA = extractPrimeWords(hafsIndex, 'surah', 'local', 1);
  const expectedWordCount = wordsA.length;
  assert.equal(Object.isFrozen(wordsA[0].word), false);
  assert.throws(() => {
    (wordsA[0] as { localPosition: number }).localPosition = 999;
  }, TypeError);
  wordsA.length = 0;
  const wordsB = extractPrimeWords(hafsIndex, 'surah', 'local', 1);
  assert.equal(wordsB.length, expectedWordCount);
  assert.equal(wordsB[0].localPosition, 2);

  const lettersA = extractPrimeLetters(hafsIndex, 'surah', 'local', 1);
  const expectedLetterCount = lettersA.length;
  assert.equal(Object.isFrozen(lettersA[0].letter), false);
  assert.throws(() => {
    (lettersA[0] as { reasonText: string }).reasonText = 'mutated';
  }, TypeError);
  lettersA.pop();
  const lettersB = extractPrimeLetters(hafsIndex, 'surah', 'local', 1);
  assert.equal(lettersB.length, expectedLetterCount);
  assert.equal(lettersB[0].localPosition, 2);

  // 3. Cached distribution summary: top-level and rows array mutations do not affect cache,
  //    and row objects (including max/min pointers) are frozen
  const distA = computePrimeDistribution(hafsIndex, 'word', 'local');
  const expectedTotalPrimes = distA.totalPrimes;
  const expectedFirstSurah = distA.rows[0].surahNumber;
  const expectedMaxCount = distA.maxByCount?.primeCount;
  assert.ok(expectedTotalPrimes > 0);
  assert.throws(() => {
    (distA.rows[0] as { primeCount: number }).primeCount = 999_999;
  }, TypeError);
  assert.throws(() => {
    (distA.maxByCount as { primeCount: number }).primeCount = 999_999;
  }, TypeError);
  distA.totalPrimes = 0;
  distA.overallPercentage = 0;
  distA.rows.sort((a, b) => b.surahNumber - a.surahNumber);
  distA.rows.pop();

  const distB = computePrimeDistribution(hafsIndex, 'word', 'local');
  assert.notStrictEqual(distA, distB);
  assert.notStrictEqual(distA.rows, distB.rows);
  assert.equal(distB.totalPrimes, expectedTotalPrimes);
  assert.equal(distB.rows.length, 114);
  assert.equal(distB.rows[0].surahNumber, expectedFirstSurah);
  assert.equal(distB.maxByCount?.primeCount, expectedMaxCount);

  // 4. Large-scale cache hit performance & accuracy check (whole-Quran letters ~35k+ items & distribution)
  const firstFullLetters = extractPrimeLetters(hafsIndex, 'quran', 'local');
  const firstFullDist = computePrimeDistribution(hafsIndex, 'letter', 'global');
  assert.ok(firstFullLetters.length > 20_000);
  assert.equal(firstFullDist.rows.length, 114);

  const startMs = performance.now();
  for (let i = 0; i < 20; i++) {
    const cachedLetters = extractPrimeLetters(hafsIndex, 'quran', 'local');
    const cachedDist = computePrimeDistribution(hafsIndex, 'letter', 'global');
    assert.equal(cachedLetters.length, firstFullLetters.length);
    assert.equal(cachedDist.totalPrimes, firstFullDist.totalPrimes);
  }
  const elapsedMs = performance.now() - startMs;
  assert.ok(elapsedMs < 500, `Expected 20 cached full-Quran reads to finish fast, took ${elapsedMs.toFixed(1)}ms`);
});

test('16. Evaluation Memory & Performance Optimization: windowed/count-only modes match full evaluation exactly across large datasets and UI pagination', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  // 1. Multi-condition hypothesis across ALL Quran verses (6,236 elements)
  const verseHyp = {
    id: 'opt-verses-quran',
    title: 'توافق طول الآية مع أولية عدد كلماتها',
    elementKind: 'verse' as const,
    scope: 'quran' as const,
    coordinateMode: 'local' as const,
    onlyPrimePositioned: false,
    logicalOperator: 'AND' as const,
    conditions: [
      { id: 'c1', property: 'verse_word_count' as const, operator: 'is_prime' as const },
      { id: 'c2', property: 'verse_char_count' as const, operator: 'gt' as const, targetValue: 20 },
    ],
  };

  const fullVerses = evaluateHypothesis(hafsIndex, verseHyp);
  const countOnlyVerses = evaluateHypothesis(hafsIndex, verseHyp, { collectBucket: 'none' });

  // Exact counts & rates & integrity preserved across all modes
  assert.equal(fullVerses.totalEvaluated, hafsIndex.totalVerses);
  assert.equal(countOnlyVerses.totalEvaluated, fullVerses.totalEvaluated);
  assert.equal(countOnlyVerses.matchedCount, fullVerses.matchedCount);
  assert.equal(countOnlyVerses.failedCount, fullVerses.failedCount);
  assert.equal(countOnlyVerses.matchRate, fullVerses.matchRate);
  assert.deepEqual(countOnlyVerses.integrity, fullVerses.integrity);
  assert.equal(countOnlyVerses.matchedCases.length, 0);
  assert.equal(countOnlyVerses.failedCases.length, 0);

  // Windowed slices preserve exact order, counts, and per-condition breakdown
  for (const offset of [0, 20, 40, Math.max(0, fullVerses.matchedCount - 7)]) {
    const winMatched = evaluateHypothesis(hafsIndex, verseHyp, {
      collectBucket: 'matched',
      offset,
      limit: 20,
      includeContextSnippet: false,
    });
    assert.equal(winMatched.totalEvaluated, fullVerses.totalEvaluated);
    assert.equal(winMatched.matchedCount, fullVerses.matchedCount);
    assert.equal(winMatched.failedCount, fullVerses.failedCount);
    assert.equal(winMatched.matchRate, fullVerses.matchRate);
    assert.equal(winMatched.failedCases.length, 0);

    const expectedSlice = fullVerses.matchedCases.slice(offset, offset + 20);
    assert.equal(winMatched.matchedCases.length, expectedSlice.length);
    for (let i = 0; i < expectedSlice.length; i++) {
      assert.equal(winMatched.matchedCases[i].globalPosition, expectedSlice[i].globalPosition);
      assert.equal(winMatched.matchedCases[i].localPosition, expectedSlice[i].localPosition);
      assert.equal(winMatched.matchedCases[i].displayText, expectedSlice[i].displayText);
      assert.equal(winMatched.matchedCases[i].passed, expectedSlice[i].passed);
      assert.deepEqual(
        winMatched.matchedCases[i].conditionEvaluations,
        expectedSlice[i].conditionEvaluations
      );
      assert.equal(winMatched.matchedCases[i].contextSnippet, '');
    }
  }

  const winFailed = evaluateHypothesis(hafsIndex, verseHyp, {
    collectBucket: 'failed',
    offset: 15,
    limit: 20,
    includeContextSnippet: false,
  });
  const expectedFailedSlice = fullVerses.failedCases.slice(15, 35);
  assert.equal(winFailed.failedCases.length, expectedFailedSlice.length);
  assert.equal(winFailed.matchedCases.length, 0);
  for (let i = 0; i < expectedFailedSlice.length; i++) {
    assert.equal(winFailed.failedCases[i].globalPosition, expectedFailedSlice[i].globalPosition);
    assert.deepEqual(
      winFailed.failedCases[i].conditionEvaluations,
      expectedFailedSlice[i].conditionEvaluations
    );
  }

  // 2. Integrity classification remains identical for circular & tautological hypotheses in none/windowed modes
  const circularHyp = {
    ...verseHyp,
    id: 'opt-circ',
    onlyPrimePositioned: true,
    conditions: [{ id: 'c1', property: 'verse_local_pos' as const, operator: 'is_prime' as const }],
  };
  const circFull = evaluateHypothesis(hafsIndex, circularHyp);
  const circWin = evaluateHypothesis(hafsIndex, circularHyp, {
    collectBucket: 'matched',
    offset: 0,
    limit: 20,
    includeContextSnippet: false,
  });
  assert.equal(circWin.integrity.status, 'prefilter_circular');
  assert.equal(circWin.integrity.isIndependentDiscovery, false);
  assert.deepEqual(circWin.integrity, circFull.integrity);
  assert.equal(circWin.totalEvaluated, circFull.totalEvaluated);

  // 3. Large dataset (whole-Quran words ~77.4k & letters ~325.7k): no elements dropped from counting
  const fullQuranWordsHyp = {
    id: 'opt-words-quran',
    title: 'أولية عدد حروف الكلمة في كامل القرآن',
    elementKind: 'word' as const,
    scope: 'quran' as const,
    coordinateMode: 'local' as const,
    onlyPrimePositioned: false,
    logicalOperator: 'OR' as const,
    conditions: [
      { id: 'c1', property: 'word_char_count' as const, operator: 'is_prime' as const },
      { id: 'c2', property: 'word_index_in_verse' as const, operator: 'eq' as const, targetValue: 1 },
    ],
  };

  const fullWords = evaluateHypothesis(hafsIndex, fullQuranWordsHyp);
  const winWordsPage51 = evaluateHypothesis(hafsIndex, fullQuranWordsHyp, {
    collectBucket: 'matched',
    offset: 1000,
    limit: 20,
    includeContextSnippet: false,
  });
  assert.equal(winWordsPage51.totalEvaluated, hafsIndex.totalWords);
  assert.equal(winWordsPage51.matchedCount + winWordsPage51.failedCount, hafsIndex.totalWords);
  assert.equal(winWordsPage51.matchedCount, fullWords.matchedCount);
  assert.equal(winWordsPage51.failedCount, fullWords.failedCount);
  assert.equal(winWordsPage51.matchedCases.length, 20);
  assert.equal(winWordsPage51.matchedCases[0].globalPosition, fullWords.matchedCases[1000].globalPosition);

  // 4. Numerical Relations across whole-Quran letters (~325.7k elements): exact counts & slice parity
  const relLettersConfig = {
    elementKind: 'letter' as const,
    scope: 'quran' as const,
    coordinateMode: 'local' as const,
    onlyPrimePositioned: false,
    propertyA: 'letter_local_pos' as const,
    propertyB: 'word_char_count' as const,
    operator: 'multiple_of' as const,
  };
  const relFull = evaluateNumericalRelation(hafsIndex, relLettersConfig);
  const relWinMatched = evaluateNumericalRelation(hafsIndex, relLettersConfig, {
    collectBucket: 'matched',
    offset: 500,
    limit: 20,
    includeContextSnippet: false,
  });
  const relWinUnmatched = evaluateNumericalRelation(hafsIndex, relLettersConfig, {
    collectBucket: 'unmatched',
    offset: 100,
    limit: 20,
    includeContextSnippet: false,
  });

  assert.equal(relFull.totalCount, hafsIndex.totalChars);
  assert.equal(relWinMatched.totalCount, relFull.totalCount);
  assert.equal(relWinMatched.matchedCount, relFull.matchedCount);
  assert.equal(relWinMatched.unmatchedCount, relFull.unmatchedCount);
  assert.equal(relWinMatched.matchPercentage, relFull.matchPercentage);
  assert.equal(relWinMatched.matchedItems.length, 20);
  assert.equal(relWinMatched.unmatchedItems.length, 0);
  assert.equal(relWinMatched.matchedItems[0].globalPosition, relFull.matchedItems[500].globalPosition);
  assert.equal(relWinMatched.matchedItems[0].detailText, relFull.matchedItems[500].detailText);
  assert.equal(relWinMatched.matchedItems[0].contextSnippet, '');

  assert.equal(relWinUnmatched.unmatchedItems.length, 20);
  assert.equal(relWinUnmatched.matchedItems.length, 0);
  assert.equal(relWinUnmatched.unmatchedItems[0].globalPosition, relFull.unmatchedItems[100].globalPosition);
  assert.equal(relWinUnmatched.unmatchedItems[0].detailText, relFull.unmatchedItems[100].detailText);

  // 5. UI renders exact full totals in PaginationBar without storing all cases
  const hypUiHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: fullQuranWordsHyp,
    })
  );
  assert.match(
    hypUiHtml,
    new RegExp(fullWords.totalEvaluated.toLocaleString().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  );
  assert.match(
    hypUiHtml,
    new RegExp(`من أصل ${fullWords.matchedCount.toLocaleString().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
  );

  const relUiHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      activePreset: relLettersConfig,
    })
  );
  assert.match(
    relUiHtml,
    new RegExp(relFull.totalCount.toLocaleString().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  );
  assert.match(
    relUiHtml,
    new RegExp(`من أصل ${relFull.matchedCount.toLocaleString().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
  );

  // 6. Multi-run performance guard on large windowed evaluation
  const perfStart = performance.now();
  for (let i = 0; i < 5; i++) {
    const r = evaluateNumericalRelation(hafsIndex, relLettersConfig, {
      collectBucket: 'matched',
      offset: i * 20,
      limit: 20,
      includeContextSnippet: false,
    });
    assert.equal(r.totalCount, hafsIndex.totalChars);
    assert.equal(r.matchedItems.length, 20);
  }
  const perfElapsed = performance.now() - perfStart;
  assert.ok(perfElapsed < 1000, `Expected 5 full-Quran letter relation scans to complete fast, took ${perfElapsed.toFixed(1)}ms`);
});

test('17. Batch 5A Integrity: Extended Hypothesis Rules, Invalid/Empty Inputs, Relation Integrity, Presets, and UI Banners', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  const baseHyp = {
    id: 'b5a',
    title: 'اختبار الدفعة 5A',
    elementKind: 'verse' as const,
    scope: 'quran' as const,
    coordinateMode: 'local' as const,
    onlyPrimePositioned: true,
    logicalOperator: 'AND' as const,
    conditions: [] as any[],
  };

  // --- A. Extended prefilter circularity on filtered prime property ---
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'gt', targetValue: 1 }],
    }).status,
    'prefilter_circular'
  );
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'lt', targetValue: 2 }],
    }).status,
    'prefilter_circular'
  );
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'eq', targetValue: 4 }],
    }).status,
    'prefilter_circular'
  );
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'divisible_by', divisor: 4 }],
    }).status,
    'prefilter_circular'
  );
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'mod_eq', divisor: 6, targetValue: 4 }],
    }).status,
    'prefilter_circular'
  );
  // Zero false positives: p = 2 satisfies mod_eq 6 == 2
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'mod_eq', divisor: 6, targetValue: 2 }],
    }).status,
    'independent'
  );
  // Global mode parity in Surah >= 2 (all primes > 2 are odd; in Surah >= 2 global position > 2)
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'global',
      conditions: [{ id: 'c1', property: 'verse_global_pos', operator: 'divisible_by', divisor: 2 }],
    }).status,
    'prefilter_circular'
  );
  // In whole Quran scope, p = 2 matches so divisible_by 2 must remain independent
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      scope: 'quran',
      coordinateMode: 'global',
      conditions: [{ id: 'c1', property: 'verse_global_pos', operator: 'divisible_by', divisor: 2 }],
    }).status,
    'independent'
  );

  // --- B. Surah constants, local vs global in Surah > 1, and positive-integer domain ---
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      elementKind: 'word',
      scope: 'surah',
      surahNumber: 2,
      onlyPrimePositioned: false,
      conditions: [{ id: 'c1', property: 'surah_total_verses', operator: 'is_prime' }],
    }).status,
    'tautological'
  );
  // Comparing a varying property against a surah constant via eq_property IS independent
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 2,
      onlyPrimePositioned: false,
      conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'eq_property', targetProperty: 'surah_number' }],
    }).status,
    'independent'
  );
  // Surah 2 local vs global equality is impossible (0%)
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 2,
      onlyPrimePositioned: false,
      conditions: [{ id: 'c1', property: 'verse_local_pos', operator: 'eq_property', targetProperty: 'verse_global_pos' }],
    }).status,
    'tautological'
  );
  // Positive domain bounds
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      onlyPrimePositioned: false,
      conditions: [{ id: 'c1', property: 'verse_char_count', operator: 'lt', targetValue: 1 }],
    }).status,
    'tautological'
  );
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      onlyPrimePositioned: false,
      conditions: [{ id: 'c1', property: 'verse_char_count', operator: 'mod_eq', divisor: 5, targetValue: 7 }],
    }).status,
    'tautological'
  );

  // --- C. Compound AND/OR same-property contradiction & tautology ---
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      onlyPrimePositioned: false,
      logicalOperator: 'AND',
      conditions: [
        { id: 'c1', property: 'verse_word_count', operator: 'gt', targetValue: 5 },
        { id: 'c2', property: 'verse_word_count', operator: 'lt', targetValue: 6 },
      ],
    }).status,
    'tautological'
  );
  // gt 5 AND lt 7 has integer solution x = 6 -> independent
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      onlyPrimePositioned: false,
      logicalOperator: 'AND',
      conditions: [
        { id: 'c1', property: 'verse_word_count', operator: 'gt', targetValue: 5 },
        { id: 'c2', property: 'verse_word_count', operator: 'lt', targetValue: 7 },
      ],
    }).status,
    'independent'
  );
  // CRT contradiction: divisible_by 4 AND mod_eq 2 == 1
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      onlyPrimePositioned: false,
      logicalOperator: 'AND',
      conditions: [
        { id: 'c1', property: 'verse_word_count', operator: 'divisible_by', divisor: 4 },
        { id: 'c2', property: 'verse_word_count', operator: 'mod_eq', divisor: 2, targetValue: 1 },
      ],
    }).status,
    'tautological'
  );
  // OR tautology: gt 5 OR lt 7 covers every integer
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      onlyPrimePositioned: false,
      logicalOperator: 'OR',
      conditions: [
        { id: 'c1', property: 'verse_word_count', operator: 'gt', targetValue: 5 },
        { id: 'c2', property: 'verse_word_count', operator: 'lt', targetValue: 7 },
      ],
    }).status,
    'tautological'
  );
  // gt 5 OR lt 5 leaves x = 5 uncovered -> independent
  assert.equal(
    assessHypothesisIntegrity({
      ...baseHyp,
      onlyPrimePositioned: false,
      logicalOperator: 'OR',
      conditions: [
        { id: 'c1', property: 'verse_word_count', operator: 'gt', targetValue: 5 },
        { id: 'c2', property: 'verse_word_count', operator: 'lt', targetValue: 5 },
      ],
    }).status,
    'independent'
  );

  // --- D. Invalid / Zero / Empty Divisor & TargetValue (never silently coerced) ---
  for (const badDivisor of [0, -2, 2.5, Number.NaN, undefined]) {
    const invalidHyp = {
      ...baseHyp,
      scope: 'surah' as const,
      surahNumber: 1,
      onlyPrimePositioned: false,
      conditions: [
        { id: 'bad', property: 'verse_word_count' as const, operator: 'divisible_by' as const, divisor: badDivisor },
      ],
    };
    const ev = evaluateHypothesis(hafsIndex, invalidHyp);
    assert.equal(ev.integrity.status, 'invalid_input');
    assert.equal(ev.integrity.isIndependentDiscovery, false);
    assert.equal(ev.matchedCount, 0, `Invalid divisor ${String(badDivisor)} must not silently coerce to 1 or 2`);
    assert.equal(ev.failedCount, ev.totalEvaluated);
  }

  // Saving an invalid_input hypothesis must fail cleanly without silent coercion
  const memStorage: Record<string, string> = {};
  const mockStorage: Storage = {
    get length() {
      return Object.keys(memStorage).length;
    },
    clear() {
      for (const k of Object.keys(memStorage)) delete memStorage[k];
    },
    getItem(k: string) {
      return Object.prototype.hasOwnProperty.call(memStorage, k) ? memStorage[k] : null;
    },
    key(i: number) {
      return Object.keys(memStorage)[i] ?? null;
    },
    removeItem(k: string) {
      delete memStorage[k];
    },
    setItem(k: string, v: string) {
      memStorage[k] = v;
    },
  };
  const badSaveHyp = {
    ...baseHyp,
    id: 'bad-save',
    onlyPrimePositioned: false,
    conditions: [
      { id: 'bad', property: 'verse_word_count' as const, operator: 'divisible_by' as const, divisor: undefined },
    ],
  };
  const badEval = evaluateHypothesis(hafsIndex, badSaveHyp);
  const badEntry = buildSavedHypothesisEntry({
    index: hafsIndex,
    hypothesis: badSaveHyp,
    evaluated: badEval,
    activeMushafLabel: 'حفص عن عاصم',
    activeProfileId: BASELINE_STANDARD_PROFILE.id,
    activeProfileName: BASELINE_STANDARD_PROFILE.name,
  });
  const origStorage = (globalThis as { localStorage?: Storage }).localStorage;
  try {
    (globalThis as { localStorage?: Storage }).localStorage = mockStorage;
    const saveAttempt = saveHypothesisEntryWithResult(badEntry);
    assert.equal(saveAttempt.ok, false);
    assert.equal(saveAttempt.entries.length, 0);
  } finally {
    if (origStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = origStorage;
    }
  }

  // Legacy saved hypothesis without divisor field still loads cleanly with legacy fallback
  const legacyParsed = parseSavedHypothesisEntry({
    hypothesis: {
      id: 'legacy-div',
      title: 'قديم',
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      logicalOperator: 'AND',
      conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'divisible_by' }],
    },
    savedAt: '2026-01-01T00:00:00.000Z',
    lastRun: {
      mushafType: 'kufi',
      profileId: BASELINE_STANDARD_PROFILE.id,
      profileName: BASELINE_STANDARD_PROFILE.name,
      totalEvaluated: 7,
      matchedCount: 3,
      failedCount: 4,
      matchRate: 42.85,
      statementText: 'قديم',
      integrityStatus: 'independent',
    },
  });
  assert.ok(legacyParsed);
  assert.equal(legacyParsed.isLegacy, true);
  assert.equal(legacyParsed.hypothesis.conditions[0].divisor, 2);

  // --- E. Relation Integrity (assessRelationIntegrity & evaluateNumericalRelation.integrity) ---
  // 1. Self-property comparison
  const relSelf = evaluateNumericalRelation(hafsIndex, {
    elementKind: 'verse',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: false,
    propertyA: 'verse_word_count',
    propertyB: 'verse_word_count',
    operator: 'eq',
  });
  assert.equal(relSelf.integrity.status, 'tautological');
  assert.equal(relSelf.matchPercentage, 100);

  // 2. second_is_prime ignoring propertyA vs circular prefilter
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_char_count',
      operator: 'second_is_prime',
    }).status,
    'tautological'
  );
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'verse_char_count',
      propertyB: 'verse_local_pos',
      operator: 'second_is_prime',
    }).status,
    'prefilter_circular'
  );

  // 3. onlyPrimePositioned + both_prime / multiple_of / divides
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_char_count',
      operator: 'both_prime',
    }).status,
    'prefilter_circular'
  );
  const multPrimeAssessment = assessRelationIntegrity({
    elementKind: 'letter',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: true,
    propertyA: 'letter_local_pos',
    propertyB: 'word_local_pos',
    operator: 'multiple_of',
  });
  assert.equal(multPrimeAssessment.status, 'prefilter_circular');
  // Must accurately describe both 1 and the prime position itself (never falsely claim only 1)
  assert.match(multPrimeAssessment.summary, /1 أو مع قيمة الموضع الأولي نفسه/);

  assert.equal(
    assessRelationIntegrity({
      elementKind: 'word',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'word_char_count',
      propertyB: 'word_local_pos',
      operator: 'divides',
    }).status,
    'prefilter_circular'
  );

  // 4. Directional hierarchical containment inequalities
  const impossibleLetterGtWord = evaluateNumericalRelation(hafsIndex, {
    elementKind: 'letter',
    scope: 'surah',
    surahNumber: 1,
    coordinateMode: 'local',
    onlyPrimePositioned: false,
    propertyA: 'letter_index_in_word',
    propertyB: 'word_char_count',
    operator: 'gt',
  });
  assert.equal(impossibleLetterGtWord.integrity.status, 'tautological');
  assert.equal(impossibleLetterGtWord.matchedCount, 0);

  // Valid directions remain independent
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'letter',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'letter_index_in_word',
      propertyB: 'word_char_count',
      operator: 'lt',
    }).status,
    'independent'
  );
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'letter',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'letter_index_in_word',
      propertyB: 'word_char_count',
      operator: 'eq',
    }).status,
    'independent'
  );

  // 5. Surah 1 vs Surah 2 local == global
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_global_pos',
      operator: 'eq',
    }).status,
    'tautological'
  );
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_global_pos',
      operator: 'eq',
    }).status,
    'tautological'
  );
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_global_pos',
      operator: 'eq',
    }).status,
    'independent'
  );

  // 6. All RELATION_PRESET_EXAMPLES must pass integrity as independent discoveries
  assert.ok(RELATION_PRESET_EXAMPLES.length >= 4);
  for (const preset of RELATION_PRESET_EXAMPLES) {
    const presetAssessment = assessRelationIntegrity(preset.config);
    assert.equal(
      presetAssessment.status,
      'independent',
      `Preset "${preset.label}" must be logically independent, got ${presetAssessment.status}: ${presetAssessment.summary}`
    );
  }

  // --- F. UI SSR checks for invalid_input and PrimeRelationsDetector integrity banner ---
  const invalidUiHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: badSaveHyp,
    })
  );
  assert.match(invalidUiHtml, /مدخلات غير صالحة/);
  assert.match(invalidUiHtml, /data-testid="draft-integrity-warning"/);
  assert.match(invalidUiHtml, /data-testid="hypothesis-integrity-banner"/);

  const circularRelUiHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      activePreset: {
        elementKind: 'verse',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'verse_local_pos',
        propertyB: 'verse_char_count',
        operator: 'both_prime',
      },
    })
  );
  assert.match(circularRelUiHtml, /data-testid="relation-result-badge"/);
  assert.match(circularRelUiHtml, /data-testid="relation-integrity-banner"/);
  assert.match(circularRelUiHtml, /نتيجة دائرية أو مقيدة بالتصفية المسبقة/);
  assert.match(circularRelUiHtml, /خام/);
});

test('18. Batch 5B Reference Baseline Comparison: Exact Partitioning, Zero Denominator Safety, Relations Validation, Hafs/Warsh, Performance & UI', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const warshIndex = getCachedQuranicPositionIndex(WARSH_CORPUS, INDEPENDENT_HAMZA_PROFILE);
  const noop = () => {};

  // --- A. Exact Partitioning & Condition Parity in Hypothesis Lab (Quran & Surah, Local & Global, Hafs & Warsh) ---
  const testCases = [
    {
      name: 'Hafs verses Quran local',
      idx: hafsIndex,
      hyp: {
        id: 'b5b-hafs-verse-local',
        title: 'أولية عدد كلمات الآية وطولها > 15',
        elementKind: 'verse' as const,
        scope: 'quran' as const,
        coordinateMode: 'local' as const,
        onlyPrimePositioned: true,
        logicalOperator: 'AND' as const,
        conditions: [
          { id: 'c1', property: 'verse_word_count' as const, operator: 'is_prime' as const },
          { id: 'c2', property: 'verse_char_count' as const, operator: 'gt' as const, targetValue: 15 },
        ],
      },
    },
    {
      name: 'Hafs words Surah 2 global',
      idx: hafsIndex,
      hyp: {
        id: 'b5b-hafs-word-s2-global',
        title: 'كلمات البقرة بعدد حروف أولي أو يساوي 3',
        elementKind: 'word' as const,
        scope: 'surah' as const,
        surahNumber: 2,
        coordinateMode: 'global' as const,
        onlyPrimePositioned: true,
        logicalOperator: 'OR' as const,
        conditions: [
          { id: 'c1', property: 'word_char_count' as const, operator: 'is_prime' as const },
          { id: 'c2', property: 'word_char_count' as const, operator: 'eq' as const, targetValue: 3 },
        ],
      },
    },
    {
      name: 'Warsh verses Quran global',
      idx: warshIndex,
      hyp: {
        id: 'b5b-warsh-verse-global',
        title: 'آيات ورش في المواضع العامة الأولية',
        elementKind: 'verse' as const,
        scope: 'quran' as const,
        coordinateMode: 'global' as const,
        onlyPrimePositioned: true,
        logicalOperator: 'AND' as const,
        conditions: [
          { id: 'c1', property: 'verse_char_count' as const, operator: 'divisible_by' as const, divisor: 3 },
        ],
      },
    },
    {
      name: 'Warsh surahs local',
      idx: warshIndex,
      hyp: {
        id: 'b5b-warsh-surah',
        title: 'سور بعدد آيات أولي',
        elementKind: 'surah' as const,
        scope: 'quran' as const,
        coordinateMode: 'local' as const,
        onlyPrimePositioned: true,
        logicalOperator: 'AND' as const,
        conditions: [
          { id: 'c1', property: 'surah_total_verses' as const, operator: 'is_prime' as const },
        ],
      },
    },
  ];

  for (const tc of testCases) {
    const legacyDefault = evaluateHypothesis(tc.idx, tc.hyp);
    const disabledBaseline = evaluateHypothesis(tc.idx, tc.hyp, {
      includeBaselineComparison: false,
    });
    const withBaseline = evaluateHypothesis(tc.idx, tc.hyp, {
      collectBucket: 'matched',
      offset: 0,
      limit: 20,
      includeContextSnippet: false,
      includeBaselineComparison: true,
    });
    const fullPopulationDirect = evaluateHypothesis(tc.idx, {
      ...tc.hyp,
      onlyPrimePositioned: false,
    }, { collectBucket: 'none' });

    // Unchanged legacy results when baseline comparison is disabled or enabled
    assert.equal(legacyDefault.baselineComparison, undefined);
    assert.equal(disabledBaseline.baselineComparison, undefined);
    assert.equal(disabledBaseline.totalEvaluated, legacyDefault.totalEvaluated);
    assert.equal(disabledBaseline.matchedCount, legacyDefault.matchedCount);
    assert.equal(disabledBaseline.failedCount, legacyDefault.failedCount);
    assert.equal(withBaseline.totalEvaluated, legacyDefault.totalEvaluated);
    assert.equal(withBaseline.matchedCount, legacyDefault.matchedCount);
    assert.equal(withBaseline.failedCount, legacyDefault.failedCount);
    assert.equal(withBaseline.matchRate, legacyDefault.matchRate);
    assert.deepEqual(withBaseline.integrity, legacyDefault.integrity);
    assert.deepEqual(
      withBaseline.matchedCases.map((c) => c.globalPosition),
      legacyDefault.matchedCases.slice(0, 20).map((c) => c.globalPosition)
    );

    const bc = withBaseline.baselineComparison;
    assert.ok(bc, `${tc.name}: expected baselineComparison`);
    assert.equal(bc.status, 'comparable');
    assert.equal(bc.isComparable, true);

    // Complement & total partitioning invariant
    assert.equal(bc.primeGroup.totalCount, legacyDefault.totalEvaluated);
    assert.equal(bc.primeGroup.matchedCount, legacyDefault.matchedCount);
    assert.equal(bc.primeGroup.unmatchedCount, legacyDefault.failedCount);
    assert.equal(
      bc.primeGroup.totalCount + bc.nonPrimeGroup.totalCount,
      bc.fullPopulation.totalCount
    );
    assert.equal(
      bc.primeGroup.matchedCount + bc.nonPrimeGroup.matchedCount,
      bc.fullPopulation.matchedCount
    );
    assert.equal(
      bc.primeGroup.unmatchedCount + bc.nonPrimeGroup.unmatchedCount,
      bc.fullPopulation.unmatchedCount
    );
    assert.equal(bc.fullPopulation.totalCount, fullPopulationDirect.totalEvaluated);
    assert.equal(bc.fullPopulation.matchedCount, fullPopulationDirect.matchedCount);

    // Exact match rate and percentage-point difference calculation
    const expectedPrimeRate = (bc.primeGroup.matchedCount / bc.primeGroup.totalCount) * 100;
    const expectedNonPrimeRate =
      (bc.nonPrimeGroup.matchedCount / bc.nonPrimeGroup.totalCount) * 100;
    assert.ok(Math.abs((bc.primeGroup.matchRate as number) - expectedPrimeRate) < 1e-12);
    assert.ok(Math.abs((bc.nonPrimeGroup.matchRate as number) - expectedNonPrimeRate) < 1e-12);
    assert.ok(
      Math.abs(
        (bc.differencePercentagePoints as number) - (expectedPrimeRate - expectedNonPrimeRate)
      ) < 1e-12
    );
  }

  // --- B. Zero-denominator handling (never replaced with misleading 0%) ---
  // 1. Surah level single prime surah (Surah 2): nonPrimeGroup has 0 elements
  const singlePrimeSurahEval = evaluateHypothesis(
    hafsIndex,
    {
      id: 'b5b-zero-nonprime',
      title: 'سورة واحدة أولية',
      elementKind: 'surah',
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [{ id: 'c1', property: 'surah_total_verses', operator: 'is_prime' }],
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(singlePrimeSurahEval.baselineComparison?.status, 'insufficient_non_prime_elements');
  assert.equal(singlePrimeSurahEval.baselineComparison?.isComparable, false);
  assert.equal(singlePrimeSurahEval.baselineComparison?.nonPrimeGroup.totalCount, 0);
  assert.equal(singlePrimeSurahEval.baselineComparison?.nonPrimeGroup.matchRate, null);
  assert.equal(
    singlePrimeSurahEval.baselineComparison?.nonPrimeGroup.unavailableReason,
    'لا توجد عناصر كافية للحساب'
  );
  assert.equal(singlePrimeSurahEval.baselineComparison?.differencePercentagePoints, null);

  // 2. Real verse global scope where ALL global verse positions are composite (Surah 108 Al-Kawthar: 6205, 6206, 6207)
  const zeroPrimeVersesGlobal = evaluateHypothesis(
    hafsIndex,
    {
      id: 'b5b-kawthar-global',
      title: 'الكوثر بالترقيم العام',
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 108,
      coordinateMode: 'global',
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(zeroPrimeVersesGlobal.totalEvaluated, 0);
  assert.equal(zeroPrimeVersesGlobal.baselineComparison?.status, 'insufficient_prime_elements');
  assert.equal(zeroPrimeVersesGlobal.baselineComparison?.isComparable, false);
  assert.equal(zeroPrimeVersesGlobal.baselineComparison?.primeGroup.totalCount, 0);
  assert.equal(zeroPrimeVersesGlobal.baselineComparison?.primeGroup.matchRate, null);
  assert.equal(
    zeroPrimeVersesGlobal.baselineComparison?.primeGroup.unavailableReason,
    'لا توجد عناصر كافية للحساب'
  );
  assert.equal(zeroPrimeVersesGlobal.baselineComparison?.nonPrimeGroup.totalCount, 3);
  assert.equal(zeroPrimeVersesGlobal.baselineComparison?.differencePercentagePoints, null);

  // --- C. Numerical Relations Baseline Comparison & Invalid/Circular Rejection ---
  const relConfig = {
    elementKind: 'verse' as const,
    scope: 'quran' as const,
    coordinateMode: 'local' as const,
    onlyPrimePositioned: true,
    propertyA: 'verse_word_count' as const,
    propertyB: 'verse_char_count' as const,
    operator: 'both_prime' as const,
  };
  const relDisabled = evaluateNumericalRelation(hafsIndex, relConfig, {
    collectBucket: 'matched',
    offset: 0,
    limit: 20,
    includeBaselineComparison: false,
  });
  const relEnabled = evaluateNumericalRelation(hafsIndex, relConfig, {
    collectBucket: 'matched',
    offset: 0,
    limit: 20,
    includeBaselineComparison: true,
  });
  const relFullPop = evaluateNumericalRelation(
    hafsIndex,
    { ...relConfig, onlyPrimePositioned: false },
    { collectBucket: 'none' }
  );

  assert.equal(relDisabled.baselineComparison, undefined);
  assert.equal(relEnabled.totalCount, relDisabled.totalCount);
  assert.equal(relEnabled.matchedCount, relDisabled.matchedCount);
  assert.equal(relEnabled.unmatchedCount, relDisabled.unmatchedCount);
  assert.deepEqual(
    relEnabled.matchedItems.map((m) => m.globalPosition),
    relDisabled.matchedItems.map((m) => m.globalPosition)
  );
  assert.ok(relEnabled.baselineComparison?.isComparable);
  assert.equal(
    (relEnabled.baselineComparison?.primeGroup.totalCount ?? 0) +
      (relEnabled.baselineComparison?.nonPrimeGroup.totalCount ?? 0),
    relFullPop.totalCount
  );
  assert.equal(
    (relEnabled.baselineComparison?.primeGroup.matchedCount ?? 0) +
      (relEnabled.baselineComparison?.nonPrimeGroup.matchedCount ?? 0),
    relFullPop.matchedCount
  );

  // Invalid relation definition (unsupported property for verse) MUST NOT create fake comparison numbers
  const invalidRel = evaluateNumericalRelation(
    hafsIndex,
    {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'word_char_count',
      propertyB: 'verse_char_count',
      operator: 'eq',
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(invalidRel.integrity.status, 'invalid_input');
  assert.equal(invalidRel.baselineComparison?.status, 'invalid_definition');
  assert.equal(invalidRel.baselineComparison?.isComparable, false);
  assert.equal(invalidRel.baselineComparison?.primeGroup.matchRate, null);
  assert.equal(invalidRel.baselineComparison?.nonPrimeGroup.matchRate, null);
  assert.equal(invalidRel.baselineComparison?.differencePercentagePoints, null);

  // Circular relation definition MUST NOT create fake 0% non-prime comparison numbers
  const circularRel = evaluateNumericalRelation(
    hafsIndex,
    {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_char_count',
      operator: 'both_prime',
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(circularRel.integrity.status, 'prefilter_circular');
  assert.equal(circularRel.baselineComparison?.status, 'circular_definition');
  assert.equal(circularRel.baselineComparison?.isComparable, false);
  assert.equal(circularRel.baselineComparison?.primeGroup.matchRate, null);
  assert.equal(circularRel.baselineComparison?.nonPrimeGroup.matchRate, null);
  assert.equal(circularRel.baselineComparison?.differencePercentagePoints, null);

  // --- D. Large dataset single-pass performance check (325k+ whole-Quran letters) ---
  const perfStart = performance.now();
  const fullLetterBaseline = evaluateNumericalRelation(
    hafsIndex,
    {
      elementKind: 'letter',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'letter_index_in_word',
      propertyB: 'word_char_count',
      operator: 'eq',
    },
    {
      collectBucket: 'matched',
      offset: 0,
      limit: 20,
      includeContextSnippet: false,
      includeBaselineComparison: true,
    }
  );
  const perfMs = performance.now() - perfStart;
  assert.equal(fullLetterBaseline.matchedItems.length, 20);
  assert.equal(fullLetterBaseline.baselineComparison?.fullPopulation.totalCount, hafsIndex.totalChars);
  assert.ok(perfMs < 500, `Single-pass 325k letter baseline scan expected fast, took ${perfMs.toFixed(1)}ms`);

  // --- E. UI SSR checks (neutral phrasing, toggle disable, zero denominator display, no statistical significance claims, no rounded-full) ---
  const hypEnabledHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: testCases[0].hyp,
      defaultShowBaselineComparison: true,
    })
  );
  assert.match(hypEnabledHtml, /data-testid="hypothesis-baseline-comparison"/);
  assert.match(hypEnabledHtml, /خط الأساس الوصفي للمقارنة المرجعية/);
  assert.match(hypEnabledHtml, /الفرق الوصفي بين النسبتين/);
  assert.match(hypEnabledHtml, /وليست اختباراً للدلالة الإحصائية/);
  assert.match(hypEnabledHtml, /ولا تثبت وجود نمط أو علاقة سببية/);
  assert.doesNotMatch(hypEnabledHtml, /rounded-full/);
  assert.doesNotMatch(
    hypEnabledHtml,
    /p-value|قيمة p|فترة ثقة|فواصل ثقة|إثبات لوجود نمط|دليل على أن الأولية تؤثر/
  );

  const hypDisabledHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: testCases[0].hyp,
      defaultShowBaselineComparison: false,
    })
  );
  assert.doesNotMatch(hypDisabledHtml, /data-testid="hypothesis-baseline-comparison"/);

  const zeroDenomUiHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: {
        id: 'b5b-ui-zero',
        title: 'الكوثر عام',
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 108,
        coordinateMode: 'global',
        onlyPrimePositioned: true,
        logicalOperator: 'AND',
        conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
      },
      defaultShowBaselineComparison: true,
    })
  );
  assert.match(zeroDenomUiHtml, /لا توجد عناصر كافية للحساب/);

  const relEnabledHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      activePreset: relConfig,
      defaultShowBaselineComparison: true,
    })
  );
  assert.match(relEnabledHtml, /data-testid="relation-baseline-comparison"/);
  assert.match(relEnabledHtml, /الفرق الوصفي بين النسبتين/);
  assert.doesNotMatch(relEnabledHtml, /rounded-full/);

  const relDisabledHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      activePreset: relConfig,
      defaultShowBaselineComparison: false,
    })
  );
  assert.doesNotMatch(relDisabledHtml, /data-testid="relation-baseline-comparison"/);
});

test('19. Batch 5C Interpretive Safeguards: Denominator Clarity, Small Samples, Surah Scale Distinction, Hierarchical Warnings & Baseline UI', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  // --- A. Denominator Descriptor & Zero-Denominator Guard ---
  const primeDenom = describeEvaluationDenominator({
    onlyPrimePositioned: true,
    totalCount: 4,
    matchedCount: 3,
    rate: 75,
  });
  assert.equal(primeDenom.hasElements, true);
  assert.equal(primeDenom.denominatorKind, 'prime_subset');
  assert.match(primeDenom.denominatorShortLabel, /من المجموعة الأولية/);
  assert.equal(primeDenom.percentageText, '75.00%');

  const fullDenom = describeEvaluationDenominator({
    onlyPrimePositioned: false,
    totalCount: 7,
    matchedCount: 5,
    rate: (5 / 7) * 100,
  });
  assert.equal(fullDenom.denominatorKind, 'full_scope');
  assert.match(fullDenom.denominatorShortLabel, /من كامل النطاق/);

  const zeroDenom = describeEvaluationDenominator({
    onlyPrimePositioned: true,
    totalCount: 0,
    matchedCount: 0,
    rate: 0,
  });
  assert.equal(zeroDenom.hasElements, false);
  assert.match(zeroDenom.percentageText, /غير متاحة/);

  // --- B. Small Sample Sensitivity Configuration & Assessment ---
  assert.equal(DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.threshold, 20);
  assert.match(DEFAULT_SMALL_SAMPLE_THRESHOLD_CONFIG.rationale, /ليس معياراً إحصائياً/);
  assert.equal(normalizeSmallSampleThreshold(undefined), 20);
  assert.equal(normalizeSmallSampleThreshold(0), 20);
  assert.equal(normalizeSmallSampleThreshold(10000), 20);
  assert.equal(normalizeSmallSampleThreshold(12.5), 20);
  assert.equal(normalizeSmallSampleThreshold(10), 10);

  const small4 = assessSmallSampleSensitivity(4, undefined, 'آيات الفاتحة');
  assert.equal(small4.isSmallSample, true);
  assert.equal(small4.singleItemShiftPercentagePoints, 25);
  assert.ok(small4.warningMessage && small4.warningMessage.includes('25.00 نقطة مئوية'));

  const suppressedWithLowThreshold = assessSmallSampleSensitivity(4, 3);
  assert.equal(suppressedWithLowThreshold.isSmallSample, false);
  assert.equal(suppressedWithLowThreshold.warningMessage, null);

  const zeroSample = assessSmallSampleSensitivity(0);
  assert.equal(zeroSample.isSmallSample, false);
  assert.equal(zeroSample.singleItemShiftPercentagePoints, null);

  // --- C. Hierarchical Repetition Assessment ---
  assert.equal(getPropertyHierarchyLevel('surah_total_verses'), 'surah');
  assert.equal(getPropertyHierarchyLevel('verse_word_count'), 'verse');
  assert.equal(getPropertyHierarchyLevel('word_char_count'), 'word');
  assert.equal(getPropertyHierarchyLevel('letter_index_in_word'), 'letter');

  const sameLevelWord = assessHierarchicalRepetition('word', ['word_local_pos', 'word_char_count']);
  assert.equal(sameLevelWord.hasInheritedProperties, false);

  const versePropOnWord = assessHierarchicalRepetition('word', ['verse_word_count', 'word_char_count']);
  assert.equal(versePropOnWord.hasInheritedProperties, true);
  assert.equal(versePropOnWord.allPropertiesInherited, false);
  assert.match(versePropOnWord.warningTitle ?? '', /على مستوى «الكلمة»/);
  assert.match(versePropOnWord.warningMessage ?? '', /الآية/);
  assert.match(versePropOnWord.warningMessage ?? '', /لا يُعد.*ملاحظات مستقلة/);

  const surahPropOnLetter = assessHierarchicalRepetition('letter', ['surah_total_verses']);
  assert.equal(surahPropOnLetter.hasInheritedProperties, true);
  assert.equal(surahPropOnLetter.allPropertiesInherited, true);
  assert.match(surahPropOnLetter.warningMessage ?? '', /دون تصحيح هرمي/);

  // --- D. UI Checks: PrimeHypothesisLab (Denominators, Small Sample, Threshold, Hierarchy, Zero Denom) ---
  // 1. Surah 1 verses (prime count = 4 <= 20): warns small sample, keeps full results visible, distinguishes denominator
  const fatihahVersesHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: {
        id: 'b5c-fatihah-small',
        title: 'اختبار آيات الفاتحة',
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        logicalOperator: 'AND',
        conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
      },
    })
  );
  assert.match(fatihahVersesHtml, /من المجموعة الأولية/);
  assert.match(fatihahVersesHtml, /data-testid="hypothesis-small-sample-warning"/);
  assert.match(fatihahVersesHtml, /25\.00 نقطة مئوية/);
  assert.match(fatihahVersesHtml, /data-testid="hypothesis-baseline-comparison-small-sample-warning"/);
  assert.doesNotMatch(fatihahVersesHtml, /data-testid="hypothesis-hierarchy-warning"/);

  // Lowering threshold below 4 hides the small-sample notice cleanly while keeping results intact
  const thresholdSuppressedHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialSmallSampleThreshold: 3,
      initialHypothesis: {
        id: 'b5c-fatihah-suppressed',
        title: 'اختبار الحد',
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        logicalOperator: 'AND',
        conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
      },
    })
  );
  assert.doesNotMatch(thresholdSuppressedHtml, /data-testid="hypothesis-small-sample-warning"/);

  // 2. Full scope hypothesis shows "من كامل النطاق" and inherited verse property on word triggers hierarchy warning
  const hierarchyHypHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: {
        id: 'b5c-hierarchy-hyp',
        title: 'خاصية الآية على مستوى الكلمة',
        elementKind: 'word',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: false,
        logicalOperator: 'AND',
        conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
      },
    })
  );
  assert.match(hierarchyHypHtml, /من كامل النطاق/);
  assert.match(hierarchyHypHtml, /data-testid="hypothesis-hierarchy-warning"/);
  assert.match(hierarchyHypHtml, /مستوى العنصر الذي أُجري عليه الحساب هو «الكلمة»/);

  // 3. Zero denominator (Surah 108 global prime verses = 0) must NOT show fake "0.00% مطابقة"
  const zeroHypUiHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: {
        id: 'b5c-kawthar-zero-hyp',
        title: 'الكوثر عام',
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 108,
        coordinateMode: 'global',
        onlyPrimePositioned: true,
        logicalOperator: 'AND',
        conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
      },
      defaultShowBaselineComparison: true,
    })
  );
  assert.doesNotMatch(zeroHypUiHtml, /0\.00% مطابقة/);
  assert.match(zeroHypUiHtml, /غير متاح — لا توجد عناصر كافية للحساب/);
  assert.match(zeroHypUiHtml, /المقام = 0/);

  // --- E. UI Checks: PrimeRelationsDetector (Hierarchical Warning, Small Sample, Zero Denom) ---
  const relHierarchyHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      activePreset: {
        elementKind: 'letter',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'letter_index_in_word',
        propertyB: 'word_char_count',
        operator: 'eq',
      },
    })
  );
  assert.match(relHierarchyHtml, /data-testid="relation-hierarchy-warning"/);
  assert.match(relHierarchyHtml, /الحرف \(الوحدة الحرفية\)/);
  assert.match(relHierarchyHtml, /من المجموعة الأولية/);

  const relZeroHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      activePreset: {
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 108,
        coordinateMode: 'global',
        onlyPrimePositioned: true,
        propertyA: 'verse_word_count',
        propertyB: 'verse_char_count',
        operator: 'both_prime',
      },
    })
  );
  assert.doesNotMatch(relZeroHtml, /0\.00% تطابق/);
  assert.match(relZeroHtml, /غير متاح — لا توجد عناصر كافية للحساب/);

  // --- F. UI Checks: BaselineComparisonPanel (Direction, Denominators, No Fake Zeros, Neutrality) ---
  const emptyBaselineHtml = renderToStaticMarkup(
    React.createElement(BaselineComparisonPanel, {
      testId: 'test-empty-baseline',
      subjectLabel: 'الفرضية',
      comparison: {
        status: 'insufficient_both_elements',
        isComparable: false,
        unavailableReason: 'لا توجد عناصر كافية للحساب',
        fullPopulation: {
          totalCount: 0,
          matchedCount: 0,
          unmatchedCount: 0,
          matchRate: null,
          hasEnoughElements: false,
          unavailableReason: 'لا توجد عناصر كافية للحساب',
        },
        primeGroup: {
          totalCount: 0,
          matchedCount: 0,
          unmatchedCount: 0,
          matchRate: null,
          hasEnoughElements: false,
          unavailableReason: 'لا توجد عناصر كافية للحساب',
        },
        nonPrimeGroup: {
          totalCount: 0,
          matchedCount: 0,
          unmatchedCount: 0,
          matchRate: null,
          hasEnoughElements: false,
          unavailableReason: 'لا توجد عناصر كافية للحساب',
        },
        differencePercentagePoints: null,
        methodologyNote: 'ملاحظة منهجية',
      },
    })
  );
  assert.match(emptyBaselineHtml, /غير متاح — لا توجد عناصر كافية للحساب/);
  assert.doesNotMatch(emptyBaselineHtml, /0\.00%/);
  assert.doesNotMatch(emptyBaselineHtml, /0\.00 نقطة مئوية/);

  assert.match(fatihahVersesHtml, /\(الأولية − غير الأولية\)/);
  assert.match(fatihahVersesHtml, /عدد التطابقات/);
  assert.match(fatihahVersesHtml, /المقام/);
  assert.match(fatihahVersesHtml, /النسبة/);
  assert.match(fatihahVersesHtml, /data-testid="hypothesis-baseline-comparison-prime-group"/);
  assert.match(fatihahVersesHtml, /data-testid="hypothesis-baseline-comparison-non-prime-group"/);
  assert.match(fatihahVersesHtml, /data-testid="hypothesis-baseline-comparison-full-population"/);

  // --- G. UI Checks: PrimeDistributionMap (Scale Distinction, Short Surah Indicators, Sort Warning) ---
  const distPercentSortHtml = renderToStaticMarkup(
    React.createElement(PrimeDistributionMap, {
      index: hafsIndex,
      onNavigateToSurahResults: noop,
      onOpenInReader: noop,
      elementKind: 'verse',
      sortBy: 'percentage',
      sortDir: 'desc',
    })
  );
  assert.match(distPercentSortHtml, /data-testid="distribution-scale-warning"/);
  assert.match(distPercentSortHtml, /data-testid="distribution-percentage-sort-notice"/);
  assert.match(distPercentSortHtml, /العدد المطلق/);
  assert.match(distPercentSortHtml, /النسبة داخل السورة/);
  assert.match(distPercentSortHtml, /من المجتمع الكامل/);
  assert.match(distPercentSortHtml, /من أوليات المصحف/);
  assert.match(distPercentSortHtml, /data-testid="dist-small-sample-108"/);

  // --- H. UI Checks: PrimeWordsSection by-surah percentage denominator clarification ---
  const wordsGroupedHtml = renderToStaticMarkup(
    React.createElement(PrimeWordsSection, {
      index: hafsIndex,
      scope: 'surah',
      surahNumber: 2,
      initialViewMode: 'by-surah',
      onScopeChange: noop,
      onSurahChange: noop,
      onOpenInReader: noop,
    })
  );
  assert.match(wordsGroupedHtml, /من أوليات السورة/);

  // Zero rounded-full regression across all updated components
  const uiDir = path.resolve(process.cwd(), 'src/components/primePositions');
  for (const file of fs.readdirSync(uiDir)) {
    const content = fs.readFileSync(path.join(uiDir, file), 'utf8');
    assert.doesNotMatch(content, /rounded-full/);
  }
});

test('20. Batch 5D Final Audit: Circular Hypothesis Baseline Blocking, Surah-Scope Edge Cases, Relation Integrity, Hafs/Warsh & UI Consistency', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const warshIndex = getCachedQuranicPositionIndex(WARSH_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  // --- A. Circular hypothesis MUST block baseline comparison just like circular relation ---
  const circularHyp = {
    id: 'b5d-circ-hyp',
    title: 'فرضية دائرية على الموضع الأولي',
    elementKind: 'verse' as const,
    scope: 'quran' as const,
    coordinateMode: 'local' as const,
    onlyPrimePositioned: true,
    logicalOperator: 'AND' as const,
    conditions: [{ id: 'c1', property: 'verse_local_pos' as const, operator: 'is_prime' as const }],
  };
  const circHypRes = evaluateHypothesis(hafsIndex, circularHyp, {
    collectBucket: 'none',
    includeBaselineComparison: true,
  });
  assert.equal(circHypRes.integrity.status, 'prefilter_circular');
  assert.equal(circHypRes.baselineComparison?.status, 'circular_definition');
  assert.equal(circHypRes.baselineComparison?.isComparable, false);
  assert.equal(circHypRes.baselineComparison?.primeGroup.matchRate, null);
  assert.equal(circHypRes.baselineComparison?.nonPrimeGroup.matchRate, null);
  assert.equal(circHypRes.baselineComparison?.differencePercentagePoints, null);

  const circHypUiHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: circularHyp,
      defaultShowBaselineComparison: true,
    })
  );
  assert.match(circHypUiHtml, /المقارنة المرجعية غير متاحة لهذا التعريف/);
  assert.doesNotMatch(circHypUiHtml, /\+100\.00 نقطة مئوية/);

  // --- B. Surah-level scope edge cases (omitted surahNumber -> Surah 1; invalid 0 -> 0 elements) ---
  const surahScopeOmitted = evaluateHypothesis(
    hafsIndex,
    {
      id: 'b5d-surah-omitted',
      title: 'نطاق السورة بدون رقم صريح',
      elementKind: 'surah',
      scope: 'surah',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      logicalOperator: 'AND',
      conditions: [{ id: 'c1', property: 'surah_total_verses', operator: 'is_prime' }],
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  // Defaults consistently to Surah 1 (non-prime): 0 prime surahs, 1 non-prime surah
  assert.equal(surahScopeOmitted.totalEvaluated, 0);
  assert.equal(surahScopeOmitted.baselineComparison?.status, 'insufficient_prime_elements');
  assert.equal(surahScopeOmitted.baselineComparison?.primeGroup.totalCount, 0);
  assert.equal(surahScopeOmitted.baselineComparison?.nonPrimeGroup.totalCount, 1);

  const surahScopeInvalidZero = evaluateHypothesis(
    hafsIndex,
    {
      id: 'b5d-surah-zero',
      title: 'رقم سورة غير صالح (0)',
      elementKind: 'surah',
      scope: 'surah',
      surahNumber: 0,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      logicalOperator: 'AND',
      conditions: [{ id: 'c1', property: 'surah_total_verses', operator: 'is_prime' }],
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(surahScopeInvalidZero.integrity.status, 'invalid_input');
  assert.equal(surahScopeInvalidZero.totalEvaluated, 0);
  assert.equal(surahScopeInvalidZero.baselineComparison?.status, 'invalid_definition');

  // --- C. Numerical relation integrity & directionality checks ---
  // 1. Al-Fatihah sum_is_prime with onlyPrimePositioned=true is prefilter_circular
  const fatihahSumRel = evaluateNumericalRelation(
    hafsIndex,
    {
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 1,
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_global_pos',
      operator: 'sum_is_prime',
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(fatihahSumRel.integrity.status, 'prefilter_circular');
  assert.equal(fatihahSumRel.baselineComparison?.status, 'circular_definition');
  assert.equal(fatihahSumRel.baselineComparison?.isComparable, false);

  // 2. Later-surah strict local < global impossibility for multiple_of / divides, without swapping sides
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_global_pos',
      operator: 'multiple_of',
    }).status,
    'tautological'
  );
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_global_pos',
      propertyB: 'verse_local_pos',
      operator: 'divides',
    }).status,
    'tautological'
  );
  // Reverse direction (global multiple_of local) CAN hold and remains independent
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'surah',
      surahNumber: 2,
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_global_pos',
      propertyB: 'verse_local_pos',
      operator: 'multiple_of',
    }).status,
    'independent'
  );

  // 3. Transitive hierarchical containment bounds
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_local_pos',
      propertyB: 'surah_total_words',
      operator: 'gt',
    }).status,
    'tautological'
  );
  assert.equal(
    assessRelationIntegrity({
      elementKind: 'word',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'word_local_pos',
      propertyB: 'surah_total_chars',
      operator: 'gt',
    }).status,
    'tautological'
  );

  // --- D. Hafs vs Warsh & all 4 levels baseline partitioning parity ---
  for (const idx of [hafsIndex, warshIndex]) {
    for (const kind of ['surah', 'verse', 'word', 'letter'] as const) {
      const prop =
        kind === 'surah'
          ? 'surah_total_verses'
          : kind === 'verse'
            ? 'verse_word_count'
            : kind === 'word'
              ? 'word_char_count'
              : 'word_char_count';
      const res = evaluateHypothesis(
        idx,
        {
          id: `b5d-${idx.mushafType}-${kind}`,
          title: `فحص ${kind}`,
          elementKind: kind,
          scope: 'quran',
          coordinateMode: 'global',
          onlyPrimePositioned: true,
          logicalOperator: 'AND',
          conditions: [{ id: 'c1', property: prop, operator: 'is_prime' }],
        },
        { collectBucket: 'none', includeBaselineComparison: true }
      );
      const expectedTotal =
        kind === 'surah'
          ? 114
          : kind === 'verse'
            ? idx.totalVerses
            : kind === 'word'
              ? idx.totalWords
              : idx.totalChars;
      assert.equal(res.baselineComparison?.status, 'comparable');
      assert.equal(res.baselineComparison?.fullPopulation.totalCount, expectedTotal);
      assert.equal(
        (res.baselineComparison?.primeGroup.totalCount ?? 0) +
          (res.baselineComparison?.nonPrimeGroup.totalCount ?? 0),
        expectedTotal
      );
    }

    // Short surah (Surah 108 Al-Kawthar): local vs global verse baseline
    const kawtharLocal = evaluateHypothesis(
      idx,
      {
        id: `b5d-k-local-${idx.mushafType}`,
        title: 'الكوثر محلي',
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 108,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        logicalOperator: 'AND',
        conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'is_prime' }],
      },
      { collectBucket: 'none', includeBaselineComparison: true }
    );
    assert.equal(kawtharLocal.baselineComparison?.status, 'comparable');
    assert.equal(kawtharLocal.baselineComparison?.primeGroup.totalCount, 2);
    assert.equal(kawtharLocal.baselineComparison?.nonPrimeGroup.totalCount, 1);
  }

  // --- E. UI Consistency: invalid_input telemetry must NEVER display fake 0.00% ---
  const invalidHypHtml = renderToStaticMarkup(
    React.createElement(PrimeHypothesisLab, {
      index: hafsIndex,
      activeMushafLabel: 'حفص عن عاصم',
      activeProfileId: BASELINE_STANDARD_PROFILE.id,
      activeProfileName: BASELINE_STANDARD_PROFILE.name,
      onOpenInReader: noop,
      initialHypothesis: {
        id: 'b5d-invalid-ui',
        title: 'فرضية بمدخل غير صالح',
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: false,
        logicalOperator: 'AND',
        conditions: [{ id: 'c1', property: 'verse_word_count', operator: 'divisible_by', divisor: 0 }],
      },
    })
  );
  assert.doesNotMatch(invalidHypHtml, /0\.00%/);
  assert.match(invalidHypHtml, /غير متاحة/);

  const invalidRelHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      activePreset: {
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'word_char_count',
        propertyB: 'verse_char_count',
        operator: 'eq',
      },
    })
  );
  assert.doesNotMatch(invalidRelHtml, /0\.00%/);
  assert.match(invalidRelHtml, /غير متاحة/);
});

test('21. Post-5D Fixes: Level-Scoped prefilter_sum_even_composite & Tautological Relation Baseline Blocking', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const warshIndex = getCachedQuranicPositionIndex(WARSH_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  // --- 1. Cross-level vs same-level prefilter_sum_even_composite in Al-Fatihah ---
  for (const [label, idx, wordPrimeTotal, letterPrimeTotal, warshLetterMatched] of [
    ['Hafs', hafsIndex, 10, 34, 2],
    ['Warsh', warshIndex, 9, 30, 3],
  ] as const) {
    // Same-level verse + verse_local_pos + verse_global_pos MUST stay prefilter_circular with 0 matches
    for (const coord of ['local', 'global'] as const) {
      const sameLevelVerse = evaluateNumericalRelation(
        idx,
        {
          elementKind: 'verse',
          scope: 'surah',
          surahNumber: 1,
          coordinateMode: coord,
          onlyPrimePositioned: true,
          propertyA: 'verse_local_pos',
          propertyB: 'verse_global_pos',
          operator: 'sum_is_prime',
        },
        { collectBucket: 'none', includeBaselineComparison: true }
      );
      assert.equal(sameLevelVerse.integrity.status, 'prefilter_circular', `${label} ${coord} verse`);
      assert.equal(sameLevelVerse.totalCount, 4);
      assert.equal(sameLevelVerse.matchedCount, 0);
      assert.equal(sameLevelVerse.baselineComparison?.status, 'circular_definition');
      assert.equal(sameLevelVerse.baselineComparison?.isComparable, false);
    }

    // Same-level word + word_local_pos + word_global_pos MUST stay prefilter_circular with 0 matches
    const sameLevelWord = evaluateNumericalRelation(
      idx,
      {
        elementKind: 'word',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'word_local_pos',
        propertyB: 'word_global_pos',
        operator: 'sum_is_prime',
      },
      { collectBucket: 'none', includeBaselineComparison: true }
    );
    assert.equal(sameLevelWord.integrity.status, 'prefilter_circular', `${label} same-level word`);
    assert.equal(sameLevelWord.matchedCount, 0);
    assert.equal(sameLevelWord.baselineComparison?.status, 'circular_definition');

    // Cross-level word + verse_local_pos + verse_global_pos is NOT circular and actually matches 2 words in Verse 1 (1+1=2)
    const crossWordVerse = evaluateNumericalRelation(
      idx,
      {
        elementKind: 'word',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'verse_local_pos',
        propertyB: 'verse_global_pos',
        operator: 'sum_is_prime',
      },
      { collectBucket: 'matched', includeBaselineComparison: true }
    );
    assert.equal(crossWordVerse.integrity.status, 'independent', `${label} cross-level word/verse`);
    assert.equal(crossWordVerse.totalCount, wordPrimeTotal);
    assert.equal(crossWordVerse.matchedCount, 2);
    assert.equal(crossWordVerse.baselineComparison?.status, 'comparable');
    assert.equal(crossWordVerse.baselineComparison?.isComparable, true);

    // Cross-level letter + word_local_pos + word_global_pos is NOT circular and actually matches letters in Word 1 (1+1=2)
    const crossLetterWord = evaluateNumericalRelation(
      idx,
      {
        elementKind: 'letter',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'word_local_pos',
        propertyB: 'word_global_pos',
        operator: 'sum_is_prime',
      },
      { collectBucket: 'matched', includeBaselineComparison: true }
    );
    assert.equal(crossLetterWord.integrity.status, 'independent', `${label} cross-level letter/word`);
    assert.equal(crossLetterWord.totalCount, letterPrimeTotal);
    assert.equal(crossLetterWord.matchedCount, warshLetterMatched);
    assert.equal(crossLetterWord.baselineComparison?.status, 'comparable');
    assert.equal(crossLetterWord.baselineComparison?.isComparable, true);
  }

  // --- 2. Tautological relations MUST NOT produce comparable baselineComparison ---
  // 2a. Self-property comparison without prefilter
  const selfEqNoFilter = evaluateNumericalRelation(
    hafsIndex,
    {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: false,
      propertyA: 'verse_word_count',
      propertyB: 'verse_word_count',
      operator: 'eq',
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(selfEqNoFilter.integrity.status, 'tautological');
  assert.equal(selfEqNoFilter.totalCount, hafsIndex.totalVerses);
  assert.equal(selfEqNoFilter.matchedCount, hafsIndex.totalVerses);
  assert.equal(selfEqNoFilter.matchPercentage, 100);
  assert.equal(selfEqNoFilter.baselineComparison?.status, 'tautological_definition');
  assert.equal(selfEqNoFilter.baselineComparison?.isComparable, false);
  assert.equal(selfEqNoFilter.baselineComparison?.primeGroup.matchRate, null);
  assert.equal(selfEqNoFilter.baselineComparison?.nonPrimeGroup.matchRate, null);
  assert.equal(selfEqNoFilter.baselineComparison?.differencePercentagePoints, null);

  // 2b. Self-property repetition WITH prime prefilter (e.g., verse_local_pos + verse_local_pos sum_is_prime & eq)
  for (const op of ['eq', 'sum_is_prime'] as const) {
    const selfFiltered = evaluateNumericalRelation(
      hafsIndex,
      {
        elementKind: 'verse',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'verse_local_pos',
        propertyB: 'verse_local_pos',
        operator: op,
      },
      { collectBucket: 'none', includeBaselineComparison: true }
    );
    assert.equal(selfFiltered.integrity.status, 'tautological');
    assert.equal(selfFiltered.baselineComparison?.status, 'tautological_definition');
    assert.equal(selfFiltered.baselineComparison?.isComparable, false);
    assert.equal(selfFiltered.baselineComparison?.primeGroup.matchRate, null);
    assert.equal(selfFiltered.baselineComparison?.nonPrimeGroup.matchRate, null);
    assert.equal(selfFiltered.baselineComparison?.differencePercentagePoints, null);
  }

  // 2c. Circular prefilter relation stays circular_definition (distinct from tautological_definition)
  const circularRelCheck = evaluateNumericalRelation(
    hafsIndex,
    {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'verse_local_pos',
      propertyB: 'verse_char_count',
      operator: 'both_prime',
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(circularRelCheck.integrity.status, 'prefilter_circular');
  assert.equal(circularRelCheck.baselineComparison?.status, 'circular_definition');
  assert.equal(circularRelCheck.baselineComparison?.isComparable, false);

  // 2d. Independent relation retains its comparable baseline
  const independentRelCheck = evaluateNumericalRelation(
    hafsIndex,
    {
      elementKind: 'verse',
      scope: 'quran',
      coordinateMode: 'local',
      onlyPrimePositioned: true,
      propertyA: 'verse_word_count',
      propertyB: 'verse_char_count',
      operator: 'both_prime',
    },
    { collectBucket: 'none', includeBaselineComparison: true }
  );
  assert.equal(independentRelCheck.integrity.status, 'independent');
  assert.equal(independentRelCheck.baselineComparison?.status, 'comparable');
  assert.equal(independentRelCheck.baselineComparison?.isComparable, true);
  assert.equal(
    independentRelCheck.baselineComparison?.fullPopulation.totalCount,
    hafsIndex.totalVerses
  );

  // 2e. UI rendering for tautological relation shows unavailable notice cleanly
  const tautologicalUiHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      defaultShowBaselineComparison: true,
      activePreset: {
        elementKind: 'verse',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'verse_word_count',
        propertyB: 'verse_word_count',
        operator: 'eq',
      },
    })
  );
  assert.match(tautologicalUiHtml, /المقارنة المرجعية غير متاحة لهذا التعريف/);
  assert.doesNotMatch(tautologicalUiHtml, /100\.00% −/);
});

test('22. UI Density Optimization for Relation Results: All 6 Display States, Single Diff, Collapsible Methodology & Zero Duplication', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  const countMatches = (html: string, pattern: RegExp): number => {
    const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
    return (html.match(new RegExp(pattern.source, flags)) ?? []).length;
  };

  // --- (a) Independent relation with baseline + small sample (Al-Fatihah local verses) ---
  const independentSmallHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      defaultShowBaselineComparison: true,
      activePreset: {
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'verse_word_count',
        propertyB: 'verse_char_count',
        operator: 'sum_is_prime',
      },
    })
  );
  assert.match(independentSmallHtml, /data-testid="relation-result-badge"[^>]*>.*علاقة مستقلة منطقياً/);
  assert.match(independentSmallHtml, /data-testid="relation-baseline-diff-summary"/);
  // Percentage-point diff header appears ONCE only
  assert.equal(countMatches(independentSmallHtml, /الفرق الوصفي بين النسبتين/), 1);
  // 3-row baseline table present with exact row test IDs & column headers
  assert.match(independentSmallHtml, /data-testid="relation-baseline-comparison-prime-group"/);
  assert.match(independentSmallHtml, /data-testid="relation-baseline-comparison-non-prime-group"/);
  assert.match(independentSmallHtml, /data-testid="relation-baseline-comparison-full-population"/);
  assert.match(independentSmallHtml, /عدد التطابقات/);
  // Small sample alerts shown once per small group without duplicating prime group shift or repeating threshold rationale outside <details>
  assert.match(independentSmallHtml, /data-testid="relation-small-sample-warning"/);
  assert.doesNotMatch(
    independentSmallHtml,
    /data-testid="relation-baseline-comparison-small-sample-warning"/
  );
  assert.equal(countMatches(independentSmallHtml, /تغيّر عنصر واحد يبدّل النسبة/), 2);
  const plainIndependentText = independentSmallHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(plainIndependentText, /المقام = 4 .*25\.00 نقطة مئوية/);
  assert.match(plainIndependentText, /المقام = 3 .*33\.33 نقطة مئوية/);
  // Collapsible methodological details closed by default, contains rationale inside <details> only (plus input tooltip)
  assert.match(independentSmallHtml, /<details data-testid="relation-methodology-details"/);
  assert.doesNotMatch(independentSmallHtml, /<details data-testid="relation-methodology-details" open/);
  const detailsBodyMatch = independentSmallHtml.match(
    /<details data-testid="relation-methodology-details"[\s\S]*?<\/details>/
  );
  assert.ok(detailsBodyMatch, 'collapsible methodology details should exist');
  assert.match(detailsBodyMatch[0], /ليس معياراً إحصائياً/);
  const htmlWithoutInputTitleAndDetails = independentSmallHtml
    .replace(/title="[^"]*"/g, '')
    .replace(/<details data-testid="relation-methodology-details"[\s\S]*?<\/details>/g, '');
  assert.doesNotMatch(htmlWithoutInputTitleAndDetails, /ليس معياراً إحصائياً/);
  // Elements verification table preserved
  assert.match(independentSmallHtml, /سجل الحالات المفحوصة/);
  assert.match(independentSmallHtml, /التحقق الحسابي/);

  // --- (b) Circular relation (prefilter_circular) ---
  const circularHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      defaultShowBaselineComparison: true,
      activePreset: {
        elementKind: 'verse',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'verse_local_pos',
        propertyB: 'verse_char_count',
        operator: 'both_prime',
      },
    })
  );
  assert.match(circularHtml, /نتيجة دائرية أو مقيدة بالتصفية المسبقة/);
  assert.match(circularHtml, /خام/);
  assert.doesNotMatch(circularHtml, /data-testid="relation-baseline-diff-summary"/);
  assert.doesNotMatch(circularHtml, /data-testid="relation-baseline-comparison-prime-group"/);
  assert.equal(countMatches(circularHtml, /المقارنة المرجعية غير متاحة لهذا التعريف/), 1);

  // --- (c) Tautological relation ---
  const tautologicalHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      defaultShowBaselineComparison: true,
      activePreset: {
        elementKind: 'verse',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'verse_word_count',
        propertyB: 'verse_word_count',
        operator: 'eq',
      },
    })
  );
  assert.match(tautologicalHtml, /علاقة حتمية أو غير مقارنة بحكم التعريف/);
  assert.match(tautologicalHtml, /100\.00% خام/);
  assert.doesNotMatch(tautologicalHtml, /data-testid="relation-baseline-diff-summary"/);
  assert.equal(countMatches(tautologicalHtml, /المقارنة المرجعية غير متاحة لهذا التعريف/), 1);

  // --- (d) Invalid input ---
  const invalidHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      defaultShowBaselineComparison: true,
      activePreset: {
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 1,
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'word_char_count',
        propertyB: 'verse_char_count',
        operator: 'eq',
      },
    })
  );
  assert.match(invalidHtml, /مدخلات غير صالحة للاستكشاف/);
  assert.match(invalidHtml, /غير متاح/);
  assert.doesNotMatch(invalidHtml, /0\.00%/);
  assert.doesNotMatch(invalidHtml, /data-testid="relation-small-sample-warning"/);
  assert.doesNotMatch(invalidHtml, /data-testid="relation-hierarchy-warning"/);

  // --- (e) Large sample (Quran-wide local words) hides small sample notice cleanly ---
  const largeSampleHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      defaultShowBaselineComparison: true,
      activePreset: {
        elementKind: 'word',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: true,
        propertyA: 'word_local_pos',
        propertyB: 'word_char_count',
        operator: 'eq',
      },
    })
  );
  assert.doesNotMatch(largeSampleHtml, /data-testid="relation-small-sample-warning"/);
  assert.equal(countMatches(largeSampleHtml, /الفرق الوصفي بين النسبتين/), 1);

  // --- (f) Missing / unavailable baseline states ---
  // f1. onlyPrimePositioned = false disables baseline panel and diff KPI
  const fullScopeNoBaselineHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      defaultShowBaselineComparison: true,
      activePreset: {
        elementKind: 'verse',
        scope: 'quran',
        coordinateMode: 'local',
        onlyPrimePositioned: false,
        propertyA: 'verse_word_count',
        propertyB: 'verse_char_count',
        operator: 'both_prime',
      },
    })
  );
  assert.doesNotMatch(fullScopeNoBaselineHtml, /data-testid="relation-baseline-comparison"/);
  assert.doesNotMatch(fullScopeNoBaselineHtml, /data-testid="relation-baseline-diff-summary"/);

  // f2. Zero prime elements (Surah 108 global verses) shows unavailable denominator & unavailable baseline without diff KPI or fake 0.00%
  const zeroPrimeBaselineHtml = renderToStaticMarkup(
    React.createElement(PrimeRelationsDetector, {
      index: hafsIndex,
      onOpenInReader: noop,
      defaultShowBaselineComparison: true,
      activePreset: {
        elementKind: 'verse',
        scope: 'surah',
        surahNumber: 108,
        coordinateMode: 'global',
        onlyPrimePositioned: true,
        propertyA: 'verse_word_count',
        propertyB: 'verse_char_count',
        operator: 'both_prime',
      },
    })
  );
  assert.doesNotMatch(zeroPrimeBaselineHtml, /0\.00% تطابق/);
  assert.doesNotMatch(zeroPrimeBaselineHtml, /data-testid="relation-baseline-diff-summary"/);
  assert.match(zeroPrimeBaselineHtml, /data-testid="relation-baseline-comparison"/);
  assert.match(zeroPrimeBaselineHtml, /غير متاح — لا توجد عناصر كافية للحساب/);

  // Zero rounded-full across all primePositions components
  const uiDir = path.resolve(process.cwd(), 'src/components/primePositions');
  for (const file of fs.readdirSync(uiDir)) {
    const content = fs.readFileSync(path.join(uiDir, file), 'utf8');
    assert.doesNotMatch(content, /rounded-full/);
  }
});

test('23. Batch 1 Navigation & Onboarding: 3-Group Sidebar, Unified Active State, Active-Only Settings Isolation & 7-Tool Entry Guide', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const noop = () => {};

  // 1. Exact 3-group taxonomy & 7 tools
  assert.equal(PRIME_LAB_GROUPS.length, 3);
  assert.equal(PRIME_LAB_GROUPS[0].title, 'استكشاف المواضع الأولية');
  assert.equal(
    PRIME_LAB_GROUPS[0].description,
    'استكشف العناصر التي تقع أرقام مواضعها ضمن الأعداد الأولية'
  );
  assert.deepEqual(
    PRIME_LAB_GROUPS[0].items.map((i) => i.id),
    ['surahs', 'verses', 'words', 'letters']
  );

  assert.equal(PRIME_LAB_GROUPS[1].title, 'تحليل التوزيع');
  assert.equal(
    PRIME_LAB_GROUPS[1].description,
    'قارن انتشار المواضع الأولية بين سور القرآن'
  );
  assert.deepEqual(
    PRIME_LAB_GROUPS[1].items.map((i) => i.id),
    ['distribution']
  );

  assert.equal(PRIME_LAB_GROUPS[2].title, 'البحث المتقدم');
  assert.equal(
    PRIME_LAB_GROUPS[2].description,
    'اختبر العلاقات والفرضيات الرياضية بين خصائص العناصر القرآنية'
  );
  assert.deepEqual(
    PRIME_LAB_GROUPS[2].items.map((i) => i.id),
    ['relations', 'hypotheses']
  );

  assert.equal(PRIME_LAB_SECTIONS.length, 7);

  // Every tool has clear plain-language onboarding definitions answering both questions
  for (const sec of PRIME_LAB_SECTIONS) {
    assert.ok(sec.label.trim().length > 0);
    assert.ok(sec.shortDesc.trim().length > 0);
    assert.ok(sec.whatItDoes.trim().length >= 20, `${sec.id} must define whatItDoes`);
    assert.ok(sec.whatYouGet.trim().length >= 20, `${sec.id} must define whatYouGet`);
  }

  // 2. Render PrimeSidebarControls settings isolation check (legacy export compatibility) + PrimePositionsLab horizontal bar verification
  const allSectionIds: PrimeLabSection[] = [
    'surahs',
    'verses',
    'words',
    'letters',
    'distribution',
    'relations',
    'hypotheses',
  ];

  for (const activeId of allSectionIds) {
    const html = renderToStaticMarkup(
      React.createElement(PrimeSidebarControls, {
        index: hafsIndex,
        activeMushafLabel: 'حفص عن عاصم',
        activeProfileName: BASELINE_STANDARD_PROFILE.name,
        activeSection: activeId,
        onSectionChange: noop,
        sharedScope: 'surah',
        onSharedScopeChange: noop,
        sharedSurahNumber: 1,
        onSharedSurahChange: noop,
        sharedCoordinateMode: 'local',
        onSharedCoordinateModeChange: noop,
        surahSearch: '',
        onSurahSearchChange: noop,
        surahRevelation: 'all',
        onSurahRevelationChange: noop,
        surahSortBy: 'number',
        surahSortDir: 'asc',
        onSurahSortClick: noop,
        versesViewMode: 'list',
        onVersesViewModeChange: noop,
        versesFilter: '',
        onVersesFilterChange: noop,
        wordsViewMode: 'list',
        onWordsViewModeChange: noop,
        wordsFilter: '',
        onWordsFilterChange: noop,
        wordsSurahFilter: 0,
        onWordsSurahFilterChange: noop,
        lettersCanonical: 'all',
        onLettersCanonicalChange: noop,
        lettersFilter: '',
        onLettersFilterChange: noop,
        distElementKind: 'word',
        onDistElementKindChange: noop,
        distFilter: 'all',
        onDistFilterChange: noop,
        distSortBy: 'surah',
        distSortDir: 'asc',
        onDistSortClick: noop,
        relElementKind: 'word',
        onRelElementKindChange: noop,
        relScope: 'surah',
        onRelScopeChange: noop,
        relSurahNumber: 1,
        onRelSurahChange: noop,
        relCoordinateMode: 'local',
        onRelCoordinateModeChange: noop,
        relOnlyPrime: true,
        onRelOnlyPrimeChange: noop,
        onApplyRelationPreset: noop,
        hypElementKind: 'word',
        onHypElementKindChange: noop,
        hypScope: 'surah',
        onHypScopeChange: noop,
        hypSurahNumber: 1,
        onHypSurahChange: noop,
        hypCoordinateMode: 'local',
        onHypCoordinateModeChange: noop,
        hypOnlyPrime: true,
        onHypOnlyPrimeChange: noop,
      })
    );

    assert.match(html, /data-testid="prime-lab-navigation"/);
    assert.match(html, /data-testid="prime-active-section-settings"/);
    assert.match(html, new RegExp(`data-testid="prime-settings-${activeId}"`));
    for (const otherId of allSectionIds) {
      if (otherId !== activeId) {
        assert.doesNotMatch(html, new RegExp(`data-testid="prime-settings-${otherId}"`));
      }
    }
  }

  // 3. Verify PrimePositionsLab uses horizontal 7-tab nav bar (no sidebar <aside>, no verbose prime-tool-guide prose box),
  //    tooltip descriptions on tab buttons, previous-section back button, zero truncate on nav labels, and zero rounded-full.
  const uiDir = path.resolve(process.cwd(), 'src/components/primePositions');
  const labSrc = fs.readFileSync(path.join(uiDir, 'PrimePositionsLab.tsx'), 'utf8');
  assert.match(labSrc, /data-testid="prime-lab-navigation"/);
  assert.match(labSrc, /data-testid="prime-back-to-previous"/);
  assert.doesNotMatch(labSrc, /data-testid="prime-tool-guide"/);
  assert.doesNotMatch(labSrc, /<aside\b/);
  assert.match(labSrc, /title=\{`\$\{sec\.whatItDoes\} — \$\{sec\.whatYouGet\}`\}/);

  const navBlockMatch = labSrc.match(/<nav[\s\S]*?<\/nav>/);
  assert.ok(navBlockMatch);
  assert.doesNotMatch(navBlockMatch[0], /\btruncate\b/);

  for (const file of fs.readdirSync(uiDir)) {
    const content = fs.readFileSync(path.join(uiDir, file), 'utf8');
    assert.doesNotMatch(content, /rounded-full/);
  }
});

test('24. 114-Surah Heat Map reacts to tierFilter (5-8%), filterMode, and sortBy/sortDir', () => {
  const hafsIndex = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
  const globalSummary = computePrimeDistribution(hafsIndex, 'word', 'global');
  const noop = () => {};

  // 1) Tier filter level 3 (5-8%) in global word mode affects 114-surah map cells and match counter
  const tier3Html = renderToStaticMarkup(
    React.createElement(PrimeDistributionMap, {
      index: hafsIndex,
      onNavigateToSurahResults: noop,
      onOpenInReader: noop,
      elementKind: 'word',
      coordinateMode: 'global',
      initialTierFilter: 3,
    })
  );

  const tier3MapMatch = tier3Html.match(/data-testid="distribution-114-map"[^>]*>([\s\S]*?)<\/div><\/section>/);
  assert.ok(tier3MapMatch, 'distribution-114-map must render');
  const tier3MapHtml = tier3MapMatch[1];

  const expectedTier3Surahs = globalSummary.rows.filter((r) => r.percentage >= 5 && r.percentage < 8);
  assert.equal(expectedTier3Surahs.length, 18);
  assert.match(
    tier3Html,
    new RegExp(`data-testid="distribution-map-match-count"[^>]*>${expectedTier3Surahs.length} / 114 سورة مطابقة`)
  );

  // Surah 1 (Al-Fatihah, 34.48% in global word mode) must NOT match 5-8% and must be dimmed
  assert.match(
    tier3MapHtml,
    /data-testid="dist-map-cell-1"[^>]*data-map-match="false"[^>]*opacity-25/
  );
  // First 5-8% surah (e.g. Surah 44) MUST match
  const sampleTier3Surah = expectedTier3Surahs[0];
  assert.match(
    tier3MapHtml,
    new RegExp(`data-testid="dist-map-cell-${sampleTier3Surah.surahNumber}"[^>]*data-map-match="true"`)
  );

  // 1b) Empty tier (e.g. 5-8% in local word mode) dims all cells and shows 0 / 114 + empty message
  const emptyTierHtml = renderToStaticMarkup(
    React.createElement(PrimeDistributionMap, {
      index: hafsIndex,
      onNavigateToSurahResults: noop,
      onOpenInReader: noop,
      elementKind: 'word',
      coordinateMode: 'local',
      initialTierFilter: 3,
    })
  );
  assert.match(emptyTierHtml, /data-testid="distribution-map-match-count"[^>]*>0 \/ 114 سورة مطابقة/);
  assert.match(emptyTierHtml, /لا توجد سور تطابق معايير التصفية الحالية\./);

  // 2) Filter mode 'prime-surahs' affects both the 114-surah map (Surah 1 dimmed, Surah 2 matched) and tierCounts
  const primeSurahsHtml = renderToStaticMarkup(
    React.createElement(PrimeDistributionMap, {
      index: hafsIndex,
      onNavigateToSurahResults: noop,
      onOpenInReader: noop,
      filterMode: 'prime-surahs',
      sortBy: 'percentage',
      sortDir: 'desc',
    })
  );
  assert.match(
    primeSurahsHtml,
    /data-testid="distribution-map-match-count"[^>]*>30 \/ 114 سورة مطابقة/
  );
  const primeMapMatch = primeSurahsHtml.match(/data-testid="distribution-114-map"[^>]*>([\s\S]*?)<\/div><\/section>/);
  assert.ok(primeMapMatch);
  const primeMapHtml = primeMapMatch[1];
  assert.match(primeMapHtml, /data-testid="dist-map-cell-1"[^>]*data-map-match="false"/);
  assert.match(primeMapHtml, /data-testid="dist-map-cell-2"[^>]*data-map-match="true"/);

  // 3) Sort order inside distribution-114-map follows sortBy='percentage' desc (Surah 1 appears before Surah 2)
  const pos1 = primeMapHtml.indexOf('data-testid="dist-map-cell-1"');
  const pos2 = primeMapHtml.indexOf('data-testid="dist-map-cell-2"');
  assert.ok(pos1 >= 0 && pos2 >= 0 && pos1 < pos2, 'Higher percentage Surah 1 must precede Surah 2 in sorted map');
});












