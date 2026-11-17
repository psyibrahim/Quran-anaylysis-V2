/**
 * محرك الإقصاء والاسترجاع الدقيق على مستوى الجلسة في مختبر الترددات القرآنية
 * - يستهدف هوية الكلمة أو الصيغة المحددة بدقة (key أو rawText أو occurrenceId) دون مطابقة جزئية أو تخمين.
 * - لا يعدّل المستودعات الأصلية ولا سجل المواضع المركزي (OccurrenceRegistry) إطلاقاً.
 * - يُنشئ إسقاطاً محسوباً متزامناً تنعكس فيه التعديلات فوراً على جميع التكرارات والنسب والمجموعات والإحصاءات.
 */

import { getOccurrenceToRecordArray } from './comprehensiveSearch';
import {
  GraphicVariantEntry,
  OccurrenceRegistry,
  RawFormCount,
  WordFrequencyRecord,
  WordFrequencyRepository,
  WordOccurrence,
} from './types';

export interface SessionWordExclusions {
  /** مفاتيح الصيغ المستبعدة بالكامل (مطابقة تامة للمفتاح في المستودع النشط) */
  readonly excludedKeys: ReadonlySet<string>;
  /** كلمات قرآنية مفردة مستبعدة بهويتها الدقيقة (مطابقة تامة للنص القرآني rawText) */
  readonly excludedRawForms: ReadonlySet<string>;
  /** مواضع فردية مستبعدة بمعرّف الموضع الدقيق */
  readonly excludedOccurrenceIds: ReadonlySet<number>;
}

export interface ModalWordIdentityRow {
  readonly rawText: string;
  readonly recordKey: string;
  readonly totalCount: number;
  readonly activeCount: number;
  readonly isKeyExcluded: boolean;
  readonly isRawFormExcluded: boolean;
  readonly isExcluded: boolean;
  readonly sharePercent: number;
  readonly occurrenceIds: readonly number[];
}

export interface ModalFormBreakdownRow {
  readonly key: string;
  readonly totalCount: number;
  readonly activeCount: number;
  readonly isKeyExcluded: boolean;
  readonly sharePercent: number;
  readonly ayahsCount: number;
  readonly occurrenceIds: readonly number[];
  readonly words: readonly ModalWordIdentityRow[];
}

export interface ModalFormBreakdownResult {
  readonly forms: readonly ModalFormBreakdownRow[];
  readonly totalOccurrencesCount: number;
  readonly activeOccurrencesCount: number;
  readonly activeFormsCount: number;
  readonly activeWordsCount: number;
  readonly totalWordsCount: number;
}

export function createEmptySessionExclusions(): SessionWordExclusions {
  return {
    excludedKeys: new Set<string>(),
    excludedRawForms: new Set<string>(),
    excludedOccurrenceIds: new Set<number>(),
  };
}

export function hasActiveSessionExclusions(
  exclusions?: SessionWordExclusions | null
): boolean {
  if (!exclusions) return false;
  return (
    exclusions.excludedKeys.size > 0 ||
    exclusions.excludedRawForms.size > 0 ||
    exclusions.excludedOccurrenceIds.size > 0
  );
}

export function toggleExcludedKeyInSession(
  prev: SessionWordExclusions,
  key: string
): SessionWordExclusions {
  const nextKeys = new Set(prev.excludedKeys);
  if (nextKeys.has(key)) {
    nextKeys.delete(key);
  } else {
    nextKeys.add(key);
  }
  return {
    ...prev,
    excludedKeys: nextKeys,
  };
}

export function toggleExcludedRawFormInSession(
  prev: SessionWordExclusions,
  rawText: string
): SessionWordExclusions {
  const nextRawForms = new Set(prev.excludedRawForms);
  if (nextRawForms.has(rawText)) {
    nextRawForms.delete(rawText);
  } else {
    nextRawForms.add(rawText);
  }
  return {
    ...prev,
    excludedRawForms: nextRawForms,
  };
}

export function toggleExcludedOccurrencesInSession(
  prev: SessionWordExclusions,
  occurrenceIds: readonly number[]
): SessionWordExclusions {
  if (occurrenceIds.length === 0) return prev;
  const nextIds = new Set(prev.excludedOccurrenceIds);
  const allExcluded = occurrenceIds.every(id => nextIds.has(id));
  if (allExcluded) {
    for (const id of occurrenceIds) nextIds.delete(id);
  } else {
    for (const id of occurrenceIds) nextIds.add(id);
  }
  return {
    ...prev,
    excludedOccurrenceIds: nextIds,
  };
}

export function restoreScopeInSessionExclusions(
  prev: SessionWordExclusions,
  keys: readonly string[],
  rawTexts: readonly string[],
  occurrenceIds: readonly number[]
): SessionWordExclusions {
  const nextKeys = new Set(prev.excludedKeys);
  const nextRawForms = new Set(prev.excludedRawForms);
  const nextIds = new Set(prev.excludedOccurrenceIds);

  for (const k of keys) nextKeys.delete(k);
  for (const rt of rawTexts) nextRawForms.delete(rt);
  for (const id of occurrenceIds) nextIds.delete(id);

  return {
    excludedKeys: nextKeys,
    excludedRawForms: nextRawForms,
    excludedOccurrenceIds: nextIds,
  };
}

function rebuildRawFormsFromOccurrenceIds(
  registry: OccurrenceRegistry,
  keptIds: readonly number[]
): RawFormCount[] {
  const counts = new Map<string, number>();
  for (const id of keptIds) {
    const occ = registry.getOccurrence(id);
    if (!occ) continue;
    counts.set(occ.rawText, (counts.get(occ.rawText) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([rawText, count]) => ({ rawText, count }));
}

function rebuildGraphicVariants(
  baseRec: WordFrequencyRecord,
  keptIdSet: ReadonlySet<number>,
  registry: OccurrenceRegistry
): GraphicVariantEntry[] {
  const out: GraphicVariantEntry[] = [];
  for (const gv of baseRec.graphicVariants) {
    const gvIds = gv.occurrenceIds.filter(id => keptIdSet.has(id));
    if (gvIds.length === 0) continue;
    const rawSet = new Set<string>();
    for (let i = 0; i < gvIds.length && rawSet.size < 8; i++) {
      const occ = registry.getOccurrence(gvIds[i]);
      if (occ) rawSet.add(occ.rawText);
    }
    out.push({
      graphicKey: gv.graphicKey,
      count: gvIds.length,
      firstOccurrenceId: gvIds[0],
      occurrenceIds: gvIds,
      rawFormSamples: Array.from(rawSet),
    });
  }
  out.sort((a, b) => b.count - a.count || a.graphicKey.localeCompare(b.graphicKey));
  return out;
}

/**
 * إسقاط مستودع الترددات مع تطبيق إقصاءات الجلسة بدقة دون تعديل المستودع الأصلي أو السجل المركزي.
 */
export function buildEffectiveRepositoryWithExclusions(
  baseRepo: WordFrequencyRepository,
  exclusions?: SessionWordExclusions | null
): WordFrequencyRepository {
  if (!hasActiveSessionExclusions(exclusions)) {
    return baseRepo;
  }

  const excludedKeys = exclusions!.excludedKeys;
  const excludedRawForms = exclusions!.excludedRawForms;
  const excludedOccurrenceIds = exclusions!.excludedOccurrenceIds;

  const touchedKeysByOccId = new Set<string>();
  if (excludedOccurrenceIds.size > 0) {
    const occToRecord = getOccurrenceToRecordArray(baseRepo);
    for (const occId of excludedOccurrenceIds) {
      const rec = occToRecord[occId];
      if (rec) {
        touchedKeysByOccId.add(rec.key);
      }
    }
  }

  const recordsList: WordFrequencyRecord[] = [];
  const recordsByKey = new Map<string, WordFrequencyRecord>();
  let totalWords = 0;
  let needsResort = false;

  for (const rec of baseRepo.sortedByCountDesc) {
    if (excludedKeys.has(rec.key)) {
      continue;
    }

    const mightHaveExcludedRaw =
      excludedRawForms.size > 0 &&
      rec.rawForms.some(rf => excludedRawForms.has(rf.rawText));
    const mightHaveExcludedOccId = touchedKeysByOccId.has(rec.key);

    if (!mightHaveExcludedRaw && !mightHaveExcludedOccId) {
      recordsList.push(rec);
      recordsByKey.set(rec.key, rec);
      totalWords += rec.count;
      continue;
    }

    const keptIds: number[] = [];
    for (const id of rec.occurrenceIds) {
      if (excludedOccurrenceIds.has(id)) continue;
      if (excludedRawForms.size > 0) {
        const occ = baseRepo.registry.getOccurrence(id);
        if (occ && excludedRawForms.has(occ.rawText)) continue;
      }
      keptIds.push(id);
    }

    if (keptIds.length === 0) {
      continue;
    }

    if (keptIds.length === rec.occurrenceIds.length) {
      recordsList.push(rec);
      recordsByKey.set(rec.key, rec);
      totalWords += rec.count;
      continue;
    }

    needsResort = true;
    const keptIdSet = new Set<number>(keptIds);
    const updatedRawForms = rebuildRawFormsFromOccurrenceIds(baseRepo.registry, keptIds);
    const updatedVariants = rebuildGraphicVariants(rec, keptIdSet, baseRepo.registry);

    const updatedRec: WordFrequencyRecord = {
      ...rec,
      count: keptIds.length,
      rawForms: updatedRawForms,
      graphicVariants: updatedVariants,
      occurrenceIds: keptIds,
      isMergedCollision: updatedVariants.length > 1,
    };

    recordsList.push(updatedRec);
    recordsByKey.set(updatedRec.key, updatedRec);
    totalWords += updatedRec.count;
  }

  if (needsResort) {
    recordsList.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  }

  return {
    ...baseRepo,
    totalWords,
    uniqueKeysCount: recordsList.length,
    recordsByKey,
    sortedByCountDesc: recordsList,
  };
}

/**
 * بناء جدول الصيغ والكلمات التفصيلي داخل النافذة المنبثقة انطلاقاً من هوية النظام الدقيقة
 * مع إبراز الكلمات المستبعدة وإتاحة استعادتها في أي وقت.
 */
export function buildModalFormBreakdown(
  baseRepo: WordFrequencyRepository,
  baseOccurrences: readonly WordOccurrence[],
  exclusions?: SessionWordExclusions | null
): ModalFormBreakdownResult {
  const excludedKeys = exclusions?.excludedKeys ?? new Set<string>();
  const excludedRawForms = exclusions?.excludedRawForms ?? new Set<string>();
  const excludedOccurrenceIds = exclusions?.excludedOccurrenceIds ?? new Set<number>();

  const occToRecord = getOccurrenceToRecordArray(baseRepo);

  interface WordBucket {
    rawText: string;
    occurrenceIds: number[];
    activeCount: number;
  }
  interface FormBucket {
    key: string;
    occurrenceIds: number[];
    ayahKeys: Set<string>;
    wordMap: Map<string, WordBucket>;
  }

  const formMap = new Map<string, FormBucket>();
  const seenOccIds = new Set<number>();

  for (const occ of baseOccurrences) {
    if (seenOccIds.has(occ.id)) continue;
    seenOccIds.add(occ.id);

    const record = occToRecord[occ.id];
    const key = record?.key ?? occ.rawText;

    let fBucket = formMap.get(key);
    if (!fBucket) {
      fBucket = {
        key,
        occurrenceIds: [],
        ayahKeys: new Set<string>(),
        wordMap: new Map<string, WordBucket>(),
      };
      formMap.set(key, fBucket);
    }

    fBucket.occurrenceIds.push(occ.id);
    fBucket.ayahKeys.add(`${occ.surah}:${occ.ayah}`);

    let wBucket = fBucket.wordMap.get(occ.rawText);
    if (!wBucket) {
      wBucket = {
        rawText: occ.rawText,
        occurrenceIds: [],
        activeCount: 0,
      };
      fBucket.wordMap.set(occ.rawText, wBucket);
    }
    wBucket.occurrenceIds.push(occ.id);

    const isOccActive =
      !excludedKeys.has(key) &&
      !excludedRawForms.has(occ.rawText) &&
      !excludedOccurrenceIds.has(occ.id);
    if (isOccActive) {
      wBucket.activeCount += 1;
    }
  }

  const totalOccurrencesCount = seenOccIds.size;
  let activeOccurrencesCount = 0;

  const rawRows: Array<{
    key: string;
    totalCount: number;
    activeCount: number;
    isKeyExcluded: boolean;
    ayahsCount: number;
    occurrenceIds: number[];
    words: Array<Omit<ModalWordIdentityRow, 'sharePercent'>>;
  }> = [];

  for (const fBucket of formMap.values()) {
    const isKeyExcluded = excludedKeys.has(fBucket.key);
    let formActiveCount = 0;
    const words: Array<Omit<ModalWordIdentityRow, 'sharePercent'>> = [];

    for (const wBucket of fBucket.wordMap.values()) {
      const isRawFormExcluded = excludedRawForms.has(wBucket.rawText);
      const isWordExcluded =
        isKeyExcluded || isRawFormExcluded || wBucket.activeCount === 0;
      formActiveCount += wBucket.activeCount;
      words.push({
        rawText: wBucket.rawText,
        recordKey: fBucket.key,
        totalCount: wBucket.occurrenceIds.length,
        activeCount: wBucket.activeCount,
        isKeyExcluded,
        isRawFormExcluded,
        isExcluded: isWordExcluded,
        occurrenceIds: wBucket.occurrenceIds,
      });
    }

    words.sort(
      (a, b) =>
        Number(a.isExcluded) - Number(b.isExcluded) ||
        b.activeCount - a.activeCount ||
        b.totalCount - a.totalCount ||
        a.rawText.localeCompare(b.rawText)
    );

    activeOccurrencesCount += formActiveCount;
    rawRows.push({
      key: fBucket.key,
      totalCount: fBucket.occurrenceIds.length,
      activeCount: formActiveCount,
      isKeyExcluded,
      ayahsCount: fBucket.ayahKeys.size,
      occurrenceIds: fBucket.occurrenceIds,
      words,
    });
  }

  rawRows.sort(
    (a, b) =>
      Number(a.isKeyExcluded) - Number(b.isKeyExcluded) ||
      b.activeCount - a.activeCount ||
      b.totalCount - a.totalCount ||
      a.key.localeCompare(b.key)
  );

  const shareDenom = activeOccurrencesCount > 0 ? activeOccurrencesCount : totalOccurrencesCount || 1;
  let activeFormsCount = 0;
  let activeWordsCount = 0;
  let totalWordsCount = 0;

  const forms: ModalFormBreakdownRow[] = rawRows.map(row => {
    if (!row.isKeyExcluded && row.activeCount > 0) {
      activeFormsCount += 1;
    }
    const wordsWithShare: ModalWordIdentityRow[] = row.words.map(w => {
      totalWordsCount += 1;
      if (!w.isExcluded && w.activeCount > 0) {
        activeWordsCount += 1;
      }
      return {
        ...w,
        sharePercent: Number(((w.activeCount / shareDenom) * 100).toFixed(1)),
      };
    });

    return {
      ...row,
      sharePercent: Number(((row.activeCount / shareDenom) * 100).toFixed(1)),
      words: wordsWithShare,
    };
  });

  return {
    forms,
    totalOccurrencesCount,
    activeOccurrencesCount,
    activeFormsCount,
    activeWordsCount,
    totalWordsCount,
  };
}
