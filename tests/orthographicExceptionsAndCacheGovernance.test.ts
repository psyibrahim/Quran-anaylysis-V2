import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  normalizeOrthographicText,
  OrthographicRulesConfig,
  serializeNormalizationRulesSignature,
  STRICT_HAMZA_CONFIG,
  UnifiedQuranSearchEngine,
} from '../src/search';

const STRICT_RULES: OrthographicRulesConfig = {
  ...DEFAULT_ORTHOGRAPHIC_RULES,
  hamzaConfig: STRICT_HAMZA_CONFIG,
};

test('1. Open-Taa Uthmani bases (existing prefixes, new kaf/compound-lam prefixes, and negative suffix/non-member guards)', () => {
  const cases: Array<[string, string, string]> = [
    ['رَحْمَتَ', 'رحمة', 'رحمه'],
    ['نِعْمَتَ', 'نعمة', 'نعمه'],
    ['سُنَّتُ', 'سنة', 'سنه'],
    ['ٱمْرَأَتَ', 'امراة', 'امراه'],
    ['ٱلرَّحْمَتِ', 'الرحمة', 'الرحمه'],
    ['وَرَحْمَتُ', 'ورحمة', 'ورحمه'],
    ['بِرَحْمَتِ', 'برحمة', 'برحمه'],
    ['فَرَحْمَتِ', 'فرحمة', 'فرحمه'],
    ['لِرَحْمَتِ', 'لرحمة', 'لرحمه'],
    ['وَٱلرَّحْمَتِ', 'والرحمة', 'والرحمه'],
    ['بِٱلرَّحْمَتِ', 'بالرحمة', 'بالرحمه'],
    ['فَٱلرَّحْمَتِ', 'فالرحمة', 'فالرحمه'],
    ['لِلرَّحْمَتِ', 'للرحمة', 'للرحمه'],
    ['وَنِعْمَتِ', 'ونعمة', 'ونعمه'],
  ];

  for (const [input, expectedDefault, expectedUnifiedTaa] of cases) {
    assert.equal(normalizeOrthographicText(input, STRICT_RULES).text, expectedDefault, input);
    assert.equal(
      normalizeOrthographicText(input, { ...STRICT_RULES, unifyTaaMarbutaAndHaa: true }).text,
      expectedUnifiedTaa,
      `${input} (unifyTaaMarbutaAndHaa=true)`
    );
  }

  // Enclitic-attached forms MUST keep open ت before the suffix
  assert.equal(normalizeOrthographicText('رَحْمَتَهُ', STRICT_RULES).text, 'رحمته');
  assert.equal(
    normalizeOrthographicText('رَحْمَتَهُ', { ...STRICT_RULES, unifyTaaMarbutaAndHaa: true }).text,
    'رحمته'
  );
  assert.equal(normalizeOrthographicText('وَبِنِعْمَتِهِ', STRICT_RULES).text, 'وبنعمته');

  // Newly governed prefixes: ك، كال، ولل، فلل، بلل، كلل (synthetic examples)
  const newPrefixCases: Array<[string, string]> = [
    ['كَرَحْمَتٍ', 'كرحمة'],
    ['كَٱلرَّحْمَتِ', 'كالرحمة'],
    ['وَلِلرَّحْمَتِ', 'وللرحمة'],
    ['فَلِلرَّحْمَتِ', 'فللرحمة'],
    ['بِلِلرَّحْمَتِ', 'بللرحمة'],
    ['كَلِلرَّحْمَتِ', 'كللرحمة'],
    ['كَنِعْمَتٍ', 'كنعمة'],
    ['كَٱلنِّعْمَتِ', 'كالنعمة'],
  ];
  for (const [input, expected] of newPrefixCases) {
    assert.equal(
      normalizeOrthographicText(input, { ...STRICT_RULES, unifyTaaMarbutaAndHaa: false }).text,
      expected,
      `new prefix case ${input}`
    );
  }

  // Normal words starting with ك (outside OPEN_TAA_UTHMANI_BASES) remain untouched
  assert.equal(normalizeOrthographicText('كَلِمَاتٍ', STRICT_RULES).text, 'كلمات');
  assert.equal(normalizeOrthographicText('كِتَابٍ', STRICT_RULES).text, 'كتاب');
  assert.equal(normalizeOrthographicText('كَرِيمَتٍ', STRICT_RULES).text, 'كريمت');
});

test('2. Defective Dagger Alif words, Waw+Alif, Dawud, single-lam Al-Layl, Madda Hamza, and small Yeh/Waw', () => {
  const baselineCases: Array<{
    input: string;
    expectedDefault: string;
    expectedNoAlef?: string;
  }> = [
    // Defective Dagger Alif words + proclitics
    { input: 'ذَٰلِكَ', expectedDefault: 'ذلك', expectedNoAlef: 'ذلك' },
    { input: 'كَذَٰلِكَ', expectedDefault: 'كذلك', expectedNoAlef: 'كذلك' },
    { input: 'ذَٰلِكُمْ', expectedDefault: 'ذلكم', expectedNoAlef: 'ذلكم' },
    { input: 'هَٰذَا', expectedDefault: 'هذا', expectedNoAlef: 'هذا' },
    { input: 'هَٰذِهِ', expectedDefault: 'هذه', expectedNoAlef: 'هذه' },
    { input: 'هَٰٓؤُلَآءِ', expectedDefault: 'هؤلاء', expectedNoAlef: 'هؤلاء' },
    { input: 'ٱلرَّحْمَٰنِ', expectedDefault: 'الرحمن', expectedNoAlef: 'ٱلرحمن' },
    { input: 'لَٰكِنْ', expectedDefault: 'لكن', expectedNoAlef: 'لكن' },
    { input: 'وَلَٰكِن', expectedDefault: 'ولكن', expectedNoAlef: 'ولكن' },
    { input: 'ٱللَّهُ', expectedDefault: 'الله', expectedNoAlef: 'ٱلله' },
    { input: 'لِلَّهِ', expectedDefault: 'لله', expectedNoAlef: 'لله' },
    { input: 'إِلَٰهَ', expectedDefault: 'اله', expectedNoAlef: 'إله' },
    // Negative case: 'سُلَيْمَٰنَ' is NOT in DEFECTIVE_DAGGER_WORDS, so \u0670 emits 'ا'
    { input: 'سُلَيْمَٰنَ', expectedDefault: 'سليمان', expectedNoAlef: 'سليمان' },

    // Waw + Dagger Alif / bare Waw-Alif & Riba
    { input: 'ٱلصَّلَوٰةَ', expectedDefault: 'الصلاة', expectedNoAlef: 'ٱلصلاة' },
    { input: 'ٱلزَّكَوٰةَ', expectedDefault: 'الزكاة', expectedNoAlef: 'ٱلزكاة' },
    { input: 'ٱلرِّبَوٰا۟', expectedDefault: 'الربا', expectedNoAlef: 'ٱلربا' },
    { input: 'الصلوة', expectedDefault: 'الصلاة' },
    { input: 'الزكوة', expectedDefault: 'الزكاة' },
    { input: 'الربوا', expectedDefault: 'الربا' },

    // Dawud & single-lam Al-Layl
    { input: 'دَاوُۥدَ', expectedDefault: 'داود' },
    { input: 'داوود', expectedDefault: 'داود' },
    { input: 'ٱلَّيْلِ', expectedDefault: 'الليل', expectedNoAlef: 'ٱلليل' },
    { input: 'اِ۬ليْلِ', expectedDefault: 'الليل' },

    // Madda Hamza (standalone ء & combining \u0654)
    { input: 'ءَادَمَ', expectedDefault: 'ادم', expectedNoAlef: 'آدم' },
    { input: 'ءَامَنُوا۟', expectedDefault: 'امنوا', expectedNoAlef: 'آمنوا' },
    { input: 'يَٰٓـَٔادَمُ', expectedDefault: 'ياادم', expectedNoAlef: 'ياآدم' },

    // Small high Yeh (\u06E6) and small high Waw (\u06E5)
    { input: 'بِهِۦ', expectedDefault: 'به' },
    { input: 'حَوْلَهُۥ', expectedDefault: 'حوله' },
    { input: 'إِبْرَٰهِۦمَ', expectedDefault: 'ابراهيم', expectedNoAlef: 'إبراهيم' },
  ];

  for (const c of baselineCases) {
    assert.equal(normalizeOrthographicText(c.input, STRICT_RULES).text, c.expectedDefault, c.input);
    if (c.expectedNoAlef !== undefined) {
      assert.equal(
        normalizeOrthographicText(c.input, { ...STRICT_RULES, unifyAlef: false }).text,
        c.expectedNoAlef,
        `${c.input} (unifyAlef=false)`
      );
    }
    // ignoreDiacriticsAndMarks and matchScope never alter normalized base .text
    assert.equal(
      normalizeOrthographicText(c.input, {
        ...STRICT_RULES,
        ignoreDiacriticsAndMarks: true,
        matchScope: 'whole_word',
      }).text,
      c.expectedDefault,
      `${c.input} (ignoreDiacriticsAndMarks=true, matchScope=whole_word)`
    );
    // Unrelated rule toggles (e.g. unifyAlifMaqsuraAndYaa / unifyTaaMarbutaAndHaa) must not affect 'ذلك'
    assert.equal(
      normalizeOrthographicText('ذَٰلِكَ', {
        ...STRICT_RULES,
        unifyAlef: false,
        unifyAlifMaqsuraAndYaa: true,
        unifyTaaMarbutaAndHaa: true,
      }).text,
      'ذلك'
    );
  }
});

test('3. orthoCache governance: shared entry on matching-only fields, distinct entries on normalization fields, and 8-slot LRU eviction', () => {
  const shared = getSharedSearchEngine();
  const engine = new UnifiedQuranSearchEngine(
    shared.getCorpus('hafs'),
    shared.getCorpus('warsh')
  );
  const orthoCache = (engine as unknown as { orthoCache: Map<string, unknown> }).orthoCache;

  // A. Differing ONLY in ignoreDiacriticsAndMarks and/or matchScope MUST reuse 1 cache entry
  const rulesIgnoreFalsePartial: OrthographicRulesConfig = {
    ...STRICT_RULES,
    ignoreDiacriticsAndMarks: false,
    matchScope: 'partial',
  };
  const rulesIgnoreTrueWhole: OrthographicRulesConfig = {
    ...STRICT_RULES,
    ignoreDiacriticsAndMarks: true,
    matchScope: 'whole_word',
  };
  assert.equal(
    serializeNormalizationRulesSignature(rulesIgnoreFalsePartial),
    serializeNormalizationRulesSignature(rulesIgnoreTrueWhole)
  );

  const resSensitive = engine.search('ٱللَّهُ', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: rulesIgnoreFalsePartial,
  });
  const resInsensitiveWhole = engine.search('ٱللَّهُ', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: rulesIgnoreTrueWhole,
  });
  assert.equal(orthoCache.size, 1, 'ignoreDiacriticsAndMarks & matchScope must share 1 orthoCache entry');
  assert.equal(resSensitive.totalMatches, 0, 'Al-Fatihah has ٱللَّهِ / لِلَّهِ, not ٱللَّهُ');
  assert.equal(resInsensitiveWhole.totalMatches, 1, 'Ignoring diacritics matches ٱللَّهِ in 1:1');

  // B. Differing in normalization-affecting fields or reading MUST create distinct entries without collision
  engine.search('إله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { ...STRICT_RULES, unifyAlef: false },
  });
  engine.search('رحمه', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { ...STRICT_RULES, unifyTaaMarbutaAndHaa: true },
  });
  engine.search('علي', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { ...STRICT_RULES, unifyAlifMaqsuraAndYaa: true },
  });
  engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: {
      ...STRICT_RULES,
      hamzaConfig: {
        presetKind: 'custom',
        equivalenceGroups: [['أ', 'إ']],
        riwayahBridges: { wawBridge: false, yaaBridge: false },
        alefHamzaPrecedence: 'alef_wins_when_unified',
      },
    },
  });
  engine.search('الله', {
    mode: 'orthographic',
    reading: 'warsh',
    surahFilter: [1],
    orthographicRules: STRICT_RULES,
  });
  assert.equal(orthoCache.size, 6);

  // C. Fill LRU up to capacity (8 entries), trigger an LRU hit on entry #1, then insert #9
  const config7: OrthographicRulesConfig = {
    ...STRICT_RULES,
    unifyAlef: false,
    unifyTaaMarbutaAndHaa: true,
  };
  const config8: OrthographicRulesConfig = {
    ...STRICT_RULES,
    unifyAlef: false,
    unifyAlifMaqsuraAndYaa: true,
  };
  const config9: OrthographicRulesConfig = {
    ...STRICT_RULES,
    unifyTaaMarbutaAndHaa: true,
    unifyAlifMaqsuraAndYaa: true,
  };

  engine.search('الله', { mode: 'orthographic', reading: 'hafs', surahFilter: [1], orthographicRules: config7 });
  engine.search('الله', { mode: 'orthographic', reading: 'hafs', surahFilter: [1], orthographicRules: config8 });
  assert.equal(orthoCache.size, 8);

  const keysBeforeHit = Array.from(orthoCache.keys());
  const firstKey = keysBeforeHit[0];
  const secondKey = keysBeforeHit[1];

  // Hit the oldest entry (rulesIgnoreFalsePartial -> firstKey), promoting it to most-recently-used
  engine.search('ٱللَّهِ', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: rulesIgnoreFalsePartial,
  });
  assert.equal(orthoCache.size, 8, 'LRU hit must not duplicate existing entry');

  // Insert 9th distinct config -> capacity remains 8 and secondKey (now oldest) is evicted, NOT firstKey
  engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: config9,
  });
  assert.equal(orthoCache.size, 8, 'LRU cache must stay capped at MAX_ORTHO_CACHE_ENTRIES = 8');

  const keysAfterEviction = Array.from(orthoCache.keys());
  assert.ok(keysAfterEviction.includes(firstKey), 'Recently hit entry must remain cached after eviction');
  assert.equal(keysAfterEviction.includes(secondKey), false, 'Least-recently-used entry must be evicted');
});
