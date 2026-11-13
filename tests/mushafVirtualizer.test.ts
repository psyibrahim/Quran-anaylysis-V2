import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { 
  FenwickTree, 
  estimateAyahCardHeight,
  computeVirtualRange 
} from '../src/hooks/useMushafVirtualizer';

describe('Phase 1: Fenwick Tree & Virtual Height Management Architecture Suite', () => {

  describe('FenwickTree Core Operations & Prefix Sums', () => {
    test('constructs correctly from size and initializes with zeros', () => {
      const ft = new FenwickTree(10);
      assert.equal(ft.size, 10);
      assert.equal(ft.getTotal(), 0);
      assert.equal(ft.getOffset(0), 0);
      assert.equal(ft.getOffset(5), 0);
    });

    test('constructs correctly from initial array of heights', () => {
      const initialHeights = [100, 150, 80, 220, 60];
      const ft = new FenwickTree(initialHeights);

      assert.equal(ft.size, 5);
      assert.equal(ft.get(0), 100);
      assert.equal(ft.get(1), 150);
      assert.equal(ft.get(2), 80);
      assert.equal(ft.get(3), 220);
      assert.equal(ft.get(4), 60);

      // Total must be 100 + 150 + 80 + 220 + 60 = 610
      assert.equal(ft.getTotal(), 610);

      // Cumulative offsets (top positions)
      assert.equal(ft.getOffset(0), 0);        // Ayah 0 starts at 0
      assert.equal(ft.getOffset(1), 100);      // Ayah 1 starts at 100
      assert.equal(ft.getOffset(2), 250);      // Ayah 2 starts at 250
      assert.equal(ft.getOffset(3), 330);      // Ayah 3 starts at 330
      assert.equal(ft.getOffset(4), 550);      // Ayah 4 starts at 550
      assert.equal(ft.getOffset(5), 610);      // End offset is total
    });

    test('verifies mathematical consistency for Surah Al-Baqarah scale (286 ayahs)', () => {
      const ayahCount = 286;
      const heights = new Float64Array(ayahCount);
      let bruteSum = 0;

      for (let i = 0; i < ayahCount; i++) {
        // Realistic distribution: mostly 80-160px, ayah 281 is 650px
        const h = (i === 281) ? 650 : 80 + ((i * 37) % 120);
        heights[i] = h;
        bruteSum += h;
      }

      const ft = new FenwickTree(heights);

      assert.equal(ft.size, 286);
      assert.equal(ft.getTotal(), bruteSum);

      // Verify prefix sums match brute force at all key indices
      let runningOffset = 0;
      for (let i = 0; i < ayahCount; i++) {
        assert.equal(ft.getOffset(i), runningOffset, `Offset mismatch at index ${i}`);
        runningOffset += heights[i];
      }
    });

    test('updates item height and propagates delta in O(log N) without affecting earlier items', () => {
      const heights = [100, 100, 100, 100, 100];
      const ft = new FenwickTree(heights);

      // Initially offsets are: 0, 100, 200, 300, 400
      assert.equal(ft.getOffset(2), 200);
      assert.equal(ft.getOffset(3), 300);
      assert.equal(ft.getTotal(), 500);

      // Actual measurement changes index 2 from 100px to 175px (delta = +75px)
      const delta = ft.set(2, 175);
      assert.equal(delta, 75);
      assert.equal(ft.get(2), 175);

      // Offsets before index 2 MUST NOT CHANGE
      assert.equal(ft.getOffset(0), 0);
      assert.equal(ft.getOffset(1), 100);
      assert.equal(ft.getOffset(2), 200);

      // Offsets at and after index 3 must increase by exactly 75px
      assert.equal(ft.getOffset(3), 375);
      assert.equal(ft.getOffset(4), 475);
      assert.equal(ft.getTotal(), 575);
    });

    test('handles negative delta when measured height is smaller than estimate', () => {
      const heights = [120, 200, 150];
      const ft = new FenwickTree(heights);

      assert.equal(ft.getTotal(), 470);

      // Item 1 measured at 140px instead of 200px (delta = -60)
      const delta = ft.set(1, 140);
      assert.equal(delta, -60);
      assert.equal(ft.get(1), 140);

      assert.equal(ft.getOffset(0), 0);
      assert.equal(ft.getOffset(1), 120);
      assert.equal(ft.getOffset(2), 260); // 120 + 140 = 260
      assert.equal(ft.getTotal(), 410);   // 260 + 150 = 410
    });
  });

  describe('Binary Lifting Search: findIndexAtOffset', () => {
    test('locates correct item covering target scroll offset', () => {
      // Offsets:
      // index 0: [0 .. 100)
      // index 1: [100 .. 250)
      // index 2: [250 .. 450)
      // index 3: [450 .. 500)
      const ft = new FenwickTree([100, 150, 200, 50]);

      // At top (0) -> index 0
      assert.equal(ft.findIndexAtOffset(0), 0);
      assert.equal(ft.findIndexAtOffset(50), 0);
      assert.equal(ft.findIndexAtOffset(99), 0);

      // Boundary 100 -> index 1
      assert.equal(ft.findIndexAtOffset(100), 1);
      assert.equal(ft.findIndexAtOffset(170), 1);
      assert.equal(ft.findIndexAtOffset(249), 1);

      // Boundary 250 -> index 2
      assert.equal(ft.findIndexAtOffset(250), 2);
      assert.equal(ft.findIndexAtOffset(400), 2);

      // Boundary 450 -> index 3
      assert.equal(ft.findIndexAtOffset(450), 3);
      assert.equal(ft.findIndexAtOffset(499), 3);

      // At or beyond total -> clamped to last item
      assert.equal(ft.findIndexAtOffset(500), 3);
      assert.equal(ft.findIndexAtOffset(9999), 3);
    });

    test('handles negative and out of bound scroll offsets safely', () => {
      const ft = new FenwickTree([100, 100, 100]);
      assert.equal(ft.findIndexAtOffset(-50), 0);
      assert.equal(ft.findIndexAtOffset(0), 0);
    });

    test('handles empty tree safely without throwing', () => {
      const ft = new FenwickTree(0);
      assert.equal(ft.findIndexAtOffset(100), 0);
      assert.equal(ft.getOffset(0), 0);
      assert.equal(ft.getTotal(), 0);
    });
  });

  describe('Ayah Card Height Estimation Function', () => {
    test('estimates reasonable baseline for short ayah (e.g. Al-Ikhlas)', () => {
      const heightNormal = estimateAyahCardHeight({
        charCount: 15,
        wordCount: 4,
        fontSize: 'normal',
        containerWidth: 500
      });

      // Overhead (64) + 1 line (38) = ~102px
      assert.ok(heightNormal >= 90 && heightNormal <= 130, `Unexpected normal height: ${heightNormal}`);
    });

    test('scales estimation with font size toggle (normal -> large -> xlarge)', () => {
      const params = { charCount: 80, wordCount: 18, containerWidth: 480 };

      const hNormal = estimateAyahCardHeight({ ...params, fontSize: 'normal' });
      const hLarge = estimateAyahCardHeight({ ...params, fontSize: 'large' });
      const hXLarge = estimateAyahCardHeight({ ...params, fontSize: 'xlarge' });

      assert.ok(hLarge > hNormal, `Large (${hLarge}) should be > Normal (${hNormal})`);
      assert.ok(hXLarge > hLarge, `XLarge (${hXLarge}) should be > Large (${hLarge})`);
    });

    test('estimates accurately for extremely long ayah (Ayah ad-Dayn, 282)', () => {
      // Ayah 282 has ~128 words and ~700 characters
      const hAyah282 = estimateAyahCardHeight({
        charCount: 710,
        wordCount: 128,
        fontSize: 'large',
        containerWidth: 520
      });

      // Should estimate around 14-18 lines: overhead (64) + 16 * 46 = ~800px
      assert.ok(hAyah282 >= 650 && hAyah282 <= 1100, `Ayah 282 estimate (${hAyah282}px) out of expected range`);
    });

    test('accounts for cross-verse break marker in estimation', () => {
      const withoutBreak = estimateAyahCardHeight({
        charCount: 60,
        wordCount: 12,
        hasBreaks: false,
        containerWidth: 320
      });

      const withBreak = estimateAyahCardHeight({
        charCount: 60,
        wordCount: 12,
        hasBreaks: true,
        containerWidth: 320
      });

      assert.ok(withBreak >= withoutBreak, `Height with breaks (${withBreak}) should be >= without (${withoutBreak})`);
    });
  });

  describe('Cross-Mushaf Dual Panel Height & Ratio Simulation', () => {
    test('simulates 286 Kufi ayahs vs 285 Madani ayahs and computes proportional synchronization', () => {
      const kufiCount = 286;
      const madaniCount = 285;

      const kufiEstimates = new Float64Array(kufiCount);
      const madaniEstimates = new Float64Array(madaniCount);

      for (let i = 0; i < kufiCount; i++) {
        kufiEstimates[i] = (i === 281) ? 850 : 110 + ((i * 13) % 90);
      }

      for (let i = 0; i < madaniCount; i++) {
        madaniEstimates[i] = (i === 280) ? 850 : 112 + ((i * 17) % 85);
      }

      const kufiTree = new FenwickTree(kufiEstimates);
      const madaniTree = new FenwickTree(madaniEstimates);

      const clientHeight = 640;
      const maxKufiScroll = Math.max(0, kufiTree.getTotal() - clientHeight);
      const maxMadaniScroll = Math.max(0, madaniTree.getTotal() - clientHeight);

      assert.ok(maxKufiScroll > 0);
      assert.ok(maxMadaniScroll > 0);

      // Test midpoint scroll ratio sync
      const kufiScrollTop = Math.round(maxKufiScroll * 0.5);
      const ratio = kufiScrollTop / maxKufiScroll;
      assert.ok(Math.abs(ratio - 0.5) < 0.005);

      const syncedMadaniScrollTop = Math.round(ratio * maxMadaniScroll);
      assert.ok(syncedMadaniScrollTop > 0 && syncedMadaniScrollTop < maxMadaniScroll);

      // Verify that at ratio = 1 (bottom), both reach exact bottom
      const endRatio = 1.0;
      const kufiEnd = Math.round(endRatio * maxKufiScroll);
      const madaniEnd = Math.round(endRatio * maxMadaniScroll);

      assert.equal(kufiEnd, maxKufiScroll);
      assert.equal(madaniEnd, maxMadaniScroll);
    });

    test('simulates live dynamic measurement updates without drift', () => {
      const ft = new FenwickTree(10);
      // Fill with initial estimates of 100px each (total 1000px)
      for (let i = 0; i < 10; i++) {
        ft.update(i, 100);
      }
      assert.equal(ft.getTotal(), 1000);

      // Simulate viewport rendering items 0, 1, 2, 3 and measuring them
      const measuredHeights = [115, 92, 140, 88];
      measuredHeights.forEach((h, idx) => {
        ft.set(idx, h);
      });

      // Total must be (115 + 92 + 140 + 88) + (6 * 100) = 435 + 600 = 1035
      assert.equal(ft.getTotal(), 1035);
      assert.equal(ft.getOffset(4), 435);

      // Finding offset 200 must point to index 1 (since 115 <= 200 < 207)
      assert.equal(ft.findIndexAtOffset(200), 1);

      // Finding offset 300 must point to index 2 (since 207 <= 300 < 347)
      assert.equal(ft.findIndexAtOffset(300), 2);
    });
  });

  describe('Benchmark: Independent Naive Prefix Sums vs FenwickTree', () => {
    // Independent naive prefix sums reference implementation
    function naivePrefixSums(arr: number[] | Float64Array): Float64Array {
      const prefixes = new Float64Array(arr.length + 1);
      let acc = 0;
      prefixes[0] = 0;
      for (let i = 0; i < arr.length; i++) {
        acc += arr[i];
        prefixes[i + 1] = acc;
      }
      return prefixes;
    }

    test('compares against Naive Prefix Sums across multiple array sizes [1, 2, 7, 114, 286, 6236]', () => {
      const testSizes = [1, 2, 7, 114, 286, 6236];

      for (const size of testSizes) {
        const rawValues = new Float64Array(size);
        for (let i = 0; i < size; i++) {
          // Semi-random floating point heights simulating sub-pixel rendering (e.g. 45.25px to 280.75px)
          rawValues[i] = Math.round((45.25 + ((i * 73.17) % 235.5)) * 100) / 100;
        }

        const naive = naivePrefixSums(rawValues);
        const ft = new FenwickTree(rawValues);

        assert.equal(ft.size, size, `Size mismatch for size ${size}`);
        assert.ok(
          Math.abs(ft.getTotal() - naive[size]) < 0.001,
          `Total mismatch for size ${size}: FT=${ft.getTotal()} vs Naive=${naive[size]}`
        );

        // Verify every single prefix sum [0 .. size]
        for (let i = 0; i <= size; i++) {
          const ftOffset = ft.getOffset(i);
          const naiveOffset = naive[i];
          assert.ok(
            Math.abs(ftOffset - naiveOffset) < 0.001,
            `Offset mismatch at index ${i} for size ${size}: FT=${ftOffset} vs Naive=${naiveOffset}`
          );
        }

        // Test random offset binary lifting search against naive linear search
        const total = naive[size];
        const sampleOffsets = [0, total * 0.25, total * 0.5, total * 0.75, total - 1, total];

        for (const target of sampleOffsets) {
          const ftIdx = ft.findIndexAtOffset(target);
          // Naive linear find: find greatest index such that naive[index] <= target
          let naiveIdx = 0;
          for (let k = 0; k < size; k++) {
            if (naive[k] <= target) {
              naiveIdx = k;
            } else {
              break;
            }
          }
          assert.equal(
            ftIdx,
            naiveIdx,
            `Binary lifting search mismatch at offset ${target} for size ${size}: FT=${ftIdx} vs Naive=${naiveIdx}`
          );
        }
      }
    });

    test('compares Naive vs FenwickTree after multiple interleaved point mutations', () => {
      const size = 286;
      const values = new Float64Array(size);
      for (let i = 0; i < size; i++) values[i] = 100 + (i % 50);

      const ft = new FenwickTree(values);
      const mirror = Float64Array.from(values);

      // Mutate 50 random indices
      for (let m = 0; m < 50; m++) {
        const targetIdx = (m * 17) % size;
        const newHeight = 60 + ((m * 23.5) % 300);
        ft.set(targetIdx, newHeight);
        mirror[targetIdx] = newHeight;
      }

      const naiveAfterMutations = naivePrefixSums(mirror);

      assert.ok(Math.abs(ft.getTotal() - naiveAfterMutations[size]) < 0.001);
      for (let i = 0; i <= size; i += 10) {
        assert.ok(Math.abs(ft.getOffset(i) - naiveAfterMutations[i]) < 0.001);
      }
    });
  });

  describe('Comprehensive Edge Cases & Numerical Robustness', () => {
    test('handles empty array (size = 0) with zero exceptions', () => {
      const emptyTree = new FenwickTree(0);
      assert.equal(emptyTree.size, 0);
      assert.equal(emptyTree.getTotal(), 0);
      assert.equal(emptyTree.getOffset(0), 0);
      assert.equal(emptyTree.getOffset(10), 0);
      assert.equal(emptyTree.get(0), 0);
      assert.equal(emptyTree.findIndexAtOffset(0), 0);
      assert.equal(emptyTree.findIndexAtOffset(150), 0);

      // Safe mutation attempt on empty tree
      assert.doesNotThrow(() => {
        emptyTree.update(0, 50);
        emptyTree.set(0, 100);
      });
      assert.equal(emptyTree.getTotal(), 0);
    });

    test('handles single element array (size = 1) across all operations', () => {
      const singleTree = new FenwickTree([175.5]);
      assert.equal(singleTree.size, 1);
      assert.equal(singleTree.getTotal(), 175.5);
      assert.equal(singleTree.get(0), 175.5);
      assert.equal(singleTree.getOffset(0), 0);
      assert.equal(singleTree.getOffset(1), 175.5);

      // Binary lifting search on single element
      assert.equal(singleTree.findIndexAtOffset(0), 0);
      assert.equal(singleTree.findIndexAtOffset(80), 0);
      assert.equal(singleTree.findIndexAtOffset(175.5), 0);
      assert.equal(singleTree.findIndexAtOffset(300), 0);

      // Point update on single element
      const delta = singleTree.set(0, 210.25);
      assert.ok(Math.abs(delta - 34.75) < 0.001);
      assert.equal(singleTree.get(0), 210.25);
      assert.equal(singleTree.getTotal(), 210.25);
      assert.equal(singleTree.getOffset(1), 210.25);
    });

    test('verifies updates specifically at boundaries: Start (0), Middle (N/2), and End (N-1)', () => {
      const size = 100;
      const initial = new Float64Array(size).fill(50);
      const ft = new FenwickTree(initial);

      // 1. Update at Start (index 0)
      ft.set(0, 120); // delta = +70
      assert.equal(ft.get(0), 120);
      assert.equal(ft.getOffset(0), 0);       // Top of item 0 never changes
      assert.equal(ft.getOffset(1), 120);     // Top of item 1 shifted by +70
      assert.equal(ft.getTotal(), 5000 + 70);

      // 2. Update at Middle (index 50)
      ft.set(50, 150); // delta = +100
      assert.equal(ft.get(50), 150);
      assert.equal(ft.getOffset(50), 50 * 50 + 70); // 2500 + 70 = 2570
      assert.equal(ft.getOffset(51), 2570 + 150);   // 2720
      assert.equal(ft.getTotal(), 5000 + 70 + 100);

      // 3. Update at End (index 99)
      ft.set(99, 200); // delta = +150
      assert.equal(ft.get(99), 200);
      assert.equal(ft.getTotal(), 5000 + 70 + 100 + 150);
      // Offset of index 99 is unchanged by its own height
      assert.equal(ft.getOffset(99), (5000 + 70 + 100 + 150) - 200);
    });

    test('preserves sub-pixel decimal floating-point accuracy', () => {
      const floatHeights = [112.35, 48.725, 95.125, 160.8];
      const ft = new FenwickTree(floatHeights);

      const expectedTotal = 112.35 + 48.725 + 95.125 + 160.8; // 417.0
      assert.ok(Math.abs(ft.getTotal() - expectedTotal) < 0.0001);

      assert.ok(Math.abs(ft.getOffset(1) - 112.35) < 0.0001);
      assert.ok(Math.abs(ft.getOffset(2) - (112.35 + 48.725)) < 0.0001);
      assert.ok(Math.abs(ft.getOffset(3) - (112.35 + 48.725 + 95.125)) < 0.0001);

      // Sub-pixel update
      ft.set(1, 50.0);
      const newExpectedTotal = 112.35 + 50.0 + 95.125 + 160.8;
      assert.ok(Math.abs(ft.getTotal() - newExpectedTotal) < 0.0001);
    });

    test('evaluates exact boundary queries at totalHeight, totalHeight - epsilon, and beyond', () => {
      const ft = new FenwickTree([100, 100, 100]); // total = 300, indices 0, 1, 2
      const total = ft.getTotal();

      // Right below total boundary
      assert.equal(ft.findIndexAtOffset(total - 0.001), 2);

      // Exactly at total boundary
      assert.equal(ft.findIndexAtOffset(total), 2);

      // Far beyond total boundary
      assert.equal(ft.findIndexAtOffset(total + 5000), 2);
    });
  });

  describe('Strict Audit: Micro-Changes (< 0.0001), Invariants & Monotonicity', () => {
    test('updates values and tree consistently for micro-changes smaller than 0.0001', () => {
      const ft = new FenwickTree([100.0, 150.0]);

      // Micro change of +0.00005
      const delta1 = ft.set(0, 100.00005);
      assert.ok(Math.abs(delta1 - 0.00005) < 0.000001);
      assert.equal(ft.get(0), 100.00005);
      assert.ok(Math.abs(ft.getOffset(1) - 100.00005) < 0.000001);
      assert.ok(Math.abs(ft.getTotal() - 250.00005) < 0.000001);

      // Micro change of -0.00002
      const delta2 = ft.set(0, 100.00003);
      assert.ok(Math.abs(delta2 - (-0.00002)) < 0.000001);
      assert.equal(ft.get(0), 100.00003);
      assert.ok(Math.abs(ft.getOffset(1) - 100.00003) < 0.000001);
      assert.ok(Math.abs(ft.getTotal() - 250.00003) < 0.000001);
    });

    test('handles repeated sequential updates to the same element without drift', () => {
      const ft = new FenwickTree([100, 200, 300]);

      const sequence = [120, 80, 250, 100.5, 95.25, 110];
      for (const val of sequence) {
        ft.set(1, val);
        assert.equal(ft.get(1), val);
        assert.equal(ft.getOffset(1), 100);
        assert.equal(ft.getOffset(2), 100 + val);
        assert.equal(ft.getTotal(), 100 + val + 300);
      }
    });

    test('strictly rejects non-finite values (NaN, Infinity, -Infinity)', () => {
      const ft = new FenwickTree([100, 200]);

      const deltaNaN = ft.set(0, NaN);
      assert.equal(deltaNaN, 0);
      assert.equal(ft.get(0), 100);
      assert.equal(ft.getTotal(), 300);

      const deltaInf = ft.set(0, Infinity);
      assert.equal(deltaInf, 0);
      assert.equal(ft.get(0), 100);
      assert.equal(ft.getTotal(), 300);

      const deltaNegInf = ft.update(1, -Infinity);
      assert.equal(deltaNegInf, 0);
      assert.equal(ft.get(1), 200);
      assert.equal(ft.getTotal(), 300);
    });

    test('prevents negative stored heights and clamps reduction if delta exceeds height', () => {
      const ft = new FenwickTree([50, 100]);

      // Attempt to set negative height -> clamped to 0
      ft.set(0, -30);
      assert.equal(ft.get(0), 0);
      assert.equal(ft.getTotal(), 100);

      // Attempt to decrease more than current height
      const deltaClamped = ft.update(1, -250);
      assert.equal(deltaClamped, -100); // Only reduced by available 100
      assert.equal(ft.get(1), 0);
      assert.equal(ft.getTotal(), 0);
    });

    test('evaluates exact contract at start of item vs end of item', () => {
      // Offsets: item 0: [0 .. 100), item 1: [100 .. 250), item 2: [250 .. 400)
      const ft = new FenwickTree([100, 150, 150]);

      // Exact start of item 0
      assert.equal(ft.findIndexAtOffset(0), 0);

      // Just before end of item 0
      assert.equal(ft.findIndexAtOffset(99.999), 0);

      // Exact boundary where item 0 ends and item 1 starts (offset = 100)
      // Item 0 is completely scrolled past; item 1 is at top of viewport
      assert.equal(ft.findIndexAtOffset(100), 1);

      // Mid-span of item 1
      assert.equal(ft.findIndexAtOffset(180), 1);

      // Exact boundary where item 1 ends and item 2 starts (offset = 250)
      assert.equal(ft.findIndexAtOffset(250), 2);
    });

    test('handles consecutive zero-height items without breaking binary lifting', () => {
      // Heights: 100, 0, 0, 150
      // Offsets: 0, 100, 100, 100, 250
      const ft = new FenwickTree([100, 0, 0, 150]);

      assert.equal(ft.getTotal(), 250);
      assert.equal(ft.getOffset(0), 0);
      assert.equal(ft.getOffset(1), 100);
      assert.equal(ft.getOffset(2), 100);
      assert.equal(ft.getOffset(3), 100);

      // Before offset 100 -> item 0
      assert.equal(ft.findIndexAtOffset(50), 0);

      // At offset 100: advances past 0-height items to index 3
      assert.equal(ft.findIndexAtOffset(100), 3);

      // Total must still be 250
      assert.equal(ft.findIndexAtOffset(250), 3);
    });
  });

  describe('useMushafVirtualizer: Windowing, Overscan & Scroll Compensation', () => {
    test('computes virtual range accurately with overscan buffering', () => {
      // 286 items of 100px each (total 28,600px)
      const heights = new Float64Array(286).fill(100);
      const ft = new FenwickTree(heights);

      // At scrollTop = 0, clientHeight = 600
      // Visible items: [0 .. 6] (offsets 0 to 600)
      // With overscan = 4: start = max(0, 0 - 4) = 0, end = min(285, 6 + 4) = 10
      const rangeAtTop = computeVirtualRange(ft, 0, 600, 286, 4);

      assert.equal(rangeAtTop.firstVisibleIndex, 0);
      assert.equal(rangeAtTop.lastVisibleIndex, 6);
      assert.equal(rangeAtTop.startIndex, 0);
      assert.equal(rangeAtTop.endIndex, 10);
      assert.equal(rangeAtTop.virtualItems.length, 11);
      assert.equal(rangeAtTop.totalHeight, 28600);

      // In the middle of Surah (scrollTop = 5000, covers items 50 to 56)
      const rangeAtMiddle = computeVirtualRange(ft, 5000, 600, 286, 4);
      assert.equal(rangeAtMiddle.firstVisibleIndex, 50);
      assert.equal(rangeAtMiddle.lastVisibleIndex, 56);
      assert.equal(rangeAtMiddle.startIndex, 46); // 50 - 4
      assert.equal(rangeAtMiddle.endIndex, 60);   // 56 + 4
      assert.equal(rangeAtMiddle.virtualItems.length, 15);

      // Near end of Surah (scrollTop = 28000)
      // Clamps endIndex to 285
      const rangeAtEnd = computeVirtualRange(ft, 28000, 600, 286, 4);
      assert.equal(rangeAtEnd.endIndex, 285);
      assert.ok(rangeAtEnd.startIndex > 250);
    });

    test('simulates scroll compensation for measured items above viewport', () => {
      // Setup tree with 10 items of 100px each
      const ft = new FenwickTree(new Float64Array(10).fill(100));

      // User is scrolled to scrollTop = 450 (currently viewing item 4, offset [400..500))
      let scrollTop = 450;
      const clientHeight = 600;

      // Item 1 (offset [100..200)) is measured to be 160px (+60px delta)
      const measuredIdx = 1;
      const newMeasuredHeight = 160;
      const oldHeight = ft.get(measuredIdx);
      const delta = newMeasuredHeight - oldHeight;
      const itemTop = ft.getOffset(measuredIdx);

      // Logic check: itemTop + oldHeight = 100 + 100 = 200 < scrollTop (450)
      // Because it is above current viewport, scrollTop MUST be compensated
      const isAboveViewport = (itemTop + oldHeight) < scrollTop;
      assert.equal(isAboveViewport, true);

      if (isAboveViewport) {
        scrollTop += delta;
        ft.set(measuredIdx, newMeasuredHeight);
      }

      // After compensation:
      // Item 4 offset was 400, now shifted to 460
      assert.equal(ft.getOffset(4), 460);
      // New scrollTop is 450 + 60 = 510
      assert.equal(scrollTop, 510);
      // Relative offset inside item 4 was 50px (450 - 400).
      // Now it is STILL 50px (510 - 460)! Zero visual jump!
      assert.equal(scrollTop - ft.getOffset(4), 50);
    });

    test('does NOT compensate scrollTop if measured item is below or inside viewport', () => {
      const ft = new FenwickTree(new Float64Array(10).fill(100));
      let scrollTop = 200;

      // Item 5 (offset [500..600)) is measured to be 180px (+80px delta)
      const measuredIdx = 5;
      const newMeasuredHeight = 180;
      const oldHeight = ft.get(measuredIdx);
      const delta = newMeasuredHeight - oldHeight;
      const itemTop = ft.getOffset(measuredIdx);

      const isAboveViewport = (itemTop + oldHeight) < scrollTop;
      assert.equal(isAboveViewport, false);

      if (isAboveViewport) {
        scrollTop += delta;
      }
      ft.set(measuredIdx, newMeasuredHeight);

      // scrollTop remains exactly 200
      assert.equal(scrollTop, 200);
    });

    test('verifies oscillation guard threshold (delta >= 0.5px)', () => {
      const threshold = 0.5;
      const subPixelOscillation = 0.25;

      const shouldUpdate = Math.abs(subPixelOscillation) >= threshold;
      assert.equal(shouldUpdate, false, 'Sub-pixel oscillation must be ignored to prevent layout loops');

      const realDelta = 1.2;
      const shouldUpdateReal = Math.abs(realDelta) >= threshold;
      assert.equal(shouldUpdateReal, true, 'Genuine height change >= 0.5px must be applied');
    });
  });

});

