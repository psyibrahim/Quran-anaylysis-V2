import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildHighlightSegments,
  buildLayeredHighlightSpans,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  evaluateCentralQuery,
  getSharedSearchEngine,
  parseSearchQuery,
} from '../src/search';
import { transformQuranTextForDisplay } from '../src/utils/dotlessDisplay';

const engine = getSharedSearchEngine();

const orthoPartial = {
  mode: 'orthographic' as const,
  orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' as const },
};

const orthoWhole = {
  mode: 'orthographic' as const,
  orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' as const },
};

const orthoStrictDiac = {
  mode: 'orthographic' as const,
  orthographicRules: {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    ignoreDiacriticsAndMarks: false,
    matchScope: 'partial' as const,
  },
};

const rasmPartial = {
  mode: 'mushaf_rasm' as const,
  mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true, matchScope: 'partial' as const },
};

const rasmStrict = {
  mode: 'mushaf_rasm' as const,
  mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, matchScope: 'partial' as const },
};

test('1. Single-word searches distinguish whole_word vs partial accurately', () => {
  for (const word of ['الله', 'محمد', 'الرحمن', 'عيسى']) {
    const partial = engine.search(word, { ...orthoPartial, reading: 'hafs' });
    const whole = engine.search(word, { ...orthoWhole, reading: 'hafs' });
    assert.ok(whole.totalMatches > 0, `Expected whole_word matches for ${word}`);
    assert.ok(partial.totalMatches >= whole.totalMatches);
    for (const m of whole.matches) {
      const prevChar = m.rawMatchStart > 0 ? m.rawAyahText[m.rawMatchStart - 1] : ' ';
      const nextChar = m.rawMatchEnd < m.rawAyahText.length ? m.rawAyahText[m.rawMatchEnd] : ' ';
      assert.ok(
        /\s|[\uFEFF\u200E\u200F]/.test(prevChar),
        `whole_word match for "${word}" at ${m.surahNumber}:${m.ayahNumber} had non-space prefix "${prevChar}"`
      );
      assert.ok(
        /\s|[\u06D6-\u06DC\u06DE-\u06E0\u06E9\uFEFF\u200E\u200F]/.test(nextChar),
        `whole_word match for "${word}" at ${m.surahNumber}:${m.ayahNumber} had non-space suffix "${nextChar}"`
      );
    }
  }
  assert.equal(engine.search('محمد', { ...orthoWhole, reading: 'hafs' }).totalMatches, 4);
  assert.equal(engine.search('عيسى', { ...orthoWhole, reading: 'hafs' }).totalMatches, 12);
  assert.equal(engine.search('عيسى', { ...orthoPartial, reading: 'hafs' }).totalMatches, 25);
  assert.equal(engine.search('الرحمن', { ...orthoWhole, reading: 'hafs' }).totalMatches, 45);
  assert.equal(engine.search('الرحمن', { ...orthoPartial, reading: 'hafs' }).totalMatches, 48);
});

test('2. Trailing space keeps prefixed matches while excluding non-ending matches, and restores on removal', () => {
  const withoutSpace = engine.search('الله', { ...orthoPartial, reading: 'hafs' });
  const withSpace = engine.search('الله ', { ...orthoPartial, reading: 'hafs' });
  const restored = engine.search('الله', { ...orthoPartial, reading: 'hafs' });

  assert.equal(withoutSpace.totalMatches, 2557);
  assert.equal(withSpace.totalMatches, 2550);
  assert.equal(restored.totalMatches, withoutSpace.totalMatches);

  // Prefixed forms such as بِٱللَّهِ (2:8) and وَٱللَّهُ (2:19) must remain included
  assert.ok(withSpace.matches.some(m => m.surahNumber === 2 && m.ayahNumber === 8 && m.matchedSlice === 'ٱللَّهِ'));
  assert.ok(withSpace.matches.some(m => m.surahNumber === 2 && m.ayahNumber === 19 && m.matchedSlice === 'ٱللَّهُ'));

  // Non-ending forms (ٱللَّهُمَّ, ٱللَّهْوِ, ٱللَّهَبِ) must be excluded (while valid ٱللَّهِ in 62:11 stays)
  const getHostWord = (raw: string, start: number, end: number) => {
    let l = start; while (l > 0 && !/\s/.test(raw[l - 1])) l--;
    let r = end; while (r < raw.length && !/\s/.test(raw[r])) r++;
    return raw.slice(l, r);
  };
  assert.ok(!withSpace.matches.some(m => m.surahNumber === 3 && m.ayahNumber === 26));
  assert.ok(!withSpace.matches.some(m => m.surahNumber === 62 && m.ayahNumber === 11 && getHostWord(m.rawAyahText, m.rawMatchStart, m.rawMatchEnd).includes('ٱللَّهْوِ')));
  assert.ok(withSpace.matches.some(m => m.surahNumber === 62 && m.ayahNumber === 11 && getHostWord(m.rawAyahText, m.rawMatchStart, m.rawMatchEnd).includes('ٱللَّهِ')));
  assert.ok(!withSpace.matches.some(m => m.surahNumber === 77 && m.ayahNumber === 31));
});

test('3. Slash "/" queries keep alternatives independent, preserve duplicates, deduplicate positions, and reject empty segments', () => {
  const multi = evaluateCentralQuery('محمد/عيسى/الله', { ...orthoPartial, reading: 'hafs' });
  assert.equal(multi.isValid, true);
  assert.equal(multi.items.length, 3);
  assert.deepEqual(
    multi.items.map(i => ({ term: i.term, totalMatches: i.totalMatches })),
    [
      { term: 'محمد', totalMatches: 4 },
      { term: 'عيسى', totalMatches: 25 },
      { term: 'الله', totalMatches: 2557 },
    ]
  );
  assert.equal(multi.uniquePositionsCount, 2586);

  const dup = evaluateCentralQuery('الله/الله', { ...orthoPartial, reading: 'hafs' });
  assert.equal(dup.totalRawItemMatches, 5114);
  assert.equal(dup.uniquePositionsCount, 2557);
  assert.equal(dup.uniqueAyahsCount, 1746);

  for (const invalidQ of ['الله /', '/ الله', 'الله//محمد']) {
    const parsed = parseSearchQuery(invalidQ, { mode: 'orthographic' });
    assert.equal(parsed.kind, 'invalid', `Expected "${invalidQ}" to be invalid`);
    assert.ok(parsed.error && parsed.error.length > 0);
  }
});

test('4. Phrase searches enforce exact word order and never match scattered words', () => {
  assert.equal(engine.search('بسم الله الرحمن الرحيم', { ...orthoPartial, reading: 'hafs' }).totalMatches, 2);
  assert.equal(engine.search('بسم   الله   الرحمن   الرحيم', { ...orthoPartial, reading: 'hafs' }).totalMatches, 2);
  assert.equal(engine.search('الحمد لله رب العالمين', { ...orthoPartial, reading: 'hafs' }).totalMatches, 6);
  assert.equal(engine.search('مالك يوم الدين', { ...orthoPartial, reading: 'hafs' }).totalMatches, 1);
  assert.equal(engine.search('الله محمد', { ...orthoPartial, reading: 'hafs' }).totalMatches, 0);
});

test('5. Cross-reading tanween-fath carrier order matches symmetrically between Hafs and Warsh without loosening diacritics', () => {
  const pairedQueries: Array<[string, string, number, number]> = [
    ['عَلِيمًا', 'عَلِيماً', 22, 22],
    ['خَيْرًا', 'خَيْراً', 37, 37],
    ['أَحَدًا', 'أَحَداً', 20, 20],
    ['هُدًى', 'هُدىً', 43, 43],
    ['رَغَدًا', 'رَغَداً', 3, 3],
    ['وَلِيًّا', 'وَلِيّاً', 13, 13],
    ['مُّسَمًّى', 'مُّسَمّىً', 21, 21],
    ['عَدُوًّا', 'عَدُوّاً', 10, 10],
    ['شَيْـًٔا', 'شَيْــٔاً', 77, 77],
    ['قَوْلًا', 'قَوْلاً', 19, 18],
  ];

  for (const [hafsForm, warshForm, expectedHafs, expectedWarsh] of pairedQueries) {
    assert.equal(
      engine.search(hafsForm, { ...orthoStrictDiac, reading: 'hafs' }).totalMatches,
      expectedHafs,
      `Hafs query "${hafsForm}" in Hafs`
    );
    assert.equal(
      engine.search(hafsForm, { ...orthoStrictDiac, reading: 'warsh' }).totalMatches,
      expectedWarsh,
      `Hafs query "${hafsForm}" in Warsh`
    );
    assert.equal(
      engine.search(warshForm, { ...orthoStrictDiac, reading: 'hafs' }).totalMatches,
      expectedHafs,
      `Warsh query "${warshForm}" in Hafs`
    );
    assert.equal(
      engine.search(warshForm, { ...orthoStrictDiac, reading: 'warsh' }).totalMatches,
      expectedWarsh,
      `Warsh query "${warshForm}" in Warsh`
    );
  }

  // Must still work with unifyAlifMaqsuraAndYaa: true (ى -> ي at word end)
  assert.equal(
    engine.search('هُدًى', {
      mode: 'orthographic',
      reading: 'warsh',
      orthographicRules: {
        ...DEFAULT_ORTHOGRAPHIC_RULES,
        ignoreDiacriticsAndMarks: false,
        unifyAlifMaqsuraAndYaa: true,
      },
    }).totalMatches,
    43
  );

  // Strict non-matching diacritics must remain rejected (no over-loosening)
  assert.equal(engine.search('عَلِيمَ', { ...orthoStrictDiac, reading: 'hafs' }).totalMatches, 0);
  assert.equal(engine.search('عَلِيمَ', { ...orthoStrictDiac, reading: 'warsh' }).totalMatches, 0);
  assert.equal(engine.search('مُحَمِّد', { ...orthoStrictDiac, reading: 'hafs' }).totalMatches, 0);

  // Contradictory diacritic (sukun on ي where target has shaddah) must be rejected even with tanween-fath
  assert.equal(engine.search('وَلِيًْا', { ...orthoStrictDiac, reading: 'warsh' }).totalMatches, 0);

  // Mode isolation: mushaf_rasm ignores diacritics and preserves rasm distinctions across toggles
  assert.equal(engine.search('رحمت', { ...orthoPartial, reading: 'hafs' }).totalMatches, 80);
  assert.equal(engine.search('رحمت', { ...rasmStrict, reading: 'hafs' }).totalMatches, 43);
  assert.equal(engine.search('رحمت', { ...orthoPartial, reading: 'hafs' }).totalMatches, 80);
  assert.equal(engine.search('مُحَمِّد', { ...rasmPartial, reading: 'hafs' }).totalMatches, 4);
  assert.equal(engine.search('مُحَمِّد', { ...orthoStrictDiac, reading: 'hafs' }).totalMatches, 0);
});

test('6. Highlight spans remain exact across raw text, layered "/" matches, and display transforms in Hafs & Warsh', () => {
  const queries = ['الله', 'الله ', 'اللهم', 'محمد', 'الرحمن', 'عيسى', 'بسم الله الرحمن الرحيم', 'عَلِيمًا', 'هُدًى', 'آدم', 'إبراهيم'];
  for (const reading of ['hafs', 'warsh'] as const) {
    for (const q of queries) {
      const res = engine.search(q, { ...orthoPartial, reading });
      for (const m of res.matches) {
        assert.equal(
          m.rawAyahText.slice(m.rawMatchStart, m.rawMatchEnd),
          m.matchedSlice,
          `Exact slice mismatch in ${reading} for "${q}" at ${m.surahNumber}:${m.ayahNumber}`
        );
        const segs = buildHighlightSegments(m.rawAyahText, [
          { rawStart: m.rawMatchStart, rawEnd: m.rawMatchEnd, termIndex: m.termIndex, term: m.query },
        ]);
        assert.equal(segs.map(s => s.text).join(''), m.rawAyahText);

        const dt = transformQuranTextForDisplay(m.rawAyahText, { stripTashkeel: true, removeDots: false });
        const mapped = dt.mapSpan({ rawStart: m.rawMatchStart, rawEnd: m.rawMatchEnd });
        assert.ok(dt.text.slice(mapped.rawStart, mapped.rawEnd).length > 0);
      }
    }
  }

  // Verify layered non-overlapping highlight reconstruction on 1:1
  const basmalah = engine.getCorpus('hafs')[0].ayahs[0].textUthmani;
  const spans = engine.findMatchesInText(basmalah, 'الله/بسم الله الرحمن الرحيم/الرحمن', orthoPartial);
  const layered = buildLayeredHighlightSpans(basmalah, spans);
  assert.ok(layered.some(s => s.text === 'ٱللَّهِ' && s.termIndex === 0));
  assert.ok(layered.some(s => s.text === 'ٱلرَّحْمَٰنِ' && s.termIndex === 2));
  assert.equal(buildHighlightSegments(basmalah, spans).map(s => s.text).join(''), basmalah);
});
