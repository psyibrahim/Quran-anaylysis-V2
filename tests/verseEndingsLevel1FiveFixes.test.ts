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

  // Spot-check all confirmed CVCC examples
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 38, 1), P3).key, 'ـِكْرِ');   // 38:1 ٱلذِّكْرِ
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 38, 1), P2).key, 'ـِـْر');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 70, 9), P3).key, 'ـِهْنِ');   // 70:9 كَٱلْعِهْنِ
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 70, 9), P2).key, 'ـِـْن');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 55, 29), P3).key, 'ـَءْنٍ');  // 55:29 شَأْنٍۢ
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 55, 29), P2).key, 'ـَـْن');
  assert.equal(classifyLevel1VerseEnding(getAyahText(kufiCorpus, 110, 1), P3).key, 'ـَتْحُ');  // 110:1 وَٱلْفَتْحُ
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

  // All 10 confirmed Shaddah examples
  const examples: [string, QuranSurahCorpus[], number, number, typeof P3, string][] = [
    ['69:1 ٱلْحَآقَّةُ', kufiCorpus, 69, 1, P3, 'ـقَّةُ'],
    ['38:66 ٱلْغَفَّٰرُ', kufiCorpus, 38, 66, P3, 'ـفَّارُ'],
    ['74:1 ٱلْمُدَّثِّرُ', kufiCorpus, 74, 1, P3, 'ـثِّرُ'],
    ['84:1 ٱنشَقَّتْ', kufiCorpus, 84, 1, P3, 'ـقَّتْ'],
    ['20:53 شَتَّىٰ', kufiCorpus, 20, 53, P3, 'ـتَّى'],
    ['109:4 عَبَدتُّمْ', kufiCorpus, 109, 4, P3, 'ـتُّمْ'],
    ['69:30 فَغُلُّوهُ (raw)', kufiCorpus, 69, 30, P3, 'ـلُّوهُ'],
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
  // 78:29 كِتَٰبًۭا and 78:36 حِسَابًۭا unify phonologically in P3
  const kitabHafs = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 78, 29), P3).key;
  const hisabHafs = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 78, 36), P3).key;
  assert.equal(kitabHafs, 'ـابًا');
  assert.equal(hisabHafs, 'ـابًا');

  const kitabWarsh = classifyLevel1VerseEnding(getAyahText(madaniCorpus, 78, 29), P3).key;
  const hisabWarsh = classifyLevel1VerseEnding(getAyahText(madaniCorpus, 78, 36), P3).key;
  assert.equal(kitabWarsh, 'ـابًا');
  assert.equal(hisabWarsh, 'ـابًا');

  // 25:63 سَلَٰمًۭا vs 18:65 عِلْمًۭا never merge
  const salaman = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 25, 63), P3).key;
  const ilman = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 18, 65), P3).key;
  assert.equal(salaman, 'ـامًا');
  assert.equal(ilman, 'ـِلْمًا');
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
  assert.equal(maghribayn.key, 'ـبِينِ');
  assert.equal(maghribayn.subKey, 'ـبَيْنِ');

  const aynayn = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 90, 8), p3CollapseMadd);
  assert.equal(aynayn.key, 'ـنِينِ');
  assert.equal(aynayn.subKey, 'ـنَيْنِ');

  const khawf = classifyLevel1VerseEnding(getAyahText(kufiCorpus, 106, 4), p3CollapseMadd);
  assert.equal(khawf.key, 'ـخُوفٍ');
  assert.equal(khawf.subKey, 'ـخَوْفٍ');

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
