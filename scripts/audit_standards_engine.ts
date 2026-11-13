import {
  BASELINE_STANDARD_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  ADVANCED_PHONETIC_PROFILE,
  BUILT_IN_PROFILES,
  analyzeTextWithStandard,
  countStatisticalUnits,
  tokenizeWordsWithStandard,
  validateStatisticalProfile,
  computeStatisticalProfileHash
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  getEffectiveSimilarityMatrix,
  computeSurahLetterStatsDynamic
} from '../src/utils/statisticalStandardsIntegration';

import quranCorpusKufiRaw from '../src/data/quranCorpus.json';
import surahsFatihahRaw from '../src/data/surahs_fatihah.json';
import letterStatsFatihahRaw from '../src/data/letterStats_fatihah.json';
import similarityMatrixFatihahRaw from '../src/data/similarityMatrix_fatihah.json';

import quranCorpusMadaniRaw from '../src/data/madani/quranCorpus_madani.json';
import surahsMadaniRaw from '../src/data/madani/surahs_madani.json';
import letterStatsMadaniRaw from '../src/data/madani/letterStats_madani.json';
import similarityMatrixMadaniRaw from '../src/data/madani/similarityMatrix_madani.json';

async function runAudit() {
  console.log('====================================================');
  console.log('🔬 AUDITING STATISTICAL STANDARDS ENGINE & PRESETS');
  console.log('====================================================\n');

  let passedTests = 0;
  let failedTests = 0;

  function assert(condition: boolean, testName: string, details?: any) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passedTests++;
    } else {
      console.error(`  ❌ FAIL: ${testName}`);
      if (details) console.error('     Details:', details);
      failedTests++;
    }
  }

  // ----------------------------------------------------
  // TEST 1: Preset Validation & Schemas
  // ----------------------------------------------------
  console.log('--- 1. Testing Preset Schemas & Hashes ---');
  for (const profile of BUILT_IN_PROFILES) {
    const val = validateStatisticalProfile(profile);
    assert(val.valid, `Preset profile "${profile.name}" passes validation`, val.errors);
    const recomputedHash = computeStatisticalProfileHash(profile);
    assert(profile.hash === recomputedHash, `Preset "${profile.id}" hash is deterministic (${profile.hash})`);
    assert(profile.categories.length >= 28, `Preset "${profile.id}" has at least 28 categories (${profile.categories.length})`);
  }

  // ----------------------------------------------------
  // TEST 2: Edge Cases & Zero Phantoms
  // ----------------------------------------------------
  console.log('\n--- 2. Testing Edge Cases in Text Analysis ---');
  
  // Empty text
  const emptyRes = analyzeTextWithStandard('', BASELINE_STANDARD_PROFILE);
  assert(emptyRes.totalUnits === 0 && emptyRes.units.length === 0, 'Empty string produces 0 units');

  // Whitespace only
  const wsRes = analyzeTextWithStandard('   \t\n  \r\n ', BASELINE_STANDARD_PROFILE);
  assert(wsRes.totalUnits === 0 && wsRes.units.length === 0, 'Whitespace only produces 0 units');

  // Diacritics only
  const diacriticsOnly = '\u064E\u064F\u0650\u0652\u064B\u064C\u064D';
  const diacRes = analyzeTextWithStandard(diacriticsOnly, BASELINE_STANDARD_PROFILE);
  assert(diacRes.totalUnits === 0 && diacRes.excludedGraphemes.length === 7, 'Pure diacritics correctly excluded (0 units)');

  // Waqf marks only
  const waqfOnly = '\u06D6\u06D7\u06D8\u06D9\u06DA\u06DB\u06DC';
  const waqfRes = analyzeTextWithStandard(waqfOnly, BASELINE_STANDARD_PROFILE);
  assert(waqfRes.totalUnits === 0 && waqfRes.excludedGraphemes.length === 7, 'Waqf marks correctly excluded (0 units)');

  // Tatweel only
  const tatweelRes = analyzeTextWithStandard('ــــــ', BASELINE_STANDARD_PROFILE);
  assert(tatweelRes.totalUnits === 0 && tatweelRes.excludedGraphemes.length === 6, 'Tatweel / Kashida correctly excluded (0 units)');

  // ----------------------------------------------------
  // TEST 3: Basmalah across presets
  // ----------------------------------------------------
  console.log('\n--- 3. Testing Basmalah across all presets ---');
  const basmalahUthmani = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

  // In baseline:
  // بِسْمِ: ب (1), س (1), م (1) -> 3
  // ٱللَّهِ: ٱ (alif, 1), ل (1), ل (1), ه (1) -> 4 (shaddah is not geminated in baseline)
  // ٱلرَّحْمَٰنِ: ٱ (1), ر (1), ح (1), م (1), ن (1) -> 5 (dagger alif excluded in baseline)
  // ٱلرَّحِيمِ: ٱ (1), ر (1), ح (1), ي (1), م (1) -> 5
  // Total baseline = 3 + 4 + 5 + 5 = 17 or 19? Let's check:
  // With dagger alif in advanced phonetic: +1 in الرحمن -> 20.
  const bBaseline = analyzeTextWithStandard(basmalahUthmani, BASELINE_STANDARD_PROFILE);
  console.log(`  Basmalah Baseline Units: ${bBaseline.totalUnits}`);
  assert(bBaseline.totalUnits === 19, 'Basmalah baseline produces 19 canonical letters');

  const bPhonetic = analyzeTextWithStandard(basmalahUthmani, ADVANCED_PHONETIC_PROFILE);
  console.log(`  Basmalah Phonetic Units: ${bPhonetic.totalUnits}`);
  assert(bPhonetic.totalUnits === 20, 'Basmalah in Advanced Phonetic counts Dagger Alif (+1 = 20 units)');

  // ----------------------------------------------------
  // TEST 4: Sila Waw and Yaa Rules (Internal vs Terminal)
  // ----------------------------------------------------
  console.log('\n--- 4. Testing Sila Rules (Internal vs Terminal) ---');
  // Terminal Sila: عَلَيْهِۦ -> should exclude ۦ
  const terminalSila = analyzeTextWithStandard('عَلَيْهِۦ', BASELINE_STANDARD_PROFILE);
  // ع, ل, ي, ه = 4 units. ۦ excluded.
  assert(terminalSila.totalUnits === 4, 'Terminal Sila in عَلَيْهِۦ is excluded (4 units: ع، ل، ي، ه)');

  // Internal small waw: دَاوُۥدَ -> should include ۥ as waw
  const internalWaw = analyzeTextWithStandard('دَاوُۥدَ', BASELINE_STANDARD_PROFILE);
  // د, ا, و, ۥ (waw), د = 5 units
  assert(internalWaw.totalUnits === 5, 'Internal small waw in دَاوُۥدَ is counted as waw (5 units)');
  assert(internalWaw.categoryCounts['waw'] === 2, 'دَاوُۥدَ contains 2 waw units');

  // ----------------------------------------------------
  // TEST 5: Standalone Hamza vs Alif Separation
  // ----------------------------------------------------
  console.log('\n--- 5. Testing Hamza & Alif Disambiguation ---');
  const hamzaSample = 'قُرْءَانٌ'; // ق, ر, ء, ا, ن
  const hBase = analyzeTextWithStandard(hamzaSample, BASELINE_STANDARD_PROFILE);
  assert(hBase.categoryCounts['alif'] === 2, 'Baseline maps both ء and ا in قُرْءَانٌ to alif (2 alifs)');
  assert(hBase.totalUnits === 5, 'قُرْءَانٌ total units = 5');

  const hIndep = analyzeTextWithStandard(hamzaSample, INDEPENDENT_HAMZA_PROFILE);
  assert(hIndep.categoryCounts['hamza'] === 1, 'Independent Hamza preset gives ء category "hamza" = 1');
  assert(hIndep.categoryCounts['alif'] === 1, 'Independent Hamza preset leaves ا in alif = 1');
  assert(hIndep.totalUnits === 5, 'قُرْءَانٌ total units remains strictly 5 under independent hamza');

  // Hamza by seat: يَؤُودُهُ
  const seatSample = 'يَؤُودُهُ'; // ي, ؤ (waw), و, د, ه
  const seatBase = analyzeTextWithStandard(seatSample, BASELINE_STANDARD_PROFILE);
  // ؤ mapped to alif in baseline
  assert(seatBase.categoryCounts['alif'] === 1, 'Baseline maps ؤ to alif');

  const seatBySeat = analyzeTextWithStandard(seatSample, HAMZA_BY_SEAT_PROFILE);
  // ؤ mapped to waw in HAMZA_BY_SEAT_PROFILE
  assert(seatBySeat.categoryCounts['waw'] === 2, 'Hamza by Seat maps ؤ to waw (2 waws total)');
  assert(seatBySeat.categoryCounts['alif'] === 0, 'Hamza by Seat does NOT map ؤ to alif');

  // ----------------------------------------------------
  // TEST 6: Maddah Expansion
  // ----------------------------------------------------
  console.log('\n--- 6. Testing Maddah Expansion ---');
  const maddahSample = 'آمَنَ'; // آ, م, ن
  const mBase = analyzeTextWithStandard(maddahSample, BASELINE_STANDARD_PROFILE);
  assert(mBase.totalUnits === 3, 'Baseline counts آ as 1 alif (3 units total)');

  const mPhonetic = analyzeTextWithStandard(maddahSample, ADVANCED_PHONETIC_PROFILE);
  assert(mPhonetic.totalUnits === 4, 'Advanced Phonetic expands آ to 2 units [ا, ا] (4 units total)');
  assert(mPhonetic.categoryCounts['alif'] === 2, 'Advanced Phonetic produces 2 alifs for آ');

  // ----------------------------------------------------
  // TEST 7: Corpus-Wide Verification (Kufi / Hafs)
  // ----------------------------------------------------
  console.log('\n--- 7. Corpus-Wide Audit: Kufi (Hafs) across Presets ---');
  const kufiCorpus = quranCorpusKufiRaw as any[];
  const kufiBaseSurahs = surahsFatihahRaw as any[];
  const kufiBaseStats = letterStatsFatihahRaw as any;
  const kufiBaseMatrix = similarityMatrixFatihahRaw as any;

  // Baseline
  const resKufiBase = getEffectiveSurahsAndStats(kufiCorpus, kufiBaseSurahs, kufiBaseStats, BASELINE_STANDARD_PROFILE);
  assert(resKufiBase.isDynamic === false, 'Baseline Kufi uses canonical fast-path');
  const kufiBaseTotal = resKufiBase.surahs.reduce((sum, s) => sum + s.totalChars, 0);
  console.log(`  Kufi Baseline Total Letters: ${kufiBaseTotal.toLocaleString()} (expected 325,754)`);
  assert(kufiBaseTotal === 325754, 'Kufi Baseline letter count exactly matches 325,754');

  // Independent Hamza 29
  console.log('  Computing Kufi under Independent Hamza (29 letters)...');
  const t0 = Date.now();
  const resKufiHamza = getEffectiveSurahsAndStats(kufiCorpus, kufiBaseSurahs, kufiBaseStats, INDEPENDENT_HAMZA_PROFILE);
  const tElapsed = Date.now() - t0;
  console.log(`  Dynamic computation took: ${tElapsed}ms`);
  assert(resKufiHamza.isDynamic === true, 'Independent Hamza dynamically computed');
  assert(resKufiHamza.letterStats.letters.length === 29, 'Letter stats has 29 letters');
  assert(resKufiHamza.letterStats.letters.includes('ء'), 'Letter stats contains independent hamza symbol "ء"');

  const kufiHamzaTotal = resKufiHamza.surahs.reduce((sum, s) => sum + s.totalChars, 0);
  const standaloneHamzaCount = resKufiHamza.letterStats.globalStats['ء']?.totalOccurrences || 0;
  const alifInHamzaPreset = resKufiHamza.letterStats.globalStats['ا']?.totalOccurrences || 0;
  const alifInBaseline = kufiBaseStats.globalStats['ا']?.totalOccurrences || 0;

  console.log(`  Kufi Total under Independent Hamza: ${kufiHamzaTotal.toLocaleString()}`);
  console.log(`  Standalone Hamza (ء) occurrences: ${standaloneHamzaCount.toLocaleString()}`);
  console.log(`  Alif in Baseline: ${alifInBaseline.toLocaleString()}`);
  console.log(`  Alif in 29-letter Preset: ${alifInHamzaPreset.toLocaleString()}`);

  assert(kufiHamzaTotal === kufiBaseTotal, 'Total characters remains constant (325,754) when moving ء from alif to hamza');
  assert(alifInBaseline === alifInHamzaPreset + standaloneHamzaCount, 'Alif count in baseline equals (alif + standalone hamza) in 29-letter preset');

  // Check sum of global occurrences vs grand total
  const sumOccurrences = Object.values(resKufiHamza.letterStats.globalStats).reduce((sum, s) => sum + s.totalOccurrences, 0);
  assert(sumOccurrences === kufiHamzaTotal, 'Sum of letter occurrences equals grand total units');

  // ----------------------------------------------------
  // TEST 8: Similarity Matrix Dynamic Calculation
  // ----------------------------------------------------
  console.log('\n--- 8. Testing Dynamic Similarity Matrix Calculation ---');
  const dynMatrix = getEffectiveSimilarityMatrix(resKufiHamza.surahs, kufiBaseMatrix, INDEPENDENT_HAMZA_PROFILE, 'kufi');
  assert(dynMatrix.length === 114, 'Dynamic matrix has 114 rows');
  assert(dynMatrix[0].length === 114, 'Dynamic matrix has 114 columns');
  assert(dynMatrix[0][0] === 1.0, 'Diagonal entry [0][0] is 1.0');
  assert(dynMatrix[113][113] === 1.0, 'Diagonal entry [113][113] is 1.0');
  assert(dynMatrix[0][1] === dynMatrix[1][0], 'Matrix is symmetric (matrix[0][1] === matrix[1][0])');

  // ----------------------------------------------------
  // TEST 9: Corpus-Wide Verification (Madani / Warsh)
  // ----------------------------------------------------
  console.log('\n--- 9. Corpus-Wide Audit: Madani (Warsh) across Presets ---');
  const madaniCorpus = quranCorpusMadaniRaw as any[];
  const madaniBaseSurahs = surahsMadaniRaw as any[];
  const madaniBaseStats = letterStatsMadaniRaw as any;
  const madaniBaseMatrix = similarityMatrixMadaniRaw as any;

  const resMadaniBase = getEffectiveSurahsAndStats(madaniCorpus, madaniBaseSurahs, madaniBaseStats, BASELINE_STANDARD_PROFILE);
  const madaniBaseTotal = resMadaniBase.surahs.reduce((sum, s) => sum + s.totalChars, 0);
  console.log(`  Madani Baseline Total Letters: ${madaniBaseTotal.toLocaleString()}`);

  const resMadaniHamza = getEffectiveSurahsAndStats(madaniCorpus, madaniBaseSurahs, madaniBaseStats, INDEPENDENT_HAMZA_PROFILE);
  const madaniHamzaTotal = resMadaniHamza.surahs.reduce((sum, s) => sum + s.totalChars, 0);
  assert(resMadaniHamza.isDynamic === true, 'Madani under Independent Hamza is dynamic');
  assert(resMadaniHamza.letterStats.letters.length === 29, 'Madani letter stats has 29 letters');
  assert(madaniHamzaTotal === madaniBaseTotal, 'Madani total letters preserved when reclassifying hamza');

  // ----------------------------------------------------
  // TEST 10: Surah-by-Surah Consistency Check
  // ----------------------------------------------------
  console.log('\n--- 10. Verifying Surah-by-Surah Mathematical Consistency ---');
  let surahsConsistent = true;
  for (let s = 0; s < resKufiHamza.surahs.length; s++) {
    const surah = resKufiHamza.surahs[s];
    const sumPlain = Object.values(surah.letters.plainCounts).reduce((a, b) => a + b, 0);
    if (sumPlain !== surah.letters.totalLettersPlain || sumPlain !== surah.totalChars) {
      surahsConsistent = false;
      console.error(`Inconsistency in Surah ${surah.number}: sumPlain=${sumPlain}, totalLettersPlain=${surah.letters.totalLettersPlain}, totalChars=${surah.totalChars}`);
      break;
    }
  }
  assert(surahsConsistent, 'All 114 Surahs maintain 100% internal mathematical consistency');

  // ----------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------
  console.log('\n====================================================');
  console.log(`🎯 AUDIT COMPLETE: ${passedTests} passed, ${failedTests} failed.`);
  console.log('====================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runAudit().catch(err => {
  console.error('Audit encountered fatal error:', err);
  process.exit(1);
});
