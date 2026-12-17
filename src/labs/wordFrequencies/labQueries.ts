import {
  OrthographicPolicyConfig,
  WordFrequencyRecord,
  WordFrequencyRepository,
} from './types';
import { buildGraphicKey } from './unicodePolicy';
import {
  applyOrthographicPolicy,
  DEFAULT_CONSERVATIVE_POLICY,
} from './orthographicPolicy';
import { parseSearchQuery } from '../../search';

export interface FrequencyDistributionBucket {
  readonly id: 'hapax' | 'low' | 'medium' | 'high' | 'very_high';
  readonly labelAr: string;
  readonly rangeLabel: string;
  readonly uniqueWordsCount: number;
  readonly totalOccurrences: number;
  readonly shareOfUniquePct: number;
  readonly shareOfOccurrencesPct: number;
}

export interface FrequencyDistributionSummary {
  readonly totalWords: number;
  readonly uniqueWordsCount: number;
  readonly hapaxCount: number;
  readonly hapaxPct: number;
  readonly top10SharePct: number;
  readonly buckets: readonly FrequencyDistributionBucket[];
}

export interface HumanPolicyAxisRow {
  readonly id: string;
  readonly axisLabel: string;
  readonly valueLabel: string;
  readonly isDefault: boolean;
}

/**
 * البحث داخل سجلات المستودع النشط فقط (وفق الرواية والمستوى والسياسة النشطة)
 * دون إعادة بناء التطبيع من الصفر ودون أي بحث جذري.
 */
export function searchRepositoryRecords(
  repo: WordFrequencyRepository,
  rawQuery: string,
  limit = 60
): readonly WordFrequencyRecord[] {
  const parsed = parseSearchQuery(rawQuery);
  if (parsed.kind === 'empty') {
    return repo.sortedByCountDesc.slice(0, limit);
  }
  if (parsed.kind === 'invalid') {
    return [];
  }

  const rawSpecs =
    parsed.parsedTerms && parsed.parsedTerms.length > 0
      ? parsed.parsedTerms
      : parsed.terms.map(t => ({
          raw: t,
          term: t,
          isTrailingSpaceTerminated: false,
          boundaryMode: 'none' as const,
        }));

  const termSpecs = rawSpecs
    .map(spec => {
      const termTrimmed = spec.term.trim();
      const graphicQuery = buildGraphicKey(termTrimmed);
      const effectiveTargetKey =
        repo.level === 'orthographic' && repo.policy && graphicQuery
          ? applyOrthographicPolicy(graphicQuery, repo.riwayah, repo.policy).key
          : graphicQuery;
      const qTerms = Array.from(
        new Set([termTrimmed, graphicQuery, effectiveTargetKey].filter(Boolean))
      );
      return {
        trimmed: termTrimmed,
        qTerms,
        endsAtWordBoundary: spec.boundaryMode === 'ends_at_word_boundary',
      };
    })
    .filter(spec => spec.qTerms.length > 0);

  if (termSpecs.length === 0) {
    return repo.sortedByCountDesc.slice(0, limit);
  }

  const exactMatches: WordFrequencyRecord[] = [];
  const prefixMatches: WordFrequencyRecord[] = [];
  const substringMatches: WordFrequencyRecord[] = [];
  const seenKeys = new Set<string>();

  for (const rec of repo.sortedByCountDesc) {
    if (termSpecs.some(spec => spec.qTerms.some(q => rec.key === q))) {
      exactMatches.push(rec);
      seenKeys.add(rec.key);
      continue;
    }

    let matchedPrefix = false;
    let matchedSubstring = false;

    for (const spec of termSpecs) {
      if (spec.endsAtWordBoundary) {
        const endsKey = spec.qTerms.some(q => rec.key.endsWith(q));
        const endsVariant =
          !endsKey &&
          rec.graphicVariants.some(v => {
            const variantPolicyKey =
              repo.level === 'orthographic' && repo.policy && v.graphicKey
                ? applyOrthographicPolicy(v.graphicKey, repo.riwayah, repo.policy).key
                : v.graphicKey;
            return spec.qTerms.some(
              q => v.graphicKey.endsWith(q) || variantPolicyKey.endsWith(q)
            );
          });
        const endsRaw =
          !endsKey &&
          !endsVariant &&
          rec.rawForms.some(rf => {
            const rawGraphic = buildGraphicKey(rf.rawText);
            const rawPolicyKey =
              repo.level === 'orthographic' && repo.policy && rawGraphic
                ? applyOrthographicPolicy(rawGraphic, repo.riwayah, repo.policy).key
                : rawGraphic;
            return (
              rf.rawText.endsWith(spec.trimmed) ||
              spec.qTerms.some(q => rawGraphic.endsWith(q) || rawPolicyKey.endsWith(q))
            );
          });

        if (endsKey || endsVariant || endsRaw) {
          matchedSubstring = true;
          break;
        }
      } else {
        if (spec.qTerms.some(q => rec.key.startsWith(q))) {
          matchedPrefix = true;
          break;
        }
        const inKey = spec.qTerms.some(q => rec.key.includes(q));
        const inVariant =
          !inKey &&
          rec.graphicVariants.some(v => spec.qTerms.some(q => v.graphicKey.includes(q)));
        const inRaw =
          !inKey &&
          !inVariant &&
          rec.rawForms.some(rf => rf.rawText.includes(spec.trimmed));

        if (inKey || inVariant || inRaw) {
          matchedSubstring = true;
        }
      }
    }

    if (!seenKeys.has(rec.key)) {
      if (matchedPrefix) {
        prefixMatches.push(rec);
        seenKeys.add(rec.key);
      } else if (matchedSubstring) {
        substringMatches.push(rec);
        seenKeys.add(rec.key);
      }
    }

    if (
      exactMatches.length + prefixMatches.length + substringMatches.length >=
      limit * 3
    ) {
      break;
    }
  }

  return [...exactMatches, ...prefixMatches, ...substringMatches].slice(0, limit);
}

/**
 * حساب توزيع التكرارات في المستودع مع ضمان التطابق العددي الكامل:
 * مجموع الكلمات الفريدة عبر الشرائح === repo.uniqueKeysCount
 * ومجموع الورودات عبر الشرائح === repo.totalWords.
 */
export function computeFrequencyDistribution(
  repo: WordFrequencyRepository
): FrequencyDistributionSummary {
  const defs: Array<{
    id: FrequencyDistributionBucket['id'];
    labelAr: string;
    rangeLabel: string;
    min: number;
    max: number;
    uniqueWordsCount: number;
    totalOccurrences: number;
  }> = [
    { id: 'hapax', labelAr: 'الورود المنفرد', rangeLabel: '1', min: 1, max: 1, uniqueWordsCount: 0, totalOccurrences: 0 },
    { id: 'low', labelAr: 'تكرار منخفض', rangeLabel: '2 – 5', min: 2, max: 5, uniqueWordsCount: 0, totalOccurrences: 0 },
    { id: 'medium', labelAr: 'تكرار متوسط', rangeLabel: '6 – 20', min: 6, max: 20, uniqueWordsCount: 0, totalOccurrences: 0 },
    { id: 'high', labelAr: 'تكرار مرتفع', rangeLabel: '21 – 100', min: 21, max: 100, uniqueWordsCount: 0, totalOccurrences: 0 },
    { id: 'very_high', labelAr: 'تكرار واسع', rangeLabel: '> 100', min: 101, max: Number.POSITIVE_INFINITY, uniqueWordsCount: 0, totalOccurrences: 0 },
  ];

  for (const rec of repo.sortedByCountDesc) {
    for (const b of defs) {
      if (rec.count >= b.min && rec.count <= b.max) {
        b.uniqueWordsCount += 1;
        b.totalOccurrences += rec.count;
        break;
      }
    }
  }

  const totalWords = repo.totalWords;
  const uniqueWordsCount = repo.uniqueKeysCount;

  let top10Sum = 0;
  for (let i = 0; i < Math.min(10, repo.sortedByCountDesc.length); i++) {
    top10Sum += repo.sortedByCountDesc[i].count;
  }

  const buckets: FrequencyDistributionBucket[] = defs.map(b => ({
    id: b.id,
    labelAr: b.labelAr,
    rangeLabel: b.rangeLabel,
    uniqueWordsCount: b.uniqueWordsCount,
    totalOccurrences: b.totalOccurrences,
    shareOfUniquePct: uniqueWordsCount > 0 ? (b.uniqueWordsCount / uniqueWordsCount) * 100 : 0,
    shareOfOccurrencesPct: totalWords > 0 ? (b.totalOccurrences / totalWords) * 100 : 0,
  }));

  const hapaxCount = defs[0].uniqueWordsCount;

  return {
    totalWords,
    uniqueWordsCount,
    hapaxCount,
    hapaxPct: uniqueWordsCount > 0 ? (hapaxCount / uniqueWordsCount) * 100 : 0,
    top10SharePct: totalWords > 0 ? (top10Sum / totalWords) * 100 : 0,
    buckets,
  };
}

/**
 * تحويل السياسة الإملائية إلى وصف عربي واضح ومفهوم للباحث دون أي أسماء متغيرات برمجية.
 */
export function describeActivePolicyHuman(
  policy: OrthographicPolicyConfig
): readonly HumanPolicyAxisRow[] {
  const alefText =
    policy.alefPolicy === 'preserve'
      ? 'فصل جميع صور الألف (أ، إ، آ، ٱ، ا)'
      : policy.alefPolicy === 'wasl_only'
        ? 'توحيد ألف الوصل (ٱ ← ا) مع إبقاء الهمزات منفصلة'
        : 'توحيد الألفات والهمزات (أ، إ، آ، ٱ ← ا)';

  const hamzaText =
    policy.hamzaSeatPolicy === 'preserve'
      ? 'الحفاظ على كراسي الهمزة (ؤ، ئ، ٔ، ٕ)'
      : policy.hamzaSeatPolicy === 'unify_to_standalone_hamza'
        ? 'توحيد كراسي الهمزة إلى همزة على السطر (ء)'
        : 'دمج كراسي الهمزة في حروفها (ؤ←و، ئ←ي)';

  const taaText =
    policy.taaMarbutaPolicy === 'separate'
      ? 'فصل التاء المربوطة (ة) عن الهاء (ه)'
      : 'توحيد التاء المربوطة والهاء (ة ← ه)';

  const yaaText =
    policy.yaaPolicy === 'preserve'
      ? 'فصل الياء (ي) والألف المقصورة (ى) والياء الورشية (ے)'
      : policy.yaaPolicy === 'warsh_yeh_barree_only'
        ? 'توحيد الياء الورشية المردودة (ے ← ي) مع فصل الألف المقصورة (ى)'
        : 'توحيد الياء والألف المقصورة والياء المردودة (ى، ے ← ي)';

  const daggerText =
    policy.daggerAlifPolicy === 'preserve'
      ? 'الحفاظ على الألف الخنجرية (ٰ)'
      : 'التحويل السياقي الموثق للألف الخنجرية إلى ألف صريحة';

  const smallText =
    policy.smallLettersPolicy === 'preserve'
      ? 'الحفاظ على الواو والياء الصغيرتين (ۥ، ۦ)'
      : 'تجريد واو/ياء الصلة المتطرفة مع حفظ المتوسطة الأصلية';

  return [
    {
      id: 'alef',
      axisLabel: 'الألفات وألف الوصل',
      valueLabel: alefText,
      isDefault: policy.alefPolicy === DEFAULT_CONSERVATIVE_POLICY.alefPolicy,
    },
    {
      id: 'hamza',
      axisLabel: 'كراسي الهمزة',
      valueLabel: hamzaText,
      isDefault: policy.hamzaSeatPolicy === DEFAULT_CONSERVATIVE_POLICY.hamzaSeatPolicy,
    },
    {
      id: 'taa',
      axisLabel: 'التاء المربوطة والهاء',
      valueLabel: taaText,
      isDefault: policy.taaMarbutaPolicy === DEFAULT_CONSERVATIVE_POLICY.taaMarbutaPolicy,
    },
    {
      id: 'yaa',
      axisLabel: 'الياء والألف المقصورة',
      valueLabel: yaaText,
      isDefault: policy.yaaPolicy === DEFAULT_CONSERVATIVE_POLICY.yaaPolicy,
    },
    {
      id: 'dagger',
      axisLabel: 'الألف الخنجرية',
      valueLabel: daggerText,
      isDefault: policy.daggerAlifPolicy === DEFAULT_CONSERVATIVE_POLICY.daggerAlifPolicy,
    },
    {
      id: 'small',
      axisLabel: 'الواو والياء الصغيرتان',
      valueLabel: smallText,
      isDefault: policy.smallLettersPolicy === DEFAULT_CONSERVATIVE_POLICY.smallLettersPolicy,
    },
  ];
}

/**
 * محاولة مطابقة الكلمة المختارة بأمان عند التبديل بين المستويين أو تغيير سياسة التطبيع،
 * وإرجاع null إذا لم توجد في المستودع الهدف لتفادي بقاء نتائج متقادمة من مستودع آخر.
 */
export function resolveSelectedKeyAcrossSwitch(
  prevSelectedKey: string | null,
  targetRepo: WordFrequencyRepository
): string | null {
  if (!prevSelectedKey) return null;
  if (targetRepo.recordsByKey.has(prevSelectedKey)) {
    return prevSelectedKey;
  }

  const gKey = buildGraphicKey(prevSelectedKey);
  if (gKey && targetRepo.recordsByKey.has(gKey)) {
    return gKey;
  }

  if (targetRepo.level === 'orthographic' && targetRepo.policy && gKey) {
    const orthoKey = applyOrthographicPolicy(
      gKey,
      targetRepo.riwayah,
      targetRepo.policy
    ).key;
    if (targetRepo.recordsByKey.has(orthoKey)) {
      return orthoKey;
    }
  }

  return null;
}
