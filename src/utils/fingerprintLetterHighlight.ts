import { HighlightSpanInput } from '../search/highlightSpans';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import { analyzeTextWithStandard } from './statisticalStandardsEngine';

const LAAM_ALIF_SECOND_CHARS = new Set([
  '\u0627', // ا
  '\u0623', // أ
  '\u0625', // إ
  '\u0622', // آ
  '\u0671', // ٱ
  '\u0672', // ٲ
  '\u0673', // ٳ
]);

/**
 * Pure toggle helper for selecting/deselecting a letter category in the Surah Linguistic Fingerprint list.
 */
export function toggleSelectedFingerprintCategory(
  currentCategoryId: string | null,
  clickedCategoryId: string
): string | null {
  if (!clickedCategoryId) return null;
  return currentCategoryId === clickedCategoryId ? null : clickedCategoryId;
}

/**
 * Extracts exact UTF-16 [rawStart, rawEnd) highlight spans from raw Quranic text
 * for all occurrences belonging to a terminal statistical category under the active profile.
 * Uses analyzeTextWithStandard as the single source of truth so counts and highlighted positions
 * match across Hafs, Warsh, and all statistical standards without mutating raw text.
 */
export function extractCategoryHighlightSpans(
  rawText: string,
  categoryId: string,
  profile: StatisticalStandardProfile,
  displayLabel?: string
): HighlightSpanInput[] {
  if (!rawText || !categoryId || !profile) return [];

  const analysis = analyzeTextWithStandard(rawText, profile);
  if (analysis.units.length === 0) return [];

  const laamAlifActive =
    profile.contextualRules.find(r => r.id === 'rule_laam_alif' || r.type === 'laam_alif')?.enabled ?? false;

  // Build code-point index -> UTF-16 code-unit offset map
  const chars = Array.from(rawText);
  const cpToUtf16 = new Int32Array(chars.length + 1);
  let utf16Pos = 0;
  for (let i = 0; i < chars.length; i++) {
    cpToUtf16[i] = utf16Pos;
    utf16Pos += chars[i].length;
  }
  cpToUtf16[chars.length] = utf16Pos;

  const spans: HighlightSpanInput[] = [];
  const seenCharIndices = new Set<number>();

  for (const unit of analysis.units) {
    if (unit.categoryId !== categoryId) continue;
    // Multi-unit decomposition (e.g. آ -> [ا, ا]) maps to the same single source character
    if (unit.unitIndexInChar > 0) continue;
    // Shaddah gemination duplicates the preceding base letter; keep one span on the host letter
    if (unit.sourceGrapheme === '\u0651' && unit.isContextual) continue;

    const startCpIdx = unit.sourceCharIndex;
    if (startCpIdx < 0 || startCpIdx >= chars.length || seenCharIndices.has(startCpIdx)) {
      continue;
    }
    seenCharIndices.add(startCpIdx);

    let endCpIdx = startCpIdx + 1;

    // For contextual Laam-Alif (لا), span from Laam through its paired Alif (skipping intervening marks/tatweel)
    if (unit.categoryId === 'laam_alif' && laamAlifActive && chars[startCpIdx] === '\u0644') {
      for (let j = startCpIdx + 1; j < chars.length; j++) {
        const ch = chars[j];
        const cp = ch.codePointAt(0) || 0;
        if (
          ch === '\u0640' ||
          (cp >= 0x064b && cp <= 0x065f) ||
          (cp >= 0x0610 && cp <= 0x061a)
        ) {
          continue;
        }
        if (LAAM_ALIF_SECOND_CHARS.has(ch)) {
          endCpIdx = j + 1;
        }
        break;
      }
    }

    spans.push({
      rawStart: cpToUtf16[startCpIdx],
      rawEnd: cpToUtf16[endCpIdx],
      term: displayLabel || unit.unitChar,
      termIndex: 0,
    });
  }

  return spans;
}

/**
 * Builds a map of ayahNumber -> HighlightSpanInput[] for a whole Surah under the active profile.
 */
export function buildSurahCategoryHighlightSpansMap(
  ayahs: ReadonlyArray<{ numberInSurah: number; textUthmani?: string; textSimple?: string }>,
  categoryId: string | null,
  profile: StatisticalStandardProfile,
  displayLabel?: string
): Map<number, HighlightSpanInput[]> {
  const map = new Map<number, HighlightSpanInput[]>();
  if (!categoryId || !ayahs || ayahs.length === 0) return map;

  for (const ayah of ayahs) {
    const rawText = ayah.textUthmani || ayah.textSimple || '';
    if (!rawText) continue;
    const spans = extractCategoryHighlightSpans(rawText, categoryId, profile, displayLabel);
    if (spans.length > 0) {
      map.set(ayah.numberInSurah, spans);
    }
  }

  return map;
}
