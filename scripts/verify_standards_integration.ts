/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Phase 3 Integration Verification Suite - Surah Fingerprint Lab
 * Tests dynamic standards integration, baseline zero-regression,
 * Quranic position index multi-unit support, and Mushaf decoupling.
 */

import {
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  ADVANCED_PHONETIC_PROFILE
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  clearStandardsIntegrationCache
} from '../src/utils/statisticalStandardsIntegration';
import {
  buildQuranicPositionIndex,
  getCachedQuranicPositionIndex,
  clearQuranicPositionIndexCache
} from '../src/utils/quranicPositionIndex';
import { analyzeVerseLetterDistribution } from '../src/utils/verseLetterAnalysis';

// Load raw Kufi and Madani datasets
import quranCorpusKufiRaw from '../src/data/quranCorpus.json';
import surahsPureRaw from '../src/data/surahs_pure.json';
import letterStatsPureRaw from '../src/data/letterStats_pure.json';

import quranCorpusMadaniRaw from '../src/data/madani/quranCorpus_madani.json';
import surahsMadaniRaw from '../src/data/madani/surahs_madani.json';
import letterStatsMadaniRaw from '../src/data/madani/letterStats_madani.json';

let totalTests = 0;
let passedTests = 0;

function assert(condition: boolean, testName: string, details?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ ${testName}`);
  } else {
    console.error(`  ✗ ${testName} FAILED`);
    if (details) console.error(`    Details: ${details}`);
    process.exitCode = 1;
  }
}

console.log('===============================================================');
console.log('Phase 3 Integration Verification: Statistical Standards Engine');
console.log('===============================================================\n');

// ----------------------------------------------------------------------------
// Test Suite 1: Canonical Baseline Zero-Regression on Kufi Hafs
// ----------------------------------------------------------------------------
console.log('--- 1. Canonical Baseline Zero-Regression (Kufi Hafs) ---');

import surahsFatihahRaw from '../src/data/surahs_fatihah.json';

const kufiCorpus = quranCorpusKufiRaw as any;
const kufiSurahsPure = surahsPureRaw as any;
const kufiSurahsFatihah = surahsFatihahRaw as any;
const kufiLetterStats = letterStatsPureRaw as any;

const baselineResult = getEffectiveSurahsAndStats(
  kufiCorpus,
  kufiSurahsPure,
  kufiLetterStats,
  BASELINE_STANDARD_PROFILE
);

assert(
  baselineResult.isDynamic === false,
  'Baseline profile returns isDynamic = false (direct precomputed path)'
);

assert(
  baselineResult.surahs === kufiSurahsPure,
  'Baseline profile returns identical precomputed surahs reference (0ms overhead)'
);

assert(
  baselineResult.letterStats === kufiLetterStats,
  'Baseline profile returns identical precomputed letterStats reference'
);

const totalPureChars = kufiSurahsPure.reduce((sum: number, s: any) => sum + s.totalChars, 0);
assert(
  totalPureChars === 325735,
  'Total canonical letters across pure dataset is exactly 325,735',
  `Expected 325735, got ${totalPureChars}`
);

const totalFatihahChars = kufiSurahsFatihah.reduce((sum: number, s: any) => sum + s.totalChars, 0);
assert(
  totalFatihahChars === 325754,
  'Total canonical letters with Fatihah Basmalah included is exactly 325,754',
  `Expected 325754, got ${totalFatihahChars}`
);

assert(
  totalFatihahChars - totalPureChars === 19,
  'Difference between datasets is exactly 19 letters of Basmalah'
);

const kufiPositionIndex = buildQuranicPositionIndex(kufiCorpus, BASELINE_STANDARD_PROFILE);
assert(
  kufiPositionIndex.totalChars === 325754,
  'Kufi QuranicPositionIndex contains exactly 325,754 characters in Baseline',
  `Expected 325754, got ${kufiPositionIndex.totalChars}`
);

assert(
  kufiPositionIndex.totalWords === 77430,
  'Kufi QuranicPositionIndex contains exactly 77,430 words',
  `Expected 77430, got ${kufiPositionIndex.totalWords}`
);

assert(
  kufiPositionIndex.totalVerses === 6236,
  'Kufi QuranicPositionIndex contains exactly 6,236 verses',
  `Expected 6236, got ${kufiPositionIndex.totalVerses}`
);

// ----------------------------------------------------------------------------
// Test Suite 2: Independent Hamza Profile (29 Categories)
// ----------------------------------------------------------------------------
console.log('\n--- 2. Dynamic Evaluation under Independent Hamza Standard (29 Categories) ---');

clearStandardsIntegrationCache();

const hamzaResult = getEffectiveSurahsAndStats(
  kufiCorpus,
  kufiSurahsPure,
  kufiLetterStats,
  INDEPENDENT_HAMZA_PROFILE
);

assert(
  hamzaResult.isDynamic === true,
  'Independent Hamza standard marks isDynamic = true'
);

assert(
  hamzaResult.letterStats.letters.length === 29,
  'Independent Hamza standard defines 29 letter categories',
  `Expected 29, got ${hamzaResult.letterStats.letters.length}`
);

assert(
  hamzaResult.letterStats.letters.includes('ء'),
  'Dedicated standalone Hamza symbol "ء" is in letter categories'
);

const standaloneHamzaOccurrences = hamzaResult.letterStats.globalStats['ء']?.totalOccurrences || 0;
assert(
  standaloneHamzaOccurrences > 0,
  `Standalone Hamza has positive global occurrences (${standaloneHamzaOccurrences.toLocaleString()})`
);

const baselineAlifOccurrences = kufiLetterStats.globalStats['ا']?.totalOccurrences || 0;
const hamzaAlifOccurrences = hamzaResult.letterStats.globalStats['ا']?.totalOccurrences || 0;
assert(
  hamzaAlifOccurrences < baselineAlifOccurrences,
  'Alif count decreases in Independent Hamza profile due to standalone Hamza separation',
  `Baseline Alif: ${baselineAlifOccurrences}, Independent Hamza Alif: ${hamzaAlifOccurrences}`
);

// Quranic Position Index under Independent Hamza
const hamzaPositionIndex = buildQuranicPositionIndex(kufiCorpus, INDEPENDENT_HAMZA_PROFILE);
const searchKoran = hamzaPositionIndex.searchWords('قُرْءَانٌ', 'contains');
assert(
  searchKoran.totalOccurrences > 0,
  'Found occurrences of word "قُرْءَانٌ" in position index'
);

const firstKoranItem = searchKoran.items[0];
const koranLetters = firstKoranItem.word.letters.map(l => l.canonical);
assert(
  koranLetters.includes('ء'),
  `Matched token "${firstKoranItem.word.token}" (${firstKoranItem.word.surahNumber}:${firstKoranItem.word.verseNumberInSurah}) contains dedicated "ء" unit: [${koranLetters.join(',')}]`
);

// Explicit direct tests for naked and definite Quran tokens (Phase 4 Audit Fix)
import { analyzeTextWithStandard } from '../src/utils/statisticalStandardsEngine';

const nakedQuranToken = 'قُرْءَانٌ';
const definiteQuranToken = 'ٱلْقُرْءَانُ';

const nakedBaseline = analyzeTextWithStandard(nakedQuranToken, BASELINE_STANDARD_PROFILE);
const nakedIndep = analyzeTextWithStandard(nakedQuranToken, INDEPENDENT_HAMZA_PROFILE);

assert(
  nakedBaseline.totalUnits === 5 &&
  nakedBaseline.units.map(u => u.unitChar).join('') === 'قراان',
  'Direct naked "قُرْءَانٌ" decomposes in Baseline to exactly 5 units: [ق, ر, ا, ا, ن]'
);

assert(
  nakedIndep.totalUnits === 5 &&
  nakedIndep.units.map(u => u.unitChar).join('') === 'قرءان' &&
  nakedIndep.units[2].unitChar === 'ء',
  'Direct naked "قُرْءَانٌ" decomposes in Independent Hamza to exactly 5 units: [ق, ر, ء, ا, ن]'
);

const defBaseline = analyzeTextWithStandard(definiteQuranToken, BASELINE_STANDARD_PROFILE);
const defIndep = analyzeTextWithStandard(definiteQuranToken, INDEPENDENT_HAMZA_PROFILE);

assert(
  defBaseline.totalUnits === 7 &&
  defBaseline.units.map(u => u.unitChar).join('') === 'القراان',
  'Direct definite "ٱلْقُرْءَانُ" decomposes in Baseline to exactly 7 units with Al-Ta\'reef: [ا, ل, ق, ر, ا, ا, ن]'
);

assert(
  defIndep.totalUnits === 7 &&
  defIndep.units.map(u => u.unitChar).join('') === 'القرءان' &&
  defIndep.units[4].unitChar === 'ء',
  'Direct definite "ٱلْقُرْءَانُ" decomposes in Independent Hamza to exactly 7 units with Al-Ta\'reef: [ا, ل, ق, ر, ء, ا, ن]'
);

// Verify exact match search in Quranic position index
const exactSearch = hamzaPositionIndex.searchWords('قُرْءَانٌ', 'exact');
assert(
  exactSearch.totalOccurrences > 0,
  'Exact search for naked "قُرْءَانٌ" finds authentic occurrences in position index'
);
const exactLetters = exactSearch.items[0].word.letters.map(l => l.canonical);
assert(
  exactLetters.length === 5 && exactLetters.join('') === 'قرءان',
  `Exact word token "${exactSearch.items[0].word.token}" decomposes to 5 units without Al-Ta'reef: [${exactLetters.join(',')}]`
);

// ----------------------------------------------------------------------------
// Test Suite 3: Advanced Phonetic Standard (Dagger Alif & Maddah Decomposition)
// ----------------------------------------------------------------------------
console.log('\n--- 3. Advanced Multi-Unit Standard (Dagger Alif + Maddah Expansion) ---');

const phoneticResult = getEffectiveSurahsAndStats(
  kufiCorpus,
  kufiSurahsPure,
  kufiLetterStats,
  ADVANCED_PHONETIC_PROFILE
);

const totalPhoneticChars = phoneticResult.surahs.reduce((sum, s) => sum + s.totalChars, 0);
assert(
  totalPhoneticChars > 325754,
  'Total letters expands above 325,754 due to Dagger Alif inclusion and Maddah decomposition',
  `Baseline: 325754, Advanced Phonetic: ${totalPhoneticChars}`
);

// ----------------------------------------------------------------------------
// Test Suite 4: Decoupling of Mushaf Source (Hafs vs Warsh)
// ----------------------------------------------------------------------------
console.log('\n--- 4. Radical Decoupling of Mushaf Source (Hafs vs Warsh) ---');

const madaniCorpus = quranCorpusMadaniRaw as any;
const madaniSurahs = surahsMadaniRaw as any;
const madaniLetterStats = letterStatsMadaniRaw as any;

const madaniBaselineResult = getEffectiveSurahsAndStats(
  madaniCorpus,
  madaniSurahs,
  madaniLetterStats,
  BASELINE_STANDARD_PROFILE
);

assert(
  madaniBaselineResult.surahs.length === 114,
  'Madani Warsh surahs count = 114'
);

const madaniPositionIndex = buildQuranicPositionIndex(madaniCorpus, BASELINE_STANDARD_PROFILE);
assert(
  madaniPositionIndex.totalVerses === 6214,
  'Madani Warsh index has exactly 6,214 verses',
  `Expected 6214, got ${madaniPositionIndex.totalVerses}`
);

assert(
  kufiPositionIndex.totalVerses === 6236,
  'Kufi Hafs index retains exactly 6,236 verses independently'
);

// ----------------------------------------------------------------------------
// Test Suite 5: In-Memory Caching & Performance
// ----------------------------------------------------------------------------
console.log('\n--- 5. In-Memory Caching Isolation & Performance ---');

clearQuranicPositionIndexCache();
const t0 = Date.now();
const index1 = getCachedQuranicPositionIndex(kufiCorpus, INDEPENDENT_HAMZA_PROFILE);
const tBuild = Date.now() - t0;

const t1 = Date.now();
const index2 = getCachedQuranicPositionIndex(kufiCorpus, INDEPENDENT_HAMZA_PROFILE);
const tCached = Date.now() - t1;

assert(
  index1 === index2,
  'Subsequent calls return exact memoized position index reference'
);

assert(
  tCached <= 5,
  `Memoized index retrieval takes < 5ms (actual: ${tCached}ms, build took: ${tBuild}ms)`
);

// ----------------------------------------------------------------------------
// Test Suite 6: Verse-Level Letter Distribution Integration
// ----------------------------------------------------------------------------
console.log('\n--- 6. Verse-Level Letter Distribution Integration ---');

const fatihaAyahs = kufiCorpus[0].ayahs;
const fatihaBaselineAll = analyzeVerseLetterDistribution(fatihaAyahs, 'ALL', 'verse-order', BASELINE_STANDARD_PROFILE);
const fatihaHamzaAll = analyzeVerseLetterDistribution(fatihaAyahs, 'ALL', 'verse-order', INDEPENDENT_HAMZA_PROFILE);

assert(
  fatihaBaselineAll.items.length === 7,
  'Fatiha verse analysis yields 7 verses'
);

assert(
  fatihaBaselineAll.totalOccurrences === 139,
  'Fatiha total letters in Baseline = 139',
  `Got ${fatihaBaselineAll.totalOccurrences}`
);

// ----------------------------------------------------------------------------
// Test Suite 7: Phase 4 Multi-Unit Position Provenance & Coordinate Integrity
// ----------------------------------------------------------------------------
console.log('\n--- 7. Phase 4 Multi-Unit Position Provenance & Coordinate Integrity ---');

// 1. Boundary lookup: first position (1) and last position
const firstPos = kufiPositionIndex.getCharPosition(1);
assert(
  firstPos !== null && firstPos.globalCharIndex === 1 && firstPos.canonicalLetter === 'ب',
  'First position in Kufi Baseline is #1 (Baa of Basmalah)'
);

const lastPos = kufiPositionIndex.getCharPosition(325754);
assert(
  lastPos !== null && lastPos.globalCharIndex === 325754 && lastPos.canonicalLetter === 'س',
  'Last position in Kufi Baseline is #325,754 (Seen of An-Naas)'
);

// 2. Multi-unit provenance under Advanced Profile
const phoneticIndex = buildQuranicPositionIndex(kufiCorpus, ADVANCED_PHONETIC_PROFILE);
const posChar = phoneticIndex.getCharPosition(1);
assert(
  posChar !== null && posChar.sourceCharIndex !== undefined,
  'Position result retains valid sourceCharIndex'
);

// 3. Contiguous Surah Transitions with zero gaps
let contiguous = true;
for (let s = 1; s <= 114; s++) {
  const b = kufiPositionIndex.getSurahBounds(s);
  if (!b) { contiguous = false; break; }
  if (s > 1) {
    const prevB = kufiPositionIndex.getSurahBounds(s - 1)!;
    if (b.startChar !== prevB.endChar + 1 || b.startWord !== prevB.endWord + 1 || b.startVerse !== prevB.endVerse + 1) {
      contiguous = false;
      break;
    }
  }
}
assert(
  contiguous,
  'All 114 Surahs have strictly contiguous, non-overlapping, zero-gap start and end bounds'
);

// ----------------------------------------------------------------------------
// Test Suite 8: Surah Fingerprint Letter Dynamics & Responsiveness Across 5 Standards
// ----------------------------------------------------------------------------
console.log('\n--- 8. Surah Fingerprint Letter Dynamics Across 5 Standards ---');

import {
  HAMZA_BY_SEAT_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE
} from '../src/utils/statisticalStandardsEngine';

const baqarahCorpus = kufiCorpus.find((s: any) => s.number === 2);
assert(baqarahCorpus !== undefined, 'Surah 2 (Al-Baqarah) corpus is present');

// 1. Baseline profile: Alif = 4586, Hamza undefined, Total = 25887
const resBaseline = getEffectiveSurahsAndStats(kufiCorpus, kufiSurahsPure, kufiLetterStats, BASELINE_STANDARD_PROFILE);
const s2Baseline = resBaseline.surahs.find(s => s.number === 2)!;
assert(
  s2Baseline.letters.plainCounts['ا'] === 4586,
  'Surah 2 Alif count under Baseline is 4,586',
  `Got ${s2Baseline.letters.plainCounts['ا']}`
);
assert(
  s2Baseline.letters.plainCounts['ء'] === undefined,
  'Surah 2 Hamza is undefined under 28-letter baseline (merged with Alif)'
);
assert(
  s2Baseline.totalChars === 25887,
  'Surah 2 totalChars under Baseline is 25,887'
);

// 2. Independent Hamza profile: Alif = 4335, Hamza = 251 (4586 - 251 = 4335)
const resHamza = getEffectiveSurahsAndStats(kufiCorpus, kufiSurahsPure, kufiLetterStats, INDEPENDENT_HAMZA_PROFILE);
const s2Hamza = resHamza.surahs.find(s => s.number === 2)!;
assert(
  s2Hamza.letters.plainCounts['ا'] === 4335,
  'Surah 2 Alif count under Independent Hamza is 4,335 (4586 - 251 standalone hamzas)',
  `Got ${s2Hamza.letters.plainCounts['ا']}`
);
assert(
  s2Hamza.letters.plainCounts['ء'] === 251,
  'Surah 2 Hamza count under Independent Hamza is exactly 251 standalone hamzas',
  `Got ${s2Hamza.letters.plainCounts['ء']}`
);
assert(
  s2Hamza.letters.plainCounts['ا'] + s2Hamza.letters.plainCounts['ء'] === 4586,
  'Conservation law: Alif (4,335) + Hamza (251) = 4,586 baseline Alifs'
);

// 3. Hamza by Seat profile: Alif = 4214, Hamza = 251
const resSeat = getEffectiveSurahsAndStats(kufiCorpus, kufiSurahsPure, kufiLetterStats, HAMZA_BY_SEAT_PROFILE);
const s2Seat = resSeat.surahs.find(s => s.number === 2)!;
assert(
  s2Seat.letters.plainCounts['ا'] === 4214,
  'Surah 2 Alif count under Hamza by Seat is 4,214 (waw & yaa seats decoupled)',
  `Got ${s2Seat.letters.plainCounts['ا']}`
);
assert(
  s2Seat.letters.plainCounts['ء'] === 251,
  'Surah 2 Hamza count under Hamza by Seat is 251'
);

// 4. Unified Alif Family: Alif = 4586
const resUnified = getEffectiveSurahsAndStats(kufiCorpus, kufiSurahsPure, kufiLetterStats, UNIFIED_ALIF_FAMILY_PROFILE);
const s2Unified = resUnified.surahs.find(s => s.number === 2)!;
assert(
  s2Unified.letters.plainCounts['ا'] === 4586,
  'Surah 2 Alif count under Unified Alif Family is 4,586 (all variants unified into alif category)'
);

// 5. Advanced Phonetic: Alif = 5062, Hamza = 251, Total = 26614
const resPhonetic = getEffectiveSurahsAndStats(kufiCorpus, kufiSurahsPure, kufiLetterStats, ADVANCED_PHONETIC_PROFILE);
const s2Phonetic = resPhonetic.surahs.find(s => s.number === 2)!;
assert(
  s2Phonetic.letters.plainCounts['ا'] === 5062,
  'Surah 2 Alif count under Advanced Phonetic is 5,062 (includes dagger alifs and maddah expansions)',
  `Got ${s2Phonetic.letters.plainCounts['ا']}`
);
assert(
  s2Phonetic.letters.plainCounts['ء'] === 251,
  'Surah 2 Hamza count under Advanced Phonetic is 251'
);
assert(
  s2Phonetic.totalChars === 26614,
  'Surah 2 totalChars under Advanced Phonetic is 26,614'
);

// 6. Verse letter analysis dynamically respects the active profile
const vDistBaseline = analyzeVerseLetterDistribution(baqarahCorpus.ayahs.slice(0, 5), 'ا', 'verse-order', BASELINE_STANDARD_PROFILE);
const vDistHamza = analyzeVerseLetterDistribution(baqarahCorpus.ayahs.slice(0, 5), 'ا', 'verse-order', INDEPENDENT_HAMZA_PROFILE);
const vDistPhonetic = analyzeVerseLetterDistribution(baqarahCorpus.ayahs.slice(0, 5), 'ا', 'verse-order', ADVANCED_PHONETIC_PROFILE);
assert(
  vDistBaseline.totalOccurrences > 0 && vDistHamza.totalOccurrences > 0 && vDistPhonetic.totalOccurrences > 0,
  'Verse letter density successfully runs across different profiles'
);

console.log('\n===============================================================');
console.log(`Phase 4 Test Execution Complete: ${passedTests}/${totalTests} Passed.`);
console.log('===============================================================');

