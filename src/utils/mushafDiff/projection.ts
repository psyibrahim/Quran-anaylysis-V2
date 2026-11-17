import {
  DiffCategory,
  DifferenceUnit,
  HighlightUnderlineStyle,
  LayerVisibilityConfig,
  VerificationStatus,
  WordDisplayProjection,
} from './types';

export const DEFAULT_LAYER_VISIBILITY: LayerVisibilityConfig = {
  canonical_qiraah: true,
  lexical_variant: true,
  insertion_omission: true,
  rasm_orthography: true,
  diacritic_diff: true,
  encoding_convention: false,
  waqf_and_mushaf_symbols: false,
  daggerAlifOnly: false,
  performanceSilatMeemJam: false,
  performanceMaddBadal: false,
  performanceTajweedMarks: false,
  verificationStatusFilter: 'all',
};

const CATEGORY_VISUAL_PRIORITY: Record<DiffCategory, number> = {
  canonical_qiraah: 100,
  lexical_variant: 90,
  insertion_omission: 85,
  rasm_orthography: 75,
  diacritic_diff: 65,
  verse_boundary: 50,
  encoding_convention: 30,
  waqf_and_mushaf_symbols: 20,
  identical: 0,
};

export interface CategoryVisualMeta {
  labelAr: string;
  chipClass: string;
  wordHighlightClass: string;
}

export function getCategoryVisualMeta(
  category: DiffCategory,
  status: VerificationStatus = 'verified'
): CategoryVisualMeta {
  const isCandidateOrUnresolved = status === 'candidate' || status === 'unresolved';
  switch (category) {
    case 'canonical_qiraah':
      return {
        labelAr: 'اختلاف قرائي موثق',
        chipClass: 'bg-[#9A7234]/15 text-[#8C6B37] dark:text-[#D3B17B] border border-[#9A7234]/35',
        wordHighlightClass: `bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#D3B17B] px-1 py-0.5 border-b-2 ${
          isCandidateOrUnresolved ? 'border-dashed' : 'border-solid'
        } border-[#9A7234] cursor-pointer`,
      };
    case 'lexical_variant':
      return {
        labelAr: isCandidateOrUnresolved ? 'اختلاف لفظي (مرشح)' : 'اختلاف لفظي',
        chipClass: 'bg-[#A84B4B]/15 text-[#A84B4B] dark:text-[#E8BBB0] border border-[#A84B4B]/35',
        wordHighlightClass: `bg-[#A84B4B]/15 text-[#A84B4B] dark:text-[#E8BBB0] px-1 py-0.5 border-b-2 ${
          isCandidateOrUnresolved ? 'border-dashed' : 'border-solid'
        } border-[#A84B4B] cursor-pointer`,
      };
    case 'insertion_omission':
      return {
        labelAr: isCandidateOrUnresolved ? 'زيادة / سقوط كلمة (مرشح)' : 'زيادة / سقوط كلمة',
        chipClass: 'bg-[#A84B4B]/15 text-[#A84B4B] dark:text-[#E8BBB0] border border-[#A84B4B]/35',
        wordHighlightClass: `bg-[#A84B4B]/15 text-[#A84B4B] dark:text-[#E8BBB0] px-1 py-0.5 border-b-2 ${
          isCandidateOrUnresolved ? 'border-dashed' : 'border-solid'
        } border-[#A84B4B] cursor-pointer`,
      };
    case 'rasm_orthography':
      return {
        labelAr: isCandidateOrUnresolved ? 'اختلاف رسم عثماني (مرشح)' : 'اختلاف رسم عثماني',
        chipClass: 'bg-[#8B3A62]/15 text-[#8B3A62] dark:text-[#E3B4CB] border border-[#8B3A62]/35',
        wordHighlightClass: `bg-[#8B3A62]/12 text-[#8B3A62] dark:text-[#E3B4CB] px-1 py-0.5 border-b-[3px] border-double border-[#8B3A62] cursor-pointer`,
      };
    case 'diacritic_diff':
      return {
        labelAr: isCandidateOrUnresolved ? 'اختلاف ضبط / حركة (مرشح)' : 'اختلاف ضبط / حركة',
        chipClass: 'bg-[#1A5C5C]/12 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30',
        wordHighlightClass:
          'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] px-1 py-0.5 border-b-2 border-dotted border-[#1A5C5C] cursor-pointer',
      };
    case 'encoding_convention':
      return {
        labelAr: 'توافق ترميزي (غير جوهري)',
        chipClass: 'bg-[#2E6F7E]/12 text-[#2E6F7E] dark:text-[#68B6C7] border border-[#2E6F7E]/30',
        wordHighlightClass:
          'bg-[#2E6F7E]/10 text-[#2E6F7E] dark:text-[#68B6C7] px-1 py-0.5 border-b border-dashed border-[#2E6F7E]/70 cursor-pointer',
      };
    case 'waqf_and_mushaf_symbols':
      return {
        labelAr: 'علامة وقف / رمز مصحفي',
        chipClass: 'bg-[#2E6F7E]/12 text-[#2E6F7E] dark:text-[#68B6C7] border border-[#2E6F7E]/30',
        wordHighlightClass:
          'bg-[#2E6F7E]/10 text-[#2E6F7E] dark:text-[#68B6C7] px-1 py-0.5 cursor-pointer',
      };
    case 'verse_boundary':
      return {
        labelAr: 'اختلاف عد الآي',
        chipClass: 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/30',
        wordHighlightClass:
          'bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] px-1 py-0.5 border-b border-dashed border-[#1A5C5C] cursor-pointer',
      };
    default:
      return {
        labelAr: 'مطابق',
        chipClass: '',
        wordHighlightClass: '',
      };
  }
}

export function getVerificationStatusLabelAr(status: VerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'موثق علمياً';
    case 'candidate':
      return 'مرشح للمراجعة';
    case 'unresolved':
      return 'غير محسوم';
    case 'non_substantive':
      return 'شكلي / غير جوهري';
  }
}

export function getUnderlineStyleForUnit(unit: DifferenceUnit): HighlightUnderlineStyle {
  if (unit.primaryCategory === 'rasm_orthography') return 'double';
  if (unit.primaryCategory === 'diacritic_diff') return 'dotted';
  if (unit.primaryCategory === 'encoding_convention' || unit.primaryCategory === 'waqf_and_mushaf_symbols') {
    return 'none';
  }
  if (unit.verificationStatus === 'candidate' || unit.verificationStatus === 'unresolved') {
    return 'dashed';
  }
  return 'solid';
}

function isCategoryEnabledInConfig(category: DiffCategory, config: LayerVisibilityConfig): boolean {
  switch (category) {
    case 'canonical_qiraah':
      return config.canonical_qiraah;
    case 'lexical_variant':
      return config.lexical_variant;
    case 'insertion_omission':
      return config.insertion_omission;
    case 'rasm_orthography':
      return config.rasm_orthography;
    case 'diacritic_diff':
      return config.diacritic_diff;
    case 'encoding_convention':
      return config.encoding_convention;
    case 'waqf_and_mushaf_symbols':
      return config.waqf_and_mushaf_symbols;
    case 'verse_boundary':
      return config.canonical_qiraah || config.lexical_variant || config.rasm_orthography;
    case 'identical':
      return false;
  }
}

/**
 * Determine whether a DifferenceUnit should be projected into the visual layer under `config`.
 * Performance-only units stay strictly isolated unless their dedicated toggle is explicitly turned ON.
 */
export function doesUnitMatchVisibility(
  unit: DifferenceUnit,
  config: LayerVisibilityConfig
): boolean {
  if (config.verificationStatusFilter !== 'all' && unit.verificationStatus !== config.verificationStatusFilter) {
    return false;
  }

  if (unit.facets.isPerformanceOnly) {
    if (unit.facets.performanceType === 'silat_meem_jam') return config.performanceSilatMeemJam;
    if (unit.facets.performanceType === 'madd_badal') return config.performanceMaddBadal;
    if (unit.facets.performanceType === 'tajweed_mark') return config.performanceTajweedMarks;
    return false;
  }

  if (config.daggerAlifOnly && !unit.facets.hasDaggerAlifDiff) {
    return false;
  }

  // Dual classification (Decision 1): visible if primaryCategory OR any secondaryTag matches an enabled filter
  const tags = [unit.primaryCategory, ...unit.secondaryTags];
  return tags.some(tag => isCategoryEnabledInConfig(tag, config));
}

/**
 * Build per-word visual projections strictly for affected word indices of one Mushaf.
 * Enforces Principle 1: unaffected words inside N:M spans NEVER receive visual highlighting.
 */
export function buildDisplayProjection(
  wordsCount: number,
  differenceUnits: DifferenceUnit[],
  mushaf: 'kufi' | 'madani',
  visibilityConfig: LayerVisibilityConfig = DEFAULT_LAYER_VISIBILITY
): WordDisplayProjection[] {
  const projections: WordDisplayProjection[] = Array.from({ length: wordsCount }, (_, wordIndex) => ({
    wordIndex,
    highlightColorCategory: null,
    underlineStyle: 'none',
    affectedCharIndices: [],
    matchingFilterTags: [],
    unitIds: [],
    showDaggerAlifMarker: false,
    attachedSymbolHighlight: false,
    isPerformanceHighlighted: false,
  }));

  for (const unit of differenceUnits) {
    if (!doesUnitMatchVisibility(unit, visibilityConfig)) continue;

    const targetIndices = mushaf === 'kufi' ? unit.affectedKufiIndices : unit.affectedMadaniIndices;
    const unitCharIndices = unit.charDiffSpans
      .map(s => (mushaf === 'kufi' ? s.kufiGraphemeIdx : s.madaniGraphemeIdx))
      .filter(idx => idx >= 0);

    for (const wIdx of targetIndices) {
      if (wIdx < 0 || wIdx >= wordsCount) continue;
      const proj = projections[wIdx];

      proj.unitIds.push(unit.unitId);
      const unitTags = [unit.primaryCategory, ...unit.secondaryTags];
      for (const tag of unitTags) {
        if (!proj.matchingFilterTags.includes(tag)) {
          proj.matchingFilterTags.push(tag);
        }
      }

      if (unit.facets.hasDaggerAlifDiff) {
        proj.showDaggerAlifMarker = true;
      }
      if (unit.primaryCategory === 'waqf_and_mushaf_symbols') {
        proj.attachedSymbolHighlight = true;
      }
      if (unit.facets.isPerformanceOnly) {
        proj.isPerformanceHighlighted = true;
      }

      for (const chIdx of unitCharIndices) {
        if (!proj.affectedCharIndices.includes(chIdx)) {
          proj.affectedCharIndices.push(chIdx);
        }
      }

      const existingPriority = proj.highlightColorCategory
        ? CATEGORY_VISUAL_PRIORITY[proj.highlightColorCategory]
        : -1;
      const candidatePriority = CATEGORY_VISUAL_PRIORITY[unit.primaryCategory];

      if (candidatePriority > existingPriority) {
        proj.highlightColorCategory = unit.primaryCategory;
        proj.underlineStyle = getUnderlineStyleForUnit(unit);
        proj.primaryUnit = unit;
      }
    }
  }

  return projections;
}
