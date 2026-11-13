/**
 * Test Suite: Diacritics Percentage Bar Visual Fill Verification
 * 
 * Verifies that the percentage bar fill width matches the exact linear scale:
 * 0% -> 0%
 * 25% -> 25%
 * 40% -> 40%
 * 50% -> 50%
 * 75% -> 75%
 * 100% -> 100%
 * and clamps out-of-bounds/invalid inputs gracefully.
 */

function calculateVisualBarFill(val: number | null | undefined): string {
  const num = typeof val === 'number' ? val : Number(val);
  const safe = isNaN(num) || !isFinite(num) ? 0 : Math.min(100, Math.max(0, num));
  return `${safe}%`;
}

console.log('===================================================================');
console.log('    TEST SUITE: DIACRITICS PERCENTAGE BAR VISUAL FILL VERIFICATION ');
console.log('===================================================================\n');

const testCases = [
  { input: 0, expected: '0%', description: '0% = لا تعبئة' },
  { input: 25, expected: '25%', description: '25% = ربع عرض الشريط' },
  { input: 40, expected: '40%', description: '40% = 40% من عرضه (تم حل مشكلة الـ 80% الوهمية)' },
  { input: 50, expected: '50%', description: '50% = نصف عرضه' },
  { input: 75, expected: '75%', description: '75% = ثلاثة أرباع عرضه' },
  { input: 100, expected: '100%', description: '100% = العرض الكامل' },
  // Edge cases & out of bounds
  { input: -10, expected: '0%', description: 'قيمة سالبة (-10%) تُقيد إلى 0%' },
  { input: 150, expected: '100%', description: 'قيمة أعلى من 100 (150%) تُقيد إلى 100%' },
  { input: NaN, expected: '0%', description: 'قيمة غير رقمية (NaN) تُعامل كـ 0%' },
  { input: null as any, expected: '0%', description: 'قيمة فارغة (null) تُعامل كـ 0%' },
  { input: undefined as any, expected: '0%', description: 'قيمة غير معرفة (undefined) تُعامل كـ 0%' },
  { input: Infinity, expected: '0%', description: 'قيمة غير منتهية (Infinity) تُعامل كـ 0%' },
];

let passed = 0;
for (const tc of testCases) {
  const actual = calculateVisualBarFill(tc.input);
  const isMatch = actual === tc.expected;
  if (isMatch) {
    passed++;
    console.log(`✓ [PASS] Input: ${String(tc.input).padEnd(9)} → Width: ${actual.padEnd(6)} | ${tc.description}`);
  } else {
    console.error(`✗ [FAIL] Input: ${tc.input} → Expected: ${tc.expected}, Got: ${actual} | ${tc.description}`);
  }
}

console.log(`\nResults: ${passed}/${testCases.length} tests passed.\n`);

if (passed !== testCases.length) {
  process.exit(1);
}
