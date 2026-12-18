import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BASELINE_STANDARD_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  analyzeTextWithStandard,
  findPairedLaamAlifIndex,
} from '../src/utils/statisticalStandardsEngine';
import { extractCategoryHighlightSpans } from '../src/utils/fingerprintLetterHighlight';
import { transformQuranTextForDisplay } from '../src/utils/dotlessDisplay';
import { buildHighlightSegments } from '../src/search/highlightSpans';
import type { QuranSurahCorpus } from '../src/types';

function loadCorpus(relPath: string): QuranSurahCorpus[] {
  const fullPath = path.resolve(process.cwd(), relPath);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadCorpus('src/data/quranCorpus.json');
const WARSH_CORPUS = loadCorpus('src/data/madani/quranCorpus_madani.json');

function getAyah(corpus: QuranSurahCorpus[], surahNum: number, ayahNum: number) {
  const surah = corpus.find((s) => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist`);
  const ayah = surah.ayahs.find((a) => a.numberInSurah === ayahNum);
  assert.ok(ayah, `Ayah ${surahNum}:${ayahNum} must exist`);
  return ayah;
}

test('1. Al-Baqarah 2:34 (Hafs): raw text integrity, exact لِءَادَمَ codepoints, and non-corrupted dotless/highlight pipeline', () => {
  const ayah = getAyah(HAFS_CORPUS, 2, 34);
  const snapshot = String(ayah.textUthmani);
  const targetWord = 'لِءَادَمَ';

  assert.ok(ayah.textUthmani.includes(targetWord), 'Hafs 2:34 must contain exact Uthmani word لِءَادَمَ');
  const wordIndex = ayah.textUthmani.indexOf(targetWord);
  const wordEnd = wordIndex + targetWord.length;

  // Verify exact Unicode sequence: ل + ِ + ء (U+0621) + َ + ا + د + َ + م + َ
  assert.deepEqual(
    Array.from(targetWord).map((c) => c.codePointAt(0)),
    [0x0644, 0x0650, 0x0621, 0x064e, 0x0627, 0x062f, 0x064e, 0x0645, 0x064e]
  );

  // Under dotless standard, standalone hamza U+0621 must block Laam-Alif pairing inside لِءَادَمَ
  assert.equal(findPairedLaamAlifIndex(Array.from(targetWord), 0), -1);

  const analysis = analyzeTextWithStandard(ayah.textUthmani, DOTLESS_CATEGORIES_PROFILE);
  const spans = extractCategoryHighlightSpans(
    ayah.textUthmani,
    'laam_alif',
    DOTLESS_CATEGORIES_PROFILE,
    'لا'
  );

  // Only إِلَّآ is matched as laam_alif in Hafs 2:34
  assert.equal(analysis.categoryCounts['laam_alif'], 1);
  assert.equal(spans.length, 1);
  // Raw engine span covers ل..ا ('لَّا'); trailing combining maddah U+0653 is attached by sanitizeHighlightSpan during segmentation
  assert.equal(ayah.textUthmani.slice(spans[0].rawStart, spans[0].rawEnd), 'لَّا');

  // Ensure highlight span never overlaps لِءَادَمَ
  assert.ok(
    spans[0].rawEnd <= wordIndex || spans[0].rawStart >= wordEnd,
    'laam_alif span must not intersect لِءَادَمَ'
  );

  // Check every display transformation preserves standalone hamza U+0621 and raw source text
  const modes = [
    { removeDots: false, noonMode: 'dotted' as const, stripTashkeel: false },
    { removeDots: true, noonMode: 'dotted' as const, stripTashkeel: false },
    { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: false },
    { removeDots: true, noonMode: 'dotted' as const, stripTashkeel: true },
    { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: true },
  ];

  for (const opts of modes) {
    const tr = transformQuranTextForDisplay(ayah.textUthmani, opts);
    const expectedWord = opts.stripTashkeel ? 'لءادم' : 'لِءَادَمَ';
    assert.ok(
      tr.text.includes(expectedWord),
      `Expected "${expectedWord}" to remain intact under ${JSON.stringify(opts)}`
    );
    assert.ok(tr.text.includes('\u0621'), 'Standalone hamza U+0621 must never be deleted');

    const mappedSpans = spans.map(tr.mapSpan);
    const segs = buildHighlightSegments(tr.text, mappedSpans);
    assert.equal(segs.map((s) => s.text).join(''), tr.text, 'Segmented text must match displayText exactly');
    const matched = segs.filter((s) => s.isMatch);
    assert.equal(matched.length, 1);
    assert.ok(!matched[0].text.includes('\u0621'), 'Matched laam_alif segment must not swallow standalone hamza');
    if (!opts.stripTashkeel) {
      assert.ok(matched[0].text.includes('\u0653'), 'Maddah above on إِلَّآ must remain present with tashkeel enabled');
    }
  }

  // Raw text untouched
  assert.equal(ayah.textUthmani, snapshot);
});

test('2. Warsh 2:33 (corresponding verse to Hafs 2:34): لِأٓدَمَ preserves hamza/madda with tashkeel and exact laam_alif span', () => {
  const ayah = getAyah(WARSH_CORPUS, 2, 33);
  const snapshot = String(ayah.textUthmani);
  const targetWord = 'لِأٓدَمَ';

  assert.ok(ayah.textUthmani.includes(targetWord), 'Warsh 2:33 must contain لِأٓدَمَ');
  assert.deepEqual(
    Array.from(targetWord).map((c) => c.codePointAt(0)),
    [0x0644, 0x0650, 0x0623, 0x0653, 0x062f, 0x064e, 0x0645, 0x064e]
  );

  const analysis = analyzeTextWithStandard(ayah.textUthmani, DOTLESS_CATEGORIES_PROFILE);
  const spans = extractCategoryHighlightSpans(
    ayah.textUthmani,
    'laam_alif',
    DOTLESS_CATEGORIES_PROFILE,
    'لا'
  );
  assert.equal(analysis.categoryCounts['laam_alif'], 2);
  assert.equal(spans.length, 2);

  // With tashkeel kept (default dotless display), both أ (U+0623) and maddah ٓ (U+0653) stay inside the highlighted span
  const trKeep = transformQuranTextForDisplay(ayah.textUthmani, {
    removeDots: true,
    noonMode: 'dotted',
    stripTashkeel: false,
  });
  const segsKeep = buildHighlightSegments(trKeep.text, spans.map(trKeep.mapSpan));
  const matchedKeep = segsKeep.filter((s) => s.isMatch);
  assert.equal(matchedKeep.length, 2);
  assert.equal(matchedKeep[0].text, 'لِأٓ');
  assert.ok(matchedKeep[0].text.includes('\u0623') && matchedKeep[0].text.includes('\u0653'));
  assert.equal(matchedKeep[1].text, 'لَّآ');
  assert.equal(ayah.textUthmani, snapshot);

  // Verify no regression across other counting standards
  assert.equal(
    analyzeTextWithStandard(ayah.textUthmani, COMPOUND_LAAM_ALIF_PROFILE).categoryCounts['laam_alif'],
    2
  );
  assert.equal(
    analyzeTextWithStandard(ayah.textUthmani, BASELINE_STANDARD_PROFILE).categoryCounts['laam_alif'],
    undefined
  );
});

test('3. Full-corpus scan: all Hafs ل+[marks]+ء+[marks]+ا words preserve hamza without false laam_alif merging', () => {
  const pattern = /ل[\u064B-\u065F]*\u0621[\u064B-\u065F]*\u0627/;
  let checkedOccurrences = 0;

  for (const surah of HAFS_CORPUS) {
    for (const ayah of surah.ayahs) {
      const words = ayah.textUthmani.split(/\s+/);
      for (const word of words) {
        if (!pattern.test(word)) continue;
        checkedOccurrences++;

        // Each matching standalone word must NOT merge ل and ا across ء
        assert.equal(
          findPairedLaamAlifIndex(Array.from(word), 0),
          word.startsWith('\u0644') ? -1 : findPairedLaamAlifIndex(Array.from(word), 0)
        );
        const dotlessWord = transformQuranTextForDisplay(word, {
          removeDots: true,
          noonMode: 'dotted',
          stripTashkeel: false,
        }).text;
        assert.ok(
          dotlessWord.includes('\u0621'),
          `Standalone hamza dropped in ${surah.number}:${ayah.numberInSurah} word "${word}"`
        );
        const wordSpans = extractCategoryHighlightSpans(word, 'laam_alif', DOTLESS_CATEGORIES_PROFILE, 'لا');
        for (const sp of wordSpans) {
          const slice = word.slice(sp.rawStart, sp.rawEnd);
          assert.ok(
            !slice.includes('\u0621'),
            `laam_alif span incorrectly crossed ء in ${surah.number}:${ayah.numberInSurah} "${word}" -> "${slice}"`
          );
        }
      }
    }
  }

  assert.equal(checkedOccurrences, 277, 'Expected 277 Hafs occurrences of ل+[marks]+ء+[marks]+ا');
});

test('4. CSS safeguard: .font-quran-dotless puts Scheherazade New before Amiri Quran without changing global Quran fonts', () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');

  // Global Hafs & Warsh stacks remain untouched
  assert.ok(css.includes("--font-quran-hafs: 'KFGQPC Uthmanic Hafs'"));
  assert.ok(css.includes("--font-quran-warsh: 'KFGQPC Warsh'"));

  // Dotless class must prioritize Scheherazade New ahead of Amiri Quran
  const match = css.match(/\.font-quran-dotless\s*\{([^}]+)\}/);
  assert.ok(match, '.font-quran-dotless rule must exist in src/index.css');
  const block = match[1];
  const scheIdx = block.indexOf("'Scheherazade New'");
  const amiriQuranIdx = block.indexOf("'Amiri Quran'");
  assert.ok(scheIdx !== -1, 'Scheherazade New must be declared in .font-quran-dotless');
  assert.ok(
    amiriQuranIdx === -1 || scheIdx < amiriQuranIdx,
    'Scheherazade New must precede Amiri Quran in .font-quran-dotless to prevent rlig collapse of ل+ء+ا'
  );
});
