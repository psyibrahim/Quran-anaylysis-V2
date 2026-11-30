import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  DEFAULT_ORTHOGRAPHIC_RULES,
  deleteCustomOrthographicPreset,
  getSharedSearchEngine,
  HAMZA_FORM_SYMBOLS,
  HamzaNormalizationConfig,
  loadActiveOrthographicRules,
  loadOrthographicPresets,
  OrthographicRulesConfig,
  resolveOrthographicRules,
  saveActiveOrthographicRules,
  saveCustomOrthographicPreset,
  serializeRulesSignature,
  STRICT_HAMZA_CONFIG,
} from '../src/search/index';
import {
  addSymbolToHamzaGroup,
  applyHamzaConfigToRules,
  createHamzaGroupFromSelection,
  deleteHamzaGroup,
  getEffectiveHamzaConfig,
  HAMZA_SYMBOL_META,
  removeSymbolFromHamzaGroup,
  setHamzaAlefPrecedence,
  setHamzaWawBridge,
  setHamzaYaaBridge,
  summarizeHamzaConfig,
} from '../src/components/search/hamzaPanelHelpers';
import { OrthographicSettingsPanel } from '../src/components/search/OrthographicSettingsPanel';
import { SearchModeControl } from '../src/components/search/SearchModeControl';

const engine = getSharedSearchEngine();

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

function renderPanel(
  rules: OrthographicRulesConfig,
  activePresetId: string | null = null,
  defaultTab: 'normalization' | 'hamza' = 'hamza'
): string {
  return renderToStaticMarkup(
    React.createElement(OrthographicSettingsPanel, {
      rules,
      presets: BUILTIN_ORTHOGRAPHIC_PRESETS,
      activePresetId,
      defaultTab,
      onUpdateRule: () => {},
      onApplyPreset: () => {},
      onSavePreset: () => {},
      onDeletePreset: () => {},
      onResetDefaults: () => {},
      onClose: () => {},
    })
  );
}

test('1 & 11. Strict standard on first use & compat preset is never active by default', () => {
  withMockLocalStorage(() => {
    const active = loadActiveOrthographicRules();
    const presets = loadOrthographicPresets();
    const activeSig = serializeRulesSignature(active);
    const activePreset = presets.find(p => serializeRulesSignature(p.rules) === activeSig);

    assert.equal(active.hamzaConfig?.presetKind, 'strict');
    assert.deepEqual(active.hamzaConfig?.equivalenceGroups, []);
    assert.equal(active.hamzaConfig?.riwayahBridges.wawBridge, false);
    assert.equal(active.hamzaConfig?.riwayahBridges.yaaBridge, false);
    assert.equal(active.unifyHamzaSeats, false);

    assert.equal(activePreset?.id, 'builtin_balanced');
    assert.notEqual(activePreset?.id, 'builtin_hafs_warsh_compat');

    const compatPreset = presets.find(p => p.id === 'builtin_hafs_warsh_compat');
    assert.ok(compatPreset, 'Optional compatibility preset must remain available');

    // Tab 1: Matching & Normalization exclusively contains match scope and normalization rules
    const normalizationHtml = renderPanel(active, activePreset?.id ?? null, 'normalization');
    assert.ok(normalizationHtml.includes('المطابقة والتطبيع'));
    assert.ok(normalizationHtml.includes('الهمزة وجسور الرواية'));
    assert.ok(normalizationHtml.includes('نطاق المطابقة داخل الكلمات'));
    assert.ok(normalizationHtml.includes('قواعد التطبيع الحرفي والضبط'));
    assert.ok(normalizationHtml.includes('قالب اختياري'));
    assert.ok(normalizationHtml.includes('إغلاق'));
    assert.equal(normalizationHtml.includes('لا توجد مجموعات تكافؤ'), false);

    // Tab 2: Hamza & Riwayah Bridges shows equivalence groups, bridges, and precedence section
    const hamzaHtml = renderPanel(active, activePreset?.id ?? null, 'hamza');
    assert.ok(hamzaHtml.includes('المعيار الصارم: كل صورة همزة مستقلة'));
    assert.ok(hamzaHtml.includes('تخصيص الهمزة وجسور الرواية'));
    assert.ok(hamzaHtml.includes('جسور الرواية المستقلة'));
    assert.ok(hamzaHtml.includes('تفاصيل متقدمة: أسبقية أ وإ عند تفعيل «توحيد الألفات»'));
    assert.ok(hamzaHtml.includes('لا توجد مجموعات تكافؤ'));
    assert.equal(hamzaHtml.includes('نطاق المطابقة داخل الكلمات'), false);

    const controlHtml = renderToStaticMarkup(
      React.createElement(SearchModeControl, {
        mode: 'orthographic',
        onModeChange: () => {},
        rules: active,
        presets,
        activePresetId: activePreset?.id ?? null,
        isSettingsOpen: false,
        onToggleSettings: () => {},
        onUpdateRule: () => {},
        onApplyPreset: () => {},
        onSavePreset: () => {},
        onDeletePreset: () => {},
        onResetDefaults: () => {},
      })
    );
    assert.ok(controlHtml.includes('الهمزة: صارم'));
    assert.ok(controlHtml.includes('إعدادات الإملاء'));
    assert.equal(controlHtml.includes('إخفاء الإعدادات'), false);
    assert.equal(controlHtml.includes('data-testid="orthographic-settings-panel"'), false);
  });
});

test('2 & 3. Equivalence group creation, editing, deletion, singleton prevention, and disjointness', () => {
  assert.equal(HAMZA_SYMBOL_META.length, 7);
  assert.deepEqual(
    HAMZA_SYMBOL_META.map(m => m.symbol),
    [...HAMZA_FORM_SYMBOLS]
  );

  // Reject singleton selection (< 2 symbols)
  const singletonAttempt = createHamzaGroupFromSelection(STRICT_HAMZA_CONFIG, ['\u0621']);
  assert.deepEqual(singletonAttempt.equivalenceGroups, []);
  assert.equal(singletonAttempt.presetKind, 'strict');

  // Create group {ء, ؤ}
  const groupOne = createHamzaGroupFromSelection(STRICT_HAMZA_CONFIG, ['\u0624', '\u0621']);
  assert.equal(groupOne.presetKind, 'custom');
  assert.deepEqual(groupOne.equivalenceGroups, [['\u0621', '\u0624']]);

  // Add ئ into existing group 0 -> {ء, ؤ, ئ}
  const expanded = addSymbolToHamzaGroup(groupOne, '\u0626', 0);
  assert.deepEqual(expanded.equivalenceGroups, [['\u0621', '\u0624', '\u0626']]);

  // Move ئ and ٔ into a second group -> {ء, ؤ} and {ئ, ٔ} (zero duplication across groups!)
  const twoGroups = createHamzaGroupFromSelection(expanded, ['\u0626', '\u0654']);
  assert.deepEqual(twoGroups.equivalenceGroups, [
    ['\u0621', '\u0624'],
    ['\u0626', '\u0654'],
  ]);

  // Creating a group with ؤ and ٕ removes ؤ from group {ء, ؤ}, dissolving the leftover singleton {ء}!
  const movedDissolved = createHamzaGroupFromSelection(twoGroups, ['\u0624', '\u0655']);
  assert.deepEqual(movedDissolved.equivalenceGroups, [
    ['\u0624', '\u0655'],
    ['\u0626', '\u0654'],
  ]);

  // Detaching a symbol from a 2-symbol group automatically dissolves it (never leaves 1-symbol group)
  const detached = removeSymbolFromHamzaGroup(movedDissolved, '\u0624');
  assert.deepEqual(detached.equivalenceGroups, [['\u0626', '\u0654']]);

  // Deleting remaining group restores strict presetKind
  const deleted = deleteHamzaGroup(detached, 0);
  assert.deepEqual(deleted.equivalenceGroups, []);
  assert.equal(deleted.presetKind, 'strict');
});

test('4, 5, 6 & 7. Independent Waw/Yaa bridges, independence from groups, and non-transitivity proof', () => {
  // 4. Toggle Waw bridge alone on/off
  const wawOn = setHamzaWawBridge(STRICT_HAMZA_CONFIG, true);
  assert.equal(wawOn.riwayahBridges.wawBridge, true);
  assert.equal(wawOn.riwayahBridges.yaaBridge, false);
  assert.deepEqual(wawOn.equivalenceGroups, []);

  const rulesWawOn = applyHamzaConfigToRules(DEFAULT_ORTHOGRAPHIC_RULES, wawOn);
  assert.equal(
    engine.search('المؤمنون', { mode: 'orthographic', reading: 'warsh', orthographicRules: rulesWawOn })
      .totalMatches,
    29
  );
  assert.equal(
    engine.search('بئر', { mode: 'orthographic', reading: 'warsh', orthographicRules: rulesWawOn })
      .totalMatches,
    0
  );

  const wawOff = setHamzaWawBridge(wawOn, false);
  assert.equal(wawOff.riwayahBridges.wawBridge, false);
  assert.equal(wawOff.presetKind, 'strict');

  // 5. Toggle Yaa bridge alone on/off
  const yaaOn = setHamzaYaaBridge(STRICT_HAMZA_CONFIG, true);
  assert.equal(yaaOn.riwayahBridges.wawBridge, false);
  assert.equal(yaaOn.riwayahBridges.yaaBridge, true);
  const rulesYaaOn = applyHamzaConfigToRules(DEFAULT_ORTHOGRAPHIC_RULES, yaaOn);
  assert.equal(
    engine.search('بئر', { mode: 'orthographic', reading: 'warsh', orthographicRules: rulesYaaOn })
      .totalMatches,
    92
  );
  assert.equal(
    engine.search('المؤمنون', { mode: 'orthographic', reading: 'warsh', orthographicRules: rulesYaaOn })
      .totalMatches,
    0
  );

  const yaaOff = setHamzaYaaBridge(yaaOn, false);
  assert.equal(yaaOff.riwayahBridges.yaaBridge, false);
  assert.equal(yaaOff.presetKind, 'strict');

  // 6. Independence of bridges and groups
  const groupThenBridge = setHamzaWawBridge(
    createHamzaGroupFromSelection(STRICT_HAMZA_CONFIG, ['\u0621', '\u0624']),
    true
  );
  assert.deepEqual(groupThenBridge.equivalenceGroups, [['\u0621', '\u0624']]);
  assert.equal(groupThenBridge.riwayahBridges.wawBridge, true);
  assert.equal(groupThenBridge.riwayahBridges.yaaBridge, false);

  const clearedGroup = deleteHamzaGroup(groupThenBridge, 0);
  assert.deepEqual(clearedGroup.equivalenceGroups, []);
  assert.equal(clearedGroup.riwayahBridges.wawBridge, true, 'Deleting group must NOT disable wawBridge');

  // 7. Non-transitivity between {ء, ؤ} and wawBridge
  const rulesCombined = applyHamzaConfigToRules(DEFAULT_ORTHOGRAPHIC_RULES, groupThenBridge);
  assert.equal(
    engine.search('المءمنون', { mode: 'orthographic', reading: 'warsh', orthographicRules: rulesCombined })
      .totalMatches,
    0
  );
  assert.equal(
    engine.search('رووف', { mode: 'orthographic', reading: 'hafs', orthographicRules: rulesCombined })
      .totalMatches,
    0
  );
  assert.equal(
    engine.search('رؤوف', { mode: 'orthographic', reading: 'hafs', orthographicRules: rulesCombined })
      .totalMatches,
    11
  );

  // Rendered UI explains non-transitivity and shows active summary
  const summary = summarizeHamzaConfig(groupThenBridge);
  assert.ok(summary.shortLabel.includes('{ء، ؤ}'));
  assert.ok(summary.shortLabel.includes('جسر الواو'));
  const html = renderPanel(rulesCombined, null, 'hamza');
  assert.ok(html.includes('ء لا يطابق و'));
});

test('8 & 9. Saving/restoring full custom hamzaConfig presets & legacy user migration integrity', () => {
  withMockLocalStorage(store => {
    // 8. Save custom preset with groups + bridges + alefHamzaPrecedence + independent rules
    let customHamza: HamzaNormalizationConfig = createHamzaGroupFromSelection(
      STRICT_HAMZA_CONFIG,
      ['\u0621', '\u0623']
    );
    customHamza = setHamzaYaaBridge(customHamza, true);
    customHamza = setHamzaAlefPrecedence(customHamza, 'hamza_group_overrides_alef');

    const baseRules: OrthographicRulesConfig = {
      unifyAlef: true,
      unifyHamzaSeats: false,
      hamzaConfig: STRICT_HAMZA_CONFIG,
      unifyTaaMarbutaAndHaa: true,
      unifyAlifMaqsuraAndYaa: true,
      ignoreDiacriticsAndMarks: false,
      matchScope: 'whole_word',
    };
    const configuredRules = applyHamzaConfigToRules(baseRules, customHamza);
    saveActiveOrthographicRules(configuredRules);
    saveCustomOrthographicPreset('معيار بحثي مخصص', configuredRules);

    const reloadedActive = loadActiveOrthographicRules();
    const reloadedPresets = loadOrthographicPresets();
    const savedPreset = reloadedPresets.find(p => p.name === 'معيار بحثي مخصص');

    assert.ok(savedPreset);
    assert.deepEqual(savedPreset.rules.hamzaConfig, customHamza);
    assert.deepEqual(reloadedActive.hamzaConfig, customHamza);
    assert.equal(savedPreset.rules.unifyAlef, true);
    assert.equal(savedPreset.rules.unifyTaaMarbutaAndHaa, true);
    assert.equal(savedPreset.rules.unifyAlifMaqsuraAndYaa, true);
    assert.equal(savedPreset.rules.ignoreDiacriticsAndMarks, false);
    assert.equal(savedPreset.rules.matchScope, 'whole_word');

    // Clean delete works
    const afterDelete = deleteCustomOrthographicPreset(savedPreset.id);
    assert.equal(afterDelete.some(p => p.id === savedPreset.id), false);

    // 9. Legacy settings migration (active rules + custom preset without hamzaConfig)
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
    store.set(
      'surah_lab_orthographic_presets_v1',
      JSON.stringify([
        {
          id: 'legacy_custom_1',
          name: 'مخصص قديم',
          isBuiltIn: false,
          createdAt: 1000,
          rules: {
            unifyAlef: true,
            unifyHamzaSeats: true,
            unifyTaaMarbutaAndHaa: false,
            unifyAlifMaqsuraAndYaa: false,
            ignoreDiacriticsAndMarks: false,
            matchScope: 'partial',
          },
        },
      ])
    );

    const migratedActive = loadActiveOrthographicRules();
    assert.equal(migratedActive.hamzaConfig?.presetKind, 'legacy_hamza_compat');
    assert.equal(migratedActive.hamzaConfig?.riwayahBridges.wawBridge, true);
    assert.equal(migratedActive.hamzaConfig?.riwayahBridges.yaaBridge, false);
    assert.equal(migratedActive.unifyAlef, false);
    assert.equal(migratedActive.unifyTaaMarbutaAndHaa, true);
    assert.equal(migratedActive.ignoreDiacriticsAndMarks, true);
    assert.equal(migratedActive.matchScope, 'whole_word');

    const migratedPresets = loadOrthographicPresets();
    const migratedCustom = migratedPresets.find(p => p.id === 'legacy_custom_1');
    assert.ok(migratedCustom);
    assert.equal(migratedCustom.rules.hamzaConfig?.presetKind, 'legacy_hamza_compat');

    // Once user edits via UI (hamzaConfig is updated), hamzaConfig stays sole source of truth
    const edited = applyHamzaConfigToRules(migratedActive, STRICT_HAMZA_CONFIG);
    assert.equal(edited.hamzaConfig?.presetKind, 'strict');
    assert.equal(edited.unifyHamzaSeats, false);
    assert.equal(edited.unifyAlef, false);
    assert.equal(edited.unifyTaaMarbutaAndHaa, true);
  });
});

test('10. Single source of truth in UI (no unifyHamzaSeats toggle) & independence of the other 5 rules', () => {
  const customRulesBase: OrthographicRulesConfig = {
    unifyAlef: false,
    unifyHamzaSeats: false,
    hamzaConfig: cloneStrict(),
    unifyTaaMarbutaAndHaa: true,
    unifyAlifMaqsuraAndYaa: true,
    ignoreDiacriticsAndMarks: true,
    matchScope: 'whole_word',
  };

  let hamza = createHamzaGroupFromSelection(getEffectiveHamzaConfig(customRulesBase), [
    '\u0621',
    '\u0623',
    '\u0624',
  ]);
  hamza = setHamzaWawBridge(hamza, true);
  hamza = setHamzaYaaBridge(hamza, true);
  hamza = setHamzaAlefPrecedence(hamza, 'hamza_group_overrides_alef');

  const updated = applyHamzaConfigToRules(customRulesBase, hamza);
  assert.equal(updated.unifyAlef, false);
  assert.equal(updated.unifyTaaMarbutaAndHaa, true);
  assert.equal(updated.unifyAlifMaqsuraAndYaa, true);
  assert.equal(updated.ignoreDiacriticsAndMarks, true);
  assert.equal(updated.matchScope, 'whole_word');
  assert.deepEqual(updated.hamzaConfig, hamza);

  // Rendered panel has no legacy standalone "توحيد كراسي الهمزة" checkbox label
  const normHtml = renderPanel(updated, null, 'normalization');
  const hamzaHtml = renderPanel(updated, null, 'hamza');
  assert.equal(normHtml.includes('توحيد كراسي الهمزة'), false);
  assert.equal(hamzaHtml.includes('توحيد كراسي الهمزة'), false);
  assert.ok(normHtml.includes('توحيد الألفات'));
  assert.ok(normHtml.includes('توحيد التاء المربوطة والهاء'));
  assert.ok(normHtml.includes('توحيد الألف المقصورة والياء'));
  assert.ok(normHtml.includes('تجاهل التشكيل وعلامات الضبط'));
  assert.ok(normHtml.includes('نطاق المطابقة داخل الكلمات'));

  // Confirm resolveOrthographicRules preserves explicit hamzaConfig over stale unifyHamzaSeats
  const conflictResolved = resolveOrthographicRules({
    unifyHamzaSeats: true,
    hamzaConfig: STRICT_HAMZA_CONFIG,
  });
  assert.equal(conflictResolved.hamzaConfig?.presetKind, 'strict');
  assert.equal(conflictResolved.unifyHamzaSeats, false);
});

function cloneStrict(): HamzaNormalizationConfig {
  return {
    presetKind: 'strict',
    equivalenceGroups: [],
    riwayahBridges: { wawBridge: false, yaaBridge: false },
    alefHamzaPrecedence: 'alef_wins_when_unified',
  };
}
