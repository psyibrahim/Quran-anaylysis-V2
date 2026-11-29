import { useState, useCallback, useMemo } from 'react';
import {
  BUILTIN_ORTHOGRAPHIC_PRESETS,
  cloneHamzaConfig,
  DEFAULT_MUSHAF_RASM_RULES,
  DEFAULT_ORTHOGRAPHIC_RULES,
  deleteCustomOrthographicPreset,
  loadActiveMushafRasmRules,
  loadActiveOrthographicRules,
  loadOrthographicPresets,
  MushafRasmRulesConfig,
  OrthographicPreset,
  OrthographicRulesConfig,
  resolveOrthographicRules,
  saveActiveMushafRasmRules,
  saveActiveOrthographicRules,
  saveCustomOrthographicPreset,
  SearchMode,
  serializeMushafRasmRulesSignature,
  serializeRulesSignature,
} from '../search';

export function useUnifiedSearchState(initialMode: SearchMode = 'orthographic') {
  const [searchMode, setSearchMode] = useState<SearchMode>(initialMode);
  const [orthographicRules, setOrthographicRules] = useState<OrthographicRulesConfig>(() =>
    loadActiveOrthographicRules()
  );
  const [mushafRasmRules, setMushafRasmRules] = useState<MushafRasmRulesConfig>(() =>
    loadActiveMushafRasmRules()
  );
  const [presets, setPresets] = useState<OrthographicPreset[]>(() =>
    loadOrthographicPresets()
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isRasmSettingsOpen, setIsRasmSettingsOpen] = useState<boolean>(false);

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

  const updateRule = useCallback(
    <K extends keyof OrthographicRulesConfig>(
      key: K,
      value: OrthographicRulesConfig[K]
    ) => {
      setOrthographicRules(prev => {
        const next = resolveOrthographicRules({ ...prev, [key]: value });
        saveActiveOrthographicRules(next);
        return next;
      });
    },
    []
  );

  const updateMushafRasmRule = useCallback(
    <K extends keyof MushafRasmRulesConfig>(
      key: K,
      value: MushafRasmRulesConfig[K]
    ) => {
      setMushafRasmRules(prev => {
        const next = { ...prev, [key]: value };
        saveActiveMushafRasmRules(next);
        return next;
      });
    },
    []
  );

  const applyPreset = useCallback((preset: OrthographicPreset) => {
    const next = resolveOrthographicRules({
      ...preset.rules,
      hamzaConfig: preset.rules.hamzaConfig
        ? cloneHamzaConfig(preset.rules.hamzaConfig)
        : undefined,
    });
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
    const next = resolveOrthographicRules(DEFAULT_ORTHOGRAPHIC_RULES);
    setOrthographicRules(next);
    saveActiveOrthographicRules(next);
    if (presets.length === 0) {
      setPresets([...BUILTIN_ORTHOGRAPHIC_PRESETS]);
    }
  }, [presets.length]);

  const resetDefaultMushafRasmRules = useCallback(() => {
    const next = { ...DEFAULT_MUSHAF_RASM_RULES };
    setMushafRasmRules(next);
    saveActiveMushafRasmRules(next);
  }, []);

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
