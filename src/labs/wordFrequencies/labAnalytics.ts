import {
  OrthographicPolicyConfig,
  WordFrequencyRecord,
  WordFrequencyRepository,
} from './types';
import { buildGraphicKey } from './unicodePolicy';

export interface FrequencyBucketSummary {
  readonly id: string;
  readonly labelAr: string;
  readonly uniqueWordsCount: number;
  readonly totalOccurrencesCount: number;
  readonly wordsSharePercent: number;
  readonly occurrencesSharePercent: number;
}

/**
 * حساب ملخص التوزيع الترددي مباشرة من المستودع النشط دون إعادة فهرسة أو تخمين.
 */
export function computeFrequencyDistributionSummary(
  repo: WordFrequencyRepository
): readonly FrequencyBucketSummary[] {
  const buckets = [
    { id: 'hapax', labelAr: 'تكرار واحد (1)', min: 1, max: 1, unique: 0, occs: 0 },
    { id: 'low', labelAr: 'منخفض (2 – 5)', min: 2, max: 5, unique: 0, occs: 0 },
    { id: 'medium', labelAr: 'متوسط (6 – 20)', min: 6, max: 20, unique: 0, occs: 0 },
    { id: 'high', labelAr: 'مرتفع (21 – 100)', min: 21, max: 100, unique: 0, occs: 0 },
    { id: 'very_high', labelAr: 'غزير (أكثر من 100)', min: 101, max: Number.POSITIVE_INFINITY, unique: 0, occs: 0 },
  ];

  for (const rec of repo.sortedByCountDesc) {
    for (const b of buckets) {
      if (rec.count >= b.min && rec.count <= b.max) {
        b.unique++;
        b.occs += rec.count;
        break;
      }
    }
  }

  const totalUnique = repo.uniqueKeysCount || 1;
  const totalWords = repo.totalWords || 1;

  return buckets.map(b => ({
    id: b.id,
    labelAr: b.labelAr,
    uniqueWordsCount: b.unique,
    totalOccurrencesCount: b.occs,
    wordsSharePercent: Number(((b.unique / totalUnique) * 100).toFixed(2)),
    occurrencesSharePercent: Number(((b.occs / totalWords) * 100).toFixed(2)),
  }));
}

/**
 * تطبيع استعلام البحث داخل المستودع للعثور على السجلات المطابقة في المفاتيح أو الصيغ الأصلية
 * دون تعديل مفاتيح المستودع أو قيم التكرار.
 */
export function searchRepositoryRecords(
  repo: WordFrequencyRepository,
  rawQuery: string,
  limit = 60
): readonly WordFrequencyRecord[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return repo.sortedByCountDesc.slice(0, limit);
  }

  const strippedQuery = buildGraphicKey(trimmed);
  const plainFallback = strippedQuery
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/\u0670/g, '')
    .replace(/[\u06E5\u06E6\u06E7\u06E8]/g, '');

  const exactMatches: WordFrequencyRecord[] = [];
  const prefixMatches: WordFrequencyRecord[] = [];
  const substringMatches: WordFrequencyRecord[] = [];

  for (const rec of repo.sortedByCountDesc) {
    const key = rec.key;
    const keyPlain = key
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/\u0670/g, '')
      .replace(/[\u06E5\u06E6\u06E7\u06E8]/g, '');

    if (
      key === trimmed ||
      key === strippedQuery ||
      rec.rawForms.some(rf => rf.rawText === trimmed)
    ) {
      exactMatches.push(rec);
    } else if (
      (strippedQuery && key.startsWith(strippedQuery)) ||
      (plainFallback && keyPlain.startsWith(plainFallback))
    ) {
      prefixMatches.push(rec);
    } else if (
      (strippedQuery && key.includes(strippedQuery)) ||
      (plainFallback && keyPlain.includes(plainFallback)) ||
      rec.graphicVariants.some(v => strippedQuery && v.graphicKey.includes(strippedQuery))
    ) {
      substringMatches.push(rec);
    }

    if (
      exactMatches.length + prefixMatches.length + substringMatches.length >= limit * 2 &&
      exactMatches.length >= limit
    ) {
      break;
    }
  }

  return [...exactMatches, ...prefixMatches, ...substringMatches].slice(0, limit);
}

export interface PolicyAxisSummaryItem {
  readonly axisAr: string;
  readonly valueAr: string;
}

export function describePolicyInArabic(
  policy: OrthographicPolicyConfig
): readonly PolicyAxisSummaryItem[] {
  const alefLabels: Record<OrthographicPolicyConfig['alefPolicy'], string> = {
    preserve: 'حفظ صور الهمزة والألفات منفصلة (أ، إ، آ، ٱ، ا)',
    wasl_only: 'توحيد ألف الوصل فقط (ٱ ← ا)',
    all_alefs: 'توحيد جميع الألفات (أ، إ، آ، ٱ ← ا)',
  };
  const hamzaLabels: Record<OrthographicPolicyConfig['hamzaSeatPolicy'], string> = {
    preserve: 'حفظ كراسي الهمزة (ؤ، ئ، ٔ، ٕ)',
    unify_to_standalone_hamza: 'توحيد كراسي الهمزة إلى همزة على السطر (ء)',
    merge_to_carrier_unsafe: 'دمج الكراسي في حروفها (ؤ←و، ئ←ي)',
  };
  const taaLabels: Record<OrthographicPolicyConfig['taaMarbutaPolicy'], string> = {
    separate: 'فصل التاء المربوطة عن الهاء (ة ≠ ه)',
    unify_to_haa: 'توحيد التاء المربوطة والهاء (ة ← ه)',
  };
  const yaaLabels: Record<OrthographicPolicyConfig['yaaPolicy'], string> = {
    preserve: 'فصل الألف المقصورة والياء والياء المردودة (ى ≠ ي ≠ ے)',
    warsh_yeh_barree_only: 'توحيد الياء الورشية المردودة فقط (ے ← ي)',
    unify_all: 'التوحيد الشامل (ى، ے ← ي)',
  };
  const daggerLabels: Record<OrthographicPolicyConfig['daggerAlifPolicy'], string> = {
    preserve: 'الحفاظ على الألف الخنجرية (ٰ)',
    contextual_alif: 'التحويل السياقي الموثق للألف الخنجرية',
  };
  const smallLabels: Record<OrthographicPolicyConfig['smallLettersPolicy'], string> = {
    preserve: 'الحفاظ على الواو والياء والنون الصغيرة',
    strip_terminal_sila_keep_medial: 'تجريد صلة الضمير المتطرفة مع حفظ المتوسطة',
  };

  return [
    { axisAr: 'الألفات وألف الوصل', valueAr: alefLabels[policy.alefPolicy] },
    { axisAr: 'كراسي الهمزة', valueAr: hamzaLabels[policy.hamzaSeatPolicy] },
    { axisAr: 'التاء المربوطة والهاء', valueAr: taaLabels[policy.taaMarbutaPolicy] },
    { axisAr: 'الياء والألف المقصورة', valueAr: yaaLabels[policy.yaaPolicy] },
    { axisAr: 'الألف الخنجرية', valueAr: daggerLabels[policy.daggerAlifPolicy] },
    { axisAr: 'الواو والياء الصغيرتان', valueAr: smallLabels[policy.smallLettersPolicy] },
  ];
}
