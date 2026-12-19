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
  reconcileProfileCategories,
  isExplicitUserCustomProfile,
  isLegacyOrAutoCustomProfile,
  isLaamAlifRuleEnabled,
  withLaamAlifRuleEnabled
} from '../utils/statisticalStandardsEngine';
import { isDotlessCategoriesStandardActive } from '../utils/dotlessDisplay';
import {
  loadStandardsLabSearchPreferences,
  saveStandardsLabSearchPreferences,
  StandardsDaggerAlifMode,
  StandardsDotlessMatchMode,
  StandardsLabSearchPreferences,
  StandardsSearchDotsMode,
} from '../utils/standardsSearchEngine';
import { setGlobalDotlessSearchConfig } from '../search/searchEngine';

export interface ProfileMutationResult {
  success: boolean;
  error?: string;
  profileId?: string;
}

export interface CreateCustomProfileInput {
  name: string;
  description?: string;
  sourceProfileId?: string;
  sourceProfile?: StatisticalStandardProfile;
  activate?: boolean;
}

interface StatisticalStandardsContextType {
  activeProfile: StatisticalStandardProfile;
  activeProfileId: string;
  allProfiles: StatisticalStandardProfile[];
  builtInProfiles: StatisticalStandardProfile[];
  customProfiles: StatisticalStandardProfile[];
  explicitCustomProfiles: StatisticalStandardProfile[];
  legacyCustomProfiles: StatisticalStandardProfile[];
  workingDrafts: Record<string, StatisticalStandardProfile>;
  hasActiveWorkingDraft: boolean;
  isBaselineActive: boolean;
  isLaamAlifEnabled: boolean;
  isDotlessSearchActive: boolean;
  dotlessSearchPrefs: StandardsLabSearchPreferences;
  setActiveProfileId: (id: string) => void;
  setSearchDotsMode: (mode: StandardsSearchDotsMode) => void;
  setDotlessMatchMode: (mode: StandardsDotlessMatchMode) => void;
  setDaggerAlifMode: (mode: StandardsDaggerAlifMode) => void;
  toggleLaamAlif: (nextEnabled?: boolean) => ProfileMutationResult;
  createCustomProfile: (input: CreateCustomProfileInput) => ProfileMutationResult;
  renameCustomProfile: (id: string, newName: string, newDescription?: string) => ProfileMutationResult;
  adoptLegacyProfile: (id: string, newName: string) => ProfileMutationResult;
  saveCustomProfile: (profile: StatisticalStandardProfile) => ProfileMutationResult;
  deleteCustomProfile: (id: string) => ProfileMutationResult;
  cloneProfileAsCustom: (sourceProfileId: string, newName?: string) => StatisticalStandardProfile;
  updateActiveProfileRules: (updater: (prev: StatisticalStandardProfile) => StatisticalStandardProfile) => ProfileMutationResult;
  resetWorkingDraft: (builtInId?: string) => void;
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

function buildNamedCustomProfile(
  source: StatisticalStandardProfile,
  existingIds: Set<string>,
  userProvidedName: string,
  customDescription?: string
): StatisticalStandardProfile {
  const newId = generateUniqueProfileId('custom_std', existingIds);
  const trimmedName = userProvidedName.trim();
  const now = new Date().toISOString();

  const cloned = JSON.parse(JSON.stringify(source)) as StatisticalStandardProfile;
  const customBase: StatisticalStandardProfile = {
    ...cloned,
    id: newId,
    name: trimmedName,
    description:
      customDescription !== undefined && customDescription.trim().length > 0
        ? customDescription.trim()
        : `معيار مخصص مبدؤه من «${source.name}»`,
    isBuiltIn: false,
    creationOrigin: 'user_created',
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
  const builtInIds = useMemo(() => new Set(builtIns.map(b => b.id)), [builtIns]);

  const initialStorage = useMemo(() => loadStoredStandards(), []);
  const [customProfiles, setCustomProfiles] = useState<StatisticalStandardProfile[]>(
    () => initialStorage.customProfiles || []
  );
  const [workingDrafts, setWorkingDrafts] = useState<Record<string, StatisticalStandardProfile>>(
    () => initialStorage.workingDrafts || {}
  );
  const [activeProfileId, setActiveProfileIdState] = useState<string>(
    () => initialStorage.activeProfileId || BASELINE_STANDARD_PROFILE.id
  );
  const [dotlessSearchPrefs, setDotlessSearchPrefs] = useState<StandardsLabSearchPreferences>(
    () => loadStandardsLabSearchPreferences()
  );

  // Live synchronous refs prevent stale closures on rapid consecutive updates
  const customProfilesRef = useRef<StatisticalStandardProfile[]>(customProfiles);
  const workingDraftsRef = useRef<Record<string, StatisticalStandardProfile>>(workingDrafts);
  const activeProfileIdRef = useRef<string>(activeProfileId);
  const dotlessSearchPrefsRef = useRef<StandardsLabSearchPreferences>(dotlessSearchPrefs);

  const explicitCustomProfiles = useMemo(
    () => customProfiles.filter(isExplicitUserCustomProfile),
    [customProfiles]
  );

  const legacyCustomProfiles = useMemo(
    () => customProfiles.filter(isLegacyOrAutoCustomProfile),
    [customProfiles]
  );

  // All known profiles (built-ins + stored custom records)
  const allProfiles = useMemo(() => {
    return [...builtIns, ...customProfiles];
  }, [builtIns, customProfiles]);

  // Resolve active profile (applying any unsaved/working draft rules for active built-in base)
  const activeProfile = useMemo(() => {
    if (builtInIds.has(activeProfileId)) {
      if (workingDrafts[activeProfileId]) {
        return workingDrafts[activeProfileId];
      }
      return builtIns.find(b => b.id === activeProfileId) || BASELINE_STANDARD_PROFILE;
    }
    const foundCustom = customProfiles.find(p => p.id === activeProfileId);
    return foundCustom || BASELINE_STANDARD_PROFILE;
  }, [builtIns, builtInIds, customProfiles, workingDrafts, activeProfileId]);

  const hasActiveWorkingDraft = useMemo(
    () => builtInIds.has(activeProfileId) && Boolean(workingDrafts[activeProfileId]),
    [builtInIds, activeProfileId, workingDrafts]
  );

  const isBaselineActive =
    activeProfile.id === BASELINE_STANDARD_PROFILE.id &&
    activeProfile.hash === BASELINE_STANDARD_PROFILE.hash;

  const isLaamAlifEnabled = useMemo(
    () => isLaamAlifRuleEnabled(activeProfile),
    [activeProfile]
  );

  const isDotlessSearchActive = useMemo(
    () => isDotlessCategoriesStandardActive(activeProfile),
    [activeProfile]
  );

  const syncGlobalDotlessForProfile = useCallback(
    (profileId: string, prefs: StandardsLabSearchPreferences = dotlessSearchPrefsRef.current) => {
      const targetProfile =
        (builtInIds.has(profileId) && workingDraftsRef.current[profileId]) ||
        builtIns.find(b => b.id === profileId) ||
        customProfilesRef.current.find(p => p.id === profileId) ||
        BASELINE_STANDARD_PROFILE;
      const targetIsDotless = isDotlessCategoriesStandardActive(targetProfile);
      setGlobalDotlessSearchConfig({
        enabled: prefs.searchDotsMode === 'dotless',
        dotlessMatchMode: targetIsDotless ? prefs.dotlessMatchMode : 'reader_dotless',
        daggerAlifMode: targetIsDotless ? prefs.daggerAlifMode : 'as_alif',
        standaloneHamzaMode: 'distinct',
        activeProfile: targetProfile,
      });
    },
    [builtIns, builtInIds]
  );

  // Keep Central Search synced with the active statistical standard & dotless prefs app-wide
  useEffect(() => {
    setGlobalDotlessSearchConfig({
      enabled: dotlessSearchPrefs.searchDotsMode === 'dotless',
      dotlessMatchMode: isDotlessSearchActive
        ? dotlessSearchPrefs.dotlessMatchMode
        : 'reader_dotless',
      daggerAlifMode: isDotlessSearchActive
        ? dotlessSearchPrefs.daggerAlifMode
        : 'as_alif',
      standaloneHamzaMode: 'distinct',
      activeProfile,
    });
  }, [
    activeProfile,
    isDotlessSearchActive,
    dotlessSearchPrefs.searchDotsMode,
    dotlessSearchPrefs.dotlessMatchMode,
    dotlessSearchPrefs.daggerAlifMode,
  ]);

  // Persist whenever activeProfileId, customProfiles, or workingDrafts change
  useEffect(() => {
    const hasDrafts = Object.keys(workingDrafts).length > 0;
    const storage: StatisticalStandardsStorage = {
      version: 1,
      activeProfileId,
      customProfiles,
      ...(hasDrafts ? { workingDrafts } : {})
    };
    saveStoredStandards(storage);
  }, [activeProfileId, customProfiles, workingDrafts]);

  const setActiveProfileId = useCallback((id: string) => {
    const all = [...builtIns, ...customProfilesRef.current];
    const exists = all.some(p => p.id === id);
    if (exists) {
      activeProfileIdRef.current = id;
      syncGlobalDotlessForProfile(id);
      setActiveProfileIdState(id);
    }
  }, [builtIns, syncGlobalDotlessForProfile]);

  const setSearchDotsMode = useCallback((mode: StandardsSearchDotsMode) => {
    const next: StandardsLabSearchPreferences = {
      ...dotlessSearchPrefsRef.current,
      searchDotsMode: mode,
    };
    dotlessSearchPrefsRef.current = next;
    saveStandardsLabSearchPreferences(next);
    syncGlobalDotlessForProfile(activeProfileIdRef.current, next);
    setDotlessSearchPrefs(next);
  }, [syncGlobalDotlessForProfile]);

  const setDotlessMatchMode = useCallback((mode: StandardsDotlessMatchMode) => {
    const next: StandardsLabSearchPreferences = {
      ...dotlessSearchPrefsRef.current,
      dotlessMatchMode: mode,
    };
    dotlessSearchPrefsRef.current = next;
    saveStandardsLabSearchPreferences(next);
    syncGlobalDotlessForProfile(activeProfileIdRef.current, next);
    setDotlessSearchPrefs(next);
  }, [syncGlobalDotlessForProfile]);

  const setDaggerAlifMode = useCallback((mode: StandardsDaggerAlifMode) => {
    const next: StandardsLabSearchPreferences = {
      ...dotlessSearchPrefsRef.current,
      daggerAlifMode: mode,
    };
    dotlessSearchPrefsRef.current = next;
    saveStandardsLabSearchPreferences(next);
    syncGlobalDotlessForProfile(activeProfileIdRef.current, next);
    setDotlessSearchPrefs(next);
  }, [syncGlobalDotlessForProfile]);

  const createCustomProfile = useCallback((input: CreateCustomProfileInput): ProfileMutationResult => {
    const trimmedName = (input.name || '').trim();
    if (!trimmedName) {
      return {
        success: false,
        error: 'يجب تحديد اسم للمعيار المخصص قبل حفظه.'
      };
    }

    const all = [...builtIns, ...customProfilesRef.current];
    const existingIds = new Set(all.map(p => p.id));

    let source: StatisticalStandardProfile | undefined = input.sourceProfile;
    const sourceId = input.sourceProfile
      ? input.sourceProfile.id
      : (input.sourceProfileId || activeProfileIdRef.current);
    let consumedWorkingDraftId: string | null = null;

    if (!source) {
      if (builtInIds.has(sourceId) && workingDraftsRef.current[sourceId]) {
        source = workingDraftsRef.current[sourceId];
        consumedWorkingDraftId = sourceId;
      } else {
        source = all.find(p => p.id === sourceId) || BASELINE_STANDARD_PROFILE;
      }
    }

    const newProfile = buildNamedCustomProfile(
      source,
      existingIds,
      trimmedName,
      input.description
    );

    const validation = validateStatisticalProfile(newProfile);
    if (!validation.valid) {
      return { success: false, error: validation.errors.join('، ') };
    }

    const nextCustom = [...customProfilesRef.current, newProfile];
    customProfilesRef.current = nextCustom;
    setCustomProfiles(nextCustom);

    // If created from a built-in base currently carrying temporary working edits,
    // clear that temporary working draft so returning to the built-in gives its clean default.
    if (consumedWorkingDraftId && workingDraftsRef.current[consumedWorkingDraftId]) {
      const nextDrafts = { ...workingDraftsRef.current };
      delete nextDrafts[consumedWorkingDraftId];
      workingDraftsRef.current = nextDrafts;
      setWorkingDrafts(nextDrafts);
    }

    if (input.activate !== false) {
      activeProfileIdRef.current = newProfile.id;
      syncGlobalDotlessForProfile(newProfile.id);
      setActiveProfileIdState(newProfile.id);
    }

    return { success: true, profileId: newProfile.id };
  }, [builtIns, builtInIds, syncGlobalDotlessForProfile]);

  const renameCustomProfile = useCallback((
    id: string,
    newName: string,
    newDescription?: string
  ): ProfileMutationResult => {
    if (builtInIds.has(id)) {
      return {
        success: false,
        error: 'لا يمكن إعادة تسمية المعايير الأصلية الجاهزة.'
      };
    }

    const trimmed = (newName || '').trim();
    if (!trimmed) {
      return {
        success: false,
        error: 'اسم المعيار المخصص مطلوب ولا يمكن أن يكون فارغاً.'
      };
    }

    const prev = customProfilesRef.current;
    const idx = prev.findIndex(p => p.id === id);
    if (idx < 0) {
      return {
        success: false,
        error: 'المعيار المخصص المطلوب غير موجود.'
      };
    }

    const current = prev[idx];
    const updated: StatisticalStandardProfile = {
      ...current,
      name: trimmed,
      description:
        newDescription !== undefined ? newDescription.trim() : current.description,
      isBuiltIn: false,
      creationOrigin:
        current.creationOrigin === 'imported_json'
          ? 'imported_json'
          : 'user_created',
      updatedAt: new Date().toISOString()
    };

    const nextCustom = prev.map((p, i) => (i === idx ? updated : p));
    customProfilesRef.current = nextCustom;
    setCustomProfiles(nextCustom);
    return { success: true, profileId: updated.id };
  }, [builtInIds]);

  const adoptLegacyProfile = useCallback((id: string, newName: string): ProfileMutationResult => {
    return renameCustomProfile(id, newName);
  }, [renameCustomProfile]);

  const saveCustomProfile = useCallback((profile: StatisticalStandardProfile): ProfileMutationResult => {
    if (builtInIds.has(profile.id)) {
      return {
        success: false,
        error: 'لا يمكن استبدال المعايير الأصلية الجاهزة.'
      };
    }

    if (!profile.name || !profile.name.trim()) {
      return {
        success: false,
        error: 'اسم المعيار (name) مفقود'
      };
    }

    const reconciled: StatisticalStandardProfile = {
      ...profile,
      name: profile.name.trim(),
      categories: reconcileProfileCategories(profile)
    };
    const validation = validateStatisticalProfile(reconciled);
    if (!validation.valid) {
      return { success: false, error: validation.errors.join('، ') };
    }

    const baseProfile: StatisticalStandardProfile = {
      ...reconciled,
      isBuiltIn: false,
      creationOrigin: profile.creationOrigin || 'user_created',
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
    syncGlobalDotlessForProfile(updatedProfile.id);
    setCustomProfiles(nextCustom);
    setActiveProfileIdState(updatedProfile.id);
    return { success: true, profileId: updatedProfile.id };
  }, [builtInIds, syncGlobalDotlessForProfile]);

  const deleteCustomProfile = useCallback((id: string): ProfileMutationResult => {
    if (builtInIds.has(id)) {
      return {
        success: false,
        error: 'لا يمكن حذف المعايير الأصلية الجاهزة.'
      };
    }

    const nextCustom = customProfilesRef.current.filter(p => p.id !== id);
    customProfilesRef.current = nextCustom;
    setCustomProfiles(nextCustom);
    if (activeProfileIdRef.current === id) {
      activeProfileIdRef.current = BASELINE_STANDARD_PROFILE.id;
      syncGlobalDotlessForProfile(BASELINE_STANDARD_PROFILE.id);
      setActiveProfileIdState(BASELINE_STANDARD_PROFILE.id);
    }
    return { success: true, profileId: id };
  }, [builtInIds, syncGlobalDotlessForProfile]);

  const cloneProfileAsCustom = useCallback((sourceProfileId: string, newName?: string) => {
    const trimmedName = (newName || '').trim();
    if (!trimmedName) {
      throw new Error('يجب تحديد اسم صريح للمعيار المخصص قبل إنشائه');
    }

    const result = createCustomProfile({
      sourceProfileId,
      name: trimmedName,
      activate: true
    });
    if (!result.success || !result.profileId) {
      throw new Error(result.error || 'تعذر إنشاء المعيار المخصص');
    }

    const created = customProfilesRef.current.find(p => p.id === result.profileId);
    if (!created) {
      throw new Error('تعذر العثور على المعيار المخصص بعد إنشائه');
    }
    return created;
  }, [createCustomProfile]);

  const updateActiveProfileRules = useCallback((
    updater: (prev: StatisticalStandardProfile) => StatisticalStandardProfile
  ): ProfileMutationResult => {
    const activeId = activeProfileIdRef.current;
    const builtInMatch = builtIns.find(b => b.id === activeId);

    // Branch A: Active standard is a built-in preset -> update its working draft ONLY,
    // NEVER creating any entry inside customProfiles.
    if (builtInMatch) {
      const currentWorking = workingDraftsRef.current[builtInMatch.id] || builtInMatch;
      const clonedWorking = JSON.parse(JSON.stringify(currentWorking)) as StatisticalStandardProfile;
      const updated = updater(clonedWorking);

      if (!updated || typeof updated !== 'object' || !Array.isArray(updated.categories) || updated.categories.length === 0) {
        const validation = validateStatisticalProfile(updated);
        return {
          success: false,
          error: validation.errors.join('، ') || 'بيانات المعيار غير صالحة'
        };
      }

      const reconciled: StatisticalStandardProfile = {
        ...updated,
        id: builtInMatch.id,
        name: updated.name === '' ? '' : builtInMatch.name,
        isBuiltIn: true,
        creationOrigin: undefined,
        categories: reconcileProfileCategories(updated)
      };

      const validation = validateStatisticalProfile(reconciled);
      if (!validation.valid) {
        return { success: false, error: validation.errors.join('، ') };
      }

      const withMeta: StatisticalStandardProfile = {
        ...reconciled,
        name: builtInMatch.name,
        updatedAt: new Date().toISOString()
      };
      const newHash = computeStatisticalProfileHash(withMeta);

      const nextDrafts = { ...workingDraftsRef.current };
      if (newHash === builtInMatch.hash) {
        delete nextDrafts[builtInMatch.id];
      } else {
        nextDrafts[builtInMatch.id] = {
          ...withMeta,
          hash: newHash
        };
      }

      workingDraftsRef.current = nextDrafts;
      setWorkingDrafts(nextDrafts);
      return { success: true, profileId: builtInMatch.id };
    }

    // Branch B: Active standard is an existing custom profile -> update IN PLACE
    // keeping its permanent id, name, and creationOrigin unchanged regardless of hash changes.
    const existingCustom = customProfilesRef.current.find(p => p.id === activeId);
    if (!existingCustom) {
      return {
        success: false,
        error: 'المعيار النشط غير موجود'
      };
    }

    const clonedCustom = JSON.parse(JSON.stringify(existingCustom)) as StatisticalStandardProfile;
    const updated = updater(clonedCustom);

    if (!updated || typeof updated !== 'object' || !Array.isArray(updated.categories) || updated.categories.length === 0) {
      const validation = validateStatisticalProfile(updated);
      return {
        success: false,
        error: validation.errors.join('، ') || 'بيانات المعيار غير صالحة'
      };
    }

    const reconciled: StatisticalStandardProfile = {
      ...updated,
      id: existingCustom.id,
      isBuiltIn: false,
      creationOrigin: existingCustom.creationOrigin,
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

    const nextCustom = customProfilesRef.current.map(p =>
      p.id === existingCustom.id ? finalProfile : p
    );
    customProfilesRef.current = nextCustom;
    setCustomProfiles(nextCustom);

    return { success: true, profileId: finalProfile.id };
  }, [builtIns]);

  const toggleLaamAlif = useCallback((nextEnabled?: boolean): ProfileMutationResult => {
    return updateActiveProfileRules((prev) => {
      const targetEnabled =
        typeof nextEnabled === 'boolean' ? nextEnabled : !isLaamAlifRuleEnabled(prev);
      return withLaamAlifRuleEnabled(prev, targetEnabled);
    });
  }, [updateActiveProfileRules]);

  const resetWorkingDraft = useCallback((builtInId?: string) => {
    const targetId = builtInId || activeProfileIdRef.current;
    if (!workingDraftsRef.current[targetId]) return;
    const nextDrafts = { ...workingDraftsRef.current };
    delete nextDrafts[targetId];
    workingDraftsRef.current = nextDrafts;
    setWorkingDrafts(nextDrafts);
  }, []);

  const resetToBaseline = useCallback(() => {
    if (workingDraftsRef.current[BASELINE_STANDARD_PROFILE.id]) {
      const nextDrafts = { ...workingDraftsRef.current };
      delete nextDrafts[BASELINE_STANDARD_PROFILE.id];
      workingDraftsRef.current = nextDrafts;
      setWorkingDrafts(nextDrafts);
    }
    activeProfileIdRef.current = BASELINE_STANDARD_PROFILE.id;
    syncGlobalDotlessForProfile(BASELINE_STANDARD_PROFILE.id);
    setActiveProfileIdState(BASELINE_STANDARD_PROFILE.id);
  }, [syncGlobalDotlessForProfile]);

  const exportProfileAsJson = useCallback((profileId?: string): string => {
    const all = [...builtIns, ...customProfilesRef.current];
    const currentId = activeProfileIdRef.current;
    const currentActive =
      (builtInIds.has(currentId) && workingDraftsRef.current[currentId]) ||
      all.find(p => p.id === currentId) ||
      BASELINE_STANDARD_PROFILE;
    const target = profileId
      ? (builtInIds.has(profileId) && workingDraftsRef.current[profileId]) ||
        all.find(p => p.id === profileId) ||
        currentActive
      : currentActive;
    return JSON.stringify(target, null, 2);
  }, [builtIns, builtInIds]);

  const importProfileFromJson = useCallback((jsonStr: string): ProfileMutationResult => {
    try {
      const parsed = JSON.parse(jsonStr);
      const validation = validateStatisticalProfile(parsed);
      if (!validation.valid) {
        return { success: false, error: `ملف غير صالح:\n${validation.errors.join('\n')}` };
      }

      const trimmedName = typeof parsed.name === 'string' ? parsed.name.trim() : '';
      if (!trimmedName) {
        return { success: false, error: 'اسم المعيار (name) مفقود في ملف JSON' };
      }

      const all = [...builtIns, ...customProfilesRef.current];
      const existingIds = new Set(all.map(p => p.id));
      const newId = generateUniqueProfileId('imported_std', existingIds);

      const importedBase: StatisticalStandardProfile = {
        ...parsed,
        id: newId,
        name: trimmedName,
        isBuiltIn: false,
        creationOrigin: 'imported_json',
        categories: reconcileProfileCategories(parsed),
        updatedAt: new Date().toISOString(),
        hash: ''
      };
      const importedProfile: StatisticalStandardProfile = {
        ...importedBase,
        hash: computeStatisticalProfileHash(importedBase)
      };

      const nextCustom = [...customProfilesRef.current, importedProfile];
      customProfilesRef.current = nextCustom;
      activeProfileIdRef.current = importedProfile.id;
      syncGlobalDotlessForProfile(importedProfile.id);
      setCustomProfiles(nextCustom);
      setActiveProfileIdState(importedProfile.id);
      return { success: true, profileId: importedProfile.id };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ غير معروف في قراءة JSON';
      return { success: false, error: `فشل قراءة بنية JSON: ${msg}` };
    }
  }, [builtIns, syncGlobalDotlessForProfile]);

  const analyzeText = useCallback((text: string): StandardUnitAnalysisResult => {
    return analyzeTextWithStandard(text, activeProfile);
  }, [activeProfile]);

  const contextValue = useMemo(() => ({
    activeProfile,
    activeProfileId,
    allProfiles,
    builtInProfiles: builtIns,
    customProfiles,
    explicitCustomProfiles,
    legacyCustomProfiles,
    workingDrafts,
    hasActiveWorkingDraft,
    isBaselineActive,
    isLaamAlifEnabled,
    isDotlessSearchActive,
    dotlessSearchPrefs,
    setActiveProfileId,
    setSearchDotsMode,
    setDotlessMatchMode,
    setDaggerAlifMode,
    toggleLaamAlif,
    createCustomProfile,
    renameCustomProfile,
    adoptLegacyProfile,
    saveCustomProfile,
    deleteCustomProfile,
    cloneProfileAsCustom,
    updateActiveProfileRules,
    resetWorkingDraft,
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
    explicitCustomProfiles,
    legacyCustomProfiles,
    workingDrafts,
    hasActiveWorkingDraft,
    isBaselineActive,
    isLaamAlifEnabled,
    isDotlessSearchActive,
    dotlessSearchPrefs,
    setActiveProfileId,
    setSearchDotsMode,
    setDotlessMatchMode,
    setDaggerAlifMode,
    toggleLaamAlif,
    createCustomProfile,
    renameCustomProfile,
    adoptLegacyProfile,
    saveCustomProfile,
    deleteCustomProfile,
    cloneProfileAsCustom,
    updateActiveProfileRules,
    resetWorkingDraft,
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
