import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { QuranSurahCorpus } from '../src/types';
import {
  analyzeSurahDivergence,
  resolveAyahSelection,
} from '../src/utils/mushafVerseDiff';

describe('Mushaf Ayah Selection & Verse Boundary Protection (Bidirectional)', () => {
  const rootDir = process.cwd();
  const kufi: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8')
  );
  const madani: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
  );

  test('1. Regression: Surah 2 Ayah 199..202 raw correspondence, AlignedSpan, and internal boundary', () => {
    const kSurah2 = kufi[1].ayahs;
    const mSurah2 = madani[1].ayahs;
    const analysis = analyzeSurahDivergence(2, kSurah2, mSurah2);

    // Raw text / dataset correspondence check
    const m199 = mSurah2.find(a => a.numberInSurah === 199)!;
    const m200 = mSurah2.find(a => a.numberInSurah === 200)!;
    assert.deepEqual(m199.numberInHafs, [200, 201]);
    assert.deepEqual(m200.numberInHafs, [202]);

    // Kufi 200 and 201 merge into Madani 199; Kufi 202 aligns 1:1 (shifted) with Madani 200
    assert.deepEqual(analysis.kufiShiftMap.get(200)?.mappedNumbers, [199]);
    assert.deepEqual(analysis.kufiShiftMap.get(201)?.mappedNumbers, [199]);
    assert.deepEqual(analysis.kufiShiftMap.get(202)?.mappedNumbers, [200]);
    assert.deepEqual(analysis.madaniShiftMap.get(199)?.mappedNumbers, [200, 201]);
    assert.deepEqual(analysis.madaniShiftMap.get(200)?.mappedNumbers, [202]);

    // Check internal verse boundary inside Madani 199 ends exactly at Kufi 200's last word (خَلَٰقٍ)
    const m199Shift = analysis.madaniShiftMap.get(199)!;
    assert.equal(m199Shift.crossVerseBreaks.length, 1);
    assert.equal(m199Shift.crossVerseBreaks[0].counterpartAyahNumber, 200);
    assert.equal(m199Shift.crossVerseBreaks[0].anchorConfidence, 'exact_token');

    const m199Tokens = analysis.madaniWordDiffs.get(199)!;
    const breakWord = m199Tokens.find(
      t => t.kind === 'word' && t.wordIndex === m199Shift.crossVerseBreaks[0].wordIndex
    );
    assert.ok(breakWord);
    assert.ok(
      breakWord.clean.includes('خَلَٰق'),
      `Expected Kufi 200 internal break inside Madani 199 at خَلَٰقٍ, got ${breakWord.clean}`
    );

    // Check AlignedSpans never jump across Madani 199 vs Madani 200
    const m200Spans = analysis.v2Analysis.spans.filter(sp =>
      sp.madaniUnits.some(u => u.sourceAyahNumber === 200)
    );
    assert.ok(m200Spans.length > 0, 'Madani 200 must have aligned spans');
    assert.ok(
      m200Spans.every(
        sp =>
          sp.kufiUnits.every(u => u.sourceAyahNumber === 202) &&
          sp.madaniUnits.every(u => u.sourceAyahNumber === 200)
      ),
      'Madani 200 spans must exclusively belong to Kufi 202 ↔ Madani 200'
    );

    const m199Spans = analysis.v2Analysis.spans.filter(sp =>
      sp.madaniUnits.some(u => u.sourceAyahNumber === 199)
    );
    assert.ok(m199Spans.length > 0, 'Madani 199 must have aligned spans');
    assert.ok(
      m199Spans.every(
        sp =>
          sp.kufiUnits.every(u => u.sourceAyahNumber === 200 || u.sourceAyahNumber === 201) &&
          sp.madaniUnits.every(u => u.sourceAyahNumber === 199)
      ),
      'Madani 199 spans must exclusively belong to Kufi 200..201 ↔ Madani 199 (never 202)'
    );
  });

  test('2. Bidirectional selection for Surah 2:200 (Warsh->Hafs and Hafs->Warsh) without cross-numbering leak', () => {
    const analysis = analyzeSurahDivergence(2, kufi[1].ayahs, madani[1].ayahs);

    // Warsh 200 clicked -> must select ONLY Warsh 200 and Hafs 202 (NOT Warsh 202 or Hafs 200/201)
    const selWarsh200 = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: 200 }, analysis)!;
    assert.deepEqual(selWarsh200.selectedMadaniAyahs, [200]);
    assert.deepEqual(selWarsh200.selectedKufiAyahs, [202]);

    // Hafs 200 clicked -> must select ONLY Hafs 200 and Warsh 199 (NOT Warsh 200, NOT Hafs 201)
    const selHafs200 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 200 }, analysis)!;
    assert.deepEqual(selHafs200.selectedKufiAyahs, [200]);
    assert.deepEqual(selHafs200.selectedMadaniAyahs, [199]);

    // Hafs 201 clicked -> must select ONLY Hafs 201 and Warsh 199
    const selHafs201 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 201 }, analysis)!;
    assert.deepEqual(selHafs201.selectedKufiAyahs, [201]);
    assert.deepEqual(selHafs201.selectedMadaniAyahs, [199]);

    // Warsh 199 clicked -> genuinely merges Hafs [200, 201], while Warsh column selects ONLY 199
    const selWarsh199 = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: 199 }, analysis)!;
    assert.deepEqual(selWarsh199.selectedMadaniAyahs, [199]);
    assert.deepEqual(selWarsh199.selectedKufiAyahs, [200, 201]);

    // Hafs 202 clicked -> selects ONLY Hafs 202 and Warsh 200
    const selHafs202 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 202 }, analysis)!;
    assert.deepEqual(selHafs202.selectedKufiAyahs, [202]);
    assert.deepEqual(selHafs202.selectedMadaniAyahs, [200]);

    // Split ayah check: Surah 2 Hafs 255 <-> Warsh [253, 254]
    const selHafs255 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 255 }, analysis)!;
    assert.deepEqual(selHafs255.selectedKufiAyahs, [255]);
    assert.deepEqual(selHafs255.selectedMadaniAyahs, [253, 254]);

    const selWarsh253 = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: 253 }, analysis)!;
    assert.deepEqual(selWarsh253.selectedMadaniAyahs, [253]);
    assert.deepEqual(selWarsh253.selectedKufiAyahs, [255]);
  });

  test('3. Basmalah handling: Surah 1 Kufi 1 must NOT highlight Madani 1', () => {
    const analysis = analyzeSurahDivergence(1, kufi[0].ayahs, madani[0].ayahs);
    const selKufi1 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 1 }, analysis)!;
    assert.deepEqual(selKufi1.selectedKufiAyahs, [1]);
    assert.deepEqual(selKufi1.selectedMadaniAyahs, []);

    const selKufi2 = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: 2 }, analysis)!;
    assert.deepEqual(selKufi2.selectedKufiAyahs, [2]);
    assert.deepEqual(selKufi2.selectedMadaniAyahs, [1]);

    const selMadani1 = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: 1 }, analysis)!;
    assert.deepEqual(selMadani1.selectedMadaniAyahs, [1]);
    assert.deepEqual(selMadani1.selectedKufiAyahs, [2]);
  });

  test('4. Exhaustive 114-surah invariant: verse boundary integrity & symmetric selection across all 6236/6214 ayahs', () => {
    for (let sIdx = 0; sIdx < kufi.length; sIdx++) {
      const sNum = sIdx + 1;
      const kAyahs = kufi[sIdx].ayahs;
      const mAyahs = madani[sIdx].ayahs;
      const analysis = analyzeSurahDivergence(sNum, kAyahs, mAyahs);

      // 4a. No interpolated/fuzzy interior verse boundaries anywhere in the 114 surahs,
      // and no AlignedSpan ever merges units outside their mapped ayah correspondence group
      for (const sp of analysis.v2Analysis.spans) {
        for (const boundary of sp.internalVerseBoundaries) {
          assert.equal(
            boundary.anchorConfidence,
            'exact_token',
            `Surah ${sNum}: boundary for ayah ${boundary.endedAyahNumber} must be exact_token`
          );
        }
        const spKufiAyahs = Array.from(new Set(sp.kufiUnits.map(u => u.sourceAyahNumber)));
        const spMadaniAyahs = Array.from(new Set(sp.madaniUnits.map(u => u.sourceAyahNumber)));
        for (const kAyahNum of spKufiAyahs) {
          const mappedMadani = analysis.kufiShiftMap.get(kAyahNum)?.mappedNumbers || [];
          for (const mAyahNum of spMadaniAyahs) {
            assert.ok(
              mappedMadani.includes(mAyahNum),
              `Surah ${sNum}: AlignedSpan merged Kufi ${kAyahNum} with unmapped Madani ${mAyahNum}`
            );
          }
        }
      }

      // 4b. Every Kufi ayah click selects strictly [kNum] on Kufi side and reciprocal counterparts on Madani side
      for (const kAyah of kAyahs) {
        const kNum = kAyah.numberInSurah;
        const sel = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: kNum }, analysis)!;
        assert.deepEqual(sel.selectedKufiAyahs, [kNum]);
        for (const mNum of sel.selectedMadaniAyahs) {
          const reverseSel = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: mNum }, analysis)!;
          assert.ok(
            reverseSel.selectedKufiAyahs.includes(kNum),
            `Surah ${sNum}: Kufi ${kNum} -> Madani ${mNum} must be symmetric in reverse`
          );
        }
      }

      // 4c. Every Madani ayah click selects strictly [mNum] on Madani side and reciprocal counterparts on Kufi side
      for (const mAyah of mAyahs) {
        const mNum = mAyah.numberInSurah;
        const sel = resolveAyahSelection({ sourceMushaf: 'madani', anchorAyah: mNum }, analysis)!;
        assert.deepEqual(sel.selectedMadaniAyahs, [mNum]);
        assert.ok(
          sel.selectedKufiAyahs.length >= 1,
          `Surah ${sNum}: Madani ${mNum} must map to at least one Kufi ayah`
        );
        for (const kNum of sel.selectedKufiAyahs) {
          const reverseSel = resolveAyahSelection({ sourceMushaf: 'kufi', anchorAyah: kNum }, analysis)!;
          assert.ok(
            reverseSel.selectedMadaniAyahs.includes(mNum),
            `Surah ${sNum}: Madani ${mNum} -> Kufi ${kNum} must be symmetric in reverse`
          );
        }
      }
    }
  });
});
