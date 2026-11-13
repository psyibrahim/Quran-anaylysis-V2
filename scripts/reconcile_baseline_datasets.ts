/**
 * C-01 Dataset Reconciliation
 *
 * Regenerates the stored baseline datasets from the authentic Quran corpora
 * using the SAME statistical standard that the runtime engine applies:
 * BASELINE_STANDARD_PROFILE (preset_baseline_28).
 *
 * This unifies the *application* of the standard across Hafs (Kufi) and
 * Warsh (Madani) without removing or freezing the researcher's freedom to
 * reassign letters at runtime through custom profiles.
 *
 * Usage:
 *   npx tsx scripts/reconcile_baseline_datasets.ts --check kufi
 *   npx tsx scripts/reconcile_baseline_datasets.ts --write madani
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  tokenizeWordsWithStandard,
  getTerminalCategories
} from '../src/utils/statisticalStandardsEngine';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'src', 'data');

interface DatasetPaths {
  corpus: string;
  surahs: string;
  letterStats: string;
  macroStats: string;
  similarityMatrix: string;
}

const DATASETS: Record<string, DatasetPaths> = {
  kufi: {
    corpus: path.join(DATA, 'quranCorpus.json'),
    surahs: path.join(DATA, 'surahs_fatihah.json'),
    letterStats: path.join(DATA, 'letterStats.json'),
    macroStats: path.join(DATA, 'macroStats.json'),
    similarityMatrix: path.join(DATA, 'similarityMatrix.json')
  },
  madani: {
    corpus: path.join(DATA, 'madani', 'quranCorpus_madani.json'),
    surahs: path.join(DATA, 'madani', 'surahs_madani.json'),
    letterStats: path.join(DATA, 'madani', 'letterStats_madani.json'),
    macroStats: path.join(DATA, 'madani', 'macroStats_madani.json'),
    similarityMatrix: path.join(DATA, 'madani', 'similarityMatrix_madani.json')
  }
};

const profile = BASELINE_STANDARD_PROFILE;
const terminalCategories = getTerminalCategories(profile);
const symbols = terminalCategories.map(c => c.symbol);
const symbolToCategoryId: Record<string, string> = {};
terminalCategories.forEach(c => { symbolToCategoryId[c.symbol] = c.id; });

type Counts = Record<string, number>;

interface SurahReconciliation {
  counts: Counts;
  total: number;
  percentages: Counts;
  ayahUnits: number[];
  ayahWords: number[];
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}

function writeJson(file: string, value: unknown): void {
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function pct(count: number, total: number): number {
  return total > 0 ? Number(((count / total) * 100).toFixed(2)) : 0;
}

function reconcileCorpus(corpus: any[]): Map<number, SurahReconciliation> {
  const out = new Map<number, SurahReconciliation>();
  for (const surah of corpus) {
    const counts: Counts = {};
    symbols.forEach(s => { counts[s] = 0; });
    const ayahUnits: number[] = [];
    const ayahWords: number[] = [];
    let total = 0;

    for (const ayah of surah.ayahs || []) {
      const raw = ayah.textUthmani || ayah.textSimple || '';
      const analysis = analyzeTextWithStandard(raw, profile);
      ayahUnits.push(analysis.totalUnits);
      ayahWords.push(tokenizeWordsWithStandard(raw, profile).length);
      total += analysis.totalUnits;
      for (const unit of analysis.units) {
        const sym = symbols.find(s => symbolToCategoryId[s] === unit.categoryId);
        if (sym) counts[sym] = (counts[sym] || 0) + 1;
      }
    }

    const percentages: Counts = {};
    symbols.forEach(s => { percentages[s] = pct(counts[s] || 0, total); });
    out.set(surah.number, { counts, total, percentages, ayahUnits, ayahWords });
  }
  return out;
}

function updateSurahs(
  surahs: any[],
  reconciled: Map<number, SurahReconciliation>,
  corpus: any[]
): any[] {
  const corpusByNumber = new Map<number, any>();
  corpus.forEach(s => corpusByNumber.set(s.number, s));

  return surahs.map(surah => {
    const r = reconciled.get(surah.number);
    if (!r) return surah;

    if (typeof surah.totalChars === 'number' && surah.totalChars !== r.total) {
      throw new Error(
        `Surah ${surah.number}: stored totalChars ${surah.totalChars} != engine total ${r.total}. ` +
        'Text-level counting mismatch; refusing to write.'
      );
    }

    const absentLetters = symbols.filter(s => (r.counts[s] || 0) === 0);
    const updatedLetters = {
      ...surah.letters,
      plainCounts: { ...r.counts },
      plainPercentages: { ...r.percentages },
      vocalizedCounts: { ...r.counts },
      vocalizedPercentages: { ...r.percentages },
      absentLetters,
      absentCount: absentLetters.length,
      totalLettersPlain: r.total,
      totalLettersVocalized: r.total
    };

    let shortest = surah.ayahs?.shortestAyah;
    let longest = surah.ayahs?.longestAyah;
    if (surah.ayahs && r.ayahUnits.length > 0) {
      let minIdx = 0;
      let maxIdx = 0;
      for (let i = 1; i < r.ayahUnits.length; i++) {
        if (r.ayahUnits[i] < r.ayahUnits[minIdx]) minIdx = i;
        if (r.ayahUnits[i] > r.ayahUnits[maxIdx]) maxIdx = i;
      }
      const corpusAyahs = corpusByNumber.get(surah.number)?.ayahs || [];
      const corpusAyahMin = corpusAyahs[minIdx];
      const corpusAyahMax = corpusAyahs[maxIdx];
      shortest = {
        ...(shortest || {}),
        numberInSurah: minIdx + 1,
        charCount: r.ayahUnits[minIdx],
        wordCount: r.ayahWords[minIdx],
        ...(corpusAyahMin ? { textUthmani: corpusAyahMin.textUthmani, textPlain: corpusAyahMin.textSimple } : {})
      };
      longest = {
        ...(longest || {}),
        numberInSurah: maxIdx + 1,
        charCount: r.ayahUnits[maxIdx],
        wordCount: r.ayahWords[maxIdx],
        ...(corpusAyahMax ? { textUthmani: corpusAyahMax.textUthmani, textPlain: corpusAyahMax.textSimple } : {})
      };
    }

    return {
      ...surah,
      totalChars: r.total,
      avgAyahLengthChars: surah.totalAyahs > 0 ? Number((r.total / surah.totalAyahs).toFixed(2)) : surah.avgAyahLengthChars,
      avgWordLength: surah.totalWords > 0 ? Number((r.total / surah.totalWords).toFixed(2)) : surah.avgWordLength,
      letters: updatedLetters,
      ayahs: surah.ayahs ? { ...surah.ayahs, shortestAyah: shortest, longestAyah: longest } : surah.ayahs
    };
  });
}

function buildLetterStats(surahs: any[], previous: any): any {
  const globalStats: Record<string, any> = {};
  let grandTotal = 0;
  for (const s of surahs) grandTotal += s.letters?.totalLettersPlain || 0;

  for (const sym of symbols) {
    let totalOccurrences = 0;
    let maxSurah = { number: 1, name: '', percentage: -1, count: 0 };
    let minSurah = { number: 1, name: '', percentage: Number.POSITIVE_INFINITY, count: 0 };
    const surahsWithZero: Array<{ number: number; name: string }> = [];

    for (const s of surahs) {
      const count = s.letters?.plainCounts?.[sym] || 0;
      const percentage = s.letters?.plainPercentages?.[sym] || 0;
      totalOccurrences += count;
      if (count === 0) surahsWithZero.push({ number: s.number, name: s.name });
      if (percentage > maxSurah.percentage) {
        maxSurah = { number: s.number, name: s.name, percentage, count };
      }
      if (percentage < minSurah.percentage) {
        minSurah = { number: s.number, name: s.name, percentage, count };
      }
    }

    globalStats[sym] = {
      letter: sym,
      name: previous?.globalStats?.[sym]?.name || previous?.letterNames?.[sym] || sym,
      maxSurah: maxSurah.percentage === -1 ? { number: 1, name: '', percentage: 0, count: 0 } : maxSurah,
      minSurah: minSurah.percentage === Number.POSITIVE_INFINITY
        ? { number: 1, name: '', percentage: 0, count: 0 }
        : minSurah,
      totalOccurrences,
      surahsWithZero,
      surahsWithZeroCount: surahsWithZero.length
    };
  }

  const letterNames: Record<string, string> = {};
  symbols.forEach((sym, i) => { letterNames[sym] = terminalCategories[i].label; });

  return {
    letters: [...symbols],
    letterNames,
    globalStats
  };
}

function averageLetterPercentages(surahs: any[]): Record<string, number> {
  const out: Record<string, number> = {};
  const count = surahs.length || 1;
  for (const sym of symbols) {
    const sum = surahs.reduce((acc, s) => acc + (s.letters?.plainPercentages?.[sym] || 0), 0);
    out[sym] = Number((sum / count).toFixed(2));
  }
  return out;
}

function buildMacroStats(surahs: any[], previous: any): any {
  const meccan = surahs.filter(s => s.isMeccan);
  const medinan = surahs.filter(s => !s.isMeccan);

  return {
    ...previous,
    standardProfile: profile.id,
    normalizationVersion: '1.0.0-baseline-reconciled',
    totalSurahs: surahs.length,
    totalQuranVerses: surahs.reduce((sum, s) => sum + (s.totalAyahs || 0), 0),
    totalQuranWords: surahs.reduce((sum, s) => sum + (s.totalWords || 0), 0),
    totalQuranChars: surahs.reduce((sum, s) => sum + (s.totalChars || 0), 0),
    meccan: {
      ...(previous?.meccan || {}),
      surahsCount: meccan.length,
      totalVerses: meccan.reduce((sum, s) => sum + (s.totalAyahs || 0), 0),
      totalWords: meccan.reduce((sum, s) => sum + (s.totalWords || 0), 0),
      totalChars: meccan.reduce((sum, s) => sum + (s.totalChars || 0), 0),
      letterPercentages: averageLetterPercentages(meccan)
    },
    medinan: {
      ...(previous?.medinan || {}),
      surahsCount: medinan.length,
      totalVerses: medinan.reduce((sum, s) => sum + (s.totalAyahs || 0), 0),
      totalWords: medinan.reduce((sum, s) => sum + (s.totalWords || 0), 0),
      totalChars: medinan.reduce((sum, s) => sum + (s.totalChars || 0), 0),
      letterPercentages: averageLetterPercentages(medinan)
    }
  };
}

function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na > 0 && nb > 0 ? dot / Math.sqrt(na * nb) : 0;
}

function buildSimilarityMatrix(surahs: any[]): number[][] {
  const vectors = surahs.map(s => symbols.map(sym => s.letters?.plainPercentages?.[sym] || 0));
  const n = surahs.length;
  const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      const value = Number(cosine(vectors[i], vectors[j]).toFixed(4));
      matrix[i][j] = value;
      matrix[j][i] = value;
    }
  }
  return matrix;
}

function updateClosestSurahs(surahs: any[], matrix: number[][]): any[] {
  return surahs.map((surah, i) => {
    const ranked = surahs
      .map((other, j) => ({ other, j, raw: matrix[i][j] }))
      .filter(x => x.j !== i)
      .sort((a, b) => b.raw - a.raw)
      .slice(0, 5)
      .map(x => ({
        targetSurahNumber: x.other.number,
        targetSurahName: x.other.name,
        similarity: Number((x.raw * 100).toFixed(2)),
        similarityRaw: x.raw
      }));
    return { ...surah, closestSurahs: ranked };
  });
}

function maxMatrixDiff(a: number[][], b: number[][]): number {
  let max = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < a[i].length; j++) {
      max = Math.max(max, Math.abs((a[i]?.[j] || 0) - (b[i]?.[j] || 0)));
    }
  }
  return max;
}

function main(): void {
  const args = process.argv.slice(2);
  const checkIndex = args.indexOf('--check');
  const writeIndex = args.indexOf('--write');
  const target = checkIndex >= 0
    ? args[checkIndex + 1]
    : (writeIndex >= 0 ? args[writeIndex + 1] : undefined) || 'madani';
  const paths = DATASETS[target];
  if (!paths) throw new Error(`Unknown dataset: ${target}`);

  const corpus = readJson<any[]>(paths.corpus);
  const surahs = readJson<any[]>(paths.surahs);
  const letterStats = readJson<any>(paths.letterStats);
  const macroStats = readJson<any>(paths.macroStats);
  const similarityMatrix = readJson<number[][]>(paths.similarityMatrix);

  const reconciled = reconcileCorpus(corpus);
  const updatedSurahs = updateSurahs(surahs, reconciled, corpus);
  const rebuiltLetterStats = buildLetterStats(updatedSurahs, letterStats);
  const rebuiltMacroStats = buildMacroStats(updatedSurahs, macroStats);
  const rebuiltMatrix = buildSimilarityMatrix(updatedSurahs);
  const withClosest = updateClosestSurahs(updatedSurahs, rebuiltMatrix);

  const totalChars = withClosest.reduce((sum, s) => sum + (s.totalChars || 0), 0);
  console.log(`[${target}] totalChars = ${totalChars}`);
  console.log(`[${target}] alif = ${rebuiltLetterStats.globalStats['ا'].totalOccurrences}`);
  console.log(`[${target}] yaa  = ${rebuiltLetterStats.globalStats['ي'].totalOccurrences}`);
  console.log(`[${target}] waw  = ${rebuiltLetterStats.globalStats['و'].totalOccurrences}`);
  console.log(`[${target}] matrix max diff vs stored = ${maxMatrixDiff(rebuiltMatrix, similarityMatrix).toFixed(6)}`);

  if (checkIndex >= 0) {
    console.log('Check mode: no files written.');
    return;
  }

  writeJson(paths.surahs, withClosest);
  writeJson(paths.letterStats, rebuiltLetterStats);
  writeJson(paths.macroStats, rebuiltMacroStats);
  writeJson(paths.similarityMatrix, rebuiltMatrix);

  console.log(`[${target}] datasets reconciled and written.`);
}

main();
