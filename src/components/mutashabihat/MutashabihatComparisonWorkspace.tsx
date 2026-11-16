import React, { useState, useMemo, useEffect } from 'react';
import { 
  MutashabihatGroup, 
  QuranLocation, 
  ReviewStatus, 
  REVIEW_STATUS_LABELS,
  REVIEW_STATUS_COLORS,
  SIMILARITY_CATEGORY_LABELS,
  DOCUMENTATION_LEVEL_CONFIG,
  ColorPaletteItem,
  WordHighlightRange,
  PersonalVerseNote
} from '../../types/mutashabihat';
import { QuranSurahCorpus } from '../../types';
import { 
  BookOpen, 
  Columns2, 
  LayoutGrid, 
  Rows3,
  Sparkles, 
  FileEdit,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
  Eye,
  EyeOff,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  X,
  Palette,
  Hash,
  Copy,
  Check,
  Pencil
} from 'lucide-react';
import { comparePairLocations } from '../../utils/mutashabihatDiff';
import { formatSurahName } from '../../utils/arabic';
import { Modal } from '../overlay/Modal';
import { 
  getOrCreateReviewRecord, 
  recordReviewSession, 
  updateReviewRecord,
  setGroupApproved,
  loadApprovedGroupIds,
  loadColorPalette,
  saveUserGroup,
  loadPersonalNotesForGroup,
  addPersonalVerseNote,
  updatePersonalVerseNote,
  deletePersonalVerseNote
} from '../../utils/mutashabihatStorage';
import { createQuranLocation } from '../../utils/mutashabihatEngine';
import { useSafeQuranCorpus } from '../../context/QuranCorpusContext';
import hafsCorpusRaw from '../../data/quranCorpus.json';
import { QuranVerseColorWorkbench } from './QuranVerseColorWorkbench';
import {
  getUnifiedHighlightStyle,
  resolveUnifiedRoleFromColorId,
} from '../../utils/mutashabihatColorEngine';
import { isDarkThemeActive } from '../../search/cssHighlightRegistry';
import { ResearchCard } from '../ui/ResearchCard';
import { ManuscriptCorner } from '../ui/ManuscriptCorner';

interface MutashabihatComparisonWorkspaceProps {
  group: MutashabihatGroup;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  onEditGroup?: (group: MutashabihatGroup) => void;
  onStatusChange?: (groupId: string, newStatus: ReviewStatus) => void;
}

export const MutashabihatComparisonWorkspace: React.FC<MutashabihatComparisonWorkspaceProps> = ({
  group,
  onOpenInReader,
  onEditGroup,
  onStatusChange
}) => {
  // Compare view modes:
  // - 'parallel': المقارنة المتوازية (صفوف عريضة متتابعة لكافة المواضع)
  // - 'pair': مقارنة ثنائية (موضعان جنباً إلى جنب)
  // - 'all': شبكة البطاقات (مربعات متعددة الأعمدة)
  const [viewMode, setViewMode] = useState<'parallel' | 'pair' | 'all'>(() => {
    return group.occurrences.length > 2 ? 'parallel' : 'pair';
  });

  // Pair selection indices for 'pair' mode
  const [pairIdxA, setPairIdxA] = useState<number>(0);
  const [pairIdxB, setPairIdxB] = useState<number>(1);

  // Highlight display settings (Unified Controls)
  const [fontSize, setFontSize] = useState<number>(22);
  const [hideHighlights, setHideHighlights] = useState<boolean>(false);
  const [showAutomatedLCS, setShowAutomatedLCS] = useState<boolean>(false);

  // Header banner collapse state (to prioritize vertical space for verses)
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState<boolean>(false);

  // Inline editing state: which location index is currently in live editing mode? (null = read-only view)
  const [inlineEditingIndex, setInlineEditingIndex] = useState<number | null>(null);

  // Local group copy to support immediate live coloring updates and in-place management
  const [currentGroup, setCurrentGroup] = useState<MutashabihatGroup>(group);

  // Personal notes bound permanently to each verse within the group
  const [personalNotesMap, setPersonalNotesMap] = useState<Record<string, PersonalVerseNote[]>>(
    () => loadPersonalNotesForGroup(group.id)
  );
  const [addingNoteVerseKey, setAddingNoteVerseKey] = useState<string | null>(null);
  const [draftNewNoteText, setDraftNewNoteText] = useState<string>('');
  const [editingNoteTarget, setEditingNoteTarget] = useState<{
    verseKey: string;
    noteId: string;
  } | null>(null);
  const [draftEditNoteText, setDraftEditNoteText] = useState<string>('');

  // Keep currentGroup & personal notes in sync when group prop changes
  useEffect(() => {
    setCurrentGroup(group);
    setPersonalNotesMap(loadPersonalNotesForGroup(group.id));
    setAddingNoteVerseKey(null);
    setDraftNewNoteText('');
    setEditingNoteTarget(null);
    setDraftEditNoteText('');
  }, [group]);

  // Corpus resolution (from context if available, otherwise raw Hafs corpus)
  const corpusContext = useSafeQuranCorpus();
  const corpus = useMemo<QuranSurahCorpus[]>(() => {
    if (corpusContext && corpusContext.corpus && corpusContext.corpus.length > 0) {
      return corpusContext.corpus;
    }
    return hafsCorpusRaw as any as QuranSurahCorpus[];
  }, [corpusContext]);

  // Color Palette state (fixed to the 3 unified criteria)
  const [palette] = useState<ColorPaletteItem[]>(() => loadColorPalette());
  const [selectedColorId, setSelectedColorId] = useState<string | null>(() => palette[0]?.id || null);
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

  // Local review state
  const [reviewRecord, setReviewRecord] = useState(() => getOrCreateReviewRecord(group.id));
  const [showNotesEditor, setShowNotesEditor] = useState(false);
  const [tempNotes, setTempNotes] = useState(reviewRecord.notes || '');

  // In-place occurrence management states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addSurahNumber, setAddSurahNumber] = useState<number>(1);
  const [addVerseNumber, setAddVerseNumber] = useState<number>(1);
  const [addNote, setAddNote] = useState<string>('');
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null);

  // Safeguard pair indices
  const safeIdxA = Math.min(pairIdxA, Math.max(0, currentGroup.occurrences.length - 1));
  const safeIdxB = Math.min(pairIdxB, Math.max(0, currentGroup.occurrences.length - 1));
  const locA = currentGroup.occurrences[safeIdxA] || currentGroup.occurrences[0];
  const locB = currentGroup.occurrences[safeIdxB] || currentGroup.occurrences[1] || currentGroup.occurrences[0];

  // Optional Automated Pairwise Diff calculation
  const pairDiff = useMemo(() => {
    if (!showAutomatedLCS || !locA || !locB) return null;
    return comparePairLocations(locA, locB);
  }, [showAutomatedLCS, locA, locB]);

  // Quick pair navigation
  const handleNextPair = () => {
    if (currentGroup.occurrences.length > 2) {
      setPairIdxA((prev) => (prev + 1) % currentGroup.occurrences.length);
      setPairIdxB((prev) => (prev + 2) % currentGroup.occurrences.length);
    }
  };

  const handlePrevPair = () => {
    if (currentGroup.occurrences.length > 2) {
      setPairIdxA((prev) => (prev - 1 + currentGroup.occurrences.length) % currentGroup.occurrences.length);
      setPairIdxB((prev) => (prev - 1 + currentGroup.occurrences.length) % currentGroup.occurrences.length);
    }
  };

  // Live save of highlight ranges from inline workbench
  const handleUpdateLocationRanges = (locationIndex: number, newRanges: WordHighlightRange[]) => {
    const updatedOccurrences = [...currentGroup.occurrences];
    if (updatedOccurrences[locationIndex]) {
      updatedOccurrences[locationIndex] = {
        ...updatedOccurrences[locationIndex],
        ranges: newRanges
      };
    }
    const updatedGroup: MutashabihatGroup = {
      ...currentGroup,
      occurrences: updatedOccurrences,
      updatedAt: new Date().toISOString()
    };
    setCurrentGroup(updatedGroup);
    saveUserGroup(updatedGroup);
  };

  const handleUpdateStatus = (newStatus: ReviewStatus) => {
    const updated = recordReviewSession(group.id, newStatus, `تحديث حالة الإتقان إلى: ${REVIEW_STATUS_LABELS[newStatus]}`);
    setReviewRecord(updated);
    if (onStatusChange) {
      onStatusChange(group.id, newStatus);
    }
  };

  const handleSaveNotes = () => {
    const updated = updateReviewRecord(group.id, { notes: tempNotes });
    setReviewRecord(updated);
    setShowNotesEditor(false);
  };

  // Reordering occurrences: Move Up (تقديم)
  const handleMoveOccurrenceUp = (idx: number) => {
    if (idx <= 0) return;
    const nextOccurrences = [...currentGroup.occurrences];
    const temp = nextOccurrences[idx - 1];
    nextOccurrences[idx - 1] = nextOccurrences[idx];
    nextOccurrences[idx] = temp;

    const updatedGroup: MutashabihatGroup = {
      ...currentGroup,
      occurrences: nextOccurrences,
      updatedAt: new Date().toISOString()
    };
    setCurrentGroup(updatedGroup);
    saveUserGroup(updatedGroup);

    if (inlineEditingIndex === idx) setInlineEditingIndex(idx - 1);
    else if (inlineEditingIndex === idx - 1) setInlineEditingIndex(idx);
  };

  // Reordering occurrences: Move Down (تأخير)
  const handleMoveOccurrenceDown = (idx: number) => {
    if (idx >= currentGroup.occurrences.length - 1) return;
    const nextOccurrences = [...currentGroup.occurrences];
    const temp = nextOccurrences[idx + 1];
    nextOccurrences[idx + 1] = nextOccurrences[idx];
    nextOccurrences[idx] = temp;

    const updatedGroup: MutashabihatGroup = {
      ...currentGroup,
      occurrences: nextOccurrences,
      updatedAt: new Date().toISOString()
    };
    setCurrentGroup(updatedGroup);
    saveUserGroup(updatedGroup);

    if (inlineEditingIndex === idx) setInlineEditingIndex(idx + 1);
    else if (inlineEditingIndex === idx + 1) setInlineEditingIndex(idx);
  };

  // Delete occurrence
  const handleConfirmDeleteOccurrence = (idx: number) => {
    if (currentGroup.occurrences.length <= 1) return;
    const nextOccurrences = currentGroup.occurrences.filter((_, i) => i !== idx);
    const updatedGroup: MutashabihatGroup = {
      ...currentGroup,
      occurrences: nextOccurrences,
      updatedAt: new Date().toISOString()
    };
    setCurrentGroup(updatedGroup);
    saveUserGroup(updatedGroup);
    setDeletingIndex(null);

    if (inlineEditingIndex === idx) {
      setInlineEditingIndex(null);
    } else if (inlineEditingIndex !== null && inlineEditingIndex > idx) {
      setInlineEditingIndex(inlineEditingIndex - 1);
    }
  };

  // Add new occurrence directly in workspace
  const handleAddOccurrence = () => {
    const newLocation = createQuranLocation(corpus, addSurahNumber, addVerseNumber, undefined, false);
    if (!newLocation) return;

    const nextOccurrences = [...currentGroup.occurrences, newLocation];
    const updatedGroup: MutashabihatGroup = {
      ...currentGroup,
      occurrences: nextOccurrences,
      updatedAt: new Date().toISOString()
    };
    setCurrentGroup(updatedGroup);
    saveUserGroup(updatedGroup);
    if (addNote.trim()) {
      addPersonalVerseNote(currentGroup.id, addSurahNumber, addVerseNumber, addNote.trim());
      setPersonalNotesMap(loadPersonalNotesForGroup(currentGroup.id));
    }
    setIsAddModalOpen(false);
    setAddNote('');

    // Automatically scroll to the newly added occurrence
    setTimeout(() => {
      const el = document.getElementById(`occ-row-${nextOccurrences.length - 1}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);
  };

  const handleSaveNewPersonalNote = (surahNumber: number, verseNumber: number) => {
    const trimmed = draftNewNoteText.trim();
    if (!trimmed) {
      setAddingNoteVerseKey(null);
      setDraftNewNoteText('');
      return;
    }
    addPersonalVerseNote(currentGroup.id, surahNumber, verseNumber, trimmed);
    setPersonalNotesMap(loadPersonalNotesForGroup(currentGroup.id));
    setAddingNoteVerseKey(null);
    setDraftNewNoteText('');
  };

  const handleSaveEditedPersonalNote = (surahNumber: number, verseNumber: number, noteId: string) => {
    updatePersonalVerseNote(currentGroup.id, surahNumber, verseNumber, noteId, draftEditNoteText.trim());
    setPersonalNotesMap(loadPersonalNotesForGroup(currentGroup.id));
    setEditingNoteTarget(null);
    setDraftEditNoteText('');
  };

  const handleDeletePersonalNoteItem = (surahNumber: number, verseNumber: number, noteId: string) => {
    deletePersonalVerseNote(currentGroup.id, surahNumber, verseNumber, noteId);
    setPersonalNotesMap(loadPersonalNotesForGroup(currentGroup.id));
    if (editingNoteTarget?.noteId === noteId) {
      setEditingNoteTarget(null);
      setDraftEditNoteText('');
    }
  };

  // Jump to specific occurrence card
  const handleScrollToOccurrence = (idx: number) => {
    const el = document.getElementById(`occ-row-${idx}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Find all unique color IDs used across occurrences
  const usedColorIds = useMemo(() => {
    const ids = new Set<string>();
    for (const loc of currentGroup.occurrences) {
      if (loc.ranges) {
        for (const r of loc.ranges) {
          ids.add(r.colorId);
        }
      }
    }
    return ids;
  }, [currentGroup]);

  // Selected surah verse count for add modal
  const selectedSurahData = useMemo(() => {
    return corpus.find((s) => s.number === addSurahNumber);
  }, [corpus, addSurahNumber]);

  const previewAyahText = useMemo(() => {
    if (!selectedSurahData) return '';
    const ayah = selectedSurahData.ayahs.find((a) => a.numberInSurah === addVerseNumber);
    return ayah ? (ayah.textUthmani || ayah.textSimple) : '';
  }, [selectedSurahData, addVerseNumber]);

  return (
    <div className="w-full space-y-2.5 font-sans-arabic" dir="rtl">
      {/* 1. Workspace Header Banner (Collapsible to maximize vertical reading area) */}
      <ResearchCard padding="none" withCorners className="p-3 sm:p-4 transition-all">
        {isHeaderCollapsed ? (
          /* Slim Single-Line Header when Collapsed */
          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] px-2 py-0.5 rounded-[4px] font-bold bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#183130] dark:text-[#C5A16A] border border-[#1A5C5C]/25 dark:border-[#2B7470] shrink-0">
                {SIMILARITY_CATEGORY_LABELS[currentGroup.category] || 'متشابه لفظي'}
              </span>
              <h2 className="text-base font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                {currentGroup.title}
              </h2>
              <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] tabular-nums shrink-0">
                ({currentGroup.occurrences.length} مواضع)
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onEditGroup && (
                <button
                  type="button"
                  onClick={() => onEditGroup(currentGroup)}
                  className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
                  title="تعديل المجموعة وتلويناتها"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsHeaderCollapsed(false)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#142825] cursor-pointer text-[11px]"
                title="عرض تفاصيل المجموعة وضوابط الحفظ"
              >
                <span>تفاصيل المجموعة</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          /* Full Header with Collapse Control */
          <div className="space-y-2.5">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] px-2 py-0.5 rounded-[4px] font-bold bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#183130] dark:text-[#C5A16A] border border-[#1A5C5C]/25 dark:border-[#2B7470]">
                    {SIMILARITY_CATEGORY_LABELS[currentGroup.category] || 'متشابه لفظي'}
                  </span>
                  <span className={`text-[11px] px-2 py-0.5 rounded-[4px] font-bold border ${REVIEW_STATUS_COLORS[reviewRecord.status].bg} ${REVIEW_STATUS_COLORS[reviewRecord.status].text} ${REVIEW_STATUS_COLORS[reviewRecord.status].border}`}>
                    {REVIEW_STATUS_LABELS[reviewRecord.status]}
                  </span>
                  {currentGroup.source === 'user' && (
                    <span className="text-[11px] px-1.5 py-0.5 rounded-[4px] font-bold bg-[#E8F1EF] text-[#15803D] dark:bg-[#183130] dark:text-[#4ADE80] border border-[#1A5C5C]/30 dark:border-[#2B7470]/60">
                      مجموعة يدوية
                    </span>
                  )}
                  {currentGroup.documentationLevel && (
                    <span className="text-[11px] px-2 py-0.5 rounded-[4px] font-bold bg-[#F7F2E8] text-[#8C6B37] dark:bg-[#262118] dark:text-[#C5A16A] border border-[#B8935F]/40 dark:border-[#C5A16A]/40 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      <span>{DOCUMENTATION_LEVEL_CONFIG[currentGroup.documentationLevel].badge}</span>
                    </span>
                  )}
                  <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] tabular-nums">
                    {currentGroup.occurrences.length} مواضع
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                    {currentGroup.title}
                  </h2>
                </div>

                {currentGroup.description && (
                  <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                    {currentGroup.description}
                  </p>
                )}

                {currentGroup.differencesSummary && (
                  <p className="text-xs text-[#0F1419] dark:text-[#F4F0E7] bg-[#F7F2E8]/85 dark:bg-[#262118]/85 p-2 rounded-[6px] border border-[#B8935F]/30 dark:border-[#C5A16A]/30 leading-relaxed">
                    <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">ضابط الحفظ والتمييز:</span> {currentGroup.differencesSummary}
                  </p>
                )}
              </div>

              {/* Quick Edit Group and Review Actions */}
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <div className="flex items-center gap-1.5">
                  {onEditGroup && (
                    <button
                      type="button"
                      onClick={() => onEditGroup(currentGroup)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] dark:text-[#F4F0E7] border border-[#134747] dark:border-[#24615E] transition-colors cursor-pointer shadow-2xs"
                    >
                      <FileEdit className="w-3.5 h-3.5" />
                      <span>تعديل المجموعة وتلويناتها</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsHeaderCollapsed(true)}
                    className="p-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] dark:hover:bg-[#142825] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                    title="طي ترويسة المجموعة لتوفير مساحة رأسية أكبر للآيات"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Mastery Status Chips */}
                <div className="flex flex-wrap items-center gap-1">
                  {(['not_started', 'in_progress', 'needs_reinforcement', 'mastered'] as ReviewStatus[]).map((status) => {
                    const isActive = reviewRecord.status === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => handleUpdateStatus(status)}
                        className={`text-[11px] px-2 py-0.5 rounded-[4px] border font-medium transition-colors cursor-pointer ${
                          isActive
                            ? `${REVIEW_STATUS_COLORS[status].bg} ${REVIEW_STATUS_COLORS[status].text} ${REVIEW_STATUS_COLORS[status].border} ring-1 ring-[#1A5C5C]/30 font-bold shadow-2xs`
                            : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#142825]'
                        }`}
                      >
                        {REVIEW_STATUS_LABELS[status]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </ResearchCard>

      {/* 2. UNIFIED STICKY TOOLBAR (شريط الأدوات الموحد المثبت الرشيق) */}
      <div className="sticky top-1 z-30 bg-[#F1ECE0]/95 dark:bg-[#142825]/95 backdrop-blur-md rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] px-3 py-1.5 shadow-2xs space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* View Modes Switcher: Parallel, Pair, All */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#E8E2D6]/85 dark:bg-[#101817] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-medium">
            <button
              type="button"
              onClick={() => setViewMode('parallel')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer text-xs ${
                viewMode === 'parallel'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs font-bold'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
              }`}
              title="عرض جميع المواضع في صفوف متوازية عريضة بكامل المساحة"
            >
              <Rows3 className="w-3.5 h-3.5" />
              <span>المقارنة المتوازية ({currentGroup.occurrences.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('pair')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer text-xs ${
                viewMode === 'pair'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs font-bold'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
              }`}
              title="مقارنة موضعين متقابلين جنباً إلى جنب"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>مقارنة ثنائية</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] transition-colors cursor-pointer text-xs ${
                viewMode === 'all'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs font-bold'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
              }`}
              title="عرض جميع المواضع في شبكة بطاقات"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>شبكة البطاقات</span>
            </button>
          </div>

          {/* Quick Actions: Add Location, Zoom, Pure Text Toggle, LCS */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {/* In-place Add Location button */}
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#358A85] dark:text-[#F4F0E7] border border-[#144848] dark:border-[#24615E] transition-colors cursor-pointer shadow-2xs text-xs"
              title="إضافة موضع قرآني جديد إلى هذه المقارنة"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة موضع</span>
            </button>

            {/* Shared Font Zoom */}
            <div className="flex items-center gap-0.5 bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] p-0.5 rounded-[6px]">
              <button
                type="button"
                onClick={() => setFontSize((prev) => Math.max(16, prev - 2))}
                className="p-1 text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer rounded-[4px] hover:bg-[#F1ECE0] dark:hover:bg-[#1A2826]"
                title="تصغير الخط"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <span className="font-mono text-[11px] px-1 text-[#0F1419] dark:text-[#F4F0E7] font-bold tabular-nums">{fontSize}px</span>
              <button
                type="button"
                onClick={() => setFontSize((prev) => Math.min(36, prev + 2))}
                className="p-1 text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer rounded-[4px] hover:bg-[#F1ECE0] dark:hover:bg-[#1A2826]"
                title="تكبير الخط"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
            </div>

            {/* Shared Pure text toggle */}
            <button
              type="button"
              onClick={() => setHideHighlights(!hideHighlights)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border transition-colors cursor-pointer text-xs ${
                hideHighlights
                  ? 'bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#183130] dark:text-[#C5A16A] border-[#1A5C5C]/45 dark:border-[#2B7470] font-bold'
                  : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B]'
              }`}
              title="إخفاء التلوينات لرؤية النص القرآني المجرّد"
            >
              {hideHighlights ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>{hideHighlights ? 'إظهار التلوينات' : 'نص مجرد'}</span>
            </button>

            {/* Optional Automated LCS Diff Toggle */}
            <button
              type="button"
              onClick={() => setShowAutomatedLCS(!showAutomatedLCS)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border transition-colors cursor-pointer text-xs ${
                showAutomatedLCS
                  ? 'bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#183130] dark:text-[#C5A16A] border-[#1A5C5C]/45 dark:border-[#2B7470] font-bold'
                  : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B]'
              }`}
              title="تفعيل المقارنة النصية الآلية كأداة اقتراح مساعدة"
            >
              <Sparkles className="w-3 h-3" />
              <span className="hidden sm:inline">اقتراح آلي</span>
            </button>
          </div>
        </div>

        {/* Quick Jump Navigation Chips & Active Color Palette Legend */}
        <div className="pt-1.5 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex flex-col md:flex-row items-start md:items-center justify-between gap-1.5 text-xs">
          {/* Quick-Jump Occurrence Chips */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 max-w-full">
            <span className="text-[10px] font-bold text-[#53605E] dark:text-[#B7C1BC] shrink-0 flex items-center gap-0.5">
              <Hash className="w-3 h-3 text-[#1A5C5C] dark:text-[#C5A16A]" />
              <span>تنقل سريع:</span>
            </span>
            <div className="flex items-center gap-1">
              {currentGroup.occurrences.map((loc, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleScrollToOccurrence(idx)}
                  className="shrink-0 px-2 py-0.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:border-[#1A5C5C]/40 transition-colors cursor-pointer font-medium text-[10px]"
                  title={`انتقال مباشر إلى الموضع ${idx + 1}`}
                >
                  <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] ml-0.5">{idx + 1}.</span>
                  <span>{formatSurahName(loc.surahName)} {loc.verseNumber}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Unified 3-Criteria Legend Strip */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-xs">
            <span className="font-bold text-[#53605E] dark:text-[#B7C1BC] text-[10px]">المعايير:</span>
            {palette.map((colorItem) => {
              const isUsedInThisGroup = usedColorIds.has(colorItem.id);
              const isSelected = selectedColorId === colorItem.id;
              const role = resolveUnifiedRoleFromColorId(colorItem.id) || 'shared';
              return (
                <button
                  key={colorItem.id}
                  type="button"
                  onClick={() => setSelectedColorId(colorItem.id)}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border text-[11px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'ring-1 ring-[#1A5C5C] dark:ring-[#C5A16A] bg-[#E8F1EF] dark:bg-[#183130] border-[#1A5C5C] dark:border-[#C5A16A] text-[#0F1419] dark:text-[#F4F0E7] font-bold'
                      : isUsedInThisGroup
                        ? 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]'
                        : 'bg-[#F7F4EA]/85 dark:bg-[#121C1B]/85 border-[#DED8C9]/70 dark:border-[#33433F]/70 text-[#53605E] dark:text-[#B7C1BC]'
                  }`}
                  title={`اختيار المعيار النشط: ${colorItem.name}`}
                >
                  <span
                    aria-hidden="true"
                    className="w-5 h-4 rounded-[3px] border border-[#C9BFA9] dark:border-[#3E524D] shrink-0"
                    style={getUnifiedHighlightStyle(role, isDark)}
                  />
                  <span>{colorItem.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. VIEWPORT 1: PARALLEL MODE (المقارنة المتوازية - صفوف عريضة عالية الكثافة الرأسية) */}
      {viewMode === 'parallel' && (
        <div className="space-y-2">
          {currentGroup.occurrences.map((loc, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === currentGroup.occurrences.length - 1;
            const isEditing = inlineEditingIndex === idx;
            const verseKey = `${loc.surahNumber}:${loc.verseNumber}`;
            const verseNotes = personalNotesMap[verseKey] || [];
            const isAddingNote = addingNoteVerseKey === verseKey;

            return (
              <div
                key={idx}
                id={`occ-row-${idx}`}
                className={`w-full rounded-[8px] border transition-colors duration-150 overflow-hidden shadow-2xs flex flex-col md:flex-row items-stretch ${
                  isEditing
                    ? 'border-[#1A5C5C] dark:border-[#C5A16A] ring-1 ring-[#1A5C5C]/30 dark:ring-[#C5A16A]/30 bg-[#FBF9F2] dark:bg-[#172322]'
                    : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/40 dark:hover:border-[#2B7470]/60'
                }`}
              >
                {/* Compact RTL Right-Hand Metadata, Controls & Personal Notes Box */}
                <div className="md:w-[216px] lg:w-[228px] shrink-0 bg-[#F1ECE0]/75 dark:bg-[#142825]/85 border-b md:border-b-0 md:border-e border-[#DED8C9]/80 dark:border-[#33433F]/80 px-3 py-2.5 flex flex-col justify-start gap-2 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded-[4px] font-bold text-[10px] bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#183130] dark:text-[#C5A16A] border border-[#1A5C5C]/25 dark:border-[#2B7470] shrink-0">
                        الموضع {idx + 1} من {currentGroup.occurrences.length}
                      </span>
                      {isEditing && (
                        <span className="px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#E8F1EF] text-[#15803D] dark:bg-[#183130] dark:text-[#4ADE80] border border-[#1A5C5C]/30 dark:border-[#2B7470]/60">
                          قيد التلوين
                        </span>
                      )}
                    </div>

                    <h3 className="font-bold text-[13px] leading-snug text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic">
                      {formatSurahName(loc.surahName)} · الآية {loc.verseNumber}
                    </h3>

                    <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                      ج{loc.juz} · ح{loc.hizb} · ص{loc.page}
                    </div>
                  </div>

                  {/* Single-Row Compact Action Toolbar */}
                  <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-[#DED8C9]/65 dark:border-[#33433F]/65">
                    <div className="flex items-center gap-0.5">
                      {/* Move Up (تقديم) */}
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => handleMoveOccurrenceUp(idx)}
                        className={`p-1 rounded-[4px] border transition-colors cursor-pointer ${
                          isFirst
                            ? 'opacity-25 border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] cursor-not-allowed'
                            : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                        title="تقديم الموضع للأعلى"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>

                      {/* Move Down (تأخير) */}
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => handleMoveOccurrenceDown(idx)}
                        className={`p-1 rounded-[4px] border transition-colors cursor-pointer ${
                          isLast
                            ? 'opacity-25 border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] cursor-not-allowed'
                            : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] text-[#53605E] dark:text-[#B7C1BC]'
                        }`}
                        title="تأخير الموضع للأسفل"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      {/* Toggle Interactive Coloring */}
                      <button
                        type="button"
                        onClick={() => setInlineEditingIndex(isEditing ? null : idx)}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] text-[10px] font-bold border transition-colors cursor-pointer ${
                          isEditing
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#144848] dark:bg-[#2B7470] dark:text-[#F4F0E7]'
                            : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0]'
                        }`}
                        title={isEditing ? 'إغلاق وضع التلوين' : 'تعديل التلوين'}
                      >
                        <Palette className="w-3 h-3" />
                        <span>{isEditing ? 'إنهاء' : 'تعديل التلوين'}</span>
                      </button>

                      {/* Personal Note Button */}
                      <button
                        type="button"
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
                        className={`px-1.5 py-0.5 rounded-[4px] text-[10px] transition-colors cursor-pointer ${
                          isAddingNote
                            ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-bold'
                            : verseNotes.length > 0
                              ? 'bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] font-medium border border-[#B8935F]/35'
                              : 'border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0]'
                        }`}
                        title="إضافة ملاحظة شخصية على هذه الآية"
                      >
                        ملاحظة
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5">
                      {/* Open In Quran Reader */}
                      {onOpenInReader && (
                        <button
                          type="button"
                          onClick={() => onOpenInReader(loc.surahNumber, loc.verseNumber)}
                          className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] transition-colors cursor-pointer"
                          title="عرض الآية في المصحف"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                        </button>
                      )}

                      {/* Delete Occurrence */}
                      <button
                        type="button"
                        disabled={currentGroup.occurrences.length <= 1}
                        onClick={() => setDeletingIndex(idx)}
                        className={`p-1 rounded-[4px] border transition-colors cursor-pointer ${
                          currentGroup.occurrences.length <= 1
                            ? 'opacity-25 border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] cursor-not-allowed'
                            : 'border-rose-400/50 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                        }`}
                        title="حذف هذا الموضع من المقارنة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isAddingNote && (
                    <div className="pt-1.5 border-t border-[#DED8C9]/65 dark:border-[#33433F]/65 space-y-1.5">
                      <textarea
                        rows={2}
                        autoFocus
                        value={draftNewNoteText}
                        onChange={(e) => setDraftNewNoteText(e.target.value)}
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
                          onClick={() => handleSaveNewPersonalNote(loc.surahNumber, loc.verseNumber)}
                          className="px-2.5 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] disabled:opacity-40 cursor-pointer"
                        >
                          حفظ
                        </button>
                      </div>
                    </div>
                  )}

                  {verseNotes.length > 0 && (
                    <div className="pt-1.5 border-t border-[#DED8C9]/65 dark:border-[#33433F]/65 space-y-1.5">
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
                            className="rounded-[5px] bg-[#FBF9F2]/90 dark:bg-[#172322]/90 border border-[#DED8C9]/90 dark:border-[#33433F]/90 px-2 py-1.5 text-[11px] text-[#0F1419] dark:text-[#F4F0E7]"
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
                                onClick={() =>
                                  handleDeletePersonalNoteItem(
                                    loc.surahNumber,
                                    loc.verseNumber,
                                    note.id
                                  )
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

                {/* Occurrence Body: Dedicated Expanded Reading Canvas */}
                <div className="flex-1 min-w-0 px-3.5 sm:px-4 py-2.5 flex flex-col justify-center">
                  <QuranVerseColorWorkbench
                    textUthmani={loc.textUthmani}
                    ranges={hideHighlights ? [] : (loc.ranges || [])}
                    palette={palette}
                    selectedColorId={selectedColorId}
                    onRangesChange={(newRanges) => handleUpdateLocationRanges(idx, newRanges)}
                    onSelectColor={(id) => setSelectedColorId(id)}
                    readOnly={!isEditing}
                    fontSize={fontSize}
                    compact={true}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. VIEWPORT 2: PAIRWISE MODE (المقارنة الثنائية) */}
      {viewMode === 'pair' && locA && locB && (
        <div className="space-y-2.5">
          {/* Pair Selectors & Navigation if more than 2 locations */}
          {currentGroup.occurrences.length > 2 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 p-2 bg-[#F1ECE0]/90 dark:bg-[#142825] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] text-xs">
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">الموضع (أ):</span>
                <select
                  value={safeIdxA}
                  onChange={(e) => setPairIdxA(Number(e.target.value))}
                  className="px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-bold text-xs outline-none"
                >
                  {currentGroup.occurrences.map((loc, idx) => (
                    <option key={idx} value={idx}>
                      {idx + 1}. {formatSurahName(loc.surahName)} - آية {loc.verseNumber} (جزء {loc.juz})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevPair}
                  className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                  title="الموضعان السابقان"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <span className="text-[#7B8885] dark:text-[#8B9B96] tabular-nums text-[11px]">
                  {safeIdxA + 1} مقابل {safeIdxB + 1} من {currentGroup.occurrences.length}
                </span>
                <button
                  type="button"
                  onClick={handleNextPair}
                  className="p-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                  title="الموضعان التاليان"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">الموضع (ب):</span>
                <select
                  value={safeIdxB}
                  onChange={(e) => setPairIdxB(Number(e.target.value))}
                  className="px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-bold text-xs outline-none"
                >
                  {currentGroup.occurrences.map((loc, idx) => (
                    <option key={idx} value={idx}>
                      {idx + 1}. {formatSurahName(loc.surahName)} - آية {loc.verseNumber} (جزء {loc.juz})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Side by Side Verse Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Location A Card */}
            <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden shadow-2xs flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#F1ECE0]/75 dark:bg-[#142825]/85 border-b border-[#DED8C9]/80 dark:border-[#33433F]/80 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] shrink-0">الموضع الأول</span>
                  <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                  <h3 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A] truncate">
                    {formatSurahName(locA.surahName)} · الآية {locA.verseNumber}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9]/70 dark:border-[#33433F]/70 text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                    ج{locA.juz} · ح{locA.hizb}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInlineEditingIndex(inlineEditingIndex === safeIdxA ? null : safeIdxA)}
                    className="px-2 py-0.5 rounded-[4px] text-[11px] font-bold border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                  >
                    {inlineEditingIndex === safeIdxA ? 'إغلاق التعديل' : 'تعديل التلوين'}
                  </button>
                  {onOpenInReader && (
                    <button
                      type="button"
                      onClick={() => onOpenInReader(locA.surahNumber, locA.verseNumber)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-bold bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#183130] dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20 transition-colors cursor-pointer"
                      title="عرض الآية في المصحف"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">بالمصحف</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="px-3.5 py-2.5 flex-1">
                <QuranVerseColorWorkbench
                  textUthmani={locA.textUthmani}
                  ranges={hideHighlights ? [] : (locA.ranges || [])}
                  palette={palette}
                  selectedColorId={selectedColorId}
                  onRangesChange={(newRanges) => handleUpdateLocationRanges(safeIdxA, newRanges)}
                  onSelectColor={(id) => setSelectedColorId(id)}
                  readOnly={inlineEditingIndex !== safeIdxA}
                  fontSize={fontSize}
                  compact={true}
                />
              </div>
            </div>

            {/* Location B Card */}
            <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden shadow-2xs flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#F1ECE0]/75 dark:bg-[#142825]/85 border-b border-[#DED8C9]/80 dark:border-[#33433F]/80 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] shrink-0">الموضع الثاني</span>
                  <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                  <h3 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A] truncate">
                    {formatSurahName(locB.surahName)} · الآية {locB.verseNumber}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9]/70 dark:border-[#33433F]/70 text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                    ج{locB.juz} · ح{locB.hizb}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInlineEditingIndex(inlineEditingIndex === safeIdxB ? null : safeIdxB)}
                    className="px-2 py-0.5 rounded-[4px] text-[11px] font-bold border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] hover:bg-[#F7F4EA] dark:hover:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                  >
                    {inlineEditingIndex === safeIdxB ? 'إغلاق التعديل' : 'تعديل التلوين'}
                  </button>
                  {onOpenInReader && (
                    <button
                      type="button"
                      onClick={() => onOpenInReader(locB.surahNumber, locB.verseNumber)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-bold bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#183130] dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20 transition-colors cursor-pointer"
                      title="عرض الآية في المصحف"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">بالمصحف</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="px-3.5 py-2.5 flex-1">
                <QuranVerseColorWorkbench
                  textUthmani={locB.textUthmani}
                  ranges={hideHighlights ? [] : (locB.ranges || [])}
                  palette={palette}
                  selectedColorId={selectedColorId}
                  onRangesChange={(newRanges) => handleUpdateLocationRanges(safeIdxB, newRanges)}
                  onSelectColor={(id) => setSelectedColorId(id)}
                  readOnly={inlineEditingIndex !== safeIdxB}
                  fontSize={fontSize}
                  compact={true}
                />
              </div>
            </div>
          </div>

          {/* Optional Automated LCS Diff Suggestions */}
          {showAutomatedLCS && pairDiff && pairDiff.differences.length > 0 && (
            <div className="p-3 rounded-[8px] bg-[#E8F1EF]/70 dark:bg-[#183130]/70 border border-[#1A5C5C]/30 dark:border-[#2B7470]/60 text-xs">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                <h4 className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  نتائج المقارنة النصية الآلية (وفق المعايير الثلاثة):
                </h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                {pairDiff.differences.map((d, idx) => (
                  <div key={idx} className="p-1.5 rounded-[4px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-[11px] flex flex-wrap items-center gap-1.5">
                    {d.wordA && (
                      <span className="inline-flex items-center gap-1">
                        <span className="font-bold text-[#DC2626] dark:text-[#F87171]">محذوف من المرجعية:</span>
                        <span className="font-quran font-bold text-[#0F1419] dark:text-[#F4F0E7]">«{d.wordA}»</span>
                      </span>
                    )}
                    {d.wordB && (
                      <span className="inline-flex items-center gap-1">
                        <span className="font-bold text-[#1D4ED8] dark:text-[#60A5FA]">زائد عن المرجعية:</span>
                        <span className="font-quran font-bold text-[#0F1419] dark:text-[#F4F0E7]">«{d.wordB}»</span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. VIEWPORT 3: ALL LOCATIONS GRID MODE (شبكة البطاقات) */}
      {viewMode === 'all' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {currentGroup.occurrences.map((loc, idx) => {
              const surah = formatSurahName(loc.surahName);

              return (
                <div
                  key={idx}
                  id={`occ-row-${idx}`}
                  className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between px-3 py-2 bg-[#F1ECE0]/75 dark:bg-[#142825]/85 border-b border-[#DED8C9]/80 dark:border-[#33433F]/80 text-xs">
                      <div>
                        <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">موضع {idx + 1}</span>
                        <h4 className="font-bold text-sm text-[#1A5C5C] dark:text-[#C5A16A]">
                          {surah} · الآية {loc.verseNumber}
                        </h4>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9]/70 dark:border-[#33433F]/70 text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                        ج{loc.juz}
                      </span>
                    </div>

                    <div className="p-3">
                      <QuranVerseColorWorkbench
                        textUthmani={loc.textUthmani}
                        ranges={hideHighlights ? [] : (loc.ranges || [])}
                        palette={palette}
                        selectedColorId={selectedColorId}
                        onRangesChange={(newRanges) => handleUpdateLocationRanges(idx, newRanges)}
                        onSelectColor={(id) => setSelectedColorId(id)}
                        readOnly={inlineEditingIndex !== idx}
                        fontSize={fontSize}
                        compact={true}
                      />
                    </div>
                  </div>

                  <div className="px-3 py-2 bg-[#F7F4EA]/75 dark:bg-[#121C1B]/65 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => setInlineEditingIndex(inlineEditingIndex === idx ? null : idx)}
                      className="text-xs text-[#1A5C5C] dark:text-[#C5A16A] font-bold hover:underline cursor-pointer"
                    >
                      {inlineEditingIndex === idx ? 'إغلاق التعديل' : 'تعديل التلوين'}
                    </button>

                    {onOpenInReader && (
                      <button
                        type="button"
                        onClick={() => onOpenInReader(loc.surahNumber, loc.verseNumber)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>عرض بالمصحف</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. REVIEW NOTES CARD */}
      <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden shadow-2xs text-xs">
        <div className="flex items-center justify-between px-3 py-2 bg-[#F1ECE0]/75 dark:bg-[#142825]/85 border-b border-[#DED8C9]/80 dark:border-[#33433F]/80">
          <div className="flex items-center gap-1.5">
            <FileEdit className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
            <h4 className="font-bold text-[#0F1419] dark:text-[#F4F0E7] text-xs">
              ملاحظات المراجعة وضوابط التمييز الخاصة بك:
            </h4>
          </div>
          <button
            type="button"
            onClick={() => setShowNotesEditor(!showNotesEditor)}
            className="text-[11px] text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer font-bold"
          >
            {showNotesEditor ? 'إلغاء' : 'تعديل الملاحظات'}
          </button>
        </div>

        <div className="p-3">
          {showNotesEditor ? (
            <div className="space-y-1.5">
              <textarea
                value={tempNotes}
                onChange={(e) => setTempNotes(e.target.value)}
                placeholder="اكتب ضابطاً لحفظ هذا المتشابه أو بيتاً شعرياً أو ملاحظة إعرابية..."
                rows={2}
                className="w-full p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:ring-1 focus:ring-[#1A5C5C] text-xs"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className="px-2.5 py-1 rounded-[6px] font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] dark:text-[#F4F0E7] border border-[#134747] dark:border-[#24615E] cursor-pointer text-xs shadow-2xs"
                >
                  حفظ الملاحظة
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
              {reviewRecord.notes || 'لا توجد ملاحظات مسجلة بعد.'}
            </p>
          )}
        </div>
      </div>

      {/* 7. IN-PLACE ADD OCCURRENCE MODAL */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        maxWidth="lg"
        ariaLabel="إضافة موضع قرآني جديد للمقارنة"
      >
        <ManuscriptCorner position="top-right" className="text-[#B8935F]/45 dark:text-[#C5A16A]/35 z-10" />
        <ManuscriptCorner position="bottom-left" className="text-[#B8935F]/45 dark:text-[#C5A16A]/35 z-10" />
        <div className="flex items-center justify-between px-4 py-3.5 bg-[#FBF9F2] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
            <h3 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
              إضافة موضع قرآني جديد للمقارنة
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(false)}
            aria-label="إغلاق"
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">

            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Surah Selector */}
                <div>
                  <label className="block font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-1">السورة:</label>
                  <select
                    value={addSurahNumber}
                    onChange={(e) => {
                      const sNum = Number(e.target.value);
                      setAddSurahNumber(sNum);
                      setAddVerseNumber(1);
                    }}
                    className="w-full p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-bold outline-none"
                  >
                    {corpus.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {formatSurahName(s.name)} ({s.ayahs.length} آية)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Ayah Selector */}
                <div>
                  <label className="block font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-1">رقم الآية:</label>
                  <input
                    type="number"
                    min={1}
                    max={selectedSurahData ? selectedSurahData.ayahs.length : 286}
                    value={addVerseNumber}
                    onChange={(e) => setAddVerseNumber(Math.max(1, Math.min(selectedSurahData ? selectedSurahData.ayahs.length : 286, Number(e.target.value))))}
                    className="w-full p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-bold outline-none"
                  />
                </div>
              </div>

              {/* Ayah Preview */}
              {previewAyahText && (
                <div className="p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-1">
                  <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] font-bold">معاينة نص الآية:</span>
                  <p className="font-quran text-sm leading-relaxed text-[#0F1419] dark:text-[#F4F0E7]" dir="rtl">
                    {previewAyahText}
                  </p>
                </div>
              )}

              {/* Optional Personal Note for this occurrence */}
              <div>
                <label className="block font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-1">
                  ملاحظة شخصية لهذا الموضع (اختياري):
                </label>
                <input
                  type="text"
                  value={addNote}
                  onChange={(e) => setAddNote(e.target.value)}
                  placeholder="اكتب ملاحظتك هنا..."
                  className="w-full p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-[#DED8C9] dark:border-[#33433F] text-xs">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] text-[#53605E] dark:text-[#B7C1BC] font-medium cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleAddOccurrence}
                className="px-3.5 py-1.5 rounded-[6px] font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#358A85] dark:text-[#F4F0E7] border border-[#144848] dark:border-[#24615E] shadow-2xs transition-colors cursor-pointer"
              >
                إضافة الموضع إلى المقارنة
              </button>
            </div>
            </div>
      </Modal>

      {/* 8. DELETE CONFIRMATION MODAL */}
      <Modal
        isOpen={Boolean(deletingIndex !== null && currentGroup.occurrences[deletingIndex])}
        onClose={() => setDeletingIndex(null)}
        maxWidth="sm"
        ariaLabel="تأكيد حذف الموضع"
        className="text-xs"
      >
        {deletingIndex !== null && currentGroup.occurrences[deletingIndex] && (
          <>
            <ManuscriptCorner position="top-right" className="text-[#B8935F]/45 dark:text-[#C5A16A]/35 z-10" />
            <div className="flex items-center justify-between gap-1.5 px-4 py-3 bg-[#FBF9F2] dark:bg-[#172322] border-b border-[#DED8C9] dark:border-[#33433F] text-[#BE123C] dark:text-[#F43F5E]">
              <div className="flex items-center gap-1.5">
                <Trash2 className="w-4 h-4 shrink-0" />
                <h3 className="font-bold text-sm">تأكيد حذف الموضع</h3>
              </div>
              <button
                type="button"
                onClick={() => setDeletingIndex(null)}
                aria-label="إغلاق"
                className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                هل أنت متأكد من حذف الموضع ({deletingIndex + 1}) من هذه المقارنة؟
                <br />
                <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  سورة {formatSurahName(currentGroup.occurrences[deletingIndex].surahName)} - الآية {currentGroup.occurrences[deletingIndex].verseNumber}
                </span>
              </p>
              <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[#DED8C9] dark:border-[#33433F]">
                <button
                  type="button"
                  onClick={() => setDeletingIndex(null)}
                  className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmDeleteOccurrence(deletingIndex)}
                  className="px-3 py-1.5 rounded-[6px] font-bold bg-[#BE123C] text-[#F4F0E7] hover:bg-rose-800 transition-colors cursor-pointer shadow-2xs"
                >
                  تأكيد الحذف
                </button>
              </div>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};
