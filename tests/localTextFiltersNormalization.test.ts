import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import rawCorpus from '../src/data/quranCorpus.json';
import rawStats from '../src/data/surahs.json';
import { QuranSurahCorpus, SurahData } from '../src/types';
import { getCuratedMutashabihatGroups } from '../src/utils/mutashabihatEngine';
import { filterMutashabihatSwitcherGroups } from '../src/components/mutashabihat/MutashabihatLab';
import { filterMethodologyCatalog } from '../src/components/methodology/MethodologyReferencePage';
import {
  filterComparatorSurahs,
  filterComparatorLetterRows,
} from '../src/components/SurahComparator';
import {
  DEFAULT_ORTHOGRAPHIC_RULES,
  OrthographicRulesConfig,
} from '../src/search';
import { MutashabihatGroup } from '../src/types/mutashabihat';

const corpus = rawCorpus as unknown as QuranSurahCorpus[];
const surahs = rawStats as unknown as SurahData[];

function rulesWith(
  overrides: Partial<OrthographicRulesConfig>
): Partial<OrthographicRulesConfig> {
  // Strip hamzaConfig unless explicitly passed so unifyHamzaSeats overrides work cleanly
  const { hamzaConfig: _ignored, ...rest } = DEFAULT_ORTHOGRAPHIC_RULES;
  return { ...rest, ...overrides };
}

describe('Local Text Filters Normalization & Orthographic Rules Contract', () => {
  describe('1. MutashabihatLab group switcher filter', () => {
    const curatedGroups = getCuratedMutashabihatGroups(corpus);
    const customGroup: MutashabihatGroup = {
      id: 'test_group_custom',
      title: 'مُتَشَابِهُ المُؤْمِنِينَ وَالقُرْبَى وَالرَّحْمَةِ',
      commonPhrase: 'ذَٰلِكَ هُدًى لِّلْمُتَّقِينَ فِي الْأَرْضِ',
      source: 'user',
      isApproved: true,
      occurrences: [
        {
          id: 'occ_1',
          surahNumber: 2,
          surahName: 'البَقَرَة',
          verseNumber: 2,
          textUthmani: 'ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ فِيهِ هُدًى لِّلْمُتَّقِينَ',
          juz: 1,
          hizb: 1,
        },
      ],
    };
    const allGroups = [customGroup, ...curatedGroups];

    test('matches Arabic title, commonPhrase, and surahName ignoring unrequested diacritics and alef variants', () => {
      // Alef normalization: الانبياء matches الأنبياء in curated_1
      const alefRes = filterMutashabihatSwitcherGroups(
        allGroups,
        'الانبياء',
        rulesWith({ unifyAlef: true })
      );
      assert.ok(alefRes.some((g) => g.id === 'curated_1'));

      // Strict alef (unifyAlef: false): الانبياء should NOT match الأنبياء
      const strictAlefRes = filterMutashabihatSwitcherGroups(
        allGroups,
        'الانبياء',
        rulesWith({ unifyAlef: false })
      );
      assert.ok(!strictAlefRes.some((g) => g.id === 'curated_1'));

      // Surah name in occurrences with diacritics and taa marbuta/haa
      const surahRes = filterMutashabihatSwitcherGroups(
        allGroups,
        'البقره',
        rulesWith({ unifyTaaMarbutaAndHaa: true })
      );
      assert.ok(surahRes.some((g) => g.id === 'test_group_custom'));
    });

    test('respects taa marbuta, alif maqsura, hamza seats, and diacritics rules', () => {
      // Taa marbuta / Haa: الرحمه -> الرَّحْمَةِ
      assert.ok(
        filterMutashabihatSwitcherGroups(
          allGroups,
          'الرحمه',
          rulesWith({ unifyTaaMarbutaAndHaa: true })
        ).some((g) => g.id === 'test_group_custom')
      );
      assert.ok(
        !filterMutashabihatSwitcherGroups(
          allGroups,
          'الرحمه',
          rulesWith({ unifyTaaMarbutaAndHaa: false })
        ).some((g) => g.id === 'test_group_custom')
      );

      // Alif maqsura / Yaa: القربي -> القُرْبَى
      assert.ok(
        filterMutashabihatSwitcherGroups(
          allGroups,
          'القربي',
          rulesWith({ unifyAlifMaqsuraAndYaa: true })
        ).some((g) => g.id === 'test_group_custom')
      );
      assert.ok(
        !filterMutashabihatSwitcherGroups(
          allGroups,
          'القربي',
          rulesWith({ unifyAlifMaqsuraAndYaa: false })
        ).some((g) => g.id === 'test_group_custom')
      );

      // Hamza seats: المءمنين -> المُؤْمِنِينَ (unifyHamzaSeats: true vs false)
      assert.ok(
        filterMutashabihatSwitcherGroups(
          allGroups,
          'المءمنين',
          rulesWith({ unifyHamzaSeats: true })
        ).some((g) => g.id === 'test_group_custom')
      );
      assert.ok(
        !filterMutashabihatSwitcherGroups(
          allGroups,
          'المءمنين',
          rulesWith({ unifyHamzaSeats: false })
        ).some((g) => g.id === 'test_group_custom')
      );

      // Diacritics sensitivity: mismatched diacritics in query when ignoreDiacriticsAndMarks is false vs true
      assert.ok(
        !filterMutashabihatSwitcherGroups(
          allGroups,
          'لِلْمَتَقِين',
          rulesWith({ ignoreDiacriticsAndMarks: false })
        ).some((g) => g.id === 'test_group_custom')
      );
      assert.ok(
        filterMutashabihatSwitcherGroups(
          allGroups,
          'لِلْمَتَقِين',
          rulesWith({ ignoreDiacriticsAndMarks: true })
        ).some((g) => g.id === 'test_group_custom')
      );
    });

    test('preserves partial type-ahead matching even if global matchScope is whole_word', () => {
      const partialRes = filterMutashabihatSwitcherGroups(
        allGroups,
        'للمتق',
        rulesWith({ matchScope: 'whole_word' })
      );
      assert.ok(partialRes.some((g) => g.id === 'test_group_custom'));
      assert.deepEqual(filterMutashabihatSwitcherGroups(allGroups, '  /  '), []);
    });
  });

  describe('2. MethodologyReferencePage catalog filter', () => {
    test('preserves baseline academic lookup and zero developer leakage', () => {
      assert.ok(
        filterMethodologyCatalog('واو العطف').some(
          (i) => i.doc.id === 'statistical-standards-methodology'
        )
      );
      assert.ok(
        filterMethodologyCatalog('جينسن').some((i) => i.doc.id === 'room-similarity')
      );
      assert.ok(
        filterMethodologyCatalog('الشرطة المائلة').some(
          (i) => i.doc.id === 'unified-search-methodology'
        )
      );
      assert.ok(
        filterMethodologyCatalog('guiraud').some(
          (i) => i.doc.id === 'room-lexical-richness'
        ),
        'Case-insensitive English academic term search must still match'
      );
      assert.equal(filterMethodologyCatalog('UnifiedQuranSearchEngine').length, 0);
      assert.equal(filterMethodologyCatalog('statisticalStandards.ts').length, 0);
    });

    test('respects orthographic rules for alef, taa marbuta, alif maqsura, hamza, and diacritics', () => {
      // Alef + Taa marbuta: المعايير الاحصائيه -> الإحصائية
      const alefTaaOn = filterMethodologyCatalog(
        'المعايير الاحصائيه',
        'all',
        rulesWith({ unifyAlef: true, unifyTaaMarbutaAndHaa: true })
      );
      assert.ok(alefTaaOn.some((i) => i.doc.id === 'statistical-standards-methodology'));

      const taaOff = filterMethodologyCatalog(
        'المعايير الاحصائيه',
        'all',
        rulesWith({ unifyAlef: true, unifyTaaMarbutaAndHaa: false })
      );
      assert.ok(!taaOff.some((i) => i.doc.id === 'statistical-standards-methodology'));

      const alefOff = filterMethodologyCatalog(
        'المعايير الاحصائيه',
        'all',
        rulesWith({ unifyAlef: false, unifyTaaMarbutaAndHaa: true })
      );
      assert.ok(!alefOff.some((i) => i.doc.id === 'statistical-standards-methodology'));

      // Alif maqsura / Yaa: الاقصي vs الأقصى
      const yaaOn = filterMethodologyCatalog(
        'الاقصي',
        'all',
        rulesWith({ unifyAlef: true, unifyAlifMaqsuraAndYaa: true })
      );
      const yaaOff = filterMethodologyCatalog(
        'الاقصي',
        'all',
        rulesWith({ unifyAlef: true, unifyAlifMaqsuraAndYaa: false })
      );
      assert.ok(yaaOn.length > 0);
      assert.equal(yaaOff.length, 0);

      // Hamza seats: مءشر vs مؤشر
      const hamzaOn = filterMethodologyCatalog(
        'مءشر',
        'all',
        rulesWith({ unifyHamzaSeats: true })
      );
      const hamzaOff = filterMethodologyCatalog(
        'مءشر',
        'all',
        rulesWith({ unifyHamzaSeats: false })
      );
      assert.ok(hamzaOn.length > 0);
      assert.equal(hamzaOff.length, 0);

      // Diacritics: وَاوُ vs ignoreDiacriticsAndMarks
      const wrongDiacriticStrict = filterMethodologyCatalog(
        'وَاوُ',
        'all',
        rulesWith({ ignoreDiacriticsAndMarks: false })
      );
      const wrongDiacriticIgnored = filterMethodologyCatalog(
        'وَاوُ',
        'all',
        rulesWith({ ignoreDiacriticsAndMarks: true })
      );
      assert.equal(wrongDiacriticStrict.length, 0);
      assert.ok(
        wrongDiacriticIgnored.some((i) => i.doc.id === 'statistical-standards-methodology')
      );
    });

    test('preserves statusFilter and OR slash operator (compact and spaced)', () => {
      const orRes = filterMethodologyCatalog('جينسن/الشرطة المائلة', 'all');
      assert.ok(orRes.some((i) => i.doc.id === 'room-similarity'));
      assert.ok(orRes.some((i) => i.doc.id === 'room-sahaba-clusters'));
      assert.ok(orRes.some((i) => i.doc.id === 'unified-search-methodology'));

      const spacedOrRes = filterMethodologyCatalog('جينسن / الشرطة المائلة', 'all');
      assert.ok(spacedOrRes.some((i) => i.doc.id === 'room-similarity'));
      assert.ok(spacedOrRes.some((i) => i.doc.id === 'room-sahaba-clusters'));
      assert.ok(spacedOrRes.some((i) => i.doc.id === 'unified-search-methodology'));

      const mixedOrRes = filterMethodologyCatalog('guiraud / جينسن ', 'all');
      assert.ok(mixedOrRes.some((i) => i.doc.id === 'room-lexical-richness'));
      assert.ok(mixedOrRes.some((i) => i.doc.id === 'room-similarity'));

      assert.deepEqual(filterMethodologyCatalog('/', 'all'), []);
      assert.deepEqual(filterMethodologyCatalog('جينسن/', 'all'), []);
      assert.deepEqual(filterMethodologyCatalog('/جينسن', 'all'), []);

      const statusRes = filterMethodologyCatalog('', 'partial');
      assert.ok(statusRes.every((i) => i.doc.status === 'partial'));
    });
  });

  describe('3. SurahComparator surah picker & letter row filters', () => {
    test('Comparator surah picker respects alef, taa marbuta, alif maqsura, hamza, and diacritics rules', () => {
      // البقرة (2) with تاء مربوطة/هاء
      assert.ok(
        filterComparatorSurahs(
          surahs,
          'البقره',
          'all',
          rulesWith({ unifyTaaMarbutaAndHaa: true })
        ).some((s) => s.number === 2)
      );
      assert.ok(
        !filterComparatorSurahs(
          surahs,
          'البقره',
          'all',
          rulesWith({ unifyTaaMarbutaAndHaa: false })
        ).some((s) => s.number === 2)
      );

      // الشورى (42) with ى vs ي
      assert.ok(
        filterComparatorSurahs(
          surahs,
          'الشوري',
          'all',
          rulesWith({ unifyAlifMaqsuraAndYaa: true })
        ).some((s) => s.number === 42)
      );
      assert.ok(
        !filterComparatorSurahs(
          surahs,
          'الشوري',
          'all',
          rulesWith({ unifyAlifMaqsuraAndYaa: false })
        ).some((s) => s.number === 42)
      );

      // الأنبياء (21) & الإنسان (76) with unifyAlef
      assert.ok(
        filterComparatorSurahs(
          surahs,
          'الانبياء',
          'all',
          rulesWith({ unifyAlef: true })
        ).some((s) => s.number === 21)
      );
      assert.ok(
        !filterComparatorSurahs(
          surahs,
          'الانبياء',
          'all',
          rulesWith({ unifyAlef: false })
        ).some((s) => s.number === 21)
      );

      // المائدة (5) with hamza seats: الماءدة
      assert.ok(
        filterComparatorSurahs(
          surahs,
          'الماءدة',
          'all',
          rulesWith({ unifyHamzaSeats: true })
        ).some((s) => s.number === 5)
      );
      assert.ok(
        !filterComparatorSurahs(
          surahs,
          'الماءدة',
          'all',
          rulesWith({ unifyHamzaSeats: false })
        ).some((s) => s.number === 5)
      );

      // Diacritics in query + numeric + English + meccan/medinan filter preserved
      assert.ok(
        filterComparatorSurahs(
          surahs,
          'البَقَرَة',
          'medinan',
          rulesWith({ ignoreDiacriticsAndMarks: false })
        ).some((s) => s.number === 2)
      );
      assert.ok(
        !filterComparatorSurahs(
          surahs,
          'البِقَرَة',
          'medinan',
          rulesWith({ ignoreDiacriticsAndMarks: false })
        ).some((s) => s.number === 2)
      );
      assert.ok(
        filterComparatorSurahs(
          surahs,
          'البِقَرَة',
          'medinan',
          rulesWith({ ignoreDiacriticsAndMarks: true })
        ).some((s) => s.number === 2)
      );
      assert.ok(
        filterComparatorSurahs(surahs, 'baqara', 'medinan').some((s) => s.number === 2)
      );
      assert.ok(
        filterComparatorSurahs(surahs, '2', 'medinan').some((s) => s.number === 2)
      );
      assert.equal(filterComparatorSurahs(surahs, '2', 'meccan').length, 0);
    });

    test('Comparator letters table filter respects alef, hamza, yaa/maqsura, taa/haa, and diacritics rules', () => {
      const sampleRows = [
        { letter: 'ا', avg: 10 },
        { letter: 'ب', avg: 5 },
        { letter: 'ه', avg: 4 },
        { letter: 'ي', avg: 8 },
        { letter: 'ء', avg: 2 },
      ];

      // Alef variants
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'أ',
          rulesWith({ unifyAlef: true })
        ).map((r) => r.letter),
        ['ا']
      );
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'أ',
          rulesWith({ unifyAlef: false })
        ),
        []
      );

      // Alif maqsura -> Yaa
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'ى',
          rulesWith({ unifyAlifMaqsuraAndYaa: true })
        ).map((r) => r.letter),
        ['ي']
      );
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'ى',
          rulesWith({ unifyAlifMaqsuraAndYaa: false })
        ),
        []
      );

      // Taa marbuta -> Haa
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'ة',
          rulesWith({ unifyTaaMarbutaAndHaa: true })
        ).map((r) => r.letter),
        ['ه']
      );
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'ة',
          rulesWith({ unifyTaaMarbutaAndHaa: false })
        ),
        []
      );

      // Hamza seats -> Standalone hamza
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'ؤ',
          rulesWith({ unifyHamzaSeats: true })
        ).map((r) => r.letter),
        ['ء']
      );
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'ؤ',
          rulesWith({ unifyHamzaSeats: false })
        ),
        []
      );

      // Diacritics on single letter query
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'بَ',
          rulesWith({ ignoreDiacriticsAndMarks: false })
        ),
        []
      );
      assert.deepEqual(
        filterComparatorLetterRows(
          sampleRows,
          'بَ',
          rulesWith({ ignoreDiacriticsAndMarks: true })
        ).map((r) => r.letter),
        ['ب']
      );
    });
  });
});
