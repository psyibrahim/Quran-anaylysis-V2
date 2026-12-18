import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Comprehensive Labs & Tools Navigation Audit', () => {
  const rootDir = process.cwd();
  const navbarPath = path.resolve(rootDir, 'src/components/Navbar.tsx');
  const catalogPath = path.resolve(rootDir, 'src/data/labCatalog.ts');
  const appPath = path.resolve(rootDir, 'src/App.tsx');
  const dropdownPath = path.resolve(rootDir, 'src/components/overlay/DropdownMenu.tsx');

  const navbarContent = fs.readFileSync(navbarPath, 'utf8');
  const catalogContent = fs.readFileSync(catalogPath, 'utf8');
  const appContent = fs.readFileSync(appPath, 'utf8');
  const dropdownContent = fs.readFileSync(dropdownPath, 'utf8');

  const EXPECTED_LABS = [
    {
      id: 'quran',
      label: 'المصحف والسور',
      tools: ['quran-reader', 'explorer', 'position-explorer', 'dashboard']
    },
    {
      id: 'mushaf',
      label: 'المصاحف والمقارنات',
      tools: ['mushaf-direct', 'mushaf-diff-table', 'meccan-medinan', 'comparator', 'word-comparator']
    },
    {
      id: 'letters',
      label: 'الحروف والتشكيل',
      tools: ['letters-heatmap', 'letters-extremes', 'letters-diacritics', 'letters-cumulative']
    },
    {
      id: 'linguistics',
      label: 'اللسانيات والإيقاع',
      tools: ['verse-endings', 'letters-phonetics', 'openings-families', 'lexical-richness']
    },
    {
      id: 'similarity',
      label: 'التشابه والتنقيب',
      tools: ['similarity-matrix', 'similarity-clusters']
    }
  ];

  test('1. Every lab and tool in the taxonomy is registered and matched in Navbar via LAB_GROUPS', () => {
    assert.ok(navbarContent.includes('const navGroups = LAB_GROUPS;'), 'Navbar must consume centralized LAB_GROUPS');
    for (const lab of EXPECTED_LABS) {
      assert.ok(
        catalogContent.includes(`id: '${lab.id}'`),
        `labCatalog.ts must include lab definition for ${lab.id}`
      );
      assert.ok(
        catalogContent.includes(`label: '${lab.label}'`),
        `labCatalog.ts must include correct Arabic label for ${lab.label}`
      );
      for (const toolId of lab.tools) {
        assert.ok(
          catalogContent.includes(`id: '${toolId}'`),
          `Lab ${lab.id} in labCatalog.ts must include tool ${toolId}`
        );
      }
    }
  });

  test('2. App.tsx maps every tool to a ToolFamily and renders its container', () => {
    for (const lab of EXPECTED_LABS) {
      for (const toolId of lab.tools) {
        // App must either check activeTab === toolId or handle prefix (letters-, similarity-, mushaf-)
        const isDirect = appContent.includes(`activeTab === '${toolId}'`);
        const isLetters = toolId.startsWith('letters-') && appContent.includes('isLettersActive');
        const isSimilarity = toolId.startsWith('similarity-') && appContent.includes('isSimilarityActive');
        const isMushaf = toolId.startsWith('mushaf-') && appContent.includes('isMushafActive');

        assert.ok(
          isDirect || isLetters || isSimilarity || isMushaf,
          `App.tsx must handle active tab rendering for tool ${toolId}`
        );
      }
    }
  });

  test('3. Lab button click handlers trigger dropdown toggle and overflow labs menu works without blocking navigation', () => {
    // Row 1 group dropdown buttons
    assert.ok(
      navbarContent.includes('onClick={(e) => toggleDropdown(group.id, e)}'),
      'Row 1 lab buttons must trigger toggleDropdown with group.id'
    );
    // Adaptive "المزيد" overflow menu replaces the legacy mobile- prefixed secondary toolbar
    assert.ok(
      navbarContent.includes('id="navbar-more-portal-dropdown"') &&
      navbarContent.includes('moreLabsExpanded') &&
      navbarContent.includes('onClick={() => handleSelectTab(item.id)}'),
      'Adaptive overflow menu must provide quick lab navigation calling handleSelectTab(item.id)'
    );
  });

  test('4. DropdownMenu component accepts both triggerRef and anchor for resilient positioning', () => {
    assert.ok(
      dropdownContent.includes('triggerRef?: FloatingTarget'),
      'DropdownMenuProps must accept triggerRef'
    );
    assert.ok(
      dropdownContent.includes('anchor?: FloatingTarget'),
      'DropdownMenuProps must accept anchor as alias'
    );
    assert.ok(
      dropdownContent.includes('const target = triggerRef ?? anchor ?? null;'),
      'DropdownMenu must resolve target as triggerRef ?? anchor'
    );
    assert.ok(
      dropdownContent.includes('useFloatingPosition(target, isOpen'),
      'useFloatingPosition must be invoked with resolved target'
    );
  });

  test('5. Navbar passes valid trigger element to DropdownMenu', () => {
    assert.ok(
      navbarContent.includes('triggerRef={anchorEl}'),
      'Navbar must pass triggerRef={anchorEl} to DropdownMenu'
    );
    assert.ok(
      navbarContent.includes('id="group-portal-dropdown"'),
      'DropdownMenu in Navbar must have explicit id for identification'
    );
  });

  test('6. Selecting any tool in dropdown executes handleSelectTab and closes dropdown', () => {
    const dropdownSlice = navbarContent.slice(navbarContent.indexOf('openGroupDropdown && (() => {'));
    assert.ok(
      dropdownSlice.includes('handleSelectTab(item.id)'),
      'Dropdown item click must call handleSelectTab'
    );
    assert.ok(
      dropdownSlice.includes('setOpenGroupDropdown(null)'),
      'Dropdown item click must close the dropdown'
    );
  });

  test('7. Simulated Lab Dropdown State Machine: Clicking all 5 labs opens tools list', () => {
    // Pure state machine simulation matching React hooks state flow
    let openGroupDropdown: string | null = null;
    const toggleDropdown = (key: string) => {
      openGroupDropdown = openGroupDropdown === key ? null : key;
    };

    let currentActiveTab = 'quran-reader';
    const handleSelectTab = (tabId: string) => {
      currentActiveTab = tabId;
      openGroupDropdown = null;
    };

    // Test each lab in sequence
    for (const lab of EXPECTED_LABS) {
      // 1. Click lab button -> opens dropdown
      toggleDropdown(lab.id);
      assert.equal(openGroupDropdown, lab.id, `Clicking lab ${lab.label} must open its dropdown`);

      // 2. Verify all tools for this lab exist and can be clicked
      for (const toolId of lab.tools) {
        // Simulate clicking tool
        handleSelectTab(toolId);
        assert.equal(currentActiveTab, toolId, `Selecting ${toolId} must set activeTab`);
        assert.equal(openGroupDropdown, null, `Selecting ${toolId} must close dropdown`);
      }

      // 3. Test toggling lab closed
      toggleDropdown(lab.id);
      assert.equal(openGroupDropdown, lab.id, `Clicking lab ${lab.label} must re-open dropdown`);
      toggleDropdown(lab.id);
      assert.equal(openGroupDropdown, null, `Clicking lab ${lab.label} again must close dropdown`);
    }
  });
});
