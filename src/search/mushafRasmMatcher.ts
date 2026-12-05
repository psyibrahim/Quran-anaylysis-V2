/**
 * True Mushaf Rasm Matcher
 * - Operates strictly on authentic textUthmani (Hafs or Warsh independently)
 * - Strictly preserves every Rasm letter distinction (ٱ vs ا, ة vs ه, ى vs ي, صلوة vs صلاة, رحمت vs رحمة, \u0670, \u06D2, \u06E5, \u06E6, \u0654, \u0655, لله vs لِلهِ)
 * - Unconditionally ignores harakat and pronunciation diacritics while preserving all authentic Rasm graphemes
 */

import { MushafRasmRulesConfig, QuranToken, RasmBoundaryMode } from './types';
import { CONTROL_CHARS, tokenizeAyah } from './tokenizer';
import { resolveMushafRasmRules } from './presetsStorage';

/**
 * Explicit Unicode sets for optional True Mushaf Rasm normalization rules.
 * - Dagger Alif (\u0670) and Quranic reading marks are intentionally excluded from these sets.
 * - Each rule operates independently without implicitly activating any other rule.
 */
export const RASM_ALEF_CHARS = new Set<string>([
  '\u0627', // ا ARABIC LETTER ALEF
  '\u0671', // ٱ ARABIC LETTER ALEF WASLA
  '\u0623', // أ ARABIC LETTER ALEF WITH HAMZA ABOVE
  '\u0625', // إ ARABIC LETTER ALEF WITH HAMZA BELOW
  '\u0622', // آ ARABIC LETTER ALEF WITH MADDA ABOVE
]);

export const RASM_HAMZA_SEAT_CHARS = new Set<string>([
  '\u0621', // ء ARABIC LETTER HAMZA (on the line)
  '\u0623', // أ ARABIC LETTER ALEF WITH HAMZA ABOVE
  '\u0625', // إ ARABIC LETTER ALEF WITH HAMZA BELOW
  '\u0624', // ؤ ARABIC LETTER WAW WITH HAMZA ABOVE
  '\u0626', // ئ ARABIC LETTER YEH WITH HAMZA ABOVE
  '\u0654', // ٔ ARABIC HAMZA ABOVE (combining/Uthmani seatless hamza)
  '\u0655', // ٕ ARABIC HAMZA BELOW (Warsh/combining hamza below)
]);

export const RASM_ALIF_MAQSURA_ALEF_CHARS = new Set<string>([
  '\u0649', // ى ARABIC LETTER ALEF MAKSURA
  '\u0627', // ا ARABIC LETTER ALEF (bare)
]);

export const RASM_TAA_CHARS = new Set<string>([
  '\u062A', // ت ARABIC LETTER TEH (مفتوحة)
  '\u0629', // ة ARABIC LETTER TEH MARBUTA (مربوطة)
]);

const RASM_EQUIV_ALEF = 1;
const RASM_EQUIV_HAMZA = 2;
const RASM_EQUIV_TAA = 4;

function getRasmEquivalenceMask(
  ch: string,
  rules: MushafRasmRulesConfig
): number {
  let mask = 0;

  if (rules.unifyAlef && RASM_ALEF_CHARS.has(ch)) {
    mask |= RASM_EQUIV_ALEF;
  }
  if (rules.unifyAlifMaqsuraWithAlef && RASM_ALIF_MAQSURA_ALEF_CHARS.has(ch)) {
    mask |= RASM_EQUIV_ALEF;
  }
  if (rules.unifyHamzaSeats && RASM_HAMZA_SEAT_CHARS.has(ch)) {
    mask |= RASM_EQUIV_HAMZA;
  }
  if (rules.unifyTaaMaftuhaAndMarbuta && RASM_TAA_CHARS.has(ch)) {
    mask |= RASM_EQUIV_TAA;
  }

  return mask;
}

export function areRasmBasesEquivalent(
  a: string,
  b: string,
  rules?: Partial<MushafRasmRulesConfig>
): boolean {
  if (a === b) return true;
  if (!rules) return false;
  const resolved = resolveMushafRasmRules(rules);
  const maskA = getRasmEquivalenceMask(a, resolved);
  if (maskA === 0) return false;
  const maskB = getRasmEquivalenceMask(b, resolved);
  return (maskA & maskB) !== 0;
}

export interface RasmCluster {
  /** Base Rasm glyph or space marker */
  rasmBase: string;
  /** Whether a superscript dagger alif (\u0670) is attached to this cluster */
  hasDaggerAlif: boolean;
  isSpace: boolean;
  rawStart: number;
  rawEnd: number;
  tokenIndex: number;
  wordIndex: number | null;
}

const DECORATIVE_OR_WAQF_MARKS = new Set<string>([
  '\u06D6', '\u06D7', '\u06D8', '\u06D9', '\u06DA', '\u06DB', '\u06DC',
  '\u06DE', '\u06DF', '\u06E0', '\u06E9', '\u0640',
  '\uFEFF', '\u200E', '\u200F',
]);

/**
 * Diacritics & reading marks that do NOT alter base Rasm letter identity:
 * harakat, tanween, shaddah, sukun, maddah (\u0653), subscript alef (\u0656), inverted damma (\u0657),
 * ghunna (\u0658), fatha 2 dots (\u065E), Warsh reading dot (\u06EC), small high meem/seen/noon/zaw/dots
 */
const DIACRITIC_SET = new Set<string>([
  '\u064B', '\u064C', '\u064D', '\u064E', '\u064F', '\u0650', '\u0651', '\u0652',
  '\u0653', '\u0656', '\u0657', '\u0658', '\u065E',
  '\u06E2', '\u06E3', '\u06E7', '\u06E8', '\u06EA', '\u06EB', '\u06EC', '\u06ED',
]);

export function decomposeRasmClusters(
  rawText: string,
  precomputedTokens?: QuranToken[]
): RasmCluster[] {
  if (!rawText) return [];
  const tokens = precomputedTokens ?? tokenizeAyah(rawText, 0, 0);
  const clusters: RasmCluster[] = [];

  for (const tok of tokens) {
    if (tok.type === 'control' || tok.type === 'standalone_mark') {
      continue;
    }

    if (clusters.length > 0) {
      clusters.push({
        rasmBase: ' ',
        hasDaggerAlif: false,
        isSpace: true,
        rawStart: tok.startOffset,
        rawEnd: tok.startOffset,
        tokenIndex: tok.rawTokenIndex,
        wordIndex: null,
      });
    }

    let currentCluster: {
      rasmBase: string;
      hasDaggerAlif: boolean;
      rawStart: number;
      rawEnd: number;
    } | null = null;

    for (let i = tok.startOffset; i < tok.endOffset; i++) {
      const ch = rawText[i];
      if (CONTROL_CHARS.has(ch) || DECORATIVE_OR_WAQF_MARKS.has(ch)) {
        if (currentCluster) {
          currentCluster.rawEnd = i + 1;
        }
        continue;
      }

      if (ch === '\u0670') {
        if (currentCluster) {
          currentCluster.hasDaggerAlif = true;
          currentCluster.rawEnd = i + 1;
        } else {
          clusters.push({
            rasmBase: '\u0670',
            hasDaggerAlif: true,
            isSpace: false,
            rawStart: i,
            rawEnd: i + 1,
            tokenIndex: tok.rawTokenIndex,
            wordIndex: tok.wordIndex,
          });
        }
        continue;
      }

      if (DIACRITIC_SET.has(ch)) {
        if (currentCluster) {
          currentCluster.rawEnd = i + 1;
        }
        continue;
      }

      if (currentCluster) {
        clusters.push({
          rasmBase: currentCluster.rasmBase,
          hasDaggerAlif: currentCluster.hasDaggerAlif,
          isSpace: false,
          rawStart: currentCluster.rawStart,
          rawEnd: currentCluster.rawEnd,
          tokenIndex: tok.rawTokenIndex,
          wordIndex: tok.wordIndex,
        });
      }

      currentCluster = {
        rasmBase: ch,
        hasDaggerAlif: false,
        rawStart: i,
        rawEnd: i + 1,
      };
    }

    if (currentCluster) {
      clusters.push({
        rasmBase: currentCluster.rasmBase,
        hasDaggerAlif: currentCluster.hasDaggerAlif,
        isSpace: false,
        rawStart: currentCluster.rawStart,
        rawEnd: currentCluster.rawEnd,
        tokenIndex: tok.rawTokenIndex,
        wordIndex: tok.wordIndex,
      });
    }
  }

  return clusters;
}

export interface RasmMatchSpan {
  rawStart: number;
  rawEnd: number;
  tokenIndices: number[];
  wordIndices: number[];
}

export interface MatchRasmClustersOptions {
  boundaryMode?: RasmBoundaryMode;
}

export function matchRasmClusters(
  targetClusters: RasmCluster[],
  queryClusters: RasmCluster[],
  rules?: Partial<MushafRasmRulesConfig>,
  options?: MatchRasmClustersOptions
): RasmMatchSpan[] {
  const qLen = queryClusters.length;
  const tLen = targetClusters.length;
  if (qLen === 0 || tLen < qLen) return [];

  // Reject queries consisting solely of diacritics with zero base Rasm letters
  const hasAnyRasmBase = queryClusters.some(c => !c.isSpace && c.rasmBase.length > 0);
  if (!hasAnyRasmBase) return [];

  const resolvedRules = resolveMushafRasmRules(rules);
  const effectiveBoundaryMode: RasmBoundaryMode =
    resolvedRules.matchScope === 'whole_word'
      ? 'whole_word'
      : options?.boundaryMode ?? 'none';
  const requireStartBoundary = effectiveBoundaryMode === 'whole_word';
  const requireEndBoundary =
    effectiveBoundaryMode === 'whole_word' ||
    effectiveBoundaryMode === 'ends_at_word_boundary';
  const hasAnyEquivalenceRule =
    resolvedRules.unifyAlef ||
    resolvedRules.unifyHamzaSeats ||
    resolvedRules.unifyAlifMaqsuraWithAlef ||
    resolvedRules.unifyTaaMaftuhaAndMarbuta;

  const results: RasmMatchSpan[] = [];
  let i = 0;

  while (i <= tLen - qLen) {
    if (requireStartBoundary) {
      const startBoundaryOk = i === 0 || targetClusters[i - 1].isSpace;
      if (!startBoundaryOk) {
        i++;
        continue;
      }
    }
    if (requireEndBoundary) {
      const endBoundaryOk = i + qLen === tLen || targetClusters[i + qLen].isSpace;
      if (!endBoundaryOk) {
        i++;
        continue;
      }
    }

    let matched = true;

    for (let k = 0; k < qLen; k++) {
      const qc = queryClusters[k];
      const tc = targetClusters[i + k];

      if (qc.isSpace !== tc.isSpace) {
        matched = false;
        break;
      }
      if (qc.isSpace) continue;

      if (qc.rasmBase !== tc.rasmBase) {
        if (!hasAnyEquivalenceRule) {
          matched = false;
          break;
        }
        const qMask = getRasmEquivalenceMask(qc.rasmBase, resolvedRules);
        if (qMask === 0) {
          matched = false;
          break;
        }
        const tMask = getRasmEquivalenceMask(tc.rasmBase, resolvedRules);
        if ((qMask & tMask) === 0) {
          matched = false;
          break;
        }
      }

      // Dagger Alif (\u0670): optional when omitted in query (e.g. "سليمن" matches "سُلَيْمَٰنَ");
      // strictly required when explicitly written in query (e.g. "سليمٰن" or "مٰلك").
      if (qc.hasDaggerAlif && !tc.hasDaggerAlif) {
        matched = false;
        break;
      }
    }

    if (matched) {
      const startCluster = targetClusters[i];
      const endCluster = targetClusters[i + qLen - 1];
      const tokenIndicesSet = new Set<number>();
      const wordIndicesSet = new Set<number>();

      for (let k = 0; k < qLen; k++) {
        const tc = targetClusters[i + k];
        if (!tc.isSpace) {
          tokenIndicesSet.add(tc.tokenIndex);
          if (tc.wordIndex !== null) wordIndicesSet.add(tc.wordIndex);
        }
      }

      results.push({
        rawStart: startCluster.rawStart,
        rawEnd: endCluster.rawEnd,
        tokenIndices: Array.from(tokenIndicesSet).sort((a, b) => a - b),
        wordIndices: Array.from(wordIndicesSet).sort((a, b) => a - b),
      });

      i += qLen;
    } else {
      i++;
    }
  }

  return results;
}
