import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { QuranSurahCorpus } from '../src/types';
import {
  WHOLE_QURAN_RESULTS_PAGE_SIZE,
  buildWholeQuranSurahResultGroups,
  makeAyahKey,
} from '../src/utils/readerWholeQuranSearch';
import { getSharedSearchEngine, resetGlobalDotlessSearchConfig } from '../src/search/searchEngine';

const HAFS_PATH = path.resolve(process.cwd(), 'src/data/quranCorpus.json');
const hafsCorpus: QuranSurahCorpus[] = JSON.parse(fs.readFileSync(HAFS_PATH, 'utf8'));

test('1. buildWholeQuranSurahResultGroups handles empty maps and avoids cross-surah ayah collisions', () => {
  const empty = buildWholeQuranSurahResultGroups(hafsCorpus, new Map(), WHOLE_QURAN_RESULTS_PAGE_SIZE);
  assert.equal(empty.totalAyahs, 0);
  assert.equal(empty.totalSurahs, 0);
  assert.equal(empty.totalOccurrences, 0);
  assert.equal(empty.shownAyahs, 0);
  assert.equal(empty.remainingAyahs, 0);

  // Put ayah #1 in Surahs 1, 2, and 114 only; ensure no other Surah #1 ayah leaks in
  const spans = new Map<string, Array<{ rawStart: number; rawEnd: number }>>([
    [makeAyahKey(1, 1), [{ rawStart: 0, rawEnd: 4 }]],
    [makeAyahKey(2, 1), [{ rawStart: 0, rawEnd: 3 }, { rawStart: 4, rawEnd: 7 }]],
    [makeAyahKey(114, 1), [{ rawStart: 0, rawEnd: 2 }]],
  ]);

  const res = buildWholeQuranSurahResultGroups(hafsCorpus, spans, 30);
  assert.equal(res.totalSurahs, 3);
  assert.equal(res.totalAyahs, 3);
  assert.equal(res.totalOccurrences, 4);
  assert.deepEqual(res.groups.map((g) => g.surah.number), [1, 2, 114]);
  assert.equal(res.groups[1].totalMatchingOccurrences, 2);
  assert.equal(res.remainingAyahs, 0);
});

test('2. buildWholeQuranSurahResultGroups paginates real whole-Quran matches accurately', () => {
  resetGlobalDotlessSearchConfig();
  const engine = getSharedSearchEngine();
  const searchRes = engine.search('الرحمن', {
    mode: 'orthographic',
    reading: 'hafs',
  });

  const spansByKey = new Map<string, Array<{ rawStart: number; rawEnd: number }>>();
  for (const m of searchRes.matches) {
    const key = makeAyahKey(m.surahNumber, m.ayahNumber);
    const list = spansByKey.get(key) || [];
    list.push({ rawStart: m.rawMatchStart, rawEnd: m.rawMatchEnd });
    spansByKey.set(key, list);
  }

  const page1 = buildWholeQuranSurahResultGroups(hafsCorpus, spansByKey, 30);
  assert.ok(page1.totalAyahs > 30, 'Expected more than 30 matching ayahs for الرحمن');
  assert.equal(page1.shownAyahs, 30);
  assert.equal(page1.remainingAyahs, page1.totalAyahs - 30);
  assert.equal(page1.totalOccurrences, searchRes.totalMatches);

  // Last visible group may be truncated if the 30-ayah boundary lands inside a surah
  const visibleCount = page1.visibleGroups.reduce((acc, g) => acc + g.visibleAyahs.length, 0);
  assert.equal(visibleCount, 30);

  // Increasing limit reveals all ayahs in strict Mushaf order
  const pageAll = buildWholeQuranSurahResultGroups(hafsCorpus, spansByKey, page1.totalAyahs + 10);
  assert.equal(pageAll.shownAyahs, pageAll.totalAyahs);
  assert.equal(pageAll.remainingAyahs, 0);
  assert.ok(pageAll.visibleGroups.every((g) => !g.isTruncated));

  const surahNums = pageAll.groups.map((g) => g.surah.number);
  for (let i = 1; i < surahNums.length; i++) {
    assert.ok(surahNums[i] > surahNums[i - 1], 'Surah groups must stay in ascending Mushaf order');
  }
});

test('3. QuranReader wires whole-Quran grouped views, progressive loading, and click-to-scope', () => {
  const readerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );

  assert.match(readerSrc, /buildWholeQuranSurahResultGroups/, 'QuranReader must use buildWholeQuranSurahResultGroups');
  assert.match(readerSrc, /data-testid="whole-quran-results-banner"/, 'Expected whole-Quran summary banner');
  assert.match(readerSrc, /whole-quran-verses-list/, 'Expected whole-Quran verses grouped list');
  assert.match(readerSrc, /whole-quran-mushaf-list/, 'Expected whole-Quran mushaf grouped list');
  assert.match(readerSrc, /data-testid="whole-quran-load-more-btn"/, 'Expected progressive load-more button');
  assert.match(readerSrc, /if \(searchScope === 'quran'\)\s*\{\s*setSearchScope\('surah'\);/, 'Clicking a sidebar occurrence in whole-Quran mode must scope back to that surah');
  assert.match(readerSrc, /حصر في هذه السورة/, 'Surah group header must include action to scope to that surah');
});

test('4. QuranReader preserves active search when navigating between surahs', () => {
  const readerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );

  const selectSurahBlockMatch = readerSrc.match(
    /const handleSelectSurah = useCallback\([\s\S]*?const handleNextSurah = \(\) => \{[\s\S]*?\};/
  );
  assert.ok(selectSurahBlockMatch, 'Expected handleSelectSurah / handlePrevSurah / handleNextSurah block');
  assert.doesNotMatch(
    selectSurahBlockMatch[0],
    /handleClearSearch/,
    'Surah navigation handlers must not clear the active search'
  );

  const dropdownHandlers = readerSrc.match(
    /onChange=\{\(e\) => handleSelectSurah\(Number\(e\.target\.value\)\)\}/g
  );
  assert.equal(dropdownHandlers?.length, 3, 'All three responsive surah dropdowns must delegate to handleSelectSurah');

  const scopeToSurahMatch = readerSrc.match(
    /const handleScopeToSurah = useCallback\([\s\S]*?\n  \);/
  );
  assert.ok(scopeToSurahMatch, 'Expected handleScopeToSurah definition');
  assert.doesNotMatch(
    scopeToSurahMatch[0],
    /scrollToTop\(/,
    'Clicking scope-to-surah must not scroll to the top of the page'
  );
});

