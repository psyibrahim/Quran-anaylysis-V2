import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { classifyExactEnding, analyzeSurahVerseEndings } from '../src/utils/verseEndings';
import { QuranSurahCorpus, SurahData } from '../src/types';

const require = createRequire(import.meta.url);
const { extractVerseEnding: cjsExtractVerseEnding, computeGroupStats } = require('./quran_normalization.cjs');

const dataDir = path.resolve(process.cwd(), 'src/data');

function readJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(dataDir, relPath), 'utf8')) as T;
}

function writeJson(relPath: string, data: unknown) {
  fs.writeFileSync(path.join(dataDir, relPath), JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function computeSurahVerseEndingsFromAyahs(surahCorpus: QuranSurahCorpus, totalAyahsOverride?: number) {
  const ayahs = totalAyahsOverride === 6 && surahCorpus.number === 1
    ? surahCorpus.ayahs.slice(1)
    : surahCorpus.ayahs;

  const syntheticSurah: QuranSurahCorpus = {
    ...surahCorpus,
    ayahs
  };

  const analysis = analyzeSurahVerseEndings(syntheticSurah);
  assert.equal(analysis.totalUnclassified, 0, `Surah ${surahCorpus.number} has unclassified ayahs`);
  assert.equal(analysis.totalClassified, ayahs.length);

  // Verify CJS pipeline matches TS classifier 100% for every ayah
  for (const a of ayahs) {
    const tsPattern = classifyExactEnding(a.textUthmani || a.textSimple || '');
    const cjsPattern = cjsExtractVerseEnding(a.textUthmani || a.textSimple || '');
    assert.equal(
      cjsPattern,
      tsPattern,
      `TS vs CJS mismatch in Surah ${surahCorpus.number}:${a.numberInSurah}: '${tsPattern}' vs '${cjsPattern}'`
    );
  }

  return analysis.exactEndings.map(e => ({
    pattern: e.ending,
    count: e.count,
    percentage: e.percentage
  }));
}

function updateSurahsFile(
  surahsRelPath: string,
  corpus: QuranSurahCorpus[],
  excludeFatihahBasmalah: boolean
): SurahData[] {
  const surahsBefore = readJson<SurahData[]>(surahsRelPath);
  const surahsAfter = surahsBefore.map((s) => {
    const sCorpus = corpus.find(c => c.number === s.number);
    assert.ok(sCorpus, `Missing corpus for surah ${s.number}`);

    const usePureFatihah = excludeFatihahBasmalah && s.number === 1 && s.totalAyahs === 6;
    const newVerseEndings = computeSurahVerseEndingsFromAyahs(
      sCorpus,
      usePureFatihah ? 6 : undefined
    );

    const expectedTotal = usePureFatihah ? 6 : sCorpus.ayahs.length;
    const sumCounts = newVerseEndings.reduce((acc, e) => acc + e.count, 0);
    assert.equal(sumCounts, expectedTotal, `Sum mismatch in ${surahsRelPath} surah ${s.number}`);

    const nextShortest = s.ayahs.shortestAyah
      ? {
          ...s.ayahs.shortestAyah,
          ending: classifyExactEnding(s.ayahs.shortestAyah.textUthmani || s.ayahs.shortestAyah.textPlain || '')
        }
      : s.ayahs.shortestAyah;

    const nextLongest = s.ayahs.longestAyah
      ? {
          ...s.ayahs.longestAyah,
          ending: classifyExactEnding(s.ayahs.longestAyah.textUthmani || s.ayahs.longestAyah.textPlain || '')
        }
      : s.ayahs.longestAyah;

    // Preserve ALL other fields strictly untouched
    const updated: SurahData = {
      ...s,
      ayahs: {
        ...s.ayahs,
        shortestAyah: nextShortest,
        longestAyah: nextLongest,
        verseEndings: newVerseEndings
      }
    };

    // Assert non-ending metrics are identical
    assert.deepEqual(updated.letters, s.letters);
    assert.deepEqual(updated.words, s.words);
    assert.deepEqual(updated.diacritics, s.diacritics);
    assert.deepEqual(updated.pcaCoordinates, s.pcaCoordinates);
    assert.equal(updated.totalAyahs, s.totalAyahs);
    assert.equal(updated.totalWords, s.totalWords);
    assert.equal(updated.totalChars, s.totalChars);

    return updated;
  });

  writeJson(surahsRelPath, surahsAfter);
  return surahsAfter;
}

function updateMacroStatsFile(macroRelPath: string, updatedSurahs: SurahData[]) {
  const macroBefore = readJson<any>(macroRelPath);
  const meccanSurahs = updatedSurahs.filter(s => s.isMeccan);
  const medinanSurahs = updatedSurahs.filter(s => !s.isMeccan);

  const meccanComputed = computeGroupStats(meccanSurahs, macroBefore.meccan.label);
  const medinanComputed = computeGroupStats(medinanSurahs, macroBefore.medinan.label);

  const macroAfter = {
    ...macroBefore,
    meccan: {
      ...macroBefore.meccan,
      topRhymes: meccanComputed.topRhymes
    },
    medinan: {
      ...macroBefore.medinan,
      topRhymes: medinanComputed.topRhymes
    }
  };

  // Assert all other macro metrics remain untouched
  assert.equal(macroAfter.totalQuranVerses, macroBefore.totalQuranVerses);
  assert.equal(macroAfter.totalQuranWords, macroBefore.totalQuranWords);
  assert.equal(macroAfter.totalQuranChars, macroBefore.totalQuranChars);
  assert.deepEqual(macroAfter.meccan.letterPercentages, macroBefore.meccan.letterPercentages);
  assert.deepEqual(macroAfter.medinan.letterPercentages, macroBefore.medinan.letterPercentages);

  writeJson(macroRelPath, macroAfter);
}

function main() {
  const kufiCorpus = readJson<QuranSurahCorpus[]>('quranCorpus.json');
  const madaniCorpus = readJson<QuranSurahCorpus[]>('madani/quranCorpus_madani.json');

  const surahsDefault = updateSurahsFile('surahs.json', kufiCorpus, false);
  const surahsFatihah = updateSurahsFile('surahs_fatihah.json', kufiCorpus, false);
  const surahsPure = updateSurahsFile('surahs_pure.json', kufiCorpus, true);
  const surahsMadani = updateSurahsFile('madani/surahs_madani.json', madaniCorpus, false);

  updateMacroStatsFile('macroStats.json', surahsDefault);
  updateMacroStatsFile('macroStats_fatihah.json', surahsFatihah);
  updateMacroStatsFile('macroStats_pure.json', surahsPure);
  updateMacroStatsFile('madani/macroStats_madani.json', surahsMadani);

  console.log('Successfully updated verseEndings & topRhymes in all surahs*.json and macroStats*.json without modifying any other metrics.');
}

main();
