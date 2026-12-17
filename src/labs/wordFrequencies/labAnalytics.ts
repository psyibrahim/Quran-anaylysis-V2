import {
  OrthographicPolicyConfig,
  WordFrequencyRecord,
  WordFrequencyRepository,
} from './types';
import { buildGraphicKey } from './unicodePolicy';
import { WordFamilyGroup } from './wordFamilyGrouping';
import { parseSearchQuery } from '../../search';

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
 * حساب ملخص التوزيع الترددي على مستوى الصيغ المجمعة بالمنهجية الموحدة
 * (الكلمة بلواصقها وضمائرها أو الاحتواء الجزئي) دون تعديل المستودع الأصلي.
 */
export function computeGroupedFrequencyDistributionSummary(
  groups: readonly WordFamilyGroup[],
  totalWords: number
): readonly FrequencyBucketSummary[] {
  const buckets = [
    { id: 'hapax', labelAr: 'تكرار واحد (1)', min: 1, max: 1, unique: 0, occs: 0 },
    { id: 'low', labelAr: 'منخفض (2 – 5)', min: 2, max: 5, unique: 0, occs: 0 },
    { id: 'medium', labelAr: 'متوسط (6 – 20)', min: 6, max: 20, unique: 0, occs: 0 },
    { id: 'high', labelAr: 'مرتفع (21 – 100)', min: 21, max: 100, unique: 0, occs: 0 },
    { id: 'very_high', labelAr: 'غزير (أكثر من 100)', min: 101, max: Number.POSITIVE_INFINITY, unique: 0, occs: 0 },
  ];

  for (const grp of groups) {
    for (const b of buckets) {
      if (grp.totalCount >= b.min && grp.totalCount <= b.max) {
        b.unique++;
        b.occs += grp.totalCount;
        break;
      }
    }
  }

  const totalGroups = groups.length || 1;
  const safeTotalWords = totalWords || 1;

  return buckets.map(b => ({
    id: b.id,
    labelAr: b.labelAr,
    uniqueWordsCount: b.unique,
    totalOccurrencesCount: b.occs,
    wordsSharePercent: Number(((b.unique / totalGroups) * 100).toFixed(2)),
    occurrencesSharePercent: Number(((b.occs / safeTotalWords) * 100).toFixed(2)),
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
      const strippedQuery = buildGraphicKey(termTrimmed);
      const plainFallback = strippedQuery
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/\u0670/g, '')
        .replace(/[\u06E5\u06E6\u06E7\u06E8]/g, '');
      return {
        trimmed: termTrimmed,
        strippedQuery,
        plainFallback,
        endsAtWordBoundary: spec.boundaryMode === 'ends_at_word_boundary',
      };
    })
    .filter(spec => spec.trimmed.length > 0);

  if (termSpecs.length === 0) {
    return repo.sortedByCountDesc.slice(0, limit);
  }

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
      termSpecs.some(
        spec =>
          key === spec.trimmed ||
          (spec.strippedQuery && key === spec.strippedQuery) ||
          rec.rawForms.some(rf => rf.rawText === spec.trimmed)
      )
    ) {
      exactMatches.push(rec);
    } else if (
      termSpecs.some(
        spec =>
          !spec.endsAtWordBoundary &&
          ((spec.strippedQuery && key.startsWith(spec.strippedQuery)) ||
            (spec.plainFallback && keyPlain.startsWith(spec.plainFallback)))
      )
    ) {
      prefixMatches.push(rec);
    } else if (
      termSpecs.some(spec => {
        if (spec.endsAtWordBoundary) {
          return (
            Boolean(spec.strippedQuery && key.endsWith(spec.strippedQuery)) ||
            Boolean(spec.plainFallback && keyPlain.endsWith(spec.plainFallback)) ||
            rec.graphicVariants.some(
              v => Boolean(spec.strippedQuery && v.graphicKey.endsWith(spec.strippedQuery))
            )
          );
        }
        return (
          Boolean(spec.strippedQuery && key.includes(spec.strippedQuery)) ||
          Boolean(spec.plainFallback && keyPlain.includes(spec.plainFallback)) ||
          rec.graphicVariants.some(
            v => Boolean(spec.strippedQuery && v.graphicKey.includes(spec.strippedQuery))
          )
        );
      })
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

export type TopWordsBreakdownMode = 'grouped_families' | 'repository_keys' | 'raw_forms';

export interface CustomDisplayFormGroup {
  readonly id: string;
  readonly label: string;
  readonly memberKeys: readonly string[];
}

export interface TopWordsMemberDetail {
  readonly key: string;
  readonly count: number;
  readonly primaryRawForm: string;
  readonly rawFormsCount: number;
}

export interface TopWordsDisplayRow {
  readonly rowId: string;
  readonly isCustomGroup: boolean;
  readonly isFamilyGroup?: boolean;
  readonly familyGroupId?: string;
  readonly displayKey: string;
  readonly count: number;
  readonly sharePercent: number;
  readonly primaryRawForm: string;
  readonly members: readonly TopWordsMemberDetail[];
  readonly sourceRecordKey: string;
}

export interface CustomGroupPreviewSummary {
  readonly label: string;
  readonly members: readonly TopWordsMemberDetail[];
  readonly membersCount: number;
  readonly totalCount: number;
  readonly sharePercent: number;
  readonly totalRawFormsCount: number;
}

const rawFormsSortedCache = new WeakMap<
  WordFrequencyRepository,
  readonly TopWordsDisplayRow[]
>();

function getSortedRawFormRows(
  repo: WordFrequencyRepository
): readonly TopWordsDisplayRow[] {
  const cached = rawFormsSortedCache.get(repo);
  if (cached) return cached;

  const totalWords = repo.totalWords || 1;
  const rows: TopWordsDisplayRow[] = [];

  for (const rec of repo.sortedByCountDesc) {
    for (const rf of rec.rawForms) {
      rows.push({
        rowId: `raw:${rec.key}:${rf.rawText}`,
        isCustomGroup: false,
        displayKey: rf.rawText,
        count: rf.count,
        sharePercent: (rf.count / totalWords) * 100,
        primaryRawForm: rec.key,
        members: [
          {
            key: rec.key,
            count: rf.count,
            primaryRawForm: rf.rawText,
            rawFormsCount: 1,
          },
        ],
        sourceRecordKey: rec.key,
      });
    }
  }

  rows.sort(
    (a, b) => b.count - a.count || a.displayKey.localeCompare(b.displayKey)
  );
  rawFormsSortedCache.set(repo, rows);
  return rows;
}

/**
 * معاينة الصيغ الداخلة في مجموعة دمج مؤقتة قبل اعتمادها في الجدول،
 * دون أي تعديل على مفاتيح المستودع أو تكراراتها الأصلية.
 */
export function previewCustomFormGroup(
  repo: WordFrequencyRepository,
  label: string,
  memberKeys: readonly string[]
): CustomGroupPreviewSummary {
  const seen = new Set<string>();
  const members: TopWordsMemberDetail[] = [];
  let totalCount = 0;
  let totalRawFormsCount = 0;

  for (const key of memberKeys) {
    if (seen.has(key)) continue;
    const rec = repo.recordsByKey.get(key);
    if (!rec) continue;
    seen.add(key);
    totalCount += rec.count;
    totalRawFormsCount += rec.rawForms.length;
    members.push({
      key: rec.key,
      count: rec.count,
      primaryRawForm: rec.rawForms[0]?.rawText ?? rec.key,
      rawFormsCount: rec.rawForms.length,
    });
  }

  members.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const resolvedLabel =
    label.trim() ||
    (members.length > 0
      ? `مجموعة: ${members[0].key}${members.length > 1 ? ` (+${members.length - 1})` : ''}`
      : 'مجموعة فارغة');

  return {
    label: resolvedLabel,
    members,
    membersCount: members.length,
    totalCount,
    sharePercent: repo.totalWords > 0 ? (totalCount / repo.totalWords) * 100 : 0,
    totalRawFormsCount,
  };
}

export interface BuildTopWordsDisplayOptions {
  readonly limit: number;
  readonly groupingEnabled: boolean;
  readonly customGroups: readonly CustomDisplayFormGroup[];
  readonly breakdownMode: TopWordsBreakdownMode;
  readonly familyGroups?: readonly WordFamilyGroup[];
}

export function buildGroupedFamilyTopWordsRows(
  groups: readonly WordFamilyGroup[],
  totalWords: number,
  limit: number
): readonly TopWordsDisplayRow[] {
  const safeTotalWords = totalWords || 1;
  return groups.slice(0, limit).map(group => ({
    rowId: `family:${group.id}`,
    isCustomGroup: false,
    isFamilyGroup: true,
    familyGroupId: group.id,
    displayKey: group.displayKey,
    count: group.totalCount,
    sharePercent: (group.totalCount / safeTotalWords) * 100,
    primaryRawForm: group.forms.map(f => f.primaryRawForm).slice(0, 3).join(' · '),
    members: group.forms.map(f => ({
      key: f.key,
      count: f.count,
      primaryRawForm: f.primaryRawForm,
      rawFormsCount: f.record.rawForms.length,
    })),
    sourceRecordKey: group.primaryRecordKey,
  }));
}

/**
 * بناء صفوف جدول «أكثر الكلمات تكراراً» للعرض:
 * - في وضع 'grouped_families': يعرض المجموعات العائلية الموحدة (الكلمة بلواصقها وضمائرها أو الاحتواء الجزئي)
 * - عند تعطيل الدمج: تعرض الصيغ مستقلة بتكرارها الحقيقي (مفاتيح المستوى النشط أو الصيغ القرآنية الأصلية منفصلة)
 * - عند تفعيل الدمج المخصص: تُجمع تكرارات الصيغ المختارة في سطر مجموعة واحد مؤقت مع إبقاء بقية الصيغ مستقلة
 */
export function buildTopWordsDisplayRows(
  repo: WordFrequencyRepository,
  options: BuildTopWordsDisplayOptions
): readonly TopWordsDisplayRow[] {
  const { limit, groupingEnabled, customGroups, breakdownMode, familyGroups } = options;
  const totalWords = repo.totalWords || 1;

  if (!groupingEnabled && breakdownMode === 'grouped_families' && familyGroups) {
    return buildGroupedFamilyTopWordsRows(familyGroups, totalWords, limit);
  }

  if (!groupingEnabled && breakdownMode === 'raw_forms') {
    return getSortedRawFormRows(repo).slice(0, limit);
  }

  const claimedKeys = new Set<string>();
  const mergedRows: TopWordsDisplayRow[] = [];

  if (groupingEnabled && customGroups.length > 0) {
    for (const group of customGroups) {
      const unclaimedKeys = group.memberKeys.filter(k => !claimedKeys.has(k));
      const preview = previewCustomFormGroup(repo, group.label, unclaimedKeys);
      if (preview.membersCount === 0) continue;

      for (const m of preview.members) {
        claimedKeys.add(m.key);
      }

      mergedRows.push({
        rowId: `group:${group.id}`,
        isCustomGroup: true,
        displayKey: preview.label,
        count: preview.totalCount,
        sharePercent: preview.sharePercent,
        primaryRawForm: preview.members.map(m => m.primaryRawForm).slice(0, 3).join(' · '),
        members: preview.members,
        sourceRecordKey: preview.members[0].key,
      });
    }
  }

  if (mergedRows.length === 0) {
    return repo.sortedByCountDesc.slice(0, limit).map(rec => ({
      rowId: `key:${rec.key}`,
      isCustomGroup: false,
      displayKey: rec.key,
      count: rec.count,
      sharePercent: (rec.count / totalWords) * 100,
      primaryRawForm: rec.rawForms[0]?.rawText ?? rec.key,
      members: [
        {
          key: rec.key,
          count: rec.count,
          primaryRawForm: rec.rawForms[0]?.rawText ?? rec.key,
          rawFormsCount: rec.rawForms.length,
        },
      ],
      sourceRecordKey: rec.key,
    }));
  }

  const combined: TopWordsDisplayRow[] = [...mergedRows];
  for (const rec of repo.sortedByCountDesc) {
    if (claimedKeys.has(rec.key)) continue;
    combined.push({
      rowId: `key:${rec.key}`,
      isCustomGroup: false,
      displayKey: rec.key,
      count: rec.count,
      sharePercent: (rec.count / totalWords) * 100,
      primaryRawForm: rec.rawForms[0]?.rawText ?? rec.key,
      members: [
        {
          key: rec.key,
          count: rec.count,
          primaryRawForm: rec.rawForms[0]?.rawText ?? rec.key,
          rawFormsCount: rec.rawForms.length,
        },
      ],
      sourceRecordKey: rec.key,
    });
  }

  combined.sort(
    (a, b) => b.count - a.count || a.displayKey.localeCompare(b.displayKey)
  );
  return combined.slice(0, limit);
}

