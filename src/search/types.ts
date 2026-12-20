/**
 * Unified Two-Mode Quranic Search Core — Types & Contracts
 * Modes strictly limited to: 'orthographic' | 'mushaf_rasm'
 */

import type { StatisticalStandardProfile } from '../types/statisticalStandards';

export type QuranReading = 'hafs' | 'warsh';

export type SearchMode = 'orthographic' | 'mushaf_rasm';

export type OrthographicMatchScope = 'partial' | 'whole_word';

export type MushafRasmMatchScope = 'partial' | 'whole_word';
export type SearchBoundaryMode = 'none' | 'ends_at_word_boundary' | 'whole_word';
export type RasmBoundaryMode = SearchBoundaryMode;

export type HamzaFormSymbol =
  | '\u0621' // ء
  | '\u0623' // أ
  | '\u0625' // إ
  | '\u0624' // ؤ
  | '\u0626' // ئ
  | '\u0654' // ٔ
  | '\u0655'; // ٕ

export type HamzaPresetKind = 'strict' | 'legacy_hamza_compat' | 'custom';

export type AlefHamzaPrecedence =
  | 'alef_wins_when_unified'
  | 'hamza_group_overrides_alef';

export type HamzaEquivalenceGroup = HamzaFormSymbol[];

export interface HamzaRiwayahBridges {
  /** جسر اختياري ثنائي الاتجاه بين الهمزة على واو والواو (ؤ <-> و) */
  wawBridge: boolean;
  /** جسر اختياري ثنائي الاتجاه بين الهمزة على ياء والياء (ئ <-> ي) */
  yaaBridge: boolean;
}

export interface HamzaNormalizationConfig {
  presetKind: HamzaPresetKind;
  /** مجموعات تكافؤ منفصلة (Partition) على رموز الهمزة السبعة فقط */
  equivalenceGroups: HamzaEquivalenceGroup[];
  /** جسور الرواية الاختيارية (غير انتقالية مع مجموعات التكافؤ) */
  riwayahBridges: HamzaRiwayahBridges;
  /** أولوية معاملة أ/إ عند تفعيل unifyAlef */
  alefHamzaPrecedence: AlefHamzaPrecedence;
}

export interface OrthographicRulesConfig {
  /** توحيد الألفات (أ، إ، آ، ٱ -> ا) */
  unifyAlef: boolean;
  /** المفتاح القديم لتوحيد كراسي الهمزة (يُحفظ للتوافق المرجعي فقط؛ الأولوية لـ hamzaConfig) */
  unifyHamzaSeats: boolean;
  /** إعدادات تخصيص تكافؤ الهمزة وجسور الرواية المستقلة */
  hamzaConfig?: HamzaNormalizationConfig;
  /** توحيد التاء المربوطة والهاء (ة <-> ه) */
  unifyTaaMarbutaAndHaa: boolean;
  /** توحيد الألف المقصورة والياء (ى <-> ي) */
  unifyAlifMaqsuraAndYaa: boolean;
  /** تجاهل التشكيل وعلامات الوقف والضبط القرآني */
  ignoreDiacriticsAndMarks: boolean;
  /** نطاق المطابقة: جزئية داخل الكلمات أو كلمة كاملة فقط */
  matchScope: OrthographicMatchScope;
}

export interface MushafRasmRulesConfig {
  /** أ. توحيد الألفات (ا، ٱ، أ، إ، آ) دون المساس بالألف الخنجرية أو علامات الرسم */
  unifyAlef: boolean;
  /** ب. توحيد كراسي الهمزة (ء، أ، إ، ؤ، ئ، ـٔ، ـٕ) دون حذف الهمزة أو خلطها بحروف أخرى */
  unifyHamzaSeats: boolean;
  /** ج. توحيد الألف المقصورة (ى) مع الألف (ا) باستقلال تام */
  unifyAlifMaqsuraWithAlef: boolean;
  /** د. توحيد التاء المفتوحة والتاء المربوطة (ت ↔ ة) دون المساس بالهاء */
  unifyTaaMaftuhaAndMarbuta: boolean;
  /** نطاق المطابقة في الرسم العثماني: جزئي داخل الكلمات أو كلمة كاملة فقط */
  matchScope: MushafRasmMatchScope;
}

export interface OrthographicPreset {
  id: string;
  name: string;
  isBuiltIn?: boolean;
  rules: OrthographicRulesConfig;
  createdAt: number;
}

export type TokenType = 'word' | 'standalone_mark' | 'symbol' | 'control';

export interface QuranToken {
  rawText: string;
  surahNumber: number;
  ayahNumber: number;
  rawTokenIndex: number;
  wordIndex: number | null;
  startOffset: number;
  endOffset: number;
  attachedMarks: string[];
  type: TokenType;
}

export interface NormalizedResult {
  text: string;
  offsetMap: number[];
  rawSpanEnds: number[];
  slotDiacritics?: number[];
}

export interface MatchProvenance {
  reading: QuranReading;
  surahNumber: number;
  ayahNumber: number;
  rawAyahText: string;
  rawMatchStart: number;
  rawMatchEnd: number;
  matchedSlice: string;
  matchedWordIndices: number[];
  tokenIndices: number[];
  mode: SearchMode;
  query: string;
  termIndex?: number;
  /** True when the match comes from the structurally detached initial Waw logical unit ('و ') */
  wawPrefix?: boolean;
}

export interface CentralDotlessSearchOptions {
  enabled?: boolean;
  dotlessMatchMode?: 'category' | 'reader_dotless' | 'merged_noon';
  standaloneHamzaMode?: 'profile' | 'distinct';
  /** Optional explicit standard profile snapshot; avoids reading mutable global config */
  activeProfile?: StatisticalStandardProfile | null;
}

export interface SearchOptions {
  mode: SearchMode;
  reading?: QuranReading;
  surahFilter?: number[];
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  /** دلالة حدود عامة لجميع أنماط البحث (مثل ends_at_word_boundary عند انتهاء الكلمة بمسافة) */
  boundaryMode?: SearchBoundaryMode;
  /** دلالة حدود مستقلة لوضع الرسم (للتوافق المرجعي مع boundaryMode) */
  rasmBoundaryMode?: RasmBoundaryMode;
  /** تفعيل أو ضبط مطابقة الرسم غير المنقوط عبر البحث المركزي */
  dotlessSearch?: boolean | CentralDotlessSearchOptions;
  /**
   * عند التفعيل، تشمل استعلامات الواو المفردة المنتهية بمسافة (مثل «و »)
   * الواوات البادئة المفصولة بنيوياً (analyzeWawToken) مدمجةً مع الواو التقليدية في نهاية الكلمة.
   * الافتراضي: false (البحث التقليدي فقط دون قراءة localStorage أو حالة الواجهة).
   */
  includeDetachedWaw?: boolean;
  /**
   * Optional pagination limit on the total returned items in `matches`.
   * When provided, `termResults[].matches` are capped to the matching subset of `matches`,
   * while `totalMatches` and `uniqueAyahsCount` remain exact at both overall and per-term levels.
   */
  maxReturnedMatches?: number;
}

export type SearchQueryKind = 'empty' | 'invalid' | 'single_word' | 'phrase' | 'multi_word';

export interface ParsedSearchTerm {
  raw: string;
  term: string;
  isTrailingSpaceTerminated: boolean;
  boundaryMode: Exclude<SearchBoundaryMode, 'whole_word'>;
}

export interface ParsedSearchQuery {
  raw: string;
  trimmed: string;
  kind: SearchQueryKind;
  terms: string[];
  parsedTerms?: ParsedSearchTerm[];
  termBoundaryModes?: Array<Exclude<SearchBoundaryMode, 'whole_word'>>;
  hasSlashSeparator: boolean;
  hasEmptySegments?: boolean;
  isTrailingSpaceTerminated?: boolean;
  boundaryMode?: Exclude<SearchBoundaryMode, 'whole_word'>;
  error?: string;
}

export interface TermSearchResult {
  term: string;
  termIndex?: number;
  kind: 'single_word' | 'phrase';
  boundaryMode?: SearchBoundaryMode;
  totalMatches: number;
  uniqueAyahsCount: number;
  /** Returned occurrences for this term (capped to its subset of `SearchResultSet.matches` only when `maxReturnedMatches` is passed) */
  matches: MatchProvenance[];
  variants: Array<{ surface: string; count: number }>;
}

export interface SearchResultSet {
  query: string;
  parsedQuery: ParsedSearchQuery;
  mode: SearchMode;
  reading: QuranReading;
  totalMatches: number;
  uniqueAyahsCount: number;
  matches: MatchProvenance[];
  termResults: TermSearchResult[];
  executionTimeMs: number;
}

export interface RawAyahData {
  numberInSurah: number;
  numberInQuran?: number;
  textUthmani: string;
  textSimple?: string;
}

export interface RawSurahData {
  number: number;
  name: string;
  englishName?: string;
  ayahs: RawAyahData[];
}
