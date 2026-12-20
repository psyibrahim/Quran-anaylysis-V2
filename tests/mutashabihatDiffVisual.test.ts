import { test, describe } from 'node:test';
import assert from 'node:assert';
import rawCorpus from '../src/data/quranCorpus.json';
import rawMadaniCorpus from '../src/data/madani/quranCorpus_madani.json';
import { QuranSurahCorpus } from '../src/types';
import { QuranLocation } from '../src/types/mutashabihat';
import { createQuranLocation } from '../src/utils/mutashabihatEngine';
import { comparePairLocations } from '../src/utils/mutashabihatDiff';
import {
  buildAnchoredParallelVisualDiff,
  buildPairVisualDiff,
  mapUthmaniTokensToUtf16Ranges,
} from '../src/utils/mutashabihatDiffVisual';
import { getDiffRoleVisualStyle } from '../src/components/mutashabihat/DiffHighlightedQuranText';

const hafsCorpus = rawCorpus as unknown as QuranSurahCorpus[];
const warshCorpus = rawMadaniCorpus as unknown as QuranSurahCorpus[];

function makeFakeLoc(surahNumber: number, verseNumber: number, textUthmani: string): QuranLocation {
  return {
    surahNumber,
    surahName: `سورة ${surahNumber}`,
    verseNumber,
    juz: 1,
    hizb: 1,
    page: 1,
    textUthmani,
  };
}

describe('Mutashabihat Visual Diff Mapping & Integrity', () => {
  test('1. UTF-16 token ranges preserve literal textUthmani without splitting or overlap (Hafs & Warsh)', () => {
    const hafsLoc = createQuranLocation(hafsCorpus, 2, 61)!;
    const warshLoc = createQuranLocation(warshCorpus, 2, 61)!;

    for (const loc of [hafsLoc, warshLoc]) {
      const ranges = mapUthmaniTokensToUtf16Ranges(loc.textUthmani);
      assert.ok(ranges.length > 5, 'Should map all words in verse');

      for (let i = 0; i < ranges.length; i++) {
        const r = ranges[i];
        assert.strictEqual(
          loc.textUthmani.slice(r.start, r.end),
          r.text,
          'UTF-16 slice must match token literally'
        );
        if (i > 0) {
          assert.ok(
            ranges[i - 1].end < r.start,
            'Adjacent word ranges must be strictly disjoint without bleeding across spaces'
          );
        }
      }
    }
  });

  test('2. Pairwise mapping assigns shared, deleted (in ref), added (in compared), and substituted accurately without modifying mutashabihatDiff', () => {
    const locA = makeFakeLoc(2, 1, 'قَالُوا يَا مُوسَىٰ إِنَّا لَنْ نَدْخُلَهَا');
    const locB = makeFakeLoc(5, 1, 'قَالُوا مُوسَىٰ إِنَّا هَاهُنَا لَنْ نَدْخُلَهَا أَبَدًا');

    const rawPair = comparePairLocations(locA, locB);
    // mutashabihatDiff itself still only emits shared/substituted/added
    assert.strictEqual(
      rawPair.tokensA.some((t) => t.status === 'deleted'),
      false,
      'mutashabihatDiff.ts must remain unmodified'
    );

    const visual = buildPairVisualDiff(locA, locB);
    // In ref (locA): "يَا" missing in locB => deleted
    const yaWord = visual.wordsA.find((w) => w.text === 'يَا');
    assert.strictEqual(yaWord?.role, 'deleted');
    // "قَالُوا", "مُوسَىٰ", "إِنَّا", "لَنْ", "نَدْخُلَهَا" => shared
    assert.strictEqual(visual.wordsA.find((w) => w.text === 'قَالُوا')?.role, 'shared');
    assert.strictEqual(visual.wordsB.find((w) => w.text === 'قَالُوا')?.role, 'shared');

    // In compared (locB): "هَاهُنَا" and "أَبَدًا" => added
    assert.strictEqual(visual.wordsB.find((w) => w.text === 'هَاهُنَا')?.role, 'added');
    assert.strictEqual(visual.wordsB.find((w) => w.text === 'أَبَدًا')?.role, 'added');
  });

  test('3. Adjacent differences and engine substitutions map cleanly into deleted (ref) and added (compared) without a 4th visual role', () => {
    const locA = makeFakeLoc(2, 61, 'وَيَقْتُلُونَ ٱلْأَنۢبِيَآءَ بِغَيْرِ حَقٍّ');
    const locB = makeFakeLoc(3, 112, 'وَيَقْتُلُونَ ٱلنَّبِيِّـۧنَ بِغَيْرِ ٱلْحَقِّ');

    const rawPair = comparePairLocations(locA, locB);
    assert.ok(
      rawPair.tokensA.some((t) => t.status === 'substituted'),
      'mutashabihatDiff.ts engine remains untouched and still classifies substitutions internally'
    );

    const visual = buildPairVisualDiff(locA, locB);

    // وَيَقْتُلُونَ splits into وَ (waw_prefix:shared) + يَقْتُلُونَ (word_body:shared)
    assert.strictEqual(visual.wordsA[0].text, 'وَ');
    assert.strictEqual(visual.wordsA[0].kind, 'waw_prefix');
    assert.strictEqual(visual.wordsA[0].role, 'shared');
    assert.strictEqual(visual.wordsA[1].kind, 'word_body');
    assert.strictEqual(visual.wordsA[1].role, 'shared');
    assert.strictEqual(visual.wordsB[0].role, 'shared');
    assert.strictEqual(visual.wordsB[1].role, 'shared');

    // Unified 3-criteria visual mapping: reference side -> deleted, compared side -> added
    assert.strictEqual(visual.wordsA[2].role, 'deleted');
    assert.strictEqual(visual.wordsB[2].role, 'added');
    assert.strictEqual(visual.wordsA[4].role, 'deleted');
    assert.strictEqual(visual.wordsB[4].role, 'added');

    assert.ok(
      visual.wordsA.every((w) => w.role === 'shared' || w.role === 'deleted' || w.role === 'added'),
      'Reference words must only use the 3 unified roles'
    );
    assert.ok(
      visual.wordsB.every((w) => w.role === 'shared' || w.role === 'deleted' || w.role === 'added'),
      'Compared words must only use the 3 unified roles'
    );
  });

  test('4. Anchored Parallel Diff (Path 2 across 4 verses) merges reference verse conflicts deterministically into the 3 unified roles', () => {
    const ref = makeFakeLoc(1, 1, 'قَالَ رَبِّ ٱغْفِرْ لِي وَلِأَخِي');
    const v2 = makeFakeLoc(2, 1, 'قَالَ رَبِّ ٱغْفِرْ وَلِأَخِي'); // omits لِي
    const v3 = makeFakeLoc(3, 1, 'قَالَ رَبِّ ٱرْحَمْ لِي وَلِأَخِي'); // substitutes ٱغْفِرْ -> ٱرْحَمْ
    const v4 = makeFakeLoc(4, 1, 'قَالَ رَبِّ ٱغْفِرْ وَلِأَخِي وَأَدْخِلْنَا'); // omits لِي again + adds وَأَدْخِلْنَا

    const parallel = buildAnchoredParallelVisualDiff([ref, v2, v3, v4]);
    assert.strictEqual(parallel.length, 4);

    // Reference verse must have exactly one VisualDiffWord per token (no duplicate hatching)
    const refWords = parallel[0];
    assert.strictEqual(refWords.length, 5);

    const starts = refWords.map((w) => w.start);
    assert.strictEqual(new Set(starts).size, refWords.length, 'No duplicate word entries on reference verse');

    assert.strictEqual(refWords[0].role, 'shared', 'قَالَ shared in all');
    assert.strictEqual(refWords[1].role, 'shared', 'رَبِّ shared in all');
    assert.strictEqual(refWords[2].role, 'deleted', 'ٱغْفِرْ replaced in v3 -> deleted from reference side');
    assert.strictEqual(refWords[3].role, 'deleted', 'لِي omitted in v2 & v4 -> single deleted role');
    assert.strictEqual(refWords[4].role, 'shared', 'وَلِأَخِي shared in all');

    // Subsequent verse v3 replaced word => added on compared side
    assert.strictEqual(parallel[2].find((w) => w.text === 'ٱرْحَمْ')?.role, 'added');
    // Subsequent verse v4 extra word وَأَدْخِلْنَا splits into وَ + أَدْخِلْنَا, both added
    const v4Wa = parallel[3].find((w) => w.text === 'وَ');
    const v4Body = parallel[3].find((w) => w.text === 'أَدْخِلْنَا');
    assert.strictEqual(v4Wa?.kind, 'waw_prefix');
    assert.strictEqual(v4Wa?.role, 'added');
    assert.strictEqual(v4Body?.kind, 'word_body');
    assert.strictEqual(v4Body?.role, 'added');
  });

  test('5. Long Quranic verses with multiple differences (2:61 vs 3:21 vs 3:112) resolve cleanly', () => {
    const v1 = createQuranLocation(hafsCorpus, 2, 61)!;
    const v2 = createQuranLocation(hafsCorpus, 3, 21)!;
    const v3 = createQuranLocation(hafsCorpus, 3, 112)!;

    const parallel = buildAnchoredParallelVisualDiff([v1, v2, v3]);
    assert.strictEqual(parallel.length, 3);
    assert.ok(parallel[0].length >= mapUthmaniTokensToUtf16Ranges(v1.textUthmani).filter((r) => r.text.replace(/[ۖۗۚۛۜ۝۞۩]/g, '').length > 0).length);

    const waqfOnlyRe = /^[ۖۗۚۛۜ۝۞۩]+$/;
    // Ensure reconstructed text from mapped ranges matches tokens literally and excludes waqf marks
    for (const [idx, loc] of [v1, v2, v3].entries()) {
      for (const w of parallel[idx]) {
        assert.strictEqual(loc.textUthmani.slice(w.start, w.end), w.text);
        assert.strictEqual(waqfOnlyRe.test(w.text), false, 'Waqf marks must never be emitted as diff units');
      }
    }
  });

  test('6. Visual styles use ONLY the 3 unified criteria (green fill for shared, identical 45deg red/blue hatching for deleted/added)', () => {
    for (const dark of [false, true]) {
      const shared = getDiffRoleVisualStyle('shared', dark);
      const deleted = getDiffRoleVisualStyle('deleted', dark);
      const added = getDiffRoleVisualStyle('added', dark);

      assert.ok(shared.backgroundColor, 'shared uses transparent green backgroundColor');
      assert.ok(!shared.backgroundImage, 'shared must NOT use diagonal hatching');
      assert.ok(!deleted.backgroundColor, 'deleted must NOT have solid backgroundColor');
      assert.ok(!added.backgroundColor, 'added must NOT have solid backgroundColor');

      assert.ok(
        deleted.backgroundImage?.includes('repeating-linear-gradient(45deg,'),
        'deleted uses 45deg repeating-linear-gradient'
      );
      assert.ok(
        added.backgroundImage?.includes('repeating-linear-gradient(45deg,'),
        'added uses same 45deg repeating-linear-gradient'
      );

      // Verify identical stripe angle & spacing, different color
      const delNormalized = deleted.backgroundImage!.replace(/rgba\([^)]+\)/g, 'COLOR');
      const addNormalized = added.backgroundImage!.replace(/rgba\([^)]+\)/g, 'COLOR');
      assert.strictEqual(delNormalized, addNormalized, 'deleted & added differ ONLY by color');
      assert.notStrictEqual(deleted.backgroundImage, added.backgroundImage);
    }
  });

  test('7. Switching referenceIndex in buildAnchoredParallelVisualDiff flips deleted and added roles dynamically without mutating input', () => {
    const v0 = makeFakeLoc(2, 1, 'قَالَ رَبِّ ٱغْفِرْ لِي وَلِأَخِي');
    const v1 = makeFakeLoc(7, 1, 'قَالَ رَبِّ ٱغْفِرْ وَلِأَخِي'); // omits لِي
    const v2 = makeFakeLoc(27, 1, 'قَالَ رَبِّ ٱغْفِرْ وَلِأَخِي وَأَدْخِلْنَا'); // omits لِي, adds وَأَدْخِلْنَا

    const snapshot = JSON.stringify([v0, v1, v2]);

    // Case A: referenceIndex = 0 (v0 is reference)
    const ref0 = buildAnchoredParallelVisualDiff([v0, v1, v2], 0);
    assert.strictEqual(ref0[0].find((w) => w.text === 'لِي')?.role, 'deleted');
    assert.strictEqual(ref0[2].find((w) => w.text === 'وَ')?.role, 'added');
    assert.strictEqual(ref0[2].find((w) => w.text === 'أَدْخِلْنَا')?.role, 'added');

    // Case B: referenceIndex = 2 (v2 becomes reference)
    const ref2 = buildAnchoredParallelVisualDiff([v0, v1, v2], 2);
    // Word unique to v2 ("وَأَدْخِلْنَا") now splits into وَ + أَدْخِلْنَا, both deleted from reference
    assert.strictEqual(ref2[2].find((w) => w.text === 'وَ')?.role, 'deleted');
    assert.strictEqual(ref2[2].find((w) => w.text === 'أَدْخِلْنَا')?.role, 'deleted');
    // Word unique to v0 ("لِي") now becomes added relative to v2
    assert.strictEqual(ref2[0].find((w) => w.text === 'لِي')?.role, 'added');

    // Case C: referenceIndex = 1 (v1 becomes reference — shorter than v0 and v2)
    const ref1 = buildAnchoredParallelVisualDiff([v0, v1, v2], 1);
    assert.ok(ref1[1].every((w) => w.role === 'shared'), 'All words in v1 are shared across v0 and v2');
    assert.strictEqual(ref1[0].find((w) => w.text === 'لِي')?.role, 'added');
    assert.strictEqual(ref1[2].find((w) => w.text === 'وَ')?.role, 'added');
    assert.strictEqual(ref1[2].find((w) => w.text === 'أَدْخِلْنَا')?.role, 'added');

    // Input data must remain strictly unchanged
    assert.strictEqual(JSON.stringify([v0, v1, v2]), snapshot);
  });

  test('8. Substituted words flip between deleted and added when reference changes', () => {
    const locA = makeFakeLoc(2, 61, 'وَيَقْتُلُونَ ٱلْأَنۢبِيَآءَ بِغَيْرِ حَقٍّ');
    const locB = makeFakeLoc(3, 112, 'وَيَقْتُلُونَ ٱلنَّبِيِّـۧنَ بِغَيْرِ ٱلْحَقِّ');

    const withARef = buildAnchoredParallelVisualDiff([locA, locB], 0);
    assert.strictEqual(withARef[0][2].role, 'deleted');
    assert.strictEqual(withARef[1][2].role, 'added');

    const withBRef = buildAnchoredParallelVisualDiff([locA, locB], 1);
    assert.strictEqual(withBRef[1][2].role, 'deleted');
    assert.strictEqual(withBRef[0][2].role, 'added');
  });
});
