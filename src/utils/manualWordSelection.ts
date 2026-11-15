import { WordHighlightRange } from '../types/mutashabihat';
import {
  applyHighlightRange,
  removeHighlightRange,
} from './mutashabihatColorEngine';

/**
 * Stable unique identifier for a lexical Quranic word inside a manual coloring session:
 * `${verseId}:${wordIndex}` where `wordIndex` is 0-indexed lexical word position.
 */
export type WordSelectionId = string;

export interface WordSelectionSnapshot {
  selectedIds: WordSelectionId[];
  anchorId: WordSelectionId | null;
}

export interface ManualWordSelectionState {
  selectedIds: Set<WordSelectionId>;
  anchorId: WordSelectionId | null;
  history: WordSelectionSnapshot[];
}

export interface VerseWordRun {
  startIndex: number;
  endIndex: number;
}

export function makeWordSelectionId(verseId: string, wordIndex: number): WordSelectionId {
  return `${verseId}:${wordIndex}`;
}

export function parseWordSelectionId(
  wordId: WordSelectionId
): { verseId: string; wordIndex: number } | null {
  const sep = wordId.lastIndexOf(':');
  if (sep <= 0) return null;
  const verseId = wordId.slice(0, sep);
  const idx = Number(wordId.slice(sep + 1));
  if (!Number.isInteger(idx) || idx < 0) return null;
  return { verseId, wordIndex: idx };
}

export function createInitialSelectionState(): ManualWordSelectionState {
  return {
    selectedIds: new Set<WordSelectionId>(),
    anchorId: null,
    history: [],
  };
}

function toSnapshot(state: ManualWordSelectionState): WordSelectionSnapshot {
  return {
    selectedIds: Array.from(state.selectedIds),
    anchorId: state.anchorId,
  };
}

function areSetsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

function pushTransition(
  prev: ManualWordSelectionState,
  nextSelected: Set<WordSelectionId>,
  nextAnchor: WordSelectionId | null
): ManualWordSelectionState {
  if (areSetsEqual(prev.selectedIds, nextSelected) && prev.anchorId === nextAnchor) {
    return prev;
  }
  return {
    selectedIds: nextSelected,
    anchorId: nextAnchor,
    history: [...prev.history, toSnapshot(prev)],
  };
}

/**
 * Normal click (no Shift, no Ctrl/Meta):
 * - Replaces active selection with clicked word (or existing colored multi-word range if provided).
 * - Clicking the exact same sole selection deselects it.
 * - Updates anchor explicitly and records previous state in selection history.
 */
export function applyNormalWordClick(
  state: ManualWordSelectionState,
  wordId: WordSelectionId,
  existingRangeWordIds?: WordSelectionId[]
): ManualWordSelectionState {
  if (existingRangeWordIds && existingRangeWordIds.length > 1) {
    const rangeSet = new Set(existingRangeWordIds);
    if (areSetsEqual(state.selectedIds, rangeSet)) {
      return pushTransition(state, new Set<WordSelectionId>(), null);
    }
    return pushTransition(state, rangeSet, wordId);
  }

  if (state.selectedIds.size === 1 && state.selectedIds.has(wordId)) {
    return pushTransition(state, new Set<WordSelectionId>(), null);
  }

  return pushTransition(state, new Set<WordSelectionId>([wordId]), wordId);
}

/**
 * Ctrl / Meta + Click:
 * - Toggles ONLY the clicked word without clearing other selected words.
 * - Updates anchor cleanly so subsequent Shift + Click remains predictable.
 */
export function applyCtrlWordClick(
  state: ManualWordSelectionState,
  wordId: WordSelectionId
): ManualWordSelectionState {
  const nextSelected = new Set(state.selectedIds);
  let nextAnchor = state.anchorId;

  if (nextSelected.has(wordId)) {
    nextSelected.delete(wordId);
    if (nextAnchor === wordId) {
      const remaining = Array.from(nextSelected);
      nextAnchor = remaining.length > 0 ? remaining[remaining.length - 1] : null;
    }
  } else {
    nextSelected.add(wordId);
    nextAnchor = wordId;
  }

  return pushTransition(state, nextSelected, nextAnchor);
}

/**
 * Cumulative Shift + Click:
 * - Selects the contiguous span between current anchor and clicked word (within a verse or across verses).
 * - ADDS the range to existing selected words rather than replacing sparse or prior-range selections.
 */
export function applyShiftWordClick(
  state: ManualWordSelectionState,
  targetWordId: WordSelectionId,
  orderedWordIds: WordSelectionId[]
): ManualWordSelectionState {
  const targetPos = orderedWordIds.indexOf(targetWordId);
  if (targetPos === -1) {
    return applyNormalWordClick(state, targetWordId);
  }

  let effectiveAnchor: WordSelectionId | null =
    state.anchorId && orderedWordIds.indexOf(state.anchorId) !== -1
      ? state.anchorId
      : null;

  if (!effectiveAnchor && state.selectedIds.size > 0) {
    const selectedArr = Array.from(state.selectedIds);
    for (let i = selectedArr.length - 1; i >= 0; i--) {
      if (orderedWordIds.indexOf(selectedArr[i]) !== -1) {
        effectiveAnchor = selectedArr[i];
        break;
      }
    }
  }

  if (!effectiveAnchor) {
    effectiveAnchor = targetWordId;
  }

  const anchorPos = orderedWordIds.indexOf(effectiveAnchor);
  const minPos = Math.min(anchorPos, targetPos);
  const maxPos = Math.max(anchorPos, targetPos);

  const nextSelected = new Set(state.selectedIds);
  for (let i = minPos; i <= maxPos; i++) {
    nextSelected.add(orderedWordIds[i]);
  }

  return pushTransition(state, nextSelected, effectiveAnchor);
}

export function clearWordSelection(
  state: ManualWordSelectionState
): ManualWordSelectionState {
  if (state.selectedIds.size === 0 && state.anchorId === null) {
    return state;
  }
  return pushTransition(state, new Set<WordSelectionId>(), null);
}

/**
 * Restores the previous selection state (selected words + anchor) without altering applied colors.
 */
export function undoWordSelection(
  state: ManualWordSelectionState
): ManualWordSelectionState {
  if (state.history.length === 0) return state;
  const previous = state.history[state.history.length - 1];
  return {
    selectedIds: new Set<WordSelectionId>(previous.selectedIds),
    anchorId: previous.anchorId,
    history: state.history.slice(0, -1),
  };
}

/**
 * Prunes any word IDs no longer present in the ordered word list (e.g. if an occurrence was deleted),
 * while keeping remaining selections intact.
 */
export function reconcileSelectionWithOrderedWords(
  state: ManualWordSelectionState,
  orderedWordIds: WordSelectionId[]
): ManualWordSelectionState {
  if (state.selectedIds.size === 0 && !state.anchorId && state.history.length === 0) {
    return state;
  }
  const validSet = new Set(orderedWordIds);
  let changed = false;

  const nextSelected = new Set<WordSelectionId>();
  for (const id of state.selectedIds) {
    if (validSet.has(id)) {
      nextSelected.add(id);
    } else {
      changed = true;
    }
  }

  let nextAnchor = state.anchorId;
  if (nextAnchor && !validSet.has(nextAnchor)) {
    const remaining = Array.from(nextSelected);
    nextAnchor = remaining.length > 0 ? remaining[remaining.length - 1] : null;
    changed = true;
  }

  if (!changed) return state;
  return {
    ...state,
    selectedIds: nextSelected,
    anchorId: nextAnchor,
  };
}

/**
 * Groups selected words for a specific verse into minimal contiguous [startIndex, endIndex] runs.
 */
export function groupSelectedWordsIntoRuns(
  selectedIds: Set<WordSelectionId>,
  verseId: string,
  totalWords: number
): VerseWordRun[] {
  const indices: number[] = [];
  for (const id of selectedIds) {
    const parsed = parseWordSelectionId(id);
    if (parsed && parsed.verseId === verseId && parsed.wordIndex < totalWords) {
      indices.push(parsed.wordIndex);
    }
  }
  if (indices.length === 0) return [];

  indices.sort((a, b) => a - b);
  const runs: VerseWordRun[] = [];
  let start = indices[0];
  let end = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const idx = indices[i];
    if (idx === end + 1) {
      end = idx;
    } else if (idx > end + 1) {
      runs.push({ startIndex: start, endIndex: end });
      start = idx;
      end = idx;
    }
  }
  runs.push({ startIndex: start, endIndex: end });
  return runs;
}

/**
 * Applies a highlight color across sparse or contiguous runs for a single verse,
 * preserving the existing mutashabihatColorEngine WordHighlightRange format.
 */
export function applyColorToWordRuns(
  existingRanges: WordHighlightRange[] | undefined,
  runs: VerseWordRun[],
  colorId: string,
  totalWords: number,
  note?: string
): WordHighlightRange[] {
  let acc = existingRanges ? [...existingRanges] : [];
  const trimmedNote = note?.trim() || undefined;
  const nowIso = new Date().toISOString();

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    const newRange: WordHighlightRange = {
      id: `range_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`,
      colorId,
      startIndex: run.startIndex,
      endIndex: run.endIndex,
      note: trimmedNote,
      indexedBy: 'word',
      updatedAt: nowIso,
    };
    acc = applyHighlightRange(acc, newRange, totalWords);
  }
  return acc;
}

/**
 * Removes highlights across sparse or contiguous runs for a single verse.
 */
export function removeColorFromWordRuns(
  existingRanges: WordHighlightRange[] | undefined,
  runs: VerseWordRun[],
  totalWords: number
): WordHighlightRange[] {
  let acc = existingRanges ? [...existingRanges] : [];
  for (const run of runs) {
    acc = removeHighlightRange(acc, run.startIndex, run.endIndex, totalWords);
  }
  return acc;
}
