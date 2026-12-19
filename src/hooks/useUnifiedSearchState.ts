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
import { useSafeStatisticalStandards } from '../context/StatisticalStandardsContext';

export function useUnifiedSearchState(initialMode: SearchMode = 'orthographic') {
  initializeUnifiedSearchStore(initialMode);

  const snapshot = useSyncExternalStore(
    unifiedSearchStore.subscribe,
    unifiedSearchStore.getSnapshot,
    unifiedSearchStore.getSnapshot
  );
  const standards = useSafeStatisticalStandards();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isRasmSettingsOpen, setIsRasmSettingsOpen] = useState(false);

  const { searchMode, orthographicRules, mushafRasmRules, presets } = snapshot;

  const dotlessSyncKey = standards
    ? `${standards.dotlessSearchPrefs.searchDotsMode}:${standards.dotlessSearchPrefs.searchDotsMode === 'dotless' ? standards.activeProfile.hash : ''}:${standards.dotlessSearchPrefs.dotlessMatchMode}:${standards.dotlessSearchPrefs.daggerAlifMode}`
    : 'none';

  // Refresh object identity only when the active dotless search mode/options change so
  // every lab/modal memoizing on orthographicRules or mushafRasmRules updates immediately.
  const effectiveOrthographicRules = useMemo(
    () => (dotlessSyncKey === 'none' ? orthographicRules : { ...orthographicRules }),
    [orthographicRules, dotlessSyncKey]
  );

  const effectiveMushafRasmRules = useMemo(
    () => (dotlessSyncKey === 'none' ? mushafRasmRules : { ...mushafRasmRules }),
    [mushafRasmRules, dotlessSyncKey]
  );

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
    orthographicRules: effectiveOrthographicRules,
    mushafRasmRules: effectiveMushafRasmRules,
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
