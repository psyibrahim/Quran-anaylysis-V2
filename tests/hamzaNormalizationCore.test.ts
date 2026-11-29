import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areHamzaPartitionEquivalent,
  assertValidHamzaConfig,
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  compileHamzaEquivalence,
  DEFAULT_ORTHOGRAPHIC_RULES,
  deleteCustomOrthographicPreset,
  doSymbolsMatchUnderHamzaConfig,
  getSharedSearchEngine,
  HAMZA_FORM_SYMBOLS,
  HamzaConfigValidationError,
  isDirectRiwayahBridgePair,
  isStrictHamzaConfig,
  LEGACY_TRUE_MIGRATED_HAMZA_CONFIG,
  loadActiveOrthographicRules,
  loadOrthographicPresets,
  migrateHamzaConfig,
  resolveOrthographicRules,
  resolveOrthographicRulesWithDiagnostics,
  sanitizeHamzaConfig,
  saveActiveOrthographicRules,
  saveCustomOrthographicPreset,
  serializeHamzaConfigSignature,
  serializeRulesSignature,
  STRICT_HAMZA_CONFIG,
  UnifiedQuranSearchEngine,
} from '../src/search/index';

function withMockLocalStorage(fn: (store: Map<string, string>) => void): void {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };
  try {
    fn(store);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
}

test('1. Strict default for new users and optional builtin_hafs_warsh_compat preset', () => {
  assert.equal(DEFAULT_ORTHOGRAPHIC_RULES.unifyHamzaSeats, false);
  assert.deepEqual(DEFAULT_ORTHOGRAPHIC_RULES.hamzaConfig, STRICT_HAMZA_CONFIG);
  assert.deepEqual(DEFAULT_ORTHOGRAPHIC_RULES.hamzaConfig?.equivalenceGroups, []);
  assert.equal(DEFAULT_ORTHOGRAPHIC_RULES.hamzaConfig?.riwayahBridges.wawBridge, false);
  assert.equal(DEFAULT_ORTHOGRAPHIC_RULES.hamzaConfig?.riwayahBridges.yaaBridge, false);
  assert.equal(
    DEFAULT_ORTHOGRAPHIC_RULES.hamzaConfig?.alefHamzaPrecedence,
    'alef_wins_when_unified'
  );
  assert.equal(DEFAULT_ORTHOGRAPHIC_RULES.hamzaConfig?.presetKind, 'strict');
  assert.equal(isStrictHamzaConfig(DEFAULT_ORTHOGRAPHIC_RULES.hamzaConfig!), true);

  // Absent localStorage returns strict defaults for new users
  withMockLocalStorage(() => {
    const active = loadActiveOrthographicRules();
    assert.deepEqual(active, DEFAULT_ORTHOGRAPHIC_RULES);
    assert.equal(active.hamzaConfig?.presetKind, 'strict');
    assert.deepEqual(active.hamzaConfig?.equivalenceGroups, []);
    assert.equal(active.hamzaConfig?.riwayahBridges.wawBridge, false);
    assert.equal(active.hamzaConfig?.riwayahBridges.yaaBridge, false);
  });

  // builtin_hafs_warsh_compat stays available as an optional preset, never default
  const balanced = BUILTIN_ORTHOGRAPHIC_PRESETS.find(p => p.id === 'builtin_balanced');
  const legacyPreset = BUILTIN_ORTHOGRAPHIC_PRESETS.find(
    p => p.id === 'builtin_hafs_warsh_compat'
  );
  assert.ok(balanced);
  assert.ok(legacyPreset);
  assert.equal(balanced.rules.hamzaConfig?.presetKind, 'strict');
  assert.equal(legacyPreset.rules.hamzaConfig?.presetKind, 'legacy_hamza_compat');
  assert.equal(legacyPreset.rules.unifyHamzaSeats, true);
  assert.notEqual(
    serializeRulesSignature(DEFAULT_ORTHOGRAPHIC_RULES),
    serializeRulesSignature(legacyPreset.rules)
  );
});

test('2. sanitizeHamzaConfig: defaults for missing optional fields & strict explicit rejection of invalid configs', () => {
  // Missing optional fields receive defaults cleanly
  const emptyObj = sanitizeHamzaConfig({});
  assert.equal(emptyObj.valid, true);
  assert.equal(emptyObj.rejected, false);
  assert.deepEqual(emptyObj.issues, []);
  assert.deepEqual(emptyObj.config, STRICT_HAMZA_CONFIG);

  const partialGroupOnly = sanitizeHamzaConfig({
    equivalenceGroups: [['\u0624', '\u0621']],
  });
  assert.equal(partialGroupOnly.valid, true);
  assert.equal(partialGroupOnly.config.presetKind, 'custom');
  assert.deepEqual(partialGroupOnly.config.equivalenceGroups, [['\u0621', '\u0624']]);
  assert.deepEqual(partialGroupOnly.config.riwayahBridges, {
    wawBridge: false,
    yaaBridge: false,
  });
  assert.equal(partialGroupOnly.config.alefHamzaPrecedence, 'alef_wins_when_unified');

  const partialWawOnly = sanitizeHamzaConfig({
    riwayahBridges: { wawBridge: true },
  });
  assert.equal(partialWawOnly.valid, true);
  assert.equal(partialWawOnly.config.presetKind, 'custom');
  assert.deepEqual(partialWawOnly.config.riwayahBridges, {
    wawBridge: true,
    yaaBridge: false,
  });

  // Explicit rejection cases: NEVER silently converted into another active standard
  const disallowedWaw = sanitizeHamzaConfig({
    equivalenceGroups: [['\u0621', '\u0648']], // ء + و
  });
  assert.equal(disallowedWaw.valid, false);
  assert.equal(disallowedWaw.rejected, true);
  assert.ok(disallowedWaw.issues.some(i => i.code === 'DISALLOWED_SYMBOL'));
  assert.deepEqual(disallowedWaw.config, STRICT_HAMZA_CONFIG);

  const disallowedYaaAndAlef = sanitizeHamzaConfig({
    equivalenceGroups: [['\u0621', '\u0624', '\u064A', '\u0627']],
  });
  assert.equal(disallowedYaaAndAlef.valid, false);
  assert.equal(disallowedYaaAndAlef.rejected, true);
  assert.equal(
    disallowedYaaAndAlef.issues.filter(i => i.code === 'DISALLOWED_SYMBOL').length,
    2
  );
  // Must NOT silently turn into ['ء', 'ؤ']!
  assert.deepEqual(disallowedYaaAndAlef.config.equivalenceGroups, []);

  // Duplicate symbol across two groups -> explicit rejection, no silent drop/merge
  const crossGroupDup = sanitizeHamzaConfig({
    equivalenceGroups: [
      ['\u0621', '\u0624'],
      ['\u0624', '\u0626'],
    ],
  });
  assert.equal(crossGroupDup.valid, false);
  assert.equal(crossGroupDup.rejected, true);
  assert.ok(crossGroupDup.issues.some(i => i.code === 'DUPLICATE_SYMBOL_ACROSS_GROUPS'));
  assert.deepEqual(crossGroupDup.config, STRICT_HAMZA_CONFIG);

  // Duplicate symbol within same group & singleton group
  const duplicateInGroup = sanitizeHamzaConfig({
    equivalenceGroups: [['\u0621', '\u0621']],
  });
  assert.equal(duplicateInGroup.valid, false);
  assert.ok(duplicateInGroup.issues.some(i => i.code === 'DUPLICATE_SYMBOL_IN_GROUP'));
  assert.ok(duplicateInGroup.issues.some(i => i.code === 'SINGLETON_GROUP'));

  const singleton = sanitizeHamzaConfig({
    equivalenceGroups: [['\u0621']],
  });
  assert.equal(singleton.valid, false);
  assert.ok(singleton.issues.some(i => i.code === 'SINGLETON_GROUP'));

  // Wrong bridge values
  const wrongBridge = sanitizeHamzaConfig({
    riwayahBridges: { wawBridge: 'true', yaaBridge: 1 },
  });
  assert.equal(wrongBridge.valid, false);
  assert.equal(wrongBridge.rejected, true);
  assert.equal(
    wrongBridge.issues.filter(i => i.code === 'INVALID_BRIDGE_VALUE').length,
    2
  );

  // Unknown top-level and bridge fields
  const unknownFields = sanitizeHamzaConfig({
    extraProp: 'unexpected',
    riwayahBridges: { wawBridge: false, alefBridge: true },
  });
  assert.equal(unknownFields.valid, false);
  assert.ok(unknownFields.issues.some(i => i.code === 'UNKNOWN_FIELD'));
  assert.ok(unknownFields.issues.some(i => i.code === 'UNKNOWN_BRIDGE_FIELD'));

  // Mismatched presetKind
  const mismatchedPreset = sanitizeHamzaConfig({
    presetKind: 'strict',
    equivalenceGroups: [['\u0621', '\u0624']],
  });
  assert.equal(mismatchedPreset.valid, false);
  assert.ok(mismatchedPreset.issues.some(i => i.code === 'PRESET_KIND_MISMATCH'));

  const mismatchedLegacy = sanitizeHamzaConfig({
    presetKind: 'legacy_hamza_compat',
    equivalenceGroups: [['\u0621', '\u0624']],
    riwayahBridges: { wawBridge: true, yaaBridge: false },
  });
  assert.equal(mismatchedLegacy.valid, false);
  assert.ok(mismatchedLegacy.issues.some(i => i.code === 'PRESET_KIND_MISMATCH'));

  // assertValidHamzaConfig throws typed error
  assert.throws(
    () => assertValidHamzaConfig({ equivalenceGroups: [['\u0621', '\u0648']] }),
    err => err instanceof HamzaConfigValidationError && err.issues.length > 0
  );
});

test('3. Partition equivalence, independent bridges, zero transitive closure, and strict ٔ/ٕ separation', () => {
  // Exact 7 allowed Hamza symbols
  assert.equal(HAMZA_FORM_SYMBOLS.length, 7);

  // Strict mode keeps combining hamzas (\u0654, \u0655) separate from \u0621 (ء)
  const compiledStrict = compileHamzaEquivalence(STRICT_HAMZA_CONFIG, {
    unifyAlef: true,
  });
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0621', '\u0654', compiledStrict), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0621', '\u0655', compiledStrict), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0654', '\u0655', compiledStrict), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0624', '\u0648', compiledStrict), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0626', '\u064A', compiledStrict), false);

  // {ء, ؤ} + wawBridge: true => ء<->ؤ true, ؤ<->و true, ء<->و FALSE (no transitive closure!)
  const wawAndGroup = assertValidHamzaConfig({
    equivalenceGroups: [['\u0621', '\u0624']],
    riwayahBridges: { wawBridge: true, yaaBridge: false },
  });
  const compiledWaw = compileHamzaEquivalence(wawAndGroup, { unifyAlef: true });

  assert.equal(areHamzaPartitionEquivalent('\u0621', '\u0624', compiledWaw), true);
  assert.equal(areHamzaPartitionEquivalent('\u0624', '\u0621', compiledWaw), true);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0621', '\u0624', compiledWaw), true);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0624', '\u0621', compiledWaw), true);

  assert.equal(isDirectRiwayahBridgePair('\u0624', '\u0648', compiledWaw), true);
  assert.equal(isDirectRiwayahBridgePair('\u0648', '\u0624', compiledWaw), true);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0624', '\u0648', compiledWaw), true);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0648', '\u0624', compiledWaw), true);

  assert.equal(isDirectRiwayahBridgePair('\u0621', '\u0648', compiledWaw), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0621', '\u0648', compiledWaw), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0648', '\u0621', compiledWaw), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0626', '\u064A', compiledWaw), false);

  // Group {ء, ؤ, ئ, ٔ, ٕ} with both bridges disabled: no و or ي bridging
  const groupWithoutBridges = assertValidHamzaConfig({
    equivalenceGroups: [['\u0621', '\u0624', '\u0626', '\u0654', '\u0655']],
    riwayahBridges: { wawBridge: false, yaaBridge: false },
  });
  const compiledNoBridge = compileHamzaEquivalence(groupWithoutBridges, {
    unifyAlef: true,
  });
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0621', '\u0626', compiledNoBridge), true);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0624', '\u0648', compiledNoBridge), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0626', '\u064A', compiledNoBridge), false);

  // yaaBridge independent from wawBridge and non-transitive
  const yaaAndGroup = assertValidHamzaConfig({
    equivalenceGroups: [['\u0621', '\u0626']],
    riwayahBridges: { wawBridge: false, yaaBridge: true },
  });
  const compiledYaa = compileHamzaEquivalence(yaaAndGroup, { unifyAlef: true });
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0626', '\u064A', compiledYaa), true);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u064A', '\u0626', compiledYaa), true);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0621', '\u064A', compiledYaa), false);
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0624', '\u0648', compiledYaa), false);
});

test('4. Migration priority, legacy isolation, and independence of existing orthographic rules & أ/إ precedence', () => {
  // Legacy unifyHamzaSeats: true (no hamzaConfig) -> legacy_hamza_compat (yaaBridge: false)
  const legacyTrueMig = migrateHamzaConfig({ unifyHamzaSeats: true });
  assert.equal(legacyTrueMig.source, 'legacy_unify_hamza_seats_true');
  assert.deepEqual(legacyTrueMig.hamzaConfig, LEGACY_TRUE_MIGRATED_HAMZA_CONFIG);
  assert.equal(legacyTrueMig.hamzaConfig.presetKind, 'legacy_hamza_compat');
  assert.equal(legacyTrueMig.hamzaConfig.riwayahBridges.wawBridge, true);
  assert.equal(legacyTrueMig.hamzaConfig.riwayahBridges.yaaBridge, false);

  // Does not pollute DEFAULT_ORTHOGRAPHIC_RULES for new users
  assert.equal(DEFAULT_ORTHOGRAPHIC_RULES.unifyHamzaSeats, false);
  assert.deepEqual(DEFAULT_ORTHOGRAPHIC_RULES.hamzaConfig, STRICT_HAMZA_CONFIG);

  // Legacy unifyHamzaSeats: false -> strict
  const legacyFalseMig = migrateHamzaConfig({ unifyHamzaSeats: false });
  assert.equal(legacyFalseMig.source, 'legacy_unify_hamza_seats_false');
  assert.deepEqual(legacyFalseMig.hamzaConfig, STRICT_HAMZA_CONFIG);

  // Explicit hamzaConfig takes priority over legacy unifyHamzaSeats: true
  const overrideRules = resolveOrthographicRules({
    unifyAlef: false,
    unifyHamzaSeats: true,
    hamzaConfig: STRICT_HAMZA_CONFIG,
    unifyTaaMarbutaAndHaa: true,
    unifyAlifMaqsuraAndYaa: true,
    ignoreDiacriticsAndMarks: true,
    matchScope: 'whole_word',
  });
  assert.deepEqual(overrideRules.hamzaConfig, STRICT_HAMZA_CONFIG);
  assert.equal(overrideRules.unifyHamzaSeats, false);
  // Independent toggles & matchScope untouched
  assert.equal(overrideRules.unifyAlef, false);
  assert.equal(overrideRules.unifyTaaMarbutaAndHaa, true);
  assert.equal(overrideRules.unifyAlifMaqsuraAndYaa, true);
  assert.equal(overrideRules.ignoreDiacriticsAndMarks, true);
  assert.equal(overrideRules.matchScope, 'whole_word');

  // Invalid hamzaConfig with legacy unifyHamzaSeats: true is explicitly rejected,
  // NOT silently fallen back to legacy_hamza_compat
  const rejectedWithLegacy = resolveOrthographicRulesWithDiagnostics({
    unifyHamzaSeats: true,
    hamzaConfig: { equivalenceGroups: [['\u0621', '\u0648']] } as never,
    unifyAlifMaqsuraAndYaa: true,
  });
  assert.equal(rejectedWithLegacy.hamzaSource, 'rejected_invalid_hamza_config');
  assert.ok(rejectedWithLegacy.hamzaIssues.length > 0);
  assert.deepEqual(rejectedWithLegacy.rules.hamzaConfig, STRICT_HAMZA_CONFIG);
  assert.equal(rejectedWithLegacy.rules.unifyHamzaSeats, false);
  assert.equal(rejectedWithLegacy.rules.unifyAlifMaqsuraAndYaa, true);

  // Alef vs أ/إ precedence independence without affecting آ and ٱ
  const alefWinsConfig = assertValidHamzaConfig({
    equivalenceGroups: [['\u0621', '\u0623']], // {ء, أ}
    alefHamzaPrecedence: 'alef_wins_when_unified',
  });
  const compiledAlefWins = compileHamzaEquivalence(alefWinsConfig, {
    unifyAlef: true,
  });
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0623', '\u0627', compiledAlefWins), true); // أ <-> ا
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0623', '\u0621', compiledAlefWins), false); // unifyAlef wins over {ء,أ}
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0622', '\u0627', compiledAlefWins), true); // آ <-> ا
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0671', '\u0627', compiledAlefWins), true); // ٱ <-> ا

  const hamzaOverridesConfig = assertValidHamzaConfig({
    equivalenceGroups: [['\u0621', '\u0623']], // {ء, أ}
    alefHamzaPrecedence: 'hamza_group_overrides_alef',
  });
  const compiledHamzaWins = compileHamzaEquivalence(hamzaOverridesConfig, {
    unifyAlef: true,
  });
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0623', '\u0621', compiledHamzaWins), true); // {ء,أ} overrides
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0623', '\u0627', compiledHamzaWins), false); // أ not unified with ا
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0625', '\u0627', compiledHamzaWins), true); // إ not in group -> still unified with ا
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0622', '\u0627', compiledHamzaWins), true); // آ stays unified with ا
  assert.equal(doSymbolsMatchUnderHamzaConfig('\u0671', '\u0627', compiledHamzaWins), true); // ٱ stays unified with ا
});

test('5. Signature determinism (group/member order invariance), sensitivity, storage persistence, and cache separation', () => {
  const configOrderA = assertValidHamzaConfig({
    equivalenceGroups: [
      ['\u0624', '\u0621'],
      ['\u0655', '\u0654'],
    ],
    riwayahBridges: { wawBridge: true, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  });
  const configOrderB = assertValidHamzaConfig({
    equivalenceGroups: [
      ['\u0654', '\u0655'],
      ['\u0621', '\u0624'],
    ],
    riwayahBridges: { wawBridge: true, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  });

  assert.equal(
    serializeHamzaConfigSignature(configOrderA),
    serializeHamzaConfigSignature(configOrderB)
  );
  assert.equal(
    serializeRulesSignature({ ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: configOrderA }),
    serializeRulesSignature({ ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: configOrderB })
  );

  // Changing equivalence membership or either bridge or precedence MUST change signature
  const changedMembership = assertValidHamzaConfig({
    equivalenceGroups: [
      ['\u0621', '\u0624', '\u0626'],
      ['\u0654', '\u0655'],
    ],
    riwayahBridges: { wawBridge: true, yaaBridge: false },
  });
  const toggledWaw = assertValidHamzaConfig({
    equivalenceGroups: [
      ['\u0621', '\u0624'],
      ['\u0654', '\u0655'],
    ],
    riwayahBridges: { wawBridge: false, yaaBridge: false },
  });
  const toggledYaa = assertValidHamzaConfig({
    equivalenceGroups: [
      ['\u0621', '\u0624'],
      ['\u0654', '\u0655'],
    ],
    riwayahBridges: { wawBridge: true, yaaBridge: true },
  });
  const toggledPrecedence = assertValidHamzaConfig({
    equivalenceGroups: [
      ['\u0621', '\u0624'],
      ['\u0654', '\u0655'],
    ],
    riwayahBridges: { wawBridge: true, yaaBridge: false },
    alefHamzaPrecedence: 'hamza_group_overrides_alef',
  });

  const baseSig = serializeRulesSignature({
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    hamzaConfig: configOrderA,
  });
  assert.notEqual(
    baseSig,
    serializeRulesSignature({ ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: changedMembership })
  );
  assert.notEqual(
    baseSig,
    serializeRulesSignature({ ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: toggledWaw })
  );
  assert.notEqual(
    baseSig,
    serializeRulesSignature({ ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: toggledYaa })
  );
  assert.notEqual(
    baseSig,
    serializeRulesSignature({ ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: toggledPrecedence })
  );

  // v1 & v2 localStorage roundtrip + rejection of invalid saves
  withMockLocalStorage(store => {
    // Legacy v1 active rules without hamzaConfig
    store.set(
      'surah_lab_active_orthographic_rules_v1',
      JSON.stringify({
        unifyAlef: false,
        unifyHamzaSeats: true,
        unifyTaaMarbutaAndHaa: true,
        unifyAlifMaqsuraAndYaa: false,
        ignoreDiacriticsAndMarks: true,
        matchScope: 'whole_word',
      })
    );
    const loadedV1 = loadActiveOrthographicRules();
    assert.deepEqual(loadedV1.hamzaConfig, LEGACY_TRUE_MIGRATED_HAMZA_CONFIG);
    assert.equal(loadedV1.unifyAlef, false);
    assert.equal(loadedV1.unifyTaaMarbutaAndHaa, true);
    assert.equal(loadedV1.ignoreDiacriticsAndMarks, true);
    assert.equal(loadedV1.matchScope, 'whole_word');

    // Save & reload custom v2 config
    const customRules = resolveOrthographicRules({
      unifyAlef: true,
      hamzaConfig: configOrderA,
      matchScope: 'whole_word',
    });
    saveActiveOrthographicRules(customRules);
    const reloadedV2 = loadActiveOrthographicRules();
    assert.deepEqual(reloadedV2, customRules);

    // Invalid saveActiveOrthographicRules is rejected without clobbering valid stored config
    saveActiveOrthographicRules({
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      hamzaConfig: { equivalenceGroups: [['\u0621', '\u0648']] } as never,
    });
    assert.deepEqual(loadActiveOrthographicRules(), customRules);

    // Custom presets save/load/delete + invalid preset rejection
    const afterInvalidPresetSave = saveCustomOrthographicPreset('قالب مرفوض', {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      hamzaConfig: { equivalenceGroups: [['\u0621']] } as never,
    });
    assert.equal(afterInvalidPresetSave.length, BUILTIN_ORTHOGRAPHIC_PRESETS.length);

    const afterValidSave = saveCustomOrthographicPreset('همزة مخصصة', customRules);
    assert.equal(afterValidSave.length, BUILTIN_ORTHOGRAPHIC_PRESETS.length + 1);
    const loadedPresets = loadOrthographicPresets();
    const savedPreset = loadedPresets.find(p => p.name === 'همزة مخصصة');
    assert.ok(savedPreset);
    assert.deepEqual(savedPreset.rules.hamzaConfig, configOrderA);

    const afterDelete = deleteCustomOrthographicPreset(savedPreset.id);
    assert.equal(afterDelete.length, BUILTIN_ORTHOGRAPHIC_PRESETS.length);
  });

  // SearchEngine cache keys never collide across different hamzaConfig standards
  const shared = getSharedSearchEngine();
  const engine = new UnifiedQuranSearchEngine(
    shared.getCorpus('hafs'),
    shared.getCorpus('warsh')
  );
  engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: STRICT_HAMZA_CONFIG },
  });
  engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: configOrderA },
  });
  engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: toggledWaw },
  });

  const orthoCache = (engine as unknown as { orthoCache: Map<string, unknown> }).orthoCache;
  assert.equal(
    orthoCache.size,
    3,
    'Three distinct hamzaConfig standards must populate 3 separate orthoCache entries without reuse'
  );

  // Reordering groups/members ONLY reuses the existing cache entry cleanly
  engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, hamzaConfig: configOrderB },
  });
  assert.equal(
    orthoCache.size,
    3,
    'Equivalent hamzaConfig with reordered groups/members must share the same cache key'
  );
});
