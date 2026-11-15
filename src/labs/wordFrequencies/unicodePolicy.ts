import {
  Riwayah,
  UnicodeCharClass,
  UnicodeCodepointSpec,
  UnicodeCoverageAuditResult,
} from './types';

/**
 * تصنيف صريح وموثق لجميع المحارف القرآنية غير الأساسية الواردة في مصحفي حفص (الكوفي) وورش (المدني).
 * يمنع استخدام تعابير نمطية عامة تحذف نطاقات Unicode كاملة دون فحص وظيفة كل محرف.
 */
export const UNICODE_POLICY_SPECS: readonly UnicodeCodepointSpec[] = [
  // 1. التشكيل وعلامات الضبط الصوتية (تُجرَّد في المستوى الرسومي والإملائي)
  { codepoint: 0x064b, hex: 'U+064B', char: '\u064B', nameAr: 'فتحتان (تنوين فتح)', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'حركة إعراب/تنوين لا تغيّر رسم الكلمة' },
  { codepoint: 0x064c, hex: 'U+064C', char: '\u064C', nameAr: 'ضمتان (تنوين ضم)', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'حركة إعراب/تنوين لا تغيّر رسم الكلمة' },
  { codepoint: 0x064d, hex: 'U+064D', char: '\u064D', nameAr: 'كسرتان (تنوين كسر)', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'حركة إعراب/تنوين لا تغيّر رسم الكلمة' },
  { codepoint: 0x064e, hex: 'U+064E', char: '\u064E', nameAr: 'فتحة', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'حركة ضبط صوتية' },
  { codepoint: 0x064f, hex: 'U+064F', char: '\u064F', nameAr: 'ضمة', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'حركة ضبط صوتية' },
  { codepoint: 0x0650, hex: 'U+0650', char: '\u0650', nameAr: 'كسرة', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'حركة ضبط صوتية' },
  { codepoint: 0x0651, hex: 'U+0651', char: '\u0651', nameAr: 'شدة', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'علامة تضعيف صوتي' },
  { codepoint: 0x0652, hex: 'U+0652', char: '\u0652', nameAr: 'سكون', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'علامة سكون/جزم' },
  { codepoint: 0x0653, hex: 'U+0653', char: '\u0653', nameAr: 'مدة عليا', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'علامة مد تجويدية فوق الحرف' },
  { codepoint: 0x0656, hex: 'U+0656', char: '\u0656', nameAr: 'كسرتان متتابعتان (ترميز ورش)', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'تنوين كسر في مصحف ورش المدني' },
  { codepoint: 0x0657, hex: 'U+0657', char: '\u0657', nameAr: 'فتحتان متتابعتان (ترميز ورش)', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'تنوين فتح في مصحف ورش المدني' },
  { codepoint: 0x065e, hex: 'U+065E', char: '\u065E', nameAr: 'ضمتان متتابعتان (ترميز ورش)', classification: 'diacritic_tashkeel', strippedInGraphic: true, notes: 'تنوين ضم في مصحف ورش المدني' },

  // 2. علامات قرآنية غير حرفية وعلامات ضبط/وقف/تطويل طباعي (تُجرَّد وفق توثيق صريح)
  { codepoint: 0xfeff, hex: 'U+FEFF', char: '\uFEFF', nameAr: 'علامة ترتيب البايتات (BOM)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'محرف تحكم غير مرئي في مطلع الفاتحة' },
  { codepoint: 0x200e, hex: 'U+200E', char: '\u200E', nameAr: 'علامة اتجاه يسار-يمين', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'محرف تحكم اتجاه' },
  { codepoint: 0x200f, hex: 'U+200F', char: '\u200F', nameAr: 'علامة اتجاه يمين-يسار', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'محرف تحكم اتجاه' },
  { codepoint: 0x0640, hex: 'U+0640', char: '\u0640', nameAr: 'تطويل طباعي (كشيدة / كرسي نبرة رسمي)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'مادة وصل خطي لا تمثل حرفاً؛ وتبقى الهمزة التركيبية U+0654/U+0655 محفوظة بعدها' },
  { codepoint: 0x06d6, hex: 'U+06D6', char: '\u06D6', nameAr: 'علامة وقف (صلى)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة وقف ملحقة بنهاية بعض كلمات ورش' },
  { codepoint: 0x06d7, hex: 'U+06D7', char: '\u06D7', nameAr: 'علامة وقف (قلى)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة وقف قرآنية' },
  { codepoint: 0x06d8, hex: 'U+06D8', char: '\u06D8', nameAr: 'علامة وقف لازم (مـ)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة وقف قرآنية' },
  { codepoint: 0x06d9, hex: 'U+06D9', char: '\u06D9', nameAr: 'علامة وقف ممنوع (لا)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة وقف قرآنية' },
  { codepoint: 0x06da, hex: 'U+06DA', char: '\u06DA', nameAr: 'علامة وقف جائز (ج)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة وقف قرآنية' },
  { codepoint: 0x06db, hex: 'U+06DB', char: '\u06DB', nameAr: 'علامة تعانق الوقف', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة وقف قرآنية' },
  { codepoint: 0x06dc, hex: 'U+06DC', char: '\u06DC', nameAr: 'سين صغيرة فوق الصاد (وَيَبْصُۜطُ)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'ضبط نطق تجويدي فوق الصاد دون تغيير بنية الكلمة' },
  { codepoint: 0x06de, hex: 'U+06DE', char: '\u06DE', nameAr: 'علامة ربع الحزب (۞)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة تقسيم حزبي' },
  { codepoint: 0x06df, hex: 'U+06DF', char: '\u06DF', nameAr: 'صفر مستدير', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة ضبط على الألف/الواو الساقطة لفظاً (مثل أُو۟لَٰٓئِكَ)' },
  { codepoint: 0x06e0, hex: 'U+06E0', char: '\u06E0', nameAr: 'صفر مستطيل (أَنَا۠)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة ضبط مدّ وقفا وسقوطه وصلاً' },
  { codepoint: 0x06e2, hex: 'U+06E2', char: '\u06E2', nameAr: 'ميم إقلاب عليا', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة إقلاب تجويدية' },
  { codepoint: 0x06e3, hex: 'U+06E3', char: '\u06E3', nameAr: 'سين صغيرة تحت الصاد (ٱلْمُصَۣيْطِرُونَ)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'ضبط نطق تجويدي تحت الصاد' },
  { codepoint: 0x06e9, hex: 'U+06E9', char: '\u06E9', nameAr: 'علامة السجدة (۩)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة سجدة التلاوة' },
  { codepoint: 0x06ea, hex: 'U+06EA', char: '\u06EA', nameAr: 'نقطة الإمالة/وصل مكسور في ورش', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'ضبط صوتي (مَجْر۪ىٰهَا في حفص، وحركة همزة الوصل والإمالة في ورش)' },
  { codepoint: 0x06eb, hex: 'U+06EB', char: '\u06EB', nameAr: 'علامة الإشمام (تَأْمَ۫نَّا)', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'ضبط أداء صوتي في يوسف:11' },
  { codepoint: 0x06ec, hex: 'U+06EC', char: '\u06EC', nameAr: 'نقطة التسهيل/الوصل في ورش', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'ءَا۬عْجَمِىٌّ في حفص، وهمزة الوصل في ورش' },
  { codepoint: 0x06ed, hex: 'U+06ED', char: '\u06ED', nameAr: 'ميم إقلاب سفلى', classification: 'quranic_annotation_mark', strippedInGraphic: true, notes: 'علامة إقلاب تجويدية' },

  // 3. محارف بنيوية وحرفية يجب الحفاظ عليها في المستوى الرسومي
  { codepoint: 0x0654, hex: 'U+0654', char: '\u0654', nameAr: 'همزة تركيبية عليا (ـٔ)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'تمثل حرف همزة أصلية في نحو يَسْـَٔلُكَ وشَيْـًٔا وبِـَٔايَٰتِنَا' },
  { codepoint: 0x0655, hex: 'U+0655', char: '\u0655', nameAr: 'همزة تركيبية سفلى (ـٕ)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'تمثل حرف همزة مكسورة في رسم ورش مثل اَ۬لنَّبِيٓـِٕۧنَ' },
  { codepoint: 0x0670, hex: 'U+0670', char: '\u0670', nameAr: 'ألف خنجرية (ٰ)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'تمثل ألف مدّ رسمية تميّز مَٰلِك عن مَلِك وقَٰلَ عن قُلْ' },
  { codepoint: 0x0671, hex: 'U+0671', char: '\u0671', nameAr: 'ألف وصل (ٱ)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'صورة ألف الوصل في مصحف حفص (13,483 موضعاً)' },
  { codepoint: 0x06d2, hex: 'U+06D2', char: '\u06D2', nameAr: 'ياء مردودة ورشية (ے)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'رسم خاص بالياء المتطرفة في مصحف ورش (2,996 موضعاً)' },
  { codepoint: 0x06e5, hex: 'U+06E5', char: '\u06E5', nameAr: 'واو صغيرة (ۥ)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'متطرفة للصلة، ومتوسطة أصلية في نحو دَاوُۥدَ ويَسْتَوُۥنَ' },
  { codepoint: 0x06e6, hex: 'U+06E6', char: '\u06E6', nameAr: 'ياء صغيرة (ۦ)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'متطرفة للصلة، ومتوسطة أصلية في نحو ٱلنَّبِيِّۦنَ وإِبْرَٰهِۦمَ' },
  { codepoint: 0x06e7, hex: 'U+06E7', char: '\u06E7', nameAr: 'ياء صغيرة مرتفعة (ۧ)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'ياء متوسطة أصلية في رسم ورش مثل اَ۬لنَّبِيٓـِٕۧنَ وَالُامِّيِّۧنَ' },
  { codepoint: 0x06e8, hex: 'U+06E8', char: '\u06E8', nameAr: 'نون صغيرة (ۨ)', classification: 'structural_letter_or_rasm', strippedInGraphic: false, notes: 'نون أصلية في كلمة نُۨجِى (الأنبياء: 88) وفَنُۨجِے (يوسف: 110)' },
];

export const TASHKEEL_CODEPOINTS: ReadonlySet<number> = new Set(
  UNICODE_POLICY_SPECS.filter(s => s.classification === 'diacritic_tashkeel').map(s => s.codepoint)
);

export const ANNOTATION_MARK_CODEPOINTS: ReadonlySet<number> = new Set(
  UNICODE_POLICY_SPECS.filter(s => s.classification === 'quranic_annotation_mark').map(s => s.codepoint)
);

export const STRUCTURAL_RASM_CODEPOINTS: ReadonlySet<number> = new Set(
  UNICODE_POLICY_SPECS.filter(s => s.classification === 'structural_letter_or_rasm').map(s => s.codepoint)
);

export function isBaseArabicLetterCodepoint(cp: number): boolean {
  // الحروف العربية الأساسية U+0621 (ء) إلى U+063A (غ) ومن U+0641 (ف) إلى U+064A (ي)
  // نستثني U+0640 (التطويل) عمداً لأنه مصنف في ANNOTATION_MARK_CODEPOINTS
  return (cp >= 0x0621 && cp <= 0x063a) || (cp >= 0x0641 && cp <= 0x064a);
}

export function classifyQuranicCodepoint(cp: number): UnicodeCharClass | 'unclassified' {
  if (isBaseArabicLetterCodepoint(cp)) return 'base_arabic_letter';
  if (TASHKEEL_CODEPOINTS.has(cp)) return 'diacritic_tashkeel';
  if (ANNOTATION_MARK_CODEPOINTS.has(cp)) return 'quranic_annotation_mark';
  if (STRUCTURAL_RASM_CODEPOINTS.has(cp)) return 'structural_letter_or_rasm';
  return 'unclassified';
}

/**
 * استخراج المفتاح السطحي الرسومي (Graphic Surface Key)
 * يزيل فقط ما صُنّف صراحةً كـ diacritic_tashkeel أو quranic_annotation_mark،
 * ويُبقي كل الحروف الأساسية والهمزات والألف الخنجرية والواو/الياء/النون الصغيرة.
 */
export function buildGraphicKey(rawText: string): string {
  if (!rawText) return '';
  let out = '';
  for (let i = 0; i < rawText.length; i++) {
    const cp = rawText.charCodeAt(i);
    if (TASHKEEL_CODEPOINTS.has(cp) || ANNOTATION_MARK_CODEPOINTS.has(cp)) {
      continue;
    }
    out += rawText[i];
  }
  return out;
}

/**
 * تدقيق تغطية جدول Unicode على كامل كلمات الرواية للتأكد من عدم وجود أي محرف غير مصنّف.
 */
export function auditCorpusUnicodeCoverage(
  riwayah: Riwayah,
  rawWordTexts: readonly string[]
): UnicodeCoverageAuditResult {
  let totalCodepointsChecked = 0;
  const nonBasicCounts = new Map<number, { count: number; classification: UnicodeCharClass }>();
  const unclassifiedMap = new Map<string, string>();

  for (const word of rawWordTexts) {
    for (let i = 0; i < word.length; i++) {
      totalCodepointsChecked++;
      const cp = word.charCodeAt(i);
      const cls = classifyQuranicCodepoint(cp);
      const hex = 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
      if (cls === 'unclassified') {
        if (!unclassifiedMap.has(hex)) {
          unclassifiedMap.set(hex, word);
        }
      } else if (cls !== 'base_arabic_letter') {
        const prev = nonBasicCounts.get(cp);
        if (prev) {
          prev.count++;
        } else {
          nonBasicCounts.set(cp, { count: 1, classification: cls });
        }
      }
    }
  }

  const distinctNonBasicCodepoints = Array.from(nonBasicCounts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([cp, info]) => ({
      hex: 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'),
      count: info.count,
      classification: info.classification,
    }));

  const unclassifiedCodepoints = Array.from(unclassifiedMap.entries()).map(([hex, sampleWord]) => ({
    hex,
    sampleWord,
  }));

  return {
    riwayah,
    totalCodepointsChecked,
    distinctNonBasicCodepoints,
    unclassifiedCodepoints,
    isComplete: unclassifiedCodepoints.length === 0,
  };
}
