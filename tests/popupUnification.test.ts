import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('App-Wide Popup Visual Unification & Click-Outside Dismissal Contract', () => {
  const rootDir = process.cwd();
  const read = (relPath: string) => fs.readFileSync(path.resolve(rootDir, relPath), 'utf8');

  test('1. Central overlay primitives enforce unified manuscript tokens and click-outside dismissal', () => {
    const modalSrc = read('src/components/overlay/Modal.tsx');
    const drawerSrc = read('src/components/overlay/Drawer.tsx');
    const popoverSrc = read('src/components/overlay/Popover.tsx');
    const dropdownSrc = read('src/components/overlay/DropdownMenu.tsx');
    const modalContainerSrc = read('src/components/ui/overlay/ModalContainer.tsx');

    // Unified backdrop tokens
    for (const [name, src] of [
      ['Modal', modalSrc],
      ['Drawer', drawerSrc],
      ['ModalContainer', modalContainerSrc],
    ] as const) {
      assert.ok(src.includes('bg-black/65 backdrop-blur-xs'), `${name} must use unified dimmed backdrop`);
      assert.ok(src.includes('closeOnBackdropClick = true'), `${name} must default closeOnBackdropClick to true`);
    }

    // Modal click-outside mousedown/click guard
    assert.ok(
      modalSrc.includes('mouseDownOnBackdropRef') && modalSrc.includes('e.target === e.currentTarget'),
      'Modal must guard click-outside against drag-out selections and dismiss reliably'
    );

    // Unified Modal/Drawer card tokens
    for (const [name, src] of [
      ['Modal', modalSrc],
      ['Drawer', drawerSrc],
      ['ModalContainer', modalContainerSrc],
    ] as const) {
      assert.ok(src.includes('bg-[#F7F4EA] dark:bg-[#101817]'), `${name} must use unified card body surface`);
      assert.ok(src.includes('border-[#DED8C9] dark:border-[#33433F]'), `${name} must use unified border tokens`);
      assert.ok(src.includes('font-sans-arabic'), `${name} must enforce unified Arabic typography`);
    }

    // Unified Popover & DropdownMenu floating card tokens + outside pointer dismissal
    for (const [name, src] of [
      ['Popover', popoverSrc],
      ['DropdownMenu', dropdownSrc],
    ] as const) {
      assert.ok(src.includes('bg-[#FBF9F2] dark:bg-[#172322]'), `${name} must use unified floating surface`);
      assert.ok(src.includes('border-[#DED8C9] dark:border-[#33433F]'), `${name} must use unified border tokens`);
      assert.ok(src.includes('rounded-[8px]'), `${name} must use unified 8px radius`);
      assert.ok(
        src.includes('mousedown') && src.includes('onClose()'),
        `${name} must dismiss on outside click`
      );
    }
  });

  test('2. Previously ad-hoc inline modals & portals are migrated to central <Modal>', () => {
    const migratedModalFiles = [
      'src/components/ui/TermExplainerModal.tsx',
      'src/components/AppearanceSettingsModal.tsx',
      'src/components/mutashabihat/MutashabihatLab.tsx',
      'src/components/mutashabihat/MutashabihatComparisonWorkspace.tsx',
      'src/components/StatisticalStandardsLab.tsx',
      'src/components/MushafComparisonLab.tsx',
      'src/components/LexicalHizbSimulator.tsx',
      'src/components/LexicalSurahSimulator.tsx',
      'src/components/mutashabihat/ComparisonStudioCanvas.tsx',
    ];

    for (const relPath of migratedModalFiles) {
      const src = read(relPath);
      assert.ok(src.includes('<Modal'), `${relPath} must use central <Modal>`);
      assert.ok(
        !src.includes('createPortal('),
        `${relPath} must not bypass <Modal> with raw createPortal()`
      );
      assert.ok(
        !src.includes('fixed inset-0'),
        `${relPath} must not render custom unclosable fixed inset-0 overlays`
      );
    }

    // LexicalHizbSimulator bug fix check: valid maxWidth="3xl" and header close button
    const hizbSrc = read('src/components/LexicalHizbSimulator.tsx');
    assert.ok(hizbSrc.includes('maxWidth="3xl"'), 'LexicalHizbSimulator must pass valid maxWidth="3xl"');
    assert.ok(!hizbSrc.includes('maxWidth="max-w-3xl"'), 'LexicalHizbSimulator must not pass invalid maxWidth');
  });

  test('3. QuranReader responsive mobile sheets support click-outside, Escape dismissal, and unified tokens', () => {
    const readerSrc = read('src/components/QuranReader.tsx');
    assert.ok(
      readerSrc.includes('setMobileDrawerOpen(false)') && readerSrc.includes("if (e.key === 'Escape')"),
      'QuranReader mobileDrawerOpen must support Escape and backdrop click dismissal'
    );
    assert.ok(
      readerSrc.includes('bg-black/65 backdrop-blur-xs transition-opacity cursor-pointer'),
      'QuranReader mobile sheets must use unified clickable backdrop'
    );
    assert.ok(
      readerSrc.includes('bg-[#F7F4EA] dark:bg-[#101817] text-[#0F1419] dark:text-[#F4F0E7]'),
      'QuranReader mobile sheets must use unified manuscript sheet surface'
    );
  });

  test('4. Unified Popover, DropdownMenu, and Drawer callers do not re-introduce disparate white/dark overrides', () => {
    const globalSwitcherSrc = read('src/components/GlobalStandardsSwitcher.tsx');
    const navbarSrc = read('src/components/Navbar.tsx');
    const surahComparatorSrc = read('src/components/SurahComparator.tsx');
    const sectionHelpSrc = read('src/components/SectionHelpModal.tsx');
    const queryDrawerSrc = read('src/components/QueryDrawer.tsx');
    const labShellSrc = read('src/components/ui/ResearchLabShell.tsx');

    assert.ok(!globalSwitcherSrc.includes('bg-[#FFFFFF]/98'), 'GlobalStandardsSwitcher must not override with stark white');
    const navbarDropdownSlice = navbarSrc.slice(
      navbarSrc.indexOf('id="group-portal-dropdown"'),
      navbarSrc.indexOf('ariaLabel={`قائمة أدوات قسم ${group.label}`}') + 80
    );
    assert.ok(!navbarDropdownSlice.includes('dark:bg-[#122B2A]'), 'Navbar DropdownMenu must use unified dark floating surface');
    assert.ok(!surahComparatorSrc.includes('bg-[#FCFAF6]'), 'SurahComparator overlays must use unified manuscript surface');
    assert.ok(!sectionHelpSrc.includes('bg-[#0E201E]'), 'SectionHelpModal must use unified dark drawer surface');
    assert.ok(!queryDrawerSrc.includes('bg-[#173F3E]'), 'QueryDrawer header must match unified header tokens');
    assert.ok(labShellSrc.includes('bg-[#FBF9F2] dark:bg-[#172322]'), 'LabDrawer header must use unified header surface');
  });
});
