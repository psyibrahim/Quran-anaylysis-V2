/**
 * Automated Verification Script for Central Statistical Standards Engine
 */

import {
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  ADVANCED_PHONETIC_PROFILE,
  analyzeTextWithStandard,
  countStatisticalUnits,
  tokenizeWordsWithStandard,
  validateStatisticalProfile,
  computeStatisticalProfileHash
} from '../src/utils/statisticalStandardsEngine.js';

let passedTests = 0;
let totalTests = 0;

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

console.log('--- 1. Testing Baseline Profile Canonical Integrity ---');

// Test 1: Basmalah 19 Letters
const basmalahRaw = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const basmalahResult = analyzeTextWithStandard(basmalahRaw, BASELINE_STANDARD_PROFILE);

assert(
  basmalahResult.totalUnits === 19,
  'Basmalah yields exactly 19 letters in Baseline',
  `Expected 19, got ${basmalahResult.totalUnits}`
);

// Verify letter counts of Basmalah
assert(basmalahResult.categoryCounts['baa'] === 1, 'Basmalah baa count = 1');
assert(basmalahResult.categoryCounts['seen'] === 1, 'Basmalah seen count = 1');
assert(basmalahResult.categoryCounts['meem'] === 3, 'Basmalah meem count = 3');
assert(basmalahResult.categoryCounts['alif'] === 3, 'Basmalah alif count = 3');
assert(basmalahResult.categoryCounts['laam'] === 4, 'Basmalah laam count = 4');
assert(basmalahResult.categoryCounts['haa'] === 1, 'Basmalah haa count = 1');
assert(basmalahResult.categoryCounts['raa'] === 2, 'Basmalah raa count = 2');
assert(basmalahResult.categoryCounts['haa_pure'] === 2, 'Basmalah haa_pure count = 2');
assert(basmalahResult.categoryCounts['noon'] === 1, 'Basmalah noon count = 1');
assert(basmalahResult.categoryCounts['yaa'] === 1, 'Basmalah yaa count = 1');

// Dagger Alif must be excluded in baseline
assert(
  basmalahResult.excludedGraphemes.some(g => g.grapheme === '\u0670'),
  'Dagger Alif (\u0670) is excluded in baseline with zero units'
);

console.log('\n--- 2. Testing Contextual Rules (Sila Marks & Sub-letters) ---');

// Test 2: Sila mark at end of pronoun haa vs internal small waw
const dawood = 'دَاوُۥدَ';
const dawoodResult = analyzeTextWithStandard(dawood, BASELINE_STANDARD_PROFILE);
assert(
  dawoodResult.totalUnits === 5,
  'Internal small waw in دَاوُۥدَ is preserved as waw (total 5 units: د-ا-و-و-د)',
  `Expected 5, got ${dawoodResult.totalUnits}`
);
assert(
  dawoodResult.categoryCounts['waw'] === 2,
  'دَاوُۥدَ contains 2 waw units'
);

const alayhi = 'عَلَيْهِۦ';
const alayhiResult = analyzeTextWithStandard(alayhi, BASELINE_STANDARD_PROFILE);
assert(
  alayhiResult.totalUnits === 4,
  'Boundary small yaa in عَلَيْهِۦ is contextually excluded as sila (total 4 units: ع-ل-ي-ه)',
  `Expected 4, got ${alayhiResult.totalUnits}`
);

console.log('\n--- 3. Testing Hamza Independent and Hamza by Seat Profiles ---');

// Test 3: Standalone hamza in Independent Hamza Profile
const quranWord = 'قُرْءَانٌ';
const quranBase = analyzeTextWithStandard(quranWord, BASELINE_STANDARD_PROFILE);
const quranIndep = analyzeTextWithStandard(quranWord, INDEPENDENT_HAMZA_PROFILE);

assert(
  quranBase.categoryCounts['alif'] === 2,
  'Baseline maps ء in قُرْءَانٌ to alif (yielding 2 alifs)',
  `Got ${quranBase.categoryCounts['alif']}`
);
assert(
  quranIndep.categoryCounts['hamza'] === 1 && quranIndep.categoryCounts['alif'] === 1,
  'Independent Hamza Profile assigns ء to dedicated hamza category (1 hamza, 1 alif)',
  `hamza: ${quranIndep.categoryCounts['hamza']}, alif: ${quranIndep.categoryCounts['alif']}`
);

// Test 4: Hamza by seat (ؤ -> waw, ئ -> yaa)
const yaooduh = 'يَؤُودُهُ';
const yaooduhSeat = analyzeTextWithStandard(yaooduh, HAMZA_BY_SEAT_PROFILE);
// يَؤُودُهُ: ي (1), ؤ -> و (1), و (1), د (1), ه (1) -> 2 waws!
assert(
  yaooduhSeat.categoryCounts['waw'] === 2,
  'Hamza by Seat maps ؤ to waw (yielding 2 waws in يَؤُودُهُ)',
  `Got waw count = ${yaooduhSeat.categoryCounts['waw']}`
);

const shayIn = 'شَيْءٍ';
const shayInSeat = analyzeTextWithStandard(shayIn, HAMZA_BY_SEAT_PROFILE);
assert(
  shayInSeat.categoryCounts['hamza'] === 1 && shayInSeat.categoryCounts['yaa'] === 1,
  'Hamza by Seat separates standalone hamza in شَيْءٍ',
  `Got hamza: ${shayInSeat.categoryCounts['hamza']}, yaa: ${shayInSeat.categoryCounts['yaa']}`
);

console.log('\n--- 4. Testing Multi-Unit Decomposition and Dagger Alif ---');

// Test 5: Dagger Alif in Advanced Phonetic Profile
const maaliki = 'مَٰلِكِ';
const maalikiBase = analyzeTextWithStandard(maaliki, BASELINE_STANDARD_PROFILE);
const maalikiAdv = analyzeTextWithStandard(maaliki, ADVANCED_PHONETIC_PROFILE);

assert(
  maalikiBase.totalUnits === 3,
  'Baseline counts مَٰلِكِ as 3 units (م-ل-ك)',
  `Got ${maalikiBase.totalUnits}`
);
assert(
  maalikiAdv.totalUnits === 4,
  'Advanced profile counts مَٰلِكِ as 4 units (م-ا-ل-ك)',
  `Got ${maalikiAdv.totalUnits}`
);

// Test 6: Multi-unit Maddah decomposition (آ -> [ا, ا])
const aamana = 'ءَامَنَ';
const aamanaAdv = analyzeTextWithStandard(aamana, ADVANCED_PHONETIC_PROFILE);
// In advanced: ء is 1 hamza, ا is 1 alif, م is 1 meem, ن is 1 noon
assert(
  aamanaAdv.categoryCounts['hamza'] === 1 && aamanaAdv.categoryCounts['alif'] === 1,
  'Advanced profile preserves unit provenance in ءَامَنَ'
);

const maddaWord = 'آمَنَ'; // With maddah character \u0622
const maddaAdv = analyzeTextWithStandard(maddaWord, ADVANCED_PHONETIC_PROFILE);
// In advanced: \u0622 is decomposed into 2 units of category alif
assert(
  maddaAdv.categoryCounts['alif'] === 2,
  'Advanced profile decomposes \u0622 into 2 alif units with provenance',
  `Got alif count = ${maddaAdv.categoryCounts['alif']}`
);
assert(
  maddaAdv.units[0].unitIndexInChar === 0 && maddaAdv.units[1].unitIndexInChar === 1,
  'Multi-unit units correctly record sub-indices 0 and 1 for the same source character index'
);

console.log('\n--- 5. Testing Schema Validation & Hash Stability ---');

const validation = validateStatisticalProfile(BASELINE_STANDARD_PROFILE);
assert(validation.valid, 'Baseline profile passes strict schema validation');

const hash1 = computeStatisticalProfileHash(BASELINE_STANDARD_PROFILE);
const hash2 = computeStatisticalProfileHash(BASELINE_STANDARD_PROFILE);
assert(hash1 === hash2 && hash1.startsWith('std_'), `Profile hash is deterministic: ${hash1}`);

console.log(`\n======================================================`);
console.log(`All Tests Executed: ${passedTests}/${totalTests} Passed.`);
console.log(`======================================================\n`);
