/**
 * True Mushaf Rasm Matcher
 * - Operates strictly on authentic textUthmani (Hafs or Warsh independently)
 * - Strictly preserves every Rasm letter distinction (ٱ vs ا, ة vs ه, ى vs ي, صلوة vs صلاة, رحمت vs رحمة, \u0670, \u06D2, \u06E5, \u06E6, \u0654, \u0655, لله vs لِلهِ)
 * - Harakat are ignored by default; when sensitiveToHarakat is explicitly enabled, typed harakat must match while omitted harakat are ignored
 */

import { QuranToken } from './types';
import { CONTROL_CHARS, tokenizeAyah } from './tokenizer';

export interface RasmCluster {
  /** Base Rasm glyph or space marker */
  rasmBase: string;
  /** Canonicalized diacritics string (sorted UTF-16 harakat/shaddah/tanween/sukun/madani marks) */
  diacritics: string;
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

function canonicalizeDiacritics(marks: string[]): string {
  if (marks.length === 0) return '';
  if (marks.length === 1) return marks[0];
  return [...marks].sort().join('');
}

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
        diacritics: '',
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
      marks: string[];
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
            diacritics: '',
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
          currentCluster.marks.push(ch);
          currentCluster.rawEnd = i + 1;
        } else {
          // Leading standalone diacritic (e.g. if user queried a bare harakah)
          clusters.push({
            rasmBase: '',
            diacritics: ch,
            hasDaggerAlif: false,
            isSpace: false,
            rawStart: i,
            rawEnd: i + 1,
            tokenIndex: tok.rawTokenIndex,
            wordIndex: tok.wordIndex,
          });
        }
        continue;
      }

      if (currentCluster) {
        clusters.push({
          rasmBase: currentCluster.rasmBase,
          diacritics: canonicalizeDiacritics(currentCluster.marks),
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
        marks: [],
        hasDaggerAlif: false,
        rawStart: i,
        rawEnd: i + 1,
      };
    }

    if (currentCluster) {
      clusters.push({
        rasmBase: currentCluster.rasmBase,
        diacritics: canonicalizeDiacritics(currentCluster.marks),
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

export interface RasmMatchOptions {
  sensitiveToHarakat?: boolean;
}

export function matchRasmClusters(
  targetClusters: RasmCluster[],
  queryClusters: RasmCluster[],
  options: RasmMatchOptions = {}
): RasmMatchSpan[] {
  const sensitiveToHarakat = options.sensitiveToHarakat ?? false;
  const qLen = queryClusters.length;
  const tLen = targetClusters.length;
  if (qLen === 0 || tLen < qLen) return [];

  // Reject queries consisting solely of diacritics with zero base Rasm letters
  const hasAnyRasmBase = queryClusters.some(c => !c.isSpace && c.rasmBase.length > 0);
  if (!hasAnyRasmBase) return [];

  const results: RasmMatchSpan[] = [];
  let i = 0;

  while (i <= tLen - qLen) {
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
        matched = false;
        break;
      }

      // Dagger Alif (\u0670): optional when omitted in query (e.g. "سليمن" matches "سُلَيْمَٰنَ");
      // strictly required when explicitly written in query (e.g. "سليمٰن" or "مٰلك").
      if (qc.hasDaggerAlif && !tc.hasDaggerAlif) {
        matched = false;
        break;
      }

      // Harakat sensitivity (when enabled):
      // If user supplied diacritics on this cluster, target MUST match them; if omitted, ignore target diacritics.
      if (sensitiveToHarakat && qc.diacritics.length > 0 && qc.diacritics !== tc.diacritics) {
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
