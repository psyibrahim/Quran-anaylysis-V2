import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

import {
  classifyVerseEnding,
  analyzeCorpusVerseEndings
} from '../src/utils/verseEndings';
import {
  extractVerseEndingFeatures,
  classifyLevel1VerseEnding,
  analyzeCorpusLevel1WithConfig
} from '../src/utils/verseEndingsLevel1Engine';
import {
  BUILT_IN_LEVEL1_PRESETS,
  type Level1StandardConfig
} from '../src/types/verseEndingsStandards';
import {
  KNOWN_DUAL_STEMS,
  analyzeQuranWordToken,
  detectQuranicDual,
  stemNounToken
} from '../src/utils/mutashabihatEngine';
import { normalizeTokenConservative } from '../src/utils/mutashabihatDiff';
import {
  classifyAffixes,
  computeUnifiedWordComparison,
  DEFAULT_ORTHOGRAPHIC_RULES
} from '../src/search';

const require = createRequire(import.meta.url);
const quranNormCjs = require('../scripts/quran_normalization.cjs') as {
  extractVerseEnding: (rawText: string) => string;
};

const getPreset = (id: string): Level1StandardConfig => {
  const found = BUILT_IN_LEVEL1_PRESETS.find(p => p.id === id);
  assert.ok(found, `Missing built-in Level 1 preset: ${id}`);
  return found.config;
};

const classicRawiyCfg = getPreset('preset_classic_rawiy');
const rawiyPrevCfg = getPreset('preset_rawiy_prev_segment');
const last2OrthoCfg = getPreset('preset_last_2_ortho');
const phoneticDetailedCfg = getPreset('preset_phonetic_detailed');

const collapseCfg: Level1StandardConfig = {
  ...rawiyPrevCfg,
  normalization: {
    ...rawiyPrevCfg.normalization,
    collapseMaddAndLeen: true
  }
};

const stripPronounsCfg: Level1StandardConfig = {
  ...phoneticDetailedCfg,
  normalization: {
    ...phoneticDetailedCfg.normalization,
    stripAttachedPronouns: true
  }
};

describe('Verse Endings & Morphology Structural Audit Fixes', () => {
  test('1. بين / بَيْن / بَين vs مُبِين: never assume Madd Yaa without kasra provenance', () => {
    // Vocalized Leen بَيْن and partial بَين
    for (const w of ['بَيْن', 'بَين']) {
      const l2 = classifyVerseEnding(w);
      assert.equal(l2.pattern, 'ـَيْن');
      assert.equal(l2.rhymeLetter, 'ن');
      assert.equal(quranNormCjs.extractVerseEnding(w), 'ـَيْن');

      const feat = extractVerseEndingFeatures(w);
      assert.equal(feat.phonological.prevSegmentKind, 'leen_yaa');
      assert.equal(feat.phonological.prevVowelMark, 'fatha');

      assert.equal(classifyLevel1VerseEnding(w, rawiyPrevCfg).key, 'ـَيْن');
      // Only when explicitly collapsing Madd+Leen should verified Leen merge
      assert.equal(classifyLevel1VerseEnding(w, collapseCfg).key, 'ـِين');
      // Literal last-2 orthographic slice stays strictly orthographic
      assert.equal(classifyLevel1VerseEnding(w, last2OrthoCfg).key, 'ـين');
    }

    // Unvocalized بين must NOT invent kasra / Madd (ـِين) and must NOT collapse under collapseMaddAndLeen
    const bareL2 = classifyVerseEnding('بين');
    assert.equal(bareL2.pattern, 'ـين');
    assert.notEqual(bareL2.pattern, 'ـِين');
    assert.equal(quranNormCjs.extractVerseEnding('بين'), 'ـين');

    const bareFeat = extractVerseEndingFeatures('بين');
    assert.equal(bareFeat.phonological.prevSegmentKind, 'unmarked_yaa');
    assert.equal(bareFeat.phonological.prevVowelMark, 'none');

    assert.equal(classifyLevel1VerseEnding('بين', classicRawiyCfg).key, 'ن');
    assert.equal(classifyLevel1VerseEnding('بين', rawiyPrevCfg).key, 'ـين');
    assert.equal(classifyLevel1VerseEnding('بين', collapseCfg).key, 'ـين');
    assert.equal(classifyLevel1VerseEnding('بين', last2OrthoCfg).key, 'ـين');
    const preserveMaddOffCfg: Level1StandardConfig = {
      ...rawiyPrevCfg,
      diacritics: { ...rawiyPrevCfg.diacritics, preserveMadd: false }
    };
    const allCollapsedCfg: Level1StandardConfig = {
      ...collapseCfg,
      diacritics: { ...collapseCfg.diacritics, preserveMadd: false }
    };
    assert.equal(classifyLevel1VerseEnding('بين', preserveMaddOffCfg).key, 'ـين');
    assert.equal(classifyLevel1VerseEnding('بين', allCollapsedCfg).key, 'ـين');

    // True Madd Yaa (kasra + unvocalized ي) still classifies as Madd Yaa
    const maddL2 = classifyVerseEnding('مُبِين');
    assert.equal(maddL2.pattern, 'ـِين');
    assert.equal(extractVerseEndingFeatures('مُبِين').phonological.prevSegmentKind, 'madd_yaa');
    assert.equal(classifyLevel1VerseEnding('مُبِين', rawiyPrevCfg).key, 'ـِين');
  });

  test('2. خَوْف / خوف vs قُلُوب and pre-Haa glides: strict Madd vs Leen vs unmarked distinction', () => {
    // Vocalized Leen خَوْف vs Madd قُلُوب
    assert.equal(classifyVerseEnding('خَوْف').pattern, 'ـَوْف');
    assert.equal(quranNormCjs.extractVerseEnding('خَوْف'), 'ـَوْف');
    assert.equal(extractVerseEndingFeatures('خَوْف').phonological.prevSegmentKind, 'leen_waw');
    assert.equal(classifyLevel1VerseEnding('خَوْف', rawiyPrevCfg).key, 'ـَوْف');

    assert.equal(classifyVerseEnding('قُلُوب').pattern, 'ـُوب');
    assert.equal(extractVerseEndingFeatures('قُلُوب').phonological.prevSegmentKind, 'madd_waw');
    assert.equal(classifyLevel1VerseEnding('قُلُوب', rawiyPrevCfg).key, 'ـُوب');

    // Unvocalized خوف must NOT fabricate damma (ـُوف)
    assert.equal(classifyVerseEnding('خوف').pattern, 'ـوف');
    assert.notEqual(classifyVerseEnding('خوف').pattern, 'ـُوف');
    assert.equal(quranNormCjs.extractVerseEnding('خوف'), 'ـوف');
    assert.equal(extractVerseEndingFeatures('خوف').phonological.prevSegmentKind, 'unmarked_waw');
    assert.equal(classifyLevel1VerseEnding('خوف', rawiyPrevCfg).key, 'ـوف');
    assert.equal(classifyLevel1VerseEnding('خوف', collapseCfg).key, 'ـوف');

    // Pre-Haa glides: verified Madd vs Leen vs unvocalized
    assert.equal(classifyVerseEnding('عَلَيْهِ').pattern, 'ـَيْه');
    assert.equal(classifyVerseEnding('فِيهِ').pattern, 'ـِيه');
    assert.equal(classifyVerseEnding('أَبُوهُ').pattern, 'ـُوه');
    assert.equal(classifyVerseEnding('بيه').pattern, 'ـيه');
    assert.equal(classifyVerseEnding('بوه').pattern, 'ـوه');
  });

  test('3. Geminated Yaa (يّ) and Waw (وّ) + consonantal glides before Alif: never coerced to Madd/Leen', () => {
    const geminatedCases: Array<{ word: string; expectedL2: string; expectedPrevKey: string }> = [
      { word: 'بَيِّن', expectedL2: 'ـِن', expectedPrevKey: 'ـِن' },
      { word: 'هَيِّن', expectedL2: 'ـِن', expectedPrevKey: 'ـِن' },
      { word: 'طَيِّب', expectedL2: 'ـِب', expectedPrevKey: 'ـِب' },
      { word: 'قُوَّة', expectedL2: 'ـَة', expectedPrevKey: 'ـَه' },
      { word: 'مُّسَوَّم', expectedL2: 'ـَم', expectedPrevKey: 'ـَم' },
      { word: 'أَوَّل', expectedL2: 'ـَل', expectedPrevKey: 'ـَل' }
    ];

    for (const tc of geminatedCases) {
      const l2 = classifyVerseEnding(tc.word);
      assert.equal(l2.pattern, tc.expectedL2, `Level 2 mismatch for ${tc.word}`);
      assert.equal(quranNormCjs.extractVerseEnding(tc.word), tc.expectedL2);

      const feat = extractVerseEndingFeatures(tc.word);
      assert.equal(
        feat.phonological.prevSegmentKind,
        'short_vowel',
        `Geminated weak letter in ${tc.word} must be consonantal short_vowel, not Madd/Leen`
      );
      assert.equal(classifyLevel1VerseEnding(tc.word, rawiyPrevCfg).key, tc.expectedPrevKey);
      assert.equal(classifyLevel1VerseEnding(tc.word, collapseCfg).key, tc.expectedPrevKey);
    }

    // Consonantal Waw before Alif (دَعَوَا) must NOT collapse to plural Alif Fariqah (ـُوا)
    assert.equal(classifyVerseEnding('دَعَوَا').pattern, 'ـوَا');
    assert.equal(classifyVerseEnding('دَعَوَا').rhymeLetter, 'ا');
    assert.equal(quranNormCjs.extractVerseEnding('دَعَوَا'), 'ـوَا');

    // Genuine plural Alif Fariqah (تَعُولُوا۟) still resolves to ـُوا / و
    assert.equal(classifyVerseEnding('تَعُولُوا۟').pattern, 'ـُوا');
    assert.equal(classifyVerseEnding('تَعُولُوا۟').rhymeLetter, 'و');
  });

  test('4. detectAttachedPronoun: structural handling for وَقَفَّيْنَا / يُحْيِينَا & 33:10 الظنونا guards', () => {
    const validNaPronouns: Array<{ word: string; expectedStemCoda: string }> = [
      { word: 'وَقَفَّيْنَا', expectedStemCoda: 'ي' },
      { word: 'يُحْيِينَا', expectedStemCoda: 'ي' },
      { word: 'عَلَيْنَا', expectedStemCoda: 'ي' },
      { word: 'ظَلَمُونَا', expectedStemCoda: 'و' },
      { word: 'دَعَوْنَا', expectedStemCoda: 'و' },
      { word: 'رَبَّنَا', expectedStemCoda: 'ب' },
      { word: 'بَيَّنَّا', expectedStemCoda: 'ن' }
    ];

    for (const tc of validNaPronouns) {
      const feat = extractVerseEndingFeatures(tc.word);
      assert.ok(feat.orthographic.attachedPronoun, `Expected attached pronoun on ${tc.word}`);
      assert.equal(feat.orthographic.attachedPronoun?.bareSuffix, 'نا');
      assert.equal(feat.phonological.stemSpokenCoda, tc.expectedStemCoda);
      assert.equal(classifyLevel1VerseEnding(tc.word, stripPronounsCfg).parentGroup, tc.expectedStemCoda);
    }

    // 33:10 Hafs (ٱلظُّنُونَا۠) and Warsh (اِ۬لظُّنُونَاۖ) must NOT be stripped as attached pronoun -نا
    for (const nonPronoun of ['ٱلظُّنُونَا۠', 'اِ۬لظُّنُونَاۖ']) {
      const feat = extractVerseEndingFeatures(nonPronoun);
      assert.equal(
        feat.orthographic.attachedPronoun,
        null,
        `${nonPronoun} must be rejected structurally (no -نا stripping)`
      );
    }

    // Other attached pronouns & structural non-pronoun guards
    assert.equal(extractVerseEndingFeatures('قُلُوبُهُمْ').orthographic.attachedPronoun?.bareSuffix, 'هم');
    assert.equal(extractVerseEndingFeatures('عَلَيْهِمُو').orthographic.attachedPronoun?.bareSuffix, 'همو');
    assert.equal(extractVerseEndingFeatures('بُيُوتِكُمْ').orthographic.attachedPronoun?.bareSuffix, 'كم');
    assert.equal(extractVerseEndingFeatures('رَبُّكُمَا').orthographic.attachedPronoun?.bareSuffix, 'كما');
    assert.equal(extractVerseEndingFeatures('أَمْرِهِمَا').orthographic.attachedPronoun?.bareSuffix, 'هما');
    assert.equal(extractVerseEndingFeatures('وَسُقْيَٰهَا').orthographic.attachedPronoun?.bareSuffix, 'ها');
    assert.equal(extractVerseEndingFeatures('صَدْرِى').orthographic.attachedPronoun?.bareSuffix, 'ي');
    assert.equal(extractVerseEndingFeatures('نَفْسِهِ').orthographic.attachedPronoun?.bareSuffix, 'ه');
    assert.equal(extractVerseEndingFeatures('مَكَانَكَ').orthographic.attachedPronoun?.bareSuffix, 'ك');
    assert.equal(extractVerseEndingFeatures('كَٱلْعِهْنِ').orthographic.attachedPronoun, null);
    assert.equal(extractVerseEndingFeatures('كِتَٰبِيَهْ').orthographic.attachedPronoun, null);
  });

  test('5. Dual vs sound masculine plural & المغربين across mutashabihatEngine & wordComparisonUnified', () => {
    // KNOWN_DUAL_STEMS must remain a compact canonical core (not a bloated exception list)
    assert.ok(
      KNOWN_DUAL_STEMS.size <= 60,
      `Expected compact canonical KNOWN_DUAL_STEMS (<= 60), got ${KNOWN_DUAL_STEMS.size}`
    );

    const dualCases = [
      'ٱلْمَغْرِبَيْنِ',
      'ٱلْمَشْرِقَيْنِ',
      'وَبِٱلْوَٰلِدَيْنِ',
      'كَامِلَيْنِ',
      'مُتَتَابِعَيْنِ',
      'خَٰلِدَيْنِ',
      'مُسْلِمَيْنِ',
      'مُؤْمِنَيْنِ',
      'بَحْرَيْنِ',
      'رَجُلَانِ'
    ];
    for (const d of dualCases) {
      const analysis = analyzeQuranWordToken(d);
      assert.equal(analysis.morphology.grammaticalNumber, 'dual', `${d} must be dual`);
      assert.equal(analysis.morphology.pluralType, 'none', `${d} must NOT be plural`);
      const norm = normalizeTokenConservative(d);
      assert.equal(stemNounToken(norm, d), norm, `Dual ${d} must never lose -ين / -ان`);
      assert.equal(detectQuranicDual(norm, d).isDual, true);
    }

    // Unvocalized prefixed duals must resolve via prefix-normalization rules without duplicating stems
    for (const uDual of ['بالمغربين', 'للمغربين', 'للمشرقين', 'بالمشرقين', 'للوالدين', 'بالوالدين', 'لغلامين', 'لبشرين', 'ءالذكرين', 'مئتين']) {
      assert.equal(detectQuranicDual(uDual).isDual, true, `Unvocalized ${uDual} must resolve as dual`);
      assert.equal(stemNounToken(uDual), uDual, `Unvocalized ${uDual} must not truncate -ين`);
    }

    // Non-duals with similar shapes must remain non-dual
    assert.equal(detectQuranicDual('ميتين').isDual, false);
    assert.equal(detectQuranicDual('مَيِّتِينَ').isDual, false);
    assert.equal(detectQuranicDual('مُشْرِقِينَ').isDual, false);
    assert.equal(detectQuranicDual('ٱلْخَٰلِدِينَ').isDual, false);

    // Short 5-letter ال*ين singulars must never truncate to 1-letter stems (الع / الد)
    assert.equal(stemNounToken('العين', 'ٱلْعَيْنِ'), 'العين');
    assert.equal(stemNounToken('الدين', 'ٱلدِّينِ'), 'الدين');
    assert.notEqual(analyzeQuranWordToken('ٱلْعَيْنِ').morphology.grammaticalNumber, 'plural');

    // True sound masculine plurals are still detected & stemmed properly
    for (const p of ['ٱلْمُسْلِمِينَ', 'ٱلْمُفْلِحُونَ', 'مُشْرِقِينَ', 'ٱلْخَٰلِدِينَ']) {
      const analysis = analyzeQuranWordToken(p);
      assert.equal(analysis.morphology.grammaticalNumber, 'plural');
      assert.equal(analysis.morphology.pluralType, 'masculine_sound');
    }

    // Unified word comparison affixes (classifyAffixes + full corpus)
    assert.deepEqual(classifyAffixes('ٱلْمَغْرِبَيْنِ', 'مغرب'), { prefix: 'al', suffix: 'bare' });
    assert.deepEqual(classifyAffixes('ٱلْمَشْرِقَيْنِ', 'مشرق'), { prefix: 'al', suffix: 'bare' });
    assert.deepEqual(classifyAffixes('مُسْلِمَيْنِ', 'مسلم'), { prefix: 'bare', suffix: 'bare' });
    assert.deepEqual(classifyAffixes('رَجُلَانِ', 'رجل'), { prefix: 'bare', suffix: 'bare' });
    assert.deepEqual(classifyAffixes('بَيِّنٍ', 'بين'), { prefix: 'bare', suffix: 'tanween' });
    assert.deepEqual(classifyAffixes('مُّبِيناٗۖ', 'مبين'), { prefix: 'bare', suffix: 'tanween' });
    assert.deepEqual(classifyAffixes('ٱلْمُسْلِمِينَ', 'مسلم'), { prefix: 'al', suffix: 'pluralNun' });
    assert.deepEqual(classifyAffixes('مُشْرِقِينَ', 'مشرق'), { prefix: 'bare', suffix: 'pluralNun' });

    const hafs = JSON.parse(fs.readFileSync('./src/data/quranCorpus.json', 'utf8'));
    const cmpMaghrib = computeUnifiedWordComparison(
      hafs,
      ['مغرب'],
      'orthographic',
      DEFAULT_ORTHOGRAPHIC_RULES,
      'hafs',
      'all'
    );
    assert.equal(cmpMaghrib.affixStats[0].suffixes.pluralNun, 0, 'مغرب occurrences are singular/dual, zero plurals');

    const cmpMashriq = computeUnifiedWordComparison(
      hafs,
      ['مشرق'],
      'orthographic',
      DEFAULT_ORTHOGRAPHIC_RULES,
      'hafs',
      'all'
    );
    // Only 15:73 مُشْرِقِينَ and 26:60 مُّشْرِقِينَ are sound plurals; 43:38 & 55:17 ٱلْمَشْرِقَيْنِ are dual
    assert.equal(cmpMashriq.affixStats[0].suffixes.pluralNun, 2);
  });

  test('6. Literal similarity vs structural distinction & preset_last_2_ortho preservation', () => {
    const tokens = ['بَيْن', 'بين', 'بَيِّن', 'مُبِين', 'ٱلْمَغْرِبَيْنِ', 'ٱلْمُسْلِمِينَ'];
    // preset_last_2_ortho literally slices last 2 chars except final harakah/marks: all share literal ين
    for (const tok of tokens) {
      assert.equal(classifyLevel1VerseEnding(tok, last2OrthoCfg).key, 'ـين');
    }

    // Phonological layer keeps each structural category strictly distinct
    assert.equal(classifyLevel1VerseEnding('بَيْن', rawiyPrevCfg).key, 'ـَيْن');
    assert.equal(classifyLevel1VerseEnding('بين', rawiyPrevCfg).key, 'ـين');
    assert.equal(classifyLevel1VerseEnding('بَيِّن', rawiyPrevCfg).key, 'ـِن');
    assert.equal(classifyLevel1VerseEnding('مُبِين', rawiyPrevCfg).key, 'ـِين');
    assert.equal(classifyLevel1VerseEnding('ٱلْمَغْرِبَيْنِ', rawiyPrevCfg).key, 'ـَيْن');
    assert.equal(classifyLevel1VerseEnding('ٱلْمُسْلِمِينَ', rawiyPrevCfg).key, 'ـِين');
  });

  test('7. Full Hafs (6,236) and Warsh (6,214) corpus conservation & zero unclassified verses', () => {
    const hafs = JSON.parse(fs.readFileSync('./src/data/quranCorpus.json', 'utf8'));
    const warsh = JSON.parse(fs.readFileSync('./src/data/madani/quranCorpus_madani.json', 'utf8'));

    for (const [label, corpus, expectedTotal, expectedL2Cats] of [
      ['Hafs', hafs, 6236, 145],
      ['Warsh', warsh, 6214, 140]
    ] as const) {
      const l2 = analyzeCorpusVerseEndings(corpus);
      assert.equal(l2.totalVerses, expectedTotal, `${label} total verses`);
      assert.equal(l2.totalClassified, expectedTotal, `${label} L2 classified`);
      assert.equal(l2.totalUnclassified, 0, `${label} L2 unclassified`);
      assert.equal(l2.totalCategories, expectedL2Cats, `${label} L2 category count preserved`);

      for (const preset of BUILT_IN_LEVEL1_PRESETS) {
        const l1 = analyzeCorpusLevel1WithConfig(corpus, preset.config);
        assert.equal(l1.totalVerses, expectedTotal, `${label} ${preset.id} total verses`);
        assert.equal(l1.totalClassified, expectedTotal, `${label} ${preset.id} classified`);
        assert.equal(l1.totalUnclassified, 0, `${label} ${preset.id} unclassified`);
      }
    }
  });
});
