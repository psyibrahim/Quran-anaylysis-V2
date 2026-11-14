import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { QuranSurahCorpus } from '../src/types';
import { BUILT_IN_LEVEL1_PRESETS } from '../src/types/verseEndingsStandards';
import {
  analyzeCorpusLevel1WithConfig,
  analyzeSurahLevel1WithConfig,
  classifyLevel1VerseEnding,
  cloneLevel1Config,
  extractVerseEndingFeatures,
  filterAyahsByLevel1Category
} from '../src/utils/verseEndingsLevel1Engine';
import { analyzeCorpusVerseEndings, classifyVerseEnding } from '../src/utils/verseEndings';

const ROOT = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const madaniCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];

const P1 = BUILT_IN_LEVEL1_PRESETS.find(p => p.id === 'preset_classic_rawiy')!.config;
const P2 = BUILT_IN_LEVEL1_PRESETS.find(p => p.id === 'preset_rawiy_prev_segment')!.config;
const P3 = BUILT_IN_LEVEL1_PRESETS.find(p => p.id === 'preset_phonetic_detailed')!.config;

function getAyahText(corpus: QuranSurahCorpus[], surahNum: number, ayahNum: number): string {
  const s = corpus.find(x => x.number === surahNum);
  assert.ok(s, `Surah ${surahNum} not found`);
  const a = s.ayahs.find(x => x.numberInSurah === ayahNum);
  assert.ok(a, `Ayah ${surahNum}:${ayahNum} not found`);
  return a.textUthmani || a.textSimple || '';
}

test('Bug 1 Fix: CVCC vowel and sukun are strictly separated in P1/P2/P3 before and after pronoun stripping', () => {
  const p2Strip = cloneLevel1Config(P2);
  p2Strip.normalization.stripAttachedPronouns = true;
  const p3Strip = cloneLevel1Config(P3);
  p3Strip.normalization.stripAttachedPronouns = true;

  // Spot-check all confirmed CVCC examples under Waqf P3 and P2
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 38, 1), P3).key, 'ـِكْر');    // 38:1 ٱلذِّكْرِ
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 38, 1), P2).key, 'ـِـْر');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 70, 9), P3).key, 'ـِهْن');    // 70:9 كَٱلْعِهْنِ
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 70, 9), P2).key, 'ـِـْن');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 55, 29), P3).key, 'ـَءْن');   // 55:29 شَأْنٍۢ
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 55, 29), P2).key, 'ـَـْن');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 110, 1), P3).key, 'ـَتْح');   // 110:1 وَٱلْفَتْحُ
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 110, 1), P2).key, 'ـَـْح');

  // Stripped CVCC stems (94:1 صَدْرَكَ, Warsh 89:17 رِزْقَهُۥ)
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 94, 1), p3Strip).key, 'ـَدْر');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 94, 1), p2Strip).key, 'ـَـْر');
  assert.equal(classifyLevel1VerseEnding(getAyahText(madaniCorpus, 89, 17), p3Strip).key, 'ـِزْق');
  assert.equal(classifyLevel1VerseEnding(getAyahText(madaniCorpus, 89, 17), p2Strip).key, 'ـِـْق');

  // Full-corpus zero-collision invariant: no single base letter ever holds both vowel/tanween and sukun
  const sameLetterVowelSukun =
    /[\u0621-\u064A\u0671\u0649\u0640][\u0651\u0670]*(?:[\u064E\u064F\u0650\u064B\u064C\u064D][\u0651\u0670]*\u0652|\u0652[\u0651\u0670]*[\u064E\u064F\u0650\u064B\u064C\u064D])/;

  for (const [label, corpus] of [
    ['Hafs', kufiCorpus],
    ['Warsh', madaniCorpus]
  ] as const) {
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const ref = `${s.number}:${a.numberInSurah}`;
        const f = extractVerseEndingFeatures(a.textUthmani || '');
        for (const [cfgName, cfg] of [
          ['P1', P1],
          ['P2', P2],
          ['P2s', p2Strip],
          ['P3', P3],
          ['P3s', p3Strip]
        ] as const) {
          const res = classifyLevel1VerseEnding(f, cfg);
          assert.ok(
            !sameLetterVowelSukun.test(res.key),
            `${label} ${ref} under ${cfgName} collided vowel+sukun on same letter: ${res.key}`
          );
        }
      }
    }
  }
});

test('Bug 2 Fix: Onset and coda Shaddah are preserved in P3 and governed accurately by preserveShaddah / flattenShaddah', () => {
  const p3Strip = cloneLevel1Config(P3);
  p3Strip.normalization.stripAttachedPronouns = true;
  const p3NoShaddah = cloneLevel1Config(P3);
  p3NoShaddah.diacritics.preserveShaddah = false;
  const p3StripNoShaddah = cloneLevel1Config(p3Strip);
  p3StripNoShaddah.diacritics.preserveShaddah = false;
  const p3Flatten = cloneLevel1Config(P3);
  p3Flatten.normalization.flattenShaddah = true;

  // All 10 confirmed Shaddah examples under Waqf P3
  const examples: [string, QuranSurahCorpus[], number, number, typeof P3, string][] = [
    ['69:1 ٱلْحَآقَّةُ', kufiCorpus, 69, 1, P3, 'ـقَّه'],
    ['38:66 ٱلْغَفَّٰرُ', kufiCorpus, 38, 66, P3, 'ـفَّار'],
    ['74:1 ٱلْمُدَّثِّرُ', kufiCorpus, 74, 1, P3, 'ـثِّر'],
    ['84:1 ٱنشَقَّتْ', kufiCorpus, 84, 1, P3, 'ـقَّتْ'],
    ['20:53 شَتَّىٰ', kufiCorpus, 20, 53, P3, 'ـتَّى'],
    ['109:4 عَبَدتُّمْ', kufiCorpus, 109, 4, P3, 'ـتُّمْ'],
    ['69:30 فَغُلُّوهُ (raw)', kufiCorpus, 69, 30, P3, 'ـلُّوه'],
    ['69:30 فَغُلُّوهُ (stripped)', kufiCorpus, 69, 30, p3Strip, 'ـلُّو'],
    ['89:30 جَنَّتِى (stripped)', kufiCorpus, 89, 30, p3Strip, 'ـنَّت'],
    ['82:8 رَكَّبَكَ (stripped)', kufiCorpus, 82, 8, p3Strip, 'ـكَّب'],
    ['91:3 جَلَّىٰهَا (stripped)', kufiCorpus, 91, 3, p3Strip, 'ـلَّى']
  ];

  for (const [desc, corpus, sn, an, cfg, expected] of examples) {
    const txt = getAyahText(corpus, sn, an);
    const res = classifyLevel1VerseEnding(txt, cfg);
    assert.equal(res.key, expected, `${desc} failed`);
    assert.ok(res.key.includes('\u0651'), `${desc} must include shaddah`);

    const offCfg = cloneLevel1Config(cfg);
    offCfg.diacritics.preserveShaddah = false;
    assert.ok(!classifyLevel1VerseEnding(txt, offCfg).key.includes('\u0651'), `${desc} with preserveShaddah=false must drop shaddah`);

    const flatCfg = cloneLevel1Config(cfg);
    flatCfg.normalization.flattenShaddah = true;
    assert.ok(!classifyLevel1VerseEnding(txt, flatCfg).key.includes('\u0651'), `${desc} with flattenShaddah=true must drop shaddah`);
  }

  // Full-corpus invariant on both Hafs (6,236) and Warsh (6,214)
  for (const [label, corpus] of [
    ['Hafs', kufiCorpus],
    ['Warsh', madaniCorpus]
  ] as const) {
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const ref = `${s.number}:${a.numberInSurah}`;
        const f = extractVerseEndingFeatures(a.textUthmani || '');
        const ph = f.phonological;
        const r3 = classifyLevel1VerseEnding(f, P3);
        const r3s = classifyLevel1VerseEnding(f, p3Strip);
        const r3ns = classifyLevel1VerseEnding(f, p3NoShaddah);
        const r3sns = classifyLevel1VerseEnding(f, p3StripNoShaddah);
        const r3fl = classifyLevel1VerseEnding(f, p3Flatten);

        if (!ph.isMuqattaah && (ph.codaShaddah || ph.prevLetterShaddah)) {
          assert.ok(r3.key.includes('\u0651'), `${label} ${ref} dropped P3 shaddah in ${r3.key}`);
        }
        if (!ph.isMuqattaah && (ph.stemCodaShaddah || ph.stemPrevLetterShaddah)) {
          assert.ok(r3s.key.includes('\u0651'), `${label} ${ref} dropped P3s shaddah in ${r3s.key}`);
        }
        assert.ok(!r3ns.key.includes('\u0651'), `${label} ${ref} leaked shaddah with preserveShaddah=false: ${r3ns.key}`);
        assert.ok(!r3sns.key.includes('\u0651'), `${label} ${ref} leaked stem shaddah with preserveShaddah=false: ${r3sns.key}`);
        assert.ok(!r3fl.key.includes('\u0651'), `${label} ${ref} leaked shaddah with flattenShaddah=true: ${r3fl.key}`);
      }
    }
  }
});

test('Bug 3 Fix: Warsh يٰ rule is isolated from Hafs 91:13 وَسُقْيَٰهَا, and vocalized Yaa stems remain distinct from Madd Yaa', () => {
  const p1Strip = cloneLevel1Config(P1);
  p1Strip.normalization.stripAttachedPronouns = true;
  const p2Strip = cloneLevel1Config(P2);
  p2Strip.normalization.stripAttachedPronouns = true;
  const p3Strip = cloneLevel1Config(P3);
  p3Strip.normalization.stripAttachedPronouns = true;

  // 3a: Hafs 91:13 وَسُقْيَٰهَا -> سُقْيَا (stem rawiy ا, prev ـَا, P3 ـيَا; NEVER ـقَى)
  const suqyahaHafs = getAyahText(kufiCorpus, 91, 13);
  assert.equal(classifyLevel1VerseEnding(suqyahaHafs, p1Strip).key, 'ا');
  assert.equal(classifyLevel1VerseEnding(suqyahaHafs, p2Strip).key, 'ـَا');
  assert.equal(classifyLevel1VerseEnding(suqyahaHafs, p3Strip).key, 'ـيَا');

  const suqyahaWarsh = getAyahText(madaniCorpus, 91, 13);
  assert.equal(classifyLevel1VerseEnding(suqyahaWarsh, p1Strip).key, 'ا');
  assert.equal(classifyLevel1VerseEnding(suqyahaWarsh, p2Strip).key, 'ـَا');
  assert.equal(classifyLevel1VerseEnding(suqyahaWarsh, p3Strip).key, 'ـيَا');

  // 3a: Warsh unvocalized يٰ before pronouns stays Alif Maqsurah (ـوَى / ـنَى)
  assert.equal(classifyLevel1VerseEnding(getAyahText(madaniCorpus, 47, 18), p3Strip).key, 'ـوَى'); // تَقْو۪يٰهُمْۖ
  assert.equal(classifyLevel1VerseEnding(getAyahText(madaniCorpus, 79, 27), p3Strip).key, 'ـنَى'); // بَنَيٰهَا
  assert.equal(classifyLevel1VerseEnding(getAyahText(madaniCorpus, 91, 8), p3Strip).key, 'ـوَى');  // وَتَقْوَيٰهَا

  // 3b: Vocalized moving Yaa stems (20:78 غَشِيَهُمْ, 96:17/18 نَادِيَهُۥ) stay distinct from Madd Yaa (70:11 بِبَنِيهِ)
  const ghashiyahum = getAyahText(kufiCorpus, 20, 78);
  assert.equal(classifyLevel1VerseEnding(ghashiyahum, p2Strip).key, 'ـِيَ');
  assert.equal(classifyLevel1VerseEnding(ghashiyahum, p3Strip).key, 'ـشِيَ');

  const nadiyahuHafs = getAyahText(kufiCorpus, 96, 17);
  assert.equal(classifyLevel1VerseEnding(nadiyahuHafs, p2Strip).key, 'ـِيَ');
  assert.equal(classifyLevel1VerseEnding(nadiyahuHafs, p3Strip).key, 'ـدِيَ');

  const nadiyahuWarsh = getAyahText(madaniCorpus, 96, 18);
  assert.equal(classifyLevel1VerseEnding(nadiyahuWarsh, p2Strip).key, 'ـِيَ');
  assert.equal(classifyLevel1VerseEnding(nadiyahuWarsh, p3Strip).key, 'ـدِيَ');

  const banihi = getAyahText(kufiCorpus, 70, 11); // true Madd Yaa stem بِبَنِي
  assert.equal(classifyLevel1VerseEnding(banihi, p2Strip).key, 'ـِي');
  assert.equal(classifyLevel1VerseEnding(banihi, p3Strip).key, 'ـنِي');

  // Full-corpus scan for 3a and 3b across Hafs and Warsh
  for (const [label, corpus, isWarsh] of [
    ['Hafs', kufiCorpus, false],
    ['Warsh', madaniCorpus, true]
  ] as const) {
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const ref = `${s.number}:${a.numberInSurah}`;
        const f = extractVerseEndingFeatures(a.textUthmani || '');
        if (!f.orthographic.attachedPronoun) continue;
        const stemLast = f.orthographic.units[f.orthographic.attachedPronoun.stemUnitsCount - 1];
        const r2s = classifyLevel1VerseEnding(f, p2Strip);
        const r3s = classifyLevel1VerseEnding(f, p3Strip);

        if (stemLast?.ch === 'ي' && stemLast.daggerAlif) {
          if (!isWarsh && (stemLast.fatha || stemLast.kasra || stemLast.damma || stemLast.shaddah)) {
            assert.ok(r3s.key.includes('ي'), `${label} ${ref} vocalized يَٰ lost Yaa: ${r3s.key}`);
          } else if (isWarsh && !stemLast.fatha && !stemLast.kasra && !stemLast.damma && !stemLast.shaddah) {
            assert.ok(r3s.key.endsWith('ى'), `${label} ${ref} Warsh unvocalized يٰ must yield ى: ${r3s.key}`);
          }
        }
        if (stemLast?.ch === 'ي' && !stemLast.daggerAlif && stemLast.fatha) {
          assert.ok(r2s.key.includes('\u064E'), `${label} ${ref} moving يَ collapsed in P2s: ${r2s.key}`);
          assert.ok(r3s.key.includes('\u064E'), `${label} ${ref} moving يَ collapsed in P3s: ${r3s.key}`);
        }
      }
    }
  }
});

test('Bug 4 Fix: P3 Tanween Fath expands daggerAlif cleanly and preserves sukun clusters without orthography leakage', () => {
  // 78:29 كِتَٰبًۭا and 78:36 حِسَابًۭا preserve their Madd Alif onset consonant + daggerAlif expansion + Madd al-Iwad identically across Hafs and Warsh
  const kitabHafs = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 78, 29), P3).key;
  const hisabHafs = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 78, 36), P3).key;
  assert.equal(kitabHafs, 'ـتَابَا');
  assert.equal(hisabHafs, 'ـسَابَا');

  const kitabWarsh = classifyLevel1VerseEnding(getAyahText(madaniCorpus, 78, 29), P3).key;
  const hisabWarsh = classifyLevel1VerseEnding(getAyahText(madaniCorpus, 78, 36), P3).key;
  assert.equal(kitabWarsh, 'ـتَابَا');
  assert.equal(hisabWarsh, 'ـسَابَا');

  // 25:63 سَلَٰمًۭا vs 18:65 عِلْمًۭا never merge
  const salaman = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 25, 63), P3).key;
  const ilman = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 18, 65), P3).key;
  assert.equal(salaman, 'ـلَامَا');
  assert.equal(ilman, 'ـِلْمَا');
  assert.notEqual(salaman, ilman);

  // Full-corpus invariant for daggerAlif and sukun pre-units under Tanween Fath + Iwad
  for (const [label, corpus] of [
    ['Hafs', kufiCorpus],
    ['Warsh', madaniCorpus]
  ] as const) {
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const ref = `${s.number}:${a.numberInSurah}`;
        const f = extractVerseEndingFeatures(a.textUthmani || '');
        if (
          f.phonological.codaHasTanweenFath &&
          f.orthographic.hasTrailingIwadAlif &&
          !f.phonological.codaIsTaaMarbutah &&
          f.orthographic.units.length >= 3
        ) {
          const preUnit = f.orthographic.units[f.orthographic.units.length - 3];
          const r3 = classifyLevel1VerseEnding(f, P3);
          if (preUnit.daggerAlif) {
            assert.ok(r3.key.includes('ا'), `${label} ${ref} (${f.rawLastWord}) missed daggerAlif expansion: ${r3.key}`);
          }
          if (preUnit.sukun) {
            assert.ok(r3.key.includes('\u0652'), `${label} ${ref} (${f.rawLastWord}) missed sukun in P3: ${r3.key}`);
          }
        }
      }
    }
  }
});

test('Bug 5 Fix: P3 detailed_no_merge preserves original full_distinct subSegments under collapseMaddAndLeen with 100% recoverability', () => {
  const p3CollapseMadd = cloneLevel1Config(P3);
  p3CollapseMadd.normalization.collapseMaddAndLeen = true;

  const p3CollapseAll = cloneLevel1Config(P3);
  p3CollapseAll.normalization.collapseMaddAndLeen = true;
  p3CollapseAll.diacritics.preserveMadd = false;

  // Spot checks: 55:17 ٱلْمَغْرِبَيْنِ, 90:8 عَيْنَيْنِ, 106:4 خَوْفٍۭ
  const maghribayn = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 55, 17), p3CollapseMadd);
  assert.equal(maghribayn.key, 'ـبِين');
  assert.equal(maghribayn.subKey, 'ـبَيْن');

  const aynayn = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 90, 8), p3CollapseMadd);
  assert.equal(aynayn.key, 'ـنِين');
  assert.equal(aynayn.subKey, 'ـنَيْن');

  const khawf = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 106, 4), p3CollapseMadd);
  assert.equal(khawf.key, 'ـخُوف');
  assert.equal(khawf.subKey, 'ـخَوْف');

  // Full-corpus bijection on Hafs (6,236) and Warsh (6,214)
  for (const [label, corpus, expectedTotal] of [
    ['Hafs', kufiCorpus, 6236],
    ['Warsh', madaniCorpus, 6214]
  ] as const) {
    const baseline = analyzeCorpusLevel1WithConfig(corpus, P3);
    const baselineByRef = new Map<string, string>();
    for (const c of baseline.categories) {
      for (const occ of c.sampleOccurrences) {
        baselineByRef.set(`${occ.surahNumber}:${occ.verseNumber}`, c.key);
      }
    }
    assert.equal(baselineByRef.size, expectedTotal);

    for (const [modeName, cfg] of [
      ['leen_merged_to_madd', p3CollapseMadd],
      ['all_collapsed', p3CollapseAll]
    ] as const) {
      const colAnal = analyzeCorpusLevel1WithConfig(corpus, cfg);
      let recoveredTotal = 0;
      for (const c of colAnal.categories) {
        for (const ss of c.subSegments) {
          recoveredTotal += ss.count;
        }
        for (const occ of c.sampleOccurrences) {
          const ref = `${occ.surahNumber}:${occ.verseNumber}`;
          assert.equal(
            occ.subKey,
            baselineByRef.get(ref),
            `${label} ${ref} (${modeName}) subKey must recover uncollapsed P3 key`
          );
        }
      }
      assert.equal(recoveredTotal, expectedTotal, `${label} (${modeName}) subSegments total conservation`);

      // Verify per-surah filterAyahsByLevel1Category drilldown matches subSegments counts 100%
      let modalSum = 0;
      for (const surah of corpus) {
        const sa = analyzeSurahLevel1WithConfig(surah, cfg);
        for (const cat of sa.categories) {
          for (const ss of cat.subSegments) {
            const res = filterAyahsByLevel1Category(surah.ayahs, cfg, cat.key, ss.subKey);
            assert.equal(res.matchedAyahs.length, ss.count);
            modalSum += res.matchedAyahs.length;
          }
        }
      }
      assert.equal(modalSum, expectedTotal);
    }
  }
});

test('Level 2 Engine Invariance: exact ayah-by-ayah SHA-256 parity and zero drift in Hafs (6,236) and Warsh (6,214)', () => {
  const computeHash = (corpus: QuranSurahCorpus[]): string => {
    const lines: string[] = [];
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const res = classifyVerseEnding(a.textUthmani || '');
        lines.push(`${s.number}:${a.numberInSurah}=${res.rhymeLetter}|${res.pattern}`);
      }
    }
    return crypto.createHash('sha256').update(lines.join('\n')).digest('hex');
  };

  const l2Hafs = analyzeCorpusVerseEndings(kufiCorpus);
  assert.equal(l2Hafs.totalVerses, 6236);
  assert.equal(l2Hafs.totalUnclassified, 0);
  assert.equal(l2Hafs.totalCategories, 145);
  assert.equal(l2Hafs.totalRawiyCategories, 27);
  assert.equal(
    computeHash(kufiCorpus),
    'c93dfe2eef8d25b62e29114677de8a43ae59e1aa2a6e6b774dd6cc5ca6bbd2d1'
  );

  const l2Warsh = analyzeCorpusVerseEndings(madaniCorpus);
  assert.equal(l2Warsh.totalVerses, 6214);
  assert.equal(l2Warsh.totalUnclassified, 0);
  assert.equal(l2Warsh.totalCategories, 140);
  assert.equal(l2Warsh.totalRawiyCategories, 27);
  assert.equal(
    computeHash(madaniCorpus),
    'c02a67ef0836517bdb3a46dcb698c87a2987ce3f55bcaea131b9f2d8105cb78e'
  );
});

// Independent raw-text letter+diacritic parser (never reuses extractVerseEndingFeatures)
function parseRawLastWordUnits(text: string): { ch: string; marks: string }[] {
  const words = text
    .trim()
    .split(/\s+/)
    .map(w => w.replace(/[\u06D6-\u06ED\u06DD\u06E9\u06DE]+/g, '').replace(/[۝۞﴿﴾.,;:!?()[\]]/g, ''))
    .filter(w => /[\u0621-\u064A\u0671\u0649]/.test(w));
  const lastWord = words[words.length - 1] || '';
  const units: { ch: string; marks: string }[] = [];
  for (let i = 0; i < lastWord.length; i++) {
    const ch = lastWord[i];
    if (ch === '\u0640') {
      const next = lastWord[i + 1] || '';
      if (next === '\u0654' || next === '\u0655') {
        units.push({ ch: 'ء', marks: '' });
        i++;
      }
      continue;
    }
    if (/[\u0621-\u064A\u0671\u0649]/.test(ch)) {
      units.push({ ch, marks: '' });
    } else if (units.length > 0) {
      units[units.length - 1].marks += ch;
    }
  }
  return units;
}

test('Regression Fix 1 & 2 (P3 Tanween Fath): full-corpus independent verification of Madd Alif onset+shaddah, preUnit short vowels, Warsh 19:90, and orthogonal flag isolation', () => {
  const p3NoShaddah = cloneLevel1Config(P3);
  p3NoShaddah.diacritics.preserveShaddah = false;

  const p3FlattenShaddah = cloneLevel1Config(P3);
  p3FlattenShaddah.normalization.flattenShaddah = true;

  const p3NoShortVowels = cloneLevel1Config(P3);
  p3NoShortVowels.diacritics.preserveShortVowels = false;

  const p3NoMadd = cloneLevel1Config(P3);
  p3NoMadd.diacritics.preserveMadd = false;

  const p3CollapsedMadd = cloneLevel1Config(P3);
  p3CollapsedMadd.diacritics.preserveMadd = false;
  p3CollapsedMadd.normalization.collapseMaddAndLeen = true;

  // 1. All confirmed Madd Alif + Shaddah ayahs in Hafs (10 ayahs) and Warsh (9 ayahs) under Waqf Madd al-Iwad
  const hafsShaddahMaddCases: [number, number, string][] = [
    [71, 10, 'ـفَّارَا'],
    [71, 22, 'ـبَّارَا'],
    [71, 26, 'ـيَّارَا'],
    [71, 27, 'ـفَّارَا'],
    [78, 13, 'ـهَّاجَا'],
    [78, 14, 'ـجَّاجَا'],
    [78, 25, 'ـسَّاقَا'],
    [78, 28, 'ـذَّابَا'],
    [78, 35, 'ـذَّابَا'],
    [110, 3, 'ـوَّابَا']
  ];
  for (const [sn, an, expected] of hafsShaddahMaddCases) {
    const txt = getAyahText(kufiCorpus, sn, an);
    const res = classifyLevel1VerseEnding(txt, P3);
    assert.equal(res.key, expected, `Hafs ${sn}:${an} expected ${expected}, got ${res.key}`);
    assert.equal(res.subKey, expected, `Hafs ${sn}:${an} subKey expected ${expected}`);
  }

  const warshShaddahMaddCases: [number, number, string][] = [
    [71, 10, 'ـفَّارَا'],
    [71, 22, 'ـبَّارَا'],
    [71, 28, 'ـيَّارَا'],
    [71, 29, 'ـفَّارَا'],
    [78, 13, 'ـهَّاجَا'],
    [78, 14, 'ـجَّاجَا'],
    [78, 28, 'ـذَّابَا'],
    [78, 35, 'ـذَّابَا'],
    [110, 3, 'ـوَّابَا']
  ];
  for (const [sn, an, expected] of warshShaddahMaddCases) {
    const txt = getAyahText(madaniCorpus, sn, an);
    const res = classifyLevel1VerseEnding(txt, P3);
    assert.equal(res.key, expected, `Warsh ${sn}:${an} expected ${expected}, got ${res.key}`);
    assert.equal(res.subKey, expected, `Warsh ${sn}:${an} subKey expected ${expected}`);
  }

  // 2. Confirmed vocalized preUnit groups (3 in Hafs, 4 in Warsh) + Warsh 19:90 اِدّاٗ under Waqf Madd al-Iwad
  const hafs18_10 = getAyahText(kufiCorpus, 18, 10); // رَشَدًۭا
  const hafs18_17 = getAyahText(kufiCorpus, 18, 17); // مُّرْشِدًۭا
  assert.equal(classifyLevel1VerseEnding(hafs18_10, P3).key, 'ـشَدَا');
  assert.equal(classifyLevel1VerseEnding(hafs18_17, P3).key, 'ـشِدَا');
  assert.equal(classifyLevel1VerseEnding(hafs18_10, p3NoShortVowels).key, 'ـشدَا');
  assert.equal(classifyLevel1VerseEnding(hafs18_17, p3NoShortVowels).key, 'ـشدَا');

  const hafs18_48 = getAyahText(kufiCorpus, 18, 48); // مَّوْعِدًۭا
  const hafs72_17 = getAyahText(kufiCorpus, 72, 17); // صَعَدًۭا
  assert.equal(classifyLevel1VerseEnding(hafs18_48, P3).key, 'ـعِدَا');
  assert.equal(classifyLevel1VerseEnding(hafs72_17, P3).key, 'ـعَدَا');
  assert.equal(classifyLevel1VerseEnding(hafs18_48, p3NoShortVowels).key, 'ـعدَا');
  assert.equal(classifyLevel1VerseEnding(hafs72_17, p3NoShortVowels).key, 'ـعدَا');

  const hafs19_20 = getAyahText(kufiCorpus, 19, 20); // بَغِيًّۭا
  const hafs19_59 = getAyahText(kufiCorpus, 19, 59); // غَيًّا
  assert.equal(classifyLevel1VerseEnding(hafs19_20, P3).key, 'ـغِيَّا');
  assert.equal(classifyLevel1VerseEnding(hafs19_59, P3).key, 'ـغَيَّا');
  assert.equal(classifyLevel1VerseEnding(hafs19_20, p3NoShortVowels).key, 'ـغيَّا');
  assert.equal(classifyLevel1VerseEnding(hafs19_59, p3NoShortVowels).key, 'ـغيَّا');

  const warsh18_16 = getAyahText(madaniCorpus, 18, 16); // مَّرْفِقاٗۖ
  const warsh18_29 = getAyahText(madaniCorpus, 18, 29); // مُرْتَفَقاًۖ
  assert.equal(classifyLevel1VerseEnding(warsh18_16, P3).key, 'ـفِقَا');
  assert.equal(classifyLevel1VerseEnding(warsh18_29, P3).key, 'ـفَقَا');
  assert.equal(classifyLevel1VerseEnding(warsh18_16, p3NoShortVowels).key, 'ـفقَا');
  assert.equal(classifyLevel1VerseEnding(warsh18_29, p3NoShortVowels).key, 'ـفقَا');

  // Warsh 19:90 اِدّاٗ: vocalized initial Alif with kasra is NOT Madd Alif
  const warsh19_90 = getAyahText(madaniCorpus, 19, 90);
  assert.equal(classifyLevel1VerseEnding(warsh19_90, P3).key, 'ـاِدَّا');
  assert.equal(classifyLevel1VerseEnding(warsh19_90, p3NoShortVowels).key, 'ـادَّا');
  assert.equal(classifyLevel1VerseEnding(warsh19_90, p3NoShaddah).key, 'ـاِدَا');

  // 3. Orthogonal flag isolation: each option governs ONLY its own property
  const kizzaban = getAyahText(kufiCorpus, 78, 35); // كِذَّٰبًۭا
  const ghaffaran = getAyahText(kufiCorpus, 71, 10); // غَفَّارًۭا
  const sujjadan = getAyahText(kufiCorpus, 17, 107); // سُجَّدًۭا

  // preserveShaddah=false & flattenShaddah=true drop ONLY shaddah, never consonant or Madd
  assert.equal(classifyLevel1VerseEnding(kizzaban, p3NoShaddah).key, 'ـذَابَا');
  assert.equal(classifyLevel1VerseEnding(kizzaban, p3FlattenShaddah).key, 'ـذَابَا');
  assert.equal(classifyLevel1VerseEnding(ghaffaran, p3NoShaddah).key, 'ـفَارَا');
  assert.equal(classifyLevel1VerseEnding(ghaffaran, p3FlattenShaddah).key, 'ـفَارَا');
  assert.equal(classifyLevel1VerseEnding(sujjadan, p3NoShaddah).key, 'ـجَدَا');
  assert.equal(classifyLevel1VerseEnding(sujjadan, p3FlattenShaddah).key, 'ـجَدَا');

  // preserveShortVowels=false drops ONLY internal short vowel on preUnit, never consonant or shaddah
  assert.equal(classifyLevel1VerseEnding(sujjadan, p3NoShortVowels).key, 'ـجّدَا');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 18, 8), P3).key, 'ـرُزَا');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 18, 8), p3NoShortVowels).key, 'ـرزَا');

  // preserveMadd=false applies unmarked Madd / collapsed Madd without dropping onset consonant or shaddah, while subKey recovers full P3
  assert.equal(classifyLevel1VerseEnding(kizzaban, p3NoMadd).key, 'ـذّابا');
  assert.equal(classifyLevel1VerseEnding(ghaffaran, p3NoMadd).key, 'ـفّارا');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 78, 29), p3NoMadd).key, 'ـتابا');
  assert.equal(classifyLevel1VerseEnding(kizzaban, p3CollapsedMadd).key, 'ـذّ[مد]با');
  assert.equal(classifyLevel1VerseEnding(kizzaban, p3CollapsedMadd).subKey, 'ـذَّابَا');
  assert.equal(classifyLevel1VerseEnding(ghaffaran, p3CollapsedMadd).key, 'ـفّ[مد]را');
  assert.equal(classifyLevel1VerseEnding(ghaffaran, p3CollapsedMadd).subKey, 'ـفَّارَا');

  // 4. Full Waqf P3 segment preservation for Waw/Yaa Madd + Tanween Fath; P1 and P2 keys unchanged
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 4, 1), P3).key, 'ـقِيبَا');  // رَقِيبًۭا
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 4, 5), P3).key, 'ـرُوفَا');  // مَّعْرُوفًۭا
  const p1RawTan = cloneLevel1Config(P1);
  p1RawTan.diacritics.ignoreDiacritics = false;
  p1RawTan.diacritics.preserveTanween = true;
  p1RawTan.normalization.normalizeTanweenFathAlif = false;
  const p2RawTan = cloneLevel1Config(P2);
  p2RawTan.diacritics.ignoreDiacritics = false;
  p2RawTan.diacritics.preserveTanween = true;
  p2RawTan.normalization.normalizeTanweenFathAlif = false;

  assert.equal(classifyLevel1VerseEnding(kizzaban, P1).key, 'ا');
  assert.equal(classifyLevel1VerseEnding(kizzaban, P2).key, 'ـَا');
  assert.equal(classifyLevel1VerseEnding(kizzaban, p1RawTan).key, 'ـًا');
  assert.equal(classifyLevel1VerseEnding(kizzaban, p2RawTan).key, 'ـبًا');
  assert.equal(classifyLevel1VerseEnding(hafs18_10, P1).key, 'ا');
  assert.equal(classifyLevel1VerseEnding(hafs18_10, P2).key, 'ـَا');
  assert.equal(classifyLevel1VerseEnding(hafs18_10, p1RawTan).key, 'ـًا');
  assert.equal(classifyLevel1VerseEnding(hafs18_10, p2RawTan).key, 'ـدًا');

  // 5. Full independent raw-Unicode corpus scan over ALL 6,236 Hafs + 6,214 Warsh ayahs
  for (const [label, corpus] of [
    ['Hafs', kufiCorpus],
    ['Warsh', madaniCorpus]
  ] as const) {
    let seenMaddAlif = 0;
    let seenVocalizedPreUnit = 0;
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const ref = `${s.number}:${a.numberInSurah}`;
        const units = parseRawLastWordUnits(a.textUthmani || '');
        if (units.length < 3) continue;
        const last = units[units.length - 1];
        const stemCoda = units[units.length - 2];
        const preUnit = units[units.length - 3];
        const prePreUnit = units.length >= 4 ? units[units.length - 4] : null;
        // Raw Tanween Fath + trailing Iwad Alif (excluding Taa Marbutah & pure ءً)
        const hasTanweenFathMark =
          stemCoda.marks.includes('\u064B') ||
          last.marks.includes('\u064B') ||
          last.marks.includes('\u0657') ||
          stemCoda.marks.includes('\u0657');
        const isRawTanweenIwad =
          (last.ch === 'ا' || last.ch === 'ى') &&
          stemCoda.ch !== 'ة' &&
          hasTanweenFathMark;
        if (isRawTanweenIwad) {
          const rP3 = classifyLevel1VerseEnding(a.textUthmani || '', P3).key;
          const rNoSh = classifyLevel1VerseEnding(a.textUthmani || '', p3NoShaddah).key;
          const rNoSV = classifyLevel1VerseEnding(a.textUthmani || '', p3NoShortVowels).key;
          const rNoMadd = classifyLevel1VerseEnding(a.textUthmani || '', p3NoMadd).key;
          const rP1 = classifyLevel1VerseEnding(a.textUthmani || '', P1).key;
          const rP2 = classifyLevel1VerseEnding(a.textUthmani || '', P2).key;
          const rP1Raw = classifyLevel1VerseEnding(a.textUthmani || '', p1RawTan).key;
          const rP2Raw = classifyLevel1VerseEnding(a.textUthmani || '', p2RawTan).key;

          assert.equal(rP1, 'ا', `${label} ${ref} P1 default drifted`);
          assert.equal(rP2, 'ـَا', `${label} ${ref} P2 default drifted`);
          assert.equal(rP1Raw, 'ـًا', `${label} ${ref} P1(rawTanween) drifted`);
          const expCoda = 'ءأإؤئآ'.includes(stemCoda.ch) ? 'ء' : stemCoda.ch;
          const expCodaSh = stemCoda.marks.includes('\u0651') ? '\u0651' : '';
          assert.equal(rP2Raw, `ـ${expCoda}${expCodaSh}ًا`, `${label} ${ref} P2(rawTanween) drifted`);

          const isPlainAlif = preUnit.ch === 'ا' && !/[\u064E\u064F\u0650\u0651\u0652]/.test(preUnit.marks);
          if (preUnit.marks.includes('\u0670') || isPlainAlif) {
            seenMaddAlif++;
            const onset = preUnit.marks.includes('\u0670') ? preUnit : prePreUnit;
            assert.ok(onset, `${label} ${ref} missing onset before Madd Alif`);
            const onsetCh = 'ءأإؤئآ'.includes(onset.ch) ? 'ء' : onset.ch;
            const hasSh = onset.marks.includes('\u0651');
            assert.equal(
              rP3,
              `ـ${onsetCh}${hasSh ? '\u0651' : ''}\u064Eا${expCoda}${expCodaSh}\u064Eا`,
              `${label} ${ref} P3 Madd Alif mismatch`
            );
            assert.equal(
              rNoSh,
              `ـ${onsetCh}\u064Eا${expCoda}\u064Eا`,
              `${label} ${ref} preserveShaddah=false leaked shaddah or dropped onset`
            );
            assert.equal(
              rNoMadd,
              `ـ${onsetCh}${hasSh ? '\u0651' : ''}ا${expCoda}${expCodaSh}ا`,
              `${label} ${ref} preserveMadd=false mismatch`
            );
          } else if (
            !preUnit.marks.includes('\u0652') &&
            (!(preUnit.ch === 'و' || preUnit.ch === 'ي') || /[\u064E\u064F\u0650\u0651]/.test(preUnit.marks))
          ) {
            const vMatch = preUnit.marks.match(/[\u064E\u064F\u0650]/);
            const preCh = 'ءأإؤئآ'.includes(preUnit.ch) ? 'ء' : preUnit.ch;
            const hasSh = preUnit.marks.includes('\u0651');
            if (vMatch) {
              seenVocalizedPreUnit++;
              assert.equal(
                rP3,
                `ـ${preCh}${hasSh ? '\u0651' : ''}${vMatch[0]}${expCoda}${expCodaSh}\u064Eا`,
                `${label} ${ref} P3 short vowel mismatch`
              );
              assert.equal(
                rNoSV,
                `ـ${preCh}${hasSh ? '\u0651' : ''}${expCoda}${expCodaSh}\u064Eا`,
                `${label} ${ref} preserveShortVowels=false leaked vowel or dropped consonant`
              );
              assert.equal(
                rNoSh,
                `ـ${preCh}${vMatch[0]}${expCoda}\u064Eا`,
                `${label} ${ref} preserveShaddah=false leaked shaddah or dropped vowel`
              );
            }
          }
        }
      }
    }
    assert.ok(seenMaddAlif > 80, `${label} expected >80 Madd Alif cases, got ${seenMaddAlif}`);
    assert.ok(seenVocalizedPreUnit > 150, `${label} expected >150 vocalized preUnit cases, got ${seenVocalizedPreUnit}`);
  }
});

test('Regression Fix 1 & 2 Conservation: zero lost or duplicated ayahs and 100% subKey recovery under collapseMaddAndLeen', () => {
  const p3Collapsed = cloneLevel1Config(P3);
  p3Collapsed.normalization.collapseMaddAndLeen = true;
  p3Collapsed.diacritics.preserveMadd = false;

  for (const [label, corpus, expectedTotal] of [
    ['Hafs', kufiCorpus, 6236],
    ['Warsh', madaniCorpus, 6214]
  ] as const) {
    const base = analyzeCorpusLevel1WithConfig(corpus, P3);
    const col = analyzeCorpusLevel1WithConfig(corpus, p3Collapsed);
    assert.equal(base.totalVerses, expectedTotal);
    assert.equal(col.totalVerses, expectedTotal);

    const baseMap = new Map<string, string>();
    for (const c of base.categories) {
      for (const o of c.sampleOccurrences) {
        baseMap.set(`${o.surahNumber}:${o.verseNumber}`, c.key);
      }
    }
    assert.equal(baseMap.size, expectedTotal, `${label} baseline must cover every unique ayah`);

    const colRefs = new Set<string>();
    for (const c of col.categories) {
      for (const o of c.sampleOccurrences) {
        const ref = `${o.surahNumber}:${o.verseNumber}`;
        assert.ok(!colRefs.has(ref), `${label} duplicated ayah ${ref}`);
        colRefs.add(ref);
        assert.equal(o.subKey, baseMap.get(ref), `${label} ${ref} subKey failed to recover P3`);
      }
    }
    assert.equal(colRefs.size, expectedTotal, `${label} collapsed must cover every unique ayah`);
  }
});

test('Waqf P3 Disciplined Standard: all mandatory pausal witnesses, Taa Marbutah, Waqf-vs-Wasl parity, and deferred scope invariants', () => {
  // 1. Mandatory Hafs Waqf P3 witnesses
  const hafsWitnesses: [number, number, string][] = [
    [1, 2, 'ـمِين'],     // ٱلْعَٰلَمِينَ
    [54, 1, 'ـمَر'],     // ٱلْقَمَرُ
    [38, 1, 'ـِكْر'],    // ٱلذِّكْرِ
    [2, 7, 'ـظِيم'],     // عَظِيمٌۭ
    [2, 36, 'ـحِين'],    // حِينٍۢ
    [4, 1, 'ـقِيبَا'],   // رَقِيبًۭا
    [78, 35, 'ـذَّابَا'], // كِذَّٰبًۭا
    [18, 10, 'ـشَدَا'],  // رَشَدًۭا
    [18, 17, 'ـشِدَا'],  // مُّرْشِدًۭا
    [56, 35, 'ـشَاءَا'], // إِنشَآءًۭ
    [20, 12, 'ـطُوَا'],  // طُوًۭى
    [101, 1, 'ـعَه'],    // ٱلْقَارِعَةُ
    [53, 58, 'ـفَه'],    // كَاشِفَةٌ
    [56, 7, 'ـثَه'],     // ثَلَٰثَةًۭ
    [80, 3, 'ـكَّى'],    // يَزَّكَّىٰٓ
    [69, 25, 'ـيَهْ'],   // كِتَٰبِيَهْ
    [70, 11, 'ـنِيه'],   // بِبَنِيهِ
    [89, 4, 'ـَسْر'],    // يَسْرِ
    [50, 14, 'ـعِيد'],   // وَعِيدِ
    [1, 1, 'ـحِيم'],     // ٱلرَّحِيمِ
    [106, 4, 'ـخَوْف'],  // خَوْفٍۭ
    [20, 85, 'ـرِيّ'],   // ٱلسَّامِرِىُّ
    [20, 88, 'ـسِي'],    // فَنَسِىَ
    [75, 26, 'ـقِي'],    // ٱلتَّرَاقِىَ
    [47, 1, 'ـهُمْ'],    // أَعْمَٰلَهُمْ
    [94, 7, 'ـصَبْ'],    // فَٱنصَبْ
    [79, 27, 'ـهَا'],    // بَنَىٰهَا
    [4, 3, 'ـلُو']       // تَعُولُوا۟
  ];
  for (const [sn, an, exp] of hafsWitnesses) {
    const got = classifyLevel1VerseEnding(getAyahText(kufiCorpus, sn, an), P3);
    assert.equal(got.key, exp, `Hafs ${sn}:${an} (${got.rawLastWord}) expected ${exp}, got ${got.key}`);
  }

  // 2. Mandatory Warsh Waqf P3 witnesses (including Yaa al-Zawaid & moving Yaa al-Mutakallim)
  const warshWitnesses: [number, number, string][] = [
    [20, 13, 'ـرِي'],    // لِذِكْرِيَۖ
    [20, 39, 'ـنِي'],    // عَيْنِيَ
    [20, 41, 'ـرِي'],    // ذِكْرِيَۖ
    [89, 4, 'ـَسْر'],    // يَسْرِۦ
    [50, 14, 'ـعِيد'],   // وَعِيدِۦٓۖ
    [69, 28, 'ـيَه'],    // مَالِيَهۖ
    [4, 1, 'ـقِيبَا'],   // رَقِيباٗۖ
    [78, 35, 'ـذَّابَا'], // كِذَّاباٗۖ
    [56, 7, 'ـثَه'],     // ثَلَٰثَةٗۖ
    [4, 3, 'ـلُو']       // تَعُولُواْۖ
  ];
  for (const [sn, an, exp] of warshWitnesses) {
    const got = classifyLevel1VerseEnding(getAyahText(madaniCorpus, sn, an), P3);
    assert.equal(got.key, exp, `Warsh ${sn}:${an} (${got.rawLastWord}) expected ${exp}, got ${got.key}`);
  }

  // 3. Preserved Taa Marbutah metadata inside features even when realized as ـه in Waqf P3
  const qariahFeat = extractVerseEndingFeatures(getAyahText(kufiCorpus, 101, 1));
  assert.equal(qariahFeat.orthographic.endsWithTaaMarbutah, true);
  assert.equal(qariahFeat.phonological.codaIsTaaMarbutah, true);
  const thalathahFeat = extractVerseEndingFeatures(getAyahText(kufiCorpus, 56, 7));
  assert.equal(thalathahFeat.orthographic.endsWithTaaMarbutah, true);
  assert.equal(thalathahFeat.phonological.codaIsTaaMarbutah, true);

  // 4. Deferred pronoun-stripping cases remain untouched (detectAttachedPronoun is still null on أَخِي / لِذِكْرِيَ / عَيْنِيَ / ذِكْرِيَ)
  assert.equal(extractVerseEndingFeatures(getAyahText(kufiCorpus, 20, 30)).orthographic.attachedPronoun, null);
  assert.equal(extractVerseEndingFeatures(getAyahText(madaniCorpus, 20, 29)).orthographic.attachedPronoun, null);
  assert.equal(extractVerseEndingFeatures(getAyahText(madaniCorpus, 20, 13)).orthographic.attachedPronoun, null);
  assert.equal(extractVerseEndingFeatures(getAyahText(madaniCorpus, 20, 39)).orthographic.attachedPronoun, null);
  assert.equal(extractVerseEndingFeatures(getAyahText(madaniCorpus, 20, 41)).orthographic.attachedPronoun, null);

  // 5. Full-corpus Waqf invariants on Hafs (6,236) & Warsh (6,214): zero Wasl final short vowels, zero tanween marks, zero ununified ة
  for (const [label, corpus, expTotal] of [
    ['Hafs', kufiCorpus, 6236],
    ['Warsh', madaniCorpus, 6214]
  ] as const) {
    const analysis = analyzeCorpusLevel1WithConfig(corpus, P3);
    assert.equal(analysis.totalVerses, expTotal);
    assert.equal(analysis.totalUnclassified, 0);
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const r = classifyLevel1VerseEnding(a.textUthmani || '', P3);
        assert.ok(!r.key.includes('ة'), `${label} ${s.number}:${a.numberInSurah} leaked ة in Waqf P3: ${r.key}`);
        assert.ok(!/[\u064B\u064C\u064D]/.test(r.key), `${label} ${s.number}:${a.numberInSurah} leaked tanween in Waqf P3: ${r.key}`);
        assert.ok(!/[\u064E\u064F\u0650]$/.test(r.key), `${label} ${s.number}:${a.numberInSurah} leaked final Wasl vowel in Waqf P3: ${r.key}`);
      }
    }
  }
});

