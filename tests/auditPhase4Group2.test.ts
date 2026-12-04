import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Technical Audit Suite: Phase 4 - Group 2 (Drawers, Modals & Help Overlays)', () => {
  const rootDir = process.cwd();

  const drawerPath = path.resolve(rootDir, 'src/components/overlay/Drawer.tsx');
  const modalPath = path.resolve(rootDir, 'src/components/overlay/Modal.tsx');
  const themeCssPath = path.resolve(rootDir, 'src/design/theme.css');
  const tokensPath = path.resolve(rootDir, 'src/design/tokens.ts');
  const toolGuideModalPath = path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx');
  const appPath = path.resolve(rootDir, 'src/App.tsx');
  const overlayContextPath = path.resolve(rootDir, 'src/components/overlay/OverlayContext.tsx');

  const drawerContent = fs.readFileSync(drawerPath, 'utf8');
  const modalContent = fs.readFileSync(modalPath, 'utf8');
  const themeCssContent = fs.readFileSync(themeCssPath, 'utf8');
  const tokensContent = fs.readFileSync(tokensPath, 'utf8');
  const toolGuideModalContent = fs.readFileSync(toolGuideModalPath, 'utf8');
  const appContent = fs.readFileSync(appPath, 'utf8');
  const overlayContextContent = fs.readFileSync(overlayContextPath, 'utf8');

  // Point 1: RTL / LTR side logic
  test('Audit 1: Drawer side resolution in RTL and LTR layouts', () => {
    // 1. Supports physical and logical directions
    assert.ok(
      drawerContent.includes("side?: 'left' | 'right' | 'start' | 'end'"),
      'DrawerProps must accept physical (left/right) and logical (start/end) sides'
    );
    assert.ok(
      drawerContent.includes("dir?: 'rtl' | 'ltr' | 'auto'"),
      'DrawerProps must accept direction prop'
    );

    // 2. Logic properly maps start/end based on direction
    assert.ok(
      drawerContent.includes("if (side === 'start')"),
      'Drawer must evaluate start based on isRtl'
    );
    assert.ok(
      drawerContent.includes("if (side === 'end')"),
      'Drawer must evaluate end based on isRtl'
    );

    // 3. Container attaches dir dynamically
    assert.ok(
      drawerContent.includes('dir={resolvedDir}'),
      'Drawer portal container must respect resolvedDir and not hardcode static rtl'
    );
  });

  // Point 2: Stacking & z-index scale
  test('Audit 2: Overlay hierarchy and nested z-index tiering', () => {
    // 1. Theme.css contains distinct tiers for drawer, modal, and nested drawer
    assert.ok(themeCssContent.includes('--z-drawer-backdrop: 80;'), 'Base drawer backdrop must be 80');
    assert.ok(themeCssContent.includes('--z-drawer: 85;'), 'Base drawer must be 85');
    assert.ok(themeCssContent.includes('--z-modal-backdrop: 100;'), 'Base modal backdrop must be 100');
    assert.ok(themeCssContent.includes('--z-modal: 110;'), 'Base modal must be 110');
    assert.ok(themeCssContent.includes('--z-modal-nested-backdrop: 120;'), 'Nested modal backdrop must be 120');
    assert.ok(themeCssContent.includes('--z-modal-nested: 130;'), 'Nested modal must be 130');
    assert.ok(themeCssContent.includes('--z-drawer-nested-backdrop: 135;'), 'Nested drawer backdrop must be 135');
    assert.ok(themeCssContent.includes('--z-drawer-nested: 140;'), 'Nested drawer must be 140');

    // 2. Tokens.ts in sync with theme.css
    assert.ok(tokensContent.includes('drawerNestedBackdrop: 135'), 'Tokens must declare drawerNestedBackdrop');
    assert.ok(tokensContent.includes('drawerNested: 140'), 'Tokens must declare drawerNested');

    // 3. Drawer supports isNested prop
    assert.ok(drawerContent.includes('isNested ?'), 'Drawer must use nested z-index classes when isNested=true');
    assert.ok(drawerContent.includes('z-overlay-drawer-nested'), 'Drawer must support z-overlay-drawer-nested');

    // 4. Escape listener in OverlayContext handles topmost overlay only
    assert.ok(
      overlayContextContent.includes('const top = currentStack[currentStack.length - 1]'),
      'OverlayContext must only dispatch Escape to topmost overlay'
    );
  });

  // Point 3: Focus management and focus trapping
  test('Audit 3: Focus management, restoration, and keyboard trapping', () => {
    // 1. Drawer implements focus trap
    assert.ok(
      drawerContent.includes("if (e.key === 'Tab' && drawerRef.current)"),
      'Drawer must implement Tab key focus trapping'
    );
    assert.ok(
      drawerContent.includes('e.shiftKey'),
      'Drawer must handle Shift+Tab backwards wrapping'
    );
    assert.ok(
      drawerContent.includes('previouslyFocusedElementRef.current = document.activeElement'),
      'Drawer must capture previously focused element on open'
    );
    assert.ok(
      drawerContent.includes('previouslyFocusedElementRef.current.focus()'),
      'Drawer must restore focus on close'
    );

    // 2. Modal implements focus trap
    assert.ok(
      modalContent.includes("if (e.key === 'Tab' && modalRef.current)"),
      'Modal must implement Tab key focus trapping'
    );
    assert.ok(
      modalContent.includes('previouslyFocusedElementRef.current.focus()'),
      'Modal must restore focus on close'
    );
  });

  // Point 4: ToolGuideModal switcher resilience and zoom safety
  test('Audit 4: ToolGuideModal searchable tool switcher resilience', () => {
    // 1. Switcher ref & click-outside handling
    assert.ok(
      toolGuideModalContent.includes('switcherRef = useRef'),
      'ToolGuideModal must use ref for switcher panel'
    );
    assert.ok(
      toolGuideModalContent.includes('handleClickOutside'),
      'ToolGuideModal must implement click-outside listener to close switcher'
    );

    // 2. Escape closes switcher first before closing modal
    assert.ok(
      toolGuideModalContent.includes('if (isToolSwitcherOpen)'),
      'handleModalClose must close switcher first if open'
    );

    // 3. Zoom-safe dimensions
    assert.ok(
      toolGuideModalContent.includes('max-h-[calc(100dvh-120px)]'),
      'Switcher panel must have responsive max-height bound'
    );
    assert.ok(
      toolGuideModalContent.includes('max-w-[calc(100vw-2rem)]'),
      'Switcher panel must not exceed viewport width'
    );
  });

  // Point 5: QueryDrawer removal and OverlayContext scroll-lock hygiene
  test('Audit 5: QueryDrawer and SectionHelpModal are removed and scroll-lock hygiene holds', () => {
    assert.equal(
      appContent.includes('QueryDrawer'),
      false,
      'QueryDrawer and QueryDrawerProvider must be removed from App.tsx'
    );
    assert.equal(
      fs.existsSync(path.resolve(rootDir, 'src/components/QueryDrawer.tsx')),
      false,
      'QueryDrawer.tsx must not exist'
    );
    assert.equal(
      fs.existsSync(path.resolve(rootDir, 'src/components/SectionHelpModal.tsx')),
      false,
      'SectionHelpModal.tsx must not exist'
    );
    assert.equal(
      fs.existsSync(path.resolve(rootDir, 'src/context/QueryDrawerContext.tsx')),
      false,
      'QueryDrawerContext.tsx must not exist'
    );

    // Body scroll locking reference counting in OverlayContext
    assert.ok(
      overlayContextContent.includes('scrollLockRefCount'),
      'OverlayContext must use reference-counted scroll locking'
    );
    assert.ok(
      overlayContextContent.includes('Math.max(0, scrollLockRefCount - 1)'),
      'OverlayContext must safely decrement scrollLockRefCount'
    );
  });
});
