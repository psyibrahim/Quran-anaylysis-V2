/**
 * Quranic Tokenizer
 * Splits ayah text into exact UTF-16 tokens while isolating standalone waqf marks and BOM/controls.
 */

import { QuranToken, TokenType } from './types';

export const STANDALONE_WAQF_CHARS = new Set<string>([
  '\u06D6', '\u06D7', '\u06D8', '\u06D9', '\u06DA', '\u06DB', '\u06DC',
  '\u06DE', '\u06DF', '\u06E0', '\u06E9',
]);

export const CONTROL_CHARS = new Set<string>(['\uFEFF', '\u200E', '\u200F']);

const ARABIC_LETTERS_REGEX = /[\u0621-\u064A\u0671\u06D2]/;

export function isStandaloneMark(tokenText: string): boolean {
  if (!tokenText || ARABIC_LETTERS_REGEX.test(tokenText)) return false;
  for (const ch of tokenText) {
    if (STANDALONE_WAQF_CHARS.has(ch)) return true;
  }
  return false;
}

export function extractAttachedMarks(tokenText: string): string[] {
  const attached: string[] = [];
  for (const ch of tokenText) {
    if (STANDALONE_WAQF_CHARS.has(ch)) attached.push(ch);
  }
  return attached;
}

export function tokenizeAyah(
  rawAyahText: string,
  surahNumber: number,
  ayahNumber: number
): QuranToken[] {
  const tokens: QuranToken[] = [];
  if (!rawAyahText) return tokens;

  let rawTokenIndex = 0;
  let wordIndexCounter = 1;
  let idx = 0;
  const len = rawAyahText.length;

  while (idx < len) {
    while (idx < len && /[ \t\r\n]/.test(rawAyahText[idx])) idx++;
    if (idx >= len) break;

    if (CONTROL_CHARS.has(rawAyahText[idx])) {
      tokens.push({
        rawText: rawAyahText[idx],
        surahNumber,
        ayahNumber,
        rawTokenIndex: rawTokenIndex++,
        wordIndex: null,
        startOffset: idx,
        endOffset: idx + 1,
        attachedMarks: [],
        type: 'control',
      });
      idx++;
      continue;
    }

    const startOffset = idx;
    while (idx < len && !/[ \t\r\n]/.test(rawAyahText[idx]) && !CONTROL_CHARS.has(rawAyahText[idx])) {
      idx++;
    }
    const endOffset = idx;
    const rawText = rawAyahText.slice(startOffset, endOffset);
    const attachedMarks = extractAttachedMarks(rawText);

    let type: TokenType;
    let wordIndex: number | null = null;
    if (isStandaloneMark(rawText)) {
      type = 'standalone_mark';
    } else if (ARABIC_LETTERS_REGEX.test(rawText)) {
      type = 'word';
      wordIndex = wordIndexCounter++;
    } else {
      type = 'symbol';
    }

    tokens.push({
      rawText,
      surahNumber,
      ayahNumber,
      rawTokenIndex: rawTokenIndex++,
      wordIndex,
      startOffset,
      endOffset,
      attachedMarks,
      type,
    });
  }

  return tokens;
}

export interface WhitespaceTokenSpan {
  index: number;
  text: string;
  startOffset: number;
  endOffset: number;
}

/**
 * Maps whitespace-delimited tokens identical to `.trim().split(/\s+/).filter(Boolean)`
 * along with exact UTF-16 [startOffset, endOffset) in the original rawAyahText.
 */
export function mapWhitespaceTokens(rawAyahText: string): WhitespaceTokenSpan[] {
  const result: WhitespaceTokenSpan[] = [];
  if (!rawAyahText) return result;

  const whitespaceRegex = /\S+/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = whitespaceRegex.exec(rawAyahText)) !== null) {
    result.push({
      index: idx++,
      text: match[0],
      startOffset: match.index,
      endOffset: match.index + match[0].length,
    });
  }

  return result;
}

