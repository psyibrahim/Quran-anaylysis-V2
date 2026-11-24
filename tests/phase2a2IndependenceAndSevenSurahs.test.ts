import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  COMPARATOR_PALETTE,
  MAX_COMPARATOR_SURAHS,
} from '../src/components/SurahComparator';
import {
  analyzeSurahLexicon,
  computeSharedVocabulary,
  DEFAULT_LEXICAL_OPTIONS,
} from '../src/utils/lexicalFilters';
import type { QuranSurahCorpus, SurahData } from '../src/types';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function collectFilesRecursive(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full, exts));
    } else if (exts.some(ext => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

// =============================================================================
// TASK 1: COMPLETE INDEPENDENCE FROM QURANPEDIA EXTERNAL SERVICE
// =============================================================================

test('Phase 2A-2 Task 1: quranpediaService.ts is removed and no src/ file calls or imports Quranpedia', () => {
  const servicePath = path.join(ROOT, 'src/services/quranpediaService.ts');
  assert.equal(fs.existsSync(servicePath), false, 'src/services/quranpediaService.ts must be removed');

  const srcFiles = collectFilesRecursive(path.join(ROOT, 'src'), ['.ts', '.tsx', '.js', '.jsx', '.json']);
  const violations: string[] = [];

  for (const filePath of srcFiles) {
    const content = fs.readFileSync(filePath, 'utf-8');
    if (
      /quranpedia|api\.quranpedia\.net|refreshQuranpediaStatus|checkQuranpediaHealth|fetchLiveWarshSurah|\bfetch\s*\(/i.test(
        content
      )
    ) {
      violations.push(path.relative(ROOT, filePath));
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Found unexpected Quranpedia or network fetch references in src/: ${violations.join(', ')}`
  );
});

test('Phase 2A-2 Task 1: QuranCorpusContext contains no startup network check or obsolete Quranpedia state', () => {
  const ctxSource = fs.readFileSync(path.join(ROOT, 'src/context/QuranCorpusContext.tsx'), 'utf-8');
  assert.equal(ctxSource.includes('quranpediaStatus'), false);
  assert.equal(ctxSource.includes('refreshQuranpediaStatus'), false);
  assert.equal(ctxSource.includes('checkQuranpediaHealth'), false);
  assert.equal(ctxSource.includes('api.quranpedia.net'), false);
});

test('Phase 2A-2 Task 1: Local bundled Kufi and Madani datasets remain intact and offline-ready', () => {
  const kufiSurahs = require(path.join(ROOT, 'src/data/surahs_fatihah.json')) as SurahData[];
  const madaniSurahs = require(path.join(ROOT, 'src/data/madani/surahs_madani.json')) as SurahData[];
  const kufiMacro = require(path.join(ROOT, 'src/data/macroStats_fatihah.json')) as { totalQuranVerses: number };
  const madaniMacro = require(path.join(ROOT, 'src/data/madani/macroStats_madani.json')) as { totalQuranVerses: number };
  const madaniMeta = require(path.join(ROOT, 'src/data/madani/mushafMeta_madani.json')) as { source: string; totalVerses: number };

  assert.equal(kufiSurahs.length, 114);
  assert.equal(madaniSurahs.length, 114);
  assert.equal(kufiMacro.totalQuranVerses, 6236);
  assert.equal(madaniMacro.totalQuranVerses, 6214);
  assert.equal(madaniMeta.totalVerses, 6214);
  assert.equal(madaniMeta.source.includes('api.quranpedia.net'), false);
});

// =============================================================================
// TASK 2: EXPAND SURAH COMPARATOR TO 7 SURAHS
// =============================================================================

test('Phase 2A-2 Task 2: MAX_COMPARATOR_SURAHS is 7 and COMPARATOR_PALETTE provides 7 distinct non-colliding colors', () => {
  assert.equal(MAX_COMPARATOR_SURAHS, 7);
  assert.equal(COMPARATOR_PALETTE.length, 7);

  const ids = new Set(COMPARATOR_PALETTE.map(p => p.id));
  const hexes = new Set(COMPARATOR_PALETTE.map(p => p.hex));
  const texts = new Set(COMPARATOR_PALETTE.map(p => p.text));
  const dots = new Set(COMPARATOR_PALETTE.map(p => p.dot));

  assert.equal(ids.size, 7, 'All 7 palette entries must have unique ids');
  assert.equal(hexes.size, 7, 'All 7 palette entries must have unique hex colors');
  assert.equal(texts.size, 7, 'All 7 palette entries must have unique text classes (light & dark)');
  assert.equal(dots.size, 7, 'All 7 palette entries must have unique dot classes');
});

test('Phase 2A-2 Task 2: SurahComparator has no remaining 6-surah caps and guides reflect 7-surah support', () => {
  const comparatorSrc = fs.readFileSync(path.join(ROOT, 'src/components/SurahComparator.tsx'), 'utf-8');
  const toolGuidesSrc = fs.readFileSync(path.join(ROOT, 'src/data/toolGuidesData.ts'), 'utf-8');
  const roomsComparisonSrc = fs.readFileSync(path.join(ROOT, 'src/data/methodology/roomsComparison.ts'), 'utf-8');
  const matrixSrc = fs.readFileSync(path.join(ROOT, 'src/data/methodology/crossToolMatrices.ts'), 'utf-8');

  assert.ok(comparatorSrc.includes('initialSurahIds.slice(0, MAX_COMPARATOR_SURAHS)'));
  assert.ok(comparatorSrc.includes('if (selectedIds.length >= MAX_COMPARATOR_SURAHS) return;'));
  assert.ok(comparatorSrc.includes('selectedSurahs.length < MAX_COMPARATOR_SURAHS'));
  assert.ok(comparatorSrc.includes('({selectedSurahs.length}/{MAX_COMPARATOR_SURAHS})'));
  assert.ok(comparatorSrc.includes('ids: [40, 41, 42, 43, 44, 45, 46]'));

  assert.equal(comparatorSrc.includes('initialSurahIds.slice(0, 6)'), false);
  assert.equal(comparatorSrc.includes('selectedIds.length >= 6'), false);
  assert.equal(comparatorSrc.includes('selectedSurahs.length < 6'), false);
  assert.equal(comparatorSrc.includes('/6)'), false);
  assert.equal(/حتى 6 سور|إلى 6 سور|ست سور/.test(comparatorSrc), false);

  assert.ok(toolGuidesSrc.includes('تجمع حتى 7 سور'));
  assert.equal(toolGuidesSrc.includes('حتى 6 سور'), false);
  assert.ok(roomsComparisonSrc.includes('مقارن السور متعدد الأبعاد (حتى 7 سور)'));
  assert.equal(roomsComparisonSrc.includes('حتى 6 سور'), false);
  assert.ok(matrixSrc.includes('مقارنة السور (حتى 7 سور)'));
  assert.equal(matrixSrc.includes('مقارنة السور (حتى 6 سور)'), false);
});

test('Phase 2A-2 Task 2: 7-surah Hawameem group [40..46] computes 21 pairs and shared vocabulary cleanly in both Mushafs', () => {
  const hawameemIds = [40, 41, 42, 43, 44, 45, 46];
  assert.equal(hawameemIds.length, MAX_COMPARATOR_SURAHS);

  const kufiSurahs = require(path.join(ROOT, 'src/data/surahs_fatihah.json')) as SurahData[];
  const kufiCorpus = require(path.join(ROOT, 'src/data/quranCorpus.json')) as QuranSurahCorpus[];
  const madaniSurahs = require(path.join(ROOT, 'src/data/madani/surahs_madani.json')) as SurahData[];
  const madaniCorpus = require(path.join(ROOT, 'src/data/madani/quranCorpus_madani.json')) as QuranSurahCorpus[];

  for (const [label, surahs, corpus] of [
    ['Kufi', kufiSurahs, kufiCorpus],
    ['Madani', madaniSurahs, madaniCorpus],
  ] as const) {
    const selected = hawameemIds.map(id => surahs.find(s => s.number === id)!);
    assert.equal(selected.length, 7, `${label}: must resolve all 7 Hawameem surahs`);
    assert.ok(selected.every(Boolean));

    // Verify 7 * 6 / 2 = 21 pairwise cosine pairings with unique assigned palette indices 0..6
    const pairs: Array<{ i: number; j: number; p1: string; p2: string }> = [];
    for (let i = 0; i < selected.length; i++) {
      for (let j = i + 1; j < selected.length; j++) {
        pairs.push({
          i,
          j,
          p1: COMPARATOR_PALETTE[i % COMPARATOR_PALETTE.length].id,
          p2: COMPARATOR_PALETTE[j % COMPARATOR_PALETTE.length].id,
        });
      }
    }
    assert.equal(pairs.length, 21, `${label}: 7 surahs must yield 21 unique pairs`);
    assert.ok(pairs.every(p => p.p1 !== p.p2), `${label}: no pair may collide on palette id`);

    // Verify lexical analysis and shared vocabulary computation across all 7 surahs
    const lexicalResults = selected.map(s =>
      analyzeSurahLexicon(s.number, corpus.find(c => c.number === s.number), DEFAULT_LEXICAL_OPTIONS)
    );
    assert.equal(lexicalResults.length, 7);
    const shared = computeSharedVocabulary(lexicalResults, selected, 8);
    assert.ok(shared.length > 0, `${label}: Hawameem 7 surahs must yield shared vocabulary items`);
    assert.ok(
      shared.every(item => item.counts.length === 7 && item.counts.every(c => c > 0)),
      `${label}: every shared vocabulary entry must report counts for all 7 surahs`
    );
  }
});
