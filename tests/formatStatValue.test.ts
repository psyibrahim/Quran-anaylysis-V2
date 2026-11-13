import { describe, it } from 'node:test';
import assert from 'node:assert';
import { formatStatValue, formatPercentage, formatCount } from '../src/utils/arabic';

describe('formatStatValue and statistical presentation helpers', () => {
  it('caps decimal precision to at most 2 decimal places', () => {
    assert.strictEqual(formatStatValue(15.8273), '15.83');
    assert.strictEqual(formatStatValue(2.8777), '2.88');
    assert.strictEqual(formatStatValue(2.1583), '2.16');
    assert.strictEqual(formatStatValue(19.310344), '19.31');
    assert.strictEqual(formatStatValue(12.3456), '12.35');
  });

  it('keeps clean numbers without superfluous trailing decimal zeroes', () => {
    assert.strictEqual(formatStatValue(0), '0');
    assert.strictEqual(formatStatValue(12), '12');
    assert.strictEqual(formatStatValue(15.8), '15.8');
    assert.strictEqual(formatStatValue(100), '100');
  });

  it('correctly handles percentages with optional % suffix', () => {
    assert.strictEqual(formatStatValue(15.8273, { withPercent: true }), '15.83%');
    assert.strictEqual(formatStatValue(0, { withPercent: true }), '0%');
    assert.strictEqual(formatStatValue(100, { withPercent: true }), '100%');
    assert.strictEqual(formatPercentage(2.8777, 2, true), '2.88%');
    assert.strictEqual(formatPercentage(2.8777, 2, false), '2.88');
  });

  it('formats large counts with thousands separators', () => {
    assert.strictEqual(formatStatValue(4011), '4,011');
    assert.strictEqual(formatStatValue(325754), '325,754');
    assert.strictEqual(formatCount(1420), '1,420');
  });

  it('safely handles invalid, NaN, Infinity, null, and undefined values', () => {
    assert.strictEqual(formatStatValue(NaN), '0');
    assert.strictEqual(formatStatValue(Infinity), '0');
    assert.strictEqual(formatStatValue(-Infinity), '0');
    assert.strictEqual(formatStatValue(null), '0');
    assert.strictEqual(formatStatValue(undefined), '0');
    assert.strictEqual(formatStatValue('not-a-number'), '0');

    assert.strictEqual(formatStatValue(NaN, { withPercent: true }), '0%');
    assert.strictEqual(formatStatValue(null, { withPercent: true }), '0%');
    assert.strictEqual(formatStatValue(undefined, { withPercent: true }), '0%');
  });

  it('prevents negative zero (-0) from showing as -0', () => {
    assert.strictEqual(formatStatValue(-0), '0');
    assert.strictEqual(formatStatValue(-0.00001), '0');
  });
});
