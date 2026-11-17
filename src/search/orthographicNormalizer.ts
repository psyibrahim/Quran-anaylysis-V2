/**
 * Rule-Driven Orthographic Normalizer
 * - Processes each isolated word token independently (zero cross-word leakage)
 * - Maps every normalized char directly to raw UTF-16 [start, end) spans in a single pass
 * - Never mutates text after offsetMap construction
 */

import { NormalizedResult, OrthographicRulesConfig } from './types';
import { OffsetProvenanceBuilder } from './offsetMapping';
import { DEFAULT_ORTHOGRAPHIC_RULES } from './presetsStorage';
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
  targetStart: number
): boolean {
  if (!querySlots || querySlots.length === 0) return true;
  if (!targetSlots || targetStart + querySlots.length > targetSlots.length) return false;
  for (let k = 0; k < querySlots.length; k++) {
    const qMask = querySlots[k];
    if (qMask !== 0 && (targetSlots[targetStart + k] & qMask) !== qMask) {
      return false;
    }
  }
  return true;
}

const HARAKAT_AND_MARKS = new Set<string>([
  '\u064B', '\u064C', '\u064D', '\u064E', '\u064F', '\u0650', '\u0651', '\u0652',
  '\u0653', '\u0656', '\u0657', '\u0658', '\u065E',
  '\u06D6', '\u06D7', '\u06D8', '\u06D9', '\u06DA', '\u06DB', '\u06DC',
  '\u06DE', '\u06DF', '\u06E0', '\u06E2', '\u06E3', '\u06E7', '\u06E8',
  '\u06E9', '\u06EA', '\u06EB', '\u06EC', '\u06ED', '\u0640',
  '\uFEFF', '\u200E', '\u200F',
]);

const OPEN_TAA_UTHMANI_BASES = new Set<string>([
  'رحمت', 'نعمت', 'امرأت', 'امرات', 'سنت', 'لعنت', 'فطرت',
  'شجرت', 'قرت', 'جنت', 'معصيت', 'كلمت', 'ابنت', 'بقيت',
]);

const DEFECTIVE_DAGGER_WORDS = new Set<string>([
  'ذلك', 'كذلك', 'ذلكم', 'ذلكما', 'ذلكن',
  'هذا', 'هذه', 'هذان', 'هذين', 'هؤلاء', 'هاؤلاء', 'ههنا',
  'الرحمن', 'رحمن', 'بالرحمن', 'للرحمن', 'والرحمن',
  'لكن', 'ولكن', 'لكنا', 'لكنه', 'لكنهم', 'لكنكم',
  'الله', 'لله', 'والله', 'بالله', 'تالله', 'ولله', 'فالله', 'فلله', 'اللهم', 'ابالله', 'وبالله', 'وتالله', 'فبالله',
  'اله', 'إله', 'لاله', 'لإله', 'باله', 'بإله', 'الاله', 'الإله', 'إلهكم', 'إلههم', 'إلهنا', 'إلهي',
  'طه', 'يس',
]);

function extractBareLetters(token: string): string {
  let out = '';
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (/[\u0621-\u064A\u0671]/.test(ch)) {
      out += ch === '\u0671' ? 'ا' : ch;
    } else if (ch === '\u06D2') {
      out += 'ي';
    }
  }
  return out.replace(/[أإآ]/g, 'ا');
}

function isOpenTaaWord(bareWord: string): boolean {
  if (OPEN_TAA_UTHMANI_BASES.has(bareWord)) return true;
  for (const prefix of ['و', 'ف', 'ب', 'ل', 'ال', 'وال', 'فال', 'بال', 'لل']) {
    if (bareWord.startsWith(prefix) && OPEN_TAA_UTHMANI_BASES.has(bareWord.slice(prefix.length))) {
      return true;
    }
  }
  return false;
}

function shouldDropDaggerAlif(bareToken: string, beforePlain: string, afterPlain: string): boolean {
  if (DEFECTIVE_DAGGER_WORDS.has(bareToken)) return true;
  for (const prefix of ['و', 'ف', 'ب', 'ل', 'ك']) {
    if (bareToken.startsWith(prefix) && DEFECTIVE_DAGGER_WORDS.has(bareToken.slice(1))) {
      return true;
    }
  }
  // Specific common inflections (ذلكم/هؤلاء/الرحمن/إله...)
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
  builder: OffsetProvenanceBuilder
): void {
  const tokenSlice = rawText.slice(tokStart, tokEnd);
  const bareToken = extractBareLetters(tokenSlice);
  const convertOpenTaa = isOpenTaaWord(bareToken);
  const isDawudQueryDoubleWaw = /(^|[وفبل])داوود$/.test(bareToken);

  const isBareUthmaniWawAlifTaa =
    /^(?:[وفبلك]?(?:ال)?)?(?:صلو|زكو|حيو|مشكو|نجو|غدو|منو)[ةه]$/.test(bareToken);
  const isUthmaniRibaWord =
    /^(?:[وفبلك]?ال)?ربوا$/.test(bareToken);
  const isUthmaniSingleLamLayl =
    /^(?:[وفب]?(?:[بلك])?)?اليل$/.test(bareToken);

  let seenLetters = '';
  let lastEmittedLetter = '';
  let lastConsumedVowel = '';
  let skippedFirstWawInDawud = false;
  let expandedLaylLam = false;
  let i = tokStart;

  const peekNonMarkIndex = (from: number): number => {
    let k = from;
    while (k < tokEnd && /[\u0640\u064B-\u0653\u0656-\u065F\u06D6-\u06ED]/.test(rawText[k])) {
      k++;
    }
    return k;
  };

  while (i < tokEnd) {
    const ch = rawText[i];

    // Control characters always dropped safely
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
      while (k < tokEnd && /[\u064B-\u065F]/.test(rawText[k])) k++;
      if (k < tokEnd && rawText[k] === '\u0670') {
        let m = k + 1;
        while (m < tokEnd && /[\u064B-\u065F]/.test(rawText[m])) m++;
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
          while (n < tokEnd && /[\u06DF\u064B-\u065F]/.test(rawText[n])) {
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
        while (n < tokEnd && /[\u06DF\u064B-\u065F]/.test(rawText[n])) {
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
      if (seenLetters.endsWith('ه') && afterPlain.length === 0) {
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
      // Check if followed by Alef or Dagger Alif (e.g. يَٰٓـَٔادَمُ، بِـَٔايَٰتِ، ٱلْـَٰٔنَ -> آ / ا), excluding tanween (\u064B-\u064D)
      if (ch === '\u0654') {
        let nextIdx = i + 1;
        let mergedMask = 0;
        while (nextIdx < tokEnd && /[\u064E-\u0653]/.test(rawText[nextIdx])) {
          mergedMask |= getDiacriticBitMask(rawText[nextIdx]);
          nextIdx++;
        }
        if (nextIdx < tokEnd && (rawText[nextIdx] === 'ا' || rawText[nextIdx] === '\u0670')) {
          const emitted = rules.unifyAlef ? 'ا' : 'آ';
          builder.append(emitted, i, nextIdx + 1, mergedMask);
          seenLetters += 'ا';
          lastEmittedLetter = emitted;
          i = nextIdx + 1;
          continue;
        }
      }

      if (rules.unifyHamzaSeats) {
        if (lastEmittedLetter === 'ي' || lastEmittedLetter === 'و') {
          // Carrier letter already emitted (e.g. Warsh يَسْتَهْزِےـُٔ -> يستهزي، فِيـَٔةٗ -> فية)
          builder.extendLastSpanEnd(i + 1);
        } else if (lastConsumedVowel === '\u0650') {
          builder.append('ي', i, i + 1);
          seenLetters += 'ي';
          lastEmittedLetter = 'ي';
        } else if (lastConsumedVowel === '\u064F') {
          builder.append('و', i, i + 1);
          seenLetters += 'و';
          lastEmittedLetter = 'و';
        } else {
          const emitted = rules.unifyAlef ? 'ا' : 'أ';
          builder.append(emitted, i, i + 1);
          seenLetters += 'ا';
          lastEmittedLetter = emitted;
        }
      } else {
        builder.append('ء', i, i + 1);
        seenLetters += 'ء';
        lastEmittedLetter = 'ء';
      }
      i++;
      continue;
    }

    // 5. Harakat & Annotation Marks (always record bitmask on slot while keeping base .text clean)
    if (HARAKAT_AND_MARKS.has(ch)) {
      if (ch === '\u064E' || ch === '\u064F' || ch === '\u0650') {
        lastConsumedVowel = ch;
      }
      builder.addLastSlotDiacritic(getDiacriticBitMask(ch));
      builder.extendLastSpanEnd(i + 1);
      i++;
      continue;
    }

    // 6. Alif variants
    if (ch === 'أ' || ch === 'إ' || ch === 'آ' || ch === 'ٱ') {
      const emitted = rules.unifyAlef ? 'ا' : ch;
      builder.append(emitted, i, i + 1);
      seenLetters += 'ا';
      lastEmittedLetter = emitted;
      i++;
      continue;
    }

    // 7. Standalone Hamza (ء) before Alef/Dagger-Alif in Uthmani Madda spellings (ءَادَمَ، ءَامَنُوا، ٱلْءَاخِرَةِ، ٱلْقُرْءَانُ -> آ / ا)
    if (ch === 'ء') {
      let nextIdx = i + 1;
      let mergedMask = 0;
      while (nextIdx < tokEnd && /[\u064E-\u0653]/.test(rawText[nextIdx])) {
        mergedMask |= getDiacriticBitMask(rawText[nextIdx]);
        nextIdx++;
      }
      if (nextIdx < tokEnd && (rawText[nextIdx] === 'ا' || rawText[nextIdx] === '\u0670')) {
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

    // 8. Hamza seats (ؤ / ئ)
    if (ch === 'ؤ') {
      const emitted = rules.unifyHamzaSeats ? 'و' : 'ؤ';
      builder.append(emitted, i, i + 1);
      seenLetters += emitted;
      lastEmittedLetter = emitted;
      i++;
      continue;
    }
    if (ch === 'ئ') {
      const emitted = rules.unifyHamzaSeats ? 'ي' : 'ئ';
      builder.append(emitted, i, i + 1);
      seenLetters += emitted;
      lastEmittedLetter = emitted;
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

    // 10. Warsh Yeh Barree (\u06D2) & Alif Maqsura (ى)
    if (ch === '\u06D2') {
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
    normalizeTokenIntoBuilder(rawText, tok.startOffset, tok.endOffset, rules, builder);
    emittedToken = true;
  }

  return builder.build();
}
