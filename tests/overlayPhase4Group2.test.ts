import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Phase 4 - Group 2: Drawers & Help Overlays Migration Contract', () => {
  const rootDir = process.cwd();

  const drawerPath = path.resolve(rootDir, 'src/components/overlay/Drawer.tsx');
  const overlayIndexPath = path.resolve(rootDir, 'src/components/overlay/index.ts');
  const queryDrawerPath = path.resolve(rootDir, 'src/components/QueryDrawer.tsx');
  const sectionHelpModalPath = path.resolve(rootDir, 'src/components/SectionHelpModal.tsx');
  const toolGuideModalPath = path.resolve(rootDir, 'src/components/toolGuide/ToolGuideModal.tsx');
  const appPath = path.resolve(rootDir, 'src/App.tsx');

  const drawerContent = fs.readFileSync(drawerPath, 'utf8');
  const overlayIndexContent = fs.readFileSync(overlayIndexPath, 'utf8');
  const queryDrawerContent = fs.readFileSync(queryDrawerPath, 'utf8');
  const sectionHelpModalContent = fs.readFileSync(sectionHelpModalPath, 'utf8');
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

  test('2. QueryDrawer is migrated to central Drawer and removes manual portals', () => {
    assert.ok(
      queryDrawerContent.includes('<Drawer'),
      'QueryDrawer must use the central <Drawer> component'
    );
    assert.ok(
      !queryDrawerContent.includes('createPortal('),
      'QueryDrawer must not call createPortal directly (handled by Drawer)'
    );
    assert.ok(
      !queryDrawerContent.includes('getOverlayRoot()'),
      'QueryDrawer must not directly call getOverlayRoot() (handled by Drawer)'
    );

    // Verify side is docked to left
    assert.ok(
      queryDrawerContent.includes('side="left"'),
      'QueryDrawer must explicitly dock to the left side in RTL'
    );

    // Verify preservation of search, categories, and copy
    assert.ok(
      queryDrawerContent.includes('handleCopySummary'),
      'QueryDrawer must preserve handleCopySummary'
    );
    assert.ok(
      queryDrawerContent.includes('GUIDE_CATEGORIES'),
      'QueryDrawer must preserve category filters'
    );
    assert.ok(
      queryDrawerContent.includes('filteredGuides'),
      'QueryDrawer must preserve search filtering'
    );
    assert.ok(
      queryDrawerContent.includes('relatedGuides'),
      'QueryDrawer must preserve related guides recommendations'
    );
  });

  test('3. SectionHelpModal is migrated to central Drawer and preserves inspector behavior', () => {
    assert.ok(
      sectionHelpModalContent.includes('<Drawer'),
      'SectionHelpModal must use central <Drawer> component'
    );
    assert.ok(
      !sectionHelpModalContent.includes('createPortal('),
      'SectionHelpModal must not call createPortal directly'
    );
    assert.ok(
      !sectionHelpModalContent.includes('getOverlayRoot()'),
      'SectionHelpModal must not call getOverlayRoot directly'
    );
    assert.ok(
      sectionHelpModalContent.includes('side="left"'),
      'SectionHelpModal must dock to the left side'
    );

    // Verify all 4 sections and buttons are preserved
    assert.ok(
      sectionHelpModalContent.includes('guide.whatIsIt'),
      'SectionHelpModal must preserve whatIsIt definition'
    );
    assert.ok(
      sectionHelpModalContent.includes('guide.whyDoINeedIt'),
      'SectionHelpModal must preserve whyDoINeedIt purpose'
    );
    assert.ok(
      sectionHelpModalContent.includes('guide.howAreResultsCalculated'),
      'SectionHelpModal must preserve howAreResultsCalculated methodology'
    );
    assert.ok(
      sectionHelpModalContent.includes('SectionHelpButton'),
      'SectionHelpButton component must remain exported and intact'
    );
  });

  test('4. ToolGuideModal is powered by central Modal with multi-tool navigation and search', () => {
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

  test('5. App.tsx mounts QueryDrawer and wraps with QueryDrawerProvider', () => {
    assert.ok(
      appContent.includes('<QueryDrawerProvider>'),
      'App.tsx must include QueryDrawerProvider in provider hierarchy'
    );
    assert.ok(
      appContent.includes('<QueryDrawer />'),
      'App.tsx must render QueryDrawer alongside other app overlays'
    );
    assert.ok(
      appContent.includes('<ToolGuideModal />'),
      'App.tsx must render ToolGuideModal'
    );
  });
});
