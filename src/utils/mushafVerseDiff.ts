/**
 * mushafVerseDiff.ts
 * Unified V2 Mushaf Divergence API wrapping the modular V2 pipeline:
 *   normalization (allowlist + L0-L3 + isolated L4) ->
 *   bounded N:M alignment (with interior verse boundaries) ->
 *   farshCatalog-backed DifferenceUnit classification ->
 *   per-Mushaf DisplayProjection.
 */

import { QuranAyah } from '../types';
import { classifyAlignedSpan } from './mushafDiff/classification';
import {
  analyzeSurahDivergenceV2,
  AyahRenderToken,
  V2AyahEntry,
  V2SurahAnalysis,
} from './mushafDiff/engine';
import { tokenizeAyahText } from './mushafDiff/normalization';
import {
  buildDisplayProjection,
  DEFAULT_LAYER_VISIBILITY,
  getCategoryVisualMeta,
  getVerificationStatusLabelAr,
} from './mushafDiff/projection';
import {
  AlignedSpan,
  DiffCategory,
  DifferenceUnit,
  LayerVisibilityConfig,
  VerificationStatus,
  WordDisplayProjection,
} from './mushafDiff/types';

export type {
  AyahRenderToken,
  DiffCategory,
  DifferenceUnit,
  LayerVisibilityConfig,
  V2AyahEntry,
  V2SurahAnalysis,
  VerificationStatus,
  WordDisplayProjection,
};

export {
  buildDisplayProjection,
  DEFAULT_LAYER_VISIBILITY,
  getCategoryVisualMeta,
  getVerificationStatusLabelAr,
};

export type VerseShiftType = 'exact' | 'shifted' | 'split' | 'merged';
export type WordDiffType = 'identical' | 'lexical_diff' | 'reading_diff' | 'orthographic_diff';

export interface CrossVerseBreak {
  wordIndex: number; // 0-indexed word inside ayah (local QuranWordUnit index) after which counterpart ended
  counterpartAyahNumber: number;
  counterpartMushaf: 'kufi' | 'madani';
  anchorConfidence?: 'exact_token' | 'interpolated_interior';
  label: string;
}

export interface AyahShiftInfo {
  mushaf: 'kufi' | 'madani';
  surahNumber: number;
  numberInSurah: number;
  type: VerseShiftType;
  shiftOffset: number;
  mappedNumbers: number[];
  isSplitPart?: boolean;
  isMergedMulti?: boolean;
  badgeLabel: string;
  description: string;
  crossVerseBreaks: CrossVerseBreak[];
  hasWordDiff: boolean;
  wordDiffCount: number;
  hasLexicalDiff: boolean;
  lexicalDiffCount: number;
  hasReadingDiff: boolean;
  readingDiffCount: number;
  /** Unique V2 DifferenceUnits intersecting this ayah */
  differenceUnits: DifferenceUnit[];
}

export interface WordTokenAnalysis {
  kind: 'word' | 'symbol';
  raw: string;
  clean: string;
  wordIndex?: number;
  type: WordDiffType;
  primaryCategory: DiffCategory;
  secondaryTags: DiffCategory[];
  verificationStatus: VerificationStatus;
  unit?: DifferenceUnit;
  partner?: string;
  partnerType?: WordDiffType;
  explanation?: string;
  sourceRef?: string;
}

export interface SurahDivergenceAnalysis {
  surahNumber: number;
  kufiAyahsCount: number;
  madaniAyahsCount: number;
  ayahDifference: number;
  exactMatchesCount: number;
  shiftedVersesCount: number;
  splitVersesCount: number;
  mergedVersesCount: number;
  totalWordDifferences: number;
  totalLexicalDifferences: number;
  totalReadingDifferences: number;
  kufiShiftMap: Map<number, AyahShiftInfo>;
  madaniShiftMap: Map<number, AyahShiftInfo>;
  kufiWordDiffs: Map<number, WordTokenAnalysis[]>;
  madaniWordDiffs: Map<number, WordTokenAnalysis[]>;
  divergentAyahNumbers: number[];
  /** Full Phase 2/3 V2 analysis */
  v2Analysis: V2SurahAnalysis;
}

/**
 * Clean Quranic token using explicit V2 allowlist normalization.
 */
export function cleanQuranToken(token: string): string {
  const { words } = tokenizeAyahText(token, 1);
  return words[0]?.cleanQuranic ?? '';
}

function mapCategoryToLegacyType(category: DiffCategory, isPerformanceOnly: boolean): WordDiffType {
  if (isPerformanceOnly) return 'identical';
  switch (category) {
    case 'canonical_qiraah':
      return 'reading_diff';
    case 'lexical_variant':
    case 'insertion_omission':
    case 'verse_boundary':
      return 'lexical_diff';
    case 'rasm_orthography':
    case 'diacritic_diff':
      return 'orthographic_diff';
    case 'encoding_convention':
    case 'waqf_and_mushaf_symbols':
    case 'identical':
    default:
      return 'identical';
  }
}

/**
 * Classify a single word pair through the V2 pipeline (allowlist + farshCatalog + zero heuristics).
 */
export function classifyWordPair(
  wordK: string,
  wordM: string,
  surahNumber = 0,
  ayahNumber = 1
): {
  unit: DifferenceUnit | null;
  primaryCategory: DiffCategory;
  verificationStatus: VerificationStatus;
  secondaryTags: DiffCategory[];
  legacyType: WordDiffType;
  explanation?: string;
  sourceRef?: string;
} {
  const kTok = tokenizeAyahText(wordK || '', ayahNumber).words;
  const mTok = tokenizeAyahText(wordM || '', ayahNumber).words;

  const span: AlignedSpan = {
    spanId: `pair-s${surahNumber}-a${ayahNumber}`,
    relationKind:
      kTok.length === 1 && mTok.length === 0
        ? '1:0'
        : kTok.length === 0 && mTok.length === 1
        ? '0:1'
        : '1:1',
    kufiUnits: kTok,
    madaniUnits: mTok,
    alignmentCost: { rawCost: 0, normalizedCost: 0, justification: 'exact_l1' },
    internalVerseBoundaries: [],
    differenceUnits: [],
  };

  const units = classifyAlignedSpan(span, { surahNumber, spanIndex: 0 });
  const primary = units.find(u => u.primaryCategory !== 'waqf_and_mushaf_symbols') ?? units[0] ?? null;

  if (!primary) {
    return {
      unit: null,
      primaryCategory: 'identical',
      verificationStatus: 'non_substantive',
      secondaryTags: [],
      legacyType: 'identical',
    };
  }

  return {
    unit: primary,
    primaryCategory: primary.primaryCategory,
    verificationStatus: primary.verificationStatus,
    secondaryTags: primary.secondaryTags,
    legacyType: mapCategoryToLegacyType(primary.primaryCategory, primary.facets.isPerformanceOnly),
    explanation: primary.verificationMeta.explanationAr,
    sourceRef: primary.verificationMeta.sourceRef,
  };
}

/**
 * Backwards-compatible helper delegating strictly to V2 `classifyWordPair`.
 */
export function classifyWordDifference(
  wordK: string,
  wordM: string,
  surahNumber = 0,
  ayahNumber = 1
): { type: WordDiffType; explanation?: string; unit?: DifferenceUnit | null } {
  const res = classifyWordPair(wordK, wordM, surahNumber, ayahNumber);
  return {
    type: res.legacyType,
    explanation: res.explanation,
    unit: res.unit,
  };
}

function buildRenderWordTokens(
  entry: V2AyahEntry,
  mushaf: 'kufi' | 'madani'
): WordTokenAnalysis[] {
  const unitByWordIdx = new Map<number, DifferenceUnit>();
  const priority = (u: DifferenceUnit): number => {
    if (u.primaryCategory === 'canonical_qiraah') return 100;
    if (u.primaryCategory === 'lexical_variant' || u.primaryCategory === 'insertion_omission') return 90;
    if (u.primaryCategory === 'rasm_orthography') return 80;
    if (u.primaryCategory === 'diacritic_diff') return 70;
    if (u.primaryCategory === 'encoding_convention') return 30;
    if (u.primaryCategory === 'waqf_and_mushaf_symbols') return 20;
    return 10;
  };

  for (const unit of entry.differenceUnits) {
    const indices = mushaf === 'kufi' ? unit.affectedKufiIndices : unit.affectedMadaniIndices;
    for (const wIdx of indices) {
      const existing = unitByWordIdx.get(wIdx);
      if (!existing || priority(unit) > priority(existing)) {
        unitByWordIdx.set(wIdx, unit);
      }
    }
  }

  return entry.renderTokens.map(rt => {
    if (rt.kind === 'symbol') {
      return {
        kind: 'symbol',
        raw: rt.raw,
        clean: '',
        type: 'identical',
        primaryCategory: 'waqf_and_mushaf_symbols',
        secondaryTags: [],
        verificationStatus: 'non_substantive',
      };
    }

    const wIdx = rt.wordIndex!;
    const unit = unitByWordIdx.get(wIdx);
    if (!unit) {
      return {
        kind: 'word',
        raw: rt.raw,
        clean: rt.clean,
        wordIndex: wIdx,
        type: 'identical',
        primaryCategory: 'identical',
        secondaryTags: [],
        verificationStatus: 'non_substantive',
      };
    }

    const partnerText = mushaf === 'kufi' ? unit.madaniText : unit.kufiText;
    return {
      kind: 'word',
      raw: rt.raw,
      clean: rt.clean,
      wordIndex: wIdx,
      type: mapCategoryToLegacyType(unit.primaryCategory, unit.facets.isPerformanceOnly),
      primaryCategory: unit.primaryCategory,
      secondaryTags: unit.secondaryTags,
      verificationStatus: unit.verificationStatus,
      unit,
      partner: partnerText,
      explanation: unit.verificationMeta.explanationAr,
      sourceRef: unit.verificationMeta.sourceRef,
    };
  });
}

function summarizeAyahUnits(units: DifferenceUnit[]) {
  const uniqueSubstantive: DifferenceUnit[] = [];
  const seen = new Set<string>();

  for (const u of units) {
    if (seen.has(u.unitId)) continue;
    seen.add(u.unitId);
    if (u.facets.isPerformanceOnly) continue;
    if (u.verificationStatus === 'non_substantive') continue;
    if (u.primaryCategory === 'verse_boundary') continue;
    uniqueSubstantive.push(u);
  }

  const lexicalCount = uniqueSubstantive.filter(
    u => u.primaryCategory === 'lexical_variant' || u.primaryCategory === 'insertion_omission'
  ).length;

  const readingCount = uniqueSubstantive.filter(
    u =>
      u.primaryCategory === 'canonical_qiraah' ||
      u.primaryCategory === 'rasm_orthography' ||
      u.primaryCategory === 'diacritic_diff'
  ).length;

  return {
    uniqueSubstantive,
    wordDiffCount: uniqueSubstantive.length,
    lexicalDiffCount: lexicalCount,
    readingDiffCount: readingCount,
  };
}

/**
 * Recompute per-ayah DisplayProjections across a surah without re-running alignment/DP.
 */
export function computeSurahProjections(
  v2Analysis: V2SurahAnalysis,
  visibilityConfig: LayerVisibilityConfig
): {
  kufiProjections: Map<number, WordDisplayProjection[]>;
  madaniProjections: Map<number, WordDisplayProjection[]>;
} {
  const kufiProjections = new Map<number, WordDisplayProjection[]>();
  const madaniProjections = new Map<number, WordDisplayProjection[]>();

  v2Analysis.kufiAyahEntries.forEach((entry, ayahNum) => {
    kufiProjections.set(
      ayahNum,
      buildDisplayProjection(entry.words.length, entry.differenceUnits, 'kufi', visibilityConfig)
    );
  });

  v2Analysis.madaniAyahEntries.forEach((entry, ayahNum) => {
    madaniProjections.set(
      ayahNum,
      buildDisplayProjection(entry.words.length, entry.differenceUnits, 'madani', visibilityConfig)
    );
  });

  return { kufiProjections, madaniProjections };
}

/**
 * Compute complete V2 divergence analysis for a given Surah.
 */
export function analyzeSurahDivergence(
  surahNumber: number,
  kufiAyahs: QuranAyah[],
  madaniAyahs: QuranAyah[],
  visibilityConfig: LayerVisibilityConfig = DEFAULT_LAYER_VISIBILITY
): SurahDivergenceAnalysis {
  const {
    analysis: v2Analysis,
    kufiToMadani,
    madaniToKufi,
  } = analyzeSurahDivergenceV2(surahNumber, kufiAyahs, madaniAyahs, visibilityConfig);

  const kufiShiftMap = new Map<number, AyahShiftInfo>();
  const madaniShiftMap = new Map<number, AyahShiftInfo>();
  const kufiWordDiffs = new Map<number, WordTokenAnalysis[]>();
  const madaniWordDiffs = new Map<number, WordTokenAnalysis[]>();

  let exactMatchesCount = 0;
  let shiftedVersesCount = 0;
  let splitVersesCount = 0;
  let mergedVersesCount = 0;
  const divergentAyahNumbersSet = new Set<number>();

  // 1. Build Kufi ayah metadata and local V2 word diffs
  kufiAyahs.forEach(kA => {
    const kNum = kA.numberInSurah;
    const mappedM = kufiToMadani.get(kNum) ?? (surahNumber === 1 && kNum === 1 ? [] : [kNum]);
    const entry = v2Analysis.kufiAyahEntries.get(kNum);

    let type: VerseShiftType = 'exact';
    let shiftOffset = 0;
    let badgeLabel = 'مطابقة تامة';
    let description = 'متطابقة تماماً في الترقيم وفواصل الآي';

    if (surahNumber === 1 && kNum === 1 && mappedM.length === 0) {
      type = 'shifted';
      shiftOffset = -1;
      badgeLabel = 'بسملة معدودة آية في الكوفي';
      description = 'تُعدّ البسملة الآية الأولى في الفاتحة عند الكوفيين، ولا تُعدّ آية في المصحف المدني.';
      divergentAyahNumbersSet.add(kNum);
    } else if (mappedM.length > 1) {
      type = 'split';
      splitVersesCount++;
      shiftOffset = mappedM[0] - kNum;
      badgeLabel = `انقسام إلى ${mappedM.length} آيات مدنية`;
      description = `عدّها الكوفيون آية واحدة، بينما قسمها أهل المدينة إلى الآيات: (${mappedM.join(', ')})`;
      divergentAyahNumbersSet.add(kNum);
    } else {
      const mNum = mappedM[0];
      const reverseK = madaniToKufi.get(mNum) || [mNum];

      if (reverseK.length > 1) {
        type = 'merged';
        mergedVersesCount++;
        shiftOffset = mNum - kNum;
        const partIdx = reverseK.indexOf(kNum) + 1;
        badgeLabel = `مدمجة بالمدني (${partIdx}/${reverseK.length})`;
        description = `جمعها أهل المدينة مع الآيات (${reverseK.join(', ')}) لتشكل معاً الآية المدنية رقم ${mNum}`;
        divergentAyahNumbersSet.add(kNum);
      } else if (mNum !== kNum) {
        type = 'shifted';
        shiftedVersesCount++;
        shiftOffset = mNum - kNum;
        const sign = shiftOffset > 0 ? `+${shiftOffset}` : `${shiftOffset}`;
        badgeLabel = `زحزحة ترقيم: ${sign}`;
        description = `تطابق في حدود الآية مع زحزحة بالترقيم (${sign})؛ تقابل الآية رقم ${mNum} في المدني`;
        divergentAyahNumbersSet.add(kNum);
      } else {
        exactMatchesCount++;
      }
    }

    const tokens = entry ? buildRenderWordTokens(entry, 'kufi') : [];
    kufiWordDiffs.set(kNum, tokens);

    const units = entry?.differenceUnits ?? [];
    const stats = summarizeAyahUnits(units);

    if (stats.wordDiffCount > 0) {
      divergentAyahNumbersSet.add(kNum);
    }

    const crossVerseBreaks: CrossVerseBreak[] = (entry?.crossVerseBreaks ?? []).map(b => ({
      wordIndex: b.wordIndex,
      counterpartAyahNumber: b.counterpartAyahNumber,
      counterpartMushaf: b.counterpartMushaf,
      anchorConfidence: b.anchorConfidence,
      label: b.label,
    }));

    kufiShiftMap.set(kNum, {
      mushaf: 'kufi',
      surahNumber,
      numberInSurah: kNum,
      type,
      shiftOffset,
      mappedNumbers: mappedM,
      badgeLabel,
      description,
      crossVerseBreaks,
      hasWordDiff: stats.wordDiffCount > 0,
      wordDiffCount: stats.wordDiffCount,
      hasLexicalDiff: stats.lexicalDiffCount > 0,
      lexicalDiffCount: stats.lexicalDiffCount,
      hasReadingDiff: stats.readingDiffCount > 0,
      readingDiffCount: stats.readingDiffCount,
      differenceUnits: units,
    });
  });

  // 2. Build Madani ayah metadata and local V2 word diffs
  madaniAyahs.forEach(mA => {
    const mNum = mA.numberInSurah;
    const mappedK = madaniToKufi.get(mNum) || [mNum];
    const entry = v2Analysis.madaniAyahEntries.get(mNum);

    let type: VerseShiftType = 'exact';
    let shiftOffset = 0;
    let badgeLabel = 'مطابقة تامة';
    let description = 'متطابقة تماماً في الترقيم وفواصل الآي';

    if (mappedK.length > 1) {
      type = 'merged';
      shiftOffset = mNum - mappedK[0];
      badgeLabel = `تضم ${mappedK.length} آيات كوفية`;
      description = `آية مدنية جامعة تضم الآيات الكوفية: (${mappedK.join(', ')})`;
    } else {
      const kNum = mappedK[0];
      const reverseM = kufiToMadani.get(kNum) || [kNum];

      if (reverseM.length > 1) {
        type = 'split';
        shiftOffset = mNum - kNum;
        const partIdx = reverseM.indexOf(mNum) + 1;
        badgeLabel = `شطر من آية كوفية (${partIdx}/${reverseM.length})`;
        description = `تمثل الشطر رقم ${partIdx} من الآية الكوفية رقم ${kNum}`;
      } else if (mNum !== kNum) {
        type = 'shifted';
        shiftOffset = mNum - kNum;
        const sign = shiftOffset > 0 ? `+${shiftOffset}` : `${shiftOffset}`;
        badgeLabel = `زحزحة ترقيم: ${sign}`;
        description = `تطابق في حدود الآية مع زحزحة بالترقيم (${sign})؛ تقابل الآية رقم ${kNum} في الكوفي`;
      }
    }

    const tokens = entry ? buildRenderWordTokens(entry, 'madani') : [];
    madaniWordDiffs.set(mNum, tokens);

    const units = entry?.differenceUnits ?? [];
    const stats = summarizeAyahUnits(units);

    const crossVerseBreaks: CrossVerseBreak[] = (entry?.crossVerseBreaks ?? []).map(b => ({
      wordIndex: b.wordIndex,
      counterpartAyahNumber: b.counterpartAyahNumber,
      counterpartMushaf: b.counterpartMushaf,
      anchorConfidence: b.anchorConfidence,
      label: b.label,
    }));

    madaniShiftMap.set(mNum, {
      mushaf: 'madani',
      surahNumber,
      numberInSurah: mNum,
      type,
      shiftOffset,
      mappedNumbers: mappedK,
      badgeLabel,
      description,
      crossVerseBreaks,
      hasWordDiff: stats.wordDiffCount > 0,
      wordDiffCount: stats.wordDiffCount,
      hasLexicalDiff: stats.lexicalDiffCount > 0,
      lexicalDiffCount: stats.lexicalDiffCount,
      hasReadingDiff: stats.readingDiffCount > 0,
      readingDiffCount: stats.readingDiffCount,
      differenceUnits: units,
    });
  });

  // Zero-double-counting surah-wide substantive totals from v2Analysis.summary
  const sum = v2Analysis.summary;
  const totalLexicalDifferences =
    sum.byPrimaryCategory.lexical_variant + sum.byPrimaryCategory.insertion_omission;
  const totalReadingDifferences =
    sum.byPrimaryCategory.canonical_qiraah +
    sum.byPrimaryCategory.rasm_orthography +
    sum.byPrimaryCategory.diacritic_diff;
  const totalWordDifferences = totalLexicalDifferences + totalReadingDifferences;

  return {
    surahNumber,
    kufiAyahsCount: kufiAyahs.length,
    madaniAyahsCount: madaniAyahs.length,
    ayahDifference: madaniAyahs.length - kufiAyahs.length,
    exactMatchesCount,
    shiftedVersesCount,
    splitVersesCount,
    mergedVersesCount,
    totalWordDifferences,
    totalLexicalDifferences,
    totalReadingDifferences,
    kufiShiftMap,
    madaniShiftMap,
    kufiWordDiffs,
    madaniWordDiffs,
    divergentAyahNumbers: Array.from(divergentAyahNumbersSet).sort((a, b) => a - b),
    v2Analysis,
  };
}

export interface VerseSelectionState {
  sourceMushaf: 'kufi' | 'madani';
  anchorAyah: number;
}

export interface VerseSelectionRange {
  sourceMushaf: 'kufi' | 'madani';
  anchorAyah: number;
  primaryKufiAyah: number | null;
  primaryMadaniAyah: number | null;
  selectedKufiAyahs: number[];
  selectedMadaniAyahs: number[];
}

/**
 * Resolve an ayah click/jump from either Mushaf into exact counterpart verse sets
 * without conflating Kufi and Madani numbering when shifts or merges exist.
 */
export function resolveAyahSelection(
  selection: VerseSelectionState | null,
  analysis: SurahDivergenceAnalysis
): VerseSelectionRange | null {
  if (!selection) return null;

  if (selection.sourceMushaf === 'kufi') {
    const kNum = selection.anchorAyah;
    const shift = analysis.kufiShiftMap.get(kNum);
    const mappedM = shift ? [...shift.mappedNumbers] : [];
    return {
      sourceMushaf: 'kufi',
      anchorAyah: kNum,
      primaryKufiAyah: kNum,
      primaryMadaniAyah: mappedM[0] ?? null,
      selectedKufiAyahs: [kNum],
      selectedMadaniAyahs: mappedM,
    };
  }

  const mNum = selection.anchorAyah;
  const shift = analysis.madaniShiftMap.get(mNum);
  const mappedK = shift ? [...shift.mappedNumbers] : [];
  return {
    sourceMushaf: 'madani',
    anchorAyah: mNum,
    primaryKufiAyah: mappedK[0] ?? null,
    primaryMadaniAyah: mNum,
    selectedKufiAyahs: mappedK,
    selectedMadaniAyahs: [mNum],
  };
}
