/**
 * Unified Two-Mode Quranic Search Core — Types & Contracts
 * Modes strictly limited to: 'orthographic' | 'mushaf_rasm'
 */

export type QuranReading = 'hafs' | 'warsh';

export type SearchMode = 'orthographic' | 'mushaf_rasm';

export type OrthographicMatchScope = 'partial' | 'whole_word';

export interface OrthographicRulesConfig {
  /** توحيد الألفات (أ، إ، آ، ٱ -> ا) */
  unifyAlef: boolean;
  /** توحيد كراسي الهمزة (ؤ -> و، ئ -> ي، ومعالجة الهمزات التركيبية) */
  unifyHamzaSeats: boolean;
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
}

export interface SearchOptions {
  mode: SearchMode;
  reading?: QuranReading;
  surahFilter?: number[];
  orthographicRules?: Partial<OrthographicRulesConfig>;
  mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  /** Optional pagination limit on returned matches array (totalMatches/uniqueAyahsCount remain exact) */
  maxReturnedMatches?: number;
}

export type SearchQueryKind = 'empty' | 'invalid' | 'single_word' | 'phrase' | 'multi_word';

export interface ParsedSearchQuery {
  raw: string;
  trimmed: string;
  kind: SearchQueryKind;
  terms: string[];
  hasSlashSeparator: boolean;
  hasEmptySegments?: boolean;
  error?: string;
}

export interface TermSearchResult {
  term: string;
  termIndex?: number;
  kind: 'single_word' | 'phrase';
  totalMatches: number;
  uniqueAyahsCount: number;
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
