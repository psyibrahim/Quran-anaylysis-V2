import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { 
  BUILT_IN_PROFILES,
  getTerminalCategories 
} from '../src/utils/statisticalStandardsEngine';
import { 
  getEffectiveSurahsAndStats, 
  getEffectiveSimilarityMatrix 
} from '../src/utils/statisticalStandardsIntegration';

test('Similarity Clusters & Matrix Dynamic Preset Verification Suite', async (t) => {
  const corpusPath = resolve(process.cwd(), 'src/data/quranCorpus.json');
  const corpus = JSON.parse(readFileSync(corpusPath, 'utf8'));

  const surahsPath = resolve(process.cwd(), 'src/data/surahs.json');
  const baseSurahs = JSON.parse(readFileSync(surahsPath, 'utf8'));

  const letterStatsPath = resolve(process.cwd(), 'src/data/letterStats.json');
  const baseLetterStats = JSON.parse(readFileSync(letterStatsPath, 'utf8'));

  const matrixPath = resolve(process.cwd(), 'src/data/similarityMatrix.json');
  const baseSimilarityMatrix = JSON.parse(readFileSync(matrixPath, 'utf8'));

  await t.test('1. Presets have dynamic terminal category dimensions', () => {
    const baseline = BUILT_IN_PROFILES.find(p => p.id === 'preset_baseline_28')!;
    const dotless = BUILT_IN_PROFILES.find(p => p.id === 'preset_dotless_categories')!;
    const hamzaSeat = BUILT_IN_PROFILES.find(p => p.id === 'preset_hamza_by_seat')!;
    const specialCats = BUILT_IN_PROFILES.find(p => p.id === 'preset_independent_special_categories')!;

    assert.equal(getTerminalCategories(baseline).length, 28);
    assert.equal(getTerminalCategories(dotless).length, 18);
    assert.equal(getTerminalCategories(hamzaSeat).length, 29);
    assert.equal(getTerminalCategories(specialCats).length, 31);
  });

  await t.test('2. getEffectiveSurahsAndStats generates correct dynamic category vector for each preset', () => {
    const specialCats = BUILT_IN_PROFILES.find(p => p.id === 'preset_independent_special_categories')!;
    const effective = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, specialCats, 'hafs');

    assert.equal(effective.surahs.length, 114);
    assert.ok(effective.isDynamic);

    // Verify Surah Al-Fatihah (index 0) has dynamic vector matching terminal categories
    const fatihah = effective.surahs[0];
    const termCats = getTerminalCategories(specialCats);
    assert.equal(termCats.length, 31);

    // Verify each terminal category symbol has an entry in letters.plainCounts
    for (const cat of termCats) {
      assert.ok(
        cat.symbol in fatihah.letters.plainCounts, 
        `Expected symbol '${cat.symbol}' for category ${cat.id} to exist in plainCounts`
      );
    }
    // Total units in Al-Fatihah for special categories = 139
    assert.equal(fatihah.letters.totalLettersPlain, 139);
  });

  await t.test('3. getEffectiveSimilarityMatrix generates valid 114x114 symmetric matrix with 1.0 diagonal', () => {
    const hamzaSeat = BUILT_IN_PROFILES.find(p => p.id === 'preset_hamza_by_seat')!;
    const effective = getEffectiveSurahsAndStats(corpus, baseSurahs, baseLetterStats, hamzaSeat, 'hafs');
    const dynamicMatrix = getEffectiveSimilarityMatrix(
      effective.surahs,
      baseSimilarityMatrix,
      hamzaSeat,
      'hafs'
    );

    assert.equal(dynamicMatrix.length, 114);
    assert.equal(dynamicMatrix[0].length, 114);

    // Diagonal elements = 1.0 (self similarity)
    for (let i = 0; i < 114; i++) {
      assert.ok(Math.abs(dynamicMatrix[i][i] - 1.0) < 1e-4, `Diagonal [${i}][${i}] must be 1.0`);
    }

    // Symmetry check for sample pairs
    for (let i = 0; i < 10; i++) {
      for (let j = i + 1; j < 10; j++) {
        assert.ok(
          Math.abs(dynamicMatrix[i][j] - dynamicMatrix[j][i]) < 1e-4,
          `Matrix symmetry violated at [${i}][${j}]`
        );
      }
    }
  });
});
