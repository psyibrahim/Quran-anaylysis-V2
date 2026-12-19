/**
 * Rule-Driven Orthographic Normalizer
 * - Processes each isolated word token independently (zero cross-word leakage)
 * - Maps every normalized char directly to raw UTF-16 [start, end) spans in a single pass
 * - Never mutates text after offsetMap construction
 */

import { NormalizedResult, OrthographicRulesConfig } from './types';
import { OffsetProvenanceBuilder } from './offsetMapping';
import {
  DEFAULT_ORTHOGRAPHIC_RULES,
  resolveOrthographicRules,
} from './presetsStorage';
import {
  CompiledHamzaEquivalence,
  compileHamzaEquivalence,
  doSymbolsMatchUnderHamzaConfig,
  HAMZA_FORM_SYMBOLS,
  isSymbolGovernedByAlef,
  STRICT_HAMZA_CONFIG,
} from './hamzaEquivalence';
import { CONTROL_CHARS, tokenizeAyah } from './tokenizer';

export const DIACRITIC_FATHA = 1 << 0;
export const DIACRITIC_DAMMA = 1 << 1;
export const DIACRITIC_KASRA = 1 << 2;
export const DIACRITIC_SUKUN = 1 << 3;
export const DIACRITIC_SHADDAH = 1 << 4;
export const DIACRITIC_TANWEEN_FATH = 1 << 5;
export const DIACRITIC_TANWEEN_DAMM = 1 << 6;
export const DIACRITIC_TANWEEN_KASR = 1 << 7;
export const DIACRITIC_MADDAH = 1 << 8;
export const DIACRITIC_DAGGER_ALIF = 1 << 9;

export function getDiacriticBitMask(ch: string): number {
  switch (ch) {
    case '\u064E':
      return DIACRITIC_FATHA;
    case '\u064F':
      return DIACRITIC_DAMMA;
    case '\u0650':
      return DIACRITIC_KASRA;
    case '\u0652':
      return DIACRITIC_SUKUN;
    case '\u0651':
      return DIACRITIC_SHADDAH;
    case '\u064B':
    case '\u0657':
      return DIACRITIC_TANWEEN_FATH;
    case '\u064C':
    case '\u065E':
      return DIACRITIC_TANWEEN_DAMM;
    case '\u064D':
    case '\u0656':
      return DIACRITIC_TANWEEN_KASR;
    case '\u0653':
      return DIACRITIC_MADDAH;
    default:
      return 0;
  }
}

export function hasExplicitWrittenDiacritics(slotDiacritics?: readonly number[]): boolean {
  if (!slotDiacritics) return false;
  for (let i = 0; i < slotDiacritics.length; i++) {
    if (slotDiacritics[i] !== 0) return true;
  }
  return false;
}

export function matchSlotDiacritics(
  targetSlots: readonly number[] | undefined,
  querySlots: readonly number[] | undefined,
  targetStart: number,
  targetText?: string
): boolean {
  if (!querySlots || querySlots.length === 0) return true;
  if (!targetSlots || targetStart + querySlots.length > targetSlots.length) return false;
  for (let k = 0; k < querySlots.length; k++) {
    const qMask = querySlots[k];
    if (qMask === 0) continue;

    const tIdx = targetStart + k;
    const tMask = targetSlots[tIdx];
    if ((tMask & qMask) === qMask) continue;

    // Cross-reading tanween-fath order equivalence (Hafs: ً+ا / ً+ى vs Warsh: ا+ً / ى+ً).
    // Strictly requires DIACRITIC_TANWEEN_FATH on either the consonant or its adjacent silent carrier;
    // all other diacritic bits must still match on the exact slot.
    if ((qMask & DIACRITIC_TANWEEN_FATH) !== 0 && targetText !== undefined) {
      const otherMask = qMask & ~DIACRITIC_TANWEEN_FATH;
      if ((tMask & otherMask) === otherMask) {
        const ch = targetText[tIdx];
        const nextCh = targetText[tIdx + 1];
        const prevCh = tIdx > 0 ? targetText[tIdx - 1] : '';
        const isCarrier = (c: string) => c === 'ا' || c === 'ى';
        const isWordFinalYaaCarrier = (idx: number, c: string) =>
          c === 'ي' && (idx + 1 >= targetText.length || targetText[idx + 1] === ' ');
        const nextHasTanweenCarrier =
          tIdx + 1 < targetSlots.length &&
          (isCarrier(nextCh) || isWordFinalYaaCarrier(tIdx + 1, nextCh)) &&
          (targetSlots[tIdx + 1] & DIACRITIC_TANWEEN_FATH) !== 0;
        const prevHasTanweenBase =
          (isCarrier(ch) || isWordFinalYaaCarrier(tIdx, ch)) &&
          tIdx > 0 &&
          prevCh !== ' ' &&
          (targetSlots[tIdx - 1] & DIACRITIC_TANWEEN_FATH) !== 0;
        if (nextHasTanweenCarrier || prevHasTanweenBase) {
          continue;
        }
      }
    }

    return false;
  }
  return true;
}

// ============================================================================
// Uthmani Orthographic Exceptions Governance Block (Read-Only Contracts)
// ============================================================================

/**
 * Arabic harakat, tanween, Quranic waqf/annotation marks, tatweel, and directional controls
 * stripped from the base normalized `.text` stream while recording diacritic bitmasks in
 * `slotDiacritics`.
 * - Reason: Pronunciation/pause marks never alter consonantal orthographic identity.
 * - Affected rules: None during normalization (`ignoreDiacriticsAndMarks` is evaluated at match time).
 * - Example: `"رَبِّ ٱلْعَٰلَمِينَ"` -> base `"رب العلمين"` + `slotDiacritics` bitmasks.
 */
const HARAKAT_AND_MARKS: ReadonlySet<string> = new Set<string>([
  '\u064B', '\u064C', '\u064D', '\u064E', '\u064F', '\u0650', '\u0651', '\u0652',
  '\u0653', '\u0656', '\u0657', '\u0658', '\u065E',
  '\u06D6', '\u06D7', '\u06D8', '\u06D9', '\u06DA', '\u06DB', '\u06DC',
  '\u06DE', '\u06DF', '\u06E0', '\u06E2', '\u06E3', '\u06E7', '\u06E8',
  '\u06E9', '\u06EA', '\u06EB', '\u06EC', '\u06ED', '\u0640',
  '\uFEFF', '\u200E', '\u200F',
]);

/**
 * Uthmani open-taa (تاء مبسوطة) noun stems written with `ت` instead of `ة` when standalone
 * or preceded only by valid proclitics (never converted when followed by an enclitic suffix).
 * - Reason: Uthmani Rasm preserves historical open `ت` in specific construct-state nouns.
 * - Affected rules: `unifyTaaMarbutaAndHaa` (`'ة'` when false, `'ه'` when true); initial `ٱ`/`أ`
 *   in `امرأت`/`امرات` follows `unifyAlef`/`hamzaConfig`. Unaffected by `unifyAlifMaqsuraAndYaa`.
 * - Example: `"رَحْمَتَ"` -> `"رحمة"` (`"رحمه"` if unified), whereas `"رَحْمَتَهُ"` -> `"رحمته"`.
 */
const OPEN_TAA_UTHMANI_BASES: ReadonlySet<string> = new Set<string>([
  'رحمت', 'نعمت', 'امرأت', 'امرات', 'سنت', 'لعنت', 'فطرت',
  'شجرت', 'قرت', 'جنت', 'معصيت', 'كلمت', 'ابنت', 'بقيت',
]);

/**
 * Single proclitics and definite-article proclitic combinations allowed before
 * `OPEN_TAA_UTHMANI_BASES` (includes `ك`, `كال`, `ولل`, `فلل`, `بلل`, `كلل`).
 */
const OPEN_TAA_ALLOWED_PREFIXES: readonly string[] = Object.freeze([
  'و', 'ف', 'ب', 'ل', 'ك',
  'ال', 'وال', 'فال', 'بال', 'كال',
  'لل', 'ولل', 'فلل', 'بلل', 'كلل',
]);

/**
 * Uthmani words with defective (scriptio defectiva) medial Alef written solely via
 * superscript Dagger Alif (`\u0670`) rather than a full orthographic Alif.
 * - Reason: Preserves standard modern spelling (`ذلك`, `هذا`, `الرحمن`, `لكن`, `الله`, `إله`)
 *   by recording `\u0670` in `slotDiacritics` (`DIACRITIC_DAGGER_ALIF`) instead of emitting `'ا'`.
 * - Affected rules: Leading `ٱ`/`إ` follows `unifyAlef`/`hamzaConfig`. Unaffected by
 *   `unifyTaaMarbutaAndHaa` and `unifyAlifMaqsuraAndYaa`.
 * - Example: `"ذَٰلِكَ"` -> `"ذلك"`, `"ٱلرَّحْمَٰنِ"` -> `"الرحمن"`, `"سُلَيْمَٰنَ"` (non-member) -> `"سليمان"`.
 */
const DEFECTIVE_DAGGER_WORDS: ReadonlySet<string> = new Set<string>([
  'ذلك', 'كذلك', 'ذلكم', 'ذلكما', 'ذلكن',
  'هذا', 'هذه', 'هذان', 'هذين', 'هؤلاء', 'هاؤلاء', 'ههنا',
  'الرحمن', 'رحمن', 'بالرحمن', 'للرحمن', 'والرحمن',
  'لكن', 'ولكن', 'لكنا', 'لكنه', 'لكنهم', 'لكنكم',
  'الله', 'لله', 'والله', 'بالله', 'تالله', 'ولله', 'فالله', 'فلله', 'اللهم', 'ابالله', 'وبالله', 'وتالله', 'فبالله',
  'اله', 'إله', 'لاله', 'لإله', 'باله', 'بإله', 'الاله', 'الإله', 'إلهكم', 'إلههم', 'إلهنا', 'إلهي',
  'طه', 'يس',
]);

/**
 * Single-letter proclitics stripped when checking `DEFECTIVE_DAGGER_WORDS`.
 */
const DEFECTIVE_DAGGER_SINGLE_PREFIXES: readonly string[] = Object.freeze([
  'و', 'ف', 'ب', 'ل', 'ك',
]);

/**
 * Modern double-waw user spelling `"داوود"` folded to `"داود"` to match Uthmani `"دَاوُۥدَ"`.
 * - Reason: Uthmani writes single `و` + small high waw (`\u06E5`); modern Arabic often writes `داوود`.
 * - Affected rules: None (`unifyAlef`/`hamzaConfig`/`unifyTaaMarbutaAndHaa`/`unifyAlifMaqsuraAndYaa` do not apply).
 * - Example: `"داوود"` -> `"داود"`, `"دَاوُۥدَ"` -> `"داود"`.
 */
const DAWUD_DOUBLE_WAW_PATTERN = /(^|[وفبل])داوود$/;

/**
 * Uthmani Waw+Dagger-Alif / bare-Waw nouns written with `و` instead of `ا` before `ة`/`ه`.
 * - Reason: Classical Hijazi/Uthmani orthography (`الصلوة`, `الزكوة`, `الحيوة`, `مشكوة`, `نجوة`, `غدوة`, `منوة`).
 * - Affected rules: Final `ة` follows `unifyTaaMarbutaAndHaa`; leading `ٱ` follows `unifyAlef`/`hamzaConfig`.
 * - Example: `"ٱلصَّلَوٰةَ"` / `"الصلوة"` -> `"الصلاة"` (`"الصلاه"` if unified).
 */
const UTHMANI_WAW_ALIF_TAA_PATTERN = /^(?:[وفبلك]?(?:ال)?)?(?:صلو|زكو|حيو|مشكو|نجو|غدو|منو)[ةه]$/;

/**
 * Uthmani `"ٱلرِّبَوٰا۟"` / `"الربوا"` normalized to `"الربا"`.
 * - Reason: Uthmani writes `و` + Dagger Alif + silent zero-circle `ا۟` (`\u06DF`).
 * - Affected rules: Leading `ٱ` follows `unifyAlef`/`hamzaConfig`.
 * - Example: `"ٱلرِّبَوٰا۟"` / `"الربوا"` -> `"الربا"`.
 */
const UTHMANI_RIBA_PATTERN = /^(?:[وفبلك]?ال)?ربوا$/;

/**
 * Uthmani single-lam definite `"الليل"` (`ٱلَّيْلِ` in Hafs, `اِ۬ليْلِ` in Warsh) expanded to `"الليل"`.
 * - Reason: Uthmani elides the second `ل` in definite `اليل`.
 * - Affected rules: Leading `ٱ` follows `unifyAlef`/`hamzaConfig`.
 * - Example: `"ٱلَّيْلِ"` / `"اِ۬ليْلِ"` -> `"الليل"`.
 */
const UTHMANI_SINGLE_LAM_LAYL_PATTERN = /^(?:[وفب]?(?:[بلك])?)?اليل$/;

const BARE_ARABIC_LETTER_REGEX = /[\u0621-\u064A\u0671]/;
const ALEF_HAMZA_OR_MADDA_REGEX = /[أإآ]/g;
const NON_MARK_SKIP_REGEX = /[\u0640\u064B-\u0653\u0656-\u065F\u06D6-\u06ED]/;
const HARAKAT_RANGE_REGEX = /[\u064B-\u065F]/;
const RIBA_TRAILING_MARKS_REGEX = /[\u06DF\u064B-\u065F]/;
const MADDA_CARRIER_MARKS_REGEX = /[\u064E-\u0653\u06EA]/;

function extractBareLetters(token: string): string {
  let out = '';
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (BARE_ARABIC_LETTER_REGEX.test(ch)) {
      out += ch === '\u0671' ? 'ا' : ch;
    } else if (ch === '\u06D2') {
      out += 'ي';
    }
  }
  return out.replace(ALEF_HAMZA_OR_MADDA_REGEX, 'ا');
}

function isOpenTaaWord(bareWord: string, rawToken?: string): boolean {
  let matched = OPEN_TAA_UTHMANI_BASES.has(bareWord);
  if (!matched) {
    for (const prefix of OPEN_TAA_ALLOWED_PREFIXES) {
      if (bareWord.startsWith(prefix) && OPEN_TAA_UTHMANI_BASES.has(bareWord.slice(prefix.length))) {
        matched = true;
        break;
      }
    }
  }
  if (!matched) return false;
  if (rawToken) {
    // Reject plural nouns written with dagger alif (\u0670) before final ت
    // (e.g. جَنَّٰت، كَلِمَٰت، بَقَرَٰت، وَٱلْبَٰقِيَٰت) which collide with open-taa stems after stripping \u0670.
    if (/\u0670[\u064B-\u065F\u06D6-\u06ED]*ت[\u064B-\u065F\u06D6-\u06ED]*$/.test(rawToken)) {
      return false;
    }
    // Reject past-tense verb لَّعَنَتْ (Hafs 7:38) / لَّعَنَتُ (Warsh 7:36) vs construct noun لَعْنَتَ (with sukun on ع).
    if (bareWord.endsWith('لعنت') && /ع\u064E[\u0640\u064B-\u065F]*ن\u064E[\u0640\u064B-\u065F]*ت/.test(rawToken)) {
      return false;
    }
  }
  return true;
}

function shouldDropDaggerAlif(bareToken: string, beforePlain: string, afterPlain: string): boolean {
  if (DEFECTIVE_DAGGER_WORDS.has(bareToken)) return true;
  for (const prefix of DEFECTIVE_DAGGER_SINGLE_PREFIXES) {
    if (bareToken.startsWith(prefix) && DEFECTIVE_DAGGER_WORDS.has(bareToken.slice(1))) {
      return true;
    }
  }
  // Specific common inflections (ذلكم/هؤلاء/الرحمن/لكن/الله/إله...)
  if (beforePlain.endsWith('ذ') && afterPlain.startsWith('لك')) return true;
  if (beforePlain.endsWith('ه') && (afterPlain.startsWith('ذا') || afterPlain.startsWith('ذه') || afterPlain.startsWith('ؤلا') || afterPlain.startsWith('ولا'))) return true;
  if (beforePlain.endsWith('رحم') && afterPlain.startsWith('ن')) return true;
  if (beforePlain.endsWith('ل') && afterPlain.startsWith('كن')) return true;
  if (beforePlain.endsWith('الل') || (beforePlain.endsWith('ل') && afterPlain.startsWith('ه'))) return true;
  return false;
}

function normalizeTokenIntoBuilder(
  rawText: string,
  tokStart: number,
  tokEnd: number,
  rules: OrthographicRulesConfig,
  compiledHamza: CompiledHamzaEquivalence,
  builder: OffsetProvenanceBuilder
): void {
  const tokenSlice = rawText.slice(tokStart, tokEnd);
  const bareToken = extractBareLetters(tokenSlice);
  const convertOpenTaa = isOpenTaaWord(bareToken, tokenSlice);
  const isDawudQueryDoubleWaw = DAWUD_DOUBLE_WAW_PATTERN.test(bareToken);

  const isBareUthmaniWawAlifTaa = UTHMANI_WAW_ALIF_TAA_PATTERN.test(bareToken);
  const isUthmaniRibaWord = UTHMANI_RIBA_PATTERN.test(bareToken);
  const isUthmaniSingleLamLayl = UTHMANI_SINGLE_LAM_LAYL_PATTERN.test(bareToken);

  let seenLetters = '';
  let lastEmittedLetter = '';
  let skippedFirstWawInDawud = false;
  let expandedLaylLam = false;
  let i = tokStart;

  const peekNonMarkIndex = (from: number): number => {
    let k = from;
    while (k < tokEnd && NON_MARK_SKIP_REGEX.test(rawText[k])) {
      k++;
    }
    return k;
  };

  /*
   * Branch Priority Order (strictly preserved per character scan):
   *  0. Control characters (\uFEFF, \u200E, \u200F, CONTROL_CHARS) -> dropped, span extended
   *  1. Waw ('و'): داوود double-waw collapse | و+\u0670 (صلوة/زكوة/ربوا) | bare و-ألف | composite و+\u0654/\u0655 -> ؤ
   *  2. Dagger Alif (\u0670): after ى/ے or defective words -> slot bitmask only; otherwise -> 'ا'
   *  3. Small high Yeh/Waw (\u06E6/\u06E5): trailing after ه or داوود -> span extended; otherwise -> ي/و
   *  4. Combining Hamza Above/Below (\u0654/\u0655): madda carrier + \u0670/'ا' -> آ/ا; otherwise preserved
   *  5. Harakat & Annotation Marks (HARAKAT_AND_MARKS) -> slot bitmask + span extended
   *  6. Alif variants (أ/إ/آ/ٱ) -> governed by compiledHamza/unifyAlef
   *  7. Standalone Hamza (ء) before madda carrier + \u0670/'ا' -> آ/ا; otherwise -> 'ء'
   *  8. Hamza seats (ؤ/ئ) -> preserved as-is for non-transitive hamza matcher
   *  9. Taa Marbuta (ة) & Uthmani word-final Open Taa (ت in OPEN_TAA_UTHMANI_BASES) -> ة/ه
   * 10. Warsh Yeh Barree (\u06D2), Plain Yaa (ي) (+ composite \u0654/\u0655 -> ئ), & Alif Maqsura (ى -> ى/ي)
   * 11. Uthmani single-lam definite "الليل" (ٱلَّيْلِ / اِ۬ليْلِ -> الليل)
   * 12. Remaining consonant / character -> emitted verbatim
   */
  while (i < tokEnd) {
    const ch = rawText[i];

    // 0. Control characters always dropped safely
    if (CONTROL_CHARS.has(ch) || ch === '\uFEFF' || ch === '\u200E' || ch === '\u200F') {
      builder.extendLastSpanEnd(i + 1);
      i++;
      continue;
    }

    // 1. Waw + Dagger Alif OR bare Uthmani Waw-Alif nouns (الصلوة -> الصلاة، الزكوة -> الزكاة، الربوا -> الربا)
    if (ch === 'و') {
      // Handle modern user spelling "داوود" -> "داود" in-place without corrupting offsetMap
      if (isDawudQueryDoubleWaw && !skippedFirstWawInDawud && seenLetters.endsWith('داو')) {
        skippedFirstWawInDawud = true;
        builder.extendLastSpanEnd(i + 1);
        i++;
        continue;
      }

      let k = i + 1;
      while (k < tokEnd && HARAKAT_RANGE_REGEX.test(rawText[k])) k++;
      if (k < tokEnd && rawText[k] === '\u0670') {
        let m = k + 1;
        while (m < tokEnd && HARAKAT_RANGE_REGEX.test(rawText[m])) m++;
        if (m < tokEnd && (rawText[m] === 'ة' || rawText[m] === 'ه')) {
          builder.append('ا', i, k + 1);
          seenLetters += 'ا';
          lastEmittedLetter = 'ا';
          i = k + 1;
          continue;
        }
        if (m < tokEnd && rawText[m] === 'ا' && isUthmaniRibaWord) {
          let n = m + 1;
          let extraMask = 0;
          while (n < tokEnd && RIBA_TRAILING_MARKS_REGEX.test(rawText[n])) {
            extraMask |= getDiacriticBitMask(rawText[n]);
            n++;
          }
          builder.append('ا', i, n, extraMask);
          seenLetters += 'ا';
          lastEmittedLetter = 'ا';
          i = n;
          continue;
        }
      }

      // Bare-letter user query without dagger alif (e.g. "الزكوة", "الصلوة", "الحيوة", "الربوا")
      if (isBareUthmaniWawAlifTaa && k < tokEnd && (rawText[k] === 'ة' || rawText[k] === 'ه')) {
        builder.append('ا', i, i + 1);
        seenLetters += 'ا';
        lastEmittedLetter = 'ا';
        i++;
        continue;
      }
      if (isUthmaniRibaWord && k < tokEnd && rawText[k] === 'ا') {
        let n = k + 1;
        let extraMask = 0;
        while (n < tokEnd && RIBA_TRAILING_MARKS_REGEX.test(rawText[n])) {
          extraMask |= getDiacriticBitMask(rawText[n]);
          n++;
        }
        builder.append('ا', i, n, extraMask);
        seenLetters += 'ا';
        lastEmittedLetter = 'ا';
        i = n;
        continue;
      }

      // Composite Madani/Warsh Waw + optional tatweel + ٔ/ٕ (e.g. اِ۬للُّؤْلُوِٕ -> ؤ)
      let kHamza = i + 1;
      while (kHamza < tokEnd && rawText[kHamza] === '\u0640') kHamza++;
      if (
        kHamza < tokEnd &&
        (rawText[kHamza] === '\u0654' || rawText[kHamza] === '\u0655')
      ) {
        builder.append('\u0624', i, kHamza + 1);
        seenLetters += '\u0624';
        lastEmittedLetter = '\u0624';
        i = kHamza + 1;
        continue;
      }
    }

    // 2. Dagger Alif (\u0670)
    if (ch === '\u0670') {
      if (lastEmittedLetter === 'ى' || rawText[i - 1] === 'ى' || rawText[i - 1] === '\u06D2') {
        builder.addLastSlotDiacritic(DIACRITIC_DAGGER_ALIF);
        builder.extendLastSpanEnd(i + 1);
        i++;
        continue;
      }
      const afterPlain = extractBareLetters(rawText.slice(i + 1, tokEnd));
      if (shouldDropDaggerAlif(bareToken, seenLetters, afterPlain)) {
        builder.addLastSlotDiacritic(DIACRITIC_DAGGER_ALIF);
        builder.extendLastSpanEnd(i + 1);
      } else {
        builder.append('ا', i, i + 1);
        seenLetters += 'ا';
        lastEmittedLetter = 'ا';
      }
      i++;
      continue;
    }

    // 3. Small high Yeh (\u06E6) and Small high Waw (\u06E5)
    if (ch === '\u06E6' || ch === '\u06E5') {
      const afterPlain = extractBareLetters(rawText.slice(i + 1, tokEnd));
      if (
        (seenLetters.endsWith('ه') || (ch === '\u06E5' && seenLetters.endsWith('م'))) &&
        afterPlain.length === 0
      ) {
        builder.extendLastSpanEnd(i + 1);
      } else if (ch === '\u06E5' && seenLetters.endsWith('داو')) {
        builder.extendLastSpanEnd(i + 1);
      } else {
        const mapped = ch === '\u06E6' ? 'ي' : 'و';
        builder.append(mapped, i, i + 1);
        seenLetters += mapped;
        lastEmittedLetter = mapped;
      }
      i++;
      continue;
    }

    // 4. Combining Hamza Above/Below (\u0654 / \u0655)
    if (ch === '\u0654' || ch === '\u0655') {
      // Merge into Madda Alef (آ / ا) ONLY when followed by Dagger Alif (\u0670) or by
      // Fatha/Maddah/Imala (\u064E/\u0653/\u06EA) + Alef (e.g. يَٰٓـَٔادَمُ، بِـَٔايَٰتِ، ٱلْـَٰٔنَ).
      // Bare \u0654 + ا (as in Warsh tanween-fath شَيْــٔاٗ) MUST preserve \u0654 + ا.
      if (ch === '\u0654') {
        let nextIdx = i + 1;
        let mergedMask = 0;
        let hasMaddaCarrierMark = false;
        while (nextIdx < tokEnd && MADDA_CARRIER_MARKS_REGEX.test(rawText[nextIdx])) {
          const mCh = rawText[nextIdx];
          if (mCh === '\u064E' || mCh === '\u0653' || mCh === '\u06EA') {
            hasMaddaCarrierMark = true;
          }
          mergedMask |= getDiacriticBitMask(mCh);
          nextIdx++;
        }
        if (
          nextIdx < tokEnd &&
          (rawText[nextIdx] === '\u0670' ||
            (rawText[nextIdx] === 'ا' && hasMaddaCarrierMark))
        ) {
          const emitted = rules.unifyAlef ? 'ا' : 'آ';
          builder.append(emitted, i, nextIdx + 1, mergedMask);
          seenLetters += 'ا';
          lastEmittedLetter = emitted;
          i = nextIdx + 1;
          continue;
        }
      }

      // Preserve distinct \u0654 and \u0655 symbols; equivalence & bridges are evaluated by compiledHamza
      builder.append(ch, i, i + 1);
      seenLetters += ch;
      lastEmittedLetter = ch;
      i++;
      continue;
    }

    // 5. Harakat & Annotation Marks (always record bitmask on slot while keeping base .text clean)
    if (HARAKAT_AND_MARKS.has(ch)) {
      let mask = getDiacriticBitMask(ch);
      // KFGQPC Warsh encodes iqlab tanween as single haraka + small high meem (\u06E2)
      // (e.g. عَلِيمُۢ، أَبَداَۢ، ءَايَٰتِۢ) rather than explicit double tanween + \u06E2.
      if (ch === '\u06E2' && i > tokStart) {
        const prev = rawText[i - 1];
        if (prev === '\u064F') mask |= DIACRITIC_TANWEEN_DAMM;
        else if (prev === '\u064E') mask |= DIACRITIC_TANWEEN_FATH;
        else if (prev === '\u0650') mask |= DIACRITIC_TANWEEN_KASR;
      }
      builder.addLastSlotDiacritic(mask);
      builder.extendLastSpanEnd(i + 1);
      i++;
      continue;
    }

    // 6. Alif variants (respecting alefHamzaPrecedence for أ / إ via compiledHamza)
    if (ch === 'أ' || ch === 'إ' || ch === 'آ' || ch === 'ٱ') {
      const emitted = isSymbolGovernedByAlef(ch, compiledHamza) ? 'ا' : ch;
      builder.append(emitted, i, i + 1);
      seenLetters += 'ا';
      lastEmittedLetter = emitted;
      i++;
      continue;
    }

    // 7. Standalone Hamza (ء) before Alef/Dagger-Alif in Uthmani Madda spellings (ءَادَمَ، ءَامَنُوا، ر۪ء۪ا -> آ / ا)
    if (ch === 'ء') {
      let nextIdx = i + 1;
      let mergedMask = 0;
      let hasMaddaCarrierMark = false;
      while (nextIdx < tokEnd && MADDA_CARRIER_MARKS_REGEX.test(rawText[nextIdx])) {
        const mCh = rawText[nextIdx];
        if (mCh === '\u064E' || mCh === '\u0653' || mCh === '\u06EA') {
          hasMaddaCarrierMark = true;
        }
        mergedMask |= getDiacriticBitMask(mCh);
        nextIdx++;
      }
      const isBareInternalAlif =
        nextIdx < tokEnd &&
        rawText[nextIdx] === 'ا' &&
        /[\u0621-\u064A\u0671\u06D2]/.test(rawText.slice(nextIdx + 1, tokEnd));
      if (
        nextIdx < tokEnd &&
        (rawText[nextIdx] === '\u0670' ||
          (rawText[nextIdx] === 'ا' && (hasMaddaCarrierMark || isBareInternalAlif)))
      ) {
        const emitted = rules.unifyAlef ? 'ا' : 'آ';
        builder.append(emitted, i, nextIdx + 1, mergedMask);
        seenLetters += 'ا';
        lastEmittedLetter = emitted;
        i = nextIdx + 1;
        continue;
      }
      builder.append('ء', i, i + 1);
      seenLetters += 'ء';
      lastEmittedLetter = 'ء';
      i++;
      continue;
    }

    // 8. Hamza seats (ؤ / ئ) — preserved in base normalized stream; matched non-transitively via compiledHamza
    if (ch === 'ؤ' || ch === 'ئ') {
      builder.append(ch, i, i + 1);
      seenLetters += ch;
      lastEmittedLetter = ch;
      i++;
      continue;
    }

    // 9. Taa Marbuta / Haa / Open-Taa Uthmani nouns
    if (ch === 'ة') {
      const emitted = rules.unifyTaaMarbutaAndHaa ? 'ه' : 'ة';
      builder.append(emitted, i, i + 1);
      seenLetters += 'ة';
      lastEmittedLetter = emitted;
      i++;
      continue;
    }
    if (ch === 'ت' && convertOpenTaa && peekNonMarkIndex(i + 1) >= tokEnd) {
      const emitted = rules.unifyTaaMarbutaAndHaa ? 'ه' : 'ة';
      builder.append(emitted, i, i + 1);
      seenLetters += 'ة';
      lastEmittedLetter = emitted;
      i++;
      continue;
    }

    // 10. Warsh Yeh Barree (\u06D2), Plain Yaa (ي), & Alif Maqsura (ى)
    if (ch === 'ي' || ch === '\u06D2') {
      // Composite Madani/Warsh bare ي/ے + optional tatweel + ٔ/ٕ encodes ئ
      // (e.g. يَسْتَهْزِےـُٔ, جِيـْٔنَا, شِيـْٔتُمْ, اِ۪مْرِےٕٖ, رِيـَٔآءَ)
      let kHamza = i + 1;
      while (kHamza < tokEnd && rawText[kHamza] === '\u0640') kHamza++;
      if (
        kHamza < tokEnd &&
        (rawText[kHamza] === '\u0654' || rawText[kHamza] === '\u0655')
      ) {
        builder.append('\u0626', i, kHamza + 1);
        seenLetters += '\u0626';
        lastEmittedLetter = '\u0626';
        i = kHamza + 1;
        continue;
      }
      builder.append('ي', i, i + 1);
      seenLetters += 'ي';
      lastEmittedLetter = 'ي';
      i++;
      continue;
    }
    if (ch === 'ى') {
      const emitted = rules.unifyAlifMaqsuraAndYaa ? 'ي' : 'ى';
      builder.append(emitted, i, i + 1);
      seenLetters += 'ى';
      lastEmittedLetter = emitted;
      i++;
      continue;
    }

    // 11. Uthmani single-lam definite "الليل" (ٱلَّيْلِ / اِ۬ليْلِ -> الليل)
    if (ch === 'ل' && isUthmaniSingleLamLayl && !expandedLaylLam && seenLetters.endsWith('ا')) {
      expandedLaylLam = true;
      builder.append('ل', i, i + 1);
      builder.append('ل', i, i + 1);
      seenLetters += 'لل';
      lastEmittedLetter = 'ل';
      i++;
      continue;
    }

    // 12. Any remaining consonant / character
    builder.append(ch, i, i + 1);
    seenLetters += ch;
    lastEmittedLetter = ch;
    i++;
  }
}

export function normalizeOrthographicText(
  rawText: string,
  rules: OrthographicRulesConfig = DEFAULT_ORTHOGRAPHIC_RULES
): NormalizedResult {
  if (!rawText) return { text: '', offsetMap: [], rawSpanEnds: [], slotDiacritics: [] };

  const resolvedRules = resolveOrthographicRules(rules);
  const compiledHamza = compileHamzaEquivalence(
    resolvedRules.hamzaConfig ?? STRICT_HAMZA_CONFIG,
    { unifyAlef: resolvedRules.unifyAlef }
  );

  const tokens = tokenizeAyah(rawText, 0, 0);
  const builder = new OffsetProvenanceBuilder();
  let emittedToken = false;

  for (const tok of tokens) {
    if (tok.type === 'control' || tok.type === 'standalone_mark') {
      continue;
    }
    if (emittedToken) {
      builder.append(' ', tok.startOffset, tok.startOffset);
    }
    normalizeTokenIntoBuilder(
      rawText,
      tok.startOffset,
      tok.endOffset,
      resolvedRules,
      compiledHamza,
      builder
    );
    emittedToken = true;
  }

  return builder.build();
}

const MATCH_ALPHABET: readonly string[] = [
  ...HAMZA_FORM_SYMBOLS,
  '\u0648', // و
  '\u064A', // ي
  '\u0627', // ا
  '\u0622', // آ
  '\u0671', // ٱ
];

function buildAllowedCharSetsForQuery(
  queryText: string,
  compiledHamza: CompiledHamzaEquivalence
): { hasVariantPos: boolean; allowedSets: Array<ReadonlySet<string> | null> } {
  let hasVariantPos = false;
  const allowedSets: Array<ReadonlySet<string> | null> = new Array(
    queryText.length
  ).fill(null);

  for (let k = 0; k < queryText.length; k++) {
    const qCh = queryText[k];
    if (
      qCh !== '\u0621' &&
      qCh !== '\u0623' &&
      qCh !== '\u0625' &&
      qCh !== '\u0624' &&
      qCh !== '\u0626' &&
      qCh !== '\u0654' &&
      qCh !== '\u0655' &&
      qCh !== '\u0648' &&
      qCh !== '\u064A' &&
      qCh !== '\u0627' &&
      qCh !== '\u0622' &&
      qCh !== '\u0671'
    ) {
      continue;
    }

    const candidates = new Set<string>([qCh]);
    for (const sym of MATCH_ALPHABET) {
      if (sym !== qCh && doSymbolsMatchUnderHamzaConfig(sym, qCh, compiledHamza)) {
        candidates.add(sym);
      }
    }
    if (candidates.size > 1) {
      hasVariantPos = true;
      allowedSets[k] = candidates;
    }
  }

  return { hasVariantPos, allowedSets };
}

export interface CompiledOrthographicQueryMatcher {
  queryText: string;
  querySlots: readonly number[] | undefined;
  wholeWordOnly: boolean;
  endsAtWordBoundary: boolean;
  checkWrittenDiacritics: boolean;
  hasVariantPos: boolean;
  allowedSets: Array<ReadonlySet<string> | null>;
  anchorPos: number;
}

export function createOrthographicQueryMatcher(
  normQuery: NormalizedResult,
  rules: OrthographicRulesConfig = DEFAULT_ORTHOGRAPHIC_RULES,
  options?: {
    wholeWordOnly?: boolean;
    endsAtWordBoundary?: boolean;
    checkWrittenDiacritics?: boolean;
    compiledHamza?: CompiledHamzaEquivalence;
  }
): CompiledOrthographicQueryMatcher {
  const resolvedRules = resolveOrthographicRules(rules);
  const wholeWordOnly =
    options?.wholeWordOnly ?? resolvedRules.matchScope === 'whole_word';
  const endsAtWordBoundary = !wholeWordOnly && Boolean(options?.endsAtWordBoundary);
  const checkWrittenDiacritics =
    options?.checkWrittenDiacritics ??
    (!resolvedRules.ignoreDiacriticsAndMarks &&
      hasExplicitWrittenDiacritics(normQuery.slotDiacritics));
  const compiledHamza =
    options?.compiledHamza ??
    compileHamzaEquivalence(resolvedRules.hamzaConfig ?? STRICT_HAMZA_CONFIG, {
      unifyAlef: resolvedRules.unifyAlef,
    });

  const { hasVariantPos, allowedSets } = buildAllowedCharSetsForQuery(
    normQuery.text,
    compiledHamza
  );

  let anchorPos = -1;
  if (hasVariantPos) {
    for (let k = 0; k < normQuery.text.length; k++) {
      if (allowedSets[k] === null) {
        anchorPos = k;
        break;
      }
    }
  }

  return {
    queryText: normQuery.text,
    querySlots: normQuery.slotDiacritics,
    wholeWordOnly,
    endsAtWordBoundary,
    checkWrittenDiacritics,
    hasVariantPos,
    allowedSets,
    anchorPos,
  };
}

export function findMatchesWithQueryMatcher(
  normTarget: NormalizedResult,
  matcher: CompiledOrthographicQueryMatcher
): Array<{ start: number; end: number }> {
  const targetText = normTarget.text;
  const queryText = matcher.queryText;
  const qLen = queryText.length;
  const tLen = targetText.length;
  if (qLen === 0 || qLen > tLen) return [];

  const {
    wholeWordOnly,
    endsAtWordBoundary,
    checkWrittenDiacritics,
    querySlots,
    hasVariantPos,
    allowedSets,
    anchorPos,
  } = matcher;
  const ranges: Array<{ start: number; end: number }> = [];

  if (!hasVariantPos) {
    let pos = 0;
    while (pos <= tLen - qLen) {
      const idx = targetText.indexOf(queryText, pos);
      if (idx === -1) break;

      const end = idx + qLen;
      if (wholeWordOnly) {
        const startOk = idx === 0 || targetText[idx - 1] === ' ';
        const endOk = end === tLen || targetText[end] === ' ';
        if (!startOk || !endOk) {
          pos = idx + 1;
          continue;
        }
      } else if (endsAtWordBoundary) {
        const endOk = end === tLen || targetText[end] === ' ';
        if (!endOk) {
          pos = idx + 1;
          continue;
        }
      }

      if (
        checkWrittenDiacritics &&
        !matchSlotDiacritics(normTarget.slotDiacritics, querySlots, idx, targetText)
      ) {
        pos = idx + 1;
        continue;
      }

      ranges.push({ start: idx, end });
      pos = end;
    }
    return ranges;
  }

  const firstSet = allowedSets[0];
  let pos = 0;
  while (pos <= tLen - qLen) {
    let idx = -1;
    if (anchorPos >= 0) {
      const hit = targetText.indexOf(queryText[anchorPos], pos + anchorPos);
      if (hit === -1) break;
      idx = hit - anchorPos;
      if (idx + qLen > tLen) break;
    } else {
      let scan = pos;
      while (scan <= tLen - qLen && !firstSet!.has(targetText[scan])) {
        scan++;
      }
      if (scan > tLen - qLen) break;
      idx = scan;
    }

    const end = idx + qLen;
    if (wholeWordOnly) {
      const startOk = idx === 0 || targetText[idx - 1] === ' ';
      const endOk = end === tLen || targetText[end] === ' ';
      if (!startOk || !endOk) {
        pos = idx + 1;
        continue;
      }
    } else if (endsAtWordBoundary) {
      const endOk = end === tLen || targetText[end] === ' ';
      if (!endOk) {
        pos = idx + 1;
        continue;
      }
    }

    let matched = true;
    for (let k = 0; k < qLen; k++) {
      if (k === anchorPos) continue;
      const tCh = targetText[idx + k];
      const set = allowedSets[k];
      if (set === null) {
        if (tCh !== queryText[k]) {
          matched = false;
          break;
        }
      } else if (!set.has(tCh)) {
        matched = false;
        break;
      }
    }

    if (!matched) {
      pos = idx + 1;
      continue;
    }

    if (
      checkWrittenDiacritics &&
      !matchSlotDiacritics(normTarget.slotDiacritics, querySlots, idx, targetText)
    ) {
      pos = idx + 1;
      continue;
    }

    ranges.push({ start: idx, end });
    pos = end;
  }

  return ranges;
}

export function findNormalizedOrthographicMatches(
  normTarget: NormalizedResult,
  normQuery: NormalizedResult,
  rules: OrthographicRulesConfig = DEFAULT_ORTHOGRAPHIC_RULES,
  options?: {
    wholeWordOnly?: boolean;
    endsAtWordBoundary?: boolean;
    checkWrittenDiacritics?: boolean;
    compiledHamza?: CompiledHamzaEquivalence;
  }
): Array<{ start: number; end: number }> {
  const matcher = createOrthographicQueryMatcher(normQuery, rules, options);
  return findMatchesWithQueryMatcher(normTarget, matcher);
}

export function doNormalizedTextsMatch(
  targetText: string,
  queryText: string,
  rules: OrthographicRulesConfig = DEFAULT_ORTHOGRAPHIC_RULES,
  options?: {
    wholeWordOnly?: boolean;
    endsAtWordBoundary?: boolean;
    checkDiacritics?: boolean;
    requireFullLength?: boolean;
  }
): boolean {
  const resolved = resolveOrthographicRules(rules);
  const normTarget = normalizeOrthographicText(targetText, resolved);
  const normQuery = normalizeOrthographicText(queryText, resolved);
  if (!normQuery.text || !normTarget.text) return false;
  if (options?.requireFullLength && normTarget.text.length !== normQuery.text.length) {
    return false;
  }
  const checkWrittenDiacritics =
    options?.checkDiacritics === false
      ? false
      : !resolved.ignoreDiacriticsAndMarks &&
        hasExplicitWrittenDiacritics(normQuery.slotDiacritics);
  const wholeWordOnly =
    options?.requireFullLength ||
    (options?.wholeWordOnly ?? resolved.matchScope === 'whole_word');
  const endsAtWordBoundary = !wholeWordOnly && Boolean(options?.endsAtWordBoundary);
  return (
    findNormalizedOrthographicMatches(normTarget, normQuery, resolved, {
      wholeWordOnly,
      endsAtWordBoundary,
      checkWrittenDiacritics,
    }).length > 0
  );
}

