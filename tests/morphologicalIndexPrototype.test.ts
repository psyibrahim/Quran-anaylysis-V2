import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const OUTPUT_DIR = path.join(ROOT, 'studies', 'morphological_index', 'output');

const provenance = JSON.parse(fs.readFileSync(path.join(OUTPUT_DIR, 'PROVENANCE.json'), 'utf8'));
const indexData = JSON.parse(fs.readFileSync(path.join(OUTPUT_DIR, 'morphological_index_prototype.json'), 'utf8'));
const manualReview = JSON.parse(fs.readFileSync(path.join(OUTPUT_DIR, 'manual_review_log.json'), 'utf8'));
const report = JSON.parse(fs.readFileSync(path.join(OUTPUT_DIR, 'statistical_report.json'), 'utf8'));

test('Provenance pins exact commits, SHA-256 checksums, and compatible CC-BY-4.0 / MIT licenses', () => {
  assert.equal(provenance.sources.length, 2);

  const maqam = provenance.sources.find((s: { id: string }) => s.id === 'MAQAM');
  assert.ok(maqam);
  assert.equal(maqam.commitOrDoi, '2e52c1354a901e998a311c94f43d14c99f467f6f');
  assert.equal(maqam.dataLicense, 'CC-BY-4.0');
  assert.equal(maqam.codeLicense, 'MIT');

  const masaq = provenance.sources.find((s: { id: string }) => s.id === 'MASAQ_v5');
  assert.ok(masaq);
  assert.equal(masaq.version, 'v5');
  assert.equal(masaq.commitOrDoi, '10.17632/9yvrzxktmr.5');
  assert.equal(masaq.dataLicense, 'CC BY 4.0');

  for (const src of provenance.sources) {
    const absPath = path.join(ROOT, src.localRelativePath);
    assert.ok(fs.existsSync(absPath), `Missing pinned source file: ${src.localRelativePath}`);
    const actualSha = crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
    assert.equal(actualSha, src.sha256, `SHA-256 mismatch for ${src.id}`);
  }
});

test('Arithmetic reconciliation and strict mutual exclusivity across full corpora and scoped index', () => {
  const { hafs, warsh } = report.fullCorpusStats;

  assert.equal(hafs.totalWords, 77430);
  assert.equal(hafs.verified + hafs.ambiguous + hafs.unmapped, hafs.totalWords);
  assert.equal(
    hafs.ambiguousReasons.sourceDisagreement +
      hafs.ambiguousReasons.sourceMetadataAnomaly +
      hafs.ambiguousReasons.alifMaqsurah1sConflict,
    hafs.ambiguous
  );
  assert.equal(hafs.verseEndings.total, 6236);
  assert.equal(
    hafs.verseEndings.verified + hafs.verseEndings.ambiguous + hafs.verseEndings.unmapped,
    hafs.verseEndings.total
  );
  assert.equal(
    hafs.yaaFamilyWords.verified + hafs.yaaFamilyWords.ambiguous + hafs.yaaFamilyWords.unmapped,
    hafs.yaaFamilyWords.total
  );

  assert.equal(warsh.totalWords, 77425);
  assert.equal(warsh.verifiedBreakdown.exactRasm + warsh.verifiedBreakdown.uthmaniRasmEquiv, warsh.verified);
  assert.equal(warsh.verified + warsh.ambiguous + warsh.unmapped, warsh.totalWords);
  assert.equal(
    warsh.ambiguousBreakdown.inheritedHafsDisagreement +
      warsh.ambiguousBreakdown.inheritedHafsSourceAnomaly +
      warsh.ambiguousBreakdown.inheritedAlifMaqsurahConflict +
      warsh.ambiguousBreakdown.warshVowelShiftOnYaaWord,
    warsh.ambiguous
  );
  assert.equal(
    warsh.unmappedBreakdown.yaaZawaidDivergence +
      warsh.unmappedBreakdown.farshConsonantDivergence +
      warsh.unmappedBreakdown.warshTokenSplitOrMerge +
      warsh.unmappedBreakdown.inheritedHafsUnmapped,
    warsh.unmapped
  );
  assert.equal(warsh.verseEndings.total, 6214);
  assert.equal(
    warsh.verseEndings.verified + warsh.verseEndings.ambiguous + warsh.verseEndings.unmapped,
    warsh.verseEndings.total
  );
  assert.equal(
    warsh.yaaFamilyWords.verified + warsh.yaaFamilyWords.ambiguous + warsh.yaaFamilyWords.unmapped,
    warsh.yaaFamilyWords.total
  );

  const entries = Object.values(indexData.entries) as Array<{
    id: string;
    mushaf: 'hafs' | 'warsh';
    verificationStatus: 'verified' | 'ambiguous' | 'unmapped';
    autoStripAllowed: boolean;
    attachedPronounType: string | null;
    stemUnitsCount: number | null;
    scopeTags: string[];
  }>;

  assert.equal(entries.length, report.scopedIndexStats.totalEntries);
  const hafsEntries = entries.filter(e => e.mushaf === 'hafs');
  const warshEntries = entries.filter(e => e.mushaf === 'warsh');
  assert.equal(hafsEntries.filter(e => e.scopeTags.includes('verse_ending')).length, 6236);
  assert.equal(warshEntries.filter(e => e.scopeTags.includes('verse_ending')).length, 6214);

  // Safety invariant: unresolved items are NEVER auto-stripped and ALWAYS logged for review
  const reviewIds = new Set(manualReview.records.map((r: { id: string }) => r.id));
  for (const e of entries) {
    if (e.verificationStatus !== 'verified') {
      assert.equal(e.autoStripAllowed, false, `Unverified entry ${e.id} allowed autoStrip!`);
      assert.equal(e.attachedPronounType, null, `Unverified entry ${e.id} exposed attachedPronounType!`);
      assert.equal(e.stemUnitsCount, null, `Unverified entry ${e.id} exposed stemUnitsCount!`);
      assert.ok(reviewIds.has(e.id), `Unverified entry ${e.id} missing from manual_review_log.json`);
    }
  }
  assert.equal(manualReview.pendingAndUnresolvedItemsCount, report.unresolvedPositionsSummary.totalUnresolvedScoped);
});

test('Artifact sizes recorded in statistical_report.json match actual disk & gzip sizes', () => {
  const indexBuf = fs.readFileSync(path.join(OUTPUT_DIR, 'morphological_index_prototype.json'));
  const indexGz = zlib.gzipSync(indexBuf).length;
  assert.equal(report.artifactSizes.morphologicalIndexPrototype.rawBytes, indexBuf.length);
  assert.equal(report.artifactSizes.morphologicalIndexPrototype.gzipBytes, indexGz);

  const logBuf = fs.readFileSync(path.join(OUTPUT_DIR, 'manual_review_log.json'));
  const logGz = zlib.gzipSync(logBuf).length;
  assert.equal(report.artifactSizes.manualReviewLog.rawBytes, logBuf.length);
  assert.equal(report.artifactSizes.manualReviewLog.gzipBytes, logGz);
});

test('8 mandatory witness pairs (16 Hafs/Warsh records) accurately separate open 1s pronouns vs root Yaa vs ambiguous cases', () => {
  // 1. Positive open 1s pronoun witnesses
  for (const [id, expectedUnits] of [
    ['h:20:14:11', 4], // لِذِكْرِىٓ
    ['w:20:13:11', 4], // لِذِكْرِيَ
    ['h:20:42:8', 3],  // ذِكْرِى
    ['w:20:41:10', 3], // ذِكْرِيَ
    ['h:20:30:2', 2],  // أَخِى
    ['w:20:29:2', 2]   // أَخِے
  ] as const) {
    const e = indexData.entries[id];
    assert.ok(e, `Missing witness ${id}`);
    assert.equal(e.verificationStatus, 'verified');
    assert.equal(e.autoStripAllowed, true);
    assert.equal(e.attachedPronounType, '1s_poss');
    assert.equal(e.stemUnitsCount, expectedUnits);
  }

  // 2. Ambiguous source disagreement witness (عَيْنِىٓ / عَيْنِيَ - MASAQ erroneous dual tag)
  for (const id of ['h:20:39:22', 'w:20:39:3']) {
    const e = indexData.entries[id];
    assert.ok(e, `Missing witness ${id}`);
    assert.equal(e.verificationStatus, 'ambiguous');
    assert.equal(e.matchSource, 'source_disagreement');
    assert.equal(e.autoStripAllowed, false);
    const rev = manualReview.records.find((r: { id: string }) => r.id === id);
    assert.equal(rev?.humanDecision, 'strip_1s_pronoun');
  }

  // 3. Verified negative witnesses (root Yaa, NOT 1s pronoun)
  for (const id of [
    'h:20:88:12', // فَنَسِىَ
    'w:20:86:27', // فَنَسِيَ
    'h:18:60:12', // أَمْضِىَ
    'w:18:59:12', // اَمْضِيَ
    'h:17:92:9',  // تَأْتِىَ
    'w:17:92:9'   // تَاتِيَ
  ]) {
    const e = indexData.entries[id];
    assert.ok(e, `Missing witness ${id}`);
    assert.equal(e.verificationStatus, 'verified');
    assert.equal(e.autoStripAllowed, false);
    assert.equal(e.attachedPronounType, null);
  }

  // 4. Ambiguous MAQAM metadata anomaly witness (ٱلتَّرَاقِىَ / اِلتَّرَاقِيَ)
  for (const id of ['h:75:26:4', 'w:75:25:4']) {
    const e = indexData.entries[id];
    assert.ok(e, `Missing witness ${id}`);
    assert.equal(e.verificationStatus, 'ambiguous');
    assert.equal(e.matchSource, 'source_metadata_anomaly');
    assert.equal(e.autoStripAllowed, false);
    const rev = manualReview.records.find((r: { id: string }) => r.id === id);
    assert.equal(rev?.humanDecision, 'keep_intact_no_pronoun');
  }

  assert.equal(manualReview.mandatoryWitnesses.length, 16);
  for (const mw of manualReview.mandatoryWitnesses) {
    assert.ok(mw.rawText.length > 0, `Empty rawText for mandatory witness ${mw.id}`);
  }
});

test('Edge cases: MAQAM Alif Maqsurah 1s error, Warsh Yaa Zawaid, Farsh, small Yaa Sila vs Yaa ending, and splits', () => {
  // MAQAM 1s tag on Imla'i Alif Maqsurah caught & quarantined
  assert.equal(indexData.entries['h:20:7:7'].verificationStatus, 'ambiguous');
  assert.equal(indexData.entries['h:20:7:7'].matchSource, 'alif_maqsurah_1s_conflict');
  assert.equal(indexData.entries['h:20:7:7'].autoStripAllowed, false);
  assert.equal(indexData.entries['h:2:256:18'].verificationStatus, 'ambiguous');
  assert.equal(indexData.entries['h:2:256:18'].autoStripAllowed, false);

  // KFGQPC vs Tanzil 37:130 split: عَلَىٰٓ aligns cleanly while يَاسِينَ is quarantined unmapped
  assert.equal(indexData.entries['h:37:130:2'].verificationStatus, 'verified');
  assert.equal(indexData.entries['h:37:130:4'].verificationStatus, 'unmapped');
  assert.equal(indexData.entries['h:37:130:4'].matchSource, 'token_split_or_merge');

  // Warsh Yaa al-Zawa'id & Farsh divergences never extrapolated from Hafs
  assert.equal(indexData.entries['w:89:4:3'].verificationStatus, 'unmapped');
  assert.equal(indexData.entries['w:89:4:3'].matchSource, 'yaa_zawaid_divergence');
  assert.equal(indexData.entries['w:43:68:1'].verificationStatus, 'unmapped');
  assert.equal(indexData.entries['w:43:68:1'].matchSource, 'yaa_zawaid_divergence');
  assert.equal(indexData.entries['w:75:36:6'].verificationStatus, 'unmapped');
  assert.equal(indexData.entries['w:75:36:6'].matchSource, 'farsh_consonant_divergence');

  // Warsh authentic internal vowel shift in Yaa words stays quarantined
  assert.equal(indexData.entries['w:6:164:5'].verificationStatus, 'ambiguous');
  assert.equal(indexData.entries['w:6:164:5'].matchSource, 'vowel_shift_conflict');
  assert.equal(indexData.entries['w:7:104:2'].verificationStatus, 'ambiguous');
  assert.equal(indexData.entries['w:7:104:2'].matchSource, 'vowel_shift_conflict');

  // Small Yaa after non-ه (ءَاتَىٰنِۦَ) is tagged yaa_ending & 1s_dobj; small Yaa Sila after ه is NOT tagged yaa_ending
  const aatani = indexData.entries['h:27:36:8'];
  assert.ok(aatani.scopeTags.includes('yaa_ending'));
  assert.equal(aatani.verificationStatus, 'verified');
  assert.equal(aatani.autoStripAllowed, true);
  assert.equal(aatani.attachedPronounType, '1s_dobj');

  const haSilaAsYaaEnding = Object.values(indexData.entries).filter(
    (e: unknown) => {
      const entry = e as { rawText: string; scopeTags: string[] };
      return /ه[\u064B-\u065F]*[\u06E6\u06E7]$/.test(entry.rawText.replace(/[\u0640]/g, '')) &&
        entry.scopeTags.includes('yaa_ending');
    }
  );
  assert.equal(haSilaAsYaaEnding.length, 0);

  // Warsh ayah with internal token split (وَأَن لَّوِ in 72:16) still aligns ending غَدَقاٗ cleanly
  assert.equal(indexData.entries['w:72:16:8'].verificationStatus, 'verified');
});

test('Prototype index remains strictly decoupled from active Verse Endings engine', () => {
  assert.equal(indexData.integratedIntoEngine, false);
  for (const relPath of [
    'src/utils/verseEndingsLevel1Engine.ts',
    'src/utils/verseEndings.ts',
    'src/types/verseEndingsStandards.ts'
  ]) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    assert.ok(!content.includes('morphological_index_prototype'));
    assert.ok(!content.includes('manual_review_log'));
    assert.ok(!content.includes('studies/morphological_index'));
  }
});
