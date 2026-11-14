import { 
  MutashabihatGroup, 
  ReviewRecord, 
  ReviewStatus, 
  ColorPaletteItem, 
  DEFAULT_COLOR_PALETTE,
  PersonalVerseNote
} from '../types/mutashabihat';
import { migrateLegacyRanges, sanitizeRanges } from './mutashabihatColorEngine';

const STORAGE_KEYS = {
  USER_GROUPS: 'quran_mutashabihat_user_groups',
  COLOR_PALETTE: 'quran_mutashabihat_color_palette',
  FAVORITES: 'quran_mutashabihat_favorites',
  APPROVED: 'quran_mutashabihat_approved',
  REVIEWS: 'quran_mutashabihat_reviews',
  DISCOVERY_CACHE: 'quran_mutashabihat_discovery_cache',
  PERSONAL_NOTES: 'quran_mutashabihat_personal_notes'
};

function getStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) return (globalThis as any).localStorage;
  return null;
}

function safeGetItem<T>(key: string, defaultValue: T): T {
  const storage = getStorage();
  if (!storage) return defaultValue;
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : defaultValue;
  } catch (err) {
    console.error(`Failed to load ${key} from localStorage:`, err);
    return defaultValue;
  }
}

function safeSetItem<T>(key: string, value: T): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Failed to save ${key} to localStorage:`, err);
  }
}

function isUnifiedPaletteExact(palette: unknown): palette is ColorPaletteItem[] {
  if (!Array.isArray(palette) || palette.length !== DEFAULT_COLOR_PALETTE.length) return false;
  return DEFAULT_COLOR_PALETTE.every((def, idx) => {
    const item = palette[idx];
    return (
      item &&
      item.id === def.id &&
      item.name === def.name &&
      item.color === def.color &&
      item.order === def.order
    );
  });
}

/**
 * تحميل لوحة المعايير الموحدة الثلاثة فقط:
 * الأخضر (المتشابهات)، الأحمر (المحذوف)، الأزرق (الزائد).
 * يرحّل أي لوحة ألوان قديمة مخزنة من جلسات سابقة تلقائياً إلى المعايير الثلاثة المعتمدة.
 */
export function loadColorPalette(): ColorPaletteItem[] {
  const saved = safeGetItem<ColorPaletteItem[] | null>(STORAGE_KEYS.COLOR_PALETTE, null);
  if (!isUnifiedPaletteExact(saved)) {
    const unified = DEFAULT_COLOR_PALETTE.map(item => ({ ...item }));
    if (saved !== null) {
      safeSetItem(STORAGE_KEYS.COLOR_PALETTE, unified);
    }
    return unified;
  }
  return saved.map(item => ({ ...item }));
}

/**
 * حفظ لوحة المعايير الموحدة (يضمن عدم تسرب ألوان أو تصنيفات قديمة)
 */
export function saveColorPalette(_palette: ColorPaletteItem[]): ColorPaletteItem[] {
  const unified = DEFAULT_COLOR_PALETTE.map(item => ({ ...item }));
  safeSetItem(STORAGE_KEYS.COLOR_PALETTE, unified);
  return unified;
}

/**
 * تحميل مجموعات المتشابهات الخاصة بالمستخدم مع الترحيل التلقائي والفهرسة بالكلمات الحقيقية
 */
export function loadUserGroups(): MutashabihatGroup[] {
  const rawGroups = safeGetItem<any[]>(STORAGE_KEYS.USER_GROUPS, []);
  if (!Array.isArray(rawGroups)) return [];

  // Migration & normalization with true-word indexing migration
  return rawGroups.map(g => {
    const occurrences = (g.occurrences || []).map((loc: any) => {
      const rawRanges = Array.isArray(loc.ranges) ? loc.ranges : [];
      const migratedRanges = loc.textUthmani 
        ? migrateLegacyRanges(rawRanges, loc.textUthmani)
        : rawRanges;

      return {
        ...loc,
        ranges: migratedRanges
      };
    });

    return {
      ...g,
      category: g.category || 'unclassified',
      occurrences,
      surahs: Array.isArray(g.surahs) ? g.surahs : occurrences.map((o: any) => o.surahNumber)
    };
  });
}

export function saveUserGroup(group: MutashabihatGroup): MutashabihatGroup[] {
  const groups = loadUserGroups();
  const index = groups.findIndex(g => g.id === group.id);

  // Normalize occurrences to ensure ranges are migrated, sanitized, and bound to true words
  const normalizedOccurrences = (group.occurrences || []).map(loc => {
    const rawRanges = Array.isArray(loc.ranges) ? loc.ranges : [];
    const migrated = loc.textUthmani 
      ? migrateLegacyRanges(rawRanges, loc.textUthmani)
      : rawRanges;

    return {
      ...loc,
      ranges: migrated
    };
  });

  const updatedGroup: MutashabihatGroup = {
    ...group,
    source: 'user',
    isApproved: true,
    occurrences: normalizedOccurrences,
    updatedAt: new Date().toISOString()
  };
  
  let newGroups: MutashabihatGroup[];
  if (index >= 0) {
    newGroups = [...groups];
    newGroups[index] = updatedGroup;
  } else {
    newGroups = [updatedGroup, ...groups];
  }
  
  safeSetItem(STORAGE_KEYS.USER_GROUPS, newGroups);
  return newGroups;
}

export function deleteUserGroup(groupId: string): MutashabihatGroup[] {
  const groups = loadUserGroups();
  const filtered = groups.filter(g => g.id !== groupId);
  safeSetItem(STORAGE_KEYS.USER_GROUPS, filtered);
  return filtered;
}

export function duplicateUserGroup(groupId: string): MutashabihatGroup | null {
  const groups = loadUserGroups();
  const target = groups.find(g => g.id === groupId);
  if (!target) return null;

  const now = new Date().toISOString();
  const cloned: MutashabihatGroup = {
    ...target,
    id: `user_${Date.now()}_clone`,
    title: `${target.title} (نسخة)`,
    createdAt: now,
    updatedAt: now,
    occurrences: target.occurrences.map(loc => ({
      ...loc,
      ranges: loc.ranges ? loc.ranges.map(r => ({ ...r, id: `rng_${Date.now()}_${Math.random().toString(36).substring(2, 6)}` })) : []
    }))
  };

  saveUserGroup(cloned);
  return cloned;
}

export function loadFavorites(): Set<string> {
  const raw = safeGetItem<string[]>(STORAGE_KEYS.FAVORITES, []);
  return new Set(raw);
}

export function toggleFavorite(groupId: string): boolean {
  const favs = loadFavorites();
  const willBeFav = !favs.has(groupId);
  if (willBeFav) {
    favs.add(groupId);
  } else {
    favs.delete(groupId);
  }
  safeSetItem(STORAGE_KEYS.FAVORITES, Array.from(favs));
  return willBeFav;
}

export function loadApprovedGroupIds(): Set<string> {
  const raw = safeGetItem<string[]>(STORAGE_KEYS.APPROVED, []);
  return new Set(raw);
}

export function setGroupApproved(groupId: string, approved: boolean): void {
  const set = loadApprovedGroupIds();
  if (approved) {
    set.add(groupId);
  } else {
    set.delete(groupId);
  }
  safeSetItem(STORAGE_KEYS.APPROVED, Array.from(set));
}

export function loadReviewRecords(): Record<string, ReviewRecord> {
  return safeGetItem<Record<string, ReviewRecord>>(STORAGE_KEYS.REVIEWS, {});
}

export function getOrCreateReviewRecord(groupId: string): ReviewRecord {
  const all = loadReviewRecords();
  if (all[groupId]) {
    return all[groupId];
  }
  return {
    groupId,
    status: 'not_started',
    reviewCount: 0,
    errorCount: 0,
    notes: '',
    history: []
  };
}

export function updateReviewRecord(
  groupId: string,
  patch: Partial<ReviewRecord>
): ReviewRecord {
  const all = loadReviewRecords();
  const current = all[groupId] || {
    groupId,
    status: 'not_started' as ReviewStatus,
    reviewCount: 0,
    errorCount: 0,
    notes: '',
    history: []
  };

  const updated: ReviewRecord = {
    ...current,
    ...patch,
    groupId
  };

  all[groupId] = updated;
  safeSetItem(STORAGE_KEYS.REVIEWS, all);
  return updated;
}

export function recordReviewSession(
  groupId: string,
  newStatus?: ReviewStatus,
  actionText = 'جلسة مراجعة',
  note?: string
): ReviewRecord {
  const current = getOrCreateReviewRecord(groupId);
  const now = new Date().toISOString();
  
  const historyEntry = {
    date: now,
    action: actionText,
    note
  };

  return updateReviewRecord(groupId, {
    status: newStatus || current.status || 'in_progress',
    reviewCount: (current.reviewCount || 0) + 1,
    lastReviewedAt: now,
    history: [historyEntry, ...(current.history || [])]
  });
}

/**
 * إدارة الملاحظات الشخصية المرتبطة بالآية داخل المجموعة وحفظها بصورة دائمة
 */
export function getVerseNoteStorageKey(
  groupId: string,
  surahNumber: number,
  verseNumber: number
): string {
  return `${groupId}::${surahNumber}:${verseNumber}`;
}

export function loadAllPersonalNotes(): Record<string, PersonalVerseNote[]> {
  const raw = safeGetItem<Record<string, unknown>>(STORAGE_KEYS.PERSONAL_NOTES, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, PersonalVerseNote[]> = {};
  for (const [key, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    const valid = list.filter(
      (n: any) => n && typeof n.id === 'string' && typeof n.text === 'string'
    ) as PersonalVerseNote[];
    if (valid.length > 0) {
      result[key] = valid;
    }
  }
  return result;
}

export function loadPersonalNotesForGroup(
  groupId: string
): Record<string, PersonalVerseNote[]> {
  const all = loadAllPersonalNotes();
  const prefix = `${groupId}::`;
  const perVerse: Record<string, PersonalVerseNote[]> = {};
  for (const [fullKey, notes] of Object.entries(all)) {
    if (fullKey.startsWith(prefix)) {
      const verseKey = fullKey.slice(prefix.length);
      perVerse[verseKey] = notes;
    }
  }
  return perVerse;
}

export function addPersonalVerseNote(
  groupId: string,
  surahNumber: number,
  verseNumber: number,
  text: string
): PersonalVerseNote[] {
  const trimmed = text.trim();
  const key = getVerseNoteStorageKey(groupId, surahNumber, verseNumber);
  const all = loadAllPersonalNotes();
  const existing = all[key] || [];
  if (!trimmed) return existing;

  const now = new Date().toISOString();
  const newNote: PersonalVerseNote = {
    id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text: trimmed,
    createdAt: now,
    updatedAt: now
  };
  const nextList = [...existing, newNote];
  all[key] = nextList;
  safeSetItem(STORAGE_KEYS.PERSONAL_NOTES, all);
  return nextList;
}

export function updatePersonalVerseNote(
  groupId: string,
  surahNumber: number,
  verseNumber: number,
  noteId: string,
  text: string
): PersonalVerseNote[] {
  const trimmed = text.trim();
  const key = getVerseNoteStorageKey(groupId, surahNumber, verseNumber);
  const all = loadAllPersonalNotes();
  const existing = all[key] || [];

  const nextList = trimmed
    ? existing.map(n =>
        n.id === noteId
          ? { ...n, text: trimmed, updatedAt: new Date().toISOString() }
          : n
      )
    : existing.filter(n => n.id !== noteId);

  if (nextList.length > 0) {
    all[key] = nextList;
  } else {
    delete all[key];
  }
  safeSetItem(STORAGE_KEYS.PERSONAL_NOTES, all);
  return nextList;
}

export function deletePersonalVerseNote(
  groupId: string,
  surahNumber: number,
  verseNumber: number,
  noteId: string
): PersonalVerseNote[] {
  const key = getVerseNoteStorageKey(groupId, surahNumber, verseNumber);
  const all = loadAllPersonalNotes();
  const existing = all[key] || [];
  const nextList = existing.filter(n => n.id !== noteId);

  if (nextList.length > 0) {
    all[key] = nextList;
  } else {
    delete all[key];
  }
  safeSetItem(STORAGE_KEYS.PERSONAL_NOTES, all);
  return nextList;
}

export function cloneGroupPersonalNotes(
  sourceGroupId: string,
  targetGroupId: string
): void {
  const all = loadAllPersonalNotes();
  const prefix = `${sourceGroupId}::`;
  const now = new Date().toISOString();
  let changed = false;

  for (const [fullKey, notes] of Object.entries(all)) {
    if (!fullKey.startsWith(prefix)) continue;
    const versePart = fullKey.slice(prefix.length);
    const targetKey = `${targetGroupId}::${versePart}`;
    all[targetKey] = notes.map(n => ({
      ...n,
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      updatedAt: now
    }));
    changed = true;
  }

  if (changed) {
    safeSetItem(STORAGE_KEYS.PERSONAL_NOTES, all);
  }
}

/**
 * تصدير شامل لجميع المجموعات والتلوينات ولوحة الألوان وملاحظات المراجعة والملاحظات الشخصية
 */
export function exportMutashabihatData(): string {
  return JSON.stringify({
    version: '2.1',
    exportDate: new Date().toISOString(),
    userGroups: loadUserGroups(),
    colorPalette: loadColorPalette(),
    favorites: Array.from(loadFavorites()),
    approved: Array.from(loadApprovedGroupIds()),
    reviews: loadReviewRecords(),
    personalNotes: loadAllPersonalNotes()
  }, null, 2);
}

/**
 * استيراد آمن مع التحقق من صحة البنية وتوافق النطاقات والتلوينات
 */
export function importMutashabihatData(jsonString: string): { 
  success: boolean; 
  message: string; 
  importedGroupsCount?: number;
} {
  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object') {
      return { success: false, message: 'ملف البيانات غير صالح: التنسيق ليس كائناً صحيحاً' };
    }

    let importedGroupsCount = 0;

    // 1. استيراد المجموعات مع الترحيل التلقائي للفهارس الجديدة
    if (parsed.userGroups && Array.isArray(parsed.userGroups)) {
      const validGroups: MutashabihatGroup[] = parsed.userGroups.filter((g: any) => {
        return g && typeof g.id === 'string' && typeof g.title === 'string' && Array.isArray(g.occurrences);
      }).map((g: any) => ({
        ...g,
        category: g.category || 'unclassified',
        occurrences: (g.occurrences || []).map((loc: any) => {
          const rawRanges = Array.isArray(loc.ranges) ? loc.ranges : [];
          const migrated = loc.textUthmani 
            ? migrateLegacyRanges(rawRanges, loc.textUthmani) 
            : rawRanges;

          return {
            ...loc,
            ranges: migrated
          };
        })
      }));

      safeSetItem(STORAGE_KEYS.USER_GROUPS, validGroups);
      importedGroupsCount = validGroups.length;
    }

    // 2. توحيد لوحة الألوان المستوردة إلى المعايير الثلاثة المعتمدة فقط
    saveColorPalette([...DEFAULT_COLOR_PALETTE]);

    // 3. استيراد المفضلة
    if (parsed.favorites && Array.isArray(parsed.favorites)) {
      safeSetItem(STORAGE_KEYS.FAVORITES, parsed.favorites);
    }

    // 4. استيراد المعتمدات
    if (parsed.approved && Array.isArray(parsed.approved)) {
      safeSetItem(STORAGE_KEYS.APPROVED, parsed.approved);
    }

    // 5. استيراد سجلات المراجعة
    if (parsed.reviews && typeof parsed.reviews === 'object') {
      safeSetItem(STORAGE_KEYS.REVIEWS, parsed.reviews);
    }

    // 6. استيراد الملاحظات الشخصية
    if (parsed.personalNotes && typeof parsed.personalNotes === 'object' && !Array.isArray(parsed.personalNotes)) {
      safeSetItem(STORAGE_KEYS.PERSONAL_NOTES, parsed.personalNotes);
    }

    return { 
      success: true, 
      message: `تم استيراد ${importedGroupsCount} مجموعة مع لوحة الألوان والتلوينات بنجاح`,
      importedGroupsCount
    };
  } catch (err: any) {
    return { success: false, message: 'فشل في قراءة ملف البيانات المستورد: ' + err.message };
  }
}

