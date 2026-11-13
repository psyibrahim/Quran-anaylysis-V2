import {
  ColorPaletteItem,
  WordHighlightRange,
  DEFAULT_COLOR_PALETTE,
  UnifiedHighlightRole,
  UNIFIED_COLOR_IDS
} from '../types/mutashabihat';

/**
 * تعبير نمطي دقيق للحروف العربية المعجمية (الهجائية) الأساسية
 * يشمل الحروف الأساسية (أ-ي)، وهمزات الرسم العثماني وحروف ورش
 * لا يشمل علامات التشكيل، ولا يشمل الألف الخنجرية U+0670 (لأنها علامة تشكيل وليست حرفاً مستقلاً)
 * ولا يشمل علامات الوقف المنفصلة (ۖ، ۗ، ۚ، ۘ، ۙ، ۛ، ۜ، ۞، ۩)
 */
export const ARABIC_LETTER_REGEX = /[\u0621-\u063A\u0641-\u064A\u0671\u06D2\u0620\u066E\u066F]/;

/**
 * التحقق مما إذا كان المقطع القرآني يمثل كلمة معجمية حقيقية أم علامة وقف/رمزاً منفرداً/تشكيلاً منفرداً
 */
export function isQuranicWord(token: string): boolean {
  if (!token) return false;
  return ARABIC_LETTER_REGEX.test(token);
}

/**
 * تمثيل الرمز القرآني المعروض في الواجهة
 * - إذا كان isWord=true: فهو كلمة قابلة للتحديد والتلوين ولها wordIndex مستقل (0, 1, 2...)
 * - إذا كان isWord=false: فهو علامة وقف أو رمز قرآني مستقل، يحتفظ بموضعه الأصلي في النص ولا يُعد كلمة ولا يُلوَّن منفرداً
 */
export interface VerseDisplayToken {
  text: string;
  isWord: boolean;
  wordIndex: number; // 0-indexed للكلمات الحقيقية، و -1 لعلامات الوقف والرموز
  separatorAfter: string; // الفاصل النصي الأصلي بعد هذا العنصر (' ' أو '')
}

/**
 * تحليل وتقسيم نص الآية العثمانية إلى وحدات عرض دقيقة
 * تحفظ 100% من الرسم الأصلي ومواضع علامات الوقف والرموز دون تغيير أو حذف
 * تفصل رمز السجدة ۩ (U+06E9) حتى وإن كان ملتصقاً بالكلمة (مثل مواضع ورش الـ 14)
 * وتحتفظ بالفاصل النصي الأصلي الدقيق (separatorAfter) لضمان إعادة التركيب الحرفي التام
 */
export function parseVerseTokens(textUthmani: string): VerseDisplayToken[] {
  if (!textUthmani || typeof textUthmani !== 'string') return [];

  const tokens: VerseDisplayToken[] = [];
  let currentWordIdx = 0;

  // استخراج المقاطع المفصولة بمسافات مع الاحتفاظ بالمسافات الأصلية اللاحقة لكل مقطع
  const chunkRegex = /([^ ]+)( *)/g;
  let match: RegExpExecArray | null;

  while ((match = chunkRegex.exec(textUthmani)) !== null) {
    const raw = match[1];
    const trailingSpace = match[2];

    // إذا كان المقطع يحتوي على رمز السجدة ۩ ملتصقاً (مثل يَسْجُدُونَۖ۩ في ورش)
    if (raw.includes('\u06E9')) {
      // نفصل رمز السجدة ۩ كرمز مستقل ونحتفظ بالكلمة المتبقية
      const parts = raw.split(/(\u06E9)/).filter(Boolean);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const isWord = isQuranicWord(p);
        const wordIndex = isWord ? currentWordIdx++ : -1;
        // إذا كان الجزء الأخير من هذا المقطع، يأخذ الفاصل الأصلي للمقطع (trailingSpace)
        // أما الأجزاء الداخلية الملتصقة فيكون فاصلها النصي فارغاً '' للحفاظ على الالتصاق التام
        const separatorAfter = (i === parts.length - 1) ? trailingSpace : '';
        tokens.push({
          text: p,
          isWord,
          wordIndex,
          separatorAfter
        });
      }
    } else {
      const isWord = isQuranicWord(raw);
      const wordIndex = isWord ? currentWordIdx++ : -1;
      tokens.push({
        text: raw,
        isWord,
        wordIndex,
        separatorAfter: trailingSpace
      });
    }
  }

  return tokens;
}

/**
 * استخراج الكلمات القرآنية الحقيقية فقط (دون علامات الوقف المستقلة)
 * مع المحافظة التامة على حروفها وتشكيلها ورسمها العثماني الأصلي
 */
export function getUthmaniWords(textUthmani: string): string[] {
  return parseVerseTokens(textUthmani)
    .filter(t => t.isWord)
    .map(t => t.text);
}

/**
 * البحث عن نطاق التلوين الذي تنتمي إليه كلمة معينة بفهرسها المعجمي
 */
export function findRangeForWord(
  ranges: WordHighlightRange[] | undefined,
  wordIndex: number
): WordHighlightRange | undefined {
  if (!ranges || ranges.length === 0 || wordIndex < 0) return undefined;
  return ranges.find(r => wordIndex >= r.startIndex && wordIndex <= r.endIndex);
}

/**
 * التحقق من صحة النطاقات وترتيبها وضبط حدودها، وحل أي تداخلات بحيث تكون فترات منفصلة تماماً
 * قاعدة الحل: النطاق الأحدث أو المحدد يمتلك الفهرس، وتُدمج النطاقات المتجاورة ذات اللون الواحد
 */
export function sanitizeRanges(
  ranges: WordHighlightRange[] | undefined,
  totalWords: number
): WordHighlightRange[] {
  if (!ranges || !Array.isArray(ranges) || totalWords <= 0) return [];

  // مصفوفة تعيين الكلمات: لكل كلمة رقم نطاق محدد (أو null)
  const wordAssignments: Array<WordHighlightRange | null> = new Array(totalWords).fill(null);

  // نمر على النطاقات بالترتيب
  for (const r of ranges) {
    if (
      !r ||
      typeof r.startIndex !== 'number' ||
      typeof r.endIndex !== 'number' ||
      !r.colorId ||
      r.startIndex < 0 ||
      r.endIndex < r.startIndex ||
      r.startIndex >= totalWords
    ) {
      continue;
    }

    const start = Math.max(0, Math.min(r.startIndex, totalWords - 1));
    const end = Math.max(start, Math.min(r.endIndex, totalWords - 1));

    for (let w = start; w <= end; w++) {
      wordAssignments[w] = {
        ...r,
        startIndex: start,
        endIndex: end,
        indexedBy: 'word'
      };
    }
  }

  // إعادة بناء النطاقات كفترات متصلة نقية خالية من التداخل
  const result: WordHighlightRange[] = [];
  let currentRange: WordHighlightRange | null = null;

  for (let w = 0; w < totalWords; w++) {
    const item = wordAssignments[w];

    if (!item) {
      if (currentRange) {
        result.push(currentRange);
        currentRange = null;
      }
      continue;
    }

    if (!currentRange) {
      currentRange = {
        id: item.id || `rng_${w}`,
        colorId: item.colorId,
        startIndex: w,
        endIndex: w,
        note: item.note,
        indexedBy: 'word',
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      };
    } else {
      // ندمج فقط إذا كان ينتمي لنفس النطاق الأصلي أو نفس اللون والملاحظة في مسار مستمر
      if (currentRange.id === item.id && currentRange.colorId === item.colorId) {
        currentRange.endIndex = w;
      } else {
        result.push(currentRange);
        currentRange = {
          id: item.id || `rng_${w}`,
          colorId: item.colorId,
          startIndex: w,
          endIndex: w,
          note: item.note,
          indexedBy: 'word',
          createdAt: item.createdAt,
          updatedAt: item.updatedAt
        };
      }
    }
  }

  if (currentRange) {
    result.push(currentRange);
  }

  return result;
}

/**
 * تطبيق نطاق تلوين جديد وحل أي تداخلات مع النطاقات السابقة بدقة
 */
export function applyHighlightRange(
  existingRanges: WordHighlightRange[] | undefined,
  newRange: WordHighlightRange,
  totalWords: number
): WordHighlightRange[] {
  if (totalWords <= 0) return [];
  const start = Math.max(0, Math.min(newRange.startIndex, newRange.endIndex));
  const end = Math.min(totalWords - 1, Math.max(newRange.startIndex, newRange.endIndex));

  const cleanNew: WordHighlightRange = {
    ...newRange,
    startIndex: start,
    endIndex: end,
    indexedBy: 'word'
  };

  const combined = [...(existingRanges || []), cleanNew];
  return sanitizeRanges(combined, totalWords);
}

/**
 * إزالة التلوين من نطاق محدد من الكلمات (كلمة مفردة أو مقطع متصل)
 */
export function removeHighlightRange(
  existingRanges: WordHighlightRange[] | undefined,
  start: number,
  end: number,
  totalWords: number
): WordHighlightRange[] {
  if (!existingRanges || existingRanges.length === 0 || totalWords <= 0) return [];
  const minIdx = Math.max(0, Math.min(start, end));
  const maxIdx = Math.min(totalWords - 1, Math.max(start, end));

  // تفريغ الفهرس في مصفوفة الكلمات
  const wordAssignments: Array<WordHighlightRange | null> = new Array(totalWords).fill(null);
  for (const r of existingRanges) {
    const s = Math.max(0, r.startIndex);
    const e = Math.min(totalWords - 1, r.endIndex);
    for (let w = s; w <= e; w++) {
      wordAssignments[w] = r;
    }
  }

  // حذف التعيين في النطاق المطلوب
  for (let w = minIdx; w <= maxIdx; w++) {
    wordAssignments[w] = null;
  }

  // إعادة التجميع
  const result: WordHighlightRange[] = [];
  let currentRange: WordHighlightRange | null = null;

  for (let w = 0; w < totalWords; w++) {
    const item = wordAssignments[w];
    if (!item) {
      if (currentRange) {
        result.push(currentRange);
        currentRange = null;
      }
      continue;
    }

    if (!currentRange) {
      currentRange = {
        id: `rng_${w}_${Math.random().toString(36).substring(2, 6)}`,
        colorId: item.colorId,
        startIndex: w,
        endIndex: w,
        note: item.note,
        indexedBy: 'word',
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      };
    } else {
      if (currentRange.colorId === item.colorId && currentRange.note === item.note) {
        currentRange.endIndex = w;
      } else {
        result.push(currentRange);
        currentRange = {
          id: `rng_${w}_${Math.random().toString(36).substring(2, 6)}`,
          colorId: item.colorId,
          startIndex: w,
          endIndex: w,
          note: item.note,
          indexedBy: 'word',
          createdAt: item.createdAt,
          updatedAt: item.updatedAt
        };
      }
    }
  }

  if (currentRange) {
    result.push(currentRange);
  }

  return result;
}

/**
 * ترحيل النطاقات القديمة التي كانت مفهرسة بالمسافات البيضاء الخام في الإصدارات السابقة
 * يحافظ على سلامة بيانات المستخدم ويصحح إزاحة علامات الوقف
 */
export function migrateLegacyRanges(
  ranges: WordHighlightRange[] | undefined,
  textUthmani: string
): WordHighlightRange[] {
  if (!ranges || !Array.isArray(ranges) || ranges.length === 0 || !textUthmani) return [];

  // إذا كانت جميع النطاقات موسومة بالفعل بـ indexedBy === 'word'، فلا داعي للترحيل
  const allMigrated = ranges.every(r => r.indexedBy === 'word');
  const tokens = parseVerseTokens(textUthmani);
  const totalWords = tokens.filter(t => t.isWord).length;

  if (totalWords === 0) return [];
  if (allMigrated) {
    return sanitizeRanges(ranges, totalWords);
  }

  // خريطة تحويل الفهرس الخام (whitespace token index) إلى فهرس الكلمة الحقيقية
  // rawIndex -> wordIndex
  const rawParts = textUthmani.trim().split(/\s+/).filter(Boolean);
  const rawToWordMap: Array<number | null> = [];

  let currentWord = 0;
  for (let i = 0; i < rawParts.length; i++) {
    if (isQuranicWord(rawParts[i])) {
      rawToWordMap[i] = currentWord++;
    } else {
      rawToWordMap[i] = null; // علامة وقف مستقلة
    }
  }

  const migrated: WordHighlightRange[] = [];

  for (const r of ranges) {
    if (r.indexedBy === 'word') {
      migrated.push(r);
      continue;
    }

    // فحص ما إذا كان النطاق القديم يعتمد على الفهرسة الخام
    const rawStart = r.startIndex;
    const rawEnd = r.endIndex;

    // إيجاد أقرب كلمة حقيقية تبدأ من أو بعد rawStart
    let mappedStart: number | null = null;
    for (let i = rawStart; i <= rawEnd && i < rawToWordMap.length; i++) {
      if (rawToWordMap[i] !== null) {
        mappedStart = rawToWordMap[i];
        break;
      }
    }

    // إيجاد أقرب كلمة حقيقية تنتهي عند أو قبل rawEnd
    let mappedEnd: number | null = null;
    for (let i = Math.min(rawEnd, rawToWordMap.length - 1); i >= rawStart; i--) {
      if (rawToWordMap[i] !== null) {
        mappedEnd = rawToWordMap[i];
        break;
      }
    }

    // إذا وجدنا نطاق كلمات حقيقية متوافق: نرحله بدقة
    if (mappedStart !== null && mappedEnd !== null && mappedStart <= mappedEnd) {
      migrated.push({
        ...r,
        startIndex: mappedStart,
        endIndex: mappedEnd,
        indexedBy: 'word'
      });
    }
    // ملاحظة منهجية صارمة: إذا كان النطاق القديم يشير إلى علامة وقف فقط (mappedStart === null أو mappedEnd === null)،
    // يتم إسقاطه تماماً ولا يتم تحويله إطلاقاً إلى أي كلمة مجاورة أو كلمة أخرى لمنع فساد التلوين.
  }

  return sanitizeRanges(migrated, totalWords);
}

const UNIFIED_HATCH_ANGLE = '45deg';
const UNIFIED_HATCH_STROKE_PX = '1.75px';
const UNIFIED_HATCH_PERIOD_PX = '6.5px';

export interface UnifiedVisualStyle {
  backgroundColor?: string;
  backgroundImage?: string;
}

/**
 * مصدر الحقيقة الوحيد للأنماط البصرية الثلاثة المعتمدة في الوضعين الفاتح والداكن:
 * 1. shared (الأخضر — المتشابهات): خلفية خضراء فاتحة وشفافة
 * 2. deleted (الأحمر — المحذوف): تهشير قطري أحمر واضح بزاوية 45° دون تعبئة مصمتة أو خلفية بيضاء
 * 3. added (الأزرق — الزائد): تهشير قطري أزرق واضح بالزاوية والتباعد نفسيهما
 */
export function getUnifiedHighlightStyle(
  role: UnifiedHighlightRole,
  dark: boolean
): UnifiedVisualStyle {
  if (role === 'shared') {
    return {
      backgroundColor: dark ? 'rgba(34, 197, 94, 0.17)' : 'rgba(21, 128, 61, 0.13)',
    };
  }
  if (role === 'deleted') {
    const stroke = dark ? 'rgba(248, 113, 113, 0.50)' : 'rgba(220, 38, 38, 0.48)';
    return {
      backgroundImage: `repeating-linear-gradient(${UNIFIED_HATCH_ANGLE}, ${stroke} 0px, ${stroke} ${UNIFIED_HATCH_STROKE_PX}, transparent ${UNIFIED_HATCH_STROKE_PX}, transparent ${UNIFIED_HATCH_PERIOD_PX})`,
    };
  }
  const stroke = dark ? 'rgba(96, 165, 250, 0.54)' : 'rgba(29, 78, 216, 0.48)';
  return {
    backgroundImage: `repeating-linear-gradient(${UNIFIED_HATCH_ANGLE}, ${stroke} 0px, ${stroke} ${UNIFIED_HATCH_STROKE_PX}, transparent ${UNIFIED_HATCH_STROKE_PX}, transparent ${UNIFIED_HATCH_PERIOD_PX})`,
  };
}

/**
 * التحويل الآمن لمعرّف التلوين إلى أحد المعايير البصرية الثلاثة المعتمدة فقط.
 * أي معرّف قديم غير قابل للتصنيف الآمن (مثل الإبدال/التقديم/الفاصلة/الألوان المخصصة)
 * يُرجع null ليُترك دون تمييز بصري بدلاً من اختراع لون أو تصنيف جديد.
 */
export function resolveUnifiedRoleFromColorId(
  colorId: string | undefined
): UnifiedHighlightRole | null {
  if (!colorId) return null;
  if (colorId === UNIFIED_COLOR_IDS.SHARED) return 'shared';
  if (colorId === UNIFIED_COLOR_IDS.DELETED) return 'deleted';
  if (colorId === UNIFIED_COLOR_IDS.ADDED) return 'added';
  return null;
}

/**
 * الحصول على عنصر المعيار الموحد إذا كان colorId ضمن المعايير الثلاثة المعتمدة فقط.
 * يعيد null للحالات القديمة غير المصنفة حتى لا تظهر أي ألوان قديمة في الواجهة.
 */
export function resolveColorItem(
  _palette: ColorPaletteItem[],
  colorId: string
): ColorPaletteItem | null {
  const role = resolveUnifiedRoleFromColorId(colorId);
  if (!role) return null;
  return DEFAULT_COLOR_PALETTE.find(c => c.id === colorId) || null;
}

/**
 * تحويل لون HEX إلى خلفية شفافة مناسبة تبرز النص وتمنع إجهاد العين
 */
export function getRgbaFromHex(hex: string, alpha: number): string {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  const r = parseInt(clean.substring(0, 2), 16) || 22;
  const g = parseInt(clean.substring(2, 4), 16) || 163;
  const b = parseInt(clean.substring(4, 6), 16) || 74;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
