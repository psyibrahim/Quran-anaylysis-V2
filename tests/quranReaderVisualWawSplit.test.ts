import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import quranCorpusData from '../src/data/quranCorpus.json';
import madaniCorpusData from '../src/data/madani/quranCorpus_madani.json';
import { QuranSurahCorpus, analyzeWawToken } from '../src/utils/statisticalStandardsEngine';
import { transformQuranTextForDisplay } from '../src/utils/dotlessDisplay';
import {
  WAW_VISUAL_SPLIT_STORAGE_KEY,
  buildWawVisualChunks,
  computeRawWawPrefixRanges,
  loadWawVisualSplitPreference,
  mapWawPrefixRangesToDisplay,
  saveWawVisualSplitPreference,
} from '../src/utils/wawVisualSplit';
import { HighlightedQuranText } from '../src/components/search/HighlightedQuranText';

const hafsCorpus = quranCorpusData as QuranSurahCorpus[];
const warshCorpus = madaniCorpusData as QuranSurahCorpus[];

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]+>/g, '');
}

test('Visual Waw Split: Mandatory Hafs & Warsh examples split ONLY detached initial Waw verbatim', () => {
  const mustSplit: Array<[string, string, string]> = [
    ['وَمَا', 'وَ', 'مَا'],
    ['وَوَلَدًا', 'وَ', 'وَلَدًا'],
    ['وَوَلَدًۭا', 'وَ', 'وَلَدًۭا'],
    ['وَوَالِدٍۢ', 'وَ', 'وَالِدٍۢ'],
    ['وَٱلْوَٰلِدَٰتُ', 'وَ', 'ٱلْوَٰلِدَٰتُ'],
    ['وَالْوَٰلِدَٰتُ', 'وَ', 'الْوَٰلِدَٰتُ'],
    ['وَٱلشَّمْسِ', 'وَ', 'ٱلشَّمْسِ'],
    ['وَالشَّمْسِ', 'وَ', 'الشَّمْسِ'],
    ['وَّكَانُوا۟', 'وَّ', 'كَانُوا۟'],
    ['وَّنَصَرُوٓا۟', 'وَّ', 'نَصَرُوٓا۟'],
    ['وَبِٱلْوَٰلِدَيْنِ', 'وَ', 'بِٱلْوَٰلِدَيْنِ'],
    ['وَبِالْوَٰلِدَيْنِ', 'وَ', 'بِالْوَٰلِدَيْنِ'],
    ['وَلْيَكْتُب', 'وَ', 'لْيَكْتُب'],
    ['وَسْـَٔلْ', 'وَ', 'سْـَٔلْ'],
    ['وَانظُرِ', 'وَ', 'انظُرِ'],
    ['وَامُرْ', 'وَ', 'امُرْ'],
    ['وَقُولُوا۟', 'وَ', 'قُولُوا۟'],
    ['وَقُولُواْ', 'وَ', 'قُولُواْ'],
  ];

  for (const [word, expectedPrefix, expectedRemainder] of mustSplit) {
    const ranges = computeRawWawPrefixRanges(word);
    assert.equal(ranges.length, 1, `Expected 1 visual split range for "${word}"`);
    const chunks = buildWawVisualChunks(word, ranges);
    assert.equal(chunks.length, 2, `Expected 2 chunks for "${word}"`);
    assert.equal(chunks[0].isWawPrefix, true);
    assert.equal(chunks[0].text, expectedPrefix);
    assert.equal(chunks[1].isWawPrefix, false);
    assert.equal(chunks[1].text, expectedRemainder);
    assert.equal(chunks.map(c => c.text).join(''), word, `Verbatim invariant failed for "${word}"`);
  }

  // Root-waw words MUST stay 100% intact
  const mustStayIntact = [
    'وَلَدًۭا',
    'وَلَدٌۭ',
    'وَلَدَ',
    'وَٰلِدَةٌۢ',
    'وَجْهُ',
    'وَجْهِكَ',
    'وَعْدَهُۥٓ',
    'وَعَدَ',
    'وُۥرِىَ',
    'وُۥرِيَ',
    'وَّلِيّٖ',
    'وَلَّوْا۟',
    'وَدَّ',
  ];

  for (const word of mustStayIntact) {
    const ranges = computeRawWawPrefixRanges(word);
    assert.equal(ranges.length, 0, `Root-waw "${word}" must NOT be visually split`);
    const chunks = buildWawVisualChunks(word, ranges);
    assert.equal(chunks.length, 1);
    assert.equal(chunks[0].isWawPrefix, false);
    assert.equal(chunks[0].text, word);
  }
});

test('Visual Waw Split: Full-corpus verbatim fidelity across Hafs & Warsh (vocalized, stripped tashkeel, and dotless display)', () => {
  for (const [label, corpus, expectedDetached] of [
    ['Hafs', hafsCorpus, 8483],
    ['Warsh', warshCorpus, 8457],
  ] as const) {
    let totalVisualPrefixes = 0;

    for (const s of corpus) {
      for (const a of s.ayahs) {
        const raw = a.textUthmani || '';
        const rawRanges = computeRawWawPrefixRanges(raw);
        totalVisualPrefixes += rawRanges.length;

        // 1. Raw vocalized text exact verbatim reconstruction
        const rawChunks = buildWawVisualChunks(raw, rawRanges);
        assert.equal(
          rawChunks.map(c => c.text).join(''),
          raw,
          `${label} ${s.number}:${a.numberInSurah} raw verbatim mismatch`
        );

        // Ensure every range strictly matches analyzeWawToken
        for (const r of rawRanges) {
          const wStart = raw.lastIndexOf(' ', r.start - 1) + 1;
          const nextSpace = raw.indexOf(' ', r.start);
          const wEnd = nextSpace === -1 ? raw.length : nextSpace;
          const token = raw.slice(wStart, wEnd);
          const analysis = analyzeWawToken(token);
          assert.equal(analysis.wawPrefix, true);
          assert.equal(raw.slice(r.start, r.end), analysis.segments[0]);
        }

        // 2. Stripped tashkeel transform verbatim reconstruction
        const stripped = transformQuranTextForDisplay(raw, { removeDots: false, stripTashkeel: true });
        const strippedRanges = mapWawPrefixRangesToDisplay(rawRanges, stripped.text.length, stripped.mapSpan);
        const strippedChunks = buildWawVisualChunks(stripped.text, strippedRanges);
        assert.equal(
          strippedChunks.map(c => c.text).join(''),
          stripped.text,
          `${label} ${s.number}:${a.numberInSurah} stripped verbatim mismatch`
        );

        // 3. Dotless display transform verbatim reconstruction
        const dotless = transformQuranTextForDisplay(raw, { removeDots: true, stripTashkeel: false });
        const dotlessRanges = mapWawPrefixRangesToDisplay(rawRanges, dotless.text.length, dotless.mapSpan);
        const dotlessChunks = buildWawVisualChunks(dotless.text, dotlessRanges);
        assert.equal(
          dotlessChunks.map(c => c.text).join(''),
          dotless.text,
          `${label} ${s.number}:${a.numberInSurah} dotless verbatim mismatch`
        );
      }
    }

    assert.equal(
      totalVisualPrefixes,
      expectedDetached,
      `${label} total visual waw-prefix spans must equal exact analyzeWawToken split count`
    );
  }
});

test('Visual Waw Split: HighlightedQuranText preserves exact textContent and match spans when toggled ON/OFF', () => {
  const sampleAyah = 'وَمَا خَلَقَ ٱلذَّكَرَ وَٱلْأُنثَىٰ وَوَلَدًۭا وَلَدَ';
  const rawRanges = computeRawWawPrefixRanges(sampleAyah);
  assert.equal(rawRanges.length, 3, 'Expected وَمَا, وَٱلْأُنثَىٰ, وَوَلَدًۭا (NOT وَلَدَ) to split');

  const spans = [{ rawStart: 0, rawEnd: 5, termIndex: 0 }]; // وَمَا

  const htmlOff = renderToStaticMarkup(
    React.createElement(HighlightedQuranText, {
      text: sampleAyah,
      spans,
    })
  );
  const htmlOn = renderToStaticMarkup(
    React.createElement(HighlightedQuranText, {
      text: sampleAyah,
      spans,
      wawPrefixRanges: rawRanges,
    })
  );

  // OFF mode has zero data-waw-prefix spans; ON mode has exactly 3
  assert.equal((htmlOff.match(/data-waw-prefix="true"/g) || []).length, 0);
  assert.equal((htmlOn.match(/data-waw-prefix="true"/g) || []).length, 3);

  // Plain rendered textContent is byte-for-byte IDENTICAL to the original ayah in both modes
  assert.equal(stripHtmlTags(htmlOff), sampleAyah);
  assert.equal(stripHtmlTags(htmlOn), sampleAyah);

  // Search highlight metadata stays identical
  const matchSpanOff = htmlOff.match(/data-match-spans="([^"]+)"/)?.[1];
  const matchSpanOn = htmlOn.match(/data-match-spans="([^"]+)"/)?.[1];
  assert.equal(matchSpanOff, '0-5:0');
  assert.equal(matchSpanOn, '0-5:0');
});

test('Visual Waw Split: Preference storage defaults to false and persists toggle state cleanly', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  assert.equal(loadWawVisualSplitPreference(mockStorage), false);
  saveWawVisualSplitPreference(true, mockStorage);
  assert.equal(map.get(WAW_VISUAL_SPLIT_STORAGE_KEY), 'true');
  assert.equal(loadWawVisualSplitPreference(mockStorage), true);
  saveWawVisualSplitPreference(false, mockStorage);
  assert.equal(map.get(WAW_VISUAL_SPLIT_STORAGE_KEY), 'false');
  assert.equal(loadWawVisualSplitPreference(mockStorage), false);
});
