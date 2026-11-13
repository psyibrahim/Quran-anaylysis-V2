import test from 'node:test';
import assert from 'node:assert/strict';
import { getClampedVisualPercentage } from '../src/components/DiacriticsLab';

test('Diacritics Visual Representation - Linear 1:1 Scale Test Suite', async (t) => {
  await t.test('1. Exact match on standard percentage milestone points (0, 25, 40, 50, 75, 100)', () => {
    // 0% -> no fill
    assert.equal(getClampedVisualPercentage(0), 0, '0% must produce exactly 0% fill width');

    // 25% -> quarter width
    assert.equal(getClampedVisualPercentage(25), 25, '25% must produce exactly 25% fill width');

    // 40% -> 40% width (verifying fix for the reported issue where 40% became 80%)
    assert.equal(getClampedVisualPercentage(40), 40, '40% must produce exactly 40% fill width (not 80%)');

    // 50% -> half width
    assert.equal(getClampedVisualPercentage(50), 50, '50% must produce exactly 50% fill width');

    // 75% -> three quarters width
    assert.equal(getClampedVisualPercentage(75), 75, '75% must produce exactly 75% fill width');

    // 100% -> full width
    assert.equal(getClampedVisualPercentage(100), 100, '100% must produce exactly 100% fill width');
  });

  await t.test('2. Strict linear scaling verification across intermediate points', () => {
    for (let p = 0; p <= 100; p += 5) {
      assert.equal(
        getClampedVisualPercentage(p),
        p,
        `Percentage ${p}% must map strictly 1:1 to visual width percentage without multiplier`
      );
    }
  });

  await t.test('3. Safe boundary clamping for negative, overflow, and invalid numerical values', () => {
    // Negative values
    assert.equal(getClampedVisualPercentage(-5), 0, 'Negative percentage must be clamped to 0%');
    assert.equal(getClampedVisualPercentage(-100), 0, 'Large negative percentage must be clamped to 0%');

    // Overflows
    assert.equal(getClampedVisualPercentage(105), 100, 'Percentage over 100% must be clamped to 100%');
    assert.equal(getClampedVisualPercentage(200), 100, 'Extreme overflow must be clamped to 100%');

    // Non-finite & NaN
    assert.equal(getClampedVisualPercentage(NaN), 0, 'NaN must safely fallback to 0%');
    assert.equal(getClampedVisualPercentage(Infinity), 0, 'Infinity must safely fallback to 0%');
    assert.equal(getClampedVisualPercentage(-Infinity), 0, '-Infinity must safely fallback to 0%');
    // @ts-ignore
    assert.equal(getClampedVisualPercentage(null), 0, 'null must safely fallback to 0%');
    // @ts-ignore
    assert.equal(getClampedVisualPercentage(undefined), 0, 'undefined must safely fallback to 0%');
  });

  await t.test('4. Fractional precision preservation', () => {
    assert.equal(getClampedVisualPercentage(45.23), 45.23, 'Preserves exact fractional percentage');
    assert.equal(getClampedVisualPercentage(12.7), 12.7, 'Preserves decimal values');
  });
});
