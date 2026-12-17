import { useState, useMemo, useSyncExternalStore } from 'react';
import {
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  SearchMode,
  serializeMushafRasmRulesSignature,
  serializeRulesSignature,
} from '../search';
import {
  applyPreset,
  deletePreset,
  initializeUnifiedSearchStore,
  resetDefaultMushafRasmRules,
  resetDefaultRules,
  savePreset,
  setSearchMode,
  unifiedSearchStore,
  updateMushafRasmRule,
  updateRule,
} from './unifiedSearchStore';

export function useUnifiedSearchState(initialMode: SearchMode = 'orthographic') {
  initializeUnifiedSearchStore(initialMode);

  const snapshot = useSyncExternalStore(
    unifiedSearchStore.subscribe,
    unifiedSearchStore.getSnapshot,
    unifiedSearchStore.getSnapshot
  );

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isRasmSettingsOpen, setIsRasmSettingsOpen] = useState(false);

  const { searchMode, orthographicRules, mushafRasmRules, presets } = snapshot;

  const activeSignature = useMemo(
    () => serializeRulesSignature(orthographicRules),
    [orthographicRules]
  );

  const activePresetId = useMemo(() => {
    const matched = presets.find(
      p => serializeRulesSignature(p.rules) === activeSignature
    );
    return matched?.id ?? null;
  }, [presets, activeSignature]);

  const isCustomModified = useMemo(
    () => activeSignature !== serializeRulesSignature(DEFAULT_ORTHOGRAPHIC_RULES),
    [activeSignature]
  );

  const isRasmCustomModified = useMemo(
    () =>
      serializeMushafRasmRulesSignature(mushafRasmRules) !==
      serializeMushafRasmRulesSignature(DEFAULT_MUSHAF_RASM_RULES),
    [mushafRasmRules]
  );

  return {
    searchMode,
    setSearchMode,
    orthographicRules,
    mushafRasmRules,
    presets,
    activePresetId,
    isCustomModified,
    isRasmCustomModified,
    isSettingsOpen,
    setIsSettingsOpen,
    isRasmSettingsOpen,
    setIsRasmSettingsOpen,
    updateRule,
    updateMushafRasmRule,
    applyPreset,
    savePreset,
    deletePreset,
    resetDefaultRules,
    resetDefaultMushafRasmRules,
  };
}
