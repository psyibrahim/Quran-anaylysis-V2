import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NavbarDensityTier,
  NAVBAR_TIER_ORDER,
  computeInitialNavbarTier,
  getNextCompactNavbarTier,
  getNavbarTierCapabilities,
} from '../src/utils/navbarLayout';
import { calculateFloatingPosition } from '../src/components/overlay/useFloatingPosition';

const ZOOM_LEVELS = [100, 125, 150, 175, 200, 220, 250] as const;

/**
 * Conservative estimated minimum CSS widths (in px at 100% font scale) for Tier 1 elements.
 * Used to verify the tier budget fits cleanly inside the measured container width
 * across all zoom levels and viewport widths without wrapping or horizontal overflow.
 */
function estimateTierRowWidthPx(tier: NavbarDensityTier, fontScalePercent: number): number {
  const fontFactor = fontScalePercent / 100;
  const text = (basePx: number) => Math.ceil(basePx * fontFactor);

  // Brand button: icon + "بصمة السور" + Home badge (+ optional subtitle)
  const brandWidth =
    tier === 'full'
      ? 40 + text(220)
      : tier === 'ultra-compact'
        ? 36 + 30 + text(84)
        : 40 + 58 + text(88);

  const breadcrumbWidth = tier === 'full' ? 28 + text(200) : 0;

  let controlsWidth = 0;
  const caps = getNavbarTierCapabilities(tier);

  if (caps.showSecondaryInlineButtons) {
    // Methodology + Appearance + ToolGuide
    controlsWidth += (32 + text(86)) + (44 + text(62)) + (32 + text(72));
  }
  if (caps.showPrimaryInlineSwitches) {
    // Display Mode Switcher + Mushaf + Standards switcher
    const modeSwitcherWidth =
      tier === 'full'
        ? 64 + text(190)
        : 56 + text(88);
    const standardsText =
      caps.standardsLabelMode === 'full'
        ? text(155)
        : caps.standardsLabelMode === 'compact'
          ? text(84)
          : text(52);
    controlsWidth += modeSwitcherWidth + (32 + text(48)) + (38 + standardsText);
  }
  // Theme toggle (always shown)
  controlsWidth += 36;
  if (caps.showMoreButton) {
    // "المزيد" button
    controlsWidth += 40 + text(44);
  }

  const gapCount =
    (caps.showSecondaryInlineButtons ? 3 : 0) +
    (caps.showPrimaryInlineSwitches ? 3 : 0) +
    1 +
    (caps.showMoreButton ? 1 : 0);

  return brandWidth + breadcrumbWidth + controlsWidth + gapCount * 6 + 16;
}

/**
 * Simulates Navbar's container-adaptive + DOM overflow step-down loop:
 * starts at computeInitialNavbarTier(containerWidth, fontScale) and steps down
 * deterministically whenever estimated row width exceeds containerWidth.
 */
function resolveEffectiveTier(containerWidth: number, fontScalePercent: number): {
  tier: NavbarDensityTier;
  rowWidth: number;
  fits: boolean;
} {
  let tier = computeInitialNavbarTier(containerWidth, fontScalePercent);
  let rowWidth = estimateTierRowWidthPx(tier, fontScalePercent);

  while (rowWidth > containerWidth) {
    const next = getNextCompactNavbarTier(tier);
    if (!next) break;
    tier = next;
    rowWidth = estimateTierRowWidthPx(tier, fontScalePercent);
  }

  return {
    tier,
    rowWidth,
    fits: rowWidth <= containerWidth,
  };
}

describe('Single-Row Container-Adaptive Top Bar & Zoom Matrix (100% - 250%)', () => {
  const rootDir = process.cwd();
  const navbarSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/Navbar.tsx'), 'utf8');
  const switcherSrc = fs.readFileSync(path.resolve(rootDir, 'src/components/GlobalStandardsSwitcher.tsx'), 'utf8');

  test('1. Structural single-row contract: Tier 1 strictly uses flex-nowrap, ResizeObserver, and DOM overflow step-down', () => {
    const tier1Idx = navbarSrc.indexOf('Tier 1: Single-Row Container-Adaptive Top Bar');
    const tier2Idx = navbarSrc.indexOf('Tier 2: Optional Dual Navigation Bars');
    assert.ok(tier1Idx !== -1 && tier2Idx !== -1 && tier1Idx < tier2Idx);

    const tier1Block = navbarSrc.slice(tier1Idx, tier2Idx);
    assert.ok(tier1Block.includes('flex-nowrap'), 'Tier 1 must enforce flex-nowrap');
    assert.equal(tier1Block.includes('flex-wrap'), false, 'Tier 1 must NEVER use flex-wrap');
    assert.equal(tier1Block.includes('hidden md:flex'), false, 'Tier 1 must NOT rely on fixed md: viewport breakpoint splits');
    assert.equal(tier1Block.includes('flex md:hidden'), false, 'Tier 1 must NOT duplicate controls via md:hidden splits');

    assert.ok(navbarSrc.includes('overflow-x-clip'), 'Header must prevent page-level horizontal overflow');
    assert.ok(navbarSrc.includes('new ResizeObserver'), 'Navbar must observe container width with ResizeObserver');
    assert.ok(navbarSrc.includes('visualViewport?.addEventListener'), 'Navbar must listen to visualViewport resize for browser zoom');
    assert.ok(navbarSrc.includes('row.scrollWidth > row.clientWidth + 2'), 'Navbar must check real DOM horizontal overflow in useLayoutEffect');
    assert.ok(navbarSrc.includes('getNextCompactNavbarTier(tier)'), 'Navbar must step down monotonically when DOM overflows');
    assert.ok(navbarSrc.includes('min-h-[36px]'), 'Action buttons must preserve clickable >=36px target height');
    assert.ok(switcherSrc.includes('labelMode'), 'GlobalStandardsSwitcher must support deterministic labelMode adaptation');
  });

  test('2. Every density tier preserves access to all core functions (inline or inside "المزيد" menu)', () => {
    assert.ok(navbarSrc.includes('id="navbar-more-portal-dropdown"'), 'Navbar must render portal "المزيد" menu');
    const moreMenuBlock = navbarSrc.slice(navbarSrc.indexOf('id="navbar-more-portal-dropdown"'));

    // Core functions inside "المزيد" when collapsed
    for (const essential of [
      'handleBrandHomeClick',
      'toggleActiveMushaf',
      'setActiveProfileId',
      'handleMethodologyToggle',
      'openAppearanceSettings',
      'openGuide(activeTab)',
      'handleSelectTab(item.id)',
    ]) {
      assert.ok(moreMenuBlock.includes(essential), `"المزيد" menu must keep ${essential} accessible`);
    }
    assert.equal(navbarSrc.includes('openQuery'), false, 'Navbar must not contain openQuery');
    assert.equal(navbarSrc.includes('الاستعلامات'), false, 'Navbar must not expose الاستعلامات');

    // Check tier capabilities invariants
    for (const tier of NAVBAR_TIER_ORDER) {
      const caps = getNavbarTierCapabilities(tier);
      if (!caps.showSecondaryInlineButtons || !caps.showPrimaryInlineSwitches) {
        assert.equal(caps.showMoreButton, true, `Tier "${tier}" collapses controls so showMoreButton must be true`);
      }
    }
  });

  test('3. Monotonic step-down order terminates cleanly at ultra-compact without oscillation', () => {
    let cur: NavbarDensityTier | null = 'full';
    const visited: NavbarDensityTier[] = [];
    while (cur) {
      visited.push(cur);
      cur = getNextCompactNavbarTier(cur);
    }
    assert.deepEqual(visited, ['full', 'no-breadcrumb', 'more-secondary', 'ultra-compact']);
    assert.equal(getNextCompactNavbarTier('ultra-compact'), null);
  });

  test('4. Zoom matrix 100%-250% across wide (1440px, 1920px), medium (1024px, 1280px), and narrow (375px, 480px) windows fits in a single row', () => {
    const scenarios = [
      { name: 'Wide Desktop 1920px (uiScale 100%, font 100%)', width: 1920, uiScale: 100, fontScale: 100 },
      { name: 'Desktop 1440px (uiScale 100%, font 100%)', width: 1440, uiScale: 100, fontScale: 100 },
      { name: 'Desktop 1440px (default uiScale 120%, font 120%)', width: 1440, uiScale: 120, fontScale: 120 },
      { name: 'Laptop 1280px (default uiScale 120%, font 120%)', width: 1280, uiScale: 120, fontScale: 120 },
      { name: 'Medium Window 1024px (uiScale 100%, font 100%)', width: 1024, uiScale: 100, fontScale: 100 },
      { name: 'Tablet 768px (uiScale 100%, font 100%)', width: 768, uiScale: 100, fontScale: 100 },
      { name: 'Narrow Window 480px (uiScale 100%, font 100%)', width: 480, uiScale: 100, fontScale: 100 },
      { name: 'Mobile Narrow 375px (uiScale 100%, font 100%)', width: 375, uiScale: 100, fontScale: 100 },
    ];

    for (const s of scenarios) {
      for (const browserZoom of ZOOM_LEVELS) {
        const effectiveViewportW = s.width / (browserZoom / 100) / (s.uiScale / 100);
        const containerWidth = Math.max(240, effectiveViewportW - 24);
        const resolved = resolveEffectiveTier(containerWidth, s.fontScale);

        // Above ~305px container width, even with conservative text estimates, single row must fit completely without truncation
        if (containerWidth >= 305) {
          assert.equal(
            resolved.fits,
            true,
            `${s.name} @ ${browserZoom}% browser zoom (container=${containerWidth.toFixed(0)}px) resolved to "${resolved.tier}" (${resolved.rowWidth}px) which must fit`
          );
        } else {
          // Extreme sub-305px case (e.g. 375px phone zoomed to 250%) must converge to ultra-compact so brand truncation protects single row
          assert.equal(resolved.tier, 'ultra-compact');
        }
      }
    }
  });

  test('5. "المزيد" floating portal menu stays inside viewport bounds at 250% zoom on narrow and desktop screens', () => {
    for (const viewportWidth of [360, 480, 512, 576]) {
      // Trigger sits on the far left of the RTL navbar
      const triggerRect = {
        top: 8,
        bottom: 44,
        left: 12,
        right: 92,
        width: 80,
        height: 36,
      };
      const pos = calculateFloatingPosition({
        triggerRect,
        viewportWidth,
        viewportHeight: 360,
        desiredWidth: 320,
        placement: 'bottom-end',
        offset: 6,
        viewportMargin: 12,
        estimatedHeight: 520,
        flip: true,
        isRtl: true,
      });

      assert.ok(pos.left >= 12, `left (${pos.left}) must respect 12px viewport margin at ${viewportWidth}px`);
      assert.ok(
        pos.left + pos.width <= viewportWidth - 12,
        `right edge (${pos.left + pos.width}) must fit inside viewport (${viewportWidth - 12}px)`
      );
      assert.ok(pos.maxHeight >= 40 && pos.top >= 44, 'menu opens cleanly below trigger with bounded height');
    }
  });
});
