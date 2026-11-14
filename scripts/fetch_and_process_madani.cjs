const fs = require('fs');
const path = require('path');
const {
  DATA_PIPELINE_VERSION,
  ARABIC_LETTERS,
  LETTER_NAMES,
  countLetters,
  extractDiacritics,
  cleanPlainArabic,
  toSimpleMadani,
  extractAyahWords,
  extractVerseEnding,
  computePCA2D,
  computeGroupStats,
  computeGlobalLetterStats,
  computeSimilarityMatrix
} = require('./quran_normalization.cjs');

async function main() {
  const outDir = path.join(__dirname, '..', 'src', 'data', 'madani');
  const localCorpusPath = path.join(outDir, 'quranCorpus_madani.json');

  let corpusMadani;
  let mushafMeta;

  const shouldFetch = process.argv.includes('--fetch') || !fs.existsSync(localCorpusPath);

  if (shouldFetch) {
    console.log('Fetching Warsh (Madani Mushaf ID: 4) from Quranpedia API...');
    const res = await fetch('https://api.quranpedia.net/v1/mushafs/4');
    if (!res.ok) {
      throw new Error(`Failed to fetch from Quranpedia: ${res.status} ${res.statusText}`);
    }
    const mushafData = await res.json();
    console.log(`Successfully fetched ${mushafData.name}! Total surahs: ${mushafData.surahs.length}`);

    // Build raw corpus from API
    corpusMadani = [];
    let runningNumberInQuran = 0;

    for (let i = 0; i < 114; i++) {
      const sRaw = mushafData.surahs[i];
      const ayahsCorpus = [];

      for (let aIdx = 0; aIdx < sRaw.ayahs.length; aIdx++) {
        const a = sRaw.ayahs[aIdx];
        runningNumberInQuran++;
        const textUth = a.text.trim();
        const textSim = toSimpleMadani(textUth);

        ayahsCorpus.push({
          numberInSurah: a.number,
          numberInQuran: runningNumberInQuran,
          textUthmani: textUth,
          textSimple: textSim,
          juz: a.juz,
          page: a.page,
          numberInHafs: a.number_in_hafs || []
        });
      }

      corpusMadani.push({
        number: sRaw.number,
        name: sRaw.name,
        englishName: sRaw.english_name || sRaw.name,
        englishNameTranslation: sRaw.english_name_translation || '',
        revelationType: sRaw.is_meccan ? 'Meccan' : 'Medinan',
        isMeccan: !!sRaw.is_meccan,
        totalAyahs: sRaw.ayahs.length,
        hasIndependentBasmalah: false,
        ayahs: ayahsCorpus
      });
    }

    mushafMeta = {
      id: mushafData.id || 4,
      name: 'المصحف المدني',
      riwayah: 'رواية ورش عن نافع بالعد المدني',
      canonicalName: mushafData.name || 'مصحف ورش عن نافع بالعد المدني',
      description: mushafData.description || 'المصحف الشريف برواية ورش عن نافع المدني بالرسم العثماني المعتمد وفق العد المدني الأخير.',
      rawi: mushafData.rawi?.full_name || 'عثمان بن سعيد (ورش) عن نافع المدني',
      countSystem: 'العد المدني (المدني الأخير: 6,214 آية)',
      source: 'Quranpedia API (https://api.quranpedia.net/v1/mushafs/4)',
      fetchedAt: new Date().toISOString()
    };
  } else {
    console.log('Loading Madani Quran corpus from local repository:', localCorpusPath);
    corpusMadani = JSON.parse(fs.readFileSync(localCorpusPath, 'utf8'));

    const metaPath = path.join(outDir, 'mushafMeta_madani.json');
    if (fs.existsSync(metaPath)) {
      mushafMeta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } else {
      mushafMeta = {
        id: 4,
        name: 'المصحف المدني',
        riwayah: 'رواية ورش عن نافع بالعد المدني',
        canonicalName: 'مصحف ورش عن نافع بالعد المدني',
        description: 'المصحف الشريف برواية ورش عن نافع المدني بالرسم العثماني المعتمد وفق العد المدني الأخير.',
        rawi: 'عثمان بن سعيد (ورش) عن نافع المدني',
        countSystem: 'العد المدني (المدني الأخير: 6,214 آية)',
        source: 'Quranpedia API (https://api.quranpedia.net/v1/mushafs/4)',
        fetchedAt: new Date().toISOString()
      };
    }
  }

  console.log(`Processing ${corpusMadani.length} Madani surahs with unified normalization pipeline...`);

  const processedSurahs = [];
  const letterVectors = [];

  for (let i = 0; i < 114; i++) {
    const s = corpusMadani[i];
    const surahNumber = s.number;
    const surahName = s.name;
    const englishName = s.englishName;
    const isMeccan = s.isMeccan;
    const revelationType = isMeccan ? 'Meccan' : 'Medinan';
    const totalAyahs = s.ayahs.length;

    const fullTextUthmani = s.ayahs.map(a => a.textUthmani).join(' ');

    // 1. Letters Analysis (Layer 3)
    const plainLetterStats = countLetters(fullTextUthmani);
    const absentLetters = ARABIC_LETTERS.filter(l => plainLetterStats.counts[l] === 0);
    const letterVector = ARABIC_LETTERS.map(l => plainLetterStats.percentages[l]);
    letterVectors.push(letterVector);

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

    let varianceSum = 0;
    ayahsData.forEach(a => {
      varianceSum += Math.pow(a.wordCount - avgAyahLengthWords, 2);
    });
    const verseLengthStdDev = totalAyahs > 1 ? Number(Math.sqrt(varianceSum / (totalAyahs - 1)).toFixed(2)) : 0;
    const isUniform = verseLengthStdDev <= 3.5;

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
      name: surahName,
      englishName,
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
  console.log('Computing 114x114 similarity matrix for Madani...');
  const similarityMatrix = computeSimilarityMatrix(processedSurahs, letterVectors);



  // Jacobi PCA 2D
  console.log('Computing Jacobi 2D PCA projection for Madani letter vectors...');
  const pcaPoints = computePCA2D(letterVectors);
  pcaPoints.forEach((pt, idx) => {
    processedSurahs[idx].pcaCoordinates = pt;
  });

  // Meccan vs Medinan
  console.log('Computing Meccan vs Medinan statistical comparison for Madani...');
  const meccanSurahs = processedSurahs.filter(s => s.isMeccan);
  const medinanSurahs = processedSurahs.filter(s => !s.isMeccan);

  const meccanStats = computeGroupStats(meccanSurahs, 'مكي');
  const medinanStats = computeGroupStats(medinanSurahs, 'مدني');

  // Update mushafMeta totals
  mushafMeta.normalizationVersion = DATA_PIPELINE_VERSION;
  mushafMeta.totalVerses = processedSurahs.reduce((sum, s) => sum + s.totalAyahs, 0);
  mushafMeta.totalWords = processedSurahs.reduce((sum, s) => sum + s.totalWords, 0);
  mushafMeta.totalChars = processedSurahs.reduce((sum, s) => sum + s.totalChars, 0);

  // Write datasets
  fs.writeFileSync(path.join(outDir, 'quranCorpus_madani.json'), JSON.stringify(corpusMadani, null, 2));
  fs.writeFileSync(path.join(outDir, 'surahs_madani.json'), JSON.stringify(processedSurahs, null, 2));
  fs.writeFileSync(path.join(outDir, 'letterStats_madani.json'), JSON.stringify({
    letters: ARABIC_LETTERS,
    letterNames: LETTER_NAMES,
    globalStats: globalLetterStats
  }, null, 2));
  fs.writeFileSync(path.join(outDir, 'similarityMatrix_madani.json'), JSON.stringify(similarityMatrix));
  fs.writeFileSync(path.join(outDir, 'macroStats_madani.json'), JSON.stringify({
    normalizationVersion: DATA_PIPELINE_VERSION,
    meccan: meccanStats,
    medinan: medinanStats,
    totalSurahs: 114,
    totalQuranVerses: meccanStats.totalVerses + medinanStats.totalVerses,
    totalQuranWords: meccanStats.totalWords + medinanStats.totalWords,
    totalQuranChars: meccanStats.totalChars + medinanStats.totalChars
  }, null, 2));
  fs.writeFileSync(path.join(outDir, 'mushafMeta_madani.json'), JSON.stringify(mushafMeta, null, 2));

  console.log('Successfully generated precomputed Madani Quran datasets!');
}

main().catch(err => {
  console.error('Error during Madani data generation:', err);
  process.exit(1);
});
