import fs from 'fs';
import path from 'path';
import {
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  getTerminalCategories,
  StatisticalStandardProfile
} from '../src/utils/statisticalStandardsEngine';
import {
  computePCA2D,
  computeSimilarityMatrix,
  computeGlobalLetterStats,
  computeGroupStats,
  ARABIC_LETTERS,
  LETTER_NAMES
} from './quran_normalization.cjs';

import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '..', 'src', 'data');
const unifiedDir = path.join(dataDir, 'unified_alif');

if (!fs.existsSync(unifiedDir)) {
  fs.mkdirSync(unifiedDir, { recursive: true });
}

console.log('1. Preserving old Unified Alif Family datasets into src/data/unified_alif/...');
const filesToArchive = [
  'surahs_fatihah.json',
  'surahs_pure.json',
  'letterStats_fatihah.json',
  'letterStats_pure.json',
  'macroStats_fatihah.json',
  'macroStats_pure.json',
  'similarityMatrix_fatihah.json',
  'similarityMatrix_pure.json'
];

filesToArchive.forEach(file => {
  const src = path.join(dataDir, file);
  const dest = path.join(unifiedDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
  }
});

console.log('2. Loading raw corpus and surahs base...');
const corpus = JSON.parse(fs.readFileSync(path.join(dataDir, 'quranCorpus.json'), 'utf8'));
const surahsBase = JSON.parse(fs.readFileSync(path.join(dataDir, 'surahs.json'), 'utf8'));

function buildSurahBundle(isPure: boolean) {
  const processedSurahs = surahsBase.map((sBase: any, sIdx: number) => {
    const sCorpus = corpus[sIdx];
    // In pure mode, Surah 1 excludes Basmalah (ayah index 0)
    const ayahs = (isPure && sIdx === 0) ? sCorpus.ayahs.slice(1) : sCorpus.ayahs;

    const plainCounts: Record<string, number> = {};
    ARABIC_LETTERS.forEach(l => plainCounts[l] = 0);
    let totalChars = 0;

    ayahs.forEach((a: any) => {
      const rawText = a.textUthmani || a.textSimple || '';
      const analysis = analyzeTextWithStandard(rawText, BASELINE_STANDARD_PROFILE);
      totalChars += analysis.totalUnits;
      for (const [catId, cnt] of Object.entries(analysis.categoryCounts)) {
        const cat = BASELINE_STANDARD_PROFILE.categories.find(c => c.id === catId);
        if (cat) {
          plainCounts[cat.symbol] = (plainCounts[cat.symbol] || 0) + cnt;
        }
      }
    });

    const plainPercentages: Record<string, number> = {};
    ARABIC_LETTERS.forEach(l => {
      plainPercentages[l] = totalChars > 0 ? Number(((plainCounts[l] / totalChars) * 100).toFixed(2)) : 0;
    });

    const absentLetters = ARABIC_LETTERS.filter(l => plainCounts[l] === 0);

    const updatedSurah = {
      ...sBase,
      totalAyahs: ayahs.length,
      totalChars,
      avgAyahLengthChars: ayahs.length > 0 ? Number((totalChars / ayahs.length).toFixed(2)) : 0,
      avgWordLength: sBase.totalWords > 0 ? Number((totalChars / sBase.totalWords).toFixed(2)) : 0,
      letters: {
        ...sBase.letters,
        plainCounts,
        plainPercentages,
        vocalizedCounts: plainCounts,
        vocalizedPercentages: plainPercentages,
        totalLettersPlain: totalChars,
        totalLettersVocalized: totalChars,
        absentLetters,
        absentCount: absentLetters.length
      }
    };

    if (isPure && sIdx === 0) {
      // Adjust words and lengths for pure Fatihah
      updatedSurah.totalWords = 25;
      updatedSurah.avgAyahLengthWords = Number((25 / 6).toFixed(2));
      updatedSurah.avgWordLength = Number((totalChars / 25).toFixed(2));
    }

    return updatedSurah;
  });

  const vectors = processedSurahs.map((s: any) => ARABIC_LETTERS.map(l => s.letters.plainPercentages[l] || 0));
  const matrix = computeSimilarityMatrix(processedSurahs, vectors);
  const pcaPoints = computePCA2D(vectors);
  pcaPoints.forEach((pt: any, idx: number) => {
    processedSurahs[idx].pcaCoordinates = pt;
  });

  const globalLetterStats = computeGlobalLetterStats(processedSurahs);

  const letterStats = {
    letters: ARABIC_LETTERS,
    letterNames: LETTER_NAMES,
    globalStats: globalLetterStats
  };

  const meccanSurahs = processedSurahs.filter((s: any) => s.isMeccan);
  const medinanSurahs = processedSurahs.filter((s: any) => !s.isMeccan);

  const meccan = computeGroupStats(meccanSurahs, 'مكي');
  const medinan = computeGroupStats(medinanSurahs, 'مدني');

  const macroStats = {
    normalizationVersion: '1.0.0-baseline-reconciled',
    standardProfile: 'preset_baseline_28',
    meccan,
    medinan,
    totalSurahs: 114,
    totalQuranVerses: meccan.totalVerses + medinan.totalVerses,
    totalQuranWords: meccan.totalWords + medinan.totalWords,
    totalQuranChars: meccan.totalChars + medinan.totalChars
  };

  return {
    surahs: processedSurahs,
    letterStats,
    matrix,
    macroStats
  };
}

console.log('3. Generating Baseline Fatihah bundle (325,754)...');
const fatihahBundle = buildSurahBundle(false);

console.log('4. Generating Baseline Pure bundle (325,735)...');
const pureBundle = buildSurahBundle(true);

console.log('Verification:');
console.log('Fatihah Total Chars:', fatihahBundle.macroStats.totalQuranChars);
console.log('Fatihah Alif:', fatihahBundle.letterStats.globalStats['ا'].totalOccurrences);
console.log('Fatihah Waw:', fatihahBundle.letterStats.globalStats['و'].totalOccurrences);
console.log('Fatihah Yaa:', fatihahBundle.letterStats.globalStats['ي'].totalOccurrences);

console.log('Pure Total Chars:', pureBundle.macroStats.totalQuranChars);
console.log('Pure Alif:', pureBundle.letterStats.globalStats['ا'].totalOccurrences);
console.log('Pure Waw:', pureBundle.letterStats.globalStats['و'].totalOccurrences);
console.log('Pure Yaa:', pureBundle.letterStats.globalStats['ي'].totalOccurrences);

// Write Baseline datasets
fs.writeFileSync(path.join(dataDir, 'surahs_fatihah.json'), JSON.stringify(fatihahBundle.surahs, null, 2));
fs.writeFileSync(path.join(dataDir, 'letterStats_fatihah.json'), JSON.stringify(fatihahBundle.letterStats, null, 2));
fs.writeFileSync(path.join(dataDir, 'similarityMatrix_fatihah.json'), JSON.stringify(fatihahBundle.matrix));
fs.writeFileSync(path.join(dataDir, 'macroStats_fatihah.json'), JSON.stringify(fatihahBundle.macroStats, null, 2));

fs.writeFileSync(path.join(dataDir, 'surahs_pure.json'), JSON.stringify(pureBundle.surahs, null, 2));
fs.writeFileSync(path.join(dataDir, 'letterStats_pure.json'), JSON.stringify(pureBundle.letterStats, null, 2));
fs.writeFileSync(path.join(dataDir, 'similarityMatrix_pure.json'), JSON.stringify(pureBundle.matrix));
fs.writeFileSync(path.join(dataDir, 'macroStats_pure.json'), JSON.stringify(pureBundle.macroStats, null, 2));

// Update default aliases (surahs.json, letterStats.json, macroStats.json, similarityMatrix.json)
fs.writeFileSync(path.join(dataDir, 'surahs.json'), JSON.stringify(fatihahBundle.surahs, null, 2));
fs.writeFileSync(path.join(dataDir, 'letterStats.json'), JSON.stringify(fatihahBundle.letterStats, null, 2));
fs.writeFileSync(path.join(dataDir, 'macroStats.json'), JSON.stringify(fatihahBundle.macroStats, null, 2));
fs.writeFileSync(path.join(dataDir, 'similarityMatrix.json'), JSON.stringify(fatihahBundle.matrix));

console.log('All baseline datasets successfully reconciled and written!');
