import { analyzeWawToken } from './statisticalStandardsEngine';
import { HighlightSpanInput } from '../search/highlightSpans';

export const WAW_VISUAL_SPLIT_STORAGE_KEY = 'quran_reader_visual_split_waw';

export interface WawVisualSplitRange {
  start: number;
  end: number;
}

export interface WawVisualChunk {
  text: string;
  start: number;
  end: number;
  isWawPrefix: boolean;
}

/**
 * Loads the persisted visual detached-waw display toggle for QuranReader.
 * Defaults to `false` (original Mushaf view).
 */
export function loadWawVisualSplitPreference(
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return false;
  try {
    return target.getItem(WAW_VISUAL_SPLIT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Persists the visual detached-waw display toggle (boolean only; never modifies corpus text).
 */
export function saveWawVisualSplitPreference(
  enabled: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(WAW_VISUAL_SPLIT_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors safely in restricted environments
  }
}

/**
 * Computes UTF-16 ranges of structurally detached initial Waw prefixes directly
 * from the raw Quranic ayah text by reusing `analyzeWawToken` (zero duplicate logic).
 * Never mutates the text, never inserts characters, and strictly verifies verbatim reconstruction.
 */
export function computeRawWawPrefixRanges(rawAyahText: string): WawVisualSplitRange[] {
  if (!rawAyahText) return [];

  const ranges: WawVisualSplitRange[] = [];
  const wordRe = /\S+/g;
  let match: RegExpExecArray | null;

  while ((match = wordRe.exec(rawAyahText)) !== null) {
    const word = match[0];
    if (!word.includes('و')) continue;

    const analysis = analyzeWawToken(word);
    if (!analysis.wawPrefix || analysis.segments.length !== 2) continue;

    const [prefix, remainder] = analysis.segments;
    // Strict lossless invariant: never emit a visual split range if segments alter text
    if (!prefix || !remainder || prefix + remainder !== word) continue;

    const start = match.index;
    const end = match.index + prefix.length;
    ranges.push({ start, end });
  }

  return ranges;
}

/**
 * Maps raw UTF-16 detached-waw ranges through a display transform `mapSpan`
 * (e.g. `dotlessDisplay.ts` stripTashkeel / removeDots) while enforcing strictly
 * ascending non-overlapping bounds inside `displayText`.
 */
export function mapWawPrefixRangesToDisplay(
  rawRanges: WawVisualSplitRange[],
  displayTextLength: number,
  mapSpan?: (span: HighlightSpanInput) => HighlightSpanInput
): WawVisualSplitRange[] {
  if (rawRanges.length === 0 || displayTextLength <= 0) return [];

  const mapped: WawVisualSplitRange[] = [];
  let prevEnd = 0;

  for (let i = 0; i < rawRanges.length; i++) {
    const raw = rawRanges[i];
    const span = mapSpan
      ? mapSpan({ rawStart: raw.start, rawEnd: raw.end })
      : { rawStart: raw.start, rawEnd: raw.end };

    const start = Math.max(prevEnd, Math.min(span.rawStart, displayTextLength));
    const end = Math.max(start, Math.min(span.rawEnd, displayTextLength));
    if (end > start) {
      mapped.push({ start, end });
      prevEnd = end;
    }
  }

  return mapped;
}

/**
 * Splits `text` into contiguous non-overlapping visual chunks covering `[0, text.length]`.
 * Lossless invariant: `chunks.map(c => c.text).join('') === text` verbatim.
 */
export function buildWawVisualChunks(
  text: string,
  wawPrefixRanges: WawVisualSplitRange[]
): WawVisualChunk[] {
  if (!text) return [];
  if (wawPrefixRanges.length === 0) {
    return [{ text, start: 0, end: text.length, isWawPrefix: false }];
  }

  const chunks: WawVisualChunk[] = [];
  let cursor = 0;

  for (let i = 0; i < wawPrefixRanges.length; i++) {
    const r = wawPrefixRanges[i];
    const start = Math.max(cursor, Math.min(r.start, text.length));
    const end = Math.max(start, Math.min(r.end, text.length));
    if (end <= start) continue;

    if (start > cursor) {
      chunks.push({
        text: text.slice(cursor, start),
        start: cursor,
        end: start,
        isWawPrefix: false,
      });
    }

    chunks.push({
      text: text.slice(start, end),
      start,
      end,
      isWawPrefix: true,
    });
    cursor = end;
  }

  if (cursor < text.length) {
    chunks.push({
      text: text.slice(cursor),
      start: cursor,
      end: text.length,
      isWawPrefix: false,
    });
  }

  return chunks;
}
