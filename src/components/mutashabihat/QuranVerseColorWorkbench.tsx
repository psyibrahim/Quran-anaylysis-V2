import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  WordHighlightRange,
  ColorPaletteItem,
  DEFAULT_COLOR_PALETTE,
  UnifiedHighlightRole,
} from '../../types/mutashabihat';
import {
  getUthmaniWords,
  parseVerseTokens,
  VerseDisplayToken,
  findRangeForWord,
  resolveColorItem,
  resolveUnifiedRoleFromColorId,
  getUnifiedHighlightStyle,
} from '../../utils/mutashabihatColorEngine';
import {
  ManualWordSelectionState,
  createInitialSelectionState,
  makeWordSelectionId,
  applyNormalWordClick,
  applyCtrlWordClick,
  applyShiftWordClick,
  clearWordSelection,
  undoWordSelection,
  groupSelectedWordsIntoRuns,
  applyColorToWordRuns,
  removeColorFromWordRuns,
} from '../../utils/manualWordSelection';
import { isDarkThemeActive } from '../../search/cssHighlightRegistry';
import {
  RotateCcw,
  Undo2,
  Redo2,
  Eye,
  EyeOff,
  ZoomIn,
  ZoomOut,
  X,
  Trash2,
  Check,
  HelpCircle,
  Copy,
} from 'lucide-react';

export interface SelectionSummaryInfo {
  totalWords: number;
  verseCount: number;
  previewText: string;
}

interface QuranVerseColorWorkbenchProps {
  textUthmani: string;
  ranges: WordHighlightRange[];
  palette: ColorPaletteItem[];
  selectedColorId: string | null;
  onRangesChange: (newRanges: WordHighlightRange[]) => void;
  onSelectColor: (colorId: string) => void;
  readOnly?: boolean;
  fontSize?: number;
  compact?: boolean;
  verseId?: string;
  selectionState?: ManualWordSelectionState;
  onWordSelect?: (
    wordId: string,
    meta: {
      shiftKey: boolean;
      ctrlOrMetaKey: boolean;
      existingRangeWordIds?: string[];
    }
  ) => void;
  onSelectionUndo?: () => void;
  onSelectionClear?: () => void;
  onApplyColorToSelection?: (colorId: string, note?: string) => void;
  onRemoveColorFromSelection?: () => void;
  isActionToolbarOwner?: boolean;
  selectionSummary?: SelectionSummaryInfo | null;
}

export const QuranVerseColorWorkbench: React.FC<QuranVerseColorWorkbenchProps> = ({
  textUthmani,
  ranges,
  palette: _palette,
  selectedColorId: _selectedColorId,
  onRangesChange,
  onSelectColor,
  readOnly = false,
  fontSize: externalFontSize,
  compact = false,
  verseId,
  selectionState: controlledSelectionState,
  onWordSelect,
  onSelectionUndo,
  onSelectionClear,
  onApplyColorToSelection,
  onRemoveColorFromSelection,
  isActionToolbarOwner = true,
  selectionSummary: externalSelectionSummary,
}) => {
  const resolvedVerseId = verseId || 'standalone';

  // All display tokens (real words + authentic waqf marks in authentic positions)
  const tokens = useMemo<VerseDisplayToken[]>(() => parseVerseTokens(textUthmani), [textUthmani]);

  // Words parsed purely from the authentic text (real words only)
  const words = useMemo(() => getUthmaniWords(textUthmani), [textUthmani]);

  const localOrderedWordIds = useMemo(
    () => words.map((_, idx) => makeWordSelectionId(resolvedVerseId, idx)),
    [words, resolvedVerseId]
  );

  // Local fallback selection state (when used standalone without parent studio controller)
  const [localSelectionState, setLocalSelectionState] = useState<ManualWordSelectionState>(
    createInitialSelectionState
  );

  const activeSelectionState = controlledSelectionState ?? localSelectionState;
  const isControlledSelection = Boolean(controlledSelectionState);

  // Color Undo / Redo history stacks (kept intact independently from Selection Undo)
  const [undoStack, setUndoStack] = useState<WordHighlightRange[][]>([]);
  const [redoStack, setRedoStack] = useState<WordHighlightRange[][]>([]);
  const lastCommittedRangesRef = useRef<WordHighlightRange[]>(ranges);
  const prevVerseIdRef = useRef<string>(resolvedVerseId);

  const areRangesEqual = (a: WordHighlightRange[], b: WordHighlightRange[]): boolean => {
    if (a === b) return true;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (
        a[i].id !== b[i].id ||
        a[i].colorId !== b[i].colorId ||
        a[i].startIndex !== b[i].startIndex ||
        a[i].endIndex !== b[i].endIndex ||
        a[i].note !== b[i].note
      ) {
        return false;
      }
    }
    return true;
  };

  useEffect(() => {
    if (prevVerseIdRef.current !== resolvedVerseId) {
      prevVerseIdRef.current = resolvedVerseId;
      lastCommittedRangesRef.current = ranges;
      setUndoStack([]);
      setRedoStack([]);
      return;
    }
    if (!areRangesEqual(ranges, lastCommittedRangesRef.current)) {
      const prevCommitted = lastCommittedRangesRef.current;
      lastCommittedRangesRef.current = ranges;
      setUndoStack((prev) => [...prev, prevCommitted]);
      setRedoStack([]);
    } else {
      lastCommittedRangesRef.current = ranges;
    }
  }, [ranges, resolvedVerseId]);

  // Visual settings
  const [fontSize, setFontSize] = useState<number>(22); // px
  const [hideHighlights, setHideHighlights] = useState<boolean>(false);
  const [rangeNoteInput, setRangeNoteInput] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopyVerse = useCallback(() => {
    const rawReconstructed = tokens.map((t) => t.text + t.separatorAfter).join('');
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard
        .writeText(rawReconstructed)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
        .catch(() => {});
    }
  }, [tokens]);

  // Theme state for accurate light/dark hatching & green fill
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

  // Always restrict interactive choices to the 3 unified criteria only
  const unifiedPalette = DEFAULT_COLOR_PALETTE;

  // Push new color state to color undo stack
  const pushColorState = useCallback(
    (newRanges: WordHighlightRange[]) => {
      setUndoStack((prev) => [...prev, ranges]);
      setRedoStack([]);
      lastCommittedRangesRef.current = newRanges;
      onRangesChange(newRanges);
    },
    [ranges, onRangesChange]
  );

  const handleColorUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, prev.length - 1));
    setRedoStack((prev) => [...prev, ranges]);
    lastCommittedRangesRef.current = previous;
    onRangesChange(previous);
  };

  const handleColorRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, prev.length - 1));
    setUndoStack((prev) => [...prev, ranges]);
    lastCommittedRangesRef.current = next;
    onRangesChange(next);
  };

  // Multi-step Selection Undo handler (NEVER alters applied colors)
  const handleSelectionUndo = () => {
    if (readOnly || activeSelectionState.history.length === 0) return;
    if (onSelectionUndo) {
      onSelectionUndo();
      return;
    }
    setLocalSelectionState((prev) => undoWordSelection(prev));
  };

  const handleClearSelection = () => {
    if (onSelectionClear) {
      onSelectionClear();
      return;
    }
    setLocalSelectionState((prev) => clearWordSelection(prev));
  };

  // Word click handler: normal click, Ctrl/Meta+Click (sparse toggle), cumulative Shift+Click
  const handleWordClick = (wordIdx: number, e: React.MouseEvent) => {
    if (readOnly) return;

    const wordId = makeWordSelectionId(resolvedVerseId, wordIdx);
    const isShift = e.shiftKey;
    const isCtrlOrMeta = e.ctrlKey || e.metaKey;

    const existingRange = findRangeForWord(ranges, wordIdx);
    const existingRangeWordIds = existingRange
      ? Array.from(
          { length: existingRange.endIndex - existingRange.startIndex + 1 },
          (_, offset) => makeWordSelectionId(resolvedVerseId, existingRange.startIndex + offset)
        )
      : undefined;

    if (!isShift && !isCtrlOrMeta) {
      if (existingRange) {
        setRangeNoteInput(existingRange.note || '');
        if (resolveUnifiedRoleFromColorId(existingRange.colorId)) {
          onSelectColor(existingRange.colorId);
        }
      } else {
        setRangeNoteInput('');
      }
    }

    if (onWordSelect) {
      onWordSelect(wordId, {
        shiftKey: isShift,
        ctrlOrMetaKey: isCtrlOrMeta,
        existingRangeWordIds,
      });
      return;
    }

    setLocalSelectionState((prev) => {
      if (isShift) {
        return applyShiftWordClick(prev, wordId, localOrderedWordIds);
      }
      if (isCtrlOrMeta) {
        return applyCtrlWordClick(prev, wordId);
      }
      return applyNormalWordClick(prev, wordId, existingRangeWordIds);
    });
  };

  // Apply color to selected words (sparse or contiguous, single-verse or multi-verse)
  const handleApplyColor = (colorId: string) => {
    if (onApplyColorToSelection) {
      onApplyColorToSelection(colorId, rangeNoteInput.trim() || undefined);
      setRangeNoteInput('');
      return;
    }

    if (words.length === 0) return;
    const runs = groupSelectedWordsIntoRuns(
      activeSelectionState.selectedIds,
      resolvedVerseId,
      words.length
    );
    if (runs.length === 0) return;

    const nextRanges = applyColorToWordRuns(ranges, runs, colorId, words.length, rangeNoteInput);
    pushColorState(nextRanges);
    setLocalSelectionState((prev) => clearWordSelection(prev));
    setRangeNoteInput('');
  };

  // Remove highlight from selected words (sparse or contiguous)
  const handleRemoveColor = () => {
    if (onRemoveColorFromSelection) {
      onRemoveColorFromSelection();
      setRangeNoteInput('');
      return;
    }

    if (words.length === 0) return;
    const runs = groupSelectedWordsIntoRuns(
      activeSelectionState.selectedIds,
      resolvedVerseId,
      words.length
    );
    if (runs.length === 0) return;

    const nextRanges = removeColorFromWordRuns(ranges, runs, words.length);
    pushColorState(nextRanges);
    setLocalSelectionState((prev) => clearWordSelection(prev));
    setRangeNoteInput('');
  };

  // Clear all ranges from this verse
  const handleClearAll = () => {
    if (ranges.length === 0) return;
    if (window.confirm('هل تريد مسح جميع التلوينات من هذه الآية؟')) {
      pushColorState([]);
      handleClearSelection();
    }
  };

  // Local verse selection stats (fallback when externalSelectionSummary is not provided)
  const localRunsInVerse = useMemo(
    () =>
      groupSelectedWordsIntoRuns(
        activeSelectionState.selectedIds,
        resolvedVerseId,
        words.length
      ),
    [activeSelectionState.selectedIds, resolvedVerseId, words.length]
  );

  const localSelectedIndices = useMemo(() => {
    const list: number[] = [];
    for (const run of localRunsInVerse) {
      for (let i = run.startIndex; i <= run.endIndex; i++) {
        list.push(i);
      }
    }
    return list;
  }, [localRunsInVerse]);

  const effectiveSelectionSummary: SelectionSummaryInfo | null = useMemo(() => {
    if (isControlledSelection) {
      if (externalSelectionSummary && externalSelectionSummary.totalWords > 0) {
        return externalSelectionSummary;
      }
      if (activeSelectionState.selectedIds.size === 0) return null;
    }
    if (localSelectedIndices.length === 0) return null;
    const previewParts = localRunsInVerse.map((run) =>
      words.slice(run.startIndex, run.endIndex + 1).join(' ')
    );
    return {
      totalWords: localSelectedIndices.length,
      verseCount: 1,
      previewText: previewParts.join(' · '),
    };
  }, [
    isControlledSelection,
    externalSelectionSummary,
    activeSelectionState.selectedIds.size,
    localSelectedIndices.length,
    localRunsInVerse,
    words,
  ]);

  const canUndoSelection = !readOnly && activeSelectionState.history.length > 0;
  const shouldShowActionToolbar =
    !readOnly &&
    isActionToolbarOwner &&
    effectiveSelectionSummary !== null &&
    effectiveSelectionSummary.totalWords > 0;

  const currentFontSize = externalFontSize ?? fontSize;

  return (
    <div
      className={`w-full font-sans-arabic ${
        compact
          ? 'space-y-2'
          : 'bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-4 sm:p-5 shadow-xs space-y-3'
      }`}
    >
      {/* Top Toolbar: Rendered in standard mode or streamlined 1-line bar when actively editing in compact mode */}
      {compact ? (
        !readOnly && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs py-1 px-2 bg-[#F1ECE0]/75 dark:bg-[#142825]/80 rounded-[6px] border border-[#DED8C9]/80 dark:border-[#33433F]/80">
            <div className="flex flex-wrap items-center gap-1">
              {/* Primary Per-Verse Selection Undo Arrow */}
              <button
                type="button"
                data-testid="selection-undo-btn"
                onClick={handleSelectionUndo}
                disabled={!canUndoSelection}
                className="p-1 rounded-[4px] hover:bg-[#DED8C9]/45 dark:hover:bg-[#1D3531] text-[#53605E] dark:text-[#B7C1BC] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title="تراجع عن آخر خطوة تحديد"
                aria-label="تراجع عن آخر خطوة تحديد"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <span className="h-3.5 w-px bg-[#DED8C9] dark:bg-[#33433F] mx-0.5" />

              {/* Preserved Color Undo / Redo Buttons */}
              <button
                type="button"
                data-testid="color-undo-btn"
                onClick={handleColorUndo}
                disabled={undoStack.length === 0}
                className="p-1 rounded-[4px] hover:bg-[#DED8C9]/45 dark:hover:bg-[#1D3531] text-[#53605E] dark:text-[#B7C1BC] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title="تراجع عن آخر تلوين (Ctrl+Z)"
                aria-label="تراجع عن آخر تلوين"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="color-redo-btn"
                onClick={handleColorRedo}
                disabled={redoStack.length === 0}
                className="p-1 rounded-[4px] hover:bg-[#DED8C9]/45 dark:hover:bg-[#1D3531] text-[#53605E] dark:text-[#B7C1BC] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                title="إعادة التلوين (Ctrl+Y)"
                aria-label="إعادة التلوين"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] tabular-nums px-1">
                {ranges.length} مقاطع ملونة
              </span>
              {ranges.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-[11px] text-[#7B8885] hover:text-rose-600 dark:hover:text-rose-400 px-1.5 transition-colors cursor-pointer"
                >
                  مسح التلوين
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleCopyVerse}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer px-1.5 py-0.5 rounded-[4px]"
              title="نسخ نص الآية الشريفة"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'تم النسخ' : 'نسخ الآية'}</span>
            </button>
          </div>
        )
      ) : (
        /* Standard Standalone Top Toolbar */
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Primary Per-Verse Selection Undo Arrow */}
            <button
              type="button"
              data-testid="selection-undo-btn"
              onClick={handleSelectionUndo}
              disabled={!canUndoSelection}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="تراجع عن آخر خطوة تحديد"
              aria-label="تراجع عن آخر خطوة تحديد"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <span className="h-4 w-px bg-[#DED8C9] dark:bg-[#33433F] mx-0.5" />

            {/* Preserved Color Undo / Redo Buttons */}
            <button
              type="button"
              data-testid="color-undo-btn"
              onClick={handleColorUndo}
              disabled={undoStack.length === 0 || readOnly}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="تراجع عن آخر تلوين (Ctrl+Z)"
              aria-label="تراجع عن آخر تلوين"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-testid="color-redo-btn"
              onClick={handleColorRedo}
              disabled={redoStack.length === 0 || readOnly}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="إعادة التلوين (Ctrl+Y)"
              aria-label="إعادة التلوين"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <span className="h-4 w-px bg-[#DED8C9] dark:bg-[#33433F] mx-1" />

            {/* Zoom controls */}
            <div className="flex items-center gap-1 text-[#53605E] dark:text-[#B7C1BC]">
              <button
                type="button"
                onClick={() => setFontSize((prev) => Math.max(16, prev - 2))}
                className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] cursor-pointer"
                title="تصغير خط الآية"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] px-1 text-[#0F1419] dark:text-[#F4F0E7] tabular-nums font-bold">
                {currentFontSize}px
              </span>
              <button
                type="button"
                onClick={() => setFontSize((prev) => Math.min(36, prev + 2))}
                className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] cursor-pointer"
                title="تكبير خط الآية"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="h-4 w-px bg-[#DED8C9] dark:bg-[#33433F] mx-1" />

            {/* Toggle Pure text mode */}
            <button
              type="button"
              onClick={() => setHideHighlights(!hideHighlights)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border transition-colors cursor-pointer text-xs ${
                hideHighlights
                  ? 'bg-[#1A5C5C]/15 text-[#1A5C5C] dark:bg-[#2B7470]/25 dark:text-[#F4F0E7] border-[#1A5C5C]/40 font-bold'
                  : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0]'
              }`}
              title="إخفاء التلوينات مؤقتاً لقراءة النص القرآني المجرّد"
            >
              {hideHighlights ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{hideHighlights ? 'إظهار التلوينات' : 'عرض مجرّد بدون ألوان'}</span>
            </button>

            <span className="h-4 w-px bg-[#DED8C9] dark:bg-[#33433F] mx-1" />

            {/* Copy pure authentic verse */}
            <button
              type="button"
              onClick={handleCopyVerse}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border transition-colors cursor-pointer text-xs ${
                copied
                  ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border-emerald-600/30 font-bold'
                  : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0]'
              }`}
              title="نسخ نص الآية الشريفة كاملاً إلى الحافظة"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'تم النسخ' : 'نسخ الآية'}</span>
            </button>
          </div>

          {/* Clear all highlight ranges */}
          {!readOnly && ranges.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-[#7B8885] hover:text-rose-600 dark:hover:text-rose-400 text-xs transition-colors cursor-pointer"
            >
              مسح جميع تلوينات الآية
            </button>
          )}
        </div>
      )}

      {/* Main Authentic Quranic Verse Canvas */}
      <div
        data-testid="manual-coloring-verse-canvas"
        data-verse-id={resolvedVerseId}
        onMouseDown={(e) => {
          if (!readOnly && (e.shiftKey || e.ctrlKey || e.metaKey || e.detail > 1)) {
            e.preventDefault();
          }
        }}
        className={`${
          compact
            ? 'py-1 transition-all'
            : 'p-4 sm:p-5 rounded-[8px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] transition-all'
        } ${readOnly ? 'select-text' : 'select-none'}`}
        dir="rtl"
      >
        <div
          className={`font-quran text-[#0F1419] dark:text-[#F4F0E7] text-right flex flex-wrap items-center isolate ${
            readOnly ? 'select-text' : 'select-none'
          } ${compact ? 'leading-[2.1] gap-y-1' : 'leading-[2.4] gap-y-2'}`}
          style={{ fontSize: `calc(${currentFontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
        >
          {tokens.map((token, tIdx) => {
            // Standalone Waqf mark or symbol (NOT a word)
            if (!token.isWord) {
              let prevWordIdx = -1;
              for (let i = tIdx - 1; i >= 0; i--) {
                if (tokens[i].isWord) {
                  prevWordIdx = tokens[i].wordIndex;
                  break;
                }
              }
              let nextWordIdx = -1;
              for (let i = tIdx + 1; i < tokens.length; i++) {
                if (tokens[i].isWord) {
                  nextWordIdx = tokens[i].wordIndex;
                  break;
                }
              }

              let waqfRole: UnifiedHighlightRole | null = null;
              if (!hideHighlights && prevWordIdx >= 0 && nextWordIdx >= 0) {
                const prevRange = findRangeForWord(ranges, prevWordIdx);
                const nextRange = findRangeForWord(ranges, nextWordIdx);
                if (prevRange && nextRange && prevRange.id === nextRange.id) {
                  waqfRole = resolveUnifiedRoleFromColorId(prevRange.colorId);
                }
              }

              const isGluedToPrev = tIdx > 0 && tokens[tIdx - 1]?.separatorAfter === '';

              return (
                <React.Fragment key={`token_frag_${tIdx}`}>
                  <span
                    className={`relative isolate inline-block pointer-events-none cursor-default text-[#7B8885] dark:text-[#8B9B96] font-normal ${
                      readOnly ? '' : 'select-none'
                    } ${isGluedToPrev ? 'ms-0 pe-0.5 ps-0' : 'px-1'}`}
                  >
                    {waqfRole && (
                      <span
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          inset: '3px 0px',
                          zIndex: -1,
                          pointerEvents: 'none',
                          ...getUnifiedHighlightStyle(waqfRole, isDark),
                        }}
                      />
                    )}
                    {token.text}
                  </span>
                  {token.separatorAfter}
                </React.Fragment>
              );
            }

            // Real Quranic lexical word
            const wIdx = token.wordIndex;
            const wordId = makeWordSelectionId(resolvedVerseId, wIdx);
            const range = findRangeForWord(ranges, wIdx);
            const isWordSelected = !readOnly && activeSelectionState.selectedIds.has(wordId);
            const isAnchorWord = !readOnly && activeSelectionState.anchorId === wordId;

            // Resolve unified role ONLY; unclassifiable legacy ranges remain unhighlighted
            const role: UnifiedHighlightRole | null =
              range && !hideHighlights ? resolveUnifiedRoleFromColorId(range.colorId) : null;
            const colorItem: ColorPaletteItem | null =
              range && role ? resolveColorItem(unifiedPalette, range.colorId) : null;

            const isGluedToNext = token.separatorAfter === '';
            const isGluedToPrev = tIdx > 0 && tokens[tIdx - 1]?.separatorAfter === '';
            const spacingClasses = isGluedToNext
              ? 'ms-0.5 me-0 pe-0.5 ps-1'
              : isGluedToPrev
              ? 'ms-0 me-0.5 ps-0.5 pe-1'
              : 'mx-0.5 px-1';

            return (
              <React.Fragment key={`word_frag_${wIdx}`}>
                <span
                  data-testid={`quran-word-${wIdx}`}
                  data-word-id={wordId}
                  data-word-index={wIdx}
                  data-selected={isWordSelected ? 'true' : 'false'}
                  data-anchor={isAnchorWord ? 'true' : 'false'}
                  aria-pressed={readOnly ? undefined : isWordSelected}
                  onClick={(e) => handleWordClick(wIdx, e)}
                  title={
                    range
                      ? role && colorItem
                        ? `«${token.text}» (كلمة ${wIdx + 1} من ${words.length}) — المعيار: ${colorItem.name}${range.note ? ` (${range.note})` : ''}`
                        : `«${token.text}» (كلمة ${wIdx + 1} من ${words.length}) — نطاق محفوظ غير مصنف ضمن المعايير الثلاثة${range.note ? ` (${range.note})` : ''}`
                      : `«${token.text}» (كلمة ${wIdx + 1} من ${words.length}) — انقر للتحديد، Ctrl للتحديد المتفرق، Shift لتمديد المقطع`
                  }
                  className={`relative isolate inline-block ${spacingClasses} py-0.5 rounded-[4px] ${
                    readOnly ? 'cursor-default' : 'cursor-pointer select-none'
                  } transition-colors duration-150 ${
                    isWordSelected
                      ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] ring-offset-1 ring-offset-[#F7F4EA] dark:ring-offset-[#121C1B] bg-[#1A5C5C]/20 dark:bg-[#C5A16A]/25 font-bold z-10'
                      : readOnly
                      ? ''
                      : 'hover:bg-[#DED8C9]/35 dark:hover:bg-[#33433F]/40'
                  }`}
                >
                  {/* Independent background layer so hatching/fill never obscures letters, dots, or harakat */}
                  {role && (
                    <span
                      aria-hidden="true"
                      data-testid={`manual-bg-${role}`}
                      data-highlight-role={role}
                      style={{
                        position: 'absolute',
                        inset: '3px 0px',
                        zIndex: -1,
                        borderRadius: '3px',
                        pointerEvents: 'none',
                        ...getUnifiedHighlightStyle(role, isDark),
                      }}
                    />
                  )}
                  {/* The Pure Authentic Quranic Word (Tashkeel & Glyphs preserved 100%) */}
                  {token.text}
                </span>
                {token.separatorAfter}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Interactive Selection Action Toolbar */}
      {shouldShowActionToolbar && effectiveSelectionSummary && (
        <div
          data-testid="selection-action-toolbar"
          className="p-3 sm:p-3.5 rounded-[8px] bg-[#F1ECE0]/85 dark:bg-[#142825]/90 border border-[#DED8C9] dark:border-[#33433F] space-y-2.5"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pb-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="w-1.5 h-3.5 rounded-xs bg-[#1A5C5C] dark:bg-[#C5A16A] shrink-0" />
              <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                المحدد: ({effectiveSelectionSummary.totalWords}{' '}
                {effectiveSelectionSummary.totalWords === 1 ? 'كلمة' : 'كلمات'}
                {effectiveSelectionSummary.verseCount > 1
                  ? ` في ${effectiveSelectionSummary.verseCount} آيات`
                  : ''}
                )
              </span>
              <span className="text-xs font-quran text-[#1A5C5C] dark:text-[#C5A16A] font-bold px-2 py-0.5 rounded-[4px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] max-w-full break-words">
                « {effectiveSelectionSummary.previewText} »
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="clear-selection-btn"
                onClick={handleClearSelection}
                className="inline-flex items-center gap-1 text-xs text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء التحديد</span>
              </button>
            </div>
          </div>

          {/* Unified 3-Criteria Palette Row for 1-Click Coloring */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] block">
              اختر المعيار لتمييز الكلمات المحددة:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {unifiedPalette.map((colorItem) => {
                const role = resolveUnifiedRoleFromColorId(colorItem.id) || 'shared';
                return (
                  <button
                    key={colorItem.id}
                    type="button"
                    data-testid={`apply-color-${colorItem.id}`}
                    onClick={() => handleApplyColor(colorItem.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs font-bold hover:border-[#1A5C5C] dark:hover:border-[#C5A16A] transition-colors cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className="w-5 h-4 rounded-[3px] border border-[#C9BFA9] dark:border-[#3E524D] shrink-0"
                      style={getUnifiedHighlightStyle(role, isDark)}
                    />
                    <span className="text-[#0F1419] dark:text-[#F4F0E7]">{colorItem.name}</span>
                  </button>
                );
              })}

              {/* Remove Color Action */}
              <button
                type="button"
                data-testid="remove-color-selection-btn"
                onClick={handleRemoveColor}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-rose-500/30 dark:border-rose-900/40 bg-rose-500/10 dark:bg-rose-950/30 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                title="إزالة أي تمييز عن الكلمات المحددة"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>إزالة التمييز</span>
              </button>
            </div>
          </div>

          {/* Optional Note for this range */}
          <div className="pt-0.5">
            <input
              type="text"
              value={rangeNoteInput}
              onChange={(e) => setRangeNoteInput(e.target.value)}
              placeholder="ملاحظة اختيارية على هذا المقطع..."
              className="w-full px-3 py-1.5 text-xs rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:ring-1 focus:ring-[#1A5C5C]"
            />
          </div>
        </div>
      )}

      {/* Guide notice if no selection (rendered in full standalone mode; compact mode shows it once in parent studio) */}
      {!compact && !readOnly && effectiveSelectionSummary === null && (
        <div className="flex items-center justify-between text-[11px] text-[#53605E] dark:text-[#B7C1BC] bg-[#F1ECE0]/65 dark:bg-[#142825]/70 p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
            <span>
              طريقة التحديد: انقر لتحديد كلمة، أو Ctrl+نقر لكلمات متفرقة، أو Shift+نقر لإضافة مقطع متصل إلى التحديد.
            </span>
          </div>
          <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] tabular-nums shrink-0">
            {ranges.length} مقاطع ملونة
          </span>
        </div>
      )}
    </div>
  );
};

