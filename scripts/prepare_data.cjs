const fs = require('fs');
const path = require('path');
const {
  DATA_PIPELINE_VERSION,
  ARABIC_LETTERS,
  LETTER_NAMES,
  countLetters,
  extractDiacritics,
  cleanPlainArabic,
  extractAyahWords,
  extractVerseEnding,
  computePCA2D,
  computeGroupStats,
  computeGlobalLetterStats,
  computeSimilarityMatrix
} = require('./quran_normalization.cjs');

async function main() {
  const dataDir = path.join(__dirname, '..', 'src', 'data');
  const corpusPath = path.join(dataDir, 'quranCorpus.json');

  console.log('Loading Kufi Quran corpus from local repository:', corpusPath);
  const quranCorpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));

  console.log(`Processing ${quranCorpus.length} surahs with unified normalization pipeline...`);

  const processedSurahs = [];
  const letterVectors = [];

  for (let i = 0; i < 114; i++) {
    const s = quranCorpus[i];
    const surahNumber = s.number;
    const name = s.name;
    const englishName = s.englishName;
    const englishNameTranslation = s.englishNameTranslation || '';
    const revelationType = s.revelationType;
    const isMeccan = s.isMeccan ?? (revelationType === 'Meccan');
    const totalAyahs = s.ayahs.length;

    // Full surah texts
    const fullTextUthmani = s.ayahs.map(a => a.textUthmani).join(' ');

    // 1. Letters Analysis (Layer 3)
    const plainLetterStats = countLetters(fullTextUthmani);
    const absentLetters = ARABIC_LETTERS.filter(l => plainLetterStats.counts[l] === 0);
    const letterVector = ARABIC_LETTERS.map(l => plainLetterStats.percentages[l]);
    letterVectors.push(letterVector);

    // Diacritics
    const diacriticsStats = extractDiacritics(fullTextUthmani);

    // 2. Words Analysis (Layer 4)
    let surahWordTokens = [];
    s.ayahs.forEach(a => {
      const cleanAyah = cleanPlainArabic(a.textUthmani);
      const words = extractAyahWords(cleanAyah);
      surahWordTokens.push(...words);
    });

    const totalWords = surahWordTokens.length;
    const wordFreqMap = {};
    let totalWordLengthChars = 0;

    surahWordTokens.forEach(w => {
      wordFreqMap[w] = (wordFreqMap[w] || 0) + 1;
      totalWordLengthChars += w.length;
    });

    const uniqueWordsCount = Object.keys(wordFreqMap).length;
    const vocabularyDiversity = totalWords > 0 ? Number(((uniqueWordsCount / totalWords) * 100).toFixed(2)) : 0;
    const avgWordLength = totalWords > 0 ? Number((totalWordLengthChars / totalWords).toFixed(2)) : 0;

    const topWords = Object.entries(wordFreqMap)
      .map(([word, count]) => ({
        word,
        count,
        percentage: Number(((count / totalWords) * 100).toFixed(2))
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    // 3. Ayahs Analysis
    const ayahsData = [];
    let totalAyahLengthWords = 0;
    let totalAyahLengthChars = 0;
    let shortestAyah = { numberInSurah: 1, textUthmani: '', textPlain: '', wordCount: Infinity, charCount: Infinity };
    let longestAyah = { numberInSurah: 1, textUthmani: '', textPlain: '', wordCount: -1, charCount: -1 };
    const verseEndingsMap = {};

    for (let aIdx = 0; aIdx < totalAyahs; aIdx++) {
      const a = s.ayahs[aIdx];
      const cleanAyahPlain = cleanPlainArabic(a.textUthmani);
      const ayahWords = extractAyahWords(cleanAyahPlain);
      const wCount = ayahWords.length;
      const cCount = countLetters(a.textUthmani).total;

      totalAyahLengthWords += wCount;
      totalAyahLengthChars += cCount;

      const ending = extractVerseEnding(a.textUthmani || cleanAyahPlain);
      verseEndingsMap[ending] = (verseEndingsMap[ending] || 0) + 1;

      if (wCount < shortestAyah.wordCount || (wCount === shortestAyah.wordCount && cCount < shortestAyah.charCount)) {
        shortestAyah = {
          numberInSurah: a.numberInSurah,
          textUthmani: a.textUthmani,
          textPlain: a.textSimple || cleanAyahPlain,
          wordCount: wCount,
          charCount: cCount,
          ending
        };
      }

      if (wCount > longestAyah.wordCount || (wCount === longestAyah.wordCount && cCount > longestAyah.charCount)) {
        longestAyah = {
          numberInSurah: a.numberInSurah,
          textUthmani: a.textUthmani,
          textPlain: a.textSimple || cleanAyahPlain,
          wordCount: wCount,
          charCount: cCount,
          ending
        };
      }

      ayahsData.push({
        numberInSurah: a.numberInSurah,
        textUthmani: a.textUthmani,
        textPlain: a.textSimple || cleanAyahPlain,
        wordCount: wCount,
        charCount: cCount,
        ending
      });
    }

    const avgAyahLengthWords = totalAyahs > 0 ? Number((totalAyahLengthWords / totalAyahs).toFixed(2)) : 0;
    const avgAyahLengthChars = totalAyahs > 0 ? Number((totalAyahLengthChars / totalAyahs).toFixed(2)) : 0;

    // Standard deviation of verse lengths
    let varianceSum = 0;
    ayahsData.forEach(a => {
      varianceSum += Math.pow(a.wordCount - avgAyahLengthWords, 2);
    });
    const verseLengthStdDev = totalAyahs > 1 ? Number(Math.sqrt(varianceSum / (totalAyahs - 1)).toFixed(2)) : 0;
    const isUniform = verseLengthStdDev <= 3.5;

    // Histogram bins
    const histogramBins = [
      { range: '1-5', min: 1, max: 5, count: 0 },
      { range: '6-10', min: 6, max: 10, count: 0 },
      { range: '11-15', min: 11, max: 15, count: 0 },
      { range: '16-20', min: 16, max: 20, count: 0 },
      { range: '21-30', min: 21, max: 30, count: 0 },
      { range: '31-50', min: 31, max: 50, count: 0 },
      { range: '51+', min: 51, max: 9999, count: 0 }
    ];

    ayahsData.forEach(a => {
      const bin = histogramBins.find(b => a.wordCount >= b.min && a.wordCount <= b.max);
      if (bin) bin.count++;
    });

    const verseEndings = Object.entries(verseEndingsMap)
      .map(([pattern, count]) => ({
        pattern,
        count,
        percentage: Number(((count / totalAyahs) * 100).toFixed(2))
      }))
      .sort((a, b) => b.count - a.count);

    processedSurahs.push({
      number: surahNumber,
      name,
      englishName,
      englishNameTranslation,
      revelationType,
      isMeccan,
      totalAyahs,
      totalWords,
      totalChars: plainLetterStats.total,
      uniqueWordsCount,
      vocabularyDiversity,
      avgWordLength,
      avgAyahLengthWords,
      avgAyahLengthChars,
      verseLengthStdDev,
      isUniform,
      letters: {
        plainCounts: plainLetterStats.counts,
        plainPercentages: plainLetterStats.percentages,
        vocalizedCounts: plainLetterStats.counts,
        vocalizedPercentages: plainLetterStats.percentages,
        absentLetters,
        absentCount: absentLetters.length,
        totalLettersPlain: plainLetterStats.total,
        totalLettersVocalized: plainLetterStats.total
      },
      diacritics: diacriticsStats,
      words: {
        topWords
      },
      ayahs: {
        shortestAyah,
        longestAyah,
        histogramBins,
        verseEndings
      }
    });
  }

  // Global letter stats
  const globalLetterStats = computeGlobalLetterStats(processedSurahs);

  // 114x114 Similarity matrix
  console.log('Computing 114x114 similarity matrix for Kufi...');
  const similarityMatrix = computeSimilarityMatrix(processedSurahs, letterVectors);



  // Jacobi PCA 2D
  console.log('Computing Jacobi 2D PCA projection for letter vectors...');
  const pcaPoints = computePCA2D(letterVectors);
  pcaPoints.forEach((pt, idx) => {
    processedSurahs[idx].pcaCoordinates = pt;
  });

  // Meccan vs Medinan
  console.log('Computing Meccan vs Medinan statistical comparison...');
  const meccanSurahs = processedSurahs.filter(s => s.isMeccan);
  const medinanSurahs = processedSurahs.filter(s => !s.isMeccan);

  const meccanStats = computeGroupStats(meccanSurahs, 'مكي');
  const medinanStats = computeGroupStats(medinanSurahs, 'مدني');

  // Write datasets
  fs.writeFileSync(path.join(dataDir, 'surahs.json'), JSON.stringify(processedSurahs, null, 2));
  fs.writeFileSync(path.join(dataDir, 'letterStats.json'), JSON.stringify({
    letters: ARABIC_LETTERS,
    letterNames: LETTER_NAMES,
    globalStats: globalLetterStats
  }, null, 2));
  fs.writeFileSync(path.join(dataDir, 'similarityMatrix.json'), JSON.stringify(similarityMatrix));
  fs.writeFileSync(path.join(dataDir, 'macroStats.json'), JSON.stringify({
    normalizationVersion: DATA_PIPELINE_VERSION,
    meccan: meccanStats,
    medinan: medinanStats,
    totalSurahs: 114,
    totalQuranVerses: meccanStats.totalVerses + medinanStats.totalVerses,
    totalQuranWords: meccanStats.totalWords + medinanStats.totalWords,
    totalQuranChars: meccanStats.totalChars + medinanStats.totalChars
  }, null, 2));

  console.log('Successfully generated precomputed Kufi Quran datasets!');
}

main().catch(err => {
  console.error('Error during data generation:', err);
  process.exit(1);
});
