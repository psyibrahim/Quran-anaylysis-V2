/**
 * Exact UTF-16 Offset Provenance Mapping
 */

import { NormalizedResult } from './types';

export function isCombiningOrAnnotationMark(char: string): boolean {
  if (!char) return false;
  const code = char.charCodeAt(0);
  return (
    (code >= 0x064b && code <= 0x065f) ||
    code === 0x0670 ||
    (code >= 0x06d6 && code <= 0x06ed) ||
    code === 0x0640 ||
    code === 0xfeff ||
    code === 0x200e ||
    code === 0x200f
  );
}

/**
 * True non-letter pronunciation diacritics (harakat, tanween, shadda, sukun, maddah, etc.)
 * Excludes letter-bearing marks (\u0654, \u0655, \u0670, \u06E5, \u06E6, \u06E7), tatweel (\u0640),
 * and standalone waqf/annotation marks (\u06D6-\u06DC, \u06DE-\u06E0, \u06E9).
 */
export function isTrailingCombiningDiacritic(char: string): boolean {
  if (!char) return false;
  const code = char.charCodeAt(0);
  if (
    code === 0x0654 ||
    code === 0x0655 ||
    code === 0x0670 ||
    code === 0x06e5 ||
    code === 0x06e6 ||
    code === 0x06e7
  ) {
    return false;
  }
  return (
    (code >= 0x064b && code <= 0x0653) ||
    (code >= 0x0656 && code <= 0x065f) ||
    code === 0x06e2 ||
    code === 0x06e3 ||
    code === 0x06e8 ||
    (code >= 0x06ea && code <= 0x06ed)
  );
}

export class OffsetProvenanceBuilder {
  private normChars: string[] = [];
  private offsetMap: number[] = [];
  private rawSpanEnds: number[] = [];
  private slotDiacritics: number[] = [];

  public append(
    normStr: string,
    rawStart: number,
    rawEnd: number,
    slotMasks: number | number[] = 0
  ): void {
    for (let i = 0; i < normStr.length; i++) {
      this.normChars.push(normStr[i]);
      this.offsetMap.push(rawStart);
      this.rawSpanEnds.push(rawEnd);
      const mask = Array.isArray(slotMasks) ? (slotMasks[i] ?? 0) : (i === 0 ? slotMasks : 0);
      this.slotDiacritics.push(mask);
    }
  }

  public addLastSlotDiacritic(bitmask: number): void {
    if (bitmask !== 0 && this.slotDiacritics.length > 0) {
      const last = this.slotDiacritics.length - 1;
      this.slotDiacritics[last] |= bitmask;
    }
  }

  public extendLastSpanEnd(rawEnd: number): void {
    if (this.rawSpanEnds.length > 0) {
      const last = this.rawSpanEnds.length - 1;
      if (this.rawSpanEnds[last] < rawEnd) {
        this.rawSpanEnds[last] = rawEnd;
      }
    }
  }

  public build(): NormalizedResult {
    return {
      text: this.normChars.join(''),
      offsetMap: this.offsetMap,
      rawSpanEnds: this.rawSpanEnds,
      slotDiacritics: this.slotDiacritics,
    };
  }

  public static mapRangeToRaw(
    normStart: number,
    normEnd: number,
    normalized: NormalizedResult,
    rawText: string
  ): { rawStart: number; rawEnd: number } {
    if (normStart >= normEnd || normalized.offsetMap.length === 0) {
      return { rawStart: 0, rawEnd: 0 };
    }

    const clampedStart = Math.max(0, Math.min(normStart, normalized.offsetMap.length - 1));
    const lastNormIdx = Math.max(0, Math.min(normEnd - 1, normalized.offsetMap.length - 1));

    const rawStart = normalized.offsetMap[clampedStart];
    let rawEnd = normalized.rawSpanEnds[lastNormIdx];

    const nextNormRawStart =
      lastNormIdx + 1 < normalized.offsetMap.length &&
      normalized.offsetMap[lastNormIdx + 1] >= rawEnd
        ? normalized.offsetMap[lastNormIdx + 1]
        : rawText.length;

    while (rawEnd < nextNormRawStart && isTrailingCombiningDiacritic(rawText[rawEnd])) {
      rawEnd++;
    }

    return {
      rawStart: Math.max(0, Math.min(rawStart, rawText.length)),
      rawEnd: Math.max(rawStart, Math.min(rawEnd, rawText.length)),
    };
  }
}
