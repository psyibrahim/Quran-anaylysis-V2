import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calculateFloatingPosition } from '../src/components/overlay/useFloatingPosition.ts';

describe('Floating Position Architectural Responsiveness & Boundary Clamping Audit', () => {
  const VIEWPORT_WIDTHS = [360, 768, 1024, 1366, 1920];
  const VIEWPORT_HEIGHTS = [640, 768, 900, 1080];
  const ZOOM_SCALES = [1.0, 1.25, 1.5, 2.0, 3.0, 4.0];
  const VIEWPORT_MARGIN = 12;
  const DESIRED_WIDTH = 280;

  test('1. Matrix validation across all widths, zooms, and edge positions in RTL', () => {
    for (const baseWidth of VIEWPORT_WIDTHS) {
      for (const baseHeight of VIEWPORT_HEIGHTS) {
        for (const zoom of ZOOM_SCALES) {
          // Under CSS / visual zoom, effective layout dimensions scale inversely
          const effectiveWidth = Math.round(baseWidth / zoom);
          const effectiveHeight = Math.round(baseHeight / zoom);

          if (effectiveWidth < 100 || effectiveHeight < 100) continue;

          // Test three trigger locations: Left Edge, Center, Right Edge
          const triggerWidth = 110;
          const triggerHeight = 36;
          const triggerTop = 60;

          const triggers = [
            {
              name: 'Right Edge Trigger (Near right screen boundary)',
              rect: {
                top: triggerTop,
                bottom: triggerTop + triggerHeight,
                left: Math.max(0, effectiveWidth - triggerWidth - 8),
                right: Math.max(triggerWidth, effectiveWidth - 8),
                width: triggerWidth,
                height: triggerHeight
              }
            },
            {
              name: 'Left Edge Trigger (Near left screen boundary)',
              rect: {
                top: triggerTop,
                bottom: triggerTop + triggerHeight,
                left: 8,
                right: 8 + triggerWidth,
                width: triggerWidth,
                height: triggerHeight
              }
            },
            {
              name: 'Center Trigger',
              rect: {
                top: triggerTop,
                bottom: triggerTop + triggerHeight,
                left: Math.max(0, Math.floor((effectiveWidth - triggerWidth) / 2)),
                right: Math.min(effectiveWidth, Math.floor((effectiveWidth + triggerWidth) / 2)),
                width: triggerWidth,
                height: triggerHeight
              }
            }
          ];

          for (const trig of triggers) {
            const result = calculateFloatingPosition({
              triggerRect: trig.rect,
              viewportWidth: effectiveWidth,
              viewportHeight: effectiveHeight,
              desiredWidth: DESIRED_WIDTH,
              placement: 'bottom-start',
              viewportMargin: VIEWPORT_MARGIN,
              offset: 6,
              estimatedHeight: 320,
              flip: true,
              isRtl: true
            });

            // Boundary Condition 1: Left coordinate must NEVER be less than viewportMargin
            assert.ok(
              result.left >= VIEWPORT_MARGIN,
              `[RTL Width=${baseWidth} Zoom=${zoom * 100}% ${trig.name}] left (${result.left}) must be >= viewportMargin (${VIEWPORT_MARGIN})`
            );

            // Boundary Condition 2: Right edge (left + width) must NEVER exceed effectiveWidth - viewportMargin
            const actualRight = result.left + result.width;
            const maxAllowedRight = effectiveWidth - VIEWPORT_MARGIN;
            assert.ok(
              actualRight <= maxAllowedRight + 0.01,
              `[RTL Width=${baseWidth} Zoom=${zoom * 100}% ${trig.name}] right edge (${actualRight}) must be <= maxAllowedRight (${maxAllowedRight})`
            );

            // Boundary Condition 3: Width must never exceed maxWidth
            assert.ok(
              result.width <= result.maxWidth,
              `[RTL Width=${baseWidth} Zoom=${zoom * 100}% ${trig.name}] width (${result.width}) must be <= maxWidth (${result.maxWidth})`
            );

            // Boundary Condition 4: MaxHeight must leave room for viewportMargin
            assert.ok(
              result.top + result.maxHeight <= effectiveHeight || result.placement === 'top',
              `[RTL Width=${baseWidth} Zoom=${zoom * 100}% ${trig.name}] bottom must respect screen height`
            );
          }
        }
      }
    }
  });

  test('2. Symmetrical validation for LTR layout', () => {
    for (const baseWidth of VIEWPORT_WIDTHS) {
      for (const zoom of [1.0, 1.5, 2.0]) {
        const effectiveWidth = Math.round(baseWidth / zoom);
        const effectiveHeight = 768;

        const triggerRect = {
          top: 60,
          bottom: 96,
          left: Math.max(0, effectiveWidth - 120),
          right: effectiveWidth - 10,
          width: 110,
          height: 36
        };

        const result = calculateFloatingPosition({
          triggerRect,
          viewportWidth: effectiveWidth,
          viewportHeight: effectiveHeight,
          desiredWidth: DESIRED_WIDTH,
          placement: 'bottom-start',
          viewportMargin: VIEWPORT_MARGIN,
          isRtl: false
        });

        assert.ok(
          result.left >= VIEWPORT_MARGIN,
          `[LTR Width=${baseWidth}] left (${result.left}) >= margin (${VIEWPORT_MARGIN})`
        );
        assert.ok(
          result.left + result.width <= effectiveWidth - VIEWPORT_MARGIN + 0.01,
          `[LTR Width=${baseWidth}] left + width (${result.left + result.width}) <= ${effectiveWidth - VIEWPORT_MARGIN}`
        );
      }
    }
  });

  test('3. Vertical flip when trigger is near viewport bottom', () => {
    const triggerRect = {
      top: 700,
      bottom: 740,
      left: 200,
      right: 320,
      width: 120,
      height: 40
    };

    const result = calculateFloatingPosition({
      triggerRect,
      viewportWidth: 1024,
      viewportHeight: 768,
      desiredWidth: 280,
      placement: 'bottom-start',
      estimatedHeight: 300,
      flip: true,
      isRtl: true
    });

    // Space below is only 768 - 740 - 6 - 12 = 10px. It MUST flip to top!
    assert.equal(
      result.placement,
      'top',
      'Should flip to top placement when insufficient space below trigger'
    );
    assert.ok(
      result.actualPlacement.startsWith('top'),
      'actualPlacement must start with top'
    );
  });

  test('4. Very narrow mobile viewport (320px & 360px) clamps menu cleanly without overflow', () => {
    const narrowWidths = [320, 360];
    for (const w of narrowWidths) {
      const triggerRect = {
        top: 50,
        bottom: 86,
        left: w - 100,
        right: w - 10,
        width: 90,
        height: 36
      };

      const result = calculateFloatingPosition({
        triggerRect,
        viewportWidth: w,
        viewportHeight: 640,
        desiredWidth: 280,
        viewportMargin: VIEWPORT_MARGIN,
        placement: 'bottom-start',
        isRtl: true
      });

      assert.ok(result.left >= VIEWPORT_MARGIN);
      assert.ok(result.left + result.width <= w - VIEWPORT_MARGIN);
      assert.ok(result.maxWidth <= w - VIEWPORT_MARGIN * 2);
    }
  });

  test('5. Exact user scenario: Al-Masahif button with Al-Suwar to its right never overflows right edge', () => {
    // In RTL, Al-Suwar is at the right edge, Al-Masahif is to its left
    for (const vpWidth of [360, 480, 768, 1024, 1280, 1440, 1920]) {
      const suwarWidth = 85;
      const masahifWidth = 105;
      const gap = 6;
      const rightPadding = 16;

      const suwarRight = vpWidth - rightPadding;
      const suwarLeft = suwarRight - suwarWidth;

      const masahifRight = suwarLeft - gap;
      const masahifLeft = masahifRight - masahifWidth;

      const triggerRect = {
        top: 60,
        bottom: 96,
        left: masahifLeft,
        right: masahifRight,
        width: masahifWidth,
        height: 36
      };

      const result = calculateFloatingPosition({
        triggerRect,
        viewportWidth: vpWidth,
        viewportHeight: 768,
        desiredWidth: DESIRED_WIDTH,
        placement: 'bottom-start',
        viewportMargin: VIEWPORT_MARGIN,
        flip: true,
        isRtl: true
      });

      // Menu must NEVER extend past the right viewport margin:
      assert.ok(
        result.left + result.width <= vpWidth - VIEWPORT_MARGIN + 0.01,
        `[vpWidth=${vpWidth}] Menu right (${result.left + result.width}) must not exceed ${vpWidth - VIEWPORT_MARGIN}`
      );
      // Menu must never extend past left viewport margin:
      assert.ok(
        result.left >= VIEWPORT_MARGIN,
        `[vpWidth=${vpWidth}] Menu left (${result.left}) must be >= ${VIEWPORT_MARGIN}`
      );
    }
  });
});
