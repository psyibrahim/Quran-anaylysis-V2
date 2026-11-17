import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { alignVerseSegments } from '../src/utils/mushafDiff/alignment';
import { QuranSurahCorpus } from '../src/types';

describe('Batch 2: Bounded Deterministic N:M Alignment & Interior Verse Boundaries', () => {
  const rootDir = process.cwd();
  const kufi: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8')
  );
  const madani: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
  );

  test('1. Correctly aligns compound splits/joins (1:M and N:1) without downstream drift', () => {
    // 2:K181 / 2:M180: بَعْدَمَا ↔ بَعْدَ مَا
    const b181 = alignVerseSegments(
      [{ ayahNumber: 181, text: kufi[1].ayahs[180].textUthmani }],
      [{ ayahNumber: 180, text: madani[1].ayahs[179].textUthmani }],
      2
    );
    const compound181 = b181.spans.find(sp => sp.relationKind === '1:M');
    assert.ok(compound181, '2:181 must detect 1:M span for بَعْدَمَا ↔ بَعْدَ مَا');
    assert.equal(compound181.kufiUnits[0].cleanQuranic, 'بَعْدَمَا');
    assert.deepEqual(
      compound181.madaniUnits.map(u => u.cleanQuranic),
      ['بَعْدَ', 'مَا']
    );
    assert.equal(b181.spans.filter(s => s.relationKind === '1:0' || s.relationKind === '0:1').length, 0);

    // 36:K22 / 36:M21: وَمَا لِىَ ↔ وَمَالِيَ (N:1) + فَطَرَنِى ↔ فَطَرَنِے intact downstream!
    const y22 = alignVerseSegments(
      [{ ayahNumber: 22, text: kufi[35].ayahs[21].textUthmani }],
      [{ ayahNumber: 21, text: madani[35].ayahs[20].textUthmani }],
      36
    );
    const compound36 = y22.spans.find(sp => sp.relationKind === 'N:1');
    assert.ok(compound36, '36:22 must detect N:1 span for وَمَا لِىَ ↔ وَمَالِيَ');
    const fatarani = y22.spans.find(sp => sp.kufiUnits.some(u => u.cleanQuranic.includes('فَطَرَنِ')));
    assert.ok(fatarani);
    assert.equal(fatarani.relationKind, '1:1');
    assert.ok(fatarani.madaniUnits[0].cleanQuranic.includes('فَطَرَنِ'), 'فَطَرَنِى must align 1:1 with فَطَرَنِے');

    // 72:16: وَأَلَّوِ ↔ وَأَن لَّوِ
    const j16 = alignVerseSegments(
      [{ ayahNumber: 16, text: kufi[71].ayahs[15].textUthmani }],
      [{ ayahNumber: 16, text: madani[71].ayahs[15].textUthmani }],
      72
    );
    assert.ok(j16.spans.some(sp => sp.relationKind === '1:M' && sp.kufiUnits[0].cleanQuranic === 'وَأَلَّوِ'));

    // 40:26: أَوْ أَن ↔ وَأَنْ via catalog multiword rule
    const g26 = alignVerseSegments(
      [{ ayahNumber: 26, text: kufi[39].ayahs[25].textUthmani }],
      [{ ayahNumber: 26, text: madani[39].ayahs[25].textUthmani }],
      40
    );
    assert.ok(
      g26.spans.some(
        sp =>
          sp.relationKind === 'N:1' &&
          sp.alignmentCost.justification === 'catalog_multiword_rule' &&
          sp.madaniUnits[0].cleanQuranic === 'وَأَنْ'
      ),
      '40:26 must align أَوْ أَن ↔ وَأَنْ cleanly as N:1'
    );
  });

  test('2. Handles deletion/insertion (57:24 هُوَ) and prevents alignment cascade in 2:71 & 48:29', () => {
    // 57:K24 / 57:M23: هُوَ deleted cleanly
    const h24 = alignVerseSegments(
      [{ ayahNumber: 24, text: kufi[56].ayahs[23].textUthmani }],
      [{ ayahNumber: 23, text: madani[56].ayahs[22].textUthmani }],
      57
    );
    const gaps = h24.spans.filter(sp => sp.relationKind === '1:0' || sp.relationKind === '0:1');
    assert.equal(gaps.length, 1);
    assert.equal(gaps[0].kufiUnits[0].cleanQuranic, 'هُوَ');

    // 2:K71 / 2:M70: ٱلْـَٰٔنَ جِئْتَ ↔ اُ۬لَٰنَ جِيـْٔتَ (no cascade!)
    const b71 = alignVerseSegments(
      [{ ayahNumber: 71, text: kufi[1].ayahs[70].textUthmani }],
      [{ ayahNumber: 70, text: madani[1].ayahs[69].textUthmani }],
      2
    );
    const jitaSpan = b71.spans.find(sp => sp.kufiUnits.some(u => u.cleanQuranic === 'جِئْتَ'));
    assert.ok(jitaSpan);
    assert.equal(jitaSpan.relationKind, '1:1');
    assert.equal(jitaSpan.madaniUnits[0].cleanQuranic, 'جِيـْٔتَ');

    // 48:29: شَطْـَٔهُۥ فَـَٔازَرَهُۥ aligned 1:1 with zero gaps
    const f29 = alignVerseSegments(
      [{ ayahNumber: 29, text: kufi[47].ayahs[28].textUthmani }],
      [{ ayahNumber: 29, text: madani[47].ayahs[28].textUthmani }],
      48
    );
    assert.equal(f29.spans.filter(sp => sp.relationKind !== '1:1').length, 0);
  });

  test('3. Prevents arbitrary N:M merging and swallowing of exact L2 interior matches', () => {
    // Synthetic adversarial test: two unrelated replacements flanking an identical anchor word
    const res = alignVerseSegments(
      [{ ayahNumber: 1, text: 'كَتَبَ ٱللَّهُ سَمِيعٌ' }],
      [{ ayahNumber: 1, text: 'نَصَرَ اَ۬للَّهُ بَصِيرٌ' }],
      999
    );
    assert.equal(
      res.spans.some(sp => sp.relationKind === 'N:M' || sp.relationKind === 'N:1' || sp.relationKind === '1:M'),
      false,
      'Must NOT arbitrarily merge unrelated words or swallow matching interior word ٱللَّهُ'
    );
    const allahSpan = res.spans.find(sp => sp.kufiUnits[0]?.cleanQuranic === 'ٱللَّهُ');
    assert.ok(allahSpan && allahSpan.relationKind === '1:1');
  });

  test('4. Resolves interior verse boundaries accurately inside split/merged ayahs and N:M spans', () => {
    // Real split ayah: 6:K73 ↔ 6:M73 + 6:M74
    const s6k73 = alignVerseSegments(
      [{ ayahNumber: 73, text: kufi[5].ayahs[72].textUthmani }],
      [
        { ayahNumber: 73, text: madani[5].ayahs[72].textUthmani },
        { ayahNumber: 74, text: madani[5].ayahs[73].textUthmani },
      ],
      6
    );
    const boundarySpan = s6k73.spans.find(sp => sp.internalVerseBoundaries.length > 0);
    assert.ok(boundarySpan, 'Must locate Madani verse 73 boundary');
    const b = boundarySpan.internalVerseBoundaries[0];
    assert.equal(b.endedAyahNumber, 73);
    assert.equal(boundarySpan.kufiUnits[b.afterKufiLocalIdx!].cleanQuranic, 'فَيَكُونُ');

    // Synthetic interior boundary falling inside a 1:2 compound (e.g. Ayah 1 ends at بَعْدَ, Ayah 2 starts at مَا)
    const interiorCompound = alignVerseSegments(
      [{ ayahNumber: 1, text: 'قَالَ بَعْدَمَا جَآءَ' }],
      [
        { ayahNumber: 1, text: 'قَالَ بَعْدَ' },
        { ayahNumber: 2, text: 'مَا جَآءَ' },
      ],
      999
    );
    const nmWithInterior = interiorCompound.spans.find(
      sp => sp.relationKind === '1:M' && sp.internalVerseBoundaries.length > 0
    );
    assert.ok(nmWithInterior, 'Must capture boundary INSIDE the 1:M span');
    const ib = nmWithInterior.internalVerseBoundaries[0];
    assert.equal(ib.endedAyahNumber, 1);
    assert.equal(ib.afterMadaniLocalIdx, 0, 'Must end after بَعْدَ (index 0), NOT after the whole span (index 1)');
  });

  test('5. Determinism: repeated runs produce byte-identical alignment spans', () => {
    const kText = kufi[1].ayahs[84].textUthmani;
    const mText = madani[1].ayahs[83].textUthmani;
    const run1 = alignVerseSegments([{ ayahNumber: 85, text: kText }], [{ ayahNumber: 84, text: mText }], 2);
    const run2 = alignVerseSegments([{ ayahNumber: 85, text: kText }], [{ ayahNumber: 84, text: mText }], 2);
    assert.deepStrictEqual(run1.spans, run2.spans);
  });
});
