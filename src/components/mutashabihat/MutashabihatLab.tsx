import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import {
  MutashabihatGroup,
  ColorPaletteItem,
  WordHighlightRange,
} from '../../types/mutashabihat';
import {
  getCuratedMutashabihatGroups,
  createQuranLocation,
} from '../../utils/mutashabihatEngine';
import { useUnifiedSearchState } from '../../hooks/useUnifiedSearchState';
import {
  loadUserGroups,
  saveUserGroup,
  deleteUserGroup,
  duplicateUserGroup,
  loadColorPalette,
  addColorPaletteItem,
  updateColorPaletteItem,
  deleteColorPaletteItem,
  exportMutashabihatData,
  importMutashabihatData,
} from '../../utils/mutashabihatStorage';
import { VerseCollectorPanel } from './VerseCollectorPanel';
import { ComparisonStudioCanvas } from './ComparisonStudioCanvas';
import {
  Plus,
  Download,
  ChevronDown,
  Search,
  Check,
  X,
  Trash2,
} from 'lucide-react';

interface MutashabihatLabProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

export const MutashabihatLab: React.FC<MutashabihatLabProps> = ({ onOpenInReader }) => {
  const { corpus, activeMushaf } = useQuranCorpus();
  const reading = activeMushaf === 'madani' ? 'warsh' : 'hafs';

  const unifiedSearch = useUnifiedSearchState('orthographic');
  // Explicit reference to unifiedSearch.mushafRasmRules for Mushaf-Rasm search mode
  const activeRasmRules = unifiedSearch.mushafRasmRules;

  // Groups & Palette storage
  const [userGroups, setUserGroups] = useState<MutashabihatGroup[]>(() => loadUserGroups());
  const [palette, setPalette] = useState<ColorPaletteItem[]>(() => loadColorPalette());
  const [selectedColorId, setSelectedColorId] = useState<string | null>(
    () => palette[0]?.id || null
  );

  // Curated baseline groups
  const curatedGroups = useMemo(() => {
    if (!corpus || corpus.length === 0) return [];
    return getCuratedMutashabihatGroups(corpus);
  }, [corpus]);

  // Combined groups: user overrides/custom first, then curated baseline
  const allGroups = useMemo(() => {
    const list: MutashabihatGroup[] = [];
    const seen = new Set<string>();
    for (const g of userGroups) {
      list.push(g);
      seen.add(g.id);
    }
    for (const g of curatedGroups) {
      if (!seen.has(g.id)) {
        list.push(g);
        seen.add(g.id);
      }
    }
    return list;
  }, [userGroups, curatedGroups]);

  // Active Group ID (Single Source of Truth)
  const [activeGroupId, setActiveGroupId] = useState<string>(() => {
    const saved = loadUserGroups();
    return saved[0]?.id || 'curated_1';
  });

  useEffect(() => {
    if (allGroups.length > 0 && !allGroups.some((g) => g.id === activeGroupId)) {
      setActiveGroupId(allGroups[0].id);
    }
  }, [allGroups, activeGroupId]);

  const activeGroup: MutashabihatGroup = useMemo(() => {
    const found = allGroups.find((g) => g.id === activeGroupId) || allGroups[0];
    if (found) return found;
    return {
      id: 'draft_empty',
      title: 'مجموعة مقارنة جديدة',
      commonPhrase: '',
      category: 'unclassified',
      source: 'user',
      isApproved: true,
      occurrences: [],
      surahs: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }, [allGroups, activeGroupId]);

  // Layout & Studio View State
  const [isCollectorOpen, setIsCollectorOpen] = useState<boolean>(true);
  const [mobilePane, setMobilePane] = useState<'compare' | 'collect'>('compare');
  const [isMapOpen, setIsMapOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [collectorFocusNonce, setCollectorFocusNonce] = useState<number>(0);

  // Group Switcher Dropdown State
  const [isGroupMenuOpen, setIsGroupMenuOpen] = useState<boolean>(false);
  const [groupFilterQuery, setGroupFilterQuery] = useState<string>('');
  const groupMenuRef = useRef<HTMLDivElement | null>(null);

  // Delete confirmation & Backup modal
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);
  const [importJsonText, setImportJsonText] = useState<string>('');
  const [backupMessage, setBackupMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const refreshStorage = useCallback(() => {
    setUserGroups(loadUserGroups());
    setPalette(loadColorPalette());
  }, []);

  // Close group menu on outside click
  useEffect(() => {
    if (!isGroupMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (groupMenuRef.current && !groupMenuRef.current.contains(e.target as Node)) {
        setIsGroupMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isGroupMenuOpen]);

  // Persist helper (seals curated edits cleanly as user groups)
  const persistGroupUpdate = useCallback((updated: MutashabihatGroup) => {
    const surahs = Array.from(new Set(updated.occurrences.map((o) => o.surahNumber))).sort(
      (a, b) => a - b
    );
    const toSave: MutashabihatGroup = {
      ...updated,
      source: 'user',
      isApproved: true,
      surahs,
      updatedAt: new Date().toISOString(),
    };
    saveUserGroup(toSave);
    setUserGroups(loadUserGroups());
    setActiveGroupId(toSave.id);
  }, []);

  // Create a brand new empty comparison group and focus the collector search
  const handleCreateNewGroup = () => {
    const now = new Date().toISOString();
    const newGroup: MutashabihatGroup = {
      id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `مجموعة مقارنة (${userGroups.length + 1})`,
      commonPhrase: '',
      category: 'unclassified',
      source: 'user',
      isApproved: true,
      occurrences: [],
      surahs: [],
      createdAt: now,
      updatedAt: now,
    };
    saveUserGroup(newGroup);
    setUserGroups(loadUserGroups());
    setActiveGroupId(newGroup.id);
    setIsCollectorOpen(true);
    setMobilePane('collect');
    setCollectorFocusNonce((n) => n + 1);
  };

  // Add verse to active group (1-click from search or direct picker)
  const handleAddLocation = useCallback(
    (surahNumber: number, verseNumber: number) => {
      const exists = activeGroup.occurrences.some(
        (o) => o.surahNumber === surahNumber && o.verseNumber === verseNumber
      );
      if (exists) return;

      const loc = createQuranLocation(corpus, surahNumber, verseNumber, undefined, false);
      if (!loc) return;

      persistGroupUpdate({
        ...activeGroup,
        occurrences: [...activeGroup.occurrences, loc],
      });
    },
    [activeGroup, corpus, persistGroupUpdate]
  );

  // Remove verse by surah + ayah (from collector toggle)
  const handleRemoveLocationByRef = useCallback(
    (surahNumber: number, verseNumber: number) => {
      const next = activeGroup.occurrences.filter(
        (o) => !(o.surahNumber === surahNumber && o.verseNumber === verseNumber)
      );
      persistGroupUpdate({
        ...activeGroup,
        occurrences: next,
      });
    },
    [activeGroup, persistGroupUpdate]
  );

  // Remove verse by index (from comparison row)
  const handleRemoveOccurrence = useCallback(
    (index: number) => {
      const next = activeGroup.occurrences.filter((_, i) => i !== index);
      persistGroupUpdate({
        ...activeGroup,
        occurrences: next,
      });
    },
    [activeGroup, persistGroupUpdate]
  );

  // Reorder verses
  const handleReorderOccurrences = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (
        toIndex < 0 ||
        toIndex >= activeGroup.occurrences.length ||
        fromIndex === toIndex
      ) {
        return;
      }
      const next = [...activeGroup.occurrences];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      persistGroupUpdate({
        ...activeGroup,
        occurrences: next,
      });
    },
    [activeGroup, persistGroupUpdate]
  );

  // Update manual coloring ranges for an occurrence
  const handleUpdateOccurrenceRanges = useCallback(
    (index: number, ranges: WordHighlightRange[]) => {
      const next = [...activeGroup.occurrences];
      if (!next[index]) return;
      next[index] = { ...next[index], ranges };
      persistGroupUpdate({
        ...activeGroup,
        occurrences: next,
      });
    },
    [activeGroup, persistGroupUpdate]
  );

  // Update inline note for an occurrence
  const handleUpdateOccurrenceNote = useCallback(
    (index: number, note: string) => {
      const next = [...activeGroup.occurrences];
      if (!next[index]) return;
      next[index] = { ...next[index], notes: note.trim() || undefined };
      persistGroupUpdate({
        ...activeGroup,
        occurrences: next,
      });
    },
    [activeGroup, persistGroupUpdate]
  );

  // Duplicate active group
  const handleDuplicateGroup = useCallback(() => {
    if (activeGroup.source === 'user') {
      const cloned = duplicateUserGroup(activeGroup.id);
      if (cloned) {
        setUserGroups(loadUserGroups());
        setActiveGroupId(cloned.id);
        return;
      }
    }
    const now = new Date().toISOString();
    const cloned: MutashabihatGroup = {
      ...activeGroup,
      id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${activeGroup.title} (نسخة)`,
      source: 'user',
      isApproved: true,
      createdAt: now,
      updatedAt: now,
    };
    saveUserGroup(cloned);
    setUserGroups(loadUserGroups());
    setActiveGroupId(cloned.id);
  }, [activeGroup]);

  // Delete active user group
  const handleConfirmDeleteGroup = () => {
    if (activeGroup.source !== 'user') return;
    deleteUserGroup(activeGroup.id);
    const remainingUser = loadUserGroups();
    setUserGroups(remainingUser);
    setConfirmDeleteOpen(false);
    const nextFallback = remainingUser[0] || curatedGroups[0];
    if (nextFallback) {
      setActiveGroupId(nextFallback.id);
    }
  };

  // Palette handlers
  const handleAddColor = (item: { name: string; color: string }) => {
    const updated = addColorPaletteItem(item);
    setPalette(updated);
    setSelectedColorId(updated[updated.length - 1]?.id || null);
  };

  const handleUpdateColor = (colorId: string, patch: { name?: string; color?: string }) => {
    setPalette(updateColorPaletteItem(colorId, patch));
  };

  const handleDeleteColor = (colorId: string) => {
    const res = deleteColorPaletteItem(colorId);
    setPalette(res.newPalette);
    setUserGroups(loadUserGroups());
    if (selectedColorId === colorId) {
      setSelectedColorId(res.newPalette[0]?.id || null);
    }
  };

  // Backup handlers
  const handleExportData = () => {
    const dataStr = exportMutashabihatData();
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quran_mutashabihat_backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = () => {
    if (!importJsonText.trim()) return;
    const res = importMutashabihatData(importJsonText);
    if (res.success) {
      setBackupMessage({ type: 'success', text: res.message });
      refreshStorage();
      setTimeout(() => {
        setIsBackupModalOpen(false);
        setBackupMessage(null);
        setImportJsonText('');
      }, 1200);
    } else {
      setBackupMessage({ type: 'error', text: res.message });
    }
  };

  // Filtered groups in switcher dropdown
  const filteredSwitcherGroups = useMemo(() => {
    const q = groupFilterQuery.trim().toLowerCase();
    if (!q) return allGroups;
    return allGroups.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.commonPhrase.toLowerCase().includes(q) ||
        g.occurrences.some((o) => o.surahName.toLowerCase().includes(q))
    );
  }, [allGroups, groupFilterQuery]);

  const userList = useMemo(
    () => filteredSwitcherGroups.filter((g) => g.source === 'user'),
    [filteredSwitcherGroups]
  );
  const curatedList = useMemo(
    () => filteredSwitcherGroups.filter((g) => g.source !== 'user'),
    [filteredSwitcherGroups]
  );

  return (
    <div className="w-full space-y-3 font-sans-arabic min-w-0" dir="rtl">
      {/* 1. Slim Studio Top Bar */}
      <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-1.5 h-5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
            <h1 className="text-base sm:text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
              مختبر المتشابهات
            </h1>
          </div>

          {/* Instant Group Switcher Dropdown */}
          <div className="relative" ref={groupMenuRef}>
            <button
              type="button"
              onClick={() => setIsGroupMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] text-xs font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#183130] transition-colors cursor-pointer max-w-[280px] sm:max-w-[360px]"
            >
              <span className="truncate font-bold">{activeGroup.title}</span>
              <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] shrink-0">
                {activeGroup.occurrences.length} مواضع
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#7B8885] shrink-0" />
            </button>

            {isGroupMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-80 sm:w-96 z-40 bg-[#FFFFFF] dark:bg-[#162C29] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] shadow-lg overflow-hidden">
                <div className="p-2.5 border-b border-[#E8E2D6] dark:border-[#23302D]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7B8885]" />
                    <input
                      type="text"
                      value={groupFilterQuery}
                      onChange={(e) => setGroupFilterQuery(e.target.value)}
                      placeholder="تصفية المجموعات..."
                      autoFocus
                      className="w-full pr-8 pl-2.5 py-1.5 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                    />
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                  {userList.length > 0 && (
                    <div>
                      <div className="px-3 py-1.5 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] bg-[#F7F4EA] dark:bg-[#121C1B]">
                        مجموعاتي ({userList.length})
                      </div>
                      {userList.map((g) => {
                        const isActive = g.id === activeGroup.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              setActiveGroupId(g.id);
                              setIsGroupMenuOpen(false);
                              setGroupFilterQuery('');
                            }}
                            className={`w-full text-right px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] font-bold'
                                : 'text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B]'
                            }`}
                          >
                            <span className="truncate">{g.title}</span>
                            <span className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#B7C1BC]">
                              {g.occurrences.length}
                              {isActive && <Check className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {curatedList.length > 0 && (
                    <div>
                      <div className="px-3 py-1.5 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] bg-[#F7F4EA] dark:bg-[#121C1B]">
                        المراجع التراثية ({curatedList.length})
                      </div>
                      {curatedList.map((g) => {
                        const isActive = g.id === activeGroup.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              setActiveGroupId(g.id);
                              setIsGroupMenuOpen(false);
                              setGroupFilterQuery('');
                            }}
                            className={`w-full text-right px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] font-bold'
                                : 'text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B]'
                            }`}
                          >
                            <span className="truncate">{g.title}</span>
                            <span className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#B7C1BC]">
                              {g.occurrences.length}
                              {isActive && <Check className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {filteredSwitcherGroups.length === 0 && (
                    <div className="p-4 text-center text-xs text-[#7B8885]">
                      لا توجد مجموعات مطابقة.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Studio Primary Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCreateNewGroup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>مجموعة جديدة</span>
          </button>

          <button
            type="button"
            onClick={() => setIsBackupModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] transition-colors cursor-pointer whitespace-nowrap"
            title="تصدير واستيراد المجموعات والتلوينات"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">تصدير / استيراد</span>
          </button>
        </div>
      </div>

      {/* Mobile Pane Switcher (keeps context unified on small screens) */}
      <div className="lg:hidden flex items-center gap-1 p-1 bg-[#F1ECE0] dark:bg-[#121C1B] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
        <button
          type="button"
          onClick={() => setMobilePane('compare')}
          className={`flex-1 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
            mobilePane === 'compare'
              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
              : 'text-[#53605E] dark:text-[#B7C1BC]'
          }`}
        >
          المقارنة ({activeGroup.occurrences.length})
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('collect')}
          className={`flex-1 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
            mobilePane === 'collect'
              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
              : 'text-[#53605E] dark:text-[#B7C1BC]'
          }`}
        >
          جامع الآيات بالبحث
        </button>
      </div>

      {/* 2. Unified Split Workspace: Collector Sidebar (28%) + Central Comparison Studio (72% or 100%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {isCollectorOpen && (
          <div
            className={`${
              mobilePane === 'collect' ? 'block' : 'hidden'
            } lg:block lg:col-span-4 min-w-0`}
          >
            <VerseCollectorPanel
              corpus={corpus}
              reading={reading}
              activeGroup={activeGroup}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              unifiedSearch={{
                ...unifiedSearch,
                mushafRasmRules: activeRasmRules,
              }}
              onAddLocation={handleAddLocation}
              onRemoveLocation={handleRemoveLocationByRef}
              onOpenInReader={onOpenInReader}
              onCollapse={() => setIsCollectorOpen(false)}
              focusNonce={collectorFocusNonce}
            />
          </div>
        )}

        <div
          className={`${mobilePane === 'compare' ? 'block' : 'hidden'} lg:block ${
            isCollectorOpen ? 'lg:col-span-8' : 'lg:col-span-12'
          } min-w-0`}
        >
          <ComparisonStudioCanvas
            group={activeGroup}
            palette={palette}
            selectedColorId={selectedColorId}
            onSelectColor={(id) => setSelectedColorId(id)}
            onAddColor={handleAddColor}
            onUpdateColor={handleUpdateColor}
            onDeleteColor={handleDeleteColor}
            onUpdateGroup={(patch) => persistGroupUpdate({ ...activeGroup, ...patch })}
            onRemoveOccurrence={handleRemoveOccurrence}
            onReorderOccurrences={handleReorderOccurrences}
            onUpdateOccurrenceRanges={handleUpdateOccurrenceRanges}
            onUpdateOccurrenceNote={handleUpdateOccurrenceNote}
            onDuplicateGroup={handleDuplicateGroup}
            onDeleteGroup={
              activeGroup.source === 'user' ? () => setConfirmDeleteOpen(true) : undefined
            }
            onOpenInReader={onOpenInReader}
            isCollectorOpen={isCollectorOpen}
            onToggleCollector={() => setIsCollectorOpen((v) => !v)}
            isMapOpen={isMapOpen}
            onToggleMap={() => setIsMapOpen((v) => !v)}
          />
        </div>
      </div>

      {/* Delete Group Confirmation Modal */}
      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans-arabic">
          <div className="w-full max-w-sm bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-4 shadow-xl space-y-3 text-xs">
            <div className="flex items-center gap-2 text-[#BE123C] dark:text-[#F43F5E]">
              <Trash2 className="w-4 h-4" />
              <h3 className="font-bold text-sm">حذف المجموعة</h3>
            </div>
            <p className="text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              هل تريد حذف المجموعة «{activeGroup.title}» نهائياً من مجموعاتك المحفوظة؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteGroup}
                className="px-3 py-1.5 rounded-[6px] font-bold bg-[#BE123C] text-white hover:bg-rose-800 cursor-pointer"
              >
                حذف المجموعة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backup & Export/Import Modal */}
      {isBackupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans-arabic">
          <div className="w-full max-w-lg bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-5 shadow-xl space-y-3.5">
            <div className="flex items-center justify-between pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
              <h3 className="font-bold text-base font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                تصدير واستيراد المجموعات والتلوينات
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsBackupModalOpen(false);
                  setBackupMessage(null);
                }}
                className="text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {backupMessage && (
              <div
                className={`p-2.5 rounded-[6px] text-xs ${
                  backupMessage.type === 'success'
                    ? 'bg-emerald-500/15 text-[#15803D] dark:text-[#22C55E] border border-emerald-600/30'
                    : 'bg-rose-500/15 text-[#BE123C] dark:text-[#F43F5E] border border-rose-600/30'
                }`}
              >
                {backupMessage.text}
              </div>
            )}

            <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
              <span className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] block">
                تصدير نسخة احتياطية (JSON)
              </span>
              <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                يشمل جميع مجموعاتك المحفوظة وتلويناتها ولوحة الألوان المخصصة.
              </p>
              <button
                type="button"
                onClick={handleExportData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل ملف النسخة</span>
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                استيراد نسخة احتياطية سابقة
              </span>
              <textarea
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder="الصق محتوى ملف JSON هنا للاستيراد..."
                rows={4}
                className="w-full p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-mono text-[11px] outline-none focus:ring-1 focus:ring-[#1A5C5C]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBackupModalOpen(false)}
                  className="px-3 py-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={!importJsonText.trim()}
                  onClick={handleImportSubmit}
                  className="px-4 py-1.5 rounded-[6px] font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] disabled:opacity-40 cursor-pointer"
                >
                  استيراد البيانات
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
