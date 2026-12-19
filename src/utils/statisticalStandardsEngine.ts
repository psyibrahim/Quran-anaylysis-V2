/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Central Statistical Standards Engine - Surah Fingerprint Lab
 * Pure, deterministic mathematical engine for Quranic statistical standards.
 * Guaranteed to never mutate raw corpora or original Quranic texts.
 */

export type {
  StatisticalCategory,
  StatisticalMappingRule,
  ContextualRule,
  ExcludedSymbolsPolicy,
  WordStatisticalRules,
  StatisticalStandardProfile,
  ProducedUnitDetail,
  ExcludedGraphemeDetail,
  StandardUnitAnalysisResult,
  StatisticalStandardsStorage,
  TransitiveMappingResolution,
  TransitiveMappingValidation,
  CustomProfileCreationOrigin
} from '../types/statisticalStandards';

import {
  StatisticalCategory,
  StatisticalMappingRule,
  ContextualRule,
  ExcludedSymbolsPolicy,
  WordStatisticalRules,
  StatisticalStandardProfile,
  ProducedUnitDetail,
  ExcludedGraphemeDetail,
  StandardUnitAnalysisResult,
  StatisticalStandardsStorage,
  TransitiveMappingResolution,
  TransitiveMappingValidation
} from '../types/statisticalStandards';
import quranCorpusKufiRaw from '../data/quranCorpus.json';
import quranCorpusMadaniRaw from '../data/madani/quranCorpus_madani.json';

// ============================================================================
// 1. STANDARD BASELINE CATEGORIES (28 Letters of Arabic Alphabet)
// ============================================================================

export const BASELINE_28_CATEGORIES: StatisticalCategory[] = [
  { id: 'alif', label: 'ألف', symbol: 'ا', orderIndex: 1, description: 'الألف بجميع صورها وهمزاتها في المعيار الكانوني' },
  { id: 'baa', label: 'باء', symbol: 'ب', orderIndex: 2 },
  { id: 'taa', label: 'تاء', symbol: 'ت', orderIndex: 3 },
  { id: 'thaa', label: 'ثاء', symbol: 'ث', orderIndex: 4 },
  { id: 'jeem', label: 'جيم', symbol: 'ج', orderIndex: 5 },
  { id: 'haa_pure', label: 'حاء', symbol: 'ح', orderIndex: 6 },
  { id: 'khaa', label: 'خاء', symbol: 'خ', orderIndex: 7 },
  { id: 'daal', label: 'دال', symbol: 'د', orderIndex: 8 },
  { id: 'thaal', label: 'ذال', symbol: 'ذ', orderIndex: 9 },
  { id: 'raa', label: 'راء', symbol: 'ر', orderIndex: 10 },
  { id: 'zay', label: 'زاي', symbol: 'ز', orderIndex: 11 },
  { id: 'seen', label: 'سين', symbol: 'س', orderIndex: 12 },
  { id: 'sheen', label: 'شين', symbol: 'ش', orderIndex: 13 },
  { id: 'saad', label: 'صاد', symbol: 'ص', orderIndex: 14 },
  { id: 'daad', label: 'ضاد', symbol: 'ض', orderIndex: 15 },
  { id: 'taa_heavy', label: 'طاء', symbol: 'ط', orderIndex: 16 },
  { id: 'zaa_heavy', label: 'ظاء', symbol: 'ظ', orderIndex: 17 },
  { id: 'ayn', label: 'عين', symbol: 'ع', orderIndex: 18 },
  { id: 'ghayn', label: 'غين', symbol: 'غ', orderIndex: 19 },
  { id: 'faa', label: 'فاء', symbol: 'ف', orderIndex: 20 },
  { id: 'qaaf', label: 'قاف', symbol: 'ق', orderIndex: 21 },
  { id: 'kaaf', label: 'كاف', symbol: 'ك', orderIndex: 22 },
  { id: 'laam', label: 'لام', symbol: 'ل', orderIndex: 23 },
  { id: 'meem', label: 'ميم', symbol: 'م', orderIndex: 24 },
  { id: 'noon', label: 'نون', symbol: 'ن', orderIndex: 25 },
  { id: 'haa', label: 'هاء', symbol: 'ه', orderIndex: 26 },
  { id: 'waw', label: 'واو', symbol: 'و', orderIndex: 27 },
  { id: 'yaa', label: 'ياء', symbol: 'ي', orderIndex: 28 },
];

export const INDEPENDENT_HAMZA_CATEGORY: StatisticalCategory = {
  id: 'hamza',
  label: 'همزة مستقلة',
  symbol: 'ء',
  orderIndex: 0,
  description: 'الهمزة كوحدة إحصائية مستقلة عن الألف',
};

export const DAGGER_ALIF_CATEGORY: StatisticalCategory = {
  id: 'dagger_alif',
  label: 'ألف خنجرية',
  symbol: 'ٰ',
  orderIndex: 1.5,
  description: 'الألف الخنجرية كوحدة إحصائية منفصلة',
};

export const TAA_MARBUTA_INDEPENDENT_CATEGORY: StatisticalCategory = {
  id: 'taa_marbuta',
  label: 'تاء مربوطة',
  symbol: 'ة',
  orderIndex: 3.5,
  description: 'التاء المربوطة كفئة إحصائية مستقلة عن التاء والهاء',
};

export const ALIF_MAQSURA_CATEGORY: StatisticalCategory = {
  id: 'alif_maqsura',
  label: 'الألف المقصورة',
  symbol: 'ى',
  orderIndex: 28.1,
  description: 'فئة الألف المقصورة (ى) كفئة إحصائية مستقلة قابلة لإسناد الحروف',
};

export const FAA_DOTLESS_CATEGORY: StatisticalCategory = {
  id: 'faa_dotless',
  label: 'الفاء بلا نقطة',
  symbol: 'ڡ',
  orderIndex: 20.5,
  description: 'فئة الفاء بلا نقطة (ڡ) كفئة إحصائية مستقلة قابلة لإسناد الحروف',
};

export const DOTLESS_BAA_CATEGORY: StatisticalCategory = {
  id: 'baa_dotless',
  label: 'الباء بلا نقطة',
  symbol: 'ٮ',
  orderIndex: 2.1,
  description: 'فئة الباء بلا نقطة (ٮ) كفئة إحصائية مستقلة قابلة لإسناد الحروف',
};

export const LAAM_ALIF_CATEGORY: StatisticalCategory = {
  id: 'laam_alif',
  label: 'اللام ألف',
  symbol: 'لا',
  orderIndex: 23.5,
  description: 'فئة اللام ألف (لا) المركبة كوحدة إحصائية مستقلة',
};

export const KNOWN_SPECIAL_CATEGORIES: Record<string, StatisticalCategory> = {
  alif_maqsura: ALIF_MAQSURA_CATEGORY,
  faa_dotless: FAA_DOTLESS_CATEGORY,
  baa_dotless: DOTLESS_BAA_CATEGORY,
  laam_alif: LAAM_ALIF_CATEGORY,
  hamza: INDEPENDENT_HAMZA_CATEGORY,
  dagger_alif: DAGGER_ALIF_CATEGORY,
  taa_marbuta: TAA_MARBUTA_INDEPENDENT_CATEGORY,
};


/**
 * Look up a category by id or symbol from profile categories or standard registries.
 */
export function findCategoryByIdOrSymbol(
  idOrSymbol: string,
  profile?: StatisticalStandardProfile
): StatisticalCategory | null {
  if (!idOrSymbol) return null;

  if (profile?.categories) {
    const found = profile.categories.find(c => c.id === idOrSymbol || c.symbol === idOrSymbol);
    if (found) return found;
  }

  const fromSpecial = KNOWN_SPECIAL_CATEGORIES[idOrSymbol];
  if (fromSpecial) return fromSpecial;

  const fromBaseline = BASELINE_28_CATEGORIES.find(c => c.id === idOrSymbol || c.symbol === idOrSymbol);
  if (fromBaseline) return fromBaseline;

  for (const c of Object.values(KNOWN_SPECIAL_CATEGORIES)) {
    if (c.symbol === idOrSymbol) return c;
  }

  return null;
}

/**
 * Returns the immediate target category ID that a given category forwards to (if any).
 * Returns null if the category does not forward to any other category (i.e. is terminal).
 */
export function getDirectCategoryTarget(
  catId: string,
  profile: StatisticalStandardProfile
): string | null {
  if (!catId || !profile) return null;

  const catObj = findCategoryByIdOrSymbol(catId, profile);
  if (!catObj) return null;

  // 1. Check explicit targetCategoryId property on the category object
  if (catObj.targetCategoryId && catObj.targetCategoryId !== catObj.id) {
    return catObj.targetCategoryId;
  }

  // 2. Baseline 28 categories: their forwarding is determined by their canonical letter rule
  const isBaseline = BASELINE_28_CATEGORIES.some(c => c.id === catObj.id);
  if (isBaseline && catObj.symbol && profile.mappingRules) {
    const rule = profile.mappingRules[catObj.symbol];
    if (rule && rule.action !== 'exclude' && rule.targetCategoryId) {
      if (rule.targetCategoryId !== catObj.id) {
        return rule.targetCategoryId;
      }
    }
    return null;
  }

  // 3. Special or custom categories:
  // They only forward if their canonical glyph rule explicitly points to a target OTHER THAN:
  // - their own ID
  // - their legacy baseline default (e.g. yaa for alif_maqsura, taa for taa_marbuta, alif for hamza)
  if (catObj.symbol && profile.mappingRules) {
    const rule = profile.mappingRules[catObj.symbol];
    if (rule && rule.action !== 'exclude' && rule.targetCategoryId) {
      const isSelf = rule.targetCategoryId === catObj.id;
      const isLegacyBaselineDefault = (
        (catObj.id === 'alif_maqsura' && rule.targetCategoryId === 'yaa') ||
        (catObj.id === 'taa_marbuta' && rule.targetCategoryId === 'taa') ||
        (catObj.id === 'hamza' && rule.targetCategoryId === 'alif')
      );
      if (!isSelf && !isLegacyBaselineDefault) {
        return rule.targetCategoryId;
      }
    }
  }

  return null;
}

/**
 * Core Transitive Resolution Algorithm (الإسناد المتسلسل):
 * Follows the chain of assignments starting from any character, symbol, or category ID
 * until reaching the terminal independent receiving category (or detecting a cycle).
 * 
 * Example:
 * Input: 'ئ' (Hamza on Yaa)
 * Rule: 'ئ' -> 'yaa'
 * Category 'yaa' (ي) -> 'alif_maqsura' (ى)
 * Output: terminalCategoryId = 'alif_maqsura', chain = ['ئ', 'yaa', 'alif_maqsura']
 */
export function resolveTerminalCategory(
  source: string,
  profile: StatisticalStandardProfile
): TransitiveMappingResolution {
  if (!source || !profile) {
    const defaultCat = BASELINE_28_CATEGORIES[0];
    return {
      source: source || '',
      terminalCategoryId: defaultCat.id,
      terminalCategory: defaultCat,
      chain: [source || '', defaultCat.id],
      isChained: false,
      isCycle: false
    };
  }

  // Step 1: Initial target resolution
  let startCatId: string | null = null;
  const rule = profile.mappingRules ? profile.mappingRules[source] : undefined;

  if (rule) {
    if (rule.action === 'exclude') {
      return {
        source,
        terminalCategoryId: '',
        terminalCategory: undefined as any,
        chain: [source, '(مستبعد)'],
        isChained: false,
        isCycle: false
      };
    }
    startCatId = rule.targetCategoryId || null;
  }

  // If source itself is a category ID or symbol
  if (!startCatId) {
    const directCat = findCategoryByIdOrSymbol(source, profile);
    if (directCat) {
      startCatId = directCat.id;
    }
  }

  if (!startCatId) {
    // Unmapped character: fallback to alif
    const fallbackCat = BASELINE_28_CATEGORIES[0];
    return {
      source,
      terminalCategoryId: fallbackCat.id,
      terminalCategory: fallbackCat,
      chain: [source, fallbackCat.id],
      isChained: false,
      isCycle: false
    };
  }

  // Step 2: Traverse transitive chain with cycle detection
  const chain: string[] = [source];
  if (source !== startCatId) {
    chain.push(startCatId);
  }

  const visited = new Set<string>();
  if (source !== startCatId) {
    visited.add(source);
  }

  let currentCatId = startCatId;
  const maxHops = 32;
  let hops = 0;

  while (hops++ < maxHops) {
    if (visited.has(currentCatId)) {
      // Circular reference detected!
      const finalCat = findCategoryByIdOrSymbol(currentCatId, profile) || BASELINE_28_CATEGORIES[0];
      return {
        source,
        terminalCategoryId: currentCatId,
        terminalCategory: finalCat,
        chain,
        isChained: chain.length > 2,
        isCycle: true,
        error: `حلقة إسناد دائرية مغلقة: ${chain.join(' ← ')}`
      };
    }

    visited.add(currentCatId);

    const nextTarget = getDirectCategoryTarget(currentCatId, profile);
    if (!nextTarget || nextTarget === currentCatId) {
      // Reached terminal unmapped category!
      break;
    }

    chain.push(nextTarget);
    currentCatId = nextTarget;
  }

  const terminalCategory = findCategoryByIdOrSymbol(currentCatId, profile) || {
    id: currentCatId,
    label: currentCatId,
    symbol: currentCatId,
    orderIndex: 99
  };

  return {
    source,
    terminalCategoryId: currentCatId,
    terminalCategory,
    chain,
    isChained: chain.length > 2,
    isCycle: false
  };
}

/**
 * Pre-computes a deterministic transitive mapping index for all registered
 * characters and categories in the active profile.
 */
export function buildTransitiveMappingIndex(
  profile: StatisticalStandardProfile
): Map<string, TransitiveMappingResolution> {
  const index = new Map<string, TransitiveMappingResolution>();
  if (!profile) return index;

  if (profile.mappingRules) {
    for (const grapheme of Object.keys(profile.mappingRules)) {
      index.set(grapheme, resolveTerminalCategory(grapheme, profile));
    }
  }

  const available = getAvailableTargetCategories(profile);
  for (const cat of available) {
    if (!index.has(cat.id)) {
      index.set(cat.id, resolveTerminalCategory(cat.id, profile));
    }
    if (!index.has(cat.symbol)) {
      index.set(cat.symbol, resolveTerminalCategory(cat.symbol, profile));
    }
  }

  return index;
}

/**
 * Returns only the active terminal categories (الفئات الإحصائية المستقلة النهائية).
 * Any category that has been forwarded/remapped to another category is excluded,
 * and its counts will be strictly aggregated into the receiving terminal category.
 */
export function getTerminalCategories(profile: StatisticalStandardProfile): StatisticalCategory[] {
  if (!profile) return [...BASELINE_28_CATEGORIES];

  const all = reconcileProfileCategories(profile);
  const terminalList: StatisticalCategory[] = [];
  const terminalIds = new Set<string>();

  for (const cat of all) {
    const directTarget = getDirectCategoryTarget(cat.id, profile);
    if (!directTarget || directTarget === cat.id) {
      if (!terminalIds.has(cat.id)) {
        terminalIds.add(cat.id);
        terminalList.push(cat);
      }
    }
  }

  // Ensure any special category referenced as terminal target is included
  if (profile.mappingRules) {
    for (const rule of Object.values(profile.mappingRules)) {
      if ((rule.action === 'map_single' || rule.action === 'map_multi') && rule.targetCategoryId) {
        const resolution = resolveTerminalCategory(rule.sourceGrapheme, profile);
        if (resolution.terminalCategory && !terminalIds.has(resolution.terminalCategoryId)) {
          terminalIds.add(resolution.terminalCategoryId);
          terminalList.push(resolution.terminalCategory);
        }
      }
    }
  }

  return terminalList.sort((a, b) => a.orderIndex - b.orderIndex);
}

/**
 * Validates whether assigning sourceLetterOrCatId to newTargetCatId would create a cycle.
 * Prevents invalid states and infinite loops.
 */
export function validateMappingChain(
  sourceLetterOrCatId: string,
  newTargetCatId: string,
  profile: StatisticalStandardProfile
): TransitiveMappingValidation {
  if (!sourceLetterOrCatId || !newTargetCatId || !profile) {
    return { isValid: true };
  }

  // Self-assignment check:
  // If setting a category to its own ID, it means "unmap/make independent" - perfectly valid.
  if (sourceLetterOrCatId === newTargetCatId) {
    return { isValid: true };
  }

  // Resolve source category ID if a grapheme was passed
  const sourceCatObj = findCategoryByIdOrSymbol(sourceLetterOrCatId, profile);
  const sourceCatId = sourceCatObj ? sourceCatObj.id : sourceLetterOrCatId;

  if (sourceCatId === newTargetCatId) {
    return { isValid: true };
  }

  // Simulate proposed assignment: sourceCatId -> newTargetCatId
  // Traverse starting from newTargetCatId to see if we ever loop back to sourceCatId
  const visited = new Set<string>([sourceCatId]);
  const chain: string[] = [sourceCatId, newTargetCatId];

  let current: string | null = newTargetCatId;
  const maxHops = 32;
  let hops = 0;

  while (current && hops++ < maxHops) {
    if (visited.has(current)) {
      const srcName = sourceCatObj?.label || sourceLetterOrCatId;
      const targetCatObj = findCategoryByIdOrSymbol(newTargetCatId, profile);
      const targetName = targetCatObj?.label || newTargetCatId;

      const chainFormatted = chain.map(nodeId => {
        const c = findCategoryByIdOrSymbol(nodeId, profile);
        return c ? `${c.label} (${c.symbol})` : nodeId;
      }).join(' ← ');

      return {
        isValid: false,
        chain,
        error: `لا يمكن إسناد فئة [${srcName}] إلى [${targetName}] لأن ذلك ينشئ حلقة إسناد دائرية مغلقة: ${chainFormatted}`
      };
    }

    visited.add(current);
    current = getDirectCategoryTarget(current, profile);
    if (current) {
      chain.push(current);
    }
  }

  return { isValid: true, chain };
}

/**
 * Formats a transitive resolution chain into a human-readable Arabic string.
 * Example: 'ئ ← ي (ياء) ← ى (الألف المقصورة)'
 */
export function formatMappingChain(chain: string[], profile?: StatisticalStandardProfile): string {
  if (!chain || chain.length === 0) return '';
  return chain.map((node, idx) => {
    if (idx === 0) return node;
    const cat = findCategoryByIdOrSymbol(node, profile);
    return cat ? `${cat.symbol} (${cat.label})` : node;
  }).join(' ← ');
}

/**
 * Returns all selectable target categories for letter assignment:
 * includes all currently registered categories plus standard independent categories.
 */
export function getAvailableTargetCategories(profile: StatisticalStandardProfile): StatisticalCategory[] {
  const map = new Map<string, StatisticalCategory>();

  // 1. All categories currently in profile
  if (profile?.categories) {
    profile.categories.forEach(c => map.set(c.id, c));
  }

  // 2. All standard baseline categories
  BASELINE_28_CATEGORIES.forEach(c => {
    if (!map.has(c.id)) map.set(c.id, c);
  });

  // 3. All known special independent categories
  Object.values(KNOWN_SPECIAL_CATEGORIES).forEach(c => {
    if (!map.has(c.id)) map.set(c.id, c);
  });

  return Array.from(map.values()).sort((a, b) => a.orderIndex - b.orderIndex);
}

/**
 * Reconciles the profile categories list:
 * - Keeps baseline 28 categories.
 * - Keeps custom user categories.
 * - Adds special categories (e.g. alif_maqsura, faa_dotless) whenever any rule targets them directly or transitively.
 * - Prunes special categories if no rule targets them (so unassigned categories don't alter baseline results).
 */
export function reconcileProfileCategories(profile: StatisticalStandardProfile): StatisticalCategory[] {
  const usedTargetIds = new Set<string>();
  if (profile?.mappingRules) {
    Object.values(profile.mappingRules).forEach(rule => {
      if ((rule.action === 'map_single' || rule.action === 'map_multi') && rule.targetCategoryId) {
        usedTargetIds.add(rule.targetCategoryId);
        const resolved = resolveTerminalCategory(rule.sourceGrapheme, profile);
        if (resolved.terminalCategoryId) {
          usedTargetIds.add(resolved.terminalCategoryId);
        }
      }
    });
  }

  // If contextual rule for laam_alif is enabled, register the laam_alif category
  const laamAlifRule = profile?.contextualRules?.find(r => r.id === 'rule_laam_alif' || r.type === 'laam_alif');
  if (laamAlifRule?.enabled) {
    usedTargetIds.add('laam_alif');
  }

  const map = new Map<string, StatisticalCategory>();

  // 1. Keep baseline 28 categories always
  BASELINE_28_CATEGORIES.forEach(c => map.set(c.id, c));

  // 2. Keep existing custom or previously active categories that are still referenced
  if (profile?.categories) {
    profile.categories.forEach(c => {
      if (c.isCustom || usedTargetIds.has(c.id)) {
        map.set(c.id, c);
      }
    });
  }

  // 3. If any mapping rule references a known special category, ensure it's in the list
  usedTargetIds.forEach(id => {
    if (!map.has(id) && KNOWN_SPECIAL_CATEGORIES[id]) {
      map.set(id, KNOWN_SPECIAL_CATEGORIES[id]);
    }
  });

  return Array.from(map.values()).sort((a, b) => a.orderIndex - b.orderIndex);
}

/**
 * Single source of truth check for whether Laam-Alif (لا) is counted
 * as an independent statistical unit in the given profile.
 */
export function isLaamAlifRuleEnabled(
  profile?: Pick<StatisticalStandardProfile, 'contextualRules'> | null
): boolean {
  return Boolean(
    profile?.contextualRules?.find(
      (r) => r.id === 'rule_laam_alif' || r.type === 'laam_alif'
    )?.enabled
  );
}

/**
 * Returns a copy of the profile with rule_laam_alif enabled or disabled,
 * and reconciles categories so لا is added or pruned cleanly.
 */
export function withLaamAlifRuleEnabled(
  profile: StatisticalStandardProfile,
  enabled: boolean
): StatisticalStandardProfile {
  const existingRule = profile.contextualRules?.find(
    (r) => r.id === 'rule_laam_alif' || r.type === 'laam_alif'
  );
  const nextContextualRules = existingRule
    ? profile.contextualRules.map((r) =>
        r.id === 'rule_laam_alif' || r.type === 'laam_alif'
          ? { ...r, enabled }
          : r
      )
    : [
        ...(profile.contextualRules || []),
        {
          id: 'rule_laam_alif',
          name: 'احتساب اللام ألف (لا) كوحدة مستقلة',
          description:
            'معاملة تسلسل اللام متبوعاً بالألف داخل نفس الكلمة كوحدة إحصائية مركبة واحدة (لا) تخصم من اللام والألف الأصليين',
          type: 'laam_alif' as const,
          enabled,
          order: 4,
        },
      ];

  const draft: StatisticalStandardProfile = {
    ...profile,
    contextualRules: nextContextualRules,
  };

  return {
    ...draft,
    categories: reconcileProfileCategories(draft),
  };
}

// ============================================================================
// 2. BASELINE MAPPING RULES (Matches legacy scripts/quran_normalization.cjs)
// ============================================================================

export function createBaselineMappingRules(): Record<string, StatisticalMappingRule> {
  const rules: Record<string, StatisticalMappingRule> = {
    // Hamza family
    '\u0621': { sourceGrapheme: '\u0621', sourceName: 'همزة على السطر', action: 'map_single', targetCategoryId: 'alif', description: 'تُسند إلى الألف في المعيار الكانوني المرجعي' },
    '\u0622': { sourceGrapheme: '\u0622', sourceName: 'ألف ممدودة فوقها مدة', action: 'map_single', targetCategoryId: 'alif', description: 'تُسند إلى الألف' },
    '\u0623': { sourceGrapheme: '\u0623', sourceName: 'ألف مهموزة فوقية', action: 'map_single', targetCategoryId: 'alif', description: 'تُسند إلى الألف' },
    '\u0624': { sourceGrapheme: '\u0624', sourceName: 'واو مهموزة', action: 'map_single', targetCategoryId: 'waw', description: 'تُسند إلى الواو في المعيار الكانوني المرجعي' },
    '\u0625': { sourceGrapheme: '\u0625', sourceName: 'ألف مهموزة تحتية', action: 'map_single', targetCategoryId: 'alif', description: 'تُسند إلى الألف' },
    '\u0626': { sourceGrapheme: '\u0626', sourceName: 'ياء مهموزة / نبرة', action: 'map_single', targetCategoryId: 'yaa', description: 'تُسند إلى الياء في المعيار الكانوني المرجعي' },
    '\u0671': { sourceGrapheme: '\u0671', sourceName: 'ألف وصل', action: 'map_single', targetCategoryId: 'alif', description: 'تُسند إلى الألف' },
    '\u0672': { sourceGrapheme: '\u0672', sourceName: 'ألف بمدة همزة موجية', action: 'map_single', targetCategoryId: 'alif', description: 'تُسند إلى الألف' },
    '\u0673': { sourceGrapheme: '\u0673', sourceName: 'ألف بهمزة سفلية متموجة', action: 'map_single', targetCategoryId: 'alif', description: 'تُسند إلى الألف' },
    '\u0627': { sourceGrapheme: '\u0627', sourceName: 'ألف مجردة', action: 'map_single', targetCategoryId: 'alif', description: 'الألف الأصلية' },

    // Taa Marbuta & Alif Maqsura
    '\u0629': { sourceGrapheme: '\u0629', sourceName: 'تاء مربوطة', action: 'map_single', targetCategoryId: 'taa', description: 'تُسند إلى التاء وصلاً في المعيار المرجعي' },
    '\u0649': { sourceGrapheme: '\u0649', sourceName: 'ألف مقصورة', action: 'map_single', targetCategoryId: 'yaa', description: 'تُسند إلى الياء في المعيار الكانوني الكوفي' },

    // Dagger Alif
    '\u0670': { sourceGrapheme: '\u0670', sourceName: 'ألف خنجرية صغيرة', action: 'exclude', description: 'تُستبعد في المعيار الكانوني كعلامة ضبط لا رسم' },

    // Small Quranic letters (Sub-letters)
    '\u06E5': { sourceGrapheme: '\u06E5', sourceName: 'واو صغيرة للصلة', action: 'contextual', targetCategoryId: 'waw', description: 'تُحذف صلة الضمير في أطراف الكلمات وتُثبت واواً داخلها' },
    '\u06E6': { sourceGrapheme: '\u06E6', sourceName: 'ياء صغيرة للصلة', action: 'contextual', targetCategoryId: 'yaa', description: 'تُحذف صلة الضمير في أطراف الكلمات وتُثبت ياءً داخلها' },
    '\u06E7': { sourceGrapheme: '\u06E7', sourceName: 'ياء صغيرة علوية', action: 'map_single', targetCategoryId: 'yaa', description: 'تُسند إلى الياء' },
    '\u06D2': { sourceGrapheme: '\u06D2', sourceName: 'ياء باري', action: 'map_single', targetCategoryId: 'yaa', description: 'تُسند إلى الياء' },
    '\u06CE': { sourceGrapheme: '\u06CE', sourceName: 'ياء صغيرة بنقطتين', action: 'map_single', targetCategoryId: 'yaa', description: 'تُسند إلى الياء' },

    // Standard letters (direct 1-to-1)
    'ب': { sourceGrapheme: 'ب', sourceName: 'باء', action: 'map_single', targetCategoryId: 'baa', description: 'حرف الباء' },
    'ت': { sourceGrapheme: 'ت', sourceName: 'تاء', action: 'map_single', targetCategoryId: 'taa', description: 'حرف التاء' },
    'ث': { sourceGrapheme: 'ث', sourceName: 'ثاء', action: 'map_single', targetCategoryId: 'thaa', description: 'حرف الثاء' },
    'ج': { sourceGrapheme: 'ج', sourceName: 'جيم', action: 'map_single', targetCategoryId: 'jeem', description: 'حرف الجيم' },
    'ح': { sourceGrapheme: 'ح', sourceName: 'حاء', action: 'map_single', targetCategoryId: 'haa_pure', description: 'حرف الحاء' },
    'خ': { sourceGrapheme: 'خ', sourceName: 'خاء', action: 'map_single', targetCategoryId: 'khaa', description: 'حرف الخاء' },
    'د': { sourceGrapheme: 'د', sourceName: 'دال', action: 'map_single', targetCategoryId: 'daal', description: 'حرف الدال' },
    'ذ': { sourceGrapheme: 'ذ', sourceName: 'ذال', action: 'map_single', targetCategoryId: 'thaal', description: 'حرف الذال' },
    'ر': { sourceGrapheme: 'ر', sourceName: 'راء', action: 'map_single', targetCategoryId: 'raa', description: 'حرف الراء' },
    'ز': { sourceGrapheme: 'ز', sourceName: 'زاي', action: 'map_single', targetCategoryId: 'zay', description: 'حرف الزاي' },
    'س': { sourceGrapheme: 'س', sourceName: 'سين', action: 'map_single', targetCategoryId: 'seen', description: 'حرف السين' },
    'ش': { sourceGrapheme: 'ش', sourceName: 'شين', action: 'map_single', targetCategoryId: 'sheen', description: 'حرف الشين' },
    'ص': { sourceGrapheme: 'ص', sourceName: 'صاد', action: 'map_single', targetCategoryId: 'saad', description: 'حرف الصاد' },
    'ض': { sourceGrapheme: 'ض', sourceName: 'ضاد', action: 'map_single', targetCategoryId: 'daad', description: 'حرف الضاد' },
    'ط': { sourceGrapheme: 'ط', sourceName: 'طاء', action: 'map_single', targetCategoryId: 'taa_heavy', description: 'حرف الطاء' },
    'ظ': { sourceGrapheme: 'ظ', sourceName: 'ظاء', action: 'map_single', targetCategoryId: 'zaa_heavy', description: 'حرف الظاء' },
    'ع': { sourceGrapheme: 'ع', sourceName: 'عين', action: 'map_single', targetCategoryId: 'ayn', description: 'حرف العين' },
    'غ': { sourceGrapheme: 'غ', sourceName: 'غين', action: 'map_single', targetCategoryId: 'ghayn', description: 'حرف الغين' },
    'ف': { sourceGrapheme: 'ف', sourceName: 'فاء', action: 'map_single', targetCategoryId: 'faa', description: 'حرف الفاء' },
    'ق': { sourceGrapheme: 'ق', sourceName: 'قاف', action: 'map_single', targetCategoryId: 'qaaf', description: 'حرف القاف' },
    'ك': { sourceGrapheme: 'ك', sourceName: 'كاف', action: 'map_single', targetCategoryId: 'kaaf', description: 'حرف الكاف' },
    'ل': { sourceGrapheme: 'ل', sourceName: 'لام', action: 'map_single', targetCategoryId: 'laam', description: 'حرف اللام' },
    'م': { sourceGrapheme: 'م', sourceName: 'ميم', action: 'map_single', targetCategoryId: 'meem', description: 'حرف الميم' },
    'ن': { sourceGrapheme: 'ن', sourceName: 'نون', action: 'map_single', targetCategoryId: 'noon', description: 'حرف النون' },
    'ه': { sourceGrapheme: 'ه', sourceName: 'هاء', action: 'map_single', targetCategoryId: 'haa', description: 'حرف الهاء' },
    'و': { sourceGrapheme: 'و', sourceName: 'واو', action: 'map_single', targetCategoryId: 'waw', description: 'حرف الواو' },
    'ي': { sourceGrapheme: 'ي', sourceName: 'ياء', action: 'map_single', targetCategoryId: 'yaa', description: 'حرف الياء' }
  };

  return rules;
}

export const DEFAULT_CONTEXTUAL_RULES: ContextualRule[] = [
  {
    id: 'rule_small_waw_ya_sila',
    name: 'معالجة صلة هاء وميم الضمير',
    description: 'إسقاط واو وياء الصلة الصغرى المتصلة بهاء الضمير أو ميم الجمع عند أطراف الكلمات مع تثبيت الأحرف الصغيرة الداخلية (مثل: دَاوُۥدَ)',
    type: 'small_waw_ya_sila',
    enabled: true,
    order: 1
  },
  {
    id: 'rule_shaddah_gemination',
    name: 'فك الإدغام للحرف المشدد',
    description: 'مضاعفة الحرف المشدد إلى حرفين صوتيين (معيار صوتي اختياري)',
    type: 'shaddah_gemination',
    enabled: false,
    order: 2
  },
  {
    id: 'rule_maddah_expansion',
    name: 'فك الألف الممدودة (آ)',
    description: 'تفكيك رمز المدة فوق الألف إلى وحدتي ألف متتابعتين [ا, ا]',
    type: 'maddah_expansion',
    enabled: false,
    order: 3
  },
  {
    id: 'rule_laam_alif',
    name: 'احتساب اللام ألف (لا) كوحدة مستقلة',
    description: 'معاملة تسلسل اللام متبوعاً بالألف داخل نفس الكلمة كوحدة إحصائية مركبة واحدة (لا) تخصم من اللام والألف الأصليين',
    type: 'laam_alif',
    enabled: false,
    order: 4
  }
];

export const DEFAULT_EXCLUDED_POLICY: ExcludedSymbolsPolicy = {
  stripTashkeel: true,
  stripTatweel: true,
  stripWaqfSigns: true,
  stripQuranicAnnotationMarks: true,
  treatUnmappedAs: 'exclude'
};

export const DEFAULT_WORD_RULES: WordStatisticalRules = {
  tokenizationStrategy: 'whitespace',
  stripDiacriticsInLexical: true,
  normalizeAlifsInLexical: true,
  normalizeTaaMarbutaToHaaInLexical: false,
  preserveStandaloneHamzaInLexical: true,
  lemmatizationEnabled: true
};

// ============================================================================
// 3. DETERMINISTIC PROFILE HASH FUNCTION
// ============================================================================

export function computeStatisticalProfileHash(profile: Omit<StatisticalStandardProfile, 'hash'>): string {
  // Simple, deterministic FNV-1a hash
  const canonicalString = JSON.stringify({
    categories: profile.categories.map(c => ({ id: c.id, sym: c.symbol, ord: c.orderIndex, tgt: c.targetCategoryId })),
    mappingRules: Object.entries(profile.mappingRules)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => ({ k, a: v.action, t: v.targetCategoryId, u: v.producedUnits })),
    contextual: profile.contextualRules.map(r => ({ id: r.id, e: r.enabled })),
    excluded: profile.excludedPolicy,
    word: profile.wordRules
  });

  let hash = 0x811c9dc5;
  for (let i = 0; i < canonicalString.length; i++) {
    hash ^= canonicalString.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `std_${hex}`;
}

// ============================================================================
// 4. BUILT-IN PRESETS
// ============================================================================

export const BASELINE_STANDARD_PROFILE: StatisticalStandardProfile = (() => {
  const categories = [...BASELINE_28_CATEGORIES];
  const mappingRules = createBaselineMappingRules();
  const contextualRules = DEFAULT_CONTEXTUAL_RULES.map(r => ({ ...r }));
  const excludedPolicy = { ...DEFAULT_EXCLUDED_POLICY };
  const wordRules = { ...DEFAULT_WORD_RULES };

  const profileBase = {
    id: 'preset_baseline_28',
    name: 'المعيار المرجعي الكانوني — 28 حرفاً',
    description: 'المعيار الأصلي المعتمد في بحوث بصمة السور (325,754 حرفاً للمصحف الكوفي). يسند الياء المهموزة (ئ) للياء والواو المهموزة (ؤ) للواو، ويسند التاء المربوطة للتاء، والألف المقصورة للياء، ويستبعد الألف الخنجرية.',
    version: 1,
    isBuiltIn: true,
    author: 'فريق بصمة السور',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    categories,
    mappingRules,
    contextualRules,
    excludedPolicy,
    wordRules
  };

  return {
    ...profileBase,
    hash: computeStatisticalProfileHash(profileBase)
  };
})();

export const INDEPENDENT_HAMZA_PROFILE: StatisticalStandardProfile = (() => {
  const categories = [INDEPENDENT_HAMZA_CATEGORY, ...BASELINE_28_CATEGORIES];
  const mappingRules = createBaselineMappingRules();

  // Assign standalone hamza to dedicated hamza category
  mappingRules['\u0621'] = {
    sourceGrapheme: '\u0621',
    sourceName: 'همزة على السطر',
    action: 'map_single',
    targetCategoryId: 'hamza',
    description: 'تُسند إلى فئة الهمزة المستقلة'
  };

  const contextualRules = DEFAULT_CONTEXTUAL_RULES.map(r => ({ ...r }));
  const profileBase = {
    id: 'preset_independent_hamza_29',
    name: 'معيار الهمزة المستقلة — 29 حرفاً',
    description: 'يفرد الهمزة الصريحة على السطر (ء) كفئة إحصائية مستقلة رقم 29، مع إبقاء همزات الألف على الألف وهمزات المقاعد على مقاعدها.',
    version: 1,
    isBuiltIn: true,
    author: 'معمل المعايير الإحصائية',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    categories,
    mappingRules,
    contextualRules,
    excludedPolicy: { ...DEFAULT_EXCLUDED_POLICY },
    wordRules: { ...DEFAULT_WORD_RULES }
  };

  return {
    ...profileBase,
    hash: computeStatisticalProfileHash(profileBase)
  };
})();

export const HAMZA_BY_SEAT_PROFILE: StatisticalStandardProfile = (() => {
  const categories = [INDEPENDENT_HAMZA_CATEGORY, ...BASELINE_28_CATEGORIES];
  const mappingRules = createBaselineMappingRules();

  // Hamza by seat
  mappingRules['\u0621'] = { sourceGrapheme: '\u0621', sourceName: 'همزة على السطر', action: 'map_single', targetCategoryId: 'hamza', description: 'همزة مستقلة' };
  mappingRules['\u0623'] = { sourceGrapheme: '\u0623', sourceName: 'ألف مهموزة فوقية', action: 'map_single', targetCategoryId: 'alif', description: 'مقعد الألف' };
  mappingRules['\u0625'] = { sourceGrapheme: '\u0625', sourceName: 'ألف مهموزة تحتية', action: 'map_single', targetCategoryId: 'alif', description: 'مقعد الألف' };
  mappingRules['\u0622'] = { sourceGrapheme: '\u0622', sourceName: 'ألف ممدودة', action: 'map_single', targetCategoryId: 'alif', description: 'مقعد الألف' };
  mappingRules['\u0624'] = { sourceGrapheme: '\u0624', sourceName: 'واو مهموزة', action: 'map_single', targetCategoryId: 'waw', description: 'مقعد الواو (تُسند للواو بحسب الرسم العثماني)' };
  mappingRules['\u0626'] = { sourceGrapheme: '\u0626', sourceName: 'ياء مهموزة', action: 'map_single', targetCategoryId: 'yaa', description: 'مقعد الياء (تُسند للياء بحسب الرسم العثماني)' };

  const profileBase = {
    id: 'preset_hamza_by_seat',
    name: 'معيار الهمزة بحسب المقعد — 29 حرفاً',
    description: 'يفصل الهمزة على السطر في فئة مستقلة، ويسند الهمزة على الواو (ؤ) إلى الواو، والهمزة على الياء (ئ) إلى الياء، والهمزة على الألف إلى الألف بحسب الرسم العثماني.',
    version: 1,
    isBuiltIn: true,
    author: 'معمل المعايير الإحصائية',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    categories,
    mappingRules,
    contextualRules: DEFAULT_CONTEXTUAL_RULES.map(r => ({ ...r })),
    excludedPolicy: { ...DEFAULT_EXCLUDED_POLICY },
    wordRules: { ...DEFAULT_WORD_RULES }
  };

  return {
    ...profileBase,
    hash: computeStatisticalProfileHash(profileBase)
  };
})();

export const UNIFIED_ALIF_FAMILY_PROFILE: StatisticalStandardProfile = (() => {
  const categories = [...BASELINE_28_CATEGORIES];
  const mappingRules = createBaselineMappingRules();

  // All hamza variants map to alif explicitly
  const alifRule: StatisticalMappingRule = {
    sourceGrapheme: '',
    sourceName: '',
    action: 'map_single',
    targetCategoryId: 'alif',
    description: 'توحيد عائلة الهمزة والألف في فئة الألف'
  };

  ['\u0621', '\u0622', '\u0623', '\u0624', '\u0625', '\u0626', '\u0671', '\u0672', '\u0673'].forEach(code => {
    mappingRules[code] = {
      ...mappingRules[code],
      ...alifRule,
      sourceGrapheme: code,
      sourceName: mappingRules[code]?.sourceName || 'رمز من عائلة الألف'
    };
  });

  const profileBase = {
    id: 'preset_unified_alif_family',
    name: 'معيار توحيد عائلة الهمزة مع الألف',
    description: 'يدمج جميع مظاهر الهمزة والهمزات على المقاعد (ء، أ، إ، آ، ٱ، ؤ، ئ) صراحة ضمن فئة الألف الواحدة في ميزان الحروف.',
    version: 1,
    isBuiltIn: true,
    author: 'معمل المعايير الإحصائية',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    categories,
    mappingRules,
    contextualRules: DEFAULT_CONTEXTUAL_RULES.map(r => ({ ...r })),
    excludedPolicy: { ...DEFAULT_EXCLUDED_POLICY },
    wordRules: { ...DEFAULT_WORD_RULES }
  };

  return {
    ...profileBase,
    hash: computeStatisticalProfileHash(profileBase)
  };
})();

export const ADVANCED_PHONETIC_PROFILE: StatisticalStandardProfile = (() => {
  const categories = [
    INDEPENDENT_HAMZA_CATEGORY,
    ...BASELINE_28_CATEGORIES
  ];
  const mappingRules = createBaselineMappingRules();

  // Enable standalone hamza
  mappingRules['\u0621'] = { sourceGrapheme: '\u0621', sourceName: 'همزة على السطر', action: 'map_single', targetCategoryId: 'hamza', description: 'همزة مستقلة' };
  
  // Include Dagger Alif as unit Alif
  mappingRules['\u0670'] = {
    sourceGrapheme: '\u0670',
    sourceName: 'ألف خنجرية صغيرة',
    action: 'map_single',
    targetCategoryId: 'alif',
    description: 'احتساب الألف الخنجرية كوحدة ألف إحصائية كاملة'
  };

  // Multi-unit: Expand Maddah \u0622 to 2 units [ا, ا]
  mappingRules['\u0622'] = {
    sourceGrapheme: '\u0622',
    sourceName: 'ألف ممدودة فوقها مدة',
    action: 'map_multi',
    targetCategoryId: 'alif',
    producedUnits: ['ا', 'ا'],
    description: 'فك الألف الممدودة صوتياً إلى وحدتي ألف [ا، ا]'
  };

  // Enable maddah contextual expansion
  const contextualRules = DEFAULT_CONTEXTUAL_RULES.map(r => {
    if (r.id === 'rule_maddah_expansion') return { ...r, enabled: true };
    return { ...r };
  });

  const profileBase = {
    id: 'preset_advanced_phonetic',
    name: 'معيار صوتي تحليلي متقدم (متعدد الوحدات)',
    description: 'معيار بحثي يختبر النماذج الصوتية المتقدمة: يفصل الهمزة، ويحتسب الألف الخنجرية كوحدة ألف، ويفك الألف الممدودة (آ) إلى وحدتين إحصائيتين مع حفظ الإسناد الدقيق لمصدر كل وحدة.',
    version: 1,
    isBuiltIn: true,
    author: 'معمل المعايير الإحصائية',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    categories,
    mappingRules,
    contextualRules,
    excludedPolicy: { ...DEFAULT_EXCLUDED_POLICY },
    wordRules: { ...DEFAULT_WORD_RULES }
  };

  return {
    ...profileBase,
    hash: computeStatisticalProfileHash(profileBase)
  };
})();

export const DOTLESS_CATEGORIES_PROFILE: StatisticalStandardProfile = (() => {
  const categories = [
    DOTLESS_BAA_CATEGORY,
    ALIF_MAQSURA_CATEGORY,
    FAA_DOTLESS_CATEGORY,
    LAAM_ALIF_CATEGORY,
    ...BASELINE_28_CATEGORIES
  ];
  const mappingRules = createBaselineMappingRules();

  // 1. ب، ت، ث -> الباء بلا نقطة (ٮ)
  ['ب', 'ت', 'ث'].forEach(ch => {
    mappingRules[ch] = {
      sourceGrapheme: ch,
      sourceName: ch === 'ب' ? 'باء' : ch === 'ت' ? 'تاء' : 'ثاء',
      action: 'map_single',
      targetCategoryId: 'baa_dotless',
      description: 'إسناد إلى الباء بلا نقطة (ٮ)'
    };
  });

  // 2. ن -> تبقى نوناً دون تغيير (استثناء مقصود)
  mappingRules['ن'] = {
    sourceGrapheme: 'ن',
    sourceName: 'نون',
    action: 'map_single',
    targetCategoryId: 'noon',
    description: 'حرف النون الأصلي (استثناء محفوظ دون تغيير)'
  };

  // 3. ي -> الألف المقصورة (ى) (وكذلك \u0649 و \u06E6 وما يتبع الياء)
  ['ي', '\u0649', '\u06E6', '\u06E7', '\u06D2', '\u06CE'].forEach(ch => {
    mappingRules[ch] = {
      sourceGrapheme: ch,
      sourceName: mappingRules[ch]?.sourceName || 'ياء/ألف مقصورة',
      action: ch === '\u06E6' ? 'contextual' : 'map_single',
      targetCategoryId: 'alif_maqsura',
      description: 'إسناد إلى الألف المقصورة (ى)'
    };
  });

  // 4. ج، خ -> الحاء (ح)
  ['ج', 'خ'].forEach(ch => {
    mappingRules[ch] = {
      sourceGrapheme: ch,
      sourceName: ch === 'ج' ? 'جيم' : 'خاء',
      action: 'map_single',
      targetCategoryId: 'haa_pure',
      description: 'إسناد إلى الحاء (ح)'
    };
  });

  // 5. د، ذ -> الدال (د)
  mappingRules['ذ'] = {
    sourceGrapheme: 'ذ',
    sourceName: 'ذال',
    action: 'map_single',
    targetCategoryId: 'daal',
    description: 'إسناد إلى الدال (د)'
  };

  // 6. ر، ز -> الراء (ر)
  mappingRules['ز'] = {
    sourceGrapheme: 'ز',
    sourceName: 'زاي',
    action: 'map_single',
    targetCategoryId: 'raa',
    description: 'إسناد إلى الراء (ر)'
  };

  // 7. س، ش -> السين (س)
  mappingRules['ش'] = {
    sourceGrapheme: 'ش',
    sourceName: 'شين',
    action: 'map_single',
    targetCategoryId: 'seen',
    description: 'إسناد إلى السين (س)'
  };

  // 8. ص، ض -> الصاد (ص)
  mappingRules['ض'] = {
    sourceGrapheme: 'ض',
    sourceName: 'ضاد',
    action: 'map_single',
    targetCategoryId: 'saad',
    description: 'إسناد إلى الصاد (ص)'
  };

  // 9. ط، ظ -> الطاء (ط)
  mappingRules['ظ'] = {
    sourceGrapheme: 'ظ',
    sourceName: 'ظاء',
    action: 'map_single',
    targetCategoryId: 'taa_heavy',
    description: 'إسناد إلى الطاء (ط)'
  };

  // 10. ع، غ -> العين (ع)
  mappingRules['غ'] = {
    sourceGrapheme: 'غ',
    sourceName: 'غين',
    action: 'map_single',
    targetCategoryId: 'ayn',
    description: 'إسناد إلى العين (ع)'
  };

  // 11. ف، ق -> الفاء بلا نقطة (ڡ)
  ['ف', 'ق'].forEach(ch => {
    mappingRules[ch] = {
      sourceGrapheme: ch,
      sourceName: ch === 'ف' ? 'فاء' : 'قاف',
      action: 'map_single',
      targetCategoryId: 'faa_dotless',
      description: 'إسناد إلى الفاء بلا نقطة (ڡ)'
    };
  });

  // 12. ة -> الهاء (ه)
  mappingRules['\u0629'] = {
    sourceGrapheme: '\u0629',
    sourceName: 'تاء مربوطة',
    action: 'map_single',
    targetCategoryId: 'haa',
    description: 'إسناد التاء المربوطة إلى الهاء (ه)'
  };

  // 13. ئ -> الياء (ي)
  mappingRules['\u0626'] = {
    sourceGrapheme: '\u0626',
    sourceName: 'ياء مهموزة / نبرة',
    action: 'map_single',
    targetCategoryId: 'yaa',
    description: 'إسناد الياء المهموزة إلى الياء (ي)'
  };

  // 14. ؤ -> الواو (و)
  mappingRules['\u0624'] = {
    sourceGrapheme: '\u0624',
    sourceName: 'واو مهموزة',
    action: 'map_single',
    targetCategoryId: 'waw',
    description: 'إسناد الواو المهموزة إلى الواو (و)'
  };

  // 15. تفعيل وحدة اللام ألف (لا) افتراضياً ضمن معيار رسم المصحف العتيق
  const contextualRules = DEFAULT_CONTEXTUAL_RULES.map(r => {
    if (r.id === 'rule_laam_alif' || r.type === 'laam_alif') {
      return { ...r, enabled: true };
    }
    return { ...r };
  });

  const profileBase = {
    id: 'preset_dotless_categories',
    name: 'معيار الفئات غير المنقوطة (رسم المصحف العتيق)',
    description: 'معيار يدمج الحروف المتماثلة في صور الرسم العثماني المبكر غير المنقوط: (ب، ت، ث ← ٮ)، (ي، ى ← ى)، (ف، ق ← ڡ)، (ج، خ ← ح)، (د، ذ ← د)، (ر، ز ← ر)، (س، ش ← س)، (ص، ض ← ص)، (ط، ظ ← ط)، (ع، غ ← ع)، (ة ← ه)، (ئ ← ي)، (ؤ ← و)، مع تفعيل وحدة اللام ألف (لا) كوحدة مركبة واستثناء النون وإبقائها مستقلة.',
    version: 1,
    isBuiltIn: true,
    author: 'معمل المعايير الإحصائية',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    categories: reconcileProfileCategories({ categories, mappingRules, contextualRules } as any),
    mappingRules,
    contextualRules,
    excludedPolicy: { ...DEFAULT_EXCLUDED_POLICY },
    wordRules: { ...DEFAULT_WORD_RULES }
  };

  return {
    ...profileBase,
    hash: computeStatisticalProfileHash(profileBase)
  };
})();

export const INDEPENDENT_SPECIAL_CATEGORIES_PROFILE: StatisticalStandardProfile = (() => {
  const categories = [
    INDEPENDENT_HAMZA_CATEGORY,
    TAA_MARBUTA_INDEPENDENT_CATEGORY,
    ALIF_MAQSURA_CATEGORY,
    ...BASELINE_28_CATEGORIES
  ];
  const mappingRules = createBaselineMappingRules();

  // 1. Standalone Hamza -> 'hamza'
  mappingRules['\u0621'] = {
    sourceGrapheme: '\u0621',
    sourceName: 'همزة على السطر',
    action: 'map_single',
    targetCategoryId: 'hamza',
    description: 'إسناد إلى فئة الهمزة المستقلة (ء)'
  };

  // 2. Taa Marbuta -> 'taa_marbuta'
  mappingRules['\u0629'] = {
    sourceGrapheme: '\u0629',
    sourceName: 'تاء مربوطة',
    action: 'map_single',
    targetCategoryId: 'taa_marbuta',
    description: 'إسناد إلى فئة التاء المربوطة المستقلة (ة)'
  };

  // 3. Alif Maqsura -> 'alif_maqsura'
  mappingRules['\u0649'] = {
    sourceGrapheme: '\u0649',
    sourceName: 'ألف مقصورة',
    action: 'map_single',
    targetCategoryId: 'alif_maqsura',
    description: 'إسناد إلى فئة الألف المقصورة المستقلة (ى)'
  };

  const profileBase = {
    id: 'preset_independent_special_categories',
    name: 'معيار استقلال الفئات الخاصة — 31 فئة',
    description: 'يفرد التاء المربوطة (ة)، والألف المقصورة (ى)، والهمزة على السطر (ء) في فئات إحصائية مستقلة غير مدمجة، مع الحفاظ على الحروف الهجائية الـ28 على أصولها (إجمالي 31 فئة).',
    version: 1,
    isBuiltIn: true,
    author: 'معمل المعايير الإحصائية',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    categories: reconcileProfileCategories({ categories, mappingRules } as any),
    mappingRules,
    contextualRules: DEFAULT_CONTEXTUAL_RULES.map(r => ({ ...r })),
    excludedPolicy: { ...DEFAULT_EXCLUDED_POLICY },
    wordRules: { ...DEFAULT_WORD_RULES }
  };

  return {
    ...profileBase,
    hash: computeStatisticalProfileHash(profileBase)
  };
})();

export const COMPOUND_LAAM_ALIF_PROFILE: StatisticalStandardProfile = (() => {
  const categories = [
    LAAM_ALIF_CATEGORY,
    ...BASELINE_28_CATEGORIES
  ];
  const mappingRules = createBaselineMappingRules();
  const contextualRules = DEFAULT_CONTEXTUAL_RULES.map(r => {
    if (r.id === 'rule_laam_alif' || r.type === 'laam_alif') {
      return { ...r, enabled: true };
    }
    return { ...r };
  });

  const profileBase = {
    id: 'preset_compound_laam_alif',
    name: 'معيار اللام ألف كوحدة مستقلة — 29 فئة',
    description: 'يعامل تسلسل اللام والألف داخل الكلمة الواحدة كوحدة إحصائية مركبة (لا)، ويخصمها من اللام والألف الأصليين لمنع التكرار المزدوج مع حظر دمج ما يفصل بينه حد كلمة.',
    version: 1,
    isBuiltIn: true,
    author: 'معمل المعايير الإحصائية',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    categories: reconcileProfileCategories({ categories, mappingRules, contextualRules } as any),
    mappingRules,
    contextualRules,
    excludedPolicy: { ...DEFAULT_EXCLUDED_POLICY },
    wordRules: { ...DEFAULT_WORD_RULES }
  };

  return {
    ...profileBase,
    hash: computeStatisticalProfileHash(profileBase)
  };
})();

export const BUILT_IN_PROFILES: StatisticalStandardProfile[] = [
  BASELINE_STANDARD_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  INDEPENDENT_HAMZA_PROFILE,
  HAMZA_BY_SEAT_PROFILE,
  INDEPENDENT_SPECIAL_CATEGORIES_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  UNIFIED_ALIF_FAMILY_PROFILE,
  ADVANCED_PHONETIC_PROFILE
];

export function getBuiltInProfiles(): StatisticalStandardProfile[] {
  return BUILT_IN_PROFILES.map(p => JSON.parse(JSON.stringify(p)));
}

export function getDefaultStatisticalProfile(): StatisticalStandardProfile {
  return JSON.parse(JSON.stringify(BASELINE_STANDARD_PROFILE));
}

// ============================================================================
// 5. CORE STATISTICAL ANALYSIS ENGINE (Levels 1, 2, 3 Rules)
// ============================================================================

export const LAAM_ALIF_SECOND_CHARS: ReadonlySet<string> = new Set([
  '\u0627', // ا
  '\u0623', // أ
  '\u0625', // إ
  '\u0622', // آ
  '\u0671', // ٱ
  '\u0672', // ٲ
  '\u0673', // ٳ
]);

/**
 * True for Quranic waqf signs, pause markers, ayah/rub symbols, whitespace, and punctuation
 * that MUST stop Laam-Alif pairing across words or pauses.
 * Explicitly excludes intra-word combining/tajweed marks (e.g. U+06E2, U+06E3, U+06EA..U+06ED).
 */
export function isLaamAlifBoundaryChar(char: string): boolean {
  if (!char) return true;
  if (/\s/.test(char)) return true;
  const cp = char.codePointAt(0) || 0;
  return (
    (cp >= 0x06D6 && cp <= 0x06DC) || // ۖ ۗ ۘ ۙ ۚ ۛ ۜ (waqf & pause/seen marks)
    cp === 0x06DD ||                   // ۝ end of ayah
    cp === 0x06DE ||                   // ۞ rub el hizb
    (cp >= 0x06DF && cp <= 0x06E1) ||  // ۟ ۠ ۡ
    cp === 0x06E4 ||                   // ۤ
    cp === 0x06E8 ||                   // ۨ small high noon
    cp === 0x06E9 ||                   // ۩ sajdah
    /[،؛.؟!:()\[\]﴾﴿«»]/.test(char)
  );
}

/**
 * True for non-breaking intra-word diacritics, tatweel, and combining tajweed marks
 * that may safely appear between Laam (ل) and its paired Alif inside a single word.
 */
export function isLaamAlifSkippableMark(char: string): boolean {
  if (!char) return false;
  if (char === '\u0640') return true; // Tatweel / Kashida
  const cp = char.codePointAt(0) || 0;
  return (
    (cp >= 0x064B && cp <= 0x065F) ||  // Harakat, shaddah, sukun, maddah above
    (cp >= 0x0610 && cp <= 0x061A) ||  // Combining honorific/quranic marks
    cp === 0x06E2 ||                   // ۢ Small High Meem Isolated Form
    cp === 0x06E3 ||                   // ۣ Small Low Seen
    (cp >= 0x06EA && cp <= 0x06ED)     // ۪ ۫ ۬ ۭ (Warsh imalah, ishmam, tasheel, low meem)
  );
}

/**
 * Finds the paired Alif code-point index following Laam at `laamIndex` within the same word,
 * or returns -1 if blocked by a waqf/word boundary or another base character.
 */
export function findPairedLaamAlifIndex(chars: ReadonlyArray<string>, laamIndex: number): number {
  if (laamIndex < 0 || laamIndex >= chars.length || chars[laamIndex] !== '\u0644') {
    return -1;
  }
  for (let j = laamIndex + 1; j < chars.length; j++) {
    const nextChar = chars[j];
    if (isLaamAlifBoundaryChar(nextChar)) {
      return -1;
    }
    if (isLaamAlifSkippableMark(nextChar)) {
      continue;
    }
    if (LAAM_ALIF_SECOND_CHARS.has(nextChar)) {
      return j;
    }
    return -1;
  }
  return -1;
}

/**
 * Pure evaluation function that takes raw Quranic text and a StatisticalStandardProfile,
 * and produces a rigorous, zero-phantom analysis breakdown with unit provenance.
 */
export function analyzeTextWithStandard(
  rawText: string,
  profile: StatisticalStandardProfile
): StandardUnitAnalysisResult {
  if (!rawText) {
    return {
      rawText: '',
      totalUnits: 0,
      units: [],
      categoryCounts: {},
      categoryPercentages: {},
      excludedGraphemes: [],
      profileId: profile.id,
      profileName: profile.name,
      profileHash: profile.hash
    };
  }

  // Pre-build category lookup map
  const categoryMap = new Map<string, StatisticalCategory>();
  profile.categories.forEach(c => categoryMap.set(c.id, c));
  Object.values(KNOWN_SPECIAL_CATEGORIES).forEach(c => {
    if (!categoryMap.has(c.id)) {
      categoryMap.set(c.id, c);
    }
  });

  // Determine active contextual rules
  const silaRuleActive = profile.contextualRules.find(r => r.id === 'rule_small_waw_ya_sila')?.enabled ?? true;
  const shaddahGeminationActive = profile.contextualRules.find(r => r.id === 'rule_shaddah_gemination' || r.type === 'shaddah_gemination')?.enabled ?? false;
  const maddahExpansionActive = profile.contextualRules.find(r => r.id === 'rule_maddah_expansion' || r.type === 'maddah_expansion')?.enabled ?? false;
  const laamAlifRuleActive = profile.contextualRules.find(r => r.id === 'rule_laam_alif' || r.type === 'laam_alif')?.enabled ?? false;

  // Level 3 Contextual Pre-Pass: identify indices affected by boundary sila rules
  // Contextual rule for Sila \u06E5\u06E6:
  // When attached to pronoun Haa (\u0647[\u06E5\u06E6]) or plural Meem (\u0645[\u06E5\u06E6])
  // followed by a word boundary (space, punctuation, or end of string), they are contextual silas and should be excluded.
  const contextuallyExcludedIndices = new Set<number>();
  if (silaRuleActive) {
    // Regex matching haa/meem with optional diacritics followed by sila mark and word boundary or end of word
    // Matches Layer 3 prepareAyahForLetters in scripts/quran_normalization.cjs
    const silaRegex = /([مهـ][\u064B-\u065F]*)([\u06E5\u06E6])[\u0653]*(?=\s|[\u06D6-\u06ED\u06DF-\u06E4\u0610-\u061A]|$)/g;
    let match: RegExpExecArray | null;
    while ((match = silaRegex.exec(rawText)) !== null) {
      // index of the second capture group (the sila mark) in characters
      const silaCharIndex = match.index + match[1].length;
      contextuallyExcludedIndices.add(silaCharIndex);
    }
  }

  const units: ProducedUnitDetail[] = [];
  const excludedGraphemes: ExcludedGraphemeDetail[] = [];
  const categoryCounts: Record<string, number> = {};
  const consumedIndices = new Set<number>();

  // Initialize category counts to 0
  profile.categories.forEach(c => {
    categoryCounts[c.id] = 0;
  });

  const chars = Array.from(rawText);
  let globalUnitIndex = 0;

  for (let charIndex = 0; charIndex < chars.length; charIndex++) {
    if (consumedIndices.has(charIndex)) {
      continue;
    }

    const char = chars[charIndex];
    const codePoint = char.codePointAt(0) || 0;

    // 1. Whitespace
    if (/\s/.test(char)) {
      continue; // Whitespaces are structural delimiters, not letters
    }

    // 2. Tatweel / Kashida
    if (char === '\u0640' && profile.excludedPolicy.stripTatweel) {
      excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: 'تطويل (كشيدة)' });
      continue;
    }

    // 3. Shaddah handling
    if (char === '\u0651') {
      if (shaddahGeminationActive && units.length > 0) {
        const prevUnit = units[units.length - 1];
        const isShaddahInsideLaamAlif =
          prevUnit.categoryId === 'laam_alif' &&
          prevUnit.sourceEndCharIndex !== undefined &&
          charIndex > prevUnit.sourceCharIndex &&
          charIndex < prevUnit.sourceEndCharIndex - 1;

        if (isShaddahInsideLaamAlif) {
          // Gemination applies strictly to the host Laam (\u0644), never duplicating the composite laam_alif unit
          const laamRule = profile.mappingRules['\u0644'];
          if (laamRule?.action === 'exclude') {
            excludedGraphemes.push({
              grapheme: char,
              sourceCharIndex: charIndex,
              reason: laamRule.description || 'شدة ملحقة بلام مستبعدة بحسب قاعدة المعيار'
            });
          } else {
            const laamResolution = resolveTerminalCategory('\u0644', profile);
            const laamCatId = laamResolution.terminalCategoryId || laamRule?.targetCategoryId || 'laam';
            const laamCategory = laamResolution.terminalCategory || categoryMap.get(laamCatId);
            const newUnit: ProducedUnitDetail = {
              unitIndex: globalUnitIndex++,
              unitChar: laamCategory ? laamCategory.symbol : '\u0644',
              categoryId: laamCatId,
              categoryLabel: laamCategory ? laamCategory.label : 'لام',
              sourceGrapheme: char,
              sourceCharIndex: charIndex,
              unitIndexInChar: 0,
              isContextual: true,
              provenanceNote: `فك إدغام الشدة الملحقة بحرف اللام (\u0644) داخل وحدة (${prevUnit.unitChar})`
            };
            units.push(newUnit);
            categoryCounts[newUnit.categoryId] = (categoryCounts[newUnit.categoryId] || 0) + 1;
          }
        } else if (
          prevUnit.categoryId === 'laam_alif' &&
          prevUnit.sourceEndCharIndex !== undefined &&
          charIndex >= prevUnit.sourceEndCharIndex
        ) {
          // If shaddah follows after the paired Alif of laam_alif, resolve that host Alif instead of duplicating laam_alif
          const hostAlifChar = chars[prevUnit.sourceEndCharIndex - 1] || '\u0627';
          const alifRule = profile.mappingRules[hostAlifChar];
          if (alifRule?.action === 'exclude') {
            excludedGraphemes.push({
              grapheme: char,
              sourceCharIndex: charIndex,
              reason: alifRule.description || 'شدة ملحقة بحرف مستبعد بحسب قاعدة المعيار'
            });
          } else {
            const alifResolution = resolveTerminalCategory(hostAlifChar, profile);
            const alifCatId = alifResolution.terminalCategoryId || alifRule?.targetCategoryId || 'alif';
            const alifCategory = alifResolution.terminalCategory || categoryMap.get(alifCatId);
            const newUnit: ProducedUnitDetail = {
              unitIndex: globalUnitIndex++,
              unitChar: alifCategory ? alifCategory.symbol : hostAlifChar,
              categoryId: alifCatId,
              categoryLabel: alifCategory ? alifCategory.label : 'ألف',
              sourceGrapheme: char,
              sourceCharIndex: charIndex,
              unitIndexInChar: 0,
              isContextual: true,
              provenanceNote: `فك إدغام الشدة الملحقة بالحرف (${hostAlifChar})`
            };
            units.push(newUnit);
            categoryCounts[newUnit.categoryId] = (categoryCounts[newUnit.categoryId] || 0) + 1;
          }
        } else {
          // Gemination: duplicate the immediately preceding produced unit
          const newUnit: ProducedUnitDetail = {
            unitIndex: globalUnitIndex++,
            unitChar: prevUnit.unitChar,
            categoryId: prevUnit.categoryId,
            categoryLabel: prevUnit.categoryLabel,
            sourceGrapheme: char,
            sourceCharIndex: charIndex,
            unitIndexInChar: 0,
            isContextual: true,
            provenanceNote: `فك إدغام الشدة الملحقة بالحرف (${prevUnit.sourceGrapheme})`
          };
          units.push(newUnit);
          categoryCounts[newUnit.categoryId] = (categoryCounts[newUnit.categoryId] || 0) + 1;
        }
      } else {
        excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: 'شدة (الحرف المشدد وحدة واحدة)' });
      }
      continue;
    }

    // 4. Tashkeel / Harakat (Fatha, Damma, Kasra, Sukun, Tanween, etc.)
    if (
      ((codePoint >= 0x064B && codePoint <= 0x0652) || 
       (codePoint >= 0x0653 && codePoint <= 0x065F) || 
       (codePoint >= 0x0610 && codePoint <= 0x061A)) &&
      char !== '\u0670' // Dagger alif is handled separately
    ) {
      if (profile.excludedPolicy.stripTashkeel) {
        excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: 'حركة تشكيل / علامة ضبط' });
        continue;
      }
    }

    // 5. Quranic Waqf & Sajdah marks (true waqf/structural signs; U+06EA is a combining annotation mark, not a waqf sign)
    if (
      (codePoint >= 0x06D6 && codePoint <= 0x06DC) ||
      (codePoint >= 0x06DF && codePoint <= 0x06E1) ||
      codePoint === 0x06E4 ||
      codePoint === 0x06E8 ||
      codePoint === 0x06E9 ||
      char === '۩' || char === '۞'
    ) {
      if (profile.excludedPolicy.stripWaqfSigns) {
        excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: 'علامة وقف أو إشارة قرآنية' });
        continue;
      }
    }

    // 5.5 Intra-word Quranic annotation / tajweed combining marks (U+06E2, U+06E3, U+06EA..U+06ED)
    if (
      codePoint === 0x06E2 ||
      codePoint === 0x06E3 ||
      (codePoint >= 0x06EA && codePoint <= 0x06ED)
    ) {
      if (profile.excludedPolicy.stripQuranicAnnotationMarks) {
        excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: 'علامة ضبط تجويدية / قرآنية' });
        continue;
      }
    }

    // 6. Contextual Sila Check
    if (contextuallyExcludedIndices.has(charIndex)) {
      excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: 'علامة صلة صغرى ملحقة بضمير عند طرف الكلمة' });
      continue;
    }

    // 6.5 Contextual Laam-Alif (لا) Check
    if (laamAlifRuleActive && char === '\u0644') {
      const nextAlifIndex = findPairedLaamAlifIndex(chars, charIndex);

      if (nextAlifIndex !== -1) {
        consumedIndices.add(nextAlifIndex);
        const catId = 'laam_alif';
        const category = categoryMap.get(catId) || LAAM_ALIF_CATEGORY;
        const alifChar = chars[nextAlifIndex];

        const unit: ProducedUnitDetail = {
          unitIndex: globalUnitIndex++,
          unitChar: category.symbol,
          categoryId: catId,
          categoryLabel: category.label,
          sourceGrapheme: `${char}${alifChar}`,
          sourceCharIndex: charIndex,
          sourceEndCharIndex: nextAlifIndex + 1,
          unitIndexInChar: 0,
          isContextual: true,
          provenanceNote: `وحدة لام ألف (لا) مركبة من (${char}) و (${alifChar}) داخل الكلمة`
        };

        units.push(unit);
        categoryCounts[catId] = (categoryCounts[catId] || 0) + 1;
        continue;
      }
    }

    // 7. Check Mapping Rules
    const rule = profile.mappingRules[char];

    // 7.1 Contextual Maddah Expansion (\u0622) controlled strictly by rule_maddah_expansion
    if (char === '\u0622') {
      if (rule?.action === 'exclude') {
        excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: rule.description || 'مستبعد بحسب قاعدة المعيار' });
        continue;
      }

      const resolution = resolveTerminalCategory(char, profile);
      const catId = resolution.terminalCategoryId || rule?.targetCategoryId || 'alif';
      const category = resolution.terminalCategory || categoryMap.get(catId);
      const catLabel = category ? category.label : catId;
      const unitGlyph = category ? category.symbol : 'ا';

      if (maddahExpansionActive) {
        const producedUnits = rule?.producedUnits && rule.producedUnits.length > 0
          ? rule.producedUnits
          : [unitGlyph, unitGlyph];

        producedUnits.forEach((subUnitGlyph, subIdx) => {
          const unit: ProducedUnitDetail = {
            unitIndex: globalUnitIndex++,
            unitChar: subUnitGlyph,
            categoryId: catId,
            categoryLabel: catLabel,
            sourceGrapheme: char,
            sourceCharIndex: charIndex,
            unitIndexInChar: subIdx,
            isContextual: true,
            provenanceNote: resolution.isChained
              ? `فك الألف الممدودة (${char}) - وحدة ${subIdx + 1} [إسناد متسلسل: ${formatMappingChain(resolution.chain, profile)}]`
              : `فك الألف الممدودة (${char}) - وحدة ${subIdx + 1}`
          };
          units.push(unit);
          categoryCounts[catId] = (categoryCounts[catId] || 0) + 1;
        });
      } else {
        const unit: ProducedUnitDetail = {
          unitIndex: globalUnitIndex++,
          unitChar: unitGlyph,
          categoryId: catId,
          categoryLabel: catLabel,
          sourceGrapheme: char,
          sourceCharIndex: charIndex,
          unitIndexInChar: 0,
          isContextual: false,
          provenanceNote: resolution.isChained
            ? `${rule?.description || ''} [إسناد متسلسل: ${formatMappingChain(resolution.chain, profile)}]`.trim()
            : rule?.description
        };
        units.push(unit);
        categoryCounts[catId] = (categoryCounts[catId] || 0) + 1;
      }
      continue;
    }

    if (rule) {
      if (rule.action === 'exclude') {
        excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: rule.description || 'مستبعد بحسب قاعدة المعيار' });
        continue;
      }

      if (rule.action === 'map_single' || (rule.action === 'contextual' && !contextuallyExcludedIndices.has(charIndex))) {
        const resolution = resolveTerminalCategory(char, profile);
        const catId = resolution.terminalCategoryId || rule.targetCategoryId || 'alif';
        const category = resolution.terminalCategory || categoryMap.get(catId);
        const catLabel = category ? category.label : catId;
        const unitGlyph = category ? category.symbol : char;

        const unit: ProducedUnitDetail = {
          unitIndex: globalUnitIndex++,
          unitChar: unitGlyph,
          categoryId: catId,
          categoryLabel: catLabel,
          sourceGrapheme: char,
          sourceCharIndex: charIndex,
          unitIndexInChar: 0,
          isContextual: rule.action === 'contextual',
          provenanceNote: resolution.isChained
            ? `${rule.description || ''} [إسناد متسلسل: ${formatMappingChain(resolution.chain, profile)}]`.trim()
            : rule.description
        };

        units.push(unit);
        categoryCounts[catId] = (categoryCounts[catId] || 0) + 1;
        continue;
      }

      if (rule.action === 'map_multi') {
        const resolution = resolveTerminalCategory(char, profile);
        const catId = resolution.terminalCategoryId || rule.targetCategoryId || 'alif';
        const category = resolution.terminalCategory || categoryMap.get(catId);
        const catLabel = category ? category.label : catId;
        const producedUnits = rule.producedUnits && rule.producedUnits.length > 0 
          ? rule.producedUnits 
          : [category ? category.symbol : char, category ? category.symbol : char];

        producedUnits.forEach((subUnitGlyph, subIdx) => {
          const unit: ProducedUnitDetail = {
            unitIndex: globalUnitIndex++,
            unitChar: subUnitGlyph,
            categoryId: catId,
            categoryLabel: catLabel,
            sourceGrapheme: char,
            sourceCharIndex: charIndex,
            unitIndexInChar: subIdx,
            isContextual: false,
            provenanceNote: resolution.isChained
              ? `وحدة فرعية ${subIdx + 1} من أصل متعدد (${char}) [إسناد متسلسل: ${formatMappingChain(resolution.chain, profile)}]`
              : `وحدة فرعية ${subIdx + 1} من أصل متعدد (${char})`
          };
          units.push(unit);
          categoryCounts[catId] = (categoryCounts[catId] || 0) + 1;
        });
        continue;
      }
    }

    // 8. Unmapped Character Handling
    if (profile.excludedPolicy.treatUnmappedAs === 'verbatim_unit') {
      // Find or treat as generic
      const genericUnit: ProducedUnitDetail = {
        unitIndex: globalUnitIndex++,
        unitChar: char,
        categoryId: 'unmapped',
        categoryLabel: 'غير مصنف',
        sourceGrapheme: char,
        sourceCharIndex: charIndex,
        unitIndexInChar: 0,
        isContextual: false,
        provenanceNote: 'رمز غير معرف في جدول القواعد'
      };
      units.push(genericUnit);
      categoryCounts['unmapped'] = (categoryCounts['unmapped'] || 0) + 1;
    } else {
      excludedGraphemes.push({ grapheme: char, sourceCharIndex: charIndex, reason: 'رمز غير معجمي مستبعد' });
    }
  }

  // Calculate percentages
  const totalUnits = units.length;
  const categoryPercentages: Record<string, number> = {};
  const allAvailableCats = getAvailableTargetCategories(profile);
  allAvailableCats.forEach(c => {
    const count = categoryCounts[c.id] || 0;
    categoryPercentages[c.id] = totalUnits > 0 ? (count / totalUnits) * 100 : 0;
  });

  return {
    rawText,
    totalUnits,
    units,
    categoryCounts,
    categoryPercentages,
    excludedGraphemes,
    profileId: profile.id,
    profileName: profile.name,
    profileHash: profile.hash
  };
}

/**
 * High-speed letter/unit counter for whole surahs or datasets.
 */
export function countStatisticalUnits(
  rawText: string,
  profile: StatisticalStandardProfile
): { total: number; counts: Record<string, number> } {
  const result = analyzeTextWithStandard(rawText, profile);
  return {
    total: result.totalUnits,
    counts: result.categoryCounts
  };
}

const CLITIC_COMBINING_MARK_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/;
const CLITIC_TASHKEEL_CHECK_RE = /[\u064B-\u0652\u0670\u06E1]/;
const CLITIC_VOWEL_RE = /[\u064B-\u0650]/;
const CLITIC_ARABIC_LETTER_RE = /^[\u0621-\u063A\u0641-\u064A\u0671\u06CC\u06D2]$/;

interface CliticGraphemeCluster {
  base: string;
  marks: string;
  raw: string;
}

function splitTokenIntoClusters(token: string): CliticGraphemeCluster[] {
  const clusters: CliticGraphemeCluster[] = [];
  for (const ch of token) {
    if (CLITIC_COMBINING_MARK_RE.test(ch)) {
      if (clusters.length > 0) {
        const last = clusters[clusters.length - 1];
        last.marks += ch;
        last.raw += ch;
      } else {
        clusters.push({ base: '', marks: ch, raw: ch });
      }
    } else {
      clusters.push({ base: ch, marks: '', raw: ch });
    }
  }
  return clusters;
}

function splitConservativeClitics(token: string): string[] {
  const clusters = splitTokenIntoClusters(token);
  if (clusters.length < 3 || clusters[0].base === '') {
    return [token];
  }

  const hasTashkeel = CLITIC_TASHKEEL_CHECK_RE.test(token);
  const first = clusters[0];
  const hasConj = first.base === 'و' || first.base === 'ف';
  const pos = hasConj ? 1 : 0;

  // Case 1: (و|ف)? (ب|ك)? + ال... (requires >= 2 base Arabic letters in the stem after ال)
  const hasPrep = pos < clusters.length && (clusters[pos].base === 'ب' || clusters[pos].base === 'ك');
  const alifIdx = hasPrep ? pos + 1 : pos;

  if (
    (hasConj || hasPrep) &&
    alifIdx + 3 < clusters.length &&
    (clusters[alifIdx].base === 'ا' || clusters[alifIdx].base === 'ٱ') &&
    clusters[alifIdx + 1].base === 'ل' &&
    !clusters.slice(0, alifIdx + 2).some(c => !CLITIC_ARABIC_LETTER_RE.test(c.base))
  ) {
    const alif = clusters[alifIdx];
    const laam = clusters[alifIdx + 1];
    const stemClusters = clusters.slice(alifIdx + 2);
    const stemLetterCount = stemClusters.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;

    if (stemLetterCount >= 2) {
      const plainAlifClean =
        alif.base === 'ٱ' || !/[\u064B-\u0655\u0670\u06E1]/.test(alif.marks);
      const laamSukunOrShaddah = /[\u0652\u06E1\u0651]/.test(laam.marks);
      const laamHasVowel = CLITIC_VOWEL_RE.test(laam.marks);
      const nextCluster = stemClusters[0];
      const isWarshNaql = laamHasVowel && nextCluster.base === 'ا';

      const confident =
        plainAlifClean &&
        (alif.base === 'ٱ' ||
          !hasTashkeel ||
          laamSukunOrShaddah ||
          !laamHasVowel ||
          isWarshNaql);

      if (confident) {
        const parts: string[] = [];
        if (hasConj) parts.push(first.raw);
        if (hasPrep) parts.push(clusters[pos].raw);
        parts.push(clusters.slice(alifIdx).map(c => c.raw).join(''));
        return parts;
      }
    }
  }

  // Case 2: (و|ف)? + لل... (elided alif of ال after لِ/لَ)
  if (
    pos + 2 < clusters.length &&
    clusters[pos].base === 'ل' &&
    clusters[pos + 1].base === 'ل' &&
    !clusters.slice(0, pos + 2).some(c => !CLITIC_ARABIC_LETTER_RE.test(c.base))
  ) {
    const l1 = clusters[pos];
    const l2 = clusters[pos + 1];
    const stemAfterL2 = clusters.slice(pos + 2);
    const stemLetterCount = stemAfterL2.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;
    const isAllahForm = stemLetterCount === 1 && stemAfterL2[0]?.base === 'ه';

    if (stemLetterCount >= 2 || isAllahForm) {
      const l1Valid = !hasTashkeel || (!/[\u0652\u06E1]/.test(l1.marks) && CLITIC_VOWEL_RE.test(l1.marks));
      const l2SukunOrShaddah = /[\u0652\u06E1\u0651]/.test(l2.marks);
      const l2HasVowel = CLITIC_VOWEL_RE.test(l2.marks);
      const nextCluster = stemAfterL2[0];
      const isWarshNaql = l2HasVowel && nextCluster.base === 'ا';

      const confident =
        l1Valid &&
        (!hasTashkeel ||
          l2SukunOrShaddah ||
          !l2HasVowel ||
          isWarshNaql);

      if (confident) {
        const parts: string[] = [];
        if (hasConj) parts.push(first.raw);
        parts.push(clusters[pos].raw);
        parts.push(clusters.slice(pos + 1).map(c => c.raw).join(''));
        return parts;
      }
    }
  }

  return [token];
}

const WAW_NORM_STRIP_RE = /[\u0610-\u061A\u0640\u06D6-\u06ED\u200F\uFEFF]/g;
const WAW_PLAIN_STRIP_RE = /[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED\u200F\uFEFF]/g;

export type WawGrammaticalFunction =
  | 'conjunction'
  | 'oath'
  | 'resumptive'
  | 'circumstantial'
  | 'comitative'
  | 'root'
  | 'morphological'
  | 'madd_or_sila'
  | 'unresolved';

export interface WawAnalysisResult {
  /** Whether the initial Waw is structurally a separable prefix independent of the stem */
  wawPrefix: boolean;
  /** Lossless original segments; segments.join('') ALWAYS equals the exact input token */
  segments: string[];
  /** Grammatical function kept STRICTLY separate from structural prefix detachment */
  grammaticalFunction: WawGrammaticalFunction;
  /** Internal structural evidence code explaining the split/keep decision */
  evidence: string;
}

let cachedAttestedNonWawVocLexicon: Set<string> | null = null;
let cachedAttestedNonWawCrossReadingLexicon: Set<string> | null = null;

/**
 * Strict internal lookup normalization (NEVER applied to output segments).
 * Preserves all harakat/sukun/shaddah/dagger-alif so root-Waw words cannot collide.
 */
function normWawVocStrict(token: string): string {
  return token
    .replace(WAW_NORM_STRIP_RE, '')
    .replace(/([\u064B-\u0650])\u0651/g, '\u0651$1')
    .trim();
}

/**
 * Cross-reading lookup normalization (NEVER applied to output segments).
 * Bridges pure encoding/rasm representation differences between KFGQPC Hafs and Warsh
 * (silent-zero U+06DF vs sukun U+0652 on final alif after waw, maddah U+0653 on waw before hamza,
 * tanween-fath order ً+ا vs ا+ً, and trailing mim al-jam' sila مُۥٓ -> مْ).
 */
function normWawVocCrossReading(token: string): string {
  return normWawVocStrict(token)
    .replace(/\u0653/g, '')
    // Normalize KFGQPC Warsh final alif with sukun vs Hafs stripped silent zero (e.g. قُولُواْ vs قُولُوا۟)
    .replace(/(و[\u064F\u0652]*)ا\u0652$/g, '$1ا')
    // Normalize tanween-fath placement across Hafs (ً+ا) vs Warsh (ا+ً / ا+ٗ)
    .replace(/\u0657/g, '\u064B')
    .replace(/ا\u064B/g, '\u064Bا')
    // Normalize Warsh mim al-jam' sila ending (مُۥٓ -> مْ) — U+06E5 already stripped above
    .replace(/م\u064F$/g, 'مْ');
}

function normWawPlainLetters(token: string): string {
  return token
    .replace(WAW_PLAIN_STRIP_RE, '')
    .replace(/ٱ/g, 'ا')
    .replace(/ے/g, 'ي')
    .trim();
}

/**
 * Lazily builds the attested non-Waw-initial Quranic vocabulary sets from both
 * Hafs (Kufi) and Warsh (Madani) corpora using strict diacritic-preserving normalization.
 * Never strips Harakat/Sukun/Shadda/Dagger-Alif so root-Waw tokens never falsely collide.
 */
function getAttestedNonWawVocLexicons(): { strict: Set<string>; crossReading: Set<string> } {
  if (cachedAttestedNonWawVocLexicon && cachedAttestedNonWawCrossReadingLexicon) {
    return {
      strict: cachedAttestedNonWawVocLexicon,
      crossReading: cachedAttestedNonWawCrossReadingLexicon,
    };
  }
  const strict = new Set<string>();
  const crossReading = new Set<string>();
  const indexCorpus = (rawCorpus: unknown) => {
    if (!Array.isArray(rawCorpus)) return;
    for (let s = 0; s < rawCorpus.length; s++) {
      const surah = rawCorpus[s] as { ayahs?: Array<{ textUthmani?: string; textSimple?: string }> };
      if (!surah?.ayahs) continue;
      for (let a = 0; a < surah.ayahs.length; a++) {
        const ayah = surah.ayahs[a];
        const texts = [ayah.textUthmani, ayah.textSimple];
        for (let t = 0; t < texts.length; t++) {
          const text = texts[t];
          if (!text) continue;
          const parts = text.trim().split(/\s+/);
          for (let p = 0; p < parts.length; p++) {
            const cleaned = normWawVocStrict(parts[p]);
            if (cleaned.length > 0 && !cleaned.startsWith('و') && GENUINE_ARABIC_WORD_RE.test(cleaned)) {
              strict.add(cleaned);
              crossReading.add(normWawVocCrossReading(parts[p]));
            }
          }
        }
      }
    }
  };
  indexCorpus(quranCorpusKufiRaw);
  indexCorpus(quranCorpusMadaniRaw);
  cachedAttestedNonWawVocLexicon = strict;
  cachedAttestedNonWawCrossReadingLexicon = crossReading;
  return { strict, crossReading };
}

const WAW_CLOSED_CLASS_VOCALIZED = new Set<string>(
  [
    'لَٰكِن', 'لَٰكِنْ', 'لَٰكِنِ', 'لَٰكِنَ', 'لَٰكِنُ', 'لَٰكِنۢ',
    'لَٰكِنَّ', 'لَٰكِنَّا', 'لَٰكِنَّآ', 'لَٰكِنَّهُمْ', 'لَٰكِنَّكُمْ',
    'لَٰكِنِّى', 'لَٰكِنِّىٓ', 'لَٰكِنِّے', 'لَٰكِنِّيَ', 'لَٰكِنِّي', 'لَٰكِنَّهُ', 'لَٰكِنَّهُم',
    'لَـٰكِن', 'لَـٰكِنْ', 'لَـٰكِنَّ',
    'سَوْفَ', 'كَأَيِّن', 'كَأَيِّنْ', 'كَأَيِّنۢ', 'كَاَيِّن', 'سَأُرِيكُمْ',
    'عَدْوًا', 'عَدُوَّكُمْ',
    'نَصَرُوٓا۟', 'نَصَرُوا', 'نَذَرُ', 'لَاتَ', 'زَنُوهُمْ',
  ].map(normWawVocCrossReading)
);

const WAW_CLOSED_CLASS_UNVOCALIZED = new Set<string>([
  'ما', 'هو', 'هي', 'هم', 'هن', 'هما', 'أنت', 'أنتم', 'أنتن', 'نحن', 'أنا',
  'لا', 'لم', 'لن', 'لما', 'لو', 'لولا', 'لوما', 'قد', 'لقد',
  'في', 'فى', 'من', 'عن', 'على', 'إلى', 'حتى', 'ثم', 'بل',
  'لكن', 'لكننا', 'لكني', 'لكننى', 'لكنني', 'لكنى', 'لكنه', 'لكنهم', 'لكنكم',
  'أو', 'أم',
  'إذا', 'إذ', 'إن', 'أن', 'إلا', 'هذا', 'هذه', 'ذلك', 'تلك', 'أولئك',
  'الذي', 'التي', 'الذين', 'اللائي', 'اللاتي', 'لله', 'بالحق', 'بالوالدين',
  'قال', 'قالوا', 'كان', 'كانوا', 'الأرض'
]);

// Root-Waw words whose unvocalized stem starts with "والـ..." or matches 2-letter hamza roots
const UNVOCALIZED_WAW_ALIF_LAAM_ROOTS = new Set<string>([
  'وال', 'والى', 'والي', 'واليا', 'واليه',
  'والد', 'والده', 'والدها', 'والدته', 'والدين', 'والدان', 'والدا', 'والدة', 'والدهم', 'والدكم', 'والديه',
  'واله', 'والهم'
]);

// Verified Warsh imperative/naql/ikhfa bare-alif verbs (no root-Waw collision)
const WARSH_NAQL_IMPERATIVE_RE = /^(?:امُر[َْ]|اتُواْ?|اتُونِے|اتَمِرُواْ?)$/;

/**
 * Lossless structural classifier for detaching an independent initial Waw prefix ONLY.
 * Strictly separates structural detachment (`wawPrefix`) from grammatical function
 * (`grammaticalFunction` remains `'unresolved'` unless determined by contextual syntactic analysis).
 *
 * INVARIANT: `segments.join('') === token` ALWAYS holds verbatim (preserving shaddah,
 * tanween, harakat, maddah, silent-zero, and all attached Quranic marks).
 */
export function analyzeWawToken(token: string): WawAnalysisResult {
  const clusters = splitTokenIntoClusters(token);
  if (clusters.length < 3 || clusters[0].base !== 'و') {
    return {
      wawPrefix: false,
      segments: [token],
      grammaticalFunction: 'unresolved',
      evidence: 'not_waw_prefix_candidate',
    };
  }

  const first = clusters[0];
  const hasTashkeel = CLITIC_TASHKEEL_CHECK_RE.test(token);

  // Layer 0: Hard orthographic & phonological rejection guards
  if (hasTashkeel) {
    // Vocalized initial prefix Waw MUST carry fatha (U+064E).
    // Shaddah (U+0651) IS permitted here because assimilated conjunction Waw (وَّكَانُوا۟)
    // carries idgham shaddah in Hafs & Warsh; root-Waw with shaddah (وَّلِيّٖ) is protected below.
    if (!first.marks.includes('\u064E')) {
      return {
        wawPrefix: false,
        segments: [token],
        grammaticalFunction: 'root',
        evidence: 'initial_waw_missing_fatha',
      };
    }
    // Reject kasra وِ, damma وُ, sukun وْ, dagger alif وٰ, tanween
    if (/[\u064B-\u064D\u064F\u0650\u0652\u0670\u06E1]/.test(first.marks)) {
      return {
        wawPrefix: false,
        segments: [token],
        grammaticalFunction: 'root',
        evidence: 'initial_waw_non_prefix_vowel',
      };
    }
  } else {
    // Unvocalized token: do NOT require fatha; only reject unexpected combining marks
    if (/[\u064B-\u0650\u0652-\u065F\u0670\u06E1]/.test(first.marks)) {
      return {
        wawPrefix: false,
        segments: [token],
        grammaticalFunction: 'root',
        evidence: 'initial_waw_unexpected_mark',
      };
    }
  }

  const remainderClusters = clusters.slice(1);
  const remainderLetterCount = remainderClusters.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;
  if (remainderLetterCount < 2) {
    return {
      wawPrefix: false,
      segments: [token],
      grammaticalFunction: 'unresolved',
      evidence: 'remainder_too_short',
    };
  }

  const remFirst = remainderClusters[0];
  // Verified across full Hafs (32/32) & Warsh (31/31): shaddah on 2nd letter is always root-Waw (وَلَّوْا۟، وَدُّوا۟، وَصَّىٰ).
  if (/[\u0651]/.test(remFirst.marks)) {
    return {
      wawPrefix: false,
      segments: [token],
      grammaticalFunction: 'root',
      evidence: 'second_letter_shaddah_root',
    };
  }

  const remainderText = remainderClusters.map(c => c.raw).join('');
  const remainderNormVoc = normWawVocStrict(remainderText);
  const remainderNormCross = normWawVocCrossReading(remainderText);
  const remainderPlain = normWawPlainLetters(remainderText);

  const remFirstHasSukun = /[\u0652\u06E1]/.test(remFirst.marks);
  const isImperativeHamzaSukun = remFirst.base === 'أ' && remFirstHasSukun && remainderLetterCount >= 3;
  // Lam al-amr (وَلْيَ.../وَلْتَ.../وَلْنَ...) — verified 26/26 Hafs & 26/26 Warsh are separable prefix Waw.
  const isLamAmr =
    remFirst.base === 'ل' &&
    remFirstHasSukun &&
    remainderClusters.length >= 3 &&
    (remainderClusters[1].base === 'ي' || remainderClusters[1].base === 'ت' || remainderClusters[1].base === 'ن') &&
    remainderLetterCount >= 3;
  // Elided-wasl imperative وَسْـَٔل... (5/5 Hafs & 5/5 Warsh: 4:32, 7:163, 12:82, 43:45/44, 60:10).
  const isElidedWaslAsk =
    remFirst.base === 'س' &&
    remFirstHasSukun &&
    /^س[\u0652\u06E1][\u0640]*[\u0621\u0623\u0654]/.test(remainderText) &&
    remainderLetterCount >= 2;

  if (remFirstHasSukun && !isImperativeHamzaSukun && !isLamAmr && !isElidedWaslAsk) {
    return {
      wawPrefix: false,
      segments: [token],
      grammaticalFunction: 'root',
      evidence: 'second_letter_sukun_root',
    };
  }

  let evidence: string | null = null;

  // S8: Verified Lam al-amr and elided-wasl imperative وَسْـَٔل...
  if (isLamAmr) evidence = 'S8_lam_al_amr';
  else if (isElidedWaslAsk) evidence = 'S8_elided_wasl_imperative';

  // S7: Double initial Waw (وَو... — impossible as an Arabic root initial; 46/46 Hafs, 45/45 Warsh).
  if (!evidence && remFirst.base === 'و') {
    evidence = 'S7_double_initial_waw';
  }

  // S1: وَ + ٱ (Hamzat al-Wasl in Uthmani Hafs — impossible word-internally after root Waw).
  if (!evidence && remFirst.base === 'ٱ') {
    evidence = 'S1_hamzat_wasl';
  }

  // S2: وَ + [أإآء] (Hamza-initial remainder; guard against rare 2-letter roots like وأد/وأل/وأي).
  if (!evidence && (remFirst.base === 'أ' || remFirst.base === 'إ' || remFirst.base === 'آ' || remFirst.base === 'ء')) {
    const isShortAmbiguousHamzaRoot =
      remainderLetterCount <= 2 || /^[أإآء][دليى]$/.test(remainderPlain);
    if (!isShortAmbiguousHamzaRoot) {
      evidence = 'S2_initial_hamza';
    }
  }

  // S3: وَ + ال... (Definite article in plain orthography or Warsh, e.g. وَالْأَرْضِ، وَاللَّهُ، وَالشَّمْسَ).
  if (
    !evidence &&
    remainderClusters.length >= 4 &&
    remFirst.base === 'ا' &&
    remainderClusters[1].base === 'ل' &&
    !/[\u064B-\u0655\u0670\u06E1]/.test(remFirst.marks)
  ) {
    const laam = remainderClusters[1];
    const stemClusters = remainderClusters.slice(2);
    const stemLetterCount = stemClusters.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;
    if (stemLetterCount >= 2 && !UNVOCALIZED_WAW_ALIF_LAAM_ROOTS.has(normWawPlainLetters(token))) {
      const laamSukunOrShaddah = /[\u0652\u06E1\u0651]/.test(laam.marks);
      const laamHasVowel = CLITIC_VOWEL_RE.test(laam.marks);
      const nextCluster = stemClusters[0];
      const isWarshNaql = laamHasVowel && (nextCluster?.base === 'ا' || nextCluster?.base === 'أ' || nextCluster?.base === 'ى' || nextCluster?.base === '۪');
      const laamPlain = !hasTashkeel || laamSukunOrShaddah || !laamHasVowel || isWarshNaql;
      if (laamPlain) {
        evidence = 'S3_definite_article';
      }
    }
  }

  // S6: وَ + [بك] + [اٱ]ل... (e.g. وَبِٱلْوَٰلِدَيْنِ، وَبِالْوَٰلِدَيْنِ، وَبِٱلْحَقِّ، وبٱلحق، وبالحق، وكالذين).
  if (
    !evidence &&
    remainderClusters.length >= 5 &&
    (remFirst.base === 'ب' || remFirst.base === 'ك') &&
    (remainderClusters[1].base === 'ا' || remainderClusters[1].base === 'ٱ') &&
    remainderClusters[2].base === 'ل' &&
    !/[\u064B-\u0655\u0670\u06E1]/.test(remainderClusters[1].marks)
  ) {
    const prepValid =
      !hasTashkeel ||
      (!/[\u0652\u06E1\u0651]/.test(remFirst.marks) &&
        (remFirst.base === 'ب' ? remFirst.marks.includes('\u0650') : remFirst.marks.includes('\u064E')));
    const alif = remainderClusters[1];
    const laam = remainderClusters[2];
    const stemClusters = remainderClusters.slice(3);
    const stemLetterCount = stemClusters.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;
    if (prepValid && stemLetterCount >= 2) {
      const laamSukunOrShaddah = /[\u0652\u06E1\u0651]/.test(laam.marks);
      const laamHasVowel = CLITIC_VOWEL_RE.test(laam.marks);
      const nextCluster = stemClusters[0];
      const isWarshNaql = laamHasVowel && (nextCluster?.base === 'ا' || nextCluster?.base === 'أ' || nextCluster?.base === 'ى' || nextCluster?.base === '۪');
      if (alif.base === 'ٱ' || !hasTashkeel || laamSukunOrShaddah || !laamHasVowel || isWarshNaql) {
        evidence = 'S6_prep_definite_article';
      }
    }
  }

  // S4: وَ + لل... (Elided Alif of ال after prepositional لِ/لَ, e.g. وَلِلَّهِ، وَلِلْكَافِرِينَ).
  if (
    !evidence &&
    remainderClusters.length >= 3 &&
    remFirst.base === 'ل' &&
    remainderClusters[1].base === 'ل'
  ) {
    const l1 = remFirst;
    const l2 = remainderClusters[1];
    const stemAfterL2 = remainderClusters.slice(2);
    const stemLetterCount = stemAfterL2.filter(c => CLITIC_ARABIC_LETTER_RE.test(c.base)).length;
    const isAllahForm = stemLetterCount === 1 && stemAfterL2[0]?.base === 'ه';
    if (stemLetterCount >= 2 || isAllahForm) {
      const l1Valid = !hasTashkeel || (!/[\u0652\u06E1]/.test(l1.marks) && CLITIC_VOWEL_RE.test(l1.marks));
      const l2SukunOrShaddah = /[\u0652\u06E1\u0651]/.test(l2.marks);
      const l2HasVowel = CLITIC_VOWEL_RE.test(l2.marks);
      const isWarshNaql = l2HasVowel && stemAfterL2[0]?.base === 'ا';
      if (l1Valid && (!hasTashkeel || l2SukunOrShaddah || !l2HasVowel || isWarshNaql)) {
        evidence = 'S4_prep_laam_definite';
      }
    }
  }

  // S5: Warsh plain Alif + consonant with Sukun or Shadda (e.g. وَادْعُوا، وَاسْتَكْبَرَ، وَاتَّقُوا)
  //     PLUS Warsh bare-noon ikhfa verbs وَان[bare]C... (12/12 verified) & naql imperatives (وَامُرْ، وَاتُونِے).
  if (
    !evidence &&
    hasTashkeel &&
    remainderClusters.length >= 3 &&
    remFirst.base === 'ا' &&
    !/[\u064B-\u0655\u0670\u06E1]/.test(remFirst.marks) &&
    remainderClusters[1].base !== 'ل'
  ) {
    const c1 = remainderClusters[1];
    if (/[\u0652\u06E1\u0651]/.test(c1.marks)) {
      evidence = 'S5_warsh_wasl_sukun_shaddah';
    } else if (
      c1.base === 'ن' &&
      c1.marks.length === 0 &&
      remainderClusters.length >= 4
    ) {
      // KFGQPC Warsh omits sukun on ikhfa noon (وَانظُرِ، وَانصُرْنَا، وَانتَظِرُوٓاْ، وَانطَلَقَ، وَانشَقَّ)
      evidence = 'S9_warsh_ikhfa_verb';
    } else if (WARSH_NAQL_IMPERATIVE_RE.test(remainderNormVoc)) {
      evidence = 'S9_warsh_naql_imperative';
    }
  }

  // Layer 2: Attested Non-Waw Quranic Lexicon (strict + cross-reading KFGQPC encoding parity)
  if (!evidence && hasTashkeel) {
    const lexicons = getAttestedNonWawVocLexicons();
    if (lexicons.strict.has(remainderNormVoc) || lexicons.crossReading.has(remainderNormCross)) {
      evidence = 'L2_attested_non_waw_lexicon';
    }
  }

  // Layer 3: Closed-class unambiguous functional remainders
  if (!evidence) {
    if (hasTashkeel) {
      if (WAW_CLOSED_CLASS_VOCALIZED.has(remainderNormCross)) {
        evidence = 'L3_closed_class_vocalized';
      }
    } else {
      if (WAW_CLOSED_CLASS_UNVOCALIZED.has(remainderPlain)) {
        evidence = 'L3_closed_class_unvocalized';
      }
    }
  }

  if (!evidence) {
    return {
      wawPrefix: false,
      segments: [token],
      grammaticalFunction: 'unresolved',
      evidence: 'ambiguous_kept_intact',
    };
  }

  // Emit exact verbatim first cluster (preserving fatha, shaddah U+0651, and any marks)
  // + exact verbatim remainderText so segments.join('') === token ALWAYS holds.
  return {
    wawPrefix: true,
    segments: [first.raw, remainderText],
    grammaticalFunction: 'unresolved',
    evidence,
  };
}

/**
 * Conservative structural splitter for detaching an independent initial Waw prefix ONLY.
 * Zero other clitics (ب، ف، ك، ل) are ever detached.
 * Delegates to `analyzeWawToken` so structural detachment and grammatical function remain separate.
 * Lossless invariant: returned segments always concatenate verbatim to `token`.
 */
export function splitWawConjunction(token: string): string[] {
  return analyzeWawToken(token).segments;
}

export function isWawConjunctionActive(profile?: StatisticalStandardProfile | null): boolean {
  return profile?.wordRules?.tokenizationStrategy === 'waw_conjunction';
}

export function isCliticsActive(profile?: StatisticalStandardProfile | null): boolean {
  return profile?.wordRules?.tokenizationStrategy === 'morphological_clitics';
}

export function isAnalyticalSplitActive(profile?: StatisticalStandardProfile | null): boolean {
  const s = profile?.wordRules?.tokenizationStrategy;
  return s === 'waw_conjunction' || s === 'morphological_clitics';
}

export function getWordTokenizationLabel(strategy?: WordStatisticalRules['tokenizationStrategy']): string {
  if (strategy === 'waw_conjunction') return 'فصل واو العطف فقط';
  if (strategy === 'morphological_clitics') return 'تجزئة السوابق الصرفي (الكل)';
  return 'تجزئة الفراغ الأبيض (القياسي)';
}

/**
 * Tokenize a text into statistical words respecting the standard profile.
 */
export function tokenizeWordsWithStandard(
  rawText: string,
  profile: StatisticalStandardProfile
): string[] {
  if (!rawText) return [];

  const strategy = profile.wordRules.tokenizationStrategy;
  if (strategy === 'whitespace') {
    return rawText
      .trim()
      .split(/\s+/)
      .filter(w => w.length > 0);
  }

  const tokens = rawText.trim().split(/\s+/).filter(w => w.length > 0);
  const decomposed: string[] = [];
  const splitter = strategy === 'waw_conjunction' ? splitWawConjunction : splitConservativeClitics;

  for (let t = 0; t < tokens.length; t++) {
    const parts = splitter(tokens[t]);
    for (let i = 0; i < parts.length; i++) {
      decomposed.push(parts[i]);
    }
  }

  return decomposed;
}

const GENUINE_ARABIC_WORD_RE = /[\u0621-\u063A\u0641-\u064A\u0671\u06CC\u06D2]/;

/**
 * Returns true if a token contains at least one genuine Arabic letter
 * (excludes standalone waqf/pause/rub markers such as ۚ, ۖ, ۞, ۩).
 */
export function isGenuineArabicWordToken(token: string): boolean {
  if (!token) return false;
  return GENUINE_ARABIC_WORD_RE.test(token);
}

/**
 * Extracts original orthographic Quranic words (whitespace-separated),
 * strictly excluding standalone waqf/pause/rub markers.
 */
export function tokenizeOriginalQuranWords(rawText: string): string[] {
  if (!rawText) return [];
  return rawText
    .trim()
    .split(/\s+/)
    .filter(w => w.length > 0 && isGenuineArabicWordToken(w));
}

/**
 * Tokenizes text into statistical analytical units according to the active profile,
 * strictly excluding standalone waqf/pause/rub markers.
 * Attached waqf marks (e.g. بِالْغَيْبِۖ in Warsh) remain attached to their host token.
 */
export function tokenizeStatisticalUnits(
  rawText: string,
  profile: StatisticalStandardProfile
): string[] {
  if (!rawText) return [];
  return tokenizeWordsWithStandard(rawText, profile).filter(isGenuineArabicWordToken);
}

export interface StatisticalTokenUnit {
  text: string;
  isDetachedPrefix: boolean;
  /**
   * Structural split kind.
   * Uses `'waw_prefix'` (NOT `'waw_conjunction'`) for initial Waw detachment so structural
   * splitting is never conflated with grammatical function (oath, conjunction, circumstantial, etc.).
   */
  splitKind?: 'waw_prefix' | 'morphological_clitic';
  /** True only when this unit is a structurally detached initial Waw prefix */
  wawPrefix?: boolean;
  /** Grammatical function kept strictly separate from structural splitting */
  grammaticalFunction?: WawGrammaticalFunction;
}

/**
 * Tokenizes text into analytical units with explicit provenance distinguishing
 * structurally detached functional prefixes (including separable initial Waw) from lexical stem words,
 * while strictly excluding standalone waqf/pause/rub markers.
 */
export function tokenizeStatisticalUnitsDetailed(
  rawText: string,
  profile: StatisticalStandardProfile
): StatisticalTokenUnit[] {
  const originalWords = tokenizeOriginalQuranWords(rawText);
  if (originalWords.length === 0) return [];

  const strategy = profile.wordRules.tokenizationStrategy;
  if (strategy === 'whitespace') {
    return originalWords.map(w => ({ text: w, isDetachedPrefix: false }));
  }

  if (strategy === 'waw_conjunction') {
    const units: StatisticalTokenUnit[] = [];
    for (let i = 0; i < originalWords.length; i++) {
      const analysis = analyzeWawToken(originalWords[i]);
      const parts = analysis.segments;
      for (let j = 0; j < parts.length; j++) {
        const isPrefix = analysis.wawPrefix && parts.length > 1 && j === 0;
        if (isPrefix) {
          units.push({
            text: parts[j],
            isDetachedPrefix: true,
            splitKind: 'waw_prefix',
            wawPrefix: true,
            grammaticalFunction: analysis.grammaticalFunction,
          });
        } else {
          units.push({
            text: parts[j],
            isDetachedPrefix: false,
            splitKind: undefined,
          });
        }
      }
    }
    return units;
  }

  const units: StatisticalTokenUnit[] = [];
  for (let i = 0; i < originalWords.length; i++) {
    const parts = splitConservativeClitics(originalWords[i]);
    for (let j = 0; j < parts.length; j++) {
      const isPrefix = parts.length > 1 && j < parts.length - 1;
      units.push({
        text: parts[j],
        isDetachedPrefix: isPrefix,
        splitKind: isPrefix ? 'morphological_clitic' : undefined
      });
    }
  }
  return units;
}

/**
 * Validate a statistical standard profile against schema constraints.
 */
export function validateStatisticalProfile(profile: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!profile || typeof profile !== 'object') {
    return { valid: false, errors: ['الملف غير صالح أو ليس كائناً برمجياً'] };
  }

  const p = profile as Partial<StatisticalStandardProfile>;

  if (!p.id || typeof p.id !== 'string') errors.push('معرّف المعيار (id) مفقود أو غير نصي');
  if (!p.name || typeof p.name !== 'string') errors.push('اسم المعيار (name) مفقود');
  if (!Array.isArray(p.categories) || p.categories.length === 0) errors.push('سجل الفئات الإحصائية (categories) مفقود أو فارغ');
  if (!p.mappingRules || typeof p.mappingRules !== 'object') errors.push('جدول قواعد التعيين (mappingRules) مفقود');
  if (
    p.wordRules?.tokenizationStrategy &&
    p.wordRules.tokenizationStrategy !== 'whitespace' &&
    p.wordRules.tokenizationStrategy !== 'waw_conjunction' &&
    p.wordRules.tokenizationStrategy !== 'morphological_clitics'
  ) {
    errors.push('استراتيجية تجزئة الكلمات غير مدعومة');
  }

  // Verify that all category IDs referenced in rules exist
  if (Array.isArray(p.categories) && p.mappingRules) {
    const knownCatIds = new Set(p.categories.map(c => c.id));
    Object.entries(p.mappingRules).forEach(([symbol, rule]) => {
      if (rule.action === 'map_single' || rule.action === 'map_multi') {
        if (rule.targetCategoryId && !knownCatIds.has(rule.targetCategoryId) && !KNOWN_SPECIAL_CATEGORIES[rule.targetCategoryId]) {
          errors.push(`القاعدة الخاصة بالرمز (${symbol}) تُشير إلى فئة غير معرّفة (${rule.targetCategoryId})`);
        }
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

export function isExplicitUserCustomProfile(
  profile: StatisticalStandardProfile | null | undefined
): boolean {
  if (!profile || profile.isBuiltIn) return false;
  return (
    profile.creationOrigin === 'user_created' ||
    profile.creationOrigin === 'imported_json'
  );
}

export function isLegacyOrAutoCustomProfile(
  profile: StatisticalStandardProfile | null | undefined
): boolean {
  return Boolean(profile && !profile.isBuiltIn && !isExplicitUserCustomProfile(profile));
}

// Storage helpers
export const STORAGE_KEY_STANDARDS = 'sfl_statistical_standards_v1';

export function loadStoredStandards(): StatisticalStandardsStorage {
  try {
    if (typeof localStorage === 'undefined') {
      return {
        version: 1,
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        customProfiles: [],
        workingDrafts: {}
      };
    }
    const data = localStorage.getItem(STORAGE_KEY_STANDARDS);
    if (!data) {
      return {
        version: 1,
        activeProfileId: BASELINE_STANDARD_PROFILE.id,
        customProfiles: [],
        workingDrafts: {}
      };
    }
    const parsed = JSON.parse(data) as StatisticalStandardsStorage;
    if (parsed && typeof parsed === 'object' && parsed.version === 1) {
      // Deduplicate strictly colliding profile IDs only (never delete distinct or legacy profiles)
      const rawCustom = Array.isArray(parsed.customProfiles) ? parsed.customProfiles : [];
      const seenById = new Map<string, StatisticalStandardProfile>();
      for (const item of rawCustom) {
        if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
          seenById.set(item.id, item);
        }
      }
      const rawDrafts =
        parsed.workingDrafts && typeof parsed.workingDrafts === 'object' && !Array.isArray(parsed.workingDrafts)
          ? parsed.workingDrafts
          : {};
      return {
        version: 1,
        activeProfileId: parsed.activeProfileId || BASELINE_STANDARD_PROFILE.id,
        customProfiles: Array.from(seenById.values()),
        workingDrafts: rawDrafts
      };
    }
  } catch (err) {
    console.error('Failed to load statistical standards from localStorage:', err);
  }

  return {
    version: 1,
    activeProfileId: BASELINE_STANDARD_PROFILE.id,
    customProfiles: [],
    workingDrafts: {}
  };
}

export function saveStoredStandards(storage: StatisticalStandardsStorage): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY_STANDARDS, JSON.stringify(storage));
  } catch (err) {
    console.error('Failed to persist statistical standards to localStorage:', err);
  }
}
