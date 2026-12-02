/**
 * phonetics.ts
 * Rebuilt Scientific Phonetic & Contextual Tajweed Engine (منظومة التحليل الصوتي والتجويدي الدقيق).
 *
 * This module rigorously separates:
 * 1. Intrinsic Letter Phonetic Traits (الصفات الذاتية للحروف ومخارجها): Letter-level articulation and opposing/non-opposing traits.
 * 2. Text-Derived Contextual Tajweed Events (الأحداث التجويدية السياقية المستمدة من النص المشكول):
 *    - Real Qalqalah (Sughra, Kubra, Akbar) conditioned on explicit or pause-induced sukun (never on voweled letters).
 *    - Ahkam Noon Sakinah & Tanween (Izhar Halqi, Idgham with/without Ghunnah, Iqlab, Ikhfa Haqiqi).
 *    - Ahkam Meem Sakinah (Ikhfa Shafawi, Idgham Shafawi, Izhar Shafawi).
 *    - Noon & Meem Mushaddadatayn (highest rank of Ghunnah).
 *    - Madd Types (Muttasil, Munfasil, Lazim, Aarid lis-Sukoon).
 *    - Tafkheem & Tarqeeq (Emphatic letters, Ra, Lam of Lafz Al-Jalalah).
 *    - Explicit Pause-Mode assumption configuration ('verse_endings' vs 'continuous').
 */

import type { MushafType } from '../types';

// ============================================================================
// 1. INTRINSIC PHONETIC TRAITS (الصفات الذاتية للحروف ومخارجها)
// ============================================================================

export interface LetterPhoneticTraits {
  letter: string;
  name: string;
  // المخارج العامة والخاصة
  generalMakhraj: 'حلق' | 'لسان' | 'شفتان' | 'جوف' | 'خيشوم';
  specificMakhraj: string;
  // الصفات المتضادة
  voice: 'همس' | 'جهر';
  strength: 'شدة' | 'بينية' | 'رخاوة';
  elevation: 'استعلاء' | 'استفال';
  occlusion: 'إطباق' | 'انفتاح';
  // الصفات الذاتية التي لا ضد لها
  qalqalah: boolean; // صفة القوة الذاتية (حروف قطب جد)
  safeer: boolean; // صفير (ص، ز، س)
  leen: boolean; // لين (و، ي)
  inheeraf: boolean; // انحراف (ل، ر)
  takreer: boolean; // تكرير (ر)
  tafashshi: boolean; // تفشي (ش)
  istitalah: boolean; // استطالة (ض)
  ghunnah: boolean; // أصل الغنة كمخرج وصوت ملازم (ن، م)
}

// Phonetic profiles for Arabic consonant/vowel graphemes (28 standard alphabet + standalone hamza 'ء')
export const ARABIC_PHONETIC_PROFILES: Record<string, LetterPhoneticTraits> = {
  'ء': {
    letter: 'ء',
    name: 'همزة مفردة',
    generalMakhraj: 'حلق',
    specificMakhraj: 'أقصى الحلق',
    voice: 'جهر',
    strength: 'شدة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ا': {
    letter: 'ا',
    name: 'ألف',
    generalMakhraj: 'جوف',
    specificMakhraj: 'الجوف (تجويف الحلق والفم الممتد)',
    voice: 'جهر',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ب': {
    letter: 'ب',
    name: 'باء',
    generalMakhraj: 'شفتان',
    specificMakhraj: 'بين الشفتين بانطباقهما',
    voice: 'جهر',
    strength: 'شدة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: true,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ت': {
    letter: 'ت',
    name: 'تاء',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع أصول الثنايا العليا',
    voice: 'همس',
    strength: 'شدة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ث': {
    letter: 'ث',
    name: 'ثاء',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع أطراف الثنايا العليا',
    voice: 'همس',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ج': {
    letter: 'ج',
    name: 'جيم',
    generalMakhraj: 'لسان',
    specificMakhraj: 'وسط اللسان مع ما يحاذيه من الحنك الأعلى',
    voice: 'جهر',
    strength: 'شدة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: true,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ح': {
    letter: 'ح',
    name: 'حاء',
    generalMakhraj: 'حلق',
    specificMakhraj: 'وسط الحلق',
    voice: 'همس',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'خ': {
    letter: 'خ',
    name: 'خاء',
    generalMakhraj: 'حلق',
    specificMakhraj: 'أدنى الحلق مما يلي الفم',
    voice: 'همس',
    strength: 'رخاوة',
    elevation: 'استعلاء',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'د': {
    letter: 'د',
    name: 'دال',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع أصول الثنايا العليا',
    voice: 'جهر',
    strength: 'شدة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: true,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ذ': {
    letter: 'ذ',
    name: 'ذال',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع أطراف الثنايا العليا',
    voice: 'جهر',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ر': {
    letter: 'ر',
    name: 'راء',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مائلاً إلى ظهره مع ما يحاذيه من لثة الثنايا العليا',
    voice: 'جهر',
    strength: 'بينية',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: true,
    takreer: true,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ز': {
    letter: 'ز',
    name: 'زاي',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع فويق الثنايا السفلى (صوت الصفير)',
    voice: 'جهر',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: true,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'س': {
    letter: 'س',
    name: 'سين',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع فويق الثنايا السفلى',
    voice: 'همس',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: true,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ش': {
    letter: 'ش',
    name: 'شين',
    generalMakhraj: 'لسان',
    specificMakhraj: 'وسط اللسان مع الحنك الأعلى (انتشار الريح)',
    voice: 'همس',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: true,
    istitalah: false,
    ghunnah: false
  },
  'ص': {
    letter: 'ص',
    name: 'صاد',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع فويق الثنايا السفلى مع إطباق',
    voice: 'همس',
    strength: 'رخاوة',
    elevation: 'استعلاء',
    occlusion: 'إطباق',
    qalqalah: false,
    safeer: true,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ض': {
    letter: 'ض',
    name: 'ضاد',
    generalMakhraj: 'لسان',
    specificMakhraj: 'إحدى حافتي اللسان أو كلاهما مع الأضراس العليا (استطالة)',
    voice: 'جهر',
    strength: 'رخاوة',
    elevation: 'استعلاء',
    occlusion: 'إطباق',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: true,
    ghunnah: false
  },
  'ط': {
    letter: 'ط',
    name: 'طاء',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع أصول الثنايا العليا مع إطباق',
    voice: 'جهر',
    strength: 'شدة',
    elevation: 'استعلاء',
    occlusion: 'إطباق',
    qalqalah: true,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ظ': {
    letter: 'ظ',
    name: 'ظاء',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع أطراف الثنايا العليا مع إطباق',
    voice: 'جهر',
    strength: 'رخاوة',
    elevation: 'استعلاء',
    occlusion: 'إطباق',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ع': {
    letter: 'ع',
    name: 'عين',
    generalMakhraj: 'حلق',
    specificMakhraj: 'وسط الحلق',
    voice: 'جهر',
    strength: 'بينية',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'غ': {
    letter: 'غ',
    name: 'غين',
    generalMakhraj: 'حلق',
    specificMakhraj: 'أدنى الحلق مما يلي الفم',
    voice: 'جهر',
    strength: 'رخاوة',
    elevation: 'استعلاء',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ف': {
    letter: 'ف',
    name: 'فاء',
    generalMakhraj: 'شفتان',
    specificMakhraj: 'بطن الشفة السفلى مع أطراف الثنايا العليا',
    voice: 'همس',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ق': {
    letter: 'ق',
    name: 'قاف',
    generalMakhraj: 'لسان',
    specificMakhraj: 'أقصى اللسان مع ما يحاذيه من الحنك الأعلى اللحمي',
    voice: 'جهر',
    strength: 'شدة',
    elevation: 'استعلاء',
    occlusion: 'انفتاح',
    qalqalah: true,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ك': {
    letter: 'ك',
    name: 'كاف',
    generalMakhraj: 'لسان',
    specificMakhraj: 'أقصى اللسان أسفل القاف مع الحنك العظمي واللحمي',
    voice: 'همس',
    strength: 'شدة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ل': {
    letter: 'ل',
    name: 'لام',
    generalMakhraj: 'لسان',
    specificMakhraj: 'أدنى حافتي اللسان إلى منتهاها مع لثة الأسنان العليا',
    voice: 'جهر',
    strength: 'بينية',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: true,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'م': {
    letter: 'م',
    name: 'ميم',
    generalMakhraj: 'شفتان',
    specificMakhraj: 'انطباق الشفتين مع غنة ملازمة من الخيشوم',
    voice: 'جهر',
    strength: 'بينية',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: true
  },
  'ن': {
    letter: 'ن',
    name: 'نون',
    generalMakhraj: 'لسان',
    specificMakhraj: 'طرف اللسان مع لثة الثنايا العليا مع غنة ملازمة من الخيشوم',
    voice: 'جهر',
    strength: 'بينية',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: true
  },
  'ه': {
    letter: 'ه',
    name: 'هاء',
    generalMakhraj: 'حلق',
    specificMakhraj: 'أقصى الحلق',
    voice: 'همس',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'و': {
    letter: 'و',
    name: 'واو',
    generalMakhraj: 'شفتان',
    specificMakhraj: 'انضمام الشفتين مع فرجة يسيرة',
    voice: 'جهر',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  },
  'ي': {
    letter: 'ي',
    name: 'ياء',
    generalMakhraj: 'لسان',
    specificMakhraj: 'وسط اللسان مع ما يحاذيه من الحنك الأعلى',
    voice: 'جهر',
    strength: 'رخاوة',
    elevation: 'استفال',
    occlusion: 'انفتاح',
    qalqalah: false,
    safeer: false,
    leen: false,
    inheeraf: false,
    takreer: false,
    tafashshi: false,
    istitalah: false,
    ghunnah: false
  }
};

export interface UnclassifiedPhoneticCategory {
  symbol: string;
  count: number;
  percentage: number;
  reason: string;
}

const UNCLASSIFIED_PHONETIC_REASONS: Record<string, string> = {
  'ٮ': 'فئة رسمية مجرّدة من الإعجام تجمع الباء والتاء والثاء (تختلف مخارجها بين الشفتين واللسان وصفاتها بين الجهر والهمس والشدة والرخاوة)',
  'ڡ': 'فئة رسمية مجرّدة من الإعجام تجمع الفاء والقاف (تختلف مخارجهما بين الشفتين واللسان وصفاتها بين الهمس والجهر والاستفال والاستعلاء)',
  'لا': 'وحدة إملائية مركّبة تجمع اللام والألف (لكل منهما مخرج وصفات صوتية مستقلة)',
  'ى': 'فئة رسمية تمثل الألف المقصورة أو الياء المهملة من النقط (تختلف صوتياً بين المد الألفي والياء الصامتة/المدية)',
  'ة': 'تاء مربوطة ذات تحقق صوتي مزدوج (هاءً حلقية عند الوقف وتاءً لسانية عند الوصل)',
  'ٰ': 'ألف خنجرية مضبوطة كوحدة إحصائية مستقلة خارج قائمة الحروف الصامتة القياسية'
};

export function getUnclassifiedPhoneticReason(symbol: string): string {
  return (
    UNCLASSIFIED_PHONETIC_REASONS[symbol] ||
    'فئة أو رمز إحصائي مخصّص لا يملك تصنيفاً صوتياً أحادياً في جدول المخارج والصفات'
  );
}

export interface SurahPhoneticStats {
  totalLetters: number; // Full statistical unit denominator (classified + unclassified)
  classifiedLetters: number;
  unclassifiedLetters: number;
  classifiedCoveragePercentage: number;
  unclassifiedPercentage: number;
  unclassifiedBreakdown: UnclassifiedPhoneticCategory[];
  // المخارج العامة
  makharij: {
    halq: { count: number; percentage: number }; // حلق
    lisan: { count: number; percentage: number }; // لسان
    shafatan: { count: number; percentage: number }; // شفتان
    jawf: { count: number; percentage: number }; // جوف
  };
  // الصفات المتضادة
  voice: {
    hams: { count: number; percentage: number }; // همس (فحثه شخص سكت)
    jahr: { count: number; percentage: number }; // جهر
  };
  strength: {
    shiddah: { count: number; percentage: number }; // شدة (أجد قط بكت)
    bayniyyah: { count: number; percentage: number }; // بينية (لن عمر)
    rakhawah: { count: number; percentage: number }; // رخاوة
  };
  elevation: {
    istiila: { count: number; percentage: number }; // استعلاء (تفخيم: خص ضغط قظ)
    istifal: { count: number; percentage: number }; // استفال (ترقيق)
  };
  occlusion: {
    itbaq: { count: number; percentage: number }; // إطباق (ص، ض، ط، ظ)
    infitah: { count: number; percentage: number }; // انفتاح
  };
  // الصفات الذاتية الخاصة (الملازمة لطبيعة الحرف)
  specialTraits: {
    qalqalah: { count: number; percentage: number }; // حروف قطب جد الذاتية
    safeer: { count: number; percentage: number }; // ص، ز، س
    leen: { count: number; percentage: number }; // و، ي
    ghunnah: { count: number; percentage: number }; // ن، م كأصل مخرج
    takreer: { count: number; percentage: number }; // ر
    inheeraf: { count: number; percentage: number }; // ل، ر
    tafashshi: { count: number; percentage: number }; // ش
    istitalah: { count: number; percentage: number }; // ض
  };
}

/**
 * Calculates complete intrinsic phonetic distribution from letter frequency counts.
 * Preserves the full input unit sum as denominator (`totalLetters`), and explicitly tracks
 * categories lacking an unambiguous phonetic classification (`unclassifiedBreakdown`) without dropping them.
 */
export function calculatePhoneticStats(letterCounts: Record<string, number>): SurahPhoneticStats {
  let totalLetters = 0;
  let classifiedLetters = 0;
  let unclassifiedLetters = 0;
  const unclassifiedCounts: Record<string, number> = {};

  let halq = 0, lisan = 0, shafatan = 0, jawf = 0;
  let hams = 0, jahr = 0;
  let shiddah = 0, bayniyyah = 0, rakhawah = 0;
  let istiila = 0, istifal = 0;
  let itbaq = 0, infitah = 0;
  let qalqalah = 0, safeer = 0, leen = 0, ghunnah = 0;
  let takreer = 0, inheeraf = 0, tafashshi = 0, istitalah = 0;

  for (const [letter, rawCount] of Object.entries(letterCounts || {})) {
    const count = Number.isFinite(rawCount) && rawCount > 0 ? rawCount : 0;
    if (count === 0) continue;

    // Always include every unit from the active statistical standard in the denominator
    totalLetters += count;

    const profile = ARABIC_PHONETIC_PROFILES[letter];
    if (!profile) {
      unclassifiedLetters += count;
      unclassifiedCounts[letter] = (unclassifiedCounts[letter] || 0) + count;
      continue;
    }

    classifiedLetters += count;

    // المخارج
    if (profile.generalMakhraj === 'حلق') halq += count;
    else if (profile.generalMakhraj === 'لسان') lisan += count;
    else if (profile.generalMakhraj === 'شفتان') shafatan += count;
    else if (profile.generalMakhraj === 'جوف') jawf += count;

    // الصفات المتضادة
    if (profile.voice === 'همس') hams += count;
    else jahr += count;

    if (profile.strength === 'شدة') shiddah += count;
    else if (profile.strength === 'بينية') bayniyyah += count;
    else rakhawah += count;

    if (profile.elevation === 'استعلاء') istiila += count;
    else istifal += count;

    if (profile.occlusion === 'إطباق') itbaq += count;
    else infitah += count;

    // الصفات التي لا ضد لها
    if (profile.qalqalah) qalqalah += count;
    if (profile.safeer) safeer += count;
    if (profile.leen) leen += count;
    if (profile.ghunnah) ghunnah += count;
    if (profile.takreer) takreer += count;
    if (profile.inheeraf) inheeraf += count;
    if (profile.tafashshi) tafashshi += count;
    if (profile.istitalah) istitalah += count;
  }

  const pct = (val: number) => (totalLetters > 0 ? Number(((val / totalLetters) * 100).toFixed(2)) : 0);

  const unclassifiedBreakdown: UnclassifiedPhoneticCategory[] = Object.entries(unclassifiedCounts)
    .map(([symbol, count]) => ({
      symbol,
      count,
      percentage: pct(count),
      reason: getUnclassifiedPhoneticReason(symbol)
    }))
    .sort((a, b) => b.count - a.count || a.symbol.localeCompare(b.symbol));

  return {
    totalLetters,
    classifiedLetters,
    unclassifiedLetters,
    classifiedCoveragePercentage: pct(classifiedLetters),
    unclassifiedPercentage: pct(unclassifiedLetters),
    unclassifiedBreakdown,
    makharij: {
      halq: { count: halq, percentage: pct(halq) },
      lisan: { count: lisan, percentage: pct(lisan) },
      shafatan: { count: shafatan, percentage: pct(shafatan) },
      jawf: { count: jawf, percentage: pct(jawf) }
    },
    voice: {
      hams: { count: hams, percentage: pct(hams) },
      jahr: { count: jahr, percentage: pct(jahr) }
    },
    strength: {
      shiddah: { count: shiddah, percentage: pct(shiddah) },
      bayniyyah: { count: bayniyyah, percentage: pct(bayniyyah) },
      rakhawah: { count: rakhawah, percentage: pct(rakhawah) }
    },
    elevation: {
      istiila: { count: istiila, percentage: pct(istiila) },
      istifal: { count: istifal, percentage: pct(istifal) }
    },
    occlusion: {
      itbaq: { count: itbaq, percentage: pct(itbaq) },
      infitah: { count: infitah, percentage: pct(infitah) }
    },
    specialTraits: {
      qalqalah: { count: qalqalah, percentage: pct(qalqalah) },
      safeer: { count: safeer, percentage: pct(safeer) },
      leen: { count: leen, percentage: pct(leen) },
      ghunnah: { count: ghunnah, percentage: pct(ghunnah) },
      takreer: { count: takreer, percentage: pct(takreer) },
      inheeraf: { count: inheeraf, percentage: pct(inheeraf) },
      tafashshi: { count: tafashshi, percentage: pct(tafashshi) },
      istitalah: { count: istitalah, percentage: pct(istitalah) }
    }
  };
}

// ============================================================================
// 2. CONTEXTUAL TAJWEED & TEXT-DERIVED PHONETIC ENGINE
// (الأحداث التجويدية المستخرجة حتمياً من النص المشكول)
//
// ملاحظة منهجية وتوثيق نطاق الرواية:
// - يطبق هذا المحرك القواعد التجويدية الدقيقة وفق رواية حفص عن عاصم من طريق الشاطبية.
// - الفروق الخاصة برواية ورش عن نافع (كنقل حركة الهمز، وتغليظ اللام بعد الصاد والطاء والظاء،
//   وترقيق الراء بشروطها المغاربية، ومد البدل 4/6 حركات) تقع خارج نطاق التطبيق الحالي.
// - يفصل المحرك بصرامة بين:
//   أ) الصفات الذاتية الدائمة للحروف ومخارجها (Intrinsic Traits).
//   ب) الأحكام التجويدية السياقية الحتمية (Contextual Events).
//   ج) افتراضات الوقف والرواية (Assumptions مثل الوقف على رؤوس الآي verse_endings مقابل continuous).
// ============================================================================

export type TajweedPauseMode = 'verse_endings' | 'continuous';

export type TajweedRiwayah = 'hafs' | 'warsh';
export type TajweedRiwayahInput = TajweedRiwayah | MushafType | 'unspecified' | (string & {});

export interface TajweedCompatibilityResult {
  supported: boolean;
  riwayah: TajweedRiwayah | 'unspecified' | string;
  labelArabic: string;
  reason?: string;
}

export function resolveTajweedRiwayah(
  input?: TajweedRiwayahInput | null
): TajweedRiwayah | 'unspecified' | string {
  if (typeof input !== 'string') return 'unspecified';
  const normalized = input.trim().toLowerCase();
  if (!normalized || normalized === 'unspecified') return 'unspecified';
  if (normalized === 'hafs' || normalized === 'kufi') return 'hafs';
  if (normalized === 'warsh' || normalized === 'madani') return 'warsh';
  return normalized;
}

export function checkTajweedRiwayahCompatibility(
  input?: TajweedRiwayahInput | null
): TajweedCompatibilityResult {
  const riwayah = resolveTajweedRiwayah(input);
  if (riwayah === 'hafs') {
    return {
      supported: true,
      riwayah: 'hafs',
      labelArabic: 'حفص عن عاصم (الكوفي)'
    };
  }
  if (riwayah === 'warsh') {
    return {
      supported: false,
      riwayah: 'warsh',
      labelArabic: 'ورش عن نافع (المدني)',
      reason:
        'محرك التحليل التجويدي السياقي مضبوط حالياً وفق قواعد رواية حفص عن عاصم من طريق الشاطبية فقط، ولا يدعم رواية ورش عن نافع بصورة مكتملة؛ لذا أُوقف التحليل التجويدي السياقي منعاً لتطبيق أحكام حفص على نص ورش.'
    };
  }
  return {
    supported: false,
    riwayah,
    labelArabic: riwayah === 'unspecified' ? 'غير محددة' : String(riwayah),
    reason:
      riwayah === 'unspecified'
        ? 'تعذّر التحقق من توافق الرواية لغياب هوية الرواية؛ يشترط محرك التحليل التجويدي السياقي تمرير هوية الرواية صراحةً (حفص عن عاصم فقط).'
        : `الرواية المحددة (${riwayah}) غير مدعومة حالياً في محرك التحليل التجويدي السياقي (المدعوم حالياً: حفص عن عاصم فقط).`
  };
}

export type TajweedEventCategory =
  | 'qalqalah'
  | 'noon_tanween'
  | 'meem_sakinah'
  | 'mushaddad_ghunnah'
  | 'tafkheem_tarqeeq'
  | 'madd'
  | 'leen';

export interface TajweedEvent {
  id: string;
  category: TajweedEventCategory;
  ruleType: string;
  nameArabic: string;
  description: string;
  word: string;
  verseNumber: number;
  letter: string;
  snippet?: string;
}

export interface RuleCategoryBreakdown {
  count: number;
  percentage: number;
  examples: TajweedEvent[];
}

export interface SurahTajweedAnalysis {
  surahNumber: number;
  riwayah: string;
  isSupported: boolean;
  unsupportedReason?: string;
  totalAyahs: number;
  totalWords: number;
  pauseMode: TajweedPauseMode;

  // 1. القلقلة
  qalqalah: {
    total: number;
    sughra: RuleCategoryBreakdown; // صغرى (سكون أصلي موصول)
    kubra: RuleCategoryBreakdown;  // كبرى (موقوف عليه غير مشدد)
    akbar: RuleCategoryBreakdown;  // أكبر (مشدد موقوف عليه)
  };

  // 2. أحكام النون الساكنة والتنوين
  noonTanween: {
    total: number;
    izharHalqi: RuleCategoryBreakdown;
    idghamWithGhunnah: RuleCategoryBreakdown;
    idghamWithoutGhunnah: RuleCategoryBreakdown;
    iqlab: RuleCategoryBreakdown;
    ikhfaHaqiqi: RuleCategoryBreakdown;
  };

  // 3. أحكام الميم الساكنة
  meemSakinah: {
    total: number;
    ikhfaShafawi: RuleCategoryBreakdown;
    idghamShafawi: RuleCategoryBreakdown;
    izharShafawi: RuleCategoryBreakdown;
  };

  // 4. النون والميم المشددتان
  mushaddadGhunnah: {
    total: number;
    noon: RuleCategoryBreakdown;
    meem: RuleCategoryBreakdown;
  };

  // 5. هرم ومراتب الغنة التجويدية
  ghunnahHierarchy: {
    akmal: number;   // أكمل ما تكون: مشدد ومدغم كامل بغنة
    kamilah: number; // كاملة: مدغم ناقص بغنة، إخفاء حقيقي وشفوي، إقلاب
    naqisah: number; // ناقصة: إظهار حلقي وشفوي
    totalEvents: number;
  };

  // 6. التفخيم والترقيق السياقي
  tafkheemTarqeeq: {
    totalEmphaticLetters: number; // حروف خص ضغط قظ
    raMufakhkhamah: RuleCategoryBreakdown;
    raMuraqqaqah: RuleCategoryBreakdown;
    lamLafzJalalahMufakhkhamah: RuleCategoryBreakdown;
    lamLafzJalalahMuraqqaqah: RuleCategoryBreakdown;
  };

  // 7. أحكام المدود
  madd: {
    total: number;
    maddTabii: RuleCategoryBreakdown;
    maddMuttasil: RuleCategoryBreakdown;
    maddMunfasil: RuleCategoryBreakdown;
    maddLazim: RuleCategoryBreakdown;
    maddAarid: RuleCategoryBreakdown;
    maddIwad: RuleCategoryBreakdown;
    maddBadal: RuleCategoryBreakdown;
  };

  // 8. أحكام حرفي اللين (الواو والياء الساكنتان المفتوح ما قبلهما)
  leen: {
    total: number;
    wawLeen: RuleCategoryBreakdown;
    yaLeen: RuleCategoryBreakdown;
  };

  // الكثافات الإحصائية
  densities: {
    qalqalahPerAyah: number;
    ghunnahEventsPerAyah: number;
    noonTanweenPerAyah: number;
    maddPerAyah: number;
    totalTajweedEventsPerAyah: number;
  };

  allEvents: TajweedEvent[];
}

// Classical phonetic sets
export const QALQALAH_LETTERS = new Set(['ق', 'ط', 'ب', 'ج', 'د']);
export const HALQI_LETTERS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ', 'ه', 'ع', 'ح', 'غ', 'خ']);
export const HAMZAT_QAT_LETTERS = new Set(['ء', 'أ', 'إ', 'ؤ', 'ئ']);
export const IDGHAM_GHUNNAH_LETTERS = new Set(['ي', 'ن', 'م', 'و']);
export const IDGHAM_NO_GHUNNAH_LETTERS = new Set(['ل', 'ر']);
export const IKHFA_LETTERS = new Set(['ص', 'ذ', 'ث', 'ك', 'ج', 'ش', 'ق', 'س', 'د', 'ط', 'ز', 'ف', 'ت', 'ض', 'ظ']);
export const EMPHATIC_LETTERS = new Set(['خ', 'ص', 'ض', 'غ', 'ط', 'ق', 'ظ']); // خص ضغط قظ

// Quranic Unicode Marks
const SUKUN = '\u0652';
const SUKUN_ALT = '\u06E1'; // Quranic jazm mark (head of khah)
const SHADDAH = '\u0651';
const FATHAH = '\u064E';
const DAMMAH = '\u064F';
const KASRAH = '\u0650';
const FATHATAN = '\u064B';
const DAMMATAN = '\u064C';
const KASRATAN = '\u064D';
const DAMMATAN_ALT = '\u065E'; // Quranic inverted dammatan
const MADDAH = '\u0653';
const IQLAB_MEEM_1 = '\u06E2'; // ۢ — الميم الصغيرة العلوية (ترد للإقلاب وللتنوين المركب/المتتابع في الرسم العثماني)
const IQLAB_MEEM_2 = '\u06ED'; // ۭ — الميم الصغيرة السفلية (ترد لإقلاب الكسر ولتنوين الإدغام والإخفاء في الرسم العثماني)
const SIFR_MUSTADIR = '\u06DF'; // ۟ — الصفر المستدير: حرف زائد رسماً ساقط لفظاً وصلاً ووقفاً
const SMALL_WAW = '\u06E5'; // ۥ — الواو الصغيرة المدية بعد الهمزة (نحو ٱلْمَوْءُۥدَةُ)
const SMALL_YAA = '\u06E6'; // ۦ — الياء الصغيرة المدية بعد الهمزة (نحو إِۦلَٰفِهِمْ)
const SMALL_NOON = '\u06E8'; // ۨ — النون الصغيرة الساكنة المثبتة نطقاً (نحو نُۨجِى 21:88)

export function isQuranicDiacritic(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 0x064B && code <= 0x065F) || code === 0x0670 || (code >= 0x06D6 && code <= 0x06ED);
}

export interface LetterUnit {
  base: string;
  diacritics: string;
  hasSukun: boolean;
  hasShaddah: boolean;
  hasVowel: boolean;
  hasFathah: boolean;
  hasDammah: boolean;
  hasKasrah: boolean;
  hasTanween: boolean;
  hasIqlabSign: boolean; // وجود رمز الميم الصغيرة (U+06E2 أو U+06ED) في الرسم؛ لا يثبت الإقلاب بمفرده دون مجيء الباء
  hasMaddah: boolean;
  hasDaggerAlif: boolean;
  hasHamzahAbove: boolean;
  hasSifrMustadir: boolean; // وجود علامة الصفر المستدير (U+06DF): يسقط الحرف لفظاً في الوصل والوقف ولا يُمد
  isSmallNoon?: boolean; // تمييز النون الصغيرة الساكنة (U+06E8) عن النون الأصلية
}

export function parseWordUnits(word: string): LetterUnit[] {
  // Strip BOM and Quranic waqf markers (ۖ ۗ ۚ ۙ ۘ ۜ ۞ ۩)
  const cleanWord = word.replace(/[\uFEFF\u06D6-\u06DC\u06DE\u06E9]/g, '');
  const units: LetterUnit[] = [];
  const chars = Array.from(cleanWord);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === SMALL_NOON) {
      units.push({
        base: 'ن',
        diacritics: SMALL_NOON,
        hasSukun: true,
        hasShaddah: false,
        hasVowel: false,
        hasFathah: false,
        hasDammah: false,
        hasKasrah: false,
        hasTanween: false,
        hasIqlabSign: false,
        hasMaddah: false,
        hasDaggerAlif: false,
        hasHamzahAbove: false,
        hasSifrMustadir: false,
        isSmallNoon: true
      });
      continue;
    }
    if (isQuranicDiacritic(ch)) continue;

    let d = '';
    while (i + 1 < chars.length && chars[i + 1] !== SMALL_NOON && isQuranicDiacritic(chars[i + 1])) {
      d += chars[++i];
    }

    units.push({
      base: ch,
      diacritics: d,
      hasSukun: d.includes(SUKUN) || d.includes(SUKUN_ALT),
      hasShaddah: d.includes(SHADDAH),
      hasVowel:
        d.includes(FATHAH) ||
        d.includes(DAMMAH) ||
        d.includes(KASRAH) ||
        d.includes(FATHATAN) ||
        d.includes(DAMMATAN) ||
        d.includes(KASRATAN) ||
        d.includes(DAMMATAN_ALT),
      hasFathah: d.includes(FATHAH) || d.includes(FATHATAN),
      hasDammah: d.includes(DAMMAH) || d.includes(DAMMATAN) || d.includes(DAMMATAN_ALT),
      hasKasrah: d.includes(KASRAH) || d.includes(KASRATAN),
      hasTanween: d.includes(FATHATAN) || d.includes(DAMMATAN) || d.includes(KASRATAN) || d.includes(DAMMATAN_ALT),
      hasIqlabSign: d.includes(IQLAB_MEEM_1) || d.includes(IQLAB_MEEM_2),
      hasMaddah: d.includes(MADDAH),
      hasDaggerAlif: d.includes('ٰ'),
      hasHamzahAbove: d.includes('ٔ'),
      hasSifrMustadir: d.includes(SIFR_MUSTADIR)
    });
  }

  return units;
}

// ============================================================================
// MODULAR RULE DETECTORS (دوال فحص القواعد التجويدية الدقيقة)
// ============================================================================

export interface MaddDetectionResult {
  ruleType: 'madd_tabii' | 'madd_muttasil' | 'madd_munfasil' | 'madd_lazim' | 'madd_aarid' | 'madd_iwad' | 'madd_badal';
  nameArabic: string;
  description: string;
  letter: string;
}

/**
 * دالة اكتشاف نوع المد (detectMaddType):
 * تكتشف حرف المد ونوعه حتمياً من السياق المشكول دون اشتراط وجود علامة المدة (ٓ).
 * تفصل بين المد الطبيعي واللين والمدود الفرعية (المتصل، المنفصل، اللازم، العارض).
 */
export function detectMaddType(
  unit: LetterUnit,
  uIdx: number,
  units: LetterUnit[],
  rawWord: string,
  isLastWordOfAyah: boolean,
  pauseMode: TajweedPauseMode,
  nextWordUnits: LetterUnit[]
): MaddDetectionResult | null {
  const isSifrMustadirUnit = (u: LetterUnit): boolean =>
    Boolean(u.hasSifrMustadir || u.diacritics.includes(SIFR_MUSTADIR));

  // الحرف الحامل للصفر المستدير (U+06DF) زائد رسماً ساقط لفظاً وصلاً ووقفاً فلا يكون حرف مد إطلاقاً
  if (isSifrMustadirUnit(unit)) {
    return null;
  }

  // إسقاط الأحرف الحاملة للصفر المستدير من تسلسل الكلمة والكلمة التالية عند فحص السياق والوقف
  const spokenUnits: LetterUnit[] = [];
  let sIdx = -1;
  for (let i = 0; i < units.length; i++) {
    if (!isSifrMustadirUnit(units[i])) {
      if (i === uIdx) {
        sIdx = spokenUnits.length;
      }
      spokenUnits.push(units[i]);
    }
  }
  if (sIdx === -1) {
    return null;
  }

  const spokenNextWordUnits = nextWordUnits.filter(u => !isSifrMustadirUnit(u));
  const prev = sIdx > 0 ? spokenUnits[sIdx - 1] : null;
  const nextCons = sIdx + 1 < spokenUnits.length ? spokenUnits[sIdx + 1] : null;

  const isHamzatQatUnit = (u: LetterUnit): boolean =>
    HAMZAT_QAT_LETTERS.has(u.base) ||
    (u.base === 'ـ' && (u.hasHamzahAbove || u.diacritics.includes('\u0655')));
  const isBadalHamzaUnit = isHamzatQatUnit;

  // 1. الألف الخنجرية (Dagger Alif) على حرف مستقل (مثل: مَٰلِكِ، ٱلرَّحْمَٰنِ، هَٰذَا، ٱلرِّبَوٰٓا۟، ٱلْـَٰٔنَ)
  if (unit.hasDaggerAlif && unit.base !== 'ا' && unit.base !== 'ى') {
    const isHamzaDaggerBadal =
      isBadalHamzaUnit(unit) &&
      !unit.hasTanween &&
      !unit.hasSukun &&
      !unit.hasShaddah &&
      (unit.hasFathah || !unit.hasVowel);

    // مد لازم: ألف خنجرية محمولة على الهمزة تلاها ساكن أصلي أو مشدد في نفس الكلمة
    if (isHamzaDaggerBadal && nextCons && (nextCons.hasShaddah || nextCons.hasSukun)) {
      return {
        ruleType: 'madd_lazim',
        nameArabic: 'مد لازم كلمي',
        description: 'ألف خنجرية مدية ملاصقة لساكن أصلي أو مشدد في كلمتها تمد 6 حركات لزوماً',
        letter: 'ا'
      };
    }

    // مد متصل حقيقي أو منفصل حكمي: ألف خنجرية تلتها همزة قطع في نفس الرسم الكتابي
    if (nextCons && isHamzatQatUnit(nextCons)) {
      const hasSingleOpenPrefix =
        sIdx === 1 &&
        prev !== null &&
        (prev.base === 'و' || prev.base === 'ف' || prev.base === 'أ') &&
        prev.hasFathah &&
        !prev.hasShaddah &&
        !prev.hasSukun &&
        !prev.hasTanween;

      const isHukmiMunfasil =
        (unit.base === 'ي' || unit.base === 'ه') &&
        unit.hasFathah &&
        !unit.hasShaddah &&
        !unit.hasSukun &&
        !unit.hasTanween &&
        (sIdx === 0 || hasSingleOpenPrefix) &&
        nextCons.base !== 'ئ';

      if (isHukmiMunfasil) {
        return {
          ruleType: 'madd_munfasil',
          nameArabic: 'مد منفصل جائز (حكمي)',
          description: 'ياء النداء أو هاء التنبيه المتصلتان رسماً بهمزة قطع في أول الكلمة التالية (4-5 حركات)',
          letter: 'ا'
        };
      }

      return {
        ruleType: 'madd_muttasil',
        nameArabic: 'مد متصل واجب',
        description: 'ألف خنجرية مدية تلتها همزة قطع ملاصقة في نفس الكلمة (4-5 حركات)',
        letter: 'ا'
      };
    }

    // مد منفصل: ألف خنجرية في طرف الكلمة المنطوق تلتها همزة قطع في أول الكلمة التالية
    if (sIdx === spokenUnits.length - 1 && spokenNextWordUnits.length > 0) {
      const firstNext = spokenNextWordUnits[0];
      if (isHamzatQatUnit(firstNext)) {
        return {
          ruleType: 'madd_munfasil',
          nameArabic: 'مد منفصل جائز',
          description: 'ألف خنجرية في طرف الكلمة وأول الكلمة التالية همزة قطع (4-5 حركات)',
          letter: 'ا'
        };
      }
    }

    // مد عارض للسكون: ألف خنجرية قبل الحرف الأخير المنطوق الموقوف عليه عارضاً في رأس الآية
    if (isLastWordOfAyah && pauseMode === 'verse_endings' && sIdx === spokenUnits.length - 2) {
      return {
        ruleType: 'madd_aarid',
        nameArabic: 'مد عارض للسكون',
        description: 'ألف خنجرية قبل الحرف الأخير الموقوف عليه عارضاً في رأس الآية (2، 4، 6 حركات)',
        letter: 'ا'
      };
    }

    // سقوط حرف المد وصلاً لالتقاء الساكنين قبل همزة الوصل (ٱ)
    if (sIdx === spokenUnits.length - 1 && spokenNextWordUnits.length > 0 && spokenNextWordUnits[0].base === 'ٱ') {
      return null;
    }

    if (isHamzaDaggerBadal) {
      return {
        ruleType: 'madd_badal',
        nameArabic: 'مد بدل (ألف خنجرية)',
        description: 'همزة متقدمة على ألف خنجرية مدية مجانسة لفتحها (حركتان)',
        letter: 'ا'
      };
    }

    // المد الطبيعي للألف الخنجرية
    return {
      ruleType: 'madd_tabii',
      nameArabic: 'مد طبيعي (ألف خنجرية)',
      description: 'ألف خنجرية ساكنة مفتوح ما قبلها لا يتبعها همز ولا سكون (حركتان)',
      letter: 'ا'
    };
  }

  // 1b. الواو الصغيرة (U+06E5) والياء الصغيرة (U+06E6) بعد الهمزة (مثل: ٱلْمَوْءُۥدَةُ 81:8، إِۦلَٰفِهِمْ 106:2)
  if (isBadalHamzaUnit(unit) && !unit.hasTanween && !unit.hasSukun && !unit.hasShaddah) {
    const hasHamzaSmallWaw = unit.diacritics.includes(SMALL_WAW) && unit.hasDammah;
    const hasHamzaSmallYa = unit.diacritics.includes(SMALL_YAA) && unit.hasKasrah;
    if (hasHamzaSmallWaw || hasHamzaSmallYa) {
      const smallMaddLetter = hasHamzaSmallWaw ? 'و' : 'ي';
      if (nextCons && (nextCons.hasShaddah || nextCons.hasSukun)) {
        return {
          ruleType: 'madd_lazim',
          nameArabic: 'مد لازم كلمي',
          description: 'حرف مد ملاصق لساكن أصلي أو مشدد في كلمته يمد 6 حركات لزوماً',
          letter: smallMaddLetter
        };
      }
      if (nextCons && isHamzatQatUnit(nextCons)) {
        return {
          ruleType: 'madd_muttasil',
          nameArabic: 'مد متصل واجب',
          description: 'حرف مد بعده همزة قطع متصلة ملاصقة به في نفس الكلمة يمد 4-5 حركات وجوباً',
          letter: smallMaddLetter
        };
      }
      if (sIdx === spokenUnits.length - 1 && spokenNextWordUnits.length > 0 && isHamzatQatUnit(spokenNextWordUnits[0])) {
        return {
          ruleType: 'madd_munfasil',
          nameArabic: 'مد منفصل جائز',
          description: 'حرف مد في آخر الكلمة وأول الكلمة التالية همزة قطع يمد 4-5 حركات جوازاً',
          letter: smallMaddLetter
        };
      }
      if (isLastWordOfAyah && pauseMode === 'verse_endings' && sIdx === spokenUnits.length - 2) {
        return {
          ruleType: 'madd_aarid',
          nameArabic: 'مد عارض للسكون',
          description: 'حرف مد حقيقي قبل الحرف الأخير الموقوف عليه عارضاً في رأس الآية (يمد 2 أو 4 أو 6 حركات)',
          letter: smallMaddLetter
        };
      }
      if (sIdx === spokenUnits.length - 1 && spokenNextWordUnits.length > 0 && spokenNextWordUnits[0].base === 'ٱ') {
        return null;
      }
      return {
        ruleType: 'madd_badal',
        nameArabic: 'مد بدل',
        description: 'همزة متقدمة على حرف مد صغير مجانس لحركتها (حركتان)',
        letter: smallMaddLetter
      };
    }
  }

  // 2. حالة خاصة منضبطة لكلمة "إِيَّاكَ":
  // الحرف المدي المقصود في "إِيَّاكَ" هو الياء المدية بعد الكسرة اللازمة (ya madd)،
  // والألف اللاحقة لا تفسر كمد منفصل أو متعارض مع مد الياء.
  if (rawWord.includes('إِيَّاكَ')) {
    if (unit.base === 'ي') {
      return {
        ruleType: 'madd_tabii',
        nameArabic: 'مد طبيعي (ياء مدية)',
        description: 'ياء مدية مسبوقة بكسرة لازمة تمد حركتين',
        letter: 'ي'
      };
    }
    if (unit.base === 'ا') {
      return null;
    }
  }

  // 2b. مد العوض (Madd al-'Iwad):
  // يُرصد حصراً عند الوقف على رأس الآية (pauseMode === 'verse_endings') على آخر وحدة منطوقة في الكلمة:
  // - تنوين الفتح المتلو بألف مكتوبة (رَقِيبًۭا، مَّرِيٓـًۭٔا) عدا التاء المربوطة،
  // - أو الهمزة المتطرفة/حاملها المنونة بالفتح دون ألف مكتوبة (مثل: إِنشَآءًۭ 56:35).
  // (تُستبعد التاء المربوطة ةً ويُترك رسم ـًى لمسار المد الطبيعي عند الوقف.)
  if (isLastWordOfAyah && pauseMode === 'verse_endings' && sIdx === spokenUnits.length - 1) {
    const isIwadAfterWrittenAlif =
      unit.base === 'ا' &&
      !unit.hasVowel &&
      !unit.hasSukun &&
      !unit.hasShaddah &&
      prev !== null &&
      prev.hasTanween &&
      prev.hasFathah &&
      prev.base !== 'ة';

    const isBareHamzaTanweenIwad =
      (HAMZAT_QAT_LETTERS.has(unit.base) || unit.hasHamzahAbove) &&
      unit.base !== 'ة' &&
      unit.hasTanween &&
      unit.hasFathah &&
      !unit.hasDaggerAlif;

    if (isIwadAfterWrittenAlif || isBareHamzaTanweenIwad) {
      return {
        ruleType: 'madd_iwad',
        nameArabic: 'مد عوض',
        description: 'الوقف على تنوين الفتح بألف مدية مقدارها حركتان عوضاً عن التنوين',
        letter: 'ا'
      };
    }
  }

  // 3. حروف المد الأصلية الصريحة: الألف والواو والياء والألف المقصورة
  let isMaddLetter = false;
  let maddLetterChar = '';

  if (unit.base === 'ا') {
    // الألف المدية: ألف ساكنة (خالية من الحركات والسكون والشدة) مسبوقة بفتح (ـَا)
    if (!unit.hasVowel && !unit.hasSukun && !unit.hasShaddah && prev && prev.hasFathah && !prev.hasTanween) {
      isMaddLetter = true;
      maddLetterChar = 'ا';
    }
  } else if (unit.base === 'و') {
    // الواو المدية: واو ساكنة خالية من الحركة مسبوقة بضم (ـُو)
    // تنبيه حاسم: إذا سبقت بفتح فهي واو لين وليست حرف مد.
    if (!unit.hasVowel && !unit.hasSukun && !unit.hasShaddah && prev && prev.hasDammah) {
      isMaddLetter = true;
      maddLetterChar = 'و';
    }
  } else if (unit.base === 'ي') {
    // الياء المدية: ياء ساكنة خالية من الحركة مسبوقة بكسر (ـِي)
    // تنبيه حاسم: إذا سبقت بفتح فهي ياء لين وليست حرف مد.
    if (!unit.hasVowel && !unit.hasSukun && !unit.hasShaddah && prev && prev.hasKasrah) {
      isMaddLetter = true;
      maddLetterChar = 'ي';
    }
  } else if (unit.base === 'ى') {
    if (!unit.hasVowel && !unit.hasSukun && !unit.hasShaddah) {
      if (prev && prev.hasKasrah) {
        isMaddLetter = true;
        maddLetterChar = 'ي';
      } else if (
        prev &&
        prev.hasFathah &&
        (!prev.hasTanween || (isLastWordOfAyah && pauseMode === 'verse_endings' && sIdx === spokenUnits.length - 1))
      ) {
        // الألف المقصورة المسبوقة بفتح (أو تنوين فتح عند الوقف فقط نحو هُدًى، طُوًى) تأخذ حكم المد الطبيعي وقفاً لا مد العوض
        isMaddLetter = true;
        maddLetterChar = 'ا';
      }
    }
  }

  if (!isMaddLetter) return null;

  const isMaddBadal = Boolean(prev && isBadalHamzaUnit(prev) && !prev.hasTanween);
  const afterNextCons = sIdx + 2 < spokenUnits.length ? spokenUnits[sIdx + 2] : null;
  const isMaddFarq = Boolean(
    isMaddBadal &&
    unit.base === 'ا' &&
    unit.hasMaddah &&
    nextCons &&
    nextCons.base === 'ل' &&
    !nextCons.hasVowel &&
    !nextCons.hasSukun &&
    !nextCons.hasShaddah &&
    !nextCons.hasTanween &&
    afterNextCons &&
    afterNextCons.hasShaddah
  );

  // A. المد اللازم الكلمي ومد الفرق (Madd Lazim / Madd al-Farq):
  // حرف مد متبوع مباشرة بحرف منطوق مشدد أو ساكن سكوناً أصلياً في نفس الكلمة (مثل: الضَّالِّينَ، دَابَّة، الحَاقَّة)
  // ومواضع مد الفرق الأربعة (ءَآلذَّكَرَيْنِ 6:143، 6:144، ءَآللَّهُ 10:59، 27:59) حيث تسبق المدة لاماً غير مشكولة مدغمة في مشدد بعدها.
  if ((nextCons && (nextCons.hasShaddah || nextCons.hasSukun)) || isMaddFarq) {
    return {
      ruleType: 'madd_lazim',
      nameArabic: isMaddFarq ? 'مد لازم كلمي (مد فرق)' : 'مد لازم كلمي',
      description: isMaddFarq
        ? 'مد فرق بعد همزة الاستفهام متلو بلام التعريف المدغمة يمد 6 حركات لزوماً'
        : 'حرف مد ملاصق لساكن أصلي أو مشدد في كلمته يمد 6 حركات لزوماً',
      letter: maddLetterChar
    };
  }

  // B. المد المتصل الواجب (Madd Muttasil):
  // حرف مد تليه همزة قطع حقيقية منطوقة في نفس الكلمة مباشرة (مثل: جَاءَ، السَّمَاءِ، سُوءَ، جِيءَ، وَجِا۟ىٓءَ، خَطِيٓـَٔتُهُۥ)
  if (nextCons && isHamzatQatUnit(nextCons)) {
    return {
      ruleType: 'madd_muttasil',
      nameArabic: 'مد متصل واجب',
      description: 'حرف مد بعده همزة قطع متصلة ملاصقة به في نفس الكلمة يمد 4-5 حركات وجوباً',
      letter: maddLetterChar
    };
  }

  // C. المد المنفصل الجائز (Madd Munfasil):
  // حرف مد في آخر الكلمة المنطوق وهمزة قطع حقيقية (أ، إ، ء، ؤ، ئ، أو همزة الكشيدة ـٔ/ـٕ - دون همزة الوصل ٱ) في بداية الكلمة التالية
  const isAtWordEnd = (sIdx === spokenUnits.length - 1) || (
    sIdx === spokenUnits.length - 2 && (
      spokenUnits[sIdx + 1].base === 'ا' ||
      spokenUnits[sIdx + 1].base === 'ى'
    )
  );

  if (isAtWordEnd && spokenNextWordUnits.length > 0) {
    const firstNext = spokenNextWordUnits[0];
    if (isHamzatQatUnit(firstNext)) {
      return {
        ruleType: 'madd_munfasil',
        nameArabic: 'مد منفصل جائز',
        description: 'حرف مد في آخر الكلمة وأول الكلمة التالية همزة قطع يمد 4-5 حركات جوازاً',
        letter: maddLetterChar
      };
    }
  }

  // D. المد العارض للسكون (Madd Aarid lis-Sukoon):
  // حرف مد حقيقي قبل الحرف الأخير المنطوق الموقوف عليه عارضاً في رأس الآية عند تطبيق فرضية الوقف (pauseMode === 'verse_endings')
  // لا يُحتسب الحرف المدي السابق لنمط تنوين الفتح النهائي (ـًا أو ـًى) عارضاً للسكون لأن الوقف يكون بألف مفتوح ما قبلها لا بسكون عارض.
  // كما لا يُطبق شرط (spokenUnits.length - 3) على مد البدل (مثل ٱلْأُولَىٰ العشرة و93:6 فَـَٔاوَىٰ) لئلا يتحول البدل إلى عارض للسكون.
  if (isLastWordOfAyah && pauseMode === 'verse_endings') {
    const lastSpoken = spokenUnits[spokenUnits.length - 1];
    const penSpoken = spokenUnits.length >= 2 ? spokenUnits[spokenUnits.length - 2] : null;
    const endsWithFinalTanweenFathAlifPattern = Boolean(
      penSpoken &&
      penSpoken.hasTanween &&
      penSpoken.hasFathah &&
      penSpoken.base !== 'ة' &&
      (lastSpoken.base === 'ا' || lastSpoken.base === 'ى')
    );
    const isPenultimateMadd = (sIdx === spokenUnits.length - 2) || (
      !isMaddBadal &&
      !endsWithFinalTanweenFathAlifPattern &&
      sIdx === spokenUnits.length - 3 && (
        lastSpoken.base === 'ا' ||
        lastSpoken.base === 'ى'
      )
    );
    if (isPenultimateMadd) {
      return {
        ruleType: 'madd_aarid',
        nameArabic: 'مد عارض للسكون',
        description: 'حرف مد حقيقي قبل الحرف الأخير الموقوف عليه عارضاً في رأس الآية (يمد 2 أو 4 أو 6 حركات)',
        letter: maddLetterChar
      };
    }
  }

  // E. سقوط حرف المد وصلاً لالتقاء الساكنين قبل همزة الوصل (ٱ)
  if (isAtWordEnd && spokenNextWordUnits.length > 0 && spokenNextWordUnits[0].base === 'ٱ') {
    return null;
  }

  // F. مد البدل (Madd Badal):
  // همزة متقدمة على حرف مد مجانس لحركتها دون سبب أقوى بعده (يشمل البدل الأصلي والشبيه بالبدل)
  if (isMaddBadal) {
    return {
      ruleType: 'madd_badal',
      nameArabic: 'مد بدل',
      description: 'همزة متقدمة على حرف مد مجانس لحركتها (حركتان)',
      letter: maddLetterChar
    };
  }

  // G. المد الطبيعي الأصلي (Madd Tabii):
  // حرف مد ساكن مسبوق بحركة مجانسة ليس بعده همز ولا سكون (مثل: قَالَ، يَقُولُ، قِيلَ)
  return {
    ruleType: 'madd_tabii',
    nameArabic: 'مد طبيعي أصلي',
    description: 'حرف مد ساكن مسبوق بحركة مجانسة لم يله همز ولا سكون يمد حركتين',
    letter: maddLetterChar
  };
}

/**
 * دالة فحص حرفي اللين (detectLeenType):
 * الواو والياء الساكنتان المفتوح ما قبلهما (ـَو، ـَي) مثل "خَوْفٍ" و "قُرَيْشٍ".
 * تفصل اللين فصلاً تاماً عن المدود الطبيعية.
 */
export function detectLeenType(
  unit: LetterUnit,
  uIdx: number,
  units: LetterUnit[]
): { ruleType: 'waw_leen' | 'ya_leen'; nameArabic: string; description: string; letter: string } | null {
  if (unit.base !== 'و' && unit.base !== 'ي') return null;

  // استبعاد الحرف الحامل للألف الخنجرية (حرف مد ألفي رسماً لا حرف لين) أو الصفر المستدير (ساقط لفظاً)
  if (
    unit.hasDaggerAlif ||
    unit.hasSifrMustadir ||
    unit.diacritics.includes(SIFR_MUSTADIR)
  ) {
    return null;
  }

  // شرط السكون: سكون صريح أو خلو من الحركة والشدة والتنوين
  const isSakin = unit.hasSukun || (!unit.hasVowel && !unit.hasShaddah && !unit.hasTanween);
  if (!isSakin || uIdx === 0) return null;

  const prev = units[uIdx - 1];
  // شرط اللين الحاسم: أن يكون ما قبلها مفتوحاً (ـَو، ـَي)
  if (!prev || !prev.hasFathah) return null;

  if (unit.base === 'و') {
    return {
      ruleType: 'waw_leen',
      nameArabic: 'واو لين',
      description: 'واو ساكنة مفتوح ما قبلها تجري برفق ولين دون مد أصلي',
      letter: 'و'
    };
  } else {
    return {
      ruleType: 'ya_leen',
      nameArabic: 'ياء لين',
      description: 'ياء ساكنة مفتوح ما قبلها تجري برفق ولين دون مد أصلي',
      letter: 'ي'
    };
  }
}

/**
 * دالة فحص القلقلة السياقية (detectQalqalahType):
 * القلقلة حدث سياقي مشروط بالسكون ولا تسجل على حرف متحرك إطلاقاً (مثل "خَلَقَ").
 * تميز بين المراتب المدعومة:
 * 1. قلقلة صغرى: سكون أصلي موصول في وسط الكلمة أو وصل الكلام (أَطْعَمَهُم، يَلِدْ).
 * 2. قلقلة كبرى: موقوف عليه مخفف في رأس الآية (أَحَدٌ عند الوقف، الفَلَقِ).
 * 3. قلقلة أكبر: موقوف عليه مشدد في رأس الآية (وَتَبَّ، بِالْحَقِّ).
 */
export function detectQalqalahType(
  unit: LetterUnit,
  uIdx: number,
  units: LetterUnit[],
  isLastWordOfAyah: boolean,
  pauseMode: TajweedPauseMode
): { ruleType: 'qalqalah_sughra' | 'qalqalah_kubra' | 'qalqalah_akbar'; nameArabic: string; description: string } | null {
  if (!QALQALAH_LETTERS.has(unit.base)) return null;

  const nextUnit = uIdx + 1 < units.length ? units[uIdx + 1] : null;
  // الحرف الذي يقع عليه الوقف فعلاً هو الحرف الأخير المنطوق، ولا يصح افتراض سكون الحرف
  // لمجرد مجاورته للألف أو الألف المقصورة أو الياء اللاحقة (مثل رَقِيبًا، عِوَجَا، تَرَدَّىٰ، مَّوْعِدِى).
  // الاستثناء الكتابي الوحيد هو الألف الزائدة المرسومة بالصفر المستدير (ا۟) بشرط خلوّ الحرف السابق من تنوين الفتح.
  // كما يُستثنى الحرف الحامل لعلامة المدة (ٓ) نحو قٓ في عٓسٓقٓ (42:2) لأنها من فواتح السور لا من الحروف الموقوف عليها بسكون عارض.
  const isTrailingSilentSifrAlif =
    uIdx === units.length - 2 &&
    nextUnit !== null &&
    nextUnit.base === 'ا' &&
    nextUnit.diacritics.includes('\u06DF') &&
    !(unit.hasFathah && unit.hasTanween);

  const isActualPausedLetter =
    (uIdx === units.length - 1 &&
      !unit.hasDaggerAlif &&
      !unit.hasMaddah &&
      !(unit.hasFathah && unit.hasTanween)) ||
    isTrailingSilentSifrAlif;

  // 1. عند الوقف في رأس الآية (pauseMode === 'verse_endings')
  if (isActualPausedLetter && isLastWordOfAyah && pauseMode === 'verse_endings') {
    if (unit.hasShaddah) {
      return {
        ruleType: 'qalqalah_akbar',
        nameArabic: 'قلقلة أكبر',
        description: 'حرف قلقلة مشدد موقوف عليه في رأس الآية'
      };
    } else {
      return {
        ruleType: 'qalqalah_kubra',
        nameArabic: 'قلقلة كبرى',
        description: 'حرف قلقلة ساكن سكوناً عارضاً للوقف في رأس الآية'
      };
    }
  }

  // 2. في درج الكلام أو الوصل أو عند عدم وقوع الوقف على حرف القلقلة:
  // شرط حاسم: الحرف المتحرك (فتح أو ضم أو كسر أو تنوين) أو المشدد لا يقلقل إطلاقاً
  if (unit.hasVowel || unit.hasTanween || unit.hasShaddah) {
    return null;
  }

  // حرف قلقلة ساكن سكوناً أصلياً:
  // يُشترط وجود علامة السكون الصريحة (unit.hasSukun)؛ لأن غياب الحركة وحده ليس دليلاً كافياً على السكون
  // (فالحرف المدغم في التالي إدغاماً كاملاً أو ناقصاً مثل أَرَدتُّمْ وبَسَطتَ ونَخْلُقكُّم، والطاء في فواتح السور،
  // تُترك مجردة من السكون في الرسم العثماني).
  if (unit.hasSukun) {
    return {
      ruleType: 'qalqalah_sughra',
      nameArabic: 'قلقلة صغرى',
      description: 'حرف قلقلة ساكن سكوناً أصلياً في وسط الكلمة أو وصل الكلام'
    };
  }

  return null;
}

function isPlainTatweelUnit(unit: LetterUnit): boolean {
  return (
    unit.base === 'ـ' &&
    !unit.hasHamzahAbove &&
    !unit.diacritics.includes('\u0654') &&
    !unit.diacritics.includes('\u0655')
  );
}

function resolveTajweedConsonantLetter(unit: LetterUnit): string {
  if (
    unit.base === 'ـ' &&
    (unit.hasHamzahAbove || unit.diacritics.includes('\u0654') || unit.diacritics.includes('\u0655'))
  ) {
    return 'ء';
  }
  return unit.base;
}

function findNextTargetUnit(
  startIdx: number,
  units: LetterUnit[],
  nextWordUnits: LetterUnit[],
  skipLeadingHamzatWasl: boolean
): LetterUnit | null {
  for (let i = startIdx; i < units.length; i++) {
    if (!isPlainTatweelUnit(units[i])) {
      return units[i];
    }
  }
  if (nextWordUnits.length > 0) {
    let j = 0;
    while (j < nextWordUnits.length && isPlainTatweelUnit(nextWordUnits[j])) {
      j++;
    }
    if (j >= nextWordUnits.length) return null;
    if (nextWordUnits[j].base === 'ٱ') {
      if (!skipLeadingHamzatWasl) {
        return nextWordUnits[j];
      }
      let k = j + 1;
      while (k < nextWordUnits.length && isPlainTatweelUnit(nextWordUnits[k])) {
        k++;
      }
      return k < nextWordUnits.length ? nextWordUnits[k] : nextWordUnits[j];
    }
    return nextWordUnits[j];
  }
  return null;
}

/**
 * دالة فحص أحكام النون الساكنة والتنوين (detectNoonTanweenType):
 * تطبق الحكم حتمياً من الحرف التالي مباشرة.
 */
export function detectNoonTanweenType(
  unit: LetterUnit,
  uIdx: number,
  units: LetterUnit[],
  rawWord: string,
  nextWordUnits: LetterUnit[]
): { ruleType: string; nameArabic: string; description: string; letter: string } | null {
  const isNoonSakinah = unit.base === 'ن' && (unit.hasSukun || (!unit.hasVowel && !unit.hasShaddah && !unit.hasTanween));
  const hasTanween = unit.hasTanween;

  if (!isNoonSakinah && !hasTanween) return null;

  // الإظهار المطلق في الكلمات الأربع (دنيا، بنيان، قنوان، صنوان) مع حفظ الألف الخنجرية (U+0670) في الرسم العثماني نحو «بُنْيَٰن»
  if (isNoonSakinah && uIdx + 1 < units.length) {
    const cleanW = rawWord.replace(/\u0670/g, 'ا').replace(/[\u064B-\u065F\u06D6-\u06ED]/g, '');
    const nextBase = units[uIdx + 1].base;
    if (
      (nextBase === 'ي' && (cleanW.includes('دنيا') || cleanW.includes('بنيان'))) ||
      (nextBase === 'و' && (cleanW.includes('قنوان') || cleanW.includes('صنوان')))
    ) {
      return {
        ruleType: 'izhar_mutlaq',
        nameArabic: 'إظهار مطلق',
        description: 'نون ساكنة تلاها حرف إدغام في كلمة واحدة فيمتنع الإدغام صوناً لبنية الكلمة',
        letter: 'ن'
      };
    }
  }

  // عند التقاء النون الساكنة أو التنوين بهمزة الوصل (ٱ)، تُكسر الساكنة للتخلص من التقاء الساكنين،
  // فلا يُطبَّق أي حكم من أحكام النون الساكنة والتنوين اعتماداً على الحرف الذي يلي همزة الوصل.
  const targetUnit = findNextTargetUnit(
    isNoonSakinah ? uIdx + 1 : units.length,
    units,
    nextWordUnits,
    false
  );
  const targetLetter = targetUnit ? resolveTajweedConsonantLetter(targetUnit) : '';
  const hasDirectFollowingBaa = targetLetter === 'ب';

  if (!targetLetter || targetLetter === 'ٱ') return null;

  const letterLabel = isNoonSakinah ? 'ن' : 'تنوين';

  // الإقلاب مشروط حصراً بتلو الباء مباشرةً للنون الساكنة أو التنوين (لا بوجود U+06E2/U+06ED بمفردهما)
  if (hasDirectFollowingBaa) {
    return {
      ruleType: 'iqlab',
      nameArabic: 'إقلاب',
      description: isNoonSakinah ? 'نون ساكنة بعدها باء تقلب ميماً مخفاة بغنة' : 'تنوين بعده باء يقلب ميماً مخفاة بغنة',
      letter: letterLabel
    };
  }

  if (HALQI_LETTERS.has(targetLetter)) {
    return {
      ruleType: 'izhar_halqi',
      nameArabic: 'إظهار حلقي',
      description: isNoonSakinah ? 'نون ساكنة بعدها حرف حلق (' + targetLetter + ') يظهر نطقاً' : 'تنوين بعده حرف حلق (' + targetLetter + ') يظهر نطقاً',
      letter: letterLabel
    };
  }

  if (IDGHAM_GHUNNAH_LETTERS.has(targetLetter)) {
    return {
      ruleType: 'idgham_with_ghunnah',
      nameArabic: 'إدغام بغنة',
      description: isNoonSakinah ? 'نون ساكنة تدغم في (' + targetLetter + ') بغنة حركتين' : 'تنوين يدغم في (' + targetLetter + ') بغنة حركتين',
      letter: letterLabel
    };
  }

  if (IDGHAM_NO_GHUNNAH_LETTERS.has(targetLetter)) {
    return {
      ruleType: 'idgham_without_ghunnah',
      nameArabic: 'إدغام بغير غنة',
      description: isNoonSakinah ? 'نون ساكنة تدغم في (' + targetLetter + ') بغير غنة' : 'تنوين يدغم في (' + targetLetter + ') بغير غنة',
      letter: letterLabel
    };
  }

  if (IKHFA_LETTERS.has(targetLetter)) {
    return {
      ruleType: 'ikhfa_haqiqi',
      nameArabic: 'إخفاء حقيقي',
      description: isNoonSakinah ? 'نون ساكنة تخفى عند (' + targetLetter + ') بغنة حركتين' : 'تنوين يخفى عند (' + targetLetter + ') بغنة حركتين',
      letter: letterLabel
    };
  }

  return null;
}

/**
 * دالة فحص أحكام الميم الساكنة (detectMeemSakinahType):
 * إخفاء شفوي عند الباء، إدغام شفوي عند الميم، إظهار شفوي عند بقية الحروف.
 */
export function detectMeemSakinahType(
  unit: LetterUnit,
  uIdx: number,
  units: LetterUnit[],
  nextWordUnits: LetterUnit[]
): { ruleType: string; nameArabic: string; description: string; letter: string } | null {
  if (unit.base !== 'م') return null;
  const isSakin = unit.hasSukun || (!unit.hasVowel && !unit.hasShaddah && !unit.hasTanween);
  if (!isSakin) return null;

  const targetUnit = findNextTargetUnit(uIdx + 1, units, nextWordUnits, false);
  const targetLetter = targetUnit ? resolveTajweedConsonantLetter(targetUnit) : '';

  if (!targetLetter || targetLetter === 'ٱ') return null;

  if (targetLetter === 'ب') {
    return {
      ruleType: 'ikhfa_shafawi',
      nameArabic: 'إخفاء شفوي',
      description: 'ميم ساكنة بعدها باء تخفى الشفتان مع غنة حركتين',
      letter: 'م'
    };
  }

  if (targetLetter === 'م') {
    return {
      ruleType: 'idgham_shafawi',
      nameArabic: 'إدغام متماثلين شفوي',
      description: 'ميم ساكنة تدغم في ميم مثلها بغنة حركتين',
      letter: 'م'
    };
  }

  return {
    ruleType: 'izhar_shafawi',
    nameArabic: 'إظهار شفوي',
    description: 'ميم ساكنة تظهر نطقاً عند (' + targetLetter + ')',
    letter: 'م'
  };
}

/**
 * دالة أحكام الراء التفخيم والترقيق (detectRaRule):
 * تعالج الراء المتحركة، والساكنة في درج الكلام، والساكنة للوقف على رأس الآية،
 * وتحيل الحالات غير المحسومة إلى 'unsupported' دون تخمين.
 */
export function detectRaRule(
  unit: LetterUnit,
  uIdx: number,
  units: LetterUnit[],
  isLastWordOfAyah: boolean,
  pauseMode: TajweedPauseMode
): { ruleType: 'ra_mufakhkhamah' | 'ra_muraqqaqah' | 'unsupported'; nameArabic: string; description: string; letter: string } | null {
  if (unit.base !== 'ر') return null;

  // 1. الراء الساكنة عارضاً للوقف في رأس الآية (يُفحص أولاً لأن الوقف يُسقط حركة الإعراب المكتوبة)
  let lastSpokenIdx = units.length - 1;
  while (
    lastSpokenIdx >= 0 &&
    (units[lastSpokenIdx].hasSifrMustadir || units[lastSpokenIdx].diacritics.includes(SIFR_MUSTADIR))
  ) {
    lastSpokenIdx--;
  }
  const isLastConsonantOfWord = uIdx === lastSpokenIdx;
  if (isLastConsonantOfWord && isLastWordOfAyah && pauseMode === 'verse_endings') {
    if (uIdx > 0) {
      const prev = units[uIdx - 1];
      // مسبوقة بياء ساكنة مدية أو لينة (قدير، خبير، خير)
      if (prev.base === 'ي' && (prev.hasSukun || !prev.hasVowel)) {
        return {
          ruleType: 'ra_muraqqaqah',
          nameArabic: 'راء مرققة',
          description: 'راء موقوف عليها ساكنة مسبوقة بياء ساكنة ترقق',
          letter: 'ر'
        };
      }
      if (prev.hasKasrah) {
        return {
          ruleType: 'ra_muraqqaqah',
          nameArabic: 'راء مرققة',
          description: 'راء موقوف عليها ساكنة مسبوقة بكسر مباشر ترقق',
          letter: 'ر'
        };
      }
      if (prev.hasFathah || prev.hasDammah) {
        return {
          ruleType: 'ra_mufakhkhamah',
          nameArabic: 'راء مفخمة',
          description: 'راء موقوف عليها ساكنة مسبوقة بفتح أو ضم تفخم',
          letter: 'ر'
        };
      }
      if (uIdx > 1) {
        const prePrev = units[uIdx - 2];
        if (prePrev.hasKasrah) {
          return {
            ruleType: 'ra_muraqqaqah',
            nameArabic: 'راء مرققة',
            description: 'راء موقوف عليها ساكنة مسبوقة بساكن قبله كسر ترقق',
            letter: 'ر'
          };
        }
        if (prePrev.hasFathah || prePrev.hasDammah) {
          return {
            ruleType: 'ra_mufakhkhamah',
            nameArabic: 'راء مفخمة',
            description: 'راء موقوف عليها ساكنة مسبوقة بساكن قبله فتح أو ضم تفخم',
            letter: 'ر'
          };
        }
      }
    }

    return {
      ruleType: 'unsupported',
      nameArabic: 'حكم الراء غير مدعوم سياقياً',
      description: 'راء موقوف عليها لم تتوفر قرائن حتمية لحركتها السابقة',
      letter: 'ر'
    };
  }

  // 2. الراء المتحركة (في غير موضع الوقف)
  if (unit.hasFathah || unit.hasDammah) {
    return {
      ruleType: 'ra_mufakhkhamah',
      nameArabic: 'راء مفخمة',
      description: 'راء مفتوحة أو مضمومة تفخم تفخيماً حتمياً',
      letter: 'ر'
    };
  }
  if (unit.hasKasrah) {
    return {
      ruleType: 'ra_muraqqaqah',
      nameArabic: 'راء مرققة',
      description: 'راء مكسورة كسراً أصلياً ترقق ترقيقاً حتمياً',
      letter: 'ر'
    };
  }

  // 3. الراء الساكنة في درج الكلام
  const isSakin = unit.hasSukun || (!unit.hasVowel && !unit.hasShaddah);
  if (isSakin && uIdx > 0) {
    const prev = units[uIdx - 1];
    const next = uIdx + 1 < units.length ? units[uIdx + 1] : null;

    // متبوعة بحرف استعلاء مفتوح في كلمتها (قرطاس، فرقة، مرصاد)
    const followedByEmphatic = next && EMPHATIC_LETTERS.has(next.base) && (next.hasFathah || next.hasDammah);
    if (followedByEmphatic) {
      return {
        ruleType: 'ra_mufakhkhamah',
        nameArabic: 'راء مفخمة',
        description: 'راء ساكنة وقع بعدها حرف استعلاء مفتوح في كلمتها فتفخم',
        letter: 'ر'
      };
    }

    if (prev.hasKasrah) {
      const isPrecededByWasl = prev.base === 'ٱ' || (uIdx >= 2 && units[uIdx - 2].base === 'ٱ');
      if (isPrecededByWasl) {
        return {
          ruleType: 'ra_mufakhkhamah',
          nameArabic: 'راء مفخمة',
          description: 'راء ساكنة قبلها كسر عارض لهمزة الوصل فتفخم',
          letter: 'ر'
        };
      }
      return {
        ruleType: 'ra_muraqqaqah',
        nameArabic: 'راء مرققة',
        description: 'راء ساكنة سكوناً أصلياً مسبوقة بكسر أصلي متصل وليس بعدها حرف استعلاء مفتوح',
        letter: 'ر'
      };
    }

    if (prev.hasFathah || prev.hasDammah) {
      return {
        ruleType: 'ra_mufakhkhamah',
        nameArabic: 'راء مفخمة',
        description: 'راء ساكنة مسبوقة بفتح أو ضم فتفخم',
        letter: 'ر'
      };
    }

    if (prev.base === 'ٱ') {
      return {
        ruleType: 'ra_mufakhkhamah',
        nameArabic: 'راء مفخمة',
        description: 'راء ساكنة مسبوقة بهمزة وصل عارضة فتفخم',
        letter: 'ر'
      };
    }
  }

  return {
    ruleType: 'unsupported',
    nameArabic: 'حكم الراء غير مدعوم سياقياً',
    description: 'حالة راء لم تتوفر قرائن حتمية لحركتها السابقة أو اللاحقة',
    letter: 'ر'
  };
}

/**
 * دالة أحكام لام لفظ الجلالة (detectLamJalalahRule):
 * لا تنطبق على اللام العادية؛ خاصة بلفظ الجلالة بحسب حركة ما قبله.
 */
export function detectLamJalalahRule(
  rawWord: string,
  prevWordUnits: LetterUnit[] | null
): { ruleType: 'lam_jalalah_mufakhkhamah' | 'lam_jalalah_muraqqaqah'; nameArabic: string; description: string; letter: string } | null {
  const isLafzJalalah =
    rawWord.includes('للَّهِ') ||
    rawWord.includes('للَّهَ') ||
    rawWord.includes('للَّهُ') ||
    rawWord.includes('للَّهُمَّ') ||
    rawWord === 'لِلَّهِ' ||
    rawWord === 'وَلِلَّهِ' ||
    rawWord === 'فَلِلَّهِ';

  if (!isLafzJalalah) return null;

  let isPrecededByKasrah = false;
  let hasPrecedingContext = false;

  if (rawWord.startsWith('بِٱللَّهِ') || rawWord.startsWith('لِلَّهِ') || rawWord.startsWith('وَلِلَّهِ') || rawWord.startsWith('فَلِلَّهِ')) {
    isPrecededByKasrah = true;
    hasPrecedingContext = true;
  } else if (prevWordUnits && prevWordUnits.length > 0) {
    for (let i = prevWordUnits.length - 1; i >= 0; i--) {
      const pu = prevWordUnits[i];
      if (pu.hasKasrah) {
        isPrecededByKasrah = true;
        hasPrecedingContext = true;
        break;
      } else if (pu.hasFathah || pu.hasDammah) {
        isPrecededByKasrah = false;
        hasPrecedingContext = true;
        break;
      }
    }
  }

  if (hasPrecedingContext) {
    if (isPrecededByKasrah) {
      return {
        ruleType: 'lam_jalalah_muraqqaqah',
        nameArabic: 'لام لفظ الجلالة المرققة',
        description: 'لام لفظ الجلالة مسبوقة بكسر متصل أو منفصل ترقق نطقاً',
        letter: 'ل'
      };
    } else {
      return {
        ruleType: 'lam_jalalah_mufakhkhamah',
        nameArabic: 'لام لفظ الجلالة المفخمة',
        description: 'لام لفظ الجلالة مسبوقة بفتح أو ضم تفخم وتغلظ',
        letter: 'ل'
      };
    }
  }

  return {
    ruleType: 'lam_jalalah_mufakhkhamah',
    nameArabic: 'لام لفظ الجلالة المفخمة',
    description: 'لام لفظ الجلالة في ابتداء الكلام تفخم حكماً بهمزة الوصل المفتوحة',
    letter: 'ل'
  };
}

interface MuqattaatWordExpectation {
  skeleton: string;
  verseNumbers: number[];
  wordIndices: number[];
}

/**
 * Normalizes an orthographic Quranic opening token to its pure consonant skeleton
 * across both Kufi (Hafs) and Madani (Warsh) scripts, stripping diacritics, maddah,
 * tatweel, small signs, waqf marks, and normalizing initial hamza-alif seats.
 */
export function normalizeMuqattaatSkeleton(rawWord: string): string {
  return (rawWord || '')
    .replace(/[\uFEFF\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإٱ]/g, 'ا')
    .trim();
}

const MUQATTAAT_SURAH_EXPECTATIONS: Record<number, MuqattaatWordExpectation[]> = {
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
  // Ash-Shura (42): Kufi puts حمٓ in v1 (idx 0) and عٓسٓقٓ in v2 (idx 0);
  // Madani (Warsh) puts ح۪مِٓ in v1 (idx 0) and عَٓسِٓقَٓۖ in v1 (idx 1).
  42: [
    { skeleton: 'حم', verseNumbers: [1], wordIndices: [0] },
    { skeleton: 'عسق', verseNumbers: [1, 2], wordIndices: [0, 1] }
  ],
  43: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  44: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  45: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  46: [{ skeleton: 'حم', verseNumbers: [1], wordIndices: [0] }],
  50: [{ skeleton: 'ق', verseNumbers: [1], wordIndices: [0] }],
  68: [{ skeleton: 'ن', verseNumbers: [1], wordIndices: [0] }]
};

export function isExpectedMuqattaatOpeningWord(
  surahNumber: number,
  verseNumber: number,
  wordIndexInAyah: number,
  rawWord: string
): boolean {
  const expectations = MUQATTAAT_SURAH_EXPECTATIONS[surahNumber];
  if (!expectations) return false;
  const skeleton = normalizeMuqattaatSkeleton(rawWord);
  return expectations.some(
    exp =>
      exp.skeleton === skeleton &&
      exp.verseNumbers.includes(verseNumber) &&
      exp.wordIndices.includes(wordIndexInAyah)
  );
}

interface TajweedCacheEntry {
  contentSignature: string;
  analysis: SurahTajweedAnalysis;
}

/**
 * WeakMap cache for memoized Tajweed analysis keyed by Ayahs array reference,
 * surahNumber, riwayah, pauseMode, and verified Ayahs content signature.
 */
let tajweedAnalysisCache = new WeakMap<object, Map<string, TajweedCacheEntry>>();

export function clearTajweedAnalysisCache(): void {
  tajweedAnalysisCache = new WeakMap<object, Map<string, TajweedCacheEntry>>();
}

function computeAyahsContentSignature(
  ayahs: { textUthmani?: string; textSimple?: string; numberInSurah: number }[]
): string {
  let sig = `${ayahs.length}:`;
  for (let i = 0; i < ayahs.length; i++) {
    const a = ayahs[i];
    sig += `${a?.numberInSurah ?? ''}|${a?.textUthmani ?? ''}|${a?.textSimple ?? ''}\u0000`;
  }
  return sig;
}

function createEmptyTajweedAnalysis(
  surahNumber: number,
  riwayah: string,
  isSupported: boolean,
  pauseMode: TajweedPauseMode,
  totalAyahs: number,
  totalWords: number,
  unsupportedReason?: string
): SurahTajweedAnalysis {
  const emptyBreakdown = (): RuleCategoryBreakdown => ({
    count: 0,
    percentage: 0,
    examples: []
  });

  return {
    surahNumber,
    riwayah,
    isSupported,
    ...(unsupportedReason ? { unsupportedReason } : {}),
    totalAyahs,
    totalWords,
    pauseMode,
    qalqalah: {
      total: 0,
      sughra: emptyBreakdown(),
      kubra: emptyBreakdown(),
      akbar: emptyBreakdown()
    },
    noonTanween: {
      total: 0,
      izharHalqi: emptyBreakdown(),
      idghamWithGhunnah: emptyBreakdown(),
      idghamWithoutGhunnah: emptyBreakdown(),
      iqlab: emptyBreakdown(),
      ikhfaHaqiqi: emptyBreakdown()
    },
    meemSakinah: {
      total: 0,
      ikhfaShafawi: emptyBreakdown(),
      idghamShafawi: emptyBreakdown(),
      izharShafawi: emptyBreakdown()
    },
    mushaddadGhunnah: {
      total: 0,
      noon: emptyBreakdown(),
      meem: emptyBreakdown()
    },
    ghunnahHierarchy: {
      akmal: 0,
      kamilah: 0,
      naqisah: 0,
      totalEvents: 0
    },
    tafkheemTarqeeq: {
      totalEmphaticLetters: 0,
      raMufakhkhamah: emptyBreakdown(),
      raMuraqqaqah: emptyBreakdown(),
      lamLafzJalalahMufakhkhamah: emptyBreakdown(),
      lamLafzJalalahMuraqqaqah: emptyBreakdown()
    },
    madd: {
      total: 0,
      maddTabii: emptyBreakdown(),
      maddMuttasil: emptyBreakdown(),
      maddMunfasil: emptyBreakdown(),
      maddLazim: emptyBreakdown(),
      maddAarid: emptyBreakdown(),
      maddIwad: emptyBreakdown(),
      maddBadal: emptyBreakdown()
    },
    leen: {
      total: 0,
      wawLeen: emptyBreakdown(),
      yaLeen: emptyBreakdown()
    },
    densities: {
      qalqalahPerAyah: 0,
      ghunnahEventsPerAyah: 0,
      noonTanweenPerAyah: 0,
      maddPerAyah: 0,
      totalTajweedEventsPerAyah: 0
    },
    allEvents: []
  };
}

/**
 * Rigorously analyzes all Tajweed and contextual phonetic events for a Surah.
 */
export function analyzeSurahTajweed(
  ayahs: { textUthmani?: string; textSimple?: string; numberInSurah: number }[],
  surahNumber: number = 1,
  options?: {
    pauseMode?: TajweedPauseMode;
    riwayah?: TajweedRiwayahInput;
    mushaf?: MushafType;
  }
): SurahTajweedAnalysis {
  const pauseMode: TajweedPauseMode = options?.pauseMode ?? 'verse_endings';
  const riwayahInput = options?.riwayah ?? options?.mushaf;
  const compatibility = checkTajweedRiwayahCompatibility(riwayahInput);

  if (!compatibility.supported) {
    return createEmptyTajweedAnalysis(
      surahNumber,
      compatibility.riwayah,
      false,
      pauseMode,
      ayahs?.length || 0,
      0,
      compatibility.reason
    );
  }

  const safeAyahs = Array.isArray(ayahs) ? ayahs : [];
  const cacheKey = `${surahNumber}::${compatibility.riwayah}::${pauseMode}`;
  const contentSignature = computeAyahsContentSignature(safeAyahs);

  // Check cache with full surah, riwayah, pauseMode, and content verification
  if (ayahs && typeof ayahs === 'object') {
    const existingMap = tajweedAnalysisCache.get(ayahs);
    if (existingMap) {
      const cached = existingMap.get(cacheKey);
      if (cached) {
        if (cached.contentSignature === contentSignature) {
          return cached.analysis;
        }
        // Ayahs contents changed in place: invalidate stale cached entries on this array reference
        existingMap.clear();
      }
    }
  }

  const allEvents: TajweedEvent[] = [];
  let totalWordsCount = 0;
  let totalEmphaticLettersCount = 0;

  // Event Collectors
  const evQalqalahSughra: TajweedEvent[] = [];
  const evQalqalahKubra: TajweedEvent[] = [];
  const evQalqalahAkbar: TajweedEvent[] = [];

  const evIzharHalqi: TajweedEvent[] = [];
  const evIdghamWithGhunnah: TajweedEvent[] = [];
  const evIdghamWithoutGhunnah: TajweedEvent[] = [];
  const evIqlab: TajweedEvent[] = [];
  const evIkhfaHaqiqi: TajweedEvent[] = [];

  const evIkhfaShafawi: TajweedEvent[] = [];
  const evIdghamShafawi: TajweedEvent[] = [];
  const evIzharShafawi: TajweedEvent[] = [];

  const evNoonMushaddadah: TajweedEvent[] = [];
  const evMeemMushaddadah: TajweedEvent[] = [];

  const evRaMufakhkhamah: TajweedEvent[] = [];
  const evRaMuraqqaqah: TajweedEvent[] = [];
  const evRaUnsupported: TajweedEvent[] = [];
  const evLamJalalahMufakhkhamah: TajweedEvent[] = [];
  const evLamJalalahMuraqqaqah: TajweedEvent[] = [];

  const evMaddTabii: TajweedEvent[] = [];
  const evMaddMuttasil: TajweedEvent[] = [];
  const evMaddMunfasil: TajweedEvent[] = [];
  const evMaddLazim: TajweedEvent[] = [];
  const evMaddAarid: TajweedEvent[] = [];
  const evMaddIwad: TajweedEvent[] = [];
  const evMaddBadal: TajweedEvent[] = [];

  const evWawLeen: TajweedEvent[] = [];
  const evYaLeen: TajweedEvent[] = [];

  interface WordItem {
    rawWord: string;
    verseNumber: number;
    wordIndexInAyah: number;
    isLastWordOfAyah: boolean;
    isFirstWordOfAyah: boolean;
    hasSaktAfter: boolean;
    units: LetterUnit[];
  }

  const flattenedWords: WordItem[] = [];

  safeAyahs.forEach(ayah => {
    const vNum = ayah.numberInSurah;
    const text = (ayah.textUthmani || ayah.textSimple || '').trim().replace(/[\uFEFF]/g, '');
    const parsedWords: Array<{ rawWord: string; units: LetterUnit[]; hasSaktAfter: boolean }> = [];
    for (const token of text.split(/\s+/)) {
      if (!token) continue;
      if (/^[\u06D6-\u06DC\u06DE\u06E9]+$/.test(token)) {
        // علامة السكت المستقلة (U+06DC) تمنع عبور الأحكام التجويدية إلى الكلمة التالية دون المساس ببقية علامات الوقف أو U+06DC المتصلة داخل الكلمات
        if (token.includes('\u06DC') && parsedWords.length > 0) {
          parsedWords[parsedWords.length - 1].hasSaktAfter = true;
        }
        continue;
      }
      const units = parseWordUnits(token);
      if (units.length > 0) {
        parsedWords.push({ rawWord: token, units, hasSaktAfter: false });
      }
    }
    totalWordsCount += parsedWords.length;

    parsedWords.forEach(({ rawWord, units, hasSaktAfter }, wIdx) => {
      flattenedWords.push({
        rawWord,
        verseNumber: vNum,
        wordIndexInAyah: wIdx,
        isLastWordOfAyah: wIdx === parsedWords.length - 1,
        isFirstWordOfAyah: wIdx === 0,
        hasSaktAfter,
        units
      });
    });
  });

  for (let wIdx = 0; wIdx < flattenedWords.length; wIdx++) {
    const item = flattenedWords[wIdx];
    const { rawWord, verseNumber: vNum, wordIndexInAyah, units, isLastWordOfAyah, hasSaktAfter } = item;

    let nextItem: WordItem | null = null;
    if (wIdx + 1 < flattenedWords.length && !hasSaktAfter) {
      if (!isLastWordOfAyah || pauseMode === 'continuous') {
        nextItem = flattenedWords[wIdx + 1];
      }
    }
    const nextWordUnits = nextItem ? nextItem.units : [];

    let prevItem: WordItem | null = null;
    if (wIdx > 0 && !flattenedWords[wIdx - 1].hasSaktAfter) {
      if (!item.isFirstWordOfAyah || pauseMode === 'continuous') {
        prevItem = flattenedWords[wIdx - 1];
      }
    }

    // ----------------------------------------------------
    // A. Qalqalah Detection (حروف قطب جد عند السكون الحتمي)
    // ----------------------------------------------------
    for (let uIdx = 0; uIdx < units.length; uIdx++) {
      const u = units[uIdx];
      const qRes = detectQalqalahType(u, uIdx, units, isLastWordOfAyah, pauseMode);
      if (qRes) {
        const ev: TajweedEvent = {
          id: 'q-' + qRes.ruleType + '-' + vNum + '-' + wIdx + '-' + uIdx,
          category: 'qalqalah',
          ruleType: qRes.ruleType,
          nameArabic: qRes.nameArabic,
          description: qRes.description,
          word: rawWord,
          verseNumber: vNum,
          letter: u.base
        };
        if (qRes.ruleType === 'qalqalah_akbar') evQalqalahAkbar.push(ev);
        else if (qRes.ruleType === 'qalqalah_kubra') evQalqalahKubra.push(ev);
        else evQalqalahSughra.push(ev);
        allEvents.push(ev);
      }
    }

    // ----------------------------------------------------
    // B. Ahkam Noon Sakinah & Tanween
    // ----------------------------------------------------
    for (let uIdx = 0; uIdx < units.length; uIdx++) {
      const u = units[uIdx];
      const ntRes = detectNoonTanweenType(u, uIdx, units, rawWord, nextWordUnits);
      if (ntRes) {
        const ev: TajweedEvent = {
          id: 'nt-' + ntRes.ruleType + '-' + vNum + '-' + wIdx + '-' + uIdx,
          category: 'noon_tanween',
          ruleType: ntRes.ruleType,
          nameArabic: ntRes.nameArabic,
          description: ntRes.description,
          word: rawWord,
          verseNumber: vNum,
          letter: ntRes.letter
        };
        if (ntRes.ruleType === 'izhar_halqi' || ntRes.ruleType === 'izhar_mutlaq') evIzharHalqi.push(ev);
        else if (ntRes.ruleType === 'idgham_with_ghunnah') evIdghamWithGhunnah.push(ev);
        else if (ntRes.ruleType === 'idgham_without_ghunnah') evIdghamWithoutGhunnah.push(ev);
        else if (ntRes.ruleType === 'iqlab') evIqlab.push(ev);
        else if (ntRes.ruleType === 'ikhfa_haqiqi') evIkhfaHaqiqi.push(ev);
        allEvents.push(ev);
      }
    }

    // ----------------------------------------------------
    // C. Ahkam Meem Sakinah (الميم الساكنة)
    // ----------------------------------------------------
    for (let uIdx = 0; uIdx < units.length; uIdx++) {
      const u = units[uIdx];
      const msRes = detectMeemSakinahType(u, uIdx, units, nextWordUnits);
      if (msRes) {
        const ev: TajweedEvent = {
          id: 'ms-' + msRes.ruleType + '-' + vNum + '-' + wIdx + '-' + uIdx,
          category: 'meem_sakinah',
          ruleType: msRes.ruleType,
          nameArabic: msRes.nameArabic,
          description: msRes.description,
          word: rawWord,
          verseNumber: vNum,
          letter: 'م'
        };
        if (msRes.ruleType === 'ikhfa_shafawi') evIkhfaShafawi.push(ev);
        else if (msRes.ruleType === 'idgham_shafawi') evIdghamShafawi.push(ev);
        else evIzharShafawi.push(ev);
        allEvents.push(ev);
      }
    }

    // ----------------------------------------------------
    // D. Noon & Meem Mushaddadatayn (أكمل درجات الغنة)
    // ----------------------------------------------------
    for (let uIdx = 0; uIdx < units.length; uIdx++) {
      const u = units[uIdx];
      if (u.hasShaddah) {
        if (u.base === 'ن') {
          const ev: TajweedEvent = {
            id: 'noon-shaddah-' + vNum + '-' + wIdx + '-' + uIdx,
            category: 'mushaddad_ghunnah',
            ruleType: 'noon_mushaddadah',
            nameArabic: 'نون مشددة',
            description: 'نون مشددة وصلاً ووقفاً بأكمل مراتب الغنة (حركتان)',
            word: rawWord,
            verseNumber: vNum,
            letter: 'نّ'
          };
          evNoonMushaddadah.push(ev);
          allEvents.push(ev);
        } else if (u.base === 'م') {
          const ev: TajweedEvent = {
            id: 'meem-shaddah-' + vNum + '-' + wIdx + '-' + uIdx,
            category: 'mushaddad_ghunnah',
            ruleType: 'meem_mushaddadah',
            nameArabic: 'ميم مشددة',
            description: 'ميم مشددة وصلاً ووقفاً بأكمل مراتب الغنة (حركتان)',
            word: rawWord,
            verseNumber: vNum,
            letter: 'مّ'
          };
          evMeemMushaddadah.push(ev);
          allEvents.push(ev);
        }
      }
    }

    // ----------------------------------------------------
    // E. Waw & Ya Leen (حرفا اللين: خَوْفٍ، قُرَيْشٍ)
    // ----------------------------------------------------
    for (let uIdx = 0; uIdx < units.length; uIdx++) {
      const u = units[uIdx];
      const leenRes = detectLeenType(u, uIdx, units);
      if (leenRes) {
        const ev: TajweedEvent = {
          id: 'leen-' + leenRes.ruleType + '-' + vNum + '-' + wIdx + '-' + uIdx,
          category: 'leen',
          ruleType: leenRes.ruleType,
          nameArabic: leenRes.nameArabic,
          description: leenRes.description,
          word: rawWord,
          verseNumber: vNum,
          letter: leenRes.letter
        };
        if (leenRes.ruleType === 'waw_leen') evWawLeen.push(ev);
        else evYaLeen.push(ev);
        allEvents.push(ev);
      }
    }

    // ----------------------------------------------------
    // F. Tafkheem & Tarqeeq (الراء ولام الجلالة وحروف الاستعلاء)
    // ----------------------------------------------------
    for (let uIdx = 0; uIdx < units.length; uIdx++) {
      const u = units[uIdx];
      if (EMPHATIC_LETTERS.has(u.base)) {
        totalEmphaticLettersCount++;
      }

      if (u.base === 'ر') {
        const raRes = detectRaRule(u, uIdx, units, isLastWordOfAyah, pauseMode);
        if (raRes) {
          const ev: TajweedEvent = {
            id: 'ra-' + raRes.ruleType + '-' + vNum + '-' + wIdx + '-' + uIdx,
            category: 'tafkheem_tarqeeq',
            ruleType: raRes.ruleType,
            nameArabic: raRes.nameArabic,
            description: raRes.description,
            word: rawWord,
            verseNumber: vNum,
            letter: 'ر'
          };
          if (raRes.ruleType === 'ra_mufakhkhamah') evRaMufakhkhamah.push(ev);
          else if (raRes.ruleType === 'ra_muraqqaqah') evRaMuraqqaqah.push(ev);
          else evRaUnsupported.push(ev);
          allEvents.push(ev);
        }
      }
    }

    // لام لفظ الجلالة
    const lamRes = detectLamJalalahRule(rawWord, prevItem ? prevItem.units : null);
    if (lamRes) {
      const ev: TajweedEvent = {
        id: 'lam-jalalah-' + lamRes.ruleType + '-' + vNum + '-' + wIdx,
        category: 'tafkheem_tarqeeq',
        ruleType: lamRes.ruleType,
        nameArabic: lamRes.nameArabic,
        description: lamRes.description,
        word: rawWord,
        verseNumber: vNum,
        letter: 'ل'
      };
      if (lamRes.ruleType === 'lam_jalalah_mufakhkhamah') evLamJalalahMufakhkhamah.push(ev);
      else evLamJalalahMuraqqaqah.push(ev);
      allEvents.push(ev);
    }

    // ----------------------------------------------------
    // G. Madd Events (المدود: اللازم، المتصل، المنفصل، العارض، الطبيعي)
    // ----------------------------------------------------
    const isMuqattaatWord = isExpectedMuqattaatOpeningWord(surahNumber, vNum, wordIndexInAyah, rawWord);

    if (isMuqattaatWord) {
      for (let uIdx = 0; uIdx < units.length; uIdx++) {
        const u = units[uIdx];
        if (u.hasMaddah || 'كمعسنقصل'.includes(u.base)) {
          const ev: TajweedEvent = {
            id: 'madd-lazim-' + vNum + '-' + wIdx + '-' + uIdx,
            category: 'madd',
            ruleType: 'madd_lazim',
            nameArabic: 'مد لازم حرفي',
            description: 'حرف هجائي مقطع ممدود لزوماً 6 حركات في فواتح السور',
            word: rawWord,
            verseNumber: vNum,
            letter: u.base
          };
          evMaddLazim.push(ev);
          allEvents.push(ev);
        } else if ('حيطهر'.includes(u.base)) {
          const ev: TajweedEvent = {
            id: 'madd-tabii-' + vNum + '-' + wIdx + '-' + uIdx,
            category: 'madd',
            ruleType: 'madd_tabii',
            nameArabic: 'مد طبيعي حرفي (حي طهر)',
            description: 'حرف هجائي مقطع ثنائي الهجاء يمد مداً طبيعياً حركتين',
            word: rawWord,
            verseNumber: vNum,
            letter: u.base
          };
          evMaddTabii.push(ev);
          allEvents.push(ev);
        }
      }
    } else {
      for (let uIdx = 0; uIdx < units.length; uIdx++) {
        const u = units[uIdx];
        const maddRes = detectMaddType(u, uIdx, units, rawWord, isLastWordOfAyah, pauseMode, nextWordUnits);
        if (maddRes) {
          const ev: TajweedEvent = {
            id: 'madd-' + maddRes.ruleType + '-' + vNum + '-' + wIdx + '-' + uIdx,
            category: 'madd',
            ruleType: maddRes.ruleType,
            nameArabic: maddRes.nameArabic,
            description: maddRes.description,
            word: rawWord,
            verseNumber: vNum,
            letter: maddRes.letter
          };
          if (maddRes.ruleType === 'madd_lazim') evMaddLazim.push(ev);
          else if (maddRes.ruleType === 'madd_muttasil') evMaddMuttasil.push(ev);
          else if (maddRes.ruleType === 'madd_munfasil') evMaddMunfasil.push(ev);
          else if (maddRes.ruleType === 'madd_aarid') evMaddAarid.push(ev);
          else if (maddRes.ruleType === 'madd_iwad') evMaddIwad.push(ev);
          else if (maddRes.ruleType === 'madd_badal') evMaddBadal.push(ev);
          else evMaddTabii.push(ev);
          allEvents.push(ev);
        }
      }
    }
  }

  const totalAyahs = safeAyahs.length || 1;

  const buildBreakdown = (list: TajweedEvent[], parentTotal: number): RuleCategoryBreakdown => ({
    count: list.length,
    percentage: parentTotal > 0 ? Number(((list.length / parentTotal) * 100).toFixed(1)) : 0,
    examples: list.slice(0, 10)
  });

  const totalQalqalah = evQalqalahSughra.length + evQalqalahKubra.length + evQalqalahAkbar.length;
  const totalNoonTanween =
    evIzharHalqi.length +
    evIdghamWithGhunnah.length +
    evIdghamWithoutGhunnah.length +
    evIqlab.length +
    evIkhfaHaqiqi.length;

  const totalMeemSakinah = evIkhfaShafawi.length + evIdghamShafawi.length + evIzharShafawi.length;
  const totalMushaddad = evNoonMushaddadah.length + evMeemMushaddadah.length;
  const totalMadd =
    evMaddTabii.length +
    evMaddMuttasil.length +
    evMaddMunfasil.length +
    evMaddLazim.length +
    evMaddAarid.length +
    evMaddIwad.length +
    evMaddBadal.length;
  const totalLeen = evWawLeen.length + evYaLeen.length;

  // Ghunnah Hierarchy
  const ghAkmal = totalMushaddad + evIdghamShafawi.length;
  const ghKamilah = evIdghamWithGhunnah.length + evIkhfaHaqiqi.length + evIkhfaShafawi.length + evIqlab.length;
  const ghNaqisah = evIzharHalqi.length + evIzharShafawi.length;
  const totalGhunnahEvents = ghAkmal + ghKamilah + ghNaqisah;

  const analysis: SurahTajweedAnalysis = {
    surahNumber,
    riwayah: compatibility.riwayah,
    isSupported: true,
    totalAyahs,
    totalWords: totalWordsCount,
    pauseMode,
    qalqalah: {
      total: totalQalqalah,
      sughra: buildBreakdown(evQalqalahSughra, totalQalqalah),
      kubra: buildBreakdown(evQalqalahKubra, totalQalqalah),
      akbar: buildBreakdown(evQalqalahAkbar, totalQalqalah)
    },
    noonTanween: {
      total: totalNoonTanween,
      izharHalqi: buildBreakdown(evIzharHalqi, totalNoonTanween),
      idghamWithGhunnah: buildBreakdown(evIdghamWithGhunnah, totalNoonTanween),
      idghamWithoutGhunnah: buildBreakdown(evIdghamWithoutGhunnah, totalNoonTanween),
      iqlab: buildBreakdown(evIqlab, totalNoonTanween),
      ikhfaHaqiqi: buildBreakdown(evIkhfaHaqiqi, totalNoonTanween)
    },
    meemSakinah: {
      total: totalMeemSakinah,
      ikhfaShafawi: buildBreakdown(evIkhfaShafawi, totalMeemSakinah),
      idghamShafawi: buildBreakdown(evIdghamShafawi, totalMeemSakinah),
      izharShafawi: buildBreakdown(evIzharShafawi, totalMeemSakinah)
    },
    mushaddadGhunnah: {
      total: totalMushaddad,
      noon: buildBreakdown(evNoonMushaddadah, totalMushaddad),
      meem: buildBreakdown(evMeemMushaddadah, totalMushaddad)
    },
    ghunnahHierarchy: {
      akmal: ghAkmal,
      kamilah: ghKamilah,
      naqisah: ghNaqisah,
      totalEvents: totalGhunnahEvents
    },
    tafkheemTarqeeq: {
      totalEmphaticLetters: totalEmphaticLettersCount,
      raMufakhkhamah: buildBreakdown(evRaMufakhkhamah, evRaMufakhkhamah.length + evRaMuraqqaqah.length + evRaUnsupported.length),
      raMuraqqaqah: buildBreakdown(evRaMuraqqaqah, evRaMufakhkhamah.length + evRaMuraqqaqah.length + evRaUnsupported.length),
      lamLafzJalalahMufakhkhamah: buildBreakdown(
        evLamJalalahMufakhkhamah,
        evLamJalalahMufakhkhamah.length + evLamJalalahMuraqqaqah.length
      ),
      lamLafzJalalahMuraqqaqah: buildBreakdown(
        evLamJalalahMuraqqaqah,
        evLamJalalahMufakhkhamah.length + evLamJalalahMuraqqaqah.length
      )
    },
    madd: {
      total: totalMadd,
      maddTabii: buildBreakdown(evMaddTabii, totalMadd),
      maddMuttasil: buildBreakdown(evMaddMuttasil, totalMadd),
      maddMunfasil: buildBreakdown(evMaddMunfasil, totalMadd),
      maddLazim: buildBreakdown(evMaddLazim, totalMadd),
      maddAarid: buildBreakdown(evMaddAarid, totalMadd),
      maddIwad: buildBreakdown(evMaddIwad, totalMadd),
      maddBadal: buildBreakdown(evMaddBadal, totalMadd)
    },
    leen: {
      total: totalLeen,
      wawLeen: buildBreakdown(evWawLeen, totalLeen),
      yaLeen: buildBreakdown(evYaLeen, totalLeen)
    },
    densities: {
      qalqalahPerAyah: Number((totalQalqalah / totalAyahs).toFixed(2)),
      ghunnahEventsPerAyah: Number((totalGhunnahEvents / totalAyahs).toFixed(2)),
      noonTanweenPerAyah: Number((totalNoonTanween / totalAyahs).toFixed(2)),
      maddPerAyah: Number((totalMadd / totalAyahs).toFixed(2)),
      totalTajweedEventsPerAyah: Number((allEvents.length / totalAyahs).toFixed(2))
    },
    allEvents
  };

  // Cache result
  if (ayahs && typeof ayahs === 'object') {
    let map = tajweedAnalysisCache.get(ayahs);
    if (!map) {
      map = new Map();
      tajweedAnalysisCache.set(ayahs, map);
    }
    map.set(cacheKey, { contentSignature, analysis });
  }

  return analysis;
}
