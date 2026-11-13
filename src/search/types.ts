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
  /** Optional pagination limit on returned matches array (totalMatches/uniqueAyahsCount remain exact) */
  maxReturnedMatches?: number;
  /** In mushaf_rasm mode: if true, typed harakat must match; if false, harakat are ignored while Rasm letters stay strict (default: false) */
  rasmSensitiveToHarakat?: boolean;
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
