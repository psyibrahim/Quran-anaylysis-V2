/**
 * Phase 3B — Custom Hamza Equivalence Partition & Optional Riwayah Bridges Core
 *
 * Design principles:
 * 1. Cross-riwayah numerical parity (Hafs vs. Warsh) is NOT an objective.
 * 2. Default policy for new users is strictly unmerged:
 *    equivalenceGroups = [], wawBridge = false, yaaBridge = false.
 * 3. Seven Hamza symbols form a disjoint Partition (reflexive, symmetric, transitive
 *    within each declared group). Plain base letters (و, ي, ا) are FORBIDDEN inside
 *    equivalenceGroups.
 * 4. Optional Riwayah bridges (wawBridge: ؤ <-> و, yaaBridge: ئ <-> ي) are strictly
 *    direct bidirectional edges and NEVER compose transitively with equivalenceGroups.
 * 5. Five orthographic normalization toggles and matchScope remain completely independent.
 */

import type {
  AlefHamzaPrecedence,
  HamzaEquivalenceGroup,
  HamzaFormSymbol,
  HamzaNormalizationConfig,
  HamzaPresetKind,
  OrthographicRulesConfig,
} from './types';

export const HAMZA_FORM_SYMBOLS: readonly HamzaFormSymbol[] = [
  '\u0621', // ء Hamza on line
  '\u0623', // أ Alef with Hamza above
  '\u0625', // إ Alef with Hamza below
  '\u0624', // ؤ Waw with Hamza above
  '\u0626', // ئ Yaa with Hamza above
  '\u0654', // ٔ Combining Hamza above
  '\u0655', // ٕ Combining Hamza below
] as const;

export const ALEF_GOVERNED_HAMZA_SYMBOLS: readonly HamzaFormSymbol[] = [
  '\u0623', // أ
  '\u0625', // إ
] as const;

export const LEGACY_MIGRATED_HAMZA_GROUP_MEMBERS: readonly HamzaFormSymbol[] = [
  '\u0621',
  '\u0624',
  '\u0626',
  '\u0654',
  '\u0655',
] as const;

const HAMZA_SYMBOL_ORDER = new Map<HamzaFormSymbol, number>(
  HAMZA_FORM_SYMBOLS.map((sym, idx) => [sym, idx])
);

const HAMZA_SYMBOL_SET: ReadonlySet<string> = new Set(HAMZA_FORM_SYMBOLS);
const ALEF_PLAIN_AND_NON_HAMZA_FORMS: ReadonlySet<string> = new Set([
  '\u0627', // ا
  '\u0622', // آ
  '\u0671', // ٱ
]);

const ALLOWED_TOP_LEVEL_KEYS: ReadonlySet<string> = new Set([
  'presetKind',
  'equivalenceGroups',
  'riwayahBridges',
  'alefHamzaPrecedence',
]);

const ALLOWED_BRIDGE_KEYS: ReadonlySet<string> = new Set([
  'wawBridge',
  'yaaBridge',
]);

const ALLOWED_PRESET_KINDS: ReadonlySet<string> = new Set<HamzaPresetKind>([
  'strict',
  'legacy_hamza_compat',
  'custom',
]);

const ALLOWED_PRECEDENCES: ReadonlySet<string> = new Set<AlefHamzaPrecedence>([
  'alef_wins_when_unified',
  'hamza_group_overrides_alef',
]);

export const STRICT_HAMZA_CONFIG: HamzaNormalizationConfig = {
  presetKind: 'strict',
  equivalenceGroups: [],
  riwayahBridges: {
    wawBridge: false,
    yaaBridge: false,
  },
  alefHamzaPrecedence: 'alef_wins_when_unified',
};

/**
 * Legacy compatibility mapping used ONLY when migrating an explicit historical
 * `unifyHamzaSeats: true` configuration (or selecting `builtin_hafs_warsh_compat`).
 * Never used as default for new users. `yaaBridge` remains false to prevent
 * unrelated lexical inflation (e.g. جئنا / بئر).
 */
export const LEGACY_TRUE_MIGRATED_HAMZA_CONFIG: HamzaNormalizationConfig = {
  presetKind: 'legacy_hamza_compat',
  equivalenceGroups: [['\u0621', '\u0624', '\u0626', '\u0654', '\u0655']],
  riwayahBridges: {
    wawBridge: true,
    yaaBridge: false,
  },
  alefHamzaPrecedence: 'alef_wins_when_unified',
};

export type HamzaValidationIssueCode =
  | 'INVALID_CONFIG_SHAPE'
  | 'UNKNOWN_FIELD'
  | 'INVALID_PRESET_KIND'
  | 'INVALID_ALEF_HAMZA_PRECEDENCE'
  | 'INVALID_EQUIVALENCE_GROUPS_TYPE'
  | 'INVALID_GROUP_TYPE'
  | 'DISALLOWED_SYMBOL'
  | 'DUPLICATE_SYMBOL_IN_GROUP'
  | 'DUPLICATE_SYMBOL_ACROSS_GROUPS'
  | 'SINGLETON_GROUP'
  | 'INVALID_BRIDGES_TYPE'
  | 'UNKNOWN_BRIDGE_FIELD'
  | 'INVALID_BRIDGE_VALUE'
  | 'PRESET_KIND_MISMATCH';

export interface HamzaValidationIssue {
  code: HamzaValidationIssueCode;
  path: string;
  message: string;
  value?: unknown;
}

export interface HamzaSanitizationResult {
  valid: boolean;
  rejected: boolean;
  config: HamzaNormalizationConfig;
  issues: HamzaValidationIssue[];
}

export class HamzaConfigValidationError extends Error {
  readonly issues: HamzaValidationIssue[];

  constructor(issues: HamzaValidationIssue[]) {
    const summary = issues.map(i => `[${i.code}] ${i.path}: ${i.message}`).join('; ');
    super(`Invalid HamzaNormalizationConfig: ${summary}`);
    this.name = 'HamzaConfigValidationError';
    this.issues = issues;
  }
}

export function isHamzaFormSymbol(value: unknown): value is HamzaFormSymbol {
  return typeof value === 'string' && HAMZA_SYMBOL_SET.has(value);
}

export function cloneHamzaConfig(
  config: HamzaNormalizationConfig
): HamzaNormalizationConfig {
  return {
    presetKind: config.presetKind,
    equivalenceGroups: config.equivalenceGroups.map(group => [...group]),
    riwayahBridges: {
      wawBridge: config.riwayahBridges.wawBridge,
      yaaBridge: config.riwayahBridges.yaaBridge,
    },
    alefHamzaPrecedence: config.alefHamzaPrecedence,
  };
}

export function cloneStrictHamzaConfig(): HamzaNormalizationConfig {
  return cloneHamzaConfig(STRICT_HAMZA_CONFIG);
}

export function cloneLegacyMigratedHamzaConfig(): HamzaNormalizationConfig {
  return cloneHamzaConfig(LEGACY_TRUE_MIGRATED_HAMZA_CONFIG);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function sortCanonicalGroups(
  groups: HamzaEquivalenceGroup[]
): HamzaEquivalenceGroup[] {
  const sortedMembers = groups.map(group =>
    [...group].sort(
      (a, b) => (HAMZA_SYMBOL_ORDER.get(a) ?? 99) - (HAMZA_SYMBOL_ORDER.get(b) ?? 99)
    )
  );
  return sortedMembers.sort(
    (g1, g2) =>
      (HAMZA_SYMBOL_ORDER.get(g1[0]) ?? 99) - (HAMZA_SYMBOL_ORDER.get(g2[0]) ?? 99)
  );
}

function areGroupsCanonicallyEqual(
  a: HamzaEquivalenceGroup[],
  b: HamzaEquivalenceGroup[]
): boolean {
  const ca = sortCanonicalGroups(a);
  const cb = sortCanonicalGroups(b);
  if (ca.length !== cb.length) return false;
  for (let i = 0; i < ca.length; i++) {
    if (ca[i].length !== cb[i].length) return false;
    for (let j = 0; j < ca[i].length; j++) {
      if (ca[i][j] !== cb[i][j]) return false;
    }
  }
  return true;
}

export function isStrictHamzaConfig(config: HamzaNormalizationConfig): boolean {
  return (
    config.equivalenceGroups.length === 0 &&
    config.riwayahBridges.wawBridge === false &&
    config.riwayahBridges.yaaBridge === false &&
    config.alefHamzaPrecedence === 'alef_wins_when_unified'
  );
}

function matchesLegacyCompatShape(
  groups: HamzaEquivalenceGroup[],
  wawBridge: boolean,
  yaaBridge: boolean,
  alefHamzaPrecedence: AlefHamzaPrecedence
): boolean {
  return (
    wawBridge === LEGACY_TRUE_MIGRATED_HAMZA_CONFIG.riwayahBridges.wawBridge &&
    yaaBridge === LEGACY_TRUE_MIGRATED_HAMZA_CONFIG.riwayahBridges.yaaBridge &&
    alefHamzaPrecedence === LEGACY_TRUE_MIGRATED_HAMZA_CONFIG.alefHamzaPrecedence &&
    areGroupsCanonicallyEqual(
      groups,
      LEGACY_TRUE_MIGRATED_HAMZA_CONFIG.equivalenceGroups
    )
  );
}

/**
 * Validates and canonicalizes a partial/unknown HamzaNormalizationConfig.
 *
 * Policy:
 * - Missing optional fields receive strict defaults (`equivalenceGroups: []`,
 *   `wawBridge: false`, `yaaBridge: false`, `alefHamzaPrecedence: 'alef_wins_when_unified'`).
 * - Invalid inputs (disallowed symbols like و/ي/ا, duplicate symbol within or across
 *   groups, singleton groups, non-boolean bridge values, unknown fields, mismatched
 *   presetKind) are NEVER silently converted into another active standard; they are
 *   explicitly rejected (`valid: false, rejected: true`) with detailed diagnostics
 *   and return neutral `STRICT_HAMZA_CONFIG` as the safe fallback container.
 */
export function sanitizeHamzaConfig(input: unknown): HamzaSanitizationResult {
  const issues: HamzaValidationIssue[] = [];

  if (!isPlainObject(input)) {
    issues.push({
      code: 'INVALID_CONFIG_SHAPE',
      path: 'hamzaConfig',
      message: 'hamzaConfig must be a plain object.',
      value: input,
    });
    return {
      valid: false,
      rejected: true,
      config: cloneStrictHamzaConfig(),
      issues,
    };
  }

  for (const key of Object.keys(input)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
      issues.push({
        code: 'UNKNOWN_FIELD',
        path: `hamzaConfig.${key}`,
        message: `Unknown field "${key}" in hamzaConfig.`,
        value: input[key],
      });
    }
  }

  // 1. Validate equivalenceGroups
  const canonicalGroups: HamzaEquivalenceGroup[] = [];
  const rawGroups = input.equivalenceGroups;
  if (rawGroups !== undefined) {
    if (!Array.isArray(rawGroups)) {
      issues.push({
        code: 'INVALID_EQUIVALENCE_GROUPS_TYPE',
        path: 'hamzaConfig.equivalenceGroups',
        message: 'equivalenceGroups must be an array of Hamza symbol groups.',
        value: rawGroups,
      });
    } else {
      const globalSeen = new Map<HamzaFormSymbol, number>();
      rawGroups.forEach((rawGroup, gi) => {
        if (!Array.isArray(rawGroup)) {
          issues.push({
            code: 'INVALID_GROUP_TYPE',
            path: `hamzaConfig.equivalenceGroups[${gi}]`,
            message: 'Each equivalence group must be an array.',
            value: rawGroup,
          });
          return;
        }

        const seenInGroup = new Set<HamzaFormSymbol>();
        const validMembers: HamzaFormSymbol[] = [];
        let groupDisallowedCount = 0;

        rawGroup.forEach((rawSymbol, si) => {
          if (!isHamzaFormSymbol(rawSymbol)) {
            groupDisallowedCount++;
            issues.push({
              code: 'DISALLOWED_SYMBOL',
              path: `hamzaConfig.equivalenceGroups[${gi}][${si}]`,
              message:
                'Symbol is not one of the seven allowed Hamza symbols (ء, أ, إ, ؤ, ئ, ٔ, ٕ). Plain base letters such as و, ي, ا are forbidden.',
              value: rawSymbol,
            });
            return;
          }

          if (seenInGroup.has(rawSymbol)) {
            issues.push({
              code: 'DUPLICATE_SYMBOL_IN_GROUP',
              path: `hamzaConfig.equivalenceGroups[${gi}][${si}]`,
              message: `Symbol "${rawSymbol}" is duplicated within group ${gi}.`,
              value: rawSymbol,
            });
            return;
          }

          const existingGroupIndex = globalSeen.get(rawSymbol);
          if (existingGroupIndex !== undefined) {
            issues.push({
              code: 'DUPLICATE_SYMBOL_ACROSS_GROUPS',
              path: `hamzaConfig.equivalenceGroups[${gi}][${si}]`,
              message: `Symbol "${rawSymbol}" already belongs to group ${existingGroupIndex}; groups must form a disjoint partition.`,
              value: rawSymbol,
            });
            return;
          }

          globalSeen.set(rawSymbol, gi);
          seenInGroup.add(rawSymbol);
          validMembers.push(rawSymbol);
        });

        if (rawGroup.length === 0 || (groupDisallowedCount === 0 && validMembers.length < 2)) {
          issues.push({
            code: 'SINGLETON_GROUP',
            path: `hamzaConfig.equivalenceGroups[${gi}]`,
            message: 'Each equivalence group must contain at least 2 distinct Hamza symbols.',
            value: rawGroup,
          });
        } else if (validMembers.length >= 2) {
          canonicalGroups.push(validMembers);
        }
      });
    }
  }

  // 2. Validate riwayahBridges
  let wawBridge = false;
  let yaaBridge = false;
  const rawBridges = input.riwayahBridges;
  if (rawBridges !== undefined) {
    if (!isPlainObject(rawBridges)) {
      issues.push({
        code: 'INVALID_BRIDGES_TYPE',
        path: 'hamzaConfig.riwayahBridges',
        message: 'riwayahBridges must be a plain object.',
        value: rawBridges,
      });
    } else {
      for (const bKey of Object.keys(rawBridges)) {
        if (!ALLOWED_BRIDGE_KEYS.has(bKey)) {
          issues.push({
            code: 'UNKNOWN_BRIDGE_FIELD',
            path: `hamzaConfig.riwayahBridges.${bKey}`,
            message: `Unknown bridge field "${bKey}". Allowed fields: wawBridge, yaaBridge.`,
            value: rawBridges[bKey],
          });
        }
      }

      if (rawBridges.wawBridge !== undefined) {
        if (typeof rawBridges.wawBridge !== 'boolean') {
          issues.push({
            code: 'INVALID_BRIDGE_VALUE',
            path: 'hamzaConfig.riwayahBridges.wawBridge',
            message: 'wawBridge must be a boolean.',
            value: rawBridges.wawBridge,
          });
        } else {
          wawBridge = rawBridges.wawBridge;
        }
      }

      if (rawBridges.yaaBridge !== undefined) {
        if (typeof rawBridges.yaaBridge !== 'boolean') {
          issues.push({
            code: 'INVALID_BRIDGE_VALUE',
            path: 'hamzaConfig.riwayahBridges.yaaBridge',
            message: 'yaaBridge must be a boolean.',
            value: rawBridges.yaaBridge,
          });
        } else {
          yaaBridge = rawBridges.yaaBridge;
        }
      }
    }
  }

  // 3. Validate alefHamzaPrecedence
  let alefHamzaPrecedence: AlefHamzaPrecedence = 'alef_wins_when_unified';
  const rawPrecedence = input.alefHamzaPrecedence;
  if (rawPrecedence !== undefined) {
    if (typeof rawPrecedence !== 'string' || !ALLOWED_PRECEDENCES.has(rawPrecedence)) {
      issues.push({
        code: 'INVALID_ALEF_HAMZA_PRECEDENCE',
        path: 'hamzaConfig.alefHamzaPrecedence',
        message:
          'alefHamzaPrecedence must be "alef_wins_when_unified" or "hamza_group_overrides_alef".',
        value: rawPrecedence,
      });
    } else {
      alefHamzaPrecedence = rawPrecedence as AlefHamzaPrecedence;
    }
  }

  // 4. Validate or infer presetKind
  const sortedGroups = sortCanonicalGroups(canonicalGroups);
  const isStrictShape =
    sortedGroups.length === 0 &&
    !wawBridge &&
    !yaaBridge &&
    alefHamzaPrecedence === 'alef_wins_when_unified';

  let presetKind: HamzaPresetKind = isStrictShape ? 'strict' : 'custom';
  const rawPresetKind = input.presetKind;
  if (rawPresetKind !== undefined) {
    if (typeof rawPresetKind !== 'string' || !ALLOWED_PRESET_KINDS.has(rawPresetKind)) {
      issues.push({
        code: 'INVALID_PRESET_KIND',
        path: 'hamzaConfig.presetKind',
        message:
          'presetKind must be "strict", "legacy_hamza_compat", or "custom".',
        value: rawPresetKind,
      });
    } else if (issues.length === 0) {
      if (rawPresetKind === 'strict' && !isStrictShape) {
        issues.push({
          code: 'PRESET_KIND_MISMATCH',
          path: 'hamzaConfig.presetKind',
          message:
            'presetKind "strict" cannot be declared alongside non-empty equivalenceGroups, enabled bridges, or custom alefHamzaPrecedence.',
          value: rawPresetKind,
        });
      } else if (
        rawPresetKind === 'legacy_hamza_compat' &&
        !matchesLegacyCompatShape(
          sortedGroups,
          wawBridge,
          yaaBridge,
          alefHamzaPrecedence
        )
      ) {
        issues.push({
          code: 'PRESET_KIND_MISMATCH',
          path: 'hamzaConfig.presetKind',
          message:
            'presetKind "legacy_hamza_compat" does not match the canonical legacy compatibility configuration.',
          value: rawPresetKind,
        });
      } else {
        presetKind = rawPresetKind as HamzaPresetKind;
      }
    }
  }

  if (issues.length > 0) {
    return {
      valid: false,
      rejected: true,
      config: cloneStrictHamzaConfig(),
      issues,
    };
  }

  return {
    valid: true,
    rejected: false,
    config: {
      presetKind,
      equivalenceGroups: sortedGroups,
      riwayahBridges: {
        wawBridge,
        yaaBridge,
      },
      alefHamzaPrecedence,
    },
    issues: [],
  };
}

export function assertValidHamzaConfig(input: unknown): HamzaNormalizationConfig {
  const result = sanitizeHamzaConfig(input);
  if (!result.valid) {
    throw new HamzaConfigValidationError(result.issues);
  }
  return result.config;
}

export function canonicalizeHamzaConfig(
  config: HamzaNormalizationConfig
): HamzaNormalizationConfig {
  const result = sanitizeHamzaConfig(config);
  return result.config;
}

export type HamzaMigrationSource =
  | 'explicit_hamza_config'
  | 'rejected_invalid_hamza_config'
  | 'legacy_unify_hamza_seats_true'
  | 'legacy_unify_hamza_seats_false'
  | 'default_strict';

export interface HamzaMigrationResult {
  hamzaConfig: HamzaNormalizationConfig;
  source: HamzaMigrationSource;
  issues: HamzaValidationIssue[];
}

/**
 * Resolves HamzaNormalizationConfig from new or legacy OrthographicRulesConfig inputs:
 * - Explicit `hamzaConfig` always takes priority over `unifyHamzaSeats`.
 * - Missing `hamzaConfig` + `unifyHamzaSeats: true` migrates ONLY to preserve the
 *   explicit legacy user setting (`legacy_hamza_compat`).
 * - Missing `hamzaConfig` + `unifyHamzaSeats: false` (or absent) yields `strict`.
 */
export function migrateHamzaConfig(
  partial?: Partial<OrthographicRulesConfig>
): HamzaMigrationResult {
  if (partial && typeof partial === 'object' && !Array.isArray(partial)) {
    if (partial.hamzaConfig !== undefined) {
      const sanitized = sanitizeHamzaConfig(partial.hamzaConfig);
      if (sanitized.valid) {
        return {
          hamzaConfig: sanitized.config,
          source: 'explicit_hamza_config',
          issues: [],
        };
      }
      return {
        hamzaConfig: cloneStrictHamzaConfig(),
        source: 'rejected_invalid_hamza_config',
        issues: sanitized.issues,
      };
    }

    if (partial.unifyHamzaSeats === true) {
      return {
        hamzaConfig: cloneLegacyMigratedHamzaConfig(),
        source: 'legacy_unify_hamza_seats_true',
        issues: [],
      };
    }

    if (partial.unifyHamzaSeats === false) {
      return {
        hamzaConfig: cloneStrictHamzaConfig(),
        source: 'legacy_unify_hamza_seats_false',
        issues: [],
      };
    }
  }

  return {
    hamzaConfig: cloneStrictHamzaConfig(),
    source: 'default_strict',
    issues: [],
  };
}

export interface CompiledHamzaEquivalence {
  config: HamzaNormalizationConfig;
  unifyAlef: boolean;
  alefHamzaPrecedence: AlefHamzaPrecedence;
  groupBySymbol: ReadonlyMap<HamzaFormSymbol, number>;
  alefGovernedHamzaSymbols: ReadonlySet<HamzaFormSymbol>;
  wawBridge: boolean;
  yaaBridge: boolean;
}

export function compileHamzaEquivalence(
  config: HamzaNormalizationConfig,
  options: { unifyAlef: boolean }
): CompiledHamzaEquivalence {
  const canonical = canonicalizeHamzaConfig(config);
  const groupBySymbol = new Map<HamzaFormSymbol, number>();

  canonical.equivalenceGroups.forEach((group, groupIndex) => {
    for (const symbol of group) {
      groupBySymbol.set(symbol, groupIndex);
    }
  });

  const alefGovernedHamzaSymbols = new Set<HamzaFormSymbol>();
  if (options.unifyAlef) {
    for (const alefHamza of ALEF_GOVERNED_HAMZA_SYMBOLS) {
      if (
        canonical.alefHamzaPrecedence === 'alef_wins_when_unified' ||
        !groupBySymbol.has(alefHamza)
      ) {
        alefGovernedHamzaSymbols.add(alefHamza);
      }
    }
  }

  return {
    config: canonical,
    unifyAlef: Boolean(options.unifyAlef),
    alefHamzaPrecedence: canonical.alefHamzaPrecedence,
    groupBySymbol,
    alefGovernedHamzaSymbols,
    wawBridge: canonical.riwayahBridges.wawBridge,
    yaaBridge: canonical.riwayahBridges.yaaBridge,
  };
}

export function isSymbolGovernedByAlef(
  symbol: string,
  compiled: CompiledHamzaEquivalence
): boolean {
  if (!compiled.unifyAlef) return false;
  if (ALEF_PLAIN_AND_NON_HAMZA_FORMS.has(symbol)) return true;
  return (
    isHamzaFormSymbol(symbol) && compiled.alefGovernedHamzaSymbols.has(symbol)
  );
}

/**
 * Checks partition equivalence exclusively among the seven Hamza symbols.
 * Respects `alef_wins_when_unified` when `unifyAlef` is enabled.
 */
export function areHamzaPartitionEquivalent(
  a: string,
  b: string,
  compiled: CompiledHamzaEquivalence
): boolean {
  if (a === b) return isHamzaFormSymbol(a);
  if (!isHamzaFormSymbol(a) || !isHamzaFormSymbol(b)) return false;

  if (isSymbolGovernedByAlef(a, compiled) || isSymbolGovernedByAlef(b, compiled)) {
    return false;
  }

  const groupA = compiled.groupBySymbol.get(a);
  const groupB = compiled.groupBySymbol.get(b);
  return groupA !== undefined && groupA === groupB;
}

/**
 * Checks direct bidirectional Riwayah bridges (`ؤ <-> و`, `ئ <-> ي`).
 * Never chains transitively through equivalence groups.
 */
export function isDirectRiwayahBridgePair(
  a: string,
  b: string,
  compiled: CompiledHamzaEquivalence
): boolean {
  if (
    compiled.wawBridge &&
    ((a === '\u0624' && b === '\u0648') || (a === '\u0648' && b === '\u0624'))
  ) {
    return true;
  }
  if (
    compiled.yaaBridge &&
    ((a === '\u0626' && b === '\u064A') || (a === '\u064A' && b === '\u0626'))
  ) {
    return true;
  }
  return false;
}

/**
 * Evaluates whether two characters match under Hamza partition rules, direct
 * Riwayah bridges, and Alef unification without transitive closure between
 * partition groups and bridges.
 */
export function doSymbolsMatchUnderHamzaConfig(
  a: string,
  b: string,
  compiled: CompiledHamzaEquivalence
): boolean {
  if (a === b) return true;
  if (isSymbolGovernedByAlef(a, compiled) && isSymbolGovernedByAlef(b, compiled)) {
    return true;
  }
  if (areHamzaPartitionEquivalent(a, b, compiled)) {
    return true;
  }
  return isDirectRiwayahBridgePair(a, b, compiled);
}

/**
 * Produces an order-independent deterministic cache signature for Hamza rules.
 * Reordering groups or members within a group yields the exact same signature.
 * Changing any partition membership, bridge toggle, or alefHamzaPrecedence yields
 * a distinct signature.
 */
export function serializeHamzaConfigSignature(
  config: HamzaNormalizationConfig
): string {
  const canonical = canonicalizeHamzaConfig(config);
  const groupsPart =
    canonical.equivalenceGroups.length === 0
      ? '-'
      : canonical.equivalenceGroups
          .map(group =>
            group
              .map(sym => sym.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'))
              .join(',')
          )
          .join(';');
  const wawPart = canonical.riwayahBridges.wawBridge ? '1' : '0';
  const yaaPart = canonical.riwayahBridges.yaaBridge ? '1' : '0';
  const precPart =
    canonical.alefHamzaPrecedence === 'hamza_group_overrides_alef' ? 'H' : 'A';
  return `HC[G:${groupsPart}|W:${wawPart}|Y:${yaaPart}|P:${precPart}]`;
}
