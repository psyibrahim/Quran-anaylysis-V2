import { describe, test } from 'node:test';
import assert from 'node:assert';
import rawHafs from '../src/data/quranCorpus.json';
import rawWarsh from '../src/data/madani/quranCorpus_madani.json';
import type { QuranSurahCorpus } from '../src/types';
import {
  createQuranLocation,
  getCuratedMutashabihatGroups,
} from '../src/utils/mutashabihatEngine';
import {
  buildLogicalComparisonUnits,
  comparePairLocations,
  NON_LEXICAL_TRAILING_MARKS,
  normalizeTokenConservative,
} from '../src/utils/mutashabihatDiff';
import {
  buildAnchoredParallelVisualDiff,
  buildPairVisualDiff,
} from '../src/utils/mutashabihatDiffVisual';

const hafs = rawHafs as unknown as QuranSurahCorpus[];
const warsh = rawWarsh as unknown as QuranSurahCorpus[];

const STANDALONE_WAQF_RE = new RegExp(`^[${NON_LEXICAL_TRAILING_MARKS.join('')}]+$`);
const TRAILING_WAQF_RE = new RegExp(`[${NON_LEXICAL_TRAILING_MARKS.join('')}]+$`);

describe('Mutashabihat Lab — Detached Waw & Waqf Exclusion Regression Suite', () => {
  test('1. Full-corpus UTF-16 slice & waqf exclusion invariants (Hafs & Warsh)', () => {
    for (const [name, corpus, expectedWaw] of [
      ['Hafs', hafs, 8483],
      ['Warsh', warsh, 8457],
    ] as const) {
      let wawPrefixCount = 0;
      for (const surah of corpus) {
        for (const ayah of surah.ayahs) {
          const text = ayah.textUthmani;
          const units = buildLogicalComparisonUnits(text);
          for (let i = 0; i < units.length; i++) {
            const u = units[i];
            assert.ok(u.normalized.length > 0, `${name} ${surah.number}:${ayah.numberInSurah} emitted empty normalized unit`);
            assert.strictEqual(
              text.slice(u.start, u.end),
              u.text,
              `${name} ${surah.number}:${ayah.numberInSurah} UTF-16 slice mismatch`
            );
            assert.strictEqual(
              STANDALONE_WAQF_RE.test(u.text),
              false,
              `${name} ${surah.number}:${ayah.numberInSurah} leaked standalone waqf mark`
            );
            assert.strictEqual(
              TRAILING_WAQF_RE.test(u.text),
              false,
              `${name} ${surah.number}:${ayah.numberInSurah} leaked trailing glued waqf/sajdah mark: ${u.text}`
            );
            if (i > 0) {
              assert.ok(
                units[i - 1].end <= u.start,
                `${name} ${surah.number}:${ayah.numberInSurah} overlapping UTF-16 unit ranges`
              );
            }
            if (u.kind === 'waw_prefix') {
              wawPrefixCount++;
              assert.strictEqual(units[i + 1]?.kind, 'word_body', 'waw_prefix must be followed by word_body');
              assert.strictEqual(u.end, units[i + 1].start, 'waw_prefix and word_body must be strictly contiguous');
            }
          }
        }
      }
      assert.strictEqual(wawPrefixCount, expectedWaw, `${name} wawPrefix count must match canonical baseline`);
    }
  });

  test('2. Mandatory curated_1 (وَضُرِبَتْ ↔ ضُرِبَتْ) partial coloring in Hafs & Warsh', () => {
    for (const [name, corpus, mode] of [
      ['Hafs', hafs, 'kufi'],
      ['Warsh', warsh, 'madani'],
    ] as const) {
      const group = getCuratedMutashabihatGroups(corpus, mode).find((g) => g.id === 'curated_1')!;
      assert.ok(group && group.occurrences.length >= 2);
      const [locA, locB] = group.occurrences;
      const vis = buildPairVisualDiff(locA, locB);

      const duribatIdxA = vis.wordsA.findIndex((w) => w.text.includes('ضُرِبَتْ'));
      assert.ok(duribatIdxA > 0, `${name} curated_1 should find ضُرِبَتْ in A`);
      const bodyA = vis.wordsA[duribatIdxA];
      const prefixA = vis.wordsA[duribatIdxA - 1];

      assert.strictEqual(prefixA.kind, 'waw_prefix');
      assert.strictEqual(prefixA.role, 'deleted', `${name}: detached وَ of وَضُرِبَتْ must be deleted`);
      assert.strictEqual(bodyA.kind, 'word_body');
      assert.strictEqual(bodyA.role, 'shared', `${name}: body ضُرِبَتْ must be shared`);

      const bodyB = vis.wordsB.find((w) => w.text === 'ضُرِبَتْ' && w.kind === 'word');
      assert.strictEqual(bodyB?.role, 'shared', `${name}: standalone ضُرِبَتْ in B must be shared`);

      // Verify parallel view produces the exact same partial coloring
      const par = buildAnchoredParallelVisualDiff([locA, locB], 0);
      assert.strictEqual(par[0][duribatIdxA - 1].role, 'deleted');
      assert.strictEqual(par[0][duribatIdxA].role, 'shared');
    }
  });

  test('3. Mandatory curated_5 (يُذَبِّحُونَ ↔ وَيُذَبِّحُونَ) partial coloring in Hafs & Warsh', () => {
    for (const [name, corpus, mode] of [
      ['Hafs', hafs, 'kufi'],
      ['Warsh', warsh, 'madani'],
    ] as const) {
      const group = getCuratedMutashabihatGroups(corpus, mode).find((g) => g.id === 'curated_5')!;
      const locA = group.occurrences[0]; // 2:49 Hafs / 2:48 Warsh
      const locB = group.occurrences.find((l) => l.surahNumber === 14)!; // 14:6 Hafs / 14:8 Warsh
      const vis = buildPairVisualDiff(locA, locB);

      const wordA = vis.wordsA.find((w) => w.text.includes('ذَبِّحُونَ'));
      const idxB = vis.wordsB.findIndex((w) => w.text.includes('ذَبِّحُونَ'));
      assert.ok(wordA && idxB > 0);
      assert.strictEqual(wordA.kind, 'word');
      assert.strictEqual(wordA.role, 'shared', `${name}: يُذَبِّحُونَ in A must be shared`);
      assert.strictEqual(vis.wordsB[idxB - 1].kind, 'waw_prefix');
      assert.strictEqual(vis.wordsB[idxB - 1].role, 'added', `${name}: وَ in B must be added`);
      assert.strictEqual(vis.wordsB[idxB].kind, 'word_body');
      assert.strictEqual(vis.wordsB[idxB].role, 'shared', `${name}: body يُذَبِّحُونَ in B must be shared`);
    }
  });

  test('4. Mandatory curated_8 (وَإِلَيْنَا ↔ إِلَيْنَا) & 16:22 vs 2:163 with zero waqf highlighting', () => {
    for (const [name, corpus] of [
      ['Hafs', hafs],
      ['Warsh', warsh],
    ] as const) {
      const a = createQuranLocation(corpus, 21, 35)!;
      const b = createQuranLocation(corpus, 29, 57)!;
      const vis = buildPairVisualDiff(a, b);

      const idxA = vis.wordsA.findIndex((w) => w.text.includes('إِلَيْنَا'));
      assert.ok(idxA > 0);
      assert.strictEqual(vis.wordsA[idxA - 1].kind, 'waw_prefix');
      assert.strictEqual(vis.wordsA[idxA - 1].role, 'deleted', `${name}: وَ of وَإِلَيْنَا must be deleted`);
      assert.strictEqual(vis.wordsA[idxA].kind, 'word_body');
      assert.strictEqual(vis.wordsA[idxA].role, 'shared', `${name}: body إِلَيْنَا must be shared`);

      const c = createQuranLocation(corpus, 16, 22)!;
      const d = createQuranLocation(corpus, 2, 163)!;
      const vis2 = buildPairVisualDiff(c, d);
      const idxD = vis2.wordsB.findIndex((w) => w.text.includes('إِلَٰهُكُم'));
      assert.ok(idxD > 0);
      assert.strictEqual(vis2.wordsB[idxD - 1].kind, 'waw_prefix');
      assert.strictEqual(vis2.wordsB[idxD - 1].role, 'added', `${name}: وَ of وَإِلَٰهُكُمْ must be added`);
      assert.strictEqual(vis2.wordsB[idxD].kind, 'word_body');
      assert.strictEqual(vis2.wordsB[idxD].role, 'shared', `${name}: body إِلَٰهُكُمْ must be shared`);

      for (const words of [vis.wordsA, vis.wordsB, vis2.wordsA, vis2.wordsB]) {
        assert.ok(
          words.every((w) => !STANDALONE_WAQF_RE.test(w.text) && !TRAILING_WAQF_RE.test(w.text)),
          `${name}: waqf marks must never be highlighted`
        );
      }
    }
  });

  test('5. Unrelated detached waw prefixes never falsely align as shared (Warsh 3:185 vs 21:35)', () => {
    const a = createQuranLocation(warsh, 3, 185)!;
    const b = createQuranLocation(warsh, 21, 35)!;
    const pair = comparePairLocations(a, b);

    const sharedWawsA = pair.tokensA.filter((t) => t.kind === 'waw_prefix' && t.status === 'shared');
    const sharedWawsB = pair.tokensB.filter((t) => t.kind === 'waw_prefix' && t.status === 'shared');
    assert.strictEqual(sharedWawsA.length, 0, 'Unrelated waw_prefix tokens must not falsely match');
    assert.strictEqual(sharedWawsB.length, 0, 'Unrelated waw_prefix tokens must not falsely match');
  });

  test('6. Openings with leading waw variance align cleanly (1:2↔37:182, 2:27↔13:25, 10:68↔2:116, 3:51↔19:36)', () => {
    const pairs: Array<[number, number, number, number, boolean]> = [
      [1, 2, 37, 182, true],
      [2, 27, 13, 25, true],
      [10, 68, 2, 116, true],
      [3, 51, 19, 36, true],
    ];
    for (const [s1, v1, s2, v2] of pairs) {
      const a = createQuranLocation(hafs, s1, v1)!;
      const b = createQuranLocation(hafs, s2, v2)!;
      const vis = buildPairVisualDiff(a, b);
      assert.strictEqual(vis.wordsB[0].kind, 'waw_prefix');
      assert.strictEqual(vis.wordsB[0].role, 'added', `Hafs ${s1}:${v1}↔${s2}:${v2} leading وَ must be added`);
      assert.strictEqual(vis.wordsB[1].kind, 'word_body');
      assert.strictEqual(vis.wordsB[1].role, 'shared', `Hafs ${s1}:${v1}↔${s2}:${v2} opening word body must be shared`);
    }

    // Warsh preserves real Qira'ah difference in 3:51 (إِنَّ) vs 19:36 (وَأَنَّ)
    const wa = createQuranLocation(warsh, 3, 51)!;
    const wb = createQuranLocation(warsh, 19, 36)!;
    const wvis = buildPairVisualDiff(wa, wb);
    assert.strictEqual(wvis.wordsB[0].kind, 'waw_prefix');
    assert.strictEqual(wvis.wordsB[0].role, 'added');
    assert.strictEqual(wvis.wordsB[1].kind, 'word_body');
    assert.strictEqual(wvis.wordsB[1].role, 'added', 'Warsh authentic إِنَّ vs أَنَّ difference must be preserved');
  });

  test('7. Radical waw intact, double waw splits first waw only, shaddah waw preserved', () => {
    const intactCases = ['وَلَدًۭا', 'وَالِدٌ', 'وَجْهُ', 'وَعْدَ', 'وَّالِدِهِۦ'];
    for (const word of intactCases) {
      const units = buildLogicalComparisonUnits(word);
      assert.strictEqual(units.length, 1, `Radical waw word ${word} must stay intact`);
      assert.strictEqual(units[0].kind, 'word');
    }

    for (const [word, expectedPrefix, expectedBody] of [
      ['وَوُجُوهٌۭ', 'وَ', 'وُجُوهٌۭ'],
      ['وَوَصَّىٰ', 'وَ', 'وَصَّىٰ'],
      ['وَوَلَدًۭا', 'وَ', 'وَلَدًۭا'],
      ['وَّكَانُوا۟', 'وَّ', 'كَانُوا۟'],
      ['وَّإِن', 'وَّ', 'إِن'],
    ] as const) {
      const units = buildLogicalComparisonUnits(word);
      assert.strictEqual(units.length, 2, `${word} must split into 2 units`);
      assert.strictEqual(units[0].kind, 'waw_prefix');
      assert.strictEqual(units[0].text, expectedPrefix);
      assert.strictEqual(units[1].kind, 'word_body');
      assert.strictEqual(units[1].text, expectedBody);
      assert.strictEqual(units[0].text + units[1].text, word);
    }

    // Glued sajdah & waqf stripped only from highlight unit
    const sajdahUnits = buildLogicalComparisonUnits('يَسْجُدُونَۖ۩');
    assert.strictEqual(sajdahUnits.length, 1);
    assert.strictEqual(sajdahUnits[0].text, 'يَسْجُدُونَ');
    assert.strictEqual('يَسْجُدُونَۖ۩'.slice(sajdahUnits[0].start, sajdahUnits[0].end), 'يَسْجُدُونَ');

    const wawSajdahUnits = buildLogicalComparisonUnits('وَالَاصَالِۖ۩');
    assert.strictEqual(wawSajdahUnits.length, 2);
    assert.strictEqual(wawSajdahUnits[0].text, 'وَ');
    assert.strictEqual(wawSajdahUnits[1].text, 'الَاصَالِ');
    assert.strictEqual(normalizeTokenConservative('ۖ۩'), '');
  });

  test('8. Quranic phonetic marks preserved (0 loss), U+06DC dual-role intact, and U+0610-U+061A not excluded blindly', () => {
    // Explicit exclusion list must contain strictly the 9 verified non-lexical marks
    assert.deepStrictEqual(
      [...NON_LEXICAL_TRAILING_MARKS],
      ['\u06D6', '\u06D7', '\u06D8', '\u06D9', '\u06DA', '\u06DB', '\u06DC', '\u06DE', '\u06E9']
    );

    // Mid-word U+06DC (sin over sad) must stay attached inside logical unit & UTF-16 highlight span
    for (const [surah, ayahNum, expected] of [
      [2, 245, 'وَيَبْصُۜطُ'],
      [7, 69, 'بَصْۜطَةًۭ'],
    ] as const) {
      const loc = createQuranLocation(hafs, surah, ayahNum)!;
      const units = buildLogicalComparisonUnits(loc.textUthmani);
      const hit = units.find((u) => u.text === expected);
      assert.ok(hit, `Hafs ${surah}:${ayahNum} must preserve ${expected} with U+06DC intact`);
      assert.strictEqual(loc.textUthmani.slice(hit!.start, hit!.end), expected);
    }

    // All 5 standalone U+06DC sakt marks in Hafs must be excluded from units while remaining in textUthmani
    for (const [surah, ayahNum] of [
      [18, 1],
      [36, 52],
      [69, 28],
      [75, 27],
      [83, 14],
    ] as const) {
      const loc = createQuranLocation(hafs, surah, ayahNum)!;
      assert.ok(loc.textUthmani.includes('\u06DC'), `${surah}:${ayahNum} must retain U+06DC in raw text`);
      const units = buildLogicalComparisonUnits(loc.textUthmani);
      assert.strictEqual(
        units.some((u) => u.text.includes('\u06DC')),
        false,
        `${surah}:${ayahNum} standalone sakt mark U+06DC must be excluded from comparison units`
      );
    }

    // All 8 small Quranic phonetic/orthographic marks must survive with zero loss across both corpora
    const phoneticRe = /[\u06DF\u06E0\u06E2\u06E3\u06E5\u06E6\u06E7\u06E8]/;
    for (const [name, corpus, expectedTotal] of [
      ['Hafs', hafs, 8753],
      ['Warsh', warsh, 4028],
    ] as const) {
      let rawCount = 0;
      let unitCount = 0;
      for (const surah of corpus) {
        for (const ayah of surah.ayahs) {
          for (const ch of ayah.textUthmani) if (phoneticRe.test(ch)) rawCount++;
          for (const u of buildLogicalComparisonUnits(ayah.textUthmani)) {
            for (const ch of u.text) if (phoneticRe.test(ch)) unitCount++;
          }
        }
      }
      assert.strictEqual(rawCount, expectedTotal, `${name} raw phonetic mark count mismatch`);
      assert.strictEqual(unitCount, rawCount, `${name} must preserve 100% of phonetic/small-letter marks`);
    }

    // Small vowel marks U+0618–U+061A must NOT be stripped if ever attached to a token
    for (const cp of ['\u0618', '\u0619', '\u061A']) {
      const sample = `بِ${cp}`;
      const units = buildLogicalComparisonUnits(sample);
      assert.strictEqual(units.length, 1);
      assert.strictEqual(units[0].text, sample);
    }
  });
});
