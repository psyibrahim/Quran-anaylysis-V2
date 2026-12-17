import {
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  cloneHamzaConfig,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  deleteCustomOrthographicPreset,
  loadActiveMushafRasmRules,
  loadActiveOrthographicRules,
  loadActiveSearchMode,
  loadOrthographicPresets,
  MushafRasmRulesConfig,
  OrthographicPreset,
  OrthographicRulesConfig,
  resolveOrthographicRules,
  saveActiveMushafRasmRules,
  saveActiveOrthographicRules,
  saveActiveSearchMode,
  saveCustomOrthographicPreset,
  SearchMode,
  STORAGE_KEY_ACTIVE_SEARCH_MODE,
} from '../search';

export interface UnifiedSearchSnapshot {
  searchMode: SearchMode;
  orthographicRules: OrthographicRulesConfig;
  mushafRasmRules: MushafRasmRulesConfig;
  presets: OrthographicPreset[];
}

type Listener = () => void;

const STORAGE_KEYS_TO_SYNC = new Set<string>([
  STORAGE_KEY_ACTIVE_SEARCH_MODE,
  'surah_lab_active_orthographic_rules_v1',
  'surah_lab_active_mushaf_rasm_rules_v1',
  'surah_lab_orthographic_presets_v1',
]);

let snapshot: UnifiedSearchSnapshot | null = null;
const listeners = new Set<Listener>();
let storageListenerAttached = false;

function emitChange(): void {
  for (const listener of Array.from(listeners)) {
    listener();
  }
}

function resolveModeOrDefault(candidate?: SearchMode | null): SearchMode {
  return candidate === 'mushaf_rasm' ? 'mushaf_rasm' : 'orthographic';
}

function handleStorageEvent(event: StorageEvent): void {
  if (event.key !== null && !STORAGE_KEYS_TO_SYNC.has(event.key)) {
    return;
  }

  const current = snapshot;
  if (!current) return;

  const shouldReloadAll = event.key === null;
  const nextSearchMode =
    shouldReloadAll || event.key === STORAGE_KEY_ACTIVE_SEARCH_MODE
      ? loadActiveSearchMode() ?? 'orthographic'
      : current.searchMode;
  const nextOrthographicRules =
    shouldReloadAll || event.key === 'surah_lab_active_orthographic_rules_v1'
      ? loadActiveOrthographicRules()
      : current.orthographicRules;
  const nextMushafRasmRules =
    shouldReloadAll || event.key === 'surah_lab_active_mushaf_rasm_rules_v1'
      ? loadActiveMushafRasmRules()
      : current.mushafRasmRules;
  const nextPresets =
    shouldReloadAll || event.key === 'surah_lab_orthographic_presets_v1'
      ? loadOrthographicPresets()
      : current.presets;

  snapshot = {
    searchMode: nextSearchMode,
    orthographicRules: nextOrthographicRules,
    mushafRasmRules: nextMushafRasmRules,
    presets: nextPresets,
  };
  emitChange();
}

function attachStorageListenerOnce(): void {
  if (storageListenerAttached) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return;
  }
  window.addEventListener('storage', handleStorageEvent);
  storageListenerAttached = true;
}

function detachStorageListener(): void {
  if (!storageListenerAttached) return;
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
    window.removeEventListener('storage', handleStorageEvent);
  }
  storageListenerAttached = false;
}

export function initializeUnifiedSearchStore(
  initialMode: SearchMode = 'orthographic'
): UnifiedSearchSnapshot {
  if (snapshot !== null) {
    return snapshot;
  }

  const persistedMode = loadActiveSearchMode();
  const searchMode = persistedMode ?? resolveModeOrDefault(initialMode);

  snapshot = {
    searchMode,
    orthographicRules: loadActiveOrthographicRules(),
    mushafRasmRules: loadActiveMushafRasmRules(),
    presets: loadOrthographicPresets(),
  };

  attachStorageListenerOnce();
  return snapshot;
}

export function getSnapshot(): UnifiedSearchSnapshot {
  return initializeUnifiedSearchStore();
}

export function subscribe(listener: Listener): () => void {
  initializeUnifiedSearchStore();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setSearchMode(
  next: SearchMode | ((prev: SearchMode) => SearchMode)
): void {
  const current = initializeUnifiedSearchStore();
  const candidate = typeof next === 'function' ? next(current.searchMode) : next;
  const resolved = resolveModeOrDefault(candidate);
  saveActiveSearchMode(resolved);
  if (resolved === current.searchMode) {
    return;
  }
  snapshot = {
    ...current,
    searchMode: resolved,
  };
  emitChange();
}

export function updateRule<K extends keyof OrthographicRulesConfig>(
  key: K,
  value: OrthographicRulesConfig[K]
): void {
  const current = initializeUnifiedSearchStore();
  const nextRules = resolveOrthographicRules({
    ...current.orthographicRules,
    [key]: value,
  });
  saveActiveOrthographicRules(nextRules);
  snapshot = {
    ...current,
    orthographicRules: nextRules,
  };
  emitChange();
}

export function updateMushafRasmRule<K extends keyof MushafRasmRulesConfig>(
  key: K,
  value: MushafRasmRulesConfig[K]
): void {
  const current = initializeUnifiedSearchStore();
  const nextRules: MushafRasmRulesConfig = {
    ...current.mushafRasmRules,
    [key]: value,
  };
  saveActiveMushafRasmRules(nextRules);
  snapshot = {
    ...current,
    mushafRasmRules: nextRules,
  };
  emitChange();
}

export function applyPreset(preset: OrthographicPreset): void {
  const current = initializeUnifiedSearchStore();
  const nextRules = resolveOrthographicRules({
    ...preset.rules,
    hamzaConfig: preset.rules.hamzaConfig
      ? cloneHamzaConfig(preset.rules.hamzaConfig)
      : undefined,
  });
  saveActiveOrthographicRules(nextRules);
  snapshot = {
    ...current,
    orthographicRules: nextRules,
  };
  emitChange();
}

export function savePreset(name: string): OrthographicPreset[] {
  const current = initializeUnifiedSearchStore();
  const updated = saveCustomOrthographicPreset(name, current.orthographicRules);
  snapshot = {
    ...current,
    presets: updated,
  };
  emitChange();
  return updated;
}

export function deletePreset(id: string): OrthographicPreset[] {
  const current = initializeUnifiedSearchStore();
  const updated = deleteCustomOrthographicPreset(id);
  snapshot = {
    ...current,
    presets: updated,
  };
  emitChange();
  return updated;
}

export function resetDefaultRules(): void {
  const current = initializeUnifiedSearchStore();
  const nextRules = resolveOrthographicRules(DEFAULT_ORTHOGRAPHIC_RULES);
  saveActiveOrthographicRules(nextRules);
  const nextPresets =
    current.presets.length === 0 ? [...BUILTIN_ORTHOGRAPHIC_PRESETS] : current.presets;
  snapshot = {
    ...current,
    orthographicRules: nextRules,
    presets: nextPresets,
  };
  emitChange();
}

export function resetDefaultMushafRasmRules(): void {
  const current = initializeUnifiedSearchStore();
  const nextRules = { ...DEFAULT_MUSHAF_RASM_RULES };
  saveActiveMushafRasmRules(nextRules);
  snapshot = {
    ...current,
    mushafRasmRules: nextRules,
  };
  emitChange();
}

export function __resetUnifiedSearchStoreForTests(options?: {
  clearStorage?: boolean;
}): void {
  detachStorageListener();
  listeners.clear();
  snapshot = null;

  if (options?.clearStorage) {
    try {
      const storage =
        typeof window !== 'undefined' && window.localStorage
          ? window.localStorage
          : null;
      if (storage) {
        for (const key of STORAGE_KEYS_TO_SYNC) {
          storage.removeItem(key);
        }
      }
    } catch {
      // ignore
    }
  }
}

export const unifiedSearchStore = {
  initialize: initializeUnifiedSearchStore,
  getSnapshot,
  subscribe,
  setSearchMode,
  updateRule,
  updateMushafRasmRule,
  applyPreset,
  savePreset,
  deletePreset,
  resetDefaultRules,
  resetDefaultMushafRasmRules,
  __resetForTests: __resetUnifiedSearchStoreForTests,
};
