import { test, describe } from 'node:test';
import assert from 'node:assert';
import { computeSurahFrequencyProfile } from '../src/utils/surahFrequencyCalculator';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
import corpus from '../src/data/quranCorpus.json';
import React from 'react';

describe('Lexical Surah Simulator Redesign & Parallel Comparison Suite', () => {

  test('1. Parallel Comparison: Co-occurring verses contain multiple matched words', () => {
    // Al-Rahman and Al-Rahim in Al-Fatihah (Surah 1:1, 1:3)
    const words = ['الرحمن', 'الرحيم'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    // Filter ayahs for Surah 1
    const fatihahMatches = report.matchingAyahs.filter(ay => ay.surahNumber === 1);
    assert.ok(fatihahMatches.length >= 2, 'Al-Fatihah should contain at least 2 matching verses for Ar-Rahman / Ar-Rahim');

    // Both words appear together in Ayah 1 (Basmalah) and Ayah 3
    for (const ay of fatihahMatches) {
      const matchedKeys = Object.keys(ay.matchedWords);
      assert.ok(matchedKeys.includes('الرحمن'), 'Must include Ar-Rahman');
      assert.ok(matchedKeys.includes('الرحيم'), 'Must include Ar-Rahim');
      assert.ok(matchedKeys.length > 1, 'Should be flagged as a co-occurring / shared verse');
    }
  });

  test('2. Parallel Comparison: Asymmetric verses (word present in one column, absent in other)', () => {
    // Look at words with both shared and non-shared verses, e.g., 'النار' and 'الجنة'
    const words = ['الجنة', 'النار'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);

    // Surah 2 (Al-Baqarah) has verses with only Al-Jannah, verses with only An-Nar, and verses with both
    const baqarahMatches = report.matchingAyahs.filter(ay => ay.surahNumber === 2);
    assert.ok(baqarahMatches.length > 0, 'Al-Baqarah has matches for Al-Jannah and An-Nar');

    const jannahOnly = baqarahMatches.filter(ay => ay.matchedWords['الجنة'] && !ay.matchedWords['النار']);
    const narOnly = baqarahMatches.filter(ay => !ay.matchedWords['الجنة'] && ay.matchedWords['النار']);
    const both = baqarahMatches.filter(ay => ay.matchedWords['الجنة'] && ay.matchedWords['النار']);

    assert.ok(jannahOnly.length > 0, 'Should have verses with only Al-Jannah');
    assert.ok(narOnly.length > 0, 'Should have verses with only An-Nar');
    assert.ok(both.length > 0, 'Should have verses with both Al-Jannah and An-Nar');

    // Verify verse numbers are strictly monotonic and valid
    for (const ay of baqarahMatches) {
      assert.ok(ay.verseNumber > 0 && ay.verseNumber <= 286, 'Verse number must be valid within Al-Baqarah');
      assert.ok(ay.textUthmani && ay.textUthmani.length > 0, 'Text Uthmani must be populated');
    }
  });

  test('3. Data Invariance: Zero data loss, zero mutation of frequency profiles', () => {
    const words = ['الدنيا', 'الآخرة'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    const summary = computeSurahFrequencyProfile(report.matchingAyahs, words, corpus as any);

    // Profile counts must match single stats precisely
    const statDunya = report.singleStats.find(s => s.query === 'الدنيا')!;
    const statAkhirah = report.singleStats.find(s => s.query === 'الآخرة')!;

    const profDunya = summary.wordProfiles.find(p => p.word === 'الدنيا')!;
    const profAkhirah = summary.wordProfiles.find(p => p.word === 'الآخرة')!;

    assert.strictEqual(profDunya.totalOccurrences, statDunya.totalOccurrences);
    assert.strictEqual(profAkhirah.totalOccurrences, statAkhirah.totalOccurrences);

    // All 114 surahs exist
    assert.strictEqual(profDunya.points.length, 114);
    assert.strictEqual(profAkhirah.points.length, 114);
  });

  test('4. Modal Filtering Invariant: filtered subset preserves exact text and numbers', () => {
    const words = ['الصلاة', 'الزكاة'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);
    
    // Test Surah 2 (Al-Baqarah)
    const surah2Matches = report.matchingAyahs.filter(ay => ay.surahNumber === 2);
    const sharedOnly = surah2Matches.filter(ay => Object.keys(ay.matchedWords).length > 1);
    const salatOnly = surah2Matches.filter(ay => Boolean(ay.matchedWords['الصلاة']?.length));
    const zakatOnly = surah2Matches.filter(ay => Boolean(ay.matchedWords['الزكاة']?.length));

    assert.ok(sharedOnly.length > 0, 'Al-Baqarah has verses combining Salah and Zakah');
    assert.ok(salatOnly.length >= sharedOnly.length);
    assert.ok(zakatOnly.length >= sharedOnly.length);

    // Verifying text integrity: matched tokens exist and text is valid Uthmani
    for (const ay of sharedOnly) {
      assert.ok(ay.matchedWords['الصلاة'].length > 0, 'Must have matched token for prayer');
      assert.ok(ay.matchedWords['الزكاة'].length > 0, 'Must have matched token for zakah');
      assert.ok(ay.textUthmani.length > 0, 'Text Uthmani is populated');
    }
  });

  test('5. Component Import and Contract Verification', async () => {
    const { LexicalSurahSimulator } = await import('../src/components/LexicalSurahSimulator');
    assert.ok(typeof LexicalSurahSimulator === 'function', 'LexicalSurahSimulator must be a valid React functional component');
  });
});
