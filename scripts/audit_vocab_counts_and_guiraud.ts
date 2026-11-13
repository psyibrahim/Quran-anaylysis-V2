import fs from 'fs';
import path from 'path';

const corpusPath = path.resolve('src/data/quranCorpus.json');
const surahsPath = path.resolve('src/data/surahs.json');

const corpus = JSON.parse(fs.readFileSync(corpusPath, 'utf8'));
const surahs = JSON.parse(fs.readFileSync(surahsPath, 'utf8'));

// 1. INVESTIGATE 14,891 vs 14,811
// Let's test different normalizations on textUthmani and textSimple

// Normalization 1: standard cleanPlainArabic with Hamzat Wasl -> Alif, stripped dagger alif, etc.
function norm1(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
    .replace(/ے/g, 'ي')
    .replace(/ۥ/g, '')
    .replace(/ۦ/g, '')
    .replace(/\u0640/g, '')
    .replace(/[^\u0621-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Normalization 2: What if we don't normalize Hamzat Wasl (\u0671) to Alif, or keep different chars?
function normNoWasl(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    // NOT replacing \u0671
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
    .replace(/ے/g, 'ي')
    .replace(/ۥ/g, '')
    .replace(/ۦ/g, '')
    .replace(/\u0640/g, '')
    .replace(/[^\u0621-\u064A\u0671\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Normalization 3: textSimple
function normSimple(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[^\u0621-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Normalization 4: splitting on whitespace directly on textSimple without regex stripping
function splitSimpleRaw(text: string): string[] {
  if (!text) return [];
  return text.replace(/[\u064B-\u065F\u0670]/g, '').trim().split(/\s+/).filter(Boolean);
}

// Let's test on textUthmani and textSimple
const setNorm1 = new Set<string>();
const setNormNoWasl = new Set<string>();
const setNormSimple = new Set<string>();
const setSplitSimple = new Set<string>();

// Also check ayah words extraction
let totalTokens1 = 0;
for (const s of corpus) {
  for (const a of s.ayahs) {
    const t1 = norm1(a.textUthmani).split(/\s+/).filter(w => w.length > 0 && /[\u0621-\u064A]/.test(w));
    t1.forEach(w => setNorm1.add(w));
    totalTokens1 += t1.length;

    const t2 = normNoWasl(a.textUthmani).split(/\s+/).filter(Boolean);
    t2.forEach(w => setNormNoWasl.add(w));

    const t3 = normSimple(a.textSimple).split(/\s+/).filter(Boolean);
    t3.forEach(w => setNormSimple.add(w));

    const t4 = splitSimpleRaw(a.textSimple);
    t4.forEach(w => setSplitSimple.add(w));
  }
}

console.log('--- VOCAB COUNTS ---');
console.log('Norm 1 (cleanPlainArabic with Wasl->Alif):', setNorm1.size, 'Total tokens:', totalTokens1);
console.log('Norm No Wasl:', setNormNoWasl.size);
console.log('Norm Simple:', setNormSimple.size);
console.log('Split Simple Raw:', setSplitSimple.size);

// What about textUthmani without removing ۥ and ۦ or dagger alif?
const setWithoutSmallMarks = new Set<string>();
for (const s of corpus) {
  for (const a of s.ayahs) {
    // without stripping small waw / ya
    const clean = a.textUthmani
      .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
      .replace(/\u0671/g, 'ا')
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/\u0640/g, '')
      .replace(/[^\u0621-\u064A\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    clean.split(/\s+/).filter(Boolean).forEach((w: string) => setWithoutSmallMarks.add(w));
  }
}
console.log('Without small marks stripping:', setWithoutSmallMarks.size);

// Let's check textSimple with simple clean:
const setSimpleCleanBasic = new Set<string>();
for (const s of corpus) {
  for (const a of s.ayahs) {
    const wds = a.textSimple
      .replace(/[\u064B-\u0652]/g, '') // only basic tashkeel (no dagger alif \u0670)
      .replace(/[^\u0621-\u064A\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    wds.forEach((w: string) => setSimpleCleanBasic.add(w));
  }
}
console.log('Simple clean basic:', setSimpleCleanBasic.size);

// What about per-surah sum of uniqueWordsCount vs union across Quran?
let sumUniqueWordsCount = 0;
let sumCorpusSurahUniques = 0;
for (let i = 0; i < 114; i++) {
  sumUniqueWordsCount += surahs[i].uniqueWordsCount;
  const sTokens = new Set<string>();
  corpus[i].ayahs.forEach((a: any) => {
    norm1(a.textUthmani).split(/\s+/).filter(Boolean).forEach(w => sTokens.add(w));
  });
  sumCorpusSurahUniques += sTokens.size;
}
console.log('Sum of s.uniqueWordsCount in surahs.json:', sumUniqueWordsCount);
console.log('Sum of per-surah uniques in corpus:', sumCorpusSurahUniques);

// Let's check where 14,891 appears across the codebase:
// Let's search files in the repo for 14891 or 14811
