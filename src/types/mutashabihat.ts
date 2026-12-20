export type SimilarityCategory = 
  | 'exact'                   // تطابق تام باللفظ
  | 'word_substitution'      // اختلاف في كلمة أو إبدال
  | 'word_addition_deletion' // زيادة ونقصان / حذف وإثبات
  | 'order_variation'        // تقديم وتأخير
  | 'verse_opening'          // تشابه فواتح الآيات
  | 'verse_ending'           // تشابه فواصل الآيات (متطابقة)
  | 'verse_ending_structural' // تشابه فواصل بنيوي (مع اختلاف الختام)
  | 'unclassified';          // غير مصنف / تصنيف حر

export const SIMILARITY_CATEGORY_LABELS: Record<SimilarityCategory, string> = {
  'exact': 'تطابق تام باللفظ',
  'word_substitution': 'إبدال واختلاف كلمة',
  'word_addition_deletion': 'زيادة وحذف',
  'order_variation': 'تقديم وتأخير',
  'verse_opening': 'تشابه فواتح الآيات',
  'verse_ending': 'فاصلة متطابقة لفظياً',
  'verse_ending_structural': 'فاصلة متشابهة بنيوياً (مع اختلاف الختام)',
  'unclassified': 'غير مصنف'
};

/**
 * عنصر لوحة الألوان المخصصة لتلوين المتشابهات القرآنية
 */
export interface ColorPaletteItem {
  id: string;          // مُعرّف فريد
  name: string;        // اسم الدلالة (مثل: المشترك، الاختلاف، الزيادة...)
  color: string;       // رمز اللون بنظام HEX
  isGlobal?: boolean;  // هل اللون متاح عاماً في كل المجموعات
  order?: number;      // ترتيب العرض
}

export type UnifiedHighlightRole = 'shared' | 'deleted' | 'added';

export const UNIFIED_COLOR_IDS = {
  SHARED: 'color_shared',
  DELETED: 'color_del',
  ADDED: 'color_add',
} as const;

/**
 * المعايير البصرية الموحدة الثلاثة لتلوين ومقارنة المتشابهات القرآنية:
 * 1. الأخضر — المتشابهات (خلفية خضراء فاتحة وشفافة)
 * 2. الأحمر — المحذوف (تهشير قطري أحمر خفيف 45°)
 * 3. الأزرق — الزائد (تهشير قطري أزرق خفيف 45°)
 */
export const DEFAULT_COLOR_PALETTE: ColorPaletteItem[] = [
  { id: UNIFIED_COLOR_IDS.SHARED, name: 'المتشابهات', color: '#16A34A', isGlobal: true, order: 1 },
  { id: UNIFIED_COLOR_IDS.DELETED, name: 'المحذوف', color: '#DC2626', isGlobal: true, order: 2 },
  { id: UNIFIED_COLOR_IDS.ADDED, name: 'الزائد', color: '#2563EB', isGlobal: true, order: 3 }
];

/**
 * نطاق تلوين الكلمات داخل الآية الواحدة
 * يعتمد على فهارس الكلمات (0-indexed) لضمان عدم المساس بالرسم العثماني أو التشكيل
 */
export interface WordHighlightRange {
  id: string;          // مُعرّف النطاق
  colorId: string;     // مُعرّف اللون المستخدم
  startIndex: number;  // فهرس الكلمة الأولى (شامل)
  endIndex: number;    // فهرس الكلمة الأخيرة (شامل)
  note?: string;       // ملاحظة اختيارية على هذا المقطع
  indexedBy?: 'word';  // توثيق الفهرسة على مستوى الكلمة الحقيقية
  createdAt?: string;
  updatedAt?: string;
}

export type DocumentationLevel = 'classical_uncollated' | 'collated_verified';

export const DOCUMENTATION_LEVEL_CONFIG: Record<DocumentationLevel, {
  label: string;
  badge: string;
  disclaimer: string;
}> = {
  classical_uncollated: {
    label: 'مرجع تراثي غير مقابل مباشرة',
    badge: 'مرجع تراثي (غير مقابل نصياً)',
    disclaimer: 'تنبيه منهجي: تم عزو التوجيه إلى المصنفات التراثية المعتمدة لعلماء المتشابه، مع بيان صريح لعدم مقابلة النص مباشرة على طبعة محددة محلياً داخل المشروع.'
  },
  collated_verified: {
    label: 'توثيق محقق نصياً',
    badge: 'محقق ومقابل نصياً',
    disclaimer: 'تمت مقابلة الموضع وتوثيقه نصياً ومطابقته مباشرة في قاعدة البيانات.'
  }
};

export type ReviewStatus = 
  | 'not_started'         // لم تبدأ
  | 'in_progress'         // قيد المراجعة
  | 'needs_reinforcement' // تحتاج إلى تثبيت
  | 'mastered'            // متقنة
  | 'review_later';       // مراجعة لاحقة

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  'not_started': 'لم تبدأ',
  'in_progress': 'قيد المراجعة',
  'needs_reinforcement': 'تحتاج إلى تثبيت',
  'mastered': 'متقنة',
  'review_later': 'مراجعة لاحقة'
};

export const REVIEW_STATUS_COLORS: Record<ReviewStatus, { bg: string; text: string; border: string; dot: string }> = {
  'not_started': {
    bg: 'bg-[#F1ECE0] dark:bg-[#142825]',
    text: 'text-[#53605E] dark:text-[#B7C1BC]',
    border: 'border-[#DED8C9] dark:border-[#33433F]',
    dot: 'bg-[#7B8885]'
  },
  'in_progress': {
    bg: 'bg-[#F7F2E8] dark:bg-[#262118]',
    text: 'text-[#8C6B37] dark:text-[#C5A16A]',
    border: 'border-[#B8935F]/45 dark:border-[#C5A16A]/45',
    dot: 'bg-[#B8935F]'
  },
  'needs_reinforcement': {
    bg: 'bg-rose-500/10 dark:bg-rose-950/35',
    text: 'text-[#BE123C] dark:text-[#F43F5E]',
    border: 'border-[#BE123C]/35 dark:border-[#F43F5E]/40',
    dot: 'bg-[#BE123C]'
  },
  'mastered': {
    bg: 'bg-[#E8F1EF] dark:bg-[#183130]',
    text: 'text-[#15803D] dark:text-[#4ADE80]',
    border: 'border-[#1A5C5C]/35 dark:border-[#2B7470]/60',
    dot: 'bg-[#15803D]'
  },
  'review_later': {
    bg: 'bg-[#E8F1EF] dark:bg-[#183130]',
    text: 'text-[#1A5C5C] dark:text-[#C5A16A]',
    border: 'border-[#1A5C5C]/30 dark:border-[#2B7470]/50',
    dot: 'bg-[#1A5C5C]'
  }
};

export type OccurrenceSource = 'engine' | 'user';

export interface PersonalVerseNote {
  id: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuranLocation {
  surahNumber: number;
  surahName: string;
  verseNumber: number;
  juz: number;
  hizb: number;
  page: number;
  textUthmani: string;
  notes?: string;
  customHighlight?: string; // محفوظ للتوافق مع الإصدارات السابقة
  ranges?: WordHighlightRange[]; // نطاقات التلوين المعتمدة للألفاظ والمقاطع
}

export interface MutashabihatGroup {
  id: string;
  title: string;
  commonPhrase: string;
  category: SimilarityCategory;
  customCategoryName?: string;
  source: OccurrenceSource;
  occurrences: QuranLocation[];
  surahs: number[];
  description?: string;
  differencesSummary?: string;
  scholarlySource?: string;
  documentationLevel?: DocumentationLevel;
  customColors?: ColorPaletteItem[]; // لوحة ألوان خاصة بالمجموعة إن رغب المستخدم
  isFavorite?: boolean;
  isApproved?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewHistoryEntry {
  date: string;
  action: string;
  result?: 'pass' | 'fail';
  note?: string;
}

export interface ReviewRecord {
  groupId: string;
  status: ReviewStatus;
  reviewCount: number;
  errorCount: number;
  lastReviewedAt?: string;
  nextReviewDate?: string; // YYYY-MM-DD
  notes: string;
  history: ReviewHistoryEntry[];
}


export type DiffTokenStatus = 'shared' | 'substituted' | 'added' | 'deleted';

export type DiffLogicalUnitKind = 'word' | 'waw_prefix' | 'word_body';

export interface DiffToken {
  text: string;
  normalized: string;
  status: DiffTokenStatus;
  tokenIndex: number;
  partnerWord?: string;
  symbolTag?: string; // [+] | [-] | [≠] | [=]
  unitIndex?: number;
  kind?: DiffLogicalUnitKind;
  /** Exact UTF-16 [start, end) range inside raw textUthmani */
  start?: number;
  end?: number;
}

export interface LocationDiffAnalysis {
  location: QuranLocation;
  tokens: DiffToken[];
  sharedCount: number;
  diffCount: number;
  additionsCount: number;
}

/**
 * Controlled morphological analysis layer with certainty level
 */
export type MorphologicalConfidence = 'confident' | 'ambiguous' | 'unmodified' | 'heuristic';

export type PartOfSpeech = 'noun' | 'verb' | 'particle' | 'unresolved';
export type GrammaticalNumber = 'singular' | 'dual' | 'sound_plural' | 'broken_plural' | 'unresolved';

export interface MorphologicalAnalysis {
  partOfSpeech: PartOfSpeech;
  grammaticalNumber: GrammaticalNumber;
  pluralType?: 'masculine_sound' | 'feminine_sound' | 'broken' | 'none';
  dualType?: 'nominative_aan' | 'oblique_ayn' | 'construct_aa' | 'construct_ay' | 'numeral' | 'pronoun' | 'none';
  prefixes: string[];
  suffixes: string[];
  attachedPronouns: string[];
  caseMarker?: string;
  stem: string;
  confidence: MorphologicalConfidence;
  evidence: string;
  rejectionReason?: string;
  transformationsApplied: string[];
}

/**
 * 4-Layer Quran Word Architecture:
 * Layer 1: raw (النص القرآني العثماني الأصلي دون أي تعديل)
 * Layer 2: conservative (التطبيع المحافظ للمقارنة النصية الدقيقة المعتمدة)
 * Layer 3: expanded (التطبيع الموسع للاستكشاف والبحث فقط دون إثبات التطابق اللفظي)
 * Layer 4: morphology (التحليل الصرفي المنضبط مع درجة الثقة وأسباب القبول/الرفض)
 */
export interface QuranWordLayers {
  raw: string;
  conservative: string;
  expanded: string;
  morphology: MorphologicalAnalysis;
}

/**
 * 3-Layer Quran Word Representation (Backward Compatible):
 * Layer 1: raw (النص القرآني العثماني الأصلي)
 * Layer 2: normalized (النص المطبع للمقارنة المجردة - يطابق طبقة conservative)
 * Layer 3: morphology (التحليل الصرفي المنضبط مع درجة الثقة)
 */
export interface QuranWordAnalysis {
  raw: string;
  normalized: string;
  morphology: {
    stem: string;
    coordinationPrefix: 'و' | 'ف' | null;
    coordinationConfidence: MorphologicalConfidence;
    grammaticalNumber: 'singular' | 'dual' | 'plural' | 'unknown';
    pluralInflection: 'ون' | 'ين' | null;
    numberConfidence: MorphologicalConfidence;
    transformationsApplied: string[];
    notes?: string;
  };
}
