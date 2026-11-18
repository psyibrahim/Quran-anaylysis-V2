import { SurahData, QuranAyah } from '../types';
import { ARABIC_LETTER_NAMES, cleanArabicLetters } from './arabic';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  analyzeTextWithStandard,
  getTerminalCategories,
  isAnalyticalSplitActive,
  tokenizeWordsWithStandard
} from './statisticalStandardsEngine';

export interface GoldenAyahDetail {
  ayahNumber: number;
  numberInQuran: number;
  textUthmani: string;
  textSimple: string;
  wordCount: number;
  charCount: number;
  positionPercentage: number;
  juz?: number;
  page?: number;
}

export interface GoldenWordDetail {
  globalWordIndex: number;
  totalWords: number;
  wordIndexInAyah: number;
  uthWordIndexInAyah?: number;
  uthTokenIndexInAyah?: number;
  simTokenIndexInAyah?: number;
  totalWordsInAyah: number;
  ayahNumber: number;
  numberInQuran: number;
  wordTextUthmani: string;
  wordTextSimple: string;
  hostAyahTextUthmani: string;
  hostAyahTextSimple: string;
  hostAyahWordsUthmani: string[];
  hostAyahWordsSimple: string[];
  positionPercentage: number;
}

export interface GoldenCharDetail {
  globalCharIndex: number;
  totalChars: number;
  char: string;
  charName: string;
  categoryId?: string;
  categoryLabel?: string;
  isCompoundUnit?: boolean;
  charIndexInWord: number;
  totalCharsInWord: number;
  globalWordIndex: number;
  wordIndexInAyah: number;
  uthWordIndexInAyah?: number;
  uthTokenIndexInAyah?: number;
  simTokenIndexInAyah?: number;
  totalWordsInAyah: number;
  ayahNumber: number;
  numberInQuran: number;
  wordTextUthmani: string;
  wordTextSimple: string;
  hostAyahTextUthmani: string;
  hostAyahTextSimple: string;
  hostAyahWordsUthmani: string[];
  hostAyahWordsSimple: string[];
  positionPercentage: number;
}

export interface GoldenRatioMetrics {
  phi: number; // 1.6180339887
  totalAyahs: number;
  totalWords: number;
  totalChars: number; // Effective statistical units under active standard
  goldenSectionPercentage: number;
  harmonicAlignmentScore: number;

  // Active Statistical Profile Metadata
  profileId: string;
  profileName: string;
  profileHash: string;
  categoryCount: number;
  mushaf?: string;

  // Verse Golden Cut
  goldenAyahNumber: number;
  majorAyahsCount: number;
  minorAyahsCount: number;
  ayahsMajorMinorRatio: number;
  ayahRatio: number;
  deltaPhiAyahs: number;
  ayahsPhiConvergencePct: number; // 0 - 100%

  // Words Golden Cut
  goldenWordNumber: number;
  goldenWordIndex: number;
  majorWordsCount: number;
  minorWordsCount: number;
  wordsMajorMinorRatio: number;
  wordRatio: number;
  deltaPhiWords: number;
  wordsPhiConvergencePct: number;

  // Chars / Statistical Units Golden Cut
  goldenCharIndex: number;
  majorCharsCount: number;
  minorCharsCount: number;
  charRatio: number;
  deltaPhiChars: number;
  charsPhiConvergencePct: number;

  // Scale metrics
  wordsToAyahsRatio: number;
  charsToWordsRatio: number;

  // Rich Details for Ayah, Word, Letter/Unit
  goldenAyahDetail?: GoldenAyahDetail;
  goldenWordDetail?: GoldenWordDetail;
  goldenCharDetail?: GoldenCharDetail;

  // Backward compatibility fields
  goldenAyahText?: string;
  goldenAyahTextUthmani?: string;
  goldenAyahTextSimple?: string;
  goldenAyahWordCount?: number;
  goldenAyahCharCount?: number;

  // Harmony verdict
  harmonyLevel: 'فائق الاتساق' | 'اتساق ذهبي مرتفع' | 'اتساق معتدل';
  harmonyDescription: string;
}

export const PHI = 1.618033988749895; // Golden Ratio φ
export const PHI_INV = 0.618033988749895; // 1/φ = φ - 1

// In-memory memoization cache indexed by `${surahNumber}_${mushafType}_${profileId}_${profileHash}`
const goldenRatioCache = new Map<string, GoldenRatioMetrics>();

export function clearGoldenRatioCache(): void {
  goldenRatioCache.clear();
}

export function getCachedGoldenRatio(cacheKey: string): GoldenRatioMetrics | undefined {
  return goldenRatioCache.get(cacheKey);
}

export function getGoldenRatioCacheSize(): number {
  return goldenRatioCache.size;
}

/**
 * Builds a deterministic cache key encompassing surah number, mushaf identity, profile ID, and statistical profile hash.
 * Guarantees 100% radical isolation between Hafs (Kufi) and Warsh (Madani) readings.
 */
export function buildGoldenRatioCacheKey(
  surahNumber: number,
  mushafType?: string,
  profileHash: string = 'default',
  profileId?: string
): string {
  const safeMushaf = (mushafType && String(mushafType).trim())
    ? String(mushafType).trim().toLowerCase()
    : 'unspecified';
  const safeHash = (profileHash && String(profileHash).trim())
    ? String(profileHash).trim()
    : 'default';
  const safeId = (profileId && String(profileId).trim() && String(profileId).trim() !== safeHash)
    ? String(profileId).trim()
    : '';
  return safeId
    ? `${surahNumber}_${safeMushaf}_${safeId}_${safeHash}`
    : `${surahNumber}_${safeMushaf}_${safeHash}`;
}

/**
 * Safely resolves the mushaf identity of a surah, inspecting explicit overrides,
 * surah metadata, ayahs list text, and structural Quranic hallmarks.
 * NEVER blindly falls back to Kufi when identity is unknown.
 */
export function resolveGoldenRatioMushaf(
  surah: SurahData,
  ayahsList?: QuranAyah[],
  explicitMushaf?: string
): string {
  // 1. Explicit parameter has highest priority
  if (explicitMushaf && String(explicitMushaf).trim()) {
    return String(explicitMushaf).trim().toLowerCase();
  }
  // 2. Surah's own mushaf property
  if (surah?.mushaf && String(surah.mushaf).trim()) {
    return String(surah.mushaf).trim().toLowerCase();
  }
  // 3. Ayahs list inspection
  if (ayahsList && ayahsList.length > 0) {
    if ((ayahsList[0] as any)?.mushaf) {
      return String((ayahsList[0] as any).mushaf).trim().toLowerCase();
    }
    // Structural hallmarks from text/verses
    if (surah?.number === 1 || ayahsList.length === 7) {
      const firstAyah = ayahsList[0]?.textSimple || ayahsList[0]?.textUthmani || '';
      if (firstAyah.includes('الحمد') && !firstAyah.includes('بسم')) {
        return 'madani';
      }
      if (firstAyah.includes('بسم')) {
        return 'kufi';
      }
      const totalWords = ayahsList.reduce((acc, a) => {
        const tokens = (a.textSimple || '').trim().split(/\s+/).filter(Boolean);
        return acc + tokens.filter(t => cleanArabicLetters(t).length > 0).length;
      }, 0);
      if (totalWords === 25 || totalWords === 27) return 'madani';
      if (totalWords === 29) return 'kufi';
    }
    if (surah?.number === 2) {
      if (ayahsList.length === 285) return 'madani';
      if (ayahsList.length === 286) return 'kufi';
    }
  }
  // 4. Surah metadata inspection
  if (surah?.number === 1) {
    if (surah.totalWords === 25 || surah.totalChars === 120) return 'madani';
    if (surah.totalWords === 29 || surah.totalChars === 139) return 'kufi';
  }
  if (surah?.number === 2) {
    if (surah.totalAyahs === 285) return 'madani';
    if (surah.totalAyahs === 286) return 'kufi';
  }
  // 5. Safe handling for missing identity: never assume kufi silently!
  return 'unspecified';
}

function normalizeLettersForMatch(text: string): string {
  const clean = cleanArabicLetters(text);
  return clean
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/[ىي]/g, 'ي')
    .replace(/ة/g, 'ه');
}

function alignSimpleToUthmani(simWords: string[], uthWords: string[]): Record<number, number> {
  if (simWords.length === uthWords.length) {
    const map: Record<number, number> = {};
    for (let i = 0; i < simWords.length; i++) map[i] = i;
    return map;
  }

  const simToUth: Record<number, number> = {};
  let uIdx = 0;
  let currUthLetters = uthWords.length > 0 ? normalizeLettersForMatch(uthWords[0]) : '';

  for (let sIdx = 0; sIdx < simWords.length; sIdx++) {
    const swLetters = normalizeLettersForMatch(simWords[sIdx]);
    while (uIdx < uthWords.length && !currUthLetters) {
      uIdx++;
      if (uIdx < uthWords.length) {
        currUthLetters = normalizeLettersForMatch(uthWords[uIdx]);
      }
    }

    if (uIdx >= uthWords.length) {
      simToUth[sIdx] = Math.max(0, uthWords.length - 1);
      continue;
    }

    simToUth[sIdx] = uIdx;
    if (currUthLetters.startsWith(swLetters)) {
      currUthLetters = currUthLetters.slice(swLetters.length);
    } else {
      if (uIdx + 1 < uthWords.length && normalizeLettersForMatch(uthWords[uIdx + 1]).startsWith(swLetters)) {
        uIdx++;
        currUthLetters = normalizeLettersForMatch(uthWords[uIdx]).slice(swLetters.length);
        simToUth[sIdx] = uIdx;
      } else {
        uIdx++;
        if (uIdx < uthWords.length) {
          currUthLetters = normalizeLettersForMatch(uthWords[uIdx]);
        } else {
          currUthLetters = '';
        }
      }
    }
  }

  return simToUth;
}

export function calculateSurahGoldenRatio(
  surah: SurahData, 
  ayahsList?: QuranAyah[],
  profile?: StatisticalStandardProfile,
  explicitMushaf?: string
): GoldenRatioMetrics {
  const activeProfile = profile || BASELINE_STANDARD_PROFILE;
  const profileHash = activeProfile.hash || 'default';
  const mushafType = resolveGoldenRatioMushaf(surah, ayahsList, explicitMushaf);
  // Only cache when mushaf identity is known and guaranteed (e.g. 'kufi' | 'madani').
  // When mushaf identity is 'unspecified', bypass caching to strictly prevent disparate unknown sources from colliding.
  const isCacheable = mushafType !== 'unspecified';
  const cacheKey = isCacheable ? buildGoldenRatioCacheKey(surah.number, mushafType, profileHash, activeProfile.id) : null;

  if (cacheKey) {
    const cached = goldenRatioCache.get(cacheKey);
    if (cached) {
      return cached;
    }
  }

  const terminalCategories = getTerminalCategories(activeProfile);
  const categoryCount = terminalCategories.length;

  const totalAyahs = surah.totalAyahs;
  const totalWords = surah.totalWords;

  // Golden cut for verses (major part is ~61.8%)
  const goldenAyahNumber = Math.max(1, Math.min(totalAyahs, Math.round(totalAyahs * PHI_INV)));
  const majorAyahsCount = goldenAyahNumber;
  const minorAyahsCount = Math.max(1, totalAyahs - goldenAyahNumber);
  const ayahsMajorMinorRatio = Number((majorAyahsCount / minorAyahsCount).toFixed(4));
  
  // Convergence error for Ayahs
  const ayahsDiff = Math.abs(ayahsMajorMinorRatio - PHI);
  const ayahsPhiConvergencePct = Math.max(
    0, 
    Number((100 - (ayahsDiff / PHI) * 100).toFixed(1))
  );

  // 1. Build word list and letter/unit list from ayahs using active statistical standard
  const allWords: Array<{
    globalWordIndex: number;
    wordIndexInAyah: number;
    uthWordIndexInAyah: number;
    uthTokenIndexInAyah: number;
    simTokenIndexInAyah: number;
    totalWordsInAyah: number;
    ayahNumber: number;
    numberInQuran: number;
    wordTextUthmani: string;
    wordTextSimple: string;
    hostAyahTextUthmani: string;
    hostAyahTextSimple: string;
    hostAyahWordsUthmani: string[];
    hostAyahWordsSimple: string[];
    juz?: number;
    page?: number;
  }> = [];

  const allChars: Array<{
    globalCharIndex: number;
    char: string;
    charName: string;
    categoryId?: string;
    categoryLabel?: string;
    isCompoundUnit?: boolean;
    charIndexInWord: number;
    totalCharsInWord: number;
    globalWordIndex: number;
    wordIndexInAyah: number;
    uthWordIndexInAyah: number;
    uthTokenIndexInAyah: number;
    simTokenIndexInAyah: number;
    totalWordsInAyah: number;
    ayahNumber: number;
    numberInQuran: number;
    wordTextUthmani: string;
    wordTextSimple: string;
    hostAyahTextUthmani: string;
    hostAyahTextSimple: string;
    hostAyahWordsUthmani: string[];
    hostAyahWordsSimple: string[];
  }> = [];

  if (ayahsList && ayahsList.length > 0) {
    let wordCounter = 0;
    let unitCounter = 0;

    for (const ayah of ayahsList) {
      const rawSim = ayah.textSimple || ayah.textUthmani || '';
      const rawUth = ayah.textUthmani || ayah.textSimple || '';

      // Raw tokens from authentic text (preserving waqf symbols)
      const rawSimTokens = rawSim.trim().split(/\s+/).filter(Boolean);
      const rawUthTokens = rawUth.trim().split(/\s+/).filter(Boolean);

      // Extract valid word tokens
      const validSimTokens: Array<{ raw: string; cleanLetters: string; tokenIndex: number }> = [];
      for (let t = 0; t < rawSimTokens.length; t++) {
        const tok = rawSimTokens[t];
        const cleanLetters = cleanArabicLetters(tok);
        if (cleanLetters.length > 0) {
          validSimTokens.push({ raw: tok, cleanLetters, tokenIndex: t });
        }
      }

      const validUthTokens: Array<{ raw: string; cleanLetters: string; tokenIndex: number }> = [];
      for (let t = 0; t < rawUthTokens.length; t++) {
        const tok = rawUthTokens[t];
        const cleanLetters = cleanArabicLetters(tok);
        if (cleanLetters.length > 0) {
          validUthTokens.push({ raw: tok, cleanLetters, tokenIndex: t });
        }
      }

      const isSplitActive = isAnalyticalSplitActive(activeProfile);
      const wordsCountInAyah = validSimTokens.length;
      const simToUthMap = alignSimpleToUthmani(
        validSimTokens.map(t => t.raw),
        validUthTokens.map(t => t.raw)
      );

      const ayahWords: typeof allWords = [];
      for (let w = 0; w < wordsCountInAyah; w++) {
        const simWordObj = validSimTokens[w];
        const wordSim = simWordObj.raw;
        const uthWordIdx = simToUthMap[w] ?? Math.min(w, Math.max(0, validUthTokens.length - 1));
        const uthWordObj = validUthTokens[uthWordIdx] || { raw: wordSim, tokenIndex: simWordObj.tokenIndex };
        const wordUth = uthWordObj.raw;

        if (isSplitActive) {
          const uthParts = tokenizeWordsWithStandard(wordUth, activeProfile);
          const simParts = tokenizeWordsWithStandard(wordSim, activeProfile);
          const countParts = Math.max(1, uthParts.length);
          for (let p = 0; p < countParts; p++) {
            wordCounter++;
            const partUth = uthParts[p] || wordUth;
            const partSim = simParts[p] || partUth;
            const wordItem = {
              globalWordIndex: wordCounter,
              wordIndexInAyah: ayahWords.length + 1,
              uthWordIndexInAyah: uthWordIdx + 1,
              uthTokenIndexInAyah: uthWordObj.tokenIndex,
              simTokenIndexInAyah: simWordObj.tokenIndex,
              totalWordsInAyah: wordsCountInAyah, // backfilled below after loop
              ayahNumber: ayah.numberInSurah,
              numberInQuran: ayah.numberInQuran,
              wordTextUthmani: partUth,
              wordTextSimple: partSim,
              hostAyahTextUthmani: ayah.textUthmani,
              hostAyahTextSimple: ayah.textSimple,
              hostAyahWordsUthmani: rawUthTokens,
              hostAyahWordsSimple: rawSimTokens,
              juz: ayah.juz,
              page: ayah.page
            };
            allWords.push(wordItem);
            ayahWords.push(wordItem);
          }
        } else {
          wordCounter++;
          const wordItem = {
            globalWordIndex: wordCounter,
            wordIndexInAyah: w + 1,
            uthWordIndexInAyah: uthWordIdx + 1,
            uthTokenIndexInAyah: uthWordObj.tokenIndex,
            simTokenIndexInAyah: simWordObj.tokenIndex,
            totalWordsInAyah: wordsCountInAyah,
            ayahNumber: ayah.numberInSurah,
            numberInQuran: ayah.numberInQuran,
            wordTextUthmani: wordUth,
            wordTextSimple: wordSim,
            hostAyahTextUthmani: ayah.textUthmani,
            hostAyahTextSimple: ayah.textSimple,
            hostAyahWordsUthmani: rawUthTokens,
            hostAyahWordsSimple: rawSimTokens,
            juz: ayah.juz,
            page: ayah.page
          };
          allWords.push(wordItem);
          ayahWords.push(wordItem);
        }
      }

      if (isSplitActive && ayahWords.length > 0) {
        const effectiveAyahUnits = ayahWords.length;
        for (const aw of ayahWords) {
          aw.totalWordsInAyah = effectiveAyahUnits;
        }
      }

      // Analyze units in this ayah using the active statistical profile
      const rawAyahForUnits = ayah.textUthmani || ayah.textSimple || '';
      const analysis = analyzeTextWithStandard(rawAyahForUnits, activeProfile);

      // Find token spans in rawAyahForUnits to accurately map each produced unit to its parent word
      const tokenSpans: Array<{ tokenIndex: number; start: number; end: number; text: string }> = [];
      const regex = /\S+/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(rawAyahForUnits)) !== null) {
        tokenSpans.push({
          tokenIndex: tokenSpans.length,
          start: match.index,
          end: match.index + match[0].length,
          text: match[0]
        });
      }

      // Group produced units by their containing token
      const unitsPerToken: Record<number, typeof analysis.units> = {};
      for (const unit of analysis.units) {
        let span = tokenSpans.find(ts => unit.sourceCharIndex >= ts.start && unit.sourceCharIndex < ts.end);
        if (!span && tokenSpans.length > 0) {
          span = tokenSpans.reduce((prev, curr) =>
            Math.abs(curr.start - unit.sourceCharIndex) < Math.abs(prev.start - unit.sourceCharIndex) ? curr : prev
          );
        }
        const tokIdx = span ? span.tokenIndex : 0;
        if (!unitsPerToken[tokIdx]) unitsPerToken[tokIdx] = [];
        unitsPerToken[tokIdx].push(unit);
      }

      // Append produced units with provenance and word context
      for (const unit of analysis.units) {
        unitCounter++;
        let span = tokenSpans.find(ts => unit.sourceCharIndex >= ts.start && unit.sourceCharIndex < ts.end);
        if (!span && tokenSpans.length > 0) {
          span = tokenSpans.reduce((prev, curr) =>
            Math.abs(curr.start - unit.sourceCharIndex) < Math.abs(prev.start - unit.sourceCharIndex) ? curr : prev
          );
        }
        const tokIdx = span ? span.tokenIndex : 0;
        const parentWord = ayahWords.find(aw => aw.uthTokenIndexInAyah === tokIdx || aw.simTokenIndexInAyah === tokIdx)
          || ayahWords[Math.min(tokIdx, Math.max(0, ayahWords.length - 1))]
          || (ayahWords.length > 0 ? ayahWords[0] : null);

        const tokenUnits = unitsPerToken[tokIdx] || [unit];
        const unitIdxInWord = tokenUnits.indexOf(unit) + 1;

        allChars.push({
          globalCharIndex: unitCounter,
          char: unit.unitChar,
          charName: unit.categoryLabel || ARABIC_LETTER_NAMES[unit.unitChar] || `وحدة ${unit.unitChar}`,
          categoryId: unit.categoryId,
          categoryLabel: unit.categoryLabel,
          isCompoundUnit: unit.unitChar.length > 1,
          charIndexInWord: unitIdxInWord > 0 ? unitIdxInWord : 1,
          totalCharsInWord: tokenUnits.length,
          globalWordIndex: parentWord ? parentWord.globalWordIndex : 1,
          wordIndexInAyah: parentWord ? parentWord.wordIndexInAyah : 1,
          uthWordIndexInAyah: parentWord ? parentWord.uthWordIndexInAyah : 1,
          uthTokenIndexInAyah: parentWord ? parentWord.uthTokenIndexInAyah : 0,
          simTokenIndexInAyah: parentWord ? parentWord.simTokenIndexInAyah : 0,
          totalWordsInAyah: ayahWords.length || wordsCountInAyah,
          ayahNumber: ayah.numberInSurah,
          numberInQuran: ayah.numberInQuran,
          wordTextUthmani: parentWord ? parentWord.wordTextUthmani : (span?.text || unit.unitChar),
          wordTextSimple: parentWord ? parentWord.wordTextSimple : (span?.text || unit.unitChar),
          hostAyahTextUthmani: ayah.textUthmani,
          hostAyahTextSimple: ayah.textSimple,
          hostAyahWordsUthmani: rawUthTokens,
          hostAyahWordsSimple: rawSimTokens
        });
      }
    }
  }

  const effectiveTotalWords = allWords.length > 0
    ? allWords.length
    : (isAnalyticalSplitActive(activeProfile) ? (surah.totalAnalyticalUnits ?? totalWords) : totalWords);
  const effectiveTotalChars = allChars.length > 0 ? allChars.length : surah.totalChars;

  // Golden cut for words
  const goldenWordNumber = Math.max(1, Math.min(effectiveTotalWords, Math.round(effectiveTotalWords * PHI_INV)));
  const majorWordsCount = goldenWordNumber;
  const minorWordsCount = Math.max(1, effectiveTotalWords - goldenWordNumber);
  const wordsMajorMinorRatio = Number((majorWordsCount / minorWordsCount).toFixed(4));
  const wordsDiff = Math.abs(wordsMajorMinorRatio - PHI);
  const wordsPhiConvergencePct = Math.max(
    0, 
    Number((100 - (wordsDiff / PHI) * 100).toFixed(1))
  );

  // Golden cut for characters / statistical units
  const goldenCharIndex = Math.max(1, Math.min(effectiveTotalChars, Math.round(effectiveTotalChars * PHI_INV)));
  const majorCharsCount = goldenCharIndex;
  const minorCharsCount = Math.max(1, effectiveTotalChars - goldenCharIndex);
  const charRatio = Number((majorCharsCount / minorCharsCount).toFixed(4));
  const charsDiff = Math.abs(charRatio - PHI);
  const charsPhiConvergencePct = Math.max(
    0, 
    Number((100 - (charsDiff / PHI) * 100).toFixed(1))
  );

  // Scale ratios
  const wordsToAyahsRatio = Number((effectiveTotalWords / Math.max(1, totalAyahs)).toFixed(2));
  const charsToWordsRatio = Number((effectiveTotalChars / Math.max(1, effectiveTotalWords)).toFixed(2));

  // Find golden ayah, golden word, golden letter details
  let goldenAyahDetail: GoldenAyahDetail | undefined;
  let goldenWordDetail: GoldenWordDetail | undefined;
  let goldenCharDetail: GoldenCharDetail | undefined;

  let goldenAyahTextUthmani: string | undefined;
  let goldenAyahTextSimple: string | undefined;
  let goldenAyahWordCount: number | undefined;
  let goldenAyahCharCount: number | undefined;

  if (ayahsList && ayahsList.length > 0) {
    const targetAyah = ayahsList.find(a => a.numberInSurah === goldenAyahNumber);
    if (targetAyah) {
      goldenAyahTextUthmani = targetAyah.textUthmani;
      goldenAyahTextSimple = targetAyah.textSimple;
      if (isAnalyticalSplitActive(activeProfile)) {
        goldenAyahWordCount = tokenizeWordsWithStandard(targetAyah.textUthmani || targetAyah.textSimple || '', activeProfile).length;
      } else {
        const targetSimTokens = targetAyah.textSimple.trim().split(/\s+/).filter(Boolean);
        let targetAyahWords = 0;
        for (const tok of targetSimTokens) {
          const cleanLetters = cleanArabicLetters(tok);
          if (cleanLetters.length > 0) {
            targetAyahWords++;
          }
        }
        goldenAyahWordCount = targetAyahWords;
      }
      // Exact statistical units in this ayah under active profile
      const targetAyahAnalysis = analyzeTextWithStandard(targetAyah.textUthmani || targetAyah.textSimple, activeProfile);
      goldenAyahCharCount = targetAyahAnalysis.totalUnits;

      goldenAyahDetail = {
        ayahNumber: targetAyah.numberInSurah,
        numberInQuran: targetAyah.numberInQuran,
        textUthmani: targetAyah.textUthmani,
        textSimple: targetAyah.textSimple,
        wordCount: goldenAyahWordCount,
        charCount: goldenAyahCharCount,
        positionPercentage: Number(((goldenAyahNumber / totalAyahs) * 100).toFixed(1)),
        juz: targetAyah.juz,
        page: targetAyah.page
      };
    }
  }

  if (allWords.length > 0) {
    const targetWord = allWords[goldenWordNumber - 1];
    if (targetWord) {
      goldenWordDetail = {
        globalWordIndex: targetWord.globalWordIndex,
        totalWords: effectiveTotalWords,
        wordIndexInAyah: targetWord.wordIndexInAyah,
        uthWordIndexInAyah: targetWord.uthWordIndexInAyah,
        uthTokenIndexInAyah: targetWord.uthTokenIndexInAyah,
        simTokenIndexInAyah: targetWord.simTokenIndexInAyah,
        totalWordsInAyah: targetWord.totalWordsInAyah,
        ayahNumber: targetWord.ayahNumber,
        numberInQuran: targetWord.numberInQuran,
        wordTextUthmani: targetWord.wordTextUthmani,
        wordTextSimple: targetWord.wordTextSimple,
        hostAyahTextUthmani: targetWord.hostAyahTextUthmani,
        hostAyahTextSimple: targetWord.hostAyahTextSimple,
        hostAyahWordsUthmani: targetWord.hostAyahWordsUthmani,
        hostAyahWordsSimple: targetWord.hostAyahWordsSimple,
        positionPercentage: Number(((targetWord.globalWordIndex / effectiveTotalWords) * 100).toFixed(1))
      };
    }
  }

  if (allChars.length > 0) {
    const targetChar = allChars[goldenCharIndex - 1];
    if (targetChar) {
      goldenCharDetail = {
        globalCharIndex: targetChar.globalCharIndex,
        totalChars: effectiveTotalChars,
        char: targetChar.char,
        charName: targetChar.charName,
        categoryId: targetChar.categoryId,
        categoryLabel: targetChar.categoryLabel,
        isCompoundUnit: targetChar.isCompoundUnit,
        charIndexInWord: targetChar.charIndexInWord,
        totalCharsInWord: targetChar.totalCharsInWord,
        globalWordIndex: targetChar.globalWordIndex,
        wordIndexInAyah: targetChar.wordIndexInAyah,
        uthWordIndexInAyah: targetChar.uthWordIndexInAyah,
        uthTokenIndexInAyah: targetChar.uthTokenIndexInAyah,
        simTokenIndexInAyah: targetChar.simTokenIndexInAyah,
        totalWordsInAyah: targetChar.totalWordsInAyah,
        ayahNumber: targetChar.ayahNumber,
        numberInQuran: targetChar.numberInQuran,
        wordTextUthmani: targetChar.wordTextUthmani,
        wordTextSimple: targetChar.wordTextSimple,
        hostAyahTextUthmani: targetChar.hostAyahTextUthmani,
        hostAyahTextSimple: targetChar.hostAyahTextSimple,
        hostAyahWordsUthmani: targetChar.hostAyahWordsUthmani,
        hostAyahWordsSimple: targetChar.hostAyahWordsSimple,
        positionPercentage: Number(((targetChar.globalCharIndex / effectiveTotalChars) * 100).toFixed(1))
      };
    }
  }

  // Harmonic evaluation
  const harmonicAlignmentScore = Number(((ayahsPhiConvergencePct + wordsPhiConvergencePct + charsPhiConvergencePct) / 3).toFixed(1));
  let harmonyLevel: 'فائق الاتساق' | 'اتساق ذهبي مرتفع' | 'اتساق معتدل' = 'اتساق معتدل';
  let harmonyDescription = '';

  if (harmonicAlignmentScore >= 88) {
    harmonyLevel = 'فائق الاتساق';
    harmonyDescription = 'تتطابق نقطة التقسيم الهندسي للقطع الذهبي الداخلي للسورة بدقة عددية فائقة مع النسبة الذهبية (φ ≈ 1.618) على مستويات الآيات والكلمات والحروف، مع أدنى نسبة تفاوت في التجزئة الرقمية الصحيحة.';
  } else if (harmonicAlignmentScore >= 70) {
    harmonyLevel = 'اتساق ذهبي مرتفع';
    harmonyDescription = 'تُظهر السورة تدرجاً هندسياً متوازناً، حيث تقسم نقطة القطع الذهبي السورة إلى جزء رئيسي وجزء متمم بنسب هندسية تقترب بدرجة عالية من النسبة الذهبية.';
  } else {
    harmonyLevel = 'اتساق معتدل';
    harmonyDescription = 'يتوزع القطع الذهبي للآيات والكلمات بما يتطابق مع التدرج الطبيعي للأعداد الصحيحة في أبعاد السورة.';
  }

  const deltaPhiAyahs = Number(ayahsDiff.toFixed(4));
  const deltaPhiWords = Number(wordsDiff.toFixed(4));
  const deltaPhiChars = Number(charsDiff.toFixed(4));

  const result: GoldenRatioMetrics = {
    phi: Number(PHI.toFixed(4)),
    totalAyahs,
    totalWords: effectiveTotalWords,
    totalChars: effectiveTotalChars,
    goldenSectionPercentage: 61.8,
    harmonicAlignmentScore,

    // Active Profile Metadata
    profileId: activeProfile.id,
    profileName: activeProfile.name,
    profileHash,
    categoryCount,
    mushaf: mushafType,

    // Verse
    goldenAyahNumber,
    majorAyahsCount,
    minorAyahsCount,
    ayahsMajorMinorRatio,
    ayahRatio: ayahsMajorMinorRatio,
    deltaPhiAyahs,
    ayahsPhiConvergencePct,
    // Words
    goldenWordNumber,
    goldenWordIndex: goldenWordNumber,
    majorWordsCount,
    minorWordsCount,
    wordsMajorMinorRatio,
    wordRatio: wordsMajorMinorRatio,
    deltaPhiWords,
    wordsPhiConvergencePct,
    // Chars / Units
    goldenCharIndex,
    majorCharsCount,
    minorCharsCount,
    charRatio,
    deltaPhiChars,
    charsPhiConvergencePct,
    // Scale
    wordsToAyahsRatio,
    charsToWordsRatio,
    // Rich Details
    goldenAyahDetail,
    goldenWordDetail,
    goldenCharDetail,
    // Legacy fields
    goldenAyahText: goldenAyahTextUthmani || goldenAyahTextSimple,
    goldenAyahTextUthmani,
    goldenAyahTextSimple,
    goldenAyahWordCount,
    goldenAyahCharCount,
    harmonyLevel,
    harmonyDescription
  };

  if (cacheKey) {
    goldenRatioCache.set(cacheKey, result);
  }
  return result;
}
