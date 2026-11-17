import { test, describe } from 'node:test';
import assert from 'node:assert';
import { runCorpusAudit } from '../scripts/audit_kufi_madani_diff.cjs';
import { buildQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import { classifyWordDifference, classifyWordPair } from '../src/utils/mushafVerseDiff';
import kufiCorpus from '../src/data/quranCorpus.json';
import madaniCorpus from '../src/data/madani/quranCorpus_madani.json';

describe('Quranic Corpora Mathematical Closure & Integrity Test Suite', () => {
  const audit = runCorpusAudit();

  test('1. Invariant Baseline Verification (Hafs & Warsh)', () => {
    // Hafs (Kufi) canonical baseline
    assert.strictEqual(audit.baseline.kufi.ayahs, 6236, 'Kufi must have exactly 6,236 ayahs');
    assert.strictEqual(audit.baseline.kufi.words, 77430, 'Kufi must have exactly 77,430 words');
    assert.strictEqual(audit.baseline.kufi.chars, 325754, 'Kufi must have exactly 325,754 characters');

    // Warsh (Madani) canonical baseline
    assert.strictEqual(audit.baseline.madani.ayahs, 6214, 'Madani must have exactly 6,214 ayahs');
    assert.strictEqual(audit.baseline.madani.words, 77425, 'Madani must have exactly 77,425 words');
    assert.strictEqual(audit.baseline.madani.chars, 325242, 'Madani must have exactly 325,242 characters');

    // Canonical differences
    assert.strictEqual(audit.baseline.diff.ayahs, 22, 'Ayah difference must be exactly 22');
    assert.strictEqual(audit.baseline.diff.words, 5, 'Word difference must be exactly 5');
    assert.strictEqual(audit.baseline.diff.chars, 512, 'Char difference must be exactly 512');
  });

  test('2. Quranic Position Index Dynamic Alignment', () => {
    const kufiIndex = buildQuranicPositionIndex(kufiCorpus as any);
    const madaniIndex = buildQuranicPositionIndex(madaniCorpus as any);

    // Kufi Index totals must strictly match baseline
    assert.strictEqual(kufiIndex.totalVerses, 6236, 'Kufi index totalVerses must match 6,236');
    assert.strictEqual(kufiIndex.totalWords, 77430, 'Kufi index totalWords must match 77,430');
    assert.strictEqual(kufiIndex.totalChars, 325754, 'Kufi index totalChars must match 325,754');

    // Madani Index totals must strictly match baseline
    assert.strictEqual(madaniIndex.totalVerses, 6214, 'Madani index totalVerses must match 6,214');
    assert.strictEqual(madaniIndex.totalWords, 77425, 'Madani index totalWords must match 77,425');
    assert.strictEqual(madaniIndex.totalChars, 325242, 'Madani index totalChars must match 325,242');
  });

  test('3. Mathematical Closure of Letter Differences (Exact +512)', () => {
    assert.strictEqual(audit.grandTotals.grandTotalDiffLetters, 512, 'Categorized sum of letter diffs must equal exactly 512');
    assert.strictEqual(audit.grandTotals.isLettersClosureValid, true, 'isLettersClosureValid must be true');
  });

  test('4. Mathematical Closure of Word Differences (Exact +5)', () => {
    assert.strictEqual(audit.grandTotals.grandTotalDiffWords, 5, 'Categorized sum of word diffs must equal exactly 5');
    assert.strictEqual(audit.grandTotals.isWordsClosureValid, true, 'isWordsClosureValid must be true');
  });

  test('5. Zero Double-Counting & Unique Position Identification', () => {
    const idSet = new Set<string>();
    for (const record of audit.diffRecords) {
      assert.ok(!idSet.has(record.id), `Duplicate record ID found: ${record.id}`);
      idSet.add(record.id);
    }
    assert.strictEqual(idSet.size, audit.grandTotals.totalPositions, 'All positions must be uniquely indexed');
  });

  test('6. No Unclassified Residuals in Audit', () => {
    const unclassifiedRecords = audit.diffRecords.filter((r: any) => r.category === 'unclassified');
    assert.strictEqual(unclassifiedRecords.length, 0, `There should be zero unclassified records, found: ${unclassifiedRecords.length}`);
  });

  test('7. Equal-Length Qualitative Variants Detection (Hamza Ibdal: يُؤْمِنُونَ vs يُومِنُونَ)', () => {
    assert.ok(audit.qualitativeDiffRecords && audit.qualitativeDiffRecords.length > 0, 'Qualitative diff records must be populated');
    const hamzaIbdal = audit.qualitativeDiffRecords.filter((r: any) => r.category === 'qiraah_hamza_ibdal');
    assert.ok(hamzaIbdal.length > 0, 'Should detect Hamza Ibdal variants');

    // Verify Surah Al-Baqarah verse 3: يُؤْمِنُونَ in Hafs vs يُومِنُونَ in Warsh
    const baqarahV3 = hamzaIbdal.find((r: any) => r.surahNumber === 2 && r.ayahK === 3);
    assert.ok(baqarahV3, 'Must capture Al-Baqarah Ayah 3 Hamza Ibdal difference (يُؤْمِنُونَ vs يُومِنُونَ)');
    assert.strictEqual(baqarahV3.diffLetters, 0, 'Letter difference must be exactly 0 (both have 6 letters in 28-letter baseline)');
    assert.strictEqual(baqarahV3.diffWords, 0, 'Word difference must be exactly 0');
  });

  test('8. Robust V2 Word Classifier on Equal-Length Qiraah Variants', () => {
    const diffResult = classifyWordDifference('يُؤْمِنُونَ', 'يُومِنُونَ', 2, 3);
    assert.strictEqual(diffResult.type, 'reading_diff', 'Must classify يُؤْمِنُونَ vs يُومِنُونَ as reading_diff');

    const v2Ibdal = classifyWordPair('يُؤْمِنُونَ', 'يُومِنُونَ', 2, 3);
    assert.strictEqual(v2Ibdal.primaryCategory, 'canonical_qiraah');
    assert.strictEqual(v2Ibdal.verificationStatus, 'verified');

    const malikDiff = classifyWordDifference('مَٰلِكِ', 'مَلِكِ', 1, 4);
    assert.strictEqual(malikDiff.type, 'reading_diff', 'Must classify مَٰلِكِ vs مَلِكِ as reading_diff');

    const v2Malik = classifyWordPair('مَٰلِكِ', 'مَلِكِ', 1, 4);
    assert.strictEqual(v2Malik.primaryCategory, 'canonical_qiraah');
    assert.ok(v2Malik.secondaryTags.includes('rasm_orthography'), '1:4 مالك must include rasm_orthography secondary tag');
    assert.strictEqual(v2Malik.verificationStatus, 'verified');
  });
});
