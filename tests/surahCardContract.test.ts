import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SurahData } from '../src/types';

describe('Surah Card 5-Zone Data Contract & Edge Cases Test Suite', () => {
  const surahsPath = path.resolve(process.cwd(), 'src/data/surahs_pure.json');
  const surahsData: SurahData[] = JSON.parse(fs.readFileSync(surahsPath, 'utf8'));

  test('1. Exact 114 Surahs exist with full 5-zone required metrics', () => {
    assert.equal(surahsData.length, 114, 'Corpus must contain exactly 114 surahs');

    surahsData.forEach((s) => {
      // Zone 1: Header
      assert.ok(s.number >= 1 && s.number <= 114, `Surah ${s.number} invalid number`);
      assert.ok(typeof s.name === 'string' && s.name.length > 0, `Surah ${s.number} missing name`);
      assert.ok(typeof s.englishName === 'string', `Surah ${s.number} missing englishName`);
      assert.ok(s.revelationType === 'Meccan' || s.revelationType === 'Medinan');

      // Zone 2: Primary Stats
      assert.ok(s.totalAyahs > 0, `Surah ${s.number} totalAyahs must be > 0`);
      assert.ok(s.totalWords > 0, `Surah ${s.number} totalWords must be > 0`);
      assert.ok(typeof s.vocabularyDiversity === 'number', `Surah ${s.number} vocabularyDiversity invalid`);

      // Zone 3: Letter percentages for top 3 ranking
      assert.ok(s.letters && s.letters.plainPercentages, `Surah ${s.number} missing plainPercentages`);
      const top3 = Object.entries(s.letters.plainPercentages)
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .slice(0, 3);
      assert.equal(top3.length, 3, `Surah ${s.number} must yield top 3 letters`);
      assert.ok(top3[0][1] >= top3[1][1] && top3[1][1] >= top3[2][1], `Surah ${s.number} top 3 must be monotonically descending`);

      // Zone 4: Absent letters
      assert.ok(Array.isArray(s.letters.absentLetters), `Surah ${s.number} absentLetters must be array`);
      assert.equal(s.letters.absentCount, s.letters.absentLetters.length, `Surah ${s.number} absentCount mismatch`);
      assert.ok(s.letters.absentCount >= 0 && s.letters.absentCount <= 28, `Surah ${s.number} absentCount out of range`);
    });
  });

  test('2. Surahs with zero absent letters (جامعة للحروف الـ 28) correctly handled', () => {
    const zeroAbsentSurahs = surahsData.filter(s => s.letters.absentCount === 0);
    assert.ok(zeroAbsentSurahs.length > 0, 'There must be surahs containing all 28 letters');
    // Surah Al-Baqarah (2) and Al-Imran (3) should be complete
    const baqarah = surahsData.find(s => s.number === 2);
    assert.ok(baqarah);
    assert.equal(baqarah.letters.absentCount, 0);
    assert.equal(baqarah.letters.absentLetters.length, 0);
  });

  test('3. Short Surahs with many absent letters correctly handled without data loss', () => {
    const kawthar = surahsData.find(s => s.number === 108);
    assert.ok(kawthar);
    assert.ok(kawthar.letters.absentCount > 10, 'Al-Kawthar should have >10 absent letters');
    assert.equal(kawthar.letters.absentLetters.length, kawthar.letters.absentCount);

    const fatiha = surahsData.find(s => s.number === 1);
    assert.ok(fatiha);
    assert.equal(fatiha.letters.absentCount, 7);
    assert.deepEqual(fatiha.letters.absentLetters, ['ث', 'ج', 'خ', 'ز', 'ش', 'ظ', 'ف']);
  });
});
