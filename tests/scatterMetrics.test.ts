import { test, describe } from 'node:test';
import assert from 'node:assert';
import surahsData from '../src/data/surahs.json';
import { SurahData } from '../src/types';
import { 
  SCATTER_METRICS, 
  ScatterMetricId, 
  CANONICAL_REVELATION_ORDER, 
  getSurahMetricValue, 
  calculatePearsonCorrelation, 
  calculateSpearmanCorrelation, 
  calculateLinearRegression, 
  getCorrelationInterpretation, 
  generateScatterCSV 
} from '../src/utils/scatterMetrics';

const surahs = surahsData as unknown as SurahData[];

describe('Quantitative Scatter Plot & Proportionality Engine Test Suite', () => {
  test('1. Canonical Revelation Order Bijection Verification (1..114)', () => {
    assert.strictEqual(Object.keys(CANONICAL_REVELATION_ORDER).length, 114, 'Must contain exactly 114 surah keys');
    const values = Object.values(CANONICAL_REVELATION_ORDER);
    const uniqueValues = new Set(values);
    assert.strictEqual(uniqueValues.size, 114, 'Every revelation order from 1 to 114 must be unique');

    for (let i = 1; i <= 114; i++) {
      assert.ok(uniqueValues.has(i), `Revelation order ${i} must exist in the map`);
      assert.ok(CANONICAL_REVELATION_ORDER[i] !== undefined, `Surah ${i} must have a revelation order`);
    }

    // Historical anchor checks
    assert.strictEqual(CANONICAL_REVELATION_ORDER[96], 1, 'Surah Al-Alaq (96) must be revelation #1');
    assert.strictEqual(CANONICAL_REVELATION_ORDER[68], 2, 'Surah Al-Qalam (68) must be revelation #2');
    assert.strictEqual(CANONICAL_REVELATION_ORDER[1], 5, 'Surah Al-Fatihah (1) must be revelation #5');
    assert.strictEqual(CANONICAL_REVELATION_ORDER[2], 87, 'Surah Al-Baqarah (2) must be revelation #87 (first Medinan)');
    assert.strictEqual(CANONICAL_REVELATION_ORDER[110], 114, 'Surah An-Nasr (110) must be revelation #114');
  });

  test('2. Exhaustive Metric Extractors on All 114 Surahs', () => {
    assert.strictEqual(surahs.length, 114, 'Surah dataset must contain exactly 114 surahs');
    const metricIds = Object.keys(SCATTER_METRICS) as ScatterMetricId[];
    assert.strictEqual(metricIds.length, 17, 'Must have exactly 17 defined quantitative metrics');

    for (const metricId of metricIds) {
      const def = SCATTER_METRICS[metricId];
      assert.ok(def.nameAr, `Metric ${metricId} must have an Arabic name`);
      assert.ok(def.unit, `Metric ${metricId} must have a unit`);
      assert.ok(def.description, `Metric ${metricId} must have a description`);

      for (const surah of surahs) {
        const val = getSurahMetricValue(surah, metricId, { meanWords: 679.7, medianWords: 234.0 });
        assert.ok(Number.isFinite(val), `Value for surah ${surah.number} metric ${metricId} must be finite, got ${val}`);
        
        // Formatter check
        const formatted = def.formatValue(val);
        assert.ok(typeof formatted === 'string' && formatted.length > 0, `Formatter for ${metricId} must return non-empty string`);
      }
    }
  });

  test('3. Exact Canonical Anchor Bounds', () => {
    // Al-Kawthar (Surah 108) is the shortest in words (10 words, 3 ayahs)
    const kawthar = surahs.find(s => s.number === 108)!;
    assert.strictEqual(kawthar.totalWords, 10, 'Al-Kawthar has 10 words');
    assert.strictEqual(kawthar.totalAyahs, 3, 'Al-Kawthar has 3 ayahs');

    // Al-Baqarah (Surah 2) is the longest in words (6,116 words in baseline corpus, 286 ayahs)
    const baqarah = surahs.find(s => s.number === 2)!;
    assert.strictEqual(baqarah.totalWords, 6116, 'Al-Baqarah has 6,116 words in baseline corpus');
    assert.strictEqual(baqarah.totalAyahs, 286, 'Al-Baqarah has 286 ayahs');

    // Revelation counts: 86 Meccan, 28 Medinan
    const meccanCount = surahs.filter(s => s.revelationType === 'Meccan').length;
    const medinanCount = surahs.filter(s => s.revelationType === 'Medinan').length;
    assert.strictEqual(meccanCount, 86, 'Must be exactly 86 Meccan surahs');
    assert.strictEqual(medinanCount, 28, 'Must be exactly 28 Medinan surahs');
  });

  test('4. Pearson Correlation Engine (Mathematical Verification)', () => {
    // Test 1: Perfect positive linear correlation
    const xPos = [1, 2, 3, 4, 5];
    const yPos = [2, 4, 6, 8, 10];
    const rPos = calculatePearsonCorrelation(xPos, yPos);
    assert.strictEqual(rPos, 1, 'Perfect positive linear correlation must be 1.0');

    // Test 2: Perfect negative linear correlation
    const yNeg = [10, 8, 6, 4, 2];
    const rNeg = calculatePearsonCorrelation(xPos, yNeg);
    assert.strictEqual(rNeg, -1, 'Perfect negative linear correlation must be -1.0');

    // Test 3: Zero variance on X (constant line) -> must safely return null
    const xConst = [5, 5, 5, 5, 5];
    const rConst = calculatePearsonCorrelation(xConst, yPos);
    assert.strictEqual(rConst, null, 'Zero variance on X must return null');

    // Test 4: Small dataset (< 2 points) -> must safely return null
    assert.strictEqual(calculatePearsonCorrelation([1], [2]), null, 'Single point must return null');
    assert.strictEqual(calculatePearsonCorrelation([], []), null, 'Empty points must return null');

    // Test 5: Real Quran correlation: Total Words vs Total Ayahs
    const words = surahs.map(s => s.totalWords);
    const ayahs = surahs.map(s => s.totalAyahs);
    const rWordsAyahs = calculatePearsonCorrelation(words, ayahs);
    assert.ok(rWordsAyahs !== null && rWordsAyahs > 0.85, `Words and Ayahs must have strong positive correlation, got ${rWordsAyahs}`);
  });

  test('5. Spearman Rank Correlation Engine', () => {
    // Non-linear monotonic relationship: y = x^3
    const x = [1, 2, 3, 4, 5];
    const y = [1, 8, 27, 64, 125];
    const rho = calculateSpearmanCorrelation(x, y);
    assert.strictEqual(rho, 1, 'Monotonic non-linear relationship must have Spearman rho = 1.0');

    // Tie handling
    const xTies = [1, 2, 2, 3];
    const yTies = [10, 20, 20, 30];
    const rhoTies = calculateSpearmanCorrelation(xTies, yTies);
    assert.strictEqual(rhoTies, 1, 'Tied monotonic vectors must have Spearman rho = 1.0');
  });

  test('6. Linear Regression OLS Engine', () => {
    const x = [1, 2, 3, 4, 5];
    const y = [3, 5, 7, 9, 11]; // y = 2x + 1
    const reg = calculateLinearRegression(x, y);
    assert.ok(reg !== null, 'Regression must be computed');
    assert.strictEqual(reg.slope, 2, 'Slope must be 2');
    assert.strictEqual(reg.intercept, 1, 'Intercept must be 1');
    assert.strictEqual(reg.rSquared, 1, 'R^2 must be 1.0');
    assert.strictEqual(reg.equation, 'y = 2.000x + 1.00', 'Equation must be correctly formatted');
    assert.strictEqual(reg.predict(10), 21, 'Prediction for x=10 must be 21');
  });

  test('7. Correlation Interpretation', () => {
    const strongPos = getCorrelationInterpretation(0.95);
    assert.ok(strongPos.summaryAr.includes('ارتباط'), 'Interpretation must describe strong correlation');
    assert.ok(strongPos.directionAr.includes('طردي'), 'Direction must be positive');

    const undef = getCorrelationInterpretation(null);
    assert.strictEqual(undef.strengthAr, 'غير معرّف');
  });

  test('8. CSV Export Integrity', () => {
    const csv = generateScatterCSV(
      surahs,
      SCATTER_METRICS.totalWords,
      SCATTER_METRICS.ratioToMean,
      { meanWords: 679.7, medianWords: 234.0 }
    );
    assert.ok(typeof csv === 'string', 'CSV must be a string');
    const lines = csv.split('\n');
    // Header comments + blank + column header + 114 rows >= 120 lines
    assert.ok(lines.length >= 115, `CSV must have at least 115 lines, got ${lines.length}`);
    assert.ok(csv.includes('Surah_Number,Surah_Name'), 'CSV must contain standard columns');
    assert.ok(csv.includes('108,"سُورَةُ الكَوۡثَرِ"'), 'CSV must contain Al-Kawthar');
    assert.ok(csv.includes('2,"سُورَةُ البَقَرَةِ"'), 'CSV must contain Al-Baqarah');
  });
});
