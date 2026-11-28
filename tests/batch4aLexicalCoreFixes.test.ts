import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import kufiCorpusRaw from '../src/data/quranCorpus.json';
import madaniCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import kufiSurahsRaw from '../src/data/surahs.json';

import type { QuranSurahCorpus, SurahData } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

import {
  cleanQuranicWord,
  toCanonicalLexicalLemma,
  INTRINSIC_WAW_WORDS as ARABIC_WAW,
  INTRINSIC_FA_WORDS as ARABIC_FA,
  INTRINSIC_BA_WORDS as ARABIC_BA,
  INTRINSIC_LAM_WORDS as ARABIC_LAM,
  PROTECTED_FROM_AL as ARABIC_AL,
} from '../src/utils/arabic';

import {
  DEFAULT_LEXICAL_OPTIONS,
  LexicalFilterOptions,
  stripWordPrefixes,
  normalizeOrthography,
  isWordExcluded,
  analyzeSurahLexicon,
  computeSharedVocabulary,
  INTRINSIC_WAW_WORDS,
  INTRINSIC_FA_WORDS,
  INTRINSIC_BA_WORDS,
  INTRINSIC_LAM_WORDS,
  PROTECTED_FROM_AL,
} from '../src/utils/lexicalFilters';

import {
  BASELINE_STANDARD_PROFILE,
} from '../src/utils/statisticalStandardsEngine';

import {
  normalizeLexicalTokenWithStandard,
  analyzeSurahLexiconAdvanced,
  isArabicFunctionWord,
  clearLexicalMetricsCache,
} from '../src/utils/lexicalMetrics';

const kufiCorpus = kufiCorpusRaw as unknown as QuranSurahCorpus[];
const madaniCorpus = madaniCorpusRaw as unknown as QuranSurahCorpus[];
const kufiSurahs = kufiSurahsRaw as unknown as SurahData[];

describe('Phase 2C Batch 4A — Lexical Filters, Protection Lists, Normalization & Core Metrics Fixes', () => {
  test('1. Protection lists are unified between arabic.ts and lexicalFilters.ts and protect intrinsic/Uthmani words', () => {
    assert.strictEqual(INTRINSIC_WAW_WORDS, ARABIC_WAW);
    assert.strictEqual(INTRINSIC_FA_WORDS, ARABIC_FA);
    assert.strictEqual(INTRINSIC_BA_WORDS, ARABIC_BA);
    assert.strictEqual(INTRINSIC_LAM_WORDS, ARABIC_LAM);
    assert.strictEqual(PROTECTED_FROM_AL, ARABIC_AL);

    const allStripOpts: LexicalFilterOptions = {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripWawPrefix: true,
      stripFaPrefix: true,
      stripBaPrefix: true,
      stripLamPrefix: true,
      stripAlPrefix: true,
    };

    // Intrinsic waw words (including ة/ه and vocalized/Uthmani variants)
    for (const w of ['ويل', 'وقت', 'واحدة', 'واحده', 'وبال', 'وحي', 'وحى']) {
      assert.strictEqual(stripWordPrefixes(w, allStripOpts), w, `Must preserve intrinsic waw in "${w}"`);
    }

    // Intrinsic ba words (including بلى, بئس, بأس/باس, براءة/براءه, بدء/بدأ)
    for (const w of ['بلى', 'بلي', 'بئس', 'بأس', 'باس', 'براءة', 'براءه', 'بدء', 'بدأ']) {
      assert.strictEqual(stripWordPrefixes(w, allStripOpts), w, `Must preserve intrinsic ba in "${w}"`);
    }

    // Protected Al words across Hafs (الذى/التى/الان) and Warsh (الذي/التي/الاعلى/الاولى/الان) + dagger alif
    for (const w of [
      'الذي', 'الذى', 'التي', 'التى', 'الذين', 'اللاتي', 'اللاتى', 'اللواتي', 'اللواتى',
      'الآن', 'الان', 'الأعلى', 'الاعلى', 'الأولى', 'الاولى', 'العلى', 'العلىٰ', 'الإله', 'الاله', 'إلياس', 'الياس',
    ]) {
      assert.strictEqual(stripWordPrefixes(w, allStripOpts), w, `Must preserve protected Al in "${w}"`);
    }

    // لل + relative pronoun: للذين must restore الذين and NOT strip ال -> ذين!
    assert.strictEqual(stripWordPrefixes('للذين', allStripOpts), 'الذين');
    assert.strictEqual(stripWordPrefixes('للناس', allStripOpts), 'ناس');
    assert.strictEqual(
      stripWordPrefixes('للناس', { ...DEFAULT_LEXICAL_OPTIONS, stripLamPrefix: true, stripAlPrefix: false }),
      'الناس'
    );

    // Distinctness of العلى vs العلي when normalizeYaa is false
    assert.strictEqual(
      stripWordPrefixes('العلي', { ...DEFAULT_LEXICAL_OPTIONS, stripAlPrefix: true, normalizeYaa: false }),
      'علي'
    );
  });

  test('2. isWordExcluded matches words and customExcludedWords via identical active options (respecting disabled toggles)', () => {
    // أو / او
    assert.strictEqual(
      isWordExcluded('او', { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: true, customExcludedWords: ['أو'] }),
      true
    );
    assert.strictEqual(
      isWordExcluded('او', { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: false, customExcludedWords: ['أو'] }),
      false
    );

    // أم / ام
    assert.strictEqual(
      isWordExcluded('ام', { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: true, customExcludedWords: ['أم'] }),
      true
    );
    assert.strictEqual(
      isWordExcluded('ام', { ...DEFAULT_LEXICAL_OPTIONS, normalizeAlef: false, customExcludedWords: ['أم'] }),
      false
    );

    // رحمة / رحمه (including vocalized/Uthmani input)
    assert.strictEqual(
      isWordExcluded('رحمه', { ...DEFAULT_LEXICAL_OPTIONS, normalizeTaaMarbuta: true, customExcludedWords: ['رَحْمَةٍ'] }),
      true
    );
    assert.strictEqual(
      isWordExcluded('رحمه', { ...DEFAULT_LEXICAL_OPTIONS, normalizeTaaMarbuta: false, customExcludedWords: ['رحمة'] }),
      false
    );

    // موسى / موسي
    assert.strictEqual(
      isWordExcluded('موسي', { ...DEFAULT_LEXICAL_OPTIONS, normalizeYaa: true, customExcludedWords: ['موسى'] }),
      true
    );
    assert.strictEqual(
      isWordExcluded('موسي', { ...DEFAULT_LEXICAL_OPTIONS, normalizeYaa: false, customExcludedWords: ['موسى'] }),
      false
    );

    // الكتاب / كتاب end-to-end in analyzeSurahLexicon respecting stripAlPrefix
    const syntheticSurah: QuranSurahCorpus = {
      number: 999,
      name: 'اختبار',
      ayahs: [
        {
          numberInSurah: 1,
          numberInQuran: 1,
          textUthmani: 'ٱلْكِتَٰبُ رَحْمَةٌ وَٱلْوَعْدُ',
          textSimple: 'الكتاب رحمة والوعد',
          juz: 1,
          page: 1,
        },
      ],
    };

    const resStripped = analyzeSurahLexicon(999, syntheticSurah, {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripAlPrefix: true,
      normalizeTaaMarbuta: true,
      customExcludedWords: ['الكتاب', 'رحمه'],
    });
    assert.strictEqual(resStripped.totalFilteredTokens, 1);
    assert.strictEqual(resStripped.topWords[0].word, 'والوعد');

    // When stripAlPrefix=false, excluding 'كتاب' must NOT exclude 'الكتاب'
    const resUnstripped = analyzeSurahLexicon(999, syntheticSurah, {
      ...DEFAULT_LEXICAL_OPTIONS,
      stripAlPrefix: false,
      normalizeTaaMarbuta: false,
      customExcludedWords: ['كتاب', 'رحمه'],
    });
    assert.strictEqual(resUnstripped.totalFilteredTokens, 3);
    assert.ok(resUnstripped.allFilteredWords?.some(w => w.word === 'الكتاب'));
    assert.ok(resUnstripped.allFilteredWords?.some(w => w.word === 'رحمة'));
  });

  test('3. Conjunctions do not leak under normalizeAlef=true or in Warsh corpus, while ordinary verbs like كان stay intact', () => {
    const baqarahHafs = kufiCorpus.find(s => s.number === 2)!;
    const baqarahWarsh = madaniCorpus.find(s => s.number === 2)!;

    // Hafs with normalizeAlef=true & excludeConjunctions=true: أو/أم/إما must NOT leak as او/ام/اما
    const hafsExcl = analyzeSurahLexicon(2, baqarahHafs, {
      ...DEFAULT_LEXICAL_OPTIONS,
      normalizeAlef: true,
      excludeConjunctions: true,
    });
    const hafsWords = new Set((hafsExcl.allFilteredWords || []).map(w => w.word));
    assert.strictEqual(hafsWords.has('او'), false);
    assert.strictEqual(hafsWords.has('ام'), false);
    assert.strictEqual(hafsWords.has('اما'), false);
    assert.strictEqual(hafsWords.has('أو'), false);
    assert.strictEqual(hafsWords.has('أم'), false);

    // Warsh with normalizeAlef=false & excludeConjunctions=true: plain-alef اَوْ/اَمْ/اِمَّا must also be excluded
    const warshExcl = analyzeSurahLexicon(2, baqarahWarsh, {
      ...DEFAULT_LEXICAL_OPTIONS,
      normalizeAlef: false,
      excludeConjunctions: true,
    });
    const warshWords = new Set((warshExcl.allFilteredWords || []).map(w => w.word));
    assert.strictEqual(warshWords.has('او'), false);
    assert.strictEqual(warshWords.has('ام'), false);
    assert.strictEqual(warshWords.has('اما'), false);
    assert.strictEqual(warshWords.has('أو'), false);
    assert.strictEqual(warshWords.has('أم'), false);

    // Hafs and Warsh non-conjunction word integrity & collision guard:
    // Enabling excludeParticles + normalizeAlef must NOT exclude the ordinary verb 'كان' because of 'كأن'!
    const hafsNoParticlesNorm = analyzeSurahLexicon(2, baqarahHafs, {
      ...DEFAULT_LEXICAL_OPTIONS,
      normalizeAlef: true,
      excludeParticles: true,
    });
    const kaanaItem = hafsNoParticlesNorm.allFilteredWords?.find(w => w.word === 'كان');
    assert.ok(kaanaItem && kaanaItem.count > 0, 'Ordinary verb "كان" must NOT be falsely excluded by normalized "كأن"');
  });

  test('4. Warsh vs Hafs specific orthographic forms (فِے, اِ۬لذِے, بَل۪ىٰ, ٱلْـَٰٔنَ) behave accurately', () => {
    const baqarahHafs = kufiCorpus.find(s => s.number === 2)!;
    const baqarahWarsh = madaniCorpus.find(s => s.number === 2)!;

    const hafsPrep = analyzeSurahLexicon(2, baqarahHafs, {
      ...DEFAULT_LEXICAL_OPTIONS,
      excludePrepositions: true,
      excludePronounsAndNouns: true,
    });
    const warshPrep = analyzeSurahLexicon(2, baqarahWarsh, {
      ...DEFAULT_LEXICAL_OPTIONS,
      excludePrepositions: true,
      excludePronounsAndNouns: true,
    });

    assert.strictEqual(hafsPrep.allFilteredWords?.some(w => w.word === 'في' || w.word === 'فى'), false);
    assert.strictEqual(warshPrep.allFilteredWords?.some(w => w.word === 'في' || w.word === 'فى'), false);
    assert.strictEqual(hafsPrep.allFilteredWords?.some(w => w.word === 'الذي' || w.word === 'الذى'), false);
    assert.strictEqual(warshPrep.allFilteredWords?.some(w => w.word === 'الذي' || w.word === 'الذى'), false);
    assert.strictEqual(cleanQuranicWord('بَل۪ىٰ'), 'بلى');
    assert.strictEqual(cleanQuranicWord('ٱلْـَٰٔنَ'), 'الان');
  });

  test('5. lexicalMetrics respects stripDiacriticsInLexical=false and isArabicFunctionWord follows actual diacritics setting', () => {
    clearLexicalMetricsCache();

    // Direct isArabicFunctionWord contract with stripDiacritics flag
    assert.strictEqual(isArabicFunctionWord('مِنْ', { inputStage: 'l3', stripDiacritics: false }), false);
    assert.strictEqual(isArabicFunctionWord('مِنْ', { inputStage: 'raw', stripDiacritics: false }), false);
    assert.strictEqual(isArabicFunctionWord('من', { inputStage: 'l3', stripDiacritics: false }), true);
    assert.strictEqual(isArabicFunctionWord('مِنْ', { inputStage: 'l3', stripDiacritics: true }), true);
    assert.strictEqual(isArabicFunctionWord('فِى', { inputStage: 'l3', stripDiacritics: false }), false);
    assert.strictEqual(isArabicFunctionWord('فِى', { inputStage: 'l3', stripDiacritics: true }), true);

    const noStripProfile: StatisticalStandardProfile = {
      ...BASELINE_STANDARD_PROFILE,
      wordRules: {
        ...BASELINE_STANDARD_PROFILE.wordRules,
        stripDiacriticsInLexical: false,
      },
    };

    const fatihah = kufiCorpus.find(s => s.number === 1)!;
    const resKeepDiacritics = analyzeSurahLexiconAdvanced(fatihah, true, false, 'kufi', noStripProfile);
    // Vocalized tokens stay vocalized and are not forcibly stripped inside isArabicFunctionWord
    assert.strictEqual(resKeepDiacritics.totalTokens, 29);
    assert.strictEqual(resKeepDiacritics.stopwordsExcludedCount, 0);
    assert.ok(Object.keys(resKeepDiacritics.rawWordCounts || {}).some(k => /[\u064B-\u065F]/.test(k)));
  });

  test('6 & 7. lexicalMetrics respects normalizeAlifsInLexical=false without losing Uthmani dagger alifs or breaking L5', () => {
    clearLexicalMetricsCache();

    const noAlifNormProfile: StatisticalStandardProfile = {
      ...BASELINE_STANDARD_PROFILE,
      wordRules: {
        ...BASELINE_STANDARD_PROFILE.wordRules,
        stripDiacriticsInLexical: true,
        normalizeAlifsInLexical: false,
      },
    };

    // Individual token checks
    const kitab = normalizeLexicalTokenWithStandard('ٱلْكِتَٰبُ', noAlifNormProfile, { unifyLemmas: true });
    assert.strictEqual(kitab.clean, 'ٱلكتاب', 'Must keep Alef Wasla ٱ AND convert dagger alif ٰ -> ا');
    assert.strictEqual(kitab.lemma, 'ٱلكتاب', 'Open word L5 key must respect normalizeAlifsInLexical=false');

    const salah = normalizeLexicalTokenWithStandard('ٱلصَّلَوٰةَ', noAlifNormProfile, { unifyLemmas: true });
    assert.strictEqual(salah.clean, 'ٱلصلاة', 'Must convert Uthmani وٰة -> اة while keeping ٱ');

    const rahmat = normalizeLexicalTokenWithStandard('رَحْمَتُ', noAlifNormProfile, { unifyLemmas: false });
    assert.strictEqual(rahmat.clean, 'رحمة', 'Must preserve open-taa Uthmani conversion');

    const wallah = normalizeLexicalTokenWithStandard('وَٱللَّهِ', noAlifNormProfile, { unifyLemmas: true });
    assert.strictEqual(wallah.clean, 'وٱلله');
    assert.strictEqual(wallah.lemma, 'الله', 'L5 unification must NOT silently break when normalizeAlifsInLexical=false');

    const alladhina = normalizeLexicalTokenWithStandard('وَٱلَّذِينَ', noAlifNormProfile, { unifyLemmas: true });
    assert.strictEqual(alladhina.clean, 'وٱلذين');
    assert.strictEqual(alladhina.lemma, 'الذين');

    // Surah-level L5 check with normalizeAlifsInLexical=false (Fatihah: ٱلله + لله = 2 under الله; ٱلرحمن keeps ٱ)
    const fatihah = kufiCorpus.find(s => s.number === 1)!;
    const fatihahL5 = analyzeSurahLexiconAdvanced(fatihah, false, true, 'kufi', noAlifNormProfile);
    assert.strictEqual(fatihahL5.rawWordCounts?.['الله'], 2);
    assert.strictEqual(fatihahL5.rawWordCounts?.['ٱلرحمن'], 2);
    assert.strictEqual(fatihahL5.rawWordCounts?.['ٱلصراط'], 1);

    // Collision guard in Kawthar (108:1 إِنَّآ) with excludeStopwords=true & normalizeAlifsInLexical=false:
    // 'إنا' must NOT be falsely excluded as pronoun 'أنا'
    const kawthar = kufiCorpus.find(s => s.number === 108)!;
    const kawtharNoStop = analyzeSurahLexiconAdvanced(kawthar, true, false, 'kufi', noAlifNormProfile);
    assert.strictEqual(kawtharNoStop.rawWordCounts?.['إنا'], 1);

    // Meanwhile 'تَٱللَّهِ' (tٱلله) and 'ٱلَّذِى' (ٱلذى) ARE still recognized as stopwords when normalizeAlifsInLexical=false
    assert.strictEqual(
      isArabicFunctionWord('ٱلذى', { inputStage: 'l3', stripDiacritics: true, normalizeAlifs: false }),
      true
    );
    assert.strictEqual(
      isArabicFunctionWord('الله', { inputStage: 'l5', surfaceL3: 'تٱلله', stripDiacritics: true, normalizeAlifs: false }),
      true
    );
    assert.strictEqual(
      isArabicFunctionWord('إنا', { inputStage: 'l3', stripDiacritics: true, normalizeAlifs: false }),
      false
    );
  });

  test('8. computeSharedVocabulary intersects full filteredWordMap beyond topWordsCount and slices only at the end', () => {
    // Synthetic surahs where 'القمر' is rank 6 (count=1) in both, well outside topWordsCount=2!
    const surahA: QuranSurahCorpus = {
      number: 901,
      name: 'سورة أ',
      ayahs: [{
        numberInSurah: 1,
        numberInQuran: 1,
        textUthmani: 'شمس شمس شمس شمس نجم نجم نجم فجر فجر سماء بحر قمر القمر',
        textSimple: 'شمس شمس شمس شمس نجم نجم نجم فجر فجر سماء بحر قمر القمر',
        juz: 1,
        page: 1,
      }],
    };
    const surahB: QuranSurahCorpus = {
      number: 902,
      name: 'سورة ب',
      ayahs: [{
        numberInSurah: 1,
        numberInQuran: 2,
        textUthmani: 'جبل جبل جبل جبل واد واد واد ليل ليل نهار أرض طير القمر',
        textSimple: 'جبل جبل جبل جبل واد واد واد ليل ليل نهار أرض طير القمر',
        juz: 1,
        page: 1,
      }],
    };

    const opts: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, topWordsCount: 2 };
    const resA = analyzeSurahLexicon(901, surahA, opts);
    const resB = analyzeSurahLexicon(902, surahB, opts);

    // Confirm 'القمر' is NOT in either surah's topWords (top 2)
    assert.strictEqual(resA.topWords.some(w => w.word === 'القمر'), false);
    assert.strictEqual(resB.topWords.some(w => w.word === 'القمر'), false);

    // Yet computeSharedVocabulary MUST find 'القمر' from full allFilteredWords!
    const shared = computeSharedVocabulary([resA, resB], kufiSurahs, 5);
    assert.strictEqual(shared.length, 1);
    assert.strictEqual(shared[0].word, 'القمر');
    assert.deepStrictEqual(shared[0].counts, [1, 1]);

    // Real corpus verification: Surahs 1 & 112 with tiny topWordsCount=1 still share 'الله' if outside top 1
    const fatihah = kufiCorpus.find(s => s.number === 1)!;
    const baqarah = kufiCorpus.find(s => s.number === 2)!;
    const tinyOpts: LexicalFilterOptions = { ...DEFAULT_LEXICAL_OPTIONS, topWordsCount: 1 };
    const r1 = analyzeSurahLexicon(1, fatihah, tinyOpts);
    const r2 = analyzeSurahLexicon(2, baqarah, tinyOpts);
    const realShared = computeSharedVocabulary([r1, r2], kufiSurahs, 3);
    assert.strictEqual(realShared.length, 3, 'Must return up to maxShared items from full intersection even when topWordsCount=1');
    assert.ok(realShared.every(item => item.counts[0] > 0 && item.counts[1] > 0));
  });

  test('9 & 10. Normalization never collapses distinct words (هَمَّ/هم، أذن/إذن، أذا/إذا) and never performs root grouping', () => {
    // Distinct words sharing trilateral roots must remain distinct lexical types (no root grouping!)
    const rootCohortSurah: QuranSurahCorpus = {
      number: 903,
      name: 'اختبار المعجم اللفظي',
      ayahs: [{
        numberInSurah: 1,
        numberInQuran: 1,
        textUthmani: 'كَتَبَ كِتَٰبٌ كَاتِبٌ مَكْتُوبٌ عِلْمٌ عَلِيمٌ يَعْلَمُونَ ٱلْعَٰلَمِينَ',
        textSimple: 'كتب كتاب كاتب مكتوب علم عليم يعلمون العالمين',
        juz: 1,
        page: 1,
      }],
    };

    const resL3 = analyzeSurahLexicon(903, rootCohortSurah, DEFAULT_LEXICAL_OPTIONS);
    assert.strictEqual(resL3.uniqueFilteredWords, 8, 'Words sharing roots كتب / علم must stay 8 distinct lexical entries');

    const resAdvL5 = analyzeSurahLexiconAdvanced(rootCohortSurah, false, true, 'kufi', BASELINE_STANDARD_PROFILE);
    assert.strictEqual(resAdvL5.uniqueTypes, 8, 'L5 lexical lemma must NEVER merge distinct derivations of the same root');

    // Distinct collision-sensitive words remain distinct
    assert.notStrictEqual(cleanQuranicWord('أُذُنٌ'), cleanQuranicWord('إِذًا'));
    assert.notStrictEqual(toCanonicalLexicalLemma('أَذِنَ'), toCanonicalLexicalLemma('إِذًا'));
    assert.notStrictEqual(toCanonicalLexicalLemma('هَمَّ'), toCanonicalLexicalLemma('هُمْ'));
    assert.notStrictEqual(toCanonicalLexicalLemma('وَهَمَّ'), toCanonicalLexicalLemma('وَهُمْ'));
  });
});
