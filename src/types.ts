export interface ClosestSurah {
  targetSurahNumber: number;
  targetSurahName: string;
  similarity: number;
  similarityRaw: number;
}

export interface TopWord {
  word: string;
  count: number;
  percentage: number;
}

export interface HistogramBin {
  range: string;
  min: number;
  max: number;
  count: number;
}

export interface VerseEnding {
  pattern: string;
  count: number;
  percentage: number;
}

export interface VerseRecord {
  numberInSurah: number;
  textUthmani: string;
  textPlain: string;
  wordCount: number;
  analyticalUnitCount?: number;
  charCount: number;
  ending?: string;
}

export interface DiacriticsStats {
  fatha: number;
  damma: number;
  kasra: number;
  sukun: number;
  tanweenFath: number;
  tanweenDamm: number;
  tanweenKasr: number;
  shaddah: number;
  maddah: number;
  total: number;
}

export interface LetterFingerprint {
  plainCounts: Record<string, number>;
  plainPercentages: Record<string, number>;
  vocalizedCounts: Record<string, number>;
  vocalizedPercentages: Record<string, number>;
  absentLetters: string[];
  absentCount: number;
  totalLettersPlain: number;
  totalLettersVocalized: number;
}

export interface PcaCoordinate {
  x: number;
  y: number;
}

export interface SurahData {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation?: string;
  revelationOrder?: number;
  revelationType: 'Meccan' | 'Medinan';
  isMeccan: boolean;
  totalAyahs: number;
  totalWords: number;
  totalAnalyticalUnits?: number;
  totalChars: number;
  uniqueWordsCount: number;
  uniqueAnalyticalUnitsCount?: number;
  vocabularyDiversity: number;
  analyticalVocabularyDiversity?: number;
  avgWordLength: number;
  avgAnalyticalUnitLength?: number;
  avgAyahLengthWords: number;
  avgAyahLengthAnalyticalUnits?: number;
  avgAyahLengthChars: number;
  verseLengthStdDev: number;
  isUniform: boolean;
  letters: LetterFingerprint;
  diacritics: DiacriticsStats;
  words: {
    topWords: TopWord[];
  };
  ayahs: {
    shortestAyah: VerseRecord;
    longestAyah: VerseRecord;
    histogramBins: HistogramBin[];
    verseEndings: VerseEnding[];
  };
  closestSurahs: ClosestSurah[];
  cluster?: number;
  clusters?: Record<string, number>;
  pcaCoordinates: PcaCoordinate;
  mushaf?: MushafType;
}

export interface GlobalLetterStat {
  letter: string;
  name: string;
  maxSurah: {
    number: number;
    name: string;
    percentage: number;
    count: number;
  };
  minSurah: {
    number: number;
    name: string;
    percentage: number;
    count: number;
  };
  totalOccurrences: number;
  percentage?: number;
  surahsWithZero: Array<{
    number: number;
    name: string;
  }>;
  surahsWithZeroCount: number;
}

export interface LetterStatsData {
  letters: string[];
  letterNames: Record<string, string>;
  globalStats: Record<string, GlobalLetterStat>;
}

export interface GroupStats {
  label: string;
  surahsCount: number;
  totalVerses: number;
  totalWords: number;
  totalAnalyticalUnits?: number;
  totalChars: number;
  avgAyahLengthWords: number;
  avgAyahLengthAnalyticalUnits?: number;
  avgAyahLengthChars: number;
  avgVocabDiversity: number;
  avgAnalyticalVocabDiversity?: number;
  avgWordLength: number;
  avgVersesPerSurah: number;
  letterPercentages: Record<string, number>;
  topRhymes: VerseEnding[];
}

export interface MacroStatsData {
  meccan: GroupStats;
  medinan: GroupStats;
  totalSurahs: number;
  totalQuranVerses: number;
  totalQuranWords: number;
  totalQuranAnalyticalUnits?: number;
  totalQuranChars: number;
}

export interface QuranAyah {
  numberInSurah: number;
  numberInQuran: number;
  surahNumber?: number;
  surahName?: string;
  textUthmani: string;
  textSimple: string;
  juz: number;
  page: number;
  numberInHafs?: number[];
}

export type MushafType = 'kufi' | 'madani';

export interface QuranSurahCorpus {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  revelationType: 'Meccan' | 'Medinan';
  isMeccan: boolean;
  totalAyahs: number;
  /**
   * Indicates whether this Surah has an unnumbered independent opening header Basmalah
   * outside its numbered verses array (true for Surahs 2-8 and 10-114).
   * Note: false for Surah 1 (Al-Fatihah) because the Basmalah is counted inside the ayahs array as Ayah 1,
   * and false for Surah 9 (At-Tawbah) where no Basmalah occurs.
   */
  hasIndependentBasmalah: boolean;
  mushaf?: MushafType;
  ayahs: QuranAyah[];
}

export interface MushafMetadata {
  id: number | string;
  type: MushafType;
  name: string;
  canonicalName: string;
  riwayah: string;
  countSystem: string;
  totalVerses: number;
  totalWords: number;
  totalChars: number;
  description: string;
  rawi: string;
  source: string;
}

export interface IndependentMushafDataset {
  meta: MushafMetadata;
  corpus: QuranSurahCorpus[];
  surahs: SurahData[];
  letterStats: LetterStatsData;
  similarityMatrix: number[][];
  macroStats: MacroStatsData;
}

export type ActiveTab = 
  // 1. المصحف والسور
  | 'dashboard'
  | 'quran-reader'
  | 'explorer' 
  | 'position-explorer'
  | 'prime-positions'
  | 'comparator'
  // 2. الحروف والصوتيات
  | 'letters-heatmap'
  | 'letters-comparator'
  | 'letters-extremes'
  | 'letters-diacritics'
  | 'letters-cumulative'
  // 3. اللسانيات والإيقاع القرآني
  | 'verse-endings'
  | 'letters-phonetics'
  | 'openings-families'
  | 'lexical-richness'
  | 'word-frequencies'
  | 'word-comparator'
  // 4. التشابه والتنقيب
  | 'similarity-matrix'
  | 'similarity-closest'
  | 'similarity-clusters'
  // 5. المقارنات والمصاحف
  | 'meccan-medinan'
  | 'mushaf-direct'
  | 'mushaf-diff-table'
  // 6. المعايير الإحصائية
  | 'statistical-standards'
  // 7. مختبر المتشابهات القرآنية
  | 'mutashabihat-lab';

export interface WordFormVariant {
  surfaceClean: string;
  surfaceVocalizedSample: string;
  count: number;
  percentage: number;
  isExcluded?: boolean;
  groupIndex?: number;
  itemIndex?: number;
  queryText?: string;
}

export interface WordOccurItem {
  wordIndex: number;
  wordIndices?: number[];
  tokenRaw: string;
  tokenClean: string;
  occurrenceId?: string;
  slotIndex?: number;
  groupIndex?: number;
  itemIndex?: number;
  queryText?: string;
  isExcluded?: boolean;
  exclusionType?: 'instance' | 'variant';
  rawMatchStart?: number;
  rawMatchEnd?: number;
  matchSpans?: Array<{ rawStart: number; rawEnd: number; itemIndex?: number; queryText?: string }>;
}

export interface ExcludedWordInstance {
  instanceKey: string; // scoped key e.g. `group:${g}:item:${i}::${surah}:${ayah}:${wordIndex}`
  surahNumber: number;
  surahName: string;
  verseNumber: number;
  wordIndex: number;
  tokenRaw: string;
  tokenClean: string;
  queryWord: string;
  slotIndex?: number;
  groupIndex?: number;
  itemIndex?: number;
}

export interface WordAyahMatch {
  surahNumber: number;
  surahName: string;
  isMeccan: boolean;
  verseNumber: number;
  juz: number;
  page: number;
  textUthmani: string;
  matchedWords: Record<string, WordOccurItem[]>; // active matches keyed by group display label
  excludedWords?: Record<string, WordOccurItem[]>; // excluded occurrences in this verse
  matchedSlots?: WordOccurItem[][]; // active matches indexed by groupIndex
  excludedSlots?: WordOccurItem[][]; // excluded matches indexed by groupIndex
  groupUniquePositionsCount?: number[]; // deduplicated physical positions per group in this ayah
  groupTotalMatchesCount?: number[]; // raw item-level match events per group in this ayah
  itemMatchesInAyah?: Record<string, WordOccurItem[]>; // active matches keyed by `${groupIndex}:${itemIndex}`
  numberInHafs?: number[]; // Hafs verse numbers mapping for non-Hafs corpora (Warsh/Madani)
}

export interface QueryItem {
  id: string;
  groupId: string;
  groupIndex: number;
  itemIndex: number;
  globalIndex: number;
  rawQuery: string;
  normalizedQuery: string;
  kind: 'single_word' | 'phrase';
  wordCount: number;
  boundaryMode?: 'none' | 'ends_at_word_boundary' | 'whole_word';
}

export interface QueryGroup {
  id: string;
  groupIndex: number;
  label: string;
  rawInput: string;
  displayLabel: string;
  boundaryMode?: 'none' | 'ends_at_word_boundary' | 'whole_word';
  items: QueryItem[];
  isValid: boolean;
  error?: string;
}

export interface Occurrence {
  id: string;
  positionSignature: string;
  tokenSpanKey: string;
  occurrenceKey: string;
  scopedInstanceKey: string;
  groupId: string;
  groupIndex: number;
  itemId: string;
  itemIndex: number;
  queryText: string;
  kind: 'single_word' | 'phrase';
  surahNumber: number;
  surahName: string;
  isMeccan: boolean;
  verseNumber: number;
  wordIndex: number;
  wordIndices: number[];
  rawMatchStart: number;
  rawMatchEnd: number;
  matchedSlice: string;
  tokenRaw: string;
  tokenClean: string;
  isExcluded: boolean;
  exclusionType?: 'instance' | 'variant';
}

export interface QueryItemStatistics {
  itemId: string;
  groupId: string;
  groupIndex: number;
  itemIndex: number;
  query: string;
  kind: 'single_word' | 'phrase';
  totalMatches: number;
  uniquePositionsCount: number;
  ayahCount: number;
  surahCount: number;
  meccanCount: number;
  medinanCount: number;
  firstOccurrence: { surah: number; surahName: string; ayah: number } | null;
  lastOccurrence: { surah: number; surahName: string; ayah: number } | null;
  variants: WordFormVariant[];
}

export interface QueryGroupStatistics {
  groupId: string;
  groupIndex: number;
  label: string;
  displayLabel: string;
  totalMatches: number;
  uniquePositionsCount: number;
  overlappingPositionsCount: number;
  ayahCount: number;
  surahCount: number;
  meccanCount: number;
  medinanCount: number;
  uniqueMeccanPositionsCount: number;
  uniqueMedinanPositionsCount: number;
  firstOccurrence: { surah: number; surahName: string; ayah: number } | null;
  lastOccurrence: { surah: number; surahName: string; ayah: number } | null;
  variants: WordFormVariant[];
  items: QueryItemStatistics[];
}

export interface WordSingleStats {
  query: string;
  slotIndex?: number;
  groupId?: string;
  groupIndex?: number;
  label?: string;
  boundaryMode?: 'none' | 'ends_at_word_boundary' | 'whole_word';
  totalOccurrences: number; // equals uniquePositionsCount for group-level reporting
  totalMatches?: number;
  uniquePositionsCount?: number;
  overlappingPositionsCount?: number;
  ayahCount: number;
  surahCount: number;
  meccanCount: number;
  medinanCount: number;
  uniqueMeccanPositionsCount?: number;
  uniqueMedinanPositionsCount?: number;
  firstOccurrence: { surah: number; surahName: string; ayah: number } | null;
  lastOccurrence: { surah: number; surahName: string; ayah: number } | null;
  variants?: WordFormVariant[];
  items?: QueryItemStatistics[];
}

export interface WordPairCooccurrence {
  wordA: string;
  wordB: string;
  slotA?: number;
  slotB?: number;
  groupAId?: string;
  groupBId?: string;
  sharedAyahCount: number;
  sharedSurahCount: number;
  jaccardSimilarity: number;
  minDistance: number | null;
  avgDistance: number | null;
  adjacentCount: number;
  sharedAyahs: WordAyahMatch[];
}

export interface WordAffixStats {
  query: string;
  slotIndex?: number;
  groupId?: string;
  groupIndex?: number;
  totalTokens: number;
  phraseMatchesCount?: number;
  prefixes: {
    bare: number;
    al: number;
    wa: number;
    fa: number;
    bi: number;
    li: number;
    ka: number;
    sa: number;
    compound: number;
    other: number;
  };
  suffixes: {
    bare: number;
    pronounHa: number;
    pronounKa: number;
    pronounYa: number;
    pluralNun: number;
    tanween: number;
    other: number;
  };
}

export interface WordDispersionSurahItem {
  surahNumber: number;
  surahName: string;
  isMeccan: boolean;
  totalAyahs: number;
  wordCounts: Record<string, number>;
  slotCounts?: number[];
  totalMatched: number;
  isShared: boolean;
}

export interface SurahWordBreakdownRow {
  surahNumber: number;
  surahName: string;
  isMeccan: boolean;
  totalAyahs: number;
  totalWords: number;
  counts: Record<string, number>;
  slotCounts?: number[];
  totalMatchedWords: number;
  hasAllWords: boolean;
}

export interface ComparisonStatistics {
  groups: QueryGroupStatistics[];
  cooccurrences: WordPairCooccurrence[];
  affixStats: WordAffixStats[];
  dispersionSurahs: WordDispersionSurahItem[];
  surahRows: SurahWordBreakdownRow[];
  summary: {
    totalGroups: number;
    totalItems: number;
    totalMatches: number;
    uniquePositionsCount: number;
    overlappingPositionsCount: number;
    uniqueAyahsCount: number;
    uniqueSurahsCount: number;
    excludedOccurrencesCount: number;
  };
}

export interface ComparisonSession {
  sessionId: string;
  reading: 'hafs' | 'warsh';
  mode: 'orthographic' | 'mushaf_rasm';
  scope: 'all' | 'meccan' | 'medinan';
  queryGroups: QueryGroup[];
  invalidQueries: Array<{ query: string; error: string }>;
  occurrences: Occurrence[];
  statistics: ComparisonStatistics;
  matchingAyahs: WordAyahMatch[];
}

export interface WordComparisonReport {
  words: string[];
  matchMode: 'orthographic' | 'mushaf_rasm';
  scope: 'all' | 'meccan' | 'medinan';
  singleStats: WordSingleStats[];
  cooccurrences: WordPairCooccurrence[];
  affixStats: WordAffixStats[];
  dispersionSurahs: WordDispersionSurahItem[];
  surahRows: SurahWordBreakdownRow[];
  matchingAyahs: WordAyahMatch[];
  invalidQueries?: Array<{ query: string; error: string }>;
  session?: ComparisonSession;
}



