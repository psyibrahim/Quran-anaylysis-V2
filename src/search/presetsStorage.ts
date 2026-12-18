/**
 * Orthographic Search Rules Presets & Local Persistence
 */

import {
  cloneLegacyMigratedHamzaConfig,
  cloneStrictHamzaConfig,
  HamzaMigrationSource,
  HamzaValidationIssue,
  isStrictHamzaConfig,
  migrateHamzaConfig,
  sanitizeHamzaConfig,
  serializeHamzaConfigSignature,
  STRICT_HAMZA_CONFIG,
} from './hamzaEquivalence';
import {
  MushafRasmRulesConfig,
  OrthographicPreset,
  OrthographicRulesConfig,
  SearchMode,
} from './types';

export const DEFAULT_ORTHOGRAPHIC_RULES: OrthographicRulesConfig = {
  unifyAlef: true,
  unifyHamzaSeats: false,
  hamzaConfig: cloneStrictHamzaConfig(),
  unifyTaaMarbutaAndHaa: false,
  unifyAlifMaqsuraAndYaa: false,
  ignoreDiacriticsAndMarks: false,
  matchScope: 'partial',
};

export const DEFAULT_MUSHAF_RASM_RULES: MushafRasmRulesConfig = {
  unifyAlef: false,
  unifyHamzaSeats: false,
  unifyAlifMaqsuraWithAlef: false,
  unifyTaaMaftuhaAndMarbuta: false,
  matchScope: 'partial',
};

export const BUILTIN_ORTHOGRAPHIC_PRESETS: OrthographicPreset[] = [
  {
    id: 'builtin_balanced',
    name: 'إملائي قياسي متوازن',
    isBuiltIn: true,
    rules: {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      hamzaConfig: cloneStrictHamzaConfig(),
    },
    createdAt: 0,
  },
  {
    id: 'builtin_hafs_warsh_compat',
    name: 'توافق حفص وورش (مع توحيد الهمز)',
    isBuiltIn: true,
    rules: {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyHamzaSeats: true,
      hamzaConfig: cloneLegacyMigratedHamzaConfig(),
    },
    createdAt: 0,
  },
  {
    id: 'builtin_strict_orthography',
    name: 'إملائي دقيق دون توحيد الألفات',
    isBuiltIn: true,
    rules: {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyAlef: false,
      hamzaConfig: cloneStrictHamzaConfig(),
    },
    createdAt: 0,
  },
];

const STORAGE_KEY_PRESETS = 'surah_lab_orthographic_presets_v1';
const STORAGE_KEY_ACTIVE_RULES = 'surah_lab_active_orthographic_rules_v1';
const STORAGE_KEY_ACTIVE_MUSHAF_RASM_RULES = 'surah_lab_active_mushaf_rasm_rules_v1';
export const STORAGE_KEY_ACTIVE_SEARCH_MODE = 'surah_lab_active_search_mode_v1';

export interface ResolvedOrthographicRulesDiagnostics {
  rules: OrthographicRulesConfig;
  hamzaSource: HamzaMigrationSource;
  hamzaIssues: HamzaValidationIssue[];
}

export function resolveOrthographicRulesWithDiagnostics(
  partial?: Partial<OrthographicRulesConfig>
): ResolvedOrthographicRulesDiagnostics {
  const safePartial =
    partial && typeof partial === 'object' && !Array.isArray(partial)
      ? partial
      : undefined;

  if (!safePartial) {
    return {
      rules: {
        ...DEFAULT_ORTHOGRAPHIC_RULES,
        hamzaConfig: cloneStrictHamzaConfig(),
      },
      hamzaSource: 'default_strict',
      hamzaIssues: [],
    };
  }

  const migration = migrateHamzaConfig(safePartial);
  const resolvedUnifyHamzaSeats =
    safePartial.hamzaConfig !== undefined
      ? migration.source === 'rejected_invalid_hamza_config'
        ? false
        : !isStrictHamzaConfig(migration.hamzaConfig)
      : Boolean(
          safePartial.unifyHamzaSeats ?? DEFAULT_ORTHOGRAPHIC_RULES.unifyHamzaSeats
        );

  return {
    rules: {
      unifyAlef: Boolean(
        safePartial.unifyAlef ?? DEFAULT_ORTHOGRAPHIC_RULES.unifyAlef
      ),
      unifyHamzaSeats: resolvedUnifyHamzaSeats,
      hamzaConfig: migration.hamzaConfig,
      unifyTaaMarbutaAndHaa: Boolean(
        safePartial.unifyTaaMarbutaAndHaa ??
          DEFAULT_ORTHOGRAPHIC_RULES.unifyTaaMarbutaAndHaa
      ),
      unifyAlifMaqsuraAndYaa: Boolean(
        safePartial.unifyAlifMaqsuraAndYaa ??
          DEFAULT_ORTHOGRAPHIC_RULES.unifyAlifMaqsuraAndYaa
      ),
      ignoreDiacriticsAndMarks: Boolean(
        safePartial.ignoreDiacriticsAndMarks ??
          DEFAULT_ORTHOGRAPHIC_RULES.ignoreDiacriticsAndMarks
      ),
      matchScope:
        safePartial.matchScope === 'whole_word' ? 'whole_word' : 'partial',
    },
    hamzaSource: migration.source,
    hamzaIssues: migration.issues,
  };
}

export function resolveOrthographicRules(
  partial?: Partial<OrthographicRulesConfig>
): OrthographicRulesConfig {
  return resolveOrthographicRulesWithDiagnostics(partial).rules;
}

export function resolveMushafRasmRules(
  partial?: Partial<MushafRasmRulesConfig>
): MushafRasmRulesConfig {
  return {
    unifyAlef: Boolean(partial?.unifyAlef ?? DEFAULT_MUSHAF_RASM_RULES.unifyAlef),
    unifyHamzaSeats: Boolean(partial?.unifyHamzaSeats ?? DEFAULT_MUSHAF_RASM_RULES.unifyHamzaSeats),
    unifyAlifMaqsuraWithAlef: Boolean(
      partial?.unifyAlifMaqsuraWithAlef ?? DEFAULT_MUSHAF_RASM_RULES.unifyAlifMaqsuraWithAlef
    ),
    unifyTaaMaftuhaAndMarbuta: Boolean(
      partial?.unifyTaaMaftuhaAndMarbuta ?? DEFAULT_MUSHAF_RASM_RULES.unifyTaaMaftuhaAndMarbuta
    ),
    matchScope:
      partial?.matchScope === 'whole_word' ? 'whole_word' : DEFAULT_MUSHAF_RASM_RULES.matchScope,
  };
}

export function serializeRulesSignature(rules: OrthographicRulesConfig): string {
  const resolved = resolveOrthographicRules(rules);
  return [
    resolved.unifyAlef ? 'A1' : 'A0',
    resolved.unifyHamzaSeats ? 'H1' : 'H0',
    resolved.unifyTaaMarbutaAndHaa ? 'T1' : 'T0',
    resolved.unifyAlifMaqsuraAndYaa ? 'Y1' : 'Y0',
    resolved.ignoreDiacriticsAndMarks ? 'D1' : 'D0',
    resolved.matchScope === 'whole_word' ? 'W' : 'P',
    serializeHamzaConfigSignature(resolved.hamzaConfig ?? STRICT_HAMZA_CONFIG),
  ].join('|');
}

/**
 * Canonical cache key signature for orthographic text normalization (`normalizeOrthographicText`).
 *
 * Intentionally excludes `ignoreDiacriticsAndMarks` and `matchScope` (pinning them to
 * `false` and `'partial'` respectively) because `normalizeTokenIntoBuilder` never reads
 * either field: diacritic bitmasks are always recorded in `slotDiacritics`, and matching
 * scope (`partial` vs `whole_word`) is enforced at query-matching time.
 */
export function serializeNormalizationRulesSignature(
  rules: Partial<OrthographicRulesConfig>
): string {
  const resolved = resolveOrthographicRules(rules);
  return serializeRulesSignature({
    ...resolved,
    ignoreDiacriticsAndMarks: false,
    matchScope: 'partial',
  });
}

export function serializeMushafRasmRulesSignature(rules: MushafRasmRulesConfig): string {
  const resolved = resolveMushafRasmRules(rules);
  return [
    resolved.unifyAlef ? 'RA1' : 'RA0',
    resolved.unifyHamzaSeats ? 'RH1' : 'RH0',
    resolved.unifyAlifMaqsuraWithAlef ? 'RM1' : 'RM0',
    resolved.unifyTaaMaftuhaAndMarbuta ? 'RT1' : 'RT0',
    resolved.matchScope === 'whole_word' ? 'RW' : 'RP',
  ].join('|');
}

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadOrthographicPresets(): OrthographicPreset[] {
  const storage = getSafeStorage();
  if (!storage) return [...BUILTIN_ORTHOGRAPHIC_PRESETS];
  try {
    const raw = storage.getItem(STORAGE_KEY_PRESETS);
    if (!raw) return [...BUILTIN_ORTHOGRAPHIC_PRESETS];
    const parsed = JSON.parse(raw) as OrthographicPreset[];
    if (!Array.isArray(parsed)) return [...BUILTIN_ORTHOGRAPHIC_PRESETS];
    const custom: OrthographicPreset[] = [];
    for (const p of parsed) {
      if (
        !p ||
        p.isBuiltIn ||
        !p.id ||
        !p.name ||
        !p.rules ||
        typeof p.rules !== 'object' ||
        Array.isArray(p.rules)
      ) {
        continue;
      }
      if (
        p.rules.hamzaConfig !== undefined &&
        !sanitizeHamzaConfig(p.rules.hamzaConfig).valid
      ) {
        continue;
      }
      custom.push({
        ...p,
        rules: resolveOrthographicRules(p.rules),
      });
    }
    return [...BUILTIN_ORTHOGRAPHIC_PRESETS, ...custom];
  } catch {
    return [...BUILTIN_ORTHOGRAPHIC_PRESETS];
  }
}

export function saveCustomOrthographicPreset(
  name: string,
  rules: OrthographicRulesConfig
): OrthographicPreset[] {
  const trimmed = name.trim();
  if (!trimmed) return loadOrthographicPresets();

  if (
    rules.hamzaConfig !== undefined &&
    !sanitizeHamzaConfig(rules.hamzaConfig).valid
  ) {
    return loadOrthographicPresets();
  }

  const existing = loadOrthographicPresets().filter(p => !p.isBuiltIn);
  const newPreset: OrthographicPreset = {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    isBuiltIn: false,
    rules: resolveOrthographicRules(rules),
    createdAt: Date.now(),
  };

  const nextCustom = [...existing, newPreset];
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(nextCustom));
    } catch {
      // ignore quota errors
    }
  }
  return [...BUILTIN_ORTHOGRAPHIC_PRESETS, ...nextCustom];
}

export function deleteCustomOrthographicPreset(id: string): OrthographicPreset[] {
  const nextCustom = loadOrthographicPresets().filter(p => !p.isBuiltIn && p.id !== id);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(nextCustom));
    } catch {
      // ignore
    }
  }
  return [...BUILTIN_ORTHOGRAPHIC_PRESETS, ...nextCustom];
}

export function loadActiveOrthographicRules(): OrthographicRulesConfig {
  const storage = getSafeStorage();
  if (!storage) {
    return {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      hamzaConfig: cloneStrictHamzaConfig(),
    };
  }
  try {
    const raw = storage.getItem(STORAGE_KEY_ACTIVE_RULES);
    if (!raw) {
      return {
        ...DEFAULT_ORTHOGRAPHIC_RULES,
        hamzaConfig: cloneStrictHamzaConfig(),
      };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ...DEFAULT_ORTHOGRAPHIC_RULES,
        hamzaConfig: cloneStrictHamzaConfig(),
      };
    }
    return resolveOrthographicRules(parsed as Partial<OrthographicRulesConfig>);
  } catch {
    return {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      hamzaConfig: cloneStrictHamzaConfig(),
    };
  }
}

export function saveActiveOrthographicRules(rules: OrthographicRulesConfig): void {
  if (
    rules.hamzaConfig !== undefined &&
    !sanitizeHamzaConfig(rules.hamzaConfig).valid
  ) {
    return;
  }
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(
      STORAGE_KEY_ACTIVE_RULES,
      JSON.stringify(resolveOrthographicRules(rules))
    );
  } catch {
    // ignore
  }
}

export function loadActiveMushafRasmRules(): MushafRasmRulesConfig {
  const storage = getSafeStorage();
  if (!storage) return { ...DEFAULT_MUSHAF_RASM_RULES };
  try {
    const raw = storage.getItem(STORAGE_KEY_ACTIVE_MUSHAF_RASM_RULES);
    if (!raw) return { ...DEFAULT_MUSHAF_RASM_RULES };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_MUSHAF_RASM_RULES };
    }
    return resolveMushafRasmRules(parsed as Partial<MushafRasmRulesConfig>);
  } catch {
    return { ...DEFAULT_MUSHAF_RASM_RULES };
  }
}

export function saveActiveMushafRasmRules(rules: MushafRasmRulesConfig): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(
      STORAGE_KEY_ACTIVE_MUSHAF_RASM_RULES,
      JSON.stringify(resolveMushafRasmRules(rules))
    );
  } catch {
    // ignore
  }
}

export function loadActiveSearchMode(): SearchMode | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY_ACTIVE_SEARCH_MODE);
    if (raw === 'orthographic' || raw === 'mushaf_rasm') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveSearchMode(mode: SearchMode): void {
  if (mode !== 'orthographic' && mode !== 'mushaf_rasm') return;
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY_ACTIVE_SEARCH_MODE, mode);
  } catch {
    // ignore
  }
}
