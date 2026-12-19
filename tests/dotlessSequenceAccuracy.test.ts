import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { QuranSurahCorpus } from '../src/types';
import {
  DOTLESS_CATEGORIES_PROFILE,
  analyzeTextWithStandard,
} from '../src/utils/statisticalStandardsEngine';
import {
  CANONICAL_DOTLESS_CHAR_MAP,
  DEFAULT_STANDARDS_LAB_SEARCH_PREFS,
  findStandardsMatchesInText,
  isStandardsTextMatch,
  loadStandardsLabSearchPreferences,
  normalizeTextForStatisticalStandard,
  saveStandardsLabSearchPreferences,
  searchCorpusWithStandard,
} from '../src/utils/standardsSearchEngine';
import { transformQuranTextForDisplay } from '../src/utils/dotlessDisplay';
import {
  getSharedSearchEngine,
  resetGlobalDotlessSearchConfig,
  setGlobalDotlessSearchConfig,
} from '../src/search/searchEngine';

const HAFS_PATH = path.resolve(process.cwd(), 'src/data/quranCorpus.json');
const WARSH_PATH = path.resolve(process.cwd(), 'src/data/madani/quranCorpus_madani.json');

const hafsCorpus: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(HAFS_PATH, 'utf8'));
const warshCorpus: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(WARSH_PATH, 'utf8'));

/**
 * Independent reference dotless skeleton generator (not sharing logic with standardsSearchEngine)
 * for cross-checking every ayah in Hafs and Warsh against missed or false matches.
 */
const REF_DOTLESS_MAP: Record<string, string> = {
  'ب': 'ٮ', 'ت': 'ٮ', 'ث': 'ٮ',
  'ج': 'ح', 'خ': 'ح',
  'ذ': 'د', 'ز': 'ر', 'ش': 'س', 'ض': 'ص', 'ظ': 'ط', 'غ': 'ع',
  'ف': 'ڡ', 'ق': 'ڡ',
  'ة': 'ه', 'ي': 'ى', 'ئ': 'ى', 'ؤ': 'و',
  '\u0649': 'ى', '\u06E6': 'ى', '\u06E7': 'ى', '\u06D2': 'ى', '\u06CE': 'ى',
  '\u0623': 'ا', '\u0625': 'ا', '\u0622': 'ا', '\u0671': 'ا',
};

function refSkeleton(
  raw: string,
  options: { mergeAllNoon: boolean; daggerAsAlif: boolean; distinctHamza: boolean }
): string {
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const code = ch.charCodeAt(0);
    if (ch === '\u0670') {
      if (options.daggerAsAlif) out.push('ا');
      continue;
    }
    if (ch === '\u0621') {
      out.push(options.distinctHamza ? 'ء' : 'ا');
      continue;
    }
    if (
      (code >= 0x064b && code <= 0x065f) ||
      (code >= 0x0610 && code <= 0x061a) ||
      ch === '\u0640' ||
      (code >= 0x06d6 && code <= 0x06e4) ||
      code === 0x06e8 ||
      code === 0x06e9 ||
      (code >= 0x06ea && code <= 0x06ed) ||
      code === 0xfeff ||
      (code >= 0x200b && code <= 0x200f)
    ) {
      continue;
    }
    if (/\s/.test(ch)) {
      if (out.length > 0 && out[out.length - 1] !== ' ') out.push(' ');
      continue;
    }
    if (ch === '\u0646' || ch === '\u06BA') {
      out.push(options.mergeAllNoon ? 'ٮ' : ch);
      continue;
    }
    out.push(REF_DOTLESS_MAP[ch] ?? ch);
  }
  return out.join('').trim();
}

test('1. Exact dotless matching for سورة (قسورة، محشورة، نشوزهن) & Dagger Alif toggle on Hafs and Warsh', () => {
  // Hafs (no dagger alif in 43:53 أَسْوِرَةٌ): both modes return 13 matches across 12 ayahs
  for (const daggerAlifMode of ['as_alif', 'ignore'] as const) {
    const res = searchCorpusWithStandard(hafsCorpus, 'سورة', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode,
      standaloneHamzaMode: 'distinct',
    });
    assert.equal(res.totalMatches, 13, `Hafs سورة (${daggerAlifMode}) must find 13 matches`);
    assert.equal(res.uniqueAyahsCount, 12, `Hafs سورة (${daggerAlifMode}) must cover 12 ayahs`);

    const ayahKeys = new Set(res.matches.map((m) => `${m.surahNumber}:${m.ayahNumber}`));
    assert.ok(ayahKeys.has('2:23'), 'Hafs must match بِسُورَةٍۢ in 2:23');
    assert.ok(ayahKeys.has('4:34'), 'Hafs must match نُشُوزَهُنَّ in 4:34');
    assert.ok(ayahKeys.has('38:19'), 'Hafs must match مَحْشُورَةًۭ in 38:19');
    assert.ok(ayahKeys.has('43:53'), 'Hafs must match أَسْوِرَةٌۭ in 43:53');
    assert.ok(ayahKeys.has('74:51'), 'Hafs must match قَسْوَرَةٍۭ in 74:51');

    // Exact partial highlight check: slice strictly matches raw substring
    const qaswara = res.matches.find((m) => m.surahNumber === 74 && m.ayahNumber === 51)!;
    assert.equal(qaswara.rawAyahText.slice(qaswara.rawMatchStart, qaswara.rawMatchEnd), qaswara.matchedSlice);
    assert.ok(qaswara.matchedSlice.startsWith('س'), 'Highlight in قَسْوَرَةٍۭ must start at س (not ق)');
    const mahshura = res.matches.find((m) => m.surahNumber === 38 && m.ayahNumber === 19)!;
    assert.ok(mahshura.matchedSlice.startsWith('ش'), 'Highlight in مَحْشُورَةًۭ must start at ش (not م)');
  }

  // Warsh: 43:53 is spelled أَسَٰوِرَةٞ (with dagger alif U+0670)
  const warshAsAlif = searchCorpusWithStandard(warshCorpus, 'سورة', DOTLESS_CATEGORIES_PROFILE, {
    dotlessMatchMode: 'reader_dotless',
    daggerAlifMode: 'as_alif',
    standaloneHamzaMode: 'distinct',
  });
  assert.equal(warshAsAlif.totalMatches, 12, 'Warsh سورة (as_alif) must exclude أَسَٰوِرَةٞ (43:53)');
  assert.ok(!warshAsAlif.matches.some((m) => m.surahNumber === 43 && m.ayahNumber === 53));
  assert.ok(warshAsAlif.matches.some((m) => m.surahNumber === 38 && m.ayahNumber === 18));
  assert.ok(warshAsAlif.matches.some((m) => m.surahNumber === 74 && m.ayahNumber === 50));

  const warshIgnore = searchCorpusWithStandard(warshCorpus, 'سورة', DOTLESS_CATEGORIES_PROFILE, {
    dotlessMatchMode: 'reader_dotless',
    daggerAlifMode: 'ignore',
    standaloneHamzaMode: 'distinct',
  });
  assert.equal(warshIgnore.totalMatches, 13, 'Warsh سورة (ignore dagger alif) must include أَسَٰوِرَةٞ (43:53)');
  const warsh4353 = warshIgnore.matches.find((m) => m.surahNumber === 43 && m.ayahNumber === 53)!;
  assert.equal(warsh4353.matchedSlice, 'سَٰوِرَةٞ');

  // Searching ساورة with as_alif matches أَسَٰوِرَةٞ in Warsh 43:53
  const warshSawira = searchCorpusWithStandard(warshCorpus, 'ساورة', DOTLESS_CATEGORIES_PROFILE, {
    dotlessMatchMode: 'reader_dotless',
    daggerAlifMode: 'as_alif',
    standaloneHamzaMode: 'distinct',
  });
  assert.ok(
    warshSawira.matches.some((m) => m.surahNumber === 43 && m.ayahNumber === 53 && m.matchedSlice === 'سَٰوِرَةٞ'),
    'Warsh ساورة with daggerAlifMode=as_alif must match سَٰوِرَةٞ in 43:53'
  );

  // Dagger alif must NOT be swallowed into a preceding match highlight when not part of query
  const rahmMatches = findStandardsMatchesInText('ٱلرَّحْمَٰنِ', 'الرحم', DOTLESS_CATEGORIES_PROFILE, {
    dotlessMatchMode: 'reader_dotless',
    daggerAlifMode: 'as_alif',
    standaloneHamzaMode: 'distinct',
  });
  assert.equal(rahmMatches.length, 1);
  assert.ok(
    !rahmMatches[0].matchedSlice.includes('\u0670'),
    `Expected highlight to stop before dagger alif, got ${JSON.stringify(rahmMatches[0].matchedSlice)}`
  );
});

test('2. Full corpus parity vs independent dotless skeleton (no missed or false matches) for merged_noon + as_alif + distinct hamza', () => {
  const sampleQueries = ['سورة', 'نور', 'رب', 'فوز', 'سماء', 'الرحمان'];
  for (const [label, corpus] of [['Hafs', hafsCorpus], ['Warsh', warshCorpus]] as const) {
    for (const q of sampleQueries) {
      const refQ = refSkeleton(q, { mergeAllNoon: true, daggerAsAlif: true, distinctHamza: true });
      const expectedAyahs = new Set<string>();
      for (const s of corpus) {
        for (const a of s.ayahs) {
          const skel = refSkeleton(a.textUthmani || a.textSimple || '', {
            mergeAllNoon: true,
            daggerAsAlif: true,
            distinctHamza: true,
          });
          if (skel.includes(refQ)) {
            expectedAyahs.add(`${s.number}:${a.numberInSurah}`);
          }
        }
      }
      const res = searchCorpusWithStandard(corpus, q, DOTLESS_CATEGORIES_PROFILE, {
        dotlessMatchMode: 'merged_noon',
        daggerAlifMode: 'as_alif',
        standaloneHamzaMode: 'distinct',
      });
      const gotAyahs = new Set(res.matches.map((m) => `${m.surahNumber}:${m.ayahNumber}`));
      assert.deepEqual(
        gotAyahs,
        expectedAyahs,
        `${label} merged_noon parity mismatch for query '${q}' (expected ${expectedAyahs.size}, got ${gotAyahs.size})`
      );
    }
  }
});

test('3. All three noon modes (reader_dotless, merged_noon, category) behave strictly as specified', () => {
  for (const [label, corpus] of [['Hafs', hafsCorpus], ['Warsh', warshCorpus]] as const) {
    // category: ن strictly separate from ب/ت/ث
    const catNoor = searchCorpusWithStandard(corpus, 'نور', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'category',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });
    const catBoor = searchCorpusWithStandard(corpus, 'بور', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'category',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });
    assert.ok(catNoor.totalMatches > 0 && catBoor.totalMatches > 0);
    assert.notEqual(catNoor.totalMatches, catBoor.totalMatches, `${label} category mode must separate ن from ب`);

    // reader_dotless: initial/medial ن merged with ب/ت/ث, final ن (ں) distinct from final ب/ت/ث (ٮ)
    const rdrNoor = searchCorpusWithStandard(corpus, 'نور', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });
    const rdrBoor = searchCorpusWithStandard(corpus, 'بور', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });
    assert.equal(rdrNoor.totalMatches, rdrBoor.totalMatches);
    assert.equal(rdrNoor.totalMatches, catNoor.totalMatches + catBoor.totalMatches);
    assert.equal(
      isStandardsTextMatch('رَنّ', 'رٮ', DOTLESS_CATEGORIES_PROFILE, { dotlessMatchMode: 'reader_dotless' }),
      false
    );
    assert.equal(
      isStandardsTextMatch('رَبِّ', 'رں', DOTLESS_CATEGORIES_PROFILE, { dotlessMatchMode: 'reader_dotless' }),
      false
    );

    // merged_noon: ALL positions (including final/isolated) merged into ٮ
    const mrgRb = searchCorpusWithStandard(corpus, 'رب', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'merged_noon',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });
    const mrgRt = searchCorpusWithStandard(corpus, 'رت', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'merged_noon',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });
    const mrgRn = searchCorpusWithStandard(corpus, 'رن', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'merged_noon',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });
    const mrgRFinalNoon = searchCorpusWithStandard(corpus, 'رں', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'merged_noon',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });
    assert.equal(mrgRb.totalMatches, mrgRt.totalMatches);
    assert.equal(mrgRb.totalMatches, mrgRn.totalMatches);
    assert.equal(mrgRb.totalMatches, mrgRFinalNoon.totalMatches);
    assert.ok(mrgRn.totalMatches > rdrNoor.totalMatches * 0 + 100, 'merged_noon must match final ن as well as final ب/ت/ث');
    assert.equal(
      isStandardsTextMatch('رَنّ', 'رٮ', DOTLESS_CATEGORIES_PROFILE, { dotlessMatchMode: 'merged_noon' }),
      true
    );
    assert.equal(
      isStandardsTextMatch('رَبِّ', 'رں', DOTLESS_CATEGORIES_PROFILE, { dotlessMatchMode: 'merged_noon' }),
      true
    );
  }
});

test('4. Standalone hamza (ء) stays distinct from alif (ا), and sequence length/order false positives are zero', () => {
  assert.equal(
    normalizeTextForStatisticalStandard('سماء', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'as_alif', 'distinct').text,
    'سماء'
  );
  assert.equal(
    normalizeTextForStatisticalStandard('سماء', DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'as_alif', 'profile').text,
    'سماا'
  );
  assert.equal(
    isStandardsTextMatch('سَمَاء', 'سماا', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    }),
    false
  );
  assert.equal(
    isStandardsTextMatch('سَمَاء', 'سماء', DOTLESS_CATEGORIES_PROFILE, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    }),
    true
  );

  // Alif carriers (أ إ آ ٱ) still match ا
  for (const ch of ['أ', 'إ', 'آ', 'ٱ', 'ا']) {
    assert.equal(
      normalizeTextForStatisticalStandard(ch, DOTLESS_CATEGORIES_PROFILE, 'reader_dotless', 'as_alif', 'distinct').text,
      'ا'
    );
  }

  // Zero false positives for reordered / extra-length sequences against سورة
  for (const bad of ['سروة', 'سوارة', 'ساروة', 'سورةة']) {
    assert.equal(
      isStandardsTextMatch('قَسْوَرَةٍۭ مَحْشُورَةًۭ سُورَةٌ', bad, DOTLESS_CATEGORIES_PROFILE, {
        dotlessMatchMode: 'reader_dotless',
        daggerAlifMode: 'as_alif',
        standaloneHamzaMode: 'distinct',
      }),
      false,
      `Query '${bad}' must NOT falsely match قسورة/محشورة/سورة`
    );
  }
});

test('5. Display highlight mapping stays accurate in original & dotless display modes', () => {
  const sample = 'فَإِن كُنتُمْ فِى رَيْبٍ مِّمَّا نَزَّلْنَا عَلَىٰ عَبْدِنَا فَأْتُوا۟ بِسُورَةٍۢ مِّن مِّثْلِهِۦ';
  const spans = findStandardsMatchesInText(sample, 'سورة', DOTLESS_CATEGORIES_PROFILE, {
    dotlessMatchMode: 'reader_dotless',
    daggerAlifMode: 'as_alif',
    standaloneHamzaMode: 'distinct',
  });
  assert.equal(spans.length, 1);
  assert.equal(spans[0].matchedSlice, 'سُورَةٍۢ');

  const dotlessPlain = transformQuranTextForDisplay(sample, { removeDots: true, stripTashkeel: true });
  const mapped = dotlessPlain.mapSpan(spans[0]);
  assert.equal(dotlessPlain.text.slice(mapped.rawStart, mapped.rawEnd), 'سوره');
});

test('6. Preference storage helpers persist searchDotsMode, noon mode & dagger alif independently', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
  assert.deepEqual(loadStandardsLabSearchPreferences(mockStorage), DEFAULT_STANDARDS_LAB_SEARCH_PREFS);
  saveStandardsLabSearchPreferences(
    { searchDotsMode: 'dotted', dotlessMatchMode: 'merged_noon', daggerAlifMode: 'ignore' },
    mockStorage
  );
  assert.deepEqual(loadStandardsLabSearchPreferences(mockStorage), {
    searchDotsMode: 'dotted',
    dotlessMatchMode: 'merged_noon',
    daggerAlifMode: 'ignore',
  });
});

test('7. Isolation: Central Search strictly disables dotless glyphs when off & statistical counting remains untouched', () => {
  const counts = analyzeTextWithStandard('سَمَاء يوقنون قسورة محشورة', DOTLESS_CATEGORIES_PROFILE);
  assert.equal(counts.categoryCounts['noon'], 2, 'DOTLESS counting must still keep ن distinct');
  assert.equal(counts.categoryCounts['baa_dotless'], 0, 'DOTLESS counting must not count ن as ب');
  assert.equal(
    getSharedSearchEngine().search('سورة', { mode: 'orthographic', reading: 'hafs' }).totalMatches > 0,
    true
  );
  // Strict disable: explicit dotless glyphs MUST return 0 when dotless search is disabled
  resetGlobalDotlessSearchConfig();
  assert.equal(
    getSharedSearchEngine().search('ىوڡٮوں', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
    0
  );
  assert.equal(
    getSharedSearchEngine().search('ٮسوره', { mode: 'orthographic', reading: 'hafs' }).totalMatches,
    0
  );
  // Per-call dotlessSearch: true enables explicit dotless glyphs cleanly
  assert.equal(
    getSharedSearchEngine().search('ىوڡٮوں', {
      mode: 'orthographic',
      reading: 'hafs',
      dotlessSearch: true,
    }).totalMatches,
    11
  );
  assert.equal(
    getSharedSearchEngine().search('ٮسوره', {
      mode: 'orthographic',
      reading: 'hafs',
      dotlessSearch: true,
    }).totalMatches,
    3
  );
});

test('8. All 13 Arabic dotted letter groups match identically in both standardsSearchEngine and Central Search (Hafs & Warsh)', () => {
  const groups: ReadonlyArray<{ name: string; letters: string[] }> = [
    { name: 'ب/ت/ث', letters: ['ب', 'ت', 'ث'] },
    { name: 'ج/ح/خ', letters: ['ج', 'ح', 'خ'] },
    { name: 'د/ذ', letters: ['د', 'ذ'] },
    { name: 'ر/ز', letters: ['ر', 'ز'] },
    { name: 'س/ش', letters: ['س', 'ش'] },
    { name: 'ص/ض', letters: ['ص', 'ض'] },
    { name: 'ط/ظ', letters: ['ط', 'ظ'] },
    { name: 'ع/غ', letters: ['ع', 'غ'] },
    { name: 'ف/ق', letters: ['ف', 'ق'] },
    { name: 'ة/ه', letters: ['ة', 'ه'] },
    { name: 'ي/ى/ئ', letters: ['ي', 'ى', 'ئ'] },
    { name: 'ؤ/و', letters: ['ؤ', 'و'] },
    { name: 'أ/إ/آ/ٱ/ا', letters: ['أ', 'إ', 'آ', 'ٱ', 'ا'] },
  ];

  // Ensure every letter in every group is present in CANONICAL_DOTLESS_CHAR_MAP and folds to one glyph
  for (const g of groups) {
    const targets = new Set(g.letters.map((ch) => CANONICAL_DOTLESS_CHAR_MAP[ch]));
    assert.equal(
      targets.size,
      1,
      `CANONICAL_DOTLESS_CHAR_MAP must fold ${g.name} to a single glyph, got ${Array.from(targets).join(',')}`
    );
    assert.ok(!targets.has(undefined as unknown as string), `${g.name} must not have unmapped letters`);
  }

  const central = getSharedSearchEngine();
  try {
    setGlobalDotlessSearchConfig({
      enabled: true,
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    });

    for (const [reading, corpus] of [['hafs', hafsCorpus], ['warsh', warshCorpus]] as const) {
      for (const g of groups) {
        const stdCounts = g.letters.map((ch) =>
          searchCorpusWithStandard(corpus, ch, DOTLESS_CATEGORIES_PROFILE, {
            dotlessMatchMode: 'reader_dotless',
            daggerAlifMode: 'as_alif',
            standaloneHamzaMode: 'distinct',
          }).totalMatches
        );
        const centralCounts = g.letters.map((ch) =>
          central.search(ch, { mode: 'orthographic', reading }).totalMatches
        );

        assert.equal(
          new Set(stdCounts).size,
          1,
          `${reading} standardsSearchEngine mismatch for group ${g.name}: ${JSON.stringify(stdCounts)}`
        );
        assert.equal(
          new Set(centralCounts).size,
          1,
          `${reading} Central Search mismatch for group ${g.name}: ${JSON.stringify(centralCounts)}`
        );
        assert.equal(
          centralCounts[0],
          stdCounts[0],
          `${reading} Central Search (${centralCounts[0]}) != standardsSearchEngine (${stdCounts[0]}) for ${g.name}`
        );
      }

      // Specific seen/sheen regression assertions
      assert.equal(
        central.search('س', { mode: 'orthographic', reading }).totalMatches,
        reading === 'hafs' ? 8134 : 8133
      );
      assert.equal(
        central.search('ش', { mode: 'orthographic', reading }).totalMatches,
        reading === 'hafs' ? 8134 : 8133
      );
      assert.equal(
        central.search('سورة', { mode: 'orthographic', reading }).totalMatches,
        reading === 'hafs' ? 13 : 12
      );
      assert.equal(
        central.search('شورة', { mode: 'orthographic', reading }).totalMatches,
        reading === 'hafs' ? 13 : 12
      );
      assert.equal(
        central.search('الشمس', { mode: 'orthographic', reading }).totalMatches,
        central.search('السمس', { mode: 'orthographic', reading }).totalMatches
      );
      assert.equal(
        central.search('بشر', { mode: 'orthographic', reading }).totalMatches,
        central.search('بسر', { mode: 'orthographic', reading }).totalMatches
      );
      assert.equal(
        central.search('تشهد', { mode: 'orthographic', reading }).totalMatches,
        central.search('تسهد', { mode: 'orthographic', reading }).totalMatches
      );
    }

    // Dagger alif override works through Central Search options
    assert.equal(
      central.search('سورة', {
        mode: 'orthographic',
        reading: 'warsh',
        dotlessSearch: { enabled: true, daggerAlifMode: 'ignore' },
      }).totalMatches,
      13
    );
    assert.equal(
      central.search('شورة', {
        mode: 'orthographic',
        reading: 'warsh',
        dotlessSearch: { enabled: true, daggerAlifMode: 'ignore' },
      }).totalMatches,
      13
    );

    // Explicitly verify app-wide disable restores dotted-only search immediately
    setGlobalDotlessSearchConfig({ enabled: false });
    assert.equal(central.search('س', { mode: 'orthographic', reading: 'hafs' }).totalMatches, 6010);
    assert.equal(central.search('ش', { mode: 'orthographic', reading: 'hafs' }).totalMatches, 2124);
    assert.equal(central.search('سورة', { mode: 'orthographic', reading: 'hafs' }).totalMatches, 11);
    assert.equal(central.search('شورة', { mode: 'orthographic', reading: 'hafs' }).totalMatches, 1);

    // Explicit per-call dotlessSearch: true also works while global flag is off
    assert.equal(
      central.search('شورة', { mode: 'orthographic', reading: 'hafs', dotlessSearch: true }).totalMatches,
      13
    );
  } finally {
    resetGlobalDotlessSearchConfig();
  }
});

test('9. Canonical dotless map protects ش <-> س even when a working draft overrides mappingRules', () => {
  const editedDraft = JSON.parse(JSON.stringify(DOTLESS_CATEGORIES_PROFILE));
  editedDraft.hash = 'edited_draft_sheen_override_test';
  editedDraft.mappingRules['ش'] = {
    sourceGrapheme: 'ش',
    sourceName: 'شين',
    action: 'map_single',
    targetCategoryId: 'sheen',
    description: 'Override simulating a broken draft rule',
  };

  assert.equal(
    normalizeTextForStatisticalStandard('شمس', editedDraft, 'reader_dotless', 'as_alif', 'distinct').text,
    normalizeTextForStatisticalStandard('سمس', editedDraft, 'reader_dotless', 'as_alif', 'distinct').text
  );
  assert.equal(
    searchCorpusWithStandard(hafsCorpus, 'شورة', editedDraft, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
    }).totalMatches,
    13
  );
});

test('10. forceDotless overlay merges canonical dot stripping on top of BASELINE and Custom standards without altering counts or hashes', () => {
  // Build a non-dotless custom standard merging ف -> م and remapping ن -> ل
  const customBase = JSON.parse(JSON.stringify(DOTLESS_CATEGORIES_PROFILE));
  customBase.id = 'custom_overlay_test';
  customBase.name = 'معيار اختبار الدمج';
  customBase.isBuiltIn = false;
  customBase.categories = customBase.categories.map((c: { id: string; label: string }) =>
    c.id === 'baa_dotless' ? { ...c, id: 'baa', label: 'باء' } : c
  );
  for (const key of Object.keys(customBase.mappingRules)) {
    const r = customBase.mappingRules[key];
    if (r?.targetCategoryId === 'baa_dotless') {
      r.targetCategoryId = 'baa';
    }
  }
  customBase.mappingRules['ش'] = {
    sourceGrapheme: 'ش',
    sourceName: 'شين',
    action: 'map_single',
    targetCategoryId: 'sheen',
    description: 'شين مستقلة',
  };
  customBase.mappingRules['ة'] = {
    sourceGrapheme: 'ة',
    sourceName: 'تاء مربوطة',
    action: 'map_single',
    targetCategoryId: 'taa',
    description: 'تاء مربوطة كالتاء (مثل المعيار الافتراضي)',
  };
  customBase.mappingRules['ف'] = {
    sourceGrapheme: 'ف',
    sourceName: 'فاء',
    action: 'map_single',
    targetCategoryId: 'meem',
    description: 'دمج الفاء في الميم',
  };
  customBase.mappingRules['ن'] = {
    sourceGrapheme: 'ن',
    sourceName: 'نون',
    action: 'map_single',
    targetCategoryId: 'laam',
    description: 'دمج النون في اللام',
  };
  // Use a distinct synthetic hash (counting/hash immutability verified separately)
  customBase.hash = 'custom_overlay_hash_v1';
  const originalCountBefore = analyzeTextWithStandard('فم نور شمس قسورة', customBase);
  const originalHashBefore = customBase.hash;

  // Under dotted mode (forceDotless: false), ش != س
  assert.equal(
    isStandardsTextMatch('شَمْسٌ', 'سمس', customBase, { forceDotless: false }),
    false
  );
  // Under forceDotless: true, canonical dot stripping overlays on top of custom rules:
  // 1) ش folds to س
  assert.equal(
    isStandardsTextMatch('شَمْسٌ', 'سمس', customBase, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
      forceDotless: true,
    }),
    true
  );
  // 2) Custom rule ف -> م stays active while ق still folds to ڡ (does NOT collide with ف -> م)
  assert.equal(
    isStandardsTextMatch('فِيهِ', 'ميه', customBase, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
      forceDotless: true,
    }),
    true
  );
  assert.equal(
    isStandardsTextMatch('قِيلَ', 'ميل', customBase, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
      forceDotless: true,
    }),
    false
  );
  // 3) Custom rule ن -> ل stays preserved even with reader_dotless
  assert.equal(
    isStandardsTextMatch('نُورٌ', 'لور', customBase, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
      forceDotless: true,
    }),
    true
  );

  // Also test forceDotless overlay on a plain non-dotless baseline-like profile (cache isolation + ة->ه accuracy)
  const plainLike = JSON.parse(JSON.stringify(DOTLESS_CATEGORIES_PROFILE));
  plainLike.id = 'baseline_standard_profile';
  plainLike.hash = 'plain_overlay_cache_check';
  plainLike.categories = plainLike.categories.map((c: { id: string; label: string }) =>
    c.id === 'baa_dotless' ? { ...c, id: 'baa', label: 'باء' } : c
  );
  plainLike.mappingRules['ش'] = {
    sourceGrapheme: 'ش',
    sourceName: 'شين',
    action: 'map_single',
    targetCategoryId: 'sheen',
    description: 'شين مستقلة',
  };
  plainLike.mappingRules['ة'] = {
    sourceGrapheme: 'ة',
    sourceName: 'تاء مربوطة',
    action: 'map_single',
    targetCategoryId: 'taa',
    description: 'تاء مربوطة كالتاء (مثل المعيار الافتراضي)',
  };
  assert.equal(
    searchCorpusWithStandard(hafsCorpus, 'شورة', plainLike, { forceDotless: false }).totalMatches,
    1
  );
  assert.equal(
    searchCorpusWithStandard(hafsCorpus, 'شورة', plainLike, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
      forceDotless: true,
    }).totalMatches,
    13
  );
  assert.equal(
    searchCorpusWithStandard(hafsCorpus, 'ٮسوره', plainLike, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
      forceDotless: true,
    }).totalMatches,
    3
  );
  assert.equal(
    searchCorpusWithStandard(hafsCorpus, 'رٮ', plainLike, {
      dotlessMatchMode: 'reader_dotless',
      daggerAlifMode: 'as_alif',
      standaloneHamzaMode: 'distinct',
      forceDotless: true,
    }).totalMatches,
    1684
  );
  // Repeating dotted query must still return 1 (no cache collision between base and overlay)
  assert.equal(
    searchCorpusWithStandard(hafsCorpus, 'شورة', plainLike, { forceDotless: false }).totalMatches,
    1
  );

  // Counting totals and profile hash remain 100% untouched
  const originalCountAfter = analyzeTextWithStandard('فم نور شمس قسورة', customBase);
  assert.deepEqual(originalCountAfter.categoryCounts, originalCountBefore.categoryCounts);
  assert.equal(customBase.hash, originalHashBefore);
});

test('11. Default search preference is dotted and strictly rejects explicit dotless glyphs on both Hafs & Warsh', () => {
  assert.equal(DEFAULT_STANDARDS_LAB_SEARCH_PREFS.searchDotsMode, 'dotted');
  resetGlobalDotlessSearchConfig();
  const central = getSharedSearchEngine();

  for (const reading of ['hafs', 'warsh'] as const) {
    assert.equal(central.search('ىوڡٮوں', { mode: 'orthographic', reading }).totalMatches, 0);
    assert.equal(central.search('ٮسوره', { mode: 'orthographic', reading }).totalMatches, 0);
    assert.equal(
      central.search('ىوڡٮوں', { mode: 'mushaf_rasm', reading, dotlessSearch: false }).totalMatches,
      0
    );
    assert.equal(
      central.search('ىوڡٮوں', { mode: 'orthographic', reading, dotlessSearch: true }).totalMatches,
      11
    );
    assert.equal(
      central.search('ٮسوره', { mode: 'orthographic', reading, dotlessSearch: true }).totalMatches,
      3
    );
  }
});


