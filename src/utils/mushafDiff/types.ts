/**
 * Core Phase 2 Data Model for Kufi (Hafs) vs. Madani (Warsh) Divergence Analysis.
 * Enforces strict separation between:
 *  - Pure Quranic text tokens & raw offsets (QuranWordUnit)
 *  - Explicitly allowlisted Waqf / Mushaf structural symbols (MushafSymbolToken)
 *  - Isolated phonetic/performance signals (PerformanceSignals)
 *  - Structural N:M alignment (AlignedSpan) with internal verse boundaries
 *  - Granular localized difference verdicts (DifferenceUnit)
 *  - Independent visual projection per Mushaf (WordDisplayProjection)
 */

export type SymbolKind = 'waqf_mark' | 'rub_hizb' | 'sajdah' | 'sakt_standalone';

export interface MushafSymbolToken {
  raw: string;
  codePoint: string;
  symbolKind: SymbolKind;
  attachment: 'standalone' | 'trailing_attached';
  anchorWordIndex: number; // 0-indexed word inside ayah/segment (or -1 if leading standalone before word 0)
  rawStartOffset: number;
  rawEndOffset: number;
}

export interface GraphemeCluster {
  base: string;
  marks: string[];
  rawSlice: string;
  utf16Start: number;
  utf16End: number;
}

export interface PerformanceSignals {
  hasSilatMeemJam: boolean;
  hasMaddBadalMarker: boolean;
  hasTajweedIqlabIdgham: boolean;
  tajweedMarks: string[];
}

export interface WordNormalizationLevels {
  /** L1: Clean Quranic token with only explicit allowlisted symbols and U+200F removed */
  l1: string;
  /** L2: Canonical script equivalence (ے→ي, ۧ→ي, waw al-jamaah ۟→ْ only, tanween encoding, initial wasla) */
  l2: string;
  /** L3: Consonantal / Rasm skeleton preserving hamza seats & metadata of dagger alif / small letters */
  l3: string;
}

export interface WordFeatureMetadata {
  hasDaggerAlif: boolean;
  daggerAlifBaseIndices: number[];
  hasNonInitial06EA: boolean;
  hasInitial06EA: boolean;
  hasNonInitial06EC: boolean;
  hasInitial06EC: boolean;
  has06ECBeforeVowelAtStart: boolean;
  hasSmallYaa06E6: boolean;
  hasSmallYaa06E7: boolean;
  hasSmallWaw06E5: boolean;
  hasWawAlJamaahSukun: boolean;
  hasNonWawAlJamaah06DF: boolean;
  hasIntraWord06DC: boolean;
  has06E3SmallSeen: boolean;
  has06E0RectZero: boolean;
  has06EBIsmaam: boolean;
  waslaVocalization?: 'a' | 'i' | 'u' | null;
}

/**
 * Classification-safe projection of a QuranWordUnit.
 * Deliberately OMITS `l4AlignmentHint` so TypeScript enforces Principle 2:
 * normalization alignment hints can never be used by classification logic.
 */
export interface ClassifiableWordUnit {
  wordIndex: number;
  sourceAyahNumber: number;
  rawToken: string;
  cleanQuranic: string;
  rawStartOffset: number;
  rawEndOffset: number;
  normalized: WordNormalizationLevels;
  attachedSymbols: MushafSymbolToken[];
  performanceSignals: PerformanceSignals;
  graphemes: GraphemeCluster[];
  features: WordFeatureMetadata;
}

export interface QuranWordUnit extends ClassifiableWordUnit {
  /** L4: Lossy alignment heuristic ONLY. Strictly forbidden inside classification. */
  l4AlignmentHint: string;
}

export type AlignmentRelationKind =
  | '1:1'
  | '1:0'
  | '0:1'
  | 'N:1'
  | '1:M'
  | 'N:M'
  | 'basmalah_uncounted';

export interface InternalVerseBoundary {
  endedMushaf: 'kufi' | 'madani';
  endedAyahNumber: number;
  afterKufiLocalIdx: number | null;
  afterMadaniLocalIdx: number | null;
  anchorConfidence: 'exact_token' | 'interpolated_interior';
}

export type DiffCategory =
  | 'identical'
  | 'lexical_variant'
  | 'insertion_omission'
  | 'canonical_qiraah'
  | 'rasm_orthography'
  | 'diacritic_diff'
  | 'encoding_convention'
  | 'waqf_and_mushaf_symbols'
  | 'verse_boundary';

export type VerificationStatus =
  | 'verified'
  | 'candidate'
  | 'unresolved'
  | 'non_substantive';

export interface DifferenceUnit {
  unitId: string;
  spanId: string;
  surahNumber: number;
  kufiAyahNumber: number;
  madaniAyahNumbers: number[];
  /** Word indices inside the aligned segment affected by THIS specific difference unit */
  affectedKufiIndices: number[];
  affectedMadaniIndices: number[];
  kufiText: string;
  madaniText: string;
  charDiffSpans: Array<{
    kufiGraphemeIdx: number;
    madaniGraphemeIdx: number;
    kind: string;
  }>;
  primaryCategory: DiffCategory;
  secondaryTags: DiffCategory[];
  facets: {
    hasDaggerAlifDiff: boolean;
    isCompoundSplitJoin: boolean;
    isQiraahCandidate: boolean;
    isPerformanceOnly: boolean;
    performanceType?: 'madd_badal' | 'silat_meem_jam' | 'tajweed_mark';
    has06ECMarker: boolean;
  };
  verificationStatus: VerificationStatus;
  verificationMeta: {
    corpusVerified: boolean;
    scholarlyStatus: 'cited' | 'pending_citation' | 'not_applicable';
    sourceRef?: string;
    catalogId?: string;
    explanationAr: string;
  };
}

export interface AlignedSpan {
  spanId: string;
  relationKind: AlignmentRelationKind;
  kufiUnits: QuranWordUnit[];
  madaniUnits: QuranWordUnit[];
  alignmentCost: {
    rawCost: number;
    normalizedCost: number;
    justification:
      | 'exact_l1'
      | 'canonical_l2'
      | 'skeleton_l3'
      | 'grapheme_edit'
      | 'concatenated_rasm'
      | 'catalog_multiword_rule'
      | 'unmatched'
      | 'basmalah_uncounted';
  };
  internalVerseBoundaries: InternalVerseBoundary[];
  differenceUnits: DifferenceUnit[];
}

export type HighlightUnderlineStyle = 'solid' | 'double' | 'dashed' | 'dotted' | 'none';

export interface WordDisplayProjection {
  wordIndex: number;
  /** Primary highlight category derived ONLY from DifferenceUnits touching this wordIndex */
  highlightColorCategory: DiffCategory | null;
  underlineStyle: HighlightUnderlineStyle;
  affectedCharIndices: number[];
  matchingFilterTags: DiffCategory[];
  unitIds: string[];
  primaryUnit?: DifferenceUnit;
  showDaggerAlifMarker: boolean;
  attachedSymbolHighlight: boolean;
  isPerformanceHighlighted: boolean;
}

export interface LayerVisibilityConfig {
  canonical_qiraah: boolean;
  lexical_variant: boolean;
  insertion_omission: boolean;
  rasm_orthography: boolean;
  diacritic_diff: boolean;
  encoding_convention: boolean;
  waqf_and_mushaf_symbols: boolean;
  daggerAlifOnly: boolean;
  /** Performance / phonetic layer filters (strictly OFF by default) */
  performanceSilatMeemJam: boolean;
  performanceMaddBadal: boolean;
  performanceTajweedMarks: boolean;
  /** Optional status filter */
  verificationStatusFilter: 'all' | VerificationStatus;
}

export interface FarshCatalogEntry {
  id: string;
  surah: number;
  ayahKufi: number;
  ayahMadani: number;
  kufiForm: string;
  madaniForm: string;
  qiraahType: 'farsh_lexical' | 'farsh_harakah' | 'farsh_rasm_reading' | 'usul_special';
  secondaryCategory?: DiffCategory;
  daggerAlifTiedToQiraah?: boolean;
  scholarlyRef: string;
  ruleDescriptionAr: string;
  status: 'verified' | 'candidate';
}
