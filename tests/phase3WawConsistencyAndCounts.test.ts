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
import {
  LEADING_CONTROL_RE,
  buildPlainNonWawSet,
  classifyAllInitialWawOccurrences,
  normPlain,
} from './wawAuditClassification';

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

test('Phase 3 Waw Consistency: Label renamed to فصل الواو المتصلة while internal strategy key remains waw_conjunction', () => {
  assert.equal(WAW_PROFILE.wordRules.tokenizationStrategy, 'waw_conjunction');
  assert.equal(getWordTokenizationLabel('waw_conjunction'), 'فصل الواو المتصلة');
  assert.notEqual(getWordTokenizationLabel('waw_conjunction'), 'فصل واو العطف فقط');
});

test('Phase 3 Waw Consistency: Every initial-Waw occurrence enters exactly one unified category, reconstructs verbatim, and reconciles engine counts independently for Hafs & Warsh', () => {
  const plainNonWaw = buildPlainNonWawSet([hafsCorpus, warshCorpus]);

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
        confirmedRootWaw: 280,
        rootWawLexiconCandidate: 217,
        possibleUnsplitPrefixCandidate: 152,
        otherUnresolved: 942,
        totalAnalyticalUnits: 77430 + 8483,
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
        confirmedRootWaw: 279,
        rootWawLexiconCandidate: 217,
        possibleUnsplitPrefixCandidate: 156,
        otherUnresolved: 961,
        totalAnalyticalUnits: 77425 + 8457,
      },
    ],
  ] as const) {
    let totalWords = 0;
    let totalAnalyticalUnits = 0;
    let wawPrefixUnitsEmitted = 0;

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

        for (const w of words) {
          const clean = w.replace(LEADING_CONTROL_RE, '');
          if (!clean.startsWith('و')) continue;
          const p = normPlain(clean);
          uniqueInitialVoc.add(clean);
          uniqueInitialPlain.add(p);
          const res = analyzeWawToken(w);
          assert.equal(res.segments.join(''), w, `Lossless invariant failed for ${label} ${s.number}:${a.numberInSurah} "${w}"`);
          if (res.wawPrefix) {
            assert.equal(res.segments.length, 2);
            assert.equal(res.grammaticalFunction, 'unresolved');
            uniqueSplitVoc.add(clean);
            uniqueSplitPlain.add(p);
          } else {
            assert.equal(res.segments.length, 1);
            uniqueUnsplitVoc.add(clean);
            uniqueUnsplitPlain.add(p);
          }
        }
      }
    }

    const classified = classifyAllInitialWawOccurrences(label, corpus, plainNonWaw);
    const seenOccurrences = new Set<string>();
    const counts = {
      split_non_oath: 0,
      split_primary_oath: 0,
      confirmed_root_waw: 0,
      root_waw_lexicon_candidate: 0,
      possible_unsplit_prefix_candidate: 0,
      other_unresolved: 0,
    };

    for (const item of classified) {
      assert.equal(seenOccurrences.has(item.occurrenceId), false, `Duplicate occurrence ${item.occurrenceId}`);
      seenOccurrences.add(item.occurrenceId);
      counts[item.category]++;
    }

    const splitTotal = counts.split_non_oath + counts.split_primary_oath;
    const unsplitTotal =
      counts.confirmed_root_waw +
      counts.root_waw_lexicon_candidate +
      counts.possible_unsplit_prefix_candidate +
      counts.other_unresolved;

    assert.equal(totalWords, expected.totalWords, `${label} totalWords`);
    assert.equal(totalAnalyticalUnits, expected.totalAnalyticalUnits, `${label} totalAnalyticalUnits`);
    assert.equal(classified.length, expected.totalInitialWaw, `${label} totalInitialWaw`);
    assert.equal(seenOccurrences.size, expected.totalInitialWaw, `${label} zero overlap across buckets`);
    assert.equal(wawPrefixUnitsEmitted, expected.engineSplitTotal, `${label} wawPrefixUnitsEmitted`);

    assert.equal(counts.split_non_oath, expected.engineSplitNonOath, `${label} split_non_oath`);
    assert.equal(counts.split_primary_oath, expected.engineSplitPrimaryOath, `${label} split_primary_oath`);
    assert.equal(splitTotal, expected.engineSplitTotal, `${label} splitTotal`);

    assert.equal(counts.confirmed_root_waw, expected.confirmedRootWaw, `${label} confirmed_root_waw`);
    assert.equal(counts.root_waw_lexicon_candidate, expected.rootWawLexiconCandidate, `${label} root_waw_lexicon_candidate`);
    assert.equal(counts.possible_unsplit_prefix_candidate, expected.possibleUnsplitPrefixCandidate, `${label} possible_unsplit_prefix_candidate`);
    assert.equal(counts.other_unresolved, expected.otherUnresolved, `${label} other_unresolved`);
    assert.equal(unsplitTotal, expected.engineUnsplitTotal, `${label} unsplitTotal`);
    assert.equal(splitTotal + unsplitTotal, expected.totalInitialWaw, `${label} split + unsplit == total`);

    assert.ok(uniqueInitialVoc.size < classified.length);
    assert.ok(uniqueInitialPlain.size < uniqueInitialVoc.size);
    assert.equal(uniqueSplitVoc.size + uniqueUnsplitVoc.size, uniqueInitialVoc.size, `${label} vocalized unique split + unsplit == total unique`);

    console.log(`[Phase 3 Unified ${label}]`, {
      totalWords,
      totalAnalyticalUnits,
      totalInitialWawOccurrences: classified.length,
      uniqueInitialWawVocalized: uniqueInitialVoc.size,
      uniqueInitialWawPlain: uniqueInitialPlain.size,
      engineSplitTotal: splitTotal,
      ...counts,
      engineUnsplitTotal: unsplitTotal,
      uniqueSplitVocalized: uniqueSplitVoc.size,
      uniqueSplitPlain: uniqueSplitPlain.size,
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
