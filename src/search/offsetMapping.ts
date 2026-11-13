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

export class OffsetProvenanceBuilder {
  private normChars: string[] = [];
  private offsetMap: number[] = [];
  private rawSpanEnds: number[] = [];

  public append(normStr: string, rawStart: number, rawEnd: number): void {
    for (let i = 0; i < normStr.length; i++) {
      this.normChars.push(normStr[i]);
      this.offsetMap.push(rawStart);
      this.rawSpanEnds.push(rawEnd);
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

    while (rawEnd < rawText.length && isCombiningOrAnnotationMark(rawText[rawEnd])) {
      if (rawText[rawEnd] === ' ' || rawText[rawEnd] === '\t' || rawText[rawEnd] === '\n') break;
      rawEnd++;
    }

    return {
      rawStart: Math.max(0, Math.min(rawStart, rawText.length)),
      rawEnd: Math.max(rawStart, Math.min(rawEnd, rawText.length)),
    };
  }
}
