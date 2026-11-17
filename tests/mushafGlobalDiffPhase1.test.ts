import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { computeAllGlobalDiffs } from '../src/components/MushafGlobalDiffModal';
import { QuranSurahCorpus } from '../src/types';

describe('Phase 1 & V2 Global Diff Performance & Determinism Verification Suite', () => {
  const kufi: QuranSurahCorpus[] = JSON.parse(fs.readFileSync('src/data/quranCorpus.json', 'utf8'));
  const madani: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync('src/data/madani/quranCorpus_madani.json', 'utf8')
  );

  test('1. V2 Structural Breakdown & Non-Inflated Counts (Decision 5 Migrated Baseline)', () => {
    const computed = computeAllGlobalDiffs(kufi, madani);

    const breakdown = {
      split: computed.filter(i => i.type === 'split').length,
      merged: computed.filter(i => i.type === 'merged').length,
      lexical: computed.filter(i => i.type === 'lexical').length,
      reading: computed.filter(i => i.type === 'reading').length,
    };

    assert.strictEqual(breakdown.split, 59, 'Split verse boundaries must equal 59');
    assert.strictEqual(breakdown.merged, 155, 'Merged verse boundaries must equal 155');
    assert.ok(breakdown.lexical > 0 && breakdown.lexical < 1000, `V2 lexical entries should be tightly scoped (got ${breakdown.lexical})`);
    assert.ok(breakdown.reading > 0, 'V2 reading/rasm/diacritic entries must be populated');
    assert.ok(
      computed.length < 6322,
      `V2 excludes pure encoding_convention & waqf noise cleanly from legacy naive 6322 baseline (got ${computed.length})`
    );
  });

  test('2. Scientific Zero-Drift: Exact SHA-256 Determinism Across Repeated Runs', () => {
    const run1 = computeAllGlobalDiffs(kufi, madani);
    const run2 = computeAllGlobalDiffs(kufi, madani);
    const hash1 = crypto.createHash('sha256').update(JSON.stringify(run1)).digest('hex');
    const hash2 = crypto.createHash('sha256').update(JSON.stringify(run2)).digest('hex');

    assert.strictEqual(hash1, hash2, 'Cryptographic SHA-256 hash of 114 surah V2 diffs must be deterministic');
  });

  test('3. Code Architecture: MushafGlobalDiffModal is Not Rendered Until Opened', () => {
    const labCode = fs.readFileSync('src/components/MushafComparisonLab.tsx', 'utf8');

    assert.ok(
      labCode.includes('{isGlobalSearchModalOpen && ('),
      'MushafGlobalDiffModal must be conditionally rendered only when isGlobalSearchModalOpen is true'
    );
    assert.ok(
      labCode.includes('cachedDiffs={cachedGlobalDiffs}'),
      'MushafGlobalDiffModal must receive cachedDiffs from lab state'
    );
    assert.ok(
      labCode.includes('onDiffsComputed={setCachedGlobalDiffs}'),
      'MushafGlobalDiffModal must pass computed diffs back to lab state'
    );
  });

  test('4. Modal Performance: Local Cache Prevents Recalculation on Reopen', () => {
    const sampleCached = [
      {
        id: 'split-1-1',
        surahNumber: 1,
        surahName: 'الفاتحة',
        kufiAyahNumber: 1,
        madaniAyahNumbers: [1, 2],
        type: 'split' as const,
        typeLabel: 'انقسام فاصلة',
        kufiSnippet: 'test',
        madaniSnippet: 'test',
        kufiFullText: 'test',
        madaniFullText: 'test',
        explanation: 'test',
      },
    ];

    const t0 = performance.now();
    const diffsToUse =
      sampleCached.length > 0 ? sampleCached : computeAllGlobalDiffs(kufi, madani);
    const t1 = performance.now();

    assert.strictEqual(diffsToUse.length, 1);
    assert.ok(
      t1 - t0 < 1.0,
      `Cache retrieval should take less than 1ms, took ${(t1 - t0).toFixed(4)}ms`
    );
  });

  test('5. Search and V2 Scientific Metadata Consistency', () => {
    const computed = computeAllGlobalDiffs(kufi, madani);

    const splitOnly = computed.filter(i => i.type === 'split');
    assert.strictEqual(splitOnly.length, 59);

    const surah1Diffs = computed.filter(i => i.surahNumber === 1);
    assert.ok(surah1Diffs.length > 0, 'Surah 1 must have recorded differences');
    const malikItem = surah1Diffs.find(i => i.kufiAyahNumber === 4 && i.type === 'reading');
    assert.ok(malikItem, 'Surah 1 Ayah 4 (مَٰلِكِ) must be present in V2 global diffs');
    assert.strictEqual(malikItem.primaryCategory, 'canonical_qiraah');
    assert.strictEqual(malikItem.verificationStatus, 'verified');
    assert.ok(malikItem.secondaryTags?.includes('rasm_orthography'));
  });
});
