import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  buildPositionExplorerFilterVerseSpans,
  buildPositionExplorerOccurrenceDisplay,
  PositionExplorerFilterVerseText,
} from '../src/components/QuranicPositionExplorer';
import { HighlightedQuranText } from '../src/components/search/HighlightedQuranText';
import {
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
} from '../src/search';

const engine = getSharedSearchEngine();

function getAyah(surahNumber: number, ayahNumber: number, reading: 'hafs' | 'warsh' = 'hafs') {
  const corpus = engine.getCorpus(reading);
  const surah = corpus.find(s => s.number === surahNumber);
  assert.ok(surah, `Surah ${surahNumber} (${reading}) must exist`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNumber);
  assert.ok(ayah, `Ayah ${surahNumber}:${ayahNumber} (${reading}) must exist`);
  return ayah;
}

function extractMatchSpansAttr(html: string): string[] {
  const matches: string[] = [];
  const regex = /data-match-spans="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    matches.push(m[1]);
  }
  return matches;
}

function extractHighlightedTexts(html: string, rawText: string): string[] {
  const attrList = extractMatchSpansAttr(html);
  const out: string[] = [];
  for (const attr of attrList) {
    for (const part of attr.split(',')) {
      const [rangePart] = part.split(':');
      const [sStr, eStr] = rangePart.split('-');
      const s = Number(sStr);
      const e = Number(eStr);
      if (Number.isFinite(s) && Number.isFinite(e) && e > s) {
        out.push(rawText.slice(s, e));
      }
    }
  }
  return out;
}

function assertSingleUnbrokenHighlightContainer(html: string, rawText: string) {
  assert.doesNotMatch(html, /<mark[\s>]/i, 'Rendered output must never split text with <mark>');
  assert.doesNotMatch(html, /CSS\.highlights/i, 'Rendered output must not reference CSS.highlights');
  const highlightCount = (html.match(/data-testid="exact-search-highlight"/g) ?? []).length;
  assert.equal(highlightCount, 1, 'Verse must render inside a single HighlightedQuranText host');
  assert.ok(
    html.includes(`<span>${rawText}</span>`),
    'Foreground Quranic text must remain one unbroken <span> TextNode'
  );
}

test('1. Surah Boundaries Explorer highlights orthographic matches with unbroken TextNode and exact UTF-16 spans', () => {
  const fatiha1 = getAyah(1, 1); // بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
  const baqarah2 = getAyah(2, 2); // ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ
  const baqarah8 = getAyah(2, 8); // ... وَمِنَ ٱلنَّاسِ مَن يَقُولُ ءَامَنَّا بِٱللَّهِ ...

  // Single word
  const htmlSingle = renderToStaticMarkup(
    React.createElement(PositionExplorerFilterVerseText, {
      verseText: fatiha1.textUthmani,
      filterQuery: 'الرحمن',
      mode: 'orthographic',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    })
  );
  assertSingleUnbrokenHighlightContainer(htmlSingle, fatiha1.textUthmani);
  assert.deepEqual(extractHighlightedTexts(htmlSingle, fatiha1.textUthmani), ['ٱلرَّحْمَٰنِ']);

  // Multi-term "/" query preserves distinct termIndex values
  const multiSpans = buildPositionExplorerFilterVerseSpans(fatiha1.textUthmani, 'الرحمن / الرحيم', {
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(multiSpans.length, 2);
  assert.deepEqual(multiSpans.map(s => s.termIndex), [0, 1]);

  // Multi-word phrase across waqf mark
  const htmlPhrase = renderToStaticMarkup(
    React.createElement(PositionExplorerFilterVerseText, {
      verseText: baqarah2.textUthmani,
      filterQuery: 'ريب فيه',
      mode: 'orthographic',
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    })
  );
  assertSingleUnbrokenHighlightContainer(htmlPhrase, baqarah2.textUthmani);
  const phraseSlices = extractHighlightedTexts(htmlPhrase, baqarah2.textUthmani);
  assert.equal(phraseSlices.length, 1);
  assert.ok(phraseSlices[0].includes('رَيْبَ') && phraseSlices[0].includes('فِيهِ'));

  // Respect orthographic matchScope: 'partial' vs 'whole_word'
  const wholeSpans = buildPositionExplorerFilterVerseSpans(baqarah8.textUthmani, 'الله', {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'whole_word' },
  });
  assert.equal(wholeSpans.length, 0, 'whole_word must not match الله inside بِٱللَّهِ');

  const partialSpans = buildPositionExplorerFilterVerseSpans(baqarah8.textUthmani, 'الله', {
    mode: 'orthographic',
    orthographicRules: { ...DEFAULT_ORTHOGRAPHIC_RULES, matchScope: 'partial' },
  });
  assert.ok(partialSpans.length >= 1);
  assert.ok(
    partialSpans.every(sp => {
      const s = baqarah8.textUthmani.slice(sp.rawStart, sp.rawEnd);
      return !s.startsWith('ب') && s.includes('للَّه');
    })
  );

  // Numeric filter must NOT highlight verse text
  const numericSpans = buildPositionExplorerFilterVerseSpans(fatiha1.textUthmani, '1', {
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(numericSpans.length, 0);
});

test('2. Surah Boundaries Explorer respects mushaf_rasm mode and individual mushafRasmRules toggles', () => {
  const fatiha1 = getAyah(1, 1); // بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
  const baqarah218 = getAyah(2, 218); // ... يَرْجُونَ رَحْمَتَ ٱللَّهِ ...

  // Conservative mushaf_rasm (unifyAlef: false): "الرحمن" does not match "ٱلرَّحْمَٰنِ", while "ٱلرحمن" does
  assert.equal(
    buildPositionExplorerFilterVerseSpans(fatiha1.textUthmani, 'الرحمن', {
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: false },
    }).length,
    0
  );

  const exactRasmHtml = renderToStaticMarkup(
    React.createElement(PositionExplorerFilterVerseText, {
      verseText: fatiha1.textUthmani,
      filterQuery: 'ٱلرحمن',
      mode: 'mushaf_rasm',
      mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
    })
  );
  assertSingleUnbrokenHighlightContainer(exactRasmHtml, fatiha1.textUthmani);
  assert.deepEqual(extractHighlightedTexts(exactRasmHtml, fatiha1.textUthmani), ['ٱلرَّحْمَٰنِ']);

  // Enabling unifyAlef allows "الرحمن" to match and highlight "ٱلرَّحْمَٰنِ"
  const unifiedAlefHtml = renderToStaticMarkup(
    React.createElement(PositionExplorerFilterVerseText, {
      verseText: fatiha1.textUthmani,
      filterQuery: 'الرحمن',
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyAlef: true },
    })
  );
  assertSingleUnbrokenHighlightContainer(unifiedAlefHtml, fatiha1.textUthmani);
  assert.deepEqual(extractHighlightedTexts(unifiedAlefHtml, fatiha1.textUthmani), ['ٱلرَّحْمَٰنِ']);

  // unifyTaaMaftuhaAndMarbuta toggle controls "رحمة" matching "رَحْمَتَ" in 2:218
  assert.equal(
    buildPositionExplorerFilterVerseSpans(baqarah218.textUthmani, 'رحمة', {
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyTaaMaftuhaAndMarbuta: false },
    }).length,
    0
  );
  const taaHtml = renderToStaticMarkup(
    React.createElement(PositionExplorerFilterVerseText, {
      verseText: baqarah218.textUthmani,
      filterQuery: 'رحمة',
      mode: 'mushaf_rasm',
      mushafRasmRules: { ...DEFAULT_MUSHAF_RASM_RULES, unifyTaaMaftuhaAndMarbuta: true },
    })
  );
  assertSingleUnbrokenHighlightContainer(taaHtml, baqarah218.textUthmani);
  assert.deepEqual(extractHighlightedTexts(taaHtml, baqarah218.textUthmani), ['رَحْمَتَ']);
});

test('3. Word-Text mode occurrence slice + HighlightedQuranText works accurately in orthographic, mushaf_rasm, Hafs, and Warsh', () => {
  // Hafs mushaf_rasm: ٱلصلوة matching وَٱلصَّلَوٰةِ in 2:45
  const rasmResults = engine.search('ٱلصلوة', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
    mushafRasmRules: DEFAULT_MUSHAF_RASM_RULES,
  });
  const baq45Match = rasmResults.matches.find(m => m.surahNumber === 2 && m.ayahNumber === 45);
  assert.ok(baq45Match, '2:45 must match ٱلصلوة in mushaf_rasm mode');

  const rasmDisplay = buildPositionExplorerOccurrenceDisplay(
    baq45Match.rawAyahText,
    baq45Match.rawMatchStart,
    baq45Match.rawMatchEnd,
    baq45Match.query,
    baq45Match.termIndex
  );
  const rasmHtml = renderToStaticMarkup(
    React.createElement(HighlightedQuranText, {
      text: rasmDisplay.text,
      spans: rasmDisplay.spans,
    })
  );
  assertSingleUnbrokenHighlightContainer(rasmHtml, rasmDisplay.text);
  assert.deepEqual(extractHighlightedTexts(rasmHtml, rasmDisplay.text), ['ٱلصَّلَوٰةِ']);

  // Warsh orthographic: "رب العالمين" in 1:1
  const warshResults = engine.search('رب العالمين', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  const warsh1_1 = warshResults.matches.find(m => m.surahNumber === 1 && m.ayahNumber === 1);
  assert.ok(warsh1_1);
  const warshDisplay = buildPositionExplorerOccurrenceDisplay(
    warsh1_1.rawAyahText,
    warsh1_1.rawMatchStart,
    warsh1_1.rawMatchEnd,
    warsh1_1.query,
    warsh1_1.termIndex
  );
  const warshHtml = renderToStaticMarkup(
    React.createElement(HighlightedQuranText, {
      text: warshDisplay.text,
      spans: warshDisplay.spans,
    })
  );
  assertSingleUnbrokenHighlightContainer(warshHtml, warshDisplay.text);
  assert.deepEqual(extractHighlightedTexts(warshHtml, warshDisplay.text), ['رَبِّ اِ۬لْعَٰلَمِينَ']);
});

test('4. QuranicPositionExplorer wires mushafRasmRules into reset effect and renders Surah Boundaries filter via HighlightedQuranText', () => {
  const src = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranicPositionExplorer.tsx'),
    'utf8'
  );
  assert.match(src, /<PositionExplorerFilterVerseText/);
  assert.match(src, /unifiedSearch\.orthographicRules,\s*unifiedSearch\.mushafRasmRules/);
});
