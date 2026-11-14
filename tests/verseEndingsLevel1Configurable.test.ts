import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { QuranSurahCorpus } from '../src/types';
import {
  DEFAULT_LEVEL1_CONFIG,
  BUILT_IN_LEVEL1_PRESETS,
  Level1GroupingCriterion,
  Level1StandardConfig
} from '../src/types/verseEndingsStandards';
import {
  analyzeCorpusLevel1WithConfig,
  analyzeSurahLevel1WithConfig,
  classifyLevel1VerseEnding,
  cloneLevel1Config,
  compareLevel1Standards,
  computeLevel1SimilarityMatrix,
  createCustomLevel1Profile,
  filterAyahsByLevel1Category,
  getLevel1ConfigHash
} from '../src/utils/verseEndingsLevel1Engine';
import { analyzeCorpusVerseEndings, classifyVerseEnding } from '../src/utils/verseEndings';

const ROOT = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const madaniCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];

test('Default Level 1 matches canonical Rawiy exactly on Hafs (6236) and Warsh (6214)', () => {
  const l1Hafs = analyzeCorpusLevel1WithConfig(kufiCorpus, DEFAULT_LEVEL1_CONFIG);
  const canonHafs = analyzeCorpusVerseEndings(kufiCorpus);
  assert.equal(l1Hafs.totalVerses, 6236);
  assert.equal(l1Hafs.totalUnclassified, 0);
  assert.equal(l1Hafs.totalCategories, canonHafs.totalRawiyCategories);
  assert.equal(l1Hafs.percentagesSum, 100);

  const l1Warsh = analyzeCorpusLevel1WithConfig(madaniCorpus, DEFAULT_LEVEL1_CONFIG);
  const canonWarsh = analyzeCorpusVerseEndings(madaniCorpus);
  assert.equal(l1Warsh.totalVerses, 6214);
  assert.equal(l1Warsh.totalUnclassified, 0);
  assert.equal(l1Warsh.totalCategories, canonWarsh.totalRawiyCategories);
  assert.equal(l1Warsh.percentagesSum, 100);
});

test('rawiy_with_prev solves core problem: separates ـون / ـين / ـان while preserving 100% conservation', () => {
  const prevPreset = BUILT_IN_LEVEL1_PRESETS.find(p => p.id === 'preset_rawiy_prev_segment')!.config;
  const cmp = compareLevel1Standards(kufiCorpus, DEFAULT_LEVEL1_CONFIG, prevPreset);

  assert.equal(cmp.totalVerses, 6236);
  assert.ok(cmp.configBCategoriesCount > cmp.configACategoriesCount, 'Sub-segmentation increases category resolution');

  const noonRow = cmp.splitBreakdown.find(r => r.categoryA === 'ن');
  assert.ok(noonRow, 'Rawiy ن exists');
  const subKeys = noonRow.splitsInto.map(s => s.categoryB);
  assert.ok(subKeys.some(k => k.includes('ـُون')), `Expected ـُون inside ن splits, got ${subKeys.join(', ')}`);
  assert.ok(subKeys.some(k => k.includes('ـِين')), `Expected ـِين inside ن splits, got ${subKeys.join(', ')}`);
  assert.ok(subKeys.some(k => k.includes('ـَان')), `Expected ـَان inside ن splits, got ${subKeys.join(', ')}`);

  const splitSum = noonRow.splitsInto.reduce((acc, s) => acc + s.count, 0);
  assert.equal(splitSum, noonRow.countA, 'All ayahs under ن are conserved across splits without loss');
});

test('All 8 grouping criteria run cleanly with 100% conservation and zero dropped singletons on Hafs & Warsh', () => {
  const criteria: Level1GroupingCriterion[] = [
    'rawiy',
    'rawiy_with_prev',
    'last_2_chars',
    'last_3_chars',
    'last_4_chars',
    'full_word_ending',
    'phonetic_ending',
    'custom'
  ];

  for (const gc of criteria) {
    const cfg = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
    cfg.groupingCriterion = gc;
    if (gc === 'last_2_chars' || gc === 'last_3_chars' || gc === 'last_4_chars' || gc === 'full_word_ending') {
      cfg.normalization.collapseMaddAndLeen = false;
    }

    const resHafs = analyzeCorpusLevel1WithConfig(kufiCorpus, cfg);
    assert.equal(resHafs.totalVerses, 6236, `Criterion ${gc} Hafs verse count`);
    assert.equal(resHafs.totalUnclassified, 0, `Criterion ${gc} Hafs zero unclassified`);
    const sumHafs = resHafs.categories.reduce((acc, c) => acc + c.count, 0);
    assert.equal(sumHafs, 6236, `Criterion ${gc} Hafs category sum`);
    assert.equal(resHafs.percentagesSum, 100, `Criterion ${gc} Hafs exact pct sum`);
    assert.ok(resHafs.categories.some(c => c.count === 1) || gc === 'rawiy', `Singleton categories preserved for ${gc}`);

    const resWarsh = analyzeCorpusLevel1WithConfig(madaniCorpus, cfg);
    assert.equal(resWarsh.totalVerses, 6214, `Criterion ${gc} Warsh verse count`);
    assert.equal(resWarsh.totalUnclassified, 0, `Criterion ${gc} Warsh zero unclassified`);
    assert.equal(resWarsh.categories.reduce((acc, c) => acc + c.count, 0), 6214);
  }
});

test('Orthographic vs Phonological strict separation on edge cases (عٓسٓقٓ, تَعُولُوا۟)', () => {
  const muq = 'عٓسٓقٓ';
  const fariqah = 'ذَٰلِكَ أَدْنَىٰٓ أَلَّا تَعُولُوا۟';

  const phonCfg = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  const orthoCfg: Level1StandardConfig = {
    ...cloneLevel1Config(DEFAULT_LEVEL1_CONFIG),
    groupingCriterion: 'last_2_chars',
    normalization: {
      ...DEFAULT_LEVEL1_CONFIG.normalization,
      collapseMaddAndLeen: false
    }
  };

  const pMuq = classifyLevel1VerseEnding(muq, phonCfg);
  const oMuq = classifyLevel1VerseEnding(muq, orthoCfg);
  assert.equal(pMuq.basisType, 'phonological');
  assert.equal(pMuq.key, 'ف');
  assert.equal(oMuq.basisType, 'orthographic');
  assert.equal(oMuq.key, 'ـسق');

  const pFariqah = classifyLevel1VerseEnding(fariqah, phonCfg);
  const oFariqah = classifyLevel1VerseEnding(fariqah, orthoCfg);
  assert.equal(pFariqah.key, 'و');
  assert.equal(oFariqah.key, 'ـوا');
});

test('Every single one of the 6 diacritics toggles independently changes classification', () => {
  // Base orthographic config where all diacritic flags visibly operate
  const baseOrtho: Level1StandardConfig = {
    groupingCriterion: 'last_2_chars',
    diacritics: {
      ignoreDiacritics: true,
      preserveShortVowels: false,
      preserveMadd: true,
      preserveSukun: false,
      preserveShaddah: false,
      preserveTanween: false
    },
    normalization: {
      unifyTaaMarbutah: false,
      unifyAlifMaqsurah: false,
      normalizeTanweenFathAlif: false,
      stripAttachedPronouns: false,
      collapseMaddAndLeen: false,
      flattenShaddah: false
    },
    granularity: 'broad',
    customParams: {
      basis: 'phonological',
      charCount: 2,
      includePrevSegment: true,
      includeFinalHarakah: false
    }
  };

  const baseCount = analyzeCorpusLevel1WithConfig(kufiCorpus, baseOrtho).totalCategories;

  // 1. Toggle ignoreDiacritics OFF -> final vowel marks differentiate (العالمينَ vs ...)
  const c1 = cloneLevel1Config(baseOrtho);
  c1.diacritics.ignoreDiacritics = false;
  assert.notEqual(analyzeCorpusLevel1WithConfig(kufiCorpus, c1).totalCategories, baseCount, 'ignoreDiacritics toggle changes categories');

  // 2. Toggle preserveShortVowels ON
  const c2 = cloneLevel1Config(baseOrtho);
  c2.diacritics.preserveShortVowels = true;
  assert.notEqual(analyzeCorpusLevel1WithConfig(kufiCorpus, c2).totalCategories, baseCount, 'preserveShortVowels toggle changes categories');

  // 3. Toggle preserveMadd OFF
  const c3 = cloneLevel1Config(baseOrtho);
  c3.diacritics.preserveMadd = false;
  assert.notEqual(analyzeCorpusLevel1WithConfig(kufiCorpus, c3).totalCategories, baseCount, 'preserveMadd toggle changes categories');

  // 4. Toggle preserveSukun ON
  const c4 = cloneLevel1Config(baseOrtho);
  c4.diacritics.preserveSukun = true;
  assert.notEqual(analyzeCorpusLevel1WithConfig(kufiCorpus, c4).totalCategories, baseCount, 'preserveSukun toggle changes categories');

  // 5. Toggle preserveShaddah ON
  const c5 = cloneLevel1Config(baseOrtho);
  c5.diacritics.preserveShaddah = true;
  assert.notEqual(analyzeCorpusLevel1WithConfig(kufiCorpus, c5).totalCategories, baseCount, 'preserveShaddah toggle changes categories');

  // 6. Toggle preserveTanween ON
  const c6 = cloneLevel1Config(baseOrtho);
  c6.diacritics.preserveTanween = true;
  assert.notEqual(analyzeCorpusLevel1WithConfig(kufiCorpus, c6).totalCategories, baseCount, 'preserveTanween toggle changes categories');
});

test('Every single one of the 6 normalization rules independently changes classification accurately', () => {
  // 1. unifyTaaMarbutah: Surah 101 (القارعة) separates ة when false vs merges into ه when true
  const qariah = kufiCorpus.find(s => s.number === 101)!;
  const cTaaOn = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  const cTaaOff = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  cTaaOff.normalization.unifyTaaMarbutah = false;
  assert.equal(analyzeSurahLevel1WithConfig(qariah, cTaaOn).categories.some(c => c.key === 'ه'), true);
  assert.equal(analyzeSurahLevel1WithConfig(qariah, cTaaOff).categories.some(c => c.key === 'ة'), true);

  // 2. unifyAlifMaqsurah: Surah 87 (الأعلى) has ى when false vs ا when true
  const ala = kufiCorpus.find(s => s.number === 87)!;
  const cMaqOn = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  const cMaqOff = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  cMaqOff.normalization.unifyAlifMaqsurah = false;
  assert.equal(analyzeSurahLevel1WithConfig(ala, cMaqOn).categories.some(c => c.key === 'ى'), false);
  assert.equal(analyzeSurahLevel1WithConfig(ala, cMaqOff).categories.some(c => c.key === 'ى'), true);

  // 3. normalizeTanweenFathAlif: 100 (العاديات ضبحًا) splits tanween fath when false vs ا when true
  const adiyat = kufiCorpus.find(s => s.number === 100)!;
  const cTanOff = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  cTanOff.normalization.normalizeTanweenFathAlif = false;
  const adiyatRes = analyzeSurahLevel1WithConfig(adiyat, cTanOff);
  assert.ok(adiyatRes.categories.some(c => c.key.includes('ًا')), 'Tanween fath preserved when normalization off');

  // 4. stripAttachedPronouns: Surah 91 (الشمس) all 15 stems end in Alif (e.g. ضُحَا/عُقْبَا) -> splits under phonetic_ending, and Surah 99 (الزلزلة) splits under rawiy
  const shams = kufiCorpus.find(s => s.number === 91)!;
  const cProOff = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[3].config);
  const cProOn = cloneLevel1Config(cProOff);
  cProOn.normalization.stripAttachedPronouns = true;
  assert.notEqual(
    analyzeSurahLevel1WithConfig(shams, cProOff).categories.length,
    analyzeSurahLevel1WithConfig(shams, cProOn).categories.length,
    'Stripping attached pronouns reveals distinct stem onsets in Surah Ash-Shams'
  );
  const zalzalah = kufiCorpus.find(s => s.number === 99)!;
  const cRawiyOff = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  const cRawiyOn = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  cRawiyOn.normalization.stripAttachedPronouns = true;
  assert.notDeepEqual(
    analyzeSurahLevel1WithConfig(zalzalah, cRawiyOff).categories.map(c => c.key).sort(),
    analyzeSurahLevel1WithConfig(zalzalah, cRawiyOn).categories.map(c => c.key).sort(),
    'Stripping attached pronouns changes Rawiy distribution in Surah Az-Zalzalah'
  );

  // 5. collapseMaddAndLeen: on phonetic_ending merges vs keeps madd/leen distinct
  const cPhon = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[1].config);
  cPhon.groupingCriterion = 'phonetic_ending';
  const cPhonCollapsed = cloneLevel1Config(cPhon);
  cPhonCollapsed.normalization.collapseMaddAndLeen = true;
  assert.ok(
    analyzeCorpusLevel1WithConfig(kufiCorpus, cPhon).totalCategories >
      analyzeCorpusLevel1WithConfig(kufiCorpus, cPhonCollapsed).totalCategories,
    'Collapsing madd and leen reduces category count cleanly'
  );

  // 6. flattenShaddah: with preserveShaddah=true, toggling flattenShaddah alters shaddah categories
  const cShKeep = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  cShKeep.diacritics.preserveShaddah = true;
  cShKeep.normalization.flattenShaddah = false;
  const cShFlat = cloneLevel1Config(cShKeep);
  cShFlat.normalization.flattenShaddah = true;
  assert.ok(
    analyzeCorpusLevel1WithConfig(kufiCorpus, cShKeep).totalCategories >
      analyzeCorpusLevel1WithConfig(kufiCorpus, cShFlat).totalCategories,
    'Flattening shaddah merges doubled consonants cleanly'
  );
});

test('Level 1 Similarity Matrix reacts immediately to active config and stays normalized [0..100]', () => {
  const simDefault = computeLevel1SimilarityMatrix(kufiCorpus, DEFAULT_LEVEL1_CONFIG);
  const simPrev = computeLevel1SimilarityMatrix(
    kufiCorpus,
    BUILT_IN_LEVEL1_PRESETS.find(p => p.id === 'preset_rawiy_prev_segment')!.config
  );

  assert.equal(simDefault.matrix.length, 114);
  assert.equal(simDefault.matrix[0][0], 100);
  assert.notEqual(simDefault.configHash, simPrev.configHash);

  // Surah 1 (Al-Fatihah: 4 ـِين, 3 ـِيم) vs Surah 109 (Al-Kafirun: mostly ـُون)
  // Under rawiy ('ن' vs 'م'), similarity between 1 and 109 is higher because ـِين and ـُون both become 'ن',
  // whereas under rawiy_with_prev, ـِين and ـُون separate!
  const s1vs109Rawiy = simDefault.matrix[0][108];
  const s1vs109Prev = simPrev.matrix[0][108];
  assert.notEqual(s1vs109Rawiy, s1vs109Prev, 'Similarity responds immediately to Level 1 grouping criterion');
});

test('Filter modal helper & custom profile hash reproducibility work accurately', () => {
  const prevCfg = BUILT_IN_LEVEL1_PRESETS.find(p => p.id === 'preset_rawiy_prev_segment')!.config;
  const fatihah = kufiCorpus[0];
  const resAll = filterAyahsByLevel1Category(fatihah.ayahs, prevCfg, 'ـِين');
  assert.equal(resAll.matchedAyahs.length, 4, 'Fatihah has 4 ayahs ending in ـِين');

  const custom = createCustomLevel1Profile('معيار تجريبي', 'وصف', prevCfg);
  assert.equal(custom.hash, getLevel1ConfigHash(prevCfg));
});

test('Level 2 remains 100% invariant (145 Hafs / 140 Warsh)', () => {
  assert.equal(analyzeCorpusVerseEndings(kufiCorpus).totalCategories, 145);
  assert.equal(analyzeCorpusVerseEndings(madaniCorpus).totalCategories, 140);
  assert.equal(classifyVerseEnding('عٓسٓقٓ').pattern, 'ـَاف');
});
