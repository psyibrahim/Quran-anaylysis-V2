import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import { QuranSurahCorpus } from '../src/types';
import { getCachedQuranicPositionIndex } from '../src/utils/quranicPositionIndex';
import { BASELINE_STANDARD_PROFILE } from '../src/utils/statisticalStandardsEngine';
import {
  extractPrimeVerses,
  extractPrimeWords,
} from '../src/utils/primePositionsEngine';
import {
  __resetUnifiedSearchStoreForTests,
  unifiedSearchStore,
} from '../src/hooks/unifiedSearchStore';
import { PrimeVersesSection } from '../src/components/primePositions/PrimeVersesSection';
import {
  filterPrimeDetailForms,
  groupSurahWordsByLexicalForm,
  PrimeWordsSection,
} from '../src/components/primePositions/PrimeWordsSection';
import { PrimeLettersSection } from '../src/components/primePositions/PrimeLettersSection';
import { ConnectedSurahPrimeReader } from '../src/components/primePositions/ConnectedSurahPrimeReader';
import { filterMutashabihatSwitcherGroups } from '../src/components/mutashabihat/MutashabihatLab';
import { MutashabihatGroup } from '../src/types/mutashabihat';
import { getCuratedMutashabihatGroups } from '../src/utils/mutashabihatEngine';

const HAFS_CORPUS = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const HAFS_INDEX = getCachedQuranicPositionIndex(HAFS_CORPUS, BASELINE_STANDARD_PROFILE);
const noop = () => {};

test('1. filterMutashabihatSwitcherGroups: preserves 3-arg orthographic default and wires activeOptions mushaf_rasm rules + orthographic surahName metadata', () => {
  const curatedGroups = getCuratedMutashabihatGroups(HAFS_CORPUS);
  const customGroup: MutashabihatGroup = {
    id: 'active_mode_group_1',
    title: 'أَنْبِيَاءَ اللَّهِ',
    commonPhrase: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
    source: 'user',
    isApproved: true,
    occurrences: [
      {
        id: 'occ_anbiya',
        surahNumber: 21,
        surahName: 'الأنبياء',
        verseNumber: 1,
        textUthmani: 'ٱقْتَرَبَ لِلنَّاسِ حِسَابُهُمْ',
        juz: 17,
        hizb: 33,
      },
    ],
  };
  const groups = [customGroup, ...curatedGroups];

  // 3-arg backward compatibility: behaves as orthographic with matchScope: 'partial'
  const threeArgPartial = filterMutashabihatSwitcherGroups(groups, 'اياك', {
    unifyAlef: true,
    matchScope: 'whole_word',
  });
  assert.ok(threeArgPartial.some((g) => g.id === 'active_mode_group_1'));

  const threeArgPrefix = filterMutashabihatSwitcherGroups(groups, 'ايا', {
    unifyAlef: true,
    matchScope: 'whole_word',
  });
  assert.ok(
    threeArgPrefix.some((g) => g.id === 'active_mode_group_1'),
    '3-arg call must force partial matchScope for type-ahead'
  );

  // Active mushaf_rasm with unifyAlef: false -> 'ايا' does NOT match 'إِيَّاكَ'
  const rasmStrict = filterMutashabihatSwitcherGroups(
    groups,
    'ايا',
    undefined,
    {
      mode: 'mushaf_rasm',
      mushafRasmRules: { unifyAlef: false, matchScope: 'whole_word' },
    }
  );
  assert.ok(!rasmStrict.some((g) => g.id === 'active_mode_group_1'));

  // Active mushaf_rasm with unifyAlef: true -> 'ايا' matches 'إِيَّاكَ' even if matchScope is whole_word
  const rasmAlefOn = filterMutashabihatSwitcherGroups(
    groups,
    'ايا',
    undefined,
    {
      mode: 'mushaf_rasm',
      mushafRasmRules: { unifyAlef: true, matchScope: 'whole_word' },
    }
  );
  assert.ok(rasmAlefOn.some((g) => g.id === 'active_mode_group_1'));

  // Surah name metadata stays orthographic even when mushaf_rasm has unifyAlef: false
  const surahMetadataMatchInRasm = filterMutashabihatSwitcherGroups(
    [
      {
        ...customGroup,
        id: 'surah_meta_only_group',
        title: 'مجموعة عامة',
        commonPhrase: 'قُلْ هُوَ',
      },
    ],
    'الانبياء',
    { unifyAlef: true },
    {
      mode: 'mushaf_rasm',
      mushafRasmRules: { unifyAlef: false },
    }
  );
  assert.equal(surahMetadataMatchInRasm.length, 1);
  assert.equal(surahMetadataMatchInRasm[0].id, 'surah_meta_only_group');
});

test('2. PrimeVersesSection: verse text follows unifiedSearchStore mode & rules while surahName metadata stays orthographic', () => {
  __resetUnifiedSearchStoreForTests({ clearStorage: true });

  try {
    // Default orthographic (unifyAlef: true): 'اياك' matches Surah 1 verse 5 ('إِيَّاكَ نَعْبُدُ...')
    const htmlOrthoDefault = renderToStaticMarkup(
      React.createElement(PrimeVersesSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'اياك',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlOrthoDefault, /إِيَّاكَ/);

    // Switch to mushaf_rasm (default unifyAlef: false): 'اياك' must NOT match 'إِيَّاكَ'
    unifiedSearchStore.setSearchMode('mushaf_rasm');
    const htmlRasmStrict = renderToStaticMarkup(
      React.createElement(PrimeVersesSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'اياك',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.doesNotMatch(htmlRasmStrict, /إِيَّاكَ/);

    // Enable unifyAlef in mushaf_rasm: 'اياك' matches 'إِيَّاكَ' again
    unifiedSearchStore.updateMushafRasmRule('unifyAlef', true);
    const htmlRasmAlefOn = renderToStaticMarkup(
      React.createElement(PrimeVersesSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'اياك',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlRasmAlefOn, /إِيَّاكَ/);

    // Orthographic whole_word vs partial rule reaction
    unifiedSearchStore.setSearchMode('orthographic');
    unifiedSearchStore.updateRule('matchScope', 'whole_word');
    const htmlOrthoWholeWord = renderToStaticMarkup(
      React.createElement(PrimeVersesSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'ايا',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.doesNotMatch(htmlOrthoWholeWord, /إِيَّاكَ/);

    // Metadata filter: surahName remains orthographic even in mushaf_rasm with unifyAlef: false
    unifiedSearchStore.setSearchMode('mushaf_rasm');
    unifiedSearchStore.updateMushafRasmRule('unifyAlef', false);
    const htmlSurahNameInRasm = renderToStaticMarkup(
      React.createElement(PrimeVersesSection, {
        index: HAFS_INDEX,
        scope: 'quran',
        surahNumber: 1,
        filterText: 'الانبياء',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlSurahNameInRasm, /الأَنبِيَاءِ · آية/);
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
  }
});

test('3. PrimeWordsSection & filterPrimeDetailForms: word tokens react to unifiedSearchStore while surahName stays orthographic', () => {
  __resetUnifiedSearchStoreForTests({ clearStorage: true });

  try {
    // Word #23 (prime) in Surah 1 is أَنْعَمْتَ ('انعمت'). Query 'انعمة' (taa marbuta) only matches
    // in mushaf_rasm with unifyTaaMaftuhaAndMarbuta: true.
    const htmlOrtho = renderToStaticMarkup(
      React.createElement(PrimeWordsSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'انعمة',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlOrtho, /لا توجد كلمات مطابقة لخيارات البحث والتصفية/);
    assert.doesNotMatch(htmlOrtho, /data-testid="prime-words-unified-list"/);

    // Switch to mushaf_rasm with unifyTaaMaftuhaAndMarbuta: false -> still empty
    unifiedSearchStore.setSearchMode('mushaf_rasm');
    unifiedSearchStore.updateMushafRasmRule('unifyTaaMaftuhaAndMarbuta', false);
    const htmlRasmStrict = renderToStaticMarkup(
      React.createElement(PrimeWordsSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'انعمة',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlRasmStrict, /لا توجد كلمات مطابقة لخيارات البحث والتصفية/);

    // Enable unifyTaaMaftuhaAndMarbuta in mushaf_rasm -> matches أَنْعَمْتَ!
    unifiedSearchStore.updateMushafRasmRule('unifyTaaMaftuhaAndMarbuta', true);
    const htmlRasmTaaOn = renderToStaticMarkup(
      React.createElement(PrimeWordsSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'انعمة',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlRasmTaaOn, /data-testid="prime-words-unified-list"/);
    assert.doesNotMatch(htmlRasmTaaOn, /لا توجد كلمات مطابقة لخيارات البحث والتصفية/);

    // Orthographic whole_word vs partial reaction
    unifiedSearchStore.setSearchMode('orthographic');
    unifiedSearchStore.updateRule('matchScope', 'partial');
    const htmlOrthoPartial = renderToStaticMarkup(
      React.createElement(PrimeWordsSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'انعم',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlOrthoPartial, /data-testid="prime-words-unified-list"/);

    unifiedSearchStore.updateRule('matchScope', 'whole_word');
    const htmlOrthoWhole = renderToStaticMarkup(
      React.createElement(PrimeWordsSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'انعم',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlOrthoWhole, /لا توجد كلمات مطابقة لخيارات البحث والتصفية/);

    // filterPrimeDetailForms: 2-arg backward compatibility + 3-arg active mode options
    const surah1Forms = groupSurahWordsByLexicalForm(
      extractPrimeWords(HAFS_INDEX, 'surah', 'local', 1)
    );
    assert.ok(filterPrimeDetailForms(surah1Forms, 'انعم').length > 0);
    assert.equal(
      filterPrimeDetailForms(surah1Forms, 'انعم', {
        mode: 'orthographic',
        orthographicRules: { matchScope: 'whole_word' },
      }).length,
      0
    );
    assert.equal(
      filterPrimeDetailForms(surah1Forms, 'انعمة', {
        mode: 'mushaf_rasm',
        mushafRasmRules: { unifyTaaMaftuhaAndMarbuta: false },
      }).length,
      0
    );
    assert.ok(
      filterPrimeDetailForms(surah1Forms, 'انعمة', {
        mode: 'mushaf_rasm',
        mushafRasmRules: { unifyTaaMaftuhaAndMarbuta: true },
      }).length > 0
    );

    // Surah name metadata still matches orthographically in quran scope under mushaf_rasm unifyAlef: false
    unifiedSearchStore.setSearchMode('mushaf_rasm');
    unifiedSearchStore.updateMushafRasmRule('unifyAlef', false);
    const htmlSurahMeta = renderToStaticMarkup(
      React.createElement(PrimeWordsSection, {
        index: HAFS_INDEX,
        scope: 'quran',
        surahNumber: 1,
        filterText: 'الانبياء',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlSurahMeta, /data-testid="prime-words-unified-list"/);
    assert.match(htmlSurahMeta, /الأَنبِيَاءِ · آية/);
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
  }
});

test('4. PrimeLettersSection: word.token reacts to unifiedSearchStore while letter metadata and surahName stay orthographic', () => {
  __resetUnifiedSearchStoreForTests({ clearStorage: true });

  try {
    // Filtering by Quranic word token ('انعمت') respects active search mode
    const htmlOrtho = renderToStaticMarkup(
      React.createElement(PrimeLettersSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'انعمت',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlOrtho, /أَنْعَمْتَ/);

    unifiedSearchStore.setSearchMode('mushaf_rasm');
    const htmlRasmStrict = renderToStaticMarkup(
      React.createElement(PrimeLettersSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'انعمت',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.doesNotMatch(htmlRasmStrict, /أَنْعَمْتَ/);

    unifiedSearchStore.updateMushafRasmRule('unifyAlef', true);
    const htmlRasmAlefOn = renderToStaticMarkup(
      React.createElement(PrimeLettersSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'انعمت',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlRasmAlefOn, /أَنْعَمْتَ/);

    // Letter name metadata ('ألف' / 'الف') stays orthographic even with mushaf_rasm unifyAlef: false
    unifiedSearchStore.updateMushafRasmRule('unifyAlef', false);
    const htmlLetterMeta = renderToStaticMarkup(
      React.createElement(PrimeLettersSection, {
        index: HAFS_INDEX,
        scope: 'surah',
        surahNumber: 1,
        filterText: 'الف',
        onScopeChange: noop,
        onSurahChange: noop,
        onOpenInReader: noop,
      })
    );
    assert.match(htmlLetterMeta, /ألف/);
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
  }
});

test('5. ConnectedSurahPrimeReader: activeFilterQuery highlights for words and verses react to unifiedSearchStore', () => {
  __resetUnifiedSearchStoreForTests({ clearStorage: true });

  try {
    const surah1PrimeWords = extractPrimeWords(HAFS_INDEX, 'surah', 'local', 1);
    const surah1PrimeVerses = extractPrimeVerses(HAFS_INDEX, 'surah', 'local', 1);

    // Words mode: 'انعمة' does not highlight word #23 أَنْعَمْتَ in orthographic or rasm strict,
    // and DOES highlight when mushaf_rasm unifyTaaMaftuhaAndMarbuta: true
    const wordsOrthoHtml = renderToStaticMarkup(
      React.createElement(ConnectedSurahPrimeReader, {
        mode: 'words',
        index: HAFS_INDEX,
        surahNumber: 1,
        coordinateMode: 'local',
        primeWords: surah1PrimeWords,
        activeFilterQuery: 'انعمة',
        onOpenInReader: noop,
      })
    );
    assert.doesNotMatch(wordsOrthoHtml, /bg-\[#C5A16A\]\/35/);

    unifiedSearchStore.setSearchMode('mushaf_rasm');
    unifiedSearchStore.updateMushafRasmRule('unifyTaaMaftuhaAndMarbuta', false);
    const wordsRasmStrictHtml = renderToStaticMarkup(
      React.createElement(ConnectedSurahPrimeReader, {
        mode: 'words',
        index: HAFS_INDEX,
        surahNumber: 1,
        coordinateMode: 'local',
        primeWords: surah1PrimeWords,
        activeFilterQuery: 'انعمة',
        onOpenInReader: noop,
      })
    );
    assert.doesNotMatch(wordsRasmStrictHtml, /bg-\[#C5A16A\]\/35/);

    unifiedSearchStore.updateMushafRasmRule('unifyTaaMaftuhaAndMarbuta', true);
    const wordsRasmTaaOnHtml = renderToStaticMarkup(
      React.createElement(ConnectedSurahPrimeReader, {
        mode: 'words',
        index: HAFS_INDEX,
        surahNumber: 1,
        coordinateMode: 'local',
        primeWords: surah1PrimeWords,
        activeFilterQuery: 'انعمة',
        onOpenInReader: noop,
      })
    );
    assert.match(wordsRasmTaaOnHtml, /bg-\[#C5A16A\]\/35/);

    // Verses mode: 'اياك' highlights verse 5 ('إِيَّاكَ نَعْبُدُ...') according to active mode/rules
    unifiedSearchStore.setSearchMode('orthographic');
    const versesOrthoHtml = renderToStaticMarkup(
      React.createElement(ConnectedSurahPrimeReader, {
        mode: 'verses',
        index: HAFS_INDEX,
        surahNumber: 1,
        coordinateMode: 'local',
        primeVerses: surah1PrimeVerses,
        activeFilterQuery: 'اياك',
        onOpenInReader: noop,
      })
    );
    assert.match(versesOrthoHtml, /bg-\[#C5A16A\]\/35/);

    unifiedSearchStore.setSearchMode('mushaf_rasm');
    unifiedSearchStore.updateMushafRasmRule('unifyAlef', false);
    const versesRasmStrictHtml = renderToStaticMarkup(
      React.createElement(ConnectedSurahPrimeReader, {
        mode: 'verses',
        index: HAFS_INDEX,
        surahNumber: 1,
        coordinateMode: 'local',
        primeVerses: surah1PrimeVerses,
        activeFilterQuery: 'اياك',
        onOpenInReader: noop,
      })
    );
    assert.doesNotMatch(versesRasmStrictHtml, /bg-\[#C5A16A\]\/35/);

    unifiedSearchStore.updateMushafRasmRule('unifyAlef', true);
    const versesRasmAlefOnHtml = renderToStaticMarkup(
      React.createElement(ConnectedSurahPrimeReader, {
        mode: 'verses',
        index: HAFS_INDEX,
        surahNumber: 1,
        coordinateMode: 'local',
        primeVerses: surah1PrimeVerses,
        activeFilterQuery: 'اياك',
        onOpenInReader: noop,
      })
    );
    assert.match(versesRasmAlefOnHtml, /bg-\[#C5A16A\]\/35/);
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
  }
});
