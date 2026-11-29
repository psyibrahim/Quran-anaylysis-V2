import {
  cloneHamzaConfig,
  cloneStrictHamzaConfig,
  HAMZA_FORM_SYMBOLS,
  HamzaEquivalenceGroup,
  HamzaFormSymbol,
  HamzaNormalizationConfig,
  isHamzaFormSymbol,
  isStrictHamzaConfig,
  LEGACY_TRUE_MIGRATED_HAMZA_CONFIG,
  resolveOrthographicRules,
  sanitizeHamzaConfig,
} from '../../search';
import type { AlefHamzaPrecedence, OrthographicRulesConfig } from '../../search';

export interface HamzaSymbolMeta {
  symbol: HamzaFormSymbol;
  /** نص عربي واضح للقراءة على البطاقة (مع كشيدة للرموز التركيبية) */
  displayGlyph: string;
  /** اسم الرمز العربي المختصر */
  name: string;
  /** تمثيل مختصر في الملخصات */
  shortToken: string;
}

export const HAMZA_SYMBOL_META: readonly HamzaSymbolMeta[] = [
  {
    symbol: '\u0621',
    displayGlyph: 'ء',
    name: 'همزة على السطر',
    shortToken: 'ء',
  },
  {
    symbol: '\u0623',
    displayGlyph: 'أ',
    name: 'همزة فوق ألف',
    shortToken: 'أ',
  },
  {
    symbol: '\u0625',
    displayGlyph: 'إ',
    name: 'همزة تحت ألف',
    shortToken: 'إ',
  },
  {
    symbol: '\u0624',
    displayGlyph: 'ؤ',
    name: 'همزة على واو',
    shortToken: 'ؤ',
  },
  {
    symbol: '\u0626',
    displayGlyph: 'ئ',
    name: 'همزة على ياء',
    shortToken: 'ئ',
  },
  {
    symbol: '\u0654',
    displayGlyph: '\u0640\u0654',
    name: 'همزة فوقية تركيبية',
    shortToken: '\u0640\u0654',
  },
  {
    symbol: '\u0655',
    displayGlyph: '\u0640\u0655',
    name: 'همزة تحتية تركيبية',
    shortToken: '\u0640\u0655',
  },
] as const;

const META_BY_SYMBOL = new Map<HamzaFormSymbol, HamzaSymbolMeta>(
  HAMZA_SYMBOL_META.map(m => [m.symbol, m])
);

export function formatHamzaSymbolToken(symbol: HamzaFormSymbol): string {
  return META_BY_SYMBOL.get(symbol)?.shortToken ?? symbol;
}

export function formatEquivalenceGroup(group: readonly HamzaFormSymbol[]): string {
  return `{${group.map(formatHamzaSymbolToken).join('، ')}}`;
}

export function getEffectiveHamzaConfig(
  rules: Partial<OrthographicRulesConfig> | undefined
): HamzaNormalizationConfig {
  const resolved = resolveOrthographicRules(rules);
  return resolved.hamzaConfig
    ? cloneHamzaConfig(resolved.hamzaConfig)
    : cloneStrictHamzaConfig();
}

export function applyHamzaConfigToRules(
  rules: OrthographicRulesConfig,
  nextHamzaConfig: HamzaNormalizationConfig
): OrthographicRulesConfig {
  const sanitized = sanitizeHamzaConfig(nextHamzaConfig);
  const effectiveHamza = sanitized.valid ? sanitized.config : cloneStrictHamzaConfig();
  return resolveOrthographicRules({
    ...rules,
    hamzaConfig: cloneHamzaConfig(effectiveHamza),
  });
}

function finalizeHamzaConfig(
  groups: HamzaEquivalenceGroup[],
  wawBridge: boolean,
  yaaBridge: boolean,
  alefHamzaPrecedence: AlefHamzaPrecedence
): HamzaNormalizationConfig {
  const validGroups = groups.filter(g => g.length >= 2);
  const isStrict =
    validGroups.length === 0 &&
    !wawBridge &&
    !yaaBridge &&
    alefHamzaPrecedence === 'alef_wins_when_unified';

  const draft: HamzaNormalizationConfig = {
    presetKind: isStrict ? 'strict' : 'custom',
    equivalenceGroups: validGroups,
    riwayahBridges: {
      wawBridge: Boolean(wawBridge),
      yaaBridge: Boolean(yaaBridge),
    },
    alefHamzaPrecedence,
  };

  const sanitized = sanitizeHamzaConfig(draft);
  if (sanitized.valid) {
    // Preserve 'legacy_hamza_compat' only if exact shape matches legacy compat
    const legacy = LEGACY_TRUE_MIGRATED_HAMZA_CONFIG;
    if (
      sanitized.config.riwayahBridges.wawBridge === legacy.riwayahBridges.wawBridge &&
      sanitized.config.riwayahBridges.yaaBridge === legacy.riwayahBridges.yaaBridge &&
      sanitized.config.alefHamzaPrecedence === legacy.alefHamzaPrecedence &&
      sanitized.config.equivalenceGroups.length === legacy.equivalenceGroups.length &&
      sanitized.config.equivalenceGroups.every(
        (g, gi) =>
          g.length === legacy.equivalenceGroups[gi].length &&
          g.every((s, si) => s === legacy.equivalenceGroups[gi][si])
      )
    ) {
      return { ...sanitized.config, presetKind: 'legacy_hamza_compat' };
    }
    return sanitized.config;
  }

  return cloneStrictHamzaConfig();
}

/**
 * Creates a new equivalence group from >= 2 selected Hamza symbols.
 * Guarantees disjointness across groups and automatically dissolves any
 * previous group that drops below 2 symbols (never leaving singletons/empties).
 */
export function createHamzaGroupFromSelection(
  config: HamzaNormalizationConfig,
  selectedSymbols: readonly HamzaFormSymbol[]
): HamzaNormalizationConfig {
  const uniqueSelected: HamzaFormSymbol[] = [];
  const selectedSet = new Set<HamzaFormSymbol>();
  for (const sym of selectedSymbols) {
    if (isHamzaFormSymbol(sym) && !selectedSet.has(sym)) {
      selectedSet.add(sym);
      uniqueSelected.push(sym);
    }
  }
  if (uniqueSelected.length < 2) {
    return cloneHamzaConfig(config);
  }

  const nextGroups: HamzaEquivalenceGroup[] = [];
  for (const group of config.equivalenceGroups) {
    const remaining = group.filter(sym => !selectedSet.has(sym));
    if (remaining.length >= 2) {
      nextGroups.push(remaining);
    }
  }
  nextGroups.push(uniqueSelected);

  return finalizeHamzaConfig(
    nextGroups,
    config.riwayahBridges.wawBridge,
    config.riwayahBridges.yaaBridge,
    config.alefHamzaPrecedence
  );
}

/**
 * Adds a symbol to an existing group (moving it out of any previous group and
 * dissolving any leftover singleton group automatically).
 */
export function addSymbolToHamzaGroup(
  config: HamzaNormalizationConfig,
  symbol: HamzaFormSymbol,
  targetGroupIndex: number
): HamzaNormalizationConfig {
  if (!isHamzaFormSymbol(symbol)) return cloneHamzaConfig(config);
  if (targetGroupIndex < 0 || targetGroupIndex >= config.equivalenceGroups.length) {
    return cloneHamzaConfig(config);
  }
  const targetGroup = config.equivalenceGroups[targetGroupIndex];
  if (targetGroup.includes(symbol)) {
    return cloneHamzaConfig(config);
  }

  const nextGroups: HamzaEquivalenceGroup[] = [];
  config.equivalenceGroups.forEach((group, idx) => {
    if (idx === targetGroupIndex) {
      nextGroups.push([...group, symbol]);
    } else {
      const remaining = group.filter(s => s !== symbol);
      if (remaining.length >= 2) {
        nextGroups.push(remaining);
      }
    }
  });

  return finalizeHamzaConfig(
    nextGroups,
    config.riwayahBridges.wawBridge,
    config.riwayahBridges.yaaBridge,
    config.alefHamzaPrecedence
  );
}

/**
 * Detaches a symbol from its equivalence group. If the group drops to 1 symbol,
 * it is dissolved automatically so all remaining symbols stay independent.
 */
export function removeSymbolFromHamzaGroup(
  config: HamzaNormalizationConfig,
  symbol: HamzaFormSymbol
): HamzaNormalizationConfig {
  const nextGroups: HamzaEquivalenceGroup[] = [];
  for (const group of config.equivalenceGroups) {
    const remaining = group.filter(s => s !== symbol);
    if (remaining.length >= 2) {
      nextGroups.push(remaining);
    }
  }

  return finalizeHamzaConfig(
    nextGroups,
    config.riwayahBridges.wawBridge,
    config.riwayahBridges.yaaBridge,
    config.alefHamzaPrecedence
  );
}

export function deleteHamzaGroup(
  config: HamzaNormalizationConfig,
  groupIndex: number
): HamzaNormalizationConfig {
  const nextGroups = config.equivalenceGroups.filter((_, idx) => idx !== groupIndex);
  return finalizeHamzaConfig(
    nextGroups,
    config.riwayahBridges.wawBridge,
    config.riwayahBridges.yaaBridge,
    config.alefHamzaPrecedence
  );
}

export function setHamzaWawBridge(
  config: HamzaNormalizationConfig,
  enabled: boolean
): HamzaNormalizationConfig {
  return finalizeHamzaConfig(
    config.equivalenceGroups,
    enabled,
    config.riwayahBridges.yaaBridge,
    config.alefHamzaPrecedence
  );
}

export function setHamzaYaaBridge(
  config: HamzaNormalizationConfig,
  enabled: boolean
): HamzaNormalizationConfig {
  return finalizeHamzaConfig(
    config.equivalenceGroups,
    config.riwayahBridges.wawBridge,
    enabled,
    config.alefHamzaPrecedence
  );
}

export function setHamzaAlefPrecedence(
  config: HamzaNormalizationConfig,
  alefHamzaPrecedence: AlefHamzaPrecedence
): HamzaNormalizationConfig {
  return finalizeHamzaConfig(
    config.equivalenceGroups,
    config.riwayahBridges.wawBridge,
    config.riwayahBridges.yaaBridge,
    alefHamzaPrecedence
  );
}

export function findSymbolGroupIndex(
  config: HamzaNormalizationConfig,
  symbol: HamzaFormSymbol
): number {
  return config.equivalenceGroups.findIndex(group => group.includes(symbol));
}

export function getIndependentHamzaSymbols(
  config: HamzaNormalizationConfig
): HamzaFormSymbol[] {
  const assigned = new Set<HamzaFormSymbol>();
  for (const group of config.equivalenceGroups) {
    for (const sym of group) assigned.add(sym);
  }
  return HAMZA_FORM_SYMBOLS.filter(sym => !assigned.has(sym));
}

export interface HamzaConfigSummary {
  isStrict: boolean;
  shortLabel: string;
  groupsText: string;
  bridgesText: string;
  precedenceText: string;
}

export function summarizeHamzaConfig(
  config: HamzaNormalizationConfig,
  options?: { compact?: boolean }
): HamzaConfigSummary {
  const isStrict = isStrictHamzaConfig(config);
  const groupsText =
    config.equivalenceGroups.length > 0
      ? config.equivalenceGroups.map(formatEquivalenceGroup).join(' · ')
      : 'لا توجد مجموعات';

  const bridges: string[] = [];
  if (config.riwayahBridges.wawBridge) bridges.push('جسر الواو (ؤ↔و)');
  if (config.riwayahBridges.yaaBridge) bridges.push('جسر الياء (ئ↔ي)');
  const bridgesText = bridges.length > 0 ? bridges.join(' · ') : 'الجسور معطّلة';

  const precedenceText =
    config.alefHamzaPrecedence === 'hamza_group_overrides_alef'
      ? 'أسبقية مجموعة الهمزة على أ/إ'
      : 'أسبقية توحيد الألف على أ/إ';

  if (isStrict) {
    return {
      isStrict: true,
      shortLabel: options?.compact
        ? 'الهمزة: صارم'
        : 'المعيار الصارم: كل صورة همزة مستقلة (لا تكافؤ ولا جسور)',
      groupsText,
      bridgesText,
      precedenceText,
    };
  }

  const parts: string[] = [];
  if (config.equivalenceGroups.length > 0) {
    parts.push(config.equivalenceGroups.map(formatEquivalenceGroup).join(' '));
  }
  if (bridges.length > 0) {
    parts.push(bridges.join(' · '));
  }
  if (!options?.compact && config.alefHamzaPrecedence === 'hamza_group_overrides_alef') {
    parts.push('أسبقية الهمزة على أ/إ');
  }

  return {
    isStrict: false,
    shortLabel:
      parts.length > 0
        ? `الهمزة: ${parts.join(' + ')}`
        : `الهمزة: ${precedenceText}`,
    groupsText,
    bridgesText,
    precedenceText,
  };
}
