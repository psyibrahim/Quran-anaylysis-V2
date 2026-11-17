import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  EXPLICIT_WAQF_AND_STRUCTURAL_ALLOWLIST,
  isWawAlJamaahPosition,
  normalizeWordLayers,
  tokenizeAyahText,
} from '../src/utils/mushafDiff/normalization';
import { QuranSurahCorpus } from '../src/types';

describe('Batch 1: Allowlist Symbol Isolation, L0–L4 Normalization & Offset Integrity', () => {
  const rootDir = process.cwd();
  const kufi: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8')
  );
  const madani: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
  );

  test('1. Preserves all meaningful non-waqf Unicode characters without broad-range loss', () => {
    // Allowlist must NOT include U+06DF, U+06E0, U+06E2, U+06E3, U+06E5, U+06E6, U+06E7, U+06E8, U+06EA, U+06EB, U+06EC, U+06ED
    const forbiddenFromAllowlist = [
      '\u06DF', '\u06E0', '\u06E2', '\u06E3', '\u06E5', '\u06E6',
      '\u06E7', '\u06E8', '\u06EA', '\u06EB', '\u06EC', '\u06ED', '\u0670',
    ];
    for (const ch of forbiddenFromAllowlist) {
      assert.equal(
        EXPLICIT_WAQF_AND_STRUCTURAL_ALLOWLIST[ch],
        undefined,
        `Codepoint U+${ch.codePointAt(0)!.toString(16).toUpperCase()} must NEVER be in waqf allowlist`
      );
    }

    const cases = [
      { word: 'أُو۟لَٰٓئِكَ', mustKeep: '\u06DF' },
      { word: 'اُ۟عْبُدُواْ', mustKeep: '\u06DF' },
      { word: 'أَنَا۠', mustKeep: '\u06E0' },
      { word: 'ٱلْمُصَۣيْطِرُونَ', mustKeep: '\u06E3' },
      { word: 'عَلَيْهِمُۥٓ', mustKeep: '\u06E5' },
      { word: 'بِهِۦ', mustKeep: '\u06E6' },
      { word: 'اَ۬لنَّبِيٓـِٕۧنَ', mustKeep: '\u06E7' },
      { word: 'نُۨجِى', mustKeep: '\u06E8' },
      { word: 'مَجْر۪ىٰهَا', mustKeep: '\u06EA' },
      { word: 'تَأْمَ۫نَّا', mustKeep: '\u06EB' },
      { word: 'يُوَ۬اخِذُكُمُ', mustKeep: '\u06EC' },
    ];

    for (const c of cases) {
      const res = tokenizeAyahText(c.word, 1);
      assert.equal(res.words.length, 1);
      assert.ok(
        res.words[0].cleanQuranic.includes(c.mustKeep),
        `cleanQuranic must retain U+${c.mustKeep.codePointAt(0)!.toString(16).toUpperCase()} in ${c.word}`
      );
      assert.equal(res.words[0].attachedSymbols.length, 0);
    }
  });

  test('2. Handles U+06DC contextually: isolated standalone = sakt; intra-word = preserved', () => {
    // 18:1 has standalone ۜ
    const kahf1 = kufi[17].ayahs[0].textUthmani;
    const kahfTokens = tokenizeAyahText(kahf1, 1);
    assert.ok(
      kahfTokens.standaloneSymbols.some(s => s.raw === '\u06DC' && s.symbolKind === 'sakt_standalone'),
      'Standalone U+06DC in 18:1 must be isolated as sakt_standalone'
    );
    assert.ok(
      kahfTokens.words.every(w => !w.cleanQuranic.includes('\u06DC')),
      'Word tokens in 18:1 must not absorb standalone sakt mark'
    );

    // 2:245 وَيَبْصُۜطُ and 7:69 بَصْۜطَةًۭ have intra-word U+06DC
    const baqarah245 = kufi[1].ayahs[244].textUthmani;
    const b245Tokens = tokenizeAyahText(baqarah245, 245);
    const yabsut = b245Tokens.words.find(w => w.rawToken.includes('وَيَبْص'));
    assert.ok(yabsut, 'Expected وَيَبْصُۜطُ in 2:245');
    assert.ok(yabsut.cleanQuranic.includes('\u06DC'), 'Intra-word U+06DC must be preserved in L1');
    assert.ok(yabsut.normalized.l2.includes('\u06DC'), 'Intra-word U+06DC must be preserved in L2');
    assert.ok(yabsut.normalized.l3.includes('\u06DC'), 'Intra-word U+06DC must be preserved in L3');
    assert.equal(yabsut.features.hasIntraWord06DC, true);
  });

  test('3. U+06DF (۟) equivalence is strictly restricted to alif al-jamaah positions', () => {
    assert.equal(isWawAlJamaahPosition('ءَامِنُوا۟'), true);
    assert.equal(isWawAlJamaahPosition('قَالُوٓا۟'), true);
    assert.equal(isWawAlJamaahPosition('خَلَوْا۟'), true);
    assert.equal(isWawAlJamaahPosition('أُو۟لَٰٓئِكَ'), false);
    assert.equal(isWawAlJamaahPosition('اُ۟عْبُدُواْ'), false);
    assert.equal(isWawAlJamaahPosition('ا۟خَرَ'), false);

    const kAaminu = normalizeWordLayers('ءَامِنُوا۟');
    const mAaminu = normalizeWordLayers('ءَامِنُواْ');
    assert.equal(kAaminu.normalized.l2, mAaminu.normalized.l2, 'وا۟ and واْ must unify in L2');

    const kUlaika = normalizeWordLayers('أُو۟لَٰٓئِكَ');
    const mUlaika = normalizeWordLayers('ا۟وْلَٰٓئِكَ');
    assert.notEqual(
      kUlaika.normalized.l2,
      mUlaika.normalized.l2,
      'Non-jamaah U+06DF must NOT blindly unify across word positions in L2'
    );
  });

  test('4. Contextual distinction of U+06EA & U+06EC and preservation of L1/L2 vs L4 isolation', () => {
    // 1:1 Madani اِ۬لْحَمْدُ (initial U+06EC = wasla) vs 2:13 Madani اَ۬لَآ (۬ before vowel) vs 2:223 يُوَ۬اخِذُكُمُ (medial U+06EC)
    const hamdM = tokenizeAyahText('اِ۬لْحَمْدُ', 1).words[0];
    assert.equal(hamdM.features.hasInitial06EC, true);
    assert.equal(hamdM.features.hasNonInitial06EC, false);
    assert.equal(hamdM.normalized.l2, 'ٱلْحَمْدُ');

    const alaM = tokenizeAyahText('اَ۬لَآ', 12).words[0];
    assert.equal(alaM.features.has06ECBeforeVowelAtStart, true);
    assert.ok(alaM.normalized.l2.includes('\u06EC'), 'اَ۬لَآ must NOT be collapsed into ٱ in L2');

    const yuakhidhM = tokenizeAyahText('يُوَ۬اخِذُكُمُ', 223).words[0];
    assert.equal(yuakhidhM.features.hasNonInitial06EC, true);
    assert.ok(yuakhidhM.normalized.l2.includes('\u06EC'), 'Medial U+06EC must stay intact in L2');

    // Initial U+06EA vs medial U+06EA (taqlil)
    const ihdinaM = tokenizeAyahText('اُ۪هْدِنَا', 5).words[0];
    assert.equal(ihdinaM.features.hasInitial06EA, true);
    assert.equal(ihdinaM.features.hasNonInitial06EA, false);

    const diyarM = tokenizeAyahText('دِيٰ۪رِهِمْ', 84).words[0];
    assert.equal(diyarM.features.hasNonInitial06EA, true);
    assert.ok(diyarM.normalized.l2.includes('\u06EA'), 'Taqlil U+06EA must remain in L2');
  });

  test('5. Raw UTF-16 offset integrity and performance signal separation', () => {
    const baqarah5M = madani[1].ayahs[4].textUthmani; // contains عَلَيْهِمُۥٓ and ۖ
    const parsed = tokenizeAyahText(baqarah5M, 5);

    for (const w of parsed.words) {
      assert.equal(
        baqarah5M.slice(w.rawStartOffset, w.rawEndOffset),
        w.rawToken,
        `Exact raw offset slice mismatch for ${w.rawToken}`
      );
      for (const sym of w.attachedSymbols) {
        assert.equal(
          baqarah5M.slice(sym.rawStartOffset, sym.rawEndOffset),
          sym.raw,
          `Exact attached symbol slice mismatch for ${sym.raw}`
        );
      }
    }
    for (const sym of parsed.standaloneSymbols) {
      assert.equal(baqarah5M.slice(sym.rawStartOffset, sym.rawEndOffset), sym.raw);
    }

    const alayhimM = parsed.words.find(w => w.cleanQuranic.includes('عَلَيْهِمُ'));
    assert.ok(alayhimM);
    assert.equal(alayhimM.performanceSignals.hasSilatMeemJam, true);
  });

  test('6. Full-corpus tokenization isolates allowlisted stops and preserves canonical word counts', () => {
    let kWords = 0;
    let mWords = 0;
    let kWaqfIsolated = 0;
    let mWaqfIsolated = 0;

    for (const s of kufi) {
      for (const a of s.ayahs) {
        const res = tokenizeAyahText(a.textUthmani, a.numberInSurah);
        kWords += res.words.length;
        kWaqfIsolated += res.standaloneSymbols.length + res.words.reduce((n, w) => n + w.attachedSymbols.length, 0);
      }
    }
    for (const s of madani) {
      for (const a of s.ayahs) {
        const res = tokenizeAyahText(a.textUthmani, a.numberInSurah);
        mWords += res.words.length;
        mWaqfIsolated += res.standaloneSymbols.length + res.words.reduce((n, w) => n + w.attachedSymbols.length, 0);
      }
    }

    assert.equal(kWords, 77430, `Kufi pure Quranic words must match 77,430 (got ${kWords})`);
    assert.equal(mWords, 77425, `Madani pure Quranic words must match 77,425 (got ${mWords})`);
    assert.ok(kWaqfIsolated > 4000, 'Expected >4,000 isolated allowlisted symbols in Kufi');
    assert.ok(mWaqfIsolated > 10000, 'Expected >10,000 isolated allowlisted symbols in Madani');
  });
});
