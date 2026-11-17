import { QuranAyah } from '../../types';
import { alignVerseSegments } from './alignment';
import {
  classifyAlignedSpan,
  summarizeDifferenceUnits,
  UniqueDifferenceSummary,
} from './classification';
import { tokenizeAyahText } from './normalization';
import {
  buildDisplayProjection,
  DEFAULT_LAYER_VISIBILITY,
} from './projection';
import {
  AlignedSpan,
  DifferenceUnit,
  LayerVisibilityConfig,
  MushafSymbolToken,
  QuranWordUnit,
  WordDisplayProjection,
} from './types';

export interface AyahRenderToken {
  kind: 'word' | 'symbol';
  raw: string;
  clean: string;
  rawStartOffset: number;
  rawEndOffset: number;
  wordIndex?: number; // present when kind === 'word' (local 0-indexed within ayah)
  wordUnit?: QuranWordUnit;
  symbolToken?: MushafSymbolToken;
}

export interface V2CrossVerseBreak {
  wordIndex: number; // local 0-indexed QuranWordUnit index inside ayah after which counterpart ended
  counterpartAyahNumber: number;
  counterpartMushaf: 'kufi' | 'madani';
  anchorConfidence: 'exact_token' | 'interpolated_interior';
  label: string;
}

export interface V2AyahEntry {
  ayahNumber: number;
  renderTokens: AyahRenderToken[];
  words: QuranWordUnit[];
  standaloneSymbols: MushafSymbolToken[];
  differenceUnits: DifferenceUnit[];
  defaultProjection: WordDisplayProjection[];
  crossVerseBreaks: V2CrossVerseBreak[];
}

export interface V2SurahAnalysis {
  surahNumber: number;
  spans: AlignedSpan[];
  differenceUnits: DifferenceUnit[];
  summary: UniqueDifferenceSummary;
  kufiAyahEntries: Map<number, V2AyahEntry>;
  madaniAyahEntries: Map<number, V2AyahEntry>;
}

function buildAyahRenderTokens(ayahText: string, ayahNumber: number): {
  words: QuranWordUnit[];
  standaloneSymbols: MushafSymbolToken[];
  renderTokens: AyahRenderToken[];
} {
  const { words, standaloneSymbols } = tokenizeAyahText(ayahText, ayahNumber);
  const tokens: AyahRenderToken[] = [];

  for (const w of words) {
    tokens.push({
      kind: 'word',
      raw: w.rawToken,
      clean: w.cleanQuranic,
      rawStartOffset: w.rawStartOffset,
      rawEndOffset: w.rawEndOffset,
      wordIndex: w.wordIndex,
      wordUnit: w,
    });
  }
  for (const s of standaloneSymbols) {
    tokens.push({
      kind: 'symbol',
      raw: s.raw,
      clean: '',
      rawStartOffset: s.rawStartOffset,
      rawEndOffset: s.rawEndOffset,
      symbolToken: s,
    });
  }

  tokens.sort((a, b) => a.rawStartOffset - b.rawStartOffset);
  return { words, standaloneSymbols, renderTokens: tokens };
}

interface BipartiteGroup {
  kNums: number[];
  mNums: number[];
}

function buildAlignedAyahGroups(
  surahNumber: number,
  kufiAyahs: QuranAyah[],
  madaniAyahs: QuranAyah[]
): {
  kufiToMadani: Map<number, number[]>;
  madaniToKufi: Map<number, number[]>;
  groups: BipartiteGroup[];
} {
  const kufiToMadani = new Map<number, number[]>();
  const madaniToKufi = new Map<number, number[]>();

  if (surahNumber === 1) {
    // Surah 1: Kufi Ayah 1 (Basmalah) is uncounted in Madani; Kufi 2 <-> Madani 1, ..., Kufi 7 <-> Madani [6, 7]
    kufiToMadani.set(1, []);
    madaniToKufi.set(1, [2]);
    kufiToMadani.set(2, [1]);
    kufiToMadani.set(3, [2]);
    madaniToKufi.set(2, [3]);
    kufiToMadani.set(4, [3]);
    madaniToKufi.set(3, [4]);
    kufiToMadani.set(5, [4]);
    madaniToKufi.set(4, [5]);
    kufiToMadani.set(6, [5]);
    madaniToKufi.set(5, [6]);
    kufiToMadani.set(7, [6, 7]);
    madaniToKufi.set(6, [7]);
    madaniToKufi.set(7, [7]);

    return {
      kufiToMadani,
      madaniToKufi,
      groups: [
        { kNums: [1], mNums: [] },
        { kNums: [2], mNums: [1] },
        { kNums: [3], mNums: [2] },
        { kNums: [4], mNums: [3] },
        { kNums: [5], mNums: [4] },
        { kNums: [6], mNums: [5] },
        { kNums: [7], mNums: [6, 7] },
      ],
    };
  }

  madaniAyahs.forEach(mA => {
    const mNum = mA.numberInSurah;
    const hNums = mA.numberInHafs && mA.numberInHafs.length > 0 ? mA.numberInHafs : [mNum];
    madaniToKufi.set(mNum, [...hNums]);
    hNums.forEach(hNum => {
      const arr = kufiToMadani.get(hNum) || [];
      if (!arr.includes(mNum)) arr.push(mNum);
      kufiToMadani.set(hNum, arr);
    });
  });

  kufiAyahs.forEach(kA => {
    if (!kufiToMadani.has(kA.numberInSurah)) {
      const fallbackM = Math.min(kA.numberInSurah, Math.max(madaniAyahs.length, 1));
      kufiToMadani.set(kA.numberInSurah, [fallbackM]);
      const arr = madaniToKufi.get(fallbackM) || [];
      if (!arr.includes(kA.numberInSurah)) arr.push(kA.numberInSurah);
      madaniToKufi.set(fallbackM, arr);
    }
  });

  // Partition into connected bipartite components preserving Kufi order
  const visitedK = new Set<number>();
  const visitedM = new Set<number>();
  const groups: BipartiteGroup[] = [];

  for (const kA of kufiAyahs) {
    if (visitedK.has(kA.numberInSurah)) continue;
    const queueK = [kA.numberInSurah];
    const queueM: number[] = [];
    const compK: number[] = [];
    const compM: number[] = [];
    visitedK.add(kA.numberInSurah);

    while (queueK.length > 0 || queueM.length > 0) {
      while (queueK.length > 0) {
        const kn = queueK.shift()!;
        compK.push(kn);
        for (const mn of kufiToMadani.get(kn) || []) {
          if (!visitedM.has(mn)) {
            visitedM.add(mn);
            queueM.push(mn);
          }
        }
      }
      while (queueM.length > 0) {
        const mn = queueM.shift()!;
        compM.push(mn);
        for (const kn of madaniToKufi.get(mn) || []) {
          if (!visitedK.has(kn)) {
            visitedK.add(kn);
            queueK.push(kn);
          }
        }
      }
    }

    compK.sort((a, b) => a - b);
    compM.sort((a, b) => a - b);
    groups.push({ kNums: compK, mNums: compM });
  }

  // Handle any unvisited Madani ayahs (edge cases)
  for (const mA of madaniAyahs) {
    if (!visitedM.has(mA.numberInSurah)) {
      groups.push({ kNums: [], mNums: [mA.numberInSurah] });
    }
  }

  return { kufiToMadani, madaniToKufi, groups };
}

/**
 * Full V2 Surah Divergence Engine:
 * Runs Batch 1 tokenization/normalization -> Batch 2 N:M alignment -> Batch 3 classification
 * -> Batch 4 localized per-Mushaf DisplayProjection & interior verse breaks.
 */
export function analyzeSurahDivergenceV2(
  surahNumber: number,
  kufiAyahs: QuranAyah[],
  madaniAyahs: QuranAyah[],
  visibilityConfig: LayerVisibilityConfig = DEFAULT_LAYER_VISIBILITY
): {
  analysis: V2SurahAnalysis;
  kufiToMadani: Map<number, number[]>;
  madaniToKufi: Map<number, number[]>;
} {
  const kufiByNum = new Map<number, QuranAyah>();
  kufiAyahs.forEach(a => kufiByNum.set(a.numberInSurah, a));
  const madaniByNum = new Map<number, QuranAyah>();
  madaniAyahs.forEach(a => madaniByNum.set(a.numberInSurah, a));

  const kufiTokenized = new Map<number, ReturnType<typeof buildAyahRenderTokens>>();
  const madaniTokenized = new Map<number, ReturnType<typeof buildAyahRenderTokens>>();

  kufiAyahs.forEach(a => {
    kufiTokenized.set(a.numberInSurah, buildAyahRenderTokens(a.textUthmani, a.numberInSurah));
  });
  madaniAyahs.forEach(a => {
    madaniTokenized.set(a.numberInSurah, buildAyahRenderTokens(a.textUthmani, a.numberInSurah));
  });

  const { kufiToMadani, madaniToKufi, groups } = buildAlignedAyahGroups(surahNumber, kufiAyahs, madaniAyahs);

  const allSpans: AlignedSpan[] = [];
  const allUnits: DifferenceUnit[] = [];

  const kufiAyahUnitsMap = new Map<number, DifferenceUnit[]>();
  const madaniAyahUnitsMap = new Map<number, DifferenceUnit[]>();
  const kufiBreaksMap = new Map<number, V2CrossVerseBreak[]>();
  const madaniBreaksMap = new Map<number, V2CrossVerseBreak[]>();

  kufiAyahs.forEach(a => {
    kufiAyahUnitsMap.set(a.numberInSurah, []);
    kufiBreaksMap.set(a.numberInSurah, []);
  });
  madaniAyahs.forEach(a => {
    madaniAyahUnitsMap.set(a.numberInSurah, []);
    madaniBreaksMap.set(a.numberInSurah, []);
  });

  groups.forEach((grp, gIdx) => {
    // Special case: Surah 1 Ayah 1 Basmalah uncounted in Madani
    if (surahNumber === 1 && grp.kNums.length === 1 && grp.kNums[0] === 1 && grp.mNums.length === 0) {
      const kTok = kufiTokenized.get(1);
      const kUnits = kTok ? kTok.words : [];
      const span: AlignedSpan = {
        spanId: `s1-g${gIdx}-sp0`,
        relationKind: 'basmalah_uncounted',
        kufiUnits: kUnits,
        madaniUnits: [],
        alignmentCost: {
          rawCost: 0,
          normalizedCost: 0,
          justification: 'basmalah_uncounted',
        },
        internalVerseBoundaries: [],
        differenceUnits: [],
      };
      const units = classifyAlignedSpan(span, { surahNumber, spanIndex: allSpans.length });
      span.differenceUnits = units;
      allSpans.push(span);
      allUnits.push(...units);
      kufiAyahUnitsMap.get(1)?.push(...units);
      return;
    }

    const kSegs = grp.kNums
      .map(n => kufiByNum.get(n))
      .filter((a): a is QuranAyah => Boolean(a))
      .map(a => ({ ayahNumber: a.numberInSurah, text: a.textUthmani }));

    const mSegs = grp.mNums
      .map(n => madaniByNum.get(n))
      .filter((a): a is QuranAyah => Boolean(a))
      .map(a => ({ ayahNumber: a.numberInSurah, text: a.textUthmani }));

    const { kWords, mWords, spans } = alignVerseSegments(
      kSegs,
      mSegs,
      surahNumber,
      `s${surahNumber}-g${gIdx}`
    );

    // Map component-global wordIndex -> (ayahNumber, localWordIndex within ayah)
    const kGlobalToLocal = new Map<number, { ayahNumber: number; localIndex: number }>();
    let kCounterByAyah = new Map<number, number>();
    kWords.forEach(w => {
      const prev = kCounterByAyah.get(w.sourceAyahNumber) ?? 0;
      kGlobalToLocal.set(w.wordIndex, { ayahNumber: w.sourceAyahNumber, localIndex: prev });
      kCounterByAyah.set(w.sourceAyahNumber, prev + 1);
    });

    const mGlobalToLocal = new Map<number, { ayahNumber: number; localIndex: number }>();
    let mCounterByAyah = new Map<number, number>();
    mWords.forEach(w => {
      const prev = mCounterByAyah.get(w.sourceAyahNumber) ?? 0;
      mGlobalToLocal.set(w.wordIndex, { ayahNumber: w.sourceAyahNumber, localIndex: prev });
      mCounterByAyah.set(w.sourceAyahNumber, prev + 1);
    });

    spans.forEach(sp => {
      const units = classifyAlignedSpan(sp, { surahNumber, spanIndex: allSpans.length });
      sp.differenceUnits = units;
      allSpans.push(sp);
      allUnits.push(...units);

      // Project each DifferenceUnit onto each affected Kufi & Madani Ayah with LOCAL word indices
      for (const unit of units) {
        const kufiLocalByAyah = new Map<number, number[]>();
        for (const gkIdx of unit.affectedKufiIndices) {
          const loc = kGlobalToLocal.get(gkIdx);
          if (!loc) continue;
          const arr = kufiLocalByAyah.get(loc.ayahNumber) || [];
          arr.push(loc.localIndex);
          kufiLocalByAyah.set(loc.ayahNumber, arr);
        }

        const madaniLocalByAyah = new Map<number, number[]>();
        for (const gmIdx of unit.affectedMadaniIndices) {
          const loc = mGlobalToLocal.get(gmIdx);
          if (!loc) continue;
          const arr = madaniLocalByAyah.get(loc.ayahNumber) || [];
          arr.push(loc.localIndex);
          madaniLocalByAyah.set(loc.ayahNumber, arr);
        }

        kufiLocalByAyah.forEach((localKIndices, kAyahNum) => {
          kufiAyahUnitsMap.get(kAyahNum)?.push({
            ...unit,
            affectedKufiIndices: localKIndices,
          });
        });

        madaniLocalByAyah.forEach((localMIndices, mAyahNum) => {
          madaniAyahUnitsMap.get(mAyahNum)?.push({
            ...unit,
            affectedMadaniIndices: localMIndices,
          });
        });
      }

      // Resolve interior verse boundaries directly from AlignedSpan
      for (const b of sp.internalVerseBoundaries) {
        if (b.endedMushaf === 'madani' && b.afterKufiLocalIdx !== null) {
          const kUnit = sp.kufiUnits[b.afterKufiLocalIdx];
          if (kUnit) {
            const loc = kGlobalToLocal.get(kUnit.wordIndex);
            if (loc) {
              kufiBreaksMap.get(loc.ayahNumber)?.push({
                wordIndex: loc.localIndex,
                counterpartAyahNumber: b.endedAyahNumber,
                counterpartMushaf: 'madani',
                anchorConfidence: b.anchorConfidence,
                label: `فاصلة مدنية: نهاية آية ${b.endedAyahNumber} (ورش)`,
              });
            }
          }
        } else if (b.endedMushaf === 'kufi' && b.afterMadaniLocalIdx !== null) {
          const mUnit = sp.madaniUnits[b.afterMadaniLocalIdx];
          if (mUnit) {
            const loc = mGlobalToLocal.get(mUnit.wordIndex);
            if (loc) {
              madaniBreaksMap.get(loc.ayahNumber)?.push({
                wordIndex: loc.localIndex,
                counterpartAyahNumber: b.endedAyahNumber,
                counterpartMushaf: 'kufi',
                anchorConfidence: b.anchorConfidence,
                label: `فاصلة كوفية: نهاية آية ${b.endedAyahNumber} (حفص)`,
              });
            }
          }
        }
      }
    });
  });

  const kufiAyahEntries = new Map<number, V2AyahEntry>();
  kufiAyahs.forEach(a => {
    const tok = kufiTokenized.get(a.numberInSurah)!;
    const units = kufiAyahUnitsMap.get(a.numberInSurah) || [];
    kufiAyahEntries.set(a.numberInSurah, {
      ayahNumber: a.numberInSurah,
      renderTokens: tok.renderTokens,
      words: tok.words,
      standaloneSymbols: tok.standaloneSymbols,
      differenceUnits: units,
      defaultProjection: buildDisplayProjection(tok.words.length, units, 'kufi', visibilityConfig),
      crossVerseBreaks: kufiBreaksMap.get(a.numberInSurah) || [],
    });
  });

  const madaniAyahEntries = new Map<number, V2AyahEntry>();
  madaniAyahs.forEach(a => {
    const tok = madaniTokenized.get(a.numberInSurah)!;
    const units = madaniAyahUnitsMap.get(a.numberInSurah) || [];
    madaniAyahEntries.set(a.numberInSurah, {
      ayahNumber: a.numberInSurah,
      renderTokens: tok.renderTokens,
      words: tok.words,
      standaloneSymbols: tok.standaloneSymbols,
      differenceUnits: units,
      defaultProjection: buildDisplayProjection(tok.words.length, units, 'madani', visibilityConfig),
      crossVerseBreaks: madaniBreaksMap.get(a.numberInSurah) || [],
    });
  });

  return {
    analysis: {
      surahNumber,
      spans: allSpans,
      differenceUnits: allUnits,
      summary: summarizeDifferenceUnits(allUnits),
      kufiAyahEntries,
      madaniAyahEntries,
    },
    kufiToMadani,
    madaniToKufi,
  };
}
