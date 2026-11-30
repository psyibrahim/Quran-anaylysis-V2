import test from 'node:test';
import assert from 'node:assert/strict';
import {
  StatisticalStandardProfile
} from '../src/types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  ADVANCED_PHONETIC_PROFILE,
  BUILT_IN_PROFILES,
  LAAM_ALIF_CATEGORY,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
  loadStoredStandards,
  saveStoredStandards
} from '../src/utils/statisticalStandardsEngine';
import { extractCategoryHighlightSpans } from '../src/utils/fingerprintLetterHighlight';

function makeProfile(
  overrides: Partial<StatisticalStandardProfile>,
  contextualUpdates: Record<string, boolean> = {}
): StatisticalStandardProfile {
  const base: StatisticalStandardProfile = JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
  const contextualRules = (overrides.contextualRules ?? base.contextualRules).map(r => {
    if (r.id in contextualUpdates) {
      return { ...r, enabled: contextualUpdates[r.id] };
    }
    if (r.type in contextualUpdates) {
      return { ...r, enabled: contextualUpdates[r.type] };
    }
    return r;
  });

  const merged: StatisticalStandardProfile = {
    ...base,
    ...overrides,
    contextualRules
  };
  merged.hash = computeStatisticalProfileHash(merged);
  return merged;
}

test('Fix 1: Shaddah Gemination + Laam-Alif Overlap', async (t) => {
  await t.test('1.1 «إِلَّا» with both rule_laam_alif and rule_shaddah_gemination enabled applies shaddah only to ل and never duplicates لا', () => {
    const profile = makeProfile(
      {
        id: 'test_shaddah_and_laam_alif',
        name: 'تضعيف الشدة مع اللام ألف',
        categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
      },
      {
        rule_laam_alif: true,
        rule_shaddah_gemination: true
      }
    );

    const text = 'إِلَّا';
    const res = analyzeTextWithStandard(text, profile);

    // Expected units: [ا (alif), لا (laam_alif), ل (laam from shaddah)] -> total 3
    assert.equal(res.totalUnits, 3);
    assert.equal(res.categoryCounts['alif'], 1);
    assert.equal(res.categoryCounts['laam_alif'], 1);
    assert.equal(res.categoryCounts['laam'], 1);

    const laUnits = res.units.filter(u => u.categoryId === 'laam_alif');
    assert.equal(laUnits.length, 1, 'laam_alif must NOT be duplicated in units');
    assert.deepEqual(
      res.units.map(u => u.categoryId),
      ['alif', 'laam_alif', 'laam']
    );

    // Verify sourceCharIndex and sourceEndCharIndex on the laam_alif unit
    // 'إِلَّا' -> [0:'إ', 1:'ِ', 2:'ل', 3:'ّ', 4:'َ', 5:'ا']
    assert.equal(laUnits[0].sourceCharIndex, 2);
    assert.equal(laUnits[0].sourceEndCharIndex, 6);

    const shaddahLaamUnit = res.units[2];
    assert.equal(shaddahLaamUnit.categoryId, 'laam');
    assert.equal(shaddahLaamUnit.sourceGrapheme, '\u0651');
    assert.equal(shaddahLaamUnit.sourceCharIndex, 3);
    assert.equal(shaddahLaamUnit.isContextual, true);

    // Highlight spans: laam_alif covers لَّا once; standalone laam has 0 physical highlight spans
    const laSpans = extractCategoryHighlightSpans(text, 'laam_alif', profile, 'لا');
    assert.equal(laSpans.length, 1);
    assert.equal(text.slice(laSpans[0].rawStart, laSpans[0].rawEnd), 'لَّا');

    const laamSpans = extractCategoryHighlightSpans(text, 'laam', profile, 'ل');
    assert.equal(laamSpans.length, 0);
  });

  await t.test('1.2 Reversed combining order (fatha before shaddah: إِلَّا) and word-initial لَّا both avoid duplicating لا', () => {
    const profile = makeProfile(
      {
        id: 'test_shaddah_laam_alif_orders',
        categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
      },
      {
        rule_laam_alif: true,
        rule_shaddah_gemination: true
      }
    );

    // Fatha (\u064E) before Shaddah (\u0651)
    const reversedOrderText = '\u0625\u0650\u0644\u064E\u0651\u0627';
    const revRes = analyzeTextWithStandard(reversedOrderText, profile);
    assert.equal(revRes.categoryCounts['laam_alif'], 1);
    assert.equal(revRes.categoryCounts['laam'], 1);
    assert.equal(revRes.categoryCounts['alif'], 1);
    assert.equal(revRes.units.filter(u => u.categoryId === 'laam_alif').length, 1);

    // Initial geminated Laam-Alif
    const initialRes = analyzeTextWithStandard('لَّا', profile);
    assert.deepEqual(
      initialRes.units.map(u => u.categoryId),
      ['laam_alif', 'laam']
    );
    assert.equal(initialRes.categoryCounts['laam_alif'], 1);
    assert.equal(initialRes.categoryCounts['laam'], 1);
  });

  await t.test('1.3 Custom mapping on ل is respected when shaddah occurs inside laam_alif', () => {
    const customLaamCat = {
      id: 'custom_laam_cat',
      label: 'لام مخصصة',
      symbol: 'لم',
      orderIndex: 30,
      isCustom: true
    };
    const profile = makeProfile(
      {
        id: 'test_custom_laam_shaddah',
        categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY, customLaamCat],
        mappingRules: {
          ...BASELINE_STANDARD_PROFILE.mappingRules,
          'ل': {
            sourceGrapheme: 'ل',
            sourceName: 'لام',
            action: 'map_single',
            targetCategoryId: 'custom_laam_cat',
            description: 'إسناد اللام إلى فئة مخصصة'
          }
        }
      },
      {
        rule_laam_alif: true,
        rule_shaddah_gemination: true
      }
    );

    const res = analyzeTextWithStandard('أَلَّا', profile);
    assert.equal(res.categoryCounts['laam_alif'], 1);
    assert.equal(res.categoryCounts['custom_laam_cat'], 1);
    assert.equal(res.categoryCounts['laam'] || 0, 0);
    assert.deepEqual(
      res.units.map(u => u.categoryId),
      ['alif', 'laam_alif', 'custom_laam_cat']
    );
  });

  await t.test('1.4 Laam-Alif without Shaddah remains untouched when both rules are enabled', () => {
    const profile = makeProfile(
      {
        id: 'test_la_no_shaddah',
        categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
      },
      {
        rule_laam_alif: true,
        rule_shaddah_gemination: true
      }
    );

    const resLa = analyzeTextWithStandard('لَا', profile);
    assert.deepEqual(resLa.units.map(u => u.categoryId), ['laam_alif']);
    assert.equal(resLa.categoryCounts['laam_alif'], 1);
    assert.equal(resLa.categoryCounts['laam'], 0);
    assert.equal(resLa.categoryCounts['alif'], 0);

    const resArd = analyzeTextWithStandard('ٱلْأَرْضِ', profile);
    assert.deepEqual(resArd.units.map(u => u.categoryId), ['alif', 'laam_alif', 'raa', 'daad']);
  });

  await t.test('1.5 Words with Shaddah and NO Laam-Alif remain unchanged', () => {
    const profile = makeProfile(
      {
        id: 'test_shaddah_no_la',
        categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
      },
      {
        rule_laam_alif: true,
        rule_shaddah_gemination: true
      }
    );

    const resRabbi = analyzeTextWithStandard('رَبِّ', profile);
    assert.deepEqual(resRabbi.units.map(u => u.categoryId), ['raa', 'baa', 'baa']);
    assert.equal(resRabbi.categoryCounts['baa'], 2);

    const resInna = analyzeTextWithStandard('إِنَّ', profile);
    assert.deepEqual(resInna.units.map(u => u.categoryId), ['alif', 'noon', 'noon']);
    assert.equal(resInna.categoryCounts['noon'], 2);

    const resAllah = analyzeTextWithStandard('ٱللَّهُ', profile);
    assert.deepEqual(resAllah.units.map(u => u.categoryId), ['alif', 'laam', 'laam', 'laam', 'haa']);
    assert.equal(resAllah.categoryCounts['laam'], 3);
    assert.equal(resAllah.categoryCounts['laam_alif'], 0);
  });

  await t.test('1.6 «إِلَّا» with rule_laam_alif enabled and rule_shaddah_gemination disabled excludes shaddah cleanly', () => {
    const profile = makeProfile(
      {
        id: 'test_la_without_shaddah_rule',
        categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
      },
      {
        rule_laam_alif: true,
        rule_shaddah_gemination: false
      }
    );

    const res = analyzeTextWithStandard('إِلَّا', profile);
    assert.deepEqual(res.units.map(u => u.categoryId), ['alif', 'laam_alif']);
    assert.equal(res.categoryCounts['laam_alif'], 1);
    assert.equal(res.categoryCounts['laam'], 0);
    assert.equal(res.categoryCounts['alif'], 1);
    assert.ok(res.excludedGraphemes.some(e => e.grapheme === '\u0651'));
  });
});

test('Fix 2: Independence of rule_maddah_expansion', async (t) => {
  await t.test('2.1 rule_maddah_expansion enabled expands \u0622 even when mappingRules["\u0622"].action is map_single', () => {
    const profile = makeProfile(
      {
        id: 'test_maddah_enabled_without_map_multi'
      },
      {
        rule_maddah_expansion: true
      }
    );

    // Precondition: baseline mappingRules['\u0622'] is 'map_single'
    assert.equal(profile.mappingRules['\u0622'].action, 'map_single');

    const res = analyzeTextWithStandard('آمَنَ', profile);
    assert.equal(res.totalUnits, 4);
    assert.deepEqual(res.units.map(u => u.categoryId), ['alif', 'alif', 'meem', 'noon']);
    assert.equal(res.categoryCounts['alif'], 2);
    assert.equal(res.units[0].unitIndexInChar, 0);
    assert.equal(res.units[1].unitIndexInChar, 1);
    assert.equal(res.units[0].sourceCharIndex, 0);
    assert.equal(res.units[1].sourceCharIndex, 0);
    assert.equal(res.units[0].sourceGrapheme, '\u0622');
    assert.equal(res.units[1].sourceGrapheme, '\u0622');
  });

  await t.test('2.2 rule_maddah_expansion disabled prevents \u0622 expansion even if mappingRules["\u0622"] has stale map_multi', () => {
    const profile = makeProfile(
      {
        id: 'test_maddah_disabled_with_stale_map_multi',
        mappingRules: {
          ...BASELINE_STANDARD_PROFILE.mappingRules,
          '\u0622': {
            sourceGrapheme: '\u0622',
            sourceName: 'ألف ممدودة فوقها مدة',
            action: 'map_multi',
            targetCategoryId: 'alif',
            producedUnits: ['ا', 'ا'],
            description: 'بقايا map_multi قديمة'
          }
        }
      },
      {
        rule_maddah_expansion: false
      }
    );

    const res = analyzeTextWithStandard('آمَنَ', profile);
    assert.equal(res.totalUnits, 3, 'Maddah must NOT expand when rule_maddah_expansion is disabled');
    assert.deepEqual(res.units.map(u => u.categoryId), ['alif', 'meem', 'noon']);
    assert.equal(res.categoryCounts['alif'], 1);
    assert.equal(res.units[0].unitIndexInChar, 0);
    assert.equal(res.units[0].isContextual, false);
  });

  await t.test('2.3 Explicit exclude on \u0622 still excludes even if rule_maddah_expansion is enabled', () => {
    const profile = makeProfile(
      {
        id: 'test_maddah_exclude',
        mappingRules: {
          ...BASELINE_STANDARD_PROFILE.mappingRules,
          '\u0622': {
            sourceGrapheme: '\u0622',
            sourceName: 'ألف ممدودة',
            action: 'exclude',
            description: 'استبعاد صريح'
          }
        }
      },
      {
        rule_maddah_expansion: true
      }
    );

    const res = analyzeTextWithStandard('آمَنَ', profile);
    assert.equal(res.totalUnits, 2);
    assert.deepEqual(res.units.map(u => u.categoryId), ['meem', 'noon']);
    assert.ok(res.excludedGraphemes.some(e => e.grapheme === '\u0622'));
  });

  await t.test('2.4 Built-in presets compatibility (ADVANCED_PHONETIC_PROFILE expands \u0622; others do not)', () => {
    const sample = 'آمَنَ';

    const advRes = analyzeTextWithStandard(sample, ADVANCED_PHONETIC_PROFILE);
    assert.equal(advRes.totalUnits, 4);
    assert.equal(advRes.categoryCounts['alif'], 2);

    for (const preset of BUILT_IN_PROFILES) {
      if (preset.id === ADVANCED_PHONETIC_PROFILE.id) continue;
      const maddahRule = preset.contextualRules.find(
        r => r.id === 'rule_maddah_expansion' || r.type === 'maddah_expansion'
      );
      assert.equal(maddahRule?.enabled ?? false, false, `${preset.id} must have rule_maddah_expansion disabled`);
      const res = analyzeTextWithStandard(sample, preset);
      assert.equal(res.totalUnits, 3, `${preset.id} must NOT expand \u0622`);
    }
  });

  await t.test('2.5 Interaction of rule_maddah_expansion with rule_laam_alif and visual highlighting', () => {
    const profile = makeProfile(
      {
        id: 'test_maddah_plus_laam_alif',
        categories: [...BASELINE_STANDARD_PROFILE.categories, LAAM_ALIF_CATEGORY]
      },
      {
        rule_maddah_expansion: true,
        rule_laam_alif: true
      }
    );

    // Standalone آ expands to 2 alif units, while لآ forms 1 laam_alif unit
    const text = 'آمَنَ لَآيَةً';
    const res = analyzeTextWithStandard(text, profile);
    assert.equal(res.categoryCounts['alif'], 2);
    assert.equal(res.categoryCounts['laam_alif'], 1);

    // Highlight spans on 'آ' yield 1 visual span (unitIndexInChar > 0 skipped)
    const alifSpans = extractCategoryHighlightSpans(text, 'alif', profile, 'ا');
    assert.equal(alifSpans.length, 1);
    assert.equal(text.slice(alifSpans[0].rawStart, alifSpans[0].rawEnd), 'آ');
  });

  await t.test('2.6 Save & restore persistence preserves rule_maddah_expansion independence', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as any).localStorage;
    (globalThis as any).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      }
    };

    try {
      const customExpanded = makeProfile(
        { id: 'persisted_maddah_on', isBuiltIn: false },
        { rule_maddah_expansion: true }
      );
      const customDisabledWithStaleMulti = makeProfile(
        {
          id: 'persisted_maddah_off_stale',
          isBuiltIn: false,
          mappingRules: {
            ...BASELINE_STANDARD_PROFILE.mappingRules,
            '\u0622': {
              sourceGrapheme: '\u0622',
              sourceName: 'ألف ممدودة',
              action: 'map_multi',
              targetCategoryId: 'alif',
              producedUnits: ['ا', 'ا'],
              description: 'stale map_multi'
            }
          }
        },
        { rule_maddah_expansion: false }
      );

      saveStoredStandards({
        version: 1,
        activeProfileId: customExpanded.id,
        customProfiles: [customExpanded, customDisabledWithStaleMulti]
      });

      const loaded = loadStoredStandards();
      const restoredExpanded = loaded.customProfiles.find(p => p.id === customExpanded.id)!;
      const restoredDisabled = loaded.customProfiles.find(p => p.id === customDisabledWithStaleMulti.id)!;

      assert.ok(restoredExpanded);
      assert.ok(restoredDisabled);

      const resExpanded = analyzeTextWithStandard('آمَنَ', restoredExpanded);
      const resDisabled = analyzeTextWithStandard('آمَنَ', restoredDisabled);

      assert.equal(resExpanded.totalUnits, 4);
      assert.equal(resExpanded.categoryCounts['alif'], 2);

      assert.equal(resDisabled.totalUnits, 3);
      assert.equal(resDisabled.categoryCounts['alif'], 1);
    } finally {
      if (prevStorage === undefined) {
        delete (globalThis as any).localStorage;
      } else {
        (globalThis as any).localStorage = prevStorage;
      }
    }
  });
});
