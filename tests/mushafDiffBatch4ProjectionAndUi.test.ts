import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QuranSurahCorpus } from '../src/types';
import {
  analyzeSurahDivergence,
  buildDisplayProjection,
  computeSurahProjections,
  DEFAULT_LAYER_VISIBILITY,
  LayerVisibilityConfig,
} from '../src/utils/mushafVerseDiff';
import { MushafAyahCard } from '../src/components/MushafAyahCard';
import { MushafVerseAnalysisCard } from '../src/components/MushafVerseAnalysisCard';
import { MushafShiftRibbon } from '../src/components/MushafShiftRibbon';
import { MushafDifferenceToolbar } from '../src/components/MushafDifferenceToolbar';
import { computeAllGlobalDiffs } from '../src/components/MushafGlobalDiffModal';

describe('Mushaf Diff V2 — Batch 4: Independent DisplayProjection & Migrated UI Consumers', () => {
  const rootDir = process.cwd();
  const kufi: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/quranCorpus.json'), 'utf8')
  );
  const madani: QuranSurahCorpus[] = JSON.parse(
    fs.readFileSync(path.resolve(rootDir, 'src/data/madani/quranCorpus_madani.json'), 'utf8')
  );

  test('1. Independent per-Mushaf DisplayProjection & Principle 1 zero leakage onto untouched words', () => {
    // Surah 40 (Ghafir) Ayah 26 has 2:1 compound canonical difference (أَوْ أَن يَظْهَرَ ↔ وَأَن يَظْهَرَ)
    const s40K = kufi[39];
    const s40M = madani[39];
    const analysis = analyzeSurahDivergence(40, s40K.ayahs, s40M.ayahs);
    const { kufiProjections, madaniProjections } = computeSurahProjections(
      analysis.v2Analysis,
      DEFAULT_LAYER_VISIBILITY
    );

    const kEntry26 = analysis.v2Analysis.kufiAyahEntries.get(26)!;
    const mAyahNum26 = analysis.kufiShiftMap.get(26)!.mappedNumbers[0];
    const kProj26 = kufiProjections.get(26)!;
    const mProj26 = madaniProjections.get(mAyahNum26)!;

    // Kufi tokens أَوْ and أَن highlight together while unrelated neighbor words like فِرْعَوْنُ / دِينَكُمْ stay unhighlighted
    const firaunIdx = kEntry26.words.findIndex(w => w.cleanQuranic.includes('فِرْعَوْنُ'));
    const dinakumIdx = kEntry26.words.findIndex(w => w.cleanQuranic.includes('دِينَكُمْ'));
    assert.ok(firaunIdx >= 0 && dinakumIdx >= 0, 'Expected فِرْعَوْنُ and دِينَكُمْ in Ghafir 40:26');
    assert.equal(kProj26[firaunIdx].highlightColorCategory, null, 'Untouched word فِرْعَوْنُ must have null highlightColorCategory');
    assert.equal(kProj26[dinakumIdx].highlightColorCategory, null, 'Untouched neighbor دِينَكُمْ next to N:M span must have null highlightColorCategory');

    // Only affected words in Kufi (أَوْ أَن) and Madani (وَأَن) get canonical_qiraah projection
    const highlightedKufiWords = kProj26.filter(p => p.highlightColorCategory === 'canonical_qiraah');
    const highlightedMadaniWords = mProj26.filter(p => p.highlightColorCategory === 'canonical_qiraah');
    assert.ok(highlightedKufiWords.length >= 2, 'Kufi compound span أَوْ أَن must highlight both Kufi words');
    assert.ok(highlightedMadaniWords.length >= 1, 'Madani compound word وَأَن must highlight independently');
  });

  test('2. Dual-tagged units match EITHER primary or secondary filter without changing summary counts', () => {
    // Surah 1 (Al-Fatihah) Ayah 4 (Kufi 4 / Madani 3): مَٰلِكِ ↔ مَلِكِ has primary=canonical_qiraah, secondary=[rasm_orthography]
    const s1K = kufi[0];
    const s1M = madani[0];
    const analysis = analyzeSurahDivergence(1, s1K.ayahs, s1M.ayahs);
    const kEntry4 = analysis.v2Analysis.kufiAyahEntries.get(4)!;

    const unitMalik = kEntry4.differenceUnits.find(u => u.kufiText.includes('مَٰلِكِ'));
    assert.ok(unitMalik, 'Must find DifferenceUnit for 1:4 مَٰلِكِ');
    assert.equal(unitMalik.primaryCategory, 'canonical_qiraah');
    assert.ok(unitMalik.secondaryTags.includes('rasm_orthography'));

    // Visible under rasm_orthography filter alone (even when canonical_qiraah is OFF)
    const rasmOnlyConfig: LayerVisibilityConfig = {
      ...DEFAULT_LAYER_VISIBILITY,
      canonical_qiraah: false,
      lexical_variant: false,
      insertion_omission: false,
      rasm_orthography: true,
      diacritic_diff: false,
    };
    const projRasmOnly = buildDisplayProjection(
      kEntry4.words.length,
      kEntry4.differenceUnits,
      'kufi',
      rasmOnlyConfig
    );
    assert.equal(
      projRasmOnly[0].highlightColorCategory,
      'canonical_qiraah',
      'Dual-tagged unit appears under secondary filter while preserving its primary color'
    );

    // Turning filters on/off NEVER changes statistical totals (no double counting!)
    const s4StatsBefore = analysis.v2Analysis.summary.totalUniqueSubstantiveDiffs;
    const analysisAgain = analyzeSurahDivergence(1, s1K.ayahs, s1M.ayahs, rasmOnlyConfig);
    assert.equal(
      analysisAgain.v2Analysis.summary.totalUniqueSubstantiveDiffs,
      s4StatsBefore,
      'Unique statistical summary is invariant to visual filter configuration'
    );
  });

  test('3. Performance layer (silat meem jam, madd badal, tajweed) is OFF by default and toggles independently', () => {
    // Al-Baqarah 2:6 Kufi عَلَيْهِمْ vs Madani عَلَيْهِمُۥٓ (before ءَأَنذَرْتَهُمْ) has real Silat Meem Al-Jam'
    const s2K = kufi[1];
    const s2M = madani[1];
    const analysis = analyzeSurahDivergence(2, s2K.ayahs, s2M.ayahs);
    const kEntry6 = analysis.v2Analysis.kufiAyahEntries.get(6)!;

    const defaultProj6 = buildDisplayProjection(
      kEntry6.words.length,
      kEntry6.differenceUnits,
      'kufi',
      DEFAULT_LAYER_VISIBILITY
    );
    const alayhimIdx = kEntry6.words.findIndex(w => w.cleanQuranic === 'عَلَيْهِمْ');
    assert.ok(alayhimIdx >= 0, 'Expected عَلَيْهِمْ in Al-Baqarah 2:6');
    assert.equal(
      defaultProj6[alayhimIdx].highlightColorCategory,
      null,
      'Silat Meem Al-Jam word must remain UNCOLORED by default'
    );

    // Enable ONLY performanceSilatMeemJam
    const perfOnConfig: LayerVisibilityConfig = {
      ...DEFAULT_LAYER_VISIBILITY,
      performanceSilatMeemJam: true,
    };
    const perfProj6 = buildDisplayProjection(
      kEntry6.words.length,
      kEntry6.differenceUnits,
      'kufi',
      perfOnConfig
    );
    assert.equal(perfProj6[alayhimIdx].isPerformanceHighlighted, true);
    assert.notEqual(perfProj6[alayhimIdx].highlightColorCategory, null);
  });

  test('4. Independent daggerAlifOnly filter isolates dagger alif words without hiding reading status', () => {
    const s1K = kufi[0];
    const s1M = madani[0];
    const analysis = analyzeSurahDivergence(1, s1K.ayahs, s1M.ayahs);
    const daggerOnlyConfig: LayerVisibilityConfig = {
      ...DEFAULT_LAYER_VISIBILITY,
      daggerAlifOnly: true,
    };
    const { kufiProjections } = computeSurahProjections(analysis.v2Analysis, daggerOnlyConfig);
    // Ayah 1:4 مَٰلِكِ has dagger alif diff -> visible
    assert.equal(kufiProjections.get(4)![0].showDaggerAlifMarker, true);
    assert.equal(kufiProjections.get(4)![0].highlightColorCategory, 'canonical_qiraah');
  });

  test('5. MushafAyahCard renders coloringMode=none cleanly and places interior CrossVerseBreak accurately', () => {
    // Al-Fatihah 1:7 has split break inside Kufi Ayah 7 between Madani 6 and Madani 7
    const s1K = kufi[0];
    const s1M = madani[0];
    const analysis = analyzeSurahDivergence(1, s1K.ayahs, s1M.ayahs);
    const { kufiProjections } = computeSurahProjections(
      analysis.v2Analysis,
      DEFAULT_LAYER_VISIBILITY
    );

    const k7 = s1K.ayahs[6];
    const shift7 = analysis.kufiShiftMap.get(7)!;
    assert.ok(
      shift7.crossVerseBreaks.length >= 1,
      'Surah 1 Ayah 7 must have an interior cross-verse break separating Madani 6 and Madani 7'
    );

    const htmlAll = renderToStaticMarkup(
      React.createElement(MushafAyahCard, {
        id: 'kufi-ayah-7',
        mushaf: 'kufi',
        ayah: k7,
        ayahNum: 7,
        isSelected: false,
        shiftInfo: shift7,
        wordTokens: analysis.kufiWordDiffs.get(7),
        wordProjections: kufiProjections.get(7),
        coloringMode: 'all',
        wordDiffDepth: 'reading_only',
        showCrossVerseStops: true,
        fontSize: 'large',
        onSelectAyah: () => {},
        onWordClick: () => {},
      })
    );
    assert.ok(htmlAll.includes('فاصلة مدنية: نهاية آية 6'), 'Must render Madani ayah 6 boundary break inside Ayah 7');

    // coloringMode = none must render raw text with zero highlight CSS classes
    const htmlNone = renderToStaticMarkup(
      React.createElement(MushafAyahCard, {
        id: 'kufi-ayah-4-none',
        mushaf: 'kufi',
        ayah: s1K.ayahs[3],
        ayahNum: 4,
        isSelected: false,
        shiftInfo: analysis.kufiShiftMap.get(4),
        wordTokens: analysis.kufiWordDiffs.get(4),
        wordProjections: kufiProjections.get(4),
        coloringMode: 'none',
        wordDiffDepth: 'reading_only',
        showCrossVerseStops: false,
        fontSize: 'large',
        onSelectAyah: () => {},
        onWordClick: () => {},
      })
    );
    assert.ok(htmlNone.includes(s1K.ayahs[3].textUthmani));
    assert.ok(!htmlNone.includes('border-[#9A7234]'));
  });

  test('6. Migrated MushafVerseAnalysisCard & MushafShiftRibbon render unique V2 DifferenceUnits without errors', () => {
    const s1K = kufi[0];
    const s1M = madani[0];
    const analysis = analyzeSurahDivergence(1, s1K.ayahs, s1M.ayahs);

    const cardHtml = renderToStaticMarkup(
      React.createElement(MushafVerseAnalysisCard, {
        kufiAyahNum: 4,
        kufiAyah: s1K.ayahs[3],
        madaniAyahs: [s1M.ayahs[2]],
        kufiShiftInfo: analysis.kufiShiftMap.get(4),
        onClose: () => {},
        onNextDiff: () => {},
        onPrevDiff: () => {},
        hasDivergences: true,
      })
    );
    assert.ok(cardHtml.includes('اختلاف قرائي موثق'), 'Analysis card must show canonical_qiraah label');
    assert.ok(cardHtml.includes('موثق علمياً'), 'Analysis card must show verification status badge');
    assert.ok(cardHtml.includes('المرجع العلمي'), 'Analysis card must render scholarly source reference');

    const ribbonHtml = renderToStaticMarkup(
      React.createElement(MushafShiftRibbon, {
        analysis,
        highlightedAyah: 4,
        onSelectAyah: () => {},
        onJumpNextDiff: () => {},
        onJumpPrevDiff: () => {},
      })
    );
    assert.ok(ribbonHtml.includes('خريطة فواصل الآيات'));
  });

  test('7. MushafDifferenceToolbar renders granular layer controls & GlobalDiff preserves dominant verificationStatus', () => {
    const toolbarHtml = renderToStaticMarkup(
      React.createElement(MushafDifferenceToolbar, {
        coloringMode: 'all',
        setColoringMode: () => {},
        wordDiffDepth: 'reading_only',
        setWordDiffDepth: () => {},
        showCrossVerseStops: true,
        setShowCrossVerseStops: () => {},
        layerVisibility: DEFAULT_LAYER_VISIBILITY,
        setLayerVisibility: () => {},
        ayahFilter: 'all',
        setAyahFilter: () => {},
        isRangeActive: false,
        setIsRangeActive: () => {},
        rangeStartAyah: 1,
        setRangeStartAyah: () => {},
        rangeEndAyah: 7,
        setRangeEndAyah: () => {},
        divergentCount: 2,
        wordDiffCount: 1,
        totalVersesCount: 7,
        highlightedAyah: null,
        onJumpToAyah: () => {},
        onJumpNextDiff: () => {},
        onJumpPrevDiff: () => {},
        divergentAyahNumbers: [1, 4],
        isSyncLocked: true,
        setIsSyncLocked: () => {},
        fontSize: 'large',
        setFontSize: () => {},
        viewMode: 'advanced',
        setViewMode: () => {},
        onOpenGlobalSearch: () => {},
        onExportCSV: () => {},
        onPrint: () => {},
      })
    );
    assert.ok(toolbarHtml.includes('سجل الفروق (114)'));
    assert.ok(toolbarHtml.includes('خيارات متقدمة'));

    // Al-Baqarah 2:140 has dominant lexical_variant (candidate) alongside verified rasm_orthography (إِبْرَٰهِۦمَ)
    const s2Only = computeAllGlobalDiffs([kufi[1]], [madani[1]]);
    const v2_140 = s2Only.find(d => d.kufiAyahNumber === 140 && d.type === 'lexical');
    assert.ok(v2_140, 'Expected Al-Baqarah 2:140 lexical record');
    assert.strictEqual(v2_140.primaryCategory, 'lexical_variant');
    assert.strictEqual(
      v2_140.verificationStatus,
      'candidate',
      'Dominant candidate lexical_variant must NOT be promoted to verified by a co-occurring verified unit'
    );
  });
});
