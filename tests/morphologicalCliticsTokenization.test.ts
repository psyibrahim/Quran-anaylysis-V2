import test from 'node:test';
import assert from 'node:assert/strict';
import quranCorpusData from '../src/data/quranCorpus.json';
import madaniCorpusData from '../src/data/madani/quranCorpus_madani.json';
import {
  BASELINE_STANDARD_PROFILE,
  QuranSurahCorpus,
  StatisticalStandardProfile,
  tokenizeWordsWithStandard,
  analyzeTextWithStandard
} from '../src/utils/statisticalStandardsEngine';

const kufiCorpus = quranCorpusData as QuranSurahCorpus[];
const madaniCorpus = madaniCorpusData as QuranSurahCorpus[];

const CLITIC_PROFILE: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'test_morphological_clitics',
  wordRules: {
    ...BASELINE_STANDARD_PROFILE.wordRules,
    tokenizationStrategy: 'morphological_clitics'
  }
};

const LEADING_MARK_RE = /^[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/;

test('morphological_clitics: splits clear definite-article and compound clitic constructions', () => {
  const cases: Array<[string, string[]]> = [
    // Unvocalized definite-article forms
    ['والذين', ['و', 'الذين']],
    ['فالذين', ['ف', 'الذين']],
    ['كالذين', ['ك', 'الذين']],
    ['للذين', ['ل', 'لذين']],
    ['وبالحق', ['و', 'ب', 'الحق']],
    ['فبالحق', ['ف', 'ب', 'الحق']],
    ['وبالوالدين', ['و', 'ب', 'الوالدين']],
    ['وللذين', ['و', 'ل', 'لذين']],
    ['فللذين', ['ف', 'ل', 'لذين']],
    // Vocalized & Uthmani (Hafs) forms
    ['وَالَّذِينَ', ['وَ', 'الَّذِينَ']],
    ['وَٱلَّذِينَ', ['وَ', 'ٱلَّذِينَ']],
    ['فَٱلَّذِينَ', ['فَ', 'ٱلَّذِينَ']],
    ['كَٱلَّذِينَ', ['كَ', 'ٱلَّذِينَ']],
    ['لِّلَّذِينَ', ['لِّ', 'لَّذِينَ']],
    ['لِلَّذِينَ', ['لِ', 'لَّذِينَ']],
    ['وَبِٱلْحَقِّ', ['وَ', 'بِ', 'ٱلْحَقِّ']],
    ['فَبِٱلْحَقِّ', ['فَ', 'بِ', 'ٱلْحَقِّ']],
    ['وَبِٱلْوَٰلِدَيْنِ', ['وَ', 'بِ', 'ٱلْوَٰلِدَيْنِ']],
    ['لِلَّهِ', ['لِ', 'لَّهِ']],
    ['وَلِلَّهِ', ['وَ', 'لِ', 'لَّهِ']],
    // Warsh (Madani) single-laam and Naql forms
    ['وَالذِينَ', ['وَ', 'الذِينَ']],
    ['فَالذِينَ', ['فَ', 'الذِينَ']],
    ['كَالذِينَ', ['كَ', 'الذِينَ']],
    ['بِالذِے', ['بِ', 'الذِے']],
    ['بِالتِے', ['بِ', 'التِے']],
    ['وَالَارْضِ', ['وَ', 'الَارْضِ']],
    ['بِالَاخِرَةِ', ['بِ', 'الَاخِرَةِ']],
    ['لِلهِ', ['لِ', 'لهِ']]
  ];

  for (const [input, expected] of cases) {
    assert.deepEqual(
      tokenizeWordsWithStandard(input, CLITIC_PROFILE),
      expected,
      `Expected ${input} to split as ${JSON.stringify(expected)}`
    );
  }
});

test('morphological_clitics: protects root-initial words and false-positive shapes', () => {
  const unsplitCases = [
    // Required root-initial words (plain & vocalized)
    'وجه',
    'فوق',
    'فاكهة',
    'بلد',
    'لحم',
    'وَجْهُ',
    'فَوْقَ',
    'فَٰكِهَةٌۭ',
    'بَلَدٍۢ',
    'لَحْمَ',
    // Confusable words starting with [وفبلك] + ال/لل without definite-article evidence
    'وَالِدٌ',
    'فَالِقُ',
    'وَبَالَ',
    'بَالَهُمْ',
    'كَالُوهُمْ',
    'وَلَلَبَسْنَا',
    'لَلَبِثَ',
    'لَّلَجُّوا۟',
    'وَبَال',
    'فالق',
    'والد',
    // Bare definite article without attached prefix
    'الذين',
    'ٱلَّذِينَ',
    'الله'
  ];

  for (const word of unsplitCases) {
    assert.deepEqual(
      tokenizeWordsWithStandard(word, CLITIC_PROFILE),
      [word],
      `Expected root/non-clitic word ${word} to remain unsplit`
    );
  }
});

test('morphological_clitics: never splits 2-letter words regardless of diacritics', () => {
  const shortWords = ['لَهُ', 'بِهِ', 'لَمْ', 'كُلِّ', 'بَلْ', 'لَهُۥ', 'بِهِۦ', 'له', 'به', 'لم', 'كل', 'بل'];

  for (const word of shortWords) {
    assert.deepEqual(
      tokenizeWordsWithStandard(word, CLITIC_PROFILE),
      [word],
      `Expected 2-letter word ${word} to remain unsplit`
    );
  }
});

test('morphological_clitics: preserves diacritics in place and never leaves leading marks on split segments', () => {
  const samplePhrase = 'وَٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ وَيُقِيمُونَ ٱلصَّلَوٰةَ وَبِٱلْءَاخِرَةِ هُمْ يُوقِنُونَ';
  const result = tokenizeWordsWithStandard(samplePhrase, CLITIC_PROFILE);

  assert.deepEqual(result, [
    'وَ',
    'ٱلَّذِينَ',
    'يُؤْمِنُونَ',
    'بِ',
    'ٱلْغَيْبِ',
    'وَيُقِيمُونَ',
    'ٱلصَّلَوٰةَ',
    'وَ',
    'بِ',
    'ٱلْءَاخِرَةِ',
    'هُمْ',
    'يُوقِنُونَ'
  ]);

  for (const segment of result) {
    assert.equal(LEADING_MARK_RE.test(segment), false, `Segment "${segment}" starts with a combining/diacritic mark`);
  }
});

test('morphological_clitics: real Hafs and Warsh ayah samples and full-corpus invariants', () => {
  // Real Hafs sample: Surah Al-Fatiha (1:1-2) and Al-Baqarah (2:4)
  const fatiha1 = kufiCorpus[0].ayahs[0].textUthmani;
  const fatiha2 = kufiCorpus[0].ayahs[1].textUthmani;
  const baqarah4 = kufiCorpus[1].ayahs[3].textUthmani;

  assert.deepEqual(tokenizeWordsWithStandard(fatiha1, CLITIC_PROFILE), ['بِسْمِ', 'ٱللَّهِ', 'ٱلرَّحْمَٰنِ', 'ٱلرَّحِيمِ']);
  assert.deepEqual(tokenizeWordsWithStandard(fatiha2, CLITIC_PROFILE), ['ٱلْحَمْدُ', 'لِ', 'لَّهِ', 'رَبِّ', 'ٱلْعَٰلَمِينَ']);

  const baqarah4Tokens = tokenizeWordsWithStandard(baqarah4, CLITIC_PROFILE);
  assert.ok(baqarah4Tokens.includes('وَ') && baqarah4Tokens.includes('بِ') && baqarah4Tokens.includes('ٱلْءَاخِرَةِ'));

  // Real Warsh sample: Al-Baqarah (2:3 in Madani numbering = 2:4 in Kufi numbering)
  const madaniBaqarah3 = madaniCorpus[1].ayahs[2].textUthmani;
  const madaniTokens = tokenizeWordsWithStandard(madaniBaqarah3, CLITIC_PROFILE);
  assert.ok(madaniTokens.includes('وَ') && madaniTokens.includes('بِ') && madaniTokens.includes('الَاخِرَةِ'));

  // Full-corpus invariants across all 114 surahs for both Hafs and Warsh
  for (const [label, corpus] of [
    ['Hafs (Kufi)', kufiCorpus],
    ['Warsh (Madani)', madaniCorpus]
  ] as const) {
    for (const surah of corpus) {
      for (const ayah of surah.ayahs) {
        const wsTokens = tokenizeWordsWithStandard(ayah.textUthmani, BASELINE_STANDARD_PROFILE);
        for (const wsToken of wsTokens) {
          const splitParts = tokenizeWordsWithStandard(wsToken, CLITIC_PROFILE);
          assert.ok(splitParts.length >= 1, `${label} ${surah.number}:${ayah.numberInSurah} produced empty split`);
          if (splitParts.length > 1) {
            assert.equal(
              splitParts.join(''),
              wsToken,
              `${label} ${surah.number}:${ayah.numberInSurah} mutated characters on "${wsToken}"`
            );
            for (const part of splitParts) {
              assert.equal(
                LEADING_MARK_RE.test(part),
                false,
                `${label} ${surah.number}:${ayah.numberInSurah} left leading mark in "${part}" from "${wsToken}"`
              );
            }
          }
        }
      }
    }
  }
});

test('whitespace strategy and letter baseline accounting remain completely unchanged', () => {
  const sample = 'وَالَّذِينَ يُؤْمِنُونَ بِمَا أُنزِلَ إِلَيْكَ وَجْهُ فَوْقَ بَلَدٍ';
  assert.deepEqual(
    tokenizeWordsWithStandard(sample, BASELINE_STANDARD_PROFILE),
    sample.trim().split(/\s+/)
  );

  // Letter counting under BASELINE_STANDARD_PROFILE is unaffected by tokenization strategy changes
  const letterAnalysis = analyzeTextWithStandard('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', BASELINE_STANDARD_PROFILE);
  assert.equal(letterAnalysis.totalUnits, 19);
});
