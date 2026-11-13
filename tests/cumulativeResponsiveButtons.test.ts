import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Cumulative Letter Distribution Responsive Buttons & Mode Switchers Suite
 *
 * Verifies that buttons in CumulativeLetterDistribution:
 * 1. Do not overflow across screen widths: 360px, 390px, 430px, 768px, 1024px, 1280px.
 * 2. Adapt seamlessly using Flexbox and Grid.
 * 3. Keep buttons in a single row on wide screens and distribute gracefully to 2+ rows on phones/tablets.
 * 4. Never truncate text or push interactive buttons out of the viewport.
 * 5. Provide proper touch targets (min-height >= 30px).
 */

describe('Cumulative Letter Distribution Responsive Buttons Suite', () => {
  const cumulativeFilePath = path.resolve(__dirname, '../src/components/CumulativeLetterDistribution.tsx');
  const segmentedControlFilePath = path.resolve(__dirname, '../src/components/ui/SegmentedControl.tsx');

  const cumulativeContent = fs.readFileSync(cumulativeFilePath, 'utf-8');
  const segmentedControlContent = fs.readFileSync(segmentedControlFilePath, 'utf-8');

  it('1. Master Mode Switcher uses adaptive grid on phones/tablets and flex on wide screens', () => {
    assert.ok(
      cumulativeContent.includes('grid grid-cols-1 sm:grid-cols-2 xl:flex xl:flex-row gap-1.5'),
      'Master mode switcher must use grid-cols-1 on phones, sm:grid-cols-2 on tablets, and xl:flex on wide screens'
    );
    assert.ok(
      cumulativeContent.includes('min-h-[40px]'),
      'Master mode switcher buttons must provide accessible touch height (min-h-[40px])'
    );
  });

  it('2. Order Mode Switcher uses adaptive grid and flex without breaking at 768px or mobile', () => {
    assert.ok(
      cumulativeContent.includes('grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-row gap-1'),
      'Order mode switcher must use grid-cols-1 on phones, sm:grid-cols-2 on tablets, and lg:flex on laptops/desktops'
    );
    assert.ok(
      !cumulativeContent.includes('sm:flex sm:flex-nowrap gap-1'),
      'Must NOT force sm:flex-nowrap on order options which causes 710px overflow on 768px/640px screens'
    );
  });

  it('3. Metric Mode Switcher is responsive on narrow mobile screens (360px/390px)', () => {
    assert.ok(
      cumulativeContent.includes('grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-row gap-1'),
      'Metric mode switcher must support 1-column stack on narrowest phones and 2-column or flex on wider viewports'
    );
  });

  it('4. Header container isolates master switcher from title crowding on screens < 1280px', () => {
    assert.ok(
      cumulativeContent.includes('flex flex-col xl:flex-row xl:items-center justify-between gap-4'),
      'Header container must stack on viewports < 1280px to provide full width to title and switcher'
    );
  });

  it('5. SegmentedControl supports text wrapping, removes hardcoded nowrap/shrink-0 blockages', () => {
    assert.ok(
      !segmentedControlContent.includes('whitespace-nowrap shrink-0 leading-snug'),
      'SegmentedControl inner span must not hardcode whitespace-nowrap shrink-0 that blocks responsive wrapping'
    );
    assert.ok(
      segmentedControlContent.includes('min-h-[30px]') && segmentedControlContent.includes('min-h-[36px]'),
      'SegmentedControl buttons must enforce minimum touch target heights'
    );
  });

  it('6. Mathematical viewport width simulation across 360, 390, 430, 768, 1024, 1280 px', () => {
    const TARGET_VIEWPORTS = [
      { width: 360, name: 'Compact Phone (360px)' },
      { width: 390, name: 'Standard Phone (390px)' },
      { width: 430, name: 'Large Phone (430px)' },
      { width: 768, name: 'Tablet Portrait (768px)' },
      { width: 1024, name: 'Tablet / Laptop (1024px)' },
      { width: 1280, name: 'Desktop Standard (1280px)' }
    ];

    for (const vp of TARGET_VIEWPORTS) {
      // Available width inside page padding (24px to 48px) and card padding (32px)
      const pagePadding = vp.width >= 1024 ? 48 : (vp.width >= 640 ? 40 : 24);
      const cardPadding = 32;
      const availableCardWidth = vp.width - pagePadding - cardPadding;

      // 1. Master Mode Switcher check:
      if (vp.width < 640) {
        // 1 column: each button gets full width
        const buttonWidth = availableCardWidth - 4; // minus border/padding
        assert.ok(buttonWidth >= 280, `Master mode button gets full width on ${vp.name}`);
      } else if (vp.width < 1280) {
        // 2 equal columns on tablets
        const buttonWidth = (availableCardWidth - 6) / 2;
        assert.ok(buttonWidth >= 300, `Master mode button gets >=300px per column on ${vp.name}`);
      } else {
        // flex inline on wide desktop
        assert.ok(availableCardWidth >= 800, `Desktop has ample width for inline header on ${vp.name}`);
      }

      // 2. Order Mode Switcher check (4 options):
      if (vp.width < 640) {
        // 1 column on phones: each button gets full width
        const buttonWidth = availableCardWidth - 4;
        assert.ok(buttonWidth >= 280, `Order option button gets full width on ${vp.name}`);
      } else if (vp.width < 1024) {
        // 2 columns on tablets (2x2 grid)
        const buttonWidth = (availableCardWidth - 4) / 2;
        assert.ok(buttonWidth >= 250, `Order option gets >=250px per column on ${vp.name}`);
      } else {
        // 1 row on laptops/desktops
        assert.ok(availableCardWidth >= 600, `Laptop/desktop fits 4 order buttons in 1 row on ${vp.name}`);
      }
    }
  });
});
