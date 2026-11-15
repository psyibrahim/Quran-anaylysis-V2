import { tokenizeAyah } from '../../search/tokenizer';
import {
  CollisionGroup,
  CollisionPreviewReport,
  CollisionSampleLocation,
  CollisionVariantDetail,
  GraphicVariantEntry,
  OccurrenceRegistry,
  OrthographicPolicyConfig,
  PolicyComparisonSummary,
  RawFormCount,
  RepositoryIntegrityReport,
  Riwayah,
  WordFrequencyRecord,
  WordFrequencyRepository,
  WordOccurrence,
} from './types';
import { buildGraphicKey } from './unicodePolicy';
import {
  applyOrthographicPolicy,
  buildPolicyId,
  DEFAULT_CONSERVATIVE_POLICY,
} from './orthographicPolicy';

export interface RawSurahInput {
  number: number;
  name?: string;
  ayahs: Array<{
    numberInSurah: number;
    textUthmani: string;
  }>;
}

const nowMs = (): number =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

/**
 * بناء السجل المركزي الثابت لمواضع الكلمات لكل رواية على حدة.
 * يعتمد حصراً على textUthmani وعلى tokenizeAyah (type === 'word') دون المساس بالنص الأصلي.
 * لا يتكرر تخزين هذا السجل عند تغيير سياسات التطبيع.
 */
export function buildOccurrenceRegistry(
  riwayah: Riwayah,
  surahs: readonly RawSurahInput[]
): OccurrenceRegistry {
  const occurrences: WordOccurrence[] = [];
  let totalAyahs = 0;

  for (const surah of surahs) {
    for (const ayah of surah.ayahs) {
      totalAyahs++;
      const tokens = tokenizeAyah(ayah.textUthmani, surah.number, ayah.numberInSurah);
      for (const tok of tokens) {
        if (tok.type !== 'word' || tok.wordIndex === null) continue;
        occurrences.push({
          id: occurrences.length,
          riwayah,
          surah: surah.number,
          ayah: ayah.numberInSurah,
          wordIndex: tok.wordIndex,
          rawText: tok.rawText,
        });
      }
    }
  }

  return {
    riwayah,
    totalAyahs,
    totalWords: occurrences.length,
    occurrences,
    getOccurrence(id: number): WordOccurrence | undefined {
      return occurrences[id];
    },
  };
}

export const GRAPHIC_POLICY_ID = 'graphic:v1';

/**
 * بناء مستودع المستوى السطحي الرسومي (Graphic) الثابت للرواية.
 * مستقل تماماً عن أي إعدادات تطبيع إملائية ولا يتأثر بها.
 */
export function buildGraphicRepository(
  registry: OccurrenceRegistry
): WordFrequencyRepository {
  const start = nowMs();

  interface Acc {
    occurrenceIds: number[];
    rawFormCounts: Map<string, number>;
  }

  const map = new Map<string, Acc>();
  for (const occ of registry.occurrences) {
    const gKey = buildGraphicKey(occ.rawText);
    let acc = map.get(gKey);
    if (!acc) {
      acc = { occurrenceIds: [], rawFormCounts: new Map<string, number>() };
      map.set(gKey, acc);
    }
    acc.occurrenceIds.push(occ.id);
    acc.rawFormCounts.set(occ.rawText, (acc.rawFormCounts.get(occ.rawText) || 0) + 1);
  }

  const recordsByKey = new Map<string, WordFrequencyRecord>();
  const recordsList: WordFrequencyRecord[] = [];

  for (const [key, acc] of map.entries()) {
    const rawForms: RawFormCount[] = Array.from(acc.rawFormCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([rawText, count]) => ({ rawText, count }));

    const variant: GraphicVariantEntry = {
      graphicKey: key,
      count: acc.occurrenceIds.length,
      firstOccurrenceId: acc.occurrenceIds[0],
      occurrenceIds: acc.occurrenceIds,
      rawFormSamples: rawForms.slice(0, 8).map(r => r.rawText),
    };

    const record: WordFrequencyRecord = {
      key,
      level: 'graphic',
      riwayah: registry.riwayah,
      policyId: GRAPHIC_POLICY_ID,
      count: acc.occurrenceIds.length,
      graphicVariants: [variant],
      rawForms,
      occurrenceIds: acc.occurrenceIds,
      isMergedCollision: false,
      mergeReasons: [],
    };
    recordsByKey.set(key, record);
    recordsList.push(record);
  }

  recordsList.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const buildTimeMs = nowMs() - start;

  return {
    riwayah: registry.riwayah,
    level: 'graphic',
    policyId: GRAPHIC_POLICY_ID,
    policy: null,
    registry,
    totalWords: registry.totalWords,
    uniqueKeysCount: recordsList.length,
    recordsByKey,
    sortedByCountDesc: recordsList,
    collisionGroups: [],
    buildTimeMs,
  };
}

function sampleLocationsFromIds(
  registry: OccurrenceRegistry,
  occurrenceIds: readonly number[],
  limit = 6
): CollisionSampleLocation[] {
  const out: CollisionSampleLocation[] = [];
  const cap = Math.min(limit, occurrenceIds.length);
  for (let i = 0; i < cap; i++) {
    const occ = registry.getOccurrence(occurrenceIds[i]);
    if (occ) {
      out.push({
        surah: occ.surah,
        ayah: occ.ayah,
        wordIndex: occ.wordIndex,
        rawText: occ.rawText,
      });
    }
  }
  return out;
}

/**
 * بناء مستودع المستوى السطحي الإملائي (Orthographic) انطلاقاً من المستودع الرسومي
 * دون إعادة تقطيع النص أو تكرار تخزين كائنات المواضع.
 */
export function buildOrthographicRepository(
  graphicRepo: WordFrequencyRepository,
  policy: OrthographicPolicyConfig = DEFAULT_CONSERVATIVE_POLICY
): WordFrequencyRepository {
  const start = nowMs();
  const policyId = buildPolicyId(policy);

  interface OrthoAcc {
    variants: GraphicVariantEntry[];
    rawFormCounts: Map<string, number>;
    occurrenceIds: number[];
    reasons: Set<string>;
  }

  const map = new Map<string, OrthoAcc>();

  for (const gRecord of graphicRepo.sortedByCountDesc) {
    const { key: orthoKey, appliedRules } = applyOrthographicPolicy(
      gRecord.key,
      graphicRepo.riwayah,
      policy
    );
    let acc = map.get(orthoKey);
    if (!acc) {
      acc = {
        variants: [],
        rawFormCounts: new Map<string, number>(),
        occurrenceIds: [],
        reasons: new Set<string>(),
      };
      map.set(orthoKey, acc);
    }

    acc.variants.push(gRecord.graphicVariants[0]);
    for (const id of gRecord.occurrenceIds) {
      acc.occurrenceIds.push(id);
    }
    for (const rf of gRecord.rawForms) {
      acc.rawFormCounts.set(rf.rawText, (acc.rawFormCounts.get(rf.rawText) || 0) + rf.count);
    }
    for (const r of appliedRules) {
      acc.reasons.add(r);
    }
  }

  const recordsByKey = new Map<string, WordFrequencyRecord>();
  const recordsList: WordFrequencyRecord[] = [];
  const collisionGroups: CollisionGroup[] = [];

  for (const [key, acc] of map.entries()) {
    const sortedVariants = [...acc.variants].sort(
      (a, b) => b.count - a.count || a.graphicKey.localeCompare(b.graphicKey)
    );
    const rawForms: RawFormCount[] = Array.from(acc.rawFormCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([rawText, count]) => ({ rawText, count }));

    const isMergedCollision = sortedVariants.length > 1;
    const reasons = isMergedCollision ? Array.from(acc.reasons) : [];

    // ترتيب مراجع المواضع تصاعدياً بحسب ترتيب المصحف
    if (sortedVariants.length > 1) {
      acc.occurrenceIds.sort((a, b) => a - b);
    }

    const record: WordFrequencyRecord = {
      key,
      level: 'orthographic',
      riwayah: graphicRepo.riwayah,
      policyId,
      count: acc.occurrenceIds.length,
      graphicVariants: sortedVariants,
      rawForms,
      occurrenceIds: acc.occurrenceIds,
      isMergedCollision,
      mergeReasons: reasons,
    };
    recordsByKey.set(key, record);
    recordsList.push(record);

    if (isMergedCollision) {
      const variants: CollisionVariantDetail[] = sortedVariants.map(v => ({
        graphicKey: v.graphicKey,
        count: v.count,
        occurrenceIds: v.occurrenceIds,
        sampleLocations: sampleLocationsFromIds(graphicRepo.registry, v.occurrenceIds, 6),
      }));
      collisionGroups.push({
        normalizedKey: key,
        mergedCount: record.count,
        variants,
        reasons,
      });
    }
  }

  recordsList.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  collisionGroups.sort((a, b) => b.mergedCount - a.mergedCount || a.normalizedKey.localeCompare(b.normalizedKey));

  const buildTimeMs = nowMs() - start;

  return {
    riwayah: graphicRepo.riwayah,
    level: 'orthographic',
    policyId,
    policy: { ...policy },
    registry: graphicRepo.registry,
    totalWords: graphicRepo.totalWords,
    uniqueKeysCount: recordsList.length,
    recordsByKey,
    sortedByCountDesc: recordsList,
    collisionGroups,
    buildTimeMs,
  };
}

/**
 * معاينة التصادمات الفعلية قبل تطبيق السياسة الإملائية الجديدة:
 * تكشف بدقة كل مجموعة صيغ كانت متميزة تحت السياسة الحالية (basePolicy) وستندمج معاً تحت السياسة المرشحة (candidatePolicy)،
 * مع تكرار كل صيغة ومجموعها ومواضعها في المصحف والقاعدة المسؤولة عن الدمج.
 */
export function previewOrthographicCollisions(
  graphicRepo: WordFrequencyRepository,
  basePolicy: OrthographicPolicyConfig,
  candidatePolicy: OrthographicPolicyConfig
): CollisionPreviewReport {
  const start = nowMs();
  const basePolicyId = buildPolicyId(basePolicy);
  const candidatePolicyId = buildPolicyId(candidatePolicy);

  interface Bucket {
    baseKeys: Set<string>;
    variants: GraphicVariantEntry[];
    reasons: Set<string>;
    totalCount: number;
  }

  const buckets = new Map<string, Bucket>();

  for (const gRecord of graphicRepo.sortedByCountDesc) {
    const baseRes = applyOrthographicPolicy(gRecord.key, graphicRepo.riwayah, basePolicy);
    const candRes = applyOrthographicPolicy(gRecord.key, graphicRepo.riwayah, candidatePolicy);

    let bucket = buckets.get(candRes.key);
    if (!bucket) {
      bucket = {
        baseKeys: new Set<string>(),
        variants: [],
        reasons: new Set<string>(),
        totalCount: 0,
      };
      buckets.set(candRes.key, bucket);
    }
    bucket.baseKeys.add(baseRes.key);
    bucket.variants.push(gRecord.graphicVariants[0]);
    bucket.totalCount += gRecord.count;

    // نسجل القواعد التي فرّقت أو غيّرت المفتاح عن السياسة الأساسية أو عن الرسم الأصلي
    if (candRes.key !== baseRes.key) {
      for (const r of candRes.appliedRules) {
        bucket.reasons.add(r);
      }
      if (candRes.appliedRules.length === 0) {
        for (const r of baseRes.appliedRules) {
          bucket.reasons.add(`إزالة أثر قاعدة سابقة: ${r}`);
        }
      }
    }
  }

  const groups: CollisionGroup[] = [];
  let totalMergedGraphicTypes = 0;
  let totalAffectedOccurrences = 0;

  for (const [normalizedKey, bucket] of buckets.entries()) {
    // يحدث تصادم جديد عندما تجتمع صيغتان متميزتان في basePolicy تحت مفتاح واحد في candidatePolicy
    if (bucket.baseKeys.size > 1) {
      const sortedVariants = [...bucket.variants].sort(
        (a, b) => b.count - a.count || a.graphicKey.localeCompare(b.graphicKey)
      );
      totalMergedGraphicTypes += sortedVariants.length;
      totalAffectedOccurrences += bucket.totalCount;

      groups.push({
        normalizedKey,
        mergedCount: bucket.totalCount,
        variants: sortedVariants.map(v => ({
          graphicKey: v.graphicKey,
          count: v.count,
          occurrenceIds: v.occurrenceIds,
          sampleLocations: sampleLocationsFromIds(graphicRepo.registry, v.occurrenceIds, 6),
        })),
        reasons: Array.from(bucket.reasons),
      });
    }
  }

  groups.sort((a, b) => b.mergedCount - a.mergedCount || a.normalizedKey.localeCompare(b.normalizedKey));
  const durationMs = nowMs() - start;

  return {
    riwayah: graphicRepo.riwayah,
    basePolicyId,
    candidatePolicyId,
    totalAffectedGroups: groups.length,
    totalMergedGraphicTypes,
    totalAffectedOccurrences,
    groups,
    hasPotentialCollisions: groups.length > 0,
    durationMs,
  };
}

/**
 * استعلامات المستودع الأساسية
 */
export function findByKey(
  repo: WordFrequencyRepository,
  key: string
): WordFrequencyRecord | undefined {
  return repo.recordsByKey.get(key);
}

export function getSortedByFrequency(
  repo: WordFrequencyRepository,
  limit?: number
): readonly WordFrequencyRecord[] {
  if (limit === undefined) return repo.sortedByCountDesc;
  return repo.sortedByCountDesc.slice(0, limit);
}

export function getOccurrencesForKey(
  repo: WordFrequencyRepository,
  key: string
): WordOccurrence[] {
  const record = repo.recordsByKey.get(key);
  if (!record) return [];
  const out: WordOccurrence[] = [];
  for (const id of record.occurrenceIds) {
    const occ = repo.registry.getOccurrence(id);
    if (occ) out.push(occ);
  }
  return out;
}

export function getRawFormsForKey(
  repo: WordFrequencyRepository,
  key: string
): readonly RawFormCount[] {
  return repo.recordsByKey.get(key)?.rawForms ?? [];
}

export function getCollisionReport(
  repo: WordFrequencyRepository
): readonly CollisionGroup[] {
  return repo.collisionGroups;
}

export function comparePolicies(
  repoA: WordFrequencyRepository,
  repoB: WordFrequencyRepository
): PolicyComparisonSummary {
  if (repoA.riwayah !== repoB.riwayah) {
    throw new Error(
      `يُمنع مقارنة مستودعين من روايتين مختلفتين (${repoA.riwayah} vs ${repoB.riwayah}).`
    );
  }
  const keysOnlyInA: string[] = [];
  const keysOnlyInB: string[] = [];
  for (const key of repoA.recordsByKey.keys()) {
    if (!repoB.recordsByKey.has(key)) keysOnlyInA.push(key);
  }
  for (const key of repoB.recordsByKey.keys()) {
    if (!repoA.recordsByKey.has(key)) keysOnlyInB.push(key);
  }
  return {
    riwayah: repoA.riwayah,
    policyAId: repoA.policyId,
    policyBId: repoB.policyId,
    uniqueKeysCountA: repoA.uniqueKeysCount,
    uniqueKeysCountB: repoB.uniqueKeysCount,
    collisionGroupsCountA: repoA.collisionGroups.length,
    collisionGroupsCountB: repoB.collisionGroups.length,
    totalWordsA: repoA.totalWords,
    totalWordsB: repoB.totalWords,
    keysOnlyInA,
    keysOnlyInB,
  };
}

/**
 * التحقق الآلي من سلامة البيانات داخل المستودع
 */
export function verifyRepositoryIntegrity(
  repo: WordFrequencyRepository
): RepositoryIntegrityReport {
  const errors: string[] = [];
  let sumOfRecordCounts = 0;
  const seenOccurrenceIds = new Uint8Array(repo.registry.totalWords);
  let duplicateOccurrenceIdsCount = 0;
  let mismatchedRawTextCount = 0;

  for (const rec of repo.sortedByCountDesc) {
    if (rec.riwayah !== repo.riwayah) {
      errors.push(`تضارب رواية في السجل ${rec.key}: ${rec.riwayah} !== ${repo.riwayah}`);
    }
    if (rec.level !== repo.level) {
      errors.push(`تضارب مستوى في السجل ${rec.key}: ${rec.level} !== ${repo.level}`);
    }
    if (rec.policyId !== repo.policyId) {
      errors.push(`تضارب policyId في السجل ${rec.key}`);
    }
    if (rec.count !== rec.occurrenceIds.length) {
      errors.push(`عدم تطابق count مع طول occurrenceIds للسجل ${rec.key}`);
    }
    sumOfRecordCounts += rec.count;

    for (const id of rec.occurrenceIds) {
      const occ = repo.registry.getOccurrence(id);
      if (!occ) {
        errors.push(`مرجع موضع غير صالح (${id}) في السجل ${rec.key}`);
        continue;
      }
      if (occ.riwayah !== repo.riwayah) {
        errors.push(`تسرب موضع من رواية أخرى في السجل ${rec.key}`);
      }
      if (seenOccurrenceIds[id] === 1) {
        duplicateOccurrenceIdsCount++;
      } else {
        seenOccurrenceIds[id] = 1;
      }
      if (!occ.rawText) {
        mismatchedRawTextCount++;
      }
    }
  }

  let missingOccurrencesCount = 0;
  for (let i = 0; i < seenOccurrenceIds.length; i++) {
    if (seenOccurrenceIds[i] === 0) missingOccurrencesCount++;
  }

  if (sumOfRecordCounts !== repo.registry.totalWords) {
    errors.push(
      `مجموع التكرارات (${sumOfRecordCounts}) لا يساوي عدد كلمات الرواية (${repo.registry.totalWords})`
    );
  }
  if (duplicateOccurrenceIdsCount > 0) {
    errors.push(`تكرار مواضع عددها ${duplicateOccurrenceIdsCount}`);
  }
  if (missingOccurrencesCount > 0) {
    errors.push(`فقدان مواضع عددها ${missingOccurrencesCount}`);
  }
  if (mismatchedRawTextCount > 0) {
    errors.push(`نصوص أصلية فارغة أو مختلة عددها ${mismatchedRawTextCount}`);
  }

  return {
    isValid: errors.length === 0,
    riwayah: repo.riwayah,
    level: repo.level,
    policyId: repo.policyId,
    totalWordsExpected: repo.registry.totalWords,
    sumOfRecordCounts,
    uniqueKeysCount: repo.uniqueKeysCount,
    duplicateOccurrenceIdsCount,
    missingOccurrencesCount,
    mismatchedRawTextCount,
    errors,
  };
}

/**
 * مدير الكاش المرتبط صراحةً بـ (riwayah + level + policyId)
 */
export class WordFrequencyRepositoryCache {
  private readonly cache = new Map<string, WordFrequencyRepository>();
  public hits = 0;
  public misses = 0;

  private makeKey(riwayah: Riwayah, level: 'graphic' | 'orthographic', policyId: string): string {
    return `${riwayah}::${level}::${policyId}`;
  }

  getGraphic(
    riwayah: Riwayah,
    registryFactory: () => OccurrenceRegistry
  ): WordFrequencyRepository {
    const key = this.makeKey(riwayah, 'graphic', GRAPHIC_POLICY_ID);
    const cached = this.cache.get(key);
    if (cached) {
      this.hits++;
      return cached;
    }
    this.misses++;
    const repo = buildGraphicRepository(registryFactory());
    this.cache.set(key, repo);
    return repo;
  }

  getOrthographic(
    riwayah: Riwayah,
    policy: OrthographicPolicyConfig,
    graphicRepoFactory: () => WordFrequencyRepository
  ): WordFrequencyRepository {
    const policyId = buildPolicyId(policy);
    const key = this.makeKey(riwayah, 'orthographic', policyId);
    const cached = this.cache.get(key);
    if (cached) {
      this.hits++;
      return cached;
    }
    this.misses++;
    const repo = buildOrthographicRepository(graphicRepoFactory(), policy);
    this.cache.set(key, repo);
    return repo;
  }

  has(riwayah: Riwayah, level: 'graphic' | 'orthographic', policyId: string): boolean {
    return this.cache.has(this.makeKey(riwayah, level, policyId));
  }

  invalidateOrthographicPolicy(riwayah: Riwayah, policyId: string): boolean {
    return this.cache.delete(this.makeKey(riwayah, 'orthographic', policyId));
  }

  clear(): void {
    this.cache.clear();
    this.hits = 0;
    this.misses = 0;
  }
}
