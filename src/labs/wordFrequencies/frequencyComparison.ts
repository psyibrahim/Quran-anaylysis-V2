/**
 * محرك المقارنة الحسابي العام لترددات الكلمات القرآنية
 * - يعتمد حصراً على الأعداد الصحيحة والقسمة الصحيحة والكسور المختزلة الدقيقة
 * - يمنع استخدام التقريب لإثبات أي علاقة عددية دقيقة
 * - يميّز بوضوح تام بين العلاقة العددية الدقيقة والتقارب العددي غير الدقيق
 * - يلتزم بالمستوى الإحصائي والرواية النشطين دون أي إحصاء معجمي أو دمج خارج السياسة
 */

import { WordOccurrence } from './types';

export interface ComparisonWordInput {
  readonly key: string;
  readonly originalForm: string;
  readonly count: number;
  readonly repositoryCount: number;
}

export type ExactRelationKind =
  | 'equal'
  | 'multiple'
  | 'unit_fraction'
  | 'rational_ratio'
  | 'none';

export interface ExactNumericalRelation {
  readonly isExact: boolean;
  readonly kind: ExactRelationKind;
  readonly numerator: number;
  readonly denominator: number;
  readonly gcd: number;
  readonly labelAr: string;
  readonly shortBadge: string;
  readonly formulaAr: string;
}

export interface NumericalProximityInfo {
  readonly isApproximate: true;
  readonly nearestKind: 'multiple' | 'unit_fraction';
  readonly factor: number;
  readonly discrepancy: number;
  readonly relativeErrorPct: number;
  readonly labelAr: string;
}

export interface PairwiseFrequencyAnalysis {
  readonly wordA: ComparisonWordInput;
  readonly wordB: ComparisonWordInput;
  readonly absoluteDifference: number;
  readonly signedDifference: number;
  readonly higherWordKey: string | null;
  readonly ratioAToB: number | null;
  readonly ratioBToA: number | null;
  readonly pairTotal: number;
  readonly shareAPercentOfPair: number;
  readonly shareBPercentOfPair: number;
  readonly exactRelation: ExactNumericalRelation;
  readonly proximity: NumericalProximityInfo | null;
}

export interface ComparisonGroupItem extends ComparisonWordInput {
  readonly rank: number;
  readonly shareOfGroupPercent: number;
  readonly diffFromMax: number;
  readonly diffFromMin: number;
  readonly factorRelativeToMin: number;
  readonly factorRelativeToMax: number;
}

export interface DiscoveredGroupRelation {
  readonly id: string;
  readonly wordA: ComparisonWordInput;
  readonly wordB: ComparisonWordInput;
  readonly analysis: PairwiseFrequencyAnalysis;
}

export interface ComparisonGroupAnalysis {
  readonly items: readonly ComparisonGroupItem[];
  readonly count: number;
  readonly totalGroupFrequency: number;
  readonly maxItem: ComparisonGroupItem | null;
  readonly minItem: ComparisonGroupItem | null;
  readonly rangeDifference: number;
  readonly discoveredExactRelations: readonly DiscoveredGroupRelation[];
  readonly pairLookup: ReadonlyMap<string, PairwiseFrequencyAnalysis>;
}

const MAX_SIMPLE_RATIONAL_TERM = 10;
const PROXIMITY_THRESHOLD_RATIO = 0.05;

export function computeGcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/**
 * اختبار علاقة كسرية دقيقة (p : q) بالضرب الصحيح فقط: a * q === b * p
 */
export function matchesExactIntegerRatio(
  countA: number,
  countB: number,
  numerator: number,
  denominator: number
): boolean {
  if (
    !Number.isInteger(countA) ||
    !Number.isInteger(countB) ||
    !Number.isInteger(numerator) ||
    !Number.isInteger(denominator)
  ) {
    return false;
  }
  if (countA <= 0 || countB <= 0 || numerator <= 0 || denominator <= 0) {
    return false;
  }
  return countA * denominator === countB * numerator;
}

function formatMultipleLabel(k: number): { labelAr: string; shortBadge: string } {
  if (k === 2) return { labelAr: 'الضعف (×2)', shortBadge: '×2' };
  if (k === 3) return { labelAr: 'ثلاثة أضعاف (×3)', shortBadge: '×3' };
  if (k === 4) return { labelAr: 'أربعة أضعاف (×4)', shortBadge: '×4' };
  if (k === 5) return { labelAr: 'خمسة أضعاف (×5)', shortBadge: '×5' };
  return { labelAr: `${k.toLocaleString('en-US')} أضعاف (×${k})`, shortBadge: `×${k}` };
}

function formatUnitFractionLabel(d: number): { labelAr: string; shortBadge: string } {
  if (d === 2) return { labelAr: 'النصف (1/2)', shortBadge: '1/2' };
  if (d === 3) return { labelAr: 'الثلث (1/3)', shortBadge: '1/3' };
  if (d === 4) return { labelAr: 'الربع (1/4)', shortBadge: '1/4' };
  if (d === 5) return { labelAr: 'الخُمس (1/5)', shortBadge: '1/5' };
  return { labelAr: `جزء من ${d.toLocaleString('en-US')} (1/${d})`, shortBadge: `1/${d}` };
}

export function classifyExactNumericalRelation(
  countA: number,
  countB: number
): ExactNumericalRelation {
  if (
    !Number.isInteger(countA) ||
    !Number.isInteger(countB) ||
    countA <= 0 ||
    countB <= 0
  ) {
    return {
      isExact: false,
      kind: 'none',
      numerator: 0,
      denominator: 0,
      gcd: 0,
      labelAr: 'تردد غير صالح للمقارنة العددية',
      shortBadge: '—',
      formulaAr: '',
    };
  }

  const g = computeGcd(countA, countB);
  const num = countA / g;
  const den = countB / g;

  if (countA === countB) {
    return {
      isExact: true,
      kind: 'equal',
      numerator: 1,
      denominator: 1,
      gcd: g,
      labelAr: 'التساوي الترددي (1 : 1)',
      shortBadge: '=',
      formulaAr: `${countA.toLocaleString('en-US')} = ${countB.toLocaleString('en-US')}`,
    };
  }

  if (countA % countB === 0 && den === 1) {
    const { labelAr, shortBadge } = formatMultipleLabel(num);
    return {
      isExact: true,
      kind: 'multiple',
      numerator: num,
      denominator: 1,
      gcd: g,
      labelAr,
      shortBadge,
      formulaAr: `${countA.toLocaleString('en-US')} = ${countB.toLocaleString('en-US')} × ${num}`,
    };
  }

  if (countB % countA === 0 && num === 1) {
    const { labelAr, shortBadge } = formatUnitFractionLabel(den);
    return {
      isExact: true,
      kind: 'unit_fraction',
      numerator: 1,
      denominator: den,
      gcd: g,
      labelAr,
      shortBadge,
      formulaAr: `${countA.toLocaleString('en-US')} = ${countB.toLocaleString('en-US')} ÷ ${den}`,
    };
  }

  // نسبة كسرية بسيطة دقيقة (مع تجنب النسب الشكلية الكبيرة مثل 139 : 240 أو الأعداد الصغيرة غير المضاعفة مثل 3 : 7)
  if (
    num > 1 &&
    den > 1 &&
    num <= MAX_SIMPLE_RATIONAL_TERM &&
    den <= MAX_SIMPLE_RATIONAL_TERM &&
    (g > 1 || (num <= 5 && den <= 5)) &&
    matchesExactIntegerRatio(countA, countB, num, den)
  ) {
    return {
      isExact: true,
      kind: 'rational_ratio',
      numerator: num,
      denominator: den,
      gcd: g,
      labelAr: `نسبة كسرية دقيقة (${num} : ${den})`,
      shortBadge: `${num}:${den}`,
      formulaAr: `${countA.toLocaleString('en-US')} × ${den} = ${countB.toLocaleString('en-US')} × ${num}`,
    };
  }

  return {
    isExact: false,
    kind: 'none',
    numerator: num,
    denominator: den,
    gcd: g,
    labelAr: 'لا توجد علاقة عددية دقيقة',
    shortBadge: '—',
    formulaAr: '',
  };
}

function detectNumericalProximity(
  countA: number,
  countB: number,
  exactRelation: ExactNumericalRelation
): NumericalProximityInfo | null {
  if (exactRelation.isExact || countA <= 0 || countB <= 0) return null;

  const isAGreater = countA > countB;
  const large = isAGreater ? countA : countB;
  const small = isAGreater ? countB : countA;

  const nearestK = Math.round(large / small);
  if (nearestK < 2) return null;

  const expectedMultiple = small * nearestK;
  const discrepancy = Math.abs(large - expectedMultiple);
  if (discrepancy === 0) return null;

  const relativeError = discrepancy / expectedMultiple;
  if (relativeError > PROXIMITY_THRESHOLD_RATIO) return null;

  const relativeErrorPct = Number((relativeError * 100).toFixed(2));

  return {
    isApproximate: true,
    nearestKind: isAGreater ? 'multiple' : 'unit_fraction',
    factor: nearestK,
    discrepancy,
    relativeErrorPct,
    labelAr: isAGreater
      ? `تقارب عددي غير دقيق: قريب من ×${nearestK} بفارق ${discrepancy.toLocaleString('en-US')} عن ${expectedMultiple.toLocaleString('en-US')}`
      : `تقارب عددي غير دقيق: قريب من 1/${nearestK} بفارق ${discrepancy.toLocaleString('en-US')} في المقابل عن ${expectedMultiple.toLocaleString('en-US')}`,
  };
}

export function analyzeFrequencyPair(
  wordA: ComparisonWordInput,
  wordB: ComparisonWordInput
): PairwiseFrequencyAnalysis {
  const a = wordA.count;
  const b = wordB.count;
  const absoluteDifference = Math.abs(a - b);
  const signedDifference = a - b;
  const higherWordKey = a > b ? wordA.key : b > a ? wordB.key : null;
  const ratioAToB = b > 0 ? a / b : null;
  const ratioBToA = a > 0 ? b / a : null;
  const pairTotal = a + b;
  const shareAPercentOfPair = pairTotal > 0 ? (a / pairTotal) * 100 : 0;
  const shareBPercentOfPair = pairTotal > 0 ? (b / pairTotal) * 100 : 0;

  const exactRelation = classifyExactNumericalRelation(a, b);
  const proximity = detectNumericalProximity(a, b, exactRelation);

  return {
    wordA,
    wordB,
    absoluteDifference,
    signedDifference,
    higherWordKey,
    ratioAToB,
    ratioBToA,
    pairTotal,
    shareAPercentOfPair,
    shareBPercentOfPair,
    exactRelation,
    proximity,
  };
}

export function makeComparisonPairKey(keyA: string, keyB: string): string {
  return `${keyA}\u0000${keyB}`;
}

export function analyzeComparisonGroup(
  rawItems: readonly ComparisonWordInput[]
): ComparisonGroupAnalysis {
  // منع تكرار نفس الكلمة داخل مجموعة المقارنة والترتيب التنازلي بحسب التكرار
  const dedupedMap = new Map<string, ComparisonWordInput>();
  for (const item of rawItems) {
    if (!dedupedMap.has(item.key)) {
      dedupedMap.set(item.key, item);
    }
  }

  const sortedRaw = Array.from(dedupedMap.values()).sort(
    (a, b) =>
      b.count - a.count ||
      b.repositoryCount - a.repositoryCount ||
      a.key.localeCompare(b.key)
  );

  if (sortedRaw.length === 0) {
    return {
      items: [],
      count: 0,
      totalGroupFrequency: 0,
      maxItem: null,
      minItem: null,
      rangeDifference: 0,
      discoveredExactRelations: [],
      pairLookup: new Map(),
    };
  }

  let totalGroupFrequency = 0;
  for (const item of sortedRaw) {
    totalGroupFrequency += item.count;
  }

  const maxCount = sortedRaw[0].count;
  const minCount = sortedRaw[sortedRaw.length - 1].count;

  const items: ComparisonGroupItem[] = [];
  for (let i = 0; i < sortedRaw.length; i++) {
    const curr = sortedRaw[i];
    const prev = i > 0 ? items[i - 1] : null;
    const rank = prev && prev.count === curr.count ? prev.rank : i + 1;
    items.push({
      ...curr,
      rank,
      shareOfGroupPercent:
        totalGroupFrequency > 0 ? (curr.count / totalGroupFrequency) * 100 : 0,
      diffFromMax: maxCount - curr.count,
      diffFromMin: curr.count - minCount,
      factorRelativeToMin: minCount > 0 ? curr.count / minCount : 0,
      factorRelativeToMax: maxCount > 0 ? curr.count / maxCount : 0,
    });
  }

  const pairLookup = new Map<string, PairwiseFrequencyAnalysis>();
  const discoveredExactRelations: DiscoveredGroupRelation[] = [];

  for (let i = 0; i < items.length; i++) {
    for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const analysis = analyzeFrequencyPair(items[i], items[j]);
      pairLookup.set(makeComparisonPairKey(items[i].key, items[j].key), analysis);
      if (i < j && analysis.exactRelation.isExact) {
        discoveredExactRelations.push({
          id: `${items[i].key}::${items[j].key}`,
          wordA: items[i],
          wordB: items[j],
          analysis,
        });
      }
    }
  }

  const kindPriority: Record<ExactRelationKind, number> = {
    equal: 1,
    multiple: 2,
    unit_fraction: 3,
    rational_ratio: 4,
    none: 5,
  };

  discoveredExactRelations.sort(
    (a, b) =>
      kindPriority[a.analysis.exactRelation.kind] -
        kindPriority[b.analysis.exactRelation.kind] ||
      b.wordA.count - a.wordA.count
  );

  return {
    items,
    count: items.length,
    totalGroupFrequency,
    maxItem: items[0],
    minItem: items[items.length - 1],
    rangeDifference: maxCount - minCount,
    discoveredExactRelations,
    pairLookup,
  };
}

export interface ResearchFormEntry {
  readonly key: string;
  readonly originalForm: string;
  readonly matchedCount: number;
  readonly repositoryTotalCount: number;
  readonly rawFormsCount: number;
  readonly matchedOccurrences: readonly WordOccurrence[];
}

export interface AggregatedResearchGroup {
  readonly id: string;
  readonly name: string;
  readonly forms: readonly ResearchFormEntry[];
  readonly formsCount: number;
  readonly totalCount: number;
  readonly uniqueAyahsCount: number;
  readonly combinedOccurrences: readonly WordOccurrence[];
}

/**
 * تجميع صيغ مجموعة بحثية واحدة داخل جلسة المقارنة فقط دون دمج مفاتيحها في المستودع.
 * يمنع احتساب أي موضع (occ.id) أكثر من مرة داخل المجموعة نفسها.
 */
export function aggregateResearchGroup(
  id: string,
  name: string,
  rawForms: readonly ResearchFormEntry[]
): AggregatedResearchGroup {
  const dedupedFormsMap = new Map<string, ResearchFormEntry>();
  for (const form of rawForms) {
    if (!dedupedFormsMap.has(form.key)) {
      dedupedFormsMap.set(form.key, form);
    }
  }

  const forms = Array.from(dedupedFormsMap.values()).sort(
    (a, b) =>
      b.matchedCount - a.matchedCount ||
      b.repositoryTotalCount - a.repositoryTotalCount ||
      a.key.localeCompare(b.key)
  );

  const seenOccurrenceIds = new Set<number>();
  const combinedOccurrences: WordOccurrence[] = [];
  const uniqueAyahs = new Set<string>();
  let fallbackSumWithoutOccurrences = 0;
  let hasExplicitOccurrences = false;

  for (const form of forms) {
    if (form.matchedOccurrences.length > 0) {
      hasExplicitOccurrences = true;
      for (const occ of form.matchedOccurrences) {
        if (seenOccurrenceIds.has(occ.id)) continue;
        seenOccurrenceIds.add(occ.id);
        combinedOccurrences.push(occ);
        uniqueAyahs.add(`${occ.surah}:${occ.ayah}`);
      }
    } else {
      fallbackSumWithoutOccurrences += form.matchedCount;
    }
  }

  combinedOccurrences.sort((a, b) => a.id - b.id);

  const totalCount = hasExplicitOccurrences
    ? combinedOccurrences.length + fallbackSumWithoutOccurrences
    : fallbackSumWithoutOccurrences;

  return {
    id,
    name,
    forms,
    formsCount: forms.length,
    totalCount,
    uniqueAyahsCount: uniqueAyahs.size,
    combinedOccurrences,
  };
}

export interface AggregatedGroupsComparisonResult {
  readonly activeGroups: readonly AggregatedResearchGroup[];
  readonly groupAnalysis: ComparisonGroupAnalysis;
  readonly pairAnalysis: PairwiseFrequencyAnalysis | null;
}

/**
 * مقارنة مجموع تكرارات كل مجموعة/طرف بحثي بالطرف الآخر باستخدام محرك المقارنة العام.
 */
export function compareAggregatedGroups(
  groups: readonly AggregatedResearchGroup[],
  pairIdA?: string,
  pairIdB?: string
): AggregatedGroupsComparisonResult {
  const activeGroups = groups.filter(g => g.formsCount > 0 && g.totalCount > 0);
  const comparisonInputs: ComparisonWordInput[] = activeGroups.map(g => ({
    key: g.id,
    originalForm: g.name,
    count: g.totalCount,
    repositoryCount: g.totalCount,
  }));

  const groupAnalysis = analyzeComparisonGroup(comparisonInputs);

  let pairAnalysis: PairwiseFrequencyAnalysis | null = null;
  if (activeGroups.length >= 2) {
    const groupA =
      (pairIdA ? activeGroups.find(g => g.id === pairIdA) : undefined) ??
      activeGroups[0];
    const groupB =
      (pairIdB && pairIdB !== groupA.id
        ? activeGroups.find(g => g.id === pairIdB)
        : undefined) ?? activeGroups.find(g => g.id !== groupA.id);

    if (groupA && groupB) {
      pairAnalysis = analyzeFrequencyPair(
        {
          key: groupA.id,
          originalForm: groupA.name,
          count: groupA.totalCount,
          repositoryCount: groupA.totalCount,
        },
        {
          key: groupB.id,
          originalForm: groupB.name,
          count: groupB.totalCount,
          repositoryCount: groupB.totalCount,
        }
      );
    }
  }

  return {
    activeGroups,
    groupAnalysis,
    pairAnalysis,
  };
}

