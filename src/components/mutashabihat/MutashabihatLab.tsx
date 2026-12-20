import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import {
  MutashabihatGroup,
  ColorPaletteItem,
  WordHighlightRange,
  PersonalVerseNote,
} from '../../types/mutashabihat';
import {
  getCuratedMutashabihatGroups,
  createQuranLocation,
} from '../../utils/mutashabihatEngine';
import { useUnifiedSearchState } from '../../hooks/useUnifiedSearchState';
import {
  getSharedSearchEngine,
  MushafRasmRulesConfig,
  OrthographicRulesConfig,
  parseSearchQuery,
  resolveMushafRasmRules,
  resolveOrthographicRules,
  SearchMode,
} from '../../search';
import {
  loadUserGroups,
  saveUserGroup,
  deleteUserGroup,
  duplicateUserGroup,
  loadColorPalette,
  exportMutashabihatData,
  importMutashabihatData,
  loadPersonalNotesForGroup,
  loadAllPersonalNotes,
  addPersonalVerseNote,
  updatePersonalVerseNote,
  deletePersonalVerseNote,
  cloneGroupPersonalNotes,
} from '../../utils/mutashabihatStorage';
import { VerseCollectorPanel } from './VerseCollectorPanel';
import {
  ComparisonStudioCanvas,
  type ComparisonViewExportState,
} from './ComparisonStudioCanvas';
import { ExportMenu } from '../export/ExportMenu';
import {
  buildMutashabihatCatalogExportPayload,
  buildMutashabihatGroupComparisonExportPayload,
  type ExportMushafMeta,
  type ExportScopeOption,
} from '../../export';
import { ResearchCard } from '../ui/ResearchCard';
import { ResearchButton } from '../ui/ResearchButton';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ManuscriptCorner } from '../ui/ManuscriptCorner';
import { Modal } from '../overlay/Modal';
import {
  Plus,
  Download,
  ChevronDown,
  Search,
  Check,
  X,
  Trash2,
} from 'lucide-react';

export function filterMutashabihatSwitcherGroups(
  groups: MutashabihatGroup[],
  filterQuery: string,
  orthographicRules?: Partial<OrthographicRulesConfig>,
  activeOptions?: {
    mode?: SearchMode;
    mushafRasmRules?: Partial<MushafRasmRulesConfig>;
  }
): MutashabihatGroup[] {
  const trimmed = filterQuery.trim();
  if (!trimmed) return groups;

  const activeMode: SearchMode =
    activeOptions?.mode === 'mushaf_rasm' ? 'mushaf_rasm' : 'orthographic';

  const parsed = parseSearchQuery(filterQuery, { mode: activeMode });
  if (parsed.kind === 'empty') return groups;
  if (parsed.kind === 'invalid') return [];

  const resolvedOrthoRules: OrthographicRulesConfig = {
    ...resolveOrthographicRules(orthographicRules),
    matchScope: 'partial',
  };

  const resolvedRasmRules: MushafRasmRulesConfig | undefined =
    activeMode === 'mushaf_rasm'
      ? {
          ...resolveMushafRasmRules(activeOptions?.mushafRasmRules),
          matchScope: 'partial',
        }
      : undefined;

  const textSearchOptions =
    activeMode === 'mushaf_rasm'
      ? ({
          mode: 'mushaf_rasm',
          mushafRasmRules: resolvedRasmRules,
          dotlessSearch: false,
        } as const)
      : ({
          mode: 'orthographic',
          orthographicRules: resolvedOrthoRules,
          dotlessSearch: false,
        } as const);

  const surahNameSearchOptions = {
    mode: 'orthographic' as const,
    orthographicRules: resolvedOrthoRules,
    dotlessSearch: false,
  };

  const engine = getSharedSearchEngine();
  const normalizedQuery = filterQuery.toLowerCase();

  return groups.filter(
    (g) =>
      engine.isTextMatch(g.title.toLowerCase(), normalizedQuery, textSearchOptions) ||
      engine.isTextMatch(g.commonPhrase.toLowerCase(), normalizedQuery, textSearchOptions) ||
      g.occurrences.some((o) =>
        engine.isTextMatch(o.surahName.toLowerCase(), normalizedQuery, surahNameSearchOptions)
      )
  );
}

interface MutashabihatLabProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

export const MutashabihatLab: React.FC<MutashabihatLabProps> = ({ onOpenInReader }) => {
  const { corpus, activeMushaf, activeMeta } = useQuranCorpus();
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
  const [comparisonViewState, setComparisonViewState] = useState<ComparisonViewExportState>({
    viewMode: 'parallel',
    showDiff: false,
    isColoringMode: false,
    referenceIndex: 0,
    pairIdxA: 0,
    pairIdxB: 1,
  });

  // Group Switcher Dropdown State
  const [isGroupMenuOpen, setIsGroupMenuOpen] = useState<boolean>(false);
  const [groupFilterQuery, setGroupFilterQuery] = useState<string>('');
  const groupMenuRef = useRef<HTMLDivElement | null>(null);

  const [personalNotesByVerse, setPersonalNotesByVerse] = useState<
    Record<string, PersonalVerseNote[]>
  >(() => loadPersonalNotesForGroup(activeGroup.id));

  useEffect(() => {
    setPersonalNotesByVerse(loadPersonalNotesForGroup(activeGroup.id));
  }, [activeGroup.id]);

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
    setPersonalNotesByVerse(loadPersonalNotesForGroup(activeGroup.id));
  }, [activeGroup.id]);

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

  // Personal verse notes handlers (bound permanently to group + surah:verse)
  const handleAddPersonalNote = useCallback(
    (surahNumber: number, verseNumber: number, text: string) => {
      addPersonalVerseNote(activeGroup.id, surahNumber, verseNumber, text);
      setPersonalNotesByVerse(loadPersonalNotesForGroup(activeGroup.id));
    },
    [activeGroup.id]
  );

  const handleUpdatePersonalNote = useCallback(
    (surahNumber: number, verseNumber: number, noteId: string, text: string) => {
      updatePersonalVerseNote(activeGroup.id, surahNumber, verseNumber, noteId, text);
      setPersonalNotesByVerse(loadPersonalNotesForGroup(activeGroup.id));
    },
    [activeGroup.id]
  );

  const handleDeletePersonalNote = useCallback(
    (surahNumber: number, verseNumber: number, noteId: string) => {
      deletePersonalVerseNote(activeGroup.id, surahNumber, verseNumber, noteId);
      setPersonalNotesByVerse(loadPersonalNotesForGroup(activeGroup.id));
    },
    [activeGroup.id]
  );

  // Duplicate active group
  const handleDuplicateGroup = useCallback(() => {
    if (activeGroup.source === 'user') {
      const cloned = duplicateUserGroup(activeGroup.id);
      if (cloned) {
        cloneGroupPersonalNotes(activeGroup.id, cloned.id);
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
    cloneGroupPersonalNotes(activeGroup.id, cloned.id);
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

  // Palette is fixed to the 3 unified criteria (shared green, deleted red hatch, added blue hatch)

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
    return filterMutashabihatSwitcherGroups(
      allGroups,
      groupFilterQuery,
      unifiedSearch.orthographicRules,
      {
        mode: unifiedSearch.searchMode,
        mushafRasmRules: activeRasmRules,
      }
    );
  }, [
    allGroups,
    groupFilterQuery,
    unifiedSearch.orthographicRules,
    unifiedSearch.searchMode,
    activeRasmRules,
  ]);

  const userList = useMemo(
    () => filteredSwitcherGroups.filter((g) => g.source === 'user'),
    [filteredSwitcherGroups]
  );
  const curatedList = useMemo(
    () => filteredSwitcherGroups.filter((g) => g.source !== 'user'),
    [filteredSwitcherGroups]
  );

  const exportMushafMeta = useMemo<ExportMushafMeta>(
    () => ({
      id: activeMushaf,
      name: activeMeta?.name || (activeMushaf === 'madani' ? 'المصحف المدني' : 'المصحف الكوفي'),
      riwayah: activeMeta?.riwayah,
    }),
    [activeMushaf, activeMeta?.name, activeMeta?.riwayah]
  );

  const buildGroupedPersonalNotesMap = useCallback(() => {
    const flat = loadAllPersonalNotes();
    const grouped: Record<string, Record<string, PersonalVerseNote[]>> = {};
    for (const [fullKey, notes] of Object.entries(flat)) {
      const sep = fullKey.indexOf('::');
      if (sep <= 0) continue;
      const gId = fullKey.slice(0, sep);
      const vKey = fullKey.slice(sep + 2);
      if (!grouped[gId]) grouped[gId] = {};
      grouped[gId][vKey] = notes;
    }
    return grouped;
  }, []);

  const labExportScopes = useMemo<ExportScopeOption[]>(() => {
    const scopes: ExportScopeOption[] = [];
    const hasFilter = groupFilterQuery.trim().length > 0;
    const activePairCount =
      comparisonViewState.viewMode === 'pair' && activeGroup.occurrences.length >= 2
        ? 2
        : activeGroup.occurrences.length;

    if (activeGroup.occurrences.length > 0) {
      scopes.push({
        scope: 'selected',
        label: `المقارنة النشطة: ${activeGroup.title}`,
        count: activePairCount,
        totalAvailableCount: activeGroup.occurrences.length,
        description:
          comparisonViewState.viewMode === 'pair' && activeGroup.occurrences.length >= 2
            ? 'يصدّر المقارنة الثنائية النشطة مع الفروق والشواهد والتلوينات والملاحظات.'
            : 'يصدّر جميع مواضع المجموعة النشطة والفروق والشواهد والتلوينات والملاحظات.',
        buildPayload: () =>
          buildMutashabihatGroupComparisonExportPayload({
            group: activeGroup,
            palette,
            viewMode: comparisonViewState.viewMode,
            showDiff: comparisonViewState.showDiff,
            isColoringMode: comparisonViewState.isColoringMode,
            referenceIndex: comparisonViewState.referenceIndex,
            pairIdxA: comparisonViewState.pairIdxA,
            pairIdxB: comparisonViewState.pairIdxB,
            personalNotesByVerse,
            mushaf: exportMushafMeta,
            searchMode: unifiedSearch.searchMode,
            scope: 'selected',
          }),
      });
    }

    if (hasFilter) {
      scopes.push({
        scope: 'filtered',
        label: `المجموعات المطابقة للتصفية (${filteredSwitcherGroups.length})`,
        count: filteredSwitcherGroups.length,
        totalAvailableCount: allGroups.length,
        description: 'يصدّر فهرس المجموعات المصفّاة ومواضعها وتوزيع التصنيفات والسور.',
        buildPayload: () =>
          buildMutashabihatCatalogExportPayload({
            groups: filteredSwitcherGroups,
            totalAvailableGroups: allGroups.length,
            scope: 'filtered',
            mushaf: exportMushafMeta,
            searchMode: unifiedSearch.searchMode,
            filterQuery: groupFilterQuery,
            allPersonalNotesByGroup: buildGroupedPersonalNotesMap(),
          }),
      });
    }

    scopes.push({
      scope: 'all',
      label: `فهرس وإحصاءات جميع المجموعات (${allGroups.length})`,
      count: allGroups.length,
      totalAvailableCount: allGroups.length,
      description: 'يشمل المجموعات الشخصية والمراجع التراثية وجميع المواضع والإحصاءات.',
      buildPayload: () =>
        buildMutashabihatCatalogExportPayload({
          groups: allGroups,
          totalAvailableGroups: allGroups.length,
          scope: 'all',
          mushaf: exportMushafMeta,
          searchMode: unifiedSearch.searchMode,
          allPersonalNotesByGroup: buildGroupedPersonalNotesMap(),
        }),
    });

    return scopes;
  }, [
    groupFilterQuery,
    comparisonViewState,
    activeGroup,
    palette,
    personalNotesByVerse,
    exportMushafMeta,
    unifiedSearch.searchMode,
    filteredSwitcherGroups,
    allGroups,
    buildGroupedPersonalNotesMap,
  ]);

  return (
    <div className="w-full space-y-3 font-sans-arabic min-w-0" dir="rtl">
      {/* 1. Slim Studio Top Bar */}
      <ResearchCard padding="none" withCorners className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-1.5 h-5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs" />
            <h1 className="font-cat-large-h3-resp font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] whitespace-nowrap">
              مختبر المتشابهات
            </h1>
          </div>

          {/* Instant Group Switcher Dropdown */}
          <div className="relative" ref={groupMenuRef}>
            <button
              type="button"
              onClick={() => setIsGroupMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] text-xs font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#142825] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#EDE8D8] dark:hover:bg-[#1B3330] transition-colors cursor-pointer max-w-[280px] sm:max-w-[360px]"
            >
              <span className="truncate font-bold">{activeGroup.title}</span>
              <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
              <span className="tabular-nums text-[#53605E] dark:text-[#B7C1BC] shrink-0">
                {activeGroup.occurrences.length} مواضع
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#7B8885] shrink-0" />
            </button>

            {isGroupMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-80 sm:w-96 z-40 bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] shadow-lg overflow-hidden">
                <div className="p-2.5 bg-[#F1ECE0]/85 dark:bg-[#142825] border-b border-[#DED8C9] dark:border-[#33433F]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7B8885]" />
                    <input
                      type="text"
                      value={groupFilterQuery}
                      onChange={(e) => setGroupFilterQuery(e.target.value)}
                      placeholder="تصفية المجموعات..."
                      autoFocus
                      className="w-full pr-8 pl-2.5 py-1.5 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:border-[#1A5C5C]"
                    />
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-[#E8E2D6] dark:divide-[#23302D]">
                  {userList.length > 0 && (
                    <div>
                      <div className="px-3 py-1.5 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] bg-[#F1ECE0] dark:bg-[#142825]">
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
                      <div className="px-3 py-1.5 text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] bg-[#F1ECE0] dark:bg-[#142825]">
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
          <ResearchButton
            type="button"
            variant="primary"
            size="sm"
            onClick={handleCreateNewGroup}
            icon={<Plus className="w-3.5 h-3.5" />}
            className="font-bold"
          >
            <span>مجموعة جديدة</span>
          </ResearchButton>

          <ExportMenu
            scopes={labExportScopes}
            defaultScope={
              groupFilterQuery.trim().length > 0
                ? 'filtered'
                : activeGroup.occurrences.length > 0
                  ? 'selected'
                  : 'all'
            }
            buttonLabel="تصدير النتائج"
            fileName={`mutashabihat_${activeMushaf}`}
            variant="secondary"
            size="sm"
          />

          <ResearchButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setIsBackupModalOpen(true)}
            icon={<Download className="w-3.5 h-3.5" />}
            title="نسخة احتياطية واستيراد JSON للمجموعات والتلوينات"
            className="bg-[#F1ECE0] dark:bg-[#142825] hover:bg-[#EDE8D8] dark:hover:bg-[#1B3330]"
          >
            <span className="hidden sm:inline">نسخة احتياطية</span>
          </ResearchButton>
        </div>
      </ResearchCard>

      {/* Mobile Pane Switcher (keeps context unified on small screens) */}
      <div className="lg:hidden">
        <SegmentedControl
          size="sm"
          fullWidth
          value={mobilePane}
          onChange={setMobilePane}
          options={[
            { value: 'compare', label: `المقارنة (${activeGroup.occurrences.length})` },
            { value: 'collect', label: 'جامع الآيات بالبحث' },
          ]}
        />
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
              mushaf={exportMushafMeta}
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
            onUpdateGroup={(patch) => persistGroupUpdate({ ...activeGroup, ...patch })}
            onRemoveOccurrence={handleRemoveOccurrence}
            onReorderOccurrences={handleReorderOccurrences}
            onUpdateOccurrenceRanges={handleUpdateOccurrenceRanges}
            personalNotesByVerse={personalNotesByVerse}
            onAddPersonalNote={handleAddPersonalNote}
            onUpdatePersonalNote={handleUpdatePersonalNote}
            onDeletePersonalNote={handleDeletePersonalNote}
            onDuplicateGroup={handleDuplicateGroup}
            onDeleteGroup={
              activeGroup.source === 'user' ? () => setConfirmDeleteOpen(true) : undefined
            }
            onOpenInReader={onOpenInReader}
            isCollectorOpen={isCollectorOpen}
            onToggleCollector={() => setIsCollectorOpen((v) => !v)}
            isMapOpen={isMapOpen}
            onToggleMap={() => setIsMapOpen((v) => !v)}
            mushaf={exportMushafMeta}
            searchMode={unifiedSearch.searchMode}
            onComparisonViewStateChange={setComparisonViewState}
          />
        </div>
      </div>

      {/* Delete Group Confirmation Modal */}
      <Modal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        maxWidth="sm"
        ariaLabel="حذف المجموعة"
        className="text-xs"
      >
        <div className="px-4 py-3 bg-[#FBF9F2] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between gap-2 text-[#BE123C] dark:text-[#F43F5E]">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 shrink-0" />
            <h3 className="font-bold text-sm">حذف المجموعة</h3>
          </div>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(false)}
            aria-label="إغلاق"
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
            هل تريد حذف المجموعة «{activeGroup.title}» نهائياً من مجموعاتك المحفوظة؟
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteGroup}
              className="px-3 py-1.5 rounded-[6px] font-bold bg-[#BE123C] text-[#F4F0E7] hover:bg-rose-800 cursor-pointer"
            >
              حذف المجموعة
            </button>
          </div>
        </div>
      </Modal>

      {/* Backup & Export/Import Modal */}
      <Modal
        isOpen={isBackupModalOpen}
        onClose={() => {
          setIsBackupModalOpen(false);
          setBackupMessage(null);
        }}
        maxWidth="lg"
        ariaLabel="تصدير واستيراد المجموعات والتلوينات"
      >
        <ManuscriptCorner position="top-right" />
        <ManuscriptCorner position="bottom-left" />
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#FBF9F2] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#33433F]">
          <h3 className="font-bold text-base font-heading text-[#0F1419] dark:text-[#F4F0E7]">
            تصدير واستيراد المجموعات والتلوينات
          </h3>
          <button
            type="button"
            onClick={() => {
              setIsBackupModalOpen(false);
              setBackupMessage(null);
            }}
            aria-label="إغلاق"
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

            <div className="p-5 space-y-3.5">
              {backupMessage && (
                <div
                  className={`p-2.5 rounded-[6px] text-xs ${
                    backupMessage.type === 'success'
                      ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#15803D] dark:text-[#22C55E] border border-[#15803D]/30'
                      : 'bg-rose-500/15 text-[#BE123C] dark:text-[#F43F5E] border border-rose-600/30'
                  }`}
                >
                  {backupMessage.text}
                </div>
              )}

              <div className="p-3.5 rounded-[6px] bg-[#F1ECE0]/75 dark:bg-[#142825] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
                <span className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] block">
                  تصدير نسخة احتياطية (JSON)
                </span>
                <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                  يشمل جميع مجموعاتك المحفوظة وتلويناتها ولوحة المعايير المعتمدة.
                </p>
                <ResearchButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleExportData}
                  icon={<Download className="w-3.5 h-3.5" />}
                  className="font-bold"
                >
                  <span>تحميل ملف النسخة</span>
                </ResearchButton>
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
                    className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#142825] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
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
      </Modal>
    </div>
  );
};
