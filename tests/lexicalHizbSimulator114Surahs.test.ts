import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import surahsData from '../src/data/surahs.json';
import corpus from '../src/data/quranCorpus.json';
import { computeUnifiedWordComparison, DEFAULT_ORTHOGRAPHIC_RULES } from '../src/search';
import { formatSurahName, getCleanSurahName } from '../src/utils/arabic';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Lexical Hizb Simulator: 114 Surahs View & Heritage Theme Architecture Suite', () => {

  test('1. Invariant: Exactly 114 Surahs in strict canonical sequence (1 to 114)', () => {
    assert.strictEqual(surahsData.length, 114, 'Must have exactly 114 Surahs');
    for (let i = 0; i < 114; i++) {
      const s = surahsData[i];
      assert.strictEqual(s.number, i + 1, `Surah at index ${i} must have number ${i + 1}`);
      assert.ok(s.name && s.name.length > 0, `Surah ${i + 1} must have a valid Arabic name`);
      assert.ok(s.totalAyahs > 0, `Surah ${i + 1} must have totalAyahs > 0`);
    }
    assert.strictEqual(surahsData[0].number, 1, 'First surah is Al-Fatiha (1)');
    assert.strictEqual(surahsData[113].number, 114, 'Last surah is An-Nas (114)');
  });

  test('2. Invariant: Partition into Two Halves (57 + 57 = 114) with canonical boundaries', () => {
    const firstHalf = surahsData.slice(0, 57);
    const secondHalf = surahsData.slice(57, 114);

    assert.strictEqual(firstHalf.length, 57, 'First half must contain exactly 57 surahs');
    assert.strictEqual(secondHalf.length, 57, 'Second half must contain exactly 57 surahs');

    // First Half starts at 1 (Al-Fatiha) and ends at 57 (Al-Hadid)
    assert.strictEqual(firstHalf[0].number, 1, 'First half begins at Surah 1');
    assert.strictEqual(firstHalf[0].englishName, 'Al-Faatiha', 'First surah is Al-Faatiha');
    assert.strictEqual(firstHalf[56].number, 57, 'First half ends at Surah 57');
    assert.strictEqual(firstHalf[56].englishName, 'Al-Hadid', '57th surah is Al-Hadid');

    // Second Half starts at 58 (Al-Mujadila) and ends at 114 (An-Nas)
    assert.strictEqual(secondHalf[0].number, 58, 'Second half begins at Surah 58');
    assert.strictEqual(secondHalf[0].englishName, 'Al-Mujaadila', '58th surah is Al-Mujaadila');
    assert.strictEqual(secondHalf[56].number, 114, 'Second half ends at Surah 114');
    assert.strictEqual(secondHalf[56].englishName, 'An-Naas', '114th surah is An-Naas');

    // Ensure no overlap and no gap between the two halves
    const allNumbers = [...firstHalf.map(s => s.number), ...secondHalf.map(s => s.number)];
    const uniqueNumbers = new Set(allNumbers);
    assert.strictEqual(uniqueNumbers.size, 114, 'All 114 surah numbers must be unique with zero duplicates');
  });

  test('3. Mathematical Invariant: Sum of 114 Surah Frequencies equals Total Report Occurrences', () => {
    const words = ['رحمة', 'عذاب'];
    const report = computeUnifiedWordComparison(corpus as any, words, 'orthographic', DEFAULT_ORTHOGRAPHIC_RULES, 'hafs', 'all', [], []);

    const matchesBySurah = new Map<number, any[]>();
    for (const ay of report.matchingAyahs) {
      const list = matchesBySurah.get(ay.surahNumber) || [];
      list.push(ay);
      matchesBySurah.set(ay.surahNumber, list);
    }

    let totalSumAcross114 = 0;
    let firstHalfSum = 0;
    let secondHalfSum = 0;

    for (let i = 0; i < 114; i++) {
      const sNum = i + 1;
      const matches = matchesBySurah.get(sNum) || [];
      let surahOccur = 0;

      for (const w of words) {
        for (const m of matches) {
          const occ = m.matchedWords?.[w];
          if (occ) surahOccur += occ.length;
        }
      }

      totalSumAcross114 += surahOccur;
      if (sNum <= 57) {
        firstHalfSum += surahOccur;
      } else {
        secondHalfSum += surahOccur;
      }
    }

    const expectedReportTotal = report.singleStats.reduce((sum, s) => sum + s.totalOccurrences, 0);
    assert.strictEqual(
      totalSumAcross114, 
      expectedReportTotal, 
      `Sum of frequencies across 114 Surahs (${totalSumAcross114}) must match report occurrences (${expectedReportTotal})`
    );
    assert.strictEqual(firstHalfSum + secondHalfSum, totalSumAcross114, 'Half 1 + Half 2 must strictly equal total');
  });

  test('4. Visual Identity Audit: Zero stark bg-white or pure white containers in LexicalHizbSimulator', () => {
    const filePath = path.resolve(__dirname, '../src/components/LexicalHizbSimulator.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    // Check that bg-white is not used as a container/card background
    // (Only allowed if text-white on colored background like bg-[#1A5C5C])
    const bgWhiteMatches = content.match(/bg-white(?!\/)/g);
    assert.strictEqual(
      bgWhiteMatches, 
      null, 
      'LexicalHizbSimulator must not contain any stark bg-white background classes'
    );

    // Verify heritage theme classes are present
    assert.ok(content.includes('#FBF9F2'), 'Must use manuscript cream #FBF9F2');
    assert.ok(content.includes('#F7F4EA'), 'Must use manuscript secondary #F7F4EA');
    assert.ok(content.includes('#172322'), 'Must use manuscript dark #172322');
    assert.ok(content.includes('#DED8C9'), 'Must use manuscript border #DED8C9');
    assert.ok(content.includes('#33433F'), 'Must use manuscript dark border #33433F');
  });

  test('5. View Modes Contract: Contains both Halves mode and Sequential mode toggle controls', () => {
    const filePath = path.resolve(__dirname, '../src/components/LexicalSurahSimulator.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    assert.ok(content.includes("'halves'"), 'Must define halves view mode');
    assert.ok(content.includes("'sequential'"), 'Must define sequential view mode');
    assert.ok(content.includes('عرض النصفين (1–57 | 58–114)'), 'Must include prominent Arabic label for halves mode');
    assert.ok(content.includes('العرض المتسلسل (1–114)'), 'Must include prominent Arabic label for sequential mode');
  });

});
