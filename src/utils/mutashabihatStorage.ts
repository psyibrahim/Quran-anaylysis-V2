import { 
  MutashabihatGroup, 
  ReviewRecord, 
  ReviewStatus, 
  ColorPaletteItem, 
  DEFAULT_COLOR_PALETTE 
} from '../types/mutashabihat';
import { migrateLegacyRanges, sanitizeRanges } from './mutashabihatColorEngine';

const STORAGE_KEYS = {
  USER_GROUPS: 'quran_mutashabihat_user_groups',
  COLOR_PALETTE: 'quran_mutashabihat_color_palette',
  FAVORITES: 'quran_mutashabihat_favorites',
  APPROVED: 'quran_mutashabihat_approved',
  REVIEWS: 'quran_mutashabihat_reviews',
  DISCOVERY_CACHE: 'quran_mutashabihat_discovery_cache'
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

/**
 * تحميل لوحة الألوان العامة
 * تعيد الألوان المحفوظة أو الألوان الافتراضية التراثية
 */
export function loadColorPalette(): ColorPaletteItem[] {
  const saved = safeGetItem<ColorPaletteItem[] | null>(STORAGE_KEYS.COLOR_PALETTE, null);
  if (!saved || !Array.isArray(saved) || saved.length === 0) {
    return [...DEFAULT_COLOR_PALETTE];
  }
  return saved;
}

/**
 * حفظ لوحة الألوان العامة
 */
export function saveColorPalette(palette: ColorPaletteItem[]): ColorPaletteItem[] {
  safeSetItem(STORAGE_KEYS.COLOR_PALETTE, palette);
  return palette;
}

/**
 * إضافة لون جديد إلى لوحة الألوان
 */
export function addColorPaletteItem(
  item: { name: string; color: string; isGlobal?: boolean }
): ColorPaletteItem[] {
  const current = loadColorPalette();
  const newItem: ColorPaletteItem = {
    id: `color_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    name: item.name.trim(),
    color: item.color.toUpperCase(),
    isGlobal: item.isGlobal !== false,
    order: current.length + 1
  };
  const updated = [...current, newItem];
  saveColorPalette(updated);
  return updated;
}

/**
 * تعديل اسم أو درجة لون موجود دون فقدان النطاقات المرتبطة به
 */
export function updateColorPaletteItem(
  colorId: string,
  patch: Partial<Pick<ColorPaletteItem, 'name' | 'color' | 'order'>>
): ColorPaletteItem[] {
  const current = loadColorPalette();
  const updated = current.map(c => {
    if (c.id === colorId) {
      return {
        ...c,
        ...(patch.name ? { name: patch.name.trim() } : {}),
        ...(patch.color ? { color: patch.color.toUpperCase() } : {}),
        ...(patch.order !== undefined ? { order: patch.order } : {})
      };
    }
    return c;
  });
  saveColorPalette(updated);
  return updated;
}

/**
 * حذف لون من لوحة الألوان مع معالجة آمنة للنطاقات المرتبطة به دون ضياع بيانات الآيات
 */
export function deleteColorPaletteItem(colorId: string): {
  newPalette: ColorPaletteItem[];
  affectedGroupsCount: number;
} {
  const current = loadColorPalette();
  const filtered = current.filter(c => c.id !== colorId);
  saveColorPalette(filtered);

  // تحديث المجموعات: النطاقات التي تستخدم اللون المحذوف تُحوّل إلى لون افتراضي بديل أو تُحفظ دون تكسير
  const fallbackColor = filtered[0] || DEFAULT_COLOR_PALETTE[0];
  const groups = loadUserGroups();
  let affectedGroupsCount = 0;

  const updatedGroups = groups.map(g => {
    let groupModified = false;
    const newOccurrences = g.occurrences.map(loc => {
      if (!loc.ranges || loc.ranges.length === 0) return loc;
      const hasDeletedColor = loc.ranges.some(r => r.colorId === colorId);
      if (hasDeletedColor) {
        groupModified = true;
        return {
          ...loc,
          ranges: loc.ranges.map(r => r.colorId === colorId ? { ...r, colorId: fallbackColor.id } : r)
        };
      }
      return loc;
    });

    if (groupModified) {
      affectedGroupsCount++;
      return {
        ...g,
        occurrences: newOccurrences,
        updatedAt: new Date().toISOString()
      };
    }
    return g;
  });

  if (affectedGroupsCount > 0) {
    safeSetItem(STORAGE_KEYS.USER_GROUPS, updatedGroups);
  }

  return { newPalette: filtered, affectedGroupsCount };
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
 * تصدير شامل لجميع المجموعات والتلوينات ولوحة الألوان وملاحظات المراجعة
 */
export function exportMutashabihatData(): string {
  return JSON.stringify({
    version: '2.0',
    exportDate: new Date().toISOString(),
    userGroups: loadUserGroups(),
    colorPalette: loadColorPalette(),
    favorites: Array.from(loadFavorites()),
    approved: Array.from(loadApprovedGroupIds()),
    reviews: loadReviewRecords()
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

    // 2. استيراد لوحة الألوان
    if (parsed.colorPalette && Array.isArray(parsed.colorPalette)) {
      const validPalette = parsed.colorPalette.filter((c: any) => {
        return c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.color === 'string';
      });
      if (validPalette.length > 0) {
        saveColorPalette(validPalette);
      }
    }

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

    return { 
      success: true, 
      message: `تم استيراد ${importedGroupsCount} مجموعة مع لوحة الألوان والتلوينات بنجاح`,
      importedGroupsCount
    };
  } catch (err: any) {
    return { success: false, message: 'فشل في قراءة ملف البيانات المستورد: ' + err.message };
  }
}

