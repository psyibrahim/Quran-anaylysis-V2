import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { QuranSurahCorpus } from '../src/types';
import {
  BUILT_IN_LEVEL1_PRESETS,
  DEFAULT_LEVEL1_CONFIG,
  Level1DiacriticsConfig,
  Level1GroupingCriterion,
  Level1StandardConfig
} from '../src/types/verseEndingsStandards';
import {
  analyzeCorpusLevel1WithConfig,
  analyzeSurahLevel1WithConfig,
  classifyLevel1VerseEnding,
  cloneLevel1Config,
  computeLevel1SimilarityMatrix,
  extractVerseEndingFeatures,
  filterAyahsByLevel1Category,
  resolveEffectiveLevel1Rules
} from '../src/utils/verseEndingsLevel1Engine';
import { analyzeCorpusVerseEndings } from '../src/utils/verseEndings';

const ROOT = process.cwd();
const kufiCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/quranCorpus.json'), 'utf8')
) as QuranSurahCorpus[];
const madaniCorpus = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
) as QuranSurahCorpus[];

test('1. Diacritics Precedence: all 64 (2^6) combinations yield 64 distinct outcomes & orthogonal rules', () => {
  const keys: (keyof Level1DiacriticsConfig)[] = [
    'ignoreDiacritics',
    'preserveShortVowels',
    'preserveMadd',
    'preserveSukun',
    'preserveShaddah',
    'preserveTanween'
  ];

  for (const criterion of ['rawiy', 'rawiy_with_prev', 'phonetic_ending', 'last_2_chars'] as const) {
    const signatures = new Set<string>();
    for (let mask = 0; mask < 64; mask++) {
      const cfg = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
      cfg.groupingCriterion = criterion;
      cfg.normalization = {
        unifyTaaMarbutah: false,
        unifyAlifMaqsurah: false,
        normalizeTanweenFathAlif: false,
        stripAttachedPronouns: false,
        collapseMaddAndLeen: false,
        flattenShaddah: false
      };
      keys.forEach((k, i) => {
        cfg.diacritics[k] = Boolean(mask & (1 << i));
      });
      const res = analyzeCorpusLevel1WithConfig(kufiCorpus, cfg);
      signatures.add(res.categories.map(c => `${c.key}:${c.count}`).join('|'));
    }
    assert.equal(signatures.size, 64, `${criterion} must produce 64/64 unique distributions`);
  }

  // ignoreDiacritics controls final harakah while preserveShortVowels controls pre-final/internal short vowels independently
  for (const criterion of ['last_2_chars', 'rawiy_with_prev'] as const) {
    const bothTrue = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
    bothTrue.groupingCriterion = criterion;
    bothTrue.diacritics.ignoreDiacritics = true;
    bothTrue.diacritics.preserveShortVowels = true;
    bothTrue.normalization.collapseMaddAndLeen = false;

    const flippedIgnore = cloneLevel1Config(bothTrue);
    flippedIgnore.diacritics.ignoreDiacritics = false;

    const flippedInternal = cloneLevel1Config(bothTrue);
    flippedInternal.diacritics.preserveShortVowels = false;

    const baseRes = analyzeCorpusLevel1WithConfig(kufiCorpus, bothTrue);
    const ignoreRes = analyzeCorpusLevel1WithConfig(kufiCorpus, flippedIgnore);
    const internalRes = analyzeCorpusLevel1WithConfig(kufiCorpus, flippedInternal);

    assert.notEqual(
      ignoreRes.totalCategories,
      baseRes.totalCategories,
      `${criterion}: ignoreDiacritics remains effective even when preserveShortVowels=true`
    );
    assert.notEqual(
      internalRes.totalCategories,
      baseRes.totalCategories,
      `${criterion}: preserveShortVowels remains effective even when ignoreDiacritics=true`
    );
  }
});

test('2. Contradictory combinations & customParams & detailed_no_merge follow deterministic precedence', () => {
  // Contradiction A: preserveShaddah + flattenShaddah -> flattenShaddah takes explicit precedence
  const shConflict = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[1].config);
  shConflict.diacritics.preserveShaddah = true;
  shConflict.normalization.flattenShaddah = true;
  const rulesA = resolveEffectiveLevel1Rules(shConflict);
  assert.equal(rulesA.effectiveShaddah, false);
  assert.ok(rulesA.conflicts.length >= 1);

  // Shaddah difference is flattened even when preserveShaddah=true if flattenShaddah=true
  assert.equal(
    classifyLevel1VerseEnding('ٱلسَّامِرِىُّ', shConflict).key,
    classifyLevel1VerseEnding('عِبَٰدِى', shConflict).key
  );

  // Contradiction B: preserveTanween + normalizeTanweenFathAlif -> ـًا unifies with ا, ـٌ / ـٍ remain distinct
  const tanConflict = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  tanConflict.diacritics.preserveTanween = true;
  tanConflict.normalization.normalizeTanweenFathAlif = true;
  const rulesB = resolveEffectiveLevel1Rules(tanConflict);
  assert.equal(rulesB.preserveTanweenFathMarker, false);
  assert.equal(rulesB.effectiveTanweenDammKasr, true);
  assert.equal(classifyLevel1VerseEnding('وَكَانَ ٱللَّهُ غَفُورًۭا رَّحِيمًۭا', tanConflict).key, 'ا');
  assert.equal(classifyLevel1VerseEnding('قُلْ هُوَ ٱللَّهُ أَحَدٌ', tanConflict).key, 'دٌ');
  assert.equal(classifyLevel1VerseEnding('خَوْفٍۢ', tanConflict).key, 'فٍ');

  // Contradiction C: custom orthographic + includeFinalHarakah=true must work even if ignoreDiacritics=true
  const customOrthoNoHarakah = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  customOrthoNoHarakah.groupingCriterion = 'custom';
  customOrthoNoHarakah.customParams = {
    basis: 'orthographic',
    charCount: 2,
    includePrevSegment: false,
    includeFinalHarakah: false
  };
  const customOrthoWithHarakah = cloneLevel1Config(customOrthoNoHarakah);
  customOrthoWithHarakah.customParams.includeFinalHarakah = true;
  assert.notEqual(
    classifyLevel1VerseEnding('ٱلْعَٰلَمِينَ', customOrthoWithHarakah).key,
    classifyLevel1VerseEnding('ٱلْعَٰلَمِينَ', customOrthoNoHarakah).key
  );

  // Contradiction D: custom phonological with includePrevSegment=false must NOT include ـُو / ـِي prefix
  const customPhonNoPrev = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
  customPhonNoPrev.groupingCriterion = 'custom';
  customPhonNoPrev.customParams = {
    basis: 'phonological',
    charCount: 2,
    includePrevSegment: false,
    includeFinalHarakah: false
  };
  assert.equal(classifyLevel1VerseEnding('تَعُولُوا۟', customPhonNoPrev).key, 'و');
  assert.equal(classifyLevel1VerseEnding('صَدْرِى', customPhonNoPrev).key, 'ي');

  // detailed_no_merge MUST obey all normalizations and diacritics in both phonological and orthographic modes
  const detPhon = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[3].config);
  const detPhonCount = analyzeCorpusLevel1WithConfig(kufiCorpus, detPhon).totalCategories;
  for (const nk of Object.keys(detPhon.normalization) as (keyof Level1StandardConfig['normalization'])[]) {
    const toggled = cloneLevel1Config(detPhon);
    toggled.normalization[nk] = !toggled.normalization[nk];
    assert.notEqual(
      analyzeCorpusLevel1WithConfig(kufiCorpus, toggled).totalCategories,
      detPhonCount,
      `detailed_no_merge (phonological) must obey normalization.${nk}`
    );
  }

  const detOrtho = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[2].config);
  detOrtho.granularity = 'detailed_no_merge';
  const detOrthoCount = analyzeCorpusLevel1WithConfig(kufiCorpus, detOrtho).totalCategories;
  const detOrthoIgn = cloneLevel1Config(detOrtho);
  detOrthoIgn.diacritics.ignoreDiacritics = false;
  assert.notEqual(analyzeCorpusLevel1WithConfig(kufiCorpus, detOrthoIgn).totalCategories, detOrthoCount);
  const detOrthoTaa = cloneLevel1Config(detOrtho);
  detOrthoTaa.normalization.unifyTaaMarbutah = true;
  assert.notEqual(analyzeCorpusLevel1WithConfig(kufiCorpus, detOrthoTaa).totalCategories, detOrthoCount);
});

test('3. stripAttachedPronouns: zero false positives on radical endings / Haa al-Sakt / Tanween, accurate true positives', () => {
  // Known false positives from prior bug audit (must NOT detect attached pronoun)
  const nonPronounCases = [
    kufiCorpus[17].ayahs[1].textUthmani,  // 18:2 حَسَنًۭا
    kufiCorpus[17].ayahs[104].textUthmani, // 18:105 وَزْنًۭا
    kufiCorpus[24].ayahs[68].textUthmani,  // 25:69 مُهَانًا
    kufiCorpus[24].ayahs[72].textUthmani,  // 25:73 وَعُمْيَانًۭا
    kufiCorpus[32].ayahs[9].textUthmani,   // 33:10 ٱلظُّنُونَا۠
    kufiCorpus[69].ayahs[8].textUthmani,   // 70:9 كَٱلْعِهْنِ
    kufiCorpus[16].ayahs[37].textUthmani,  // 17:38 مَكْرُوهًۭا
    kufiCorpus[32].ayahs[68].textUthmani,  // 33:69 وَجِيهًۭا
    kufiCorpus[68].ayahs[18].textUthmani,  // 69:19 كِتَٰبِيَهْ (Haa al-Sakt)
    kufiCorpus[68].ayahs[27].textUthmani,  // 69:28 مَالِيَهْ (Haa al-Sakt)
    madaniCorpus[68].ayahs[27].textUthmani, // Warsh 69:28 مَالِيَهۖ (Haa al-Sakt without sukun sign)
    kufiCorpus[100].ayahs[9].textUthmani,  // 101:10 هِيَهْ
    madaniCorpus[95].ayahs[14].textUthmani, // Warsh 96:15 يَنتَهِ
    madaniCorpus[19].ayahs[25].textUthmani, // Warsh 20:26 لِّسَانِے (root ن + ي)
    madaniCorpus[19].ayahs[38].textUthmani, // Warsh 20:39 عَيْنِيَ
    kufiCorpus[111].ayahs[0].textUthmani   // 112:1 قُلْ هُوَ ٱللَّهُ أَحَدٌ (not ة/ه)
  ];

  for (const txt of nonPronounCases) {
    const feat = extractVerseEndingFeatures(txt);
    assert.equal(feat.orthographic.attachedPronoun, null, `Must NOT strip pronoun from ${feat.rawLastWord}`);
  }

  // Genuine attached pronouns (must detect cleanly)
  const pronounCases: [string, string][] = [
    [kufiCorpus[78].ayahs[26].textUthmani, 'ـها'], // 79:27 بَنَىٰهَا
    [kufiCorpus[90].ayahs[0].textUthmani, 'ـها'],  // 91:1 وَضُحَىٰهَا
    [kufiCorpus[46].ayahs[0].textUthmani, 'ـهم'],  // 47:1 أَعْمَٰلَهُمْ
    [kufiCorpus[46].ayahs[6].textUthmani, 'ـكم'],  // 47:7 أَقْدَامَكُمْ
    [kufiCorpus[97].ayahs[7].textUthmani, 'ـه'],   // 98:8 رَبَّهُۥ
    [kufiCorpus[98].ayahs[6].textUthmani, 'ـه'],   // 99:7 يَرَهُۥ
    [kufiCorpus[69].ayahs[10].textUthmani, 'ـه'],  // 70:11 بِبَنِيهِ
    [madaniCorpus[46].ayahs[9].textUthmani, 'ـهم'], // Warsh 47:10 أَعْمَٰلَهُمُۥٓۖ
    [madaniCorpus[46].ayahs[22].textUthmani, 'ـكم'] // Warsh 47:23 أَرْحَامَكُمُۥٓۖ
  ];

  for (const [txt, expectedSuffix] of pronounCases) {
    const feat = extractVerseEndingFeatures(txt);
    assert.equal(
      feat.orthographic.attachedPronoun?.suffix,
      expectedSuffix,
      `Expected ${expectedSuffix} on ${feat.rawLastWord}`
    );
  }

  // 69:19 كِتَٰبِيَهْ under rawiy_with_prev must output ـَهْ with subKey ـيَهْ (never malformed ـيِه)
  const kitabiyah = classifyLevel1VerseEnding(
    kufiCorpus[68].ayahs[18].textUthmani,
    BUILT_IN_LEVEL1_PRESETS[1].config
  );
  assert.equal(kitabiyah.key, 'ـَهْ');
  assert.equal(kitabiyah.subKey, 'ـيَهْ');
});

test('4. Dual-stream accuracy: dotless ى=Yaa, Warsh ي=Alif, ة, Muqattaat, Alif Fariqah, zero double-Alif', () => {
  const prevCfg = BUILT_IN_LEVEL1_PRESETS[1].config;
  const orthoCfg = BUILT_IN_LEVEL1_PRESETS[2].config;

  // Dotless Uthmani ى pronounced Yaa (20:25 صَدْرِى, 20:88 فَنَسِىَ, 20:85 ٱلسَّامِرِىُّ, 89:29 عِبَٰدِى)
  for (const txt of [
    kufiCorpus[19].ayahs[24].textUthmani,
    kufiCorpus[19].ayahs[87].textUthmani,
    kufiCorpus[88].ayahs[28].textUthmani
  ]) {
    const ph = classifyLevel1VerseEnding(txt, prevCfg);
    assert.equal(ph.canonicalRawiy, 'ي');
    assert.equal(ph.key, 'ـِي', `Dotless Yaa ${ph.lastWord} must be ـِي, got ${ph.key}`);
  }
  const samiriyy = classifyLevel1VerseEnding(kufiCorpus[19].ayahs[84].textUthmani, prevCfg);
  assert.equal(samiriyy.key, 'ـِيّ');

  // Warsh 87:1 اَ۬لَاعْلَي: phonological is Alif Maqsurah, orthographic preserves ي
  const warshAla1 = madaniCorpus[86].ayahs[0].textUthmani;
  const warshAlaPh = classifyLevel1VerseEnding(warshAla1, prevCfg);
  const warshAlaOr = classifyLevel1VerseEnding(warshAla1, orthoCfg);
  assert.equal(warshAlaPh.canonicalRawiy, 'ا');
  assert.equal(warshAlaOr.key, 'ـلي');

  // Taa Marbutah (101:1 ٱلْقَارِعَةُ -> ـَة/ـَه, NEVER ـَاه)
  const qariahPh = classifyLevel1VerseEnding(kufiCorpus[100].ayahs[0].textUthmani, prevCfg);
  assert.equal(qariahPh.key, 'ـَه');

  // Muqattaat spoken phonology vs orthographic slices
  assert.equal(classifyLevel1VerseEnding('الٓمٓ', prevCfg).key, 'ـِيم');
  assert.equal(classifyLevel1VerseEnding('حمٓ', prevCfg).key, 'ـِيم');
  assert.equal(classifyLevel1VerseEnding('يسٓ', prevCfg).key, 'ـِين');
  assert.equal(classifyLevel1VerseEnding('نٓ', prevCfg).key, 'ـُون');
  assert.equal(classifyLevel1VerseEnding('طه', prevCfg).key, 'ـَا');
  assert.equal(classifyLevel1VerseEnding('عٓسٓقٓ', prevCfg).key, 'ـَاف');
  assert.equal(classifyLevel1VerseEnding('الٓمٓ', orthoCfg).key, 'ـلٓمٓ');
  const orthoNoMadd = cloneLevel1Config(orthoCfg);
  orthoNoMadd.diacritics.preserveMadd = false;
  assert.equal(classifyLevel1VerseEnding('الٓمٓ', orthoNoMadd).key, 'ـلم');

  // Alif Fariqah vs Tanween Fath after Waw
  const taulu = 'ذَٰلِكَ أَدْنَىٰٓ أَلَّا تَعُولُوا۟';
  const huzuwa = kufiCorpus[17].ayahs[55].textUthmani; // 18:56 هُزُوًۭا
  assert.equal(classifyLevel1VerseEnding(taulu, prevCfg).key, 'ـُو');
  assert.equal(classifyLevel1VerseEnding(taulu, orthoCfg).key, 'ـوا');
  assert.equal(classifyLevel1VerseEnding(huzuwa, prevCfg).canonicalRawiy, 'ا');
  assert.equal(classifyLevel1VerseEnding(huzuwa, prevCfg).key, 'ـَا');

  // Phonetic ending depends on pausal phonology, not written letter count (unlike last_2/3/4_chars)
  const phonCfg = cloneLevel1Config(prevCfg);
  phonCfg.groupingCriterion = 'phonetic_ending';
  const c2 = cloneLevel1Config(orthoCfg);
  c2.groupingCriterion = 'last_2_chars';
  const c4 = cloneLevel1Config(orthoCfg);
  c4.groupingCriterion = 'last_4_chars';
  assert.equal(
    classifyLevel1VerseEnding('ٱلْعَٰلَمِينَ', phonCfg).key,
    classifyLevel1VerseEnding('ٱلْمُسْتَقِيمَ', phonCfg).key === 'ـِيم'
      ? classifyLevel1VerseEnding('ٱلْعَٰلَمِينَ', phonCfg).key
      : 'never'
  );
  // 4-char vs 2-char slice length difference on longer vs shorter words
  assert.notEqual(
    classifyLevel1VerseEnding('عَلِيمٌ', c4).key,
    classifyLevel1VerseEnding('ٱلْعَظِيمِ', c4).key
  );
  assert.equal(
    classifyLevel1VerseEnding('عَلِيمٌ', c2).key,
    classifyLevel1VerseEnding('ٱلْعَظِيمِ', c2).key
  );

  // Zero malformed double Alif (ـَاا / ـَااً / اً) across ALL 6,236 Hafs + 6,214 Warsh ayahs under every preset
  for (const corpus of [kufiCorpus, madaniCorpus]) {
    for (const preset of BUILT_IN_LEVEL1_PRESETS) {
      for (const s of corpus) {
        for (const a of s.ayahs) {
          const r = classifyLevel1VerseEnding(a.textUthmani || '', preset.config);
          assert.ok(!r.key.includes('َاا'), `Malformed ـَاا on ${s.number}:${a.numberInSurah}`);
          assert.ok(!r.key.includes('اً'), `Malformed اً on ${s.number}:${a.numberInSurah}`);
        }
      }
    }
  }
});

test('5. Four-quadrant Madd/Leen collapse & consonantal Waw/Yaa guard', () => {
  const mkCfg = (preserveMadd: boolean, collapseMaddAndLeen: boolean): Level1StandardConfig => ({
    groupingCriterion: 'rawiy_with_prev',
    diacritics: {
      ignoreDiacritics: true,
      preserveShortVowels: true,
      preserveMadd,
      preserveSukun: true,
      preserveShaddah: true,
      preserveTanween: false
    },
    normalization: {
      unifyTaaMarbutah: true,
      unifyAlifMaqsurah: true,
      normalizeTanweenFathAlif: true,
      stripAttachedPronouns: false,
      collapseMaddAndLeen,
      flattenShaddah: false
    },
    granularity: 'broad',
    customParams: { basis: 'phonological', charCount: 2, includePrevSegment: true, includeFinalHarakah: false }
  });

  // 1) full_distinct (preserveMadd=true, collapse=false): 5 weak segments distinct
  const q1 = mkCfg(true, false);
  assert.equal(classifyLevel1VerseEnding('يُؤْمِنُونَ', q1).key, 'ـُون');
  assert.equal(classifyLevel1VerseEnding('خَوْفٍ', q1).key, 'ـَوْف');
  assert.equal(classifyLevel1VerseEnding('ٱلرَّحِيمِ', q1).key, 'ـِيم');
  assert.equal(classifyLevel1VerseEnding('قُرَيْشٍ', q1).key, 'ـَيْش');
  assert.equal(classifyLevel1VerseEnding('عِقَابِ', q1).key, 'ـَاب');

  // 2) leen_merged_to_madd (preserveMadd=true, collapse=true): Leen merges homorganically into Madd
  const q2 = mkCfg(true, true);
  assert.equal(classifyLevel1VerseEnding('خَوْفٍ', q2).key, 'ـُوف');
  assert.equal(classifyLevel1VerseEnding('قُرَيْشٍ', q2).key, 'ـِيش');
  assert.equal(classifyLevel1VerseEnding('يُؤْمِنُونَ', q2).key, 'ـُون');
  assert.equal(classifyLevel1VerseEnding('عِقَابِ', q2).key, 'ـَاب');

  // 3) madd_unmarked_leen_distinct (preserveMadd=false, collapse=false)
  const q3 = mkCfg(false, false);
  assert.equal(classifyLevel1VerseEnding('يُؤْمِنُونَ', q3).key, 'ـون');
  assert.equal(classifyLevel1VerseEnding('خَوْفٍ', q3).key, 'ـو(لين)ف');
  assert.equal(classifyLevel1VerseEnding('قُرَيْشٍ', q3).key, 'ـي(لين)ش');

  // 4) all_collapsed (preserveMadd=false, collapse=true): all 5 weak segments merge to ـ[مد] without merging with short vowels
  const q4 = mkCfg(false, true);
  assert.equal(classifyLevel1VerseEnding('عِقَابِ', q4).key, 'ـ[مد]ب');
  assert.equal(classifyLevel1VerseEnding('مُصِيبٍ', q4).key, 'ـ[مد]ب');
  assert.notEqual(
    classifyLevel1VerseEnding('عِقَابِ', q4).key,
    classifyLevel1VerseEnding('كَسَبَ', q4).key
  );

  // Orthographic collapse must NOT collapse consonantal vocalized و (18:56 هُزُوًۭا) into ـ[مد]
  const orthoCollapse = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[2].config);
  orthoCollapse.normalization.collapseMaddAndLeen = true;
  assert.ok(!classifyLevel1VerseEnding(kufiCorpus[17].ayahs[55].textUthmani, orthoCollapse).key.includes('[مد]'));
});

test('6. Similarity Matrix: zero broad-vs-subdivided drift, zero double counting, symmetry & bounds', () => {
  for (const criterion of ['rawiy', 'rawiy_with_prev', 'phonetic_ending', 'last_2_chars'] as const) {
    const broadCfg = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
    broadCfg.groupingCriterion = criterion;
    broadCfg.granularity = 'broad';

    const subCfg = cloneLevel1Config(broadCfg);
    subCfg.granularity = 'subdivided';

    const mBroad = computeLevel1SimilarityMatrix(kufiCorpus, broadCfg);
    const mSub = computeLevel1SimilarityMatrix(kufiCorpus, subCfg);

    assert.deepEqual(
      mBroad.matrix,
      mSub.matrix,
      `${criterion}: display granularity broad vs subdivided must not alter Weighted Jaccard scores`
    );

    for (let i = 0; i < 114; i++) {
      assert.equal(mBroad.matrix[i][i], 100);
      for (let j = i + 1; j < 114; j++) {
        assert.equal(mBroad.matrix[i][j], mBroad.matrix[j][i]);
        assert.ok(!Number.isNaN(mBroad.matrix[i][j]));
        assert.ok(mBroad.matrix[i][j] >= 0 && mBroad.matrix[i][j] <= 100);
      }
    }
  }

  // detailed_no_merge responds genuinely to normalization changes in the similarity matrix
  const detA = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[3].config);
  const detB = cloneLevel1Config(detA);
  detB.normalization.unifyTaaMarbutah = true;
  detB.normalization.normalizeTanweenFathAlif = true;
  const matA = computeLevel1SimilarityMatrix(kufiCorpus, detA);
  const matB = computeLevel1SimilarityMatrix(kufiCorpus, detB);
  assert.notDeepEqual(matA.matrix, matB.matrix);
});

test('7. Full Corpus Data Integrity: 6,236 Hafs / 6,214 Warsh, zero lost/duplicated ayahs, Level 2 invariant', () => {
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
    for (const gran of ['broad', 'subdivided', 'detailed_no_merge'] as const) {
      const cfg = cloneLevel1Config(DEFAULT_LEVEL1_CONFIG);
      cfg.groupingCriterion = gc;
      cfg.granularity = gran;
      cfg.diacritics.ignoreDiacritics = false;
      cfg.diacritics.preserveShortVowels = true;
      cfg.normalization.stripAttachedPronouns = true;

      for (const [label, corpus, expected] of [
        ['Hafs', kufiCorpus, 6236],
        ['Warsh', madaniCorpus, 6214]
      ] as const) {
        let totalFromSurahs = 0;
        for (const surah of corpus) {
          const sa = analyzeSurahLevel1WithConfig(surah, cfg);
          assert.equal(sa.totalClassified + sa.totalUnclassified, surah.ayahs.length);
          assert.equal(sa.totalUnclassified, 0);
          const catSum = sa.categories.reduce((acc, c) => acc + c.count, 0);
          assert.equal(catSum, surah.ayahs.length, `${label} S${surah.number} ${gc}/${gran} conservation`);
          totalFromSurahs += catSum;

          // Verify filterAyahsByLevel1Category matches dominant category count exactly
          const modalRes = filterAyahsByLevel1Category(surah.ayahs, cfg, sa.dominantKey);
          assert.equal(modalRes.matchedAyahs.length, sa.dominantCount);
        }
        assert.equal(totalFromSurahs, expected, `${label} total ayahs under ${gc}/${gran}`);
      }
    }
  }

  // Independent Level 2 check untouched
  assert.equal(analyzeCorpusVerseEndings(kufiCorpus).totalCategories, 145);
  assert.equal(analyzeCorpusVerseEndings(madaniCorpus).totalCategories, 140);
});
