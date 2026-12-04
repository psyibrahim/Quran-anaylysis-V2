import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Phase 4 - Group 2: Drawers & Help Overlays Migration Contract', () => {
  const rootDir = process.cwd();

  const drawerPath = path.resolve(rootDir, 'src/components/overlay/Drawer.tsx');
  const overlayIndexPath = path.resolve(rootDir, 'src/components/overlay/index.ts');
  const toolGuideModalPath = path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx');
  const appPath = path.resolve(rootDir, 'src/App.tsx');

  const drawerContent = fs.readFileSync(drawerPath, 'utf8');
  const overlayIndexContent = fs.readFileSync(overlayIndexPath, 'utf8');
  const toolGuideModalContent = fs.readFileSync(toolGuideModalPath, 'utf8');
  const appContent = fs.readFileSync(appPath, 'utf8');

  test('1. Central Drawer component exists and is exported from overlay index', () => {
    assert.ok(fs.existsSync(drawerPath), 'Drawer.tsx must exist in src/components/overlay/');
    assert.ok(
      overlayIndexContent.includes("export * from './Drawer'"),
      'Drawer must be exported from src/components/overlay/index.ts'
    );

    // Verify useOverlayRegistration with type: 'drawer'
    assert.ok(
      drawerContent.includes("type: 'drawer'"),
      'Drawer must register with type "drawer" in central overlay registry'
    );
    assert.ok(
      drawerContent.includes('lockScroll: true'),
      'Drawer must enforce central body scroll locking'
    );

    // Verify standard z-index class from design tokens
    assert.ok(
      drawerContent.includes('z-overlay-drawer'),
      'Drawer must use standard z-overlay-drawer token class'
    );

    // Verify focus restoration and escape handling
    assert.ok(
      drawerContent.includes('previouslyFocusedElementRef'),
      'Drawer must retain and restore previous focus upon closing'
    );
    assert.ok(
      drawerContent.includes('closeOnBackdropClick'),
      'Drawer must support closeOnBackdropClick'
    );
  });

  test('2. ToolGuideModal is powered by central Modal with multi-tool navigation and search', () => {
    assert.ok(
      toolGuideModalContent.includes('<Modal'),
      'ToolGuideModal must use central <Modal> component'
    );
    assert.ok(
      toolGuideModalContent.includes('TOOL_GUIDES_DATA'),
      'ToolGuideModal must import and reference TOOL_GUIDES_DATA'
    );

    // Verify all 4 methodology tabs are preserved
    assert.ok(
      toolGuideModalContent.includes("'concept'"),
      'ToolGuideModal must preserve Concept tab'
    );
    assert.ok(
      toolGuideModalContent.includes("'research-questions'"),
      'ToolGuideModal must preserve Research Questions tab'
    );
    assert.ok(
      toolGuideModalContent.includes("'usage'"),
      'ToolGuideModal must preserve Usage tab'
    );
    assert.ok(
      toolGuideModalContent.includes("'interpretation'"),
      'ToolGuideModal must preserve Interpretation tab'
    );

    // Verify advanced guide pathway is preserved
    assert.ok(
      toolGuideModalContent.includes('AdvancedGuideView'),
      'ToolGuideModal must preserve AdvancedGuideView'
    );

    // Verify tool switcher and search navigation
    assert.ok(
      toolGuideModalContent.includes('isToolSwitcherOpen'),
      'ToolGuideModal must support tool switcher dropdown'
    );
    assert.ok(
      toolGuideModalContent.includes('toolSearchQuery'),
      'ToolGuideModal must support searching between tool guides'
    );
  });

  test('3. App.tsx mounts ToolGuideModal independently and has no QueryDrawer references', () => {
    assert.equal(
      appContent.includes('QueryDrawerProvider'),
      false,
      'App.tsx must not include QueryDrawerProvider'
    );
    assert.equal(
      appContent.includes('QueryDrawer'),
      false,
      'App.tsx must not render QueryDrawer'
    );
    assert.ok(
      appContent.includes('<ToolGuideProvider>'),
      'App.tsx must preserve ToolGuideProvider'
    );
    assert.ok(
      appContent.includes('<ToolGuideModal />'),
      'App.tsx must render ToolGuideModal'
    );
  });
});
