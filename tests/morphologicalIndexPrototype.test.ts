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
      hafs.ambiguousReasons.alifMaqsurah1sConflict +
      hafs.ambiguousReasons.fusedGeminateSuffix,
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
      warsh.ambiguousBreakdown.fusedGeminateSuffix +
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

test('Fused geminate 1s suffixes (78 records) are quarantined as ambiguous with preserved source metadata', () => {
  const fusedIds = [
    // Final Yaa / Alif Maqsurah Shaddah (إلىّ, لدىّ, يدىّ, ابنتىّ, بمصرخىّ)
    'h:3:55:8',
    'w:3:54:8',
    'h:27:10:18',
    'w:27:10:18',
    'h:3:50:4',
    'w:3:49:4',
    'h:28:27:7',
    'w:28:27:7',
    'h:14:22:33',
    'w:14:24:33',
    // Penultimate Nun Shaddah on verbs (تفتنى, تريّنى, ليأتينّى, أتحاجّونّى, تأمرونّى)
    'h:9:49:7',
    'w:9:49:7',
    'h:23:93:4',
    'w:23:94:4',
    'h:27:21:7',
    'w:27:21:7',
    'h:6:80:4',
    'h:39:64:4'
  ];

  for (const id of fusedIds) {
    const e = indexData.entries[id];
    assert.ok(e, `Missing fused geminate entry ${id}`);
    assert.equal(e.verificationStatus, 'ambiguous', `${id} must be ambiguous`);
    assert.equal(e.matchSource, 'fused_geminate_suffix', `${id} must cite fused_geminate_suffix`);
    assert.equal(e.autoStripAllowed, false, `${id} must forbid autoStripAllowed`);
    assert.equal(e.stemUnitsCount, null, `${id} must not expose unsafe stemUnitsCount`);
    assert.equal(e.attachedPronounType, null, `${id} must not expose attachedPronounType`);
    assert.ok(e.pos, `${id} must preserve pos`);
    assert.ok(e.lemma, `${id} must preserve lemma`);
    assert.ok(e.suffixes.length > 0, `${id} must preserve original suffixes metadata`);
    assert.ok(e.rawText.length > 0);
  }

  // Exact count of fused_geminate_suffix records across Hafs (40) and Warsh (38) = 78
  const allFused = Object.values(indexData.entries).filter(
    (e: unknown) => (e as { matchSource: string }).matchSource === 'fused_geminate_suffix'
  ) as Array<{ mushaf: 'hafs' | 'warsh' }>;
  assert.equal(allFused.filter(e => e.mushaf === 'hafs').length, 40);
  assert.equal(allFused.filter(e => e.mushaf === 'warsh').length, 38);
  assert.equal(allFused.length, 78);

  // Warsh counterparts without geminate Shaddah (أَتُحَٰٓجُّونِے, تَامُرُونِيَ) stay quarantined under vowel_shift_conflict
  for (const id of ['w:6:81:4', 'w:39:61:4']) {
    const e = indexData.entries[id];
    assert.equal(e.verificationStatus, 'ambiguous');
    assert.equal(e.matchSource, 'vowel_shift_conflict');
    assert.equal(e.autoStripAllowed, false);
  }
});

test('All 14 verb_pseudo Nun al-Wiqayah entries (إِنَّنِى & لَيْتَنِى) strip 2 units cleanly without harming negative stems', () => {
  const getBaseLetters = (w: string): string[] =>
    [...w].filter(
      ch =>
        (ch >= '\u0621' && ch <= '\u064A' && ch !== '\u0640') ||
        ch === '\u0671' ||
        ch === '\u06CC' ||
        ch === '\u06D2' ||
        ch === '\u06E6' ||
        ch === '\u06E7'
    );

  // Positive 14 cases (12 إِنَّنِى + 2 لَيْتَنِى across Hafs & Warsh)
  const innaIds = [
    'h:6:161:2',
    'h:11:2:5',
    'h:20:14:1',
    'h:20:46:4',
    'h:41:33:11',
    'h:43:26:6',
    'w:6:162:2',
    'w:11:2:5',
    'w:20:13:1',
    'w:20:45:4',
    'w:41:32:11',
    'w:43:25:6'
  ];
  for (const id of innaIds) {
    const e = indexData.entries[id];
    const bl = getBaseLetters(e.rawText);
    assert.equal(e.verificationStatus, 'verified', `${id} must stay verified`);
    assert.equal(e.autoStripAllowed, true, `${id} must allow autoStrip`);
    assert.equal(e.stemUnitsCount, 2, `${id} stem must have 2 units (إن), excluding Nun al-Wiqayah`);
    assert.equal(bl.length - e.stemUnitsCount, 2, `${id} suffix must be 2 units (نى)`);
  }

  for (const id of ['h:25:28:2', 'w:25:28:2']) {
    const e = indexData.entries[id];
    const bl = getBaseLetters(e.rawText);
    assert.equal(e.verificationStatus, 'verified');
    assert.equal(e.autoStripAllowed, true);
    assert.equal(e.stemUnitsCount, 3, `${id} لَيْتَنِى stem must be 3 units (ليت), excluding Nun al-Wiqayah`);
    assert.equal(bl.length - e.stemUnitsCount, 2);
  }

  // Negative counterexamples: stem ending in ن MUST strip only 1 unit (leaving ن intact!)
  for (const [id, expectedStemUnits] of [
    ['h:2:30:5', 2],  // إِنِّى -> إن
    ['h:2:38:7', 2],  // مِّنِّى -> من
    ['h:2:186:4', 2], // عَنِّى -> عن
    ['h:18:76:12', 3] // لَّدُنِّى -> لدن
  ] as const) {
    const e = indexData.entries[id];
    const bl = getBaseLetters(e.rawText);
    assert.equal(e.verificationStatus, 'verified');
    assert.equal(e.autoStripAllowed, true);
    assert.equal(e.stemUnitsCount, expectedStemUnits);
    assert.equal(bl.length - e.stemUnitsCount, 1, `${id} must strip only 1 unit to preserve stem Nun`);
  }

  // Negative counterexample: explicit 2-Nun verb لَتَأْتُنَّنِى preserves Nun al-Tawkid when stripping 2 units (نِى)
  const lata = indexData.entries['h:12:66:10'];
  assert.equal(lata.verificationStatus, 'verified');
  assert.equal(lata.autoStripAllowed, true);
  assert.equal(lata.stemUnitsCount, 5);
  assert.equal(getBaseLetters(lata.rawText).slice(0, lata.stemUnitsCount).join(''), 'لتأتن');
});

test('Exhaustive audit: zero remaining boundary failures across all 1,559 autoStripAllowed entries and all 37 verse endings', () => {
  const getBaseLetters = (w: string): string[] =>
    [...w].filter(
      ch =>
        (ch >= '\u0621' && ch <= '\u064A' && ch !== '\u0640') ||
        ch === '\u0671' ||
        ch === '\u06CC' ||
        ch === '\u06D2' ||
        ch === '\u06E6' ||
        ch === '\u06E7'
    );

  const entries = Object.values(indexData.entries) as Array<{
    id: string;
    mushaf: 'hafs' | 'warsh';
    rawText: string;
    pos: string | null;
    stemUnitsCount: number | null;
    autoStripAllowed: boolean;
    verificationStatus: string;
    scopeTags: string[];
  }>;

  const autoEntries = entries.filter(e => e.autoStripAllowed);
  assert.equal(autoEntries.filter(e => e.mushaf === 'hafs').length, 790);
  assert.equal(autoEntries.filter(e => e.mushaf === 'warsh').length, 769);
  assert.equal(autoEntries.length, 1559);

  for (const e of autoEntries) {
    assert.equal(e.verificationStatus, 'verified');
    const bl = getBaseLetters(e.rawText);
    assert.ok(e.stemUnitsCount !== null && e.stemUnitsCount >= 1 && e.stemUnitsCount < bl.length);
    const sufLen = bl.length - e.stemUnitsCount;
    assert.ok(sufLen === 1 || sufLen === 2);

    // No final Yaa with Shaddah allowed inside autoStripAllowed
    assert.equal(/[\u064A\u0649\u06D2\u06E6\u06E7]\u0651[\u064B-\u065F\u0670\u0653]*$/.test(e.rawText), false);
    // No verb with fused penultimate Nun Shaddah + sufLen=2 allowed
    if (e.pos === 'verb' && sufLen === 2) {
      assert.equal(/ن\u0651[\u064B-\u065F]*[\u064A\u0649\u06D2\u06E6\u06E7][\u064B-\u065F\u0670\u0653]*$/.test(e.rawText), false);
    }
    // No verb_pseudo Nun al-Wiqayah left inside stem
    if (e.pos === 'verb_pseudo' && /(?:ن\u0651?\u064E|ت\u064E)نِ/.test(e.rawText)) {
      assert.equal(sufLen, 2, `${e.id} must strip 2 units`);
    }
  }

  // All 37 verse endings with autoStripAllowed = true (19 Hafs + 18 Warsh) remain intact
  const veAuto = autoEntries.filter(e => e.scopeTags.includes('verse_ending'));
  assert.equal(veAuto.filter(e => e.mushaf === 'hafs').length, 19);
  assert.equal(veAuto.filter(e => e.mushaf === 'warsh').length, 18);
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
