import { test, describe } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  createInitialSelectionState,
  makeWordSelectionId,
  applyNormalWordClick,
  applyCtrlWordClick,
  applyShiftWordClick,
  clearWordSelection,
  undoWordSelection,
  reconcileSelectionWithOrderedWords,
  groupSelectedWordsIntoRuns,
  applyColorToWordRuns,
  removeColorFromWordRuns,
} from '../src/utils/manualWordSelection';
import { DEFAULT_COLOR_PALETTE, UNIFIED_COLOR_IDS, WordHighlightRange } from '../src/types/mutashabihat';
import { getUthmaniWords, findRangeForWord } from '../src/utils/mutashabihatColorEngine';
import { QuranVerseColorWorkbench } from '../src/components/mutashabihat/QuranVerseColorWorkbench';

describe('Manual Quran Coloring — Word Selection System Tests', () => {
  const verseA = '2:61';
  const verseB = '3:112';
  const orderedWords = [
    ...Array.from({ length: 8 }, (_, i) => makeWordSelectionId(verseA, i)),
    ...Array.from({ length: 6 }, (_, i) => makeWordSelectionId(verseB, i)),
  ];

  // 1. تحديد كلمة واحدة بنقر عادي
  test('1. Single word selection via normal click and toggle-off on re-click', () => {
    let state = createInitialSelectionState();
    const w2 = makeWordSelectionId(verseA, 2);

    state = applyNormalWordClick(state, w2);
    assert.deepStrictEqual(Array.from(state.selectedIds), [w2]);
    assert.strictEqual(state.anchorId, w2);
    assert.strictEqual(state.history.length, 1);

    // Clicking another single word replaces selection and moves anchor
    const w5 = makeWordSelectionId(verseA, 5);
    state = applyNormalWordClick(state, w5);
    assert.deepStrictEqual(Array.from(state.selectedIds), [w5]);
    assert.strictEqual(state.anchorId, w5);
    assert.strictEqual(state.history.length, 2);

    // Clicking the sole selected word deselects it
    state = applyNormalWordClick(state, w5);
    assert.strictEqual(state.selectedIds.size, 0);
    assert.strictEqual(state.anchorId, null);
  });

  // 2. تحديد 3 كلمات متفرقة باستخدام Ctrl + Click داخل الآية وعبر الآيات
  test('2. Ctrl + Click selects 3 non-adjacent words within a verse and across verses', () => {
    let state = createInitialSelectionState();
    const w0 = makeWordSelectionId(verseA, 0);
    const w4 = makeWordSelectionId(verseA, 4);
    const wB2 = makeWordSelectionId(verseB, 2);

    state = applyCtrlWordClick(state, w0);
    state = applyCtrlWordClick(state, w4);
    state = applyCtrlWordClick(state, wB2);

    assert.strictEqual(state.selectedIds.size, 3);
    assert.ok(state.selectedIds.has(w0));
    assert.ok(state.selectedIds.has(w4));
    assert.ok(state.selectedIds.has(wB2));
    assert.strictEqual(state.anchorId, wB2);
  });

  // 3. إلغاء تحديد كلمة واحدة فقط بـ Ctrl + Click دون المساس بالبقية
  test('3. Ctrl + Click on an already-selected word deselects ONLY that word', () => {
    let state = createInitialSelectionState();
    const w0 = makeWordSelectionId(verseA, 0);
    const w4 = makeWordSelectionId(verseA, 4);
    const w6 = makeWordSelectionId(verseA, 6);

    state = applyCtrlWordClick(state, w0);
    state = applyCtrlWordClick(state, w4);
    state = applyCtrlWordClick(state, w6);

    // Deselect middle word w4
    state = applyCtrlWordClick(state, w4);
    assert.strictEqual(state.selectedIds.size, 2);
    assert.ok(state.selectedIds.has(w0));
    assert.strictEqual(state.selectedIds.has(w4), false);
    assert.ok(state.selectedIds.has(w6));
    assert.strictEqual(state.anchorId, w6);

    // Deselect current anchor w6 -> anchor falls back cleanly to remaining w0
    state = applyCtrlWordClick(state, w6);
    assert.strictEqual(state.selectedIds.size, 1);
    assert.ok(state.selectedIds.has(w0));
    assert.strictEqual(state.anchorId, w0);
  });

  // 4. تحديد كلمات متفرقة بـ Ctrl ثم Shift + Click لإضافة مجموعة متسلسلة دون حذف ما سبق
  test('4. Cumulative Shift + Click adds contiguous range while preserving prior Ctrl sparse selections', () => {
    let state = createInitialSelectionState();
    const w0 = makeWordSelectionId(verseA, 0);
    const w3 = makeWordSelectionId(verseA, 3);
    const w6 = makeWordSelectionId(verseA, 6);

    // Select sparse word w0, then anchor at w3 via Ctrl
    state = applyCtrlWordClick(state, w0);
    state = applyCtrlWordClick(state, w3);
    // Shift + Click w6 -> adds [w3, w4, w5, w6] while keeping w0
    state = applyShiftWordClick(state, w6, orderedWords);

    assert.deepStrictEqual(
      Array.from(state.selectedIds).sort(),
      [w0, w3, makeWordSelectionId(verseA, 4), makeWordSelectionId(verseA, 5), w6].sort()
    );
    assert.ok(state.selectedIds.has(w0), 'Sparse selection w0 must NOT be erased by Shift+Click');
  });

  // 5. تكرار Shift + Click عدة مرات وتراكم التحديدات (بما في ذلك عبر الآيات)
  test('5. Repeated Shift + Click accumulates multiple contiguous ranges across verses', () => {
    let state = createInitialSelectionState();

    // First range: verseA[1..3]
    state = applyNormalWordClick(state, makeWordSelectionId(verseA, 1));
    state = applyShiftWordClick(state, makeWordSelectionId(verseA, 3), orderedWords);

    // Set second anchor via Ctrl+Click on verseA[6], then Shift+Click across into verseB[1]
    state = applyCtrlWordClick(state, makeWordSelectionId(verseA, 6));
    state = applyShiftWordClick(state, makeWordSelectionId(verseB, 1), orderedWords);

    // Expected: verseA[1,2,3] + verseA[6,7] + verseB[0,1] = 7 words
    const expected = [
      makeWordSelectionId(verseA, 1),
      makeWordSelectionId(verseA, 2),
      makeWordSelectionId(verseA, 3),
      makeWordSelectionId(verseA, 6),
      makeWordSelectionId(verseA, 7),
      makeWordSelectionId(verseB, 0),
      makeWordSelectionId(verseB, 1),
    ];
    assert.strictEqual(state.selectedIds.size, expected.length);
    for (const id of expected) {
      assert.ok(state.selectedIds.has(id), `Expected ${id} to be accumulated`);
    }

    // Repeat Shift+Click backwards from anchor verseA[6] to verseA[5] -> adds verseA[5] without dropping anything
    state = applyShiftWordClick(state, makeWordSelectionId(verseA, 5), orderedWords);
    assert.strictEqual(state.selectedIds.size, expected.length + 1);
    assert.ok(state.selectedIds.has(makeWordSelectionId(verseA, 5)));
  });

  // 6. الجمع بين Ctrl و Shift بترتيبات مختلفة + الكلمات المتكررة في الآية نفسها
  test('6. Combining Ctrl and Shift in arbitrary order and distinguishing identical repeated words', () => {
    const repeatedText = 'ٱللَّهُ لَا إِلَٰهَ إِلَّا ٱللَّهُ رَبُّ ٱللَّهِ';
    const words = getUthmaniWords(repeatedText);
    assert.strictEqual(words[0], 'ٱللَّهُ');
    assert.strictEqual(words[4], 'ٱللَّهُ');
    const ids = words.map((_, i) => makeWordSelectionId('test:1', i));

    let state = createInitialSelectionState();
    // Click first «ٱللَّهُ» (index 0), Shift to index 1, Ctrl-click second «ٱللَّهُ» (index 4), Ctrl-toggle off index 0
    state = applyNormalWordClick(state, ids[0]);
    state = applyShiftWordClick(state, ids[1], ids);
    state = applyCtrlWordClick(state, ids[4]);
    state = applyCtrlWordClick(state, ids[0]); // deselects ONLY first occurrence

    assert.strictEqual(state.selectedIds.has(ids[0]), false);
    assert.strictEqual(state.selectedIds.has(ids[1]), true);
    assert.strictEqual(state.selectedIds.has(ids[4]), true);
  });

  // 7 & 8. الخطأ في النقر ثم التراجع المتعدد لاستعادة الحالة بدقة (بما في ذلك نقطة الارتكاز)
  test('7 & 8. Misclick followed by multi-step sequential Undo accurately restores selection and anchor', () => {
    let state = createInitialSelectionState();
    const w1 = makeWordSelectionId(verseA, 1);
    const w3 = makeWordSelectionId(verseA, 3);
    const w5 = makeWordSelectionId(verseA, 5);
    const w7 = makeWordSelectionId(verseA, 7);

    // Step 1: select w1
    state = applyNormalWordClick(state, w1);
    // Step 2: Ctrl+Click w3 -> {w1, w3}, anchor=w3
    state = applyCtrlWordClick(state, w3);
    // Step 3: Shift+Click w5 -> {w1, w3, w4, w5}, anchor=w3
    state = applyShiftWordClick(state, w5, orderedWords);
    // Step 4: Misclick without Ctrl/Shift on w7 -> wipes selection to {w7}!
    state = applyNormalWordClick(state, w7);
    assert.deepStrictEqual(Array.from(state.selectedIds), [w7]);
    assert.strictEqual(state.anchorId, w7);

    // Undo #1 -> restores {w1, w3, w4, w5} and anchor=w3!
    state = undoWordSelection(state);
    assert.deepStrictEqual(
      Array.from(state.selectedIds).sort(),
      [w1, w3, makeWordSelectionId(verseA, 4), w5].sort()
    );
    assert.strictEqual(state.anchorId, w3);

    // Undo #2 -> restores {w1, w3} and anchor=w3
    state = undoWordSelection(state);
    assert.deepStrictEqual(Array.from(state.selectedIds).sort(), [w1, w3].sort());
    assert.strictEqual(state.anchorId, w3);

    // Undo #3 -> restores {w1} and anchor=w1
    state = undoWordSelection(state);
    assert.deepStrictEqual(Array.from(state.selectedIds), [w1]);
    assert.strictEqual(state.anchorId, w1);

    // Undo #4 -> restores initial empty state
    state = undoWordSelection(state);
    assert.strictEqual(state.selectedIds.size, 0);
    assert.strictEqual(state.anchorId, null);
    assert.strictEqual(state.history.length, 0);

    // Extra Undo is safe no-op
    const afterNoOp = undoWordSelection(state);
    assert.strictEqual(afterNoOp, state);
  });

  // 9 & 10. تعطيل التحديد النصي الأصلي للمتصفح وعدم تأثر الألوان المطبقة مسبقاً بالتراجع عن التحديد
  test('9 & 10. UI disables native browser text selection (select-none), disables Undo when empty, and selection Undo never mutates applied colors', () => {
    const verse = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    const words = getUthmaniWords(verse);

    // Apply green color to word 1 first
    let ranges: WordHighlightRange[] = applyColorToWordRuns(
      [],
      [{ startIndex: 1, endIndex: 1 }],
      UNIFIED_COLOR_IDS.SHARED,
      words.length
    );

    // Now build a sparse selection on words 0 and 3, apply added blue color
    let selState = createInitialSelectionState();
    selState = applyCtrlWordClick(selState, makeWordSelectionId('1:1', 0));
    selState = applyCtrlWordClick(selState, makeWordSelectionId('1:1', 3));
    const runs = groupSelectedWordsIntoRuns(selState.selectedIds, '1:1', words.length);
    assert.deepStrictEqual(runs, [
      { startIndex: 0, endIndex: 0 },
      { startIndex: 3, endIndex: 3 },
    ]);

    ranges = applyColorToWordRuns(ranges, runs, UNIFIED_COLOR_IDS.ADDED, words.length);
    selState = clearWordSelection(selState);

    // Even if user runs Undo multiple times on selection state, previously applied ranges stay untouched!
    const snapshotRangesBeforeUndo = JSON.stringify(ranges);
    selState = undoWordSelection(selState);
    assert.strictEqual(selState.selectedIds.size, 2);
    assert.strictEqual(JSON.stringify(ranges), snapshotRangesBeforeUndo);
    assert.strictEqual(findRangeForWord(ranges, 1)?.colorId, UNIFIED_COLOR_IDS.SHARED);
    assert.strictEqual(findRangeForWord(ranges, 0)?.colorId, UNIFIED_COLOR_IDS.ADDED);
    assert.strictEqual(findRangeForWord(ranges, 3)?.colorId, UNIFIED_COLOR_IDS.ADDED);

    // Removing color on sparse selection removes only selected indices
    const afterRemove = removeColorFromWordRuns(ranges, [{ startIndex: 0, endIndex: 0 }], words.length);
    assert.strictEqual(findRangeForWord(afterRemove, 0), undefined);
    assert.strictEqual(findRangeForWord(afterRemove, 1)?.colorId, UNIFIED_COLOR_IDS.SHARED);
    assert.strictEqual(findRangeForWord(afterRemove, 3)?.colorId, UNIFIED_COLOR_IDS.ADDED);

    // Reconcile drops removed verse words without losing remaining verse selections
    const reconciled = reconcileSelectionWithOrderedWords(selState, [
      makeWordSelectionId('1:1', 0),
      makeWordSelectionId('1:1', 1),
    ]);
    assert.deepStrictEqual(Array.from(reconciled.selectedIds), [makeWordSelectionId('1:1', 0)]);

    // Render component HTML checks: select-none on coloring canvas, disabled undo initially, no select-text inside active workbench
    const html = renderToStaticMarkup(
      React.createElement(QuranVerseColorWorkbench, {
        textUthmani: verse,
        ranges,
        palette: DEFAULT_COLOR_PALETTE,
        selectedColorId: UNIFIED_COLOR_IDS.SHARED,
        onRangesChange: () => {},
        onSelectColor: () => {},
      })
    );
    assert.ok(html.includes('data-testid="manual-coloring-verse-canvas"'));
    assert.ok(html.includes('select-none'), 'Manual coloring canvas must use select-none');
    assert.strictEqual(html.includes('select-text'), false, 'Active manual coloring canvas must NOT use select-text');
    assert.ok(html.includes('data-testid="selection-undo-btn"'));
    assert.ok(html.includes('disabled=""') || html.includes('disabled'), 'Selection undo button should be disabled when history is empty');
  });
});
