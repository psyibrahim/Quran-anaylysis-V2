import fs from 'fs';
import path from 'path';

const corpus = JSON.parse(fs.readFileSync(path.resolve('src/data/quranCorpus.json'), 'utf8'));

// What if textSimple without removing zero-width characters \uFEFF or ayah numbers?
const s1 = new Set<string>();
for (const s of corpus) {
  for (const a of s.ayahs) {
    const raw = a.textSimple.replace(/[\u064B-\u065F\u0670]/g, '').split(' ');
    raw.forEach((w: string) => {
      const trimmed = w.trim();
      if (trimmed) s1.add(trimmed);
    });
  }
}
console.log('s1 (split space textSimple no tashkeel):', s1.size);

// What about textUthmani split by space without cleaning symbols?
const s2 = new Set<string>();
for (const s of corpus) {
  for (const a of s.ayahs) {
    const raw = a.textUthmani
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .split(/\s+/);
    raw.forEach((w: string) => {
      if (w.trim()) s2.add(w.trim());
    });
  }
}
console.log('s2 (textUthmani split space no tashkeel):', s2.size);

// What if we test regex: [^\u0600-\u06FF\s]
const s3 = new Set<string>();
for (const s of corpus) {
  for (const a of s.ayahs) {
    const raw = a.textSimple
      .replace(/[\u064B-\u0652]/g, '')
      .replace(/[0-9\u0660-\u0669]/g, '')
      .split(/\s+/)
      .filter(Boolean);
    raw.forEach((w: string) => s3.add(w));
  }
}
console.log('s3 (textSimple no numbers):', s3.size);

// What about basmalah inclusion:
// In corpus, 112 surahs have basmalah prepended to Ayah 1 in textSimple / textUthmani or not?
// Let's check Ayah 1 of Surah 2 (Al-Baqara):
console.log('Surah 2 Ayah 1:', corpus[1].ayahs[0].textUthmani);
// Ayah 1 is "الٓمٓ" without Basmalah.
// What about Surah 1 Ayah 1: "﻿بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"
