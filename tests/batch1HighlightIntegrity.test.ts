import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  buildWordComparatorInlineSpans,
  WordComparatorActiveTokenData,
  WordComparatorExcludedTokenData,
  WordComparatorInlineAyahText,
} from '../src/components/WordComparatorLab';
import {
  buildWordVersesHighlightSpans,
  WordVersesAyahText,
} from '../src/components/WordVersesModal';
import {
  buildRhymeVersesHighlightSpans,
  RhymeVersesAyahText,
} from '../src/components/RhymeVersesModal';
import {
  buildVerseBreakdownHighlightSpans,
  VerseWordBreakdownAyahText,
} from '../src/components/VerseWordBreakdownModal';
import {
  buildFormOccurrencesSpanHighlightSpans,
  FormOccurrencesAyahText,
} from '../src/labs/wordFrequencies/components/FormOccurrencesModal';
import {
  computeUnifiedWordComparison,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  mapWhitespaceTokens,
  tokenizeAyah,
} from '../src/search';
import {
  evaluateWordBreakdownQuery,
  indexSurahForWordBreakdown,
} from '../src/utils/verseWordBreakdownEngine';
import {
  BASELINE_STANDARD_PROFILE,
  DEFAULT_WORD_RULES,
} from '../src/utils/statisticalStandardsEngine';
import {
  DEFAULT_LEXICAL_OPTIONS,
  resolveEffectiveLexicalOptionsForWordRules,
} from '../src/utils/lexicalFilters';
import { SearchSpanItem } from '../src/labs/wordFrequencies/wordFamilyGrouping';

const engine = getSharedSearchEngine();

function getAyah(surahNumber: number, ayahNumber: number, reading: 'hafs' | 'warsh' = 'hafs') {
  const corpus = engine.getCorpus(reading);
  const surah = corpus.find(s => s.number === surahNumber);
  assert.ok(surah, `Surah ${surahNumber} (${reading}) must exist`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNumber);
  assert.ok(ayah, `Ayah ${surahNumber}:${ayahNumber} (${reading}) must exist`);
  return { surah, ayah };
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
  assert.doesNotMatch(
    html,
    /inline-block[^>]*px-1/i,
    'Rendered output must not wrap matched words in inline-block padded pills'
  );
  const highlightCount = (html.match(/data-testid="exact-search-highlight"/g) ?? []).length;
  assert.equal(highlightCount, 1, 'Entire ayah must render inside a single HighlightedQuranText host');
  assert.ok(
    html.includes(`<span>${rawText}</span>`),
    'Foreground Quranic text must appear as one single unbroken <span> TextNode'
  );
}

test('1. FormOccurrencesModal renders unbroken TextNode with exact sub-word, diacritic, and multi-word phrase spans (zero <mark>)', () => {
  // (a) Word inside longer word: "الله" inside بِٱللَّهِ (2:8)
  const { ayah: baqarah8 } = getAyah(2, 8);
  const subWordMatches = engine.findMatchesInText(baqarah8.textUthmani, 'الله', {
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.ok(subWordMatches.length >= 1);

  const subWordSpanItems: SearchSpanItem[] = subWordMatches.map((m, i) => ({
    spanId: `sub-${i}`,
    surah: 2,
    ayah: 8,
    rawMatchStart: m.rawStart,
    rawMatchEnd: m.rawEnd,
    rawAyahText: baqarah8.textUthmani,
    rawText: baqarah8.textUthmani.slice(m.rawStart, m.rawEnd),
  }));

  const htmlSub = renderToStaticMarkup(
    React.createElement(FormOccurrencesAyahText, {
      ayahText: baqarah8.textUthmani,
      surah: 2,
      ayah: 8,
      isSpanMode: true,
      spansInAyah: subWordSpanItems,
    })
  );
  assertSingleUnbrokenHighlightContainer(htmlSub, baqarah8.textUthmani);
  const subSlices = extractHighlightedTexts(htmlSub, baqarah8.textUthmani);
  assert.ok(subSlices.length >= 1);
  assert.ok(
    subSlices.every(s => !s.startsWith('ب') && s.includes('للَّه')),
    `Sub-word highlight in بِٱللَّهِ must exclude leading بِ and preserve diacritics: got ${JSON.stringify(subSlices)}`
  );

  // (b) Multi-word phrase across waqf mark: "ريب فيه" in 2:2 (لَا رَيْبَ ۛ فِيهِ ۛ)
  const { ayah: baqarah2 } = getAyah(2, 2);
  const phraseMatches = engine.findMatchesInText(baqarah2.textUthmani, 'ريب فيه', {
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(phraseMatches.length, 1);

  const phraseSpanItems: SearchSpanItem[] = phraseMatches.map((m, i) => ({
    spanId: `phr-${i}`,
    surah: 2,
    ayah: 2,
    rawMatchStart: m.rawStart,
    rawMatchEnd: m.rawEnd,
    rawAyahText: baqarah2.textUthmani,
    rawText: baqarah2.textUthmani.slice(m.rawStart, m.rawEnd),
  }));

  const htmlPhrase = renderToStaticMarkup(
    React.createElement(FormOccurrencesAyahText, {
      ayahText: baqarah2.textUthmani,
      surah: 2,
      ayah: 2,
      isSpanMode: true,
      spansInAyah: phraseSpanItems,
    })
  );
  assertSingleUnbrokenHighlightContainer(htmlPhrase, baqarah2.textUthmani);
  const phraseSlices = extractHighlightedTexts(htmlPhrase, baqarah2.textUthmani);
  assert.equal(phraseSlices.length, 1, 'Multi-word phrase must stay a single unbroken span');
  assert.ok(phraseSlices[0].includes('رَيْبَ') && phraseSlices[0].includes('فِيهِ'));
  assert.ok(!phraseSlices[0].includes('ٱلْكِتَٰبُ'), 'Adjacent non-matching words must not be highlighted');

  // (c) Active + excluded span distinction stays unbroken
  const builtMixed = buildFormOccurrencesSpanHighlightSpans(
    baqarah8.textUthmani,
    2,
    8,
    subWordSpanItems,
    sp => sp.spanId === 'sub-0'
  );
  assert.equal(builtMixed[0].termIndex, 1);

  // (d) Word-level mode (isSpanMode: false) also renders unbroken TextNode without <mark>
  const baq2Tokens = tokenizeAyah(baqarah2.textUthmani, 2, 2);
  const raybWord = baq2Tokens.find(
    t => t.wordIndex !== null && baqarah2.textUthmani.slice(t.startOffset, t.endOffset).includes('رَيْبَ')
  );
  const feehWord = baq2Tokens.find(
    t => t.wordIndex !== null && baqarah2.textUthmani.slice(t.startOffset, t.endOffset).includes('فِيهِ')
  );
  assert.ok(raybWord?.wordIndex && feehWord?.wordIndex);
  const htmlWordMode = renderToStaticMarkup(
    React.createElement(FormOccurrencesAyahText, {
      ayahText: baqarah2.textUthmani,
      surah: 2,
      ayah: 2,
      isSpanMode: false,
      activeWordIndices: new Set([raybWord.wordIndex]),
      excludedWordIndices: new Set([feehWord.wordIndex]),
    })
  );
  assertSingleUnbrokenHighlightContainer(htmlWordMode, baqarah2.textUthmani);
  const wordModeSlices = extractHighlightedTexts(htmlWordMode, baqarah2.textUthmani);
  assert.ok(wordModeSlices.some(s => s.includes('رَيْبَ')));
  assert.ok(wordModeSlices.some(s => s.includes('فِيهِ')));
});

test('2. VerseWordBreakdownModal renders unbroken TextNode via HighlightedQuranText for single words and multi-word phrases', () => {
  const { surah } = getAyah(1, 2);
  const index = indexSurahForWordBreakdown(surah.ayahs, {
    searchMode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    profile: BASELINE_STANDARD_PROFILE,
  });

  // Phrase query "الحمد لله" in Al-Fatiha 1:2
  const phraseEval = evaluateWordBreakdownQuery(index, 'الحمد لله', 'exact');
  assert.equal(phraseEval.isValid, true);
  const ayah2Occs = phraseEval.allMatchedOccurrences.filter(o => o.ayahNumber === 2);
  assert.equal(ayah2Occs.length, 1);
  const fatiha2Text = index.ayahTexts.get(2)!;

  const emptySet = new Set<string>();
  const spans = buildVerseBreakdownHighlightSpans(
    fatiha2Text,
    1,
    2,
    ayah2Occs,
    emptySet,
    emptySet,
    emptySet
  );
  assert.equal(spans.length, 1);
  assert.equal(fatiha2Text.slice(spans[0].rawStart, spans[0].rawEnd), 'ٱلْحَمْدُ لِلَّهِ');

  const html = renderToStaticMarkup(
    React.createElement(VerseWordBreakdownAyahText, {
      ayahText: fatiha2Text,
      surahNumber: 1,
      ayahNumber: 2,
      matchedOccs: ayah2Occs,
      excludedIds: emptySet,
      excludedForms: emptySet,
      excludedRaws: emptySet,
    })
  );
  assertSingleUnbrokenHighlightContainer(html, fatiha2Text);
  assert.deepEqual(extractHighlightedTexts(html, fatiha2Text), ['ٱلْحَمْدُ لِلَّهِ']);
  assert.ok(!extractHighlightedTexts(html, fatiha2Text)[0].includes('رَبِّ'), 'Adjacent word must remain unhighlighted');
});

test('3. WordVersesModal renders full unbroken ayah & continuous multi-word phrase highlight across words and spaces', () => {
  const { ayah: fatiha2 } = getAyah(1, 2);
  const effectiveWordRules = DEFAULT_WORD_RULES;
  const effectiveLexicalOptions = resolveEffectiveLexicalOptionsForWordRules(
    DEFAULT_LEXICAL_OPTIONS,
    effectiveWordRules
  );

  // Suppose primary matched word is لِلَّهِ (token index 1) and internal search is phrase "الحمد لله"
  const internalSpans = engine.findMatchesInText(fatiha2.textUthmani, 'الحمد لله', {
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(internalSpans.length, 1);

  const combined = buildWordVersesHighlightSpans({
    ayahRawText: fatiha2.textUthmani,
    matchedTokenIndices: [1],
    internalSpans,
    effectiveWordRules,
    effectiveLexicalOptions,
  });
  // Primary token inside the wider phrase must not fracture [0, 17)
  assert.equal(combined.length, 1);
  assert.equal(
    fatiha2.textUthmani.slice(combined[0].rawStart, combined[0].rawEnd),
    'ٱلْحَمْدُ لِلَّهِ'
  );

  const htmlPhrase = renderToStaticMarkup(
    React.createElement(WordVersesAyahText, {
      ayahRawText: fatiha2.textUthmani,
      matchedTokenIndices: [1],
      internalSpans,
      effectiveWordRules,
      effectiveLexicalOptions,
    })
  );
  assertSingleUnbrokenHighlightContainer(htmlPhrase, fatiha2.textUthmani);
  assert.deepEqual(extractHighlightedTexts(htmlPhrase, fatiha2.textUthmani), ['ٱلْحَمْدُ لِلَّهِ']);

  // Word-inside-word internal search ("الله") inside primary token بِٱللَّهِ (2:8)
  const { ayah: baqarah8 } = getAyah(2, 8);
  const baq8Tokens = mapWhitespaceTokens(baqarah8.textUthmani);
  const billahIdx = baq8Tokens.findIndex(t => t.text.includes('بِٱللَّهِ'));
  assert.ok(billahIdx >= 0);
  const innerSpans = engine.findMatchesInText(baqarah8.textUthmani, 'الله', {
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  const htmlInner = renderToStaticMarkup(
    React.createElement(WordVersesAyahText, {
      ayahRawText: baqarah8.textUthmani,
      matchedTokenIndices: [billahIdx],
      internalSpans: innerSpans,
      effectiveWordRules,
      effectiveLexicalOptions,
    })
  );
  assertSingleUnbrokenHighlightContainer(htmlInner, baqarah8.textUthmani);
  const innerSlices = extractHighlightedTexts(htmlInner, baqarah8.textUthmani);
  assert.ok(innerSlices.some(s => s.includes('للَّهِ') && !s.startsWith('ب')));
});

test('4. RhymeVersesModal preserves unbroken TextNode and highlights multi-word phrases reaching the final rhyme word continuously', () => {
  const { ayah: fatiha2 } = getAyah(1, 2); // ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ
  const internalSpans = engine.findMatchesInText(fatiha2.textUthmani, 'رب العالمين', {
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(internalSpans.length, 1);

  const built = buildRhymeVersesHighlightSpans(fatiha2.textUthmani, internalSpans);
  assert.equal(built.length, 1);
  assert.equal(
    fatiha2.textUthmani.slice(built[0].rawStart, built[0].rawEnd),
    'رَبِّ ٱلْعَٰلَمِينَ'
  );

  const html = renderToStaticMarkup(
    React.createElement(RhymeVersesAyahText, {
      textUthmani: fatiha2.textUthmani,
      internalSpans,
      rhymeLabel: 'ين',
    })
  );
  assertSingleUnbrokenHighlightContainer(html, fatiha2.textUthmani);
  const slices = extractHighlightedTexts(html, fatiha2.textUthmani);
  assert.deepEqual(slices, ['رَبِّ ٱلْعَٰلَمِينَ']);
  assert.ok(!slices[0].includes('ٱلْحَمْدُ'), 'Non-matching prefix words must remain unhighlighted');
});

test('5. WordComparatorLab inline view renders unbroken TextNode with continuous multi-word phrase spans and exact diacritic offsets', () => {
  const fatihaCorpus = engine.getCorpus('hafs').filter(s => s.number === 1);
  const report = computeUnifiedWordComparison(
    fatihaCorpus,
    ['الحمد لله', 'رب العالمين'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const ayah2 = report.matchingAyahs.find(a => a.verseNumber === 2);
  assert.ok(ayah2, 'Fatiha 1:2 must match both phrases');

  const tokens = mapWhitespaceTokens(ayah2.textUthmani);
  const activeTokenMap: Record<number, WordComparatorActiveTokenData> = {};
  ayah2.matchedSlots?.forEach((items, slotIdx) => {
    const queryWord = report.words[slotIdx] || '';
    items.forEach(it => {
      activeTokenMap[it.wordIndex] = {
        slotIndex: slotIdx,
        itemIndex: it.itemIndex ?? 0,
        queryText: it.queryText || queryWord,
        queryWord,
        item: it,
        spans: (it.matchSpans || []).map(sp => ({
          rawStart: sp.rawStart,
          rawEnd: sp.rawEnd,
          term: sp.queryText || queryWord,
          termIndex: slotIdx,
        })),
        entries: [
          {
            slotIndex: slotIdx,
            groupIndex: slotIdx,
            itemIndex: it.itemIndex ?? 0,
            queryText: it.queryText || queryWord,
            queryWord,
            item: it,
            instanceKey: `g${slotIdx}-${it.wordIndex}`,
          },
        ],
        instanceKey: `g${slotIdx}-${it.wordIndex}`,
      };
    });
  });

  const emptyExcluded: Record<number, WordComparatorExcludedTokenData> = {};
  const spans = buildWordComparatorInlineSpans({
    ayah: ayah2,
    tokens,
    activeTokenMap,
    shownExcludedIndices: new Set<number>(),
    sessionOccurrences: report.session?.occurrences,
  });

  assert.equal(spans.length, 2);
  assert.equal(ayah2.textUthmani.slice(spans[0].rawStart, spans[0].rawEnd), 'ٱلْحَمْدُ لِلَّهِ');
  assert.equal(ayah2.textUthmani.slice(spans[1].rawStart, spans[1].rawEnd), 'رَبِّ ٱلْعَٰلَمِينَ');

  const html = renderToStaticMarkup(
    React.createElement(WordComparatorInlineAyahText, {
      ayah: ayah2,
      tokens,
      activeTokenMap,
      excludedTokenMap: emptyExcluded,
      preferredSlot: null,
      sessionOccurrences: report.session?.occurrences,
    })
  );
  assertSingleUnbrokenHighlightContainer(html, ayah2.textUthmani);
  assert.deepEqual(extractHighlightedTexts(html, ayah2.textUthmani), [
    'ٱلْحَمْدُ لِلَّهِ',
    'رَبِّ ٱلْعَٰلَمِينَ',
  ]);
  // Verify the separating space at index 17 between لِلَّهِ and رَبِّ is NOT part of either span
  assert.equal(spans[0].rawEnd, 17);
  assert.equal(spans[1].rawStart, 18);
  assert.equal(ayah2.textUthmani[17], ' ');
});

test('6. Warsh corpus preserves exact UTF-16 highlight offsets and unbroken TextNode across target components', () => {
  // In Warsh numbering, 1:1 is "اِ۬لْحَمْدُ لِلهِ رَبِّ اِ۬لْعَٰلَمِينَ"
  const { ayah: warshFatiha1 } = getAyah(1, 1, 'warsh');
  const phraseSpans = engine.findMatchesInText(warshFatiha1.textUthmani, 'رب العالمين', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.equal(phraseSpans.length, 1);

  const htmlRhyme = renderToStaticMarkup(
    React.createElement(RhymeVersesAyahText, {
      textUthmani: warshFatiha1.textUthmani,
      internalSpans: phraseSpans,
      rhymeLabel: 'ين',
    })
  );
  assertSingleUnbrokenHighlightContainer(htmlRhyme, warshFatiha1.textUthmani);
  const extracted = extractHighlightedTexts(htmlRhyme, warshFatiha1.textUthmani);
  assert.deepEqual(extracted, ['رَبِّ اِ۬لْعَٰلَمِينَ']);
});
