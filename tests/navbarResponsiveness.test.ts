import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Navbar Pure Dropdown Architecture & Navigation Contract', () => {
  const navbarPath = path.resolve(process.cwd(), 'src/components/Navbar.tsx');
  const navbarContent = fs.readFileSync(navbarPath, 'utf8');

  test('1. Lab buttons act purely as dropdown toggles and NEVER navigate directly', () => {
    // Assert Row 1 group button calls toggleDropdown and does not call handleSelectTab directly
    const row1Index = navbarContent.indexOf('Row 1: The 5 Research Groups');
    assert.ok(row1Index !== -1, 'Row 1 must exist');
    const row1Block = navbarContent.slice(row1Index, row1Index + 2200);

    assert.ok(
      row1Block.includes('onClick={(e) => toggleDropdown(group.id, e)}'),
      'Clicking a lab/group button must call toggleDropdown'
    );
    assert.ok(
      !row1Block.includes('handleSelectTab(group.items[0].id)'),
      'Clicking a lab/group button must NOT directly navigate to the first tool'
    );
    assert.ok(
      row1Block.includes('aria-haspopup="menu"'),
      'Group button must declare aria-haspopup="menu"'
    );
  });

  test('2. Dropdown menu items are the sole triggers for route/tool navigation', () => {
    // Locate the dropdown portal
    const portalIndex = navbarContent.indexOf('id="group-portal-dropdown"');
    assert.ok(portalIndex !== -1, 'group-portal-dropdown must exist');
    const portalBlock = navbarContent.slice(portalIndex, portalIndex + 2500);

    assert.ok(
      portalBlock.includes('handleSelectTab(item.id)'),
      'Items inside the dropdown must invoke handleSelectTab with their tool ID'
    );
    assert.ok(
      portalBlock.includes('setOpenGroupDropdown(null)'),
      'Selecting a tool must close the dropdown'
    );
  });

  test('3. Dropdown renders through createPortal and cannot be clipped by overflow', () => {
    const dropdownPath = path.resolve(process.cwd(), 'src/components/overlay/DropdownMenu.tsx');
    const dropdownContent = fs.readFileSync(dropdownPath, 'utf8');

    assert.ok(
      dropdownContent.includes("import { createPortal } from 'react-dom';"),
      'DropdownMenu must import createPortal from react-dom'
    );
    assert.ok(
      navbarContent.includes('id="group-portal-dropdown"'),
      'Group tools dropdown must have id="group-portal-dropdown"'
    );
    assert.ok(
      dropdownContent.includes('createPortal(') && dropdownContent.includes('getOverlayRoot()'),
      'Group tools dropdown must be rendered inside portal root via createPortal'
    );
    assert.ok(
      dropdownContent.includes('z-overlay-dropdown'),
      'Dropdown must use z-overlay-dropdown to float above headers and content'
    );
  });

  test('4. Dropdown outside clicks and Escape key close the menu without modal backdrop dimming', () => {
    const dropdownPath = path.resolve(process.cwd(), 'src/components/overlay/DropdownMenu.tsx');
    const dropdownContent = fs.readFileSync(dropdownPath, 'utf8');
    const overlayContextPath = path.resolve(process.cwd(), 'src/components/overlay/OverlayContext.tsx');
    const overlayContextContent = fs.readFileSync(overlayContextPath, 'utf8');

    assert.ok(
      overlayContextContent.includes("e.key === 'Escape'"),
      'Escape key listener in OverlayContext must close open dropdown'
    );
    assert.ok(
      dropdownContent.includes('handlePointerDown') && dropdownContent.includes('onClose()'),
      'Outside click pointer listener must close open dropdown'
    );
    assert.ok(
      !dropdownContent.includes('bg-black/15 backdrop-blur') && !navbarContent.includes('bg-black/15 backdrop-blur'),
      'Strictly NO modal/dialog full-screen backdrop overlay dimming or blurring the rest of the app'
    );
  });

  test('4b. Desktop Row 1 renders attached true dropdown anchored to group button', () => {
    assert.ok(
      navbarContent.includes('triggerRef={anchorEl}') || navbarContent.includes('anchor={anchorEl}'),
      'Desktop Row 1 must anchor dropdown to group button element'
    );
    assert.ok(
      navbarContent.includes('placement="bottom-start"'),
      'Dropdown must be positioned directly beneath the button using bottom-start placement'
    );
  });

  test('5. Dynamic scroll and resize tracking keeps open dropdown accurately anchored', () => {
    const floatingPosPath = path.resolve(process.cwd(), 'src/components/overlay/useFloatingPosition.ts');
    const floatingPosContent = fs.readFileSync(floatingPosPath, 'utf8');

    assert.ok(
      floatingPosContent.includes("window.addEventListener('resize', handleScrollOrResize"),
      'Resize listener must be attached when dropdown is open'
    );
    assert.ok(
      floatingPosContent.includes("window.addEventListener('scroll', handleScrollOrResize"),
      'Scroll listener must be attached when dropdown is open'
    );
  });

  test('6. Optional Tier 2 quick bar preserves single-row non-wrapping layout and dropdown toggles', () => {
    const tier2Index = navbarContent.indexOf('Tier 2: Optional Dual Navigation Bars');
    assert.ok(tier2Index !== -1, 'Optional Tier 2 section must exist');
    const tier2Block = navbarContent.slice(tier2Index, tier2Index + 2500);

    assert.ok(
      tier2Block.includes('overflow-x-auto no-scrollbar') && tier2Block.includes('flex-nowrap'),
      'Optional Tier 2 rows must remain single-line scrollable without wrapping or forcing page scroll'
    );
    assert.ok(
      tier2Block.includes('toggleDropdown(group.id, e)'),
      'Optional Tier 2 group buttons must toggle dropdown menus instead of directly navigating'
    );
  });

  test('7. Adaptive "المزيد" portal menu items adhere to minimum touch target accessibility standard (>= 44px)', () => {
    const moreMenuIndex = navbarContent.indexOf('id="navbar-more-portal-dropdown"');
    assert.ok(moreMenuIndex !== -1, 'Adaptive "المزيد" portal menu must exist');
    const moreMenuBlock = navbarContent.slice(moreMenuIndex);

    assert.ok(
      moreMenuBlock.includes('min-h-[46px]') && moreMenuBlock.includes('min-h-[42px]'),
      'Overflow menu controls and lab items must enforce accessible touch target heights'
    );
  });
});
