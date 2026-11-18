/**
 * Unified Quantitative Metrics Registry and Statistical Engine
 * For the Holy Quran Surah Scatter Plot & Analytical Explorer
 *
 * Provides mathematically grounded definitions, unit specifications,
 * Pearson & Spearman correlations, and linear regression models.
 */

import { SurahData } from '../types';
import { PHI, PHI_INV } from './goldenRatio';

/**
 * Standard Canonical Egyptian / King Fahd Chronology
 * Mapping: Surah Number (1 to 114) -> Chronological Revelation Order (1 to 114)
 * Source: Official Tanzil & King Fahd Complex Quranic Mushaf Standard.
 */
export const CANONICAL_REVELATION_ORDER: Record<number, number> = {
  1: 5,   2: 87,  3: 89,  4: 92,  5: 112, 6: 55,  7: 39,  8: 88,  9: 113, 10: 51,
  11: 52, 12: 53, 13: 96, 14: 72, 15: 54, 16: 70, 17: 50, 18: 69, 19: 44, 20: 45,
  21: 73, 22: 103, 23: 74, 24: 102, 25: 42, 26: 47, 27: 48, 28: 49, 29: 85, 30: 84,
  31: 57, 32: 75, 33: 90, 34: 58, 35: 43, 36: 41, 37: 56, 38: 38, 39: 59, 40: 60,
  41: 61, 42: 62, 43: 63, 44: 64, 45: 65, 46: 66, 47: 95, 48: 111, 49: 106, 50: 34,
  51: 67, 52: 76, 53: 23, 54: 37, 55: 97, 56: 46, 57: 94, 58: 105, 59: 101, 60: 91,
  61: 109, 62: 110, 63: 104, 64: 108, 65: 99, 66: 107, 67: 77, 68: 2,  69: 78, 70: 79,
  71: 71, 72: 40, 73: 3,  74: 4,  75: 31, 76: 98, 77: 33, 78: 80, 79: 81, 80: 24,
  81: 7,  82: 82, 83: 86, 84: 83, 85: 27, 86: 36, 87: 8,  88: 68, 89: 10, 90: 35,
  91: 26, 92: 9,  93: 11, 94: 12, 95: 28, 96: 1,  97: 25, 98: 100, 99: 93, 100: 14,
  101: 30, 102: 16, 103: 13, 104: 32, 105: 19, 106: 29, 107: 17, 108: 15, 109: 18, 110: 114,
  111: 6, 112: 22, 113: 20, 114: 21
};

export type MetricCategory = 'size' | 'lexical' | 'order' | 'proportionality';

export type ScatterMetricId =
  // الحجم والأبعاد
  | 'totalWords'
  | 'totalAyahs'
  | 'totalChars'
  | 'avgAyahLengthWords'
  | 'avgAyahLengthChars'
  | 'avgWordLength'
  | 'verseLengthStdDev'
  // التنوع المعجمي
  | 'uniqueWordsCount'
  | 'vocabularyDiversity'
  // الترتيب والموقع
  | 'surahNumber'
  | 'revelationOrder'
  // التناسب والنسبة الذهبية
  | 'ratioToMean'
  | 'ratioToMedian'
  | 'phiConvergencePct'
  | 'phiInvConvergencePct'
  | 'internalAyahsPhiRatio'
  | 'internalAyahsPhiConvergence';

export interface ReferenceLineDef {
  value: number;
  label: string;
  colorLight: string;
  colorDark: string;
  dashArray?: string;
  strokeWidth?: number;
  description: string;
}

export interface DynamicScatterReferenceContext {
  meanAyahs?: number;
  meanWordsPerAyah?: number;
  meanWordLength?: number;
  meccanCount?: number;
  totalSurahs?: number;
  totalWords?: number;
  totalAyahs?: number;
  useAnalyticalUnits?: boolean;
}

export interface ScatterMetricDefinition {
  id: ScatterMetricId;
  nameAr: string;
  nameEn: string;
  symbol: string;
  category: MetricCategory;
  categoryLabelAr: string;
  unit: string;
  description: string;
  mathDefinition: string;
  precision: number;
  getValue: (surah: SurahData, globalMeanWords: number, globalMedianWords: number, useAnalyticalUnits?: boolean) => number;
  formatValue: (val: number) => string;
  getReferenceLines?: (
    globalMeanWords: number,
    globalMedianWords: number,
    dynamicCtx?: DynamicScatterReferenceContext
  ) => ReferenceLineDef[];
}

const getScatterWords = (s: SurahData, useAnalyticalUnits?: boolean): number =>
  useAnalyticalUnits ? (s.totalAnalyticalUnits ?? s.totalWords) : s.totalWords;

export const SCATTER_METRICS: Record<ScatterMetricId, ScatterMetricDefinition> = {
  // 1. حجم السورة وأبعادها
  totalWords: {
    id: 'totalWords',
    nameAr: 'عدد الكلمات',
    nameEn: 'Word Count',
    symbol: 'W',
    category: 'size',
    categoryLabelAr: 'حجم السورة وأبعادها',
    unit: 'كلمة',
    description: 'إجمالي عدد الكلمات في السورة وفق عد المصحف أو معيار التجزئة النشط',
    mathDefinition: 'W = ∑ Words',
    precision: 0,
    getValue: (s, _, __, useAnalyticalUnits) => getScatterWords(s, useAnalyticalUnits),
    formatValue: (v) => `${Math.round(v).toLocaleString()} كلمة`,
    getReferenceLines: (meanWords) => [
      {
        value: meanWords,
        label: `المتوسط القرآني (W̄ = ${meanWords})`,
        colorLight: '#1A5C5C',
        colorDark: '#4FB7B2',
        dashArray: '4 4',
        strokeWidth: 1.5,
        description: 'المتوسط الحسابي العام لعدد كلمات السورة في القرآن'
      },
      {
        value: Number((meanWords * PHI).toFixed(1)),
        label: `النسبة الذهبية الكبرى (φ × W̄ ≈ ${Math.round(meanWords * PHI)})`,
        colorLight: '#B45309',
        colorDark: '#F59E0B',
        dashArray: '5 3',
        strokeWidth: 1.5,
        description: 'المستوى الهندسي الذهبي المباشر (1.618 × W̄)'
      },
      {
        value: Number((meanWords * PHI_INV).toFixed(1)),
        label: `معكوس الذهبية (1/φ × W̄ ≈ ${Math.round(meanWords * PHI_INV)})`,
        colorLight: '#0D9488',
        colorDark: '#2DD4BF',
        dashArray: '5 3',
        strokeWidth: 1.5,
        description: 'المستوى الهندسي لمعكوس النسبة الذهبية (0.618 × W̄)'
      }
    ]
  },

  totalAyahs: {
    id: 'totalAyahs',
    nameAr: 'عدد الآيات',
    nameEn: 'Ayah Count',
    symbol: 'A',
    category: 'size',
    categoryLabelAr: 'حجم السورة وأبعادها',
    unit: 'آية',
    description: 'إجمالي عدد الآيات في السورة وفق العد المعتمد في المصحف النشط',
    mathDefinition: 'A = ∑ Ayahs',
    precision: 0,
    getValue: (s) => s.totalAyahs,
    formatValue: (v) => `${Math.round(v)} آية`,
    getReferenceLines: (_meanWords, _medianWords, ctx) => {
      if (!ctx?.meanAyahs || ctx.meanAyahs <= 0) return [];
      const meanAyahs = Number(ctx.meanAyahs.toFixed(1));
      const ayahsInfo = ctx.totalAyahs && ctx.totalSurahs
        ? `(${ctx.totalAyahs.toLocaleString()} / ${ctx.totalSurahs})`
        : '';
      return [
        {
          value: meanAyahs,
          label: `متوسط الآيات (Ā ≈ ${meanAyahs})`,
          colorLight: '#1A5C5C',
          colorDark: '#4FB7B2',
          dashArray: '4 4',
          strokeWidth: 1.5,
          description: `المتوسط الحسابي لعدد آيات السورة ${ayahsInfo}`.trim()
        }
      ];
    }
  },

  totalChars: {
    id: 'totalChars',
    nameAr: 'عدد الحروف',
    nameEn: 'Character Count',
    symbol: 'C',
    category: 'size',
    categoryLabelAr: 'حجم السورة وأبعادها',
    unit: 'حرف',
    description: 'إجمالي عدد الحروف الهجائية في السورة دون علامات التشكيل',
    mathDefinition: 'C = ∑ Letters',
    precision: 0,
    getValue: (s) => s.totalChars,
    formatValue: (v) => `${Math.round(v).toLocaleString()} حرف`
  },

  avgAyahLengthWords: {
    id: 'avgAyahLengthWords',
    nameAr: 'متوسط طول الآية (بالكلمات)',
    nameEn: 'Mean Words per Ayah',
    symbol: 'W/A',
    category: 'size',
    categoryLabelAr: 'حجم السورة وأبعادها',
    unit: 'كلمة/آية',
    description: 'خارج قسمة عدد كلمات السورة على عدد آياتها',
    mathDefinition: 'W̄_ayah = W / A',
    precision: 2,
    getValue: (s, _, __, useAnalyticalUnits) =>
      Number((getScatterWords(s, useAnalyticalUnits) / Math.max(1, s.totalAyahs)).toFixed(2)),
    formatValue: (v) => `${v.toFixed(2)} كلمة/آية`,
    getReferenceLines: (_meanWords, _medianWords, ctx) => {
      if (!ctx?.meanWordsPerAyah || ctx.meanWordsPerAyah <= 0) return [];
      const meanLen = Number(ctx.meanWordsPerAyah.toFixed(2));
      const unitLabel = ctx.useAnalyticalUnits ? 'وحدة/آية' : 'كلمة/آية';
      const formulaInfo = ctx.totalWords && ctx.totalAyahs
        ? `(${ctx.totalWords.toLocaleString()} / ${ctx.totalAyahs.toLocaleString()})`
        : '';
      return [
        {
          value: meanLen,
          label: `المتوسط القرآني العام (${meanLen} ${unitLabel})`,
          colorLight: '#1A5C5C',
          colorDark: '#4FB7B2',
          dashArray: '4 4',
          strokeWidth: 1.5,
          description: `المعدل الإجمالي لطول الآية في المصحف النشط ${formulaInfo}`.trim()
        }
      ];
    }
  },

  avgAyahLengthChars: {
    id: 'avgAyahLengthChars',
    nameAr: 'متوسط طول الآية (بالحروف)',
    nameEn: 'Mean Chars per Ayah',
    symbol: 'C/A',
    category: 'size',
    categoryLabelAr: 'حجم السورة وأبعادها',
    unit: 'حرف/آية',
    description: 'خارج قسمة عدد حروف السورة على عدد آياتها',
    mathDefinition: 'C̄_ayah = C / A',
    precision: 2,
    getValue: (s) => Number((s.totalChars / Math.max(1, s.totalAyahs)).toFixed(2)),
    formatValue: (v) => `${v.toFixed(2)} حرف/آية`
  },

  avgWordLength: {
    id: 'avgWordLength',
    nameAr: 'متوسط طول الكلمة',
    nameEn: 'Mean Word Length',
    symbol: 'C/W',
    category: 'size',
    categoryLabelAr: 'حجم السورة وأبعادها',
    unit: 'حرف/كلمة',
    description: 'متوسط عدد الحروف في كل كلمة داخل السورة',
    mathDefinition: 'C̄_word = C / W',
    precision: 2,
    getValue: (s, _, __, useAnalyticalUnits) =>
      Number((s.totalChars / Math.max(1, getScatterWords(s, useAnalyticalUnits))).toFixed(2)),
    formatValue: (v) => `${v.toFixed(2)} حرف/كلمة`,
    getReferenceLines: (_meanWords, _medianWords, ctx) => {
      if (!ctx?.meanWordLength || ctx.meanWordLength <= 0) return [];
      const meanWL = Number(ctx.meanWordLength.toFixed(2));
      const unitLabel = ctx.useAnalyticalUnits ? 'حرف/وحدة' : 'حرف/كلمة';
      return [
        {
          value: meanWL,
          label: `المتوسط العام للقرآن (${meanWL} ${unitLabel})`,
          colorLight: '#1A5C5C',
          colorDark: '#4FB7B2',
          dashArray: '4 4',
          strokeWidth: 1.5,
          description: 'معدل عدد حروف الوحدة/الكلمة في عموم المصحف النشط'
        }
      ];
    }
  },

  verseLengthStdDev: {
    id: 'verseLengthStdDev',
    nameAr: 'الانحراف المعياري لأطوال الآيات',
    nameEn: 'Ayah Length StdDev',
    symbol: 'σ_ayah',
    category: 'size',
    categoryLabelAr: 'حجم السورة وأبعادها',
    unit: 'كلمة',
    description: 'مقياس تشتت وتنوع أطوال آيات السورة بالكلمات حول متوسطها',
    mathDefinition: 'σ = √(∑ (l_i - l̄)² / A)',
    precision: 2,
    getValue: (s) => s.verseLengthStdDev || 0,
    formatValue: (v) => `σ = ${v.toFixed(2)}`
  },

  // 2. التنوع المعجمي
  uniqueWordsCount: {
    id: 'uniqueWordsCount',
    nameAr: 'عدد المفردات الفريدة',
    nameEn: 'Unique Vocabulary (Types)',
    symbol: 'V',
    category: 'lexical',
    categoryLabelAr: 'التنوع والمعجم',
    unit: 'مفردة',
    description: 'عدد الكلمات المعجمية المختلفة الواردة في السورة دون تكرار',
    mathDefinition: 'V = |Unique Tokens|',
    precision: 0,
    getValue: (s, _, __, useAnalyticalUnits) =>
      useAnalyticalUnits ? (s.uniqueAnalyticalUnitsCount ?? s.uniqueWordsCount) : s.uniqueWordsCount,
    formatValue: (v) => `${Math.round(v).toLocaleString()} مفردة`
  },

  vocabularyDiversity: {
    id: 'vocabularyDiversity',
    nameAr: 'نسبة التنوع المعجمي (TTR)',
    nameEn: 'Type-Token Ratio (TTR)',
    symbol: 'TTR',
    category: 'lexical',
    categoryLabelAr: 'التنوع والمعجم',
    unit: '%',
    description: 'النسبة المئوية للمفردات الفريدة مقارنة بإجمالي كلمات السورة',
    mathDefinition: 'TTR = (V / W) × 100',
    precision: 1,
    getValue: (s, _, __, useAnalyticalUnits) =>
      useAnalyticalUnits ? (s.analyticalVocabularyDiversity ?? s.vocabularyDiversity) : s.vocabularyDiversity,
    formatValue: (v) => `${v.toFixed(1)}%`,
    getReferenceLines: () => [
      {
        value: 50.0,
        label: 'عتبة التنوع المتوازن (50%)',
        colorLight: '#0D9488',
        colorDark: '#2DD4BF',
        dashArray: '3 3',
        strokeWidth: 1.5,
        description: 'عتبة نصف المفردات فريدة دون تكرار'
      }
    ]
  },

  // 3. الموقع والترتيب القرآني
  surahNumber: {
    id: 'surahNumber',
    nameAr: 'ترتيب المصحف الشريف',
    nameEn: 'Mushaf Order',
    symbol: 'N',
    category: 'order',
    categoryLabelAr: 'الموقع والترتيب القرآني',
    unit: 'ترتيب',
    description: 'الترتيب التوقيفي المعتمد للسورة في المصحف (1 - 114)',
    mathDefinition: '1 ≤ N ≤ 114',
    precision: 0,
    getValue: (s) => s.number,
    formatValue: (v) => `السورة #${Math.round(v)}`,
    getReferenceLines: () => [
      {
        value: 57.5,
        label: 'منتصف المصحف (الحديد 57 / المجادلة 58)',
        colorLight: '#6B7280',
        colorDark: '#9CA3AF',
        dashArray: '4 4',
        strokeWidth: 1.5,
        description: 'نصف المصحف الأول مقابل النصف الثاني'
      }
    ]
  },

  revelationOrder: {
    id: 'revelationOrder',
    nameAr: 'ترتيب النزول الزمني',
    nameEn: 'Revelation Order',
    symbol: 'R',
    category: 'order',
    categoryLabelAr: 'الموقع والترتيب القرآني',
    unit: 'رتبة النزول',
    description: 'ترتيب نزول السورة وفق الرواية المعتمدة في مصحف مجمع الملك فهد',
    mathDefinition: '1 ≤ R ≤ 114',
    precision: 0,
    getValue: (s) => CANONICAL_REVELATION_ORDER[s.number] || s.revelationOrder || s.number,
    formatValue: (v) => `نزول #${Math.round(v)}`,
    getReferenceLines: (_meanWords, _medianWords, ctx) => {
      const totalSurahs = ctx?.totalSurahs ?? 0;
      const meccan = ctx?.meccanCount ?? 0;
      if (totalSurahs <= 0 || meccan <= 0 || meccan >= totalSurahs) return [];
      const medinan = totalSurahs - meccan;
      return [
        {
          value: meccan + 0.5,
          label: `نهاية العهد المكي (${meccan}) وبداية المدني (${meccan + 1})`,
          colorLight: '#059669',
          colorDark: '#34D399',
          dashArray: '4 4',
          strokeWidth: 1.5,
          description: `الانتقال الزمني بين السور المكية (${meccan} سورة) والسور المدنية (${medinan} سورة)`
        }
      ];
    }
  },

  // 4. التناسب الرياضي ومؤشرات النسبة الذهبية
  ratioToMean: {
    id: 'ratioToMean',
    nameAr: 'النسبة إلى المتوسط القرآني (W / W̄)',
    nameEn: 'Ratio to Quran Mean Words',
    symbol: 'W/W̄',
    category: 'proportionality',
    categoryLabelAr: 'التناسب الرياضي والنسبة الذهبية',
    unit: 'معامل',
    description: 'نسبة عدد كلمات/وحدات السورة إلى المتوسط العام للسور في المصحف النشط (W / W̄)',
    mathDefinition: 'Ratio = W / W̄',
    precision: 3,
    getValue: (s, meanWords, _, useAnalyticalUnits) =>
      Number((getScatterWords(s, useAnalyticalUnits) / Math.max(1, meanWords)).toFixed(3)),
    formatValue: (v) => `${v.toFixed(3)}×`,
    getReferenceLines: (meanWords) => {
      const phi2 = Number((PHI * PHI).toFixed(3));
      const phi = Number(PHI.toFixed(3));
      const phiInv = Number(PHI_INV.toFixed(3));
      const phiInv2 = Number((PHI_INV * PHI_INV).toFixed(3));
      return [
        {
          value: phi2,
          label: `φ² = ${phi2} (المربع الذهبي)`,
          colorLight: '#059669',
          colorDark: '#34D399',
          dashArray: '4 4',
          strokeWidth: 1.5,
          description: `مضاعف المربع الذهبي للمتوسط القرآني (≈ ${Math.round(meanWords * PHI * PHI).toLocaleString()})`
        },
        {
          value: phi,
          label: `φ = ${phi} (النسبة الذهبية)`,
          colorLight: '#B45309',
          colorDark: '#F59E0B',
          dashArray: '5 3',
          strokeWidth: 2,
          description: `مستوى النسبة الذهبية المباشرة للمتوسط القرآني (≈ ${Math.round(meanWords * PHI).toLocaleString()})`
        },
        {
          value: 1.000,
          label: `W̄ = 1.000 (المتوسط: ${Math.round(meanWords).toLocaleString()})`,
          colorLight: '#475569',
          colorDark: '#94A3B8',
          dashArray: '3 3',
          strokeWidth: 1.5,
          description: 'خط مساواة المتوسط الحسابي العام لكلمات/وحدات السور'
        },
        {
          value: phiInv,
          label: `1/φ = ${phiInv} (معكوس الذهبية)`,
          colorLight: '#0D9488',
          colorDark: '#2DD4BF',
          dashArray: '5 3',
          strokeWidth: 2,
          description: `مستوى معكوس النسبة الذهبية للمتوسط القرآني (≈ ${Math.round(meanWords * PHI_INV).toLocaleString()})`
        },
        {
          value: phiInv2,
          label: `1/φ² = ${phiInv2} (المعكوس التربيعي)`,
          colorLight: '#0284C7',
          colorDark: '#38BDF8',
          dashArray: '4 4',
          strokeWidth: 1.5,
          description: `مستوى المعكوس الذهبي التربيعي للمتوسط القرآني (≈ ${Math.round(meanWords * PHI_INV * PHI_INV).toLocaleString()})`
        }
      ];
    }
  },

  ratioToMedian: {
    id: 'ratioToMedian',
    nameAr: 'النسبة إلى الوسيط القرآني (W / Med)',
    nameEn: 'Ratio to Quran Median Words',
    symbol: 'W/Med',
    category: 'proportionality',
    categoryLabelAr: 'التناسب الرياضي والنسبة الذهبية',
    unit: 'معامل',
    description: 'نسبة عدد كلمات/وحدات السورة إلى وسيط أحجام السور في المصحف النشط',
    mathDefinition: 'Ratio = W / Median(W)',
    precision: 2,
    getValue: (s, _, medianWords, useAnalyticalUnits) =>
      Number((getScatterWords(s, useAnalyticalUnits) / Math.max(1, medianWords)).toFixed(2)),
    formatValue: (v) => `${v.toFixed(2)}×`,
    getReferenceLines: (_meanWords, medianWords) => [
      {
        value: 1.000,
        label: `الوسيط القرآني (1.00× = ${Math.round(medianWords).toLocaleString()})`,
        colorLight: '#475569',
        colorDark: '#94A3B8',
        dashArray: '3 3',
        strokeWidth: 1.5,
        description: 'خط مساواة وسيط كلمات/وحدات السور (نصف السور أقل ونصفها أكثر)'
      }
    ]
  },

  phiConvergencePct: {
    id: 'phiConvergencePct',
    nameAr: 'القرب النسبي من مستوى φ (1.618)',
    nameEn: 'Proximity to Phi Benchmark',
    symbol: 'φ-Prox',
    category: 'proportionality',
    categoryLabelAr: 'التناسب الرياضي والنسبة الذهبية',
    unit: '%',
    description: 'نسبة قرب عدد كلمات/وحدات السورة من هدف النسبة الذهبية الكبرى (φ × W̄)',
    mathDefinition: 'Convergence = max(0, 100 - (|W/W̄ - φ| / φ) × 100)',
    precision: 1,
    getValue: (s, meanWords, _, useAnalyticalUnits) => {
      const ratio = getScatterWords(s, useAnalyticalUnits) / Math.max(1, meanWords);
      const dev = Math.abs(ratio - PHI);
      return Number(Math.max(0, 100 - (dev / PHI) * 100).toFixed(1));
    },
    formatValue: (v) => `${v.toFixed(1)}%`,
    getReferenceLines: () => [
      {
        value: 90.0,
        label: 'نطاق التطابق الفائق (≥ 90%)',
        colorLight: '#B45309',
        colorDark: '#F59E0B',
        dashArray: '4 4',
        strokeWidth: 1.5,
        description: 'السور التي تبعد أقل من 10% عن الهدف الذهبي المباشر φ'
      }
    ]
  },

  phiInvConvergencePct: {
    id: 'phiInvConvergencePct',
    nameAr: 'القرب النسبي من معكوس الذهبية 1/φ (0.618)',
    nameEn: 'Proximity to 1/Phi Benchmark',
    symbol: '1/φ-Prox',
    category: 'proportionality',
    categoryLabelAr: 'التناسب الرياضي والنسبة الذهبية',
    unit: '%',
    description: 'نسبة قرب عدد كلمات/وحدات السورة من هدف معكوس النسبة الذهبية (1/φ × W̄)',
    mathDefinition: 'Convergence = max(0, 100 - (|W/W̄ - 1/φ| / (1/φ)) × 100)',
    precision: 1,
    getValue: (s, meanWords, _, useAnalyticalUnits) => {
      const ratio = getScatterWords(s, useAnalyticalUnits) / Math.max(1, meanWords);
      const dev = Math.abs(ratio - PHI_INV);
      return Number(Math.max(0, 100 - (dev / PHI_INV) * 100).toFixed(1));
    },
    formatValue: (v) => `${v.toFixed(1)}%`,
    getReferenceLines: () => [
      {
        value: 90.0,
        label: 'نطاق التطابق الفائق (≥ 90%)',
        colorLight: '#0D9488',
        colorDark: '#2DD4BF',
        dashArray: '4 4',
        strokeWidth: 1.5,
        description: 'السور التي تبعد أقل من 10% عن هدف معكوس النسبة الذهبية 1/φ'
      }
    ]
  },

  internalAyahsPhiRatio: {
    id: 'internalAyahsPhiRatio',
    nameAr: 'نسبة مقطعي الآيات عند القطع الذهبي',
    nameEn: 'Internal Ayahs Golden Section Ratio',
    symbol: 'A₁/A₂',
    category: 'proportionality',
    categoryLabelAr: 'التناسب الرياضي والنسبة الذهبية',
    unit: 'نسبة',
    description: 'نسبة المقطع الأكبر إلى المقطع الأصغر عند تقسيم آيات السورة هندسياً بنسبة 61.8%',
    mathDefinition: 'A₁ = round(A × 1/φ), Ratio = A₁ / (A - A₁)',
    precision: 4,
    getValue: (s) => {
      const a = s.totalAyahs;
      const cut = Math.max(1, Math.min(a, Math.round(a * PHI_INV)));
      const minor = Math.max(1, a - cut);
      return Number((cut / minor).toFixed(4));
    },
    formatValue: (v) => `${v.toFixed(4)}`,
    getReferenceLines: () => [
      {
        value: Number(PHI.toFixed(4)),
        label: `φ = ${PHI.toFixed(4)} (الهدف الهندسي المستمر)`,
        colorLight: '#B45309',
        colorDark: '#F59E0B',
        dashArray: '5 3',
        strokeWidth: 1.5,
        description: 'القيمة النظرية للنسبة الذهبية'
      }
    ]
  },

  internalAyahsPhiConvergence: {
    id: 'internalAyahsPhiConvergence',
    nameAr: 'اتساق التقسيم الذهبي لآيات السورة',
    nameEn: 'Internal Verse Cut Harmony %',
    symbol: 'Cut-Harmony',
    category: 'proportionality',
    categoryLabelAr: 'التناسب الرياضي والنسبة الذهبية',
    unit: '%',
    description: 'مدى اقتراب النسبة المتقطعة لآيات السورة من النسبة الذهبية النظرية φ',
    mathDefinition: 'Harmony = max(0, 100 - (|A₁/A₂ - φ| / φ) × 100)',
    precision: 1,
    getValue: (s) => {
      const a = s.totalAyahs;
      const cut = Math.max(1, Math.min(a, Math.round(a * PHI_INV)));
      const minor = Math.max(1, a - cut);
      const ratio = cut / minor;
      const dev = Math.abs(ratio - PHI);
      return Number(Math.max(0, 100 - (dev / PHI) * 100).toFixed(1));
    },
    formatValue: (v) => `${v.toFixed(1)}%`
  }
};

export const METRIC_CATEGORIES: Array<{ key: MetricCategory; labelAr: string }> = [
  { key: 'size', labelAr: 'حجم السورة وأبعادها' },
  { key: 'lexical', labelAr: 'التنوع والمعجم' },
  { key: 'order', labelAr: 'الموقع والترتيب القرآني' },
  { key: 'proportionality', labelAr: 'التناسب الرياضي والنسبة الذهبية' }
];

// Helper to retrieve metric value safely
export function getSurahMetricValue(
  surah: SurahData,
  metricId: ScatterMetricId,
  globalStats?: { meanWords: number; medianWords: number; useAnalyticalUnits?: boolean }
): number {
  const def = SCATTER_METRICS[metricId];
  if (!def) return 0;
  const mean = globalStats?.meanWords && globalStats.meanWords > 0 ? globalStats.meanWords : 1;
  const median = globalStats?.medianWords && globalStats.medianWords > 0 ? globalStats.medianWords : 1;
  const val = def.getValue(surah, mean, median, globalStats?.useAnalyticalUnits);
  return Number.isFinite(val) ? val : 0;
}

// ==========================================
// Statistical Analysis Engine
// ==========================================

export interface SummaryStats {
  n: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  stdDev: number;
}

export function calculateSummaryStats(values: number[]): SummaryStats | null {
  const valid = values.filter(v => Number.isFinite(v));
  const n = valid.length;
  if (n === 0) return null;

  const sum = valid.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;

  const sorted = [...valid].sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const median = n % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

  const min = sorted[0];
  const max = sorted[n - 1];

  const variance = valid.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n > 1 ? n - 1 : 1);
  const stdDev = Math.sqrt(variance);

  return {
    n,
    mean: Number(mean.toFixed(3)),
    median: Number(median.toFixed(3)),
    min: Number(min.toFixed(3)),
    max: Number(max.toFixed(3)),
    stdDev: Number(stdDev.toFixed(3))
  };
}

/**
 * Numerically guarded Pearson Correlation Coefficient (r)
 * Returns null if variance is zero or sample size < 2.
 */
export function calculatePearsonCorrelation(xVals: number[], yVals: number[]): number | null {
  const n = Math.min(xVals.length, yVals.length);
  if (n < 2) return null;

  // Filter valid finite pairs
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const x = xVals[i];
    const y = yVals[i];
    if (Number.isFinite(x) && Number.isFinite(y)) {
      pairs.push([x, y]);
    }
  }

  const validN = pairs.length;
  if (validN < 2) return null;

  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
  }
  const meanX = sumX / validN;
  const meanY = sumY / validN;

  let cov = 0;
  let varX = 0;
  let varY = 0;

  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }

  const denom = Math.sqrt(varX * varY);
  if (denom < 1e-12) return null; // Zero variance on either axis

  const r = cov / denom;
  return Math.max(-1, Math.min(1, Number(r.toFixed(4))));
}

/**
 * Spearman Rank Correlation Coefficient (rho)
 * Safe monotonic association measurement.
 */
export function calculateSpearmanCorrelation(xVals: number[], yVals: number[]): number | null {
  const n = Math.min(xVals.length, yVals.length);
  if (n < 2) return null;

  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const x = xVals[i];
    const y = yVals[i];
    if (Number.isFinite(x) && Number.isFinite(y)) {
      pairs.push([x, y]);
    }
  }

  const validN = pairs.length;
  if (validN < 2) return null;

  // Rank helper with tie-averaging
  function computeRanks(arr: number[]): number[] {
    const sorted = arr.map((val, idx) => ({ val, idx })).sort((a, b) => a.val - b.val);
    const ranks = new Array(arr.length);
    let i = 0;
    while (i < sorted.length) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1].val === sorted[i].val) {
        j++;
      }
      // Average rank for ties (1-based)
      const avgRank = (i + 1 + j + 1) / 2;
      for (let k = i; k <= j; k++) {
        ranks[sorted[k].idx] = avgRank;
      }
      i = j + 1;
    }
    return ranks;
  }

  const ranksX = computeRanks(pairs.map(p => p[0]));
  const ranksY = computeRanks(pairs.map(p => p[1]));

  return calculatePearsonCorrelation(ranksX, ranksY);
}

export interface LinearRegressionResult {
  slope: number;
  intercept: number;
  rSquared: number;
  r: number;
  equation: string;
  predict: (x: number) => number;
}

/**
 * Computes Ordinary Least Squares (OLS) Linear Regression
 */
export function calculateLinearRegression(xVals: number[], yVals: number[]): LinearRegressionResult | null {
  const r = calculatePearsonCorrelation(xVals, yVals);
  if (r === null) return null;

  const n = Math.min(xVals.length, yVals.length);
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const x = xVals[i];
    const y = yVals[i];
    if (Number.isFinite(x) && Number.isFinite(y)) {
      pairs.push([x, y]);
    }
  }

  const validN = pairs.length;
  if (validN < 2) return null;

  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
  }
  const meanX = sumX / validN;
  const meanY = sumY / validN;

  let cov = 0;
  let varX = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    cov += dx * dy;
    varX += dx * dx;
  }

  if (varX < 1e-12) return null;

  const slope = cov / varX;
  const intercept = meanY - slope * meanX;
  const rSquared = Math.max(0, Math.min(1, r * r));

  const sign = intercept >= 0 ? '+' : '-';
  const absIntercept = Math.abs(intercept);
  const equation = `y = ${slope.toFixed(3)}x ${sign} ${absIntercept.toFixed(2)}`;

  return {
    slope: Number(slope.toFixed(4)),
    intercept: Number(intercept.toFixed(3)),
    rSquared: Number(rSquared.toFixed(4)),
    r,
    equation,
    predict: (x: number) => slope * x + intercept
  };
}

/**
 * Qualitative interpretation of correlation coefficient
 */
export function getCorrelationInterpretation(r: number | null): {
  strengthAr: string;
  directionAr: string;
  summaryAr: string;
} {
  if (r === null || !Number.isFinite(r)) {
    return {
      strengthAr: 'غير معرّف',
      directionAr: 'ثابت',
      summaryAr: 'لا يمكن حساب الارتباط لانعدام التباين في أحد المتغيرين'
    };
  }

  const absR = Math.abs(r);
  const directionAr = r > 0.05 ? 'طردي (إيجابي)' : r < -0.05 ? 'عكسي (سلبي)' : 'محايد';

  let strengthAr = 'منعدم أو ضعيف جداً';
  if (absR >= 0.90) {
    strengthAr = 'ارتباط تام / شبه تام';
  } else if (absR >= 0.70) {
    strengthAr = 'ارتباط قوي جداً';
  } else if (absR >= 0.50) {
    strengthAr = 'ارتباط متوسط إلى ملحوظ';
  } else if (absR >= 0.30) {
    strengthAr = 'ارتباط ضعيف';
  }

  const summaryAr = absR < 0.05 
    ? 'لا توجد علاقة خطية ذات دلالة بين المتغيرين'
    : `${strengthAr} بالاتجاه الـ${directionAr} (r = ${r.toFixed(3)})`;

  return { strengthAr, directionAr, summaryAr };
}

/**
 * Generate CSV export text with data dictionary and actual rows
 */
export function generateScatterCSV(
  surahs: SurahData[],
  xDef: ScatterMetricDefinition,
  yDef: ScatterMetricDefinition,
  globalStats: { meanWords: number; medianWords: number; useAnalyticalUnits?: boolean }
): string {
  const lines: string[] = [];

  // Metadata headers
  lines.push('# بصمة السور - مختبر الاستكشاف الكمي والمخطط المبعثر للسور القرآنية');
  lines.push(`# تاريخ التصدير: ${new Date().toISOString()}`);
  lines.push(`# إجمالي السور المصدرة: ${surahs.length}`);
  lines.push(`# المتغير الأفقي (X): ${xDef.nameAr} (${xDef.symbol}) - الوحدة: [${xDef.unit}] - التعريف: ${xDef.description}`);
  lines.push(`# المتغير الرأسي (Y): ${yDef.nameAr} (${yDef.symbol}) - الوحدة: [${yDef.unit}] - التعريف: ${yDef.description}`);
  lines.push('');

  // Column header
  lines.push('Surah_Number,Surah_Name,Revelation_Type,Revelation_Order,Total_Verses,Total_Words,Total_Chars,X_Key,X_Value,X_Unit,Y_Key,Y_Value,Y_Unit');

  // Data rows
  for (const s of surahs) {
    const xVal = getSurahMetricValue(s, xDef.id, globalStats);
    const yVal = getSurahMetricValue(s, yDef.id, globalStats);
    const revOrder = CANONICAL_REVELATION_ORDER[s.number] || s.number;
    const revType = s.revelationType === 'Meccan' ? 'مكية' : 'مدنية';

    const row = [
      s.number,
      `"${s.name}"`,
      revType,
      revOrder,
      s.totalAyahs,
      getScatterWords(s, globalStats.useAnalyticalUnits),
      s.totalChars,
      xDef.id,
      xVal,
      `"${xDef.unit}"`,
      yDef.id,
      yVal,
      `"${yDef.unit}"`
    ];
    lines.push(row.join(','));
  }

  return lines.join('\n');
}
