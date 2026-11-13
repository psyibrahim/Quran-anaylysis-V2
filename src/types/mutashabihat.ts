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

/**
 * الألوان الافتراضية المعتمدة لتدوين المتشابهات ودراسة الفروق
 */
export const DEFAULT_COLOR_PALETTE: ColorPaletteItem[] = [
  { id: 'color_shared', name: 'المشترك', color: '#B8935F', isGlobal: true, order: 1 },
  { id: 'color_diff', name: 'الاختلاف / الإبدال', color: '#D97706', isGlobal: true, order: 2 },
  { id: 'color_add', name: 'الزيادة', color: '#059669', isGlobal: true, order: 3 },
  { id: 'color_del', name: 'الحذف / الإثبات', color: '#E11D48', isGlobal: true, order: 4 },
  { id: 'color_order', name: 'التقديم والتأخير', color: '#0284C7', isGlobal: true, order: 5 },
  { id: 'color_ending', name: 'الفاصلة', color: '#7C3AED', isGlobal: true, order: 6 },
  { id: 'color_note', name: 'توجيه / بلاغة', color: '#0D9488', isGlobal: true, order: 7 }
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
    bg: 'bg-zinc-100 dark:bg-zinc-800/60',
    text: 'text-zinc-700 dark:text-zinc-300',
    border: 'border-zinc-300 dark:border-zinc-700',
    dot: 'bg-zinc-400'
  },
  'in_progress': {
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-300 dark:border-amber-700/60',
    dot: 'bg-amber-500'
  },
  'needs_reinforcement': {
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    text: 'text-rose-800 dark:text-rose-300',
    border: 'border-rose-300 dark:border-rose-700/60',
    dot: 'bg-rose-500'
  },
  'mastered': {
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    text: 'text-emerald-800 dark:text-emerald-300',
    border: 'border-emerald-300 dark:border-emerald-700/60',
    dot: 'bg-emerald-500'
  },
  'review_later': {
    bg: 'bg-blue-50 dark:bg-blue-950/40',
    text: 'text-blue-800 dark:text-blue-300',
    border: 'border-blue-300 dark:border-blue-700/60',
    dot: 'bg-blue-500'
  }
};

export type OccurrenceSource = 'engine' | 'user';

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

export interface DiffToken {
  text: string;
  normalized: string;
  status: DiffTokenStatus;
  tokenIndex: number;
  partnerWord?: string;
  symbolTag?: string; // [+] | [-] | [≠] | [=]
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
