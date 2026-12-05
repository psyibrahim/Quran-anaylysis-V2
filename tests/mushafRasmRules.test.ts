import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  areRasmBasesEquivalent,
  classifyMatchWithEngine,
  computeUnifiedWordComparison,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  extractLexicalSurfaceSpan,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  loadActiveMushafRasmRules,
  loadActiveOrthographicRules,
  RASM_ALEF_CHARS,
  RASM_ALIF_MAQSURA_ALEF_CHARS,
  RASM_HAMZA_SEAT_CHARS,
  RASM_TAA_CHARS,
  resolveMushafRasmRules,
  saveActiveMushafRasmRules,
  saveActiveOrthographicRules,
  serializeMushafRasmRulesSignature,
} from '../src/search';

const engine = getSharedSearchEngine();

test('1. Conservative default (all 4 mushaf_rasm rules false): preserves every Rasm distinction while ignoring harakat', () => {
  assert.deepEqual(DEFAULT_MUSHAF_RASM_RULES, {
    unifyAlef: false,
    unifyHamzaSeats: false,
    unifyAlifMaqsuraWithAlef: false,
    unifyTaaMaftuhaAndMarbuta: false,
    matchScope: 'partial',
  });

  // ٱ vs ا vs أ vs إ remain strictly distinct
  assert.equal(
    engine.search('الحمد', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] }).totalMatches,
    0
  );
  assert.equal(
    engine.search('ٱلْحَمْدُ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1] }).totalMatches,
    1
  );
  assert.equal(
    engine.search('انزلنا', { mode: 'mushaf_rasm', reading: 'hafs' }).totalMatches,
    0
  );

  // Hamza seats remain strictly distinct
  assert.equal(
    engine.search('شَيْئًا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] }).totalMatches,
    0
  );
  assert.ok(
    engine.search('شَيْـًۭٔا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] }).totalMatches >= 1
  );

  // Alif Maqsura (ى) vs Alef (ا) remain strictly distinct (2:2 & 2:5 have هُدًۭى)
  const hudaWithAlefDefault = engine.search('هدا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] });
  assert.ok(!hudaWithAlefDefault.matches.some(m => m.ayahNumber === 2 || m.ayahNumber === 5));
  assert.ok(
    engine.search('هُدًۭى', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] }).matches.some(m => m.ayahNumber === 2)
  );

  // Taa Maftuha (ت) vs Taa Marbuta (ة) remain strictly distinct (disabled by default)
  const rahmatOpen = engine.search('رَحْمَتَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] });
  const rahmahClosed = engine.search('رَحْمَةَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2] });
  assert.ok(rahmatOpen.matches.some(m => m.ayahNumber === 218));
  assert.ok(!rahmahClosed.matches.some(m => m.ayahNumber === 218));

  // Harakat unconditionally ignored
  assert.equal(
    engine.search('قل', { mode: 'mushaf_rasm', reading: 'hafs' }).totalMatches,
    engine.search('قُلْ', { mode: 'mushaf_rasm', reading: 'hafs' }).totalMatches
  );
});

test('2. Option A (unifyAlef): unifies {ا, ٱ, أ, إ, آ} only; does NOT drop dagger alif or activate hamza/maqsura rules', () => {
  assert.deepEqual(Array.from(RASM_ALEF_CHARS), ['\u0627', '\u0671', '\u0623', '\u0625', '\u0622']);

  const rules = resolveMushafRasmRules({ unifyAlef: true });

  // ا matches ٱ (ٱلْحَمْدُ 1:2) and أ (أَنزَلْنَا) and إ (إِنَّا 97:1) and آ (Warsh 67:9 جَآءَنَا)
  const hamd = engine.search('الحمد', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1], mushafRasmRules: rules });
  assert.equal(hamd.totalMatches, 1);

  const anzalna = engine.search('انزلنا', { mode: 'mushaf_rasm', reading: 'hafs', mushafRasmRules: rules });
  assert.ok(anzalna.totalMatches >= 40);

  const inna = engine.search('انا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [97], mushafRasmRules: rules });
  assert.ok(inna.totalMatches >= 1);

  const warshJaa = engine.search('جاءنا', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [67], mushafRasmRules: rules });
  assert.ok(warshJaa.matches.some(m => m.ayahNumber === 9));

  // Dagger alif (\u0670) is NEVER dropped or confused with plain Alef
  const malikWithDagger = engine.search('مٰلك', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1], mushafRasmRules: rules });
  const malikWarshNoDagger = engine.search('مٰلك', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [1], mushafRasmRules: rules });
  const malikPlainAlef = engine.search('مالك', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1], mushafRasmRules: rules });
  assert.equal(malikWithDagger.totalMatches, 1);
  assert.equal(malikWarshNoDagger.totalMatches, 0, 'Dagger alif distinction must remain active even with unifyAlef');
  assert.equal(malikPlainAlef.totalMatches, 0, 'Plain Alef in query must not drop/replace non-Alef dagger alif count');

  // MUST NOT activate unifyHamzaSeats (ؤ vs ئ vs ء vs ـٔ remain distinct!)
  assert.equal(
    engine.search('ٱلْمُءْمِنُونَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [23], mushafRasmRules: rules }).totalMatches,
    0,
    'unifyAlef alone must NOT unify hamza seats'
  );
  assert.equal(
    engine.search('شَيْئًا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).totalMatches,
    0,
    'unifyAlef alone must NOT unify ئ with ـٔ'
  );

  // MUST NOT activate unifyAlifMaqsuraWithAlef (ى vs ا remain distinct in 2:2 & 2:5 هُدًۭى)
  assert.ok(
    !engine.search('هدا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 2 || m.ayahNumber === 5)
  );
});

test('3. Option B (unifyHamzaSeats): unifies {ء, أ, إ, ؤ, ئ, ـٔ, ـٕ} without deleting hamza or confusing with و/ي/ا', () => {
  assert.deepEqual(
    Array.from(RASM_HAMZA_SEAT_CHARS),
    ['\u0621', '\u0623', '\u0625', '\u0624', '\u0626', '\u0654', '\u0655']
  );

  const rules = resolveMushafRasmRules({ unifyHamzaSeats: true });

  // ؤ <-> ء / ئ / أ
  assert.ok(
    engine.search('ٱلْمُءْمِنُونَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [23], mushafRasmRules: rules }).totalMatches >= 1
  );
  assert.ok(
    engine.search('ٱلْمُئْمِنُونَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [23], mushafRasmRules: rules }).totalMatches >= 1
  );

  // ـٔ (\u0654) <-> ئ / ء (Hafs 2:48 شَيْـًۭٔا & 2:31 أَنۢبِـُٔونِى)
  assert.ok(
    engine.search('شَيْئًا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 48)
  );
  assert.ok(
    engine.search('أنبئونى', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 31)
  );

  // Warsh ـٕ (\u0655) <-> ئ / ء (Warsh 2:64 خَٰسِـِٕينَۖ)
  assert.ok(
    engine.search('خٰسئين', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [2], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 64)
  );

  // ء on the line <-> أ / ؤ / ئ (سَوَآءٌ 2:6)
  assert.ok(
    engine.search('سواء', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 6)
  );
  assert.ok(
    engine.search('سواؤ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 6)
  );

  // NEVER deletes hamza or mixes it with و / ي / ا / ٱ!
  assert.equal(
    engine.search('ٱلْمُومِنُونَ', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [23], mushafRasmRules: rules }).totalMatches,
    0,
    'ؤ must NOT match و'
  );
  assert.equal(
    engine.search('شييا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).totalMatches,
    0,
    'ـٔ must NOT match ي'
  );
  assert.equal(
    engine.search('انزلنا', { mode: 'mushaf_rasm', reading: 'hafs', mushafRasmRules: rules }).totalMatches,
    0,
    'unifyHamzaSeats alone must NOT unify أ with plain ا'
  );
  assert.equal(
    engine.search('ٱنزلنا', { mode: 'mushaf_rasm', reading: 'hafs', mushafRasmRules: rules }).totalMatches,
    0,
    'unifyHamzaSeats alone must NOT unify أ with ٱ'
  );
});

test('4. Option C (unifyAlifMaqsuraWithAlef): unifies ى (U+0649) with bare ا (U+0627) independently', () => {
  assert.deepEqual(Array.from(RASM_ALIF_MAQSURA_ALEF_CHARS), ['\u0649', '\u0627']);

  const rules = resolveMushafRasmRules({ unifyAlifMaqsuraWithAlef: true });

  // هُدًۭى (2:2) <-> هدا
  assert.ok(
    engine.search('هدا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 2)
  );
  // عَلَىٰ (2:5) <-> علا (dagger alif optional when omitted in query)
  assert.ok(
    engine.search('علا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 5)
  );
  // Bidirectional: query with ى matches bare ا (الربا / ربوا / السماوات -> السماوىت? No, e.g. قال <-> قىل)
  assert.ok(
    engine.search('قىل', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).totalMatches > 0
  );

  // Independence checks:
  // 1. Does NOT unify أ / ٱ with ا
  assert.equal(
    engine.search('انزلنا', { mode: 'mushaf_rasm', reading: 'hafs', mushafRasmRules: rules }).totalMatches,
    0
  );
  assert.equal(
    engine.search('الحمد', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [1], mushafRasmRules: rules }).totalMatches,
    0
  );
  // 2. Does NOT unify ى with أ or ٱ directly when unifyAlef is false (16:1 أَتَىٰٓ)
  assert.ok(
    !engine.search('اتا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [16], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 1),
    'أتى (أ+ت+ى) in 16:1 must NOT match اتا (ا+ت+ا) when unifyAlef is false'
  );
  assert.ok(
    engine.search('أتا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [16], mushafRasmRules: rules }).matches.some(m => m.ayahNumber === 1),
    'أتى in 16:1 matches أتا because only ى <-> ا is enabled'
  );
  // 3. Does NOT unify ى with ي (U+064A) or ے (U+06D2)
  assert.equal(areRasmBasesEquivalent('ى', 'ي', rules), false);
  assert.equal(areRasmBasesEquivalent('ى', '\u06D2', rules), false);
});

test('5. Option D (unifyTaaMaftuhaAndMarbuta): unifies ت (U+062A) and ة (U+0629) only; disabled by default; zero هـ confusion', () => {
  assert.deepEqual(Array.from(RASM_TAA_CHARS), ['\u062A', '\u0629']);

  const rules = resolveMushafRasmRules({ unifyTaaMaftuhaAndMarbuta: true });

  // رَحْمَتَ (2:218) <-> رحمة
  const rahmahUnified = engine.search('رحمة', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules });
  assert.ok(rahmahUnified.matches.some(m => m.ayahNumber === 218), 'رحمة should match رَحْمَتَ in 2:218');

  // نِعْمَتَ (2:211 / 2:231) <-> نعمة
  assert.ok(
    engine.search('نعمة', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).totalMatches >= 1
  );

  // Bidirectional: قَرْيَةً / سُنَّةَ <-> سُنَت
  assert.ok(
    engine.search('سنت', { mode: 'mushaf_rasm', reading: 'hafs', mushafRasmRules: rules }).totalMatches >= 10
  );

  // MUST NOT unify with ه (U+0647)
  assert.equal(
    engine.search('رحمه', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: rules }).totalMatches,
    0,
    'ت and ة must NEVER be confused with ه'
  );
  assert.equal(areRasmBasesEquivalent('ة', 'ه', rules), false);
  assert.equal(areRasmBasesEquivalent('ت', 'ه', rules), false);
});

test('6. Rule combinations: 2, 3, and all 4 options work composably without cross-contamination', () => {
  // Combination 1: unifyAlef + unifyHamzaSeats
  const alefHamza = resolveMushafRasmRules({ unifyAlef: true, unifyHamzaSeats: true });
  assert.equal(areRasmBasesEquivalent('أ', 'ا', alefHamza), true);
  assert.equal(areRasmBasesEquivalent('أ', 'ؤ', alefHamza), true);
  assert.equal(areRasmBasesEquivalent('ا', 'ؤ', alefHamza), false, 'Bare ا must not falsely unify with ؤ');
  assert.equal(areRasmBasesEquivalent('ؤ', 'و', alefHamza), false);

  // أنبئوني matches 2:31 أَنۢبِـُٔونِى when unifyAlef + unifyHamzaSeats (note Hafs has ى at end, so need Maqsura off vs on!)
  const anbiuniNoMaqsura = engine.search('انبئونى', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: alefHamza });
  assert.ok(anbiuniNoMaqsura.matches.some(m => m.ayahNumber === 31));

  // Combination 2: unifyAlef + unifyAlifMaqsuraWithAlef
  const alefMaqsura = resolveMushafRasmRules({ unifyAlef: true, unifyAlifMaqsuraWithAlef: true });
  // إِلَىٰ (2:14) matches الا
  assert.ok(
    engine.search('الا', { mode: 'mushaf_rasm', reading: 'hafs', surahFilter: [2], mushafRasmRules: alefMaqsura }).matches.some(m => m.ayahNumber === 14)
  );
  assert.equal(areRasmBasesEquivalent('ى', 'ؤ', alefMaqsura), false);

  // Combination 3: All 4 enabled together
  const allFour = resolveMushafRasmRules({
    unifyAlef: true,
    unifyHamzaSeats: true,
    unifyAlifMaqsuraWithAlef: true,
    unifyTaaMaftuhaAndMarbuta: true,
  });
  // Warsh phrase across hamza + alef + taa
  const allRes = engine.search('رحمة', { mode: 'mushaf_rasm', reading: 'warsh', surahFilter: [2], mushafRasmRules: allFour });
  assert.ok(allRes.totalMatches > 0);
  assert.equal(areRasmBasesEquivalent('ة', 'ه', allFour), false);
});

test('7. Multi-term (/) queries & phrase queries respect mushafRasmRules accurately', () => {
  const rules = resolveMushafRasmRules({ unifyAlef: true, unifyTaaMaftuhaAndMarbuta: true });

  // Phrase across words + Alef + Taa: "إِلَىٰ رَحْمَتِ" or "رحمة الله" -> 2:218 "رَحْمَتَ ٱللَّهِ"
  const phraseRes = engine.search('رحمة الله', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [2],
    mushafRasmRules: rules,
  });
  assert.ok(phraseRes.matches.some(m => m.ayahNumber === 218));
  for (const m of phraseRes.matches) {
    assert.equal(m.matchedWordIndices.length, 2);
    assert.equal(m.matchedSlice, m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd));
  }

  // Multi-term `/` query: "الحمد / رحمة"
  const slashRes = engine.search('الحمد / رحمة', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [1, 2],
    mushafRasmRules: rules,
  });
  assert.equal(slashRes.termResults.length, 2);
  assert.ok(slashRes.termResults[0].totalMatches >= 1);
  assert.ok(slashRes.termResults[1].matches.some(m => m.surahNumber === 2 && m.ayahNumber === 218));
});

test('8. Highlight UTF-16 spans, searchResultGrouping classification, and computeUnifiedWordComparison work with mushafRasmRules', () => {
  const rules = resolveMushafRasmRules({ unifyAlef: true, unifyTaaMaftuhaAndMarbuta: true });
  const res = engine.search('رحمة', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    surahFilter: [2],
    mushafRasmRules: rules,
  });

  const targetMatch = res.matches.find(m => m.ayahNumber === 218);
  assert.ok(targetMatch, 'Expected match in 2:218');
  assert.equal(
    targetMatch.matchedSlice,
    targetMatch.rawAyahText.slice(targetMatch.rawMatchStart, targetMatch.rawMatchEnd)
  );
  assert.ok(targetMatch.matchedWordIndices.length >= 1);
  assert.ok(targetMatch.tokenIndices.length >= 1);

  const span = extractLexicalSurfaceSpan(
    targetMatch.rawAyahText,
    targetMatch.rawMatchStart,
    targetMatch.rawMatchEnd
  );
  const classification = classifyMatchWithEngine(
    targetMatch,
    span,
    'mushaf_rasm',
    undefined,
    rules
  );
  assert.ok(classification.reasonIds.includes('rasm_unify_taa'));

  const summary = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'mushaf_rasm',
    mushafRasmRules: rules,
  });
  assert.ok(summary.forms.some(f => f.surfaceForm.includes('رَحْمَتَ')));

  // computeUnifiedWordComparison forwarding
  const hafsUiCorpus = engine.getCorpus('hafs') as any;
  const compDefault = computeUnifiedWordComparison(
    hafsUiCorpus,
    ['رحمة'],
    'mushaf_rasm',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [],
    [],
    DEFAULT_MUSHAF_RASM_RULES
  );
  const compTaa = computeUnifiedWordComparison(
    hafsUiCorpus,
    ['رحمة'],
    'mushaf_rasm',
    DEFAULT_ORTHOGRAPHIC_RULES,
    'hafs',
    'all',
    [],
    [],
    { unifyTaaMaftuhaAndMarbuta: true }
  );
  assert.ok(compTaa.singleStats[0].totalOccurrences > compDefault.singleStats[0].totalOccurrences);
});

test('9. localStorage persistence & complete separation between orthographic and mushaf_rasm settings', () => {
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
    // Save custom orthographic rules
    saveActiveOrthographicRules({
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyAlef: false,
      unifyTaaMarbutaAndHaa: true,
      matchScope: 'whole_word',
    });

    // Save completely independent mushaf_rasm rules
    saveActiveMushafRasmRules({
      unifyAlef: true,
      unifyHamzaSeats: true,
      unifyAlifMaqsuraWithAlef: false,
      unifyTaaMaftuhaAndMarbuta: true,
      matchScope: 'partial',
    });

    assert.notEqual(
      serializeMushafRasmRulesSignature(loadActiveMushafRasmRules()),
      serializeMushafRasmRulesSignature(DEFAULT_MUSHAF_RASM_RULES)
    );

    // Reload both and confirm zero cross-contamination
    const loadedOrtho = loadActiveOrthographicRules();
    const loadedRasm = loadActiveMushafRasmRules();

    assert.equal(loadedOrtho.unifyAlef, false);
    assert.equal(loadedOrtho.unifyTaaMarbutaAndHaa, true);
    assert.equal(loadedOrtho.matchScope, 'whole_word');

    assert.equal(loadedRasm.unifyAlef, true);
    assert.equal(loadedRasm.unifyHamzaSeats, true);
    assert.equal(loadedRasm.unifyAlifMaqsuraWithAlef, false);
    assert.equal(loadedRasm.unifyTaaMaftuhaAndMarbuta, true);

    // Confirm distinct localStorage keys
    assert.ok(store.has('surah_lab_active_orthographic_rules_v1'));
    assert.ok(store.has('surah_lab_active_mushaf_rasm_rules_v1'));
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
});

test('10. Non-mutation & all 7 UI search surfaces wire mushafRasmRules', () => {
  // Non-mutation of original corpus JSONs in Hafs & Warsh
  const hafsBefore = engine.getCorpus('hafs')[0].ayahs[0].textUthmani;
  const warshBefore = engine.getCorpus('warsh')[0].ayahs[0].textUthmani;

  engine.search('الحمد / رحمة / هدا', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: {
      unifyAlef: true,
      unifyHamzaSeats: true,
      unifyAlifMaqsuraWithAlef: true,
      unifyTaaMaftuhaAndMarbuta: true,
    },
  });
  engine.search('الحمد / رحمة / هدا', {
    mode: 'mushaf_rasm',
    reading: 'warsh',
    mushafRasmRules: {
      unifyAlef: true,
      unifyHamzaSeats: true,
      unifyAlifMaqsuraWithAlef: true,
      unifyTaaMaftuhaAndMarbuta: true,
    },
  });

  assert.equal(engine.getCorpus('hafs')[0].ayahs[0].textUthmani, hafsBefore);
  assert.equal(engine.getCorpus('warsh')[0].ayahs[0].textUthmani, warshBefore);

  // Verify all 7 UI callers wire mushafRasmRules
  const uiFiles = [
    'src/components/QuranReader.tsx',
    'src/components/WordComparatorLab.tsx',
    'src/components/mutashabihat/MutashabihatLab.tsx',
    'src/components/QuranicPositionExplorer.tsx',
    'src/components/RhymeVersesModal.tsx',
    'src/components/WordVersesModal.tsx',
    'src/components/DiacriticsLab.tsx',
  ];
  for (const relPath of uiFiles) {
    const src = fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
    assert.ok(src.includes('mushafRasmRules'), `Expected mushafRasmRules wiring in ${relPath}`);
  }
});
