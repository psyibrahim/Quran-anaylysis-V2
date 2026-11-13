import { useState, useCallback, useMemo } from 'react';
import {
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  DEFAULT_ORTHOGRAPHIC_RULES,
  deleteCustomOrthographicPreset,
  loadActiveOrthographicRules,
  loadOrthographicPresets,
  OrthographicPreset,
  OrthographicRulesConfig,
  saveActiveOrthographicRules,
  saveCustomOrthographicPreset,
  SearchMode,
  serializeRulesSignature,
} from '../search';

export function useUnifiedSearchState(initialMode: SearchMode = 'orthographic') {
  const [searchMode, setSearchMode] = useState<SearchMode>(initialMode);
  const [rasmSensitiveToHarakat, setRasmSensitiveToHarakat] = useState<boolean>(false);
  const [orthographicRules, setOrthographicRules] = useState<OrthographicRulesConfig>(() =>
    loadActiveOrthographicRules()
  );
  const [presets, setPresets] = useState<OrthographicPreset[]>(() =>
    loadOrthographicPresets()
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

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

  const updateRule = useCallback(
    <K extends keyof OrthographicRulesConfig>(
      key: K,
      value: OrthographicRulesConfig[K]
    ) => {
      setOrthographicRules(prev => {
        const next = { ...prev, [key]: value };
        saveActiveOrthographicRules(next);
        return next;
      });
    },
    []
  );

  const applyPreset = useCallback((preset: OrthographicPreset) => {
    const next = { ...preset.rules };
    setOrthographicRules(next);
    saveActiveOrthographicRules(next);
  }, []);

  const savePreset = useCallback(
    (name: string) => {
      const updated = saveCustomOrthographicPreset(name, orthographicRules);
      setPresets(updated);
      return updated;
    },
    [orthographicRules]
  );

  const deletePreset = useCallback((id: string) => {
    const updated = deleteCustomOrthographicPreset(id);
    setPresets(updated);
    return updated;
  }, []);

  const resetDefaultRules = useCallback(() => {
    const next = { ...DEFAULT_ORTHOGRAPHIC_RULES };
    setOrthographicRules(next);
    saveActiveOrthographicRules(next);
    if (presets.length === 0) {
      setPresets([...BUILTIN_ORTHOGRAPHIC_PRESETS]);
    }
  }, [presets.length]);

  return {
    searchMode,
    setSearchMode,
    rasmSensitiveToHarakat,
    setRasmSensitiveToHarakat,
    orthographicRules,
    presets,
    activePresetId,
    isCustomModified,
    isSettingsOpen,
    setIsSettingsOpen,
    updateRule,
    applyPreset,
    savePreset,
    deletePreset,
    resetDefaultRules,
  };
}
