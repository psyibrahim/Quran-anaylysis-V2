import test from 'node:test';
import assert from 'node:assert';
import { calculateSurahGoldenRatio, PHI, PHI_INV } from '../src/utils/goldenRatio';
import {
  getBuiltInProfiles,
  BASELINE_STANDARD_PROFILE,
  getTerminalCategories
} from '../src/utils/statisticalStandardsEngine';
import corpusData from '../src/data/quranCorpus.json';
import surahsData from '../src/data/surahs.json';
import { QuranSurahCorpus, SurahData } from '../src/types';

test('Golden Ratio & Harmony Standards Integration Suite', async (t) => {
  const corpus = corpusData as unknown as QuranSurahCorpus[];
  const surahs = surahsData as unknown as SurahData[];
  const profiles = getBuiltInProfiles();

  const baselineProfile = profiles.find(p => p.id === 'preset_baseline_28')!;
  const ancientMushafProfile = profiles.find(p => p.id === 'preset_dotless_categories')!;
  const independentHamzaProfile = profiles.find(p => p.id === 'preset_independent_hamza_29')!;
  const seatHamzaProfile = profiles.find(p => p.id === 'preset_hamza_by_seat')!;
  const specialCategoriesProfile = profiles.find(p => p.id === 'preset_independent_special_categories')!;
  const lamAlifProfile = profiles.find(p => p.id === 'preset_compound_laam_alif')!;

  assert.ok(baselineProfile, 'Baseline profile must exist');
  assert.ok(ancientMushafProfile, 'Ancient Mushaf (dotless) profile must exist');
  assert.ok(independentHamzaProfile, 'Independent Hamza profile must exist');
  assert.ok(seatHamzaProfile, 'Hamza by seat profile must exist');
  assert.ok(specialCategoriesProfile, 'Special categories profile must exist');
  assert.ok(lamAlifProfile, 'Lam Alif profile must exist');

  await t.test('1. Baseline Standard (المعيار الكانوني المرجعي)', () => {
    const fatihah = surahs[0];
    const fatihahCorpus = corpus[0];
    const metrics = calculateSurahGoldenRatio(fatihah, fatihahCorpus.ayahs, baselineProfile);

    assert.strictEqual(metrics.profileId, baselineProfile.id);
    assert.strictEqual(metrics.categoryCount, 28);
    assert.strictEqual(metrics.totalAyahs, 7);
    assert.strictEqual(metrics.goldenAyahNumber, 4);
    assert.strictEqual(metrics.totalChars, 139);
    assert.strictEqual(metrics.goldenCharIndex, Math.round(139 * PHI_INV)); // 86
    assert.ok(metrics.goldenCharDetail, 'Golden char detail must exist');
    assert.strictEqual(metrics.goldenCharDetail.globalCharIndex, 86);
  });

  await t.test('2. Ancient Mushaf / Dotless Categories Standard (معيار رسم المصحف العتيق)', () => {
    const fatihah = surahs[0];
    const fatihahCorpus = corpus[0];
    const metrics = calculateSurahGoldenRatio(fatihah, fatihahCorpus.ayahs, ancientMushafProfile);

    assert.strictEqual(metrics.profileId, ancientMushafProfile.id);
    assert.ok(metrics.categoryCount > 0);
    assert.strictEqual(metrics.totalChars, 138); // 138 units due to compound Laam-Alif (لا)
    assert.ok(metrics.goldenCharDetail);
    // The category of the golden unit reflects dotless rasm or standard category label
    assert.ok(metrics.goldenCharDetail.categoryLabel);
  });

  await t.test('3. Independent Hamza Standard (معيار الهمزة المستقلة)', () => {
    const fatihah = surahs[0];
    const fatihahCorpus = corpus[0];
    const metrics = calculateSurahGoldenRatio(fatihah, fatihahCorpus.ayahs, independentHamzaProfile);

    assert.strictEqual(metrics.profileId, independentHamzaProfile.id);
    assert.strictEqual(metrics.categoryCount, 29);
    assert.strictEqual(metrics.totalChars, 139);
  });

  await t.test('4. Hamza by Seat Standard (معيار الهمزة بحسب المقعد)', () => {
    const fatihah = surahs[0];
    const fatihahCorpus = corpus[0];
    const metrics = calculateSurahGoldenRatio(fatihah, fatihahCorpus.ayahs, seatHamzaProfile);

    assert.strictEqual(metrics.profileId, seatHamzaProfile.id);
    assert.strictEqual(metrics.categoryCount, 29);
    assert.strictEqual(metrics.totalChars, 139);
  });

  await t.test('5. Independent Special Categories Standard (معيار استقلال الفئات الخاصة)', () => {
    const fatihah = surahs[0];
    const fatihahCorpus = corpus[0];
    const metrics = calculateSurahGoldenRatio(fatihah, fatihahCorpus.ayahs, specialCategoriesProfile);

    assert.strictEqual(metrics.profileId, specialCategoriesProfile.id);
    assert.strictEqual(metrics.categoryCount, 31);
    assert.strictEqual(metrics.totalChars, 139);
  });

  await t.test('6. Compound Lam-Alif Standard (معيار لام ألف)', () => {
    const fatihah = surahs[0];
    const fatihahCorpus = corpus[0];
    const metricsFatihah = calculateSurahGoldenRatio(fatihah, fatihahCorpus.ayahs, lamAlifProfile);

    assert.strictEqual(metricsFatihah.profileId, lamAlifProfile.id);
    assert.strictEqual(metricsFatihah.categoryCount, 29);
    // In Al-Fatihah, 'لا' in 'ولا الضالين' reduces total units from 139 to 138!
    assert.strictEqual(metricsFatihah.totalChars, 138);
    assert.strictEqual(metricsFatihah.goldenCharIndex, Math.round(138 * PHI_INV)); // 85

    // In Surat Al-Baqarah:
    const baqarah = surahs[1];
    const baqarahCorpus = corpus[1];
    const baselineBaqarah = calculateSurahGoldenRatio(baqarah, baqarahCorpus.ayahs, baselineProfile);
    const lamAlifBaqarah = calculateSurahGoldenRatio(baqarah, baqarahCorpus.ayahs, lamAlifProfile);

    assert.strictEqual(baselineBaqarah.totalChars, 25887);
    // 323 laam_alif units in Al-Baqarah (including 16 لًۭا forms with U+06ED per laamAlifHighlightingFix.test.ts)
    assert.strictEqual(lamAlifBaqarah.totalChars, 25564);
    // Golden unit shifted accordingly!
    assert.strictEqual(baselineBaqarah.goldenCharIndex, Math.round(25887 * PHI_INV)); // 15999
    assert.strictEqual(lamAlifBaqarah.goldenCharIndex, Math.round(25564 * PHI_INV)); // 15799
    assert.notStrictEqual(baselineBaqarah.goldenCharIndex, lamAlifBaqarah.goldenCharIndex);
  });

  await t.test('7. Instant Dynamic Reactivity & Cache Hash Isolation', () => {
    const surah = surahs[0];
    const ayahs = corpus[0].ayahs;

    // Call with baseline
    const r1 = calculateSurahGoldenRatio(surah, ayahs, baselineProfile);
    // Call with Lam-Alif
    const r2 = calculateSurahGoldenRatio(surah, ayahs, lamAlifProfile);
    // Switch back to baseline
    const r3 = calculateSurahGoldenRatio(surah, ayahs, baselineProfile);

    assert.strictEqual(r1.totalChars, 139);
    assert.strictEqual(r2.totalChars, 138);
    assert.strictEqual(r3.totalChars, 139);
    assert.strictEqual(r1.profileHash, r3.profileHash);
    assert.notStrictEqual(r1.profileHash, r2.profileHash);
  });

  await t.test('8. Mathematical Integrity: Pure Phi Formulas Preservation', () => {
    const surah = surahs[0];
    const ayahs = corpus[0].ayahs;
    const metrics = calculateSurahGoldenRatio(surah, ayahs, baselineProfile);

    // Phi check
    assert.strictEqual(metrics.phi, 1.618);
    assert.strictEqual(metrics.goldenSectionPercentage, 61.8);

    // Verse cut
    const expectedAyahCut = Math.round(surah.totalAyahs * PHI_INV);
    assert.strictEqual(metrics.goldenAyahNumber, expectedAyahCut);
    const expectedMajorAyahs = expectedAyahCut;
    const expectedMinorAyahs = surah.totalAyahs - expectedAyahCut;
    const expectedRatio = Number((expectedMajorAyahs / expectedMinorAyahs).toFixed(4));
    assert.strictEqual(metrics.ayahsMajorMinorRatio, expectedRatio);

    // Convergence
    const diff = Math.abs(expectedRatio - PHI);
    const expectedConvergence = Math.max(0, Number((100 - (diff / PHI) * 100).toFixed(1)));
    assert.strictEqual(metrics.ayahsPhiConvergencePct, expectedConvergence);
  });
});
