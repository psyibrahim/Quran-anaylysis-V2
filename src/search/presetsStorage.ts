/**
 * Orthographic Search Rules Presets & Local Persistence
 */

import {
  MushafRasmRulesConfig,
  OrthographicPreset,
  OrthographicRulesConfig,
} from './types';

export const DEFAULT_ORTHOGRAPHIC_RULES: OrthographicRulesConfig = {
  unifyAlef: true,
  unifyHamzaSeats: false,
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
};

export const BUILTIN_ORTHOGRAPHIC_PRESETS: OrthographicPreset[] = [
  {
    id: 'builtin_balanced',
    name: 'إملائي قياسي متوازن',
    isBuiltIn: true,
    rules: { ...DEFAULT_ORTHOGRAPHIC_RULES },
    createdAt: 0,
  },
  {
    id: 'builtin_hafs_warsh_compat',
    name: 'توافق حفص وورش (مع توحيد الهمز)',
    isBuiltIn: true,
    rules: {
      ...DEFAULT_ORTHOGRAPHIC_RULES,
      unifyHamzaSeats: true,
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
    },
    createdAt: 0,
  },
];

const STORAGE_KEY_PRESETS = 'surah_lab_orthographic_presets_v1';
const STORAGE_KEY_ACTIVE_RULES = 'surah_lab_active_orthographic_rules_v1';
const STORAGE_KEY_ACTIVE_MUSHAF_RASM_RULES = 'surah_lab_active_mushaf_rasm_rules_v1';

export function resolveOrthographicRules(
  partial?: Partial<OrthographicRulesConfig>
): OrthographicRulesConfig {
  const safePartial =
    partial && typeof partial === 'object' && !Array.isArray(partial)
      ? partial
      : undefined;
  return {
    unifyAlef: Boolean(safePartial?.unifyAlef ?? DEFAULT_ORTHOGRAPHIC_RULES.unifyAlef),
    unifyHamzaSeats: Boolean(
      safePartial?.unifyHamzaSeats ?? DEFAULT_ORTHOGRAPHIC_RULES.unifyHamzaSeats
    ),
    unifyTaaMarbutaAndHaa: Boolean(
      safePartial?.unifyTaaMarbutaAndHaa ??
        DEFAULT_ORTHOGRAPHIC_RULES.unifyTaaMarbutaAndHaa
    ),
    unifyAlifMaqsuraAndYaa: Boolean(
      safePartial?.unifyAlifMaqsuraAndYaa ??
        DEFAULT_ORTHOGRAPHIC_RULES.unifyAlifMaqsuraAndYaa
    ),
    ignoreDiacriticsAndMarks: Boolean(
      safePartial?.ignoreDiacriticsAndMarks ??
        DEFAULT_ORTHOGRAPHIC_RULES.ignoreDiacriticsAndMarks
    ),
    matchScope:
      safePartial?.matchScope === 'whole_word' ? 'whole_word' : 'partial',
  };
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
  };
}

export function serializeRulesSignature(rules: OrthographicRulesConfig): string {
  return [
    rules.unifyAlef ? 'A1' : 'A0',
    rules.unifyHamzaSeats ? 'H1' : 'H0',
    rules.unifyTaaMarbutaAndHaa ? 'T1' : 'T0',
    rules.unifyAlifMaqsuraAndYaa ? 'Y1' : 'Y0',
    rules.ignoreDiacriticsAndMarks ? 'D1' : 'D0',
    rules.matchScope === 'whole_word' ? 'W' : 'P',
  ].join('|');
}

export function serializeMushafRasmRulesSignature(rules: MushafRasmRulesConfig): string {
  return [
    rules.unifyAlef ? 'RA1' : 'RA0',
    rules.unifyHamzaSeats ? 'RH1' : 'RH0',
    rules.unifyAlifMaqsuraWithAlef ? 'RM1' : 'RM0',
    rules.unifyTaaMaftuhaAndMarbuta ? 'RT1' : 'RT0',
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
    const custom = parsed.filter(p => p && !p.isBuiltIn && p.id && p.name && p.rules);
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
  if (!storage) return { ...DEFAULT_ORTHOGRAPHIC_RULES };
  try {
    const raw = storage.getItem(STORAGE_KEY_ACTIVE_RULES);
    if (!raw) return { ...DEFAULT_ORTHOGRAPHIC_RULES };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_ORTHOGRAPHIC_RULES };
    }
    return resolveOrthographicRules(parsed as Partial<OrthographicRulesConfig>);
  } catch {
    return { ...DEFAULT_ORTHOGRAPHIC_RULES };
  }
}

export function saveActiveOrthographicRules(rules: OrthographicRulesConfig): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY_ACTIVE_RULES, JSON.stringify(resolveOrthographicRules(rules)));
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
