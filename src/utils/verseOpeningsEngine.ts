/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Verse Openings Fingerprint Engine (بصمة مطالع الآيات)
 * 
 * Implements the verified M3 Gated Hybrid Model and Policy B for comparing
 * the 114 Surahs of the Holy Quran based on verse-opening unigrams and bigrams.
 */

import { SurahData } from '../types';
import quranCorpusRaw from '../data/quranCorpus.json';

export interface SurahOpeningsData {
  surahNumber: number;
  surahName: string;
  verseCount: number;
  unigrams: string[];
  bigrams: string[];
}

export interface VerseOpeningsSimilarityResult {
  similarity: number;          // Final M3 percentage [0.0, 100.0]
  rawScore: number;            // [0.0, 1.0]
  unigramSim: number;          // S_u in % [0.0, 100.0]
  bigramSim: number;           // S_b in % [0.0, 100.0]
  gatedUnigramSim: number;     // S_u* in % [0.0, 100.0]
  bigramBonus: number;         // Delta_b in % [0.0, 100.0]
  evidenceCount: number;       // E = k_u + 2 * k_b
  evidenceGate: number;        // omega(E) in [0.0, 1.0]
  sharedUnigramsCount: number; // k_u
  sharedBigramsCount: number;  // k_b
  sharedUnigrams: string[];
  sharedBigrams: string[];
  harmonicMean: number;        // H(L1, L2)
  sampleAdequacy: number;      // Policy B Adequacy Index [0, 100]%
  adequacyLabel: string;       // Descriptive academic label
  isValid: boolean;
}

export interface PrecomputedOpeningsVectors {
  count: number;
  uVecs: Float64Array[];
  uNorms: Float64Array;
  bVecs: Float64Array[];
  bNorms: Float64Array;
  verseCounts: Int32Array;
  uMapList: Map<string, number>[];
  bMapList: Map<string, number>[];
  uWordMap: Map<string, number>;
  bWordMap: Map<string, number>;
  uIDF: Float64Array;
  bIDF: Float64Array;
}

/**
 * Normalizes an individual Arabic word for opening comparison:
 * 1. Strips all diacritics / harakat
 * 2. Unifies hamzas and alefs (إ, أ, آ, ٱ -> ا)
 * 3. Normalizes ta marbuta (ة -> ه) and alif maqsura (ى -> ي)
 * 4. Strips non-Arabic letters (including editorial hizb mark ۞, punctuation, digits)
 */
export function normalizeOpeningWord(w: string): string {
  if (!w) return '';
  return w
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^ء-ي]/g, '')
    .trim();
}

/**
 * Tokenizes a single verse into comparison units preserving word boundaries:
 * Decomposes standardized vocative compound prefixes (ياأيها -> يا أيها)
 * splits strictly by whitespace, then cleans each word independently.
 */
export function tokenizeVerseOpenings(verseText: string): string[] {
  if (!verseText) return [];

  // Scoped linguistic vocative clitic decomposition
  const normalizedText = verseText
    .replace(/يَٰٓأَيُّهَا|ياأيها/g, 'يا أيها')
    .replace(/يَٰبَنِىٓ|يابني/g, 'يا بني')
    .replace(/يَٰٓأَيُّتُهَا|ياأيتها/g, 'يا أيتها');

  const rawWords = normalizedText.split(/\s+/);
  const words: string[] = [];

  for (let i = 0; i < rawWords.length; i++) {
    const nw = normalizeOpeningWord(rawWords[i]);
    if (nw.length > 0) {
      words.push(nw);
    }
  }

  return words;
}

// Corpus-level cache of extracted openings
let cachedOpeningsCorpus: SurahOpeningsData[] | null = null;
let cachedPrecomputedVectors: PrecomputedOpeningsVectors | null = null;

/**
 * Extracts unigrams and bigrams for all 114 Surahs from the active Quran corpus.
 */
export function extractAllSurahsOpenings(corpusList?: any[]): SurahOpeningsData[] {
  if (!corpusList && cachedOpeningsCorpus) {
    return cachedOpeningsCorpus;
  }

  const raw = corpusList || (quranCorpusRaw as any[]);
  const surahsData: SurahOpeningsData[] = [];

  for (let i = 0; i < raw.length; i++) {
    const s = raw[i];
    const uList: string[] = [];
    const bList: string[] = [];

    if (s && Array.isArray(s.ayahs)) {
      for (let j = 0; j < s.ayahs.length; j++) {
        const a = s.ayahs[j];
        const text = a.textSimple || a.textUthmani || '';
        const words = tokenizeVerseOpenings(text);

        if (words.length >= 1) {
          uList.push(words[0]);
        }
        if (words.length >= 2) {
          bList.push(`${words[0]} ${words[1]}`);
        }
      }
    }

    surahsData.push({
      surahNumber: s.number ?? (i + 1),
      surahName: s.name ?? `سورة ${i + 1}`,
      verseCount: s.ayahs ? s.ayahs.length : 0,
      unigrams: uList,
      bigrams: bList
    });
  }

  if (!corpusList) {
    cachedOpeningsCorpus = surahsData;
  }

  return surahsData;
}

/**
 * Precomputes TF-IDF vector representations and fast sparse maps for all 114 Surahs.
 */
export function getPrecomputedOpeningsVectors(corpusList?: any[]): PrecomputedOpeningsVectors {
  if (!corpusList && cachedPrecomputedVectors) {
    return cachedPrecomputedVectors;
  }

  const surahs = extractAllSurahsOpenings(corpusList);
  const N = surahs.length;

  // 1. Calculate Document Frequencies (DF) across the Quran
  const uDF = new Map<string, number>();
  const bDF = new Map<string, number>();

  for (let i = 0; i < N; i++) {
    const s = surahs[i];
    const seenU = new Set(s.unigrams);
    const seenB = new Set(s.bigrams);

    for (const u of seenU) uDF.set(u, (uDF.get(u) || 0) + 1);
    for (const b of seenB) bDF.set(b, (bDF.get(b) || 0) + 1);
  }

  // 2. Assign unique feature indices and compute smoothed IDFs
  const uWordMap = new Map<string, number>();
  const uIDF = new Float64Array(uDF.size);
  let uIdx = 0;
  for (const [w, df] of uDF.entries()) {
    uWordMap.set(w, uIdx);
    uIDF[uIdx] = Math.log(1 + N / df);
    uIdx++;
  }

  const bWordMap = new Map<string, number>();
  const bIDF = new Float64Array(bDF.size);
  let bIdx = 0;
  for (const [w, df] of bDF.entries()) {
    bWordMap.set(w, bIdx);
    bIDF[bIdx] = Math.log(1 + N / df);
    bIdx++;
  }

  // 3. Compute per-surah sublinear TF-IDF vectors and norms
  const uVecs: Float64Array[] = new Array(N);
  const uNorms: Float64Array = new Float64Array(N);
  const bVecs: Float64Array[] = new Array(N);
  const bNorms: Float64Array = new Float64Array(N);
  const verseCounts = new Int32Array(N);
  const uMapList: Map<string, number>[] = new Array(N);
  const bMapList: Map<string, number>[] = new Array(N);

  for (let i = 0; i < N; i++) {
    const s = surahs[i];
    verseCounts[i] = s.verseCount;

    // Unigrams TF
    const uCounts = new Map<string, number>();
    for (let k = 0; k < s.unigrams.length; k++) {
      const u = s.unigrams[k];
      uCounts.set(u, (uCounts.get(u) || 0) + 1);
    }
    uMapList[i] = uCounts;

    const uVec = new Float64Array(uWordMap.size);
    let uSumSq = 0;
    for (const [w, count] of uCounts.entries()) {
      const idx = uWordMap.get(w)!;
      const tf = 1 + Math.log(count);
      const val = tf * uIDF[idx];
      uVec[idx] = val;
      uSumSq += val * val;
    }
    uVecs[i] = uVec;
    uNorms[i] = Math.sqrt(uSumSq);

    // Bigrams TF
    const bCounts = new Map<string, number>();
    for (let k = 0; k < s.bigrams.length; k++) {
      const b = s.bigrams[k];
      bCounts.set(b, (bCounts.get(b) || 0) + 1);
    }
    bMapList[i] = bCounts;

    const bVec = new Float64Array(bWordMap.size);
    let bSumSq = 0;
    for (const [w, count] of bCounts.entries()) {
      const idx = bWordMap.get(w)!;
      const tf = 1 + Math.log(count);
      const val = tf * bIDF[idx];
      bVec[idx] = val;
      bSumSq += val * val;
    }
    bVecs[i] = bVec;
    bNorms[i] = Math.sqrt(bSumSq);
  }

  const precomputed: PrecomputedOpeningsVectors = {
    count: N,
    uVecs,
    uNorms,
    bVecs,
    bNorms,
    verseCounts,
    uMapList,
    bMapList,
    uWordMap,
    bWordMap,
    uIDF,
    bIDF
  };

  if (!corpusList) {
    cachedPrecomputedVectors = precomputed;
  }

  return precomputed;
}

/**
 * Computes descriptive academic label for Policy B Sample Adequacy.
 */
export function getAdequacyLabel(adequacyPct: number): string {
  if (adequacyPct >= 85) return 'عينة تامة (موثوقية قصوى)';
  if (adequacyPct >= 65) return 'عينة جيدة (بنية متوازنة)';
  if (adequacyPct >= 40) return 'عينة محدودة (سورة متوسطة/قصيرة)';
  return 'عينة موجزة (سورة قصيرة جداً)';
}

/**
 * Calculates complete M3 Verse Openings Similarity between two Surahs
 * according to the canonical verified formula:
 * 
 * S_u = Cosine(uVec1, uVec2)
 * S_b = Cosine(bVec1, bVec2)
 * E = k_u + 2 * k_b
 * omega = E / (E + 1.2)
 * S_u* = S_u * omega
 * Sim_M3 = S_u* + 0.40 * S_b * (1 - S_u*)
 * H = (2 * L1 * L2) / (L1 + L2)
 * Adequacy = round(H / (H + 10) * 100)
 */
export function calculateVerseOpeningsSimilarity(
  s1: SurahData,
  s2: SurahData,
  corpusList?: any[]
): VerseOpeningsSimilarityResult {
  const p = getPrecomputedOpeningsVectors(corpusList);
  const idx1 = ((s1.number ?? (s1 as any).id ?? 1) as number) - 1;
  const idx2 = ((s2.number ?? (s2 as any).id ?? 1) as number) - 1;

  if (idx1 < 0 || idx1 >= p.count || idx2 < 0 || idx2 >= p.count) {
    return {
      similarity: 0,
      rawScore: 0,
      unigramSim: 0,
      bigramSim: 0,
      gatedUnigramSim: 0,
      bigramBonus: 0,
      evidenceCount: 0,
      evidenceGate: 0,
      sharedUnigramsCount: 0,
      sharedBigramsCount: 0,
      sharedUnigrams: [],
      sharedBigrams: [],
      harmonicMean: 0,
      sampleAdequacy: 0,
      adequacyLabel: 'غير متاح',
      isValid: false
    };
  }

  const L1 = p.verseCounts[idx1];
  const L2 = p.verseCounts[idx2];
  const H = (L1 + L2) > 0 ? (2 * L1 * L2) / (L1 + L2) : 0;
  const sampleAdequacy = Math.min(100, Math.round((H / (H + 10)) * 100));
  const adequacyLabel = getAdequacyLabel(sampleAdequacy);

  // Self comparison diagonal identity
  if (idx1 === idx2) {
    const allU = Array.from(p.uMapList[idx1].keys());
    const allB = Array.from(p.bMapList[idx1].keys());
    return {
      similarity: 100.0,
      rawScore: 1.0,
      unigramSim: 100.0,
      bigramSim: allB.length > 0 ? 100.0 : 0.0,
      gatedUnigramSim: 100.0,
      bigramBonus: 0.0,
      evidenceCount: allU.length + 2 * allB.length,
      evidenceGate: 1.0,
      sharedUnigramsCount: allU.length,
      sharedBigramsCount: allB.length,
      sharedUnigrams: allU,
      sharedBigrams: allB,
      harmonicMean: H,
      sampleAdequacy,
      adequacyLabel,
      isValid: true
    };
  }

  // 1. Unigrams Cosine & Intersection
  const mapU1 = p.uMapList[idx1];
  const mapU2 = p.uMapList[idx2];
  const sharedUnigrams: string[] = [];
  let uDot = 0;

  for (const [w] of mapU1.entries()) {
    if (mapU2.has(w)) {
      sharedUnigrams.push(w);
      const wIdx = p.uWordMap.get(w)!;
      uDot += p.uVecs[idx1][wIdx] * p.uVecs[idx2][wIdx];
    }
  }

  const uNorm1 = p.uNorms[idx1];
  const uNorm2 = p.uNorms[idx2];
  const Su = (uNorm1 > 0 && uNorm2 > 0) ? uDot / (uNorm1 * uNorm2) : 0;

  // 2. Bigrams Cosine & Intersection
  const mapB1 = p.bMapList[idx1];
  const mapB2 = p.bMapList[idx2];
  const sharedBigrams: string[] = [];
  let bDot = 0;

  for (const [w] of mapB1.entries()) {
    if (mapB2.has(w)) {
      sharedBigrams.push(w);
      const wIdx = p.bWordMap.get(w)!;
      bDot += p.bVecs[idx1][wIdx] * p.bVecs[idx2][wIdx];
    }
  }

  const bNorm1 = p.bNorms[idx1];
  const bNorm2 = p.bNorms[idx2];
  const Sb = (bNorm1 > 0 && bNorm2 > 0) ? bDot / (bNorm1 * bNorm2) : 0;

  // 3. Evidence Gate & M3 Formulation
  const ku = sharedUnigrams.length;
  const kb = sharedBigrams.length;
  const E = ku + 2 * kb;
  const kappa = 1.2;
  const omega = E > 0 ? (E / (E + kappa)) : 0;
  const suGated = Su * omega;

  const beta = 0.40;
  const bonus = beta * Sb * (1 - suGated);
  const rawScore = suGated + bonus;
  const similarity = Number((rawScore * 100).toFixed(1));

  return {
    similarity: Math.min(100.0, Math.max(0.0, similarity)),
    rawScore: Math.min(1.0, Math.max(0.0, rawScore)),
    unigramSim: Number((Su * 100).toFixed(2)),
    bigramSim: Number((Sb * 100).toFixed(2)),
    gatedUnigramSim: Number((suGated * 100).toFixed(2)),
    bigramBonus: Number((bonus * 100).toFixed(2)),
    evidenceCount: E,
    evidenceGate: Number(omega.toFixed(4)),
    sharedUnigramsCount: ku,
    sharedBigramsCount: kb,
    sharedUnigrams,
    sharedBigrams,
    harmonicMean: Number(H.toFixed(2)),
    sampleAdequacy,
    adequacyLabel,
    isValid: true
  };
}
