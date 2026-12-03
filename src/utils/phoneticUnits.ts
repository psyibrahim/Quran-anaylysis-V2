/**
 * phoneticUnits.ts
 * المرحلة الأولى: محرك مستقل لتفكيك الوحدات الصوتية القرآنية من النص العثماني المضبوط.
 *
 * المبادئ المنهجية المعتمدة:
 * 1. الاستقلال التام عن plainCounts و letterStats و statisticalStandardsEngine.
 * 2. الحرف المشدد يمثل وحدتين صوتيتين (ساكناً فمتحركاً) مع حفظ ارتباطهما بأصل حرفي واحد.
 * 3. همزة الوصل تُحلل سياقياً: منطوقة عند الابتداء، ساقطة عند الوصل.
 * 4. الصوامت والصوائت القصيرة والطويلة تصنيفات مستقلة دون عدّ مزدوج للحركة المجانسة أو الخنجرية.
 * 5. الخيشوم والغنة مؤشر متداخل غير حصري، ولا يقتطع النون والميم من مخارجيهما الأصليين.
 * 6. الوقف والوصل وضعان صريحان للتحليل، وليس افتراضاً ثابتاً داخل المحرك.
 * 7. الواو والياء اللينتان تحصلان على تصنيف مستقل (leen) دون فرض مخرج عام غير محسوم.
 * 8. الحروف المقطعة مستثناة من الإحصاء الأساسي مع الاحتفاظ بها للتحليل المستقبلي المستقل.
 * 9. الدعم الحالي مقصور على رواية حفص عن عاصم؛ ولا تُطبَّق قواعد حفص على ورش.
 * 10. الحالات غير القابلة للحسم من النص والسياق المتاح تُعاد صراحةً كـ unresolved دون تخمين صامت.
 */

import type { MushafType, QuranAyah } from '../types';

// ============================================================================
// 1. TYPES & DATA MODEL
// ============================================================================

export type PhoneticRiwayah = 'hafs' | 'warsh' | MushafType | 'unspecified' | (string & {});
export type PhoneticPauseMode = 'wasl' | 'waqf';
export type PhoneticStartMode = 'wasl' | 'ibtida';

export type PhoneticUnitKind =
  | 'consonant'
  | 'long_vowel'
  | 'short_vowel'
  | 'leen'
  | 'hamzat_wasl'
  | 'silent'
  | 'unresolved'
  | 'excluded';

export type GeminationRole = 'none' | 'first_sakin' | 'second_mutaharrik';

export type PhoneticOriginKind =
  // Consonants
  | 'base_consonant'
  | 'hamza_standalone'
  | 'hamza_on_chair'
  | 'hamza_combining'
  | 'geminated_consonant'
  | 'taa_marbuta_wasl'
  | 'taa_marbuta_waqf'
  | 'sad_as_seen'
  | 'small_noon'
  | 'small_yaa_consonant'
  | 'tanween_izhar'
  | 'tanween_iltiqa_sakinayn'
  // Long vowels
  | 'madd_alif'
  | 'madd_alif_dagger'
  | 'madd_alif_maqsura'
  | 'madd_waw'
  | 'madd_yaa'
  | 'madd_yaa_maqsura'
  | 'madd_small_waw'
  | 'madd_small_yaa'
  | 'madd_iwad_waqf'
  | 'sifr_mustateel_waqf'
  // Short vowels
  | 'short_fathah'
  | 'short_dammah'
  | 'short_kasrah'
  | 'shortened_before_wasl'
  | 'iltiqa_sakinayn_kasrah'
  | 'tanween_short_vowel'
  // Leen
  | 'leen_waw'
  | 'leen_yaa'
  // Hamzat wasl
  | 'hamzat_wasl_ibtida'
  | 'hamzat_wasl_wasl'
  // Silent / rule-governed dropped
  | 'sifr_mustadir'
  | 'sifr_mustateel_wasl'
  | 'total_idgham_into_next_shaddah'
  | 'silah_dropped_in_waqf'
  | 'short_vowel_dropped_in_waqf'
  | 'tanween_dropped_in_waqf'
  | 'tanween_idgham_total'
  | 'tanween_fath_alif_seat_in_wasl'
  | 'madd_dropped_before_wasl'
  // Unresolved (requires scholarly or reading-level policy)
  | 'tanween_ikhfa'
  | 'tanween_iqlab'
  | 'tanween_idgham_naqis'
  | 'tanween_end_without_context'
  | 'noon_ikhfa'
  | 'noon_iqlab'
  | 'noon_idgham_naqis'
  | 'idgham_naqis_ta_taa'
  | 'imalah_kubra'
  | 'ishmam_rawm'
  | 'tasheel_hamza'
  | 'sad_seen_dual_reading'
  | 'bare_letter_unclassified'
  | 'unrecognized_orthographic_unit'
  // Excluded
  | 'muqattaat_opening';

export type GhunnahOverlapSource =
  | 'none'
  | 'noon_inherent'
  | 'meem_inherent'
  | 'noon_mushaddadah'
  | 'meem_mushaddadah'
  | 'noon_sakinah_izhar'
  | 'noon_sakinah_ikhfa'
  | 'noon_sakinah_iqlab'
  | 'noon_sakinah_idgham_ghunnah'
  | 'meem_sakinah_izhar'
  | 'meem_sakinah_ikhfa'
  | 'meem_sakinah_idgham'
  | 'tanween_izhar'
  | 'tanween_ikhfa'
  | 'tanween_iqlab'
  | 'tanween_idgham_ghunnah';

export interface NasalOverlayInfo {
  hasKhayshoomOverlap: boolean;
  ghunnahSource: GhunnahOverlapSource;
}

export interface PhoneticUnitAnalysisOptions {
  riwayah: PhoneticRiwayah;
  pauseMode: PhoneticPauseMode;
  startMode: PhoneticStartMode;
  surahNumber?: number;
  verseNumber?: number;
  excludeMuqattaat?: boolean;
}

export interface PhoneticUnitPosition {
  surahNumber?: number;
  verseNumber?: number;
  wordIndex: number;
  wordText: string;
  slotIndex: number;
  isAyahStart: boolean;
  isAyahEnd: boolean;
  utteranceWordRole: 'initial' | 'medial' | 'final' | 'single';
}

export interface PhoneticUnit {
  id: string;
  kind: PhoneticUnitKind;
  /** الصيغة الصوتية المستنتجة، أو null في حالات الصمت/الإسقاط/الاستثناء/عدم الحسم */
  phoneme: string | null;
  /** الحرف الأساسي في الرسم العثماني */
  orthographicBase: string;
  /** الكرسي الكتابي عند فصله عن الصوت (مثل كرسي الهمزة أ/إ/ؤ/ئ/ـ أو واو الصَّلَوٰة أو ياء عَلَىٰ) */
  orthographicCarrier?: string;
  /** الشريحة النصية الأصلية مع ضبطها */
  rawSegment: string;
  /** العلامات الأصلية المرتبطة بهذه الوحدة */
  originalMarks: string[];
  origin: PhoneticOriginKind;
  /** هل تتحقق هذه الوحدة صوتياً في السياق الحالي؟ */
  isRealized: boolean;
  /** ربط وحدتي الحرف المشدد بأصل حرفي واحد */
  sourceLetterIndex: number;
  geminationGroupId?: string;
  geminationRole: GeminationRole;
  position: PhoneticUnitPosition;
  appliedContext: {
    riwayah: 'hafs';
    pauseMode: PhoneticPauseMode;
    startMode: PhoneticStartMode;
  };
  /** مؤشر الخيشوم والغنة المتداخل غير الحصري (لا يقتطع الحرف ولا يزيد عدد الحروف) */
  nasalOverlay: NasalOverlayInfo;
  reason?: string;
}

export interface PhoneticRiwayahSupport {
  supported: boolean;
  riwayah: 'hafs' | 'warsh' | 'unspecified' | string;
  labelArabic: string;
  reason?: string;
}

export interface PhoneticReasonBreakdown {
  origin: PhoneticOriginKind;
  reason: string;
  count: number;
  samples: string[];
}

export interface PhoneticUnitBreakdown {
  totalUnitsEmitted: number;
  realizedUnitsCount: number;
  byKind: {
    consonant: number;
    long_vowel: number;
    short_vowel: number;
    leen: number;
    hamzat_wasl_realized: number;
    hamzat_wasl_dropped: number;
    silent: number;
    unresolved: number;
    excluded: number;
  };
  consonantCounts: Record<string, number>;
  longVowelCounts: Record<'ا' | 'و' | 'ي', number>;
  shortVowelCounts: Record<'َ' | 'ُ' | 'ِ', number>;
  leenCounts: Record<'و' | 'ي', number>;
  geminatedSourceLettersCount: number;
  khayshoomOverlapCount: number;
  unresolvedBreakdown: PhoneticReasonBreakdown[];
  excludedBreakdown: PhoneticReasonBreakdown[];
}

export interface PhoneticAnalysisResult {
  isSupported: boolean;
  unsupportedReason?: string;
  appliedContext: {
    riwayah: string;
    pauseMode: PhoneticPauseMode;
    startMode: PhoneticStartMode;
    excludeMuqattaat: boolean;
  };
  surahNumber?: number;
  verseNumber?: number;
  totalWordsProcessed: number;
  ignoredEditorialMarksCount: number;
  units: PhoneticUnit[];
  summary: PhoneticUnitBreakdown;
}

// ============================================================================
// 2. UNICODE CONSTANTS & HAFS INVENTORIES
// ============================================================================

const FATHATAN = '\u064B';
const DAMMATAN = '\u064C';
const KASRATAN = '\u064D';
const FATHAH = '\u064E';
const DAMMAH = '\u064F';
const KASRAH = '\u0650';
const SHADDAH = '\u0651';
const SUKUN = '\u0652';
const MADDAH = '\u0653';
const HAMZA_ABOVE = '\u0654';
const HAMZA_BELOW = '\u0655';
const INVERTED_DAMMATAN = '\u065E';
const DAGGER_ALIF = '\u0670';
const ALIF_WASL = '\u0671';
const TATWEEL = '\u0640';

const WAQF_AND_STRUCTURAL_RE = /[\uFEFF\u06D6-\u06DB\u06DE\u06E9]/g;
const WAQF_STANDALONE_TOKEN_RE = /^[\uFEFF\u06D6-\u06DC\u06DE\u06E9]+$/;
const SEEN_ABOVE = '\u06DC'; // صۜ أو سكتة
const SIFR_MUSTADIR = '\u06DF';
const SIFR_MUSTATEEL = '\u06E0';
const SUKUN_QURANIC = '\u06E1';
const IQLAB_MEEM_TOP = '\u06E2';
const SEEN_BELOW = '\u06E3'; // صۣ (52:37)
const SMALL_WAW = '\u06E5';
const SMALL_YAA = '\u06E6';
const SMALL_NOON = '\u06E8'; // نۨ (21:88)
const IMALAH_MARK = '\u06EA'; // مَجْر۪ىٰهَا (11:41)
const ISHMAM_MARK = '\u06EB'; // تَأْمَ۫نَّا (12:11)
const TASHEEL_MARK = '\u06EC'; // ءَا۬عْجَمِىٌّۭ (41:44)
const IQLAB_MEEM_BOTTOM = '\u06ED';

const STANDARD_CONSONANT_LETTERS = new Set([
  'ء', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش',
  'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه',
  'و', 'ي', 'ة', 'ى'
]);

const HAMZA_CHAIR_LETTERS = new Set(['أ', 'إ', 'ؤ', 'ئ']);
const IZHAR_HALQI_LETTERS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ', 'ه', 'ع', 'ح', 'غ', 'خ']);
const IDGHAM_NO_GHUNNAH_LETTERS = new Set(['ل', 'ر']);
const IDGHAM_NAQIS_LETTERS = new Set(['ي', 'و']);
const IDGHAM_KAMIL_GHUNNAH_LETTERS = new Set(['ن', 'م']);
const IKHFA_HAQIQI_LETTERS = new Set([
  'ص', 'ذ', 'ث', 'ك', 'ج', 'ش', 'ق', 'س', 'د', 'ط', 'ز', 'ف', 'ت', 'ض', 'ظ'
]);

const MUQATTAAT_SURAH_EXPECTATIONS: Record<number, Array<{ skeleton: string; verseNumbers: number[]; wordIndices: number[] }>> = {
  2: [{ skeleton: 'الم', verseNumbers: [1], wordIndices: [0] }],
  3: [{ skeleton: 'الم', verseNumbers: [1], wordIndices: [0] }],
  7: [{ skeleton: 'المص', verseNumbers: [1], wordIndices: [0] }],
  10: [{ skeleton: 'الر', verseNumbers: [1], wordIndices: [0] }],
  11: [{ skeleton: 'الر', verseNumbers: [1], wordIndices: [0] }],
  12: [{ skeleton: 'الر', verseNumbers: [1], wordIndices: [0] }],
  13: [{ skeleton: 'المر', verseNumbers: [1], wordIndices: [0] }],
  14: [{ skeleton: 'الر', verseNumbers: [1], wordIndices: [0] }],
  15: [{ skeleton: 'الر', verseNumbers: [1], wordIndices: [0] }],
  19: [{ skeleton: 'كهيعص', verseNumbers: [1], wordIndices: [0] }],
  20: [{ skeleton: 'طه', verseNumbers: [1], wordIndices: [0] }],
  26: [{ skeleton: 'طسم', verseNumbers: [1], wordIndices: [0] }],
  27: [{ skeleton: 'طس', verseNumbers: [1], wordIndices: [0] }],
  28: [{ skeleton: 'طسم', verseNumbers: [1], wordIndices: [0] }],
  29: [{ skeleton: 'الم', verseNumbers: [1], wordIndices: [0] }],
  30: [{ skeleton: 'الم', verseNumbers: [1], wordIndices: [0] }],
  31: [{ skeleton: 'الم', verseNumbers: [1], wordIndices: [0] }],
  32: [{ skeleton: 'الم', verseNumbers: [1], wordIndices: [0] }],
  36: [{ skeleton: 'يس', verseNumbers: [1], wordIndices: [0] }],
  38: [{ skeleton: 'ص', verseNumbers: [1], wordIndices: [0] }],
  40: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  41: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  42: [
    { skeleton: 'حم', verseNumbers: [1], wordIndices: [0] },
    { skeleton: 'عسق', verseNumbers: [2], wordIndices: [0] }
  ],
  43: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  44: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  45: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  46: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  50: [{ skeleton: 'ق', verseNumbers: [1], wordIndices: [0] }],
  68: [{ skeleton: 'ن', verseNumbers: [1], wordIndices: [0] }]
};

export function checkPhoneticUnitRiwayahSupport(
  input?: PhoneticRiwayah | null
): PhoneticRiwayahSupport {
  if (typeof input !== 'string') {
    return {
      supported: false,
      riwayah: 'unspecified',
      labelArabic: 'غير محددة',
      reason: 'يشترط تمرير هوية الرواية صراحةً؛ الرواية المدعومة حالياً هي حفص عن عاصم فقط.'
    };
  }
  const normalized = input.trim().toLowerCase();
  if (!normalized || normalized === 'unspecified') {
    return {
      supported: false,
      riwayah: 'unspecified',
      labelArabic: 'غير محددة',
      reason: 'هوية الرواية غير محددة؛ لا تُطبَّق قواعد حفص دون تحديد صريح للرواية.'
    };
  }
  if (normalized === 'hafs' || normalized === 'kufi') {
    return {
      supported: true,
      riwayah: 'hafs',
      labelArabic: 'حفص عن عاصم (الكوفي)'
    };
  }
  if (normalized === 'warsh' || normalized === 'madani') {
    return {
      supported: false,
      riwayah: 'warsh',
      labelArabic: 'ورش عن نافع (المدني)',
      reason:
        'المرحلة الأولى من محرك الوحدات الصوتية مضبوطة ومختبرة على رواية حفص عن عاصم فقط، ولا تدعم رواية ورش (كالنقل والإبدال وتقليل ذوات الياء وترميز همزة الوصل المدني)؛ لذا أُوقف التحليل منعاً لتطبيق قواعد حفص على نص ورش.'
    };
  }
  return {
    supported: false,
    riwayah: normalized,
    labelArabic: String(input),
    reason: `الرواية (${input}) غير مدعومة حالياً في المرحلة الأولى لمحرك الوحدات الصوتية (المدعوم حالياً: حفص عن عاصم فقط).`
  };
}

// ============================================================================
// 3. INTERNAL ORTHOGRAPHIC SLOT PARSER
// ============================================================================

interface RawSlot {
  slotIndex: number;
  base: string;
  marks: string[];
  rawSegment: string;
  isCombiningHamzaSlot?: boolean;
  isSmallNoonSlot?: boolean;
  isSmallWawSlot?: boolean;
  isSmallYaaSlot?: boolean;
  trailingSeenAbove?: boolean;
}

function isDiacriticChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x064b && code <= 0x065f) ||
    code === 0x0670 ||
    (code >= 0x06d6 && code <= 0x06ed)
  );
}

function isMuqattaatWord(
  surahNumber: number | undefined,
  verseNumber: number | undefined,
  wordIndex: number,
  cleanWord: string
): boolean {
  if (!surahNumber || !verseNumber) return false;
  const expectations = MUQATTAAT_SURAH_EXPECTATIONS[surahNumber];
  if (!expectations) return false;
  const skeleton = cleanWord
    .replace(/[\uFEFF\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإٱ]/g, 'ا')
    .trim();
  return expectations.some(
    exp =>
      exp.skeleton === skeleton &&
      exp.verseNumbers.includes(verseNumber) &&
      exp.wordIndices.includes(wordIndex)
  );
}

function splitWordIntoSlots(cleanWord: string): RawSlot[] {
  const chars = Array.from(cleanWord);
  const slots: RawSlot[] = [];

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (isDiacriticChar(ch)) {
      continue;
    }

    const baseStart = i;
    const baseMarks: string[] = [];
    let j = i + 1;

    while (j < chars.length && isDiacriticChar(chars[j])) {
      const m = chars[j];
      // 1) النون الصغيرة (ۨ) وحدة صامتة مستقلة
      if (m === SMALL_NOON) {
        if (baseStart < j) {
          slots.push({
            slotIndex: slots.length,
            base: ch,
            marks: [...baseMarks],
            rawSegment: chars.slice(baseStart, j).join('')
          });
        }
        slots.push({
          slotIndex: slots.length,
          base: 'ن',
          marks: [SMALL_NOON],
          rawSegment: SMALL_NOON,
          isSmallNoonSlot: true
        });
        j++;
        // بعد نۨ لا توجد عادة حركات لها ولكن نكمل لو وجد شيء غير عادي
        i = j - 1;
        baseMarks.length = 0;
        break;
      }

      // 2) الهمزة التركيبية فوق الحرف السابق (مثل 2:72 فَٱدَّٰرَْٰٔتُمْ) بدون كشيدة (ـ)
      if ((m === HAMZA_ABOVE || m === HAMZA_BELOW) && ch !== TATWEEL) {
        // أغلق الحرف السابق أولاً بما جمع من علامات قبله
        slots.push({
          slotIndex: slots.length,
          base: ch,
          marks: [...baseMarks],
          rawSegment: chars.slice(baseStart, j).join('')
        });
        const hamzaMarks = [m];
        let k = j + 1;
        while (k < chars.length && isDiacriticChar(chars[k]) && chars[k] !== SMALL_NOON && chars[k] !== SMALL_WAW && chars[k] !== SMALL_YAA) {
          hamzaMarks.push(chars[k]);
          k++;
        }
        slots.push({
          slotIndex: slots.length,
          base: 'ء',
          marks: hamzaMarks,
          rawSegment: chars.slice(j, k).join(''),
          isCombiningHamzaSlot: true
        });
        j = k;
        i = k - 1;
        baseMarks.length = 0;
        break;
      }

      // 3) الواو والياء الصغيرتان (ۥ / ۦ): نفصلهما في موضع مستقل لأنهما إما مد صلة/بدل أو ياء صامتة مكسورة (لِّنُحْۦِىَ)
      if (m === SMALL_WAW || m === SMALL_YAA) {
        slots.push({
          slotIndex: slots.length,
          base: ch,
          marks: [...baseMarks],
          rawSegment: chars.slice(baseStart, j).join('')
        });
        const smallMarks = [m];
        let k = j + 1;
        while (k < chars.length && isDiacriticChar(chars[k]) && chars[k] !== SMALL_NOON && chars[k] !== SMALL_WAW && chars[k] !== SMALL_YAA) {
          smallMarks.push(chars[k]);
          k++;
        }
        slots.push({
          slotIndex: slots.length,
          base: m,
          marks: smallMarks,
          rawSegment: chars.slice(j, k).join(''),
          isSmallWawSlot: m === SMALL_WAW,
          isSmallYaaSlot: m === SMALL_YAA
        });
        j = k;
        i = k - 1;
        baseMarks.length = 0;
        break;
      }

      baseMarks.push(m);
      j++;
    }

    // في الحالات العادية التي لم تنكسر مبكراً بسبب همزة تركيبية أو علامة مستقلة
    if (i < j && slots[slots.length - 1]?.rawSegment !== chars.slice(baseStart, j).join('') &&
        !chars.slice(baseStart, j).some(c => c === SMALL_NOON || c === SMALL_WAW || c === SMALL_YAA || ((c === HAMZA_ABOVE || c === HAMZA_BELOW) && ch !== TATWEEL))) {
      slots.push({
        slotIndex: slots.length,
        base: ch,
        marks: baseMarks,
        rawSegment: chars.slice(baseStart, j).join('')
      });
      i = j - 1;
    }
  }

  return slots;
}

function hasAnyMark(slot: RawSlot, candidates: string[]): boolean {
  return slot.marks.some(m => candidates.includes(m));
}

function slotHasSukun(slot: RawSlot): boolean {
  return hasAnyMark(slot, [SUKUN, SUKUN_QURANIC]);
}

function slotHasShaddah(slot: RawSlot): boolean {
  return slot.marks.includes(SHADDAH);
}

function slotHasSifrMustadir(slot: RawSlot): boolean {
  return slot.marks.includes(SIFR_MUSTADIR);
}

function slotHasSifrMustateel(slot: RawSlot): boolean {
  return slot.marks.includes(SIFR_MUSTATEEL);
}

function slotHasTanween(slot: RawSlot): boolean {
  return hasAnyMark(slot, [FATHATAN, DAMMATAN, KASRATAN, INVERTED_DAMMATAN]);
}

function slotGetShortVowel(slot: RawSlot): 'َ' | 'ُ' | 'ِ' | null {
  if (slot.marks.includes(FATHAH) || slot.marks.includes(FATHATAN)) return 'َ';
  if (slot.marks.includes(DAMMAH) || slot.marks.includes(DAMMATAN) || slot.marks.includes(INVERTED_DAMMATAN)) return 'ُ';
  if (slot.marks.includes(KASRAH) || slot.marks.includes(KASRATAN)) return 'ِ';
  return null;
}

function slotGetPhoneticConsonantIdentity(slot: RawSlot): string | null {
  if (slot.isSmallNoonSlot) return 'ن';
  if (slot.isCombiningHamzaSlot) return 'ء';
  if (slot.base === TATWEEL && (slot.marks.includes(HAMZA_ABOVE) || slot.marks.includes(HAMZA_BELOW))) return 'ء';
  if (HAMZA_CHAIR_LETTERS.has(slot.base) || slot.base === 'ء') return 'ء';
  if (slot.base === 'ص' && slot.marks.includes(SEEN_ABOVE)) return 'س';
  if (slot.base === ALIF_WASL) return null;
  if (slot.base === 'ى') return 'ي';
  if (slot.isSmallWawSlot || slot.isSmallYaaSlot) {
    return slot.isSmallYaaSlot && (slot.marks.includes(KASRAH) || slotHasShaddah(slot)) ? 'ي' : null;
  }
  return slot.base;
}

function isConsonantLikeSlot(slot: RawSlot): boolean {
  if (slotHasSifrMustadir(slot)) return false;
  if (slot.base === ALIF_WASL || slot.base === 'ا') return false;
  if (slot.isSmallNoonSlot || slot.isCombiningHamzaSlot) return true;
  if (slot.base === TATWEEL) return slot.marks.includes(HAMZA_ABOVE) || slot.marks.includes(HAMZA_BELOW);
  if (slot.isSmallYaaSlot) return slot.marks.includes(KASRAH) || slotHasShaddah(slot);
  if (slot.isSmallWawSlot) return false;
  if (slot.base === 'و' || slot.base === 'ي' || slot.base === 'ى') {
    return Boolean(slotGetShortVowel(slot) || slotHasShaddah(slot) || slotHasSukun(slot));
  }
  return STANDARD_CONSONANT_LETTERS.has(slot.base) || HAMZA_CHAIR_LETTERS.has(slot.base);
}

// يحدد أقرب موضع لاحق غير ساقط بالصفر المستدير (سواء في الكلمة نفسها أو الكلمة التالية في الوصل)
interface SpokenSlotRef {
  wordIndex: number;
  slot: RawSlot;
}

function buildSpokenStreamForAyah(
  wordsSlots: RawSlot[][],
  wordExcluded: boolean[]
): SpokenSlotRef[] {
  const stream: SpokenSlotRef[] = [];
  for (let wi = 0; wi < wordsSlots.length; wi++) {
    if (wordExcluded[wi]) continue;
    for (const s of wordsSlots[wi]) {
      if (slotHasSifrMustadir(s)) continue;
      stream.push({ wordIndex: wi, slot: s });
    }
  }
  return stream;
}

function resolveNoonOrTanweenFollowBehavior(
  nextWordFirstRealizedSlot: RawSlot | null,
  nextInSameWordSlot: RawSlot | null
): {
  kind: 'izhar' | 'iltiqa_sakinayn_wasl' | 'idgham_total_no_ghunnah' | 'idgham_total_ghunnah' | 'idgham_naqis' | 'iqlab' | 'ikhfa' | 'end_of_stream';
  nextConsonant?: string;
} {
  const target = nextInSameWordSlot ?? nextWordFirstRealizedSlot;
  if (!target) return { kind: 'end_of_stream' };

  if (target.base === ALIF_WASL) {
    return { kind: 'iltiqa_sakinayn_wasl', nextConsonant: ALIF_WASL };
  }

  const targetChar = slotGetPhoneticConsonantIdentity(target) ?? target.base;
  if (IZHAR_HALQI_LETTERS.has(targetChar) || HAMZA_CHAIR_LETTERS.has(target.base) || target.base === 'ء') {
    return { kind: 'izhar', nextConsonant: targetChar };
  }
  if (targetChar === 'ب') {
    return { kind: 'iqlab', nextConsonant: 'ب' };
  }
  if (IDGHAM_NO_GHUNNAH_LETTERS.has(targetChar)) {
    return slotHasShaddah(target)
      ? { kind: 'idgham_total_no_ghunnah', nextConsonant: targetChar }
      : { kind: 'ikhfa', nextConsonant: targetChar }; // احتياط محافظ في حال عدم التشديد
  }
  if (IDGHAM_KAMIL_GHUNNAH_LETTERS.has(targetChar)) {
    return slotHasShaddah(target)
      ? { kind: 'idgham_total_ghunnah', nextConsonant: targetChar }
      : { kind: 'idgham_naqis', nextConsonant: targetChar };
  }
  if (IDGHAM_NAQIS_LETTERS.has(targetChar)) {
    return { kind: 'idgham_naqis', nextConsonant: targetChar };
  }
  if (IKHFA_HAQIQI_LETTERS.has(targetChar)) {
    return { kind: 'ikhfa', nextConsonant: targetChar };
  }
  return { kind: 'end_of_stream', nextConsonant: targetChar };
}

function createEmptySummary(): PhoneticUnitBreakdown {
  return {
    totalUnitsEmitted: 0,
    realizedUnitsCount: 0,
    byKind: {
      consonant: 0,
      long_vowel: 0,
      short_vowel: 0,
      leen: 0,
      hamzat_wasl_realized: 0,
      hamzat_wasl_dropped: 0,
      silent: 0,
      unresolved: 0,
      excluded: 0
    },
    consonantCounts: {},
    longVowelCounts: { 'ا': 0, 'و': 0, 'ي': 0 },
    shortVowelCounts: { 'َ': 0, 'ُ': 0, 'ِ': 0 },
    leenCounts: { 'و': 0, 'ي': 0 },
    geminatedSourceLettersCount: 0,
    khayshoomOverlapCount: 0,
    unresolvedBreakdown: [],
    excludedBreakdown: []
  };
}

function summarizeUnits(units: PhoneticUnit[]): PhoneticUnitBreakdown {
  const summary = createEmptySummary();
  const gemGroups = new Set<string>();
  const unresolvedMap = new Map<string, PhoneticReasonBreakdown>();
  const excludedMap = new Map<string, PhoneticReasonBreakdown>();

  summary.totalUnitsEmitted = units.length;

  for (const u of units) {
    if (u.geminationGroupId) {
      gemGroups.add(u.geminationGroupId);
    }
    if (u.nasalOverlay.hasKhayshoomOverlap) {
      summary.khayshoomOverlapCount++;
    }
    if (u.isRealized) {
      summary.realizedUnitsCount++;
    }

    switch (u.kind) {
      case 'consonant':
        summary.byKind.consonant++;
        if (u.phoneme) {
          summary.consonantCounts[u.phoneme] = (summary.consonantCounts[u.phoneme] || 0) + 1;
        }
        break;
      case 'long_vowel':
        summary.byKind.long_vowel++;
        if (u.phoneme === 'ا' || u.phoneme === 'و' || u.phoneme === 'ي') {
          summary.longVowelCounts[u.phoneme]++;
        }
        break;
      case 'short_vowel':
        summary.byKind.short_vowel++;
        if (u.phoneme === 'َ' || u.phoneme === 'ُ' || u.phoneme === 'ِ') {
          summary.shortVowelCounts[u.phoneme]++;
        }
        break;
      case 'leen':
        summary.byKind.leen++;
        if (u.phoneme === 'و' || u.phoneme === 'ي') {
          summary.leenCounts[u.phoneme]++;
        }
        break;
      case 'hamzat_wasl':
        if (u.isRealized) summary.byKind.hamzat_wasl_realized++;
        else summary.byKind.hamzat_wasl_dropped++;
        break;
      case 'silent':
        summary.byKind.silent++;
        break;
      case 'unresolved': {
        summary.byKind.unresolved++;
        const key = `${u.origin}::${u.reason || ''}`;
        let entry = unresolvedMap.get(key);
        if (!entry) {
          entry = {
            origin: u.origin,
            reason: u.reason || 'غير محسوم',
            count: 0,
            samples: []
          };
          unresolvedMap.set(key, entry);
        }
        entry.count++;
        if (entry.samples.length < 5) {
          const sampleLabel = `${u.position.wordText} (${u.rawSegment})`;
          if (!entry.samples.includes(sampleLabel)) entry.samples.push(sampleLabel);
        }
        break;
      }
      case 'excluded': {
        summary.byKind.excluded++;
        const key = `${u.origin}::${u.reason || ''}`;
        let entry = excludedMap.get(key);
        if (!entry) {
          entry = {
            origin: u.origin,
            reason: u.reason || 'مستثنى',
            count: 0,
            samples: []
          };
          excludedMap.set(key, entry);
        }
        entry.count++;
        if (entry.samples.length < 5 && !entry.samples.includes(u.position.wordText)) {
          entry.samples.push(u.position.wordText);
        }
        break;
      }
    }
  }

  summary.geminatedSourceLettersCount = gemGroups.size;
  summary.unresolvedBreakdown = [...unresolvedMap.values()].sort((a, b) => b.count - a.count);
  summary.excludedBreakdown = [...excludedMap.values()].sort((a, b) => b.count - a.count);
  return summary;
}

// ============================================================================
// 4. CORE AYAH / WORD / SURAH DECOMPOSITION (HAFS ONLY)
// ============================================================================

function analyzeWordsSequenceHafs(
  rawTokens: string[],
  options: PhoneticUnitAnalysisOptions
): { units: PhoneticUnit[]; totalWordsProcessed: number; ignoredEditorialMarksCount: number } {
  let ignoredEditorialMarksCount = 0;
  const lexicalWords: string[] = [];

  for (const tok of rawTokens) {
    const trimmed = tok.trim();
    if (!trimmed) continue;
    if (WAQF_STANDALONE_TOKEN_RE.test(trimmed)) {
      ignoredEditorialMarksCount++;
      continue;
    }
    lexicalWords.push(trimmed);
  }

  const excludeMuqattaat = options.excludeMuqattaat !== false;
  const cleanWords = lexicalWords.map(w => w.replace(WAQF_AND_STRUCTURAL_RE, ''));
  const wordExcluded = cleanWords.map((cw, wi) =>
    excludeMuqattaat && isMuqattaatWord(options.surahNumber, options.verseNumber, wi, cw)
  );
  const wordsSlots = cleanWords.map((cw, wi) => (wordExcluded[wi] ? [] : splitWordIntoSlots(cw)));
  const ayahSpokenStream = buildSpokenStreamForAyah(wordsSlots, wordExcluded);

  // ربط كل (wordIndex, slotIndex) بموقعه في تسلسل الموضع المنطوق للآية
  const spokenPosLookup = new Map<string, number>();
  ayahSpokenStream.forEach((ref, idx) => {
    spokenPosLookup.set(`${ref.wordIndex}:${ref.slot.slotIndex}`, idx);
  });

  const units: PhoneticUnit[] = [];
  let sourceLetterCounter = 0;

  const lastNonExcludedWordIdx = (() => {
    for (let i = lexicalWords.length - 1; i >= 0; i--) {
      if (!wordExcluded[i]) return i;
    }
    return -1;
  })();

  for (let wi = 0; wi < lexicalWords.length; wi++) {
    const rawWord = lexicalWords[wi];
    const cleanWord = cleanWords[wi];
    const isAyahStart = wi === 0;
    const isAyahEnd = wi === lastNonExcludedWordIdx;
    const isWordPaused = options.pauseMode === 'waqf' && isAyahEnd;
    const wordStartMode: PhoneticStartMode = wi === 0 ? options.startMode : 'wasl';

    const utteranceWordRole: PhoneticUnitPosition['utteranceWordRole'] =
      lexicalWords.length === 1
        ? 'single'
        : isAyahStart
        ? 'initial'
        : isAyahEnd
        ? 'final'
        : 'medial';

    const makePos = (slotIndex: number): PhoneticUnitPosition => ({
      surahNumber: options.surahNumber,
      verseNumber: options.verseNumber,
      wordIndex: wi,
      wordText: rawWord,
      slotIndex,
      isAyahStart,
      isAyahEnd,
      utteranceWordRole
    });

    const ctx = {
      riwayah: 'hafs' as const,
      pauseMode: options.pauseMode,
      startMode: wordStartMode
    };

    if (wordExcluded[wi]) {
      units.push({
        id: `u_${options.surahNumber ?? 0}_${options.verseNumber ?? 0}_${wi}_0_excl`,
        kind: 'excluded',
        phoneme: null,
        orthographicBase: cleanWord,
        rawSegment: rawWord,
        originalMarks: [],
        origin: 'muqattaat_opening',
        isRealized: false,
        sourceLetterIndex: sourceLetterCounter++,
        geminationRole: 'none',
        position: makePos(0),
        appliedContext: ctx,
        nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
        reason: 'الحروف المقطعة في أوائل السور مستثناة من الإحصاء الأساسي وفق القرار المنهجي وتُحفظ للتحليل المستقل.'
      });
      continue;
    }

    const slots = wordsSlots[wi];

    // العثور على أول موقع منطوق في الكلمة التالية (في الوصل) لفحص التقاء الساكنين أو أحكام النون/التنوين
    const getNextSpokenInWordOrAyah = (si: number): SpokenSlotRef | null => {
      const idx = spokenPosLookup.get(`${wi}:${si}`);
      if (idx === undefined) {
        // إذا كان الموضع الحالي ساقطاً بالصفر المستدير فنجد أول لاحق بعده
        for (let nextSi = si + 1; nextSi < slots.length; nextSi++) {
          const k = spokenPosLookup.get(`${wi}:${nextSi}`);
          if (k !== undefined) return ayahSpokenStream[k];
        }
        return null;
      }
      return idx + 1 < ayahSpokenStream.length ? ayahSpokenStream[idx + 1] : null;
    };

    const getPrevNonSilentInWord = (si: number): RawSlot | null => {
      for (let pi = si - 1; pi >= 0; pi--) {
        if (!slotHasSifrMustadir(slots[pi])) return slots[pi];
      }
      return null;
    };

    // التحقق من المواضع التي استُهلك فيها الصائت القصير ضمن مد طويل لاحق (مثل قَالَ، مَٰلِكِ، يَقُولُ، فِى)
    const absorbedShortVowelSlotIndices = new Set<number>();

    for (let si = 0; si < slots.length; si++) {
      const slot = slots[si];
      const currentLetterId = sourceLetterCounter++;
      const nextSameWordSlot = si + 1 < slots.length ? slots[si + 1] : null;
      const nextSpoken = getNextSpokenInWordOrAyah(si);

      const pushUnit = (partial: Omit<PhoneticUnit, 'id' | 'position' | 'appliedContext' | 'sourceLetterIndex'> & { sourceLetterIndex?: number }) => {
        units.push({
          ...partial,
          id: `u_${options.surahNumber ?? 0}_${options.verseNumber ?? 0}_${wi}_${si}_${units.length}`,
          sourceLetterIndex: partial.sourceLetterIndex ?? currentLetterId,
          position: makePos(si),
          appliedContext: ctx
        });
      };

      // ------------------------------------------------------------------
      // 1. الصفر المستدير (U+06DF): ساقط في الوصل والوقف مع تطبيق القاعدة صراحةً
      // ------------------------------------------------------------------
      if (slotHasSifrMustadir(slot)) {
        pushUnit({
          kind: 'silent',
          phoneme: null,
          orthographicBase: slot.base,
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: 'sifr_mustadir',
          isRealized: false,
          geminationRole: 'none',
          nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
          reason: 'حرف يحمل الصفر المستدير (U+06DF) ساقط لفظاً في الوصل والوقف على حد سواء.'
        });
        continue;
      }

      // ------------------------------------------------------------------
      // 2. همزة الوصل (ٱ U+0671)
      // ------------------------------------------------------------------
      if (slot.base === ALIF_WASL) {
        const pronouncedOnIbtida = wordStartMode === 'ibtida' && si === 0;
        pushUnit({
          kind: 'hamzat_wasl',
          phoneme: pronouncedOnIbtida ? 'ء' : null,
          orthographicBase: ALIF_WASL,
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: pronouncedOnIbtida ? 'hamzat_wasl_ibtida' : 'hamzat_wasl_wasl',
          isRealized: pronouncedOnIbtida,
          geminationRole: 'none',
          nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
          reason: pronouncedOnIbtida
            ? 'همزة وصل محققة همزةَ قطعٍ عند الابتداء؛ وحركتها القصيرة تتحدد صرفياً عند النطق.'
            : 'همزة وصل ساقطة صوتياً في درج الكلام (وضع الوصل).'
        });
        continue;
      }

      // ------------------------------------------------------------------
      // 3. الصفر المستطيل (ا۠ U+06E0) — مثل أَنَا۠، قَوَارِيرَا۠ (76:15)
      // ------------------------------------------------------------------
      if (slot.base === 'ا' && slotHasSifrMustateel(slot)) {
        const isLastSlotOfWord = si === slots.length - 1;
        if (isWordPaused && isLastSlotOfWord) {
          pushUnit({
            kind: 'long_vowel',
            phoneme: 'ا',
            orthographicBase: 'ا',
            rawSegment: slot.rawSegment,
            originalMarks: ['َ', ...slot.marks],
            origin: 'sifr_mustateel_waqf',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'ألف بصفر مستطيل (U+06E0) تثبت ألفاً مدية عند الوقف.'
          });
        } else {
          pushUnit({
            kind: 'silent',
            phoneme: null,
            orthographicBase: 'ا',
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'sifr_mustateel_wasl',
            isRealized: false,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'ألف بصفر مستطيل (U+06E0) تسقط لفظاً في الوصل.'
          });
        }
        continue;
      }

      // ------------------------------------------------------------------
      // 4. الألف المجردة (ا U+0627): مدية أو مقترنة بالتنوين أو تسقط عند التقاء الساكنين أو تسهيل (41:44)
      // ------------------------------------------------------------------
      if (slot.base === 'ا') {
        if (slot.marks.includes(TASHEEL_MARK)) {
          pushUnit({
            kind: 'unresolved',
            phoneme: null,
            orthographicBase: 'ا',
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'tasheel_hamza',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'همزة مسهلة بين الهمزة والألف (U+06EC في نحو ءَا۬عْجَمِىٌّ) تتطلب تصنيفاً صوتياً مستقلاً.'
          });
          continue;
        }

        const prevSlot = getPrevNonSilentInWord(si);
        if (prevSlot && prevSlot.marks.includes(FATHATAN)) {
          // كرسي تنوين الفتح في نهاية الكلمة: يمد مد عوض في الوقف ويسقط كحرف في الوصل
          const isPrevTaaMarbuta = prevSlot.base === 'ة';
          if (isWordPaused && si === slots.length - 1 && !isPrevTaaMarbuta) {
            pushUnit({
              kind: 'long_vowel',
              phoneme: 'ا',
              orthographicBase: 'ا',
              rawSegment: slot.rawSegment,
              originalMarks: [FATHATAN, ...slot.marks],
              origin: 'madd_iwad_waqf',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'مد عوض عن تنوين الفتح في حالة الوقف.'
            });
          } else {
            pushUnit({
              kind: 'silent',
              phoneme: null,
              orthographicBase: 'ا',
              rawSegment: slot.rawSegment,
              originalMarks: [...slot.marks],
              origin: 'tanween_fath_alif_seat_in_wasl',
              isRealized: false,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'ألف مرسومة تابعة لتنوين الفتح لا تُلفظ مدّاً في الوصل.'
            });
          }
          continue;
        }

        // سقوط الألف المدية في آخر الكلمة وصلاً لالتقاء الساكنين قبل همزة الوصل
        const isDroppedBeforeWasl =
          !isWordPaused &&
          si === slots.length - 1 &&
          nextSpoken !== null &&
          nextSpoken.wordIndex !== wi &&
          nextSpoken.slot.base === ALIF_WASL;

        if (isDroppedBeforeWasl) {
          // إن كان الحرف السابق فتحاً، نعيد ضبط حركته كصائت قصير محقق لأن الألف المدية سقطت بالوصل
          if (prevSlot && prevSlot.marks.includes(FATHAH)) {
            pushUnit({
              kind: 'short_vowel',
              phoneme: 'َ',
              orthographicBase: 'َ',
              rawSegment: prevSlot.rawSegment,
              originalMarks: ['َ'],
              origin: 'shortened_before_wasl',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'بقيت الفتحة القصيرة بعد سقوط الألف المدية لالتقاء الساكنين وصلاً.'
            });
          }
          pushUnit({
            kind: 'silent',
            phoneme: null,
            orthographicBase: 'ا',
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'madd_dropped_before_wasl',
            isRealized: false,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'سقوط الألف المدية وصلاً لالتقاء الساكنين مع همزة الوصل التالية.'
          });
          continue;
        }

        // ألف مدية قياسية بعد فتحة (مع استيعاب الفتحة السابقة دون عدّ مزدوج)
        pushUnit({
          kind: 'long_vowel',
          phoneme: 'ا',
          orthographicBase: 'ا',
          rawSegment: slot.rawSegment,
          originalMarks: ['َ', ...slot.marks],
          origin: 'madd_alif',
          isRealized: true,
          geminationRole: 'none',
          nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
        });
        continue;
      }

      // ------------------------------------------------------------------
      // 5. الواو الصغيرة (ۥ) والياء الصغيرة (ۦ) في غير الحالة الصامتة (مد صلة/بدل)
      // ------------------------------------------------------------------
      if ((slot.isSmallWawSlot || slot.isSmallYaaSlot) && !isConsonantLikeSlot(slot)) {
        const prevSlot = getPrevNonSilentInWord(si);
        const isEndSilahOnHaa = isWordPaused && si === slots.length - 1 && prevSlot?.base === 'ه';
        if (isEndSilahOnHaa) {
          pushUnit({
            kind: 'silent',
            phoneme: null,
            orthographicBase: slot.base,
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'silah_dropped_in_waqf',
            isRealized: false,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'سقوط مد الصلة على هاء الضمير عند الوقف.'
          });
        } else {
          const isWaw = Boolean(slot.isSmallWawSlot);
          pushUnit({
            kind: 'long_vowel',
            phoneme: isWaw ? 'و' : 'ي',
            orthographicBase: slot.base,
            rawSegment: slot.rawSegment,
            originalMarks: [isWaw ? DAMMAH : KASRAH, ...slot.marks],
            origin: isWaw ? 'madd_small_waw' : 'madd_small_yaa',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });
        }
        continue;
      }

      // ------------------------------------------------------------------
      // 6. الواو والياء والألف المقصورة في حال عدم التشكيل الصامت (مد / لين / وٰ / إمالة / مقصورة)
      // ------------------------------------------------------------------
      if ((slot.base === 'و' || slot.base === 'ي' || slot.base === 'ى') && !isConsonantLikeSlot(slot)) {
        const prevSlot = getPrevNonSilentInWord(si);
        const prevVowel = prevSlot ? slotGetShortVowel(prevSlot) : null;

        // أ) وٰ (ٱلصَّلَوٰةَ، ٱلزَّكَوٰةَ، ٱلْحَيَوٰةِ، ٱلرِّبَوٰا۟) — الواو مجرد كرسي للألف الخنجرية
        if (slot.base === 'و' && slot.marks.includes(DAGGER_ALIF)) {
          pushUnit({
            kind: 'long_vowel',
            phoneme: 'ا',
            orthographicBase: DAGGER_ALIF,
            orthographicCarrier: 'و',
            rawSegment: slot.rawSegment,
            originalMarks: ['َ', ...slot.marks],
            origin: 'madd_alif_dagger',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });
          continue;
        }

        // ب) عَصَوا۟ / أَتَوا۟ / ٱتَّقَوا۟ — واو ساكنة بعد فتح قبل ألف الصفر المستدير (لين)
        if (slot.base === 'و' && prevVowel === 'َ' && nextSameWordSlot && slotHasSifrMustadir(nextSameWordSlot)) {
          pushUnit({
            kind: 'leen',
            phoneme: 'و',
            orthographicBase: 'و',
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'leen_waw',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });
          continue;
        }

        // ب-2) أَو وَّزَنُوهُمْ (83:3) — واو لين مجردة مدغمة إدغاماً تاماً في واو مشددة تالية
        if (slot.base === 'و' && prevVowel === 'َ' && nextSpoken && nextSpoken.slot.base === 'و' && slotHasShaddah(nextSpoken.slot)) {
          pushUnit({
            kind: 'silent',
            phoneme: null,
            orthographicBase: 'و',
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'total_idgham_into_next_shaddah',
            isRealized: false,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'واو مدغمة إدغاماً تاماً في الواو المشددة التالية (أَو وَّزَنُوهُمْ).'
          });
          continue;
        }

        // ج) مَجْر۪ىٰهَا (11:41) — الإمالة الكبرى
        if (slot.base === 'ى' && prevSlot && prevSlot.marks.includes(IMALAH_MARK)) {
          pushUnit({
            kind: 'unresolved',
            phoneme: null,
            orthographicBase: 'ى',
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'imalah_kubra',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'ألف ممالة إمالة كبرى في رواية حفص (مَجْر۪ىٰهَا 11:41)؛ لا تتطابق مع الألف الخالصة ولا الياء الخالصة.'
          });
          continue;
        }

        // د) هُدًۭى / عَمًى — ى بعد تنوين الفتح
        if (slot.base === 'ى' && prevSlot && prevSlot.marks.includes(FATHATAN)) {
          if (isWordPaused && si === slots.length - 1) {
            pushUnit({
              kind: 'long_vowel',
              phoneme: 'ا',
              orthographicBase: 'ى',
              rawSegment: slot.rawSegment,
              originalMarks: [FATHATAN, ...slot.marks],
              origin: 'madd_iwad_waqf',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'مد عوض على الألف المقصورة المنونة بالفتح عند الوقف.'
            });
          } else {
            pushUnit({
              kind: 'silent',
              phoneme: null,
              orthographicBase: 'ى',
              rawSegment: slot.rawSegment,
              originalMarks: [...slot.marks],
              origin: 'tanween_fath_alif_seat_in_wasl',
              isRealized: false,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'ألف مقصورة تابعة لتنوين الفتح لا تُمد في الوصل.'
            });
          }
          continue;
        }

        // هـ) التحقق من سقوط المد وصلاً لالتقاء الساكنين قبل همزة الوصل التالية
        const isDroppedMaddBeforeWasl =
          !isWordPaused &&
          si === slots.length - 1 &&
          nextSpoken !== null &&
          nextSpoken.wordIndex !== wi &&
          nextSpoken.slot.base === ALIF_WASL;

        // و) و مدية بعد ضم، أو ي/ى مدية بعد كسر، أو ى مدية ألفية بعد فتح (مع عدم تكرار عدّ ى + ٰ)
        if (slot.base === 'و' && prevVowel === 'ُ') {
          if (isDroppedMaddBeforeWasl) {
            pushUnit({
              kind: 'short_vowel',
              phoneme: 'ُ',
              orthographicBase: 'ُ',
              rawSegment: prevSlot?.rawSegment || 'ُ',
              originalMarks: ['ُ'],
              origin: 'shortened_before_wasl',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'ضمة قصيرة بعد سقوط مد الواو وصلاً لالتقاء الساكنين.'
            });
            pushUnit({
              kind: 'silent',
              phoneme: null,
              orthographicBase: 'و',
              rawSegment: slot.rawSegment,
              originalMarks: [...slot.marks],
              origin: 'madd_dropped_before_wasl',
              isRealized: false,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
            });
          } else {
            pushUnit({
              kind: 'long_vowel',
              phoneme: 'و',
              orthographicBase: 'و',
              rawSegment: slot.rawSegment,
              originalMarks: ['ُ', ...slot.marks],
              origin: 'madd_waw',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
            });
          }
          continue;
        }

        if ((slot.base === 'ي' || slot.base === 'ى') && prevVowel === 'ِ') {
          if (isDroppedMaddBeforeWasl) {
            pushUnit({
              kind: 'short_vowel',
              phoneme: 'ِ',
              orthographicBase: 'ِ',
              rawSegment: prevSlot?.rawSegment || 'ِ',
              originalMarks: ['ِ'],
              origin: 'shortened_before_wasl',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'كسرة قصيرة بعد سقوط مد الياء وصلاً لالتقاء الساكنين.'
            });
            pushUnit({
              kind: 'silent',
              phoneme: null,
              orthographicBase: slot.base,
              rawSegment: slot.rawSegment,
              originalMarks: [...slot.marks],
              origin: 'madd_dropped_before_wasl',
              isRealized: false,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
            });
          } else {
            pushUnit({
              kind: 'long_vowel',
              phoneme: 'ي',
              orthographicBase: slot.base,
              orthographicCarrier: slot.base === 'ى' ? 'ى' : undefined,
              rawSegment: slot.rawSegment,
              originalMarks: ['ِ', ...slot.marks],
              origin: slot.base === 'ى' ? 'madd_yaa_maqsura' : 'madd_yaa',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
            });
          }
          continue;
        }

        if (slot.base === 'ى' && (prevVowel === 'َ' || slot.marks.includes(DAGGER_ALIF))) {
          if (isDroppedMaddBeforeWasl) {
            pushUnit({
              kind: 'short_vowel',
              phoneme: 'َ',
              orthographicBase: 'َ',
              rawSegment: prevSlot?.rawSegment || 'َ',
              originalMarks: ['َ'],
              origin: 'shortened_before_wasl',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'فتحة قصيرة بعد سقوط الألف المقصورة وصلاً لالتقاء الساكنين.'
            });
            pushUnit({
              kind: 'silent',
              phoneme: null,
              orthographicBase: 'ى',
              rawSegment: slot.rawSegment,
              originalMarks: [...slot.marks],
              origin: 'madd_dropped_before_wasl',
              isRealized: false,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
            });
          } else {
            // وحدة واحدة تجمع الألف المقصورة مع الألف الخنجرية فوقها (عَلَىٰ) دون عدّ مزدوج
            pushUnit({
              kind: 'long_vowel',
              phoneme: 'ا',
              orthographicBase: 'ى',
              orthographicCarrier: 'ى',
              rawSegment: slot.rawSegment,
              originalMarks: ['َ', ...slot.marks],
              origin: 'madd_alif_maqsura',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
            });
          }
          continue;
        }

        // أي حالة واو/ياء/ى غير مضبوطة ولم تستوفِ شروط المد ولا اللين (مثل 68:6 بِأَييِّكُمُ) -> unresolved
        pushUnit({
          kind: 'unresolved',
          phoneme: null,
          orthographicBase: slot.base,
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: 'bare_letter_unclassified',
          isRealized: false,
          geminationRole: 'none',
          nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
          reason: 'حرف علة مجرد من الحركة والسكون في سياق غير مطابق لشروط المد أو اللين القياسية (يتطلب مراجعة نصية).'
        });
        continue;
      }

      // ------------------------------------------------------------------
      // 7. اللين الصريح: وْ / يْ / ىْ ساكنة بعد فتحة
      // ------------------------------------------------------------------
      if ((slot.base === 'و' || slot.base === 'ي' || slot.base === 'ى') && slotHasSukun(slot) && !slotHasShaddah(slot)) {
        const prevSlot = getPrevNonSilentInWord(si);
        const prevVowel = prevSlot ? slotGetShortVowel(prevSlot) : null;
        if (prevVowel === 'َ') {
          pushUnit({
            kind: 'leen',
            phoneme: slot.base === 'و' ? 'و' : 'ي',
            orthographicBase: slot.base,
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: slot.base === 'و' ? 'leen_waw' : 'leen_yaa',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });
          continue;
        }
      }

      // ------------------------------------------------------------------
      // 8. الصوامت (شاملة الهمزة والطاء/الدال/اللام/النون/الميم المشددة والساكنة والمتحركة)
      // ------------------------------------------------------------------
      if (!isConsonantLikeSlot(slot)) {
        pushUnit({
          kind: 'unresolved',
          phoneme: null,
          orthographicBase: slot.base,
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: 'unrecognized_orthographic_unit',
          isRealized: false,
          geminationRole: 'none',
          nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
          reason: `وحدة رسمية غير معروفة التصنيف الصوتي (${slot.rawSegment}).`
        });
        continue;
      }

      // فحص الحالات الخاصة النادرة غير القابلة للحسم بدون قرار علمي
      if (slot.base === 'ص' && slot.marks.includes(SEEN_BELOW)) {
        pushUnit({
          kind: 'unresolved',
          phoneme: null,
          orthographicBase: 'ص',
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: 'sad_seen_dual_reading',
          isRealized: true,
          geminationRole: 'none',
          nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
          reason: 'حرف الصاد تحته سين (ٱلْمُصَۣيْطِرُونَ 52:37) يُقرأ بوجهي الصاد والسين في رواية حفص.'
        });
        continue;
      }

      if (slot.marks.includes(ISHMAM_MARK)) {
        pushUnit({
          kind: 'unresolved',
          phoneme: null,
          orthographicBase: slot.base,
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: 'ishmam_rawm',
          isRealized: true,
          geminationRole: 'none',
          nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
          reason: 'موضع إشمام/روم (تَأْمَ۫نَّا 12:11) يتداخل فيه تفكيك التضعيف مع الأداء الإشاري.'
        });
        continue;
      }

      const realizedConsonant = slotGetPhoneticConsonantIdentity(slot) ?? slot.base;
      const shortVowel = slotGetShortVowel(slot);
      const hasSukun = slotHasSukun(slot);
      const hasShaddah = slotHasShaddah(slot);
      const hasTanween = slotHasTanween(slot);
      const hasDagger = slot.marks.includes(DAGGER_ALIF);

      // فحص الإدغام الكامل أو الناقص أو الإخفاء أو الإقلاب للصوامت المجردة (لا حركة ولا سكون ولا شدة ولا خنجرية)
      const isBareConsonant = !shortVowel && !hasSukun && !hasShaddah && !hasTanween && !hasDagger;
      if (isBareConsonant) {
        const target = nextSpoken?.slot ?? null;
        const targetCons = target ? (slotGetPhoneticConsonantIdentity(target) ?? target.base) : null;

        // أ) إدغام تام في حرف مشدد تالٍ (مثل اللام الشمسية ٱلرَّحْمَٰنِ، قَد تَّبَيَّنَ، مِّن رَّبِّهِمْ، مِّن نِّعْمَةٍ، لَكُم مَّا)
        if (target && slotHasShaddah(target) && (realizedConsonant === 'ل' || realizedConsonant === 'ن' || realizedConsonant === 'م' || realizedConsonant === 'ت' || realizedConsonant === 'د' || realizedConsonant === 'ب' || realizedConsonant === 'ذ' || realizedConsonant === 'ر' || realizedConsonant === 'ك')) {
          const idghamWithGhunnah =
            (realizedConsonant === 'ن' && (targetCons === 'ن' || targetCons === 'م')) ||
            (realizedConsonant === 'م' && targetCons === 'م');

          pushUnit({
            kind: 'silent',
            phoneme: null,
            orthographicBase: slot.base,
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'total_idgham_into_next_shaddah',
            isRealized: false,
            geminationRole: 'none',
            nasalOverlay: {
              hasKhayshoomOverlap: idghamWithGhunnah,
              ghunnahSource: idghamWithGhunnah
                ? realizedConsonant === 'م'
                  ? 'meem_sakinah_idgham'
                  : 'noon_sakinah_idgham_ghunnah'
                : 'none'
            },
            reason: 'حرف مدغم إدغاماً تاماً في الحرف المشدد التالي (تُسند الوحدتان الصوتيتان للحرف المشدد التالي دون تكرار).'
          });
          continue;
        }

        // ب) إدغام ناقص للطاء في التاء (بَسَطتَ، فَرَّطتُمْ)
        if (realizedConsonant === 'ط' && targetCons === 'ت' && target && !slotHasShaddah(target)) {
          pushUnit({
            kind: 'unresolved',
            phoneme: null,
            orthographicBase: 'ط',
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'idgham_naqis_ta_taa',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'إدغام ناقص للطاء في التاء تبقى معه صفة الإطباق والاستعلاء دون قلقلة؛ يتطلب سياسة حسم تصنيفي.'
          });
          continue;
        }

        // ج) النون المجردة في الإقلاب / الإدغام الناقص (ي، و) / الإخفاء الحقيقي
        if (realizedConsonant === 'ن') {
          const behavior = resolveNoonOrTanweenFollowBehavior(
            nextSpoken && nextSpoken.wordIndex !== wi ? nextSpoken.slot : null,
            nextSpoken && nextSpoken.wordIndex === wi ? nextSpoken.slot : null
          );

          if (behavior.kind === 'iqlab') {
            pushUnit({
              kind: 'unresolved',
              phoneme: null,
              orthographicBase: 'ن',
              rawSegment: slot.rawSegment,
              originalMarks: [...slot.marks],
              origin: 'noon_iqlab',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'noon_sakinah_iqlab' },
              reason: 'إقلاب النون الساكنة ميماً مخفاة بغنة قبل الباء: يقتضي حسماً بين احتساب أصل النون أو بدلها الشفوي.'
            });
            continue;
          }

          if (behavior.kind === 'idgham_naqis') {
            pushUnit({
              kind: 'unresolved',
              phoneme: null,
              orthographicBase: 'ن',
              rawSegment: slot.rawSegment,
              originalMarks: [...slot.marks],
              origin: 'noon_idgham_naqis',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'noon_sakinah_idgham_ghunnah' },
              reason: `إدغام ناقص بغنة في (${behavior.nextConsonant}): تذوب النون اللسانية في الغنة والانزلاق.`
            });
            continue;
          }

          if (behavior.kind === 'ikhfa') {
            pushUnit({
              kind: 'unresolved',
              phoneme: null,
              orthographicBase: 'ن',
              rawSegment: slot.rawSegment,
              originalMarks: [...slot.marks],
              origin: 'noon_ikhfa',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'noon_sakinah_ikhfa' },
              reason: `إخفاء حقيقي للنون قبل (${behavior.nextConsonant}): يتعطل التحقق اللساني الكامل بين الإظهار والإدغام.`
            });
            continue;
          }
        }

        // د) الميم المجردة قبل الباء (إخفاء شفوي): مخرجها يبقى الشفتين مع تداخل الخيشوم
        if (realizedConsonant === 'م' && targetCons === 'ب') {
          pushUnit({
            kind: 'consonant',
            phoneme: 'م',
            orthographicBase: 'م',
            rawSegment: slot.rawSegment,
            originalMarks: [...slot.marks],
            origin: 'base_consonant',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'meem_sakinah_ikhfa' },
            reason: 'ميم إخفاء شفوي تحتفظ بمخرجها الشفوي مع غنة متداخلة من الخيشوم.'
          });
          continue;
        }
      }

      // تحديد التحقق الصوتي للتاء المربوطة حسب وضع الوقف والوصل
      let finalConsonantPhoneme = realizedConsonant;
      let consonantOrigin: PhoneticOriginKind = 'base_consonant';
      let chairInfo: string | undefined;

      if (slot.isCombiningHamzaSlot || (slot.base === TATWEEL && (slot.marks.includes(HAMZA_ABOVE) || slot.marks.includes(HAMZA_BELOW)))) {
        finalConsonantPhoneme = 'ء';
        consonantOrigin = slot.isCombiningHamzaSlot ? 'hamza_combining' : 'hamza_on_chair';
        chairInfo = slot.base === TATWEEL ? TATWEEL : undefined;
      } else if (HAMZA_CHAIR_LETTERS.has(slot.base)) {
        finalConsonantPhoneme = 'ء';
        consonantOrigin = 'hamza_on_chair';
        chairInfo = slot.base === 'أ' || slot.base === 'إ' ? 'ا' : slot.base === 'ؤ' ? 'و' : 'ي';
      } else if (slot.base === 'ء') {
        finalConsonantPhoneme = 'ء';
        consonantOrigin = 'hamza_standalone';
      } else if (slot.base === 'ص' && slot.marks.includes(SEEN_ABOVE)) {
        finalConsonantPhoneme = 'س';
        consonantOrigin = 'sad_as_seen';
      } else if (slot.isSmallNoonSlot) {
        finalConsonantPhoneme = 'ن';
        consonantOrigin = 'small_noon';
      } else if (slot.isSmallYaaSlot) {
        finalConsonantPhoneme = 'ي';
        consonantOrigin = 'small_yaa_consonant';
      } else if (slot.base === 'ة') {
        if (isWordPaused && si === slots.length - 1) {
          finalConsonantPhoneme = 'ه';
          consonantOrigin = 'taa_marbuta_waqf';
        } else {
          finalConsonantPhoneme = 'ت';
          consonantOrigin = 'taa_marbuta_wasl';
        }
      }

      // مؤشر الخيشوم غير الحصري على النون والميم
      const getNasalForConsonant = (c: string): NasalOverlayInfo => {
        if (c === 'ن') {
          if (hasShaddah) return { hasKhayshoomOverlap: true, ghunnahSource: 'noon_mushaddadah' };
          if (hasSukun) return { hasKhayshoomOverlap: true, ghunnahSource: 'noon_sakinah_izhar' };
          return { hasKhayshoomOverlap: true, ghunnahSource: 'noon_inherent' };
        }
        if (c === 'م') {
          if (hasShaddah) return { hasKhayshoomOverlap: true, ghunnahSource: 'meem_mushaddadah' };
          if (hasSukun) return { hasKhayshoomOverlap: true, ghunnahSource: 'meem_sakinah_izhar' };
          return { hasKhayshoomOverlap: true, ghunnahSource: 'meem_inherent' };
        }
        return { hasKhayshoomOverlap: false, ghunnahSource: 'none' };
      };

      // قرار #1: الحرف المشدد يمثل وحدتين صوتيتين (ساكناً فمتحركاً) مرتبطتين بحرف أصلي واحد
      if (hasShaddah) {
        const gemGroupId = `gem_${options.surahNumber ?? 0}_${options.verseNumber ?? 0}_${wi}_${si}`;
        const nasal = getNasalForConsonant(finalConsonantPhoneme);

        pushUnit({
          kind: 'consonant',
          phoneme: finalConsonantPhoneme,
          orthographicBase: slot.base,
          orthographicCarrier: chairInfo,
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: 'geminated_consonant',
          isRealized: true,
          sourceLetterIndex: currentLetterId,
          geminationGroupId: gemGroupId,
          geminationRole: 'first_sakin',
          nasalOverlay: nasal
        });

        pushUnit({
          kind: 'consonant',
          phoneme: finalConsonantPhoneme,
          orthographicBase: slot.base,
          orthographicCarrier: chairInfo,
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: 'geminated_consonant',
          isRealized: true,
          sourceLetterIndex: currentLetterId,
          geminationGroupId: gemGroupId,
          geminationRole: 'second_mutaharrik',
          nasalOverlay: nasal
        });
      } else {
        pushUnit({
          kind: 'consonant',
          phoneme: finalConsonantPhoneme,
          orthographicBase: slot.base,
          orthographicCarrier: chairInfo,
          rawSegment: slot.rawSegment,
          originalMarks: [...slot.marks],
          origin: consonantOrigin,
          isRealized: true,
          geminationRole: 'none',
          nasalOverlay: getNasalForConsonant(finalConsonantPhoneme)
        });
      }

      // ------------------------------------------------------------------
      // 9. معالجة الصوائت التالية للصامت (الألف الخنجرية / التنوين / الحركة القصيرة)
      // ------------------------------------------------------------------
      // أ) هل الصائت القصير المرسوم على هذا الصامت يُمد في موضع تالٍ؟
      // ملحوظة: إذا جاء بعده وْ (لين) أو سكون عادي أو صامت آخر فلا يُمتص!
      const isFollowedByHomogeneousMadd = (() => {
        if (!shortVowel || hasTanween || hasDagger) return false;
        // إذا كان الموضع التالي نفسه هو ۦ أو ۥ أو ا/و/ي/ى مدية (وليس ساقطاً قبل ٱ في الوصل، ولا ليناً بعد فتح)
        let checkIdx = si + 1;
        while (checkIdx < slots.length && slotHasSifrMustadir(slots[checkIdx])) {
          checkIdx++;
        }
        if (checkIdx >= slots.length) return false;
        const follow = slots[checkIdx];

        if (shortVowel === 'َ') {
          if (follow.base === 'ا' && !slotHasSifrMustateel(follow)) {
            // إذا سقطت الألف قبل همزة الوصل، تعالج حالة السقوط إعادة الحركة القصيرة
            const afterFollow = getNextSpokenInWordOrAyah(checkIdx);
            const willDropBeforeWasl =
              !isWordPaused &&
              checkIdx === slots.length - 1 &&
              afterFollow !== null &&
              afterFollow.wordIndex !== wi &&
              afterFollow.slot.base === ALIF_WASL;
            return !willDropBeforeWasl;
          }
          if (follow.base === 'ا' && slotHasSifrMustateel(follow) && isWordPaused && checkIdx === slots.length - 1) {
            return true;
          }
          if (follow.base === 'و' && follow.marks.includes(DAGGER_ALIF)) return true;
          if (follow.base === 'ى' && !isConsonantLikeSlot(follow)) {
            const afterFollow = getNextSpokenInWordOrAyah(checkIdx);
            const willDropBeforeWasl =
              !isWordPaused &&
              checkIdx === slots.length - 1 &&
              afterFollow !== null &&
              afterFollow.wordIndex !== wi &&
              afterFollow.slot.base === ALIF_WASL;
            return !willDropBeforeWasl && !slot.marks.includes(IMALAH_MARK);
          }
        }
        if (shortVowel === 'ُ') {
          if (follow.isSmallWawSlot) {
            const isEndSilah = isWordPaused && checkIdx === slots.length - 1 && slot.base === 'ه';
            return !isEndSilah;
          }
          if (follow.base === 'و' && !isConsonantLikeSlot(follow) && !follow.marks.includes(DAGGER_ALIF)) {
            const afterFollow = getNextSpokenInWordOrAyah(checkIdx);
            const willDropBeforeWasl =
              !isWordPaused &&
              checkIdx === slots.length - 1 &&
              afterFollow !== null &&
              afterFollow.wordIndex !== wi &&
              afterFollow.slot.base === ALIF_WASL;
            return !willDropBeforeWasl;
          }
        }
        if (shortVowel === 'ِ') {
          if (follow.isSmallYaaSlot && !follow.marks.includes(KASRAH)) {
            const isEndSilah = isWordPaused && checkIdx === slots.length - 1 && slot.base === 'ه';
            return !isEndSilah;
          }
          if ((follow.base === 'ي' || follow.base === 'ى') && !isConsonantLikeSlot(follow)) {
            const afterFollow = getNextSpokenInWordOrAyah(checkIdx);
            const willDropBeforeWasl =
              !isWordPaused &&
              checkIdx === slots.length - 1 &&
              afterFollow !== null &&
              afterFollow.wordIndex !== wi &&
              afterFollow.slot.base === ALIF_WASL;
            return !willDropBeforeWasl;
          }
        }
        return false;
      })();

      if (hasDagger) {
        // الألف الخنجرية على الصامت (مثل مَٰلِكِ، يَٰٓأَيُّهَا، لَٰكِن، فَٱدَّٰرَْٰٔتُمْ) تستوعب الفتحة دون عد مزدوج
        const isFinalDaggerDroppedBeforeWasl =
          !isWordPaused &&
          si === slots.length - 1 &&
          nextSpoken !== null &&
          nextSpoken.wordIndex !== wi &&
          nextSpoken.slot.base === ALIF_WASL;

        if (isFinalDaggerDroppedBeforeWasl) {
          pushUnit({
            kind: 'short_vowel',
            phoneme: 'َ',
            orthographicBase: 'َ',
            rawSegment: 'َ',
            originalMarks: ['َ'],
            origin: 'shortened_before_wasl',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });
          pushUnit({
            kind: 'silent',
            phoneme: null,
            orthographicBase: DAGGER_ALIF,
            rawSegment: DAGGER_ALIF,
            originalMarks: [DAGGER_ALIF],
            origin: 'madd_dropped_before_wasl',
            isRealized: false,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });
        } else {
          pushUnit({
            kind: 'long_vowel',
            phoneme: 'ا',
            orthographicBase: DAGGER_ALIF,
            orthographicCarrier: slot.base,
            rawSegment: DAGGER_ALIF,
            originalMarks: shortVowel ? [shortVowel, DAGGER_ALIF] : [DAGGER_ALIF],
            origin: 'madd_alif_dagger',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });
        }
        continue;
      }

      if (hasTanween) {
        const tanweenMark = slot.marks.find(m => [FATHATAN, DAMMATAN, KASRATAN, INVERTED_DAMMATAN].includes(m)) || FATHATAN;
        const isLastSpokenOfWord = !nextSameWordSlot || (nextSameWordSlot.slotIndex === slots.length - 1 && (nextSameWordSlot.base === 'ا' || nextSameWordSlot.base === 'ى') && !slotGetShortVowel(nextSameWordSlot) && !slotHasShaddah(nextSameWordSlot));

        if (isWordPaused && isLastSpokenOfWord) {
          if (tanweenMark === FATHATAN && slot.base !== 'ة') {
            // إذا كان هناك ألف أو مقصورة تالية تابعة لتنوين الفتح فستصدر مد العوض عند معالجة ذلك الموضع؛ وإلا (نحو سَوَآءً) نصدره هنا
            const hasTrailingSeat = Boolean(nextSameWordSlot && (nextSameWordSlot.base === 'ا' || nextSameWordSlot.base === 'ى'));
            if (!hasTrailingSeat) {
              pushUnit({
                kind: 'long_vowel',
                phoneme: 'ا',
                orthographicBase: tanweenMark,
                rawSegment: tanweenMark,
                originalMarks: [tanweenMark],
                origin: 'madd_iwad_waqf',
                isRealized: true,
                geminationRole: 'none',
                nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
                reason: 'مد عوض عن تنوين الفتح في الوقف (دون ألف مكتوبة بعد التنوين).'
              });
            }
          } else {
            pushUnit({
              kind: 'silent',
              phoneme: null,
              orthographicBase: tanweenMark,
              rawSegment: tanweenMark,
              originalMarks: [tanweenMark],
              origin: 'tanween_dropped_in_waqf',
              isRealized: false,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'سقوط التنوين وحركته عند الوقف بالسكون (أو على التاء المربوطة).'
            });
          }
        } else {
          // في وضع الوصل: أولاً الصائت القصير المقابل لحركة التنوين
          const sv: 'َ' | 'ُ' | 'ِ' = tanweenMark === FATHATAN ? 'َ' : tanweenMark === KASRATAN ? 'ِ' : 'ُ';
          pushUnit({
            kind: 'short_vowel',
            phoneme: sv,
            orthographicBase: tanweenMark,
            rawSegment: tanweenMark,
            originalMarks: [tanweenMark],
            origin: 'tanween_short_vowel',
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });

          // ثانياً النون الساكنة الناتجة عن التنوين لا تتحول آلياً إلى نون؛ بل تتبع السياق الصوتي التالي
          let nextRealAfterTanween: SpokenSlotRef | null = null;
          const idxNow = spokenPosLookup.get(`${wi}:${si}`);
          if (idxNow !== undefined) {
            for (let k = idxNow + 1; k < ayahSpokenStream.length; k++) {
              const cand = ayahSpokenStream[k];
              if (cand.wordIndex === wi && (cand.slot.base === 'ا' || cand.slot.base === 'ى') && !slotGetShortVowel(cand.slot) && !slotHasShaddah(cand.slot)) {
                continue;
              }
              nextRealAfterTanween = cand;
              break;
            }
          }

          const followBehavior = resolveNoonOrTanweenFollowBehavior(
            nextRealAfterTanween?.slot ?? null,
            null
          );

          if (followBehavior.kind === 'izhar') {
            pushUnit({
              kind: 'consonant',
              phoneme: 'ن',
              orthographicBase: tanweenMark,
              rawSegment: tanweenMark,
              originalMarks: [tanweenMark],
              origin: 'tanween_izhar',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'tanween_izhar' }
            });
          } else if (followBehavior.kind === 'iltiqa_sakinayn_wasl') {
            pushUnit({
              kind: 'consonant',
              phoneme: 'ن',
              orthographicBase: tanweenMark,
              rawSegment: tanweenMark,
              originalMarks: [tanweenMark],
              origin: 'tanween_iltiqa_sakinayn',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'tanween_izhar' },
              reason: 'نون التنوين المظهرة المكسورة لالتقاء الساكنين قبل همزة الوصل وصلاً.'
            });
            pushUnit({
              kind: 'short_vowel',
              phoneme: 'ِ',
              orthographicBase: KASRAH,
              rawSegment: KASRAH,
              originalMarks: [KASRAH],
              origin: 'iltiqa_sakinayn_kasrah',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
              reason: 'كسرة التخلص من التقاء الساكنين على نون التنوين قبل همزة الوصل.'
            });
          } else if (followBehavior.kind === 'idgham_total_no_ghunnah' || followBehavior.kind === 'idgham_total_ghunnah') {
            const withGh = followBehavior.kind === 'idgham_total_ghunnah';
            pushUnit({
              kind: 'silent',
              phoneme: null,
              orthographicBase: tanweenMark,
              rawSegment: tanweenMark,
              originalMarks: [tanweenMark],
              origin: 'tanween_idgham_total',
              isRealized: false,
              geminationRole: 'none',
              nasalOverlay: {
                hasKhayshoomOverlap: withGh,
                ghunnahSource: withGh ? 'tanween_idgham_ghunnah' : 'none'
              },
              reason: `إدغام التنوين إدغاماً كاملاً في (${followBehavior.nextConsonant}) المشدد التالي فلا تتولد نون مستقلة.`
            });
          } else if (followBehavior.kind === 'iqlab') {
            pushUnit({
              kind: 'unresolved',
              phoneme: null,
              orthographicBase: tanweenMark,
              rawSegment: tanweenMark,
              originalMarks: [tanweenMark],
              origin: 'tanween_iqlab',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'tanween_iqlab' },
              reason: 'تنوين إقلاب قبل الباء (ميم مخفاة بغنة): لا يُصنَّف نوناً مستقلة ويتطلب سياسة تصنيفية.'
            });
          } else if (followBehavior.kind === 'idgham_naqis') {
            pushUnit({
              kind: 'unresolved',
              phoneme: null,
              orthographicBase: tanweenMark,
              rawSegment: tanweenMark,
              originalMarks: [tanweenMark],
              origin: 'tanween_idgham_naqis',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'tanween_idgham_ghunnah' },
              reason: `تنوين إدغام ناقص بغنة في (${followBehavior.nextConsonant}): لا يتطابق مع نون صامتة مستقلة.`
            });
          } else if (followBehavior.kind === 'ikhfa') {
            pushUnit({
              kind: 'unresolved',
              phoneme: null,
              orthographicBase: tanweenMark,
              rawSegment: tanweenMark,
              originalMarks: [tanweenMark],
              origin: 'tanween_ikhfa',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'tanween_ikhfa' },
              reason: `تنوين إخفاء حقيقي قبل (${followBehavior.nextConsonant}): غنة خيشومية غير محسومة المخرج اللساني.`
            });
          } else {
            // نهاية جملة في وضع الوصل دون كلمة تالية: غير محدد السياق اللاحق
            pushUnit({
              kind: 'unresolved',
              phoneme: null,
              orthographicBase: tanweenMark,
              rawSegment: tanweenMark,
              originalMarks: [tanweenMark],
              origin: 'tanween_end_without_context',
              isRealized: true,
              geminationRole: 'none',
              nasalOverlay: { hasKhayshoomOverlap: true, ghunnahSource: 'tanween_izhar' },
              reason: 'تنوين في نهاية النص في وضع الوصل دون كلمة تالية لحسم حكمه السياقي.'
            });
          }
        }
        continue;
      }

      if (shortVowel && !isFollowedByHomogeneousMadd) {
        if (isWordPaused && si === slots.length - 1) {
          pushUnit({
            kind: 'silent',
            phoneme: null,
            orthographicBase: shortVowel,
            rawSegment: shortVowel,
            originalMarks: [shortVowel],
            origin: 'short_vowel_dropped_in_waqf',
            isRealized: false,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' },
            reason: 'سقوط الحركة القصيرة الأخيرة عند الوقف بالسكون.'
          });
        } else {
          const origin: PhoneticOriginKind =
            shortVowel === 'َ' ? 'short_fathah' : shortVowel === 'ُ' ? 'short_dammah' : 'short_kasrah';
          pushUnit({
            kind: 'short_vowel',
            phoneme: shortVowel,
            orthographicBase: shortVowel,
            rawSegment: shortVowel,
            originalMarks: [shortVowel],
            origin,
            isRealized: true,
            geminationRole: 'none',
            nasalOverlay: { hasKhayshoomOverlap: false, ghunnahSource: 'none' }
          });
        }
      } else if (shortVowel && isFollowedByHomogeneousMadd) {
        absorbedShortVowelSlotIndices.add(si);
      }
    }
  }

  return { units, totalWordsProcessed: lexicalWords.length, ignoredEditorialMarksCount };
}

// ============================================================================
// 5. PUBLIC API
// ============================================================================

export function analyzeWordPhoneticUnits(
  word: string,
  options: PhoneticUnitAnalysisOptions
): PhoneticAnalysisResult {
  const support = checkPhoneticUnitRiwayahSupport(options.riwayah);
  const excludeMuqattaat = options.excludeMuqattaat !== false;

  if (!support.supported) {
    return {
      isSupported: false,
      unsupportedReason: support.reason,
      appliedContext: {
        riwayah: support.riwayah,
        pauseMode: options.pauseMode,
        startMode: options.startMode,
        excludeMuqattaat
      },
      surahNumber: options.surahNumber,
      verseNumber: options.verseNumber,
      totalWordsProcessed: 0,
      ignoredEditorialMarksCount: 0,
      units: [],
      summary: createEmptySummary()
    };
  }

  const tokens = (word || '').trim().split(/\s+/).filter(Boolean);
  const { units, totalWordsProcessed, ignoredEditorialMarksCount } = analyzeWordsSequenceHafs(tokens, options);

  return {
    isSupported: true,
    appliedContext: {
      riwayah: 'hafs',
      pauseMode: options.pauseMode,
      startMode: options.startMode,
      excludeMuqattaat
    },
    surahNumber: options.surahNumber,
    verseNumber: options.verseNumber,
    totalWordsProcessed,
    ignoredEditorialMarksCount,
    units,
    summary: summarizeUnits(units)
  };
}

export function analyzeAyahPhoneticUnits(
  textUthmani: string,
  options: PhoneticUnitAnalysisOptions
): PhoneticAnalysisResult {
  return analyzeWordPhoneticUnits(textUthmani, options);
}

export function analyzeSurahPhoneticUnits(
  ayahs: Array<Pick<QuranAyah, 'numberInSurah' | 'textUthmani'>>,
  surahNumber: number,
  options: Omit<PhoneticUnitAnalysisOptions, 'surahNumber' | 'verseNumber'>
): PhoneticAnalysisResult {
  const support = checkPhoneticUnitRiwayahSupport(options.riwayah);
  const excludeMuqattaat = options.excludeMuqattaat !== false;

  if (!support.supported) {
    return {
      isSupported: false,
      unsupportedReason: support.reason,
      appliedContext: {
        riwayah: support.riwayah,
        pauseMode: options.pauseMode,
        startMode: options.startMode,
        excludeMuqattaat
      },
      surahNumber,
      totalWordsProcessed: 0,
      ignoredEditorialMarksCount: 0,
      units: [],
      summary: createEmptySummary()
    };
  }

  const allUnits: PhoneticUnit[] = [];
  let totalWordsProcessed = 0;
  let ignoredEditorialMarksCount = 0;

  for (const ayah of ayahs || []) {
    const res = analyzeAyahPhoneticUnits(ayah.textUthmani || '', {
      ...options,
      surahNumber,
      verseNumber: ayah.numberInSurah
    });
    allUnits.push(...res.units);
    totalWordsProcessed += res.totalWordsProcessed;
    ignoredEditorialMarksCount += res.ignoredEditorialMarksCount;
  }

  return {
    isSupported: true,
    appliedContext: {
      riwayah: 'hafs',
      pauseMode: options.pauseMode,
      startMode: options.startMode,
      excludeMuqattaat
    },
    surahNumber,
    totalWordsProcessed,
    ignoredEditorialMarksCount,
    units: allUnits,
    summary: summarizeUnits(allUnits)
  };
}
