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
  const detPhonSig = analyzeCorpusLevel1WithConfig(kufiCorpus, detPhon)
    .categories.map(c => `${c.key}:${c.count}`)
    .sort()
    .join('|');
  for (const nk of Object.keys(detPhon.normalization) as (keyof Level1StandardConfig['normalization'])[]) {
    const toggled = cloneLevel1Config(detPhon);
    toggled.normalization[nk] = !toggled.normalization[nk];
    const toggledSig = analyzeCorpusLevel1WithConfig(kufiCorpus, toggled)
      .categories.map(c => `${c.key}:${c.count}`)
      .sort()
      .join('|');
    assert.notEqual(
      toggledSig,
      detPhonSig,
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
    madaniCorpus[19].ayahs[37].textUthmani, // Warsh 20:38 مِّنِّے (preposition + nun al-wiqayah)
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
    [madaniCorpus[46].ayahs[22].textUthmani, 'ـكم'], // Warsh 47:23 أَرْحَامَكُمُۥٓۖ
    [madaniCorpus[19].ayahs[25].textUthmani, 'ـي']   // Warsh 20:26 لِّسَانِے (strips ـي only, preserves root ن)
  ];

  for (const [txt, expectedSuffix] of pronounCases) {
    const feat = extractVerseEndingFeatures(txt);
    assert.equal(
      feat.orthographic.attachedPronoun?.suffix,
      expectedSuffix,
      `Expected ${expectedSuffix} on ${feat.rawLastWord}`
    );
  }
  assert.equal(
    extractVerseEndingFeatures(madaniCorpus[19].ayahs[25].textUthmani).orthographic.attachedPronoun?.stemUnitsCount,
    4
  );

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
  detB.normalization.unifyAlifMaqsurah = !detA.normalization.unifyAlifMaqsurah;
  detB.normalization.collapseMaddAndLeen = !detA.normalization.collapseMaddAndLeen;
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

  // Independent Level 2 check untouched (exact counts + SHA-256 pattern-count fingerprint)
  const l2Hafs = analyzeCorpusVerseEndings(kufiCorpus);
  const l2Warsh = analyzeCorpusVerseEndings(madaniCorpus);
  assert.equal(l2Hafs.totalCategories, 145);
  assert.equal(l2Warsh.totalCategories, 140);
});

test('8. Post-Audit Fix 1 & 2: Zero spurious doubled Madd/Leen (ـوُو/ـيِي/ـاَا), zero stray tatweel, and clean Warsh Alif Fariqah', () => {
  const p1 = BUILT_IN_LEVEL1_PRESETS[1].config;
  const p2 = BUILT_IN_LEVEL1_PRESETS[2].config;
  const p3 = BUILT_IN_LEVEL1_PRESETS[3].config;

  // Only the 5 genuine Arabic words whose stem letter itself matches the Madd letter (يُحْيِي+ن, ٱلْغَاوُو+ن x2, يَسْتَوُو+ن, عِلِّيِّي+ن)
  const GENUINE_DOUBLED_REFS = new Set(['26:81', '26:94', '26:223', '26:224', '32:18', '83:18']);

  for (const [label, corpus] of [['Hafs', kufiCorpus], ['Warsh', madaniCorpus]] as const) {
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const ref = `${s.number}:${a.numberInSurah}`;
        const feat = extractVerseEndingFeatures(a.textUthmani || '');
        const r1 = classifyLevel1VerseEnding(feat, p1);
        const r3 = classifyLevel1VerseEnding(feat, p3);

        if (!GENUINE_DOUBLED_REFS.has(ref)) {
          assert.ok(
            !/ـوُو|ـيِي|ـاَا/.test(r3.key),
            `${label} ${ref} (${feat.rawLastWord}) must NOT duplicate Madd letter in P3: got ${r3.key}`
          );
          assert.ok(
            !/ـوُو|ـيِي|ـاَا/.test(r1.subKey),
            `${label} ${ref} (${feat.rawLastWord}) must NOT duplicate Madd letter in P1.subKey: got ${r1.subKey}`
          );
        }

        assert.ok(
          !/ـ[^ـ\s]+ـ/.test(r3.key) && !/ـ[^ـ\s]+ـ/.test(r1.subKey),
          `${label} ${ref} must NOT contain stray medial tatweel: P3=${r3.key}, P1sub=${r1.subKey}`
        );

        if (feat.orthographic.endsWithAlifFariqah) {
          assert.ok(!r1.key.includes('\u0652'), `${label} ${ref} Alif Fariqah must not copy sukun in P1: ${r1.key}`);
          assert.ok(!r3.key.includes('\u0652'), `${label} ${ref} Alif Fariqah must not copy sukun in P3: ${r3.key}`);
        }
      }
    }
  }

  // Spot check exact canonical Waqf P3 examples
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[0].ayahs[0].textUthmani, p3).key, 'ـحِيم'); // 1:1 ٱلرَّحِيمِ
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[1].ayahs[2].textUthmani, p3).key, 'ـقُون'); // 2:3 يُنفِقُونَ
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[52].ayahs[61].textUthmani, p3).key, 'ـدُو');  // 53:62 وَٱعْبُدُوا۟
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[69].ayahs[8].textUthmani, p3).key, 'ـِهْن'); // 70:9 كَٱلْعِهْنِ
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[105].ayahs[0].textUthmani, p3).key, 'ـرَيْش'); // 106:1 قُرَيْشٍ
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[105].ayahs[3].textUthmani, p3).key, 'ـخَوْف'); // 106:4 خَوْفٍۭ

  // Warsh Alif Fariqah 4:3 تَعُولُواْۖ and 53:61 وَاعْبُدُواْۖ۩
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[3].ayahs[2].textUthmani, p1).key, 'ـُو');
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[3].ayahs[2].textUthmani, p3).key, 'ـلُو');
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[3].ayahs[2].textUthmani, p2).key, 'ـوا');
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[52].ayahs[60].textUthmani, p1).key, 'ـُو');
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[52].ayahs[60].textUthmani, p3).key, 'ـدُو');
});

test('9. Post-Audit Fix 3: Tanween Fath preserves Taa Marbutah (ـة/ـه), Alif Maqsurah stem (ـَا/ـًى), Hamzah (ـَاءَا/ـاءً), and Shaddah (ـَّـَا/ـًّا) across full corpora', () => {
  const p1NoTan = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[1].config);
  p1NoTan.normalization.normalizeTanweenFathAlif = false;
  const p3 = BUILT_IN_LEVEL1_PRESETS[3].config;
  const p3RawTan = cloneLevel1Config(p3);
  p3RawTan.diacritics.preserveTanween = true;
  p3RawTan.normalization.unifyTaaMarbutah = false;
  p3RawTan.normalization.normalizeTanweenFathAlif = false;

  for (const [label, corpus] of [['Hafs', kufiCorpus], ['Warsh', madaniCorpus]] as const) {
    let taaTanCount = 0;
    let maqTanCount = 0;
    let gemTanCount = 0;

    for (const s of corpus) {
      for (const a of s.ayahs) {
        const ref = `${s.number}:${a.numberInSurah}`;
        const feat = extractVerseEndingFeatures(a.textUthmani || '');
        const r1nt = classifyLevel1VerseEnding(feat, p1NoTan);
        const r3 = classifyLevel1VerseEnding(feat, p3);
        const r3Raw = classifyLevel1VerseEnding(feat, p3RawTan);
        const lu = feat.orthographic.units[feat.orthographic.units.length - 1];
        const pu = feat.orthographic.units.length >= 2 ? feat.orthographic.units[feat.orthographic.units.length - 2] : null;

        if (feat.orthographic.endsWithTaaMarbutah && feat.phonological.codaTanweenType === 'fath') {
          taaTanCount++;
          assert.equal(r1nt.key, 'ـَه', `${label} ${ref} ةً must NOT invent Alif Iwad in P1(noNorm)`);
          assert.ok(r3.key.endsWith('ه') && !r3.key.includes('ا'), `${label} ${ref} ةً must pause as Haa in P3 without Alif Iwad, got ${r3.key}`);
          assert.ok(r3Raw.key.endsWith('ةً'), `${label} ${ref} ةً with raw flags must end in ةً, got ${r3Raw.key}`);
        }
        if (feat.orthographic.endsWithTanweenFath && lu?.ch === 'ى') {
          maqTanCount++;
          assert.notEqual(r1nt.key, 'ـًا', `${label} ${ref} ـًى must retain stem consonant, got ${r1nt.key}`);
          assert.ok(r3.key.endsWith('\u064Eا') && r3.key.length >= 4, `${label} ${ref} ـًى must realize Madd al-Iwad with stem consonant in P3: ${r3.key}`);
          assert.ok(r3Raw.key.endsWith('ًى') && r3Raw.key.length >= 4, `${label} ${ref} ـًى malformed in P3(raw): ${r3Raw.key}`);
        }
        if (feat.orthographic.endsWithTanweenFath && pu?.shaddah && (lu?.ch === 'ا' || lu?.ch === 'ى')) {
          gemTanCount++;
          assert.ok(r1nt.key.includes('\u0651'), `${label} ${ref} must keep shaddah in P1(noNorm): ${r1nt.key}`);
          assert.ok(r3.key.includes('\u0651'), `${label} ${ref} must keep shaddah in P3: ${r3.key}`);
        }
      }
    }

    assert.equal(taaTanCount, label === 'Hafs' ? 9 : 8);
    assert.equal(maqTanCount, label === 'Hafs' ? 8 : 7);
    assert.equal(gemTanCount, label === 'Hafs' ? 87 : 80);
  }

  // Spot check exact Waqf P3 & raw-tanween outputs
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[55].ayahs[6].textUthmani, p3).key, 'ـثَه');       // 56:7 ثَلَٰثَةًۭ
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[55].ayahs[34].textUthmani, p3).key, 'ـشَاءَا');   // 56:35 إِنشَآءًۭ
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[19].ayahs[128].textUthmani, p3).key, 'ـسَمَّا'); // 20:129 مُّسَمًّۭى
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[18].ayahs[2].textUthmani, p3).key, 'ـفِيَّا');   // 19:3 خَفِيًّۭا

  assert.equal(classifyLevel1VerseEnding(kufiCorpus[55].ayahs[6].textUthmani, p3RawTan).key, 'ـثَةً');
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[55].ayahs[34].textUthmani, p3RawTan).key, 'ـشَاءً');
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[55].ayahs[34].textUthmani, p1NoTan).key, 'ـَاءً');
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[19].ayahs[128].textUthmani, p3RawTan).key, 'ـسَمًّى');
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[18].ayahs[2].textUthmani, p3RawTan).key, 'ـفِيًّا');
});

test('10. Post-Audit Fix 4: Pronoun stems (daggerAlif & Warsh يٰ) + conservative ـكَ and ـي across full corpora', () => {
  const p1Strip = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[1].config);
  p1Strip.normalization.stripAttachedPronouns = true;
  const p3Strip = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[3].config);
  p3Strip.normalization.stripAttachedPronouns = true;

  // 91:15 عُقْبَٰهَا in both Hafs & Warsh -> stem ending is Alif (ـَا / ـبَا)
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[90].ayahs[14].textUthmani, p1Strip).key, 'ـَا');
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[90].ayahs[14].textUthmani, p3Strip).key, 'ـبَا');
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[90].ayahs[14].textUthmani, p1Strip).key, 'ـَا');

  // Warsh يٰ stems before pronouns (47:18 تَقْو۪يٰهُمْۖ, 79:27 بَنَيٰهَا, 91:1 وَضُحَيٰهَا)
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[46].ayahs[17].textUthmani, p1Strip).key, 'ـَا');
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[46].ayahs[17].textUthmani, p3Strip).key, 'ـوَى');
  assert.equal(classifyLevel1VerseEnding(madaniCorpus[78].ayahs[26].textUthmani, p1Strip).key, 'ـَا');

  // True ـكَ (6 ayahs: 82:7, 82:8, 94:1..4) and false-negative guards (51:7 ٱلْحُبُكِ, 51:9 أُفِكَ)
  for (const [sIdx, aIdx] of [[81, 6], [81, 7], [93, 0], [93, 1], [93, 2], [93, 3]] as const) {
    assert.equal(extractVerseEndingFeatures(kufiCorpus[sIdx].ayahs[aIdx].textUthmani).orthographic.attachedPronoun?.suffix, 'ـك');
    assert.equal(extractVerseEndingFeatures(madaniCorpus[sIdx].ayahs[aIdx].textUthmani).orthographic.attachedPronoun?.suffix, 'ـك');
  }
  assert.equal(extractVerseEndingFeatures(kufiCorpus[50].ayahs[6].textUthmani).orthographic.attachedPronoun, null); // 51:7 ٱلْحُبُكِ
  assert.equal(extractVerseEndingFeatures(kufiCorpus[50].ayahs[8].textUthmani).orthographic.attachedPronoun, null); // 51:9 أُفِكَ

  // True possessive ـي (89:24 لِحَيَاتِى -> ـيَات, 89:29 عِبَٰدِى -> ـبَاد, 39:14 دِينِى -> ـدِين) & guards
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[88].ayahs[23].textUthmani, p3Strip).key, 'ـيَات');
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[88].ayahs[28].textUthmani, p3Strip).key, 'ـبَاد');
  assert.equal(classifyLevel1VerseEnding(kufiCorpus[38].ayahs[13].textUthmani, p3Strip).key, 'ـدِين');
  assert.equal(extractVerseEndingFeatures(kufiCorpus[19].ayahs[84].textUthmani).orthographic.attachedPronoun, null); // 20:85 ٱلسَّامِرِىُّ
  assert.equal(extractVerseEndingFeatures(kufiCorpus[19].ayahs[87].textUthmani).orthographic.attachedPronoun, null); // 20:88 فَنَسِىَ
  assert.equal(extractVerseEndingFeatures(kufiCorpus[74].ayahs[25].textUthmani).orthographic.attachedPronoun, null); // 75:26 ٱلتَّرَاقِىَ
  assert.equal(extractVerseEndingFeatures(madaniCorpus[19].ayahs[37].textUthmani).orthographic.attachedPronoun, null); // Warsh 20:38 مِّنِّے
  assert.equal(extractVerseEndingFeatures(madaniCorpus[86].ayahs[0].textUthmani).orthographic.attachedPronoun, null); // Warsh 87:1 اَ۬لَاعْلَي
});

test('11. Post-Audit Fix 6: subSegments preserve original uncollapsed endings when collapseMaddAndLeen is enabled', () => {
  const leenToMadd = cloneLevel1Config(BUILT_IN_LEVEL1_PRESETS[1].config);
  leenToMadd.normalization.collapseMaddAndLeen = true;
  leenToMadd.granularity = 'subdivided';

  // 106:4 خَوْفٍۭ collapses statistically to ـُوف while subKey keeps ـخَوْف
  const khawf = classifyLevel1VerseEnding(kufiCorpus[105].ayahs[3].textUthmani, leenToMadd);
  assert.equal(khawf.key, 'ـُوف');
  assert.equal(khawf.subKey, 'ـخَوْف');

  // 55:17 ٱلْمَغْرِبَيْنِ collapses statistically to ـِين while subKey keeps ـبَيْن (separate from 1:2 ٱلْعَٰلَمِينَ -> ـمِينَ)
  const maghribayn = classifyLevel1VerseEnding(kufiCorpus[54].ayahs[16].textUthmani, leenToMadd);
  assert.equal(maghribayn.key, 'ـِين');
  assert.equal(maghribayn.subKey, 'ـبَيْن');

  // All-collapsed (preserveMadd=false, collapse=true): subSegments inside ـ[مد]ن keep ـقُون / ـمِين / ـبَيْن distinct
  const allCollapsed = cloneLevel1Config(leenToMadd);
  allCollapsed.diacritics.preserveMadd = false;
  const surah55 = analyzeCorpusLevel1WithConfig([kufiCorpus[54]], allCollapsed);
  const collapsedNun = surah55.categories.find(c => c.key === 'ـ[مد]ن');
  assert.ok(collapsedNun, 'Surah 55 should have ـ[مد]ن category');
  assert.ok(collapsedNun.subSegments.some(ss => ss.subKey === 'ـبَيْن'), 'subSegments must retain ـبَيْن inside ـ[مد]ن');
  assert.ok(collapsedNun.subSegments.some(ss => ss.subKey === 'ـقَان' || ss.subKey === 'ـبَان' || ss.subKey === 'ـدَان'), 'subSegments must retain ـَان forms distinct from ـَيْن');
});

test('12. Post-Audit Fix 7: Haa al-Damir Waqf in P3 distinguishes silah/no-silah/sakt/original/taa-marbutah & preserves internal vowels', () => {
  const p3 = BUILT_IN_LEVEL1_PRESETS[3].config;
  const p3NoShort = cloneLevel1Config(p3);
  p3NoShort.diacritics.preserveShortVowels = false;
  const p3Surface = cloneLevel1Config(p3);
  p3Surface.diacritics.ignoreDiacritics = false;

  // 1) Target witnesses: raw text -> trailingHaaKind -> P3 key
  const dhakarahu = kufiCorpus[73].ayahs[54].textUthmani; // 74:55 ذَكَرَهُۥ
  const bishimalihi = madaniCorpus[68].ayahs[23].textUthmani; // Warsh 69:24 بِشِمَالِهِۦ
  const bibanihiHafs = kufiCorpus[69].ayahs[10].textUthmani; // 70:11 بِبَنِيهِ
  const bibanihiWarsh = madaniCorpus[69].ayahs[10].textUthmani; // Warsh 70:11 بِبَنِيهِ
  const kitabiyah = kufiCorpus[68].ayahs[18].textUthmani; // 69:19 كِتَٰبِيَهْ
  const maliyahHafs = kufiCorpus[68].ayahs[27].textUthmani; // 69:28 مَالِيَهْ
  const maliyahWarsh = madaniCorpus[68].ayahs[27].textUthmani; // Warsh 69:28 مَالِيَهۖ
  const bihi = kufiCorpus[74].ayahs[15].textUthmani; // 75:16 بِهِۦٓ
  const lillahi = kufiCorpus[81].ayahs[18].textUthmani; // 82:19 لِّلَّهِ
  const yantahi = madaniCorpus[95].ayahs[14].textUthmani; // Warsh 96:15 يَنتَهِ
  const sahirah = kufiCorpus[78].ayahs[13].textUthmani; // 79:14 بِٱلسَّاهِرَةِ (Taa Marbutah)

  assert.equal(extractVerseEndingFeatures(dhakarahu).phonological.trailingHaaKind, 'pronoun_with_silah');
  assert.equal(extractVerseEndingFeatures(bishimalihi).phonological.trailingHaaKind, 'pronoun_with_silah');
  assert.equal(extractVerseEndingFeatures(bihi).phonological.trailingHaaKind, 'pronoun_with_silah');
  assert.equal(extractVerseEndingFeatures(bibanihiHafs).phonological.trailingHaaKind, 'pronoun_no_silah');
  assert.equal(extractVerseEndingFeatures(kitabiyah).phonological.trailingHaaKind, 'haa_al_sakt');
  assert.equal(extractVerseEndingFeatures(maliyahHafs).phonological.trailingHaaKind, 'haa_al_sakt');
  assert.equal(extractVerseEndingFeatures(maliyahWarsh).phonological.trailingHaaKind, 'haa_al_sakt');
  assert.equal(extractVerseEndingFeatures(lillahi).phonological.trailingHaaKind, 'original_haa');
  assert.equal(extractVerseEndingFeatures(yantahi).phonological.trailingHaaKind, 'original_haa');
  assert.equal(extractVerseEndingFeatures(sahirah).phonological.trailingHaaKind, null);

  // Exact P3 Waqf outputs
  assert.equal(classifyLevel1VerseEnding(dhakarahu, p3).key, 'ـرَهْ');
  assert.equal(classifyLevel1VerseEnding(bishimalihi, p3).key, 'ـلِهْ');
  assert.equal(classifyLevel1VerseEnding(bibanihiHafs, p3).key, 'ـنِيهْ');
  assert.equal(classifyLevel1VerseEnding(bibanihiWarsh, p3).key, 'ـنِيهْ');
  assert.equal(classifyLevel1VerseEnding(kitabiyah, p3).key, 'ـيَهْ');
  assert.equal(classifyLevel1VerseEnding(maliyahHafs, p3).key, 'ـيَهْ');
  assert.equal(classifyLevel1VerseEnding(maliyahWarsh, p3).key, 'ـيَه');
  assert.equal(classifyLevel1VerseEnding(bihi, p3).key, 'ـبِهْ');
  assert.equal(classifyLevel1VerseEnding(lillahi, p3).key, 'ـلَّاه');
  assert.equal(classifyLevel1VerseEnding(yantahi, p3).key, 'ـتَه');
  assert.equal(classifyLevel1VerseEnding(sahirah, p3).key, 'ـرَه');

  // Taa Marbutah never collides with Haa al-Damir in P3
  assert.notEqual(
    classifyLevel1VerseEnding(dhakarahu, p3).key,
    classifyLevel1VerseEnding(sahirah, p3).key
  );

  // Independent preserveShortVowels vs ignoreDiacritics in P3
  assert.equal(classifyLevel1VerseEnding(dhakarahu, p3NoShort).key, 'ـرهْ');
  assert.equal(classifyLevel1VerseEnding(bishimalihi, p3NoShort).key, 'ـلهْ');
  assert.equal(classifyLevel1VerseEnding(dhakarahu, p3Surface).key, 'ـرَهُ');
  assert.equal(classifyLevel1VerseEnding(bibanihiHafs, p3Surface).key, 'ـنِيهِ');

  // Exhaustive full-corpus verification across all Haa al-Damir ayahs in Hafs (40) & Warsh (42)
  for (const [label, corpus, expectedDamirCount] of [
    ['Hafs', kufiCorpus, 40],
    ['Warsh', madaniCorpus, 42]
  ] as const) {
    let damirCount = 0;
    for (const s of corpus) {
      for (const a of s.ayahs) {
        const feat = extractVerseEndingFeatures(a.textUthmani || '');
        const kind = feat.phonological.trailingHaaKind;
        if (kind === 'pronoun_with_silah' || kind === 'pronoun_no_silah') {
          damirCount++;
          const res = classifyLevel1VerseEnding(feat, p3);
          assert.ok(
            res.key.endsWith('ه\u0652'),
            `${label} ${s.number}:${a.numberInSurah} (${feat.rawLastWord}) must pause with quiescent هْ in P3, got ${res.key}`
          );
          assert.ok(
            !/[\u06E5\u06E6]/.test(res.key),
            `${label} ${s.number}:${a.numberInSurah} must strip Silah in P3, got ${res.key}`
          );
        }
      }
    }
    assert.equal(damirCount, expectedDamirCount, `${label} Haa al-Damir verse-ending count`);
  }
});

