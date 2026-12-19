import test from 'node:test';
import assert from 'node:assert/strict';
import quranCorpusData from '../src/data/quranCorpus.json';
import madaniCorpusData from '../src/data/madani/quranCorpus_madani.json';
import {
  BASELINE_STANDARD_PROFILE,
  QuranSurahCorpus,
  StatisticalStandardProfile,
  analyzeWawToken,
  getWordTokenizationLabel,
  tokenizeOriginalQuranWords,
  tokenizeStatisticalUnitsDetailed,
} from '../src/utils/statisticalStandardsEngine';
import { analyzeSurahVerseHeatmap } from '../src/utils/verseHeatmapAnalysis';

const hafsCorpus = quranCorpusData as QuranSurahCorpus[];
const warshCorpus = madaniCorpusData as QuranSurahCorpus[];

const WAW_PROFILE: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  id: 'phase3_waw_consistency_profile',
  wordRules: {
    ...BASELINE_STANDARD_PROFILE.wordRules,
    tokenizationStrategy: 'waw_conjunction',
  },
};

const LEADING_CONTROL_RE = /^[\u200F\uFEFF]+/;
const COMBINING_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/;
const STRIP_ALL_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/g;

function normPlain(s: string): string {
  return s.replace(STRIP_ALL_RE, '').replace(/ٱ/g, 'ا').replace(/[ےى]/g, 'ي');
}

function getLeadingMarks(word: string): string {
  let m = '';
  for (const ch of word.slice(1)) {
    if (COMBINING_RE.test(ch)) m += ch;
    else break;
  }
  return m;
}

function getSecondLetterMarks(word: string): string {
  let i = 1;
  while (i < word.length && COMBINING_RE.test(word[i])) i++;
  if (i >= word.length) return '';
  i++;
  let m = '';
  while (i < word.length && COMBINING_RE.test(word[i])) {
    m += word[i];
    i++;
  }
  return m;
}

const PRIMARY_OATH_SITES_HAFS: Array<[number, number, string]> = [
  [4, 65, 'وربك'],
  [6, 23, 'والله'],
  [6, 30, 'وربنا'],
  [10, 53, 'وربي'],
  [34, 3, 'وربي'],
  [36, 2, 'والقرءان'],
  [37, 1, 'والصفت'],
  [38, 1, 'والقرءان'],
  [43, 2, 'والكتب'],
  [44, 2, 'والكتب'],
  [46, 34, 'وربنا'],
  [50, 1, 'والقرءان'],
  [51, 1, 'والذريت'],
  [51, 7, 'والسماء'],
  [52, 1, 'والطور'],
  [53, 1, 'والنجم'],
  [64, 7, 'وربي'],
  [68, 1, 'والقلم'],
  [74, 32, 'والقمر'],
  [77, 1, 'والمرسلت'],
  [79, 1, 'والنزعت'],
  [85, 1, 'والسماء'],
  [86, 1, 'والسماء'],
  [86, 11, 'والسماء'],
  [89, 1, 'والفجر'],
  [91, 1, 'والشمس'],
  [92, 1, 'واليل'],
  [93, 1, 'والضحي'],
  [95, 1, 'والتين'],
  [100, 1, 'والعديت'],
  [103, 1, 'والعصر'],
];

test('Phase 3 Waw Consistency: Label renamed to فصل الواو المتصلة while internal strategy key remains waw_conjunction', () => {
  assert.equal(WAW_PROFILE.wordRules.tokenizationStrategy, 'waw_conjunction');
  assert.equal(getWordTokenizationLabel('waw_conjunction'), 'فصل الواو المتصلة');
  assert.notEqual(getWordTokenizationLabel('waw_conjunction'), 'فصل واو العطف فقط');
});

test('Phase 3 Waw Consistency: Every initial-Waw occurrence enters exactly one category, reconstructs verbatim, and reconciles engine counts independently for Hafs & Warsh', () => {
  for (const [label, corpus, expected] of [
    [
      'Hafs',
      hafsCorpus,
      {
        totalWords: 77430,
        totalInitialWaw: 10074,
        engineSplitTotal: 8483,
        engineSplitNonOath: 8452,
        engineSplitPrimaryOath: 31,
        engineUnsplitTotal: 1591,
        totalAnalyticalUnits: 77430 + 8483,
        uniqueInitialWawVocMin: 1,
      },
    ],
    [
      'Warsh',
      warshCorpus,
      {
        totalWords: 77425,
        totalInitialWaw: 10070,
        engineSplitTotal: 8457,
        engineSplitNonOath: 8426,
        engineSplitPrimaryOath: 31,
        engineUnsplitTotal: 1613,
        totalAnalyticalUnits: 77425 + 8457,
        uniqueInitialWawVocMin: 1,
      },
    ],
  ] as const) {
    let totalWords = 0;
    let totalAnalyticalUnits = 0;
    let totalInitialWaw = 0;
    let wawPrefixUnitsEmitted = 0;

    // Mutually exclusive buckets keyed by exact occurrence id (surah:ayah:wordIndex)
    const seenOccurrences = new Set<string>();
    const categoryBuckets: Record<string, string[]> = {
      split_non_oath: [],
      split_primary_oath: [],
      unsplit_root_marked: [],
      unsplit_missing_fatha: [],
      unsplit_ambiguous_or_other: [],
    };

    // Strict separation between unique word forms (types) and total occurrences (tokens)
    const uniqueInitialVoc = new Set<string>();
    const uniqueInitialPlain = new Set<string>();
    const uniqueSplitVoc = new Set<string>();
    const uniqueUnsplitVoc = new Set<string>();
    const uniqueSplitPlain = new Set<string>();
    const uniqueUnsplitPlain = new Set<string>();

    for (const s of corpus) {
      for (const a of s.ayahs) {
        const words = tokenizeOriginalQuranWords(a.textUthmani);
        const units = tokenizeStatisticalUnitsDetailed(a.textUthmani, WAW_PROFILE);
        totalWords += words.length;
        totalAnalyticalUnits += units.length;

        // Verify zero legacy 'waw_conjunction' splitKind and exact verbatim unit reconstruction
        for (const u of units) {
          assert.notEqual(
            (u as { splitKind?: string }).splitKind,
            'waw_conjunction',
            `${label} ${s.number}:${a.numberInSurah} must never emit legacy splitKind='waw_conjunction'`
          );
          if (u.splitKind === 'waw_prefix') {
            wawPrefixUnitsEmitted++;
            assert.equal(u.wawPrefix, true);
            assert.equal(u.grammaticalFunction, 'unresolved');
          }
        }
        assert.equal(
          units.map(u => u.text).join(''),
          words.join(''),
          `${label} ${s.number}:${a.numberInSurah} detailed units must reconstruct original words verbatim`
        );

        const primaryOathsInAyah = PRIMARY_OATH_SITES_HAFS.filter(([sn, ha]) => {
          if (sn !== s.number) return false;
          if (label === 'Hafs') return ha === a.numberInSurah;
          const nh = (a as { numberInHafs?: number[] }).numberInHafs;
          return Array.isArray(nh) && nh.includes(ha);
        });

        for (let wi = 0; wi < words.length; wi++) {
          const w = words[wi];
          const clean = w.replace(LEADING_CONTROL_RE, '');
          if (!clean.startsWith('و')) continue;

          totalInitialWaw++;
          const occId = `${label}:${s.number}:${a.numberInSurah}:${wi}`;
          assert.equal(seenOccurrences.has(occId), false, `Duplicate occurrence ${occId}`);
          seenOccurrences.add(occId);

          const p = normPlain(clean);
          uniqueInitialVoc.add(clean);
          uniqueInitialPlain.add(p);

          const res = analyzeWawToken(w);
          assert.equal(res.segments.join(''), w, `Lossless invariant failed for ${occId} "${w}"`);

          const isPrimaryOath = primaryOathsInAyah.some(([, , ep]) => p === ep);
          if (res.wawPrefix) {
            assert.equal(res.segments.length, 2, `Split Waw must produce exactly 2 segments for ${occId}`);
            assert.equal(res.grammaticalFunction, 'unresolved');
            uniqueSplitVoc.add(clean);
            uniqueSplitPlain.add(p);
            if (isPrimaryOath) categoryBuckets.split_primary_oath.push(occId);
            else categoryBuckets.split_non_oath.push(occId);
          } else {
            assert.equal(res.segments.length, 1, `Unsplit Waw must produce 1 segment for ${occId}`);
            uniqueUnsplitVoc.add(clean);
            uniqueUnsplitPlain.add(p);
            const m1 = getLeadingMarks(clean);
            const m2 = getSecondLetterMarks(clean);
            const hasRootVowel = m1.includes('\u0650') || m1.includes('\u064F') || m1.includes('\u0670');
            if (hasRootVowel || m2.includes('\u0651') || m2.includes('\u0652') || m2.includes('\u06E1')) {
              categoryBuckets.unsplit_root_marked.push(occId);
            } else if (!m1.includes('\u064E')) {
              categoryBuckets.unsplit_missing_fatha.push(occId);
            } else {
              categoryBuckets.unsplit_ambiguous_or_other.push(occId);
            }
          }
        }
      }
    }

    // Mutually exclusive check across ALL buckets
    const allAssigned = new Set<string>();
    let bucketSum = 0;
    for (const [bucketName, items] of Object.entries(categoryBuckets)) {
      bucketSum += items.length;
      for (const id of items) {
        assert.equal(allAssigned.has(id), false, `${label} duplicate across buckets: ${bucketName} / ${id}`);
        allAssigned.add(id);
      }
    }

    assert.equal(totalWords, expected.totalWords, `${label} totalWords`);
    assert.equal(totalAnalyticalUnits, expected.totalAnalyticalUnits, `${label} totalAnalyticalUnits`);
    assert.equal(totalInitialWaw, expected.totalInitialWaw, `${label} totalInitialWaw`);
    assert.equal(bucketSum, expected.totalInitialWaw, `${label} bucketSum == totalInitialWaw`);
    assert.equal(allAssigned.size, expected.totalInitialWaw, `${label} zero overlap across buckets`);
    assert.equal(wawPrefixUnitsEmitted, expected.engineSplitTotal, `${label} wawPrefixUnitsEmitted`);

    const splitNonOath = categoryBuckets.split_non_oath.length;
    const splitPrimaryOath = categoryBuckets.split_primary_oath.length;
    const splitTotal = splitNonOath + splitPrimaryOath;
    const unsplitTotal =
      categoryBuckets.unsplit_root_marked.length +
      categoryBuckets.unsplit_missing_fatha.length +
      categoryBuckets.unsplit_ambiguous_or_other.length;

    assert.equal(splitNonOath, expected.engineSplitNonOath, `${label} splitNonOath`);
    assert.equal(splitPrimaryOath, expected.engineSplitPrimaryOath, `${label} splitPrimaryOath`);
    assert.equal(splitTotal, expected.engineSplitTotal, `${label} splitTotal`);
    assert.equal(unsplitTotal, expected.engineUnsplitTotal, `${label} unsplitTotal`);
    assert.equal(splitTotal + unsplitTotal, totalInitialWaw, `${label} split + unsplit == total`);

    // Unique word forms are strictly fewer than total occurrences
    assert.ok(uniqueInitialVoc.size < totalInitialWaw);
    assert.ok(uniqueInitialPlain.size < uniqueInitialVoc.size);
    assert.equal(uniqueSplitVoc.size + uniqueUnsplitVoc.size, uniqueInitialVoc.size, `${label} vocalized unique split + unsplit == total unique`);

    console.log(`[Phase 3 Consistency ${label}]`, {
      totalWords,
      totalAnalyticalUnits,
      totalInitialWawOccurrences: totalInitialWaw,
      uniqueInitialWawVocalized: uniqueInitialVoc.size,
      uniqueInitialWawPlain: uniqueInitialPlain.size,
      engineSplitTotal: splitTotal,
      engineSplitNonOath: splitNonOath,
      engineSplitPrimaryOath: splitPrimaryOath,
      uniqueSplitVocalized: uniqueSplitVoc.size,
      uniqueSplitPlain: uniqueSplitPlain.size,
      engineUnsplitTotal: unsplitTotal,
      unsplitRootMarked: categoryBuckets.unsplit_root_marked.length,
      unsplitMissingFatha: categoryBuckets.unsplit_missing_fatha.length,
      unsplitAmbiguousOrOther: categoryBuckets.unsplit_ambiguous_or_other.length,
      uniqueUnsplitVocalized: uniqueUnsplitVoc.size,
      uniqueUnsplitPlain: uniqueUnsplitPlain.size,
      wawPrefixUnitsEmitted,
    });
  }
});

test('Phase 3 Waw Consistency: Downstream consumers (verseHeatmapAnalysis) match exact waw_prefix detachment counts', () => {
  for (const [label, corpus] of [
    ['Hafs', hafsCorpus],
    ['Warsh', warshCorpus],
  ] as const) {
    // Spot-check Surah 2 (Al-Baqarah), Surah 17 (Al-Isra), Surah 91 (Ash-Shams)
    for (const surahNum of [2, 17, 91]) {
      const surah = corpus[surahNum - 1];
      const hm = analyzeSurahVerseHeatmap(surah.ayahs, 'wordCount', WAW_PROFILE);
      let expectedDetached = 0;
      let expectedUnits = 0;
      let hmDetached = 0;
      let hmUnits = 0;

      for (const a of surah.ayahs) {
        const units = tokenizeStatisticalUnitsDetailed(a.textUthmani, WAW_PROFILE);
        expectedUnits += units.length;
        expectedDetached += units.filter(u => u.splitKind === 'waw_prefix' && u.wawPrefix === true).length;
      }

      for (const item of hm.items) {
        hmUnits += item.metricValue;
        for (const t of item.words) {
          if (t.isDetachedConjunctionWaw) hmDetached++;
        }
      }

      assert.equal(hmUnits, expectedUnits, `${label} S${surahNum} heatmap analytical unit count must match engine`);
      assert.equal(hm.totalAnalyticalUnits, expectedUnits, `${label} S${surahNum} heatmap totalAnalyticalUnits must match engine`);
      assert.equal(hm.detachedPrefixesCount, expectedDetached, `${label} S${surahNum} heatmap detachedPrefixesCount must match waw_prefix count`);
      assert.equal(hmDetached, expectedDetached, `${label} S${surahNum} heatmap detached waw count must match waw_prefix count`);
    }
  }
});
