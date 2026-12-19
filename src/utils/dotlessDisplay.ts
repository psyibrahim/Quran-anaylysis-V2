import {
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  resolveTerminalCategory,
} from './statisticalStandardsEngine';
import { StatisticalStandardProfile } from '../types/statisticalStandards';
import { HighlightSpanInput } from '../search/highlightSpans';

/**
 * المعرّف الوحيد المعتمد لمعيار «الفئات غير المنقوطة».
 */
export const DOTLESS_STANDARD_PROFILE_ID = DOTLESS_CATEGORIES_PROFILE.id;

export interface QuranReaderDisplayPreferences {
  dotlessEnabled: boolean;
  stripTashkeel: boolean;
}

export interface QuranDisplayTransformOptions {
  /** إزالة النقاط (مرتبطة حصرياً بتفعيل معيار الفئات غير المنقوطة واختيار المستخدم) — وتُعرض النون فيها غير منقوطة دائماً حسب موقعها واتصالها */
  removeDots: boolean;
  /** إزالة التشكيل (خيار مستقل يعمل مع جميع المعايير الإحصائية) */
  stripTashkeel: boolean;
}

export const QURAN_DISPLAY_STORAGE_KEYS = {
  dotlessEnabled: 'quran_reader_dotless_enabled',
  stripTashkeel: 'quran_reader_strip_tashkeel',
} as const;

const LEGACY_DOTLESS_NOON_STORAGE_KEY = 'quran_reader_dotless_noon_mode';

export const DEFAULT_QURAN_DISPLAY_PREFS: QuranReaderDisplayPreferences = {
  dotlessEnabled: false,
  stripTashkeel: false,
};

/**
 * قراءة تفضيلات العرض من التخزين المحلي دون حفظ أي نصوص محوّلة.
 */
export function loadQuranDisplayPreferences(
  storage?: Pick<Storage, 'getItem'> | null
): QuranReaderDisplayPreferences {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) {
    return { ...DEFAULT_QURAN_DISPLAY_PREFS };
  }

  try {
    const rawDotless = target.getItem(QURAN_DISPLAY_STORAGE_KEYS.dotlessEnabled);
    const rawTashkeel = target.getItem(QURAN_DISPLAY_STORAGE_KEYS.stripTashkeel);

    return {
      dotlessEnabled: rawDotless === 'true',
      stripTashkeel: rawTashkeel === 'true',
    };
  } catch {
    return { ...DEFAULT_QURAN_DISPLAY_PREFS };
  }
}

/**
 * حفظ تفضيلات العرض البصري فقط (أعلام منطقية/اختيارات) في التخزين المحلي.
 * يزيل أيضاً المفتاح القديم لخيار تنقيط النون إن وُجد.
 */
export function saveQuranDisplayPreferences(
  prefs: QuranReaderDisplayPreferences,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;

  try {
    target.setItem(
      QURAN_DISPLAY_STORAGE_KEYS.dotlessEnabled,
      prefs.dotlessEnabled ? 'true' : 'false'
    );
    target.setItem(
      QURAN_DISPLAY_STORAGE_KEYS.stripTashkeel,
      prefs.stripTashkeel ? 'true' : 'false'
    );
    if ('removeItem' in target && typeof (target as Storage).removeItem === 'function') {
      (target as Storage).removeItem(LEGACY_DOTLESS_NOON_STORAGE_KEY);
    }
  } catch {
    // تجاهل أخطاء التخزين المقيد بأمان
  }
}

/**
 * علامات الضبط العثمانية الصغرى (الياء الصغرى السفلية/العلوية) التي ليست حروفاً أساسية
 * ولا يُمسّ بها عند التحويل البصري للنص القرآني.
 */
const UTHMANI_SMALL_CONTROL_MARKS = new Set(['\u06E6', '\u06E7']);

/**
 * التحقق الحصري مما إذا كان المعيار الإحصائي النشط حالياً هو معيار الفئات غير المنقوطة.
 */
export function isDotlessCategoriesStandardActive(
  profile?: StatisticalStandardProfile | null
): boolean {
  return Boolean(profile && profile.id === DOTLESS_STANDARD_PROFILE_ID);
}

/**
 * حساب خيارات العرض الفعلية المشتقة من المعيار النشط وتفضيلات المستخدم.
 */
export function resolveEffectiveDisplayOptions(
  activeProfile: StatisticalStandardProfile | null | undefined,
  prefs: QuranReaderDisplayPreferences
): QuranDisplayTransformOptions {
  const dotlessStandardActive = isDotlessCategoriesStandardActive(activeProfile);
  const removeDots = dotlessStandardActive && prefs.dotlessEnabled;
  return {
    removeDots,
    stripTashkeel: prefs.stripTashkeel,
  };
}

/**
 * بناء خريطة التحويل البصري غير المنقوط مباشرة من خريطة معيار «الفئات غير المنقوطة»
 * المعتمد في المشروع (DOTLESS_CATEGORIES_PROFILE) دون إنشاء خريطة موازية.
 */
const DOTLESS_VISUAL_CHAR_MAP: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  const dotlessRules = DOTLESS_CATEGORIES_PROFILE.mappingRules;

  for (const [grapheme, dotlessRule] of Object.entries(dotlessRules)) {
    if (!grapheme || grapheme.length !== 1) continue;
    if (UTHMANI_SMALL_CONTROL_MARKS.has(grapheme)) continue;
    if (dotlessRule.action === 'contextual' || dotlessRule.action === 'exclude') continue;

    const resolvedBaseline = resolveTerminalCategory(grapheme, BASELINE_STANDARD_PROFILE);
    const resolved = resolveTerminalCategory(grapheme, DOTLESS_CATEGORIES_PROFILE);
    if (resolvedBaseline.terminalCategoryId === resolved.terminalCategoryId) {
      continue;
    }

    const targetSymbol = resolved.terminalCategory?.symbol;
    if (!targetSymbol || targetSymbol === grapheme) continue;

    if (grapheme === '\u0626') {
      // الياء المهموزة: إزالة النقط والهمزة مع الإبقاء على كرسي الياء غير المنقوط (ى) دون حقن U+0654
      map.set(grapheme, '\u0649');
    } else if (grapheme === '\u0624') {
      // الواو المهموزة: إزالة الهمزة مع الإبقاء على الواو الأساسية (و)
      map.set(grapheme, '\u0648');
    } else {
      map.set(grapheme, targetSymbol);
    }
  }

  // توحيد جميع حوامل الألف المهموزة وألف الوصل إلى الألف الأساسية (ا) في العرض غير المنقوط فقط
  map.set('\u0623', '\u0627');
  map.set('\u0625', '\u0627');
  map.set('\u0622', '\u0627');
  map.set('\u0671', '\u0627');
  map.set('\u0624', '\u0648');
  map.set('\u0626', '\u0649');

  return map;
})();

export function getDefaultHideTashkeelForStandard(
  profile?: StatisticalStandardProfile | null
): boolean {
  return isDotlessCategoriesStandardActive(profile);
}

/**
 * تنسيق عرض النص القرآني داخل مختبر المعايير عبر نفس محرك التحويل البصري الموحّد
 * دون المساس بالنص الأصلي أو الحسابات الإحصائية.
 */
export function formatLabQuranDisplayText(
  rawText: string,
  hideTashkeel: boolean
): string {
  if (!rawText || !hideTashkeel) return rawText;
  return transformQuranTextForDisplay(rawText, {
    removeDots: false,
    stripTashkeel: true,
  }).text;
}

/**
 * المحارف الواجب إزالتها أو تجريدها من علامات الضبط عند تفعيل «بدون تشكيل» (النص القرآني المجرّد)،
 * بناءً على الجرد الشامل لمصدري حفص (quranCorpus.json) وورش (quranCorpus_madani.json):
 *
 * أ) علامات الضبط والتوجيه الصوتي والقرائي المزالة (REMOVABLE_DISPLAY_MARKS):
 * 1) الحركات التقليدية والتنوين والشدة والسكون وضبط ورش الحركي وعلامتا الهمزة المركبتان:
 *    U+064B..U+065F (ً ٌ ٍ َ ُ ِ ّ ْ ٓ ٔ ٕ ٖ ٗ ٞ)
 *    - تُحذف الكشيدة (U+0640) فقط إذا تبعتها مباشرةً (مفردة أو مزدوجة) علامة U+0654 أو U+0655 أو U+06E7.
 *    - تُحفظ الكشيدة (U+0640) في سائر المواضع التي لا تتبعها إحدى هذه العلامات.
 * 2) الألف الخنجرية وعلامة المد العلوية الصغيرة:
 *    U+0670 (ٰ)، U+06E4 (ۤ)
 * 3) الأصفار والسكون المصحفي (رأس الخاء):
 *    U+06DF (۟)، U+06E0 (۠)، U+06E1 (ۡ)
 * 4) علامات التجويد والضبط الصوتي الصغيرة فوق/تحت/بعد الحروف:
 *    U+06E2 (ۢ الميم الصغيرة العلوية)، U+06E3 (ۣ السين السفلية)،
 *    U+06E5 (ۥ الواو الصغيرة / صلة الهاء وميم الجمع)،
 *    U+06E6 (ۦ الياء الصغيرة)، U+06E7 (ۧ الياء الصغيرة العلوية في ورش)،
 *    U+06E8 (ۨ النون الصغيرة العلوية)،
 *    U+06EA (۪ الإمالة/نقل ورش)، U+06EB (۫ الإشمام)، U+06EC (۬ التسهيل/وصل ورش)،
 *    U+06ED (ۭ الميم الصغيرة السفلية)
 * 5) علامات الوقف والمواضع المصحفية (سلوك معتمد مسبقاً في العرض المجرّد):
 *    U+06D6 (ۖ صلى)، U+06D7 (ۗ قلى)، U+06D8 (ۘ مـ)، U+06D9 (ۙ لا)،
 *    U+06DA (ۚ ج)، U+06DB (ۛ تعانق)، U+06DC (ۜ سكت/سين علوية)،
 *    U+06DE (۞ الحزب)، U+06E9 (۩ السجدة)
 *
 * ب) إزالة علامة الوصل المضافة فوق الألف مع الحفاظ على حرف الألف الأصلي:
 *    U+0671 (ٱ ألف الوصل) ← U+0627 (ا ألف مجردة) — تحويل 1:1 يحفظ إحداثيات UTF-16.
 *
 * ج) يُحفظ صراحةً دون حذف أو تحويل لأنها عناصر بنية الكلمة أو حروفها أو تحكم غير مرئي:
 * - الحروف الأبجدية الأصلية (U+0627..U+063A, U+0641..U+064A, U+06D2 ے)
 * - الهمزة المستقلة (U+0621 ء) والحوامل المهموزة (أ إ ؤ ئ آ) دون تحويل
 * - الكشيدة المستقلة غير المرتبطة بعلامة U+0654 أو U+0655 أو U+06E7 (مثل لِّـجِبْرِيلَ و إِبْرَٰهِـيمَ و اُ۬لَٰـنَ)
 * - محرف اتجاه الكتابة غير المرئي U+200F (RLM)
 */
const REMOVABLE_DISPLAY_MARKS = new Set<number>([
  0x064b, 0x064c, 0x064d, 0x064e, 0x064f, 0x0650, 0x0651, 0x0652, 0x0653,
  0x0654, 0x0655,
  0x0656, 0x0657, 0x0658, 0x0659, 0x065a, 0x065b, 0x065c, 0x065d, 0x065e, 0x065f,
  0x0670,
  0x06d6, 0x06d7, 0x06d8, 0x06d9, 0x06da, 0x06db, 0x06dc,
  0x06de, 0x06df, 0x06e0, 0x06e1,
  0x06e2, 0x06e3, 0x06e4,
  0x06e5, 0x06e6, 0x06e7, 0x06e8,
  0x06e9, 0x06ea, 0x06eb, 0x06ec, 0x06ed,
]);

export function isRemovableTashkeelChar(char: string): boolean {
  if (!char) return false;
  return REMOVABLE_DISPLAY_MARKS.has(char.charCodeAt(0));
}

/**
 * يتحقق مما إذا كانت الكشيدة (U+0640) — مفردة أو ضمن سلسلة كشيدات متتالية —
 * مرتبطة مباشرةً بعلامة ضبطية مركبة تُحذف (U+0654 أو U+0655 أو U+06E7) كي تُحذف معها
 * دون ترك امتداد بصري معلّق، مع إبقاء الكشيدات الأخرى دون مساس.
 */
function isKashidaAttachedToRemovableHamza(rawText: string, index: number): boolean {
  if (rawText.charCodeAt(index) !== 0x0640) return false;
  let j = index + 1;
  while (j < rawText.length && rawText.charCodeAt(j) === 0x0640) {
    j++;
  }
  if (j >= rawText.length) return false;
  const nextCode = rawText.charCodeAt(j);
  return nextCode === 0x0654 || nextCode === 0x0655 || nextCode === 0x06e7;
}

/**
 * يتحقق مما إذا كانت الكشيدة (U+0640) مرتبطة مباشرةً بعلامتي الهمزة المركبتين فقط (U+0654 أو U+0655)
 * لإزالتها معهما عند تفعيل العرض غير المنقوط دون المساس بعلامة U+06E7.
 */
function isKashidaAttachedToCombiningHamzaOnly(rawText: string, index: number): boolean {
  if (rawText.charCodeAt(index) !== 0x0640) return false;
  let j = index + 1;
  while (j < rawText.length && rawText.charCodeAt(j) === 0x0640) {
    j++;
  }
  if (j >= rawText.length) return false;
  const nextCode = rawText.charCodeAt(j);
  return nextCode === 0x0654 || nextCode === 0x0655;
}

/**
 * علامات تُتخطى أثناء فحص اتصال النون بالحرف التالي داخل الكلمة الواحدة.
 */
function isSkippedMarkForJoining(char: string): boolean {
  if (!char) return false;
  const code = char.charCodeAt(0);
  return (
    (code >= 0x064b && code <= 0x065f) ||
    code === 0x0670 ||
    (code >= 0x0610 && code <= 0x061a) ||
    (code >= 0x06d6 && code <= 0x06ed) ||
    (code >= 0x200b && code <= 0x200f) ||
    code === 0xfeff
  );
}

/**
 * فحص ما إذا كان المحرف يقبل الاتصال من جهة اليمين (أي يتصل بحرف النون الذي يسبقه).
 * تشمل جميع الحروف العربية الأصلية والتطويل (باستثناء الهمزة الصريحة ء U+0621).
 */
function isRightJoiningArabicLetter(char: string): boolean {
  if (!char) return false;
  const code = char.charCodeAt(0);
  if (code >= 0x0622 && code <= 0x064a) return true;
  if (
    code === 0x066e ||
    code === 0x066f ||
    code === 0x0671 ||
    code === 0x06a1 ||
    code === 0x06ba ||
    code === 0x06d2 ||
    code === 0x06ce
  ) {
    return true;
  }
  return false;
}

/**
 * تحديد الشكل البصري المتصل لحرف النون بدون نقطة (استثناء عرض خاص بالنون فقط):
 * - في المواضع الابتدائية والوسطية (المتصلة بما بعدها يساراً): نستخدم النبرة غير المنقوطة ٮ (U+066E)
 *   لضمان اتصالها الخطي الكامل بالحروف المجاورة وحمل التشكيل دون تشويه.
 * - في المواضع النهائية والمنفردة: نستخدم النون غير المنقوطة ں (U+06BA) للحفاظ على صورة النون
 *   العميقة المتصلة بما قبلها أو المنفردة في آخر الكلمة.
 */
export function resolveDotlessNoonGlyph(rawText: string, index: number): string {
  for (let j = index + 1; j < rawText.length; j++) {
    const nextChar = rawText[j];
    if (isSkippedMarkForJoining(nextChar)) continue;
    return isRightJoiningArabicLetter(nextChar) ? '\u066E' : '\u06BA';
  }
  return '\u06BA';
}

export interface DotlessDisplayTransformResult {
  text: string;
  mapSpan: (span: HighlightSpanInput) => HighlightSpanInput;
}

/**
 * دالة التحويل البصري الموحّدة في مسار واحد (Single-Pass) انطلاقاً من النص القرآني الأصلي:
 * - تضمن عدم تراكم التحويلات نهائياً.
 * - تحفظ خريطة إزاحة UTF-16 دقيقة لبقاء تظليل البحث مطابقاً في جميع التوليفات.
 */
export function transformQuranTextForDisplay(
  rawText: string,
  options: QuranDisplayTransformOptions
): DotlessDisplayTransformResult {
  if (!rawText || (!options.removeDots && !options.stripTashkeel)) {
    return {
      text: rawText,
      mapSpan: (span) => span,
    };
  }

  let output = '';
  const sourceToDisplayOffset = new Int32Array(rawText.length + 1);
  let hasChanged = false;
  let hasEmittedContent = false;
  let removedSinceLastEmit = false;

  for (let i = 0; i < rawText.length; i++) {
    sourceToDisplayOffset[i] = output.length;
    const ch = rawText[i];

    if (options.stripTashkeel) {
      if (isRemovableTashkeelChar(ch) || isKashidaAttachedToRemovableHamza(rawText, i)) {
        hasChanged = true;
        removedSinceLastEmit = true;
        continue;
      }

      // تجريد علامة الوصل المضافة فوق الألف (ٱ U+0671 ← ا U+0627) دون حذف حرف الألف نفسه
      if (ch === '\u0671') {
        output += '\u0627';
        hasChanged = true;
        hasEmittedContent = true;
        removedSinceLastEmit = false;
        continue;
      }

      if (ch === ' ') {
        let onlyRemovableOrSpacesAhead = true;
        let hasRemovableAhead = false;
        for (let j = i + 1; j < rawText.length; j++) {
          const next = rawText[j];
          if (next === ' ') continue;
          if (isRemovableTashkeelChar(next)) {
            hasRemovableAhead = true;
            continue;
          }
          onlyRemovableOrSpacesAhead = false;
          break;
        }

        const isLeadingRedundant = !hasEmittedContent && removedSinceLastEmit;
        const isDuplicateBetweenRemoved = output.endsWith(' ') && removedSinceLastEmit;
        const isTrailingBeforeRemoved = onlyRemovableOrSpacesAhead && hasRemovableAhead;

        if (isLeadingRedundant || isDuplicateBetweenRemoved || isTrailingBeforeRemoved) {
          hasChanged = true;
          continue;
        }
      }
    }

    if (options.removeDots) {
      // في العرض غير المنقوط فقط: حذف الهمزة المفردة وعلامتي الهمزة المركبتين والكشيدات المرتبطة بهما
      // مع بقاء الحروف الأساسية (و / ى / ا) دون تغيير وضع «بلا تشكيل» وحده أو U+06E7.
      if (
        ch === '\u0621' ||
        ch === '\u0654' ||
        ch === '\u0655' ||
        isKashidaAttachedToCombiningHamzaOnly(rawText, i)
      ) {
        hasChanged = true;
        removedSinceLastEmit = true;
        continue;
      }

      if (ch === '\u0646') {
        output += resolveDotlessNoonGlyph(rawText, i);
        hasChanged = true;
        hasEmittedContent = true;
        removedSinceLastEmit = false;
        continue;
      }

      const replacement = DOTLESS_VISUAL_CHAR_MAP.get(ch);
      if (replacement !== undefined) {
        output += replacement;
        if (replacement !== ch) {
          hasChanged = true;
        }
        hasEmittedContent = true;
        removedSinceLastEmit = false;
        continue;
      }
    }

    output += ch;
    if (ch !== ' ' && ch !== '\uFEFF' && ch !== '\u200F') {
      hasEmittedContent = true;
      removedSinceLastEmit = false;
    }
  }
  sourceToDisplayOffset[rawText.length] = output.length;

  if (!hasChanged) {
    return {
      text: rawText,
      mapSpan: (span) => span,
    };
  }

  return {
    text: output,
    mapSpan: (span: HighlightSpanInput): HighlightSpanInput => {
      const clampedStart = Math.max(0, Math.min(Math.floor(span.rawStart), rawText.length));
      const clampedEnd = Math.max(
        clampedStart,
        Math.min(Math.floor(span.rawEnd), rawText.length)
      );
      const mappedStart = sourceToDisplayOffset[clampedStart];
      const mappedEnd = sourceToDisplayOffset[clampedEnd];

      // عند تجريد علامات الضبط (مثل U+0655 في ورش 2:60)، قد يمتد النطاق الخام إلى محرف
      // لاحق غير مشارك في التطابق (مثل U+06E7 عبر extendLastSpanEnd). نمنع انزلاق التظليل
      // إلى المحارف الصغيرة الملحقة وحدها إذا بدأ النطاق بعلامة محذوفة ولم يبقَ أي حرف أساسي.
      if (
        options.stripTashkeel &&
        mappedEnd > mappedStart &&
        clampedStart < clampedEnd &&
        (isRemovableTashkeelChar(rawText[clampedStart]) ||
          isKashidaAttachedToRemovableHamza(rawText, clampedStart))
      ) {
        let hasNonAnnotationSurvivor = false;
        for (let i = clampedStart; i < clampedEnd; i++) {
          const ch = rawText[i];
          if (ch === ' ') continue;
          if (isRemovableTashkeelChar(ch) || isKashidaAttachedToRemovableHamza(rawText, i)) {
            continue;
          }
          const code = ch.charCodeAt(0);
          if (code >= 0x06e5 && code <= 0x06e8) {
            continue;
          }
          hasNonAnnotationSurvivor = true;
          break;
        }
        if (!hasNonAnnotationSurvivor) {
          return {
            ...span,
            rawStart: mappedStart,
            rawEnd: mappedStart,
          };
        }
      }

      if (mappedStart === span.rawStart && mappedEnd === span.rawEnd) {
        return span;
      }
      return {
        ...span,
        rawStart: mappedStart,
        rawEnd: mappedEnd,
      };
    },
  };
}

/**
 * تحويل بصري مؤقت من النص القرآني الأصلي إلى نص غير منقوط مع إزالة نقاط النون سياقياً دائماً.
 */
export function transformQuranTextToDotlessDisplay(
  rawText: string
): DotlessDisplayTransformResult {
  return transformQuranTextForDisplay(rawText, {
    removeDots: true,
    stripTashkeel: false,
  });
}

/**
 * إرجاع النص القرآني المحوّل بصرياً إلى الرسم غير المنقوط دون تعديل المصدر الأصلي.
 */
export function toDotlessQuranText(rawText: string): string {
  return transformQuranTextToDotlessDisplay(rawText).text;
}
