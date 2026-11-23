import { FrequencyLevel, OrthographicPolicyConfig } from './types';
import {
  DEFAULT_LAB_ORTHOGRAPHIC_POLICY,
  isSamePolicy,
} from './orthographicPolicy';
import type { SearchMode } from '../../search/types';

export const WORD_FREQUENCIES_DEFAULT_LEVEL: FrequencyLevel = 'orthographic';
export const WORD_FREQUENCIES_DEFAULT_SEARCH_MODE: SearchMode = 'orthographic';

/**
 * Legacy or unexpected localStorage keys that must never override the
 * Word Frequencies Lab's default orthographic mode on open.
 */
export const WORD_FREQUENCIES_LEGACY_STORAGE_KEYS: readonly string[] = [
  'word_frequencies_level',
  'word_frequencies_policy',
  'word_frequencies_search_mode',
  'surah_lab_word_frequencies_level',
  'surah_lab_word_frequencies_policy',
  'surah_lab_word_frequencies_mode',
  'quran_word_frequencies_level',
];

export interface WordFrequenciesLabCoreState {
  level: FrequencyLevel;
  policy: OrthographicPolicyConfig;
  searchMode: SearchMode;
}

export function createInitialWordFrequenciesLabState(): WordFrequenciesLabCoreState {
  return {
    level: WORD_FREQUENCIES_DEFAULT_LEVEL,
    policy: { ...DEFAULT_LAB_ORTHOGRAPHIC_POLICY },
    searchMode: WORD_FREQUENCIES_DEFAULT_SEARCH_MODE,
  };
}

export function resetWordFrequenciesPolicyAndLevel(): {
  level: FrequencyLevel;
  policy: OrthographicPolicyConfig;
} {
  return {
    level: WORD_FREQUENCIES_DEFAULT_LEVEL,
    policy: { ...DEFAULT_LAB_ORTHOGRAPHIC_POLICY },
  };
}

export function isDefaultWordFrequenciesPolicyAndLevel(
  level: FrequencyLevel,
  policy: OrthographicPolicyConfig
): boolean {
  return (
    level === WORD_FREQUENCIES_DEFAULT_LEVEL &&
    isSamePolicy(policy, DEFAULT_LAB_ORTHOGRAPHIC_POLICY)
  );
}

export function isNormalizationResetActionAvailable(
  draftLevel: FrequencyLevel,
  draftPolicy: OrthographicPolicyConfig
): boolean {
  return !isDefaultWordFrequenciesPolicyAndLevel(draftLevel, draftPolicy);
}

export function clearLegacyWordFrequenciesStorage(
  storage?: Pick<Storage, 'removeItem'> | null
): void {
  const target =
    storage ??
    (typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null);
  if (!target) return;

  for (const key of WORD_FREQUENCIES_LEGACY_STORAGE_KEYS) {
    try {
      target.removeItem(key);
    } catch {
      // Ignore restricted storage environments
    }
  }
}
