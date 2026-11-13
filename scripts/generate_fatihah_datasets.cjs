const fs = require('fs');
const path = require('path');
const {
  DATA_PIPELINE_VERSION,
  ARABIC_LETTERS,
  LETTER_NAMES,
  countLetters,
  cleanPlainArabic,
  extractAyahWords,
  computePCA2D,
  computeGroupStats,
  computeGlobalLetterStats,
  computeSimilarityMatrix
} = require('./quran_normalization.cjs');

function main() {
  const dataDir = path.join(__dirname, '..', 'src', 'data');
  const surahsBase = JSON.parse(fs.readFileSync(path.join(dataDir, 'surahs.json'), 'utf8'));
  const corpus = JSON.parse(fs.readFileSync(path.join(dataDir, 'quranCorpus.json'), 'utf8'));

  console.log('Building Fatihah datasets with and without Basmalah...');

  // Build Fatihah without Basmalah:
  const fatihahCorpus = corpus[0];
  const withoutBasmalahAyahs = fatihahCorpus.ayahs.slice(1);
  const textWithoutUthmani = withoutBasmalahAyahs.map(a => a.textUthmani).join(' ');

  let wordsWithout = [];
  withoutBasmalahAyahs.forEach(a => {
    const cleanAyah = cleanPlainArabic(a.textUthmani);
    wordsWithout.push(...extractAyahWords(cleanAyah));
  });

  const letterStatsWithout = countLetters(textWithoutUthmani);
  const plainCounts = letterStatsWithout.counts;
  const plainPercentages = letterStatsWithout.percentages;
  const totalChars = letterStatsWithout.total;

  const wordFreqMap = {};
  let totalWordLen = 0;
  wordsWithout.forEach(w => {
    wordFreqMap[w] = (wordFreqMap[w] || 0) + 1;
    totalWordLen += w.length;
  });
  const uniqueWordsCount = Object.keys(wordFreqMap).length;
  const vocabularyDiversity = wordsWithout.length > 0 ? Number(((uniqueWordsCount / wordsWithout.length) * 100).toFixed(2)) : 0;
  const avgWordLength = wordsWithout.length > 0 ? Number((totalWordLen / wordsWithout.length).toFixed(2)) : 0;

  const topWords = Object.entries(wordFreqMap)
    .map(([word, count]) => ({
      word,
      count,
      percentage: Number(((count / wordsWithout.length) * 100).toFixed(2))
    }))
    .sort((a, b) => b.count - a.count);

  const baseFatihah = surahsBase[0];

  const fatihahWithoutBasmalah = {
    ...baseFatihah,
    totalAyahs: 6,
    totalWords: wordsWithout.length,
    totalChars: totalChars,
    uniqueWordsCount,
    vocabularyDiversity,
    avgWordLength,
    avgAyahLengthWords: Number((wordsWithout.length / 6).toFixed(2)),
    avgAyahLengthChars: Number((totalChars / 6).toFixed(2)),
    letters: {
      ...baseFatihah.letters,
      plainCounts,
      plainPercentages,
      vocalizedCounts: plainCounts,
      vocalizedPercentages: plainPercentages,
      totalLettersPlain: totalChars,
      totalLettersVocalized: totalChars
    },
    words: {
      ...baseFatihah.words,
      topWords
    },
    ayahs: {
      ...baseFatihah.ayahs,
      shortestAyah: baseFatihah.ayahs.shortestAyah,
      longestAyah: baseFatihah.ayahs.longestAyah
    }
  };

  // Dataset A: Basmalah excluded from ALL surahs (including Fatihah)
  const surahsAllExcluded = [fatihahWithoutBasmalah, ...surahsBase.slice(1).map(s => ({ ...s }))];

  // Dataset B: Basmalah included in Fatihah ONLY, excluded from all other 113 surahs
  const surahsFatihahOnly = [baseFatihah, ...surahsBase.slice(1).map(s => ({ ...s }))];

  function computeAllStats(surahsList, label) {
    console.log(`Computing full statistics for: ${label}`);

    const globalLetterStats = computeGlobalLetterStats(surahsList);
    const vectors = surahsList.map(s => ARABIC_LETTERS.map(l => s.letters.plainPercentages[l] || 0));

    const matrix = computeSimilarityMatrix(surahsList, vectors);



    // Jacobi PCA 2D
    const pcaPoints = computePCA2D(vectors);
    pcaPoints.forEach((pt, idx) => {
      surahsList[idx].pcaCoordinates = pt;
    });

    // Meccan vs Medinan
    const meccanSurahs = surahsList.filter(s => s.isMeccan);
    const medinanSurahs = surahsList.filter(s => !s.isMeccan);

    const meccan = computeGroupStats(meccanSurahs, 'مكي');
    const medinan = computeGroupStats(medinanSurahs, 'مدني');

    return {
      surahs: surahsList,
      letterStats: {
        letters: ARABIC_LETTERS,
        letterNames: LETTER_NAMES,
        globalStats: globalLetterStats
      },
      similarityMatrix: matrix,
      macroStats: {
        normalizationVersion: DATA_PIPELINE_VERSION,
        meccan,
        medinan,
        totalSurahs: 114,
        totalQuranVerses: meccan.totalVerses + medinan.totalVerses,
        totalQuranWords: meccan.totalWords + medinan.totalWords,
        totalQuranChars: meccan.totalChars + medinan.totalChars
      }
    };
  }

  const allExcludedBundle = computeAllStats(surahsAllExcluded, 'مستبعدة نهائياً من كل السور (77,793 كلمة)');
  const fatihahAddedBundle = computeAllStats(surahsFatihahOnly, 'مضافة في الفاتحة فقط (77,797 كلمة)');

  // Save all excluded (Baseline where Basmalah is excluded everywhere)
  fs.writeFileSync(path.join(dataDir, 'surahs_pure.json'), JSON.stringify(allExcludedBundle.surahs, null, 2));
  fs.writeFileSync(path.join(dataDir, 'letterStats_pure.json'), JSON.stringify(allExcludedBundle.letterStats, null, 2));
  fs.writeFileSync(path.join(dataDir, 'similarityMatrix_pure.json'), JSON.stringify(allExcludedBundle.similarityMatrix));
  fs.writeFileSync(path.join(dataDir, 'macroStats_pure.json'), JSON.stringify(allExcludedBundle.macroStats, null, 2));

  // Save with Fatihah Basmalah (when user chooses to add it in Fatihah)
  fs.writeFileSync(path.join(dataDir, 'surahs_fatihah.json'), JSON.stringify(fatihahAddedBundle.surahs, null, 2));
  fs.writeFileSync(path.join(dataDir, 'letterStats_fatihah.json'), JSON.stringify(fatihahAddedBundle.letterStats, null, 2));
  fs.writeFileSync(path.join(dataDir, 'similarityMatrix_fatihah.json'), JSON.stringify(fatihahAddedBundle.similarityMatrix));
  fs.writeFileSync(path.join(dataDir, 'macroStats_fatihah.json'), JSON.stringify(fatihahAddedBundle.macroStats, null, 2));

  console.log('Fatihah dataset generation completed successfully!');
}

main();
