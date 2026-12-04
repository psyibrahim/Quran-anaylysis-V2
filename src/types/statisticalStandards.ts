/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Central Statistical Standards Types - Surah Fingerprint Lab
 * Formal schemas separating:
 * 1. Original Text (never mutated)
 * 2. Normalization & Mapping Rules
 * 3. Unit Counting & Provenance
 * 4. Output Statistical Categories & Frequency Profiles
 */

export type StatisticalActionType = 
  | 'map_single'     // 1-to-1: Maps source symbol to a single statistical unit in a target category
  | 'map_multi'      // 1-to-N: Decomposes source symbol into multiple statistical units (e.g., maddah -> [ا, ا])
  | 'exclude'        // 1-to-0: Strips symbol, yields zero statistical units
  | 'contextual';    // Evaluated dynamically based on sequence position and neighboring tokens

export interface StatisticalCategory {
  id: string;              // e.g. 'alif', 'hamza', 'baa', 'dagger_alif'
  label: string;           // Display label in Arabic, e.g. 'ألف', 'همزة مستقلة'
  symbol: string;          // Representative visual glyph, e.g. 'ا', 'ء'
  orderIndex: number;      // Sorting index for matrixes and charts
  description?: string;
  isCustom?: boolean;      // User-defined category
  targetCategoryId?: string; // Optional: Category-to-category forwarding for transitive chains
}

export interface TransitiveMappingResolution {
  source: string;
  terminalCategoryId: string;
  terminalCategory: StatisticalCategory;
  chain: string[];         // e.g. ['ئ', 'yaa', 'alif_maqsura']
  isChained: boolean;      // True if length of chain > 2
  isCycle: boolean;
  error?: string;
}

export interface TransitiveMappingValidation {
  isValid: boolean;
  chain?: string[];
  error?: string;
}

export interface StatisticalMappingRule {
  sourceGrapheme: string;            // Exact Unicode character or grapheme cluster (e.g. '\u0621')
  sourceName: string;                // Arabic descriptor (e.g. 'همزة على السطر')
  action: StatisticalActionType;     // 'map_single' | 'map_multi' | 'exclude' | 'contextual'
  targetCategoryId?: string;         // Target category if mapped
  producedUnits?: string[];          // Array of unit glyphs if map_multi (e.g. ['ا', 'ا'])
  description: string;               // Scholarly / methodological note
  isCustom?: boolean;
}

export type ContextualRuleType = 
  | 'small_waw_ya_sila'              // Strips small waw/ya on pronoun haa and plural meem at word boundary, keeps internal
  | 'shaddah_gemination'             // Expands shaddah to double letter (gemination)
  | 'maddah_expansion'               // Expands maddah above Alif to two letters
  | 'laam_alif'                      // Treats sequence of Laam + Alif in same word as single composite unit
  | 'custom_regex';

export interface ContextualRule {
  id: string;
  name: string;
  description: string;
  type: ContextualRuleType;
  enabled: boolean;
  order: number;
}

export interface ExcludedSymbolsPolicy {
  stripTashkeel: boolean;                    // Harakat (Fatha, Damma, Kasra, Sukun, Tanween)
  stripTatweel: boolean;                     // Kashida (\u0640)
  stripWaqfSigns: boolean;                   // Quranic waqf marks (ۖ ۗ ۚ ۛ ۜ ۞ ۩)
  stripQuranicAnnotationMarks: boolean;      // Other decorative / tajweed marks
  treatUnmappedAs: 'exclude' | 'error' | 'verbatim_unit';
}

export interface WordStatisticalRules {
  tokenizationStrategy: 'whitespace' | 'waw_conjunction' | 'morphological_clitics';
  stripDiacriticsInLexical: boolean;
  normalizeAlifsInLexical: boolean;
  normalizeTaaMarbutaToHaaInLexical: boolean;
  preserveStandaloneHamzaInLexical: boolean;
  lemmatizationEnabled: boolean;
}

export type CustomProfileCreationOrigin =
  | 'user_created'
  | 'imported_json'
  | 'legacy_unknown';

export interface StatisticalStandardProfile {
  id: string;                                          // Immutable profile ID
  name: string;                                        // Clear Arabic name
  description: string;                                 // Methodological description
  version: number;                                     // Schema version
  isBuiltIn: boolean;                                  // True if bundled immutable preset
  creationOrigin?: CustomProfileCreationOrigin;        // Tracks explicit user creation vs legacy/unknown stored profiles
  author?: string;
  createdAt: string;                                   // ISO string
  updatedAt: string;
  hash: string;                                        // Deterministic configuration hash
  categories: StatisticalCategory[];                   // Registered categories
  mappingRules: Record<string, StatisticalMappingRule>; // Keyed by source Unicode grapheme
  contextualRules: ContextualRule[];                   // Ordered sequence transformation rules
  excludedPolicy: ExcludedSymbolsPolicy;               // Policy for non-alphabetical glyphs
  wordRules: WordStatisticalRules;                     // Tokenization & lexical rules
}

export interface ProducedUnitDetail {
  unitIndex: number;         // Global sequential index in output
  unitChar: string;          // Produced character glyph
  categoryId: string;        // ID of assigned category
  categoryLabel: string;     // Display label of category
  sourceGrapheme: string;    // Original source character in text
  sourceCharIndex: number;   // 0-based index in the original text (NEVER PHANTOM)
  sourceEndCharIndex?: number; // Exclusive 0-based code-point end index for multi-character composite units
  unitIndexInChar: number;   // 0 for first unit produced by this char, 1 for second (if decomposed)
  isContextual: boolean;     // Whether produced via a contextual sequence rule
  provenanceNote?: string;
}

export interface ExcludedGraphemeDetail {
  grapheme: string;
  sourceCharIndex: number;
  reason: string;
}

export interface StandardUnitAnalysisResult {
  rawText: string;
  totalUnits: number;
  units: ProducedUnitDetail[];
  categoryCounts: Record<string, number>;
  categoryPercentages: Record<string, number>;
  excludedGraphemes: ExcludedGraphemeDetail[];
  profileId: string;
  profileName: string;
  profileHash: string;
}

export interface StatisticalStandardsStorage {
  version: number;
  activeProfileId: string;
  customProfiles: StatisticalStandardProfile[];
  workingDrafts?: Record<string, StatisticalStandardProfile>;
}
