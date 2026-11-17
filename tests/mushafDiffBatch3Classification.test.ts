import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { QuranSurahCorpus } from '../src/types';
import { tokenizeAyahText } from '../src/utils/mushafDiff/normalization';
import { alignVerseSegments } from '../src/utils/mushafDiff/alignment';
import {
  classifyAlignedSpan,
  summarizeDifferenceUnits,
  toClassifiableWordUnit,
} from '../src/utils/mushafDiff/classification';

const rootDir = process.cwd();
const kufiCorpus: QuranSurahCorpus[] = JSON.parse(
  fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8')
);
const madaniCorpus: QuranSurahCorpus[] = JSON.parse(
  fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
);

function analyzePair(surah: number, kAyahNum: number, mAyahNum?: number) {
  const sK = kufiCorpus[surah - 1];
  const sM = madaniCorpus[surah - 1];
  const kA = sK.ayahs.find(a => a.numberInSurah === kAyahNum)!;
  const mA = mAyahNum
    ? sM.ayahs.find(a => a.numberInSurah === mAyahNum)!
    : sM.ayahs.find(a => (a.numberInHafs || [a.numberInSurah]).includes(kAyahNum))!;

  const { spans } = alignVerseSegments(
    [{ ayahNumber: kA.numberInSurah, text: kA.textUthmani }],
    [{ ayahNumber: mA.numberInSurah, text: mA.textUthmani }],
    surah
  );
  const units = spans.flatMap((sp, idx) =>
    classifyAlignedSpan(sp, { surahNumber: surah, spanIndex: idx })
  );
  return { spans, units };
}

describe('Mushaf Diff V2 — Batch 3: Scientific Classification & Zero Double-Counting', () => {
  test('1. Principle 2 boundary: toClassifiableWordUnit removes l4AlignmentHint completely', () => {
    const { words } = tokenizeAyahText('مَٰلِكِ يَوْمِ ٱلدِّينِ', 4);
    const classifiable = toClassifiableWordUnit(words[0]);
    assert.strictEqual('l4AlignmentHint' in classifiable, false, 'ClassifiableWordUnit must omit l4AlignmentHint');
    assert.strictEqual(words[0].l4AlignmentHint.length > 0, true);
  });

  test('2. Verified Farsh & Usul entries promote cleanly to canonical_qiraah with secondaryTags', () => {
    // 1:4 مَٰلِكِ ↔ مَلِكِ (dagger alif tied to qira'ah)
    const { units: s1v4 } = analyzePair(1, 4);
    const malikUnit = s1v4.find(u => u.kufiText.includes('مَٰلِكِ'));
    assert.ok(malikUnit, 'Must detect 1:4 مَٰلِكِ vs مَلِكِ');
    assert.strictEqual(malikUnit.primaryCategory, 'canonical_qiraah');
    assert.ok(malikUnit.secondaryTags.includes('rasm_orthography'));
    assert.strictEqual(malikUnit.facets.hasDaggerAlifDiff, true);
    assert.strictEqual(malikUnit.verificationStatus, 'verified');

    // 2:9 يَخْدَعُونَ ↔ يُخَٰدِعُونَ
    const { units: s2v9 } = analyzePair(2, 9);
    const yukhadiuun = s2v9.find(u => u.kufiText === 'يَخْدَعُونَ');
    assert.ok(yukhadiuun, 'Must detect 2:9 second occurrence difference');
    assert.strictEqual(yukhadiuun.primaryCategory, 'canonical_qiraah');
    assert.ok(yukhadiuun.secondaryTags.includes('rasm_orthography'));
    assert.strictEqual(yukhadiuun.verificationStatus, 'verified');

    // 2:10 يَكْذِبُونَ ↔ يُكَذِّبُونَ
    const { units: s2v10 } = analyzePair(2, 10);
    const yakdhibuun = s2v10.find(u => u.kufiText === 'يَكْذِبُونَ');
    assert.ok(yakdhibuun);
    assert.strictEqual(yakdhibuun.primaryCategory, 'canonical_qiraah');
    assert.strictEqual(yakdhibuun.verificationStatus, 'verified');

    // 2:3 يُؤْمِنُونَ ↔ يُومِنُونَ (Verified Warsh Usul: Hamza Ibdal)
    const { units: s2v3 } = analyzePair(2, 3);
    const yuminun = s2v3.find(u => u.kufiText === 'يُؤْمِنُونَ');
    assert.ok(yuminun);
    assert.strictEqual(yuminun.primaryCategory, 'canonical_qiraah');
    assert.ok(yuminun.secondaryTags.includes('rasm_orthography'));
    assert.strictEqual(yuminun.verificationStatus, 'verified');

    // 40:26 أَوْ أَن ↔ وَأَنْ (verified multiword catalog qira'ah)
    const { units: s40v26 } = analyzePair(40, 26, 26);
    const awAn = s40v26.find(u => u.kufiText.includes('أَوْ'));
    assert.ok(awAn);
    assert.strictEqual(awAn.primaryCategory, 'canonical_qiraah');
    assert.strictEqual(awAn.facets.isCompoundSplitJoin, true);
    assert.strictEqual(awAn.verificationStatus, 'verified');

    // 57:24 هُوَ omitted in Madani (verified farsh catalog omission)
    const { units: s57v24 } = analyzePair(57, 24, 23);
    const huwa = s57v24.find(u => u.kufiText === 'هُوَ');
    assert.ok(huwa);
    assert.strictEqual(huwa.primaryCategory, 'canonical_qiraah');
    assert.ok(huwa.secondaryTags.includes('insertion_omission'));
    assert.strictEqual(huwa.verificationStatus, 'verified');
  });

  test('3. Unverified candidates and ALL non-initial/pre-vowel U+06EC positions NEVER get canonical_qiraah', () => {
    // 2:13 أَلَآ ↔ اَ۬لَآ (pre-vowel U+06EC candidate)
    const { units: s2v13 } = analyzePair(2, 13);
    const alaUnit = s2v13.find(u => u.kufiText === 'أَلَآ' && u.primaryCategory !== 'waqf_and_mushaf_symbols');
    assert.ok(alaUnit, 'Must detect 2:13 أَلَآ vs اَ۬لَآ unit');
    assert.notStrictEqual(alaUnit.primaryCategory, 'canonical_qiraah');
    assert.strictEqual(alaUnit.facets.has06ECMarker, true);
    assert.strictEqual(alaUnit.facets.isQiraahCandidate, true);
    assert.ok(alaUnit.verificationStatus === 'candidate' || alaUnit.verificationStatus === 'unresolved');

    // 12:11 تَأْمَ۫نَّا ↔ تَامَ۬نَّا (non-initial U+06EC candidate)
    const { units: s12v11 } = analyzePair(12, 11, 11);
    const tamannaUnit = s12v11.find(u => u.madaniText.includes('\u06EC'));
    assert.ok(tamannaUnit, 'Must detect 12:11 تَامَ۬نَّا unit');
    assert.notStrictEqual(tamannaUnit.primaryCategory, 'canonical_qiraah');
    assert.strictEqual(tamannaUnit.facets.has06ECMarker, true);
    assert.strictEqual(tamannaUnit.facets.isQiraahCandidate, true);
    assert.ok(tamannaUnit.verificationStatus === 'candidate' || tamannaUnit.verificationStatus === 'unresolved');

    // Uncatalogued diacritic diff synthetic check (فَيَغْفِرُ vs فَيَغْفِرْ in an uncatalogued surah)
    const { spans: synthSpans } = alignVerseSegments(
      [{ ayahNumber: 1, text: 'فَيَغْفِرُ' }],
      [{ ayahNumber: 1, text: 'فَيَغْفِرْ' }],
      99
    );
    const synthUnits = classifyAlignedSpan(synthSpans[0], { surahNumber: 99, spanIndex: 0 });
    assert.strictEqual(synthUnits[0].primaryCategory, 'diacritic_diff');
    assert.strictEqual(synthUnits[0].facets.isQiraahCandidate, true);
    assert.strictEqual(synthUnits[0].verificationStatus, 'candidate');

    // Non-sukun hamza change (2:67 هُزُوًۭا vs هُزُؤاٗ) MUST stay candidate lexical_variant, NEVER canonical_qiraah
    const { units: s2v67 } = analyzePair(2, 67);
    const huzuwan = s2v67.find(u => u.kufiText.includes('هُزُو'));
    assert.ok(huzuwan);
    assert.strictEqual(huzuwan.primaryCategory, 'lexical_variant');
    assert.strictEqual(huzuwan.verificationStatus, 'candidate');

    // أ vs إ vocalization diff (3:49 أَنِّىٓ vs إِنِّيَ) MUST stay candidate, NEVER verified pure hamza seat rasm
    const { units: s3v49 } = analyzePair(3, 49);
    const anni = s3v49.find(u => u.kufiText.includes('أَنِّىٓ'));
    assert.ok(anni);
    assert.strictEqual(anni.verificationStatus, 'candidate');

    // 2:35 ٱسْكُنْ vs اُ۟سْكُنَ has NO dagger alif -> MUST NOT match dagger-alif rule
    const { units: s2v35 } = analyzePair(2, 35);
    const uskun = s2v35.find(u => u.kufiText === 'ٱسْكُنْ');
    assert.ok(uskun);
    assert.strictEqual(uskun.facets.hasDaggerAlifDiff, false);
  });

  test('4. Strict separation: lexical_variant vs insertion_omission and dagger alif dual behavior', () => {
    // Two distinct 1:1 opposing words (uncatalogued) -> lexical_variant (NEVER insertion_omission)
    const { spans: lexSpans } = alignVerseSegments(
      [{ ayahNumber: 1, text: 'تَعْمَلُونَ' }],
      [{ ayahNumber: 1, text: 'يَعْمَلُونَ' }],
      99
    );
    const lexUnits = classifyAlignedSpan(lexSpans[0], { surahNumber: 99, spanIndex: 0 });
    assert.strictEqual(lexUnits[0].primaryCategory, 'lexical_variant');
    assert.notStrictEqual(lexUnits[0].primaryCategory, 'insertion_omission');

    // Pure insertion/omission (1:0 uncatalogued) -> insertion_omission
    const { spans: insSpans } = alignVerseSegments(
      [{ ayahNumber: 1, text: 'ٱللَّهُ هُوَ ٱلْعَلِيمُ' }],
      [{ ayahNumber: 1, text: 'ٱللَّهُ ٱلْعَلِيمُ' }],
      99
    );
    const insUnits = insSpans.flatMap((sp, idx) =>
      classifyAlignedSpan(sp, { surahNumber: 99, spanIndex: idx })
    );
    const insOnly = insUnits.find(u => u.kufiText === 'هُوَ');
    assert.ok(insOnly);
    assert.strictEqual(insOnly.primaryCategory, 'insertion_omission');

    // Pure representational dagger alif (كِتَٰبُ vs كِتَابُ) -> rasm_orthography (verified)
    const { spans: dagSpans } = alignVerseSegments(
      [{ ayahNumber: 1, text: 'ٱلْكِتَٰبُ' }],
      [{ ayahNumber: 1, text: 'ٱلْكِتَابُ' }],
      99
    );
    const dagUnits = classifyAlignedSpan(dagSpans[0], { surahNumber: 99, spanIndex: 0 });
    assert.strictEqual(dagUnits[0].primaryCategory, 'rasm_orthography');
    assert.strictEqual(dagUnits[0].facets.hasDaggerAlifDiff, true);
    assert.strictEqual(dagUnits[0].verificationStatus, 'verified');

    // Uncatalogued dagger alif difference without explicit alif -> rasm_orthography (candidate)
    const { spans: uncatDag } = alignVerseSegments(
      [{ ayahNumber: 1, text: 'مَٰلِكِ' }],
      [{ ayahNumber: 1, text: 'مَلِكِ' }],
      99
    );
    const uncatUnits = classifyAlignedSpan(uncatDag[0], { surahNumber: 99, spanIndex: 0 });
    assert.strictEqual(uncatUnits[0].primaryCategory, 'rasm_orthography');
    assert.strictEqual(uncatUnits[0].facets.hasDaggerAlifDiff, true);
    assert.strictEqual(uncatUnits[0].facets.isQiraahCandidate, true);
    assert.strictEqual(uncatUnits[0].verificationStatus, 'candidate');
  });

  test('5. Performance-only isolation, encoding conventions, and waqf symbol isolation', () => {
    // 2:6 عَلَيْهِمْ vs عَلَيْهِمُۥٓ -> isolated silat_meem_jam performanceOnly
    const { units: s2v6 } = analyzePair(2, 6);
    const silatUnit = s2v6.find(u => u.madaniText.includes('عَلَيْهِمُۥٓ'));
    assert.ok(silatUnit, 'Must detect 2:6 عَلَيْهِمْ vs عَلَيْهِمُۥٓ');
    assert.strictEqual(silatUnit.facets.isPerformanceOnly, true);
    assert.strictEqual(silatUnit.facets.performanceType, 'silat_meem_jam');
    assert.strictEqual(silatUnit.verificationStatus, 'non_substantive');

    // 1:1 pure encoding + waqf symbol separation: بِٱلْغَيْبِ vs بِالْغَيْبِۖ -> encoding_convention + waqf_and_mushaf_symbols
    const { spans: encSpans } = alignVerseSegments(
      [{ ayahNumber: 1, text: 'قَالُوا۟ بِٱلْغَيْبِ ۘ' }],
      [{ ayahNumber: 1, text: 'قَالُواْ بِٱلْغَيْبِۖ' }],
      99
    );
    const encUnits = encSpans.flatMap((sp, idx) =>
      classifyAlignedSpan(sp, { surahNumber: 99, spanIndex: idx })
    );
    const qaluUnit = encUnits.find(u => u.kufiText.includes('قَالُوا۟'));
    assert.ok(qaluUnit);
    assert.strictEqual(qaluUnit.primaryCategory, 'encoding_convention');
    assert.strictEqual(qaluUnit.verificationStatus, 'non_substantive');

    const summary = summarizeDifferenceUnits([silatUnit, qaluUnit]);
    assert.strictEqual(summary.totalUniqueUnits, 2);
    assert.strictEqual(summary.totalUniqueSubstantiveDiffs, 0, 'Performance & encoding units must NOT inflate substantive count');
  });

  test('6. Principle 1 localization & zero statistical double-counting across secondaryTags', () => {
    // 2:181 بَعْدَمَا ↔ بَعْدَ مَا -> compound rasm_orthography affecting only those tokens, zero leak to سَمِعَهُۥ
    const { units: s2v181 } = analyzePair(2, 181);
    const compoundUnit = s2v181.find(u => u.kufiText === 'بَعْدَمَا');
    assert.ok(compoundUnit);
    assert.strictEqual(compoundUnit.primaryCategory, 'rasm_orthography');
    assert.strictEqual(compoundUnit.facets.isCompoundSplitJoin, true);
    // Identical word سَمِعَهُۥ must have NO substantive diff unit
    const samiaUnit = s2v181.find(u => u.kufiText === 'سَمِعَهُۥ');
    assert.strictEqual(samiaUnit, undefined, 'Identical word سَمِعَهُۥ must NOT receive any DifferenceUnit');

    // Zero double counting when a unit has primaryCategory='canonical_qiraah' AND secondaryTags=['lexical_variant', 'rasm_orthography']
    const { units: s1v4 } = analyzePair(1, 4);
    const malik = s1v4.find(u => u.primaryCategory === 'canonical_qiraah')!;
    const { units: s2v132 } = analyzePair(2, 132);
    const wassa = s2v132.find(u => u.primaryCategory === 'canonical_qiraah')!;
    const summary = summarizeDifferenceUnits([malik, wassa]);
    assert.strictEqual(summary.totalUniqueUnits, 2);
    assert.strictEqual(summary.totalUniqueSubstantiveDiffs, 2, 'Secondary tags must NEVER inflate totalUniqueSubstantiveDiffs');
    assert.strictEqual(summary.byPrimaryCategory.canonical_qiraah, 2);
    assert.strictEqual(summary.byTagFilterMatch.canonical_qiraah, 2);
    assert.strictEqual(summary.byTagFilterMatch.rasm_orthography, 1);
    assert.strictEqual(summary.byTagFilterMatch.lexical_variant, 1);
  });
});
