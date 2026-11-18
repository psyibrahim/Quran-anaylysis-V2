import { SurahData, MushafType } from '../types';
import quranCorpusRaw from '../data/quranCorpus.json';
import quranCorpusMadaniRaw from '../data/madani/quranCorpus_madani.json';
import {
  Type,
  Music,
  Waves,
  Ruler,
  BookOpen,
  Volume2,
  LucideIcon
} from 'lucide-react';

import { calculatePhoneticStats } from './phonetics';
import type { StatisticalStandardProfile, WordStatisticalRules } from '../types/statisticalStandards';
import {
  DEFAULT_WORD_RULES,
  tokenizeStatisticalUnitsDetailed
} from './statisticalStandardsEngine';

export type SimilarityCriterionId = 
  | 'letters' 
  | 'phonetics'
  | 'verse_endings' 
  | 'diacritics' 
  | 'cadence' 
  | 'vocabulary' 
  | 'composite';

export interface SimilarityCriterionDef {
  id: SimilarityCriterionId;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
  formula: string;
  academicRationale: string;
  whatItMeasures: string;
  howItCompares: string;
  howToReadScore: string;
  whenToUse: string;
  methodologicalCaveat: string;
  subOptionsNote?: string;
  icon: LucideIcon;
  color: {
    text: string;
    bg: string;
    border: string;
    activeRing: string;
    badgeLight: string;
    badgeDark: string;
  };
}

export const ARABIC_LETTERS: string[] = [
  'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 
  'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
];

export const SIMILARITY_CRITERIA: SimilarityCriterionDef[] = [
  {
    id: 'letters',
    label: 'نسب الحروف الهجائية الـ 28',
    shortLabel: 'الحروف الـ 28',
    badge: 'ترددي أبجدي متوازي',
    description: 'يقيس درجة التوازي بين توزيعي نسب الحروف الهجائية الـ 28 في السورتين باستخدام جيب تمام الزاوية (Cosine Similarity).',
    formula: 'تشابه جيب التمام (Cosine Similarity) لمتجه نسب الحروف: (V_A · V_B) / (||V_A|| × ||V_B||)',
    academicRationale: 'يقارن اتجاه المتجه النسبي للحروف الـ 28؛ مع ملاحظة أن القيم المرتفعة شائعة لاشتراك السور في البنية التوزيعية للسان العربي، وأن السور القصيرة تتأثر بتباين العينة.',
    whatItMeasures: 'درجة التطابق الاتجاهي في الفضاء الترددي لنسب ظهور الحروف الهجائية الـ 28 بين السورتين بعد تطبيع كل حرف بقسمته على إجمالي حروف السورة.',
    howItCompares: 'تمثيل كل سورة كمتجه ذي 28 بُعداً من النسب المئوية، ثم حساب جيب تمام الزاوية الهندسية بين المتجهين: Cosine(V_A, V_B) = (V_A · V_B) / (||V_A|| × ||V_B||).',
    howToReadScore: 'تتراوح النتيجة بين 0% و 100%. القطر الذاتي دائمًا 100%. القيم الشائعة في المصحف تدور بين 57% و 98%؛ فالقيم فوق 95% تشير إلى توازٍ نمطي وثيق في نسب الحروف.',
    whenToUse: '«هل تشترك السورتان في التردد الطيفي العام لحروف المعجم، وأين تقع السورة في الفضاء الأبجدي بالنسبة لسائر السور؟»',
    methodologicalCaveat: 'التشابه الهجائي ناتج في معظمه عن طبيعة اللسان العربي (هيمنة الألف واللام وأدوات الوصل)، ولا يعني إطلاقاً التطابق في الموضوع أو التماثل البلاغي أو الدلالي.',
    subOptionsNote: 'يتأثر لحظياً بملف المعايير الإحصائية النشط (مثل معالجة الهمزات والألفات الخنجرية).',
    icon: Type,
    color: {
      text: 'text-emerald-500 dark:text-emerald-400',
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/30',
      activeRing: 'ring-emerald-400',
      badgeLight: 'bg-emerald-100 text-emerald-950 border-emerald-300',
      badgeDark: 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
    }
  },
  {
    id: 'phonetics',
    label: 'توزيع فئات مخارج وصفات الحروف التجويدية',
    shortLabel: 'المخارج والصفات',
    badge: 'توزيع كتابي مستنتج',
    description: 'يقيس التماثل في التوزيع الإحصائي لفئات مخارج وصفات الحروف التجويدية المستنتجة من النص القرآني المكتوب (وليس تسجيلاً صوتياً مسموعاً).',
    formula: 'جيب التمام لمتجه نسب فئات مخارج وصفات الحروف التجويدية (14 بُعداً شاملًا التغطية غير المصنفة)',
    academicRationale: 'يقارن الأوزان النسبية لفئات مخارج وصفات الحروف المستنتجة من النص القرآني المكتوب مع تضمين نسبة الفئات غير المصنفة صوتياً لمنع أي إسقاط من المقام الإحصائي.',
    whatItMeasures: 'التماثل التوزيعي لـ 14 بُعداً من مخارج الحروف وصفاتها التجويدية ونسبة الوحدات غير المصنفة صوتياً في المعيار النشط.',
    howItCompares: 'استخلاص متجه نسبي من 14 بُعداً يمثل أوزان الفئات الصوتية التجويدية (وغير المصنفة عند وجودها) لكل سورة، وحساب جيب تمام الزاوية بينهما.',
    howToReadScore: 'القيم مرتفعة بطبيعتها (غالباً بين 85% و 98%) لوجود علاقات تكميلية جبرية حتمية (مثل مجموع الاستعلاء والاستفال = 100%).',
    whenToUse: '«هل تتوازن السورتان في البنية الصوتية الكامنة كالتوازن بين الحروف الرخوة والشديدة أو المهموسة والمجهورة؟»',
    methodologicalCaveat: 'الفئات مستنتجة من النص القرآني المكتوب بناءً على القواعد النظرية للتجويد، ولا تعكس تسجيلاً صوتياً حياً أو تلاوة قارئ بشري بعينه.',
    subOptionsNote: 'يُظهر التمايز البصري بين السور ذات النبر الشديد والسور ذات الجريان الصوتي السلس.',
    icon: Volume2,
    color: {
      text: 'text-teal-400',
      bg: 'bg-teal-500/10',
      border: 'border-teal-500/30',
      activeRing: 'ring-teal-400',
      badgeLight: 'bg-teal-100 text-teal-950 border-teal-300',
      badgeDark: 'bg-teal-950/80 text-teal-300 border-teal-800'
    }
  },
  {
    id: 'verse_endings',
    label: 'فواصل الآيات وحروف الروي',
    shortLabel: 'فواصل الآيات',
    badge: 'فواصل ورؤوس الآي',
    description: 'يقيس التقارب في قوافي وخواتيم الآيات القرآنية وحروف الروي المهيمنة على نهايات الفواصل.',
    formula: 'جيب التمام لمتجهات أوزان ونسب فواصل رؤوس الآي المشتركة (Verse Endings Distribution)',
    academicRationale: 'يحدد السور التي تشترك في نفس الأنماط الإحصائية لخواتيم الآيات، مثل هيمنة فواصل المد بالألف، أو فواصل الياء والنون.',
    whatItMeasures: 'درجة التوافق والاشتراك في حروف الروي الأخيرة التي تختم آيات كل سورة (رؤوس الآي) وفق العد المعتمد.',
    howItCompares: 'تكوين متجه يمثل النسب المئوية لظهور كل حرف في نهايات الآيات، ثم حساب جيب التمام الموزون بين متجهات فواصل السورتين.',
    howToReadScore: 'يمتد النطاق من 0.0% (عند انعدام أي حرف روي مشترك) حتى 100% (عند تطابق فواصل السورتين تماماً كالسور المنتهية كلياً بالألف).',
    whenToUse: '«ما هي عوائل السور التي تشترك في الطابع الإيقاعي لنهايات الفواصل ونغمات القوافي القرآنية؟»',
    methodologicalCaveat: 'يقيس حرف رأس الآية المسجل فقط؛ ولا يقيس أوزان الشعر أو البنية التركيبية الداخلية للآيات.',
    subOptionsNote: 'تُضبط عتبة التصفية تلقائياً على 0.0% عند اختيار هذا المعيار للسماح برؤية التباينات الصفرية والتطابقات التامة.',
    icon: Music,
    color: {
      text: 'text-[#79A9A0]',
      bg: 'bg-[#2B7470]/10',
      border: 'border-[#2B7470]/30',
      activeRing: 'ring-[#2B7470]',
      badgeLight: 'bg-[#E8F1EF] text-[#1A5C5C] border-[#DED8C9]',
      badgeDark: 'bg-[#183130] text-[#79A9A0] border-[#33433F]'
    }
  },
  {
    id: 'diacritics',
    label: 'الحركات والتشكيل الصوتي',
    shortLabel: 'التشكيل والحركات',
    badge: 'فونولوجي تشكيلي',
    description: 'يقيس التماثل في التوزيع النسبي للحركات الإعرابية (الفتح، الضم، الكسر، السكون، التنوين، الشدة، والمد).',
    formula: 'جيب التمام للمتجه التساعي (9D) لنسب الحركات التشكيلية منسوبة لإجمالي حركات السورة',
    academicRationale: 'يميز بين السور ذات الطابع المفتوح السريع وتلك ذات التراكيب المضمومة أو المكسورة أو المشددة الرصينة.',
    whatItMeasures: 'التماثل في التوزيع النسبي للعلامات الإعرابية والصوتية الـ 9 (الفتحة، الضمة، الكسرة، السكون، تنوينات الإعراب الثلاثة، الشدة، والمد).',
    howItCompares: 'بناء متجه تساعي الأبعاد (9D) لكل سورة يمثل النسبة المئوية لكل حركة من إجمالي حركات السورة، وحساب جيب تمام الزاوية بينهما.',
    howToReadScore: 'تتراوح النتائج بين 80% و 99%. تسجل السور ذات الطابع المفتوح قيماً متقاربة، وتتمايز السور ذات الكثافة العالية للتنوين أو الشدات.',
    whenToUse: '«هل تتماثل السورتان في الانسياب الحركي الصوتي (طابع مفتوح خفيف مقابل تراكيب مشددة ومضمومة ثقيلة)؟»',
    methodologicalCaveat: 'التشكيل يعكس الصيغ الصرفية والإعراب النحوي؛ والتقارب ناتج عن القواعد المشتركة للغة، ولا يرجح وجهاً إعرابياً على آخر.',
    subOptionsNote: 'يعتمد بالكامل على النص القرآني المشكول وفق مصحف الرواية المعتمدة.',
    icon: Waves,
    color: {
      text: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/30',
      activeRing: 'ring-emerald-400',
      badgeLight: 'bg-emerald-100 text-emerald-950 border-emerald-300',
      badgeDark: 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
    }
  },
  {
    id: 'cadence',
    label: 'الإيقاع الهندسي وطول الآيات',
    shortLabel: 'طول وتجانس الآيات',
    badge: 'بنائي هندسي معياري',
    description: 'يقيس التجانس في أطوال الآيات بالكلمات والحروف ومعدل الانحراف المعياري وسرعة التدفق البلاغي.',
    formula: 'مقياس القرب الإقليدي المعياري (Normalized Proximity) لمتوسط طول الآية بالحروف والكلمات والانحراف المعياري',
    academicRationale: 'يجمع السور ذات النمط الإيقاعي المتماثل (مثل السور ذات الآيات القصيرة المتلاحقة كالمفصل، أو الطويلة الاستدلالية).',
    whatItMeasures: 'التجانس في البنية الهندسية للآيات من حيث: متوسط طول الآية بالحروف، متوسط طول الآية بالكلمات، ومعدل الانحراف المعياري لأطوال الآيات.',
    howItCompares: 'تطبيع الخصائص الهندسية الثلاث عبر كامل سور القرآن (Min-Max Normalization)، ثم حساب المسافة الإقليدية وتحويلها إلى نسبة قرب مئوية: Max(0, 100 × (1 - d / √3)).',
    howToReadScore: 'يقترب من 100% بين السور ذات الآيات المتماثلة في الطول (كالقصار المتناسقة أو الطوال الاستدلالية)، وينخفض بشدة عند مقارنة سورة طويلة بآيات قصيرة.',
    whenToUse: '«أي السور تشبه هذه السورة في وتيرة تدفق الآيات وطولها الفيزيائي وتجانس أنفاسها؟»',
    methodologicalCaveat: 'هذا مقياس هندسي شكلي بحت يخص طول الآيات ولا يتناول مفردات السورة أو معانيها أو أحكامها.',
    subOptionsNote: 'يبرز بوضوح التباين بين النمط المكي الخاطف (قصار الآيات) والنمط المدني الممتد (طوال الآيات).',
    icon: Ruler,
    color: {
      text: 'text-amber-400',
      bg: 'bg-amber-500/10',
      border: 'border-amber-500/30',
      activeRing: 'ring-amber-400',
      badgeLight: 'bg-amber-100 text-amber-950 border-amber-300',
      badgeDark: 'bg-amber-950/80 text-amber-300 border-amber-800'
    }
  },
  {
    id: 'vocabulary',
    label: 'الاشتراك اللفظي والمعجمي (Weighted Jaccard)',
    shortLabel: 'الاشتراك اللفظي',
    badge: 'جاكارد الموزون الحقيقي',
    description: 'يقيس درجة الاشتراك اللفظي الدقيق بين السورتين بناءً على التوزيع النسبي لكامل المفردات السطحية باستخدام معامل جاكارد الموزون (Relative Weighted Jaccard).',
    formula: 'معامل جاكارد الموزون للتكرارات النسبية: Σ min(p_A, p_B) / Σ max(p_A, p_B)',
    academicRationale: 'يقارن كامل المفردات السطحية مع تحييد أثر الحجم بالتكرار النسبي، ومعاقبة التباعد المعجمي بعدالة دون تضخيم الكلمات الوظيفية كما في جيب التمام.',
    whatItMeasures: 'درجة الاشتراك المعجمي الحقيقي في المفردات السطحية بين السورتين مع تحييد فوارق الطول عبر التكرارات النسبية ومعاقبة التباعد اللفظي.',
    howItCompares: 'حساب نسبة كل كلمة سطحية في السورة، ثم تطبيق معامل جاكارد الموزون الصارم: Σ min(p_A, p_B) / Σ max(p_A, p_B) × 100%.',
    howToReadScore: 'مقياس صارم جداً؛ تتراوح القيم القرآنية المعتادة بين 5% و 25%. أي نسبة تتجاوز 20% تعكس اشتراكاً لفظياً وثيقاً للغاية، وقيمة 100% للسورة مع نفسها فقط.',
    whenToUse: '«إلى أي مدى تشترك سورتان في المعجم اللفظي الحقيقي بعد استبعاد تأثير الطول وتضخم الكلمات الشائعة؟»',
    methodologicalCaveat: 'يقارن الكلمات برسمها الإملائي السطحي؛ ولا يشمل الجذور المجردة أو المترادفات المعنوية المختلفة.',
    subOptionsNote: 'تُضبط عتبة التصفية تلقائياً على 0.0% لتمكين الباحث من رؤية التقاطعات المعجمية الصريحة بدقة.',
    icon: BookOpen,
    color: {
      text: 'text-rose-400',
      bg: 'bg-rose-500/10',
      border: 'border-rose-500/30',
      activeRing: 'ring-rose-400',
      badgeLight: 'bg-rose-100 text-rose-950 border-rose-300',
      badgeDark: 'bg-rose-950/80 text-rose-300 border-rose-800'
    }
  }
];

// Helper to compute min/max for cadence normalization
interface CadenceBounds {
  avgAyahLengthWords: { min: number; max: number };
  avgAyahLengthChars: { min: number; max: number };
  verseLengthStdDev: { min: number; max: number };
  avgWordLength: { min: number; max: number };
}

// Corpus-aware multi-tier cache:
// 1. WeakMap keyed by the exact SurahData[] array reference (guarantees zero leakage across different corpus arrays)
// 2. Map keyed by optional explicit corpusId string (e.g. 'kufi' | 'madani')
const cadenceBoundsWeakCache = new WeakMap<SurahData[], CadenceBounds>();
const cadenceBoundsByIdCache = new Map<string, CadenceBounds>();

export function clearCadenceBoundsCache(): void {
  cadenceBoundsByIdCache.clear();
}

export function getCadenceBounds(allSurahs: SurahData[], corpusId?: string): CadenceBounds {
  if (corpusId && cadenceBoundsByIdCache.has(corpusId)) {
    return cadenceBoundsByIdCache.get(corpusId)!;
  }
  if (!corpusId && cadenceBoundsWeakCache.has(allSurahs)) {
    return cadenceBoundsWeakCache.get(allSurahs)!;
  }

  const words = allSurahs.map(s => s.avgAyahLengthWords || 0);
  const chars = allSurahs.map(s => s.avgAyahLengthChars || 0);
  const std = allSurahs.map(s => s.verseLengthStdDev || 0);
  const wordLen = allSurahs.map(s => s.avgWordLength || 0);

  const bounds: CadenceBounds = {
    avgAyahLengthWords: { min: Math.min(...words), max: Math.max(...words) },
    avgAyahLengthChars: { min: Math.min(...chars), max: Math.max(...chars) },
    verseLengthStdDev: { min: Math.min(...std), max: Math.max(...std) },
    avgWordLength: { min: Math.min(...wordLen), max: Math.max(...wordLen) },
  };

  if (corpusId) {
    cadenceBoundsByIdCache.set(corpusId, bounds);
  }
  cadenceBoundsWeakCache.set(allSurahs, bounds);
  return bounds;
}

/**
 * Standardized similarity result containing normalized score in [0.0, 1.0] and percentage in [0.0, 100.0].
 */
export interface NormalizedSimilarity {
  /** Normalized decimal score in [0.0, 1.0], suitable for continuous color scales and math operations */
  score: number;
  /** Normalized percentage in [0.0, 100.0] rounded to 1 decimal place, suitable for display and tooltips */
  percentage: number;
  /** Validity flag indicating whether the value conformally parsed according to criterion contract */
  isValid: boolean;
}

/**
 * Normalizes raw similarity metrics according to their explicit mathematical and storage contracts.
 * 
 * CONTRACT SPECIFICATION:
 * 1. 'letters' (from stored or effective similarity matrix):
 *    - Expected contract: Decimal ratio in [0.0, 1.0] (e.g. 0.9454, diagonal 1.0).
 *    - score: raw clamped to [0.0, 1.0].
 *    - percentage: (score * 100) rounded to 1 decimal place.
 * 
 * 2. All other criteria ('phonetics', 'verse_endings', 'diacritics', 'cadence', 'vocabulary', 'composite'):
 *    - Expected contract: Percentage in [0.0, 100.0] (e.g. 0.8% for rare shared rhymes, 80% for cadence, diagonal 100.0).
 *    - score: (raw / 100) clamped to [0.0, 1.0].
 *    - percentage: raw clamped to [0.0, 100.0] rounded to 1 decimal place.
 * 
 * 3. Diagonal identity (isDiagonal === true):
 *    - Guaranteed exact self-similarity: score = 1.0, percentage = 100.0.
 * 
 * 4. Invalid or missing values (null, undefined, NaN, Infinity):
 *    - Marked isValid = false, default score = 0.0, percentage = 0.0.
 * 
 * IMPORTANT:
 * Never use magnitude heuristics (e.g. `raw > 1 ? raw / 100 : raw`) which corrupt small percentages
 * like 0.8% or 1.0% into 80% or 100%.
 */
export function normalizeSimilarityValue(
  raw: number | null | undefined,
  criterion: SimilarityCriterionId,
  isDiagonal: boolean = false
): NormalizedSimilarity {
  if (isDiagonal) {
    return { score: 1.0, percentage: 100.0, isValid: true };
  }

  if (raw === null || raw === undefined || typeof raw !== 'number' || isNaN(raw) || !isFinite(raw) || raw < 0) {
    return { score: 0.0, percentage: 0.0, isValid: false };
  }

  if (criterion === 'letters') {
    const clampedScore = Math.max(0.0, Math.min(1.0, raw));
    const percentage = Number((clampedScore * 100).toFixed(1));
    return { score: clampedScore, percentage, isValid: true };
  } else {
    const clampedPct = Math.max(0.0, Math.min(100.0, raw));
    const score = clampedPct / 100.0;
    const percentage = Number(clampedPct.toFixed(1));
    return { score, percentage, isValid: true };
  }
}

// 1. Letters Cosine Similarity
export function calculateLettersSimilarity(
  s1: SurahData, 
  s2: SurahData,
  categorySymbols?: string[]
): number {
  const letters = categorySymbols && categorySymbols.length > 0
    ? categorySymbols
    : (s1.letters?.plainPercentages ? Object.keys(s1.letters.plainPercentages) : ARABIC_LETTERS);

  let dot = 0, norm1 = 0, norm2 = 0;
  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    const v1 = s1.letters?.plainPercentages?.[l] ?? 0;
    const v2 = s2.letters?.plainPercentages?.[l] ?? 0;
    dot += v1 * v2;
    norm1 += v1 * v1;
    norm2 += v2 * v2;
  }
  if (norm1 === 0 || norm2 === 0) return 0;
  return Number(((dot / (Math.sqrt(norm1) * Math.sqrt(norm2))) * 100).toFixed(1));
}

// 2. Phonetic Articulation & Traits Cosine Similarity
export function calculatePhoneticSimilarity(s1: SurahData, s2: SurahData): {
  similarity: number;
} {
  const p1 = calculatePhoneticStats(s1.letters?.plainCounts || {});
  const p2 = calculatePhoneticStats(s2.letters?.plainCounts || {});

  const v1 = [
    p1.makharij.halq.percentage,
    p1.makharij.lisan.percentage,
    p1.makharij.shafatan.percentage,
    p1.makharij.jawf.percentage,
    p1.voice.hams.percentage,
    p1.voice.jahr.percentage,
    p1.strength.shiddah.percentage,
    p1.strength.bayniyyah.percentage,
    p1.strength.rakhawah.percentage,
    p1.elevation.istiila.percentage,
    p1.elevation.istifal.percentage,
    p1.specialTraits.qalqalah.percentage,
    p1.specialTraits.ghunnah.percentage,
    p1.unclassifiedPercentage
  ];

  const v2 = [
    p2.makharij.halq.percentage,
    p2.makharij.lisan.percentage,
    p2.makharij.shafatan.percentage,
    p2.makharij.jawf.percentage,
    p2.voice.hams.percentage,
    p2.voice.jahr.percentage,
    p2.strength.shiddah.percentage,
    p2.strength.bayniyyah.percentage,
    p2.strength.rakhawah.percentage,
    p2.elevation.istiila.percentage,
    p2.elevation.istifal.percentage,
    p2.specialTraits.qalqalah.percentage,
    p2.specialTraits.ghunnah.percentage,
    p2.unclassifiedPercentage
  ];

  let dot = 0, norm1 = 0, norm2 = 0;
  for (let i = 0; i < v1.length; i++) {
    dot += v1[i] * v2[i];
    norm1 += v1[i] * v1[i];
    norm2 += v2[i] * v2[i];
  }
  if (norm1 === 0 || norm2 === 0) return { similarity: 0 };
  const similarity = Number(((dot / (Math.sqrt(norm1) * Math.sqrt(norm2))) * 100).toFixed(1));
  return { similarity };
}

// 3. Verse Endings Cosine Similarity
export function calculateVerseEndingsSimilarity(s1: SurahData, s2: SurahData): {
  similarity: number;
  topSharedEnding?: string;
} {
  const map1: Record<string, number> = {};
  const map2: Record<string, number> = {};
  
  (s1.ayahs?.verseEndings || []).forEach(e => { map1[e.pattern] = e.percentage; });
  (s2.ayahs?.verseEndings || []).forEach(e => { map2[e.pattern] = e.percentage; });

  const allKeys = Array.from(new Set([...Object.keys(map1), ...Object.keys(map2)]));
  if (allKeys.length === 0) return { similarity: 0 };

  let dot = 0, norm1 = 0, norm2 = 0;
  let maxSharedVal = 0;
  let topShared = '';

  for (let i = 0; i < allKeys.length; i++) {
    const k = allKeys[i];
    const v1 = map1[k] ?? 0;
    const v2 = map2[k] ?? 0;
    dot += v1 * v2;
    norm1 += v1 * v1;
    norm2 += v2 * v2;

    if (v1 > 0 && v2 > 0) {
      const harmonic = (2 * v1 * v2) / (v1 + v2);
      if (harmonic > maxSharedVal) {
        maxSharedVal = harmonic;
        topShared = k;
      }
    }
  }

  if (norm1 === 0 || norm2 === 0) return { similarity: 0 };
  const similarity = Number(((dot / (Math.sqrt(norm1) * Math.sqrt(norm2))) * 100).toFixed(1));
  return { similarity, topSharedEnding: topShared || undefined };
}

// 3. Diacritics Cosine Similarity
export function calculateDiacriticsSimilarity(s1: SurahData, s2: SurahData): number {
  const d1 = s1.diacritics;
  const d2 = s2.diacritics;
  if (!d1 || !d2 || !d1.total || !d2.total) return 0;

  const marks: (keyof typeof d1)[] = [
    'fatha', 'damma', 'kasra', 'sukun', 
    'tanweenFath', 'tanweenDamm', 'tanweenKasr', 
    'shaddah', 'maddah'
  ];

  let dot = 0, norm1 = 0, norm2 = 0;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    const v1 = (d1[m] as number || 0) / d1.total;
    const v2 = (d2[m] as number || 0) / d2.total;
    dot += v1 * v2;
    norm1 += v1 * v1;
    norm2 += v2 * v2;
  }

  if (norm1 === 0 || norm2 === 0) return 0;
  return Number(((dot / (Math.sqrt(norm1) * Math.sqrt(norm2))) * 100).toFixed(1));
}

// 4. Cadence & Verse Length Similarity
export function calculateCadenceSimilarity(s1: SurahData, s2: SurahData, allSurahs: SurahData[], corpusId?: string): number {
  const bounds = getCadenceBounds(allSurahs, corpusId);
  const keys: (keyof CadenceBounds)[] = [
    'avgAyahLengthWords', 
    'avgAyahLengthChars', 
    'verseLengthStdDev', 
    'avgWordLength'
  ];

  let sumSq = 0;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const range = (bounds[k].max - bounds[k].min) || 1;
    const v1 = ((s1[k] || 0) - bounds[k].min) / range;
    const v2 = ((s2[k] || 0) - bounds[k].min) / range;
    sumSq += (v1 - v2) * (v1 - v2);
  }

  const dist = Math.sqrt(sumSq) / Math.sqrt(keys.length);
  return Number((Math.max(0, 1 - dist) * 100).toFixed(1));
}

// Helper functions for Layer 4 Quranic tokenization
export function cleanPlainArabic(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/\u0671/g, 'ا')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08FF\u0610-\u061A\u06DF-\u06E8]/g, '')
    .replace(/ے/g, 'ي')
    .replace(/ۥ/g, '')
    .replace(/ۦ/g, '')
    .replace(/\u0640/g, '')
    .replace(/[^\u0621-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractAyahWords(cleanAyahPlain: string): string[] {
  if (!cleanAyahPlain) return [];
  return cleanAyahPlain.split(/\s+/).filter(w => w.length > 0 && /[\u0621-\u064A]/.test(w));
}

let surahWordFreqCacheKufi: Map<number, Record<string, number>> | null = null;
let surahWordFreqCacheMadani: Map<number, Record<string, number>> | null = null;
const surahWordFreqProfileCache = new Map<string, Map<number, Record<string, number>>>();

export function isDefaultWordRules(rules?: WordStatisticalRules): boolean {
  if (!rules) return true;
  return (
    rules.tokenizationStrategy === DEFAULT_WORD_RULES.tokenizationStrategy &&
    rules.stripDiacriticsInLexical === DEFAULT_WORD_RULES.stripDiacriticsInLexical &&
    rules.normalizeAlifsInLexical === DEFAULT_WORD_RULES.normalizeAlifsInLexical &&
    rules.normalizeTaaMarbutaToHaaInLexical === DEFAULT_WORD_RULES.normalizeTaaMarbutaToHaaInLexical &&
    rules.preserveStandaloneHamzaInLexical === DEFAULT_WORD_RULES.preserveStandaloneHamzaInLexical
  );
}

export function getWordRulesSignature(rules: WordStatisticalRules): string {
  return [
    rules.tokenizationStrategy,
    rules.stripDiacriticsInLexical ? '1' : '0',
    rules.normalizeAlifsInLexical ? '1' : '0',
    rules.normalizeTaaMarbutaToHaaInLexical ? '1' : '0',
    rules.preserveStandaloneHamzaInLexical ? '1' : '0'
  ].join(':');
}

function cleanLexicalUnitWithRules(rawToken: string, rules: WordStatisticalRules): string {
  if (!rawToken) return '';
  let text = rawToken
    .replace(/[\uFEFF\u200B-\u200D\u200E\u200F]/g, '')
    .replace(/[\u06D6-\u06ED\u0610-\u061A\u06DF-\u06E8\u0640\u06E5\u06E6]/g, '')
    .replace(/[ۥۦ]/g, '')
    .replace(/ے/g, 'ي');

  if (rules.stripDiacriticsInLexical) {
    text = text.replace(/[\u064B-\u065F\u0670\u08F0-\u08FF]/g, '');
  }
  if (rules.normalizeAlifsInLexical) {
    text = text.replace(/\u0671/g, 'ا');
  }
  if (rules.normalizeTaaMarbutaToHaaInLexical) {
    text = text.replace(/ة/g, 'ه');
  }
  if (!rules.preserveStandaloneHamzaInLexical) {
    text = text.replace(/ء/g, '');
  }

  const allowedRegex = rules.stripDiacriticsInLexical
    ? /[^\u0621-\u064A\u0671]/g
    : /[^\u0621-\u064A\u0671\u064B-\u065F\u0670]/g;

  return text.replace(allowedRegex, '').trim();
}

function buildSurahWordMapWithProfile(
  ayahs: any[],
  profile: StatisticalStandardProfile
): Record<string, number> {
  const map: Record<string, number> = {};
  const rules = profile.wordRules;
  for (let j = 0; j < ayahs.length; j++) {
    const a = ayahs[j];
    const rawText = a.textUthmani || a.textSimple || '';
    if (!rawText) continue;
    const units = tokenizeStatisticalUnitsDetailed(rawText, profile);
    for (let k = 0; k < units.length; k++) {
      const unit = units[k];
      if (unit.isDetachedPrefix && rules.tokenizationStrategy === 'morphological_clitics') continue;
      const cleaned = cleanLexicalUnitWithRules(unit.text, rules);
      if (cleaned.length > 0 && /[\u0621-\u064A\u0671]/.test(cleaned)) {
        map[cleaned] = (map[cleaned] || 0) + 1;
      }
    }
  }
  return map;
}

export function buildSurahWordFrequencyCache(
  corpusList: any[],
  profile?: StatisticalStandardProfile
): Map<number, Record<string, number>> {
  const cache = new Map<number, Record<string, number>>();
  const useProfileRules = Boolean(profile && !isDefaultWordRules(profile.wordRules));
  if (Array.isArray(corpusList)) {
    for (let i = 0; i < corpusList.length; i++) {
      const s = corpusList[i];
      if (useProfileRules && profile && s && Array.isArray(s.ayahs)) {
        cache.set(s.number, buildSurahWordMapWithProfile(s.ayahs, profile));
        continue;
      }
      const map: Record<string, number> = {};
      if (s && Array.isArray(s.ayahs)) {
        for (let j = 0; j < s.ayahs.length; j++) {
          const a = s.ayahs[j];
          const words = extractAyahWords(cleanPlainArabic(a.textUthmani || a.textSimple || ''));
          for (let k = 0; k < words.length; k++) {
            const w = words[k];
            map[w] = (map[w] || 0) + 1;
          }
        }
      }
      cache.set(s.number, map);
    }
  }
  return cache;
}

export function resolveSurahMushaf(s: SurahData, fallbackMushaf?: MushafType): MushafType {
  if (s?.mushaf) return s.mushaf;
  if (fallbackMushaf) return fallbackMushaf;
  // Infer from distinctive structural properties when available:
  if (s?.number === 1) {
    if (s.totalWords === 25 || s.totalWords === 27) return 'madani';
    if (s.totalWords === 29) return 'kufi';
  }
  if (s?.number === 2) {
    if (s.totalAyahs === 285) return 'madani';
    if (s.totalAyahs === 286) return 'kufi';
  }
  return 'kufi';
}

export function getSurahWordFrequencyMap(
  surahNumber: number,
  mushaf: MushafType = 'kufi',
  customCorpus?: any[],
  profile?: StatisticalStandardProfile
): Record<string, number> {
  const useProfileRules = Boolean(profile && !isDefaultWordRules(profile.wordRules));

  if (customCorpus && Array.isArray(customCorpus)) {
    const s = customCorpus.find((c: any) => c.number === surahNumber);
    if (!s || !Array.isArray(s.ayahs)) return {};
    if (useProfileRules && profile) {
      return buildSurahWordMapWithProfile(s.ayahs, profile);
    }
    const map: Record<string, number> = {};
    for (let j = 0; j < s.ayahs.length; j++) {
      const a = s.ayahs[j];
      const words = extractAyahWords(cleanPlainArabic(a.textUthmani || a.textSimple || ''));
      for (let k = 0; k < words.length; k++) {
        const w = words[k];
        map[w] = (map[w] || 0) + 1;
      }
    }
    return map;
  }

  if (useProfileRules && profile) {
    const cacheKey = `${mushaf}:${getWordRulesSignature(profile.wordRules)}`;
    let cache = surahWordFreqProfileCache.get(cacheKey);
    if (!cache) {
      try {
        const sourceRaw = mushaf === 'madani' ? (quranCorpusMadaniRaw as any[]) : (quranCorpusRaw as any[]);
        cache = buildSurahWordFrequencyCache(sourceRaw, profile);
        surahWordFreqProfileCache.set(cacheKey, cache);
      } catch {
        return {};
      }
    }
    return cache.get(surahNumber) || {};
  }

  if (mushaf === 'madani') {
    if (!surahWordFreqCacheMadani) {
      try {
        surahWordFreqCacheMadani = buildSurahWordFrequencyCache(quranCorpusMadaniRaw as any[]);
      } catch {
        // Fallback for isolated environments
      }
    }
    return surahWordFreqCacheMadani?.get(surahNumber) || {};
  }

  if (!surahWordFreqCacheKufi) {
    try {
      surahWordFreqCacheKufi = buildSurahWordFrequencyCache(quranCorpusRaw as any[]);
    } catch {
      // Fallback for isolated environments
    }
  }
  return surahWordFreqCacheKufi?.get(surahNumber) || {};
}

export interface VocabularySimilarityResult {
  similarity: number;
  sharedWordsCount: number;
  sharedTopWordsCount: number;
  rawTtr1: number;
  rawTtr2: number;
  guiraud1: number;
  guiraud2: number;
  commonWordsSample?: string[];
  isValid: boolean;
  errorMessage?: string;
}

export interface VocabularySimilarityOptions {
  mushaf?: MushafType;
  mushaf1?: MushafType;
  mushaf2?: MushafType;
  customCorpus?: any[];
  wordFrequencies1?: Record<string, number>;
  wordFrequencies2?: Record<string, number>;
  profile?: StatisticalStandardProfile;
}

// 5. Vocabulary & Lexical Overlap Similarity (Relative-Frequency Weighted Jaccard)
export function calculateVocabularySimilarity(
  s1: SurahData, 
  s2: SurahData,
  options?: VocabularySimilarityOptions
): VocabularySimilarityResult {
  // Support injected wordFrequencies for unit tests and synthetic benchmarking
  const customFrequencies1 = Boolean((s1 as any)?.wordFrequencies || options?.wordFrequencies1);
  const customFrequencies2 = Boolean((s2 as any)?.wordFrequencies || options?.wordFrequencies2);
  const hasCustomWordRules = Boolean(options?.profile && !isDefaultWordRules(options.profile.wordRules));

  const m1: MushafType = options?.mushaf1 || options?.mushaf || resolveSurahMushaf(s1);
  const m2: MushafType = options?.mushaf2 || options?.mushaf || resolveSurahMushaf(s2);

  const freq1: Record<string, number> = options?.wordFrequencies1 || (s1 as any)?.wordFrequencies || (s1?.number ? getSurahWordFrequencyMap(s1.number, m1, options?.customCorpus, options?.profile) : {});
  const freq2: Record<string, number> = options?.wordFrequencies2 || (s2 as any)?.wordFrequencies || (s2?.number ? getSurahWordFrequencyMap(s2.number, m2, options?.customCorpus, options?.profile) : {});

  // 1. Guard against null/undefined or corrupted input objects
  if (!s1 || !s2 || typeof s1 !== 'object' || typeof s2 !== 'object') {
    return {
      similarity: 0.0,
      sharedWordsCount: 0,
      sharedTopWordsCount: 0,
      rawTtr1: 0,
      rawTtr2: 0,
      guiraud1: 0,
      guiraud2: 0,
      isValid: false,
      errorMessage: 'Invalid or missing surah data object'
    };
  }

  const s1MatchesM1 = (s1.mushaf ? s1.mushaf === m1 : resolveSurahMushaf(s1) === m1);
  const s2MatchesM2 = (s2.mushaf ? s2.mushaf === m2 : resolveSurahMushaf(s2) === m2);

  // Compute word counts safely (use frequency map sum if custom frequencies, custom wordRules, or mushaf override apply)
  const n1 = (typeof s1.totalWords === 'number' && s1.totalWords > 0 && !customFrequencies1 && !hasCustomWordRules && s1MatchesM1) 
    ? s1.totalWords 
    : Object.values(freq1).reduce((a: number, b: any) => a + (Number.isFinite(Number(b)) && Number(b) > 0 ? Number(b) : 0), 0);
  const n2 = (typeof s2.totalWords === 'number' && s2.totalWords > 0 && !customFrequencies2 && !hasCustomWordRules && s2MatchesM2) 
    ? s2.totalWords 
    : Object.values(freq2).reduce((a: number, b: any) => a + (Number.isFinite(Number(b)) && Number(b) > 0 ? Number(b) : 0), 0);

  const keys1 = Object.keys(freq1);
  const keys2 = Object.keys(freq2);

  const v1 = (typeof s1.uniqueWordsCount === 'number' && s1.uniqueWordsCount > 0 && !customFrequencies1 && !hasCustomWordRules && s1MatchesM1) ? s1.uniqueWordsCount : keys1.length;
  const v2 = (typeof s2.uniqueWordsCount === 'number' && s2.uniqueWordsCount > 0 && !customFrequencies2 && !hasCustomWordRules && s2MatchesM2) ? s2.uniqueWordsCount : keys2.length;
  const guiraud1 = n1 > 0 ? Number((v1 / Math.sqrt(n1)).toFixed(2)) : 0;
  const guiraud2 = n2 > 0 ? Number((v2 / Math.sqrt(n2)).toFixed(2)) : 0;
  const rawTtr1 = (!hasCustomWordRules ? s1.vocabularyDiversity : undefined) ?? (n1 > 0 ? Number(((v1 / n1) * 100).toFixed(2)) : 0);
  const rawTtr2 = (!hasCustomWordRules ? s2.vocabularyDiversity : undefined) ?? (n2 > 0 ? Number(((v2 / n2) * 100).toFixed(2)) : 0);

  // 2. Validate non-empty, positive vectors: Distinguish invalid/corrupt data from valid zero overlap
  if (n1 <= 0 || n2 <= 0 || keys1.length === 0 || keys2.length === 0) {
    return {
      similarity: 0.0,
      sharedWordsCount: 0,
      sharedTopWordsCount: 0,
      rawTtr1: Number.isFinite(rawTtr1) ? rawTtr1 : 0,
      rawTtr2: Number.isFinite(rawTtr2) ? rawTtr2 : 0,
      guiraud1: Number.isFinite(guiraud1) ? guiraud1 : 0,
      guiraud2: Number.isFinite(guiraud2) ? guiraud2 : 0,
      isValid: false,
      errorMessage: 'Invalid or empty vocabulary data: word count or vocabulary vector is zero'
    };
  }

  // 3. Guard against identical self-comparison with valid non-empty data
  // Short-circuit to 100.0% ONLY when the frequency maps are identically referenced (freq1 === freq2),
  // OR when comparing the exact same surah in the same mushaf without divergent/custom inputs
  const isIdenticalSource = (freq1 === freq2) || (
    Boolean(s1.number && s1.number === s2.number) &&
    m1 === m2 &&
    !customFrequencies1 && !customFrequencies2 &&
    !options?.customCorpus
  );

  if (isIdenticalSource && n1 > 0) {
    return {
      similarity: 100.0,
      sharedWordsCount: v1,
      sharedTopWordsCount: v1,
      rawTtr1,
      rawTtr2: rawTtr1,
      guiraud1,
      guiraud2: guiraud1,
      isValid: true
    };
  }

  // 4. Compute relative frequencies and intersection/union sums
  // Use sorted keys to ensure strict deterministic floating point symmetry: WJ(A, B) === WJ(B, A)
  const allWords = Array.from(new Set([...keys1, ...keys2])).sort();
  let intersectionSum = 0;
  let unionSum = 0;
  let sharedWordsCount = 0;
  const sharedWordsList: { word: string; minProb: number }[] = [];

  for (let i = 0; i < allWords.length; i++) {
    const w = allWords[i];
    const count1 = Number(freq1[w]);
    const count2 = Number(freq2[w]);

    const validCount1 = Number.isFinite(count1) && count1 > 0 ? count1 : 0;
    const validCount2 = Number.isFinite(count2) && count2 > 0 ? count2 : 0;

    const p1 = validCount1 / n1;
    const p2 = validCount2 / n2;

    const minProb = Math.min(p1, p2);
    const maxProb = Math.max(p1, p2);

    if (minProb > 0) {
      sharedWordsCount++;
      sharedWordsList.push({ word: w, minProb });
    }

    intersectionSum += minProb;
    unionSum += maxProb;
  }

  // 5. Calculate Weighted Jaccard
  let similarity = 0;
  if (unionSum > 0) {
    if (Math.abs(unionSum - intersectionSum) < 1e-12) {
      similarity = 100.0;
    } else {
      similarity = (intersectionSum / unionSum) * 100;
    }
  }

  // Sanity check: clamp to [0, 100] and ensure finite
  if (!Number.isFinite(similarity) || similarity < 0) {
    similarity = 0;
  } else if (similarity > 100) {
    similarity = 100;
  }

  sharedWordsList.sort((a, b) => b.minProb - a.minProb);
  const commonWordsSample = sharedWordsList.slice(0, 5).map(x => x.word);

  return {
    similarity, // Full unrounded floating-point precision preserved internally
    sharedWordsCount,
    sharedTopWordsCount: sharedWordsCount, // backward compatibility
    rawTtr1,
    rawTtr2,
    guiraud1,
    guiraud2,
    commonWordsSample,
    isValid: true
  };
}

// 6. Comprehensive Composite Similarity (6 Dimensions)
export function calculateCompositeSimilarity(
  s1: SurahData, 
  s2: SurahData, 
  allSurahs: SurahData[],
  categorySymbols?: string[],
  options?: VocabularySimilarityOptions
): number {
  if (!s1 || !s2 || typeof s1 !== 'object' || typeof s2 !== 'object') {
    return -1;
  }
  const l = calculateLettersSimilarity(s1, s2, categorySymbols);
  const p = calculatePhoneticSimilarity(s1, s2).similarity;
  const e = calculateVerseEndingsSimilarity(s1, s2).similarity;
  const d = calculateDiacriticsSimilarity(s1, s2);
  const c = calculateCadenceSimilarity(s1, s2, allSurahs, options?.mushaf);
  const v = calculateVocabularySimilarity(s1, s2, options);

  // If vocabulary data is invalid, the 6D composite metric cannot be computed soundly.
  // Returning -1 cleanly indicates an invalid composite measurement without emitting NaN/Infinity.
  if (!v.isValid) {
    return -1;
  }

  const score = (0.25 * l) + (0.15 * p) + (0.20 * e) + (0.15 * d) + (0.15 * c) + (0.10 * v.similarity);
  return Number(score.toFixed(1));
}

export interface SimilarityResult {
  surah: SurahData;
  similarity: number;
  rank: number;
  detailLabel: string;
  detailValue: string;
  criterion: SimilarityCriterionId;
  isValid?: boolean;
}

// Master query function to rank all other surahs against a target surah by criterion
export function getClosestSurahsByCriterion(
  targetSurah: SurahData,
  allSurahs: SurahData[],
  criterion: SimilarityCriterionId,
  options?: {
    filterRevelation?: 'all' | 'meccan' | 'medinan';
    limit?: number;
    similarityMatrix?: number[][];
    categorySymbols?: string[];
    mushaf?: MushafType;
    customCorpus?: any[];
    profile?: StatisticalStandardProfile;
  }
): SimilarityResult[] {
  const { filterRevelation = 'all', limit = 5, similarityMatrix, categorySymbols } = options || {};

  const candidates = allSurahs.filter(s => {
    if (s.number === targetSurah.number) return false;
    if (filterRevelation === 'meccan' && !s.isMeccan) return false;
    if (filterRevelation === 'medinan' && s.isMeccan) return false;
    return true;
  });

  const scoredList = candidates.map(s => {
    let sim = 0;
    let isValid = true;
    let detailLabel = '';
    let detailValue = '';

    switch (criterion) {
      case 'letters': {
        if (similarityMatrix && similarityMatrix[targetSurah.number - 1]) {
          const raw = similarityMatrix[targetSurah.number - 1][s.number - 1];
          // Contract: raw from similarityMatrix is decimal in [0.0, 1.0]
          sim = Number(((raw ?? 0) * 100).toFixed(1));
        } else {
          sim = calculateLettersSimilarity(targetSurah, s, categorySymbols);
        }
        detailLabel = 'تشابه تردد الحروف';
        detailValue = `${sim}% تقارب متجهي`;
        break;
      }
      case 'phonetics': {
        const res = calculatePhoneticSimilarity(targetSurah, s);
        sim = res.similarity;
        detailLabel = 'المخارج والصفات التجويدية';
        detailValue = `${sim}% تقارب تجويدي`;
        break;
      }
      case 'verse_endings': {
        const res = calculateVerseEndingsSimilarity(targetSurah, s);
        sim = res.similarity;
        detailLabel = 'تطابق قوافي الآيات';
        detailValue = res.topSharedEnding ? `فاصلة مشتركة: ${res.topSharedEnding}` : 'تطابق فواصلي';
        break;
      }
      case 'diacritics': {
        sim = calculateDiacriticsSimilarity(targetSurah, s);
        detailLabel = 'تشابه التشكيل الصوتي';
        detailValue = `${sim}% تجانس حركات`;
        break;
      }
      case 'cadence': {
        sim = calculateCadenceSimilarity(targetSurah, s, allSurahs, options?.mushaf);
        detailLabel = 'تجانس طول الآية';
        detailValue = `معدل: ${s.avgAyahLengthWords} كلمة/آية`;
        break;
      }
      case 'vocabulary': {
        const res = calculateVocabularySimilarity(targetSurah, s, options);
        sim = res.similarity;
        isValid = res.isValid;
        detailLabel = 'الاشتراك اللفظي (جاكارد)';
        detailValue = res.isValid 
          ? `${res.sharedWordsCount} مفردة مشتركة • جيراود: ${res.guiraud2}` 
          : 'بيانات معجمية غير متوفرة';
        break;
      }
      case 'composite': {
        sim = calculateCompositeSimilarity(targetSurah, s, allSurahs, categorySymbols, options);
        isValid = sim >= 0;
        detailLabel = 'المؤشر التكاملي';
        detailValue = isValid ? 'تكامل سداسي الأبعاد' : 'بيانات غير متوفرة';
        break;
      }
    }

    return {
      surah: s,
      similarity: sim,
      isValid,
      detailLabel,
      detailValue,
      criterion
    };
  });

  // Sort descending by similarity, but invalid items sink to the bottom
  scoredList.sort((a, b) => {
    if (a.isValid === false && b.isValid !== false) return 1;
    if (b.isValid === false && a.isValid !== false) return -1;
    return b.similarity - a.similarity;
  });

  // Take top limit and assign rank
  return scoredList.slice(0, limit).map((item, idx) => ({
    ...item,
    rank: idx + 1
  }));
}

// =========================================================================
// دوال التجانس متعدد الأبعاد لعناقيد الصحابة السبعة (1-√JSD، الإيقاع 3D، فضاء CLR)
// =========================================================================

export interface DistributionSummary {
  mean: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  pairCount: number;
}

export function summarizeValuesDistribution(values: number[]): DistributionSummary {
  const valid = values.filter(v => Number.isFinite(v)).slice().sort((a, b) => a - b);
  const n = valid.length;
  if (n === 0) {
    return { mean: 0, median: 0, q1: 0, q3: 0, iqr: 0, pairCount: 0 };
  }

  const quantile = (sorted: number[], q: number): number => {
    if (sorted.length === 1) return sorted[0];
    const pos = (sorted.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    const next = sorted[base + 1] !== undefined ? sorted[base + 1] : sorted[base];
    return sorted[base] + rest * (next - sorted[base]);
  };

  const sum = valid.reduce((acc, v) => acc + v, 0);
  const median = quantile(valid, 0.5);
  const q1 = quantile(valid, 0.25);
  const q3 = quantile(valid, 0.75);

  return {
    mean: sum / n,
    median,
    q1,
    q3,
    iqr: q3 - q1,
    pairCount: n,
  };
}

/**
 * تشابه التوزيع الحرفي القائم على جذر تباعد جينسن–شانون المطبّع:
 * S_JSD = (1 - sqrt(JSD_norm(p_A, p_B))) × 100
 */
export function calculateJSDLetterSimilarity(
  s1: SurahData,
  s2: SurahData,
  categorySymbols?: string[]
): number {
  const letters =
    categorySymbols && categorySymbols.length > 0
      ? categorySymbols
      : (s1.letters?.plainCounts
          ? Object.keys(s1.letters.plainCounts)
          : (s1.letters?.plainPercentages ? Object.keys(s1.letters.plainPercentages) : ARABIC_LETTERS));

  if (letters.length === 0) return 0;

  const raw1: number[] = [];
  const raw2: number[] = [];
  let sum1 = 0;
  let sum2 = 0;

  const hasCounts1 = Boolean(s1.letters?.plainCounts && Object.keys(s1.letters.plainCounts).length > 0);
  const hasCounts2 = Boolean(s2.letters?.plainCounts && Object.keys(s2.letters.plainCounts).length > 0);

  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    const v1 = hasCounts1 ? (s1.letters?.plainCounts?.[l] ?? 0) : (s1.letters?.plainPercentages?.[l] ?? 0);
    const v2 = hasCounts2 ? (s2.letters?.plainCounts?.[l] ?? 0) : (s2.letters?.plainPercentages?.[l] ?? 0);
    const safe1 = Number.isFinite(v1) && v1 > 0 ? v1 : 0;
    const safe2 = Number.isFinite(v2) && v2 > 0 ? v2 : 0;
    raw1.push(safe1);
    raw2.push(safe2);
    sum1 += safe1;
    sum2 += safe2;
  }

  if (sum1 <= 0 || sum2 <= 0) return 0;

  let jsdSum = 0;
  for (let i = 0; i < letters.length; i++) {
    const p = raw1[i] / sum1;
    const q = raw2[i] / sum2;
    const m = 0.5 * (p + q);
    if (m <= 0) continue;
    if (p > 0) jsdSum += p * Math.log(p / m);
    if (q > 0) jsdSum += q * Math.log(q / m);
  }

  const jsdNorm = Math.max(0, Math.min(1, jsdSum / (2 * Math.LN2)));
  return Math.max(0, Math.min(100, (1 - Math.sqrt(jsdNorm)) * 100));
}

/**
 * تشابه الإيقاع الهندسي ثلاثي الأبعاد (Cadence 3D) بعد استبعاد avgAyahLengthChars المكرر خطياً:
 * السمات: avgAyahLengthWords، verseLengthStdDev، avgWordLength.
 */
export function calculateCadence3DSimilarity(
  s1: SurahData,
  s2: SurahData,
  allSurahs: SurahData[],
  corpusId?: string
): number {
  const bounds = getCadenceBounds(allSurahs, corpusId);
  const keys: (keyof Pick<CadenceBounds, 'avgAyahLengthWords' | 'verseLengthStdDev' | 'avgWordLength'>)[] = [
    'avgAyahLengthWords',
    'verseLengthStdDev',
    'avgWordLength',
  ];

  let sumSq = 0;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const range = (bounds[k].max - bounds[k].min) || 1;
    const v1 = ((s1[k] || 0) - bounds[k].min) / range;
    const v2 = ((s2[k] || 0) - bounds[k].min) / range;
    const diff = v1 - v2;
    sumSq += diff * diff;
  }

  const dist = Math.sqrt(sumSq) / Math.sqrt(keys.length);
  return Math.max(0, 1 - dist) * 100;
}

export interface CLRSurahDistanceItem {
  surahNumber: number;
  surahName: string;
  distance: number;
  modifiedZ: number | null;
}

export interface ClusterCLRProfile {
  clusterSize: number;
  dimensions: number;
  isOutlierTestEligible: boolean;
  eligibilityNote: string;
  furthestSurahNumber: number | null;
  furthestSurahName: string;
  maxDistance: number;
  medianDistance: number;
  mad: number;
  maxModifiedZ: number | null;
  outlierThreshold: number;
  outlierCount: number | null;
  surahDistances: CLRSurahDistanceItem[];
}

/**
 * تحليل مركز العنقود ومسافات السور في فضاء CLR بتنعيم جيفريز (α = 0.5 على التكرارات الخام).
 * العتبة المعتمدة للشذوذ: M_i > 3.5، وتُقيّد الأهلية الاستدلالية بـ n >= 10 و MAD > 0.
 */
export function computeClusterCLRProfile(
  clusterSurahs: SurahData[],
  categorySymbols?: string[]
): ClusterCLRProfile {
  const outlierThreshold = 3.5;
  const n = clusterSurahs.length;

  const letters =
    categorySymbols && categorySymbols.length > 0
      ? categorySymbols
      : (clusterSurahs[0]?.letters?.plainCounts
          ? Object.keys(clusterSurahs[0].letters.plainCounts)
          : ARABIC_LETTERS);
  const D = letters.length;

  if (n === 0 || D < 2) {
    return {
      clusterSize: n,
      dimensions: D,
      isOutlierTestEligible: false,
      eligibilityNote: 'بيانات غير كافية لحساب فضاء CLR.',
      furthestSurahNumber: null,
      furthestSurahName: '',
      maxDistance: 0,
      medianDistance: 0,
      mad: 0,
      maxModifiedZ: null,
      outlierThreshold,
      outlierCount: null,
      surahDistances: [],
    };
  }

  // 1. Jeffreys prior smoothing on raw counts -> CLR vectors
  const clrVectors: number[][] = [];
  for (let i = 0; i < n; i++) {
    const s = clusterSurahs[i];
    const counts: number[] = [];
    let totalCount = 0;

    const hasRawCounts = Boolean(s.letters?.plainCounts && Object.keys(s.letters.plainCounts).length > 0);
    for (let d = 0; d < D; d++) {
      const l = letters[d];
      const rawVal = hasRawCounts
        ? (s.letters?.plainCounts?.[l] ?? 0)
        : ((s.letters?.plainPercentages?.[l] ?? 0) / 100) * (s.letters?.totalLettersPlain || s.totalChars || 100);
      const safe = Number.isFinite(rawVal) && rawVal > 0 ? rawVal : 0;
      counts.push(safe);
      totalCount += safe;
    }

    const denom = totalCount + 0.5 * D;
    const logs: number[] = [];
    let logSum = 0;
    for (let d = 0; d < D; d++) {
      const pHat = (counts[d] + 0.5) / denom;
      const lg = Math.log(pHat);
      logs.push(lg);
      logSum += lg;
    }
    const meanLog = logSum / D;
    clrVectors.push(logs.map(lg => lg - meanLog));
  }

  // 2. Arithmetic centroid in CLR space (isomorphic to closed geometric mean on simplex)
  const centroid = new Array<number>(D).fill(0);
  for (let i = 0; i < n; i++) {
    for (let d = 0; d < D; d++) {
      centroid[d] += clrVectors[i][d] / n;
    }
  }

  // 3. Euclidean (Aitchison) distance from centroid
  const rawDistances: number[] = [];
  for (let i = 0; i < n; i++) {
    let sq = 0;
    for (let d = 0; d < D; d++) {
      const diff = clrVectors[i][d] - centroid[d];
      sq += diff * diff;
    }
    rawDistances.push(Math.sqrt(sq));
  }

  const medianOf = (arr: number[]): number => {
    const sorted = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
  };

  const medianDistance = medianOf(rawDistances);
  const absDevs = rawDistances.map(d => Math.abs(d - medianDistance));
  const mad = medianOf(absDevs);

  // Small clusters (n < 10) lack statistical reliability for MAD-based outlier testing
  const isOutlierTestEligible = n >= 10 && mad > 1e-9;

  const surahDistances: CLRSurahDistanceItem[] = clusterSurahs.map((s, idx) => {
    const d = rawDistances[idx];
    const modifiedZ = isOutlierTestEligible ? (0.6745 * Math.abs(d - medianDistance)) / mad : null;
    return {
      surahNumber: s.number,
      surahName: s.name,
      distance: d,
      modifiedZ,
    };
  });

  surahDistances.sort((a, b) => b.distance - a.distance);
  const furthest = surahDistances[0];

  const validZs = surahDistances.map(x => x.modifiedZ).filter((z): z is number => z !== null);
  const maxModifiedZ = validZs.length > 0 ? Math.max(...validZs) : null;
  const outlierCount = isOutlierTestEligible
    ? validZs.filter(z => z > outlierThreshold).length
    : null;

  const eligibilityNote = !isOutlierTestEligible
    ? `عنقود صغير الحجم (n = ${n} < 10) — تُعرض المسافة الوصفية عن المركز فقط دون تعميم استدلالي حول وجود الشذوذ أو انتفائه.`
    : outlierCount === 0
      ? `لا تتجاوز أي سورة عتبة الشذوذ (M_i > ${outlierThreshold})؛ السورة المذكورة هي الأبعد عن مركز العنقود فقط.`
      : `تتجاوز ${outlierCount} سورة عتبة M_i > ${outlierThreshold}.`;

  return {
    clusterSize: n,
    dimensions: D,
    isOutlierTestEligible,
    eligibilityNote,
    furthestSurahNumber: furthest?.surahNumber ?? null,
    furthestSurahName: furthest?.surahName ?? '',
    maxDistance: furthest?.distance ?? 0,
    medianDistance,
    mad,
    maxModifiedZ,
    outlierThreshold,
    outlierCount,
    surahDistances,
  };
}

