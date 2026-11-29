import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  HamzaNormalizationConfig,
  LEGACY_TRUE_MIGRATED_HAMZA_CONFIG,
  normalizeOrthographicText,
  OrthographicRulesConfig,
  resolveOrthographicRules,
  STRICT_HAMZA_CONFIG,
  UnifiedQuranSearchEngine,
} from '../src/search/index';
import type { AyahHighlightMeta } from '../src/search/searchResultGrouping';

const engine = getSharedSearchEngine();

function makeHamzaRules(
  hamzaConfig: HamzaNormalizationConfig,
  extra: Partial<OrthographicRulesConfig> = {}
): Partial<OrthographicRulesConfig> {
  return {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    ...extra,
    hamzaConfig,
  };
}

function buildAyahMetaMap(reading: 'hafs' | 'warsh'): Map<string, AyahHighlightMeta> {
  const map = new Map<string, AyahHighlightMeta>();
  for (const surah of engine.getCorpus(reading)) {
    for (const ayah of surah.ayahs) {
      map.set(`${surah.number}:${ayah.numberInSurah}`, {
        surahNumber: surah.number,
        ayahNumber: ayah.numberInSurah,
        surahName: surah.name,
        rawText: ayah.textUthmani,
      });
    }
  }
  return map;
}

const hafsMeta = buildAyahMetaMap('hafs');
const warshMeta = buildAyahMetaMap('warsh');

test('1. Strict default, custom equivalence groups, wawBridge-only, yaaBridge-only, and zero transitive closure', () => {
  const customGroupOnly: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [['\u0621', '\u0624']], // {ء, ؤ}
    riwayahBridges: { wawBridge: false, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };

  const wawBridgeOnly: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [],
    riwayahBridges: { wawBridge: true, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };

  const yaaBridgeOnly: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [],
    riwayahBridges: { wawBridge: false, yaaBridge: true },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };

  const wawWithGroup: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [['\u0621', '\u0624']], // {ء, ؤ} + wawBridge: true
    riwayahBridges: { wawBridge: true, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };

  const yaaWithGroup: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [['\u0621', '\u0626']], // {ء, ئ} + yaaBridge: true
    riwayahBridges: { wawBridge: false, yaaBridge: true },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };

  // Strict default: ء, ؤ, ئ, ٔ, ٕ remain separate; no و or ي bridge
  assert.equal(
    engine.search('رؤوف', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(STRICT_HAMZA_CONFIG),
    }).totalMatches,
    0
  );
  assert.equal(
    engine.search('المؤمنون', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: makeHamzaRules(STRICT_HAMZA_CONFIG),
    }).totalMatches,
    0
  );

  // Custom group {ء, ؤ} alone: رؤوف matches رَءُوفٌ (11), non-members (ئ, ٔ) stay separate, no و bridge
  assert.equal(
    engine.search('رؤوف', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(customGroupOnly),
    }).totalMatches,
    11
  );
  assert.equal(
    engine.search('المؤمنون', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: makeHamzaRules(customGroupOnly),
    }).totalMatches,
    0
  );
  assert.equal(
    engine.search('يستهزئون', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(customGroupOnly),
    }).totalMatches,
    0,
    'ئ is outside {ء, ؤ} so it must stay independent'
  );

  // wawBridge alone: ؤ <-> و directly, NOT ؤ <-> ء
  assert.equal(
    engine.search('المؤمنون', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: makeHamzaRules(wawBridgeOnly),
    }).totalMatches,
    29
  );
  assert.equal(
    engine.search('يومنون', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(wawBridgeOnly),
    }).totalMatches,
    87
  );
  assert.equal(
    engine.search('رؤوف', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(wawBridgeOnly),
    }).totalMatches,
    0,
    'wawBridge alone must NOT equate ؤ with ء'
  );

  // yaaBridge alone: ئ <-> ي directly, NOT ئ <-> ء
  assert.equal(
    engine.search('بئر', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: makeHamzaRules(yaaBridgeOnly),
    }).totalMatches,
    92
  );
  assert.equal(
    engine.search('يستهزئون', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(yaaBridgeOnly),
    }).totalMatches,
    0,
    'yaaBridge alone must NOT equate ئ with ء'
  );

  // Mandatory Non-Transitivity proof: {ء, ؤ} + wawBridge: true
  // - ء with ؤ -> match
  assert.equal(
    engine.search('رؤوف', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(wawWithGroup),
    }).totalMatches,
    11
  );
  assert.equal(
    engine.search('المءمنون', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(wawWithGroup),
    }).totalMatches,
    29
  );
  // - ؤ with و -> match
  assert.equal(
    engine.search('المؤمنون', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: makeHamzaRules(wawWithGroup),
    }).totalMatches,
    29
  );
  // - ء with و -> NO match
  assert.equal(
    engine.search('المءمنون', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: makeHamzaRules(wawWithGroup),
    }).totalMatches,
    0,
    'ء must NEVER transitively bridge to و through {ء, ؤ} + wawBridge'
  );
  // - و with ء -> NO match
  assert.equal(
    engine.search('رووف', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(wawWithGroup),
    }).totalMatches,
    0,
    'و must NEVER transitively bridge to ء through wawBridge + {ء, ؤ}'
  );

  // Non-Transitivity proof for {ء, ئ} + yaaBridge: true
  assert.equal(
    engine.search('يستهزئون', {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: makeHamzaRules(yaaWithGroup),
    }).totalMatches,
    14
  );
  assert.equal(
    engine.search('بئر', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: makeHamzaRules(yaaWithGroup),
    }).totalMatches,
    92
  );
  assert.equal(
    engine.search('بءر', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: makeHamzaRules(yaaWithGroup),
    }).totalMatches,
    0,
    'ء must NEVER transitively bridge to ي through {ء, ئ} + yaaBridge'
  );
});

test('2. Mandatory 9 Quranic regression cases across Hafs & Warsh with exact UTF-16 offset provenance', () => {
  const fullHamzaGroupNoBridge: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [['\u0621', '\u0624', '\u0626', '\u0654', '\u0655']],
    riwayahBridges: { wawBridge: false, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };
  const wawBridgeOnly: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [],
    riwayahBridges: { wawBridge: true, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };
  const yaaBridgeOnly: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [],
    riwayahBridges: { wawBridge: false, yaaBridge: true },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };

  // Helper verifying every returned MatchProvenance slice strictly equals rawAyahText.slice(rawMatchStart, rawMatchEnd)
  const checkSearch = (
    query: string,
    reading: 'hafs' | 'warsh',
    rules: Partial<OrthographicRulesConfig>
  ) => {
    const res = engine.search(query, {
      mode: 'orthographic',
      reading,
      orthographicRules: rules,
    });
    for (const m of res.matches) {
      assert.equal(
        m.matchedSlice,
        m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd),
        `Broken offset provenance for ${query} in ${reading} ${m.surahNumber}:${m.ayahNumber}`
      );
      assert.ok(m.matchedWordIndices.length >= 1);
    }
    return res;
  };

  // Case 1 & 2: شيء with unifyAlifMaqsuraAndYaa off vs on + شَىْء / شَيْـًٔا / شَيْــٔاٗ
  assert.equal(
    checkSearch('شيء', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG, { unifyAlifMaqsuraAndYaa: false }))
      .totalMatches,
    0
  );
  assert.equal(
    checkSearch('شيء', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG, { unifyAlifMaqsuraAndYaa: true }))
      .totalMatches,
    201
  );
  assert.equal(
    checkSearch('شيء', 'warsh', makeHamzaRules(STRICT_HAMZA_CONFIG, { unifyAlifMaqsuraAndYaa: false }))
      .totalMatches,
    201
  );
  assert.equal(
    checkSearch('شيء', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge, { unifyAlifMaqsuraAndYaa: false }))
      .totalMatches,
    77
  );
  assert.equal(
    checkSearch('شيء', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge, { unifyAlifMaqsuraAndYaa: true }))
      .totalMatches,
    278
  );
  assert.equal(
    checkSearch('شيء', 'warsh', makeHamzaRules(fullHamzaGroupNoBridge, { unifyAlifMaqsuraAndYaa: false }))
      .totalMatches,
    278
  );
  assert.equal(
    checkSearch(
      'شيء',
      'hafs',
      makeHamzaRules(fullHamzaGroupNoBridge, {
        unifyAlifMaqsuraAndYaa: true,
        matchScope: 'whole_word',
      })
    ).totalMatches,
    190
  );
  // Warsh شَيْــٔاٗ preserves \u0654 (not eaten by Madda lookahead)
  assert.equal(normalizeOrthographicText('شَيْــٔاٗ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'شي\u0654ا');
  assert.equal(normalizeOrthographicText('شَىْءٍ', DEFAULT_ORTHOGRAPHIC_RULES).text, 'شىء');

  // Case 3: أفئدة و أفئدتهم (Hafs uses \u0654, Warsh uses \u0655)
  assert.equal(checkSearch('أفئدة', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 0);
  assert.equal(checkSearch('أفئدة', 'warsh', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 0);
  assert.equal(checkSearch('أف\u0654دة', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 8);
  assert.equal(checkSearch('أف\u0655دة', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 0);
  assert.equal(checkSearch('أف\u0654دة', 'warsh', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 0);
  assert.equal(checkSearch('أف\u0655دة', 'warsh', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 8);

  assert.equal(
    checkSearch('أفئدة', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge, { matchScope: 'partial' }))
      .totalMatches,
    8
  );
  assert.equal(
    checkSearch('أفئدة', 'warsh', makeHamzaRules(fullHamzaGroupNoBridge, { matchScope: 'partial' }))
      .totalMatches,
    8
  );
  assert.equal(
    checkSearch('أفئدة', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge, { matchScope: 'whole_word' }))
      .totalMatches,
    2
  );
  assert.equal(
    checkSearch('أفئدتهم', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge)).totalMatches,
    3
  );
  assert.equal(
    checkSearch('أفئدتهم', 'warsh', makeHamzaRules(fullHamzaGroupNoBridge)).totalMatches,
    3
  );

  // Case 4: بئر (Hafs وَبِئْرٍۢ vs Warsh وَبِيرٖ)
  assert.equal(checkSearch('بئر', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 1);
  assert.equal(checkSearch('بئر', 'warsh', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 0);
  assert.equal(checkSearch('بئر', 'hafs', makeHamzaRules(LEGACY_TRUE_MIGRATED_HAMZA_CONFIG)).totalMatches, 1);
  assert.equal(checkSearch('بئر', 'warsh', makeHamzaRules(LEGACY_TRUE_MIGRATED_HAMZA_CONFIG)).totalMatches, 0);
  assert.equal(checkSearch('بئر', 'hafs', makeHamzaRules(yaaBridgeOnly)).totalMatches, 93);
  assert.equal(checkSearch('بئر', 'warsh', makeHamzaRules(yaaBridgeOnly)).totalMatches, 92);

  // Case 5: رؤوف (رَءُوفٌ / لَرَءُوفٌ)
  assert.equal(checkSearch('رؤوف', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 0);
  assert.equal(checkSearch('رءوف', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 11);
  assert.equal(checkSearch('رؤوف', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge)).totalMatches, 11);
  assert.equal(checkSearch('رؤوف', 'warsh', makeHamzaRules(fullHamzaGroupNoBridge)).totalMatches, 11);
  assert.equal(
    checkSearch('رؤوف', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge, { matchScope: 'whole_word' }))
      .totalMatches,
    6
  );

  // Case 6: يستهزئون و يستهزئ (Hafs يَسْتَهْزِئُ / Warsh يَسْتَهْزِےـُٔ + يَسْتَهْزِءُونَ)
  assert.equal(checkSearch('يستهزئ', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 1);
  assert.equal(checkSearch('يستهزئ', 'warsh', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 1);
  assert.equal(checkSearch('يستهزئون', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge)).totalMatches, 14);
  assert.equal(checkSearch('يستهزئون', 'warsh', makeHamzaRules(fullHamzaGroupNoBridge)).totalMatches, 14);
  assert.equal(checkSearch('يستهزئ', 'hafs', makeHamzaRules(fullHamzaGroupNoBridge)).totalMatches, 15);
  assert.equal(checkSearch('يستهزئ', 'warsh', makeHamzaRules(fullHamzaGroupNoBridge)).totalMatches, 15);

  // Case 7: جئنا (MUST NOT mix with نجينا / أنجينا under strict or legacy_hamza_compat!)
  const jinaHafsLegacy = checkSearch('جئنا', 'hafs', makeHamzaRules(LEGACY_TRUE_MIGRATED_HAMZA_CONFIG));
  const jinaWarshLegacy = checkSearch('جئنا', 'warsh', makeHamzaRules(LEGACY_TRUE_MIGRATED_HAMZA_CONFIG));
  assert.equal(jinaHafsLegacy.totalMatches, 12);
  assert.equal(jinaWarshLegacy.totalMatches, 12);
  assert.ok(jinaHafsLegacy.matches.every(m => !m.matchedSlice.includes('نَجَّ') && !m.matchedSlice.includes('أَنج')));
  assert.ok(jinaWarshLegacy.matches.every(m => !m.matchedSlice.includes('نَجَّ') && !m.matchedSlice.includes('نج')));
  assert.equal(
    checkSearch('جئنا', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG, { matchScope: 'whole_word' }))
      .totalMatches,
    4
  );
  assert.equal(
    checkSearch('جئنا', 'warsh', makeHamzaRules(STRICT_HAMZA_CONFIG, { matchScope: 'whole_word' }))
      .totalMatches,
    4
  );

  // Case 8 & 9: المؤمنون / مؤمنون / يؤمنون / يومنون
  assert.equal(checkSearch('المؤمنون', 'hafs', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 29);
  assert.equal(checkSearch('المؤمنون', 'warsh', makeHamzaRules(STRICT_HAMZA_CONFIG)).totalMatches, 0);
  assert.equal(checkSearch('المؤمنون', 'warsh', makeHamzaRules(wawBridgeOnly)).totalMatches, 29);
  assert.equal(checkSearch('مؤمنون', 'hafs', makeHamzaRules(wawBridgeOnly)).totalMatches, 35);
  assert.equal(checkSearch('مؤمنون', 'warsh', makeHamzaRules(wawBridgeOnly)).totalMatches, 35);
  assert.equal(checkSearch('يؤمنون', 'hafs', makeHamzaRules(wawBridgeOnly)).totalMatches, 87);
  assert.equal(checkSearch('يؤمنون', 'warsh', makeHamzaRules(wawBridgeOnly)).totalMatches, 87);
  assert.equal(checkSearch('يومنون', 'hafs', makeHamzaRules(wawBridgeOnly)).totalMatches, 87);
  assert.equal(checkSearch('يومنون', 'warsh', makeHamzaRules(wawBridgeOnly)).totalMatches, 87);
});

test('3. Rule independence (unifyAlef / alefHamzaPrecedence / diacritics / Taa) & single source of truth + cache isolation + grouping', () => {
  // Explicit hamzaConfig overrides legacy unifyHamzaSeats: true even in search execution
  const overridden = engine.search('المؤمنون', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: {
      unifyHamzaSeats: true,
      hamzaConfig: STRICT_HAMZA_CONFIG,
    },
  });
  assert.equal(
    overridden.totalMatches,
    0,
    'Explicit strict hamzaConfig MUST override legacy unifyHamzaSeats: true during search'
  );

  // Cache isolation: running exact same query with different hamzaConfigs never reuses stale cache entries
  const isolatedEngine = new UnifiedQuranSearchEngine(
    engine.getCorpus('hafs'),
    engine.getCorpus('warsh')
  );
  const resStrict = isolatedEngine.search('رؤوف', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { hamzaConfig: STRICT_HAMZA_CONFIG },
  });
  const resGrouped = isolatedEngine.search('رؤوف', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: {
      hamzaConfig: {
        presetKind: 'custom',
        equivalenceGroups: [['\u0621', '\u0624']],
        riwayahBridges: { wawBridge: false, yaaBridge: false },
        alefHamzaPrecedence: 'alef_wins_when_unified',
      },
    },
  });
  assert.equal(resStrict.totalMatches, 0);
  assert.equal(resGrouped.totalMatches, 11);

  // alefHamzaPrecedence: 'alef_wins_when_unified' vs 'hamza_group_overrides_alef'
  const alefGroup: HamzaNormalizationConfig = {
    presetKind: 'custom',
    equivalenceGroups: [['\u0621', '\u0623']], // {ء, أ}
    riwayahBridges: { wawBridge: false, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };
  const overrideAlefGroup: HamzaNormalizationConfig = {
    ...alefGroup,
    alefHamzaPrecedence: 'hamza_group_overrides_alef',
  };
  // In Surah 112 (112:1 قُلْ هُوَ ٱللَّهُ أَحَدٌ and 112:4 كُفُوًا أَحَدٌۢ):
  // - with alef_wins_when_unified + unifyAlef: true => أَحَدٌ normalizes to احد, so query 'ءحد' MUST NOT match (0)
  // - with hamza_group_overrides_alef + unifyAlef: true => أَحَدٌ keeps 'أ', so query 'ءحد' matches 112:1 and 112:4 (2) while ٱللَّهُ still collapses ٱ -> ا
  assert.equal(
    engine.search('ءحد', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [112],
      orthographicRules: makeHamzaRules(alefGroup, { unifyAlef: true }),
    }).totalMatches,
    0
  );
  assert.equal(
    engine.search('ءحد', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [112],
      orthographicRules: makeHamzaRules(overrideAlefGroup, { unifyAlef: true }),
    }).totalMatches,
    2
  );
  assert.equal(
    engine.search('الله', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [112],
      orthographicRules: makeHamzaRules(overrideAlefGroup, { unifyAlef: true }),
    }).totalMatches,
    2,
    'ٱ must remain governed by unifyAlef even when أ overrides unifyAlef'
  );

  // unifyTaaMarbutaAndHaa independence alongside custom Hamza group
  const taaPlusHamza = engine.search('أفئده', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: resolveOrthographicRules({
      unifyTaaMarbutaAndHaa: true,
      hamzaConfig: {
        presetKind: 'custom',
        equivalenceGroups: [['\u0626', '\u0654']],
        riwayahBridges: { wawBridge: false, yaaBridge: false },
        alefHamzaPrecedence: 'alef_wins_when_unified',
      },
    }),
  });
  assert.equal(taaPlusHamza.totalMatches, 8);

  // Built-in optional compat preset resolves cleanly and classifies reasons accurately in searchResultGrouping
  const compatPreset = BUILTIN_ORTHOGRAPHIC_PRESETS.find(
    p => p.id === 'builtin_hafs_warsh_compat'
  )!;
  const warshMuminRes = engine.search('المؤمنون', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: compatPreset.rules,
  });
  assert.equal(warshMuminRes.totalMatches, 29);

  const warshSummary = groupAndClassifyMatches({
    matches: warshMuminRes.matches,
    mode: 'orthographic',
    orthographicRules: compatPreset.rules,
    reading: 'warsh',
    ayahMetaMap: warshMeta,
  });
  assert.ok(
    warshSummary.forms.some(f =>
      f.occurrences.some(o => o.classification.reasonIds.includes('unify_hamza_seats'))
    ),
    'searchResultGrouping must attribute unify_hamza_seats when hamzaConfig enables the match'
  );

  const hafsRaufRes = engine.search('رؤوف', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: compatPreset.rules,
  });
  const hafsSummary = groupAndClassifyMatches({
    matches: hafsRaufRes.matches,
    mode: 'orthographic',
    orthographicRules: compatPreset.rules,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });
  assert.ok(
    hafsSummary.forms.some(f =>
      f.occurrences.some(o => o.classification.reasonIds.includes('unify_hamza_seats'))
    )
  );
});
