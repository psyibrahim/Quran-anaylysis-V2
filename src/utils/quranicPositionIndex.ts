import { QuranSurahCorpus, MushafType } from '../types';
import { ARABIC_LETTERS, ARABIC_LETTER_NAMES } from './arabic';
import { normalizeOrthographicText, DEFAULT_ORTHOGRAPHIC_RULES } from '../search';
import {
  StatisticalStandardProfile,
  BASELINE_STANDARD_PROFILE,
  DEFAULT_WORD_RULES,
  analyzeTextWithStandard,
  computeStatisticalProfileHash,
  isAnalyticalSplitActive,
  tokenizeOriginalQuranWords,
  tokenizeWordsWithStandard
} from './statisticalStandardsEngine';
import {
  getCorpusContentFingerprint,
  getCorpusId,
  setBoundedCacheEntry
} from './lexicalMetrics';

export interface LetterUnit {
  grapheme: string; // The authentic character with diacritics as it appears in the Uthmani text (e.g. 'سْ')
  canonical: string; // The standard 28-letter or target profile representation (e.g. 'س', 'ء')
  letterName: string; // Arabic name (e.g. 'سين', 'همزة مستقلة')
  indexInWord: number; // 1-based index of statistical unit in word
  charIndexInSurah: number; // 1-based statistical unit index in surah
  charIndexInVerse: number; // 1-based statistical unit index in verse
  globalCharIndex: number; // 1-based global statistical unit position

  // Explicit distinction between written source grapheme and statistical unit (Phase 4 Audit Fix)
  sourceCharIndex?: number; // 0-based character index within the raw token
  unitIndexInChar?: number; // 0 for first unit, 1 for second unit in 1->N decomposition
  isDecomposedUnit?: boolean; // True if this unit is part of a 1->N expansion (e.g. Maddah -> [ا, ا])
  totalUnitsFromGrapheme?: number; // How many units were produced from this single written source character
  provenanceNote?: string; // Descriptive provenance note from standards engine
}

export interface IndexedSurahBounds {
  surahNumber: number;
  surahName: string;
  isMeccan: boolean;
  totalVerses: number;
  totalWords: number;
  totalChars: number;
  startVerse: number; // 1-based global
  endVerse: number;
  startWord: number; // 1-based global
  endWord: number;
  startChar: number; // 1-based global
  endChar: number;
}

export interface IndexedWord {
  globalIndex: number; // 1 to totalWords (e.g. 1 to 77,430)
  surahNumber: number; // 1 to 114
  surahName: string; // e.g. "سُورَةُ الفَاتِحَةِ"
  verseNumberInSurah: number; // 1 to totalAyahs
  globalVerseIndex: number; // 1 to totalVerses (e.g. 1 to 6,236)
  indexInVerse: number; // 1-based index of word in verse
  indexInSurah: number; // 1-based index of word in surah
  totalWordsInVerse: number;
  totalWordsInSurah: number;
  orthographicWordIndex?: number; // 1-based original orthographic word index in verse
  token: string; // Original Uthmani word token or analytical unit
  startChar: number; // 1-based global character index of 1st letter
  endChar: number; // 1-based global character index of last letter
  startCharInSurah: number; // 1-based local character index in surah
  endCharInSurah: number; // 1-based local character index in surah
  charCount: number; // Total canonical letters in this word
  letters: LetterUnit[];
  canonicalText: string; // The standard 28-letter sequence (e.g. "الرحمن")
  normalizedText: string; // Orthographic display form (e.g. "الرحمن")
}

export type WordSearchMatchType = 'exact' | 'normalized' | 'orthographic' | 'mushaf_rasm';

export interface WordSearchResultItem {
  word: IndexedWord;
  verse: IndexedVerse;
  matchType: WordSearchMatchType;
}

export interface WordSearchQueryResult {
  query: string;
  normalizedQuery: string;
  matchType: WordSearchMatchType;
  totalOccurrences: number;
  items: WordSearchResultItem[];
  mushafType: MushafType;
  page: number;
  pageSize: number;
  totalPages: number;
  pagedItems: WordSearchResultItem[];
}

export interface IndexedVerse {
  globalIndex: number; // 1 to totalVerses (e.g. 1 to 6,236)
  surahNumber: number;
  surahName: string;
  verseNumberInSurah: number;
  textUthmani: string;
  startWord: number; // Global word index of 1st word
  endWord: number; // Global word index of last word
  startWordInSurah: number; // Local word index in surah of 1st word
  endWordInSurah: number; // Local word index in surah of last word
  wordCount: number;
  startChar: number; // Global char index of 1st letter
  endChar: number; // Global char index of last letter
  startCharInSurah: number; // Local char index in surah of 1st letter
  endCharInSurah: number; // Local char index in surah of last letter
  charCount: number;
  words: IndexedWord[];
}

export interface CharPositionResult {
  globalCharIndex: number;
  localCharIndex: number; // 1-based character position within the surah
  charIndexInVerse: number; // 1-based character position within the verse
  canonicalLetter: string;
  letterName: string;
  grapheme: string;
  indexInWord: number;
  totalLettersInWord: number;
  word: IndexedWord;
  verse: IndexedVerse;

  // Explicit provenance fields (Phase 4 Audit Fix)
  letterUnit?: LetterUnit;
  sourceCharIndex?: number;
  unitIndexInChar?: number;
  isDecomposedUnit?: boolean;
  totalUnitsFromGrapheme?: number;
  provenanceNote?: string;
}

export interface WordPositionResult {
  globalWordIndex: number;
  localWordIndex: number; // 1-based word position within the surah
  word: IndexedWord;
  verse: IndexedVerse;
  precedingWords: string[];
  succeedingWords: string[];
}

export interface VersePositionResult {
  globalVerseIndex: number;
  localVerseIndex: number; // 1-based verse position within the surah
  verse: IndexedVerse;
  hasPrevious: boolean;
  hasNext: boolean;
  hasPreviousInSurah: boolean;
  hasNextInSurah: boolean;
}

export interface RangeItem {
  type: 'char' | 'word' | 'verse';
  index: number; // Global index
  localIndex?: number; // Local index within surah
  label: string;
  surahNumber: number;
  surahName: string;
  verseNumberInSurah: number;
  globalVerseIndex: number;
  globalWordIndex?: number;
  localWordIndex?: number;
  textSnippet: string;
  charRange?: { start: number; end: number; startInSurah?: number; endInSurah?: number };
  wordRange?: { start: number; end: number; startInSurah?: number; endInSurah?: number };
}

export interface RangeResult {
  rangeType: 'char' | 'word' | 'verse';
  start: number;
  end: number;
  localStart?: number;
  localEnd?: number;
  surahScope?: number; // Surah number if restricted to a specific surah
  totalCount: number;
  surahsSpanned: {
    surahNumber: number;
    surahName: string;
    count: number;
    percentage: number;
  }[];
  startLocation: {
    surahNumber: number;
    surahName: string;
    verseNumberInSurah: number;
    globalVerseIndex: number;
    globalWordIndex?: number;
    localWordIndex?: number;
  };
  endLocation: {
    surahNumber: number;
    surahName: string;
    verseNumberInSurah: number;
    globalVerseIndex: number;
    globalWordIndex?: number;
    localWordIndex?: number;
  };
  items: RangeItem[];
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface QuranicPositionIndex {
  mushafType: MushafType;
  totalVerses: number;
  totalWords: number;
  totalChars: number;
  profile?: StatisticalStandardProfile;
  verses: IndexedVerse[];
  words: IndexedWord[];
  surahBounds: IndexedSurahBounds[];
  getSurahBounds: (surahNumber: number) => IndexedSurahBounds | null;
  getCharPosition: (charIndex: number) => CharPositionResult | null;
  getWordPosition: (wordIndex: number) => WordPositionResult | null;
  getVersePosition: (verseIndex: number) => VersePositionResult | null;
  getCharPositionInSurah: (surahNumber: number, localCharIndex: number) => CharPositionResult | null;
  getWordPositionInSurah: (surahNumber: number, localWordIndex: number) => WordPositionResult | null;
  getVersePositionInSurah: (surahNumber: number, localVerseIndex: number) => VersePositionResult | null;
  getVersesInSurah: (surahNumber: number) => IndexedVerse[];
  getRange: (type: 'char' | 'word' | 'verse', start: number, end: number, page?: number, pageSize?: number) => RangeResult | null;
  getRangeInSurah: (surahNumber: number, type: 'char' | 'word' | 'verse', start: number, end: number, page?: number, pageSize?: number) => RangeResult | null;
}

const ARABIC_LETTERS_SET = new Set(ARABIC_LETTERS);
const ALIF_HAMZA_SET = new Set(['ا', 'أ', 'إ', 'آ', 'ٱ', 'ء', 'ئ', 'ؤ', 'ى', 'ٲ', 'ٳ']);
const YA_MARKS_SET = new Set(['ے', 'ۦ', '\u06E6', '\u06E7', '\u06CE', '\u06CD']);
const WAW_MARKS_SET = new Set(['ۥ', '\u06E5']);

/**
 * Normalizes an Arabic character according to the standard 28-letter statistical counting.
 * Returns canonical character or null if diacritic/waqf/tatweel.
 */
export function normalizeArabicChar(char: string): string | null {
  if (!char) return null;
  if (char === 'ئ') return 'ي';
  if (char === 'ؤ') return 'و';
  if (ALIF_HAMZA_SET.has(char)) {
    if (char === 'ى') return 'ي';
    return 'ا';
  }
  if (char === 'ة') return 'ت';
  if (YA_MARKS_SET.has(char)) return 'ي';
  if (WAW_MARKS_SET.has(char)) return 'و';
  if (ARABIC_LETTERS_SET.has(char)) return char;
  return null;
}

/**
 * Strips recitation Silah signs on pronoun Haa and plural Meem at word boundaries.
 */
export function prepareAyahForLetters(text: string): string {
  if (!text) return '';
  return text.replace(/([مهـ][\u064B-\u065F]*)[\u06E5\u06E6][\u0653]*(\s|[\u06D6-\u06ED\u06DF-\u06E4\u0610-\u061A]|$)/g, '$1$2');
}

const BASELINE_LETTER_RULES_HASH = computeStatisticalProfileHash({
  ...BASELINE_STANDARD_PROFILE,
  wordRules: DEFAULT_WORD_RULES
});

function hasCanonicalBaselineLetterRules(profile?: StatisticalStandardProfile): boolean {
  if (!profile) return true;
  if (profile === BASELINE_STANDARD_PROFILE) return true;
  return computeStatisticalProfileHash({
    ...profile,
    wordRules: DEFAULT_WORD_RULES
  }) === BASELINE_LETTER_RULES_HASH;
}

/**
 * Decomposes an authentic Quranic word token into constituent letter units with their graphemes and canonical letters
 * according to the specified StatisticalStandardProfile (defaults to BASELINE_STANDARD_PROFILE).
 */
export function decomposeWordToken(
  rawToken: string, 
  baseGlobalCharIndex: number,
  baseSurahCharIndex: number = baseGlobalCharIndex,
  baseVerseCharIndex: number = 1,
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE
): LetterUnit[] {
  // Fast path only when actual letter/mapping/contextual/excluded rules equal baseline (never trust profile.id alone)
  if (hasCanonicalBaselineLetterRules(profile)) {
    const prep = prepareAyahForLetters(rawToken);
    const units: LetterUnit[] = [];
    let currentGrapheme = '';
    let currentCanonical: string | null = null;
    let currentSourceIndex = 0;

    const flush = () => {
      if (currentCanonical) {
        const idx = units.length + 1;
        units.push({
          grapheme: currentGrapheme,
          canonical: currentCanonical,
          letterName: ARABIC_LETTER_NAMES[currentCanonical] || currentCanonical,
          indexInWord: idx,
          charIndexInSurah: baseSurahCharIndex + idx - 1,
          charIndexInVerse: baseVerseCharIndex + idx - 1,
          globalCharIndex: baseGlobalCharIndex + idx - 1,
          sourceCharIndex: currentSourceIndex,
          unitIndexInChar: 0,
          isDecomposedUnit: false,
          totalUnitsFromGrapheme: 1,
          provenanceNote: 'وحدة أحادية في المعيار الكانوني'
        });
      }
    };

    for (let i = 0; i < prep.length; i++) {
      const ch = prep[i];
      const norm = normalizeArabicChar(ch);
      if (norm) {
        flush();
        currentGrapheme = ch;
        currentCanonical = norm;
        currentSourceIndex = i;
      } else {
        if (currentCanonical) {
          currentGrapheme += ch;
        }
      }
    }
    flush();
    return units;
  }

  // Dynamic analysis according to active StatisticalStandardProfile
  const analysis = analyzeTextWithStandard(rawToken, profile);
  const units: LetterUnit[] = [];

  // Count how many units each sourceCharIndex produced to accurately detect 1->N decompositions
  const unitsPerSourceChar = new Map<number, number>();
  analysis.units.forEach(u => {
    unitsPerSourceChar.set(u.sourceCharIndex, (unitsPerSourceChar.get(u.sourceCharIndex) || 0) + 1);
  });

  for (let i = 0; i < analysis.units.length; i++) {
    const u = analysis.units[i];
    const idx = i + 1;
    const totalFromGrapheme = unitsPerSourceChar.get(u.sourceCharIndex) || 1;
    units.push({
      grapheme: u.sourceGrapheme,
      canonical: u.unitChar,
      letterName: u.categoryLabel || ARABIC_LETTER_NAMES[u.unitChar] || u.unitChar,
      indexInWord: idx,
      charIndexInSurah: baseSurahCharIndex + idx - 1,
      charIndexInVerse: baseVerseCharIndex + idx - 1,
      globalCharIndex: baseGlobalCharIndex + idx - 1,
      sourceCharIndex: u.sourceCharIndex,
      unitIndexInChar: u.unitIndexInChar,
      isDecomposedUnit: totalFromGrapheme > 1,
      totalUnitsFromGrapheme: totalFromGrapheme,
      provenanceNote: u.provenanceNote
    });
  }

  return units;
}

/**
 * Binary search to find the word containing a given global character index in O(log N).
 */
function binarySearchWordByChar(words: IndexedWord[], charIndex: number): IndexedWord | null {
  let low = 0;
  let high = words.length - 1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const w = words[mid];
    if (charIndex >= w.startChar && charIndex <= w.endChar) {
      return w;
    }
    if (charIndex < w.startChar) {
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }
  return null;
}

/**
 * Builds the canonical Quranic Position Index from the given corpus with dual global and local coordinates.
 * Designed to execute deterministically in ~50-80ms once per corpus instance.
 */
export function buildQuranicPositionIndex(
  corpus: QuranSurahCorpus[],
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE
): QuranicPositionIndex {
  const verses: IndexedVerse[] = [];
  const words: IndexedWord[] = [];
  const surahBounds: IndexedSurahBounds[] = [];

  let globalVerseIndex = 0;
  let globalWordIndex = 0;
  let globalCharIndex = 0;

  for (let sIdx = 0; sIdx < corpus.length; sIdx++) {
    const surah = corpus[sIdx];
    const surahNumber = surah.number;
    const surahName = surah.name;
    const ayahs = surah.ayahs || [];

    const surahStartVerse = globalVerseIndex + 1;
    const surahStartWord = globalWordIndex + 1;
    const surahStartChar = globalCharIndex + 1;
    let surahWordCounter = 0;
    let surahCharCounter = 0;

    const surahVerses: IndexedVerse[] = [];

    for (let aIdx = 0; aIdx < ayahs.length; aIdx++) {
      const ayah = ayahs[aIdx];
      globalVerseIndex++;

      const verseStartWord = globalWordIndex + 1;
      const verseStartChar = globalCharIndex + 1;
      const verseStartWordInSurah = surahWordCounter + 1;
      const verseStartCharInSurah = surahCharCounter + 1;
      let verseCharCounter = 0;

      const textUthmani = ayah.textUthmani || ayah.textSimple || '';

      const isSplitActive = isAnalyticalSplitActive(profile);
      // Extract genuine orthographic Quranic words (excluding standalone waqf/pause markers)
      const origTokens = tokenizeOriginalQuranWords(textUthmani);
      const expandedTokens: Array<{ token: string; orthographicWordIndex: number }> = [];
      for (let origIdx = 0; origIdx < origTokens.length; origIdx++) {
        const origTok = origTokens[origIdx];
        if (isSplitActive) {
          const parts = tokenizeWordsWithStandard(origTok, profile);
          if (parts.length > 0) {
            for (const part of parts) {
              expandedTokens.push({ token: part, orthographicWordIndex: origIdx + 1 });
            }
          } else {
            expandedTokens.push({ token: origTok, orthographicWordIndex: origIdx + 1 });
          }
        } else {
          expandedTokens.push({ token: origTok, orthographicWordIndex: origIdx + 1 });
        }
      }

      const verseWords: IndexedWord[] = [];

      for (let wIdx = 0; wIdx < expandedTokens.length; wIdx++) {
        globalWordIndex++;
        surahWordCounter++;
        const { token, orthographicWordIndex } = expandedTokens[wIdx];
        const wordStartChar = globalCharIndex + 1;
        const wordStartCharInSurah = surahCharCounter + 1;

        // Decompose word into authentic letters with both local and global indices
        const letterUnits = decomposeWordToken(
          token, 
          wordStartChar, 
          wordStartCharInSurah, 
          verseCharCounter + 1,
          profile
        );
        const charCount = letterUnits.length;
        const wordEndChar = wordStartChar + charCount - 1;
        const wordEndCharInSurah = wordStartCharInSurah + charCount - 1;

        globalCharIndex += charCount;
        surahCharCounter += charCount;
        verseCharCounter += charCount;

        const canonicalText = letterUnits.map(l => l.canonical).join('');
        const normalizedText = normalizeOrthographicText(token, DEFAULT_ORTHOGRAPHIC_RULES).text;

        const indexedWord: IndexedWord = {
          globalIndex: globalWordIndex,
          surahNumber,
          surahName,
          verseNumberInSurah: ayah.numberInSurah,
          globalVerseIndex,
          indexInVerse: wIdx + 1,
          indexInSurah: surahWordCounter,
          totalWordsInVerse: expandedTokens.length,
          totalWordsInSurah: 0, // backfilled after surah completes
          orthographicWordIndex,
          token,
          startChar: wordStartChar,
          endChar: wordEndChar,
          startCharInSurah: wordStartCharInSurah,
          endCharInSurah: wordEndCharInSurah,
          charCount,
          letters: letterUnits,
          canonicalText,
          normalizedText,
        };

        verseWords.push(indexedWord);
        words.push(indexedWord);
      }

      const verseEndWord = globalWordIndex;
      const verseEndChar = globalCharIndex;
      const verseCharCount = verseEndChar - verseStartChar + 1;

      const indexedVerse: IndexedVerse = {
        globalIndex: globalVerseIndex,
        surahNumber,
        surahName,
        verseNumberInSurah: ayah.numberInSurah,
        textUthmani,
        startWord: verseStartWord,
        endWord: verseEndWord,
        startWordInSurah: verseStartWordInSurah,
        endWordInSurah: surahWordCounter,
        wordCount: verseWords.length,
        startChar: verseStartChar,
        endChar: verseEndChar,
        startCharInSurah: verseStartCharInSurah,
        endCharInSurah: surahCharCounter,
        charCount: verseCharCount,
        words: verseWords
      };

      verses.push(indexedVerse);
      surahVerses.push(indexedVerse);
    }

    const surahEndVerse = globalVerseIndex;
    const surahEndWord = globalWordIndex;
    const surahEndChar = globalCharIndex;
    const totalWordsInThisSurah = surahWordCounter;
    const totalCharsInThisSurah = surahCharCounter;

    // Backfill totalWordsInSurah for words of this surah
    for (let v = 0; v < surahVerses.length; v++) {
      for (let w = 0; w < surahVerses[v].words.length; w++) {
        surahVerses[v].words[w].totalWordsInSurah = totalWordsInThisSurah;
      }
    }

    surahBounds.push({
      surahNumber,
      surahName,
      isMeccan: !!surah.isMeccan,
      totalVerses: ayahs.length,
      totalWords: totalWordsInThisSurah,
      totalChars: totalCharsInThisSurah,
      startVerse: surahStartVerse,
      endVerse: surahEndVerse,
      startWord: surahStartWord,
      endWord: surahEndWord,
      startChar: surahStartChar,
      endChar: surahEndChar
    });
  }

  const totalVerses = verses.length;
  const totalWords = words.length;
  const totalChars = globalCharIndex;
  const mushafType: MushafType = corpus[0]?.mushaf || (totalVerses === 6214 ? 'madani' : 'kufi');

  const getSurahBounds = (surahNumber: number): IndexedSurahBounds | null => {
    if (surahNumber < 1 || surahNumber > 114 || !Number.isInteger(surahNumber)) {
      return null;
    }
    return surahBounds[surahNumber - 1] || null;
  };

  const getCharPosition = (charIndex: number): CharPositionResult | null => {
    if (charIndex < 1 || charIndex > totalChars || !Number.isInteger(charIndex)) {
      return null;
    }
    const word = binarySearchWordByChar(words, charIndex);
    if (!word) return null;

    const verse = verses[word.globalVerseIndex - 1];
    const letterOffset = charIndex - word.startChar; // 0-based
    const letterUnit = word.letters[letterOffset];

    if (!letterUnit) return null;

    const sBounds = surahBounds[word.surahNumber - 1];
    const localCharIndex = charIndex - sBounds.startChar + 1;

    return {
      globalCharIndex: charIndex,
      localCharIndex,
      charIndexInVerse: letterUnit.charIndexInVerse,
      canonicalLetter: letterUnit.canonical,
      letterName: letterUnit.letterName,
      grapheme: letterUnit.grapheme,
      indexInWord: letterOffset + 1,
      totalLettersInWord: word.charCount,
      word,
      verse,
      letterUnit,
      sourceCharIndex: letterUnit.sourceCharIndex,
      unitIndexInChar: letterUnit.unitIndexInChar,
      isDecomposedUnit: letterUnit.isDecomposedUnit,
      totalUnitsFromGrapheme: letterUnit.totalUnitsFromGrapheme,
      provenanceNote: letterUnit.provenanceNote
    };
  };

  const getWordPosition = (wordIndex: number): WordPositionResult | null => {
    if (wordIndex < 1 || wordIndex > totalWords || !Number.isInteger(wordIndex)) {
      return null;
    }
    const word = words[wordIndex - 1];
    if (!word) return null;

    const verse = verses[word.globalVerseIndex - 1];
    const verseTokens = verse.words;
    const wordInVerseIdx = word.indexInVerse - 1;

    // Up to 3 preceding and 3 succeeding tokens
    const precedingWords = verseTokens
      .slice(Math.max(0, wordInVerseIdx - 3), wordInVerseIdx)
      .map(w => w.token);

    const succeedingWords = verseTokens
      .slice(wordInVerseIdx + 1, Math.min(verseTokens.length, wordInVerseIdx + 4))
      .map(w => w.token);

    return {
      globalWordIndex: wordIndex,
      localWordIndex: word.indexInSurah,
      word,
      verse,
      precedingWords,
      succeedingWords
    };
  };

  const getVersePosition = (verseIndex: number): VersePositionResult | null => {
    if (verseIndex < 1 || verseIndex > totalVerses || !Number.isInteger(verseIndex)) {
      return null;
    }
    const verse = verses[verseIndex - 1];
    if (!verse) return null;

    const sBounds = surahBounds[verse.surahNumber - 1];

    return {
      globalVerseIndex: verseIndex,
      localVerseIndex: verse.verseNumberInSurah,
      verse,
      hasPrevious: verseIndex > 1,
      hasNext: verseIndex < totalVerses,
      hasPreviousInSurah: verse.verseNumberInSurah > 1,
      hasNextInSurah: verse.verseNumberInSurah < sBounds.totalVerses
    };
  };

  const getCharPositionInSurah = (surahNumber: number, localCharIndex: number): CharPositionResult | null => {
    const sBounds = getSurahBounds(surahNumber);
    if (!sBounds || localCharIndex < 1 || localCharIndex > sBounds.totalChars || !Number.isInteger(localCharIndex)) {
      return null;
    }
    const globalCharIndex = sBounds.startChar + localCharIndex - 1;
    return getCharPosition(globalCharIndex);
  };

  const getWordPositionInSurah = (surahNumber: number, localWordIndex: number): WordPositionResult | null => {
    const sBounds = getSurahBounds(surahNumber);
    if (!sBounds || localWordIndex < 1 || localWordIndex > sBounds.totalWords || !Number.isInteger(localWordIndex)) {
      return null;
    }
    const globalWordIndex = sBounds.startWord + localWordIndex - 1;
    return getWordPosition(globalWordIndex);
  };

  const getVersePositionInSurah = (surahNumber: number, localVerseIndex: number): VersePositionResult | null => {
    const sBounds = getSurahBounds(surahNumber);
    if (!sBounds || localVerseIndex < 1 || localVerseIndex > sBounds.totalVerses || !Number.isInteger(localVerseIndex)) {
      return null;
    }
    const globalVerseIndex = sBounds.startVerse + localVerseIndex - 1;
    return getVersePosition(globalVerseIndex);
  };

  const getVersesInSurah = (surahNumber: number): IndexedVerse[] => {
    const sBounds = getSurahBounds(surahNumber);
    if (!sBounds) return [];
    return verses.slice(sBounds.startVerse - 1, sBounds.endVerse);
  };

  const getRange = (
    type: 'char' | 'word' | 'verse',
    start: number,
    end: number,
    page: number = 1,
    pageSize: number = 50
  ): RangeResult | null => {
    let maxLimit = totalVerses;
    if (type === 'word') maxLimit = totalWords;
    if (type === 'char') maxLimit = totalChars;

    if (
      start < 1 ||
      end < 1 ||
      start > maxLimit ||
      end > maxLimit ||
      start > end ||
      !Number.isInteger(start) ||
      !Number.isInteger(end)
    ) {
      return null;
    }

    const totalCount = end - start + 1;
    const surahCountMap = new Map<number, { name: string; count: number }>();
    const allItems: RangeItem[] = [];

    let startLocation = {
      surahNumber: 1,
      surahName: '',
      verseNumberInSurah: 1,
      globalVerseIndex: 1,
      globalWordIndex: 1,
      localWordIndex: 1
    };

    let endLocation = {
      surahNumber: 1,
      surahName: '',
      verseNumberInSurah: 1,
      globalVerseIndex: 1,
      globalWordIndex: 1,
      localWordIndex: 1
    };

    if (type === 'verse') {
      const startV = verses[start - 1];
      const endV = verses[end - 1];
      startLocation = {
        surahNumber: startV.surahNumber,
        surahName: startV.surahName,
        verseNumberInSurah: startV.verseNumberInSurah,
        globalVerseIndex: startV.globalIndex,
        globalWordIndex: startV.startWord,
        localWordIndex: startV.startWordInSurah
      };
      endLocation = {
        surahNumber: endV.surahNumber,
        surahName: endV.surahName,
        verseNumberInSurah: endV.verseNumberInSurah,
        globalVerseIndex: endV.globalIndex,
        globalWordIndex: endV.endWord,
        localWordIndex: endV.endWordInSurah
      };

      for (let i = start; i <= end; i++) {
        const v = verses[i - 1];
        const prev = surahCountMap.get(v.surahNumber) || { name: v.surahName, count: 0 };
        surahCountMap.set(v.surahNumber, { name: v.surahName, count: prev.count + 1 });

        allItems.push({
          type: 'verse',
          index: i,
          localIndex: v.verseNumberInSurah,
          label: `آية ${i}`,
          surahNumber: v.surahNumber,
          surahName: v.surahName,
          verseNumberInSurah: v.verseNumberInSurah,
          globalVerseIndex: v.globalIndex,
          textSnippet: v.textUthmani,
          wordRange: { 
            start: v.startWord, 
            end: v.endWord,
            startInSurah: v.startWordInSurah,
            endInSurah: v.endWordInSurah
          },
          charRange: { 
            start: v.startChar, 
            end: v.endChar,
            startInSurah: v.startCharInSurah,
            endInSurah: v.endCharInSurah
          }
        });
      }
    } else if (type === 'word') {
      const startW = words[start - 1];
      const endW = words[end - 1];
      startLocation = {
        surahNumber: startW.surahNumber,
        surahName: startW.surahName,
        verseNumberInSurah: startW.verseNumberInSurah,
        globalVerseIndex: startW.globalVerseIndex,
        globalWordIndex: startW.globalIndex,
        localWordIndex: startW.indexInSurah
      };
      endLocation = {
        surahNumber: endW.surahNumber,
        surahName: endW.surahName,
        verseNumberInSurah: endW.verseNumberInSurah,
        globalVerseIndex: endW.globalVerseIndex,
        globalWordIndex: endW.globalIndex,
        localWordIndex: endW.indexInSurah
      };

      for (let i = start; i <= end; i++) {
        const w = words[i - 1];
        const prev = surahCountMap.get(w.surahNumber) || { name: w.surahName, count: 0 };
        surahCountMap.set(w.surahNumber, { name: w.surahName, count: prev.count + 1 });

        allItems.push({
          type: 'word',
          index: i,
          localIndex: w.indexInSurah,
          label: `كلمة ${i}`,
          surahNumber: w.surahNumber,
          surahName: w.surahName,
          verseNumberInSurah: w.verseNumberInSurah,
          globalVerseIndex: w.globalVerseIndex,
          globalWordIndex: w.globalIndex,
          localWordIndex: w.indexInSurah,
          textSnippet: w.token,
          charRange: { 
            start: w.startChar, 
            end: w.endChar,
            startInSurah: w.startCharInSurah,
            endInSurah: w.endCharInSurah
          }
        });
      }
    } else {
      // type === 'char'
      const startW = binarySearchWordByChar(words, start);
      const endW = binarySearchWordByChar(words, end);

      if (startW) {
        startLocation = {
          surahNumber: startW.surahNumber,
          surahName: startW.surahName,
          verseNumberInSurah: startW.verseNumberInSurah,
          globalVerseIndex: startW.globalVerseIndex,
          globalWordIndex: startW.globalIndex,
          localWordIndex: startW.indexInSurah
        };
      }
      if (endW) {
        endLocation = {
          surahNumber: endW.surahNumber,
          surahName: endW.surahName,
          verseNumberInSurah: endW.verseNumberInSurah,
          globalVerseIndex: endW.globalVerseIndex,
          globalWordIndex: endW.globalIndex,
          localWordIndex: endW.indexInSurah
        };
      }

      // Generate items for chars
      for (let i = start; i <= end; i++) {
        const pos = getCharPosition(i);
        if (pos) {
          const prev = surahCountMap.get(pos.word.surahNumber) || { name: pos.word.surahName, count: 0 };
          surahCountMap.set(pos.word.surahNumber, { name: pos.word.surahName, count: prev.count + 1 });

          allItems.push({
            type: 'char',
            index: i,
            localIndex: pos.localCharIndex,
            label: `حرف ${i}`,
            surahNumber: pos.word.surahNumber,
            surahName: pos.word.surahName,
            verseNumberInSurah: pos.word.verseNumberInSurah,
            globalVerseIndex: pos.verse.globalIndex,
            globalWordIndex: pos.word.globalIndex,
            localWordIndex: pos.word.indexInSurah,
            textSnippet: `${pos.grapheme} (${pos.letterName}) في [${pos.word.token}]`
          });
        }
      }
    }

    const surahsSpanned = Array.from(surahCountMap.entries()).map(([surahNumber, val]) => ({
      surahNumber,
      surahName: val.name,
      count: val.count,
      percentage: Number(((val.count / totalCount) * 100).toFixed(1))
    }));

    const safePageSize = Math.max(10, Math.min(100, pageSize));
    const totalPages = Math.ceil(allItems.length / safePageSize) || 1;
    const safePage = Math.max(1, Math.min(page, totalPages));
    const startIndex = (safePage - 1) * safePageSize;
    const paginatedItems = allItems.slice(startIndex, startIndex + safePageSize);

    return {
      rangeType: type,
      start,
      end,
      totalCount,
      surahsSpanned,
      startLocation,
      endLocation,
      items: paginatedItems,
      page: safePage,
      pageSize: safePageSize,
      totalPages
    };
  };

  const getRangeInSurah = (
    surahNumber: number,
    type: 'char' | 'word' | 'verse',
    start: number,
    end: number,
    page: number = 1,
    pageSize: number = 50
  ): RangeResult | null => {
    const sBounds = getSurahBounds(surahNumber);
    if (!sBounds) return null;

    let maxLimit = sBounds.totalVerses;
    if (type === 'word') maxLimit = sBounds.totalWords;
    if (type === 'char') maxLimit = sBounds.totalChars;

    if (
      start < 1 ||
      end < 1 ||
      start > maxLimit ||
      end > maxLimit ||
      start > end ||
      !Number.isInteger(start) ||
      !Number.isInteger(end)
    ) {
      return null;
    }

    let globalStart = 0;
    let globalEnd = 0;
    if (type === 'verse') {
      globalStart = sBounds.startVerse + start - 1;
      globalEnd = sBounds.startVerse + end - 1;
    } else if (type === 'word') {
      globalStart = sBounds.startWord + start - 1;
      globalEnd = sBounds.startWord + end - 1;
    } else {
      globalStart = sBounds.startChar + start - 1;
      globalEnd = sBounds.startChar + end - 1;
    }

    const baseRange = getRange(type, globalStart, globalEnd, page, pageSize);
    if (!baseRange) return null;

    const localOffset = type === 'verse' 
      ? sBounds.startVerse - 1 
      : type === 'word' 
        ? sBounds.startWord - 1 
        : sBounds.startChar - 1;

    // Decorate items with localIndex and localRanges
    const decoratedItems = baseRange.items.map(item => ({
      ...item,
      localIndex: item.index - localOffset,
      localWordIndex: item.globalWordIndex ? item.globalWordIndex - sBounds.startWord + 1 : undefined,
      charRange: item.charRange ? {
        ...item.charRange,
        startInSurah: item.charRange.start - sBounds.startChar + 1,
        endInSurah: item.charRange.end - sBounds.startChar + 1
      } : undefined,
      wordRange: item.wordRange ? {
        ...item.wordRange,
        startInSurah: item.wordRange.start - sBounds.startWord + 1,
        endInSurah: item.wordRange.end - sBounds.startWord + 1
      } : undefined
    }));

    return {
      ...baseRange,
      localStart: start,
      localEnd: end,
      surahScope: surahNumber,
      items: decoratedItems
    };
  };

  return {
    mushafType,
    totalVerses,
    totalWords,
    totalChars,
    profile,
    verses,
    words,
    surahBounds,
    getSurahBounds,
    getCharPosition,
    getWordPosition,
    getVersePosition,
    getCharPositionInSurah,
    getWordPositionInSurah,
    getVersePositionInSurah,
    getVersesInSurah,
    getRange,
    getRangeInSurah,
  };
}

const MAX_POSITION_INDEX_CACHE = 6;

// Bounded in-memory position index cache: `${mushafType}_${corpusFingerprint}_${liveProfileHash}`
const positionIndexCache = new Map<string, QuranicPositionIndex>();

/**
 * Returns a cached or newly built QuranicPositionIndex for the given corpus and profile.
 */
export function getCachedQuranicPositionIndex(
  corpus: QuranSurahCorpus[],
  profile: StatisticalStandardProfile = BASELINE_STANDARD_PROFILE
): QuranicPositionIndex {
  const effectiveProfile = profile || BASELINE_STANDARD_PROFILE;
  const mushafType: MushafType = getCorpusId(corpus);
  const corpusFp = getCorpusContentFingerprint(corpus);
  const liveProfileHash = computeStatisticalProfileHash(effectiveProfile);
  const cacheKey = `${mushafType}_${corpusFp}_${liveProfileHash}`;
  const existing = positionIndexCache.get(cacheKey);
  if (existing) {
    setBoundedCacheEntry(positionIndexCache, cacheKey, existing, MAX_POSITION_INDEX_CACHE);
    return existing;
  }

  const newIndex = buildQuranicPositionIndex(corpus, effectiveProfile);
  setBoundedCacheEntry(positionIndexCache, cacheKey, newIndex, MAX_POSITION_INDEX_CACHE);
  return newIndex;
}

/**
 * Clears the in-memory Quranic position index cache
 */
export function clearQuranicPositionIndexCache(): void {
  positionIndexCache.clear();
}

