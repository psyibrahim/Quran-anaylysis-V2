import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import {
  BASELINE_STANDARD_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  ADVANCED_PHONETIC_PROFILE
} from '../src/utils/statisticalStandardsEngine';
import {
  getEffectiveSurahsAndStats,
  clearStandardsIntegrationCache,
  detectDatasetVariant
} from '../src/utils/statisticalStandardsIntegration';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, '..', 'src', 'data');

const corpus = JSON.parse(fs.readFileSync(path.join(dataDir, 'quranCorpus.json'), 'utf8'));

const surahsFatihah = JSON.parse(fs.readFileSync(path.join(dataDir, 'surahs_fatihah.json'), 'utf8'));
const statsFatihah = JSON.parse(fs.readFileSync(path.join(dataDir, 'letterStats_fatihah.json'), 'utf8'));
const macroFatihah = JSON.parse(fs.readFileSync(path.join(dataDir, 'macroStats_fatihah.json'), 'utf8'));

const surahsPure = JSON.parse(fs.readFileSync(path.join(dataDir, 'surahs_pure.json'), 'utf8'));
const statsPure = JSON.parse(fs.readFileSync(path.join(dataDir, 'letterStats_pure.json'), 'utf8'));
const macroPure = JSON.parse(fs.readFileSync(path.join(dataDir, 'macroStats_pure.json'), 'utf8'));

const madaniDir = path.join(dataDir, 'madani');
const corpusMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'quranCorpus_madani.json'), 'utf8'));
const surahsMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'surahs_madani.json'), 'utf8'));
const statsMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'letterStats_madani.json'), 'utf8'));
const macroMadani = JSON.parse(fs.readFileSync(path.join(madaniDir, 'macroStats_madani.json'), 'utf8'));

describe('C-01 Baseline Statistics Reconciliation & Profile Integrity Suite', () => {

  it('1. Verifies that BASELINE_STANDARD_PROFILE assigns ؤ to و and ئ to ي', () => {
    assert.strictEqual(BASELINE_STANDARD_PROFILE.mappingRules['\u0624']?.targetCategoryId, 'waw');
    assert.strictEqual(BASELINE_STANDARD_PROFILE.mappingRules['\u0626']?.targetCategoryId, 'yaa');
    assert.notStrictEqual(BASELINE_STANDARD_PROFILE.mappingRules['\u0624']?.targetCategoryId, 'alif');
    assert.notStrictEqual(BASELINE_STANDARD_PROFILE.mappingRules['\u0626']?.targetCategoryId, 'alif');
  });

  it('2. Verifies reconciled Fatihah baseline dataset numbers: 325,754 total, 55,714 Alifs', () => {
    const totalChars = surahsFatihah.reduce((sum: number, s: any) => sum + s.totalChars, 0);
    assert.strictEqual(totalChars, 325754);

    const alifCount = statsFatihah.globalStats['ا']?.totalOccurrences;
    const wawCount = statsFatihah.globalStats['و']?.totalOccurrences;
    const yaaCount = statsFatihah.globalStats['ي']?.totalOccurrences;

    assert.strictEqual(alifCount, 55714);
    assert.strictEqual(wawCount, 25705);
    assert.strictEqual(yaaCount, 25808);

    assert.strictEqual(macroFatihah.totalQuranChars, 325754);
    assert.strictEqual(macroFatihah.meccan.totalChars + macroFatihah.medinan.totalChars, 325754);
  });

  it('3. Verifies reconciled Pure baseline dataset numbers: 325,735 total, 55,711 Alifs', () => {
    const totalChars = surahsPure.reduce((sum: number, s: any) => sum + s.totalChars, 0);
    assert.strictEqual(totalChars, 325735);

    const alifCount = statsPure.globalStats['ا']?.totalOccurrences;
    const wawCount = statsPure.globalStats['و']?.totalOccurrences;
    const yaaCount = statsPure.globalStats['ي']?.totalOccurrences;

    assert.strictEqual(alifCount, 55711);
    assert.strictEqual(wawCount, 25705);
    assert.strictEqual(yaaCount, 25807);

    assert.strictEqual(macroPure.totalQuranChars, 325735);
    assert.strictEqual(macroPure.meccan.totalChars + macroPure.medinan.totalChars, 325735);

    // Difference between Fatihah and Pure must be exactly 19
    assert.strictEqual(macroFatihah.totalQuranChars - macroPure.totalQuranChars, 19);
    assert.strictEqual(statsFatihah.globalStats['ا'].totalOccurrences - statsPure.globalStats['ا'].totalOccurrences, 3);
    assert.strictEqual(statsFatihah.globalStats['ي'].totalOccurrences - statsPure.globalStats['ي'].totalOccurrences, 1);
  });

  it('4. Verifies cache isolation between Fatihah and Pure datasets (Zero Collision)', () => {
    clearStandardsIntegrationCache();

    // 1. Fetch Fatihah
    const effFatihah = getEffectiveSurahsAndStats(corpus, surahsFatihah, statsFatihah, BASELINE_STANDARD_PROFILE, 'kufi', macroFatihah);
    assert.strictEqual(effFatihah.isDynamic, false);
    assert.strictEqual(effFatihah.letterStats.globalStats['ا'].totalOccurrences, 55714);
    assert.strictEqual(effFatihah.macroStats.totalQuranChars, 325754);

    // 2. Fetch Pure
    const effPure = getEffectiveSurahsAndStats(corpus, surahsPure, statsPure, BASELINE_STANDARD_PROFILE, 'kufi', macroPure);
    assert.strictEqual(effPure.isDynamic, false);
    assert.strictEqual(effPure.letterStats.globalStats['ا'].totalOccurrences, 55711);
    assert.strictEqual(effPure.macroStats.totalQuranChars, 325735);

    // 3. Fetch Fatihah again (must return cached Fatihah, not overwritten by Pure)
    const effFatihah2 = getEffectiveSurahsAndStats(corpus, surahsFatihah, statsFatihah, BASELINE_STANDARD_PROFILE, 'kufi', macroFatihah);
    assert.strictEqual(effFatihah2.letterStats.globalStats['ا'].totalOccurrences, 55714);
    assert.strictEqual(effFatihah2.macroStats.totalQuranChars, 325754);

    // 4. Fetch Pure again (must return cached Pure)
    const effPure2 = getEffectiveSurahsAndStats(corpus, surahsPure, statsPure, BASELINE_STANDARD_PROFILE, 'kufi', macroPure);
    assert.strictEqual(effPure2.letterStats.globalStats['ا'].totalOccurrences, 55711);
    assert.strictEqual(effPure2.macroStats.totalQuranChars, 325735);
  });

  it('5. Verifies UNIFIED_ALIF_FAMILY_PROFILE produces 57,341 Alifs on Fatihah and 57,338 on Pure dynamically', () => {
    clearStandardsIntegrationCache();

    const effUnifiedFatihah = getEffectiveSurahsAndStats(corpus, surahsFatihah, statsFatihah, UNIFIED_ALIF_FAMILY_PROFILE);
    assert.strictEqual(effUnifiedFatihah.isDynamic, true);
    assert.strictEqual(effUnifiedFatihah.letterStats.globalStats['ا'].totalOccurrences, 57341);
    assert.strictEqual(effUnifiedFatihah.macroStats.totalQuranChars, 325754);

    const effUnifiedPure = getEffectiveSurahsAndStats(corpus, surahsPure, statsPure, UNIFIED_ALIF_FAMILY_PROFILE);
    assert.strictEqual(effUnifiedPure.isDynamic, true);
    assert.strictEqual(effUnifiedPure.letterStats.globalStats['ا'].totalOccurrences, 57338);
    assert.strictEqual(effUnifiedPure.macroStats.totalQuranChars, 325735);
  });

  it('6. Verifies old Unified Alif files are safely preserved in src/data/unified_alif/', () => {
    const archiveDir = path.join(dataDir, 'unified_alif');
    assert.ok(fs.existsSync(path.join(archiveDir, 'letterStats_fatihah.json')), 'letterStats_fatihah.json must exist in archive');
    assert.ok(fs.existsSync(path.join(archiveDir, 'surahs_fatihah.json')), 'surahs_fatihah.json must exist in archive');
    assert.ok(fs.existsSync(path.join(archiveDir, 'macroStats_fatihah.json')), 'macroStats_fatihah.json must exist in archive');

    const archivedStats = JSON.parse(fs.readFileSync(path.join(archiveDir, 'letterStats_fatihah.json'), 'utf8'));
    assert.strictEqual(archivedStats.globalStats['ا'].totalOccurrences, 57341, 'Archived stats must retain historical 57,341');
  });

  it('7. Verifies other built-in standard profiles remain unaffected and distinct', () => {
    assert.strictEqual(DOTLESS_CATEGORIES_PROFILE.id, 'preset_dotless_categories');
    assert.strictEqual(HAMZA_BY_SEAT_PROFILE.id, 'preset_hamza_by_seat');
    assert.strictEqual(INDEPENDENT_HAMZA_PROFILE.id, 'preset_independent_hamza_29');
    assert.strictEqual(ADVANCED_PHONETIC_PROFILE.id, 'preset_advanced_phonetic');

    assert.strictEqual(detectDatasetVariant(surahsFatihah), 'fatihah');
    assert.strictEqual(detectDatasetVariant(surahsPure), 'pure');
    assert.strictEqual(detectDatasetVariant(surahsMadani), 'standard');
    assert.strictEqual(detectDatasetVariant(surahsMadani, 'madani'), 'standard');
  });

  it('8. Case A: Hafs with Fatihah Basmalah verification', () => {
    assert.strictEqual(detectDatasetVariant(surahsFatihah), 'fatihah');
    const eff = getEffectiveSurahsAndStats(corpus, surahsFatihah, statsFatihah, BASELINE_STANDARD_PROFILE, 'kufi', macroFatihah);
    assert.strictEqual(eff.surahs[0].totalAyahs, 7);
    assert.strictEqual(eff.surahs[0].totalChars, 139);
    assert.strictEqual(eff.macroStats.totalQuranChars, 325754);
    assert.strictEqual(eff.letterStats.globalStats['ا']?.totalOccurrences, 55714);
    assert.strictEqual(eff.letterStats.letters.length, 28);
  });

  it('9. Case B: Hafs Pure (Basmalah excluded) verification', () => {
    assert.strictEqual(detectDatasetVariant(surahsPure), 'pure');
    const eff = getEffectiveSurahsAndStats(corpus, surahsPure, statsPure, BASELINE_STANDARD_PROFILE, 'kufi', macroPure);
    assert.strictEqual(eff.surahs[0].totalAyahs, 6);
    assert.strictEqual(eff.surahs[0].totalChars, 120);
    assert.strictEqual(eff.macroStats.totalQuranChars, 325735);
    assert.strictEqual(eff.letterStats.globalStats['ا']?.totalOccurrences, 55711);
    assert.strictEqual(eff.letterStats.letters.length, 28);
  });

  it('10. Case C: Warsh Madani dataset variant detection and 7-ayah preservation', () => {
    // 1. Must never be classified as pure
    const variantDetected = detectDatasetVariant(surahsMadani);
    assert.notStrictEqual(variantDetected, 'pure');
    assert.strictEqual(variantDetected, 'standard');

    const variantExplicit = detectDatasetVariant(surahsMadani, 'madani', corpusMadani);
    assert.strictEqual(variantExplicit, 'standard');

    // 2. Compute effective stats under BASELINE_STANDARD_PROFILE
    const eff = getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, BASELINE_STANDARD_PROFILE, 'madani', macroMadani);

    // 3. Must retain all 7 ayahs in Al-Fatiha
    assert.strictEqual(eff.surahs[0].totalAyahs, 7);
    assert.strictEqual(eff.surahs[0].totalChars, 120);
    assert.strictEqual(eff.surahs[0].letters.totalLettersPlain, 120);

    // 4. Must not drop first ayah ("الحمد لله رب العالمين" 17 chars) and must total exactly 325,242
    const totalCharsSum = eff.surahs.reduce((sum, s) => sum + s.totalChars, 0);
    assert.strictEqual(totalCharsSum, 325242, 'Warsh total chars must remain strictly 325,242');
    assert.notStrictEqual(totalCharsSum, 325225, 'Warsh total chars must NEVER drop to 325,225');

    assert.strictEqual(eff.macroStats.totalQuranChars, 325242);
    assert.strictEqual(eff.letterStats.letters.length, 28);
    assert.strictEqual(eff.letterStats.globalStats['ا']?.totalOccurrences, 55177);
  });

  it('11. Case D: Safe sequential transition between datasets and mushafs (Zero Cache Collision)', () => {
    clearStandardsIntegrationCache();

    // Step 1: Hafs Fatihah
    const t1 = getEffectiveSurahsAndStats(corpus, surahsFatihah, statsFatihah, BASELINE_STANDARD_PROFILE, 'kufi', macroFatihah);
    assert.strictEqual(t1.macroStats.totalQuranChars, 325754);
    assert.strictEqual(t1.letterStats.globalStats['ا']?.totalOccurrences, 55714);
    assert.strictEqual(t1.surahs[0].totalAyahs, 7);

    // Step 2: Hafs Pure
    const t2 = getEffectiveSurahsAndStats(corpus, surahsPure, statsPure, BASELINE_STANDARD_PROFILE, 'kufi', macroPure);
    assert.strictEqual(t2.macroStats.totalQuranChars, 325735);
    assert.strictEqual(t2.letterStats.globalStats['ا']?.totalOccurrences, 55711);
    assert.strictEqual(t2.surahs[0].totalAyahs, 6);

    // Step 3: Warsh Madani
    const t3 = getEffectiveSurahsAndStats(corpusMadani, surahsMadani, statsMadani, BASELINE_STANDARD_PROFILE, 'madani', macroMadani);
    assert.strictEqual(t3.macroStats.totalQuranChars, 325242);
    assert.strictEqual(t3.letterStats.globalStats['ا']?.totalOccurrences, 55177);
    assert.strictEqual(t3.surahs[0].totalAyahs, 7);
    assert.strictEqual(t3.surahs[0].totalChars, 120);

    // Step 4: Return to Hafs Fatihah
    const t4 = getEffectiveSurahsAndStats(corpus, surahsFatihah, statsFatihah, BASELINE_STANDARD_PROFILE, 'kufi', macroFatihah);
    assert.strictEqual(t4.macroStats.totalQuranChars, 325754);
    assert.strictEqual(t4.letterStats.globalStats['ا']?.totalOccurrences, 55714);
    assert.strictEqual(t4.surahs[0].totalAyahs, 7);
    assert.strictEqual(t4.surahs[0].totalChars, 139);

    // Verify 28 categories integrity for each dataset under BASELINE
    assert.strictEqual(t1.letterStats.letters.length, 28);
    assert.strictEqual(t2.letterStats.letters.length, 28);
    assert.strictEqual(t3.letterStats.letters.length, 28);
    assert.strictEqual(t4.letterStats.letters.length, 28);
  });
});
