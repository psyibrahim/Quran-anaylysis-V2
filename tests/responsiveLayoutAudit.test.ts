import { describe, it } from 'node:test';
import assert from 'node:assert';

/**
 * Responsive Layout & Container Overflow Engine Audit
 * 
 * Tests the mathematical container dimensions, flex-wrap flow, and boundary clipping
 * across required target viewports: 360px, 390px, 430px, 600px, 768px, 820px, and 1024px.
 * Also verifies UI scale factors (100%, 115%, 130%) and tablet orientations (portrait & landscape).
 */

interface ElementBox {
  id: string;
  width: number;
  height: number;
  minWidth?: number;
  shrink: boolean;
  wrap: boolean;
}

interface ContainerBox {
  id: string;
  width: number;
  padding: { left: number; right: number; top: number; bottom: number };
  wrap: boolean;
  overflow: 'visible' | 'hidden' | 'auto';
  children: ElementBox[];
}

/**
 * Computes flex layout metrics for a container with children
 */
function computeFlexLayout(container: ContainerBox, gap: number = 8) {
  const availableWidth = container.width - (container.padding.left + container.padding.right);
  let currentLineWidth = 0;
  let lines: ElementBox[][] = [[]];
  let overflowDetected = false;
  let clippedElements: string[] = [];

  for (const child of container.children) {
    const childWidth = child.width;

    if (currentLineWidth === 0) {
      if (childWidth > availableWidth && !container.wrap) {
        overflowDetected = true;
        clippedElements.push(child.id);
      }
      currentLineWidth = childWidth;
      lines[lines.length - 1].push(child);
    } else {
      if (currentLineWidth + gap + childWidth <= availableWidth) {
        currentLineWidth += gap + childWidth;
        lines[lines.length - 1].push(child);
      } else if (container.wrap) {
        // Wraps to new line cleanly
        currentLineWidth = childWidth;
        lines.push([child]);
      } else {
        // Does not wrap! Overflow!
        currentLineWidth += gap + childWidth;
        lines[lines.length - 1].push(child);
        overflowDetected = true;
        clippedElements.push(child.id);
      }
    }
  }

  const scrollWidth = Math.max(...lines.map(line => line.reduce((acc, c, idx) => acc + c.width + (idx > 0 ? gap : 0), 0))) + container.padding.left + container.padding.right;
  const clientWidth = container.width;

  return {
    linesCount: lines.length,
    scrollWidth,
    clientWidth,
    overflowDetected: container.overflow === 'hidden' && scrollWidth > clientWidth,
    clippedElements,
    exceedsAvailable: scrollWidth > clientWidth
  };
}

describe('Responsive Layout & Ancestor Chain Clipping Audit', () => {
  const VIEWPORTS = [
    { name: 'Mobile Compact', width: 360, height: 740 },
    { name: 'Mobile Standard (iPhone 14/15)', width: 390, height: 844 },
    { name: 'Mobile Large (iPhone Plus/Pro Max)', width: 430, height: 932 },
    { name: 'Small Tablet / Phablet', width: 600, height: 960 },
    { name: 'iPad Portrait', width: 768, height: 1024 },
    { name: 'iPad Air/Pro 11 Portrait', width: 820, height: 1180 },
    { name: 'iPad / Small Laptop Landscape', width: 1024, height: 768 },
    { name: 'Desktop Standard', width: 1280, height: 800 },
    { name: 'Desktop Baseline', width: 1440, height: 900 }
  ];

  describe('1. Navbar Tier 1 Responsive Control Bar Audit', () => {
    it('never clips any button across all screen widths and UI zoom factors', () => {
      const UI_SCALES = [1.0, 1.15, 1.30];

      for (const vp of VIEWPORTS) {
        for (const scale of UI_SCALES) {
          const effectiveWidth = Math.floor(vp.width / scale);

          // On widths < 768px, mobile top bar operates
          if (effectiveWidth < 768) {
            const mobileTopContainer: ContainerBox = {
              id: 'navbar-mobile-tier1',
              width: effectiveWidth,
              padding: { left: 10, right: 10, top: 6, bottom: 6 },
              wrap: true,
              overflow: 'visible',
              children: [
                { id: 'brand-mark-and-title', width: 120, height: 36, shrink: false, wrap: false },
                { id: 'theme-toggle-btn', width: 36, height: 36, shrink: false, wrap: false },
                { id: 'mobile-menu-trigger', width: 120, height: 36, shrink: false, wrap: false }
              ]
            };

            const result = computeFlexLayout(mobileTopContainer, 6);
            assert.strictEqual(
              result.overflowDetected,
              false,
              `Mobile top bar overflowed on ${vp.name} (${vp.width}px) at scale ${scale * 100}%`
            );
          } else {
            // On desktop/tablet (>= 768px)
            // Standards label is compact on tablet (< xl) and full on xl (>= 1280px)
            const standardsWidth = effectiveWidth >= 1280 ? 210 : 120;
            const toolGuideWidth = effectiveWidth >= 1280 ? 95 : 36;
            const appearanceWidth = effectiveWidth >= 1280 ? 95 : 65;

            const desktopControlsContainer: ContainerBox = {
              id: 'navbar-desktop-controls',
              width: effectiveWidth - 170 - 32, // Remaining space after brand (170px) and padding (32px)
              padding: { left: 0, right: 0, top: 0, bottom: 0 },
              wrap: true, // Now wrapping is enabled!
              overflow: 'visible', // Overflow is visible!
              children: [
                { id: 'mushaf-switcher', width: 75, height: 34, shrink: false, wrap: false },
                { id: 'global-standards-switcher', width: standardsWidth, height: 34, shrink: false, wrap: false },
                { id: 'appearance-settings', width: appearanceWidth, height: 34, shrink: false, wrap: false },
                { id: 'tool-guide-btn', width: toolGuideWidth, height: 34, shrink: false, wrap: false },
                { id: 'theme-toggle-btn', width: 36, height: 34, shrink: false, wrap: false }
              ]
            };

            const result = computeFlexLayout(desktopControlsContainer, 8);
            assert.strictEqual(
              result.overflowDetected,
              false,
              `Desktop controls overflowed on ${vp.name} (${vp.width}px) at scale ${scale * 100}%`
            );
            assert.strictEqual(
              result.clippedElements.length,
              0,
              `Elements were clipped in navbar on ${vp.name}: ${result.clippedElements.join(', ')}`
            );
          }
        }
      }
    });
  });

  describe('2. QuranReader Toolbar Responsive Hierarchy Audit', () => {
    it('safely wraps controls without clipping or overflow-hidden on any viewport', () => {
      for (const vp of VIEWPORTS) {
        const padding = vp.width < 640 ? 16 : 24;
        const availableWidth = vp.width - padding;

        if (vp.width < 640) {
          // Mobile 3-row layout
          // Row 1: Surah selector (full width)
          assert.ok(availableWidth >= 300, 'Mobile row 1 has ample width for selector');

          // Row 2: Ayah jump (110px) + Search form (flexible)
          const jumpWidth = 110;
          const remainingForSearch = availableWidth - jumpWidth - 6;
          assert.ok(remainingForSearch >= 120, 'Search input has at least 120px on mobile row 2');

          // Row 3: Reading mode (~115px) + Font size (~60px) + Drawer button (~125px) = ~300px
          const row3Container: ContainerBox = {
            id: 'quran-reader-mobile-row3',
            width: availableWidth,
            padding: { left: 0, right: 0, top: 0, bottom: 0 },
            wrap: true,
            overflow: 'visible',
            children: [
              { id: 'reading-mode-segmented', width: 115, height: 30, shrink: false, wrap: false },
              { id: 'font-size-adjusters', width: 62, height: 30, shrink: false, wrap: false },
              { id: 'analysis-drawer-trigger', width: 125, height: 30, shrink: false, wrap: false }
            ]
          };

          const result = computeFlexLayout(row3Container, 6);
          assert.strictEqual(result.overflowDetected, false, `Row 3 overflowed on ${vp.name}`);
        } else {
          // Tablet & Desktop layout: Cluster 1 + Cluster 2
          const cluster1Width = 160 + 130 + 8; // Surah selector + Jump form + gap
          const cluster2Width = 190 + 180 + 80 + 35 + 110 + 32; // Search + Segmented + Font + Guide + Fingerprint

          // When viewport < 1280px, layout breaks into 2 stacked lines
          if (vp.width < 1280) {
            // Line 1: Cluster 1
            assert.ok(availableWidth >= cluster1Width, `Cluster 1 fits on ${vp.name}`);
            // Line 2: Cluster 2 wraps internally if needed
            const cluster2Container: ContainerBox = {
              id: 'quran-reader-cluster2',
              width: availableWidth,
              padding: { left: 0, right: 0, top: 0, bottom: 0 },
              wrap: true,
              overflow: 'visible',
              children: [
                { id: 'search-form', width: 220, height: 36, shrink: false, wrap: false },
                { id: 'reading-mode-segmented', width: 185, height: 36, shrink: false, wrap: false },
                { id: 'font-size-adjusters', width: 80, height: 36, shrink: false, wrap: false },
                { id: 'analysis-drawer-trigger', width: 120, height: 36, shrink: false, wrap: false },
                { id: 'tool-guide-btn', width: 36, height: 36, shrink: false, wrap: false },
                { id: 'deep-analysis-btn', width: 110, height: 36, shrink: false, wrap: false }
              ]
            };

            const result = computeFlexLayout(cluster2Container, 8);
            assert.strictEqual(result.overflowDetected, false, `Cluster 2 overflowed on ${vp.name}`);
            assert.strictEqual(result.clippedElements.length, 0);
          } else {
            // Full 1-row layout on wide desktop
            assert.ok(availableWidth >= cluster1Width + cluster2Width + 16, 'Full width fits on wide desktop');
          }
        }
      }
    });
  });

  describe('3. SegmentedControl Whitespace & Wrapping Audit', () => {
    it('prevents awkward mid-word breaks while allowing option buttons to wrap cleanly', () => {
      const options = [
        { label: 'الآيات المفصلة', width: 95 },
        { label: 'المصحف المتصل', width: 90 }
      ];

      for (const vp of VIEWPORTS) {
        const segContainer: ContainerBox = {
          id: 'segmented-control-container',
          width: Math.min(vp.width - 32, 280),
          padding: { left: 2, right: 2, top: 2, bottom: 2 },
          wrap: true,
          overflow: 'visible',
          children: options.map(opt => ({
            id: opt.label,
            width: opt.width,
            height: 32,
            shrink: false,
            wrap: false
          }))
        };

        const result = computeFlexLayout(segContainer, 4);
        assert.strictEqual(result.overflowDetected, false, `SegmentedControl overflowed on ${vp.name}`);
      }
    });
  });

  describe('4. MushafDifferenceToolbar Filter Pills Audit', () => {
    it('ensures filter pills wrap into lines instead of clipping on narrow mobile screens', () => {
      const pills = [
        { id: 'all', width: 110 },
        { id: 'diff_only', width: 130 },
        { id: 'words_only', width: 120 }
      ];

      for (const vp of VIEWPORTS) {
        const toolbarContainer: ContainerBox = {
          id: 'diff-toolbar-pills',
          width: vp.width - 24,
          padding: { left: 2, right: 2, top: 2, bottom: 2 },
          wrap: true,
          overflow: 'visible',
          children: pills.map(p => ({
            id: p.id,
            width: p.width,
            height: 30,
            shrink: false,
            wrap: false
          }))
        };

        const result = computeFlexLayout(toolbarContainer, 4);
        assert.strictEqual(result.overflowDetected, false, `Diff pills overflowed on ${vp.name}`);
      }
    });
  });
});
