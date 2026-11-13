import surahsData from '../src/data/surahs.json';
import similarityMatrixData from '../src/data/similarityMatrix.json';
import {
  calculatePhoneticSimilarity,
  calculateVerseEndingsSimilarity,
  calculateDiacriticsSimilarity,
  calculateCadenceSimilarity,
  calculateVocabularySimilarity,
  calculateCompositeSimilarity
} from '../src/utils/similarityMetrics';
import { SurahData } from '../src/types';

const surahs = surahsData as SurahData[];
const n = surahs.length;

console.log('=== BASELINE SIMILARITY MATRIX PERFORMANCE BENCHMARK ===');
console.log(`Surah count: ${n}, Total cells: ${n * n}, Off-diagonal pairs: ${(n * (n - 1)) / 2}`);

const criteria = [
  'phonetics',
  'verse_endings',
  'diacritics',
  'cadence',
  'vocabulary',
  'composite'
] as const;

const results: Record<string, number> = {};

for (const crit of criteria) {
  const start = performance.now();
  const mat: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    mat[i][i] = 100;
    for (let j = i + 1; j < n; j++) {
      const s1 = surahs[i];
      const s2 = surahs[j];
      let val = 0;
      switch (crit) {
        case 'phonetics':
          val = calculatePhoneticSimilarity(s1, s2).similarity;
          break;
        case 'verse_endings':
          val = calculateVerseEndingsSimilarity(s1, s2).similarity;
          break;
        case 'diacritics':
          val = calculateDiacriticsSimilarity(s1, s2);
          break;
        case 'cadence':
          val = calculateCadenceSimilarity(s1, s2, surahs);
          break;
        case 'vocabulary': {
          const v = calculateVocabularySimilarity(s1, s2);
          val = v.isValid ? v.similarity : -1;
          break;
        }
        case 'composite':
          val = calculateCompositeSimilarity(s1, s2, surahs);
          break;
      }
      mat[i][j] = val;
      mat[j][i] = val;
    }
  }
  const duration = performance.now() - start;
  results[crit] = duration;
  console.log(`Criterion [${crit}]: ${duration.toFixed(2)} ms`);
}

const totalBaseline = Object.values(results).reduce((a, b) => a + b, 0);
console.log(`Total time for all 6 non-letter criteria on Main Thread: ${totalBaseline.toFixed(2)} ms`);
