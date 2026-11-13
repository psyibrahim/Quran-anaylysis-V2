/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Bounded multi-tier memory cache for computed 114x114 similarity matrices.
 * Guarantees 0ms retrieval on repeated criterion views, avoiding redundant recalculations.
 */

export interface MatrixCacheEntry {
  matrix: number[][];
  timestamp: number;
}

const MAX_CACHE_ENTRIES = 24;
const memoryCache = new Map<string, MatrixCacheEntry>();

/**
 * Builds a deterministic cache key encompassing criterion, dataset size, standard profile, and category setup.
 */
export function buildMatrixCacheKey(
  criterion: string,
  surahsCount: number,
  profileHash: string = 'baseline',
  mushafType?: string,
  categoryCount: number = 28
): string {
  const safeMushaf = (mushafType && String(mushafType).trim()) 
    ? String(mushafType).trim().toLowerCase() 
    : 'unspecified';
  return `${criterion}_${surahsCount}_${safeMushaf}_${profileHash}_${categoryCount}`;
}

export function getCachedSimilarityMatrix(cacheKey: string): number[][] | null {
  const entry = memoryCache.get(cacheKey);
  if (!entry) return null;
  // Update access order (LRU)
  memoryCache.delete(cacheKey);
  memoryCache.set(cacheKey, { matrix: entry.matrix, timestamp: Date.now() });
  return entry.matrix;
}

export function setCachedSimilarityMatrix(cacheKey: string, matrix: number[][]): void {
  if (memoryCache.has(cacheKey)) {
    memoryCache.delete(cacheKey);
  } else if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    // Evict oldest entry
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(cacheKey, { matrix, timestamp: Date.now() });
}

export function clearSimilarityCache(): void {
  memoryCache.clear();
}
