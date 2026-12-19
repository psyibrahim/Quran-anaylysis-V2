import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { UnifiedQuranSearchEngine } from '../src/search/searchEngine';
import { tokenizeAyah } from '../src/search/tokenizer';
import {
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
} from '../src/search/presetsStorage';
import {
  buildQuranicPositionIndex,
  clearQuranicPositionIndexCache,
  getCachedQuranicPositionIndex,
} from '../src/utils/quranicPositionIndex';
import {
  getCorpusContentFingerprint,
  getCorpusId,
} from '../src/utils/lexicalMetrics';
import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
} from '../src/utils/statisticalStandardsEngine';
import { searchCorpusWithStandard } from '../src/utils/standardsSearchEngine';
import {
  getSharedGraphicRepository,
  getSharedOccurrenceRegistry,
  getSharedOrthographicRepository,
} from '../src/labs/wordFrequencies/corpusLoader';
import { verifyRepositoryIntegrity } from '../src/labs/wordFrequencies/repositoryBuilder';
import { executeComprehensiveQuranSearch } from '../src/labs/wordFrequencies/comprehensiveSearch';
import type { QuranSurahCorpus } from '../src/types';

interface SurahMetaEntry {
  number: number;
  totalAyahs?: number;
  ayahsCount?: number;
}

interface MacroStats {
  totalQuranVerses: number;
  totalQuranWords: number;
  totalQuranChars: number;
}

interface MushafMeta {
  totalVerses: number;
  totalWords: number;
  totalChars: number;
}

const hafs: QuranSurahCorpus[] = JSON.parse(
  fs.readFileSync('src/data/quranCorpus.json', 'utf8')
);
const warsh: QuranSurahCorpus[] = JSON.parse(
  fs.readFileSync('src/data/madani/quranCorpus_madani.json', 'utf8')
);
const surahsHafs: SurahMetaEntry[] = JSON.parse(
  fs.readFileSync('src/data/surahs_fatihah.json', 'utf8')
);
const surahsWarsh: SurahMetaEntry[] = JSON.parse(
  fs.readFileSync('src/data/madani/surahs_madani.json', 'utf8')
);
const macroHafs: MacroStats = JSON.parse(
  fs.readFileSync('src/data/macroStats_fatihah.json', 'utf8')
);
const macroWarsh: MacroStats = JSON.parse(
  fs.readFileSync('src/data/madani/macroStats_madani.json', 'utf8')
);
const metaWarsh: MushafMeta = JSON.parse(
  fs.readFileSync('src/data/madani/mushafMeta_madani.json', 'utf8')
);

function buildAyahTextMap(corpus: QuranSurahCorpus[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const s of corpus) {
    for (const a of s.ayahs) {
      map.set(`${s.number}:${a.numberInSurah}`, a.textUthmani);
    }
  }
  return map;
}

test('1. Corpus completeness, ordering, uniqueness, and canonical totals (Hafs & Warsh)', () => {
  const hafsVerseCounts = new Map<number, number>();
  for (const s of hafs) hafsVerseCounts.set(s.number, s.ayahs.length);

  const specs = [
    {
      label: 'Hafs',
      corpus: hafs,
      meta: surahsHafs,
      macro: macroHafs,
      expectedVerses: 6236,
    },
    {
      label: 'Warsh',
      corpus: warsh,
      meta: surahsWarsh,
      macro: macroWarsh,
      expectedVerses: 6214,
    },
  ];

  for (const { label, corpus, meta, macro, expectedVerses } of specs) {
    assert.equal(corpus.length, 114, `${label}: expected 114 surahs`);
    assert.equal(meta.length, 114, `${label}: expected 114 surah metadata entries`);

    const seenSurahs = new Set<number>();
    let totalAyahs = 0;

    for (let i = 0; i < corpus.length; i++) {
      const s = corpus[i];
      assert.equal(s.number, i + 1, `${label}: surah ordering broken at index ${i}`);
      assert.equal(seenSurahs.has(s.number), false, `${label}: duplicate surah ${s.number}`);
      seenSurahs.add(s.number);

      const sm = meta.find((entry) => entry.number === s.number);
      assert.ok(sm, `${label}: missing metadata for surah ${s.number}`);
      if (sm.totalAyahs !== undefined) {
        assert.equal(
          s.ayahs.length,
          sm.totalAyahs,
          `${label}: surah ${s.number} ayah count mismatch vs totalAyahs`
        );
      }
      if (sm.ayahsCount !== undefined) {
        assert.equal(
          s.ayahs.length,
          sm.ayahsCount,
          `${label}: surah ${s.number} ayah count mismatch vs ayahsCount`
        );
      }

      const seenAyahs = new Set<number>();
      for (let j = 0; j < s.ayahs.length; j++) {
        const a = s.ayahs[j];
        totalAyahs++;
        assert.equal(
          a.numberInSurah,
          j + 1,
          `${label}: ayah ordering broken at ${s.number}:${a.numberInSurah}`
        );
        assert.equal(
          seenAyahs.has(a.numberInSurah),
          false,
          `${label}: duplicate ayah ${s.number}:${a.numberInSurah}`
        );
        seenAyahs.add(a.numberInSurah);
        assert.ok(
          a.textUthmani && a.textUthmani.trim().length > 0,
          `${label}: empty textUthmani at ${s.number}:${a.numberInSurah}`
        );
        assert.ok(
          a.textSimple && a.textSimple.trim().length > 0,
          `${label}: empty textSimple at ${s.number}:${a.numberInSurah}`
        );

        if (a.numberInHafs !== undefined) {
          const arr = Array.isArray(a.numberInHafs) ? a.numberInHafs : [a.numberInHafs];
          const maxHafs = hafsVerseCounts.get(s.number) ?? 0;
          assert.ok(arr.length > 0, `${label}: empty numberInHafs at ${s.number}:${a.numberInSurah}`);
          for (const hNum of arr) {
            assert.ok(
              Number.isInteger(hNum) && hNum >= 1 && hNum <= maxHafs,
              `${label}: out-of-range numberInHafs ${hNum} at ${s.number}:${a.numberInSurah} (max ${maxHafs})`
            );
          }
        }
      }
    }

    assert.equal(totalAyahs, expectedVerses, `${label}: unexpected total ayahs`);
    assert.equal(totalAyahs, macro.totalQuranVerses, `${label}: mismatch vs macroStats`);
  }

  assert.equal(metaWarsh.totalVerses, macroWarsh.totalQuranVerses);
  assert.equal(metaWarsh.totalWords, macroWarsh.totalQuranWords);
  assert.equal(metaWarsh.totalChars, macroWarsh.totalQuranChars);
});

test('2. Warsh numberInHafs mapping covers all 6,236 Hafs ayahs and preserves authentic Madani splits', () => {
  const mappedHafsKeys = new Set<string>();
  let manyToOneSplitLinks = 0;

  for (const s of warsh) {
    for (const a of s.ayahs) {
      if (a.numberInHafs === undefined) continue;
      const arr = Array.isArray(a.numberInHafs) ? a.numberInHafs : [a.numberInHafs];
      for (const hNum of arr) {
        const key = `${s.number}:${hNum}`;
        if (mappedHafsKeys.has(key)) manyToOneSplitLinks++;
        mappedHafsKeys.add(key);
      }
    }
  }

  assert.equal(mappedHafsKeys.size, 6236);
  for (const s of hafs) {
    for (const a of s.ayahs) {
      assert.ok(
        mappedHafsKeys.has(`${s.number}:${a.numberInSurah}`),
        `Missing Warsh->Hafs mapping for ${s.number}:${a.numberInSurah}`
      );
    }
  }

  // Authentic Madani verse divisions are preserved (many-to-one, not errors)
  assert.equal(manyToOneSplitLinks, 59);
  assert.deepEqual(warsh[0].ayahs[5].numberInHafs, [7]);
  assert.deepEqual(warsh[0].ayahs[6].numberInHafs, [7]);
  assert.deepEqual(warsh[1].ayahs[252].numberInHafs, [255]);
  assert.deepEqual(warsh[1].ayahs[253].numberInHafs, [255]);
  assert.deepEqual(warsh[1].ayahs[254].numberInHafs, [256]);
});

test('3. tokenizeAyah maintains exact offsets, slices, word ordering, and zero overlaps across both corpora', () => {
  const cases = [
    { label: 'Hafs', corpus: hafs, expectedWords: 77430 },
    { label: 'Warsh', corpus: warsh, expectedWords: 77425 },
  ];

  for (const { label, corpus, expectedWords } of cases) {
    let totalWords = 0;

    for (const s of corpus) {
      for (const a of s.ayahs) {
        const text = a.textUthmani;
        const toks = tokenizeAyah(text, s.number, a.numberInSurah);
        let expectedWordIndex = 1;
        let prevEnd = -1;

        for (const tok of toks) {
          assert.ok(
            tok.startOffset >= 0 &&
              tok.endOffset > tok.startOffset &&
              tok.endOffset <= text.length,
            `${label}: invalid token bounds at ${s.number}:${a.numberInSurah}`
          );
          assert.equal(
            text.slice(tok.startOffset, tok.endOffset),
            tok.rawText,
            `${label}: token slice mismatch at ${s.number}:${a.numberInSurah}`
          );
          if (prevEnd !== -1) {
            assert.ok(
              tok.startOffset >= prevEnd,
              `${label}: overlapping tokens at ${s.number}:${a.numberInSurah}`
            );
          }
          prevEnd = tok.endOffset;

          if (tok.type === 'word') {
            totalWords++;
            assert.equal(
              tok.wordIndex,
              expectedWordIndex,
              `${label}: wordIndex gap at ${s.number}:${a.numberInSurah}`
            );
            expectedWordIndex++;
          }
        }
      }
    }

    assert.equal(totalWords, expectedWords, `${label}: total tokenized word count mismatch`);
  }
});

test('4. QuranicPositionIndex keeps contiguous ranges, exact text parity, and valid lookups', () => {
  const cases = [
    {
      label: 'Hafs',
      corpus: hafs,
      macro: macroHafs,
      expectedMushaf: 'kufi',
      expectedVerses: 6236,
      expectedWords: 77430,
      expectedChars: 325754,
    },
    {
      label: 'Warsh',
      corpus: warsh,
      macro: macroWarsh,
      expectedMushaf: 'madani',
      expectedVerses: 6214,
      expectedWords: 77425,
      expectedChars: 325242,
    },
  ];

  for (const c of cases) {
    const idx = buildQuranicPositionIndex(c.corpus, BASELINE_STANDARD_PROFILE);
    assert.equal(idx.mushafType, c.expectedMushaf);
    assert.equal(idx.totalVerses, c.expectedVerses);
    assert.equal(idx.totalWords, c.expectedWords);
    assert.equal(idx.totalWords, c.macro.totalQuranWords);
    assert.equal(idx.totalChars, c.expectedChars);
    assert.equal(idx.totalChars, c.macro.totalQuranChars);

    let lastWordEnd = 0;
    let lastCharEnd = 0;

    for (let vi = 0; vi < idx.verses.length; vi++) {
      const v = idx.verses[vi];
      assert.equal(v.globalIndex, vi + 1, `${c.label}: non-contiguous verse globalIndex`);
      const rawAyah = c.corpus[v.surahNumber - 1]?.ayahs[v.verseNumberInSurah - 1];
      assert.ok(rawAyah, `${c.label}: missing raw ayah ${v.surahNumber}:${v.verseNumberInSurah}`);
      assert.equal(v.textUthmani, rawAyah.textUthmani, `${c.label}: verse text drift`);

      if (v.wordCount > 0) {
        assert.equal(v.startWord, lastWordEnd + 1, `${c.label}: word range gap`);
        assert.equal(v.endWord - v.startWord + 1, v.wordCount, `${c.label}: word range length`);
        lastWordEnd = v.endWord;
      }
      if (v.charCount > 0) {
        assert.equal(v.startChar, lastCharEnd + 1, `${c.label}: char range gap`);
        assert.equal(v.endChar - v.startChar + 1, v.charCount, `${c.label}: char range length`);
        lastCharEnd = v.endChar;
      }

      for (const w of v.words) {
        assert.ok(w.orthographicWordIndex > 0, `${c.label}: missing orthographicWordIndex`);
        const got = idx.getWordPosition(w.globalIndex);
        assert.ok(got, `${c.label}: getWordPosition returned null for ${w.globalIndex}`);
        assert.equal(got.word.globalIndex, w.globalIndex);
        assert.equal(got.verse.surahNumber, v.surahNumber);
        assert.equal(got.verse.verseNumberInSurah, v.verseNumberInSurah);
        if (w.charCount > 0) {
          assert.ok(w.startChar >= v.startChar && w.endChar <= v.endChar);
        }
      }
    }
  }
});

test('5. WordFrequencies OccurrenceRegistry and graphic/orthographic repositories pass integrity checks', () => {
  const specs = [
    { riwayah: 'hafs' as const, ayahs: 6236, words: 77430, uniqueKeys: 15121 },
    { riwayah: 'warsh' as const, ayahs: 6214, words: 77425, uniqueKeys: 15660 },
  ];

  for (const s of specs) {
    const reg = getSharedOccurrenceRegistry(s.riwayah);
    const gRepo = getSharedGraphicRepository(s.riwayah);
    const oRepo = getSharedOrthographicRepository(s.riwayah);
    const gInt = verifyRepositoryIntegrity(gRepo);
    const oInt = verifyRepositoryIntegrity(oRepo);

    assert.equal(reg.totalAyahs, s.ayahs);
    assert.equal(reg.totalWords, s.words);
    assert.equal(gRepo.uniqueKeysCount, s.uniqueKeys);
    assert.equal(oRepo.uniqueKeysCount, s.uniqueKeys);

    assert.equal(gInt.isValid, true);
    assert.equal(gInt.duplicateOccurrenceIdsCount, 0);
    assert.equal(gInt.missingOccurrencesCount, 0);
    assert.equal(gInt.mismatchedRawTextCount, 0);
    assert.deepEqual(gInt.errors, []);

    assert.equal(oInt.isValid, true);
    assert.equal(oInt.duplicateOccurrenceIdsCount, 0);
    assert.equal(oInt.missingOccurrencesCount, 0);
    assert.equal(oInt.mismatchedRawTextCount, 0);
    assert.deepEqual(oInt.errors, []);
  }

  // Cross-riwayah mismatch must throw explicitly
  const warshRepo = getSharedGraphicRepository('warsh');
  assert.throws(
    () =>
      executeComprehensiveQuranSearch({
        query: 'الله',
        riwayah: 'hafs',
        repository: warshRepo,
        searchMode: 'orthographic',
      }),
    /تضارب الرواية/
  );
});

test('6. Search results match original corpus text, bounds, slices, and word indices across modes', () => {
  const engine = new UnifiedQuranSearchEngine(hafs, warsh);
  const hafsMap = buildAyahTextMap(hafs);
  const warshMap = buildAyahTextMap(warsh);

  const probeQueries: Array<{
    q: string;
    mode: 'orthographic' | 'mushaf_rasm';
    scope: 'partial' | 'whole_word';
  }> = [
    { q: 'الله', mode: 'orthographic', scope: 'partial' },
    { q: 'الله', mode: 'orthographic', scope: 'whole_word' },
    { q: 'الرحمن', mode: 'orthographic', scope: 'partial' },
    { q: 'الحمد', mode: 'orthographic', scope: 'whole_word' },
    { q: 'العالمين', mode: 'orthographic', scope: 'whole_word' },
    { q: 'والناس', mode: 'orthographic', scope: 'whole_word' },
    { q: 'قل', mode: 'orthographic', scope: 'whole_word' },
    { q: 'ءامنوا', mode: 'orthographic', scope: 'partial' },
    { q: 'إياك', mode: 'orthographic', scope: 'whole_word' },
    { q: 'مؤمنين', mode: 'orthographic', scope: 'partial' },
    { q: 'عليما', mode: 'orthographic', scope: 'whole_word' },
    { q: 'هدى', mode: 'orthographic', scope: 'whole_word' },
    { q: 'بسم الله الرحمن', mode: 'orthographic', scope: 'partial' },
    { q: 'محمد/عيسى/الله', mode: 'orthographic', scope: 'whole_word' },
    { q: 'الله', mode: 'mushaf_rasm', scope: 'whole_word' },
    { q: 'مالك', mode: 'mushaf_rasm', scope: 'whole_word' },
  ];

  for (const reading of ['hafs', 'warsh'] as const) {
    const corpus = reading === 'hafs' ? hafs : warsh;
    const ayahMap = reading === 'hafs' ? hafsMap : warshMap;

    for (const p of probeQueries) {
      const res = engine.search(p.q, {
        mode: p.mode,
        reading,
        orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: p.scope },
        mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: p.scope },
      });

      for (const m of res.matches) {
        const expected = ayahMap.get(`${m.surahNumber}:${m.ayahNumber}`);
        assert.ok(expected, `Missing ayah ${reading} ${m.surahNumber}:${m.ayahNumber} for "${p.q}"`);
        assert.equal(m.rawAyahText, expected);
        assert.ok(
          m.rawMatchStart >= 0 &&
            m.rawMatchEnd > m.rawMatchStart &&
            m.rawMatchEnd <= expected.length
        );
        assert.equal(expected.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);

        const toks = tokenizeAyah(expected, m.surahNumber, m.ayahNumber);
        for (const wi of m.matchedWordIndices) {
          const tok = toks.find((t) => t.type === 'word' && t.wordIndex === wi);
          assert.ok(tok, `Invalid wordIndex ${wi} at ${reading} ${m.surahNumber}:${m.ayahNumber}`);
          assert.ok(tok.startOffset < m.rawMatchEnd && tok.endOffset > m.rawMatchStart);
        }
      }
    }

    // Dotless and standards search parity against original text
    for (const q of ['سورة', 'ىوڡٮوں', 'الله', 'الرحمن', 'ملك']) {
      const dRes = engine.search(q, {
        mode: 'orthographic',
        reading,
        dotlessSearch: {
          enabled: true,
          dotlessMatchMode: 'reader_dotless',
          standaloneHamzaMode: 'distinct',
          activeProfile: DOTLESS_CATEGORIES_PROFILE,
        },
      });
      for (const m of dRes.matches) {
        const expected = ayahMap.get(`${m.surahNumber}:${m.ayahNumber}`);
        assert.ok(expected);
        assert.equal(m.rawAyahText, expected);
        assert.equal(expected.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
        const toks = tokenizeAyah(expected, m.surahNumber, m.ayahNumber);
        for (const wi of m.matchedWordIndices) {
          const tok = toks.find((t) => t.type === 'word' && t.wordIndex === wi);
          assert.ok(tok && tok.startOffset < m.rawMatchEnd && tok.endOffset > m.rawMatchStart);
        }
      }

      const sRes = searchCorpusWithStandard(corpus, q, BASELINE_STANDARD_PROFILE);
      for (const m of sRes.matches) {
        const expected = ayahMap.get(`${m.surahNumber}:${m.ayahNumber}`);
        assert.ok(expected);
        assert.equal(m.rawAyahText, expected);
        assert.equal(expected.slice(m.rawMatchStart, m.rawMatchEnd), m.matchedSlice);
      }
    }
  }
});

test('7. Authentic Hafs vs Warsh spelling differences remain unblurred and isolated', () => {
  const engine = new UnifiedQuranSearchEngine(hafs, warsh);
  const expectedDiffs: Array<{ q: string; hafs: number; warsh: number }> = [
    { q: 'مالك', hafs: 2, warsh: 1 },
    { q: 'ملك', hafs: 31, warsh: 32 },
    { q: 'يخادعون', hafs: 2, warsh: 3 },
    { q: 'يخدعون', hafs: 1, warsh: 0 },
    { q: 'يكذبون', hafs: 6, warsh: 5 },
    { q: 'يوقنون', hafs: 11, warsh: 11 },
    { q: 'ابراهيم', hafs: 58, warsh: 58 },
    { q: 'نبيا', hafs: 8, warsh: 0 },
  ];

  for (const row of expectedDiffs) {
    const h = engine.search(row.q, {
      mode: 'orthographic',
      reading: 'hafs',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    });
    const w = engine.search(row.q, {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
    });
    assert.equal(h.totalMatches, row.hafs, `Hafs whole_word count for "${row.q}"`);
    assert.equal(w.totalMatches, row.warsh, `Warsh whole_word count for "${row.q}"`);
  }
});

test('8. Cache isolation across readings, mutated/cloned corpora, and changing normalization rules', () => {
  clearQuranicPositionIndexCache();
  assert.equal(getCorpusId(hafs), 'kufi');
  assert.equal(getCorpusId(warsh), 'madani');

  const fpHafs = getCorpusContentFingerprint(hafs);
  const fpWarsh = getCorpusContentFingerprint(warsh);
  assert.notEqual(fpHafs, fpWarsh);

  const idxHafs = getCachedQuranicPositionIndex(hafs, BASELINE_STANDARD_PROFILE);
  const idxWarsh = getCachedQuranicPositionIndex(warsh, BASELINE_STANDARD_PROFILE);
  assert.notEqual(idxHafs, idxWarsh);

  const clonedHafs: QuranSurahCorpus[] = structuredClone(hafs);
  clonedHafs[0].ayahs[0].textUthmani += ' ';
  const fpCloned = getCorpusContentFingerprint(clonedHafs);
  const idxCloned = getCachedQuranicPositionIndex(clonedHafs, BASELINE_STANDARD_PROFILE);
  assert.notEqual(fpCloned, fpHafs);
  assert.notEqual(idxCloned, idxHafs);

  // Interleaved standards searches must not leak counts between readings
  const stdH1 = searchCorpusWithStandard(hafs, 'ملك/مالك', BASELINE_STANDARD_PROFILE);
  const stdW = searchCorpusWithStandard(warsh, 'ملك/مالك', BASELINE_STANDARD_PROFILE);
  const stdH2 = searchCorpusWithStandard(hafs, 'ملك/مالك', BASELINE_STANDARD_PROFILE);
  assert.equal(stdH1.totalMatches, stdH2.totalMatches);
  assert.equal(stdH1.totalMatches, 144);
  assert.equal(stdW.totalMatches, 144);

  // Orthographic rule cache keys must distinguish rule toggles cleanly
  const engine = new UnifiedQuranSearchEngine(hafs, warsh);
  const rDefault = engine.search('إلى', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyAlef: true,
      unifyAlifMaqsuraAndYaa: true,
    },
  });
  const rNoYa = engine.search('إلى', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyAlef: true,
      unifyAlifMaqsuraAndYaa: false,
    },
  });
  const rDefaultAgain = engine.search('إلى', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyAlef: true,
      unifyAlifMaqsuraAndYaa: true,
    },
  });
  const rNoAlef = engine.search('إلى', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyAlef: false,
      unifyAlifMaqsuraAndYaa: true,
    },
  });

  assert.equal(rDefault.totalMatches, 1017);
  assert.equal(rNoYa.totalMatches, 479);
  assert.equal(rDefaultAgain.totalMatches, 1017);
  assert.equal(rNoAlef.totalMatches, 744);
});
