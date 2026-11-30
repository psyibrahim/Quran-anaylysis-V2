import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isTrailingCombiningDiacritic,
  OffsetProvenanceBuilder,
} from '../src/search/offsetMapping';
import {
  buildHighlightSegments,
  sanitizeHighlightSpan,
} from '../src/search/highlightSpans';
import {
  extractCategoryHighlightSpans,
  buildSurahCategoryHighlightSpansMap,
} from '../src/utils/fingerprintLetterHighlight';
import {
  ALIF_MAQSURA_CATEGORY,
  BASELINE_STANDARD_PROFILE,
  computeStatisticalProfileHash,
} from '../src/utils/statisticalStandardsEngine';
import type { QuranSurahCorpus } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

function loadWarshCorpus(): QuranSurahCorpus[] {
  const fullPath = path.resolve(process.cwd(), 'src/data/madani/quranCorpus_madani.json');
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  return Array.isArray(raw) ? raw : raw.surahs;
}

const WARSH_CORPUS = loadWarshCorpus();

function getWarshAyah(surahNum: number, ayahNum: number) {
  const surah = WARSH_CORPUS.find(s => s.number === surahNum);
  assert.ok(surah, `Warsh Surah ${surahNum} must exist`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNum);
  assert.ok(ayah, `Warsh Ayah ${surahNum}:${ayahNum} must exist`);
  return ayah;
}

function createSeparatedSmallYaaProfile(): StatisticalStandardProfile {
  const cloned: StatisticalStandardProfile = JSON.parse(
    JSON.stringify(BASELINE_STANDARD_PROFILE)
  );
  if (!cloned.categories.some(c => c.id === 'alif_maqsura')) {
    cloned.categories.push({ ...ALIF_MAQSURA_CATEGORY });
  }
  cloned.mappingRules['\u06E7'] = {
    sourceGrapheme: '\u06E7',
    sourceName: 'ياء صغيرة علوية',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'فصل الياء الصغيرة العلوية (U+06E7) عن الياء',
  };
  cloned.id = 'custom_sep_06e7';
  cloned.isBuiltIn = false;
  cloned.hash = computeStatisticalProfileHash(cloned);
  return cloned;
}

test('isTrailingCombiningDiacritic excludes U+06E7 while preserving true diacritics and existing exclusions', () => {
  // Excluded letter-bearing marks (including newly excluded U+06E7)
  assert.equal(isTrailingCombiningDiacritic('\u06E7'), false, 'U+06E7 must NOT be treated as trailing diacritic');
  assert.equal(isTrailingCombiningDiacritic('\u06E5'), false, 'U+06E5 exclusion preserved');
  assert.equal(isTrailingCombiningDiacritic('\u06E6'), false, 'U+06E6 exclusion preserved');
  assert.equal(isTrailingCombiningDiacritic('\u0670'), false, 'U+0670 exclusion preserved');
  assert.equal(isTrailingCombiningDiacritic('\u0654'), false, 'U+0654 exclusion preserved');
  assert.equal(isTrailingCombiningDiacritic('\u0655'), false, 'U+0655 exclusion preserved');

  // True combining pronunciation diacritics must remain trailing
  const trueDiacritics = [
    '\u064B', // fathatan
    '\u064C', // dammatan
    '\u064D', // kasratan
    '\u064E', // fatha
    '\u064F', // damma
    '\u0650', // kasra
    '\u0651', // shaddah
    '\u0652', // sukun
    '\u0653', // maddah above
    '\u0656', // subscript alef
    '\u0657', // inverted damma
    '\u0658', // mark noon ghunna
    '\u06E2', // small high meem isolated
    '\u06E3', // small low seen
    '\u06E8', // small high noon
    '\u06EA', // empty centre low stop
    '\u06EB', // empty centre high stop
    '\u06EC', // rounded high stop with filled centre
    '\u06ED', // small low meem
  ];
  for (const mark of trueDiacritics) {
    assert.equal(
      isTrailingCombiningDiacritic(mark),
      true,
      `Combining mark U+${mark.charCodeAt(0).toString(16).toUpperCase()} must remain trailing`
    );
  }
});

test('Warsh 3:20 word وَالُامِّيِّۧنَ separates yaa highlight (يِّ) from U+06E7 (ۧ)', () => {
  const profile = createSeparatedSmallYaaProfile();
  const word = 'وَالُامِّيِّۧنَ';
  const yaaIdx = word.indexOf('\u064A');
  const smallYaaIdx = word.indexOf('\u06E7');
  assert.ok(yaaIdx >= 0 && smallYaaIdx > yaaIdx);

  // 1. Highlighting yaa must stop right before U+06E7
  const yaaSpans = extractCategoryHighlightSpans(word, 'yaa', profile, 'ي');
  assert.equal(yaaSpans.length, 1);

  const sanitizedYaa = sanitizeHighlightSpan(word, yaaSpans[0].rawStart, yaaSpans[0].rawEnd);
  assert.ok(sanitizedYaa);
  assert.equal(sanitizedYaa.rawStart, yaaIdx);
  assert.equal(sanitizedYaa.rawEnd, smallYaaIdx, 'yaa span must end immediately before U+06E7');
  assert.equal(word.slice(sanitizedYaa.rawStart, sanitizedYaa.rawEnd), 'يِّ');

  const yaaSegments = buildHighlightSegments(word, yaaSpans);
  assert.equal(yaaSegments.map(s => s.text).join(''), word);
  const yaaMatched = yaaSegments.filter(s => s.isMatch).map(s => s.text);
  assert.deepEqual(yaaMatched, ['يِّ']);
  assert.equal(yaaMatched.some(t => t.includes('\u06E7')), false);

  // 2. Highlighting alif_maqsura must highlight U+06E7 independently
  const smallYaaSpans = extractCategoryHighlightSpans(word, 'alif_maqsura', profile, 'ى');
  assert.equal(smallYaaSpans.length, 1);
  assert.equal(smallYaaSpans[0].rawStart, smallYaaIdx);
  assert.equal(smallYaaSpans[0].rawEnd, smallYaaIdx + 1);

  const smallYaaSegments = buildHighlightSegments(word, smallYaaSpans);
  assert.equal(smallYaaSegments.map(s => s.text).join(''), word);
  assert.deepEqual(
    smallYaaSegments.filter(s => s.isMatch).map(s => s.text),
    ['\u06E7']
  );
});

test('Warsh full ayahs 3:20, 3:74, 3:78, 5:113 separate yaa from U+06E7 with exact UTF-16 round-trip integrity', () => {
  const profile = createSeparatedSmallYaaProfile();
  const cases: Array<{ surah: number; ayah: number; token: string }> = [
    { surah: 3, ayah: 20, token: 'وَالُامِّيِّۧنَ' },
    { surah: 3, ayah: 74, token: 'اِ۬لُامِّيِّۧنَ' },
    { surah: 3, ayah: 78, token: 'رَبَّٰنِيِّۧنَ' },
    { surah: 5, ayah: 113, token: 'اَ۬لْحَوَارِيِّۧنَ' },
  ];

  for (const c of cases) {
    const ayahObj = getWarshAyah(c.surah, c.ayah);
    const rawText = ayahObj.textUthmani || ayahObj.textSimple || '';
    const tokenStart = rawText.indexOf(c.token);
    assert.ok(tokenStart >= 0, `Warsh ${c.surah}:${c.ayah} must contain ${c.token}`);
    const localYaaOffset = c.token.indexOf('\u064A');
    const local06E7Offset = c.token.indexOf('\u06E7');
    const absYaaStart = tokenStart + localYaaOffset;
    const abs06E7Start = tokenStart + local06E7Offset;

    // Surah-level map & ayah extraction for yaa
    const yaaMap = buildSurahCategoryHighlightSpansMap([ayahObj], 'yaa', profile, 'ي');
    const yaaSpans = yaaMap.get(c.ayah) || [];
    assert.ok(yaaSpans.length >= 1);

    const yaaSegments = buildHighlightSegments(rawText, yaaSpans);
    assert.equal(
      yaaSegments.map(s => s.text).join(''),
      rawText,
      `Round-trip text must match identically for yaa in ${c.surah}:${c.ayah}`
    );

    const targetYaaSegment = yaaSegments.find(
      s => s.isMatch && s.start === absYaaStart
    );
    assert.ok(targetYaaSegment, `Target yaa segment must exist in ${c.surah}:${c.ayah}`);
    assert.equal(targetYaaSegment.end, abs06E7Start, `yaa must stop before U+06E7 in ${c.surah}:${c.ayah}`);
    assert.equal(targetYaaSegment.text, 'يِّ');
    assert.equal(
      yaaSegments.filter(s => s.isMatch).some(s => s.text.includes('\u06E7')),
      false,
      `No yaa segment may swallow U+06E7 in ${c.surah}:${c.ayah}`
    );

    // Surah-level map & ayah extraction for alif_maqsura (U+06E7)
    const smallYaaMap = buildSurahCategoryHighlightSpansMap(
      [ayahObj],
      'alif_maqsura',
      profile,
      'ى'
    );
    const smallYaaSpans = smallYaaMap.get(c.ayah) || [];
    assert.ok(smallYaaSpans.length >= 1);

    const smallYaaSegments = buildHighlightSegments(rawText, smallYaaSpans);
    assert.equal(
      smallYaaSegments.map(s => s.text).join(''),
      rawText,
      `Round-trip text must match identically for alif_maqsura in ${c.surah}:${c.ayah}`
    );
    const targetSmallYaaSegment = smallYaaSegments.find(
      s => s.isMatch && s.start === abs06E7Start
    );
    assert.ok(targetSmallYaaSegment, `Independent U+06E7 segment must exist in ${c.surah}:${c.ayah}`);
    assert.equal(targetSmallYaaSegment.end, abs06E7Start + 1);
    assert.equal(targetSmallYaaSegment.text, '\u06E7');
  }
});

test('Non-regression: standard harakat/shaddah/tanween stay attached while 06E5/06E6/0670 remain independent', () => {
  // Standard harakat + shaddah + tanween
  const word1 = 'مُحَمَّدٌ';
  // Highlight first م + damma [0, 1) -> must expand to include \u064F ('مُ')
  const seg1 = buildHighlightSegments(word1, [{ rawStart: 0, rawEnd: 1 }]);
  assert.equal(seg1.map(s => s.text).join(''), word1);
  assert.equal(seg1.find(s => s.isMatch)?.text, 'مُ');

  // Highlight second م + shaddah + fatha -> must include '\u0651\u064E' ('مَّ')
  const secondMeemIdx = word1.lastIndexOf('م');
  const seg2 = buildHighlightSegments(word1, [{ rawStart: secondMeemIdx, rawEnd: secondMeemIdx + 1 }]);
  assert.equal(seg2.find(s => s.isMatch)?.text, 'مَّ');

  // Highlight د + dammatan -> must include '\u064C' ('دٌ')
  const dalIdx = word1.indexOf('د');
  const seg3 = buildHighlightSegments(word1, [{ rawStart: dalIdx, rawEnd: dalIdx + 1 }]);
  assert.equal(seg3.find(s => s.isMatch)?.text, 'دٌ');

  // U+0670 (dagger alif) must NOT be swallowed by preceding base letter + fatha
  const word2 = 'لَٰكِنَّ';
  const seg4 = buildHighlightSegments(word2, [{ rawStart: 0, rawEnd: 1 }]);
  assert.equal(seg4.find(s => s.isMatch)?.text, 'لَ');

  // U+06E5 (small waw) must NOT be swallowed by preceding waw + damma
  const word3 = 'دَاوُۥدَ';
  const wawIdx = word3.indexOf('و');
  const seg5 = buildHighlightSegments(word3, [{ rawStart: wawIdx, rawEnd: wawIdx + 1 }]);
  assert.equal(seg5.find(s => s.isMatch)?.text, 'وُ');

  // U+06E6 (small yaa) must NOT be swallowed by preceding base letter + kasra
  const word4 = 'بِۦ';
  const seg6 = buildHighlightSegments(word4, [{ rawStart: 0, rawEnd: 1 }]);
  assert.equal(seg6.find(s => s.isMatch)?.text, 'بِ');

  // OffsetProvenanceBuilder.mapRangeToRaw must also stop before U+06E7
  const raw = 'يِّۧ';
  const builder = new OffsetProvenanceBuilder();
  builder.append('ي', 0, 1);
  const mapped = OffsetProvenanceBuilder.mapRangeToRaw(0, 1, builder.build(), raw);
  assert.deepEqual(mapped, { rawStart: 0, rawEnd: 3 });
  assert.equal(raw.slice(mapped.rawStart, mapped.rawEnd), 'يِّ');
});
