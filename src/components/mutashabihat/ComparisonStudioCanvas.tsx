import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MutashabihatGroup,
  ColorPaletteItem,
  WordHighlightRange,
  SimilarityCategory,
  SIMILARITY_CATEGORY_LABELS,
  PersonalVerseNote,
} from '../../types/mutashabihat';
import {
  loadPersonalNotesForGroup,
  addPersonalVerseNote,
  updatePersonalVerseNote,
  deletePersonalVerseNote,
} from '../../utils/mutashabihatStorage';
import {
  buildAnchoredParallelVisualDiff,
  buildPairVisualDiff,
  VisualDiffRole,
} from '../../utils/mutashabihatDiffVisual';
import { DiffHighlightedQuranText, getDiffRoleVisualStyle } from './DiffHighlightedQuranText';
import { isDarkThemeActive } from '../../search/cssHighlightRegistry';
import { formatSurahName } from '../../utils/arabic';
import { QuranVerseColorWorkbench, SelectionSummaryInfo } from './QuranVerseColorWorkbench';
import { getUthmaniWords } from '../../utils/mutashabihatColorEngine';
import {
  ManualWordSelectionState,
  createInitialSelectionState,
  makeWordSelectionId,
  parseWordSelectionId,
  applyNormalWordClick,
  applyCtrlWordClick,
  applyShiftWordClick,
  clearWordSelection,
  undoWordSelection,
  reconcileSelectionWithOrderedWords,
  groupSelectedWordsIntoRuns,
  applyColorToWordRuns,
  removeColorFromWordRuns,
} from '../../utils/manualWordSelection';
import { ColorPaletteManager } from './ColorPaletteManager';
import { MushafPositionsSlot } from './MushafPositionsSlot';
import { ResearchCard } from '../ui/ResearchCard';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Modal } from '../overlay/Modal';
import {
  Rows3,
  Columns2,
  GitCompare,
  Palette,
  ZoomIn,
  ZoomOut,
  MapPin,
  PanelRightOpen,
  ArrowUp,
  ArrowDown,
  BookOpen,
  Trash2,
  Copy,
  FileEdit,
  Pencil,
  Check,
  X,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { ExportMenu } from '../export/ExportMenu';
import {
  buildMutashabihatGroupComparisonExportPayload,
  type ExportMushafMeta,
  type ExportScopeOption,
} from '../../export';
import type { SearchMode } from '../../search';

export interface ComparisonViewExportState {
  viewMode: 'parallel' | 'pair';
  showDiff: boolean;
  isColoringMode: boolean;
  referenceIndex: number;
  pairIdxA: number;
  pairIdxB: number;
}

interface ComparisonStudioCanvasProps {
  group: MutashabihatGroup;
  palette: ColorPaletteItem[];
  selectedColorId: string | null;
  onSelectColor: (id: string) => void;
  onAddColor?: (item: { name: string; color: string }) => void;
  onUpdateColor?: (colorId: string, patch: { name?: string; color?: string }) => void;
  onDeleteColor?: (colorId: string) => void;
  onUpdateGroup: (patch: Partial<MutashabihatGroup>) => void;
  onRemoveOccurrence: (index: number) => void;
  onReorderOccurrences: (fromIndex: number, toIndex: number) => void;
  onUpdateOccurrenceRanges: (index: number, ranges: WordHighlightRange[]) => void;
  personalNotesByVerse?: Record<string, PersonalVerseNote[]>;
  onAddPersonalNote?: (surahNumber: number, verseNumber: number, text: string) => void;
  onUpdatePersonalNote?: (surahNumber: number, verseNumber: number, noteId: string, text: string) => void;
  onDeletePersonalNote?: (surahNumber: number, verseNumber: number, noteId: string) => void;
  onDuplicateGroup: () => void;
  onDeleteGroup?: () => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  isCollectorOpen: boolean;
  onToggleCollector: () => void;
  isMapOpen: boolean;
  onToggleMap: () => void;
  initialShowDiff?: boolean;
  initialColoringMode?: boolean;
  mushaf?: ExportMushafMeta;
  searchMode?: SearchMode;
  onComparisonViewStateChange?: (state: ComparisonViewExportState) => void;
}

const EMPTY_RANGES: WordHighlightRange[] = [];

const DiffLegendSwatch: React.FC<{ role: VisualDiffRole; dark: boolean }> = ({ role, dark }) => (
  <span
    aria-hidden="true"
    className="inline-block w-5 h-4 rounded-[3px] border border-[#C9BFA9] dark:border-[#3E524D] shrink-0"
    style={getDiffRoleVisualStyle(role, dark)}
  />
);

export const ComparisonStudioCanvas: React.FC<ComparisonStudioCanvasProps> = ({
  group,
  palette,
  selectedColorId,
  onSelectColor,
  onAddColor,
  onUpdateColor,
  onDeleteColor,
  onUpdateGroup,
  onRemoveOccurrence,
  onReorderOccurrences,
  onUpdateOccurrenceRanges,
  personalNotesByVerse,
  onAddPersonalNote,
  onUpdatePersonalNote,
  onDeletePersonalNote,
  onDuplicateGroup,
  onDeleteGroup,
  onOpenInReader,
  isCollectorOpen,
  onToggleCollector,
  isMapOpen,
  onToggleMap,
  initialShowDiff = false,
  initialColoringMode = false,
  mushaf,
  searchMode,
  onComparisonViewStateChange,
}) => {
  // Default: Pure Uthmani text first (no diff, no manual coloring active until toggled)
  const [viewMode, setViewMode] = useState<'parallel' | 'pair'>('parallel');
  const [showDiff, setShowDiff] = useState<boolean>(initialShowDiff);
  const [isColoringMode, setIsColoringMode] = useState<boolean>(initialColoringMode);
  const [fontSize, setFontSize] = useState<number>(24);

  // Pairwise selection indices
  const [pairIdxA, setPairIdxA] = useState<number>(0);
  const [pairIdxB, setPairIdxB] = useState<number>(1);

  // Inline title & summary editing
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(false);
  const [draftTitle, setDraftTitle] = useState<string>(group.title);
  const [isEditingSummary, setIsEditingSummary] = useState<boolean>(false);
  const [draftSummary, setDraftSummary] = useState<string>(group.differencesSummary || '');

  // Personal notes state (supports controlled props + direct localStorage fallback)
  const [internalNotesMap, setInternalNotesMap] = useState<Record<string, PersonalVerseNote[]>>(
    () => loadPersonalNotesForGroup(group.id)
  );
  const [addingNoteVerseKey, setAddingNoteVerseKey] = useState<string | null>(null);
  const [draftNewNoteText, setDraftNewNoteText] = useState<string>('');
  const [editingNoteTarget, setEditingNoteTarget] = useState<{
    verseKey: string;
    noteId: string;
  } | null>(null);
  const [draftEditNoteText, setDraftEditNoteText] = useState<string>('');

  // Reference verse selection for comparison direction (non-destructive comparison state)
  const [referenceVerseKey, setReferenceVerseKey] = useState<string | null>(null);

  // Unified internal delete confirmation dialog state (verses + notes)
  type PendingDeleteTarget =
    | {
        kind: 'verse';
        index: number;
        verseLabel: string;
      }
    | {
        kind: 'note';
        surahNumber: number;
        verseNumber: number;
        noteId: string;
        notePreview: string;
      };
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState<boolean>(false);
  const confirmDeleteLockRef = useRef<boolean>(false);
  const cancelDeleteBtnRef = useRef<HTMLButtonElement | null>(null);

  // Unified manual word selection state shared across all verses in this group
  const [manualSelectionState, setManualSelectionState] = useState<ManualWordSelectionState>(
    createInitialSelectionState
  );

  useEffect(() => {
    setInternalNotesMap(loadPersonalNotesForGroup(group.id));
    setAddingNoteVerseKey(null);
    setDraftNewNoteText('');
    setEditingNoteTarget(null);
    setDraftEditNoteText('');
    setReferenceVerseKey(null);
    setPendingDelete(null);
    setIsConfirmingDelete(false);
    confirmDeleteLockRef.current = false;
    setManualSelectionState(createInitialSelectionState());
  }, [group.id]);

  useEffect(() => {
    if (pendingDelete) {
      requestAnimationFrame(() => {
        cancelDeleteBtnRef.current?.focus();
      });
    }
  }, [pendingDelete]);

  const resolvedNotesMap = personalNotesByVerse ?? internalNotesMap;

  const handleSaveNewPersonalNote = (surahNumber: number, verseNumber: number) => {
    const trimmed = draftNewNoteText.trim();
    if (!trimmed) {
      setAddingNoteVerseKey(null);
      setDraftNewNoteText('');
      return;
    }
    if (onAddPersonalNote) {
      onAddPersonalNote(surahNumber, verseNumber, trimmed);
    } else {
      addPersonalVerseNote(group.id, surahNumber, verseNumber, trimmed);
      setInternalNotesMap(loadPersonalNotesForGroup(group.id));
    }
    setAddingNoteVerseKey(null);
    setDraftNewNoteText('');
  };

  const handleSaveEditedPersonalNote = (
    surahNumber: number,
    verseNumber: number,
    noteId: string
  ) => {
    const trimmed = draftEditNoteText.trim();
    if (onUpdatePersonalNote) {
      onUpdatePersonalNote(surahNumber, verseNumber, noteId, trimmed);
    } else {
      updatePersonalVerseNote(group.id, surahNumber, verseNumber, noteId, trimmed);
      setInternalNotesMap(loadPersonalNotesForGroup(group.id));
    }
    setEditingNoteTarget(null);
    setDraftEditNoteText('');
  };

  const handleDeletePersonalNoteItem = (
    surahNumber: number,
    verseNumber: number,
    noteId: string
  ) => {
    if (onDeletePersonalNote) {
      onDeletePersonalNote(surahNumber, verseNumber, noteId);
    } else {
      deletePersonalVerseNote(group.id, surahNumber, verseNumber, noteId);
      setInternalNotesMap(loadPersonalNotesForGroup(group.id));
    }
    if (editingNoteTarget?.noteId === noteId) {
      setEditingNoteTarget(null);
      setDraftEditNoteText('');
    }
  };

  const occurrences = group.occurrences;

  const effectiveRefIndex = useMemo(() => {
    if (occurrences.length === 0) return -1;
    if (referenceVerseKey) {
      const matched = occurrences.findIndex(
        (o) => `${o.surahNumber}:${o.verseNumber}` === referenceVerseKey
      );
      if (matched >= 0) return matched;
    }
    return 0;
  }, [occurrences, referenceVerseKey]);

  const refLoc = effectiveRefIndex >= 0 ? occurrences[effectiveRefIndex] : undefined;

  const safeIdxA = Math.min(pairIdxA, Math.max(0, occurrences.length - 1));
  const safeIdxB = Math.min(
    pairIdxB === safeIdxA && occurrences.length > 1 ? (safeIdxA + 1) % occurrences.length : pairIdxB,
    Math.max(0, occurrences.length - 1)
  );
  const locA = occurrences[safeIdxA];
  const locB = occurrences[safeIdxB];

  useEffect(() => {
    onComparisonViewStateChange?.({
      viewMode,
      showDiff,
      isColoringMode,
      referenceIndex: Math.max(0, effectiveRefIndex),
      pairIdxA: safeIdxA,
      pairIdxB: safeIdxB,
    });
  }, [
    onComparisonViewStateChange,
    viewMode,
    showDiff,
    isColoringMode,
    effectiveRefIndex,
    safeIdxA,
    safeIdxB,
  ]);

  const comparisonExportScopes = useMemo<ExportScopeOption[]>(() => {
    const isPairActive = viewMode === 'pair' && occurrences.length >= 2;
    const list: ExportScopeOption[] = [];
    if (isPairActive) {
      list.push({
        scope: 'selected',
        label: 'المقارنة الثنائية الحالية (موضعان)',
        count: 2,
        totalAvailableCount: occurrences.length,
        description: 'يشمل الموضعين النشطين والفروق والعبارات المشتركة والتلوينات والملاحظات.',
        buildPayload: () =>
          buildMutashabihatGroupComparisonExportPayload({
            group,
            palette,
            viewMode: 'pair',
            showDiff,
            isColoringMode,
            referenceIndex: Math.max(0, effectiveRefIndex),
            pairIdxA: safeIdxA,
            pairIdxB: safeIdxB,
            personalNotesByVerse: resolvedNotesMap,
            mushaf,
            searchMode,
            scope: 'selected',
          }),
      });
    }
    list.push({
      scope: 'all',
      label: `كامل المجموعة النشطة (${occurrences.length} مواضع)`,
      count: occurrences.length,
      totalAvailableCount: occurrences.length,
      description: 'يشمل جميع المواضع والفروق والتلوينات اليدوية والملاحظات الشخصية وتسلسل المصحف.',
      buildPayload: () =>
        buildMutashabihatGroupComparisonExportPayload({
          group,
          palette,
          viewMode: 'parallel',
          showDiff,
          isColoringMode,
          referenceIndex: Math.max(0, effectiveRefIndex),
          pairIdxA: safeIdxA,
          pairIdxB: safeIdxB,
          personalNotesByVerse: resolvedNotesMap,
          mushaf,
          searchMode,
          scope: 'all',
        }),
    });
    return list;
  }, [
    viewMode,
    occurrences.length,
    group,
    palette,
    showDiff,
    isColoringMode,
    effectiveRefIndex,
    safeIdxA,
    safeIdxB,
    resolvedNotesMap,
    mushaf,
    searchMode,
  ]);

  const handleSelectReferenceVerse = (idx: number) => {
    const target = occurrences[idx];
    if (!target) return;
    setReferenceVerseKey(`${target.surahNumber}:${target.verseNumber}`);
    if (!showDiff && !isColoringMode && occurrences.length >= 2) {
      setShowDiff(true);
    }
  };

  const handleViewModeChange = (nextMode: 'parallel' | 'pair') => {
    setViewMode(nextMode);
    if (
      nextMode === 'pair' &&
      occurrences.length >= 2 &&
      effectiveRefIndex >= 0 &&
      safeIdxA !== effectiveRefIndex &&
      safeIdxB !== effectiveRefIndex
    ) {
      setPairIdxA(effectiveRefIndex);
      setPairIdxB(effectiveRefIndex === 0 ? 1 : 0);
    }
  };

  const closeDeleteConfirmation = () => {
    if (confirmDeleteLockRef.current) return;
    setPendingDelete(null);
    setIsConfirmingDelete(false);
  };

  const handleExecuteConfirmedDelete = () => {
    if (!pendingDelete || confirmDeleteLockRef.current) return;
    confirmDeleteLockRef.current = true;
    setIsConfirmingDelete(true);

    const target = pendingDelete;
    setPendingDelete(null);

    try {
      if (target.kind === 'verse') {
        const removed = occurrences[target.index];
        onRemoveOccurrence(target.index);
        if (
          removed &&
          referenceVerseKey === `${removed.surahNumber}:${removed.verseNumber}`
        ) {
          setReferenceVerseKey(null);
        }
      } else {
        handleDeletePersonalNoteItem(
          target.surahNumber,
          target.verseNumber,
          target.noteId
        );
      }
    } finally {
      confirmDeleteLockRef.current = false;
      setIsConfirmingDelete(false);
    }
  };

  const [isDark, setIsDark] = useState<boolean>(() => isDarkThemeActive());

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(isDarkThemeActive());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  // Anchored parallel diff analysis (uses active reference verse index)
  const parallelVisualDiff = useMemo(() => {
    if (!showDiff || isColoringMode || viewMode !== 'parallel' || occurrences.length < 2) {
      return null;
    }
    return buildAnchoredParallelVisualDiff(occurrences, Math.max(0, effectiveRefIndex));
  }, [showDiff, isColoringMode, viewMode, occurrences, effectiveRefIndex]);

  // Pairwise diff analysis respecting the chosen reference verse
  const pairVisualDiff = useMemo(() => {
    if (!showDiff || isColoringMode || viewMode !== 'pair' || !locA || !locB || safeIdxA === safeIdxB) {
      return null;
    }
    if (safeIdxB === effectiveRefIndex) {
      const reversed = buildPairVisualDiff(locB, locA);
      return {
        wordsA: reversed.wordsB,
        wordsB: reversed.wordsA,
        pairDiff: reversed.pairDiff,
      };
    }
    if (safeIdxA === effectiveRefIndex || !refLoc) {
      return buildPairVisualDiff(locA, locB);
    }
    const diffA = buildPairVisualDiff(refLoc, locA);
    const diffB = buildPairVisualDiff(refLoc, locB);
    return {
      wordsA: diffA.wordsB,
      wordsB: diffB.wordsB,
      pairDiff: buildPairVisualDiff(locA, locB).pairDiff,
    };
  }, [showDiff, isColoringMode, viewMode, locA, locB, safeIdxA, safeIdxB, effectiveRefIndex, refLoc]);

  const totalSavedRangesCount = useMemo(() => {
    return occurrences.reduce((acc, o) => acc + (o.ranges?.length || 0), 0);
  }, [occurrences]);

  // Stable verse IDs and per-occurrence words for cross-verse selection & Shift range extension
  const occurrenceMetaList = useMemo(() => {
    const counts = new Map<string, number>();
    return occurrences.map((occ) => {
      const base = `${occ.surahNumber}:${occ.verseNumber}`;
      const seen = counts.get(base) || 0;
      counts.set(base, seen + 1);
      const verseId = seen === 0 ? base : `${base}#${seen}`;
      const words = getUthmaniWords(occ.textUthmani);
      return { verseId, words, occ };
    });
  }, [occurrences]);

  const allGroupWordIds = useMemo(() => {
    const ids: string[] = [];
    for (const meta of occurrenceMetaList) {
      for (let i = 0; i < meta.words.length; i++) {
        ids.push(makeWordSelectionId(meta.verseId, i));
      }
    }
    return ids;
  }, [occurrenceMetaList]);

  useEffect(() => {
    setManualSelectionState((prev) => reconcileSelectionWithOrderedWords(prev, allGroupWordIds));
  }, [allGroupWordIds]);

  // Ordered word IDs in current visual viewport order (for Shift+Click within or across verses)
  const visibleOrderedWordIds = useMemo(() => {
    if (viewMode === 'pair' && locA && locB) {
      const ids: string[] = [];
      const metaA = occurrenceMetaList[safeIdxA];
      const metaB = occurrenceMetaList[safeIdxB];
      if (metaA) {
        for (let i = 0; i < metaA.words.length; i++) {
          ids.push(makeWordSelectionId(metaA.verseId, i));
        }
      }
      if (metaB && safeIdxB !== safeIdxA) {
        for (let i = 0; i < metaB.words.length; i++) {
          ids.push(makeWordSelectionId(metaB.verseId, i));
        }
      }
      return ids;
    }
    return allGroupWordIds;
  }, [viewMode, locA, locB, safeIdxA, safeIdxB, occurrenceMetaList, allGroupWordIds]);

  const visibleVerseIds = useMemo(() => {
    if (viewMode === 'pair') {
      const set = new Set<string>();
      if (occurrenceMetaList[safeIdxA]) set.add(occurrenceMetaList[safeIdxA].verseId);
      if (occurrenceMetaList[safeIdxB]) set.add(occurrenceMetaList[safeIdxB].verseId);
      return set;
    }
    return new Set(occurrenceMetaList.map((m) => m.verseId));
  }, [viewMode, safeIdxA, safeIdxB, occurrenceMetaList]);

  const actionToolbarOwnerVerseId = useMemo(() => {
    if (manualSelectionState.selectedIds.size === 0) return null;
    if (manualSelectionState.anchorId) {
      const parsedAnchor = parseWordSelectionId(manualSelectionState.anchorId);
      if (parsedAnchor && visibleVerseIds.has(parsedAnchor.verseId)) {
        return parsedAnchor.verseId;
      }
    }
    const selectedArr: string[] = Array.from(manualSelectionState.selectedIds);
    for (let i = selectedArr.length - 1; i >= 0; i--) {
      const parsed = parseWordSelectionId(selectedArr[i]);
      if (parsed && visibleVerseIds.has(parsed.verseId)) {
        return parsed.verseId;
      }
    }
    return null;
  }, [manualSelectionState.selectedIds, manualSelectionState.anchorId, visibleVerseIds]);

  const selectionSummaryAcrossVerses: SelectionSummaryInfo | null = useMemo(() => {
    if (manualSelectionState.selectedIds.size === 0) return null;
    const verseWordParts: string[] = [];
    let totalWords = 0;
    let verseCount = 0;

    for (const meta of occurrenceMetaList) {
      const runs = groupSelectedWordsIntoRuns(
        manualSelectionState.selectedIds,
        meta.verseId,
        meta.words.length
      );
      if (runs.length === 0) continue;
      verseCount++;
      for (const run of runs) {
        totalWords += run.endIndex - run.startIndex + 1;
        verseWordParts.push(meta.words.slice(run.startIndex, run.endIndex + 1).join(' '));
      }
    }

    if (totalWords === 0) return null;
    const joined = verseWordParts.join(' · ');
    const previewWords = joined.split(/\s+/);
    const previewText =
      previewWords.length > 18 ? `${previewWords.slice(0, 18).join(' ')} ...` : joined;

    return {
      totalWords,
      verseCount,
      previewText,
    };
  }, [manualSelectionState.selectedIds, occurrenceMetaList]);

  const handleStudioWordSelect = (
    wordId: string,
    meta: {
      shiftKey: boolean;
      ctrlOrMetaKey: boolean;
      existingRangeWordIds?: string[];
    }
  ) => {
    setManualSelectionState((prev) => {
      if (meta.shiftKey) {
        return applyShiftWordClick(prev, wordId, visibleOrderedWordIds);
      }
      if (meta.ctrlOrMetaKey) {
        return applyCtrlWordClick(prev, wordId);
      }
      return applyNormalWordClick(prev, wordId, meta.existingRangeWordIds);
    });
  };

  const handleStudioSelectionUndo = () => {
    setManualSelectionState((prev) => undoWordSelection(prev));
  };

  const handleStudioSelectionClear = () => {
    setManualSelectionState((prev) => clearWordSelection(prev));
  };

  const handleStudioApplyColorToSelection = (colorId: string, note?: string) => {
    if (manualSelectionState.selectedIds.size === 0) return;
    const nextOccurrences = occurrences.map((occ, idx) => {
      const meta = occurrenceMetaList[idx];
      if (!meta) return occ;
      const runs = groupSelectedWordsIntoRuns(
        manualSelectionState.selectedIds,
        meta.verseId,
        meta.words.length
      );
      if (runs.length === 0) return occ;
      const nextRanges = applyColorToWordRuns(
        occ.ranges || [],
        runs,
        colorId,
        meta.words.length,
        note
      );
      return { ...occ, ranges: nextRanges };
    });

    if (onUpdateGroup) {
      onUpdateGroup({ occurrences: nextOccurrences });
    } else {
      nextOccurrences.forEach((occ, idx) => {
        if (occ !== occurrences[idx]) {
          onUpdateOccurrenceRanges(idx, occ.ranges || []);
        }
      });
    }
    setManualSelectionState((prev) => clearWordSelection(prev));
  };

  const handleStudioRemoveColorFromSelection = () => {
    if (manualSelectionState.selectedIds.size === 0) return;
    const nextOccurrences = occurrences.map((occ, idx) => {
      const meta = occurrenceMetaList[idx];
      if (!meta) return occ;
      const runs = groupSelectedWordsIntoRuns(
        manualSelectionState.selectedIds,
        meta.verseId,
        meta.words.length
      );
      if (runs.length === 0) return occ;
      const nextRanges = removeColorFromWordRuns(occ.ranges || [], runs, meta.words.length);
      return { ...occ, ranges: nextRanges };
    });

    if (onUpdateGroup) {
      onUpdateGroup({ occurrences: nextOccurrences });
    } else {
      nextOccurrences.forEach((occ, idx) => {
        if (occ !== occurrences[idx]) {
          onUpdateOccurrenceRanges(idx, occ.ranges || []);
        }
      });
    }
    setManualSelectionState((prev) => clearWordSelection(prev));
  };

  const handleToggleDiff = () => {
    const next = !showDiff;
    setShowDiff(next);
    if (next) setIsColoringMode(false);
  };

  const handleToggleColoring = () => {
    const next = !isColoringMode;
    setIsColoringMode(next);
    if (next) setShowDiff(false);
  };

  const commitTitle = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== group.title) {
      onUpdateGroup({ title: trimmed });
    }
    setIsEditingTitle(false);
  };

  const commitSummary = () => {
    const trimmed = draftSummary.trim();
    onUpdateGroup({ differencesSummary: trimmed || undefined });
    setIsEditingSummary(false);
  };

  const handleNextPair = () => {
    if (occurrences.length <= 2) return;
    setPairIdxA((prev) => (prev + 1) % occurrences.length);
    setPairIdxB((prev) => (prev + 2) % occurrences.length);
  };

  const handlePrevPair = () => {
    if (occurrences.length <= 2) return;
    setPairIdxA((prev) => (prev - 1 + occurrences.length) % occurrences.length);
    setPairIdxB((prev) => (prev - 1 + occurrences.length) % occurrences.length);
  };

  return (
    <div className="space-y-3 min-w-0">
      {/* 1. Quiet Archival Group Header */}
      <ResearchCard padding="none" withCorners className="px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            {isEditingTitle ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitTitle();
                    if (e.key === 'Escape') {
                      setDraftTitle(group.title);
                      setIsEditingTitle(false);
                    }
                  }}
                  autoFocus
                  className="flex-1 min-w-0 px-2.5 py-1 rounded-[6px] text-base font-bold font-heading border border-[#1A5C5C] dark:border-[#2B7470] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                />
                <button
                  type="button"
                  onClick={commitTitle}
                  className="p-1.5 rounded-[6px] bg-[#1A5C5C] text-[#F4F0E7] cursor-pointer"
                  title="حفظ العنوان"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-1 h-4 bg-[#B8935F] dark:bg-[#C5A16A] rounded-xs shrink-0" />
                <h2 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                  {group.title}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setDraftTitle(group.title);
                    setIsEditingTitle(true);
                  }}
                  className="p-1 rounded-[6px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer shrink-0"
                  title="تعديل عنوان المجموعة"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Unboxed Metadata Line (Zero-Pill) */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC] pr-3">
              <select
                aria-label="تصنيف التشابه"
                value={group.category}
                onChange={(e) => onUpdateGroup({ category: e.target.value as SimilarityCategory })}
                className="bg-transparent text-xs font-medium text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] focus:outline-none cursor-pointer"
              >
                {Object.entries(SIMILARITY_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k} className="bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7]">
                    {v}
                  </option>
                ))}
              </select>
              <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
              <span className="tabular-nums">{occurrences.length} مواضع</span>
              <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
              <span>{group.source === 'user' ? 'مجموعة شخصية' : 'مرجع تراثي'}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraftSummary(group.differencesSummary || '');
                setIsEditingSummary((v) => !v);
              }}
              className="px-2.5 py-1 rounded-[6px] text-xs text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#142825] transition-colors cursor-pointer"
            >
              {group.differencesSummary ? 'تعديل الضابط' : '+ ضابط'}
            </button>
            <button
              type="button"
              onClick={onDuplicateGroup}
              className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#142825] transition-colors cursor-pointer"
              title="نسخ المجموعة"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            {group.source === 'user' && onDeleteGroup && (
              <button
                type="button"
                onClick={onDeleteGroup}
                className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#BE123C] dark:hover:text-[#F43F5E] hover:bg-rose-500/10 transition-colors cursor-pointer"
                title="حذف هذه المجموعة"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scholarly Rule / Note */}
        {isEditingSummary ? (
          <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] flex items-center gap-2">
            <input
              type="text"
              value={draftSummary}
              onChange={(e) => setDraftSummary(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitSummary();
                if (e.key === 'Escape') setIsEditingSummary(false);
              }}
              placeholder="اكتب ضابط التمييز أو الفروق الجوهرية بين هذه المواضع..."
              className="flex-1 px-2.5 py-1.5 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:ring-1 focus:ring-[#1A5C5C]"
            />
            <button
              type="button"
              onClick={commitSummary}
              className="px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] cursor-pointer"
            >
              حفظ
            </button>
          </div>
        ) : group.differencesSummary ? (
          <p className="px-3 py-2 rounded-[6px] bg-[#F7F2E8]/85 dark:bg-[#262118]/85 border border-[#B8935F]/30 dark:border-[#C5A16A]/30 text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">ضابط التمييز: </span>
            {group.differencesSummary}
          </p>
        ) : null}
      </ResearchCard>

      {/* 2. Slim Comparison Toolbar */}
      <div className="sticky top-1 z-20 bg-[#F1ECE0]/95 dark:bg-[#142825]/95 backdrop-blur-sm rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* View Mode Segmented Control */}
          <SegmentedControl
            size="sm"
            value={viewMode}
            onChange={handleViewModeChange}
            className="bg-[#E8E2D6]/85 dark:bg-[#101817]"
            options={[
              { value: 'parallel', label: 'متوازية', icon: <Rows3 className="w-3.5 h-3.5" /> },
              { value: 'pair', label: 'ثنائية', icon: <Columns2 className="w-3.5 h-3.5" /> },
            ]}
          />

          {/* Toggle Diff Highlighting */}
          <button
            type="button"
            onClick={handleToggleDiff}
            disabled={occurrences.length < 2}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 ${
              showDiff
                ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] border-[#1A5C5C]/45 dark:border-[#2B7470] font-bold'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
            title="إبراز أوجه الاختلاف والزيادة بين الآيات"
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>إبراز الفروق</span>
          </button>

          {/* Toggle Manual Coloring */}
          <button
            type="button"
            onClick={handleToggleColoring}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs border transition-colors cursor-pointer whitespace-nowrap ${
              isColoringMode
                ? 'bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/60 font-bold'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
            title="تلوين الكلمات يدوياً وحفظ التلوينات"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>
              تلوين يدوي{totalSavedRangesCount > 0 ? ` (${totalSavedRangesCount})` : ''}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Font Zoom */}
          <div className="flex items-center gap-0.5 bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] p-0.5 rounded-[6px]">
            <button
              type="button"
              onClick={() => setFontSize((p) => Math.max(18, p - 2))}
              className="p-1 text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="تصغير الخط"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums text-[11px] px-1 text-[#0F1419] dark:text-[#F4F0E7]">
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => setFontSize((p) => Math.min(36, p + 2))}
              className="p-1 text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="تكبير الخط"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Toggle Mushaf Positions Slot */}
          <button
            type="button"
            onClick={onToggleMap}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs border transition-colors cursor-pointer whitespace-nowrap ${
              isMapOpen
                ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] border-[#1A5C5C]/40 font-bold'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>مواضعها في المصحف</span>
          </button>

          {/* Export active comparison */}
          {occurrences.length > 0 && (
            <ExportMenu
              scopes={comparisonExportScopes}
              defaultScope={viewMode === 'pair' && occurrences.length >= 2 ? 'selected' : 'all'}
              buttonLabel="تصدير المقارنة"
              fileName={`mutashabihat_compare_${group.id}`}
              variant="quiet"
              size="sm"
            />
          )}

          {/* Toggle Collector Sidebar (Desktop) */}
          {!isCollectorOpen && (
            <button
              type="button"
              onClick={onToggleCollector}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
              <span>جامع الآيات</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified 3-Criteria Palette Bar (Only when Coloring Mode is ON) */}
      {isColoringMode && (
        <div className="space-y-1.5">
          <ColorPaletteManager
            palette={palette}
            selectedColorId={selectedColorId}
            onSelectColor={onSelectColor}
            compact={true}
          />
          <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] px-1">
            الأولوية للتلوين اليدوي حالياً (يُعلّق إبراز الفروق الآلي تلقائياً لمنع التداخل) · انقر لتحديد كلمة، Ctrl+نقر لكلمات متفرقة (داخل الآية أو عبر الآيات)، Shift+نقر لإضافة مقطع متصل.
          </p>
        </div>
      )}

      {/* Unified Diff Key (Only when Show Diff is ON) */}
      {showDiff && !isColoringMode && occurrences.length >= 2 && (
        <div className="px-3.5 py-2.5 rounded-[6px] bg-[#F1ECE0]/85 dark:bg-[#142825]/85 border border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">دليل التمييز الموحد:</span>
            <span className="inline-flex items-center gap-1.5">
              <DiffLegendSwatch role="shared" dark={isDark} />
              <span>المتشابهات (مشترك)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <DiffLegendSwatch role="deleted" dark={isDark} />
              <span>المحذوف من المرجعية</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <DiffLegendSwatch role="added" dark={isDark} />
              <span>الزائد عن المرجعية</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
            {refLoc && (
              <span
                data-testid="active-reference-summary"
                className="font-medium text-[#1A5C5C] dark:text-[#C5A16A]"
              >
                الآية المرجعية للاتجاه: {formatSurahName(refLoc.surahName)} · الآية {refLoc.verseNumber}
              </span>
            )}
            {totalSavedRangesCount > 0 && (
              <span className="text-[#7B8885] dark:text-[#8B9B96]">
                · التلوين اليدوي محفوظ ومعلّق أثناء العرض الآلي
              </span>
            )}
          </div>
        </div>
      )}

      {/* 3. Main Comparison Viewport */}
      {occurrences.length === 0 ? (
        <ResearchCard padding="lg" withCorners className="p-10 text-center space-y-2">
          <h3 className="font-heading font-bold text-base text-[#0F1419] dark:text-[#F4F0E7]">
            مساحة المقارنة جاهزة لجمع الآيات
          </h3>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] max-w-md mx-auto leading-relaxed">
            ابحث في «جامع الآيات» عن اللفظ المشترك، أو اختر السورة والآية مباشرة لإضافة الآيات ومقارنتها هنا.
          </p>
        </ResearchCard>
      ) : viewMode === 'parallel' ? (
        /* PARALLEL STACKED COMPARISON WITH COMPACT RTL RIGHT RAIL & PERSONAL NOTES */
        <div className="space-y-2">
          {occurrences.map((loc, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === occurrences.length - 1;
            const diffWords = parallelVisualDiff?.[idx];
            const isReferenceVerse = idx === effectiveRefIndex;
            const verseKey = `${loc.surahNumber}:${loc.verseNumber}`;
            const verseNotes = resolvedNotesMap[verseKey] || [];
            const isAddingNote = addingNoteVerseKey === verseKey;

            return (
              <article
                key={`${loc.surahNumber}:${loc.verseNumber}:${idx}`}
                className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden flex flex-col md:flex-row items-stretch"
              >
                {/* Compact RTL Right-Hand Metadata, Controls & Personal Notes Box */}
                <div className="md:w-[216px] lg:w-[228px] shrink-0 bg-[#F1ECE0]/70 dark:bg-[#142825]/80 border-b md:border-b-0 md:border-e border-[#DED8C9]/80 dark:border-[#33433F]/80 px-3 py-2.5 flex flex-col justify-start gap-2 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start justify-between gap-1.5">
                      <h3 className="font-bold text-[13px] leading-snug text-[#0F1419] dark:text-[#F4F0E7]">
                        <span className="tabular-nums font-bold text-[#8C6B37] dark:text-[#C5A16A] me-1">
                          {idx + 1}.
                        </span>
                        {formatSurahName(loc.surahName)} · الآية {loc.verseNumber}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                      <span>ص {loc.page} · ج {loc.juz} · ح {loc.hizb}</span>
                      {isReferenceVerse && (
                        <span
                          data-testid="reference-verse-badge"
                          className="text-[10px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] px-1.5 py-0.5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] border border-[#1A5C5C]/25 dark:border-[#2B7470]"
                        >
                          الآية المرجعية
                        </span>
                      )}
                    </div>
                  </div>

                  {/* All Verse Actions Compacted Cleanly */}
                  <div className="flex flex-wrap items-center justify-between gap-1 pt-1.5 border-t border-[#DED8C9]/65 dark:border-[#33433F]/65">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => onReorderOccurrences(idx, idx - 1)}
                        className="p-1 rounded-[5px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#1D3531] disabled:opacity-25 cursor-pointer"
                        title="تقديم للأعلى"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => onReorderOccurrences(idx, idx + 1)}
                        className="p-1 rounded-[5px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#1D3531] disabled:opacity-25 cursor-pointer"
                        title="تأخير للأسفل"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`set-reference-btn-${verseKey}`}
                        aria-pressed={isReferenceVerse}
                        onClick={() => handleSelectReferenceVerse(idx)}
                        className={`px-1.5 py-0.5 rounded-[5px] text-[11px] transition-colors cursor-pointer shrink-0 ${
                          isReferenceVerse
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-bold'
                            : 'text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#1D3531] border border-[#DED8C9]/80 dark:border-[#33433F]/80'
                        }`}
                        title={
                          isReferenceVerse
                            ? 'هذه الآية هي الآية المرجعية الحالية للمقارنة'
                            : 'تعيين هذه الآية كآية مرجعية للمقارنة'
                        }
                      >
                        {isReferenceVerse ? 'مرجعية ✓' : 'مرجعية'}
                      </button>
                      <button
                        type="button"
                        data-testid={`add-personal-note-btn-${verseKey}`}
                        onClick={() => {
                          if (isAddingNote) {
                            setAddingNoteVerseKey(null);
                            setDraftNewNoteText('');
                          } else {
                            setEditingNoteTarget(null);
                            setDraftNewNoteText('');
                            setAddingNoteVerseKey(verseKey);
                          }
                        }}
                        className={`px-1.5 py-0.5 rounded-[5px] text-[11px] transition-colors cursor-pointer ${
                          isAddingNote
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-bold'
                            : verseNotes.length > 0
                              ? 'bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] font-medium border border-[#B8935F]/35'
                              : 'text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#1D3531]'
                        }`}
                        title="إضافة ملاحظة شخصية على هذه الآية"
                      >
                        ملاحظة
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5">
                      {onOpenInReader && (
                        <button
                          type="button"
                          onClick={() => onOpenInReader(loc.surahNumber, loc.verseNumber)}
                          className="p-1 rounded-[5px] text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer"
                          title="فتح الآية في المصحف"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid={`delete-verse-btn-${verseKey}`}
                        onClick={() =>
                          setPendingDelete({
                            kind: 'verse',
                            index: idx,
                            verseLabel: `${formatSurahName(loc.surahName)} · الآية ${loc.verseNumber}`,
                          })
                        }
                        className="p-1 rounded-[5px] text-[#7B8885] hover:text-[#BE123C] dark:hover:text-[#F43F5E] hover:bg-rose-500/10 cursor-pointer"
                        title="حذف هذه الآية من المقارنة"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Small Personal Note Composer (Only appears when "ملاحظة" is toggled) */}
                  {isAddingNote && (
                    <div
                      data-testid={`personal-note-composer-${verseKey}`}
                      className="pt-1.5 border-t border-[#DED8C9]/65 dark:border-[#33433F]/65 space-y-1.5"
                    >
                      <textarea
                        rows={2}
                        autoFocus
                        value={draftNewNoteText}
                        onChange={(e) => setDraftNewNoteText(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveNewPersonalNote(loc.surahNumber, loc.verseNumber);
                          }
                          if (e.key === 'Escape') {
                            setAddingNoteVerseKey(null);
                            setDraftNewNoteText('');
                          }
                        }}
                        placeholder="اكتب ملاحظتك هنا..."
                        className="w-full px-2 py-1.5 rounded-[5px] text-[11px] leading-relaxed border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A] resize-y min-h-[52px]"
                      />
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setAddingNoteVerseKey(null);
                            setDraftNewNoteText('');
                          }}
                          className="px-2 py-0.5 rounded-[4px] text-[10px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/40 dark:hover:bg-[#1D3531] cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="button"
                          disabled={!draftNewNoteText.trim()}
                          onClick={() => handleSaveNewPersonalNote(loc.surahNumber, loc.verseNumber)}
                          className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] disabled:opacity-40 cursor-pointer"
                        >
                          حفظ
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Persistently Visible Saved Personal Notes inside the Right Rail */}
                  {verseNotes.length > 0 && (
                    <div
                      data-testid={`personal-notes-list-${verseKey}`}
                      className="pt-1.5 border-t border-[#DED8C9]/65 dark:border-[#33433F]/65 space-y-1.5"
                    >
                      {verseNotes.map((note) => {
                        const isEditingThis =
                          editingNoteTarget?.verseKey === verseKey &&
                          editingNoteTarget?.noteId === note.id;

                        if (isEditingThis) {
                          return (
                            <div
                              key={note.id}
                              className="p-1.5 rounded-[5px] bg-[#FBF9F2] dark:bg-[#121C1B] border border-[#1A5C5C]/50 dark:border-[#C5A16A]/50 space-y-1.5"
                            >
                              <textarea
                                rows={2}
                                autoFocus
                                value={draftEditNoteText}
                                onChange={(e) => setDraftEditNoteText(e.target.value)}
                                onKeyDown={(e) => {
                                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveEditedPersonalNote(
                                      loc.surahNumber,
                                      loc.verseNumber,
                                      note.id
                                    );
                                  }
                                  if (e.key === 'Escape') {
                                    setEditingNoteTarget(null);
                                    setDraftEditNoteText('');
                                  }
                                }}
                                className="w-full px-1.5 py-1 rounded-[4px] text-[11px] leading-relaxed border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] outline-none resize-y"
                              />
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteTarget(null);
                                    setDraftEditNoteText('');
                                  }}
                                  className="px-1.5 py-0.5 rounded-[4px] text-[10px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                                >
                                  إلغاء
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveEditedPersonalNote(
                                      loc.surahNumber,
                                      loc.verseNumber,
                                      note.id
                                    )
                                  }
                                  className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] cursor-pointer"
                                >
                                  حفظ
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={note.id}
                            className="group rounded-[5px] bg-[#FBF9F2]/90 dark:bg-[#172322]/90 border border-[#DED8C9]/90 dark:border-[#33433F]/90 px-2 py-1.5 text-[11px] text-[#0F1419] dark:text-[#F4F0E7]"
                          >
                            <p className="leading-snug whitespace-pre-wrap break-words">
                              {note.text}
                            </p>
                            <div className="flex items-center justify-end gap-1 mt-1 pt-1 border-t border-[#E8E2D6]/70 dark:border-[#23302D]/70">
                              <button
                                type="button"
                                onClick={() => {
                                  setAddingNoteVerseKey(null);
                                  setDraftEditNoteText(note.text);
                                  setEditingNoteTarget({ verseKey, noteId: note.id });
                                }}
                                className="p-0.5 rounded-[3px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer"
                                title="تعديل الملاحظة"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                data-testid={`delete-note-btn-${verseKey}-${note.id}`}
                                onClick={() =>
                                  setPendingDelete({
                                    kind: 'note',
                                    surahNumber: loc.surahNumber,
                                    verseNumber: loc.verseNumber,
                                    noteId: note.id,
                                    notePreview: note.text,
                                  })
                                }
                                className="p-0.5 rounded-[3px] text-[#7B8885] hover:text-[#BE123C] dark:hover:text-[#F43F5E] cursor-pointer"
                                title="حذف الملاحظة"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Main Verse Reading Canvas (Pure Quranic Space, Zero التوجيه Section) */}
                <div className="flex-1 min-w-0 px-3.5 sm:px-4 py-2.5 flex flex-col justify-center">
                  {isColoringMode ? (
                    <QuranVerseColorWorkbench
                      textUthmani={loc.textUthmani}
                      ranges={loc.ranges || EMPTY_RANGES}
                      palette={palette}
                      selectedColorId={selectedColorId}
                      onRangesChange={(newRanges) => onUpdateOccurrenceRanges(idx, newRanges)}
                      onSelectColor={onSelectColor}
                      readOnly={false}
                      fontSize={fontSize}
                      compact={true}
                      verseId={occurrenceMetaList[idx]?.verseId}
                      selectionState={manualSelectionState}
                      onWordSelect={handleStudioWordSelect}
                      onSelectionUndo={handleStudioSelectionUndo}
                      onSelectionClear={handleStudioSelectionClear}
                      onApplyColorToSelection={handleStudioApplyColorToSelection}
                      onRemoveColorFromSelection={handleStudioRemoveColorFromSelection}
                      isActionToolbarOwner={
                        actionToolbarOwnerVerseId === occurrenceMetaList[idx]?.verseId
                      }
                      selectionSummary={selectionSummaryAcrossVerses}
                    />
                  ) : diffWords ? (
                    <DiffHighlightedQuranText
                      textUthmani={loc.textUthmani}
                      words={diffWords}
                      fontSize={fontSize}
                    />
                  ) : (
                    <p
                      className="font-quran text-[#0F1419] dark:text-[#F4F0E7] text-right leading-[2.15] select-text"
                      style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                      dir="rtl"
                    >
                      {loc.textUthmani}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* PAIRWISE SIDE-BY-SIDE COMPARISON */
        <div className="space-y-3">
          {occurrences.length > 2 && (
            <div className="bg-[#F1ECE0]/90 dark:bg-[#142825] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[#53605E] dark:text-[#B7C1BC]">أ:</span>
                <select
                  aria-label="الموضع الأول للمقارنة الثنائية"
                  value={safeIdxA}
                  onChange={(e) => setPairIdxA(Number(e.target.value))}
                  className="px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] font-medium outline-none"
                >
                  {occurrences.map((loc, idx) => (
                    <option key={idx} value={idx}>
                      {idx + 1}. {formatSurahName(loc.surahName)} · {loc.verseNumber}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevPair}
                  className="p-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                  title="الموضعان السابقان"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <span className="tabular-nums text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                  {safeIdxA + 1} / {safeIdxB + 1} من {occurrences.length}
                </span>
                <button
                  type="button"
                  onClick={handleNextPair}
                  className="p-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                  title="الموضعان التاليان"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[#53605E] dark:text-[#B7C1BC]">ب:</span>
                <select
                  aria-label="الموضع الثاني للمقارنة الثنائية"
                  value={safeIdxB}
                  onChange={(e) => setPairIdxB(Number(e.target.value))}
                  className="px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] font-medium outline-none"
                >
                  {occurrences.map((loc, idx) => (
                    <option key={idx} value={idx}>
                      {idx + 1}. {formatSurahName(loc.surahName)} · {loc.verseNumber}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
            {[
              { loc: locA, idx: safeIdxA, words: pairVisualDiff?.wordsA, isRef: safeIdxA === effectiveRefIndex },
              { loc: locB, idx: safeIdxB, words: pairVisualDiff?.wordsB, isRef: safeIdxB === effectiveRefIndex },
            ].map((entry, cardIdx) => {
              if (!entry.loc) return null;
              const verseKey = `${entry.loc.surahNumber}:${entry.loc.verseNumber}`;
              const verseNotes = resolvedNotesMap[verseKey] || [];
              const isAddingNote = addingNoteVerseKey === verseKey;

              return (
                <article
                  key={`${cardIdx}-${entry.idx}`}
                  className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden flex flex-col justify-between"
                >
                  <div className="flex-1 flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#F1ECE0]/75 dark:bg-[#142825]/85 border-b border-[#DED8C9]/80 dark:border-[#33433F]/80 text-xs">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {formatSurahName(entry.loc.surahName)} · الآية {entry.loc.verseNumber}
                        </span>
                        {entry.isRef && (
                          <span
                            data-testid="reference-verse-badge"
                            className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] px-1.5 py-0.5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] border border-[#1A5C5C]/25 dark:border-[#2B7470]"
                          >
                            الآية المرجعية
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <span className="text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                          ص {entry.loc.page} · ج {entry.loc.juz}
                        </span>
                        <button
                          type="button"
                          data-testid={`set-reference-btn-${verseKey}`}
                          aria-pressed={entry.isRef}
                          onClick={() => handleSelectReferenceVerse(entry.idx)}
                          className={`px-1.5 py-0.5 rounded-[4px] text-[11px] transition-colors cursor-pointer ${
                            entry.isRef
                              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-bold'
                              : 'text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#1D3531] border border-[#DED8C9]/80 dark:border-[#33433F]/80'
                          }`}
                          title={
                            entry.isRef
                              ? 'هذه الآية هي الآية المرجعية الحالية للمقارنة'
                              : 'تعيين هذه الآية كآية مرجعية للمقارنة'
                          }
                        >
                          {entry.isRef ? 'مرجعية ✓' : 'مرجعية'}
                        </button>
                        <button
                          type="button"
                          data-testid={`add-personal-note-btn-${verseKey}`}
                          onClick={() => {
                            if (isAddingNote) {
                              setAddingNoteVerseKey(null);
                              setDraftNewNoteText('');
                            } else {
                              setEditingNoteTarget(null);
                              setDraftNewNoteText('');
                              setAddingNoteVerseKey(verseKey);
                            }
                          }}
                          className={`px-1.5 py-0.5 rounded-[4px] text-[11px] transition-colors cursor-pointer ${
                            isAddingNote
                              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-bold'
                              : verseNotes.length > 0
                                ? 'bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] font-medium border border-[#B8935F]/35'
                                : 'text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#1D3531]'
                          }`}
                          title="إضافة ملاحظة شخصية على هذه الآية"
                        >
                          ملاحظة
                        </button>
                        {onOpenInReader && (
                          <button
                            type="button"
                            onClick={() => onOpenInReader(entry.loc!.surahNumber, entry.loc!.verseNumber)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] text-[11px] font-medium text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] transition-colors cursor-pointer"
                            title="فتح بالمصحف"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">فتح بالمصحف</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {(isAddingNote || verseNotes.length > 0) && (
                      <div className="px-3.5 py-2 bg-[#F1ECE0]/45 dark:bg-[#142825]/50 border-b border-[#E8E2D6] dark:border-[#23302D] space-y-1.5">
                        {isAddingNote && (
                          <div className="space-y-1.5">
                            <textarea
                              rows={2}
                              autoFocus
                              value={draftNewNoteText}
                              onChange={(e) => setDraftNewNoteText(e.target.value)}
                              onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveNewPersonalNote(
                                    entry.loc!.surahNumber,
                                    entry.loc!.verseNumber
                                  );
                                }
                                if (e.key === 'Escape') {
                                  setAddingNoteVerseKey(null);
                                  setDraftNewNoteText('');
                                }
                              }}
                              placeholder="اكتب ملاحظتك هنا..."
                              className="w-full px-2 py-1.5 rounded-[5px] text-[11px] leading-relaxed border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:border-[#1A5C5C] dark:focus:border-[#C5A16A] resize-y"
                            />
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setAddingNoteVerseKey(null);
                                  setDraftNewNoteText('');
                                }}
                                className="px-2 py-0.5 rounded-[4px] text-[10px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                              >
                                إلغاء
                              </button>
                              <button
                                type="button"
                                disabled={!draftNewNoteText.trim()}
                                onClick={() =>
                                  handleSaveNewPersonalNote(
                                    entry.loc!.surahNumber,
                                    entry.loc!.verseNumber
                                  )
                                }
                                className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] disabled:opacity-40 cursor-pointer"
                              >
                                حفظ
                              </button>
                            </div>
                          </div>
                        )}

                        {verseNotes.map((note) => {
                          const isEditingThis =
                            editingNoteTarget?.verseKey === verseKey &&
                            editingNoteTarget?.noteId === note.id;

                          if (isEditingThis) {
                            return (
                              <div
                                key={note.id}
                                className="p-1.5 rounded-[5px] bg-[#FBF9F2] dark:bg-[#121C1B] border border-[#1A5C5C]/50 dark:border-[#C5A16A]/50 space-y-1.5"
                              >
                                <textarea
                                  rows={2}
                                  autoFocus
                                  value={draftEditNoteText}
                                  onChange={(e) => setDraftEditNoteText(e.target.value)}
                                  className="w-full px-1.5 py-1 rounded-[4px] text-[11px] leading-relaxed border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] outline-none resize-y"
                                />
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNoteTarget(null);
                                      setDraftEditNoteText('');
                                    }}
                                    className="px-1.5 py-0.5 rounded-[4px] text-[10px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSaveEditedPersonalNote(
                                        entry.loc!.surahNumber,
                                        entry.loc!.verseNumber,
                                        note.id
                                      )
                                    }
                                    className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] cursor-pointer"
                                  >
                                    حفظ
                                  </button>
                                </div>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={note.id}
                              className="flex items-start justify-between gap-2 rounded-[5px] bg-[#FBF9F2]/90 dark:bg-[#172322]/90 border border-[#DED8C9]/90 dark:border-[#33433F]/90 px-2 py-1 text-[11px] text-[#0F1419] dark:text-[#F4F0E7]"
                            >
                              <p className="leading-snug whitespace-pre-wrap break-words flex-1 min-w-0">
                                {note.text}
                              </p>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAddingNoteVerseKey(null);
                                    setDraftEditNoteText(note.text);
                                    setEditingNoteTarget({ verseKey, noteId: note.id });
                                  }}
                                  className="p-0.5 rounded-[3px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer"
                                  title="تعديل الملاحظة"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  data-testid={`delete-note-btn-${verseKey}-${note.id}`}
                                  onClick={() =>
                                    setPendingDelete({
                                      kind: 'note',
                                      surahNumber: entry.loc!.surahNumber,
                                      verseNumber: entry.loc!.verseNumber,
                                      noteId: note.id,
                                      notePreview: note.text,
                                    })
                                  }
                                  className="p-0.5 rounded-[3px] text-[#7B8885] hover:text-[#BE123C] dark:hover:text-[#F43F5E] cursor-pointer"
                                  title="حذف الملاحظة"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="px-3.5 py-2.5 flex-1">
                      {isColoringMode ? (
                        <QuranVerseColorWorkbench
                          textUthmani={entry.loc.textUthmani}
                          ranges={entry.loc.ranges || EMPTY_RANGES}
                          palette={palette}
                          selectedColorId={selectedColorId}
                          onRangesChange={(newRanges) => onUpdateOccurrenceRanges(entry.idx, newRanges)}
                          onSelectColor={onSelectColor}
                          readOnly={false}
                          fontSize={fontSize}
                          compact={true}
                          verseId={occurrenceMetaList[entry.idx]?.verseId}
                          selectionState={manualSelectionState}
                          onWordSelect={handleStudioWordSelect}
                          onSelectionUndo={handleStudioSelectionUndo}
                          onSelectionClear={handleStudioSelectionClear}
                          onApplyColorToSelection={handleStudioApplyColorToSelection}
                          onRemoveColorFromSelection={handleStudioRemoveColorFromSelection}
                          isActionToolbarOwner={
                            actionToolbarOwnerVerseId === occurrenceMetaList[entry.idx]?.verseId
                          }
                          selectionSummary={selectionSummaryAcrossVerses}
                        />
                      ) : entry.words ? (
                        <DiffHighlightedQuranText
                          textUthmani={entry.loc.textUthmani}
                          words={entry.words}
                          fontSize={fontSize}
                        />
                      ) : (
                        <p
                          className="font-quran text-[#0F1419] dark:text-[#F4F0E7] text-right leading-[2.15] select-text"
                          style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                          dir="rtl"
                        >
                          {entry.loc.textUthmani}
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {pairVisualDiff && pairVisualDiff.pairDiff.differences.length > 0 && (
            <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden text-xs">
              <div className="px-3.5 py-2 bg-[#F1ECE0]/75 dark:bg-[#142825] border-b border-[#E8E2D6] dark:border-[#23302D]">
                <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  مواضع الاختلاف بين الآيتين ({pairVisualDiff.pairDiff.differences.length}):
                </span>
              </div>
              <div className="p-3.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[#53605E] dark:text-[#B7C1BC]">
                {pairVisualDiff.pairDiff.differences.map((d, i) => {
                  const isDirectionalPair = d.type === 'substituted' && Boolean(d.wordA) && Boolean(d.wordB);
                  if (isDirectionalPair) {
                    return (
                      <span key={i} className="inline-flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1">
                          <span className="font-bold text-[#DC2626] dark:text-[#F87171]">−</span>
                          <span className="font-quran text-[#0F1419] dark:text-[#F4F0E7]">{d.wordA}</span>
                        </span>
                        <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">/</span>
                        <span className="inline-flex items-center gap-1">
                          <span className="font-bold text-[#1D4ED8] dark:text-[#60A5FA]">+</span>
                          <span className="font-quran text-[#0F1419] dark:text-[#F4F0E7]">{d.wordB}</span>
                        </span>
                      </span>
                    );
                  }
                  const isDeletedFromRef = Boolean(d.wordA) && !d.wordB;
                  return (
                    <span key={i} className="inline-flex items-center gap-1">
                      <span
                        className={`font-bold ${
                          isDeletedFromRef
                            ? 'text-[#DC2626] dark:text-[#F87171]'
                            : 'text-[#1D4ED8] dark:text-[#60A5FA]'
                        }`}
                      >
                        {isDeletedFromRef ? '−' : '+'}
                      </span>
                      {d.wordA && <span className="font-quran text-[#0F1419] dark:text-[#F4F0E7]">{d.wordA}</span>}
                      {d.wordB && <span className="font-quran text-[#0F1419] dark:text-[#F4F0E7]">{d.wordB}</span>}
                      <span className="text-[10px]">
                        ({isDeletedFromRef ? 'محذوف من المرجعية' : 'زائد عن المرجعية'})
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Docked Mushaf Positions Slot */}
      {isMapOpen && (
        <MushafPositionsSlot
          group={group}
          mushaf={mushaf}
          personalNotesByVerse={resolvedNotesMap}
          onOpenInReader={onOpenInReader}
          onClose={onToggleMap}
        />
      )}

      {/* 5. Internal Delete Confirmation Modal (Protected Verse & Note Deletion) */}
      <Modal
        isOpen={Boolean(pendingDelete)}
        onClose={closeDeleteConfirmation}
        maxWidth="sm"
        ariaLabel={pendingDelete?.kind === 'verse' ? 'تأكيد حذف الآية' : 'تأكيد حذف الملاحظة'}
        className="text-xs"
      >
        {pendingDelete && (
          <div>
            <div className="px-4 py-3 bg-[#FBF9F2] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between gap-2 text-[#BE123C] dark:text-[#F43F5E]">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 shrink-0" />
                <h3 className="font-bold text-sm">
                  {pendingDelete.kind === 'verse' ? 'تأكيد حذف الآية' : 'تأكيد حذف الملاحظة'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeDeleteConfirmation}
                className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] transition-colors cursor-pointer"
                aria-label="إغلاق"
                title="إغلاق (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3" data-testid="delete-confirmation-dialog">
              <p className="text-sm font-medium text-[#0F1419] dark:text-[#F4F0E7] leading-relaxed">
                {pendingDelete.kind === 'verse'
                  ? 'هل أنت متأكد من حذف هذه الآية؟'
                  : 'هل أنت متأكد من حذف هذه الملاحظة؟'}
              </p>
              <div className="px-2.5 py-2 rounded-[6px] bg-[#F1ECE0]/70 dark:bg-[#142825]/80 border border-[#DED8C9]/80 dark:border-[#33433F]/80 text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed break-words">
                {pendingDelete.kind === 'verse'
                  ? pendingDelete.verseLabel
                  : pendingDelete.notePreview}
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8E2D6] dark:border-[#23302D]">
                <button
                  ref={cancelDeleteBtnRef}
                  type="button"
                  data-testid="confirm-delete-cancel-btn"
                  onClick={closeDeleteConfirmation}
                  className="px-3.5 py-1.5 rounded-[6px] font-bold border border-[#1A5C5C]/35 dark:border-[#2B7470] bg-[#F1ECE0] dark:bg-[#142825] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#E8E2D6] dark:hover:bg-[#1D3531] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1A5C5C]"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  data-testid="confirm-delete-confirm-btn"
                  disabled={isConfirmingDelete}
                  onClick={handleExecuteConfirmedDelete}
                  className="px-3.5 py-1.5 rounded-[6px] font-bold bg-[#BE123C] text-[#F4F0E7] hover:bg-rose-800 disabled:opacity-45 cursor-pointer"
                >
                  تأكيد الحذف
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
