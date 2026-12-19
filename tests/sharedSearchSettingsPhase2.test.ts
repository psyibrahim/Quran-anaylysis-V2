/**
 * Phase 2 Regression Tests: Shared Search Settings & Statistical Standards Sync Across Labs
 *
 * Verifies:
 * 1. Explicit activeProfile snapshot in CentralDotlessSearchOptions overrides mutable global config
 *    while preserving strict Phase 1 opt-in isolation.
 * 2. Switching between standards immediately changes search results with zero stale reads.
 * 3. Multi-term slash queries snapshot dotless config once at execution start so mid-query
 *    global config mutations cannot mix settings across terms in the same search call.
 * 4. Back-to-back searches with different standards stay strictly isolated.
 * 5. Custom profiles (cloned/modified category rules) work cleanly without mutating global config
 *    or built-in standards.
 * 6. Switching between Hafs and Warsh leaks zero settings or cached corpus entries.
 * 7. Context & UI sync invariants:
 *    - StatisticalStandardsContext syncs global dotless config synchronously on updateActiveProfileRules
 *      (both working-draft and custom-profile branches) and resetWorkingDraft.
 *    - QuranReader passes activeProfile directly inside readerDotlessSearchOption.
 *    - SearchResultsSidebarPanel dotlessSignature and searchResultGrouping dotlessKey include
 *      profile.id and profile.hash.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  getGlobalDotlessSearchConfig,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  resetGlobalDotlessSearchConfig,
  resolveEffectiveDotlessSearch,
  setGlobalDotlessSearchConfig,
} from '../src/search';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  computeStatisticalProfileHash,
  reconcileProfileCategories,
} from '../src/utils/statisticalStandardsEngine';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

function buildCustomCategoryProfile(
  id: string,
  name: string,
  base: StatisticalStandardProfile,
  mergeOverrides: Record<string, string>
): StatisticalStandardProfile {
  const cloned = JSON.parse(JSON.stringify(base)) as StatisticalStandardProfile;
  cloned.id = id;
  cloned.name = name;
  cloned.isBuiltIn = false;
  cloned.creationOrigin = 'user_created';

  for (const [sourceChar, targetCategoryId] of Object.entries(mergeOverrides)) {
    const existingRule = cloned.mappingRules?.[sourceChar];
    if (existingRule) {
      cloned.mappingRules[sourceChar] = {
        ...existingRule,
        targetCategoryId,
      };
    }
  }

  cloned.categories = reconcileProfileCategories(cloned);
  cloned.hash = computeStatisticalProfileHash(cloned);
  return cloned;
}

function getCategoryIdForLetter(profile: StatisticalStandardProfile, letter: string): string {
  const catId = profile.mappingRules?.[letter]?.targetCategoryId;
  assert.ok(catId, `Expected mappingRule targetCategoryId for ${letter} in profile ${profile.id}`);
  return catId;
}

test('1. Explicit activeProfile snapshot in CentralDotlessSearchOptions overrides global config while preserving opt-in isolation', () => {
  try {
    setGlobalDotlessSearchConfig({
      enabled: false,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
      activeProfile: BASELINE_STANDARD_PROFILE,
    });

    // Strict opt-in still enforced even if activeProfile is supplied without enabled: true
    assert.equal(
      resolveEffectiveDotlessSearch({ activeProfile: DOTLESS_CATEGORIES_PROFILE }),
      null
    );
    assert.equal(
      resolveEffectiveDotlessSearch({
        enabled: false,
        activeProfile: DOTLESS_CATEGORIES_PROFILE,
      }),
      null
    );

    // Explicit enabled: true + activeProfile overrides global activeProfile without mutating it
    const resolved = resolveEffectiveDotlessSearch({
      enabled: true,
      dotlessMatchMode: 'category',
      standaloneHamzaMode: 'distinct',
      activeProfile: DOTLESS_CATEGORIES_PROFILE,
    });
    assert.ok(resolved);
    assert.equal(resolved.profile.id, DOTLESS_CATEGORIES_PROFILE.id);
    assert.equal(resolved.dotlessMatchMode, 'category');
    assert.equal(
      getGlobalDotlessSearchConfig().activeProfile?.id,
      BASELINE_STANDARD_PROFILE.id,
      'Passing activeProfile snapshot must not mutate globalDotlessSearchConfig'
    );
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('2. Switching standards immediately changes search results with zero stale reads (built-in & custom profiles)', () => {
  try {
    const engine = getSharedSearchEngine();

    // Custom profile starting from baseline where د and ر share the exact same category
    const raaCategoryId = getCategoryIdForLetter(BASELINE_STANDARD_PROFILE, 'ر');
    const customMergedDalRaa = buildCustomCategoryProfile(
      'custom_phase2_merge_dal_raa',
      'معيار دمج الدال والراء',
      BASELINE_STANDARD_PROFILE,
      { د: raaCategoryId }
    );

    // Simulate stale global config still pointing to BASELINE_STANDARD_PROFILE
    setGlobalDotlessSearchConfig({
      enabled: true,
      dotlessMatchMode: 'category',
      standaloneHamzaMode: 'distinct',
      activeProfile: BASELINE_STANDARD_PROFILE,
    });

    const baselineRes = engine.search('رب', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1],
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: BASELINE_STANDARD_PROFILE,
      },
    });

    const dotlessRes = engine.search('رب', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1],
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: DOTLESS_CATEGORIES_PROFILE,
      },
    });

    const customRes = engine.search('دب', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1],
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: customMergedDalRaa,
      },
    });

    const baselineDalBa = engine.search('دب', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1],
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: BASELINE_STANDARD_PROFILE,
      },
    });

    assert.ok(dotlessRes.totalMatches >= baselineRes.totalMatches);
    assert.ok(
      customRes.totalMatches > baselineDalBa.totalMatches,
      `Expected custom د↔ر merged profile (${customRes.totalMatches}) to exceed baseline (${baselineDalBa.totalMatches}) on Surah 1`
    );

    // Switching back to baseline snapshot produces exact original baseline count
    const backToBaseline = engine.search('دب', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1],
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: BASELINE_STANDARD_PROFILE,
      },
    });
    assert.equal(backToBaseline.totalMatches, baselineDalBa.totalMatches);
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('3. Multi-term slash search snapshots dotless config once and resists mid-execution global mutation', () => {
  try {
    const engine = getSharedSearchEngine();

    // Standalone reference counts on Surah 1 under DOTLESS_CATEGORIES_PROFILE (merged_noon vs category)
    const refCategory = engine.search('رٮ / رٮ', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1, 2],
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: DOTLESS_CATEGORIES_PROFILE,
      },
    });

    // Establish initial global config as category + DOTLESS_CATEGORIES_PROFILE
    setGlobalDotlessSearchConfig({
      enabled: true,
      dotlessMatchMode: 'category',
      standaloneHamzaMode: 'distinct',
      activeProfile: DOTLESS_CATEGORIES_PROFILE,
    });

    // Custom profile where ر is merged with ع (dramatically different match counts)
    const ainCategoryId = getCategoryIdForLetter(BASELINE_STANDARD_PROFILE, 'ع');
    const mutatedMidQueryProfile = buildCustomCategoryProfile(
      'custom_phase2_mid_query_mutation',
      'معيار تغيّر أثناء البحث',
      DOTLESS_CATEGORIES_PROFILE,
      { ر: ainCategoryId }
    );

    let readCount = 0;
    const mutatedOptions = {
      mode: 'orthographic' as const,
      reading: 'hafs' as const,
      surahFilter: [1, 2],
      dotlessSearch: true,
      get orthographicRules() {
        readCount++;
        // Mutate global dotless config right after term 0 starts so term 1 would diverge
        // if searchEngine re-read globalDotlessSearchConfig per term.
        if (readCount === 1) {
          setGlobalDotlessSearchConfig({
            enabled: true,
            dotlessMatchMode: 'merged_noon',
            standaloneHamzaMode: 'distinct',
            activeProfile: mutatedMidQueryProfile,
          });
        }
        return {};
      },
    };

    const duringMutationRes = engine.search('رٮ / رٮ', mutatedOptions);
    assert.ok(readCount >= 2, `Expected orthographicRules getter to fire for both terms, got ${readCount}`);

    // Both terms inside the same search call MUST match the exact snapshot taken at start
    assert.equal(
      duringMutationRes.termResults[0].totalMatches,
      refCategory.termResults[0].totalMatches,
      'Term 0 must match the initial snapshot (with its own ends_at_word_boundary)'
    );
    assert.equal(
      duringMutationRes.termResults[1].totalMatches,
      refCategory.termResults[1].totalMatches,
      'Term 1 must NOT mix settings from mid-execution global mutation'
    );
    assert.equal(
      duringMutationRes.totalMatches,
      refCategory.totalMatches,
      'Total matches must strictly reflect the single snapshot taken at search start'
    );

    // Subsequent back-to-back search DOES pick up the newly mutated global config
    const nextSearchRes = engine.search('رٮ', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1, 2],
      dotlessSearch: true,
    });
    assert.notEqual(
      nextSearchRes.totalMatches,
      refCategory.termResults[1].totalMatches,
      'Next search after mutation must reflect the new global profile'
    );
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('4. Hafs and Warsh switching leaks zero settings or cached entries between readings', () => {
  try {
    const engine = getSharedSearchEngine();

    const dotlessOpts = {
      enabled: true as const,
      dotlessMatchMode: 'reader_dotless' as const,
      standaloneHamzaMode: 'distinct' as const,
      activeProfile: DOTLESS_CATEGORIES_PROFILE,
    };

    const hafs1 = engine.search('الرحمن', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1],
      dotlessSearch: dotlessOpts,
    });
    const warsh1 = engine.search('الرحمن', {
      mode: 'orthographic',
      reading: 'warsh',
      surahFilter: [1],
      dotlessSearch: dotlessOpts,
    });

    // Ensure Hafs matches carry reading='hafs' and Warsh matches carry reading='warsh'
    assert.ok(hafs1.matches.length > 0);
    assert.ok(warsh1.matches.length > 0);
    assert.ok(hafs1.matches.every((m) => m.reading === 'hafs'));
    assert.ok(warsh1.matches.every((m) => m.reading === 'warsh'));

    // Run baseline search on Warsh and confirm Hafs dotless search is completely unaffected
    const warshBaseline = engine.search('الرحمن', {
      mode: 'orthographic',
      reading: 'warsh',
      surahFilter: [1],
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: BASELINE_STANDARD_PROFILE,
      },
    });
    const hafs2 = engine.search('الرحمن', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1],
      dotlessSearch: dotlessOpts,
    });

    assert.equal(hafs2.totalMatches, hafs1.totalMatches);
    assert.ok(warshBaseline.matches.every((m) => m.reading === 'warsh'));

    // Run exact dotted search on Warsh with dotless OFF and confirm no leak from prior dotless calls
    const warshDottedOff = engine.search('ىوڡٮوں', {
      mode: 'orthographic',
      reading: 'warsh',
      dotlessSearch: false,
    });
    assert.equal(warshDottedOff.totalMatches, 0);
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('5. groupAndClassifyMatches uses the supplied activeProfile snapshot without reading stale global config', () => {
  try {
    const engine = getSharedSearchEngine();

    setGlobalDotlessSearchConfig({
      enabled: true,
      dotlessMatchMode: 'category',
      standaloneHamzaMode: 'distinct',
      activeProfile: BASELINE_STANDARD_PROFILE,
    });

    const matches = engine.search('رٮ', {
      mode: 'orthographic',
      reading: 'hafs',
      surahFilter: [1],
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: DOTLESS_CATEGORIES_PROFILE,
      },
    }).matches;

    const summary = groupAndClassifyMatches({
      matches,
      mode: 'orthographic',
      reading: 'hafs',
      dotlessSearch: {
        enabled: true,
        dotlessMatchMode: 'category',
        standaloneHamzaMode: 'distinct',
        activeProfile: DOTLESS_CATEGORIES_PROFILE,
      },
    });

    assert.ok(summary.forms.length > 0);
    assert.ok(
      summary.forms.every((f) => f.scopeSummaryLabel.startsWith('بلا تنقيط')),
      'Expected dotless classification labels when explicit activeProfile is supplied'
    );
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('6. Synchronous sync invariants in context, QuranReader, SidebarPanel, and searchResultGrouping', () => {
  const ctxSrc = fs.readFileSync('src/context/StatisticalStandardsContext.tsx', 'utf8');
  // updateActiveProfileRules Branch A (workingDrafts) and Branch B (customProfiles) + resetWorkingDraft
  const syncCalls = ctxSrc.match(/syncGlobalDotlessForProfile\(/g) ?? [];
  assert.ok(
    syncCalls.length >= 10,
    `Expected synchronous syncGlobalDotlessForProfile calls across all mutations (found ${syncCalls.length})`
  );
  assert.match(
    ctxSrc,
    /workingDraftsRef\.current = nextDrafts;\s*syncGlobalDotlessForProfile\(builtInMatch\.id\);/,
    'updateActiveProfileRules Branch A must sync global dotless config synchronously'
  );
  assert.match(
    ctxSrc,
    /customProfilesRef\.current = nextCustom;\s*syncGlobalDotlessForProfile\(finalProfile\.id\);/,
    'updateActiveProfileRules Branch B must sync global dotless config synchronously'
  );
  assert.match(
    ctxSrc,
    /if \(targetId === activeProfileIdRef\.current\)\s*\{\s*syncGlobalDotlessForProfile\(targetId\);\s*\}/,
    'resetWorkingDraft must sync global dotless config synchronously when resetting active profile'
  );

  const readerSrc = fs.readFileSync('src/components/QuranReader.tsx', 'utf8');
  assert.match(
    readerSrc,
    /standaloneHamzaMode:\s*'distinct'\s*as\s*const,\s*activeProfile,/,
    'QuranReader must pass activeProfile directly inside readerDotlessSearchOption'
  );

  const sidebarSrc = fs.readFileSync('src/components/search/SearchResultsSidebarPanel.tsx', 'utf8');
  assert.match(
    sidebarSrc,
    /dotlessSignature\s*=\s*resolvedDotless[\s\S]*resolvedDotless\.profile\.id[\s\S]*resolvedDotless\.profile\.hash/,
    'SearchResultsSidebarPanel dotlessSignature must include profile.id and profile.hash'
  );

  const groupingSrc = fs.readFileSync('src/search/searchResultGrouping.ts', 'utf8');
  assert.match(
    groupingSrc,
    /dotlessKey\s*=\s*effectiveDotless[\s\S]*effectiveDotless\.profile\.id[\s\S]*effectiveDotless\.profile\.hash/,
    'searchResultGrouping dotlessKey must include profile.id and profile.hash'
  );
});
