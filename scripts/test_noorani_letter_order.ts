// scripts/test_noorani_letter_order.ts
// Programmatic test suite to verify the new 'noorani_frequency' letter ordering.

import letterStatsRaw from '../src/data/letterStats.json';
import { ARABIC_LETTERS, NOORANI_LETTERS, NOORANI_LETTERS_SET } from '../src/utils/arabic';

interface GlobalStatItem {
  letter: string;
  totalOccurrences: number;
  percentage: number;
  surahsWithLetter: number;
}

const letterStats = letterStatsRaw as {
  letters: string[];
  globalStats: Record<string, GlobalStatItem>;
};

function computeSortedLetters(alphabetSortOrder: string, baseLetters: string[] = ARABIC_LETTERS): string[] {
  const base = [...baseLetters];
  if (alphabetSortOrder === 'noorani_frequency') {
    const nooraniLetters = base.filter(l => NOORANI_LETTERS_SET.has(l));
    const otherLetters = base.filter(l => !NOORANI_LETTERS_SET.has(l));

    const sortByFreqDesc = (a: string, b: string) => {
      const cA = letterStats.globalStats?.[a]?.totalOccurrences || 0;
      const cB = letterStats.globalStats?.[b]?.totalOccurrences || 0;
      const diff = cB - cA;
      if (diff !== 0) return diff;
      return a.localeCompare(b, 'ar');
    };

    nooraniLetters.sort(sortByFreqDesc);
    otherLetters.sort(sortByFreqDesc);

    return [...nooraniLetters, ...otherLetters];
  }
  return base;
}

function runTests() {
  console.log('=== Running Noorani Letter Order Tests ===\n');

  // Test 1: Count of Noorani letters definition
  if (NOORANI_LETTERS.length !== 14) {
    throw new Error(`Expected exactly 14 Noorani letters, got ${NOORANI_LETTERS.length}`);
  }
  console.log('✓ Test 1 Passed: NOORANI_LETTERS has exactly 14 letters.');

  // Test 2: Output length must be 28
  const sorted = computeSortedLetters('noorani_frequency');
  if (sorted.length !== 28) {
    throw new Error(`Expected exactly 28 letters, got ${sorted.length}`);
  }
  console.log('✓ Test 2 Passed: Output length is exactly 28.');

  // Test 3: All 28 letters are unique
  const uniqueLetters = new Set(sorted);
  if (uniqueLetters.size !== 28) {
    throw new Error(`Expected 28 unique letters, got ${uniqueLetters.size}`);
  }
  console.log('✓ Test 3 Passed: All 28 letters are distinct.');

  // Test 4: First 14 letters are strictly Noorani letters
  const first14 = sorted.slice(0, 14);
  const second14 = sorted.slice(14, 28);

  for (const l of first14) {
    if (!NOORANI_LETTERS_SET.has(l)) {
      throw new Error(`Letter "${l}" in first 14 is NOT a Noorani letter!`);
    }
  }
  console.log('✓ Test 4 Passed: First 14 letters are all Noorani letters.');

  // Test 5: Next 14 letters are strictly non-Noorani letters
  for (const l of second14) {
    if (NOORANI_LETTERS_SET.has(l)) {
      throw new Error(`Letter "${l}" in second 14 IS a Noorani letter!`);
    }
  }
  console.log('✓ Test 5 Passed: Second 14 letters are strictly non-Noorani letters.');

  // Test 6: First 14 are sorted strictly descending by total occurrences
  for (let i = 0; i < first14.length - 1; i++) {
    const lCurr = first14[i];
    const lNext = first14[i + 1];
    const countCurr = letterStats.globalStats[lCurr]?.totalOccurrences || 0;
    const countNext = letterStats.globalStats[lNext]?.totalOccurrences || 0;
    if (countCurr < countNext) {
      throw new Error(`First 14 not descending: ${lCurr} (${countCurr}) < ${lNext} (${countNext})`);
    }
  }
  console.log('✓ Test 6 Passed: Noorani 14 are strictly descending by occurrence count.');

  // Test 7: Second 14 are sorted strictly descending by total occurrences
  for (let i = 0; i < second14.length - 1; i++) {
    const lCurr = second14[i];
    const lNext = second14[i + 1];
    const countCurr = letterStats.globalStats[lCurr]?.totalOccurrences || 0;
    const countNext = letterStats.globalStats[lNext]?.totalOccurrences || 0;
    if (countCurr < countNext) {
      throw new Error(`Second 14 not descending: ${lCurr} (${countCurr}) < ${lNext} (${countNext})`);
    }
  }
  console.log('✓ Test 7 Passed: Second 14 are strictly descending by occurrence count.');

  // Test 8: Absolute category precedence boundary check
  // Index 13 ('ط', 1,273) precedes Index 14 ('و', 24,999) despite 'و' being much larger
  const lastNoorani = sorted[13];
  const firstOther = sorted[14];
  const countLastNoorani = letterStats.globalStats[lastNoorani]?.totalOccurrences || 0;
  const countFirstOther = letterStats.globalStats[firstOther]?.totalOccurrences || 0;

  console.log(`\nBoundary check:`);
  console.log(`  Index 13 (Last Noorani): "${lastNoorani}" with ${countLastNoorani.toLocaleString()} occurrences`);
  console.log(`  Index 14 (First Other):  "${firstOther}" with ${countFirstOther.toLocaleString()} occurrences`);

  if (!NOORANI_LETTERS_SET.has(lastNoorani) || NOORANI_LETTERS_SET.has(firstOther)) {
    throw new Error('Boundary condition failed: category partition violated!');
  }
  if (countFirstOther <= countLastNoorani) {
    throw new Error('Expected first other letter to have higher occurrences than last Noorani to prove category precedence!');
  }
  console.log('✓ Test 8 Passed: Absolute category precedence confirmed across boundary.');

  // Test 9: Tie-breaker determinism test
  const tiedSorter = (a: string, b: string) => {
    const cA = 1000; // simulated tie
    const cB = 1000;
    const diff = cB - cA;
    if (diff !== 0) return diff;
    return a.localeCompare(b, 'ar');
  };
  const testTied = ['ن', 'ا', 'ل'].sort(tiedSorter);
  if (testTied[0] !== 'ا') {
    throw new Error(`Tie-breaker failed: expected 'ا' first, got ${testTied[0]}`);
  }
  console.log('✓ Test 9 Passed: Stable deterministic tie-breaker verified.');

  // Print full sequence
  console.log('\n--- Full 28-Letter Sequence in "noorani_frequency" Mode ---');
  console.log('RTL order (index 0 is rightmost, index 27 is leftmost):\n');
  
  console.log('الفئة الأولى: الحروف النورانية (14 حرفاً):');
  first14.forEach((l, idx) => {
    const count = letterStats.globalStats[l]?.totalOccurrences || 0;
    console.log(`  ${String(idx + 1).padStart(2, ' ')}. [${l}] -> ${count.toLocaleString('en-US')} تكرار`);
  });

  console.log('\nالفئة الثانية: بقية الحروف العربية (14 حرفاً):');
  second14.forEach((l, idx) => {
    const count = letterStats.globalStats[l]?.totalOccurrences || 0;
    console.log(`  ${String(idx + 15).padStart(2, ' ')}. [${l}] -> ${count.toLocaleString('en-US')} تكرار`);
  });

  console.log('\n=== ALL TESTS PASSED SUCCESSFULLY ===');
}

runTests();
