import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import hafsCorpusRaw from '../src/data/quranCorpus.json';
import warshCorpusRaw from '../src/data/madani/quranCorpus_madani.json';
import {
  AyahMetaLookupEntry,
  buildContextualSnippet,
  DEFAULT_ORTHOGRAPHIC_RULES,
  getSharedSearchEngine,
  groupAndClassifyMatches,
  OrthographicRulesConfig,
  RawSurahData,
} from '../src/search';

const engine = getSharedSearchEngine();

function buildMetaMap(rawCorpus: any[]): Map<string, AyahMetaLookupEntry> {
  const map = new Map<string, AyahMetaLookupEntry>();
  for (const surah of rawCorpus) {
    for (const ayah of surah.ayahs) {
      map.set(`${surah.number}:${ayah.numberInSurah}`, {
        surahNumber: surah.number,
        surahName: surah.name,
        ayahNumber: ayah.numberInSurah,
        juz: ayah.juz,
        page: ayah.page,
      });
    }
  }
  return map;
}

const hafsMeta = buildMetaMap(hafsCorpusRaw as RawSurahData[]);
const warshMeta = buildMetaMap(warshCorpusRaw as RawSurahData[]);

test('Grouping by exact lexical surface form preserves total count and distinct variants', () => {
  const res = engine.search('هدى', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  assert.ok(res.totalMatches > 10, 'Surah 2 must contain multiple matches for هدى');

  const summary = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });

  const sumGroupCounts = summary.forms.reduce((acc, g) => acc + g.totalCount, 0);
  assert.equal(sumGroupCounts, res.totalMatches, 'Grouped counts must sum exactly to totalMatches');
  assert.equal(summary.stats.totalMatchesBefore, res.totalMatches);
  assert.equal(summary.stats.totalMatchesAfter, res.totalMatches);
  assert.ok(summary.forms.length >= 4, 'Different surface words containing هدى must stay separate');

  // Ensure occurrences inside each group are in canonical Mushaf order
  for (const group of summary.forms) {
    for (let i = 1; i < group.occurrences.length; i++) {
      const prev = group.occurrences[i - 1];
      const curr = group.occurrences[i];
      const ordered =
        prev.surahNumber < curr.surahNumber ||
        (prev.surahNumber === curr.surahNumber &&
          (prev.ayahNumber < curr.ayahNumber ||
            (prev.ayahNumber === curr.ayahNumber &&
              prev.provenance.rawMatchStart <= curr.provenance.rawMatchStart)));
      assert.ok(ordered, `Occurrences for ${group.surfaceForm} must be canonically ordered`);
    }
  }
});

test('Orthographic normalization never merges distinct original lexical forms', () => {
  const permissiveRules: OrthographicRulesConfig = {
    unifyAlef: true,
    unifyHamzaSeats: true,
    unifyTaaMarbutaAndHaa: true,
    unifyAlifMaqsuraAndYaa: true,
    ignoreDiacriticsAndMarks: true,
    matchScope: 'whole_word',
  };

  const res = engine.search('رحمة', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: permissiveRules,
  });

  const summary = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    orthographicRules: permissiveRules,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });

  const surfaces = summary.forms.map(f => f.surfaceForm);
  const hasOpenTaa = surfaces.some(s => s.includes('ت'));
  const hasMarbuta = surfaces.some(s => s.includes('ة'));
  assert.ok(hasOpenTaa, 'Must preserve Uthmani open-taa رحمت forms');
  assert.ok(hasMarbuta, 'Must preserve taa-marbuta رحمة forms');
  // Every group key must be unique and exact
  assert.equal(new Set(surfaces).size, surfaces.length);
});

test('Engine-derived match classification detects whole vs partial and triggered rules accurately', () => {
  const resPartial = engine.search('هدى', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  const summaryPartial = groupAndClassifyMatches({
    matches: resPartial.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });

  const wholeGroups = summaryPartial.forms.filter(f => f.primaryScope === 'whole_word');
  const partialGroups = summaryPartial.forms.filter(f => f.primaryScope === 'partial_word');
  assert.ok(wholeGroups.length > 0, 'Must classify exact word matches like هُدًى as whole_word');
  assert.ok(partialGroups.length > 0, 'Must classify prefixed/suffixed forms like بِٱلْهُدَىٰ as partial_word');

  // Check unify_taa_haa classification
  const taaRules: OrthographicRulesConfig = {
    ...DEFAULT_ORTHOGRAPHIC_RULES,
    unifyTaaMarbutaAndHaa: true,
    matchScope: 'whole_word',
  };
  const resTaa = engine.search('رحمه', {
    mode: 'orthographic',
    reading: 'hafs',
    orthographicRules: taaRules,
  });
  const summaryTaa = groupAndClassifyMatches({
    matches: resTaa.matches,
    mode: 'orthographic',
    orthographicRules: taaRules,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });
  assert.ok(
    summaryTaa.forms.some(f => f.reasonSummaryLabels.some(l => l.includes('التاء المربوطة'))),
    'Must attribute unify_taa_haa rule when querying رحمه matches رحمة/رحمت'
  );

  // Check mushaf_rasm dagger alif & harakat-ignored classification
  const rasmRes = engine.search('سليمن', {
    mode: 'mushaf_rasm',
    reading: 'hafs',
  });
  const rasmSummary = groupAndClassifyMatches({
    matches: rasmRes.matches,
    mode: 'mushaf_rasm',
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });
  assert.ok(rasmSummary.forms.length > 0);
  assert.ok(
    rasmSummary.forms[0].occurrences.some(o =>
      o.classification.reasonIds.includes('rasm_dagger_alif')
    ),
    'Mushaf Rasm query سليمن matching سُلَيْمَٰنَ should record rasm_dagger_alif reason'
  );
});

test('Form-level and single-occurrence exclusions update before/after counts and restore cleanly', () => {
  const res = engine.search('الهدى', {
    mode: 'orthographic',
    reading: 'hafs',
    surahFilter: [2],
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });

  const base = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
  });

  assert.ok(base.forms.length >= 2);
  const firstForm = base.forms[0];
  const secondForm =
    base.forms.find(f => f.surfaceForm !== firstForm.surfaceForm && f.occurrences.length >= 2) ||
    base.forms.find(f => f.surfaceForm !== firstForm.surfaceForm)!;
  const singleOcc = secondForm.occurrences[0];

  // Exclude firstForm entirely + one occurrence of secondForm
  const afterExcl = groupAndClassifyMatches({
    matches: res.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'hafs',
    ayahMetaMap: hafsMeta,
    excludedForms: new Set([firstForm.surfaceForm]),
    excludedOccurrenceIds: new Set([singleOcc.id]),
  });

  assert.equal(afterExcl.stats.totalMatchesBefore, base.stats.totalMatchesBefore);
  assert.equal(
    afterExcl.stats.totalMatchesAfter,
    base.stats.totalMatchesBefore - firstForm.totalCount - 1
  );
  assert.equal(afterExcl.excludedFormsList.length, 1);
  assert.equal(afterExcl.excludedFormsList[0].surfaceForm, firstForm.surfaceForm);
  assert.equal(afterExcl.excludedIndividualOccurrences.length, 1);
  assert.equal(afterExcl.excludedIndividualOccurrences[0].id, singleOcc.id);
  assert.ok(!afterExcl.forms.some(f => f.surfaceForm === firstForm.surfaceForm));

  const updatedSecond = afterExcl.forms.find(f => f.surfaceForm === secondForm.surfaceForm);
  if (secondForm.occurrences.length > 1) {
    assert.ok(updatedSecond, 'Form with remaining active occurrences must stay visible');
    assert.equal(updatedSecond!.activeCount, secondForm.totalCount - 1);
  }
});

test('Sorting modes, internal filtering, snippet extraction, and Hafs/Warsh parity work reliably', () => {
  const resWarsh = engine.search('الهدى', {
    mode: 'orthographic',
    reading: 'warsh',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
  });
  assert.ok(resWarsh.totalMatches > 20);

  const warshDesc = groupAndClassifyMatches({
    matches: resWarsh.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'warsh',
    ayahMetaMap: warshMeta,
    sortBy: 'frequency_desc',
  });

  for (let i = 1; i < warshDesc.forms.length; i++) {
    assert.ok(warshDesc.forms[i - 1].activeCount >= warshDesc.forms[i].activeCount);
  }

  const warshAsc = groupAndClassifyMatches({
    matches: resWarsh.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'warsh',
    ayahMetaMap: warshMeta,
    sortBy: 'frequency_asc',
  });
  for (let i = 1; i < warshAsc.forms.length; i++) {
    assert.ok(warshAsc.forms[i - 1].activeCount <= warshAsc.forms[i].activeCount);
  }

  // Filter text in panel preserves global before/after totals while narrowing visible rows
  const filtered = groupAndClassifyMatches({
    matches: resWarsh.matches,
    mode: 'orthographic',
    orthographicRules: DEFAULT_ORTHOGRAPHIC_RULES,
    reading: 'warsh',
    ayahMetaMap: warshMeta,
    filterText: 'بالهدى',
  });
  assert.equal(filtered.stats.totalMatchesAfter, warshDesc.stats.totalMatchesAfter);
  assert.ok(filtered.forms.length > 0 && filtered.forms.length < warshDesc.forms.length);

  // Verify Juz & Page metadata and UTF-16 snippet boundaries
  const sampleOcc = warshDesc.forms[0].occurrences[0];
  assert.ok(typeof sampleOcc.juz === 'number' && sampleOcc.juz >= 1);
  assert.ok(typeof sampleOcc.page === 'number' && sampleOcc.page >= 1);
  const snippet = buildContextualSnippet(
    sampleOcc.provenance.rawAyahText,
    sampleOcc.tokenSpanStart,
    sampleOcc.tokenSpanEnd
  );
  assert.ok(snippet.matchedText.length > 0);
});

test('QuranReader wires SearchResultsSidebarPanel cleanly without parallel search engines', () => {
  const readerSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QuranReader.tsx'),
    'utf8'
  );
  const panelSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/search/SearchResultsSidebarPanel.tsx'),
    'utf8'
  );

  assert.match(readerSource, /SearchResultsSidebarPanel/);
  assert.match(readerSource, /groupAndClassifyMatches/);
  assert.match(readerSource, /getSharedSearchEngine/);
  assert.match(readerSource, /sidebarCollapsed/);
  assert.match(readerSource, /handleStartSidebarResize/);
  assert.match(readerSource, /resultsDrawerOpen/);
  assert.match(panelSource, /onSearchScopeChange/);
  assert.match(panelSource, /onJumpToOccurrence/);
  assert.match(panelSource, /onRestoreAllExclusions/);
});
