/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Central Statistical Standards Context & Provider
 * Manages active statistical profile, presets, custom user standards,
 * import/export, and persistence across all research tools.
 */

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StatisticalStandardProfile,
  StandardUnitAnalysisResult,
  StatisticalStandardsStorage
} from '../types/statisticalStandards';
import {
  BASELINE_STANDARD_PROFILE,
  getBuiltInProfiles,
  computeStatisticalProfileHash,
  validateStatisticalProfile,
  analyzeTextWithStandard,
  loadStoredStandards,
  saveStoredStandards,
  reconcileProfileCategories
} from '../utils/statisticalStandardsEngine';

export interface ProfileMutationResult {
  success: boolean;
  error?: string;
  profileId?: string;
}

interface StatisticalStandardsContextType {
  activeProfile: StatisticalStandardProfile;
  activeProfileId: string;
  allProfiles: StatisticalStandardProfile[];
  builtInProfiles: StatisticalStandardProfile[];
  customProfiles: StatisticalStandardProfile[];
  isBaselineActive: boolean;
  setActiveProfileId: (id: string) => void;
  saveCustomProfile: (profile: StatisticalStandardProfile) => ProfileMutationResult;
  deleteCustomProfile: (id: string) => void;
  cloneProfileAsCustom: (sourceProfileId: string, newName?: string) => StatisticalStandardProfile;
  updateActiveProfileRules: (updater: (prev: StatisticalStandardProfile) => StatisticalStandardProfile) => ProfileMutationResult;
  resetToBaseline: () => void;
  exportProfileAsJson: (profileId?: string) => string;
  importProfileFromJson: (jsonStr: string) => ProfileMutationResult;
  analyzeText: (text: string) => StandardUnitAnalysisResult;
}

const StatisticalStandardsContext = createContext<StatisticalStandardsContextType | null>(null);

function generateUniqueProfileId(prefix: string, existingIds: Set<string>): string {
  const timestamp = Date.now();
  let candidate = `${prefix}_${timestamp}`;
  let suffix = 1;
  while (existingIds.has(candidate)) {
    candidate = `${prefix}_${timestamp}_${suffix++}`;
  }
  return candidate;
}

function buildClonedCustomProfile(
  source: StatisticalStandardProfile,
  existingIds: Set<string>,
  newName?: string
): StatisticalStandardProfile {
  const newId = generateUniqueProfileId('custom_std', existingIds);
  const name = newName || `نسخة مخصصة من (${source.name})`;
  const now = new Date().toISOString();

  const customBase = {
    ...JSON.parse(JSON.stringify(source)),
    id: newId,
    name,
    description: `معيار بحثي مخصص مشتق من ${source.name}`,
    isBuiltIn: false,
    version: 1,
    author: 'الباحث',
    createdAt: now,
    updatedAt: now
  };

  const reconciledCategories = reconcileProfileCategories(customBase);
  return {
    ...customBase,
    categories: reconciledCategories,
    hash: computeStatisticalProfileHash({
      ...customBase,
      categories: reconciledCategories
    })
  };
}

export const StatisticalStandardsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [builtIns] = useState<StatisticalStandardProfile[]>(() => getBuiltInProfiles());
  const [customProfiles, setCustomProfiles] = useState<StatisticalStandardProfile[]>(() => {
    const stored = loadStoredStandards();
    return stored.customProfiles || [];
  });
  const [activeProfileId, setActiveProfileIdState] = useState<string>(() => {
    const stored = loadStoredStandards();
    return stored.activeProfileId || BASELINE_STANDARD_PROFILE.id;
  });

  // Live synchronous refs prevent stale closures on rapid consecutive updates
  const customProfilesRef = useRef<StatisticalStandardProfile[]>(customProfiles);
  const activeProfileIdRef = useRef<string>(activeProfileId);

  // Reconcile all profiles
  const allProfiles = useMemo(() => {
    return [...builtIns, ...customProfiles];
  }, [builtIns, customProfiles]);

  // Resolve active profile
  const activeProfile = useMemo(() => {
    const found = allProfiles.find(p => p.id === activeProfileId);
    return found || BASELINE_STANDARD_PROFILE;
  }, [allProfiles, activeProfileId]);

  const isBaselineActive = activeProfile.id === BASELINE_STANDARD_PROFILE.id;

  // Persist whenever activeProfileId or customProfiles change
  useEffect(() => {
    const storage: StatisticalStandardsStorage = {
      version: 1,
      activeProfileId,
      customProfiles
    };
    saveStoredStandards(storage);
  }, [activeProfileId, customProfiles]);

  const setActiveProfileId = useCallback((id: string) => {
    const all = [...builtIns, ...customProfilesRef.current];
    const exists = all.some(p => p.id === id);
    if (exists) {
      activeProfileIdRef.current = id;
      setActiveProfileIdState(id);
    }
  }, [builtIns]);

  const saveCustomProfile = useCallback((profile: StatisticalStandardProfile): ProfileMutationResult => {
    const reconciled: StatisticalStandardProfile = {
      ...profile,
      categories: reconcileProfileCategories(profile)
    };
    const validation = validateStatisticalProfile(reconciled);
    if (!validation.valid) {
      return { success: false, error: validation.errors.join('، ') };
    }

    const baseProfile: StatisticalStandardProfile = {
      ...reconciled,
      isBuiltIn: false,
      updatedAt: new Date().toISOString()
    };
    const updatedProfile: StatisticalStandardProfile = {
      ...baseProfile,
      hash: computeStatisticalProfileHash(baseProfile)
    };

    const prev = customProfilesRef.current;
    const idx = prev.findIndex(p => p.id === updatedProfile.id);
    const nextCustom = idx >= 0
      ? prev.map((p, i) => (i === idx ? updatedProfile : p))
      : [...prev, updatedProfile];

    customProfilesRef.current = nextCustom;
    activeProfileIdRef.current = updatedProfile.id;
    setCustomProfiles(nextCustom);
    setActiveProfileIdState(updatedProfile.id);
    return { success: true, profileId: updatedProfile.id };
  }, []);

  const deleteCustomProfile = useCallback((id: string) => {
    const nextCustom = customProfilesRef.current.filter(p => p.id !== id);
    customProfilesRef.current = nextCustom;
    setCustomProfiles(nextCustom);
    if (activeProfileIdRef.current === id) {
      activeProfileIdRef.current = BASELINE_STANDARD_PROFILE.id;
      setActiveProfileIdState(BASELINE_STANDARD_PROFILE.id);
    }
  }, []);

  const cloneProfileAsCustom = useCallback((sourceProfileId: string, newName?: string) => {
    const all = [...builtIns, ...customProfilesRef.current];
    const source = all.find(p => p.id === sourceProfileId) || BASELINE_STANDARD_PROFILE;
    const existingIds = new Set(all.map(p => p.id));
    const newProfile = buildClonedCustomProfile(source, existingIds, newName);

    const nextCustom = [...customProfilesRef.current, newProfile];
    customProfilesRef.current = nextCustom;
    activeProfileIdRef.current = newProfile.id;
    setCustomProfiles(nextCustom);
    setActiveProfileIdState(newProfile.id);
    return newProfile;
  }, [builtIns]);

  const updateActiveProfileRules = useCallback((
    updater: (prev: StatisticalStandardProfile) => StatisticalStandardProfile
  ): ProfileMutationResult => {
    const all = [...builtIns, ...customProfilesRef.current];
    const currentActive = all.find(p => p.id === activeProfileIdRef.current) || BASELINE_STANDARD_PROFILE;
    const existingIds = new Set(all.map(p => p.id));

    // If active profile is built-in, create an isolated in-memory custom candidate without mutating or committing yet
    const baseProfile: StatisticalStandardProfile = currentActive.isBuiltIn
      ? buildClonedCustomProfile(currentActive, existingIds, `تخصيص: ${currentActive.name}`)
      : JSON.parse(JSON.stringify(currentActive));

    const updated = updater(baseProfile);

    if (!updated || typeof updated !== 'object' || !Array.isArray(updated.categories) || updated.categories.length === 0) {
      const validation = validateStatisticalProfile(updated);
      return {
        success: false,
        error: validation.errors.join('، ') || 'بيانات المعيار غير صالحة'
      };
    }

    const reconciled: StatisticalStandardProfile = {
      ...updated,
      id: baseProfile.id,
      isBuiltIn: false,
      categories: reconcileProfileCategories(updated)
    };

    const validation = validateStatisticalProfile(reconciled);
    if (!validation.valid) {
      return { success: false, error: validation.errors.join('، ') };
    }

    const withMeta: StatisticalStandardProfile = {
      ...reconciled,
      updatedAt: new Date().toISOString()
    };
    const finalProfile: StatisticalStandardProfile = {
      ...withMeta,
      hash: computeStatisticalProfileHash(withMeta)
    };

    const prev = customProfilesRef.current;
    const idx = prev.findIndex(p => p.id === finalProfile.id);
    const nextCustom = idx >= 0
      ? prev.map((p, i) => (i === idx ? finalProfile : p))
      : [...prev, finalProfile];

    customProfilesRef.current = nextCustom;
    activeProfileIdRef.current = finalProfile.id;
    setCustomProfiles(nextCustom);
    setActiveProfileIdState(finalProfile.id);

    return { success: true, profileId: finalProfile.id };
  }, [builtIns]);

  const resetToBaseline = useCallback(() => {
    activeProfileIdRef.current = BASELINE_STANDARD_PROFILE.id;
    setActiveProfileIdState(BASELINE_STANDARD_PROFILE.id);
  }, []);

  const exportProfileAsJson = useCallback((profileId?: string): string => {
    const all = [...builtIns, ...customProfilesRef.current];
    const currentActive = all.find(p => p.id === activeProfileIdRef.current) || BASELINE_STANDARD_PROFILE;
    const target = profileId
      ? all.find(p => p.id === profileId) || currentActive
      : currentActive;
    return JSON.stringify(target, null, 2);
  }, [builtIns]);

  const importProfileFromJson = useCallback((jsonStr: string): ProfileMutationResult => {
    try {
      const parsed = JSON.parse(jsonStr);
      const validation = validateStatisticalProfile(parsed);
      if (!validation.valid) {
        return { success: false, error: `ملف غير صالح:\n${validation.errors.join('\n')}` };
      }

      const all = [...builtIns, ...customProfilesRef.current];
      const existingIds = new Set(all.map(p => p.id));
      const newId = generateUniqueProfileId('imported_std', existingIds);

      const importedProfile: StatisticalStandardProfile = {
        ...parsed,
        id: newId,
        isBuiltIn: false,
        updatedAt: new Date().toISOString(),
        hash: computeStatisticalProfileHash(parsed)
      };

      const nextCustom = [...customProfilesRef.current, importedProfile];
      customProfilesRef.current = nextCustom;
      activeProfileIdRef.current = importedProfile.id;
      setCustomProfiles(nextCustom);
      setActiveProfileIdState(importedProfile.id);
      return { success: true, profileId: importedProfile.id };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ غير معروف في قراءة JSON';
      return { success: false, error: `فشل قراءة بنية JSON: ${msg}` };
    }
  }, [builtIns]);

  const analyzeText = useCallback((text: string): StandardUnitAnalysisResult => {
    return analyzeTextWithStandard(text, activeProfile);
  }, [activeProfile]);

  const contextValue = useMemo(() => ({
    activeProfile,
    activeProfileId,
    allProfiles,
    builtInProfiles: builtIns,
    customProfiles,
    isBaselineActive,
    setActiveProfileId,
    saveCustomProfile,
    deleteCustomProfile,
    cloneProfileAsCustom,
    updateActiveProfileRules,
    resetToBaseline,
    exportProfileAsJson,
    importProfileFromJson,
    analyzeText
  }), [
    activeProfile,
    activeProfileId,
    allProfiles,
    builtIns,
    customProfiles,
    isBaselineActive,
    setActiveProfileId,
    saveCustomProfile,
    deleteCustomProfile,
    cloneProfileAsCustom,
    updateActiveProfileRules,
    resetToBaseline,
    exportProfileAsJson,
    importProfileFromJson,
    analyzeText
  ]);

  return (
    <StatisticalStandardsContext.Provider value={contextValue}>
      {children}
    </StatisticalStandardsContext.Provider>
  );
};

export function useStatisticalStandards(): StatisticalStandardsContextType {
  const context = useContext(StatisticalStandardsContext);
  if (!context) {
    throw new Error('useStatisticalStandards must be used within a StatisticalStandardsProvider');
  }
  return context;
}

export function useSafeStatisticalStandards(): StatisticalStandardsContextType | null {
  return useContext(StatisticalStandardsContext);
}
