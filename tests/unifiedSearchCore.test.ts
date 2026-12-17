import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  computeUnifiedWordComparison,
  DEFAULT_ORTHOGRAPHIC_RULES,
  decomposeRasmClusters,
  deleteCustomOrthographicPreset,
  exportComparisonReportToCSV,
  getSharedSearchEngine,
  loadOrthographicPresets,
  mapWhitespaceTokens,
  matchRasmClusters,
  normalizeOrthographicText,
  OffsetProvenanceBuilder,
  parseSearchQuery,
  resolveOrthographicRules,
  saveCustomOrthographicPreset,
  serializeRulesSignature,
  tokenizeAyah,
} from '../src/search';
import { computeSurahFrequencyProfile } from '../src/utils/surahFrequencyCalculator';
import { computeHizbFrequencyProfile } from '../src/utils/hizbFrequencyCalculator';

const engine = getSharedSearchEngine();

test('Corpus integrity: Hafs (6236 ayahs) and Warsh (6214 ayahs) are independently loaded', () => {
  const hafs = engine.getCorpus('hafs');
  const warsh = engine.getCorpus('warsh');

  assert.equal(hafs.length, 114);
  assert.equal(warsh.length, 114);

  const hafsCount = hafs.reduce((sum, s) => sum + s.ayahs.length, 0);
  const warshCount = warsh.reduce((sum, s) => sum + s.ayahs.length, 0);

  assert.equal(hafsCount, 6236);
  assert.equal(warshCount, 6214);

  // Fatiha 1:1 differs between Hafs (Basmalah) and Warsh (الحمد)
  assert.match(hafs[0].ayahs[0].textUthmani, /بِسْمِ/);
  assert.match(warsh[0].ayahs[0].textUthmani, /ٱلْحَمْدُ|لْحَمْدُ/);
});

test('Tokenizer: isolates standalone waqf marks and control chars without corrupting wordIndex', () => {
  const raw = '\uFEFFبِسْمِ ٱللَّهِ ۚ ٱلرَّحْمَٰنِ';
  const tokens = tokenizeAyah(raw, 1, 1);

  assert.equal(tokens[0].type, 'control');
  assert.equal(tokens[0].wordIndex, null);

  const words = tokens.filter(t => t.type === 'word');
  assert.equal(words.length, 3);
  assert.deepEqual(
    words.map(w => w.wordIndex),
    [1, 2, 3]
  );

  const marks = tokens.filter(t => t.type === 'standalone_mark');
  assert.equal(marks.length, 1);
  assert.equal(marks[0].rawText, 'ۚ');
  assert.equal(marks[0].wordIndex, null);
});

test('Orthographic mode fixes all historical normalization bugs', () => {
  // 1. Standalone Uthmani words with Waw + Dagger Alif
  const zakah = engine.search('الزكاة', { mode: 'orthographic', reading: 'hafs' });
  const zakahUthmani = engine.search('الزكوة', { mode: 'orthographic', reading: 'hafs' });
  assert.ok(zakah.totalMatches > 20, 'الزكاة should find all Quranic occurrences');
  assert.equal(zakah.totalMatches, zakahUthmani.totalMatches, 'الزكوة and الزكاة must match identically');

  const hayah = engine.search('الحياة', { mode: 'orthographic', reading: 'hafs' });
  const hayahUthmani = engine.search('الحيوة', { mode: 'orthographic', reading: 'hafs' });
  assert.ok(hayah.totalMatches > 50);
  assert.equal(hayah.totalMatches, hayahUthmani.totalMatches);

  // 2. Dawud double-waw vs Uthmani small-waw without offset corruption
  const dawudModern = engine.search('داوود', { mode: 'orthographic', reading: 'hafs' });
  const dawudUthmani = engine.search('داود', { mode: 'orthographic', reading: 'hafs' });
  assert.equal(dawudModern.totalMatches, 16);
  assert.equal(dawudModern.totalMatches, dawudUthmani.totalMatches);
  for (const m of dawudModern.matches) {
    assert.equal(m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
    assert.match(m.matchedSlice, /دَاوُۥد/);
  }

  // 3. Cross-word token isolation: "قال له" must NOT match "قال لا" or leak dagger alif across boundaries
  const qalaLahu = engine.search('قال له', { mode: 'orthographic', reading: 'hafs' });
  assert.ok(qalaLahu.totalMatches > 0);
  for (const m of qalaLahu.matches) {
    assert.equal(m.matchedSlice, m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd));
    assert.equal(m.matchedWordIndices.length, 2);
  }

  // 4. Mid-ayah طه in 20:1 must normalize properly (not stripped as defective)
  const taha = engine.search('طه', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [20],
  });
  assert.ok(taha.totalMatches >= 1);

  // 5. علم vs عالم/علام must NOT merge into the same normalized word
  const normAlim = normalizeOrthographicText('عَلِمَ', DEFAULT_ORTHOGRAPHIC_RULES).text;
  const normAalim = normalizeOrthographicText('عَٰلِمُ', DEFAULT_ORTHOGRAPHIC_RULES).text;
  const normAllam = normalizeOrthographicText('عَلَّٰمُ', DEFAULT_ORTHOGRAPHIC_RULES).text;
  assert.equal(normAlim, 'علم');
  assert.equal(normAalim, 'عالم');
  assert.equal(normAllam, 'علام');
  assert.notEqual(normAlim, normAalim);

  // 6. Uthmani single-lam ٱلَّيْلِ (Hafs) & اِ۬ليْلِ (Warsh) match orthographic "الليل"
  const laylHafs = engine.search('الليل', { mode: 'orthographic', reading: 'hafs' });
  const laylWarsh = engine.search('الليل', { mode: 'orthographic', reading: 'warsh' });
  assert.equal(laylHafs.totalMatches, 73);
  assert.equal(laylWarsh.totalMatches, 73);
  assert.equal(
    laylHafs.matches[0].matchedSlice,
    laylHafs.matches[0].rawAyahText.slice(laylHafs.matches[0].rawMatchStart, laylHafs.matches[0].rawMatchEnd)
  );
});

test('Orthographic rules: every rule toggle operates independently', () => {
  // 1. unifyAlef: true vs false
  const withAlefUnified = engine.search('احمد', {
    mode: 'orthographic',
    orthographicRules: { unifyAlef: true },
  });
  const withoutAlefUnified = engine.search('احمد', {
    mode: 'orthographic',
    orthographicRules: { unifyAlef: false },
  });
  // 61:6 has أَحْمَدُ (Hamza above Alef)
  assert.ok(withAlefUnified.matches.some(m => m.surahNumber === 61 && m.ayahNumber === 6));
  assert.ok(!withoutAlefUnified.matches.some(m => m.surahNumber === 61 && m.ayahNumber === 6));

  // 2. unifyHamzaSeats: true bridges Hafs المؤمنون & Warsh المومنون, and يستهزئ & يستهزےـٔ
  const warshMuminStrict = engine.search('المؤمنون', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: { unifyHamzaSeats: false },
  });
  const warshMuminUnified = engine.search('المؤمنون', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: { unifyHamzaSeats: true },
  });
  assert.equal(warshMuminStrict.totalMatches, 0, 'Warsh writes المومنون without ؤ seat');
  assert.ok(warshMuminUnified.totalMatches >= 29, 'Unifying hamza seats bridges المؤمنون to Warsh المومنون');

  // Ribaa bare-letter vs Uthmani Ribaa must match identically without touching verbs like فشربوا
  const ribaModernWhole = engine.search('الربا', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { matchScope: 'whole_word' },
  });
  const ribaUthmaniWhole = engine.search('الربوا', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { matchScope: 'whole_word' },
  });
  assert.equal(ribaModernWhole.totalMatches, 7);
  assert.equal(ribaUthmaniWhole.totalMatches, 7);
  assert.equal(
    engine.search('الربا', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
    9,
    'Partial mode also finds الربا inside الربانيون'
  );
  assert.equal(normalizeOrthographicText('فَشَرِبُوا۟', DEFAULT_ORTHOGRAPHIC_RULES).text, 'فشربوا');

  const anbiuni = engine.search('أنبئوني', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: { unifyHamzaSeats: true, unifyAlifMaqsuraAndYaa: true },
  });
  assert.ok(anbiuni.matches.some(m => m.surahNumber === 2 && m.ayahNumber === 31));

  const anbihim = engine.search('أنبئهم', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: { unifyHamzaSeats: true },
  });
  assert.ok(anbihim.matches.some(m => m.surahNumber === 2 && m.ayahNumber === 33));

  // 3. unifyTaaMarbutaAndHaa: true vs false
  const taaStrict = engine.search('رحمه', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { unifyTaaMarbutaAndHaa: false },
  });
  const taaUnified = engine.search('رحمه', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { unifyTaaMarbutaAndHaa: true },
  });
  assert.ok(taaUnified.totalMatches > taaStrict.totalMatches);
  assert.ok(taaUnified.matches.some(m => m.surahNumber === 2 && m.ayahNumber === 218));

  // 4. unifyAlifMaqsuraAndYaa: true vs false
  const yaaStrict = engine.search('علي', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { unifyAlifMaqsuraAndYaa: false, matchScope: 'whole_word' },
  });
  const yaaUnified = engine.search('علي', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: { unifyAlifMaqsuraAndYaa: true, matchScope: 'whole_word' },
  });
  assert.equal(yaaStrict.totalMatches, 0);
  assert.equal(yaaUnified.totalMatches, 686);

  // 5. matchScope: 'partial' vs 'whole_word'
  const partialHamdu = engine.search('حمد', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { matchScope: 'partial' },
  });
  const wholeHamdu = engine.search('حمد', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [1],
    orthographicRules: { matchScope: 'whole_word' },
  });
  assert.ok(partialHamdu.totalMatches >= 1, 'الحمد contains partial substring حمد');
  assert.equal(wholeHamdu.totalMatches, 0, 'Fatiha has الحمد, not standalone حمد');

  // 6. ignoreDiacriticsAndMarks: false requires diacritics if present in target
  const bareWithStrictMarks = engine.search('قُلْ', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [112],
    orthographicRules: { ignoreDiacriticsAndMarks: false },
  });
  assert.equal(bareWithStrictMarks.totalMatches, 1);
  const wrongHarakahStrict = engine.search('قَلْ', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [112],
    orthographicRules: { ignoreDiacriticsAndMarks: false },
  });
  assert.equal(wrongHarakahStrict.totalMatches, 0);
});

test('Orthographic presets storage: built-in presets, signatures, and safe custom save/delete', () => {
  assert.ok(BUILTIN_ORTHOGRAPHIC_PRESETS.length >= 3);
  const sig1 = serializeRulesSignature(DEFAULT_ORTHOGRAPHIC_RULES);
  const sig2 = serializeRulesSignature(resolveOrthographicRules({ unifyHamzaSeats: true }));
  assert.notEqual(sig1, sig2);

  // Mock window.localStorage in Node environment to test round-trip
  const store = new Map<string, string>();
  const prevWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };

  try {
    const initial = loadOrthographicPresets();
    assert.equal(initial.length, BUILTIN_ORTHOGRAPHIC_PRESETS.length);

    const customRules = resolveOrthographicRules({
      unifyHamzaSeats: true,
      unifyTaaMarbutaAndHaa: true,
      matchScope: 'whole_word',
    });
    const afterSave = saveCustomOrthographicPreset('قاعدة بحث اختبارية', customRules);
    assert.equal(afterSave.length, BUILTIN_ORTHOGRAPHIC_PRESETS.length + 1);

    const saved = afterSave.find(p => p.name === 'قاعدة بحث اختبارية');
    assert.ok(saved);
    assert.equal(saved.rules.matchScope, 'whole_word');
    assert.equal(saved.rules.unifyHamzaSeats, true);

    const afterDelete = deleteCustomOrthographicPreset(saved.id);
    assert.equal(afterDelete.length, BUILTIN_ORTHOGRAPHIC_PRESETS.length);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
});

test('True Mushaf Rasm mode: strict Rasm distinction + permanent harakat insensitivity + partial word search', () => {
  // 1. ٱ (Alif Wasla) vs ا (Plain Alif): strictly preserved
  const waslaHamd = engine.search('ٱلْحَمْدُ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] });
  const plainHamd = engine.search('الْحَمْدُ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] });
  assert.equal(waslaHamd.totalMatches, 1);
  assert.equal(plainHamd.totalMatches, 0, 'Plain Alef must NOT match Alif Wasla in Mushaf Rasm mode');

  // 2. Permanent harakat insensitivity: vocalized, differently vocalized, and unvocalized queries give identical results
  const qulSukun = engine.search('قُلْ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [112] });
  const qulKasrah = engine.search('قُلِ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [112] });
  const qulUnvocalized = engine.search('قل', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [112] });
  assert.equal(qulSukun.totalMatches, 1);
  assert.equal(qulKasrah.totalMatches, 1, 'Harakat difference alone must never prevent a match in mushaf_rasm');
  assert.equal(qulUnvocalized.totalMatches, 1);

  const qulCorpusSukun = engine.search('قُلْ', { mode: 'mushaf_rasm', reading: 'hafs' });
  const qulCorpusKasrah = engine.search('قُلِ', { mode: 'mushaf_rasm', reading: 'hafs' });
  const qulCorpusBare = engine.search('قل', { mode: 'mushaf_rasm', reading: 'hafs' });
  assert.equal(qulCorpusSukun.totalMatches, qulCorpusBare.totalMatches, 'Vocalized and unvocalized query counts must match identically');
  assert.equal(qulCorpusKasrah.totalMatches, qulCorpusBare.totalMatches);
  assert.equal(qulCorpusSukun.uniqueAyahsCount, qulCorpusBare.uniqueAyahsCount);
  assert.deepEqual(
    qulCorpusSukun.matches.map(m => `${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}`),
    qulCorpusBare.matches.map(m => `${m.surahNumber}:${m.ayahNumber}:${m.rawMatchStart}`)
  );

  // 3. Dagger Alif distinction between Hafs مَٰلِكِ (1:4) and Warsh مَلِكِ (1:3)
  const hafsMalik = engine.search('مَٰلِكِ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] });
  const hafsMalikDiffHarakat = engine.search('مُٰلُكُ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] });
  const warshMalikDagger = engine.search('مَٰلِكِ', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [1] });
  const warshMalikNoDagger = engine.search('مَلِكِ', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [1] });
  assert.equal(hafsMalik.totalMatches, 1);
  assert.equal(hafsMalikDiffHarakat.totalMatches, 1);
  assert.equal(warshMalikDagger.totalMatches, 0, 'Warsh Fatiha uses مَلِكِ without dagger alif');
  assert.equal(warshMalikNoDagger.totalMatches, 1);

  // 4. Uthmani Rasm spelling preserved: رحمت != رحمة, الصلوة != الصلاة
  const rahmatOpen = engine.search('رَحْمَتَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] });
  const rahmatClosed = engine.search('رَحْمَةَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] });
  assert.ok(rahmatOpen.matches.some(m => m.ayahNumber === 218));
  assert.ok(!rahmatClosed.matches.some(m => m.ayahNumber === 218));

  // 5. Partial substring inside word in Mushaf Rasm mode
  const partialRasm = engine.search('مٰلك', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] });
  assert.equal(partialRasm.totalMatches, 1);
  assert.match(partialRasm.matches[0].matchedSlice, /مَٰلِك/);

  // 6. Multi-word phrase across standalone waqf mark (Baqarah 2:44: ٱلْكِتَٰبَ ۚ أَفَلَا)
  const acrossWaqf = engine.search('ٱلْكِتَٰبَ أَفَلَا', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [2],
  });
  assert.equal(acrossWaqf.totalMatches, 1);
  assert.equal(acrossWaqf.matches[0].ayahNumber, 44);
  assert.equal(
    acrossWaqf.matches[0].matchedSlice,
    acrossWaqf.matches[0].rawAyahText.slice(
      acrossWaqf.matches[0].rawMatchStart,
      acrossWaqf.matches[0].rawMatchEnd
    )
  );

  // 7. Warsh Yeh Barree (\u06D2) strictly distinct from ي / ى in Mushaf Rasm mode
  const warshYehBarree = engine.search('يَسْتَهْزِےـُٔ', {
    mode: 'mushaf_rasm',
    reading: 'warsh',
    surahFilter: [2],
  });
  assert.ok(warshYehBarree.totalMatches >= 1);

  // Reject pure-diacritic query safely
  const pureHarakah = engine.search('\u064E', { mode: 'mushaf_rasm', reading: 'hafs' });
  assert.equal(pureHarakah.totalMatches, 0);

  // Verify Rasm cluster matching skips standalone waqf marks cleanly
  const sampleClusters = decomposeRasmClusters('ٱلْكِتَٰبَ ۚ أَفَلَا');
  assert.equal(
    matchRasmClusters(sampleClusters, decomposeRasmClusters('ٱلْكِتَٰبَ أَفَلَا')).length,
    1
  );

  // 8. Dagger Alif (\u0670) is optional when omitted in query (Rasm letters only, e.g. سليمن -> سُلَيْمَٰنَ)
  const sulaymanRasmLettersOnly = engine.search('سليمن', { mode: 'mushaf_rasm', reading: 'hafs' });
  const sulaymanWithDagger = engine.search('سليمٰن', { mode: 'mushaf_rasm', reading: 'hafs' });
  assert.equal(sulaymanRasmLettersOnly.totalMatches, 17, 'سليمن without dagger alif must match all 17 سُلَيْمَٰنَ tokens');
  assert.equal(sulaymanWithDagger.totalMatches, 17, 'سليمٰن with explicit dagger alif must still match all 17');

  // 9. Comprehensive Rasm letter & script differences preserved while harakat remain permanently ignored
  // Alef forms: أ vs إ vs آ vs ا vs ٱ
  assert.ok(engine.search('إِنَّا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [97] }).totalMatches >= 1);
  assert.equal(engine.search('انّا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [97] }).totalMatches, 0);
  assert.equal(engine.search('أَنَّا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [97] }).totalMatches, 0);
  assert.equal(engine.search('أَنزَلْنَا', { mode: 'mushaf_rasm', reading: 'hafs' }).totalMatches, 40);
  assert.equal(engine.search('انزلنا', { mode: 'mushaf_rasm', reading: 'hafs' }).totalMatches, 0);
  // Hamza seats: ؤ vs و (Hafs ٱلْمُؤْمِنُونَ vs Warsh ٱلْمُومِنُونَ / اَ۬لْمُومِنُونَ)
  assert.ok(engine.search('ٱلْمُؤْمِنُونَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [23] }).totalMatches >= 1);
  assert.equal(engine.search('ٱلْمُومِنُونَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [23] }).totalMatches, 0);
  // Yeh forms: ي vs ى vs ے (Warsh فِے vs Hafs فِى)
  assert.ok(engine.search('فِى', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] }).totalMatches > 10);
  assert.equal(engine.search('فِے', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] }).totalMatches, 0);
  assert.ok(engine.search('فِے', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [2] }).totalMatches > 10);
  // Vocalized vs unvocalized equivalence in Warsh (including Warsh tanween diacritics U+0656/U+0657/U+065E & reading dot U+06EC)
  const warshVocalized = engine.search('اِ۬لْحَمْدُ', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [1] });
  const warshUnvocalized = engine.search('الحمد', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [1] });
  assert.equal(warshVocalized.totalMatches, warshUnvocalized.totalMatches);
  assert.ok(warshVocalized.totalMatches >= 1);
  assert.equal(
    engine.search('غِشَٰوَةٌ', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [2] }).totalMatches,
    engine.search('غشٰوة', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [2] }).totalMatches
  );
});

test('Zero silent 10,000 truncation & exact pagination counts', () => {
  const full = engine.search('ا', {
    mode: 'orthographic',
    reading: 'hafs',
  });
  assert.ok(full.totalMatches > 40000, `Expected > 40000 matches for 'ا', got ${full.totalMatches}`);
  assert.equal(full.matches.length, full.totalMatches);
  assert.equal(full.termResults.length, 1);
  assert.equal(full.termResults[0].matches.length, full.termResults[0].totalMatches);

  const paged = engine.search('ا', {
    mode: 'orthographic',
    reading: 'hafs',
    maxReturnedMatches: 50,
  });
  assert.equal(paged.totalMatches, full.totalMatches, 'totalMatches must remain exact even when matches array is capped');
  assert.equal(paged.uniqueAyahsCount, full.uniqueAyahsCount);
  assert.equal(paged.matches.length, 50);
  assert.equal(paged.termResults.length, 1);
  assert.equal(paged.termResults[0].matches.length, 50);
  assert.deepEqual(paged.termResults[0].matches, paged.matches);
  assert.equal(paged.termResults[0].totalMatches, full.termResults[0].totalMatches);
  assert.equal(paged.termResults[0].uniqueAyahsCount, full.termResults[0].uniqueAyahsCount);

  for (const nonFinite of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const uncapped = engine.search('محمد', {
      mode: 'orthographic',
      reading: 'hafs',
      maxReturnedMatches: nonFinite,
    });
    assert.equal(uncapped.matches.length, uncapped.totalMatches);
    assert.equal(uncapped.termResults[0].matches.length, uncapped.termResults[0].totalMatches);
  }
});

test('Multi-term pagination contract (maxReturnedMatches): termResults[].matches subset invariant, 0/negative, and uncapped parity', () => {
  const full = engine.search('محمد / عيسى', {
    mode: 'orthographic',
    reading: 'hafs',
  });
  assert.equal(full.termResults.length, 2);
  assert.ok(full.totalMatches > 10);
  assert.equal(full.matches.length, full.totalMatches);
  assert.equal(
    full.termResults.reduce((sum, tr) => sum + tr.matches.length, 0),
    full.matches.length
  );

  // Capped multi-term query: maxReturnedMatches: 5
  const capped = engine.search('محمد / عيسى', {
    mode: 'orthographic',
    reading: 'hafs',
    maxReturnedMatches: 5,
  });
  assert.equal(capped.matches.length, 5);
  assert.equal(capped.totalMatches, full.totalMatches);
  assert.equal(capped.uniqueAyahsCount, full.uniqueAyahsCount);
  assert.equal(capped.termResults.length, 2);
  assert.equal(
    capped.termResults.reduce((sum, tr) => sum + tr.matches.length, 0),
    capped.matches.length
  );

  // Every returned match must appear once in its corresponding termResults[termIndex].matches
  for (const m of capped.matches) {
    const tr = capped.termResults[m.termIndex!];
    assert.ok(tr, `Missing termResult for termIndex=${m.termIndex}`);
    const hits = tr.matches.filter(
      tm =>
        tm.surahNumber === m.surahNumber &&
        tm.ayahNumber === m.ayahNumber &&
        tm.rawMatchStart === m.rawMatchStart &&
        tm.rawMatchEnd === m.rawMatchEnd &&
        tm.termIndex === m.termIndex
    );
    assert.equal(hits.length, 1);
  }

  for (let i = 0; i < capped.termResults.length; i++) {
    assert.equal(capped.termResults[i].totalMatches, full.termResults[i].totalMatches);
    assert.equal(capped.termResults[i].uniqueAyahsCount, full.termResults[i].uniqueAyahsCount);
    assert.deepEqual(capped.termResults[i].variants, full.termResults[i].variants);
  }

  // Edge caps: 0 and negative (-3) -> empty matches arrays with exact statistics preserved
  for (const zeroOrNeg of [0, -3]) {
    const zeroRes = engine.search('محمد / عيسى', {
      mode: 'orthographic',
      reading: 'hafs',
      maxReturnedMatches: zeroOrNeg,
    });
    assert.deepEqual(zeroRes.matches, []);
    assert.equal(zeroRes.totalMatches, full.totalMatches);
    assert.equal(zeroRes.uniqueAyahsCount, full.uniqueAyahsCount);
    assert.equal(zeroRes.termResults.length, 2);
    for (let i = 0; i < zeroRes.termResults.length; i++) {
      assert.deepEqual(zeroRes.termResults[i].matches, []);
      assert.equal(zeroRes.termResults[i].totalMatches, full.termResults[i].totalMatches);
      assert.equal(zeroRes.termResults[i].uniqueAyahsCount, full.termResults[i].uniqueAyahsCount);
      assert.deepEqual(zeroRes.termResults[i].variants, full.termResults[i].variants);
    }
  }
});

test('Full-corpus UTF-16 offset invariant across ALL 6236 Hafs & 6214 Warsh ayahs', () => {
  for (const reading of ['hafs', 'warsh'] as const) {
    const corpus = engine.getCorpus(reading);
    for (const surah of corpus) {
      for (const ayah of surah.ayahs) {
        const raw = ayah.textUthmani;
        const norm = normalizeOrthographicText(raw, DEFAULT_ORTHOGRAPHIC_RULES);

        assert.equal(norm.text.length, norm.offsetMap.length, `${reading} ${surah.number}:${ayah.numberInSurah} offsetMap mismatch`);
        assert.equal(norm.text.length, norm.rawSpanEnds.length, `${reading} ${surah.number}:${ayah.numberInSurah} rawSpanEnds mismatch`);

        for (let i = 0; i < norm.text.length; i++) {
          const start = norm.offsetMap[i];
          const end = norm.rawSpanEnds[i];
          assert.ok(start >= 0 && start <= raw.length, `Invalid rawStart at ${reading} ${surah.number}:${ayah.numberInSurah}`);
          assert.ok(end >= start && end <= raw.length, `Invalid rawEnd at ${reading} ${surah.number}:${ayah.numberInSurah}`);
        }

        if (norm.text.length > 0) {
          const wholeSpan = OffsetProvenanceBuilder.mapRangeToRaw(0, norm.text.length, norm, raw);
          assert.ok(wholeSpan.rawStart <= wholeSpan.rawEnd);
          assert.equal(
            raw.slice(wholeSpan.rawStart, wholeSpan.rawEnd).length > 0,
            true
          );
        }
      }
    }
  }

  // Verify every returned MatchProvenance slice equals rawAyahText.slice(rawMatchStart, rawMatchEnd)
  const queries = ['الرحمن', 'الصلاة', 'داوود', 'بآياتنا', 'أنبئوني'];
  for (const q of queries) {
    for (const reading of ['hafs', 'warsh'] as const) {
      const res = engine.search(q, {
        mode: 'orthographic',
        reading,
        orthographicRules: { unifyHamzaSeats: true },
      });
      for (const m of res.matches) {
        assert.equal(
          m.matchedSlice,
          m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd),
          `Offset mismatch for ${q} in ${reading} ${m.surahNumber}:${m.ayahNumber}`
        );
      }
    }
  }
});

test('Performance check: Mushaf Rasm and cached Orthographic queries execute fast', () => {
  // Warm caches first
  engine.search('الله', { mode: 'orthographic', reading: 'hafs' });
  engine.search('ٱللَّهِ', { mode: 'mushaf_rasm', reading: 'hafs' });

  const tOrtho = engine.search('الرحمن', { mode: 'orthographic', reading: 'hafs' });
  const tRasm = engine.search('ٱلرَّحْمَٰنِ', { mode: 'mushaf_rasm', reading: 'hafs' });

  assert.ok(tOrtho.executionTimeMs < 200, `Expected orthographic search < 200ms, took ${tOrtho.executionTimeMs}ms`);
  assert.ok(tRasm.executionTimeMs < 200, `Expected mushaf_rasm search < 200ms, took ${tRasm.executionTimeMs}ms`);
});

test('Phase 2 helpers: mapWhitespaceTokens skips \\uFEFF with exact UTF-16 offsets and findMatchesInText supports custom ayah slices', () => {
  const fatihaBasmalah = '\uFEFFبِسْمِ ٱللَّهِ ۚ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
  const splitTokens = fatihaBasmalah.trim().split(/\s+/).filter(Boolean);
  const mapped = mapWhitespaceTokens(fatihaBasmalah);

  assert.equal(mapped.length, splitTokens.length);
  for (let i = 0; i < mapped.length; i++) {
    assert.equal(mapped[i].index, i);
    assert.equal(mapped[i].text, splitTokens[i]);
    assert.equal(
      fatihaBasmalah.slice(mapped[i].startOffset, mapped[i].endOffset),
      mapped[i].text
    );
  }

  // Test findMatchesInText on a custom combined Fatiha ayah 7 slice (6 + 7 without Basmalah)
  const customSlice = 'ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ';
  const orthoMatches = engine.findMatchesInText(customSlice, 'الصراط', {
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(orthoMatches.length, 1);
  assert.equal(
    customSlice.slice(orthoMatches[0].rawStart, orthoMatches[0].rawEnd),
    orthoMatches[0].matchedSlice
  );

  const rasmMatchesVocalized = engine.findMatchesInText(customSlice, 'صِرَٰطَ', {
    mode: 'mushaf_rasm',
  });
  const rasmMatchesUnvocalized = engine.findMatchesInText(customSlice, 'صرٰط', {
    mode: 'mushaf_rasm',
  });
  assert.equal(rasmMatchesVocalized.length, 2, 'Vocalized صِرَٰطَ ignores harakat and matches both ٱلصِّرَٰطَ and صِرَٰطَ');
  assert.equal(rasmMatchesUnvocalized.length, 2, 'Unvocalized صرٰط matches identically to vocalized صِرَٰطَ');
  assert.deepEqual(
    rasmMatchesVocalized.map(m => [m.rawStart, m.rawEnd, m.matchedSlice]),
    rasmMatchesUnvocalized.map(m => [m.rawStart, m.rawEnd, m.matchedSlice])
  );
  for (const m of rasmMatchesUnvocalized) {
    assert.equal(customSlice.slice(m.rawStart, m.rawEnd), m.matchedSlice);
  }
});

test('Phase 2 Word Comparison: computeUnifiedWordComparison produces consistent stats, co-occurrences, and exclusions', () => {
  const hafsCorpus = engine.getCorpus('hafs');
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['الدنيا', 'الآخرة'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all'
  );

  assert.equal(report.matchMode, 'orthographic');
  assert.equal(report.singleStats.length, 2);
  assert.equal(report.singleStats[0].totalOccurrences, 115);
  assert.ok(report.singleStats[1].totalOccurrences >= 60);
  assert.equal(report.cooccurrences.length, 1);
  assert.ok(report.cooccurrences[0].sharedAyahCount > 10);

  // Exclude a surface variant and verify totalOccurrences decreases and variant is flagged excluded
  const reportExVariant = computeUnifiedWordComparison(
    hafsCorpus,
    ['الدنيا', 'الآخرة'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all',
    ['الدنيا']
  );
  assert.equal(reportExVariant.singleStats[0].totalOccurrences, 0);
  assert.ok(reportExVariant.singleStats[0].variants?.some(v => v.surfaceClean === 'الدنيا' && v.isExcluded));

  // Exclude a single instance (Baqarah 2:85 first match)
  const firstAyah = report.matchingAyahs.find(a => a.matchedWords['الدنيا']?.length);
  assert.ok(firstAyah);
  const firstOcc = firstAyah.matchedWords['الدنيا'][0];
  const instanceKey = `${firstAyah.surahNumber}:${firstAyah.verseNumber}:${firstOcc.wordIndex}`;
  const reportExInstance = computeUnifiedWordComparison(
    hafsCorpus,
    ['الدنيا'],
    'orthographic',
    { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    'hafs',
    'all',
    [],
    [instanceKey]
  );
  assert.equal(reportExInstance.singleStats[0].totalOccurrences, 114);

  // CSV export renders Arabic label for unified modes
  const csv = exportComparisonReportToCSV(report);
  assert.match(csv, /البحث الإملائي/);

  // Mushaf Rasm mode runs cleanly in Word Comparison
  const rasmReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['ٱلدُّنْيَا'],
    'mushaf_rasm',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all'
  );
  assert.equal(rasmReport.matchMode, 'mushaf_rasm');
  assert.ok(rasmReport.singleStats[0].totalOccurrences > 50);
});

test('Phase 4 Architecture Guardrail: legacy search files removed and zero legacy search symbols in src/', () => {
  const rootDir = process.cwd();
  const forbiddenPaths = [
    'src/experimental',
    'src/components/CandidateReviewModal.tsx',
    'src/utils/arabicRoots.ts',
    'src/utils/arabicSearch.ts',
    'src/utils/wordComparisonMetrics.ts',
  ];
  for (const rel of forbiddenPaths) {
    assert.equal(
      fs.existsSync(path.join(rootDir, rel)),
      false,
      `Forbidden legacy path still exists: ${rel}`
    );
  }

  const forbiddenTokens = [
    'experimental/search-core',
    'arabicRoots',
    'arabicSearch',
    'wordComparisonMetrics',
    'CandidateReviewModal',
    'useCentralSearch',
    'ShadowModeEngine',
    'SearchFeatureFlags',
    'WordMatchMode',
    'lemma_affixes',
    'root_derivatives',
    'exact_vocalized',
    'extended_exploratory',
    'normalizeArabicText',
    'matchAyahTokens',
    'isArabicSubstringMatch',
    'textNormalized',
  ];

  const srcFiles: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
        srcFiles.push(full);
      }
    }
  };
  walk(path.join(rootDir, 'src'));

  const violations: string[] = [];
  for (const filePath of srcFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const token of forbiddenTokens) {
      if (content.includes(token)) {
        violations.push(`${path.relative(rootDir, filePath)} contains "${token}"`);
      }
    }
  }

  assert.deepEqual(violations, [], `Architecture guardrail violations:\n${violations.join('\n')}`);
});

test('Query Parser & Case 1-4: single word, multi-word with /, without spaces, empty segments, and invalid slash-only rejection', () => {
  // 1. Single word
  const singleParsed = parseSearchQuery('محمد');
  assert.equal(singleParsed.kind, 'single_word');
  assert.deepEqual(singleParsed.terms, ['محمد']);

  // Single word search
  const singleRes = engine.search('محمد', { reading: 'hafs', mode: 'orthographic' });
  assert.equal(singleRes.parsedQuery.kind, 'single_word');
  assert.equal(singleRes.termResults.length, 1);
  assert.equal(singleRes.termResults[0].term, 'محمد');
  assert.equal(singleRes.totalMatches, 4);
  assert.equal(singleRes.termResults[0].totalMatches, 4);

  // 2. Two independent words via /
  const twoSlashRes = engine.search('محمد / عيسى', { reading: 'hafs', mode: 'orthographic' });
  assert.equal(twoSlashRes.parsedQuery.kind, 'multi_word');
  assert.deepEqual(twoSlashRes.parsedQuery.terms, ['محمد', 'عيسى']);
  assert.equal(twoSlashRes.termResults.length, 2);
  assert.equal(twoSlashRes.termResults[0].totalMatches, 4);
  assert.ok(twoSlashRes.termResults[1].totalMatches >= 25);
  assert.equal(
    twoSlashRes.totalMatches,
    twoSlashRes.termResults[0].totalMatches + twoSlashRes.termResults[1].totalMatches
  );

  // 3. Three independent words via /
  const threeSlashRes = engine.search('محمد / عيسى / موسى', { reading: 'hafs', mode: 'orthographic' });
  assert.equal(threeSlashRes.parsedQuery.kind, 'multi_word');
  assert.equal(threeSlashRes.termResults.length, 3);
  assert.equal(
    threeSlashRes.totalMatches,
    threeSlashRes.termResults.reduce((acc, t) => acc + t.totalMatches, 0)
  );
  // None of these verses require all 3 words in the same verse
  assert.ok(threeSlashRes.uniqueAyahsCount > 100);

  // 4. Without spaces, extra spaces, strict rejection of empty segments (/ at start/end or //), and duplicate preservation
  const noSpaceRes = engine.search('محمد/عيسى/موسى', { reading: 'hafs', mode: 'orthographic' });
  assert.equal(noSpaceRes.parsedQuery.kind, 'multi_word');
  assert.deepEqual(noSpaceRes.parsedQuery.terms, ['محمد', 'عيسى', 'موسى']);
  assert.equal(noSpaceRes.totalMatches, threeSlashRes.totalMatches);

  const duplicateParsed = parseSearchQuery('محمد / عيسى / محمد');
  assert.equal(duplicateParsed.kind, 'multi_word');
  assert.deepEqual(duplicateParsed.terms, ['محمد', 'عيسى', 'محمد']);

  for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
    for (const bad of [
      '/',
      '/foo',
      'foo/',
      'foo // bar',
      'foo / ',
      '/محمد',
      'محمد/',
      'محمد//عيسى',
      'محمد///موسى',
      '/  محمد //  عيسى  /',
      '///',
      ' / / ',
    ]) {
      const invalidParsed = parseSearchQuery(bad, { mode });
      assert.equal(
        invalidParsed.kind,
        'invalid',
        `Query "${bad}" in mode "${mode}" MUST be strictly rejected as invalid`
      );
      assert.equal(invalidParsed.hasSlashSeparator, true);
      assert.equal(invalidParsed.hasEmptySegments, true);
      assert.equal(invalidParsed.isTrailingSpaceTerminated, false);
      assert.equal(invalidParsed.boundaryMode, 'none');
      assert.deepEqual(invalidParsed.terms, []);
      assert.equal(
        invalidParsed.error,
        'صيغة البحث غير صالحة: لا يُسمح بوجود أجزاء فارغة في بداية الاستعلام أو نهايته أو بين الفواصل ( / ).',
        `Query "${bad}" in mode "${mode}" must expose the unified Arabic error`
      );

      const badRes = engine.search(bad, { reading: 'hafs', mode });
      assert.equal(badRes.parsedQuery.kind, 'invalid');
      assert.equal(badRes.parsedQuery.hasEmptySegments, true);
      assert.equal(badRes.totalMatches, 0);
      assert.equal(badRes.uniqueAyahsCount, 0);
      assert.equal(badRes.matches.length, 0);
      assert.equal(badRes.termResults.length, 0);
      assert.equal(engine.isTextMatch('الحمد لله رب العالمين', bad, { mode }), false);
      assert.equal(engine.findMatchesInText('محمد وعيسى', bad, { mode }).length, 0);
    }

    // Valid slash queries in BOTH modes
    for (const validSlash of ['foo / bar', 'foo/bar']) {
      const parsedValid = parseSearchQuery(validSlash, { mode });
      assert.equal(parsedValid.kind, 'multi_word');
      assert.deepEqual(parsedValid.terms, ['foo', 'bar']);
      assert.equal(parsedValid.hasSlashSeparator, true);
      assert.equal(parsedValid.hasEmptySegments, false);
      assert.equal(parsedValid.boundaryMode, 'none');
      assert.equal(parsedValid.isTrailingSpaceTerminated, false);
    }

    // Single query with trailing space activates ends_at_word_boundary
    const singleTrailing = parseSearchQuery('foo ', { mode });
    assert.equal(singleTrailing.kind, 'single_word');
    assert.deepEqual(singleTrailing.terms, ['foo']);
    assert.equal(singleTrailing.hasSlashSeparator, false);
    assert.equal(singleTrailing.isTrailingSpaceTerminated, true);
    assert.equal(singleTrailing.boundaryMode, 'ends_at_word_boundary');

    // Multi-term slash query ending with space keeps top-level boundaryMode='none' & isTrailingSpaceTerminated=false
    const slashTrailing = parseSearchQuery('foo / bar ', { mode });
    assert.equal(slashTrailing.kind, 'multi_word');
    assert.deepEqual(slashTrailing.terms, ['foo', 'bar']);
    assert.equal(slashTrailing.hasSlashSeparator, true);
    assert.equal(slashTrailing.hasEmptySegments, false);
    assert.equal(slashTrailing.boundaryMode, 'none');
    assert.equal(slashTrailing.isTrailingSpaceTerminated, false);
  }
});

test('Case 5-8: 2-word, 3-word, long phrases (10+ words), waqf pause tolerance, and strict order/adjacency', () => {
  // 5. Two-word consecutive phrase
  const twoWordPhrase = engine.search('الحمد لله', { reading: 'hafs', mode: 'orthographic' });
  assert.equal(twoWordPhrase.parsedQuery.kind, 'phrase');
  assert.equal(twoWordPhrase.termResults.length, 1);
  assert.equal(twoWordPhrase.termResults[0].kind, 'phrase');
  assert.ok(twoWordPhrase.totalMatches >= 20);
  for (const m of twoWordPhrase.matches) {
    assert.equal(m.matchedWordIndices.length, 2);
    assert.equal(m.matchedWordIndices[1], m.matchedWordIndices[0] + 1);
  }

  // 6. Three-word consecutive phrase + waqf mark tolerance inside phrase (real 2:255 text with ۚ between القيوم and لا)
  const threeWordPhrase = engine.search('قل هو الله', { reading: 'hafs', mode: 'orthographic' });
  assert.equal(threeWordPhrase.parsedQuery.kind, 'phrase');
  assert.ok(threeWordPhrase.matches.some(m => m.surahNumber === 112 && m.ayahNumber === 1));

  const realWaqfPhrase = engine.search('القيوم لا تأخذه سنة ولا نوم', {
    reading: 'hafs',
    mode: 'orthographic',
  });
  assert.equal(realWaqfPhrase.totalMatches, 1);
  assert.equal(realWaqfPhrase.matches[0].surahNumber, 2);
  assert.equal(realWaqfPhrase.matches[0].ayahNumber, 255);
  assert.ok(realWaqfPhrase.matches[0].matchedSlice.includes('ۚ'));

  // 7. Long consecutive phrase (12 words from Ayat al-Kursi 2:255 with Alif Maqsura/Yaa rule)
  const longPhrase = 'الله لا إله إلا هو الحي القيوم لا تأخذه سنة ولا نوم';
  const longRes = engine.search(longPhrase, {
    reading: 'hafs',
    mode: 'orthographic',
    orthographicRules: { unifyAlifMaqsuraAndYaa: true },
  });
  assert.equal(longRes.parsedQuery.kind, 'phrase');
  assert.equal(longRes.totalMatches, 1);
  assert.equal(longRes.matches[0].surahNumber, 2);
  assert.equal(longRes.matches[0].ayahNumber, 255);
  assert.equal(longRes.matches[0].matchedWordIndices.length, 12);

  // 8. Non-consecutive or wrong-order words must NOT match a phrase
  assert.equal(engine.search('إله لا الله', { reading: 'hafs', mode: 'orthographic' }).totalMatches, 0);
  assert.equal(engine.search('الحمد العالمين', { reading: 'hafs', mode: 'orthographic' }).totalMatches, 0);
  assert.equal(engine.search('محمد عيسى موسى', { reading: 'hafs', mode: 'orthographic' }).totalMatches, 0);
});

test('Case 9: strict QueryGroup cohesion for / inputs and unified comparison phrase/multi-word handling', () => {
  const hafsCorpus = engine.getCorpus('hafs');

  // Compare phrase group + slash-separated multi-item group inside computeUnifiedWordComparison
  const report = computeUnifiedWordComparison(
    hafsCorpus,
    ['الحمد لله', 'محمد / عيسى'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all'
  );

  // Box 0 -> Group 'الحمد لله'; Box 1 -> ONE QueryGroup 'محمد / عيسى' with 2 QueryItems
  assert.deepEqual(report.words, ['الحمد لله', 'محمد / عيسى']);
  assert.equal(report.singleStats.length, 2);
  assert.ok(report.session);
  assert.equal(report.session.queryGroups.length, 2);
  assert.equal(report.session.queryGroups[0].items.length, 1);
  assert.equal(report.session.queryGroups[1].items.length, 2);

  const phraseStat = report.singleStats[0];
  const prophetsGroupStat = report.singleStats[1];
  const muhammadItem = prophetsGroupStat.items!.find(i => i.query === 'محمد')!;
  const isaItem = prophetsGroupStat.items!.find(i => i.query === 'عيسى')!;

  assert.equal(muhammadItem.totalMatches, 4);
  assert.ok(isaItem.totalMatches >= 25);
  assert.equal(prophetsGroupStat.totalOccurrences, prophetsGroupStat.uniquePositionsCount);
  assert.equal(prophetsGroupStat.totalMatches, muhammadItem.totalMatches + isaItem.totalMatches);

  // Phrase count equals number of phrase occurrences (NOT multiplied by 2 words)
  const fatihaTwo = report.matchingAyahs.find(a => a.surahNumber === 1 && a.verseNumber === 2)!;
  const occIds = new Set(fatihaTwo.matchedWords['الحمد لله'].map(it => it.occurrenceId));
  assert.equal(occIds.size, 1);
  assert.equal(fatihaTwo.matchedWords['الحمد لله'].length, 2);
  assert.equal(fatihaTwo.groupUniquePositionsCount?.[0], 1);
  assert.equal(
    phraseStat.totalOccurrences,
    report.matchingAyahs.reduce((sum, ay) => {
      const items = ay.matchedWords['الحمد لله'] || [];
      return sum + new Set(items.map(it => it.occurrenceId || String(it.wordIndex))).size;
    }, 0)
  );
});

test('Case 10 & 11: Hafs & Warsh support across orthographic and mushaf_rasm modes', () => {
  // Orthographic phrase in Hafs & Warsh
  const hafsPhrase = engine.search('الحمد لله رب العالمين', { reading: 'hafs', mode: 'orthographic' });
  const warshPhrase = engine.search('الحمد لله رب العالمين', { reading: 'warsh', mode: 'orthographic' });
  assert.ok(hafsPhrase.totalMatches >= 6);
  assert.ok(warshPhrase.totalMatches >= 6);
  // In Warsh Fatiha 1:1 is الحمد لله رب العالمين, whereas in Hafs it is 1:2
  assert.ok(warshPhrase.matches.some(m => m.surahNumber === 1 && m.ayahNumber === 1));
  assert.ok(hafsPhrase.matches.some(m => m.surahNumber === 1 && m.ayahNumber === 2));

  // Orthographic multi-word / in Hafs & Warsh
  const warshSlash = engine.search('محمد / موسى', { reading: 'warsh', mode: 'orthographic' });
  assert.equal(warshSlash.termResults[0].totalMatches, 4);
  assert.ok(warshSlash.termResults[1].totalMatches > 100);

  // Mushaf Rasm phrase & multi-word / (with optional dagger alif \u0670 and permanent harakat insensitivity)
  const rasmSlash = engine.search('سليمن / موسى', {
    reading: 'hafs',
    mode: 'mushaf_rasm',
  });
  assert.equal(rasmSlash.termResults.length, 2);
  assert.ok(rasmSlash.termResults[0].totalMatches >= 15);
  assert.ok(rasmSlash.termResults[1].totalMatches > 100);

  // Fatiha 1:4 uses Alif Wasl (ٱلدِّينِ); optional \u0670 allows 'ملك' to match 'مَٰلِكِ' while preserving ٱ vs ا
  const rasmPhrase = engine.search('ملك يوم ٱلدين', {
    reading: 'hafs',
    mode: 'mushaf_rasm',
  });
  const rasmPhraseDiffHarakat = engine.search('مُلِكُ يَوْمُ ٱلدُّينَ', {
    reading: 'hafs',
    mode: 'mushaf_rasm',
  });
  assert.equal(rasmPhrase.totalMatches, 1);
  assert.equal(rasmPhraseDiffHarakat.totalMatches, 1, 'Mismatched harakat alone must not prevent phrase match in mushaf_rasm');
  assert.equal(rasmPhrase.matches[0].surahNumber, 1);
  assert.equal(rasmPhrase.matches[0].ayahNumber, 4);

  // Replacing genuine Rasm ٱ with bare ا must not match in mushaf_rasm
  assert.equal(
    engine.search('ملك يوم الدين', {
      reading: 'hafs',
      mode: 'mushaf_rasm',
    }).totalMatches,
    0
  );
});

test('Case 12: exact UTF-16 highlighting spans, word indices, and term attribution for UI navigation', () => {
  const hafsFatiha2 = engine.getCorpus('hafs')[0].ayahs[1].textUthmani;
  const spans = engine.findMatchesInText(hafsFatiha2, 'الحمد لله / العالمين', {
    mode: 'orthographic',
  });

  assert.equal(spans.length, 2);
  assert.equal(spans[0].term, 'الحمد لله');
  assert.equal(spans[1].term, 'العالمين');
  for (const sp of spans) {
    assert.equal(hafsFatiha2.slice(sp.rawStart, sp.rawEnd), sp.matchedSlice);
  }

  // Full provenance offsets across search()
  const searchRes = engine.search('الحمد لله رب العالمين', {
    reading: 'hafs',
    mode: 'orthographic',
  });
  for (const m of searchRes.matches) {
    assert.equal(m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
    assert.equal(m.matchedWordIndices.length, 4);
  }
});

test('Final Audit: duplicate slots independence across search, highlighting, Word Comparison, Surah & Hizb simulators (Hafs & Warsh)', () => {
  const hafsCorpus = engine.getCorpus('hafs');
  const warshCorpus = engine.getCorpus('warsh');

  // 1. Engine search preserves order and identity of all slots including duplicates
  for (const reading of ['hafs', 'warsh'] as const) {
    for (const mode of ['orthographic', 'mushaf_rasm'] as const) {
      const q = mode === 'orthographic' ? 'محمد / عيسى / محمد' : 'مُحَمَّدٌ / عِيسَى / مُحَمَّد';
      const res = engine.search(q, { reading, mode });
      assert.equal(res.parsedQuery.kind, 'multi_word');
      assert.equal(res.parsedQuery.terms.length, 3);
      assert.equal(res.termResults.length, 3);
      assert.equal(res.termResults[0].termIndex, 0);
      assert.equal(res.termResults[1].termIndex, 1);
      assert.equal(res.termResults[2].termIndex, 2);
      assert.ok(res.termResults[0].totalMatches >= 1);
      assert.ok(res.termResults[2].totalMatches >= res.termResults[0].totalMatches);
      for (const m of res.matches) {
        assert.ok(m.termIndex === 0 || m.termIndex === 1 || m.termIndex === 2);
        assert.equal(m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
      }
    }
  }

  // 2. Highlighting spans include termIndex for every slot
  const ahzab40 = hafsCorpus[32].ayahs[39].textUthmani; // 33:40 contains مُحَمَّدٌ
  const dupSpans = engine.findMatchesInText(ahzab40, 'محمد / رسول / محمد', { mode: 'orthographic' });
  const slot0Spans = dupSpans.filter(s => s.termIndex === 0);
  const slot2Spans = dupSpans.filter(s => s.termIndex === 2);
  assert.equal(slot0Spans.length, 1);
  assert.equal(slot2Spans.length, 1);
  assert.equal(ahzab40.slice(slot0Spans[0].rawStart, slot0Spans[0].rawEnd), slot0Spans[0].matchedSlice);

  // 3. computeUnifiedWordComparison preserves duplicate slots independently & isolates slot-scoped exclusions
  const dupReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['محمد', 'عيسى', 'محمد'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all'
  );
  assert.deepEqual(dupReport.words, ['محمد', 'عيسى', 'محمد']);
  assert.equal(dupReport.singleStats.length, 3);
  assert.equal(dupReport.singleStats[0].slotIndex, 0);
  assert.equal(dupReport.singleStats[1].slotIndex, 1);
  assert.equal(dupReport.singleStats[2].slotIndex, 2);
  assert.equal(dupReport.singleStats[0].totalOccurrences, 4);
  assert.equal(dupReport.singleStats[2].totalOccurrences, 4);

  // Exclude an instance ONLY from slot 0 via "slot:0::..." and verify slot 2 stays intact
  const firstMuhammadMatch = dupReport.matchingAyahs.find(a => a.matchedSlots?.[0]?.length);
  assert.ok(firstMuhammadMatch);
  const firstTok = firstMuhammadMatch.matchedSlots![0][0];
  const scopedInstanceKey = `slot:0::${firstMuhammadMatch.surahNumber}:${firstMuhammadMatch.verseNumber}:${firstTok.wordIndex}`;
  const slotExcludedReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['محمد', 'عيسى', 'محمد'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [],
    [scopedInstanceKey]
  );
  assert.equal(slotExcludedReport.singleStats[0].totalOccurrences, 3, 'Slot 0 exclusion must decrement only slot 0');
  assert.equal(slotExcludedReport.singleStats[2].totalOccurrences, 4, 'Slot 2 duplicate must remain completely independent');

  // Exclude a surface variant ONLY from slot 2 via "slot:2::..."
  const slotVariantKey = `slot:2::${firstTok.tokenClean}`;
  const slotVariantExcluded = computeUnifiedWordComparison(
    hafsCorpus,
    ['محمد', 'عيسى', 'محمد'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [slotVariantKey],
    []
  );
  assert.equal(slotVariantExcluded.singleStats[0].totalOccurrences, 4);
  assert.ok(slotVariantExcluded.singleStats[2].totalOccurrences < 4);

  // 4. Surah & Hizb frequency calculators preserve duplicate slots cleanly in Warsh & Hafs
  const surahSummary = computeSurahFrequencyProfile(slotExcludedReport.matchingAyahs, dupReport.words, hafsCorpus);
  assert.equal(surahSummary.wordProfiles.length, 3);
  assert.equal(surahSummary.wordProfiles[0].totalOccurrences, 3);
  assert.equal(surahSummary.wordProfiles[2].totalOccurrences, 4);

  const warshDupReport = computeUnifiedWordComparison(
    warshCorpus,
    ['موسى', 'عيسى', 'موسى'],
    'mushaf_rasm',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'warsh',
    'all'
  );
  const warshHizbSummary = computeHizbFrequencyProfile(warshDupReport.matchingAyahs, warshDupReport.words, warshCorpus);
  assert.equal(warshHizbSummary.wordProfiles.length, 3);
  assert.equal(warshHizbSummary.wordProfiles[0].totalOccurrences, warshHizbSummary.wordProfiles[2].totalOccurrences);
  assert.ok(warshHizbSummary.wordProfiles[0].totalOccurrences > 50);

  // 5. Invalid slash queries inside computeUnifiedWordComparison are rejected cleanly (0 occurrences, invalidQueries recorded)
  const invalidCompReport = computeUnifiedWordComparison(
    hafsCorpus,
    ['/محمد', 'محمد//عيسى', 'محمد/'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all'
  );
  assert.equal(invalidCompReport.words.length, 0);
  assert.equal(invalidCompReport.invalidQueries?.length, 3);
  assert.equal(invalidCompReport.matchingAyahs.length, 0);
});




