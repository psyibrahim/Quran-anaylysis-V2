import fs from 'fs';
import path from 'path';

const corpus = JSON.parse(fs.readFileSync(path.resolve('src/data/quranCorpus.json'), 'utf8'));

// Test variations:
// V1: what if Alif Wasla (\u0671) is stripped (deleted) instead of mapped to Alif?
const setV1 = new Set<string>();
// V2: what if basmalahs are treated differently?
const setV2 = new Set<string>();
// V3: what if split on \s without regex?
const setV3 = new Set<string>();
// V4: what if we use textSimple with /[\u064B-\u0652]/
const setV4 = new Set<string>();
// V5: what if Hamza forms are normalized vs not?
// V6: what if Alif Maqsura is normalized to Yaa or not?
const setV6 = new Set<string>();

for (const s of corpus) {
  for (const a of s.ayahs) {
    // V1: delete wasla
    const v1 = a.textUthmani
      .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
      .replace(/\u0671/g, '') // DELETED instead of replaced with Alif
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
      .replace(/[^\u0621-\u064A\s]/g, '')
      .trim().split(/\s+/).filter(Boolean);
    v1.forEach((w: string) => setV1.add(w));

    // V4: textSimple stripping diacritics
    const v4 = a.textSimple
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[^\u0621-\u064A\s]/g, '')
      .trim().split(/\s+/).filter(Boolean);
    v4.forEach((w: string) => setV4.add(w));

    // V6: normalize alif maqsura to yaa
    const v6 = a.textUthmani
      .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
      .replace(/\u0671/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
      .replace(/[^\u0621-\u064A\s]/g, '')
      .trim().split(/\s+/).filter(Boolean);
    v6.forEach((w: string) => setV6.add(w));
  }
}

console.log('V1 (delete wasla):', setV1.size);
console.log('V4 (textSimple clean):', setV4.size);
console.log('V6 (alif maqsura->yaa):', setV6.size);

// What about textSimple raw split without removing punctuation?
const setSimpleRaw = new Set<string>();
for (const s of corpus) {
  for (const a of s.ayahs) {
    const rawTokens = a.textSimple.split(/\s+/).filter(Boolean);
    rawTokens.forEach((t: string) => setSimpleRaw.add(t));
  }
}
console.log('textSimple raw tokens (with harakat):', setSimpleRaw.size);

// What about textSimple strip diacritics but NOT strip punctuation/signs?
const setSimpleNoDiacritics = new Set<string>();
for (const s of corpus) {
  for (const a of s.ayahs) {
    const tokens = a.textSimple.replace(/[\u064B-\u0652\u0670]/g, '').split(/\s+/).filter(Boolean);
    tokens.forEach((t: string) => setSimpleNoDiacritics.add(t));
  }
}
console.log('textSimple no diacritics (with quranic signs like ۖ ۗ ۘ ۛ):', setSimpleNoDiacritics.size);
