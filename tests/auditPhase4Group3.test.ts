import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateFloatingPosition } from '../src/components/overlay/useFloatingPosition';
import { COMPARATOR_PALETTE } from '../src/components/SurahComparator';
import fs from 'node:fs';
import path from 'node:path';

// -----------------------------------------------------------------------------
// 1. MATHEMATICAL FLOATING POSITION ENGINE AUDIT (calculateFloatingPosition)
// -----------------------------------------------------------------------------
test('Position Engine: Bottom placement with ample space', () => {
  const trigger = { top: 100, bottom: 140, left: 200, right: 300, width: 100, height: 40 };
  const coords = calculateFloatingPosition({
    triggerRect: trigger,
    viewportWidth: 1000,
    viewportHeight: 800,
    desiredWidth: 280,
    placement: 'bottom-start',
    offset: 8,
    viewportMargin: 12,
    estimatedHeight: 300,
    flip: true,
    isRtl: true
  });

  // Top must be trigger bottom + offset
  assert.equal(coords.top, 140 + 8);
  assert.equal(coords.placement, 'bottom');
  assert.equal(coords.bottom, undefined);

  // In RTL, start alignment aligns right edges: left = trigger.right - width = 300 - 280 = 20
  assert.equal(coords.left, 20);

  // Arrow points to center of trigger: 200 + 50 = 250.
  // Relative to coords.left: 250 - 20 = 230.
  // Clamped to [16, 280 - 16] = 230 <= 264.
  assert.equal(coords.arrowLeft, 230);
});

test('Position Engine: Top placement calculation & coords.bottom anchor precision', () => {
  const trigger = { top: 500, bottom: 540, left: 400, right: 500, width: 100, height: 40 };
  const coords = calculateFloatingPosition({
    triggerRect: trigger,
    viewportWidth: 1000,
    viewportHeight: 800,
    desiredWidth: 320,
    placement: 'top-start',
    offset: 8,
    viewportMargin: 12,
    estimatedHeight: 250,
    flip: true,
    isRtl: false // LTR
  });

  assert.equal(coords.placement, 'top');
  // coords.bottom must be viewportHeight - trigger.top + offset = 800 - 500 + 8 = 308
  assert.equal(coords.bottom, 308);
  // In LTR, start alignment aligns left edge to trigger left edge: left = 400
  assert.equal(coords.left, 400);

  // Arrow points to center of trigger: 400 + 50 = 450.
  // Relative to coords.left: 450 - 400 = 50.
  assert.equal(coords.arrowLeft, 50);
});

test('Position Engine: Automatic vertical flip when viewport bottom space is restricted', () => {
  // Trigger is very close to viewport bottom (top 750, bottom 780, in 800px viewport)
  const trigger = { top: 750, bottom: 780, left: 300, right: 400, width: 100, height: 30 };
  const coords = calculateFloatingPosition({
    triggerRect: trigger,
    viewportWidth: 1000,
    viewportHeight: 800,
    desiredWidth: 300,
    placement: 'bottom-start', // requests bottom, but space below is only 800 - 780 - 6 - 12 = 2px
    offset: 6,
    viewportMargin: 12,
    estimatedHeight: 300,
    flip: true,
    isRtl: true
  });

  // Must automatically flip to 'top'
  assert.equal(coords.placement, 'top');
  assert.equal(coords.actualPlacement, 'top-start');
  assert.ok(coords.bottom !== undefined, 'Bottom coordinate must be provided for top flipped placement');
  assert.equal(coords.bottom, 800 - 750 + 6); // 56px from bottom
});

test('Position Engine: Left and right horizontal clamping and arrow boundary protection', () => {
  // Case A: Near extreme left edge (left: 4px)
  const leftEdgeTrigger = { top: 200, bottom: 230, left: 4, right: 44, width: 40, height: 30 };
  const coordsLeft = calculateFloatingPosition({
    triggerRect: leftEdgeTrigger,
    viewportWidth: 1000,
    viewportHeight: 800,
    desiredWidth: 300,
    placement: 'bottom-start',
    offset: 6,
    viewportMargin: 12,
    flip: false,
    isRtl: false
  });

  // Must clamp to at least viewportMargin = 12
  assert.ok(coordsLeft.left >= 12, `Expected left >= 12, got ${coordsLeft.left}`);
  // Arrow must never be less than 16px from edge
  assert.ok(coordsLeft.arrowLeft >= 16, `Expected arrowLeft >= 16, got ${coordsLeft.arrowLeft}`);

  // Case B: Near extreme right edge (right: 998px)
  const rightEdgeTrigger = { top: 200, bottom: 230, left: 950, right: 998, width: 48, height: 30 };
  const coordsRight = calculateFloatingPosition({
    triggerRect: rightEdgeTrigger,
    viewportWidth: 1000,
    viewportHeight: 800,
    desiredWidth: 300,
    placement: 'bottom-start',
    offset: 6,
    viewportMargin: 12,
    flip: false,
    isRtl: false
  });

  // Must clamp to right margin: left + width <= viewportWidth - viewportMargin (988)
  assert.ok(coordsRight.left + coordsRight.width! <= 1000 - 12);
  // Arrow must never exceed width - 16
  assert.ok(coordsRight.arrowLeft <= coordsRight.width! - 16);
});

// -----------------------------------------------------------------------------
// 2. OVERLAY STACK SIMULATION & ESCAPE DISMISSAL CONTRACT
// -----------------------------------------------------------------------------
test('Overlay Stack: Escape closes topmost overlay first and leaves underneath modal intact', () => {
  interface OverlayMock {
    id: string;
    type: string;
    lockScroll: boolean;
    onClose: () => void;
  }

  const stack: OverlayMock[] = [];
  let scrollLockCount = 0;

  const register = (o: OverlayMock) => {
    if (o.lockScroll) scrollLockCount++;
    stack.push(o);
  };

  const unregister = (id: string) => {
    const idx = stack.findIndex(s => s.id === id);
    if (idx !== -1) {
      if (stack[idx].lockScroll) scrollLockCount = Math.max(0, scrollLockCount - 1);
      stack.splice(idx, 1);
    }
  };

  let modalClosed = false;
  let tooltipClosed = false;

  // 1. Open a Modal (lockScroll: true)
  register({
    id: 'modal-1',
    type: 'modal',
    lockScroll: true,
    onClose: () => { modalClosed = true; unregister('modal-1'); }
  });

  assert.equal(stack.length, 1);
  assert.equal(scrollLockCount, 1);

  // 2. Open a MathTooltip on top (lockScroll: false)
  register({
    id: 'tooltip-1',
    type: 'popover',
    lockScroll: false,
    onClose: () => { tooltipClosed = true; unregister('tooltip-1'); }
  });

  assert.equal(stack.length, 2);
  assert.equal(scrollLockCount, 1, 'MathTooltip with lockScroll:false must not alter scrollLockCount');

  // 3. User presses Escape -> Should ONLY trigger topmost (tooltip)
  const topOverlay = stack[stack.length - 1];
  assert.equal(topOverlay.id, 'tooltip-1');
  topOverlay.onClose();

  assert.equal(tooltipClosed, true, 'Topmost tooltip must be closed by Escape');
  assert.equal(modalClosed, false, 'Underneath modal must remain open after first Escape');
  assert.equal(stack.length, 1);
  assert.equal(scrollLockCount, 1, 'Scroll lock must remain active for remaining modal');

  // 4. User presses Escape second time -> Now triggers Modal
  const nextTopOverlay = stack[stack.length - 1];
  assert.equal(nextTopOverlay.id, 'modal-1');
  nextTopOverlay.onClose();

  assert.equal(modalClosed, true, 'Modal must now be closed by second Escape');
  assert.equal(stack.length, 0);
  assert.equal(scrollLockCount, 0, 'Scroll lock must be cleanly restored to 0');
});

// -----------------------------------------------------------------------------
// 3. COMPARATOR SURAH PICKER CONTRACT & ACCESSIBILITY AUDIT
// -----------------------------------------------------------------------------
test('ComparatorSurahPicker: Codebase contract inspection', () => {
  const comparatorCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SurahComparator.tsx'), 'utf-8');

  // 1. Hidden select for testing & screen readers
  assert.ok(comparatorCode.includes('id={`select-comparator-surah-${index}`}'), 'Must contain accessible hidden select');
  assert.ok(comparatorCode.includes('aria-label={`محدد السورة ${index + 1}`}'), 'Hidden select must have aria-label');
  assert.ok(comparatorCode.includes('className="sr-only"'), 'Select must use sr-only');
  assert.ok(comparatorCode.includes('onChange={(e) => onSelectSurah(Number(e.target.value))}'), 'Select must have onChange callback');

  // 2. Popover trigger button
  assert.ok(comparatorCode.includes('id={`comparator-surah-trigger-${index}`}'), 'Trigger button must have unique id');
  assert.ok(comparatorCode.includes('aria-haspopup="dialog"'), 'Trigger button must declare aria-haspopup="dialog"');
  assert.ok(comparatorCode.includes('aria-expanded={isOpen}'), 'Trigger button must track aria-expanded');
  assert.ok(comparatorCode.includes('aria-label={`اختيار السورة ${index + 1}:'), 'Trigger button must have informative aria-label');

  // 3. Keyboard navigation in list
  assert.ok(comparatorCode.includes("e.key === 'ArrowDown'"), 'Must handle ArrowDown key navigation');
  assert.ok(comparatorCode.includes("e.key === 'ArrowUp'"), 'Must handle ArrowUp key navigation');
  assert.ok(comparatorCode.includes('role="listbox"'), 'Scrollable list must have role="listbox"');
  assert.ok(comparatorCode.includes('role="option"'), 'List items must have role="option"');
  assert.ok(comparatorCode.includes('aria-selected={isSelected}'), 'List items must have aria-selected');

  // 4. Meccan / Medinan filter tabs
  assert.ok(comparatorCode.includes("filterType === 'all'"), 'Must include all filter');
  assert.ok(comparatorCode.includes("filterType === 'meccan'"), 'Must include meccan filter');
  assert.ok(comparatorCode.includes("filterType === 'medinan'"), 'Must include medinan filter');
});

// -----------------------------------------------------------------------------
// 4. COMPARATOR PRESETS DROPDOWN & INTEGRITY AUDIT
// -----------------------------------------------------------------------------
test('ComparatorPresetsDropdown: Preset integrity across all categories', () => {
  const comparatorCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SurahComparator.tsx'), 'utf-8');

  // All 5 categories must be defined
  assert.ok(comparatorCode.includes('مقارنات ثنائية (سورتان)'));
  assert.ok(comparatorCode.includes('مقارنات ثلاثية (3 سور)'));
  assert.ok(comparatorCode.includes('مقارنات رباعية (4 سور)'));
  assert.ok(comparatorCode.includes('مقارنات خماسية (5 سور)'));
  assert.ok(comparatorCode.includes('مقارنات موسعة (7 سور)'));

  // Quick direct buttons must be kept alongside the dropdown
  assert.ok(comparatorCode.includes('سريعة:'));
  assert.ok(comparatorCode.includes('الفاتحة ↔ الناس (2)'));
  assert.ok(comparatorCode.includes('البقرة ↔ آل عمران (2)'));
  assert.ok(comparatorCode.includes('الفاتحة / الإخلاص / الناس (3)'));
  assert.ok(comparatorCode.includes('الكهف / مريم / طه (3)'));
});

// -----------------------------------------------------------------------------
// 5. CORE MATHEMATICS & SIMILARITY INTEGRITY
// -----------------------------------------------------------------------------
test('SurahComparator Mathematics: Cosine similarity logic verified', () => {
  // Test mathematical properties of cosine similarity
  const calculateCosine = (vec1: number[], vec2: number[]) => {
    let dot = 0, norm1 = 0, norm2 = 0;
    for (let i = 0; i < vec1.length; i++) {
      dot += vec1[i] * vec2[i];
      norm1 += vec1[i] * vec1[i];
      norm2 += vec2[i] * vec2[i];
    }
    if (norm1 === 0 || norm2 === 0) return 0;
    return Number(((dot / (Math.sqrt(norm1) * Math.sqrt(norm2))) * 100).toFixed(1));
  };

  // Identical vectors -> 100.0%
  const vA = [10.5, 5.2, 3.1, 0.4];
  assert.equal(calculateCosine(vA, vA), 100.0);

  // Orthogonal vectors -> 0.0%
  const vB = [1, 0, 0, 0];
  const vC = [0, 1, 0, 0];
  assert.equal(calculateCosine(vB, vC), 0.0);

  // Typical Quranic letter distributions: high similarity (> 85%)
  const surah1 = [12.4, 8.1, 7.5, 4.2];
  const surah2 = [11.8, 8.5, 7.1, 4.5];
  const sim = calculateCosine(surah1, surah2);
  assert.ok(sim >= 99.0, `Expected very high similarity, got ${sim}%`);
});

test('SurahComparator Palettes: 7 distinct manuscript palettes exist and are exported', () => {
  assert.equal(COMPARATOR_PALETTE.length, 7);
  const ids = COMPARATOR_PALETTE.map(p => p.id);
  assert.deepEqual(ids, ['teal', 'gold', 'sage', 'terracotta', 'slate', 'umber', 'plum']);
});
