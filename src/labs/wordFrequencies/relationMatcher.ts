import {
  CountFrequencyRelationResult,
  FrequencyRelationDefinition,
  FrequencyRelationResult,
  FrequencyRelationType,
  WordFrequencyRecord,
  WordFrequencyRepository,
} from './types';

/**
 * سجل قابل للتوسع لمطابقات العلاقات الترددية (FrequencyRelationMatcher Registry).
 * يُمنع منعاً باتاً تسجيل أي علاقة جذرية داخل هذا المحرك.
 */
export class FrequencyRelationRegistry {
  private readonly definitions = new Map<string, FrequencyRelationDefinition>();

  register(def: FrequencyRelationDefinition): void {
    const forbiddenRootPattern = /root|جذر|radic/i;
    if (forbiddenRootPattern.test(def.type) || forbiddenRootPattern.test(def.labelAr)) {
      throw new Error('ممنوع منهجياً: لا يُسمح بإضافة أي علاقة ترددية قائمة على الجذور.');
    }
    this.definitions.set(def.type, def);
  }

  get(type: FrequencyRelationType): FrequencyRelationDefinition | undefined {
    return this.definitions.get(type);
  }

  list(): readonly FrequencyRelationDefinition[] {
    return Array.from(this.definitions.values());
  }
}

export function createDefaultRelationRegistry(): FrequencyRelationRegistry {
  const registry = new FrequencyRelationRegistry();

  registry.register({
    type: 'equal',
    labelAr: 'التساوي الترددي (=)',
    descriptionAr: 'الكلمات ذات التكرار المساوي تماماً لتكرار الكلمة المرجعية (مع استبعاد الكلمة نفسها)',
    matches: (targetCount, candidateCount) => candidateCount === targetCount,
  });

  registry.register({
    type: 'half',
    labelAr: 'النصف الترددي (½)',
    descriptionAr: 'الكلمات التي يساوي تكرارها نصف تكرار الكلمة المرجعية بدقة عددية صحيحة دون أي تقريب',
    matches: (targetCount, candidateCount) =>
      targetCount % 2 === 0 && candidateCount === targetCount / 2,
  });

  registry.register({
    type: 'double',
    labelAr: 'الضعف الترددي (×2)',
    descriptionAr: 'الكلمات التي يساوي تكرارها ضعف تكرار الكلمة المرجعية تماماً',
    matches: (targetCount, candidateCount) => candidateCount === targetCount * 2,
  });

  return registry;
}

export const DEFAULT_RELATION_REGISTRY = createDefaultRelationRegistry();

function computeExpectedCount(
  targetCount: number,
  relationType: FrequencyRelationType
): number | null {
  if (relationType === 'equal') return targetCount;
  if (relationType === 'half') return targetCount % 2 === 0 ? targetCount / 2 : null;
  if (relationType === 'double') return targetCount * 2;
  return null;
}

/**
 * إيجاد العلاقات الترددية انطلاقاً من عدد مرجعي محدد (مثل مجموع نتائج البحث القرآني الشامل)
 * داخل مستودع واحد فقط مع الحفاظ الصارم على القسمة الصحيحة بلا تقريب.
 */
export function findFrequencyRelationsForCount(
  repo: WordFrequencyRepository,
  targetCount: number,
  relationType: FrequencyRelationType,
  excludedKeys?: ReadonlySet<string>,
  registry: FrequencyRelationRegistry = DEFAULT_RELATION_REGISTRY
): CountFrequencyRelationResult {
  const def = registry.get(relationType);
  if (!def) {
    throw new Error(`نوع العلاقة الترددية غير مسجل: ${relationType}`);
  }

  if (!Number.isInteger(targetCount) || targetCount <= 0) {
    return {
      riwayah: repo.riwayah,
      level: repo.level,
      policyId: repo.policyId,
      relationType,
      targetCount: 0,
      expectedCount: null,
      matches: [],
    };
  }

  const expectedCount = computeExpectedCount(targetCount, relationType);

  if (relationType === 'half' && targetCount % 2 !== 0) {
    return {
      riwayah: repo.riwayah,
      level: repo.level,
      policyId: repo.policyId,
      relationType,
      targetCount,
      expectedCount: null,
      matches: [],
    };
  }

  const matches: WordFrequencyRecord[] = [];
  for (const candidate of repo.sortedByCountDesc) {
    if (excludedKeys && excludedKeys.has(candidate.key)) continue;
    if (def.matches(targetCount, candidate.count)) {
      matches.push(candidate);
    }
  }

  return {
    riwayah: repo.riwayah,
    level: repo.level,
    policyId: repo.policyId,
    relationType,
    targetCount,
    expectedCount,
    matches,
  };
}

/**
 * إيجاد العلاقات الترددية داخل مستودع واحد فقط (نفس الرواية ونفس المستوى ونفس policyId).
 * لا تقارن روايتين ولا مستويين مختلفين أبداً.
 */
export function findFrequencyRelations(
  repo: WordFrequencyRepository,
  targetKey: string,
  relationType: FrequencyRelationType,
  registry: FrequencyRelationRegistry = DEFAULT_RELATION_REGISTRY
): FrequencyRelationResult {
  const targetRecord = repo.recordsByKey.get(targetKey);
  if (!targetRecord) {
    throw new Error(
      `الكلمة «${targetKey}» غير موجودة في مستودع (${repo.riwayah} / ${repo.level} / ${repo.policyId}).`
    );
  }
  if (
    targetRecord.riwayah !== repo.riwayah ||
    targetRecord.level !== repo.level ||
    targetRecord.policyId !== repo.policyId
  ) {
    throw new Error('تضارب هوية السجل: يُمنع حساب علاقات بين روايتين أو مستويين أو سياستين مختلفتين.');
  }

  const res = findFrequencyRelationsForCount(
    repo,
    targetRecord.count,
    relationType,
    new Set([targetRecord.key]),
    registry
  );

  return {
    riwayah: res.riwayah,
    level: res.level,
    policyId: res.policyId,
    relationType: res.relationType,
    targetRecord,
    expectedCount: res.expectedCount,
    matches: res.matches,
  };
}
