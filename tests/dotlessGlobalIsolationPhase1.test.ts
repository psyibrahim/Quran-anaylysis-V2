import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  getSharedSearchEngine,
  groupAndClassifyMatches,
  matchesSurfaceFormFilter,
  resetGlobalDotlessSearchConfig,
  resolveEffectiveDotlessSearch,
  setGlobalDotlessSearchConfig,
} from '../src/search';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
} from '../src/utils/statisticalStandardsEngine';
import {
  isStandardsTextMatch,
  searchCorpusWithStandard,
} from '../src/utils/standardsSearchEngine';
import type { QuranSurahCorpus } from '../src/types';
import hafsCorpusRaw from '../src/data/quranCorpus.json';
import warshCorpusRaw from '../src/data/madani/quranCorpus_madani.json';

const hafsCorpus = hafsCorpusRaw as QuranSurahCorpus[];
const warshCorpus = warshCorpusRaw as QuranSurahCorpus[];
const engine = getSharedSearchEngine();

test('1. resolveEffectiveDotlessSearch strictly requires explicit opt-in', () => {
  try {
    setGlobalDotlessSearchConfig({
      enabled: true,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
      activeProfile: DOTLESS_CATEGORIES_PROFILE,
    });

    assert.equal(resolveEffectiveDotlessSearch(undefined), null);
    assert.equal(resolveEffectiveDotlessSearch(false), null);
    assert.equal(resolveEffectiveDotlessSearch({ enabled: false }), null);
    assert.equal(resolveEffectiveDotlessSearch({}), null);
    assert.equal(resolveEffectiveDotlessSearch({ dotlessMatchMode: 'merged_noon' }), null);

    const optInBool = resolveEffectiveDotlessSearch(true);
    assert.ok(optInBool, 'Expected dotlessSearch: true to activate dotless config');
    assert.equal(optInBool.dotlessMatchMode, 'reader_dotless');

    const optInObj = resolveEffectiveDotlessSearch({
      enabled: true,
      dotlessMatchMode: 'merged_noon',
      standaloneHamzaMode: 'distinct',
    });
    assert.ok(optInObj, 'Expected dotlessSearch: { enabled: true } to activate dotless config');
    assert.equal(optInObj.dotlessMatchMode, 'merged_noon');
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('2. With global dotless enabled, omitted dotlessSearch does NOT merge ب/ت/ث (Hafs & Warsh)', () => {
  try {
    setGlobalDotlessSearchConfig({
      enabled: false,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
      activeProfile: DOTLESS_CATEGORIES_PROFILE,
    });

    const baselineCounts = {
      hafs: {
        ب: engine.search('ب', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
        ت: engine.search('ت', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
        ث: engine.search('ث', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
      },
      warsh: {
        ب: engine.search('ب', { mode: 'orthographic', reading: 'warsh' }).totalMatches,
        ت: engine.search('ت', { mode: 'orthographic', reading: 'warsh' }).totalMatches,
        ث: engine.search('ث', { mode: 'orthographic', reading: 'warsh' }).totalMatches,
      },
    };

    // Simulate Reader turning ON dotless search globally
    setGlobalDotlessSearchConfig({
      enabled: true,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
      activeProfile: DOTLESS_CATEGORIES_PROFILE,
    });

    for (const reading of ['hafs', 'warsh'] as const) {
      // LettersLab-style letter name & glyph matching with omitted dotlessSearch
      assert.equal(engine.isTextMatch('باء', 'تاء', { mode: 'orthographic' }), false);
      assert.equal(engine.isTextMatch('باء', 'ثاء', { mode: 'orthographic' }), false);
      assert.equal(engine.isTextMatch('ت', 'ث', { mode: 'orthographic' }), false);
      assert.equal(engine.isTextMatch('ب', 'ب', { mode: 'orthographic' }), true);
      assert.equal(
        engine.isTextMatch('باء', 'تاء', { mode: 'orthographic', dotlessSearch: false }),
        false
      );

      // Corpus counts must stay strictly identical to baseline (OFF) state
      for (const ch of ['ب', 'ت', 'ث'] as const) {
        assert.equal(
          engine.search(ch, { mode: 'orthographic', reading }).totalMatches,
          baselineCounts[reading][ch],
          `${reading}: omitted dotlessSearch for ${ch} must match OFF state`
        );
        assert.equal(
          engine.search(ch, { mode: 'orthographic', reading, dotlessSearch: false }).totalMatches,
          baselineCounts[reading][ch],
          `${reading}: explicit dotlessSearch:false for ${ch} must match OFF state`
        );
      }
      assert.notEqual(baselineCounts[reading]['ب'], baselineCounts[reading]['ت']);
      assert.notEqual(baselineCounts[reading]['ت'], baselineCounts[reading]['ث']);
    }
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('3. Searching س in normal labs does NOT return ش when global dotless is enabled (Hafs & Warsh)', () => {
  try {
    setGlobalDotlessSearchConfig({ enabled: false });
    const offStats = {
      hafs: {
        seen: engine.search('س', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
        sheen: engine.search('ش', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
        surah: engine.search('سورة', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
        shurah: engine.search('شورة', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
      },
      warsh: {
        seen: engine.search('س', { mode: 'orthographic', reading: 'warsh' }).totalMatches,
        sheen: engine.search('ش', { mode: 'orthographic', reading: 'warsh' }).totalMatches,
        surah: engine.search('سورة', { mode: 'orthographic', reading: 'warsh' }).totalMatches,
        shurah: engine.search('شورة', { mode: 'orthographic', reading: 'warsh' }).totalMatches,
      },
    };

    // Enable global dotless config (as Reader checkbox does)
    setGlobalDotlessSearchConfig({
      enabled: true,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
      activeProfile: DOTLESS_CATEGORIES_PROFILE,
    });

    for (const reading of ['hafs', 'warsh'] as const) {
      const seenRes = engine.search('س', { mode: 'orthographic', reading });
      const sheenRes = engine.search('ش', { mode: 'orthographic', reading });
      assert.equal(seenRes.totalMatches, offStats[reading].seen);
      assert.equal(sheenRes.totalMatches, offStats[reading].sheen);
      assert.ok(
        seenRes.matches.every((m) => !m.matchedSlice.includes('ش')),
        `${reading}: omitted dotlessSearch for س must not return ش`
      );
      assert.equal(
        engine.search('سورة', { mode: 'orthographic', reading }).totalMatches,
        offStats[reading].surah
      );
      assert.equal(
        engine.search('شورة', { mode: 'orthographic', reading }).totalMatches,
        offStats[reading].shurah
      );
      assert.equal(engine.isTextMatch('الشمس', 'السمس', { mode: 'orthographic' }), false);
      assert.equal(engine.isTextMatch('بشر', 'بسر', { mode: 'orthographic' }), false);
      assert.equal(
        engine.findMatchesInText('بشر', 'بسر', { mode: 'orthographic' }).length,
        0
      );
      assert.equal(
        engine.isTextMatch('سورة البقرة', 'ٮڡر', { mode: 'orthographic' }),
        false
      );
      assert.equal(
        matchesSurfaceFormFilter('يُوقِنُونَ', 'ىوڡٮ', { mode: 'orthographic' }),
        false
      );

      // groupAndClassifyMatches with omitted dotlessSearch must NOT use dotless labels
      const sampleRes = engine.search('سورة', { mode: 'orthographic', reading });
      const grouped = groupAndClassifyMatches({
        matches: sampleRes.matches,
        mode: 'orthographic',
        reading,
      });
      assert.equal(
        grouped.forms.some((f) => f.scopeSummaryLabel.includes('بلا تنقيط')),
        false,
        `${reading}: omitted dotlessSearch in groupAndClassifyMatches must stay dotted`
      );
    }

    // Disabling global dotless again must leave omitted calls unchanged
    setGlobalDotlessSearchConfig({ enabled: false });
    for (const reading of ['hafs', 'warsh'] as const) {
      assert.equal(
        engine.search('س', { mode: 'orthographic', reading }).totalMatches,
        offStats[reading].seen
      );
      assert.equal(
        engine.search('ش', { mode: 'orthographic', reading }).totalMatches,
        offStats[reading].sheen
      );
    }
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('4. Reader explicit opt-in dotlessSearch STILL works when global dotless is OFF (Hafs & Warsh)', () => {
  try {
    setGlobalDotlessSearchConfig({
      enabled: false,
      dotlessMatchMode: 'reader_dotless',
      standaloneHamzaMode: 'distinct',
      activeProfile: DOTLESS_CATEGORIES_PROFILE,
    });

    const explicitOpts = {
      enabled: true as const,
      dotlessMatchMode: 'reader_dotless' as const,
      standaloneHamzaMode: 'distinct' as const,
    };

    for (const reading of ['hafs', 'warsh'] as const) {
      assert.equal(
        engine.search('ىوڡٮوں', {
          mode: 'orthographic',
          reading,
          dotlessSearch: explicitOpts,
        }).totalMatches,
        11
      );
      assert.equal(
        engine.search('ٮسوره', {
          mode: 'orthographic',
          reading,
          dotlessSearch: explicitOpts,
        }).totalMatches,
        3
      );
      assert.equal(
        engine.search('سورة', {
          mode: 'orthographic',
          reading,
          dotlessSearch: explicitOpts,
        }).totalMatches,
        13
      );
      assert.equal(
        engine.search('شورة', {
          mode: 'orthographic',
          reading,
          dotlessSearch: explicitOpts,
        }).totalMatches,
        13
      );
      assert.equal(
        engine.search('س', {
          mode: 'orthographic',
          reading,
          dotlessSearch: true,
        }).totalMatches,
        engine.search('ش', {
          mode: 'orthographic',
          reading,
          dotlessSearch: true,
        }).totalMatches
      );
      assert.equal(
        engine.isTextMatch('يُوقِنُونَ', 'ىوڡٮوں', {
          mode: 'orthographic',
          dotlessSearch: explicitOpts,
        }),
        true
      );
      assert.equal(
        matchesSurfaceFormFilter('يُوقِنُونَ', 'ىوڡٮ', {
          mode: 'orthographic',
          dotlessSearch: explicitOpts,
        }),
        true
      );
    }
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('5. standardsSearchEngine strictly follows activeProfile and ignores global Reader dotless state (Hafs & Warsh)', () => {
  try {
    for (const globalEnabled of [false, true]) {
      setGlobalDotlessSearchConfig({
        enabled: globalEnabled,
        dotlessMatchMode: 'reader_dotless',
        standaloneHamzaMode: 'distinct',
      });

      assert.equal(
        isStandardsTextMatch('الشمس', 'السمس', BASELINE_STANDARD_PROFILE),
        false
      );
      assert.equal(
        isStandardsTextMatch('الشمس', 'السمس', DOTLESS_CATEGORIES_PROFILE),
        true
      );

      for (const [reading, corpus] of [
        ['hafs', hafsCorpus],
        ['warsh', warshCorpus],
      ] as const) {
        const baselineSeen = searchCorpusWithStandard(
          corpus,
          'س',
          BASELINE_STANDARD_PROFILE
        ).totalMatches;
        const baselineSheen = searchCorpusWithStandard(
          corpus,
          'ش',
          BASELINE_STANDARD_PROFILE
        ).totalMatches;
        assert.notEqual(
          baselineSeen,
          baselineSheen,
          `${reading}: BASELINE profile must keep س and ش distinct regardless of global=${globalEnabled}`
        );

        const dotlessSeen = searchCorpusWithStandard(
          corpus,
          'س',
          DOTLESS_CATEGORIES_PROFILE
        ).totalMatches;
        const dotlessSheen = searchCorpusWithStandard(
          corpus,
          'ش',
          DOTLESS_CATEGORIES_PROFILE
        ).totalMatches;
        assert.equal(
          dotlessSeen,
          dotlessSheen,
          `${reading}: DOTLESS profile must merge س and ش regardless of global=${globalEnabled}`
        );
      }
    }
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('6. SearchResultsSidebarPanel and independent labs do not fall back implicitly to global dotless state', () => {
  const sidebarSrc = fs.readFileSync(
    'src/components/search/SearchResultsSidebarPanel.tsx',
    'utf8'
  );
  assert.equal(
    sidebarSrc.includes('standards.dotlessSearchPrefs'),
    false,
    'SearchResultsSidebarPanel must not read global standards.dotlessSearchPrefs as fallback'
  );

  const explicitFalseFiles = [
    'src/components/OpeningsAndFamiliesLab.tsx',
    'src/components/mutashabihat/MutashabihatLab.tsx',
    'src/components/primePositions/PrimeLettersSection.tsx',
    'src/components/primePositions/PrimeVersesSection.tsx',
    'src/components/primePositions/PrimeWordsSection.tsx',
    'src/components/primePositions/ConnectedSurahPrimeReader.tsx',
    'src/labs/wordFrequencies/wordFamilyGrouping.ts',
    'src/components/LettersLab.tsx',
  ];
  for (const file of explicitFalseFiles) {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(
      src.includes('dotlessSearch: false'),
      `${file} should explicitly pass dotlessSearch: false`
    );
  }
});
