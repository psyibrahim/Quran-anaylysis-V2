import { tokenizeAyahText } from './normalization';
import {
  AlignedSpan,
  AlignmentRelationKind,
  InternalVerseBoundary,
  QuranWordUnit,
} from './types';

export interface CatalogMultiwordRule {
  id: string;
  surah?: number;
  kufiConcatL4: string;
  madaniConcatL4: string;
  kufiPhraseWordsL3?: string[];
  madaniPhraseWordsL3?: string[];
}

/**
 * Curated multiword compound equivalences where orthography or reading alters concatenated L4 length > 15%
 * (e.g. 40:26 أَوْ أَن ↔ وَأَنْ).
 */
export const DEFAULT_MULTIWORD_RULES: CatalogMultiwordRule[] = [
  {
    id: 'MW_40_26_AW_AN',
    surah: 40,
    kufiConcatL4: 'اوان',
    madaniConcatL4: 'وان',
    kufiPhraseWordsL3: ['أو', 'أن'],
    madaniPhraseWordsL3: ['وأن'],
  },
  {
    id: 'MW_72_16_WA_ALLAWI',
    surah: 72,
    kufiConcatL4: 'والو',
    madaniConcatL4: 'وانلو',
    kufiPhraseWordsL3: ['وألو'],
    madaniPhraseWordsL3: ['وأن', 'لو'],
  },
];

let sharedLevPrev = new Int32Array(256);
let sharedLevCurr = new Int32Array(256);

export function levenshtein(a: string, b: string): number {
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;

  if (m + 1 > sharedLevPrev.length) {
    const cap = m + 64;
    sharedLevPrev = new Int32Array(cap);
    sharedLevCurr = new Int32Array(cap);
  }
  const prev = sharedLevPrev;
  const curr = sharedLevCurr;

  for (let j = 0; j <= m; j++) prev[j] = j;

  for (let i = 1; i <= n; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      const del = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      curr[j] = del < ins ? (del < sub ? del : sub) : (ins < sub ? ins : sub);
    }
    for (let j = 0; j <= m; j++) prev[j] = curr[j];
  }
  return prev[m];
}

const MAX_SPAN_DIM = 4;
const DEL_INS_COST = 0.95;
const MERGE_PENALTY_LAMBDA = 0.18;
const MAX_NORMALIZED_SPAN_COST = 0.45;
const EPS = 1e-9;

interface CandidateTransition {
  prevI: number;
  prevJ: number;
  di: number;
  dj: number;
  totalCost: number;
  stepCost: number;
  normalizedCost: number;
  arity: number;
  tier: number; // 0:L1, 1:L2, 2:L3, 3:L4, 4:edit1:1, 5:N:M, 6:gap
  diagOffset: number;
  kindOrder: number; // 0:(1:1), 1:(1:0), 2:(0:1), 3:(N:M)
  justification: AlignedSpan['alignmentCost']['justification'];
}

function isBetterCandidate(a: CandidateTransition, b: CandidateTransition | null): boolean {
  if (!b) return true;
  if (Math.abs(a.totalCost - b.totalCost) > EPS) {
    return a.totalCost < b.totalCost;
  }
  if (a.arity !== b.arity) return a.arity < b.arity;
  if (a.tier !== b.tier) return a.tier < b.tier;
  if (Math.abs(a.diagOffset - b.diagOffset) > EPS) {
    return a.diagOffset < b.diagOffset;
  }
  if (a.kindOrder !== b.kindOrder) return a.kindOrder < b.kindOrder;
  return a.di < b.di;
}

function scorePairOneToOne(
  k: QuranWordUnit,
  m: QuranWordUnit
): {
  cost: number;
  tier: number;
  justification: AlignedSpan['alignmentCost']['justification'];
} {
  if (k.normalized.l1 === m.normalized.l1) {
    return { cost: 0.0, tier: 0, justification: 'exact_l1' };
  }
  if (k.normalized.l2 === m.normalized.l2) {
    return { cost: 0.05, tier: 1, justification: 'canonical_l2' };
  }
  if (k.normalized.l3 === m.normalized.l3) {
    return { cost: 0.15, tier: 2, justification: 'skeleton_l3' };
  }
  if (k.l4AlignmentHint === m.l4AlignmentHint && k.l4AlignmentHint.length > 0) {
    return { cost: 0.3, tier: 3, justification: 'grapheme_edit' };
  }

  const maxLen = Math.max(k.l4AlignmentHint.length, m.l4AlignmentHint.length, 1);
  const d = levenshtein(k.l4AlignmentHint, m.l4AlignmentHint) / maxLen;
  if (d <= 0.45) {
    return { cost: 0.4 + 0.8 * d, tier: 4, justification: 'grapheme_edit' };
  }
  return { cost: 1.95, tier: 4, justification: 'grapheme_edit' };
}

function matchesMultiwordRuleRange(
  kWords: QuranWordUnit[],
  kStart: number,
  di: number,
  mWords: QuranWordUnit[],
  mStart: number,
  dj: number,
  surahNumber: number | undefined,
  rules: CatalogMultiwordRule[]
): CatalogMultiwordRule | undefined {
  let kL4 = '';
  for (let u = 0; u < di; u++) kL4 += kWords[kStart + u].l4AlignmentHint;
  let mL4 = '';
  for (let v = 0; v < dj; v++) mL4 += mWords[mStart + v].l4AlignmentHint;

  for (let r = 0; r < rules.length; r++) {
    const rule = rules[r];
    if (
      (rule.surah === undefined || rule.surah === surahNumber) &&
      rule.kufiConcatL4 === kL4 &&
      rule.madaniConcatL4 === mL4
    ) {
      return rule;
    }
  }
  return undefined;
}

const UNACCEPTED_SPAN = {
  accepted: false,
  stepCost: Infinity,
  normalizedCost: Infinity,
  justification: 'unmatched' as const,
};

/**
 * Evaluate N:M merge/split transition over index ranges with strict anti-swallowing and cost-normalization guards.
 */
function scoreCompoundSpanRange(
  kWords: QuranWordUnit[],
  kStart: number,
  di: number,
  mWords: QuranWordUnit[],
  mStart: number,
  dj: number,
  surahNumber: number | undefined,
  rules: CatalogMultiwordRule[]
): {
  accepted: boolean;
  stepCost: number;
  normalizedCost: number;
  justification: AlignedSpan['alignmentCost']['justification'];
} {
  const ruleHit =
    rules.length > 0
      ? matchesMultiwordRuleRange(kWords, kStart, di, mWords, mStart, dj, surahNumber, rules)
      : undefined;

  if (!ruleHit) {
    if (di >= 2 && dj >= 2 && di === dj) {
      return UNACCEPTED_SPAN;
    }

    // Anti-Swallowing Guard: reject if ANY interior pair matches at L2, L3, or L4 (when non-empty)
    for (let u = 0; u < di; u++) {
      const kw = kWords[kStart + u];
      const kl2 = kw.normalized.l2;
      const kl3 = kw.normalized.l3;
      const kl4 = kw.l4AlignmentHint;
      for (let v = 0; v < dj; v++) {
        const mw = mWords[mStart + v];
        if (
          kl2 === mw.normalized.l2 ||
          kl3 === mw.normalized.l3 ||
          (kl4.length > 0 && kl4 === mw.l4AlignmentHint)
        ) {
          return UNACCEPTED_SPAN;
        }
      }
    }
  }

  let concatK = '';
  for (let u = 0; u < di; u++) concatK += kWords[kStart + u].l4AlignmentHint;
  let concatM = '';
  for (let v = 0; v < dj; v++) concatM += mWords[mStart + v].l4AlignmentHint;

  const maxLen = Math.max(concatK.length, concatM.length, 1);
  if (!ruleHit && Math.abs(concatK.length - concatM.length) / maxLen > 0.15) {
    return UNACCEPTED_SPAN;
  }

  const dSpan = levenshtein(concatK, concatM) / maxLen;
  if (!ruleHit && dSpan > 0.15) {
    return UNACCEPTED_SPAN;
  }

  const mergePenalty = MERGE_PENALTY_LAMBDA * ((di - 1) + (dj - 1));
  const stepCost = ruleHit
    ? 0.25 + mergePenalty
    : 0.2 + 0.8 * dSpan + mergePenalty;
  const normalizedCost = stepCost / Math.max(di, dj);

  if (normalizedCost > MAX_NORMALIZED_SPAN_COST) {
    return UNACCEPTED_SPAN;
  }

  return {
    accepted: true,
    stepCost,
    normalizedCost,
    justification: ruleHit ? 'catalog_multiword_rule' : 'concatenated_rasm',
  };
}

/**
 * Sub-align internal verse boundaries inside an N:M span so a boundary falling mid-span
 * points to the exact interior word index rather than blindly trailing the entire span.
 */
function resolveInternalBoundariesForSpan(
  kUnits: QuranWordUnit[],
  mUnits: QuranWordUnit[],
  kBoundaryAyahAfter: Map<number, number>, // global kufi wordIndex -> ended kufi ayahNumber
  mBoundaryAyahAfter: Map<number, number>  // global madani wordIndex -> ended madani ayahNumber
): InternalVerseBoundary[] {
  const boundaries: InternalVerseBoundary[] = [];

  // Check Madani ayah boundaries inside mUnits (occurs when 1 Kufi ayah splits into 2+ Madani ayahs)
  mUnits.forEach((mU, localMIdx) => {
    const endedMadaniAyah = mBoundaryAyahAfter.get(mU.wordIndex);
    if (endedMadaniAyah === undefined) return;

    if (localMIdx === mUnits.length - 1 || kUnits.length === 0) {
      boundaries.push({
        endedMushaf: 'madani',
        endedAyahNumber: endedMadaniAyah,
        afterKufiLocalIdx: kUnits.length > 0 ? kUnits.length - 1 : null,
        afterMadaniLocalIdx: localMIdx,
        anchorConfidence: 'exact_token',
      });
      return;
    }

    // Interior boundary inside N:M span! Map cumulative L4 character weight inside kUnits & mUnits
    const totalMChars = mUnits.reduce((s, u) => s + Math.max(u.l4AlignmentHint.length, 1), 0);
    const cumMChars = mUnits
      .slice(0, localMIdx + 1)
      .reduce((s, u) => s + Math.max(u.l4AlignmentHint.length, 1), 0);
    const ratio = cumMChars / Math.max(totalMChars, 1);

    const totalKChars = kUnits.reduce((s, u) => s + Math.max(u.l4AlignmentHint.length, 1), 0);
    let runningK = 0;
    let bestKIdx = 0;
    let bestDist = Infinity;
    kUnits.forEach((kU, localKIdx) => {
      runningK += Math.max(kU.l4AlignmentHint.length, 1);
      const dist = Math.abs(runningK / Math.max(totalKChars, 1) - ratio);
      if (dist < bestDist) {
        bestDist = dist;
        bestKIdx = localKIdx;
      }
    });

    boundaries.push({
      endedMushaf: 'madani',
      endedAyahNumber: endedMadaniAyah,
      afterKufiLocalIdx: bestKIdx,
      afterMadaniLocalIdx: localMIdx,
      anchorConfidence: bestDist < 0.08 && kUnits.length > 1 ? 'exact_token' : 'interpolated_interior',
    });
  });

  // Check Kufi ayah boundaries inside kUnits (occurs when 2+ Kufi ayahs merge into 1 Madani ayah)
  kUnits.forEach((kU, localKIdx) => {
    const endedKufiAyah = kBoundaryAyahAfter.get(kU.wordIndex);
    if (endedKufiAyah === undefined) return;

    if (localKIdx === kUnits.length - 1 || mUnits.length === 0) {
      boundaries.push({
        endedMushaf: 'kufi',
        endedAyahNumber: endedKufiAyah,
        afterKufiLocalIdx: localKIdx,
        afterMadaniLocalIdx: mUnits.length > 0 ? mUnits.length - 1 : null,
        anchorConfidence: 'exact_token',
      });
      return;
    }

    const totalKChars = kUnits.reduce((s, u) => s + Math.max(u.l4AlignmentHint.length, 1), 0);
    const cumKChars = kUnits
      .slice(0, localKIdx + 1)
      .reduce((s, u) => s + Math.max(u.l4AlignmentHint.length, 1), 0);
    const ratio = cumKChars / Math.max(totalKChars, 1);

    const totalMChars = mUnits.reduce((s, u) => s + Math.max(u.l4AlignmentHint.length, 1), 0);
    let runningM = 0;
    let bestMIdx = 0;
    let bestDist = Infinity;
    mUnits.forEach((mU, localMIdx) => {
      runningM += Math.max(mU.l4AlignmentHint.length, 1);
      const dist = Math.abs(runningM / Math.max(totalMChars, 1) - ratio);
      if (dist < bestDist) {
        bestDist = dist;
        bestMIdx = localMIdx;
      }
    });

    boundaries.push({
      endedMushaf: 'kufi',
      endedAyahNumber: endedKufiAyah,
      afterKufiLocalIdx: localKIdx,
      afterMadaniLocalIdx: bestMIdx,
      anchorConfidence: bestDist < 0.08 && mUnits.length > 1 ? 'exact_token' : 'interpolated_interior',
    });
  });

  return boundaries;
}

export interface SegmentAlignmentOptions {
  surahNumber?: number;
  spanPrefix?: string;
  multiwordRules?: CatalogMultiwordRule[];
  kufiEndedAyahAfterGlobalWordIdx?: Map<number, number>;
  madaniEndedAyahAfterGlobalWordIdx?: Map<number, number>;
}

/**
 * Align two arrays of QuranWordUnit[] using mathematically bounded, deterministic N:M DP.
 */
export function alignWordUnitsNM(
  kWords: QuranWordUnit[],
  mWords: QuranWordUnit[],
  options: SegmentAlignmentOptions = {}
): AlignedSpan[] {
  const n = kWords.length;
  const m = mWords.length;
  const rules = options.multiwordRules || DEFAULT_MULTIWORD_RULES;
  const prefix = options.spanPrefix || `s${options.surahNumber ?? 0}`;
  const kBounds = options.kufiEndedAyahAfterGlobalWordIdx || new Map<number, number>();
  const mBounds = options.madaniEndedAyahAfterGlobalWordIdx || new Map<number, number>();

  const surahRules = rules.filter(r => r.surah === undefined || r.surah === options.surahNumber);

  const dpCost: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(Infinity));
  const bestBack: (CandidateTransition | null)[][] = Array.from({ length: n + 1 }, () =>
    new Array(m + 1).fill(null)
  );
  dpCost[0][0] = 0;

  const maxN = Math.max(n, 1);
  const maxM = Math.max(m, 1);
  const bandRadius = Math.max(18, Math.abs(n - m) + 14);

  for (let i = 0; i <= n; i++) {
    const jCenter = Math.round((i / maxN) * maxM);
    const jMin = Math.max(0, jCenter - bandRadius);
    const jMax = Math.min(m, jCenter + bandRadius);

    for (let j = jMin; j <= jMax; j++) {
      if (i === 0 && j === 0) continue;
      let best: CandidateTransition | null = null;
      const diagOffset = Math.abs(i / maxN - j / maxM);

      // 1. Transition (1:1)
      let oneToOneTier = 99;
      if (i >= 1 && j >= 1 && dpCost[i - 1][j - 1] < Infinity) {
        const { cost, tier, justification } = scorePairOneToOne(kWords[i - 1], mWords[j - 1]);
        oneToOneTier = tier;
        const cand: CandidateTransition = {
          prevI: i - 1,
          prevJ: j - 1,
          di: 1,
          dj: 1,
          totalCost: dpCost[i - 1][j - 1] + cost,
          stepCost: cost,
          normalizedCost: cost,
          arity: 2,
          tier,
          diagOffset,
          kindOrder: 0,
          justification,
        };
        if (isBetterCandidate(cand, best)) best = cand;
      }

      // 2. Deletion (1:0)
      if (i >= 1 && dpCost[i - 1][j] < Infinity) {
        const cand: CandidateTransition = {
          prevI: i - 1,
          prevJ: j,
          di: 1,
          dj: 0,
          totalCost: dpCost[i - 1][j] + DEL_INS_COST,
          stepCost: DEL_INS_COST,
          normalizedCost: DEL_INS_COST,
          arity: 1,
          tier: 6,
          diagOffset,
          kindOrder: 1,
          justification: 'unmatched',
        };
        if (isBetterCandidate(cand, best)) best = cand;
      }

      // 3. Insertion (0:1)
      if (j >= 1 && dpCost[i][j - 1] < Infinity) {
        const cand: CandidateTransition = {
          prevI: i,
          prevJ: j - 1,
          di: 0,
          dj: 1,
          totalCost: dpCost[i][j - 1] + DEL_INS_COST,
          stepCost: DEL_INS_COST,
          normalizedCost: DEL_INS_COST,
          arity: 1,
          tier: 6,
          diagOffset,
          kindOrder: 2,
          justification: 'unmatched',
        };
        if (isBetterCandidate(cand, best)) best = cand;
      }

      // 4. Compound N:M (di + dj > 2, bounded by MAX_SPAN_DIM)
      // If ending words already match at L1/L2/L3/L4 (oneToOneTier <= 3) and no surah rule exists, anti-swallowing rejects all compound spans ending at (i,j)
      if (oneToOneTier > 3 || surahRules.length > 0) {
        const maxDi = Math.min(MAX_SPAN_DIM, i);
        const maxDj = Math.min(MAX_SPAN_DIM, j);
        for (let di = 1; di <= maxDi; di++) {
          for (let dj = 1; dj <= maxDj; dj++) {
            if (di === 1 && dj === 1) continue;
            if (dpCost[i - di][j - dj] === Infinity) continue;
            const nm = scoreCompoundSpanRange(
              kWords,
              i - di,
              di,
              mWords,
              j - dj,
              dj,
              options.surahNumber,
              surahRules
            );
            if (!nm.accepted) continue;

            const cand: CandidateTransition = {
              prevI: i - di,
              prevJ: j - dj,
              di,
              dj,
              totalCost: dpCost[i - di][j - dj] + nm.stepCost,
              stepCost: nm.stepCost,
              normalizedCost: nm.normalizedCost,
              arity: di + dj,
              tier: 5,
              diagOffset,
              kindOrder: 3,
              justification: nm.justification,
            };
            if (isBetterCandidate(cand, best)) best = cand;
          }
        }
      }

      if (best) {
        dpCost[i][j] = best.totalCost;
        bestBack[i][j] = best;
      }
    }
  }

  // Backtrack path
  const transitions: CandidateTransition[] = [];
  let ci = n;
  let cj = m;
  while (ci > 0 || cj > 0) {
    const tr = bestBack[ci][cj];
    if (!tr) break;
    transitions.push(tr);
    ci = tr.prevI;
    cj = tr.prevJ;
  }
  transitions.reverse();

  // Materialize AlignedSpan[]
  const spans: AlignedSpan[] = transitions.map((tr, idx) => {
    const kUnits = kWords.slice(tr.prevI, tr.prevI + tr.di);
    const mUnits = mWords.slice(tr.prevJ, tr.prevJ + tr.dj);

    let relationKind: AlignmentRelationKind = '1:1';
    if (tr.di === 1 && tr.dj === 0) relationKind = '1:0';
    else if (tr.di === 0 && tr.dj === 1) relationKind = '0:1';
    else if (tr.di > 1 && tr.dj === 1) relationKind = 'N:1';
    else if (tr.di === 1 && tr.dj > 1) relationKind = '1:M';
    else if (tr.di > 1 && tr.dj > 1) relationKind = 'N:M';

    return {
      spanId: `${prefix}-sp-${idx}`,
      relationKind,
      kufiUnits: kUnits,
      madaniUnits: mUnits,
      alignmentCost: {
        rawCost: tr.stepCost,
        normalizedCost: tr.normalizedCost,
        justification: tr.justification,
      },
      internalVerseBoundaries: resolveInternalBoundariesForSpan(kUnits, mUnits, kBounds, mBounds),
      differenceUnits: [],
    };
  });

  return spans;
}

/**
 * Convenience wrapper taking arrays of ayah segments (for exact, split, or merged verses)
 * and computing N:M spans with interior verse boundaries preserved.
 */
export function alignVerseSegments(
  kufiSegments: Array<{ ayahNumber: number; text: string }>,
  madaniSegments: Array<{ ayahNumber: number; text: string }>,
  surahNumber: number,
  spanPrefix?: string
): {
  kWords: QuranWordUnit[];
  mWords: QuranWordUnit[];
  spans: AlignedSpan[];
} {
  const kWords: QuranWordUnit[] = [];
  const kBounds = new Map<number, number>();
  kufiSegments.forEach((seg, segIdx) => {
    const { words } = tokenizeAyahText(seg.text, seg.ayahNumber);
    words.forEach(w => {
      w.wordIndex = kWords.length;
      kWords.push(w);
    });
    if (segIdx < kufiSegments.length - 1 && kWords.length > 0) {
      kBounds.set(kWords.length - 1, seg.ayahNumber);
    }
  });

  const mWords: QuranWordUnit[] = [];
  const mBounds = new Map<number, number>();
  madaniSegments.forEach((seg, segIdx) => {
    const { words } = tokenizeAyahText(seg.text, seg.ayahNumber);
    words.forEach(w => {
      w.wordIndex = mWords.length;
      mWords.push(w);
    });
    if (segIdx < madaniSegments.length - 1 && mWords.length > 0) {
      mBounds.set(mWords.length - 1, seg.ayahNumber);
    }
  });

  const spans = alignWordUnitsNM(kWords, mWords, {
    surahNumber,
    spanPrefix,
    kufiEndedAyahAfterGlobalWordIdx: kBounds,
    madaniEndedAyahAfterGlobalWordIdx: mBounds,
  });

  return { kWords, mWords, spans };
}
