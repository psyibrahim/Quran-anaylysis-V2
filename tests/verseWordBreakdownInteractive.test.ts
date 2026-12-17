import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import kufiCorpusData from '../src/data/quranCorpus.json';
import { QuranAyah } from '../src/types';
import {
  BASELINE_STANDARD_PROFILE,
  StatisticalStandardProfile,
} from '../src/utils/statisticalStandardsEngine';
import {
  buildBreakdownGroupId,
  deriveDefaultQueryForWord,
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';

interface RawCorpusSurah {
  number: number;
  ayahs: Array<{
    numberInSurah: number;
    textUthmani: string;
    textSimple?: string;
    juz?: number;
    page?: number;
  }>;
}

const kufiCorpus = kufiCorpusData as RawCorpusSurah[];

function getSurahAyahs(surahNumber: number): QuranAyah[] {
  const surah = kufiCorpus.find(s => s.number === surahNumber);
  assert.ok(surah, `Surah ${surahNumber} must exist in corpus`);
  return surah.ayahs.map(a => ({
    number: a.numberInSurah,
    numberInSurah: a.numberInSurah,
    surahNumber,
    text: a.textUthmani,
    textUthmani: a.textUthmani,
    textSimple: a.textSimple || a.textUthmani,
    juz: a.juz ?? 1,
    page: a.page ?? 1,
  }));
}

const CLITIC_PROFILE: StatisticalStandardProfile = {
  ...BASELINE_STANDARD_PROFILE,
  wordRules: {
    ...BASELINE_STANDARD_PROFILE.wordRules,
    tokenizationStrategy: 'morphological_clitics',
  },
};

test('1. Exact vs Affixes vs Partial grouping for Allah family in Al-Fatihah and Al-Baqarah', () => {
  const fatihahAyahs = getSurahAyahs(1);
  const fatihahIdx = indexSurahForWordBreakdown(fatihahAyahs, {
    searchMode: 'orthographic',
  });

  const exactRes = evaluateWordBreakdownQuery(fatihahIdx, 'الله', 'exact');
  assert.equal(exactRes.activeCount, 1);
  assert.deepEqual(exactRes.forms.map(f => f.key), ['الله']);

  const affixRes = evaluateWordBreakdownQuery(fatihahIdx, 'الله', 'affixes');
  assert.equal(affixRes.activeCount, 2);
  const affixKeys = new Set(affixRes.forms.map(f => f.key));
  assert.ok(affixKeys.has('الله'));
  assert.ok(affixKeys.has('لله'));

  // In Al-Baqarah (#2), affixes merges الله / والله / بالله / ولله / لله ...
  const baqarahAyahs = getSurahAyahs(2);
  const baqarahIdx = indexSurahForWordBreakdown(baqarahAyahs, {
    searchMode: 'orthographic',
  });
  const baqarahExact = evaluateWordBreakdownQuery(baqarahIdx, 'الله', 'exact');
  const baqarahAffix = evaluateWordBreakdownQuery(baqarahIdx, 'الله', 'affixes');

  assert.ok(baqarahExact.totalCount > 200);
  assert.ok(baqarahAffix.totalCount > baqarahExact.totalCount);
  const baqarahAffixKeys = new Set(baqarahAffix.forms.map(f => f.key));
  assert.ok(baqarahAffixKeys.has('والله'));
  assert.ok(baqarahAffixKeys.has('بالله'));
  assert.ok(baqarahAffixKeys.has('لله'));
  assert.ok(baqarahAffixKeys.has('ولله'));
});

test('2. Synthetic Allah family explicitly includes اللهم، تالله، بالله، والله، ولله، فلله', () => {
  const syntheticAyahs: QuranAyah[] = [
    {
      number: 1,
      numberInSurah: 1,
      surahNumber: 1,
      text: 'ٱللَّهُ وَٱللَّهِ بِٱللَّهِ تَٱللَّهِ ٱللَّهُمَّ لِلَّهِ وَلِلَّهِ فَلِلَّهِ',
      textUthmani: 'ٱللَّهُ وَٱللَّهِ بِٱللَّهِ تَٱللَّهِ ٱللَّهُمَّ لِلَّهِ وَلِلَّهِ فَلِلَّهِ',
      textSimple: 'الله والله بالله تالله اللهم لله ولله فلله',
      juz: 1,
      page: 1,
    },
  ];

  const orthoIdx = indexSurahForWordBreakdown(syntheticAyahs, {
    searchMode: 'orthographic',
  });
  const res = evaluateWordBreakdownQuery(orthoIdx, 'الله', 'affixes');
  assert.equal(res.totalCount, 8);
  assert.deepEqual(
    new Set(res.forms.map(f => f.key)),
    new Set(['الله', 'والله', 'بالله', 'تالله', 'اللهم', 'لله', 'ولله', 'فلله'])
  );

  // Clicking اللهم or ولله in affixes mode derives 'الله'
  assert.equal(deriveDefaultQueryForWord('ٱللَّهُمَّ', 'affixes', 'orthographic'), 'الله');
  assert.equal(deriveDefaultQueryForWord('وَلِلَّهِ', 'affixes', 'orthographic'), 'الله');
  assert.equal(deriveDefaultQueryForWord('بِٱللَّهِ', 'affixes', 'orthographic'), 'الله');
  assert.equal(deriveDefaultQueryForWord('بِٱللَّهِ', 'exact', 'orthographic'), 'بالله');

  // Same Allah family works in True Mushaf Rasm mode
  const rasmIdx = indexSurahForWordBreakdown(syntheticAyahs, {
    searchMode: 'mushaf_rasm',
  });
  const rasmRes = evaluateWordBreakdownQuery(rasmIdx, 'ٱلله', 'affixes');
  assert.equal(rasmRes.totalCount, 8);
});

test('3. Multi-word merge queries with "/" union occurrences without double-counting', () => {
  const fatihahAyahs = getSurahAyahs(1);
  const idx = indexSurahForWordBreakdown(fatihahAyahs, {
    searchMode: 'orthographic',
  });

  const merged = evaluateWordBreakdownQuery(idx, 'الرحمن / الرحيم', 'exact');
  assert.equal(merged.isValid, true);
  assert.equal(merged.totalCount, 4); // 2 in ayah 1 + 2 in ayah 3
  assert.equal(merged.activeCount, 4);
  assert.equal(merged.totalFormsCount, 2);

  // Overlapping term union ("الله / الله") must not double-count
  const dupMerged = evaluateWordBreakdownQuery(idx, 'الله / الله', 'exact');
  assert.equal(dupMerged.totalCount, 1);

  assert.equal(
    buildBreakdownGroupId('exact', 'الرحيم/الرحمن'),
    buildBreakdownGroupId('exact', 'الرحمن/الرحيم')
  );
  assert.notEqual(
    buildBreakdownGroupId('exact', 'الرحيم / الرحمن'),
    buildBreakdownGroupId('exact', 'الرحمن / الرحيم')
  );
});

test('4. Excluding forms, raw Quranic spellings, and single occurrences updates activeCount accurately', () => {
  const baqarahAyahs = getSurahAyahs(2);
  const idx = indexSurahForWordBreakdown(baqarahAyahs, {
    searchMode: 'orthographic',
  });

  const full = evaluateWordBreakdownQuery(idx, 'الله', 'affixes');
  const wallahForm = full.forms.find(f => f.key === 'والله');
  assert.ok(wallahForm && wallahForm.totalCount > 0);

  // Exclude a single form ('والله')
  const withoutWallah = evaluateWordBreakdownQuery(idx, 'الله', 'affixes', {
    excludedFormKeys: new Set(['والله']),
    excludedOccurrenceIds: new Set(),
  });
  assert.equal(withoutWallah.activeCount, full.totalCount - wallahForm.totalCount);
  assert.equal(withoutWallah.activeFormsCount, full.totalFormsCount - 1);

  // Exclude a single occurrence by id
  const firstOccId = full.allMatchedOccurrences[0].id;
  const withoutSingleOcc = evaluateWordBreakdownQuery(idx, 'الله', 'affixes', {
    excludedFormKeys: new Set(),
    excludedOccurrenceIds: new Set([firstOccId]),
  });
  assert.equal(withoutSingleOcc.activeCount, full.totalCount - 1);

  // Exclude a single raw Quranic spelling
  const targetRaw = full.activeRawForms[0];
  const withoutRaw = evaluateWordBreakdownQuery(idx, 'الله', 'affixes', {
    excludedFormKeys: new Set(),
    excludedOccurrenceIds: new Set(),
    excludedRawForms: new Set([targetRaw.rawText]),
  });
  assert.equal(withoutRaw.activeCount, full.totalCount - targetRaw.totalCount);
});

test('5. Normalization overrides (Taa Marbuta / Alef) and clitics tokenization work cleanly', () => {
  const ayahs: QuranAyah[] = [
    {
      number: 1,
      numberInSurah: 1,
      surahNumber: 2,
      text: 'رَحۡمَةً وَبِرَحۡمَتِهِ وَعَلَىٰ عَبْدِهِ',
      textUthmani: 'رَحۡمَةً وَبِرَحۡمَتِهِ وَعَلَىٰ عَبْدِهِ',
      textSimple: 'رحمة وبرحمته وعلى عبده',
      juz: 1,
      page: 1,
    },
  ];

  // Affixes mode joins رحمة with وبرحمته (ة <-> ت transition)
  const idxDefault = indexSurahForWordBreakdown(ayahs, {
    searchMode: 'orthographic',
  });
  const rahmahAffix = evaluateWordBreakdownQuery(idxDefault, 'رحمة', 'affixes');
  assert.equal(rahmahAffix.totalCount, 2);

  // Clitics strategy excludes detached prefixes from lexical occurrences
  const idxClitics = indexSurahForWordBreakdown(ayahs, {
    searchMode: 'orthographic',
    profile: CLITIC_PROFILE,
  });
  assert.ok(idxClitics.occurrences.length >= 3);
  assert.ok(idxClitics.occurrences.every(o => o.rawText !== 'وَ'));
});

test('6. UI integration source contract verifies interactive Word Breakdown & modal wiring', () => {
  const heatmapSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/VerseHeatmap.tsx'),
    'utf8'
  );
  const modalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/VerseWordBreakdownModal.tsx'),
    'utf8'
  );

  assert.ok(heatmapSrc.includes('VerseWordBreakdownModal'));
  assert.ok(heatmapSrc.includes('SearchModeControl'));
  assert.ok(heatmapSrc.includes('دمج عدة كلمات'));
  assert.ok(heatmapSrc.includes('بلواصقها وضمائرها'));
  assert.ok(modalSrc.includes('الصيغ المطابقة'));
  assert.ok(modalSrc.includes('الصيغ القرآنية الأصلية'));
  assert.ok(modalSrc.includes('تحديد الكل'));
  assert.ok(modalSrc.includes('إلغاء الكل'));
});
