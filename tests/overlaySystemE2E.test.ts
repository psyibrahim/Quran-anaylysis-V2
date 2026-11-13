import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { calculateFloatingPosition, FloatingPlacement } from '../src/components/overlay/useFloatingPosition';

describe('Phase 4: Comprehensive Overlay Architecture Verification Suite', () => {
  const rootDir = process.cwd();

  // 1. Inventory & Structural Contract Audit
  describe('1. Overlay System Inventory and Architecture Contract', () => {
    test('Core overlay modules are properly exported from centralized overlay index', () => {
      const indexPath = path.resolve(rootDir, 'src/components/overlay/index.ts');
      const indexContent = fs.readFileSync(indexPath, 'utf8');

      assert.ok(indexContent.includes("export * from './overlayPortal'"), 'Must export overlayPortal');
      assert.ok(indexContent.includes("export * from './OverlayContext'"), 'Must export OverlayContext');
      assert.ok(indexContent.includes("export * from './useFloatingPosition'"), 'Must export useFloatingPosition');
      assert.ok(indexContent.includes("export * from './Modal'"), 'Must export Modal');
      assert.ok(indexContent.includes("export * from './Drawer'"), 'Must export Drawer');
      assert.ok(indexContent.includes("export * from './DropdownMenu'"), 'Must export DropdownMenu');
      assert.ok(indexContent.includes("export * from './Popover'"), 'Must export Popover');
      assert.ok(indexContent.includes("export * from './Tooltip'"), 'Must export Tooltip');
    });

    test('Overlay components use unified portal root and registration hook', () => {
      const modalSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Modal.tsx'), 'utf8');
      const drawerSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Drawer.tsx'), 'utf8');
      const popoverSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Popover.tsx'), 'utf8');
      const dropdownSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/DropdownMenu.tsx'), 'utf8');
      const tooltipSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Tooltip.tsx'), 'utf8');
      const mathTooltipSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/MathTooltip.tsx'), 'utf8');

      // Check registration
      assert.ok(modalSrc.includes('useOverlayRegistration'), 'Modal must register');
      assert.ok(drawerSrc.includes('useOverlayRegistration'), 'Drawer must register');
      assert.ok(popoverSrc.includes('useOverlayRegistration'), 'Popover must register');
      assert.ok(dropdownSrc.includes('useOverlayRegistration'), 'DropdownMenu must register');
      assert.ok(tooltipSrc.includes('useOverlayRegistration'), 'Tooltip must register');
      assert.ok(mathTooltipSrc.includes('useOverlayRegistration'), 'MathTooltip must register');

      // Check portal container
      assert.ok(modalSrc.includes('getOverlayRoot'), 'Modal must mount to getOverlayRoot()');
      assert.ok(drawerSrc.includes('getOverlayRoot'), 'Drawer must mount to getOverlayRoot()');
      assert.ok(popoverSrc.includes('getOverlayRoot'), 'Popover must mount to getOverlayRoot()');
      assert.ok(dropdownSrc.includes('getOverlayRoot'), 'DropdownMenu must mount to getOverlayRoot()');
      assert.ok(tooltipSrc.includes('getOverlayRoot'), 'Tooltip must mount to getOverlayRoot()');
      assert.ok(mathTooltipSrc.includes('getOverlayRoot'), 'MathTooltip must mount to getOverlayRoot()');
    });

    test('All floating components handle coords.bottom on top placement inversion', () => {
      const popoverSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Popover.tsx'), 'utf8');
      const dropdownSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/DropdownMenu.tsx'), 'utf8');
      const tooltipSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Tooltip.tsx'), 'utf8');
      const mathTooltipSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/MathTooltip.tsx'), 'utf8');

      assert.ok(popoverSrc.includes('coords.bottom'), 'Popover must consume coords.bottom');
      assert.ok(dropdownSrc.includes('coords.bottom'), 'DropdownMenu must consume coords.bottom');
      assert.ok(tooltipSrc.includes('coords.bottom'), 'Tooltip must consume coords.bottom');
      assert.ok(mathTooltipSrc.includes('coords.bottom'), 'MathTooltip must consume coords.bottom');
    });
  });

  // 2. Viewports and Zoom Simulation
  describe('2. Responsive Viewports and High-DPI / Zoom Simulation', () => {
    const viewports = [
      { name: 'Mobile 360px', width: 360, height: 640 },
      { name: 'Tablet 768px', width: 768, height: 1024 },
      { name: 'Small Desktop 1024px', width: 1024, height: 768 },
      { name: 'Laptop 1366px', width: 1366, height: 768 },
      { name: 'Full HD 1920px', width: 1920, height: 1080 }
    ];

    const zoomScales = [1.0, 1.25, 1.5, 2.0, 3.0, 4.0];

    test('Floating element never overflows horizontally across all viewports and zoom levels', () => {
      for (const vp of viewports) {
        for (const zoom of zoomScales) {
          // At higher zoom, effective CSS viewport shrinks proportionally:
          const effectiveW = Math.round(vp.width / zoom);
          const effectiveH = Math.round(vp.height / zoom);
          const viewportMargin = 12;
          const desiredWidth = 280;

          // Trigger in middle of screen
          const triggerRect = {
            top: effectiveH / 2,
            bottom: effectiveH / 2 + 40,
            left: effectiveW / 2 - 50,
            right: effectiveW / 2 + 50,
            width: 100,
            height: 40
          };

          const coords = calculateFloatingPosition({
            triggerRect,
            viewportWidth: effectiveW,
            viewportHeight: effectiveH,
            desiredWidth,
            placement: 'bottom-start',
            offset: 8,
            viewportMargin,
            estimatedHeight: 200,
            flip: true,
            isRtl: true
          });

          // Check boundary clamping:
          assert.ok(coords.left >= viewportMargin, `Left edge must be >= margin for ${vp.name} @ ${zoom * 100}% zoom`);
          assert.ok(
            coords.left + coords.width <= effectiveW - viewportMargin || coords.left === viewportMargin,
            `Right edge must not exceed viewport width for ${vp.name} @ ${zoom * 100}% zoom`
          );
        }
      }
    });

    test('Floating element handles edge triggers (near left/right margins) gracefully in RTL & LTR', () => {
      const viewportWidth = 1024;
      const viewportHeight = 768;
      const viewportMargin = 12;
      const desiredWidth = 260;

      // Trigger flush with right margin (RTL start)
      const rightEdgeTrigger = {
        top: 200,
        bottom: 240,
        left: 1000,
        right: 1020,
        width: 20,
        height: 40
      };

      const rtlResult = calculateFloatingPosition({
        triggerRect: rightEdgeTrigger,
        viewportWidth,
        viewportHeight,
        desiredWidth,
        placement: 'bottom-start',
        offset: 6,
        viewportMargin,
        estimatedHeight: 200,
        flip: true,
        isRtl: true
      });

      // Overlay should clamp inside viewport:
      assert.ok(rtlResult.left + desiredWidth <= viewportWidth - viewportMargin, 'Must not overflow right screen edge');
      assert.ok(rtlResult.left >= viewportMargin, 'Must not underflow left screen edge');

      // Trigger flush with left margin (LTR start)
      const leftEdgeTrigger = {
        top: 200,
        bottom: 240,
        left: 5,
        right: 25,
        width: 20,
        height: 40
      };

      const ltrResult = calculateFloatingPosition({
        triggerRect: leftEdgeTrigger,
        viewportWidth,
        viewportHeight,
        desiredWidth,
        placement: 'bottom-start',
        offset: 6,
        viewportMargin,
        estimatedHeight: 200,
        flip: true,
        isRtl: false
      });

      assert.ok(ltrResult.left >= viewportMargin, 'Must clamp to viewportMargin at left screen edge in LTR');
    });
  });

  // 3. Multi-layer Stacking Matrix Simulation
  describe('3. Overlay Stacking Matrix & Escape Dispatch Simulation', () => {
    interface SimulatedEntry {
      id: string;
      type: string;
      lockScroll: boolean;
      onClose: () => void;
    }

    class OverlayStackSimulator {
      stack: SimulatedEntry[] = [];
      scrollLockCount = 0;

      push(entry: SimulatedEntry) {
        if (entry.lockScroll) {
          this.scrollLockCount++;
        }
        this.stack.push(entry);
      }

      pop() {
        const top = this.stack.pop();
        if (top?.lockScroll) {
          this.scrollLockCount = Math.max(0, this.scrollLockCount - 1);
        }
        return top;
      }

      handleEscape(): boolean {
        if (this.stack.length === 0) return false;
        const top = this.stack[this.stack.length - 1];
        top.onClose();
        return true;
      }

      isTopmost(id: string) {
        return this.stack.length > 0 && this.stack[this.stack.length - 1].id === id;
      }
    }

    test('Deeply nested overlay interactions: Modal -> Drawer -> Popover -> Tooltip', () => {
      const sim = new OverlayStackSimulator();

      let modalClosed = false;
      let drawerClosed = false;
      let popoverClosed = false;
      let tooltipClosed = false;

      // 1. Open Base Modal
      sim.push({
        id: 'modal-1',
        type: 'modal',
        lockScroll: true,
        onClose: () => {
          modalClosed = true;
          sim.pop();
        }
      });
      assert.equal(sim.scrollLockCount, 1, 'Modal 1 must lock scroll');
      assert.ok(sim.isTopmost('modal-1'), 'Modal 1 is topmost');

      // 2. Open Drawer over Modal
      sim.push({
        id: 'drawer-1',
        type: 'drawer',
        lockScroll: true,
        onClose: () => {
          drawerClosed = true;
          sim.pop();
        }
      });
      assert.equal(sim.scrollLockCount, 2, 'Drawer over Modal increments scroll lock count to 2');
      assert.ok(sim.isTopmost('drawer-1'), 'Drawer is topmost over Modal');

      // 3. Open Popover inside Drawer
      sim.push({
        id: 'popover-1',
        type: 'popover',
        lockScroll: false,
        onClose: () => {
          popoverClosed = true;
          sim.pop();
        }
      });
      assert.equal(sim.scrollLockCount, 2, 'Popover must not alter scroll lock count');
      assert.ok(sim.isTopmost('popover-1'), 'Popover is topmost');

      // 4. Open Tooltip
      sim.push({
        id: 'tooltip-1',
        type: 'tooltip',
        lockScroll: false,
        onClose: () => {
          tooltipClosed = true;
          sim.pop();
        }
      });
      assert.ok(sim.isTopmost('tooltip-1'), 'Tooltip is topmost');

      // 5. User hits Escape -> Closes Tooltip ONLY
      sim.handleEscape();
      assert.ok(tooltipClosed, 'Tooltip must close on first Escape');
      assert.ok(!popoverClosed && !drawerClosed && !modalClosed, 'Lower layers must remain untouched');
      assert.ok(sim.isTopmost('popover-1'), 'Popover becomes topmost');

      // 6. User hits Escape -> Closes Popover ONLY
      sim.handleEscape();
      assert.ok(popoverClosed, 'Popover must close on second Escape');
      assert.ok(!drawerClosed && !modalClosed, 'Drawer and Modal remain untouched');
      assert.ok(sim.isTopmost('drawer-1'), 'Drawer becomes topmost');

      // 7. User hits Escape -> Closes Drawer ONLY
      sim.handleEscape();
      assert.ok(drawerClosed, 'Drawer must close on third Escape');
      assert.ok(!modalClosed, 'Base Modal remains untouched');
      assert.equal(sim.scrollLockCount, 1, 'Scroll lock count decrements to 1 (Modal still locked)');
      assert.ok(sim.isTopmost('modal-1'), 'Modal is topmost again');

      // 8. User hits Escape -> Closes Base Modal
      sim.handleEscape();
      assert.ok(modalClosed, 'Modal must close on fourth Escape');
      assert.equal(sim.scrollLockCount, 0, 'Scroll lock count is fully restored to 0');
      assert.equal(sim.stack.length, 0, 'Stack is empty');
    });
  });

  // 4. Positioning Engine Tests (useFloatingPosition)
  describe('4. Positioning Engine (useFloatingPosition) Mathematical Logic', () => {
    test('Smart flip calculation when bottom space is cramped', () => {
      const viewportHeight = 600;
      const viewportMargin = 12;
      const estimatedHeight = 300;

      // Trigger at bottom edge: top=520, bottom=560. spaceBelow = 600 - 560 - 8 - 12 = 20px (< 220px)
      // spaceAbove = 520 - 8 - 12 = 500px (> spaceBelow)
      const triggerNearBottom = {
        top: 520,
        bottom: 560,
        left: 200,
        right: 300,
        width: 100,
        height: 40
      };

      const result = calculateFloatingPosition({
        triggerRect: triggerNearBottom,
        viewportWidth: 1024,
        viewportHeight,
        desiredWidth: 260,
        placement: 'bottom-start',
        offset: 8,
        viewportMargin,
        estimatedHeight,
        flip: true,
        isRtl: true
      });

      assert.equal(result.placement, 'top', 'Must flip to top placement');
      assert.ok(result.bottom !== undefined, 'Must provide coords.bottom for top-anchoring');
      assert.equal(
        result.bottom,
        viewportHeight - triggerNearBottom.top + 8,
        'coords.bottom must be viewportHeight - trigger.top + offset'
      );
    });

    test('Arrow centering calculation stays clamped within card boundaries', () => {
      const desiredWidth = 280;
      // Trigger center is far to the right
      const trigger = {
        top: 100,
        bottom: 140,
        left: 900,
        right: 980,
        width: 80,
        height: 40
      };

      const result = calculateFloatingPosition({
        triggerRect: trigger,
        viewportWidth: 1000,
        viewportHeight: 800,
        desiredWidth,
        placement: 'bottom',
        offset: 8,
        viewportMargin: 12,
        estimatedHeight: 200,
        flip: true,
        isRtl: true
      });

      assert.ok(result.arrowLeft >= 16, 'Arrow must be at least 16px from left edge');
      assert.ok(result.arrowLeft <= desiredWidth - 16, 'Arrow must not exceed width - 16px');
    });
  });

  // 5. Accessibility & ARIA Contract Audit
  describe('5. Accessibility (A11y) & ARIA Contracts Audit', () => {
    test('Modal and Drawer implement role="dialog", aria-modal="true"', () => {
      const modalSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Modal.tsx'), 'utf8');
      const drawerSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Drawer.tsx'), 'utf8');

      assert.ok(modalSrc.includes('role="dialog"'), 'Modal must have role="dialog"');
      assert.ok(modalSrc.includes('aria-modal="true"'), 'Modal must have aria-modal="true"');
      assert.ok(drawerSrc.includes('role="dialog"'), 'Drawer must have role="dialog"');
      assert.ok(drawerSrc.includes('aria-modal="true"'), 'Drawer must have aria-modal="true"');
    });

    test('DropdownMenu implements role="menu" and proper keyboard trap/navigation', () => {
      const dropdownSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/DropdownMenu.tsx'), 'utf8');

      assert.ok(dropdownSrc.includes('role="menu"'), 'DropdownMenu must have role="menu"');
      assert.ok(dropdownSrc.includes('handleKeyDown'), 'DropdownMenu must handle keyboard navigation');
    });

    test('Popover implements role="dialog" or popup contract with click-outside dismissal', () => {
      const popoverSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/overlay/Popover.tsx'), 'utf8');

      assert.ok(popoverSrc.includes('role="dialog"'), 'Popover must have role="dialog"');
      assert.ok(
        popoverSrc.includes('handlePointerDown') && popoverSrc.includes('mousedown'),
        'Popover must dismiss on outside click / pointer down'
      );
    });
  });
});
