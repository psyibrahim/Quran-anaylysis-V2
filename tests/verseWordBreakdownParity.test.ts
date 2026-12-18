import test from 'node:test';
import assert from 'node:assert/strict';
import kufiCorpusData from '../src/data/quranCorpus.json';
import warshCorpusData from '../src/data/madani/quranCorpus_madani.json';
import { QuranAyah } from '../src/types';
import {
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
} from '../src/search';
import {
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';

interface RawCorpusSurah {
  number: number;
  ayahs: Array<{
    numberInSurah: number;
    textUthmani: string;
    textSimple?: string;
    juz?: number;
    page?: number;
  }>;
}

const kufiCorpus = kufiCorpusData as RawCorpusSurah[];
const warshCorpus = warshCorpusData as RawCorpusSurah[];
const engine = getSharedSearchEngine();

function getSurahAyahs(surahNumber: number, reading: 'hafs' | 'warsh' = 'hafs'): QuranAyah[] {
  const corpus = reading === 'warsh' ? warshCorpus : kufiCorpus;
  const surah = corpus.find(s => s.number === surahNumber);
  assert.ok(surah, `Surah ${surahNumber} must exist in ${reading} corpus`);
  return surah.ayahs.map(a => ({
    number: a.numberInSurah,
    numberInSurah: a.numberInSurah,
    surahNumber,
    text: a.textUthmani,
    textUthmani: a.textUthmani,
    textSimple: a.textSimple || a.textUthmani,
    juz: a.juz ?? 1,
    page: a.page ?? 1,
  }));
}

function collectBreakdownWordSet(
  res: ReturnType<typeof evaluateWordBreakdownQuery>
): Set<string> {
  return new Set(res.allMatchedOccurrences.map(o => `${o.ayahNumber}:${o.wordIndex}`));
}

function collectEngineWordSet(
  res: ReturnType<typeof engine.search>
): Set<string> {
  const out = new Set<string>();
  for (const m of res.matches) {
    for (const wIdx of m.matchedWordIndices) {
      out.add(`${m.ayahNumber}:${wIdx}`);
    }
  }
  return out;
}

test('1. Mushaf Rasm dagger alif parity: omitted dagger alif matches, explicit dagger alif stays strict', () => {
  const syntheticAyahs: QuranAyah[] = [
    {
      number: 1,
      numberInSurah: 1,
      surahNumber: 27,
      text: 'وَإِنَّهُۥ مِن سُلَيْمَٰنَ',
      textUthmani: 'وَإِنَّهُۥ مِن سُلَيْمَٰنَ',
      textSimple: 'وإنه من سليمان',
      juz: 1,
      page: 1,
    },
    {
      number: 2,
      numberInSurah: 2,
      surahNumber: 27,
      text: 'وَقَالَ سُلَيْمَنَ هَٰذَا',
      textUthmani: 'وَقَالَ سُلَيْمَنَ هَٰذَا',
      textSimple: 'وقال سليمن هذا',
      juz: 1,
      page: 1,
    },
  ];

  const wholeRules: MushafRasmRulesConfig = {
    ...DEFAULT_MUSHAF_RASM_RULES,
    matchScope: 'whole_word',
  };
  const partialRules: MushafRasmRulesConfig = {
    ...DEFAULT_MUSHAF_RASM_RULES,
    matchScope: 'partial',
  };

  const wholeIdx = indexSurahForWordBreakdown(syntheticAyahs, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: wholeRules,
  });
  const partialIdx = indexSurahForWordBreakdown(syntheticAyahs, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: partialRules,
  });

  // Query without dagger alif ("سليمن") must match BOTH "سُلَيْمَٰنَ" and "سُلَيْمَنَ"
  const omitWhole = evaluateWordBreakdownQuery(wholeIdx, 'سليمن', 'exact');
  const omitExact = evaluateWordBreakdownQuery(partialIdx, 'سليمن', 'exact');
  assert.deepEqual(
    omitWhole.allMatchedOccurrences.map(o => o.ayahNumber),
    [1, 2]
  );
  assert.deepEqual(
    omitExact.allMatchedOccurrences.map(o => o.ayahNumber),
    [1, 2]
  );

  // Query WITH explicit dagger alif ("سليمٰن") must ONLY match "سُلَيْمَٰنَ" (ayah 1), NOT "سُلَيْمَنَ" (ayah 2)
  const strictWhole = evaluateWordBreakdownQuery(wholeIdx, 'سليمٰن', 'exact');
  const strictExact = evaluateWordBreakdownQuery(partialIdx, 'سليمٰن', 'exact');
  assert.deepEqual(
    strictWhole.allMatchedOccurrences.map(o => o.ayahNumber),
    [1]
  );
  assert.deepEqual(
    strictExact.allMatchedOccurrences.map(o => o.ayahNumber),
    [1]
  );

  // Verify direct agreement with UnifiedQuranSearchEngine on synthetic verses
  for (const query of ['سليمن', 'سليمٰن']) {
    const engineMatchedAyahs = syntheticAyahs
      .filter(a =>
        engine.isTextMatch(a.textUthmani, query, {
          mode: 'mushaf_rasm',
          mushafRasmRules: wholeRules,
        })
      )
      .map(a => a.numberInSurah);
    const breakdownAyahs = evaluateWordBreakdownQuery(partialIdx, query, 'exact')
      .allMatchedOccurrences.map(o => o.ayahNumber);
    assert.deepEqual(breakdownAyahs, engineMatchedAyahs);
  }

  // Verify direct parity with engine.search() on real Surah 27 (An-Naml) containing "سُلَيْمَٰنَ"
  const namlAyahs = getSurahAyahs(27);
  const namlIdxPartial = indexSurahForWordBreakdown(namlAyahs, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: partialRules,
  });
  const namlIdxWhole = indexSurahForWordBreakdown(namlAyahs, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: wholeRules,
  });

  for (const query of ['سليمن', 'سليمٰن']) {
    const engineRes = engine.search(query, {
      mode: 'mushaf_rasm',
      surahFilter: [27],
      mushafRasmRules: wholeRules,
    });
    const breakdownExact = evaluateWordBreakdownQuery(namlIdxPartial, query, 'exact');
    const breakdownWhole = evaluateWordBreakdownQuery(namlIdxWhole, query, 'exact');

    assert.ok(engineRes.totalMatches > 0, `Expected real matches in Surah 27 for ${query}`);
    assert.deepEqual(collectBreakdownWordSet(breakdownExact), collectEngineWordSet(engineRes));
    assert.deepEqual(collectBreakdownWordSet(breakdownWhole), collectEngineWordSet(engineRes));
  }
});

test('2. Orthographic single-term parity with engine.search across partial, whole_word, diacritics, and hamza equivalence', () => {
  const fatihahAyahs = getSurahAyahs(1);

  const orthoConfigs: Array<{
    label: string;
    rules: OrthographicRulesConfig;
    queries: string[];
  }> = [
    {
      label: 'default-ignore-diacritics-partial',
      rules: { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: true, matchScope: 'partial' },
      queries: ['الله', 'الرحمن', 'رحم', 'مالك', 'نستعين', 'إياك', 'صراط', 'الضالين'],
    },
    {
      label: 'default-ignore-diacritics-whole_word',
      rules: { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: true, matchScope: 'whole_word' },
      queries: ['الله', 'الرحمن', 'رحم', 'مالك', 'إياك', 'عليهم'],
    },
    {
      label: 'diacritics-sensitive-partial',
      rules: { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: false, matchScope: 'partial' },
      queries: ['الله', 'ٱللَّهِ', 'رَبِّ', 'نَعْبُدُ', 'عَلَيْهِمْ', 'الْمُسْتَقِيمَ'],
    },
    {
      label: 'diacritics-sensitive-whole_word',
      rules: { ...DEFAULT_ORTHOGRAPHIC_RULES, ignoreDiacriticsAndMarks: false, matchScope: 'whole_word' },
      queries: ['الله', 'ٱللَّهِ', 'رَبِّ', 'عَلَيْهِمْ', 'ٱلْمُسْتَقِيمَ'],
    },
  ];

  for (const cfg of orthoConfigs) {
    const groupingMode = cfg.rules.matchScope === 'whole_word' ? 'exact' : 'partial';
    const idx = indexSurahForWordBreakdown(fatihahAyahs, {
      searchMode: 'orthographic',
      orthographicRules: cfg.rules,
    });

    for (const query of cfg.queries) {
      const breakdownRes = evaluateWordBreakdownQuery(idx, query, groupingMode);
      const engineRes = engine.search(query, {
        mode: 'orthographic',
        surahFilter: [1],
        orthographicRules: cfg.rules,
      });

      assert.deepEqual(
        collectBreakdownWordSet(breakdownRes),
        collectEngineWordSet(engineRes),
        `${cfg.label} parity failed for query "${query}"`
      );
    }
  }

  // Verify custom hamza equivalence (أ <-> إ) where normalizedKey !== normTerm without diacritics
  const hamzaAyahs: QuranAyah[] = [
    {
      number: 1,
      numberInSurah: 1,
      surahNumber: 1,
      text: 'إِلَٰهَ أَلَهَ بِإِلَٰهِهِمْ',
      textUthmani: 'إِلَٰهَ أَلَهَ بِإِلَٰهِهِمْ',
      textSimple: 'إله أله بإلههم',
      juz: 1,
      page: 1,
    },
  ];
  const hamzaPartialRules: OrthographicRulesConfig = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    unifyAlef: false,
    hamzaConfig: {
      presetKind: 'custom',
      equivalenceGroups: [['أ', 'إ']],
      riwayahBridges: { wawBridge: false, yaaBridge: false },
      alefHamzaPrecedence: 'hamza_group_overrides_alef',
    },
    ignoreDiacriticsAndMarks: true,
    matchScope: 'partial',
  };
  const hamzaWholeRules: OrthographicRulesConfig = {
    ...hamzaPartialRules,
    matchScope: 'whole_word',
  };

  const hamzaPartialIdx = indexSurahForWordBreakdown(hamzaAyahs, {
    searchMode: 'orthographic',
    orthographicRules: hamzaPartialRules,
  });
  const hamzaWholeIdx = indexSurahForWordBreakdown(hamzaAyahs, {
    searchMode: 'orthographic',
    orthographicRules: hamzaWholeRules,
  });

  // In partial mode, 'أله' must match all 3 words via engine.isTextMatch
  assert.deepEqual(
    evaluateWordBreakdownQuery(hamzaPartialIdx, 'أله', 'partial').allMatchedOccurrences.map(
      o => o.wordIndex
    ),
    [1, 2, 3]
  );
  // In whole_word / exact mode, 'أله' must match words 1 and 2 ('إِلَٰهَ' and 'أَلَهَ')
  assert.deepEqual(
    evaluateWordBreakdownQuery(hamzaWholeIdx, 'أله', 'exact').allMatchedOccurrences.map(
      o => o.wordIndex
    ),
    [1, 2]
  );
  assert.deepEqual(
    evaluateWordBreakdownQuery(hamzaPartialIdx, 'أله', 'exact').allMatchedOccurrences.map(
      o => o.wordIndex
    ),
    [1, 2]
  );
});

test('3. Mushaf Rasm single-term parity with engine.search across partial and unifyAlef variants', () => {
  const fatihahAyahs = getSurahAyahs(1);

  const rasmConfigs: Array<{
    label: string;
    rules: MushafRasmRulesConfig;
    queries: string[];
  }> = [
    {
      label: 'rasm-strict-partial',
      rules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: false, matchScope: 'partial' },
      queries: ['ٱلله', 'رحمٰن', 'مٰلك', 'صِرَٰطَ', 'عَلَيْهِمْ', 'لله'],
    },
    {
      label: 'rasm-unified-alef-partial',
      rules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' },
      queries: ['الله', 'ٱلله', 'الرحمن', 'رحمن', 'مٰلك', 'مالك', 'انعمت', 'أَنْعَمْتَ'],
    },
    {
      label: 'rasm-strict-whole_word',
      rules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: false, matchScope: 'whole_word' },
      queries: ['ٱلله', 'مٰلك', 'ملِك', 'لِلَّهِ', 'صِرَٰطَ'],
    },
    {
      label: 'rasm-unified-alef-whole_word',
      rules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'whole_word' },
      queries: ['الله', 'ٱلله', 'الرحمن', 'ملِك', 'انعمت'],
    },
  ];

  for (const cfg of rasmConfigs) {
    const groupingMode = cfg.rules.matchScope === 'whole_word' ? 'exact' : 'partial';
    const idx = indexSurahForWordBreakdown(fatihahAyahs, {
      searchMode: 'mushaf_rasm',
      mushafRasmRules: cfg.rules,
    });

    for (const query of cfg.queries) {
      const breakdownRes = evaluateWordBreakdownQuery(idx, query, groupingMode);
      const engineRes = engine.search(query, {
        mode: 'mushaf_rasm',
        surahFilter: [1],
        mushafRasmRules: cfg.rules,
      });

      assert.deepEqual(
        collectBreakdownWordSet(breakdownRes),
        collectEngineWordSet(engineRes),
        `${cfg.label} parity failed for query "${query}"`
      );
    }
  }
});

test('4. Warsh corpus & multi-term "/" trailing-space parity with engine.search across orthographic and mushaf_rasm', () => {
  const warshAlImran = getSurahAyahs(3, 'warsh');
  const orthoPartial = { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const };
  const rasmPartial = { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const };

  const orthoIdx = indexSurahForWordBreakdown(warshAlImran, {
    searchMode: 'orthographic',
    orthographicRules: orthoPartial,
  });
  const rasmIdx = indexSurahForWordBreakdown(warshAlImran, {
    searchMode: 'mushaf_rasm',
    mushafRasmRules: rasmPartial,
  });

  for (const query of ['الله', 'ٱلله', 'الله/قال ', 'الله /قال', 'الله /قال ']) {
    const engineOrtho = engine.search(query, {
      mode: 'orthographic',
      reading: 'warsh',
      surahFilter: [3],
      orthographicRules: orthoPartial,
    });
    const breakdownOrtho = evaluateWordBreakdownQuery(orthoIdx, query, 'partial');
    assert.deepEqual(
      collectBreakdownWordSet(breakdownOrtho),
      collectEngineWordSet(engineOrtho),
      `warsh orthographic parity failed for "${query}"`
    );

    const engineRasm = engine.search(query, {
      mode: 'mushaf_rasm',
      reading: 'warsh',
      surahFilter: [3],
      mushafRasmRules: rasmPartial,
    });
    const breakdownRasm = evaluateWordBreakdownQuery(rasmIdx, query, 'partial');
    assert.deepEqual(
      collectBreakdownWordSet(breakdownRasm),
      collectEngineWordSet(engineRasm),
      `warsh mushaf_rasm parity failed for "${query}"`
    );
  }
});
