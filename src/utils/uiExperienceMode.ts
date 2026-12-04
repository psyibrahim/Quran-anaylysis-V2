export type UiExperienceMode = 'default' | 'classic-reader';

export const UI_EXPERIENCE_MODE_STORAGE_KEY = 'quran_ui_experience_mode';

export function resolveUiExperienceMode(raw: unknown): UiExperienceMode {
  return raw === 'classic-reader' ? 'classic-reader' : 'default';
}

export function loadUiExperienceMode(
  storage?: Pick<Storage, 'getItem'> | null
): UiExperienceMode {
  try {
    const targetStorage =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!targetStorage) return 'default';
    return resolveUiExperienceMode(targetStorage.getItem(UI_EXPERIENCE_MODE_STORAGE_KEY));
  } catch {
    return 'default';
  }
}

export function saveUiExperienceMode(
  mode: UiExperienceMode,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const targetStorage =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!targetStorage) return;
    targetStorage.setItem(UI_EXPERIENCE_MODE_STORAGE_KEY, resolveUiExperienceMode(mode));
  } catch {
    // Ignore storage write errors in restricted contexts
  }
}
