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
  resolveOrthographicRules,
  saveCustomOrthographicPreset,
  serializeRulesSignature,
  tokenizeAyah,
} from '../src/search';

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

test('True Mushaf Rasm mode: strict Rasm distinction + contextual harakat sensitivity + partial word search', () => {
  // 1. ٱ (Alif Wasla) vs ا (Plain Alif): strictly preserved
  const waslaHamd = engine.search('ٱلْحَمْدُ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] });
  const plainHamd = engine.search('الْحَمْدُ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] });
  assert.equal(waslaHamd.totalMatches, 1);
  assert.equal(plainHamd.totalMatches, 0, 'Plain Alef must NOT match Alif Wasla in Mushaf Rasm mode');

  // 2. Contextual harakat: with diacritics restricts; without diacritics ignores
  const qulSukun = engine.search('قُلْ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [112] });
  const qulKasrah = engine.search('قُلِ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [112] });
  const qulUnvocalized = engine.search('قل', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [112] });
  assert.equal(qulSukun.totalMatches, 1);
  assert.equal(qulKasrah.totalMatches, 0);
  assert.equal(qulUnvocalized.totalMatches, 1);

  // Cluster-level partial diacritics: "قُل" (damma on ق only, ل unvocalized) matches both قُلْ and قُلِ
  const qulDammaOnly = engine.search('قُل', { mode: 'mushaf_rasm', reading: 'hafs' });
  assert.ok(qulDammaOnly.totalMatches > 300);
  // Ensure it matches both قُلْ (112:1) and قُلِ (3:26)
  assert.ok(qulDammaOnly.matches.some(m => m.surahNumber === 112 && m.ayahNumber === 1));
  assert.ok(qulDammaOnly.matches.some(m => m.surahNumber === 3 && m.ayahNumber === 26));

  // 3. Dagger Alif distinction between Hafs مَٰلِكِ (1:4) and Warsh مَلِكِ (1:3)
  const hafsMalik = engine.search('مَٰلِكِ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] });
  const warshMalikDagger = engine.search('مَٰلِكِ', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [1] });
  const warshMalikNoDagger = engine.search('مَلِكِ', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [1] });
  assert.equal(hafsMalik.totalMatches, 1);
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
});

test('Zero silent 10,000 truncation & exact pagination counts', () => {
  const full = engine.search('ا', {
    mode: 'orthographic',
    reading: 'hafs',
  });
  assert.ok(full.totalMatches > 40000, `Expected > 40000 matches for 'ا', got ${full.totalMatches}`);
  assert.equal(full.matches.length, full.totalMatches);

  const paged = engine.search('ا', {
    mode: 'orthographic',
    reading: 'hafs',
    maxReturnedMatches: 50,
  });
  assert.equal(paged.totalMatches, full.totalMatches, 'totalMatches must remain exact even when matches array is capped');
  assert.equal(paged.uniqueAyahsCount, full.uniqueAyahsCount);
  assert.equal(paged.matches.length, 50);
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

  const rasmMatchesStrict = engine.findMatchesInText(customSlice, 'صِرَٰطَ', {
    mode: 'mushaf_rasm',
  });
  assert.equal(rasmMatchesStrict.length, 1, 'صِرَٰطَ without shaddah matches only the unshaddahed صِرَٰطَ');
  assert.equal(
    customSlice.slice(rasmMatchesStrict[0].rawStart, rasmMatchesStrict[0].rawEnd),
    rasmMatchesStrict[0].matchedSlice
  );

  const rasmMatchesUnvocalized = engine.findMatchesInText(customSlice, 'صرٰط', {
    mode: 'mushaf_rasm',
  });
  assert.equal(rasmMatchesUnvocalized.length, 2, 'Unvocalized صرٰط matches both ٱلصِّرَٰطَ and صِرَٰطَ');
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


