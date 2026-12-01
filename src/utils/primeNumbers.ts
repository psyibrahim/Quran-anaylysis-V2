/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure mathematical module for prime number testing, Sieve of Eratosthenes generation,
 * and extracting prime-indexed positions from Quranic positional sequences.
 */

const SIEVE_CACHE_MAX_LIMIT = 450_000;
let cachedSieveLimit = -1;
let cachedSieveMask: Uint8Array = new Uint8Array(0);

/**
 * Tests whether an integer is a prime number.
 * Returns false for non-integers, negative numbers, 0, and 1.
 */
export function isPrime(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) {
    return false;
  }
  if (n <= 3) {
    return true;
  }
  if (n % 2 === 0 || n % 3 === 0) {
    return false;
  }
  // If we already have a sieve mask covering n, return in O(1)
  if (n <= cachedSieveLimit) {
    return cachedSieveMask[n] === 1;
  }
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) {
      return false;
    }
  }
  return true;
}

/**
 * Internal helper that computes and caches the Sieve of Eratosthenes mask up to
 * `SIEVE_CACHE_MAX_LIMIT` for read-only internal consumers without extra copies.
 */
function ensurePrimeSieveMask(safeLimit: number): Uint8Array {
  if (safeLimit < 2) {
    return new Uint8Array(Math.max(0, safeLimit + 1));
  }

  if (safeLimit <= cachedSieveLimit) {
    return cachedSieveMask;
  }

  const computeLimit = safeLimit;
  const mask = new Uint8Array(computeLimit + 1);
  mask.fill(1, 2);

  for (let i = 2; i * i <= computeLimit; i++) {
    if (mask[i] === 1) {
      for (let j = i * i; j <= computeLimit; j += i) {
        mask[j] = 0;
      }
    }
  }

  if (computeLimit <= SIEVE_CACHE_MAX_LIMIT) {
    cachedSieveLimit = computeLimit;
    cachedSieveMask = mask;
  }

  return mask;
}

/**
 * Pre-warms the internal prime sieve cache up to `limit` without allocating a caller copy.
 */
export function warmPrimeSieveUpTo(limit: number): void {
  const safeLimit = Math.floor(limit);
  if (safeLimit >= 2 && safeLimit <= SIEVE_CACHE_MAX_LIMIT && safeLimit > cachedSieveLimit) {
    ensurePrimeSieveMask(safeLimit);
  }
}

/**
 * Builds (or reuses a cached) Sieve of Eratosthenes primality mask of size `limit + 1`
 * where `mask[i] === 1` iff `i` is prime.
 * Always returns an independent Uint8Array so caller mutations cannot corrupt the sieve cache.
 */
export function getPrimeMaskUpTo(limit: number): Uint8Array {
  const safeLimit = Math.floor(limit);
  if (safeLimit < 2) {
    return new Uint8Array(Math.max(0, safeLimit + 1));
  }

  const mask = ensurePrimeSieveMask(safeLimit);
  if (safeLimit <= SIEVE_CACHE_MAX_LIMIT) {
    return mask.slice(0, safeLimit + 1);
  }
  return mask;
}

/**
 * Generates all prime numbers within the inclusive integer range [min, max]
 * using the Sieve of Eratosthenes.
 */
export function generatePrimesInRange(min: number, max: number): number[] {
  const safeMax = Math.floor(max);
  const safeMin = Math.max(2, Math.ceil(min));
  if (safeMax < 2 || safeMin > safeMax) {
    return [];
  }

  const mask = ensurePrimeSieveMask(safeMax);
  const primes: number[] = [];
  for (let n = safeMin; n <= safeMax; n++) {
    if (mask[n] === 1) {
      primes.push(n);
    }
  }
  return primes;
}

/**
 * Extracts all prime 1-based positions within a sequence bounded by [minPosition, maxPosition].
 */
export function extractPrimePositions(maxPosition: number, minPosition: number = 1): number[] {
  return generatePrimesInRange(Math.max(1, minPosition), maxPosition);
}

/**
 * Counts how many prime positions lie inside [minPosition, maxPosition].
 */
export function countPrimesInRange(minPosition: number, maxPosition: number): number {
  const safeMax = Math.floor(maxPosition);
  const safeMin = Math.max(2, Math.ceil(minPosition));
  if (safeMax < 2 || safeMin > safeMax) {
    return 0;
  }
  const mask = ensurePrimeSieveMask(safeMax);
  let count = 0;
  for (let n = safeMin; n <= safeMax; n++) {
    if (mask[n] === 1) {
      count++;
    }
  }
  return count;
}

/**
 * Extracts elements from an ordered sequence whose 1-based position (or selector-provided position)
 * is a prime number, without copying underlying domain objects.
 */
export function filterSequenceByPrimePosition<T>(
  items: readonly T[],
  getPosition: (item: T, arrayIndex: number) => number = (_item, idx) => idx + 1
): T[] {
  if (items.length === 0) return [];
  let maxPos = 0;
  for (let i = 0; i < items.length; i++) {
    const p = getPosition(items[i], i);
    if (p > maxPos) maxPos = p;
  }
  if (maxPos < 2) return [];
  const mask = ensurePrimeSieveMask(maxPos);
  const result: T[] = [];
  for (let i = 0; i < items.length; i++) {
    const p = getPosition(items[i], i);
    if (Number.isInteger(p) && p >= 2 && mask[p] === 1) {
      result.push(items[i]);
    }
  }
  return result;
}
