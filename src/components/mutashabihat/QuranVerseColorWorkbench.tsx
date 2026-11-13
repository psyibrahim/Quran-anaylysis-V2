import React, { useState, useMemo, useCallback } from 'react';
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
  applyHighlightRange,
  removeHighlightRange,
  resolveColorItem,
  resolveUnifiedRoleFromColorId,
  getUnifiedHighlightStyle,
} from '../../utils/mutashabihatColorEngine';
import { isDarkThemeActive } from '../../search/cssHighlightRegistry';
import { 
  RotateCcw, 
  RotateCw, 
  Eye, 
  EyeOff, 
  ZoomIn, 
  ZoomOut, 
  X, 
  Trash2, 
  BookmarkCheck, 
  Check, 
  HelpCircle,
  Copy 
} from 'lucide-react';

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
}

export const QuranVerseColorWorkbench: React.FC<QuranVerseColorWorkbenchProps> = ({
  textUthmani,
  ranges,
  palette,
  selectedColorId,
  onRangesChange,
  onSelectColor,
  readOnly = false,
  fontSize: externalFontSize,
  compact = false
}) => {
  // All display tokens (real words + authentic waqf marks in authentic positions)
  const tokens = useMemo<VerseDisplayToken[]>(() => parseVerseTokens(textUthmani), [textUthmani]);

  // Words parsed purely from the authentic text (real words only)
  const words = useMemo(() => getUthmaniWords(textUthmani), [textUthmani]);

  // Current selection indices [start, end] inclusive (0-indexed)
  const [selection, setSelection] = useState<[number, number] | null>(null);

  // Undo / Redo history stacks
  const [undoStack, setUndoStack] = useState<WordHighlightRange[][]>([]);
  const [redoStack, setRedoStack] = useState<WordHighlightRange[][]>([]);

  // Visual settings
  const [fontSize, setFontSize] = useState<number>(22); // px
  const [hideHighlights, setHideHighlights] = useState<boolean>(false);
  const [rangeNoteInput, setRangeNoteInput] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopyVerse = useCallback(() => {
    const rawReconstructed = tokens.map(t => t.text + t.separatorAfter).join('');
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(rawReconstructed).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }).catch(() => {});
    }
  }, [tokens]);

  // Theme state for accurate light/dark hatching & green fill
  const [isDark, setIsDark] = useState<boolean>(() => isDarkThemeActive());

  React.useEffect(() => {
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

  // Active color item
  const activeColor = useMemo(() => {
    if (!selectedColorId) return unifiedPalette[0] || null;
    return unifiedPalette.find(c => c.id === selectedColorId) || unifiedPalette[0] || null;
  }, [selectedColorId, unifiedPalette]);

  // Push new state to undo stack
  const pushState = useCallback((newRanges: WordHighlightRange[]) => {
    setUndoStack(prev => [...prev, ranges]);
    setRedoStack([]); // Clear redo on new action
    onRangesChange(newRanges);
  }, [ranges, onRangesChange]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack(prev => prev.slice(0, prev.length - 1));
    setRedoStack(prev => [...prev, ranges]);
    onRangesChange(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(prev => prev.slice(0, prev.length - 1));
    setUndoStack(prev => [...prev, ranges]);
    onRangesChange(next);
  };

  // Word click handler
  const handleWordClick = (wordIdx: number, e: React.MouseEvent) => {
    if (readOnly) return;

    // If Shift was pressed or we already have an active selection, extend the range
    if (e.shiftKey && selection !== null) {
      const min = Math.min(selection[0], wordIdx);
      const max = Math.max(selection[1], wordIdx);
      setSelection([min, max]);
      return;
    }

    if (selection !== null && selection[0] !== selection[1] && wordIdx >= selection[0] && wordIdx <= selection[1]) {
      // Clicked inside selected multi-word range -> deselect
      setSelection(null);
      return;
    }

    // If word is already part of an existing range, select that whole range
    const existingRange = findRangeForWord(ranges, wordIdx);
    if (existingRange && (selection === null || selection[0] !== existingRange.startIndex || selection[1] !== existingRange.endIndex)) {
      setSelection([existingRange.startIndex, existingRange.endIndex]);
      setRangeNoteInput(existingRange.note || '');
      if (resolveUnifiedRoleFromColorId(existingRange.colorId)) {
        onSelectColor(existingRange.colorId);
      }
      return;
    }

    // If single word selected again, deselect
    if (selection && selection[0] === wordIdx && selection[1] === wordIdx) {
      setSelection(null);
      return;
    }

    // Default: select this word
    setSelection([wordIdx, wordIdx]);
    setRangeNoteInput('');
  };

  // Expand or shrink selection
  const handleExtendToWord = (wordIdx: number) => {
    if (selection === null) {
      setSelection([wordIdx, wordIdx]);
      return;
    }
    const min = Math.min(selection[0], wordIdx);
    const max = Math.max(selection[1], wordIdx);
    setSelection([min, max]);
  };

  // Apply color to the current selection
  const handleApplyColor = (colorId: string) => {
    if (selection === null || words.length === 0) return;
    const [start, end] = selection;
    const newRange: WordHighlightRange = {
      id: `range_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      colorId,
      startIndex: start,
      endIndex: end,
      note: rangeNoteInput.trim() || undefined,
      indexedBy: 'word',
      updatedAt: new Date().toISOString()
    };

    const nextRanges = applyHighlightRange(ranges, newRange, words.length);
    pushState(nextRanges);
    setSelection(null);
    setRangeNoteInput('');
  };

  // Remove highlight from current selection
  const handleRemoveColor = () => {
    if (selection === null || words.length === 0) return;
    const [start, end] = selection;
    const nextRanges = removeHighlightRange(ranges, start, end, words.length);
    pushState(nextRanges);
    setSelection(null);
    setRangeNoteInput('');
  };

  // Clear all ranges from this verse
  const handleClearAll = () => {
    if (ranges.length === 0) return;
    if (window.confirm('هل تريد مسح جميع التلوينات من هذه الآية؟')) {
      pushState([]);
      setSelection(null);
    }
  };

  // Selection statistics
  const selectionInfo = useMemo(() => {
    if (selection === null) return null;
    const count = selection[1] - selection[0] + 1;
    const selectedWordsText = words.slice(selection[0], selection[1] + 1).join(' ');
    const existingRange = findRangeForWord(ranges, selection[0]);
    return { count, selectedWordsText, existingRange };
  }, [selection, words, ranges]);

  const currentFontSize = externalFontSize ?? fontSize;

  return (
    <div className={`w-full font-sans-arabic ${
      compact 
        ? 'space-y-2' 
        : 'bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-4 sm:p-5 shadow-xs space-y-3'
    }`}>
      {/* Top Toolbar: Rendered in standard mode or streamlined 1-line bar when actively editing in compact mode */}
      {compact ? (
        !readOnly && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs py-1 px-2 bg-[#F1ECE0]/75 dark:bg-[#142825]/80 rounded-[6px] border border-[#DED8C9]/80 dark:border-[#33433F]/80">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="p-1 rounded-[4px] hover:bg-[#DED8C9]/45 dark:hover:bg-[#1D3531] text-[#53605E] dark:text-[#B7C1BC] disabled:opacity-30 cursor-pointer"
                title="تراجع عن آخر تلوين (Ctrl+Z)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="p-1 rounded-[4px] hover:bg-[#DED8C9]/45 dark:hover:bg-[#1D3531] text-[#53605E] dark:text-[#B7C1BC] disabled:opacity-30 cursor-pointer"
                title="إعادة التلوين (Ctrl+Y)"
              >
                <RotateCw className="w-3.5 h-3.5" />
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
          <div className="flex items-center gap-1.5">
            {/* Undo Button */}
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0 || readOnly}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] disabled:opacity-40 cursor-pointer"
              title="تراجع عن آخر تلوين (Ctrl+Z)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {/* Redo Button */}
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0 || readOnly}
              className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] disabled:opacity-40 cursor-pointer"
              title="إعادة التلوين (Ctrl+Y)"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            <span className="h-4 w-px bg-[#DED8C9] dark:bg-[#33433F] mx-1" />

            {/* Zoom controls */}
            <div className="flex items-center gap-1 text-[#53605E] dark:text-[#B7C1BC]">
              <button
                type="button"
                onClick={() => setFontSize(prev => Math.max(16, prev - 2))}
                className="p-1.5 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] hover:bg-[#F1ECE0] cursor-pointer"
                title="تصغير خط الآية"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] px-1 text-[#0F1419] dark:text-[#F4F0E7] tabular-nums font-bold">{currentFontSize}px</span>
              <button
                type="button"
                onClick={() => setFontSize(prev => Math.min(36, prev + 2))}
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
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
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
        className={`${
          compact 
            ? 'py-1 select-text transition-all'
            : 'p-4 sm:p-5 rounded-[8px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] select-text transition-all'
        }`}
        dir="rtl"
      >
        <div 
          className={`font-quran text-[#0F1419] dark:text-[#F4F0E7] text-right flex flex-wrap items-center select-text isolate ${
            compact ? 'leading-[2.1] gap-y-1' : 'leading-[2.4] gap-y-2'
          }`}
          style={{ fontSize: `calc(${currentFontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
        >
          {tokens.map((token, tIdx) => {
            // Standalone Waqf mark or symbol (NOT a word)
            if (!token.isWord) {
              // Find adjacent previous and next real word indices to see if this waqf mark sits inside a highlighted range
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

              // Check if both previous and next words share the same unified highlight range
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
                      isGluedToPrev ? 'ms-0 pe-0.5 ps-0' : 'px-1'
                    }`}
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
            const range = findRangeForWord(ranges, wIdx);
            const isWordSelected = selection !== null && wIdx >= selection[0] && wIdx <= selection[1];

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
                  onClick={(e) => handleWordClick(wIdx, e)}
                  title={
                    range
                      ? role && colorItem
                        ? `«${token.text}» (كلمة ${wIdx + 1} من ${words.length}) — المعيار: ${colorItem.name}${range.note ? ` (${range.note})` : ''}`
                        : `«${token.text}» (كلمة ${wIdx + 1} من ${words.length}) — نطاق محفوظ غير مصنف ضمن المعايير الثلاثة${range.note ? ` (${range.note})` : ''}`
                      : `«${token.text}» (كلمة ${wIdx + 1} من ${words.length}) — انقر للتحديد، أو مع Shift لتحديد مقطع`
                  }
                  className={`relative isolate inline-block ${spacingClasses} py-0.5 rounded-[4px] cursor-pointer transition-colors duration-150 ${
                    isWordSelected
                      ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] bg-[#1A5C5C]/20 dark:bg-[#C5A16A]/25 font-bold z-10'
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
      {!readOnly && selection !== null && (
        <div className="p-3 sm:p-3.5 rounded-[8px] bg-[#F1ECE0]/85 dark:bg-[#142825]/90 border border-[#DED8C9] dark:border-[#33433F] space-y-2.5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pb-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-3.5 rounded-xs bg-[#1A5C5C] dark:bg-[#C5A16A] shrink-0" />
              <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                المقطع المحدد: ({selectionInfo?.count} {selectionInfo?.count === 1 ? 'كلمة' : 'كلمات'})
              </span>
              <span className="text-xs font-quran text-[#1A5C5C] dark:text-[#C5A16A] font-bold px-2 py-0.5 rounded-[4px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F]">
                « {selectionInfo?.selectedWordsText} »
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelection(null)}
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
              اختر المعيار لتمييز هذا المقطع:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {unifiedPalette.map((colorItem) => {
                const role = resolveUnifiedRoleFromColorId(colorItem.id) || 'shared';
                return (
                  <button
                    key={colorItem.id}
                    type="button"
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
                onClick={handleRemoveColor}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-rose-500/30 dark:border-rose-900/40 bg-rose-500/10 dark:bg-rose-950/30 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                title="إزالة أي تمييز عن هذا المقطع المحدد"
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
      {!compact && !readOnly && selection === null && (
        <div className="flex items-center justify-between text-[11px] text-[#53605E] dark:text-[#B7C1BC] bg-[#F1ECE0]/65 dark:bg-[#142825]/70 p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
            <span>
              طريقة التحديد: انقر على كلمة لتحديدها، أو انقر على الكلمة الأولى ثم انقر مع Shift على الكلمة الأخيرة لتحديد مقطع كامل وتلوينه.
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
