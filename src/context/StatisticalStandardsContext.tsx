/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Central Statistical Standards Context & Provider
 * Manages active statistical profile, presets, custom user standards,
 * import/export, and persistence across all research tools.
 */

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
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

interface StatisticalStandardsContextType {
  activeProfile: StatisticalStandardProfile;
  activeProfileId: string;
  allProfiles: StatisticalStandardProfile[];
  builtInProfiles: StatisticalStandardProfile[];
  customProfiles: StatisticalStandardProfile[];
  isBaselineActive: boolean;
  setActiveProfileId: (id: string) => void;
  saveCustomProfile: (profile: StatisticalStandardProfile) => { success: boolean; error?: string };
  deleteCustomProfile: (id: string) => void;
  cloneProfileAsCustom: (sourceProfileId: string, newName?: string) => StatisticalStandardProfile;
  updateActiveProfileRules: (updater: (prev: StatisticalStandardProfile) => StatisticalStandardProfile) => void;
  resetToBaseline: () => void;
  exportProfileAsJson: (profileId?: string) => string;
  importProfileFromJson: (jsonStr: string) => { success: boolean; error?: string; profileId?: string };
  analyzeText: (text: string) => StandardUnitAnalysisResult;
}

const StatisticalStandardsContext = createContext<StatisticalStandardsContextType | null>(null);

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
    const exists = allProfiles.some(p => p.id === id);
    if (exists) {
      setActiveProfileIdState(id);
    }
  }, [allProfiles]);

  const saveCustomProfile = useCallback((profile: StatisticalStandardProfile) => {
    const reconciled: StatisticalStandardProfile = {
      ...profile,
      categories: reconcileProfileCategories(profile)
    };
    const validation = validateStatisticalProfile(reconciled);
    if (!validation.valid) {
      return { success: false, error: validation.errors.join('، ') };
    }

    const updatedProfile: StatisticalStandardProfile = {
      ...reconciled,
      isBuiltIn: false,
      updatedAt: new Date().toISOString(),
      hash: computeStatisticalProfileHash(reconciled)
    };

    setCustomProfiles(prev => {
      const idx = prev.findIndex(p => p.id === updatedProfile.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = updatedProfile;
        return next;
      }
      return [...prev, updatedProfile];
    });

    setActiveProfileIdState(updatedProfile.id);
    return { success: true };
  }, []);

  const deleteCustomProfile = useCallback((id: string) => {
    setCustomProfiles(prev => prev.filter(p => p.id !== id));
    if (activeProfileId === id) {
      setActiveProfileIdState(BASELINE_STANDARD_PROFILE.id);
    }
  }, [activeProfileId]);

  const cloneProfileAsCustom = useCallback((sourceProfileId: string, newName?: string) => {
    const source = allProfiles.find(p => p.id === sourceProfileId) || BASELINE_STANDARD_PROFILE;
    const timestamp = Date.now();
    const newId = `custom_std_${timestamp}`;
    const name = newName || `نسخة مخصصة من (${source.name})`;

    const customBase = {
      ...JSON.parse(JSON.stringify(source)),
      id: newId,
      name,
      description: `معيار بحثي مخصص مشتق من ${source.name}`,
      isBuiltIn: false,
      version: 1,
      author: 'الباحث',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const reconciledCategories = reconcileProfileCategories(customBase);
    const newProfile: StatisticalStandardProfile = {
      ...customBase,
      categories: reconciledCategories,
      hash: computeStatisticalProfileHash({
        ...customBase,
        categories: reconciledCategories
      })
    };

    setCustomProfiles(prev => [...prev, newProfile]);
    setActiveProfileIdState(newId);
    return newProfile;
  }, [allProfiles]);

  const updateActiveProfileRules = useCallback((
    updater: (prev: StatisticalStandardProfile) => StatisticalStandardProfile
  ) => {
    // If active profile is built-in, clone it first to preserve immutability
    if (activeProfile.isBuiltIn) {
      const cloned = cloneProfileAsCustom(activeProfile.id, `تخصيص: ${activeProfile.name}`);
      const updated = updater(cloned);
      const reconciledCategories = reconcileProfileCategories(updated);
      const withHash: StatisticalStandardProfile = {
        ...updated,
        categories: reconciledCategories,
        updatedAt: new Date().toISOString(),
        hash: computeStatisticalProfileHash({
          ...updated,
          categories: reconciledCategories
        })
      };
      saveCustomProfile(withHash);
    } else {
      const updated = updater(activeProfile);
      const reconciledCategories = reconcileProfileCategories(updated);
      const withHash: StatisticalStandardProfile = {
        ...updated,
        categories: reconciledCategories,
        updatedAt: new Date().toISOString(),
        hash: computeStatisticalProfileHash({
          ...updated,
          categories: reconciledCategories
        })
      };
      saveCustomProfile(withHash);
    }
  }, [activeProfile, cloneProfileAsCustom, saveCustomProfile]);

  const resetToBaseline = useCallback(() => {
    setActiveProfileIdState(BASELINE_STANDARD_PROFILE.id);
  }, []);

  const exportProfileAsJson = useCallback((profileId?: string): string => {
    const target = profileId 
      ? allProfiles.find(p => p.id === profileId) || activeProfile
      : activeProfile;
    return JSON.stringify(target, null, 2);
  }, [allProfiles, activeProfile]);

  const importProfileFromJson = useCallback((jsonStr: string): { success: boolean; error?: string; profileId?: string } => {
    try {
      const parsed = JSON.parse(jsonStr);
      const validation = validateStatisticalProfile(parsed);
      if (!validation.valid) {
        return { success: false, error: `ملف غير صالح:\n${validation.errors.join('\n')}` };
      }

      const importedProfile: StatisticalStandardProfile = {
        ...parsed,
        id: `imported_std_${Date.now()}`,
        isBuiltIn: false,
        updatedAt: new Date().toISOString(),
        hash: computeStatisticalProfileHash(parsed)
      };

      setCustomProfiles(prev => [...prev, importedProfile]);
      setActiveProfileIdState(importedProfile.id);
      return { success: true, profileId: importedProfile.id };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ غير معروف في قراءة JSON';
      return { success: false, error: `فشل قراءة بنية JSON: ${msg}` };
    }
  }, []);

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
