import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildContextualSnippet,
  buildHighlightSegments,
  buildLayeredHighlightSpans,
  computeUnifiedWordComparison,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  mergeHighlightSpans,
  NARROW_HIGHLIGHT_MAX_CSS_WIDTH,
  resolveHighlightBucket,
  resolveNarrowHighlightBg,
  sanitizeHighlightSpan,
} from '../src/search';

const engine = getSharedSearchEngine();

function getAyahText(surahNumber: number, ayahNumber: number, reading: 'hafs' | 'warsh' = 'hafs'): string {
  const corpus = engine.getCorpus(reading);
  const surah = corpus.find(s => s.number === surahNumber);
  assert.ok(surah, `Surah ${surahNumber} must exist in ${reading}`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNumber);
  assert.ok(ayah, `Ayah ${surahNumber}:${ayahNumber} must exist in ${reading}`);
  return ayah.textUthmani;
}

function getHighlightedSlices(
  rawText: string,
  query: string,
  mode: 'orthographic' | 'mushaf_rasm' = 'orthographic',
  mushafRasmRules?: { unifyAlef?: boolean }
) {
  const spans = engine.findMatchesInText(rawText, query, {
    mode,
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    mushafRasmRules,
  });
  const segments = buildHighlightSegments(rawText, spans);
  assert.equal(
    segments.map(s => s.text).join(''),
    rawText,
    `Segments must reconstruct exact raw text for query "${query}"`
  );
  return {
    spans,
    segments,
    highlighted: segments.filter(s => s.isMatch).map(s => s.text),
  };
}

test('1. Whole-word match highlights the full matched word accurately in orthographic and mushaf_rasm modes', () => {
  const fatiha2 = getAyahText(1, 2, 'hafs');
  assert.deepEqual(getHighlightedSlices(fatiha2, 'الحمد', 'orthographic').highlighted, ['ٱلْحَمْدُ']);
  assert.deepEqual(getHighlightedSlices(fatiha2, 'ٱلحمد', 'mushaf_rasm').highlighted, ['ٱلْحَمْدُ']);
  assert.deepEqual(
    getHighlightedSlices(fatiha2, 'الحمد', 'mushaf_rasm', { unifyAlef: true }).highlighted,
    ['ٱلْحَمْدُ']
  );

  const warshFatiha1 = getAyahText(1, 1, 'warsh');
  const warshRes = getHighlightedSlices(warshFatiha1, 'لله', 'orthographic');
  assert.deepEqual(warshRes.highlighted, ['لِلهِ']);
});

test('2. Partial-word matches highlight only exact matched characters without expanding to full word prefixes/suffixes', () => {
  // "الله" in بِٱللَّهِ (2:8) -> must NOT include leading بِ
  const baqarah8 = getAyahText(2, 8, 'hafs');
  const allahInBillah = getHighlightedSlices(baqarah8, 'الله', 'orthographic');
  assert.ok(allahInBillah.highlighted.length >= 1);
  assert.ok(allahInBillah.highlighted.every(s => !s.startsWith('ب') && s.includes('للَّه')));

  // "كتب" in يَكْتُبُونَ (2:79) -> must NOT include leading يَ or trailing ونَ
  const baqarah79 = getAyahText(2, 79, 'hafs');
  const katabaRes = getHighlightedSlices(baqarah79, 'كتب', 'orthographic');
  assert.ok(katabaRes.highlighted.length >= 1);
  assert.ok(katabaRes.highlighted.every(s => !s.startsWith('ي') && !s.endsWith('نَ')));

  // "علم" in ٱلْعِلْمِ or وَعَلَّمْنَٰهُ -> must NOT include prefixes like ٱلْ or وَ
  const baqarah32 = getAyahText(2, 32, 'hafs');
  const ilmRes = getHighlightedSlices(baqarah32, 'علم', 'orthographic');
  assert.ok(ilmRes.highlighted.length >= 1);
  assert.ok(ilmRes.highlighted.some(s => !s.startsWith('ٱل') && s.startsWith('ع')));

  // "الرحمن" in ٱلرَّحْمَٰنِ (1:3) in orthographic and mushaf_rasm modes
  const fatiha3 = getAyahText(1, 3, 'hafs');
  assert.deepEqual(getHighlightedSlices(fatiha3, 'الرحمن', 'orthographic').highlighted, ['ٱلرَّحْمَٰنِ']);
  assert.deepEqual(getHighlightedSlices(fatiha3, 'ٱلرحمن', 'mushaf_rasm').highlighted, ['ٱلرَّحْمَٰنِ']);
  assert.deepEqual(
    getHighlightedSlices(fatiha3, 'الرحمن', 'mushaf_rasm', { unifyAlef: true }).highlighted,
    ['ٱلرَّحْمَٰنِ']
  );

  // Test partial "رحمن" inside ٱلرَّحْمَٰنِ -> excludes leading ٱلْ in orthographic & mushaf_rasm
  const partialRahman = getHighlightedSlices(fatiha3, 'رحمن', 'mushaf_rasm');
  assert.ok(partialRahman.highlighted.length === 1);
  assert.ok(!partialRahman.highlighted[0].startsWith('ٱ'));
  assert.ok(partialRahman.highlighted[0].startsWith('ر'));
});

test('3. Single-letter matches highlight only that letter (+ own harakat) without adjacent hamza or dagger alif', () => {
  // Single "م" in مُّحَمَّدٌ (48:29) -> two separate matches (both م letters), NOT entire word and NOT دٌ
  const fath29 = getAyahText(48, 29, 'hafs');
  const muhammadWord = fath29.split(/\s+/).find(w => w.includes('مُّحَمَّد')) || fath29;
  const meemInMuhammad = getHighlightedSlices(muhammadWord, 'م', 'orthographic');
  assert.equal(meemInMuhammad.highlighted.length, 2, 'Both م letters inside مُّحَمَّدٌ should highlight independently');
  assert.ok(meemInMuhammad.highlighted.every(h => !h.includes('ح') && !h.includes('د')));

  // Single "م" in مَٰلِكِ (1:4) -> must highlight مَ only, NOT dagger alif \u0670
  const fatiha4 = getAyahText(1, 4, 'hafs');
  const malikWord = fatiha4.split(/\s+/)[0];
  const meemInMalik = getHighlightedSlices(malikWord, 'م', 'orthographic');
  assert.equal(meemInMalik.highlighted.length, 1);
  assert.ok(!meemInMalik.highlighted[0].includes('\u0670'), 'Must not swallow dagger alif \\u0670');
  assert.ok(!meemInMalik.highlighted[0].includes('ل'), 'Must not swallow following letter ل');

  // Single "ب" in بِـَٔايَٰتِنَا (2:39) -> must highlight بِ without adjacent hamza ـَٔ
  const baqarah39 = getAyahText(2, 39, 'hafs');
  const biAyatinaWord = baqarah39.split(/\s+/).find(w => w.includes('بِـَٔايَ'))!;
  assert.ok(biAyatinaWord);
  const baaRes = getHighlightedSlices(biAyatinaWord, 'ب', 'orthographic');
  assert.equal(baaRes.highlighted.length, 1);
  assert.equal(baaRes.highlighted[0], 'بِ');
});

test('4. Diacritics, waqf marks, and tatweel boundaries are handled cleanly by sanitizeHighlightSpan', () => {
  const rawWithWaqf = 'ٱلْحَمْدُ ۚ لِلَّهِ';
  const sanitized = sanitizeHighlightSpan(rawWithWaqf, 0, rawWithWaqf.indexOf('ۚ') + 1);
  assert.ok(sanitized);
  assert.equal(rawWithWaqf.slice(sanitized.rawStart, sanitized.rawEnd), 'ٱلْحَمْدُ');

  // Trailing tatweel preceding unmatched \u0654 must be excluded
  const word = 'بِـَٔايَٰتِنَا';
  const spanBaa = sanitizeHighlightSpan(word, 0, 3); // includes 'ب' + kasra + tatweel before \u0654
  assert.ok(spanBaa);
  assert.equal(word.slice(spanBaa.rawStart, spanBaa.rawEnd), 'بِ');
});

test('5. Length-changing normalizations and Mushaf Rasm produce exact span boundaries', () => {
  // دَاوُۥدَ vs داود / داوود in orthographic & mushaf_rasm
  const baqarah251 = getAyahText(2, 251, 'hafs');
  const dawoodRes = getHighlightedSlices(baqarah251, 'داود', 'orthographic');
  assert.ok(dawoodRes.highlighted.some(h => h.includes('دَاوُۥد')));

  // ٱلصَّلَوٰةَ vs ٱلصلوة / الصلوة (Rasm mapping)
  const baqarah43 = getAyahText(2, 43, 'hafs');
  assert.deepEqual(getHighlightedSlices(baqarah43, 'ٱلصلوة', 'mushaf_rasm').highlighted, ['ٱلصَّلَوٰةَ']);
  assert.deepEqual(
    getHighlightedSlices(baqarah43, 'الصلوة', 'mushaf_rasm', { unifyAlef: true }).highlighted,
    ['ٱلصَّلَوٰةَ']
  );

  // ٱلَّيْلِ (double-lam elision / Al-shamsiyya) vs الليل
  const baqarah164 = getAyahText(2, 164, 'hafs');
  const laylRes = getHighlightedSlices(baqarah164, 'الليل', 'orthographic');
  assert.ok(laylRes.highlighted.some(h => h.includes('ٱلَّيْلِ') || h.includes('وَٱلَّيْلِ') === false));
  assert.ok(laylRes.highlighted.every(h => !h.startsWith('وَ')));
});

test('6. Multi-word phrases highlight only the phrase tokens in exact order', () => {
  const fatiha2 = getAyahText(1, 2, 'hafs');
  const phraseOrtho = getHighlightedSlices(fatiha2, 'الحمد لله', 'orthographic');
  assert.deepEqual(phraseOrtho.highlighted, ['ٱلْحَمْدُ لِلَّهِ']);

  const phraseRasmStrict = getHighlightedSlices(fatiha2, 'ٱلحمد لله', 'mushaf_rasm');
  assert.deepEqual(phraseRasmStrict.highlighted, ['ٱلْحَمْدُ لِلَّهِ']);

  const phraseRasmUnifiedAlef = getHighlightedSlices(fatiha2, 'الحمد لله', 'mushaf_rasm', { unifyAlef: true });
  assert.deepEqual(phraseRasmUnifiedAlef.highlighted, ['ٱلْحَمْدُ لِلَّهِ']);

  // Cross-waqf phrase in real Quran ayah (2:2 ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ)
  const baqarah2 = getAyahText(2, 2, 'hafs');
  const waqfPhrase = getHighlightedSlices(baqarah2, 'ريب فيه', 'orthographic');
  assert.ok(waqfPhrase.highlighted.length === 1);
  assert.ok(waqfPhrase.highlighted[0].includes('رَيْبَ'));
  assert.ok(waqfPhrase.highlighted[0].includes('فِيهِ'));
});

test('7. Multi-term "/" queries merge overlaps, preserve separate term colors, and feed sidebar snippets & word comparator accurately', () => {
  // Overlapping and distinct terms inside same ayah
  const fatiha1 = getAyahText(1, 1, 'hafs');
  const multiTerm = getHighlightedSlices(fatiha1, 'الرحمن / الرحيم / رحم', 'orthographic');
  assert.ok(multiTerm.segments.some(s => s.isMatch && s.text.includes('ٱلرَّحْمَٰنِ')));
  assert.ok(multiTerm.segments.some(s => s.isMatch && s.text.includes('ٱلرَّحِيمِ')));
  assert.equal(multiTerm.segments.map(s => s.text).join(''), fatiha1);

  // Merge check for overlapping spans in same word
  const merged = mergeHighlightSpans('مُحَمَّدٌ', [
    { rawStart: 0, rawEnd: 4, term: 'محم', termIndex: 0 },
    { rawStart: 2, rawEnd: 6, term: 'حمد', termIndex: 1 },
  ]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].termIndices, [0, 1]);

  // Sidebar grouping + contextual snippet keeps full surfaceForm header & exact substring highlightSpan
  const searchRes = engine.search('الله', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  const grouped = groupAndClassifyMatches({
    matches: searchRes.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
  });
  const billahGroup = grouped.forms.find(f => f.surfaceForm.includes('بِٱللَّهِ'));
  assert.ok(billahGroup, 'Expected بِٱللَّهِ group when searching الله in Surah 2');
  const occ = billahGroup.occurrences[0];
  const snippet = buildContextualSnippet(
    occ.provenance.rawAyahText,
    occ.tokenSpanStart,
    occ.tokenSpanEnd,
    3,
    {
      rawMatchStart: occ.provenance.rawMatchStart,
      rawMatchEnd: occ.provenance.rawMatchEnd,
      termIndex: occ.termIndex,
      queryTerm: occ.queryTerm,
    }
  );
  assert.ok(snippet.matchedText.startsWith('بِ'), 'Contextual snippet keeps whole word context');
  assert.equal(snippet.highlightSpans.length, 1);
  const highlightedInsideSnippet = snippet.matchedText.slice(
    snippet.highlightSpans[0].rawStart,
    snippet.highlightSpans[0].rawEnd
  );
  assert.ok(!highlightedInsideSnippet.startsWith('ب'), 'Highlighted slice inside snippet must exclude leading بِ');
  assert.ok(highlightedInsideSnippet.includes('للَّهِ'));

  // WordComparator unified comparison attaches matchSpans including multiple hits inside one word (م in مُحَمَّدٌ)
  const fathCorpus = engine.getCorpus('hafs').filter(s => s.number === 48);
  const report = computeUnifiedWordComparison(
    fathCorpus,
    ['م'],
    'orthographic',
    DEFAULT_ORTHOGRAPHIC_RULES
  );
  const ayah29 = report.matchingAyahs.find(a => a.verseNumber === 29);
  assert.ok(ayah29 && ayah29.matchedSlots);
  const muhammadItem = ayah29.matchedSlots[0].find(it => it.tokenRaw.includes('مُّحَمَّد'));
  assert.ok(muhammadItem, 'Expected مُحَمَّد item in 48:29');
  assert.ok(muhammadItem.matchSpans && muhammadItem.matchSpans.length === 2, 'Expected both م spans in مُحَمَّد');
  const [span0, span1] = muhammadItem.matchSpans;
  assert.notEqual(span0.rawStart, span1.rawStart, 'Expected distinct rawStart for both م spans');
  assert.notEqual(span0.rawEnd, span1.rawEnd, 'Expected distinct rawEnd for both م spans');
  assert.ok(span0.rawEnd <= span1.rawStart, 'Expected ordered non-overlapping م spans in مُحَمَّد');
  const slice0 = ayah29.textUthmani.slice(span0.rawStart, span0.rawEnd);
  const slice1 = ayah29.textUthmani.slice(span1.rawStart, span1.rawEnd);
  assert.ok(slice0.length > 0 && muhammadItem.tokenRaw.includes(slice0), 'Expected first م span within tokenRaw');
  assert.ok(slice1.length > 0 && muhammadItem.tokenRaw.includes(slice1), 'Expected second م span within tokenRaw');
});

test('8. Shared HighlightedQuranText component and all search UI views enforce unbroken TextNode + separated Range.getClientRects() background layer without CSS.highlights', () => {
  const sharedSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/search/HighlightedQuranText.tsx'),
    'utf8'
  );
  assert.match(sharedSource, /buildHighlightSegments/);
  assert.match(sharedSource, /buildLayeredHighlightSpans/);
  assert.match(sharedSource, /computeFallbackClientRects/);
  assert.match(sharedSource, /subscribeHighlightLayoutChange/);
  assert.match(sharedSource, /exact-search-highlight/);
  assert.match(sharedSource, /zIndex:\s*-1/);
  const codeWithoutComments = sharedSource
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(
    codeWithoutComments,
    /<mark[\s>]/,
    'HighlightedQuranText must never split Quranic text with <mark> elements'
  );
  assert.doesNotMatch(
    codeWithoutComments,
    /CSS\.highlights|setInstanceHighlights|supportsCssCustomHighlightApi/,
    'HighlightedQuranText must not use CSS.highlights for Quranic text rendering'
  );

  const highlightHelperSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/search/highlightSpans.ts'),
    'utf8'
  );
  assert.doesNotMatch(
    highlightHelperSource,
    /\bpx-|\bmx-|\binline-block\b|\bborder-/,
    'Inline highlight palette must not use horizontal padding, margin, inline-block, or borders that break Arabic joining'
  );

  const uiConsumers = [
    'src/components/QuranReader.tsx',
    'src/components/search/SearchResultsSidebarPanel.tsx',
    'src/components/WordComparatorLab.tsx',
    'src/components/LexicalSurahSimulator.tsx',
    'src/components/QuranicPositionExplorer.tsx',
    'src/components/DiacriticsLab.tsx',
    'src/components/WordVersesModal.tsx',
    'src/components/RhymeVersesModal.tsx',
    'src/components/VerseWordBreakdownModal.tsx',
    'src/labs/wordFrequencies/components/FormOccurrencesModal.tsx',
  ];

  for (const relPath of uiConsumers) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.match(
      src,
      /HighlightedQuranText/,
      `${relPath} must use the shared HighlightedQuranText component for exact search highlighting`
    );
  }

  const batch1Targets = [
    'src/labs/wordFrequencies/components/FormOccurrencesModal.tsx',
    'src/components/VerseWordBreakdownModal.tsx',
    'src/components/WordVersesModal.tsx',
    'src/components/RhymeVersesModal.tsx',
    'src/components/WordComparatorLab.tsx',
  ];
  for (const relPath of batch1Targets) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    const stripped = src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(
      stripped,
      /<mark[\s>]/,
      `${relPath} must not split Quranic text with <mark> elements`
    );
  }
});

test('9. buildLayeredHighlightSpans preserves overlapping "/" term colors and exact Hafs/Warsh ligature UTF-16 ranges', () => {
  const rahmanWord = 'ٱلرَّحْمَٰنِ';
  const spansA = engine.findMatchesInText(rahmanWord, 'الرحمن / رحم', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  const layeredA = buildLayeredHighlightSpans(rahmanWord, spansA);
  assert.equal(layeredA.length, 3, 'Outer term + inner term + outer tail must stay distinct');
  assert.deepEqual(
    layeredA.map(s => ({ start: s.start, end: s.end, termIndex: s.termIndex })),
    [
      { start: 0, end: 2, termIndex: 0 },
      { start: 2, end: 10, termIndex: 1 },
      { start: 10, end: 12, termIndex: 0 },
    ]
  );

  // Reverse term order must still preserve inner narrower span color
  const spansB = engine.findMatchesInText(rahmanWord, 'رحم/الرحمن', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  const layeredB = buildLayeredHighlightSpans(rahmanWord, spansB);
  assert.deepEqual(
    layeredB.map(s => ({ start: s.start, end: s.end, termIndex: s.termIndex })),
    [
      { start: 0, end: 2, termIndex: 1 },
      { start: 2, end: 10, termIndex: 0 },
      { start: 10, end: 12, termIndex: 1 },
    ]
  );

  // Required Hafs & Warsh ligature cases produce exact sub-word UTF-16 slices
  const ligatureChecks: Array<{
    reading: 'hafs' | 'warsh';
    text: string;
    query: string;
    expectedSlices: string[];
  }> = [
    { reading: 'hafs', text: 'ٱللَّهِ', query: 'ال', expectedSlices: ['ٱل'] },
    { reading: 'hafs', text: 'لِلَّهِ', query: 'ل', expectedSlices: ['لِلَّ'] },
    { reading: 'hafs', text: 'بِٱللَّهِ', query: 'بال', expectedSlices: ['بِٱل'] },
    { reading: 'hafs', text: 'بِـَٔايَٰتِنَآ', query: 'ب', expectedSlices: ['بِ'] },
    { reading: 'hafs', text: 'عَلَىٰ', query: 'ل', expectedSlices: ['لَ'] },
    { reading: 'hafs', text: 'يُؤْمِنُونَ', query: 'ي', expectedSlices: ['يُ'] },
    { reading: 'hafs', text: 'ٱلرَّحْمَٰنِ', query: 'حم', expectedSlices: ['حْمَٰ'] },
    { reading: 'warsh', text: 'عَلَىٰ', query: 'ع', expectedSlices: ['عَ'] },
    { reading: 'warsh', text: 'فِے', query: 'ف', expectedSlices: ['فِ'] },
    { reading: 'warsh', text: 'بِسْمِ', query: 'ب', expectedSlices: ['بِ'] },
    { reading: 'warsh', text: 'اَ۬لرَّحْمَٰنِ', query: 'رحم', expectedSlices: ['رَّحْمَٰ'] },
  ];

  for (const c of ligatureChecks) {
    const spans = engine.findMatchesInText(c.text, c.query, {
      mode: 'orthographic',
      reading: c.reading,
      orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    });
    const layered = buildLayeredHighlightSpans(c.text, spans);
    assert.deepEqual(
      layered.map(s => c.text.slice(s.start, s.end)),
      c.expectedSlices,
      `Failed sub-word range for ${c.reading} "${c.query}" in "${c.text}"`
    );
  }

  // Middle ligature letter span [2, 5) ("لَّ") inside "لِلَّهِ" stays exact and non-empty
  const middleLam = buildLayeredHighlightSpans('لِلَّهِ', [
    { rawStart: 2, rawEnd: 5, term: 'ل', termIndex: 0 },
  ]);
  assert.deepEqual(
    middleLam.map(s => ({ start: s.start, end: s.end, slice: 'لِلَّهِ'.slice(s.start, s.end) })),
    [{ start: 2, end: 5, slice: 'لَّ' }]
  );

  // Bucket resolver checks static and custom Tailwind arbitrary classes cleanly
  assert.equal(resolveHighlightBucket(undefined, 0).bucketName, 'quran-hl-0');
  assert.equal(resolveHighlightBucket('bg-[#B8935F]/15 text-inherit', 0).bucketName, 'quran-hl-muted');
  assert.equal(resolveHighlightBucket('bg-emerald-300/70', 0).bucketName, 'quran-hl-emerald');
});

test('10. Narrow highlight rects (<= 4 CSS px) boost contrast and remove border-radius without altering geometry', () => {
  assert.equal(NARROW_HIGHLIGHT_MAX_CSS_WIDTH, 4);

  const primary = resolveHighlightBucket(undefined, 0);
  const narrowLight = resolveNarrowHighlightBg(primary, false);
  const narrowDark = resolveNarrowHighlightBg(primary, true);

  assert.notEqual(narrowLight, primary.lightBg);
  assert.notEqual(narrowDark, primary.darkBg);

  const alphaLight = Number(narrowLight.match(/,\s*([0-9.]+)\s*\)$/)?.[1]);
  const alphaDark = Number(narrowDark.match(/,\s*([0-9.]+)\s*\)$/)?.[1]);
  assert.ok(alphaLight >= 0.6 && alphaLight <= 0.7, `Light narrow alpha ${alphaLight} should be in [0.60, 0.70]`);
  assert.ok(alphaDark >= 0.6 && alphaDark <= 0.7, `Dark narrow alpha ${alphaDark} should be in [0.60, 0.70]`);

  // Custom class buckets also boost alpha within [0.60, 0.70]
  const custom = resolveHighlightBucket('bg-[#1A5C5C]/25 dark:bg-[#2B7470]/30', 1);
  const customNarrowLight = resolveNarrowHighlightBg(custom, false);
  const customAlpha = Number(customNarrowLight.match(/,\s*([0-9.]+)\s*\)$/)?.[1]);
  assert.ok(customAlpha >= 0.6 && customAlpha <= 0.7);

  // HighlightedQuranText enforces 0px borderRadius for <= 4 CSS px and preserves 2px for wider rects
  const sharedSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/search/HighlightedQuranText.tsx'),
    'utf8'
  );
  assert.match(sharedSource, /NARROW_HIGHLIGHT_MAX_CSS_WIDTH/);
  assert.match(sharedSource, /resolveNarrowHighlightBg/);
  assert.match(sharedSource, /borderRadius:\s*rect\.width\s*<=\s*NARROW_HIGHLIGHT_MAX_CSS_WIDTH\s*\?\s*'0px'\s*:\s*'2px'/);
});


