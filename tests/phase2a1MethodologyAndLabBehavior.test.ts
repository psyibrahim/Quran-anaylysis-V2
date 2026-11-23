import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { QuranSurahCorpus, SurahData, LetterStatsData, MacroStatsData } from '../src/types';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import {
  clearStandardsIntegrationCache,
  detectDatasetVariant,
  getEffectiveSurahsAndStats,
} from '../src/utils/statisticalStandardsIntegration';
import { buildQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import {
  clearLegacyWordFrequenciesStorage,
  computeGroupedFrequencyDistributionSummary,
  createInitialWordFrequenciesLabState,
  DEFAULT_CONSERVATIVE_POLICY,
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  executeGroupedComprehensiveSearch,
  getSharedGraphicRepository,
  getSharedOrthographicRepository,
  isDefaultWordFrequenciesPolicyAndLevel,
  isNormalizationResetActionAvailable,
  isSamePolicy,
  resetWordFrequenciesPolicyAndLevel,
  buildWordFamilyGroups,
  WORD_FREQUENCIES_DEFAULT_LEVEL,
  WORD_FREQUENCIES_DEFAULT_SEARCH_MODE,
  WORD_FREQUENCIES_LEGACY_STORAGE_KEYS,
} from '../src/labs/wordFrequencies';
import {
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  loadActiveMushafRasmRules,
  loadActiveOrthographicRules,
  resolveOrthographicRules,
} from '../src/search';
import {
  DEFAULT_QURAN_DISPLAY_PREFS,
  loadQuranDisplayPreferences,
} from '../src/utils/dotlessDisplay';

const rootDir = process.cwd();

function readJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.resolve(rootDir, relPath), 'utf8')) as T;
}

test('Task 1A: Basmalah handling differs per Mushaf data without global boolean override', () => {
  const kufiCorpus = readJson<QuranSurahCorpus[]>('src/data/quranCorpus.json');
  const kufiSurahs = readJson<SurahData[]>('src/data/surahs_fatihah.json');
  const kufiStats = readJson<LetterStatsData>('src/data/letterStats_fatihah.json');
  const kufiMacro = readJson<MacroStatsData>('src/data/macroStats_fatihah.json');

  const madaniCorpus = readJson<QuranSurahCorpus[]>('src/data/madani/quranCorpus_madani.json');
  const madaniSurahs = readJson<SurahData[]>('src/data/madani/surahs_madani.json');
  const madaniStats = readJson<LetterStatsData>('src/data/madani/letterStats_madani.json');
  const madaniMacro = readJson<MacroStatsData>('src/data/madani/macroStats_madani.json');

  // Kufi Al-Fatihah: Ayah 1 IS Basmalah (29 words, 139 chars across 7 ayahs)
  assert.equal(kufiCorpus[0].ayahs.length, 7);
  assert.equal(kufiCorpus[0].ayahs[0].numberInSurah, 1);
  assert.equal(kufiCorpus[0].ayahs[0].numberInQuran, 1);
  assert.ok(kufiCorpus[0].ayahs[0].textSimple.includes('بِسْمِ'));
  assert.equal(kufiSurahs[0].totalAyahs, 7);
  assert.equal(kufiSurahs[0].totalWords, 29);
  assert.equal(kufiSurahs[0].totalChars, 139);

  // Madani Al-Fatihah: Ayah 1 IS Al-Hamd (25 words, 120 chars across 7 ayahs; Basmalah not an ayah)
  assert.equal(madaniCorpus[0].ayahs.length, 7);
  assert.equal(madaniCorpus[0].ayahs[0].numberInSurah, 1);
  assert.equal(madaniCorpus[0].ayahs[0].numberInQuran, 1);
  assert.ok(madaniCorpus[0].ayahs[0].textSimple.includes('الحمد لله'));
  assert.equal(madaniCorpus[0].ayahs[0].textSimple.includes('بسم'), false);
  assert.equal(madaniSurahs[0].totalAyahs, 7);
  assert.equal(madaniSurahs[0].totalWords, 25);
  assert.equal(madaniSurahs[0].totalChars, 120);

  // Dataset variant detection must never treat Madani as pure (Basmalah-stripped Hafs)
  assert.equal(detectDatasetVariant(kufiSurahs, kufiCorpus, 'kufi'), 'fatihah');
  assert.equal(detectDatasetVariant(madaniSurahs, madaniCorpus, 'madani'), 'standard');

  clearStandardsIntegrationCache();
  const effKufi = getEffectiveSurahsAndStats(
    kufiCorpus,
    kufiSurahs,
    kufiStats,
    BASELINE_STANDARD_PROFILE,
    'kufi',
    kufiMacro
  );
  const effMadani = getEffectiveSurahsAndStats(
    madaniCorpus,
    madaniSurahs,
    madaniStats,
    BASELINE_STANDARD_PROFILE,
    'madani',
    madaniMacro
  );

  assert.equal(effKufi.macroStats.totalQuranVerses, 6236);
  assert.equal(effMadani.macroStats.totalQuranVerses, 6214);
  assert.equal(effKufi.surahs[0].totalChars, 139);
  assert.equal(effMadani.surahs[0].totalChars, 120);

  // Context and Reader must never mutate Kufi onto surahs_pure or present manual Basmalah toggle
  const contextSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/context/QuranCorpusContext.tsx'),
    'utf8'
  );
  const readerSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/components/QuranReader.tsx'),
    'utf8'
  );
  const guideSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/components/toolGuide/QuranReaderGuide.tsx'),
    'utf8'
  );

  assert.equal(contextSrc.includes('surahsPureRaw'), false);
  assert.equal(contextSrc.includes('useState<boolean>(true)'), false);
  assert.ok(contextSrc.includes("const includeBasmalahInFatihah = activeMushaf === 'kufi'"));
  assert.equal(readerSrc.includes('includeBasmalahInFatihah'), false);
  assert.equal(readerSrc.includes('isCustomFatihahSingleSurah'), false);
  assert.equal(guideSrc.includes('تفعيل/تعطيل احتساب البسملة'), false);
});

test('Task 1B: Exhaustive verse counts and sequential numbering invariants across Kufi (6,236) and Madani (6,214)', () => {
  const kufiCorpus = readJson<QuranSurahCorpus[]>('src/data/quranCorpus.json');
  const kufiSurahs = readJson<SurahData[]>('src/data/surahs_fatihah.json');
  const madaniCorpus = readJson<QuranSurahCorpus[]>('src/data/madani/quranCorpus_madani.json');
  const madaniSurahs = readJson<SurahData[]>('src/data/madani/surahs_madani.json');

  const checkCorpusNumbering = (
    corpus: QuranSurahCorpus[],
    surahs: SurahData[],
    expectedTotalAyahs: number,
    expectedSurah2Ayahs: number
  ) => {
    assert.equal(corpus.length, 114);
    assert.equal(surahs.length, 114);
    assert.equal(surahs[1].totalAyahs, expectedSurah2Ayahs);

    let runningQuranNumber = 0;
    for (let i = 0; i < 114; i++) {
      const cSurah = corpus[i];
      const sMeta = surahs[i];
      assert.equal(cSurah.number, i + 1);
      assert.equal(sMeta.number, i + 1);
      assert.equal(cSurah.ayahs.length, sMeta.totalAyahs);

      for (let j = 0; j < cSurah.ayahs.length; j++) {
        runningQuranNumber += 1;
        const ayah = cSurah.ayahs[j];
        assert.equal(ayah.numberInSurah, j + 1);
        assert.equal(ayah.numberInQuran, runningQuranNumber);
      }
    }
    assert.equal(runningQuranNumber, expectedTotalAyahs);
  };

  checkCorpusNumbering(kufiCorpus, kufiSurahs, 6236, 286);
  checkCorpusNumbering(madaniCorpus, madaniSurahs, 6214, 285);

  const kufiIndex = buildQuranicPositionIndex(kufiCorpus, BASELINE_STANDARD_PROFILE);
  const madaniIndex = buildQuranicPositionIndex(madaniCorpus, BASELINE_STANDARD_PROFILE);
  assert.equal(kufiIndex.totalVerses, 6236);
  assert.equal(kufiIndex.totalWords, 77430);
  assert.equal(madaniIndex.totalVerses, 6214);
  assert.equal(madaniIndex.totalWords, 77425);

  // Verify previously hardcoded UI fallbacks were removed / made dynamic
  const sahabaChartsSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/components/SahabaClustersCharts.tsx'),
    'utf8'
  );
  const simpleDashSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/components/SimpleQuranDashboard.tsx'),
    'utf8'
  );
  const diffTableSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/components/MushafDiffTable.tsx'),
    'utf8'
  );
  const appSrc = fs.readFileSync(path.resolve(rootDir, 'src/App.tsx'), 'utf8');

  assert.equal(sahabaChartsSrc.includes('|| 77797'), false);
  assert.equal(sahabaChartsSrc.includes('|| 6236'), false);
  assert.equal(simpleDashSrc.includes('>6236<'), false);
  assert.equal(simpleDashSrc.includes('>6214<'), false);
  assert.equal(diffTableSrc.includes('الكوفي: 6,236'), false);
  assert.equal(appSrc.includes("|| '6,236'"), false);
});

test('Task 2A: Word Frequencies Lab opens in Orthographic mode by default and Reset restores Orthographic mode', () => {
  assert.equal(WORD_FREQUENCIES_DEFAULT_LEVEL, 'orthographic');
  assert.equal(WORD_FREQUENCIES_DEFAULT_SEARCH_MODE, 'orthographic');

  const initial = createInitialWordFrequenciesLabState();
  assert.equal(initial.level, 'orthographic');
  assert.equal(initial.searchMode, 'orthographic');
  assert.equal(isSamePolicy(initial.policy, DEFAULT_LAB_ORTHOGRAPHIC_POLICY), true);
  assert.equal(
    isDefaultWordFrequenciesPolicyAndLevel(initial.level, initial.policy),
    true
  );
  assert.equal(
    isNormalizationResetActionAvailable(initial.level, initial.policy),
    false
  );

  // Graphic mode with default policy must STILL be recognized as non-default and resettable!
  assert.equal(
    isDefaultWordFrequenciesPolicyAndLevel('graphic', DEFAULT_LAB_ORTHOGRAPHIC_POLICY),
    false
  );
  assert.equal(
    isNormalizationResetActionAvailable('graphic', DEFAULT_LAB_ORTHOGRAPHIC_POLICY),
    true
  );

  // Custom or conservative orthographic policy must also be resettable
  assert.equal(
    isDefaultWordFrequenciesPolicyAndLevel('orthographic', DEFAULT_CONSERVATIVE_POLICY),
    false
  );
  assert.equal(
    isNormalizationResetActionAvailable('orthographic', DEFAULT_CONSERVATIVE_POLICY),
    true
  );

  const reset = resetWordFrequenciesPolicyAndLevel();
  assert.equal(reset.level, 'orthographic');
  assert.equal(isSamePolicy(reset.policy, DEFAULT_LAB_ORTHOGRAPHIC_POLICY), true);
  assert.equal(
    isDefaultWordFrequenciesPolicyAndLevel(reset.level, reset.policy),
    true
  );

  // Source contract check on both active and legacy WordFrequenciesLab + NormalizationOptionsControl
  const activeLabSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const legacyLabSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/WordFrequenciesLab.tsx'),
    'utf8'
  );
  const controlSrc = fs.readFileSync(
    path.resolve(rootDir, 'src/labs/wordFrequencies/components/NormalizationOptionsControl.tsx'),
    'utf8'
  );

  assert.ok(activeLabSrc.includes('createInitialWordFrequenciesLabState()'));
  assert.ok(activeLabSrc.includes('resetWordFrequenciesPolicyAndLevel()'));
  assert.ok(activeLabSrc.includes('data-testid="lab-reset-orthographic-default"'));
  assert.equal(legacyLabSrc.includes("useState<FrequencyLevel>('graphic')"), false);
  assert.ok(legacyLabSrc.includes("useState<FrequencyLevel>('orthographic')"));
  assert.ok(controlSrc.includes('isDefaultWordFrequenciesPolicyAndLevel('));
  assert.ok(controlSrc.includes('data-testid="drawer-reset-orthographic-default"'));
});

test('Task 2B: localStorage cleanup & validation + strict separation between Search Policy, Normalization Policy, and Display Options', () => {
  // Mock minimal storage
  const store = new Map<string, string>();
  for (const key of WORD_FREQUENCIES_LEGACY_STORAGE_KEYS) {
    store.set(key, 'graphic');
  }
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };

  clearLegacyWordFrequenciesStorage(mockStorage);
  for (const key of WORD_FREQUENCIES_LEGACY_STORAGE_KEYS) {
    assert.equal(store.has(key), false, `Legacy key ${key} must be removed`);
  }

  // Corrupt or partial search rule payloads fall back safely
  const sanitized = resolveOrthographicRules({
    unifyAlef: false,
    matchScope: 'invalid_scope' as unknown as 'partial',
  });
  assert.equal(sanitized.unifyAlef, false);
  assert.equal(sanitized.matchScope, 'partial');
  assert.deepEqual(
    resolveOrthographicRules(['corrupt'] as unknown as Partial<typeof DEFAULT_ORTHOGRAPHIC_RULES>),
    DEFAULT_ORTHOGRAPHIC_RULES
  );

  // When global window storage is unavailable (node runtime), loaders return exact defaults cleanly
  assert.deepEqual(loadActiveOrthographicRules(), DEFAULT_ORTHOGRAPHIC_RULES);
  assert.deepEqual(loadActiveMushafRasmRules(), DEFAULT_MUSHAF_RASM_RULES);
  assert.deepEqual(loadQuranDisplayPreferences(null), DEFAULT_QURAN_DISPLAY_PREFS);

  // Search policy (OrthographicRulesConfig) and Display prefs are strictly separate objects from Repository Normalization Policy
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const hafsGraphic = getSharedGraphicRepository('hafs');
  assert.equal(hafsOrtho.level, 'orthographic');
  assert.equal(hafsGraphic.level, 'graphic');
  assert.notEqual(hafsOrtho.policyId, hafsGraphic.policyId);

  // Switching SearchMode on the same Orthographic repository preserves repository totals & keys unchanged
  const orthoFamiliesInOrthoSearch = buildWordFamilyGroups(
    hafsOrtho,
    'orthographic',
    'affixes',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const orthoFamiliesInRasmSearch = buildWordFamilyGroups(
    hafsOrtho,
    'mushaf_rasm',
    'affixes',
    undefined,
    DEFAULT_MUSHAF_RASM_RULES
  );
  const totalOccOrthoSearch = orthoFamiliesInOrthoSearch.reduce((s, g) => s + g.totalCount, 0);
  const totalOccRasmSearch = orthoFamiliesInRasmSearch.reduce((s, g) => s + g.totalCount, 0);
  assert.equal(totalOccOrthoSearch, 77430);
  assert.equal(totalOccRasmSearch, 77430);
  assert.equal(hafsOrtho.totalWords, 77430);
});

test('Task 2C: Switching between Orthographic and Graphic modes yields distinct keys and exact corpus totals for Hafs & Warsh', () => {
  for (const [riwayah, expectedWords] of [
    ['hafs', 77430],
    ['warsh', 77425],
  ] as const) {
    const orthoRepo = getSharedOrthographicRepository(
      riwayah,
      DEFAULT_LAB_ORTHOGRAPHIC_POLICY
    );
    const graphicRepo = getSharedGraphicRepository(riwayah);

    assert.equal(orthoRepo.totalWords, expectedWords);
    assert.equal(graphicRepo.totalWords, expectedWords);
    assert.ok(
      orthoRepo.uniqueKeysCount < graphicRepo.uniqueKeysCount,
      `${riwayah}: Orthographic normalization should merge surface variants into fewer unique keys than raw Graphic`
    );

    const orthoFamilies = buildWordFamilyGroups(
      orthoRepo,
      'orthographic',
      'affixes',
      DEFAULT_ORTHOGRAPHIC_RULES
    );
    const graphicFamilies = buildWordFamilyGroups(
      graphicRepo,
      'orthographic',
      'affixes',
      DEFAULT_ORTHOGRAPHIC_RULES
    );

    const orthoSummary = computeGroupedFrequencyDistributionSummary(
      orthoFamilies,
      orthoRepo.totalWords
    );
    const graphicSummary = computeGroupedFrequencyDistributionSummary(
      graphicFamilies,
      graphicRepo.totalWords
    );

    assert.equal(
      orthoSummary.reduce((acc, b) => acc + b.totalOccurrencesCount, 0),
      expectedWords
    );
    assert.equal(
      graphicSummary.reduce((acc, b) => acc + b.totalOccurrencesCount, 0),
      expectedWords
    );
  }

  // Numerical parity in both modes for well-known queries on Hafs
  const hafsOrtho = getSharedOrthographicRepository('hafs', DEFAULT_LAB_ORTHOGRAPHIC_POLICY);
  const hafsGraphic = getSharedGraphicRepository('hafs');

  const adamOrtho = executeGroupedComprehensiveSearch({
    query: 'آدم',
    riwayah: 'hafs',
    repository: hafsOrtho,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  const adamGraphic = executeGroupedComprehensiveSearch({
    query: 'آدم',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'orthographic',
    groupingMode: 'affixes',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  assert.equal(
    adamOrtho.scopedEntries.reduce((s, e) => s + e.matchedCount, 0),
    25
  );
  assert.equal(
    adamGraphic.scopedEntries.reduce((s, e) => s + e.matchedCount, 0),
    25
  );

  // Switching to Mushaf Rasm search in Graphic mode preserves exact Uthmani key distinction:
  // standalone/prefixed 'ءادم' + 'لءادم' = 20, while vocative 'ئٰادم' + 'وئٰادم' = 5 (total 25)
  const adamGraphicRasm = executeGroupedComprehensiveSearch({
    query: 'ءادم',
    riwayah: 'hafs',
    repository: hafsGraphic,
    searchMode: 'mushaf_rasm',
    groupingMode: 'affixes',
    mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  });
  assert.equal(
    adamGraphicRasm.scopedEntries.reduce((s, e) => s + e.matchedCount, 0),
    20
  );
  assert.equal(hafsGraphic.recordsByKey.get('ءادم')?.count, 15);
  assert.equal(hafsGraphic.recordsByKey.get('لءادم')?.count, 5);
  assert.equal(hafsGraphic.recordsByKey.get('ئٰادم')?.count, 4);
  assert.equal(hafsGraphic.recordsByKey.get('وئٰادم')?.count, 1);
});
