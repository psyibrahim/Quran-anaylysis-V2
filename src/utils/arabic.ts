/**
 * Standard Arabic Letters definitions and common groupings for Quranic analysis.
 */

export const ARABIC_LETTERS: string[] = [
  'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 
  'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 
  'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
];

/**
 * Abjad Hawwaz sequence (أبجد هوز حطي كلمن سعفص قرشت ثخذ ضظغ)
 */
export const ABJAD_HAWWAZ_LETTERS: string[] = [
  'ا', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح', 'ط', 'ي', 
  'ك', 'ل', 'م', 'ن', 'س', 'ع', 'ف', 'ص', 'ق', 'ر', 
  'ش', 'ت', 'ث', 'خ', 'ذ', 'ض', 'ظ', 'غ'
];

/**
 * Quranic frequency sequence (ترتيب التواتر والشيوع القرآني العام - من الأكثر تكراراً إلى الأقل)
 * ا ل ن م و ي ه ت ر ب ك ع ف ق س د ذ ح ج خ ش ص ض ز ث ط غ ظ
 */
export const QURANIC_FREQ_LETTERS: string[] = [
  'ا', 'ل', 'ن', 'م', 'و', 'ي', 'ه', 'ت', 'ر', 'ب', 
  'ك', 'ع', 'ف', 'ق', 'س', 'د', 'ذ', 'ح', 'ج', 'خ', 
  'ش', 'ص', 'ض', 'ز', 'ث', 'ط', 'غ', 'ظ'
];

/**
 * The 14 Muqatta'at / Noorani letters (نص حكيم قاطع له سر):
 * ا، ل، م، ص، ر، ك، ه، ي، ع، ط، س، ح، ق، ن
 */
export const NOORANI_LETTERS: string[] = [
  'ا', 'ل', 'م', 'ص', 'ر', 'ك', 'ه', 'ي', 'ع', 'ط', 'س', 'ح', 'ق', 'ن'
];

export const NOORANI_LETTERS_SET = new Set(NOORANI_LETTERS);

export type ArabicLetterOrderingMode = 'alphabet' | 'abjad' | 'quran-freq';

export const ARABIC_LETTER_NAMES: Record<string, string> = {
  'ا': 'ألف',
  'ب': 'باء',
  'ت': 'تاء',
  'ث': 'ثاء',
  'ج': 'جيم',
  'ح': 'حاء',
  'خ': 'خاء',
  'د': 'دال',
  'ذ': 'ذال',
  'ر': 'راء',
  'ز': 'زاي',
  'س': 'سين',
  'ش': 'شين',
  'ص': 'صاد',
  'ض': 'ضاد',
  'ط': 'طاء',
  'ظ': 'ظاء',
  'ع': 'عين',
  'غ': 'غين',
  'ف': 'فاء',
  'ق': 'قاف',
  'ك': 'كاف',
  'ل': 'لام',
  'م': 'ميم',
  'ن': 'نون',
  'ه': 'هاء',
  'و': 'واو',
  'ي': 'ياء',
  'ى': 'الألف المقصورة',
  'ڡ': 'الفاء بلا نقطة',
  'ٮ': 'الباء بلا نقطة',
  'لا': 'اللام ألف',
  'ء': 'همزة',
  'ة': 'تاء مربوطة',
  'ٰ': 'ألف خنجرية'
};

/**
 * Standardizes Arabic letter extraction by stripping:
 * 1. Quranic annotation signs & waqf marks (\u06D6-\u06ED, \u0610-\u061A...)
 * 2. Tashkeel / diacritics (\u064B-\u065F, \u0670...)
 * 3. Typographic tatweel / kashida (\u0640) which lies numerically inside the [\u0621-\u064A] range!
 * 4. Any non-Arabic glyphs or isolated symbols (like ۞, ۩).
 * Returns only pure, un-elongated standard Arabic letters.
 */
/**
 * تنظيف وتحويل الكلمة من الرسم العثماني القرآني إلى الإملاء القياسي الحديث الصرف (Orthographic Normalization)
 * يعالج الألف الخنجرية، همزة الوصل، الواوات المنقلبة، الياء والألف المقصورة، وكلمات حذف الألف القياسية
 * دون المساس بجذر الكلمة أو بنيتها الصرفية.
 */
export interface CleanQuranicWordOptions {
  /** توحيد همزة الوصل (ٱ -> ا) والألف الممدودة العثمانية. الافتراضي: true */
  normalizeAlifs?: boolean;
  /** رموز فئات إضافية خاصة يُسمح بالإبقاء عليها أثناء التنظيف */
  allowedExtraChars?: string[];
}

export function cleanQuranicWord(raw: string, options?: CleanQuranicWordOptions): string {
  if (!raw) return '';
  const normalizeAlifs = options?.normalizeAlifs ?? true;
  const extraChars = options?.allowedExtraChars ?? [];
  const escapedExtra = extraChars
    .filter(ch => ch.length === 1)
    .map(ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('');

  let w = raw.replace(/[\uFEFF\u200B-\u200D]/g, '');

  // توحيد الياء الورشية العثمانية المردودة U+06D2 (ے) إلى ياء قياسية U+064A (ي)
  w = w.replace(/\u06D2/g, 'ي');

  // إذا كانت العلامة رمز وقف أو لا تحتوي على حرف عربي أو علامة رسم، يتم إهمالها
  const genuineCharRe = new RegExp(`[\\u0621-\\u064A\\u0671\\u0670${escapedExtra}]`);
  if (!genuineCharRe.test(w)) {
    return '';
  }

  // 1. همزة الوصل (ٱ) -> ألف عادية (ا) عند تفعيل تطبيع الألفات
  if (normalizeAlifs) {
    w = w.replace(/\u0671/g, 'ا');
  }

  // 2. الواوات العثمانية المنقلبة المتبوعة بتاء مربوطة (الصلوة، الزكوة، الحيوة...) -> ألف
  w = w.replace(/و\u0670([ةه])/g, 'ا$1');
  w = w.replace(/و\u0670ا/g, 'ا');
  // سائر الواوات المتبوعة بألف خنجرية: واو أصلية متبوعة بألف (أزواج، أموات، السماوات، واحد، واسع، أموال...)
  w = w.replace(/و\u0670/g, 'وا');

  // 3. الألف الخنجرية فوق الياء أو الألف المقصورة (علىٰ، إلىٰ، حتّىٰ، موسىٰ، عيسىٰ...)
  w = w.replace(/([ىي])\u0670/g, '$1');

  // 3.1 توحيد الهمزة العثمانية المنفصلة على السطر أو الرقبة المتبوعة بألف أو ألف خنجرية -> ألف
  if (normalizeAlifs) {
    w = w.replace(/[\u0621\u0654][\u064B-\u065F\u0670]*[\u0627\u0670]/g, 'ا');
    w = w.replace(/ـٔ[\u064B-\u065F\u0670]*[\u0627\u0670]/g, 'ا');
  }

  // 4. كلمات قياسية معروفة تُكتب في الإملاء الحديث بحذف الألف
  const withoutMarks = w.replace(/[\u064B-\u065F\u06D6-\u06ED\u0610-\u061A\u06DF-\u06E8\u0640]/g, '');
  if (/^هَٰذ[َا|ِهِ|َانِ]/.test(w) || /^هٰذ[ا|ه]/.test(withoutMarks)) {
    w = w.replace(/هَٰذ/g, 'هذ').replace(/هٰذ/g, 'هذ');
  } else if (/^هَٰٓ?ؤُلَا/.test(w) || /^هٰؤُ?لا/.test(withoutMarks)) {
    w = w.replace(/هَٰٓ?ؤُلَا/g, 'هؤلاء').replace(/هٰؤُ?لا/g, 'هؤلاء');
  } else if (/^ذَٰلِك/.test(w) || /^ذٰلك/.test(withoutMarks)) {
    w = w.replace(/ذَٰلِك/g, 'ذلك').replace(/ذٰلك/g, 'ذلك');
  } else if (/^لَٰكِن/.test(w) || /^لٰكن/.test(withoutMarks)) {
    w = w.replace(/لَٰكِن/g, 'لكن').replace(/لٰكن/g, 'لكن');
  } else if (/^إِلَٰه/.test(w) || /^إلٰه/.test(withoutMarks)) {
    w = w.replace(/إِلَٰه/g, 'إله').replace(/إلٰه/g, 'إله');
  } else if (/[\u0627\u0671]لرَّحْمَٰنِ?/.test(w) || /[\u0627\u0671]لرحمٰن/.test(withoutMarks)) {
    w = w
      .replace(/([\u0627\u0671])لرَّحْمَٰن/g, '$1لرحمن')
      .replace(/([\u0627\u0671])لرحمٰن/g, '$1لرحمن');
  } else {
    // 5. في سائر الكلمات، تمثل الألف الخنجرية حرف ألف صريح (كتاب، صراط، العالمين، قالوا، مالك...)
    w = w.replace(/\u0670/g, 'ا');
  }

  // 6. إزالة الحركات والتنوين وعلامات الضبط المصحفي
  w = w.replace(/[\u06D6-\u06ED\u0610-\u061A\u06DF-\u06E8\u06EA-\u06ED]/g, '');
  w = w.replace(/[\u064B-\u065F]/g, '');
  w = w.replace(/\u0640/g, '');
  const allowedFinalRe = new RegExp(
    `[^\\u0621-\\u064A${normalizeAlifs ? '' : '\\u0671'}${escapedExtra}]`,
    'g'
  );
  w = w.replace(allowedFinalRe, '');

  // 7. توحيد حرف "في" المنفرد (في الرسم العثماني يُكتب بدون نقط فِى)
  if (w === 'فى') {
    w = 'في';
  }

  // 8. معالجة التاء المفتوحة في الرسم العثماني لكلمات قياسية مفردة لصيانة المعجم القرآني
  w = w
    .replace(/^رحمت$/, 'رحمة')
    .replace(/^نعمت$/, 'نعمة')
    .replace(/^امرأت$/, 'امرأة')
    .replace(/^امرات$/, 'امرأة')
    .replace(/^سنت$/, 'سنة')
    .replace(/^لعنت$/, 'لعنة')
    .replace(/^فطرت$/, 'فطرة')
    .replace(/^شجرت$/, 'شجرة')
    .replace(/^قرت$/, 'قرة')
    .replace(/^جنت$/, 'جنة')
    .replace(/^معصيت$/, 'معصية')
    .replace(/^كلمت$/, 'كلمة')
    .replace(/^ابنت$/, 'ابنة');

  return w.trim();
}

/**
 * فحص ما إذا كان التوكن القرآني يمثل كلمة حقيقية ذات أحرف أصلية (وليس مجرد علامة وقف أو ترقيم منفصلة)
 */
export function isGenuineQuranWord(token: string): boolean {
  if (!token) return false;
  return /[\u0621-\u064A\u0671\u0670]/.test(token);
}

/**
 * استخراج الكلمات القرآنية الحقيقية فقط بعد تنقية علامات الوقف والترقيم المعزولة
 */
export function extractGenuineQuranWords(text: string): string[] {
  if (!text) return [];
  return text.trim().split(/\s+/).filter(tok => isGenuineQuranWord(tok));
}

/**
 * دالة مساعدة لتجريد الحروف الصرفة بدون تشكيل
 */
export function cleanArabicLetters(text: string): string {
  return text
    .replace(/[\uFEFF\u200B-\u200D]/g, '')
    .replace(/[\u06D6-\u06ED\u0610-\u061A\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[^\u0621-\u064A]/g, '')
    .trim();
}

/**
 * المصدر الموحد للكلمات الأصلية التي تبدأ بالواو ويجب الحفاظ عليها من الحذف الخاطئ
 */
export const INTRINSIC_WAW_WORDS = new Set([
  'ويل', 'وقت', 'وجه', 'وجوه', 'وحي', 'وحى', 'واد', 'وادي', 'وادى', 'وزن', 'ورق', 'ورد', 'وسط', 'وسع',
  'وتر', 'وجد', 'واحد', 'واحدة', 'واحده', 'والد', 'والدة', 'والده', 'ولد', 'ولدا', 'وعد', 'وعيد', 'وقود',
  'وراء', 'وفاقا', 'وثاق', 'وثقى', 'وثقي', 'وزر', 'وزير', 'وقار', 'وقارا', 'وعظ', 'وعظة', 'وعظه', 'وهن', 'وهب', 'وهاب',
  'وحيد', 'وحيدا', 'وثنا', 'وثن', 'اوثان', 'اوثانا', 'أوثان', 'أوثانا', 'وجل', 'وجلت', 'وراءكم', 'وراءهم', 'وراءنا',
  'ولدان', 'ولدانا', 'وبال', 'وبالا'
]);

/**
 * المصدر الموحد للكلمات الأصلية التي تبدأ بالفاء ويجب الحفاظ عليها من الحذف الخاطئ
 */
export const INTRINSIC_FA_WORDS = new Set([
  'في', 'فى', 'فوق', 'فم', 'فمه', 'فلق', 'فوز', 'فائز', 'فاسق', 'فاسقين', 'فرعون', 'فرد',
  'فردوس', 'فرات', 'فلك', 'فلكا', 'فئة', 'فئه', 'فئتين', 'فوج', 'فصل', 'فضة', 'فضه', 'فضل', 'فجر', 'فتح',
  'فرش', 'فراش', 'فرح', 'فزع', 'فتى', 'فتيان', 'فتنة', 'فتنه'
]);

/**
 * المصدر الموحد للكلمات الأصلية التي تبدأ بالباء ويجب الحفاظ عليها من الحذف الخاطئ
 */
export const INTRINSIC_BA_WORDS = new Set([
  'بين', 'بيت', 'بيوت', 'باب', 'أبواب', 'ابواب', 'بحر', 'بحار', 'بعث', 'بعض', 'بعد', 'بصر',
  'بصير', 'بطن', 'بطون', 'بشر', 'بشير', 'بل', 'بلى', 'بلي', 'بلد', 'بلدة', 'بلده', 'بني', 'بنين', 'بنت',
  'بنات', 'بأس', 'باس', 'بأسا', 'باسا', 'بئر', 'بئس', 'بطل', 'بكر', 'بكرة', 'بكره', 'بر', 'برهان', 'براءة', 'براءه',
  'بروج', 'برد', 'بردا', 'برق', 'بعل', 'بعلا', 'بعلى', 'بعلي', 'بعلها', 'بعولتهن', 'بعيد', 'بعيدا',
  'بغتة', 'بغته', 'بغيا', 'بغل', 'بغال', 'بضع', 'بضاعة', 'بضاعه', 'بخل', 'بخلوا',
  'بدن', 'بدر', 'بدء', 'بدأ', 'بداء'
]);

/**
 * المصدر الموحد للكلمات الأصلية التي تبدأ باللام ويجب الحفاظ عليها من الحذف الخاطئ
 */
export const INTRINSIC_LAM_WORDS = new Set([
  'لا', 'لو', 'لم', 'لن', 'لما', 'لولا', 'لوما', 'لدن', 'لكن', 'لكنه', 'ليس', 'ليل', 'ليلة', 'ليله', 'ليلا',
  'لوح', 'لوط', 'لحم', 'لحية', 'لحيه', 'لباس', 'لبن', 'لسان', 'لهب', 'لقمان', 'لؤلؤ', 'لظى', 'لظي',
  'لعل', 'لعلي', 'لعلى', 'لعلهم', 'لعلك', 'لعلكم', 'لعلنا', 'لعله', 'لعلها',
  'لدى', 'لديه', 'لديهم', 'لدينا', 'لماذا', 'لهو', 'لغو', 'لحاف', 'لمزة', 'لمزه', 'لمز'
]);

/**
 * المصدر الموحد للكلمات المصانة من تجريد "الـ" لأن الألف واللام فيها أصلية أو من بنية الكلمة/الاسم الموصول
 */
export const PROTECTED_FROM_AL = new Set([
  'الله', 'إله', 'اله', 'الإله', 'الاله',
  'الذي', 'الذى', 'التي', 'التى', 'الذين', 'اللاتي', 'اللاتى', 'اللواتي', 'اللواتى', 'اللائي', 'اللائى', 'اللوائي',
  'الأولى', 'الاولى', 'الآن', 'الان',
  'العلى', 'العليا', 'الأعلى', 'الاعلى', 'الأعلون', 'الاعلون', 'الأعلين', 'الاعلين',
  'اليسع', 'إلياس', 'الياس', 'اللات', 'العزى'
]);

const normalizedProtectionCache = new WeakMap<
  ReadonlySet<string>,
  { exactNoMarks: Set<string>; alefTaaNorm: Set<string>; fullNorm: Set<string> }
>();

function buildProtectionLookup(protectedSet: ReadonlySet<string>) {
  const cached = normalizedProtectionCache.get(protectedSet);
  if (cached) return cached;
  const exactNoMarks = new Set<string>();
  const alefTaaNorm = new Set<string>();
  const fullNorm = new Set<string>();
  for (const item of protectedSet) {
    const cleaned = item
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
      .replace(/\u06D2/g, 'ي')
      .trim();
    if (!cleaned) continue;
    exactNoMarks.add(cleaned);
    const at = cleaned.replace(/[إأآٱ]/g, 'ا').replace(/ة/g, 'ه');
    alefTaaNorm.add(at);
    fullNorm.add(at.replace(/ى/g, 'ي'));
  }
  const entry = { exactNoMarks, alefTaaNorm, fullNorm };
  normalizedProtectionCache.set(protectedSet, entry);
  return entry;
}

/**
 * فحص الحماية من نزع السوابق مع احترام الصور العثمانية والإملائية المختلفة
 * دون خلط «العلى» بـ«العلي» إلا عند تفعيل توحيد الياء.
 */
export function isProtectedIntrinsicWord(
  word: string,
  protectedSet: ReadonlySet<string>,
  options?: { normalizeYaa?: boolean }
): boolean {
  if (!word) return false;
  if (protectedSet.has(word)) return true;
  const stripped = word
    .replace(/[\uFEFF\u200B-\u200D\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/\u06D2/g, 'ي')
    .trim();
  if (!stripped) return false;
  if (protectedSet.has(stripped)) return true;
  const lookup = buildProtectionLookup(protectedSet);
  if (lookup.exactNoMarks.has(stripped)) return true;
  const at = stripped.replace(/[إأآٱ]/g, 'ا').replace(/ة/g, 'ه');
  if (lookup.alefTaaNorm.has(at)) return true;
  if (options?.normalizeYaa && lookup.fullNorm.has(at.replace(/ى/g, 'ي'))) {
    return true;
  }
  return false;
}

export type LexicalTokenStage = 'raw' | 'l3' | 'l5';

export interface CanonicalLemmaOptions {
  /**
   * مصدر النص المُمرَّر:
   * - 'raw': توكن مصحفي خام مشكول (الافتراضي عند التمرير من النص المصحفي)
   * - 'l3': نص منظف وفق L3 ومجرد من التشكيل
   * - 'l5': مفتاح معجمي نهائي وفق L5 (لا يُعاد تطبيعه أو تأويله)
   */
  inputStage?: LexicalTokenStage;
  /** توحيد همزة الوصل والألف الممدودة العثمانية. الافتراضي: true */
  normalizeAlifs?: boolean;
}

export interface SameLexicalLemmaOptions {
  firstStage?: LexicalTokenStage;
  secondStage?: LexicalTokenStage;
}

/**
 * استخراج الأصل المعجمي الموحد للكلمة (Canonical Lexical Lemma)
 * يجمع الكلمات التي تمثل لفظاً واحداً في اللغة العربية تحت أصل معجمي واحد موحد:
 * 1. يوحد كافة تصاريف وسوابق لفظ الجلالة (الله، والله، بالله، تالله، لله، ولله، فلله، فالله، وبالله، فبالله، ابالله، وتالله) تحت "الله"
 * 2. يوحد سوابق العطف (الواو، الفاء) مع صيانة الكلمات الأصيلة
 * 3. يوحد الأسماء الموصولة وأسماء الإشارة والضمائر والأدوات ضمن قوائم مغلقة منضبطة
 */
export function toCanonicalLexicalLemma(rawWord: string, options?: CanonicalLemmaOptions): string {
  if (!rawWord) return '';
  const trimmed = rawWord.trim();
  if (!trimmed) return '';

  // العقد البرمجي: لا يُسمح بإعادة تطبيع مفتاح L5 محسوب مسبقاً
  if (options?.inputStage === 'l5') {
    return trimmed;
  }

  const treatAsUnvocalizedL3 = options?.inputStage === 'l3';
  const normalizeAlifs = options?.normalizeAlifs ?? true;

  // 0. حفظ الدلالات التشكيلية اللازمة لتمييز التصادمات المعجمية قبل إزالة الحركات
  const rawStrippedControl = trimmed.replace(/[\uFEFF\u200B-\u200D\u06D6-\u06E9\u06EB\u06ED\u0640]/g, '');
  const hasVocalization = !treatAsUnvocalizedL3 && /[\u064B-\u065F\u0670\u06EA\u06EC]/.test(rawStrippedControl);
  const hasTanweenFath = !treatAsUnvocalizedL3 && /[\u064B\u0657]/.test(rawStrippedControl);

  // تجنب إعادة استدعاء cleanQuranicWord على نص مُنظَّف مسبقاً (حروف عربية قياسية خالصة)
  // لمنع فقدان الهمزة الأصلية في مثل: جزءا، سوءا، ردءا، رءا، رءاه...
  const isAlreadyCleaned = /^[\u0621-\u064A\u0671]+$/.test(trimmed) && trimmed !== 'فى';
  const w = isAlreadyCleaned ? trimmed : cleanQuranicWord(trimmed, { normalizeAlifs });
  if (!w || w.length < 2) return w;

  // توحيد الألف والياء فقط للقواعد التي لا تنشئ تصادماً معجمياً (لفظ الجلالة، الموصولات، الإشارة)
  const wNorm = w.replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي');

  // 1. لفظ الجلالة الشريف وكافة متعلقاته وسوابقه العاطفة وحروف الجر والقسم
  if (
    wNorm === 'الله' || wNorm === 'والله' || wNorm === 'بالله' || wNorm === 'تالله' ||
    wNorm === 'لله' || wNorm === 'ولله' || wNorm === 'فلله' || wNorm === 'فالله' ||
    wNorm === 'وبالله' || wNorm === 'فبالله' || wNorm === 'ابالله' || wNorm === 'وتالله'
  ) {
    return 'الله';
  }
  if (wNorm === 'اللهم' || wNorm === 'واللهم') {
    return 'اللهم';
  }

  // 2. الأسماء الموصولة وأسماء الإشارة
  if (wNorm === 'الذين' || wNorm === 'والذين' || wNorm === 'فالذين' || wNorm === 'للذين' || wNorm === 'وللذين') return 'الذين';
  if (wNorm === 'الذي' || wNorm === 'والذي' || wNorm === 'فالذي' || wNorm === 'للذي') return 'الذي';
  if (wNorm === 'التي' || wNorm === 'والتي' || wNorm === 'فالتي' || wNorm === 'للتي') return 'التي';
  if (wNorm === 'ذلك' || wNorm === 'وذلك' || wNorm === 'فذلك' || wNorm === 'كذلك' || wNorm === 'وكذلك' || wNorm === 'فكذلك') return 'ذلك';
  if (wNorm === 'هذا' || wNorm === 'وهذا' || wNorm === 'فهذا' || wNorm === 'بهذا' || wNorm === 'كهذا') return 'هذا';
  if (wNorm === 'هؤلاء' || wNorm === 'وهؤلاء' || wNorm === 'فهؤلاء') return 'هؤلاء';
  if (wNorm === 'اولئك' || wNorm === 'واولئك' || wNorm === 'فاولئك') return 'أولئك';

  // 3. الضمائر (مع حماية الفعل هَمَّ / وَهَمَّ من التحول إلى الضمير هم عند توفر التشكيل الخام)
  if (w === 'هو' || w === 'وهو' || w === 'فهو') return 'هو';
  if (wNorm === 'هي' || wNorm === 'وهي' || wNorm === 'فهي') return 'هي';
  if (w === 'هم' || w === 'وهم' || w === 'فهم') {
    if (hasVocalization) {
      const isHamVerb = /ه\u064E|م\u0651/.test(rawStrippedControl) || !/ه\u064F/.test(rawStrippedControl);
      if (isHamVerb) {
        return w === 'هم' ? 'هَمَّ' : w;
      }
    }
    return 'هم';
  }
  if (w === 'نحن' || w === 'ونحن' || w === 'فنحن') return 'نحن';

  // 4. الأدوات وحروف المعاني الشائعة (مع صيانة الهمزات والفروق الصرفية)
  if (w === 'لا' || w === 'ولا' || w === 'فلا') return 'لا';
  if (w === 'ما' || w === 'وما' || w === 'فما') return 'ما';

  // التمييز الصارم بين (إِنْ/إِنَّ) و(أَنْ/أَنَّ)، ومنع تحويل (فَانٍ) و(ءَانٍ) إلى (إن)
  if (w === 'إن' || w === 'وإن' || w === 'فإن') return 'إن';
  if (w === 'أن' || w === 'وأن' || w === 'فأن') return 'أن';
  if (w === 'ان' && hasVocalization) {
    // حالات ورش بالنقل/التسهيل الخالية من كرسي الهمزة (اِنْ/اِنَّ/ا۪ن vs اَنْ/اَنَّ)
    if (/^ا[\u06EA\u06EC]?[\u0650\u06EA]/.test(rawStrippedControl)) return 'إن';
    if (/^ا[\u06EC]?\u064E/.test(rawStrippedControl)) return 'أن';
  }

  // التمييز الصارم بين (إِذًا/وَإِذًا/فَإِذًا) المنوّنة و(إِذَا) الشرطية، وحماية (أَئِذَا) في ورش
  if (w === 'إذا' || w === 'وإذا' || w === 'فإذا') {
    return hasTanweenFath ? 'إذن' : 'إذا';
  }
  if (w === 'إذن' || w === 'وإذن' || w === 'فإذن') return 'إذن';
  if (w === 'اذا' && hasVocalization && /^ا[\u06EA\u06EC]?[\u0650\u06EA]/.test(rawStrippedControl)) {
    return hasTanweenFath ? 'إذن' : 'إذا';
  }

  if (w === 'إذ' || w === 'وإذ' || w === 'فإذ') return 'إذ';
  if (w === 'اذ' && hasVocalization && /^ا[\u06EA\u06EC]?[\u0650\u06EA]/.test(rawStrippedControl)) return 'إذ';

  if (w === 'ثم' || w === 'وثم') return 'ثم';

  // 5. صيانة تامة ومطلقة لأصول الكلمات وسائر المفردات:
  // يُمنع استخدام أي قواعد سطحية تحذف الحروف الأولى (ف، و، ب، ل) لمجرد ظهورها في بداية الكلمة؛
  // صيانةً لجذور الكلمات العربية والقرآنية الشريفة (مثل: فاكهة، فاحشة، فطرة، لطيف، باطل، وسوس، وجفت، وبال...).
  return w;
}

/**
 * فحص ما إذا كانت كلمتان متطابقتين تحت الأصل المعجمي الواحد
 */
export function isSameLexicalLemma(w1: string, w2: string, options?: SameLexicalLemmaOptions): boolean {
  if (!w1 || !w2) return false;
  const l1 = toCanonicalLexicalLemma(w1, options?.firstStage ? { inputStage: options.firstStage } : undefined);
  const l2 = toCanonicalLexicalLemma(w2, options?.secondStage ? { inputStage: options.secondStage } : undefined);
  if (l1 === l2) return true;
  return l1.replace(/ى/g, 'ي') === l2.replace(/ى/g, 'ي');
}

/**
 * Strips any leading "سورة" or "سُورَةُ" (with any diacritics/tashkeel/tatweel) from a surah name.
 * e.g., "سُورَةُ ٱلْفَاتِحَةِ" -> "ٱلْفَاتِحَةِ"
 * e.g., "سورة الفاتحة" -> "الفاتحة"
 * e.g., "سورة سورة الفاتحة" -> "الفاتحة"
 */
export function getCleanSurahName(name: string): string {
  if (!name) return '';
  let cleaned = name.trim();
  const surahPrefixRegex = /^سُ?و?رَ?ةُ?\s+/i;
  const diacriticsSurahPrefixRegex = /^س[\u064B-\u065F]*و[\u064B-\u065F\u0670]*ر[\u064B-\u065F]*[ةه][\u064B-\u065F]*\s+/;
  while (diacriticsSurahPrefixRegex.test(cleaned) || surahPrefixRegex.test(cleaned)) {
    cleaned = cleaned.replace(diacriticsSurahPrefixRegex, '').replace(surahPrefixRegex, '').trim();
  }
  return cleaned;
}

/**
 * Returns the surah title with exactly ONE "سورة" prefix.
 * e.g. "سُورَةُ ٱلْفَاتِحَةِ" -> "سورة ٱلْفَاتِحَةِ"
 * e.g. "الفاتحة" -> "سورة الفاتحة"
 * e.g. "سورة سورة الفاتحة" -> "سورة الفاتحة"
 * Guarantees never producing "سورة سورة..." anywhere in the application.
 */
export function formatSurahName(name: string): string {
  if (!name) return '';
  const clean = getCleanSurahName(name);
  if (!clean) return name.trim();
  return `سورة ${clean}`;
}

/**
 * Safely formats any numeric statistical value for UI presentation.
 * - Caps decimal precision to at most `maxDecimals` (default: 2).
 * - Avoids trailing zeros like "12.00" -> "12" or "12.30" -> "12.3", while preserving "12.34".
 * - Safely handles NaN, Infinity, -Infinity, null, undefined, or non-numeric values without throwing or rendering invalid strings.
 * - Supports an optional `%` symbol suffix.
 * - Formats whole integer counts with standard English thousand-separators ('en-US') e.g. 1,420.
 *
 * NOTE: Strictly for UI presentation; never alters underlying calculation state.
 */
export function formatStatValue(
  value: unknown,
  options?: {
    maxDecimals?: number;
    withPercent?: boolean;
    fallback?: string;
  }
): string {
  const maxDecimals = options?.maxDecimals ?? 2;
  const withPercent = options?.withPercent ?? false;
  const fallback = options?.fallback ?? '0';

  if (value === null || value === undefined || value === '') {
    return withPercent ? `${fallback}%` : fallback;
  }

  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || Number.isNaN(num)) {
    return withPercent ? `${fallback}%` : fallback;
  }

  // Handle exact 0 or -0
  if (Math.abs(num) < 1e-12) {
    return withPercent ? '0%' : '0';
  }

  // Round to maxDecimals for display
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round((num + Number.EPSILON) * factor) / factor;

  // Clean -0 if any
  const normalized = Object.is(rounded, -0) ? 0 : rounded;

  const formatted = normalized.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals
  });

  return withPercent ? `${formatted}%` : formatted;
}

/**
 * Convenience helper to format a percentage value to at most 2 decimal places.
 * If withSymbol is true (default: false), appends '%'.
 */
export function formatPercentage(value: unknown, maxDecimals: number = 2, withSymbol: boolean = false): string {
  return formatStatValue(value, { maxDecimals, withPercent: withSymbol });
}

/**
 * Convenience helper to format an occurrence count safely.
 */
export function formatCount(value: unknown, maxDecimals: number = 2): string {
  return formatStatValue(value, { maxDecimals, withPercent: false });
}

export interface DiacriticsCountResult {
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

/**
 * Extracts the 9 Quranic diacritics and vocalization marks strictly matching the project dataset pipeline.
 */
export function extractDiacritics(text: string): DiacriticsCountResult {
  const diacritics = {
    fatha: 0,
    damma: 0,
    kasra: 0,
    sukun: 0,
    tanweenFath: 0,
    tanweenDamm: 0,
    tanweenKasr: 0,
    shaddah: 0,
    maddah: 0
  };

  if (!text) {
    return { ...diacritics, total: 0 };
  }

  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x064E) diacritics.fatha++;
    else if (code === 0x064F) diacritics.damma++;
    else if (code === 0x0650) diacritics.kasra++;
    else if (code === 0x0652) diacritics.sukun++;
    else if (code === 0x064B || code === 0x0657) diacritics.tanweenFath++;
    else if (code === 0x064C || code === 0x065E) diacritics.tanweenDamm++;
    else if (code === 0x064D || code === 0x0656) diacritics.tanweenKasr++;
    else if (code === 0x0651) diacritics.shaddah++;
    else if (code === 0x0653 || code === 0x0654 || code === 0x0655 || code === 0x0670) diacritics.maddah++;
  }

  const total = Object.values(diacritics).reduce((a, b) => a + b, 0);
  return { ...diacritics, total };
}



