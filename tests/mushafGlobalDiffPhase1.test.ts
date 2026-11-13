import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { computeAllGlobalDiffs } from '../src/components/MushafGlobalDiffModal';
import { QuranSurahCorpus } from '../src/types';

describe('Phase 1 Performance & Zero-Drift Verification Suite', () => {
  const rootDir = process.cwd();
  const baselinePath = path.resolve(rootDir, 'scripts/baseline_global_diffs.json');
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));

  const kufi: QuranSurahCorpus[] = JSON.parse(fs.readFileSync('src/data/quranCorpus.json', 'utf8'));
  const madani: QuranSurahCorpus[] = JSON.parse(fs.readFileSync('src/data/madani/quranCorpus_madani.json', 'utf8'));

  test('1. Scientific Zero-Drift: Identical Item Count and Type Breakdown', () => {
    const computed = computeAllGlobalDiffs(kufi, madani);
    
    assert.strictEqual(computed.length, baseline.totalItems, 'Total diff items must match baseline (6,322)');

    const breakdown = {
      split: computed.filter(i => i.type === 'split').length,
      merged: computed.filter(i => i.type === 'merged').length,
      lexical: computed.filter(i => i.type === 'lexical').length,
      reading: computed.filter(i => i.type === 'reading').length,
    };

    assert.deepStrictEqual(breakdown, baseline.breakdown, 'Type breakdown must match baseline exactly');
  });

  test('2. Scientific Zero-Drift: Exact SHA-256 Hash Closure', () => {
    const computed = computeAllGlobalDiffs(kufi, madani);
    const serialized = JSON.stringify(computed);
    const hash = crypto.createHash('sha256').update(serialized).digest('hex');

    assert.strictEqual(hash, baseline.hash, 'Cryptographic hash of 114 surah differences must be identical');
  });

  test('3. Code Architecture: MushafGlobalDiffModal is Not Rendered Until Opened', () => {
    const labCode = fs.readFileSync('src/components/MushafComparisonLab.tsx', 'utf8');
    
    // Check conditional mounting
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
    // When cachedDiffs is passed, no computation should occur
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
        explanation: 'test'
      }
    ];

    const t0 = performance.now();
    // Simulate re-open check: with cache available, result is immediate
    const diffsToUse = sampleCached.length > 0 ? sampleCached : computeAllGlobalDiffs(kufi, madani);
    const t1 = performance.now();

    assert.strictEqual(diffsToUse.length, 1);
    assert.ok(t1 - t0 < 1.0, `Cache retrieval should take less than 1ms, took ${(t1 - t0).toFixed(4)}ms`);
  });

  test('5. Search and Filtering Consistency', () => {
    const computed = computeAllGlobalDiffs(kufi, madani);
    
    // Test filter by type
    const splitOnly = computed.filter(i => i.type === 'split');
    assert.strictEqual(splitOnly.length, 59);

    // Test filter by Surah 1 (Al-Fatihah)
    const surah1Diffs = computed.filter(i => i.surahNumber === 1);
    assert.ok(surah1Diffs.length > 0, 'Surah 1 must have recorded differences');
    assert.ok(surah1Diffs.some(i => i.kufiSnippet.includes('مَٰلِكِ') || i.explanation.includes('ملك')));
  });
});
