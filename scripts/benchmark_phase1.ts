import fs from 'fs';
import crypto from 'crypto';
import { analyzeSurahDivergence } from '../src/utils/mushafVerseDiff';
import { QuranSurahCorpus } from '../src/types';

interface GlobalDiffItem {
  id: string;
  surahNumber: number;
  surahName: string;
  kufiAyahNumber: number;
  madaniAyahNumbers: number[];
  type: 'lexical' | 'reading' | 'shifted' | 'split' | 'merged';
  typeLabel: string;
  kufiSnippet: string;
  madaniSnippet: string;
  kufiFullText: string;
  madaniFullText: string;
  explanation: string;
}

function computeGlobalDiffs(actualKufiCorpus: QuranSurahCorpus[], actualMadaniCorpus: QuranSurahCorpus[]): GlobalDiffItem[] {
  const results: GlobalDiffItem[] = [];

  actualKufiCorpus.forEach(kSurah => {
    const mSurah = actualMadaniCorpus.find(s => s.number === kSurah.number);
    if (!mSurah) return;

    const analysis = analyzeSurahDivergence(kSurah.number, kSurah.ayahs, mSurah.ayahs);

    // 1. Process Ayah shift discrepancies (split, merged, shifted)
    analysis.kufiShiftMap.forEach((info, ayahNum) => {
      if (info.type === 'split') {
        const kAyah = kSurah.ayahs[ayahNum - 1];
        const mTexts = info.mappedNumbers.map(n => mSurah.ayahs[n - 1]?.textUthmani || '').join(' ۞ ');
        results.push({
          id: `split-${kSurah.number}-${ayahNum}`,
          surahNumber: kSurah.number,
          surahName: kSurah.name,
          kufiAyahNumber: ayahNum,
          madaniAyahNumbers: info.mappedNumbers,
          type: 'split',
          typeLabel: 'انقسام فاصلة (آية كوفية تقابل آيتين مدنيتين)',
          kufiSnippet: kAyah?.textUthmani || '',
          madaniSnippet: mTexts,
          kufiFullText: kAyah?.textUthmani || '',
          madaniFullText: mTexts,
          explanation: `الآية الكوفية رقم ${ayahNum} قُسمت في مصحف المدينة إلى الآيات (${info.mappedNumbers.join('، ')})`
        });
      } else if (info.type === 'merged') {
        const kAyah = kSurah.ayahs[ayahNum - 1];
        const mText = mSurah.ayahs[info.mappedNumbers[0] - 1]?.textUthmani || '';
        results.push({
          id: `merged-${kSurah.number}-${ayahNum}`,
          surahNumber: kSurah.number,
          surahName: kSurah.name,
          kufiAyahNumber: ayahNum,
          madaniAyahNumbers: info.mappedNumbers,
          type: 'merged',
          typeLabel: 'دمج فواصل (جمع آيات في آية مدنية واحدة)',
          kufiSnippet: kAyah?.textUthmani || '',
          madaniSnippet: mText,
          kufiFullText: kAyah?.textUthmani || '',
          madaniFullText: mText,
          explanation: `الآية الكوفية رقم ${ayahNum} مدمجة ضمن الآية المدنية رقم ${info.mappedNumbers.join('، ')}`
        });
      }
    });

    // 2. Process Word differences (lexical and reading differences)
    analysis.kufiWordDiffs.forEach((tokens, ayahNum) => {
      const diffTokens = tokens.filter(t => t.type !== 'identical');
      if (diffTokens.length > 0) {
        const kAyah = kSurah.ayahs[ayahNum - 1];
        const shift = analysis.kufiShiftMap.get(ayahNum);
        const mAyahNums = shift?.mappedNumbers || [ayahNum];
        const mTexts = mAyahNums.map(n => mSurah.ayahs[n - 1]?.textUthmani || '').join(' ');

        const hasLex = diffTokens.some(t => t.type === 'lexical_diff');
        const kSnippet = diffTokens.map(t => t.raw).join(' | ');
        const mSnippet = diffTokens.map(t => t.partner || '').filter(Boolean).join(' | ');

        results.push({
          id: `word-${kSurah.number}-${ayahNum}`,
          surahNumber: kSurah.number,
          surahName: kSurah.name,
          kufiAyahNumber: ayahNum,
          madaniAyahNumbers: mAyahNums,
          type: hasLex ? 'lexical' : 'reading',
          typeLabel: hasLex ? 'فروق رسم وكلمات (زيادة/نقصان حروف)' : 'فروق فرش وقراءات (حركات، ألفات خنجرية، همزات)',
          kufiSnippet: kSnippet,
          madaniSnippet: mSnippet || mTexts.slice(0, 80),
          kufiFullText: kAyah?.textUthmani || '',
          madaniFullText: mTexts,
          explanation: diffTokens.map(t => t.explanation).filter(Boolean).join(' ؛ ') || 'اختلاف في اللفظ والرسم القرآني'
        });
      }
    });
  });

  return results;
}

const kufi = JSON.parse(fs.readFileSync('src/data/quranCorpus.json', 'utf8'));
const madani = JSON.parse(fs.readFileSync('src/data/madani/quranCorpus_madani.json', 'utf8'));

console.log('Calculating original baseline...');
const items = computeGlobalDiffs(kufi, madani);
console.log('Total original global diff items:', items.length);

const breakdown = {
  split: items.filter(i => i.type === 'split').length,
  merged: items.filter(i => i.type === 'merged').length,
  lexical: items.filter(i => i.type === 'lexical').length,
  reading: items.filter(i => i.type === 'reading').length,
};
console.log('Breakdown by type:', breakdown);

// Calculate SHA-256 hash of items
const serialized = JSON.stringify(items);
const hash = crypto.createHash('sha256').update(serialized).digest('hex');
console.log('SHA-256 hash of baseline diff items:', hash);

fs.writeFileSync('scripts/baseline_global_diffs.json', JSON.stringify({
  totalItems: items.length,
  breakdown,
  hash,
  sampleFirst3: items.slice(0, 3),
  sampleLast3: items.slice(-3)
}, null, 2));

console.log('Saved baseline to scripts/baseline_global_diffs.json');
