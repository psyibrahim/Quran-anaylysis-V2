import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';

/**
 * FenwickTree (Binary Indexed Tree)
 * Implements O(log N) prefix sums and point updates, plus O(log N) binary lifting
 * for instantaneous lookup of visible items based on scroll offset.
 */
export class FenwickTree {
  public readonly size: number;
  private readonly tree: Float64Array;
  private readonly values: Float64Array;

  constructor(sizeOrValues: number | number[] | Float64Array) {
    if (typeof sizeOrValues === 'number') {
      this.size = Math.max(0, sizeOrValues);
      this.tree = new Float64Array(this.size + 1);
      this.values = new Float64Array(this.size);
    } else {
      this.size = sizeOrValues.length;
      this.tree = new Float64Array(this.size + 1);
      this.values = new Float64Array(this.size);
      this.initializeWithValues(sizeOrValues);
    }
  }

  private initializeWithValues(vals: number[] | Float64Array): void {
    for (let i = 0; i < this.size; i++) {
      this.values[i] = vals[i];
      this.tree[i + 1] = vals[i];
    }
    // O(N) linear construction of Fenwick Tree
    for (let i = 1; i <= this.size; i++) {
      const parent = i + (i & -i);
      if (parent <= this.size) {
        this.tree[parent] += this.tree[i];
      }
    }
  }

  /**
   * Point update: add delta to item at 0-based index.
   * - Rejects non-finite values (NaN, Infinity).
   * - Prevents negative stored heights (clamps delta if needed to preserve height >= 0).
   * - Preserves monotonic prefix sum invariants required for Binary Lifting.
   */
  public update(index: number, delta: number): number {
    if (index < 0 || index >= this.size || !Number.isFinite(delta) || delta === 0) return 0;

    let effectiveDelta = delta;
    // Invariant: stored height cannot become negative
    if (this.values[index] + delta < 0) {
      effectiveDelta = -this.values[index];
      if (effectiveDelta === 0) return 0;
    }

    this.values[index] += effectiveDelta;
    for (let i = index + 1; i <= this.size; i += i & -i) {
      this.tree[i] += effectiveDelta;
    }
    return effectiveDelta;
  }

  /**
   * Set specific value for item at 0-based index.
   * - Clamps newValue >= 0 (Quranic card heights cannot be negative).
   * - Rejects non-finite values (NaN, Infinity).
   * - Updates both values and tree synchronously on ANY non-zero delta,
   *   eliminating desynchronization even for micro-adjustments (< 0.0001).
   */
  public set(index: number, newValue: number): number {
    if (index < 0 || index >= this.size || !Number.isFinite(newValue)) return 0;
    const safeValue = Math.max(0, newValue);
    const delta = safeValue - this.values[index];
    if (delta !== 0) {
      return this.update(index, delta);
    }
    return 0;
  }

  /**
   * Returns value of item at 0-based index
   */
  public get(index: number): number {
    if (index < 0 || index >= this.size) return 0;
    return this.values[index];
  }

  /**
   * Cumulative sum of elements in range [0 .. index - 1].
   * Represents the exact top offset (y-position) of item `index`.
   * For index = 0, returns 0.
   */
  public getOffset(index: number): number {
    if (index <= 0) return 0;
    const clamped = Math.min(index, this.size);
    let sum = 0;
    for (let i = clamped; i > 0; i -= i & -i) {
      sum += this.tree[i];
    }
    return sum;
  }

  /**
   * Total sum of all items in the tree
   */
  public getTotal(): number {
    return this.getOffset(this.size);
  }

  /**
   * Binary lifting to find the 0-based index whose prefix sum covers `targetOffset`.
   * Contract and Boundary Semantics:
   * 1. targetOffset <= 0 -> returns 0 (top of first item).
   * 2. targetOffset >= totalHeight -> returns size - 1 (last item).
   * 3. Exact start of item i (getOffset(i)) -> returns i.
   * 4. Offset between getOffset(i) and getOffset(i) + height(i) -> returns i.
   * 5. Boundary between item i and i+1: when targetOffset == getOffset(i+1),
   *    item i has scrolled completely out of view, so it returns i+1 (the topmost visible item).
   * 6. Consecutive zero-height items: advances to the last zero-height item sharing that offset.
   * Runs in strictly O(log N) operations with zero memory allocation.
   */
  public findIndexAtOffset(targetOffset: number): number {
    if (this.size === 0 || targetOffset <= 0) return 0;
    const total = this.getTotal();
    if (targetOffset >= total) return Math.max(0, this.size - 1);

    let idx = 0;
    let accumulated = 0;

    // Largest power of 2 <= size
    let mask = 1;
    while ((mask << 1) <= this.size) {
      mask <<= 1;
    }

    for (let step = mask; step > 0; step >>= 1) {
      const nextIdx = idx + step;
      if (nextIdx <= this.size && accumulated + this.tree[nextIdx] <= targetOffset) {
        idx = nextIdx;
        accumulated += this.tree[nextIdx];
      }
    }

    return Math.min(idx, this.size - 1);
  }
}

/**
 * Heuristic calculator for Ayah card height before rendering.
 * Combines structural card overhead, container width, character length,
 * and font metrics.
 */
export interface CardEstimationParams {
  charCount: number;
  wordCount: number;
  hasBreaks?: boolean;
  fontSize?: 'normal' | 'large' | 'xlarge';
  containerWidth?: number;
}

export function estimateAyahCardHeight({
  charCount,
  wordCount,
  hasBreaks = false,
  fontSize = 'large',
  containerWidth = 520
}: CardEstimationParams): number {
  // Base fixed card padding, margins and header line
  const baseCardOverhead = 64; // p-3 (24px) + margin/space (10px) + header row (30px)

  // Typography line metrics in px
  const lineHeights: Record<'normal' | 'large' | 'xlarge', number> = {
    normal: 38,
    large: 46,
    xlarge: 56
  };
  const lineHeight = lineHeights[fontSize] || 46;

  // Approximate character width in Arabic font (scaled by size)
  const avgCharWidths: Record<'normal' | 'large' | 'xlarge', number> = {
    normal: 8.5,
    large: 10.2,
    xlarge: 12.0
  };
  const avgCharWidth = avgCharWidths[fontSize] || 10.2;

  // Effective text container width (excluding internal card padding)
  const effectiveWidth = Math.max(260, containerWidth - 36);

  // Approximate total text width in pixels
  const extraSymbolsWidth = hasBreaks ? 80 : 0;
  const estimatedTextPixelWidth = (charCount * avgCharWidth) + (wordCount * 4) + extraSymbolsWidth;

  // Estimated lines wrapped
  const lines = Math.max(1, Math.ceil(estimatedTextPixelWidth / effectiveWidth));

  return Math.round(baseCardOverhead + (lines * lineHeight));
}

export interface UseMushafVirtualizerOptions {
  itemCount: number;
  estimateHeight: (index: number) => number;
  overscan?: number;
  cacheKey?: string | number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onScroll?: (scrollTop: number) => void;
}

export interface VirtualItem {
  index: number;
  offsetTop: number;
  height: number;
  isMeasured: boolean;
}

export interface UseMushafVirtualizerReturn {
  virtualItems: VirtualItem[];
  totalHeight: number;
  startIndex: number;
  endIndex: number;
  measureElement: (index: number, node: HTMLElement | null) => void;
  getOffsetForIndex: (index: number) => number;
  getHeightForIndex: (index: number) => number;
  getRatioForScrollTop: (scrollTop: number, clientHeight?: number) => number;
  getScrollTopForRatio: (ratio: number, clientHeight?: number) => number;
  scrollToIndex: (
    index: number, 
    options?: { align?: 'start' | 'center' | 'end'; offsetMargin?: number }
  ) => { targetTop: number; measured: boolean };
}

export interface VirtualRangeResult {
  startIndex: number;
  endIndex: number;
  firstVisibleIndex: number;
  lastVisibleIndex: number;
  totalHeight: number;
  virtualItems: VirtualItem[];
}

/**
 * Pure calculation function for virtual range windowing with overscan.
 * Fully testable independently of DOM runtime.
 */
export function computeVirtualRange(
  tree: FenwickTree,
  scrollTop: number,
  clientHeight: number,
  itemCount: number,
  overscan: number = 4,
  isMeasuredSet?: Set<number>
): VirtualRangeResult {
  if (itemCount === 0 || tree.size === 0) {
    return {
      startIndex: 0,
      endIndex: 0,
      firstVisibleIndex: 0,
      lastVisibleIndex: 0,
      totalHeight: 0,
      virtualItems: []
    };
  }

  const total = tree.getTotal();
  const safeScrollTop = Math.max(0, scrollTop);
  const firstVisible = tree.findIndexAtOffset(safeScrollTop);
  const bottomOffset = safeScrollTop + Math.max(clientHeight, 50);
  const lastVisible = tree.findIndexAtOffset(bottomOffset);

  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(itemCount - 1, lastVisible + overscan);

  const items: VirtualItem[] = [];
  for (let i = start; i <= end; i++) {
    items.push({
      index: i,
      offsetTop: tree.getOffset(i),
      height: tree.get(i),
      isMeasured: isMeasuredSet ? isMeasuredSet.has(i) : false
    });
  }

  return {
    startIndex: start,
    endIndex: end,
    firstVisibleIndex: firstVisible,
    lastVisibleIndex: lastVisible,
    totalHeight: total,
    virtualItems: items
  };
}

/**
 * useMushafVirtualizer
 * Standalone virtualizer hook with Fenwick Tree backend.
 * Provides dynamic height measurements without external dependencies.
 */
export function useMushafVirtualizer({
  itemCount,
  estimateHeight,
  overscan = 4,
  cacheKey = 0,
  containerRef,
  onScroll
}: UseMushafVirtualizerOptions): UseMushafVirtualizerReturn {
  // Fenwick Tree maintaining cumulative offsets
  const treeRef = useRef<FenwickTree | null>(null);
  const measuredSetRef = useRef<Set<number>>(new Set());
  const nodesMapRef = useRef<Map<number, HTMLElement>>(new Map());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  // Scroll and container dimensions
  const [scrollState, setScrollState] = useState<{ scrollTop: number; clientHeight: number }>({
    scrollTop: 0,
    clientHeight: 640
  });

  // Re-initialize Fenwick tree when itemCount or cacheKey changes
  const tree = useMemo(() => {
    const estimates = new Float64Array(itemCount);
    for (let i = 0; i < itemCount; i++) {
      estimates[i] = Math.max(30, estimateHeight(i));
    }
    const ft = new FenwickTree(estimates);
    treeRef.current = ft;
    measuredSetRef.current.clear();
    nodesMapRef.current.clear();
    return ft;
  }, [itemCount, cacheKey]);

  // Keep treeRef in sync
  treeRef.current = tree;

  // Window calculation with overscan
  const { startIndex, endIndex, totalHeight, virtualItems } = useMemo(() => {
    return computeVirtualRange(
      tree,
      scrollState.scrollTop,
      scrollState.clientHeight,
      itemCount,
      overscan,
      measuredSetRef.current
    );
  }, [tree, scrollState, itemCount, overscan]);

  // Shared ResizeObserver lifecycle with automatic cleanup
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const currentTree = treeRef.current;
      const container = containerRef.current;
      if (!currentTree || !container) return;

      let scrollTopAdjustment = 0;
      let hasSignificantDelta = false;

      for (const entry of entries) {
        const target = entry.target as HTMLElement;
        const indexStr = target.dataset.virtualIndex;
        if (!indexStr) continue;
        const index = parseInt(indexStr, 10);
        if (isNaN(index)) continue;

        const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
        if (height <= 0 || !Number.isFinite(height)) continue;

        const currentHeight = currentTree.get(index);
        const delta = height - currentHeight;

        // Threshold >= 0.5px prevents layout oscillation loops
        if (Math.abs(delta) >= 0.5) {
          currentTree.set(index, height);
          measuredSetRef.current.add(index);
          hasSignificantDelta = true;

          // Scroll jump compensation if element is above current viewport
          const itemTop = currentTree.getOffset(index);
          if (itemTop + currentHeight < container.scrollTop) {
            scrollTopAdjustment += delta;
          }
        } else {
          measuredSetRef.current.add(index);
        }
      }

      if (scrollTopAdjustment !== 0 && container) {
        container.scrollTop += scrollTopAdjustment;
      }

      if (hasSignificantDelta) {
        setScrollState(prev => ({ ...prev }));
      }
    });

    resizeObserverRef.current = observer;

    return () => {
      observer.disconnect();
      resizeObserverRef.current = null;
    };
  }, [containerRef, cacheKey]);

  // Listen to container scroll events
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleScroll = () => {
      const top = el.scrollTop;
      const height = el.clientHeight;
      setScrollState({ scrollTop: top, clientHeight: height });
      if (onScroll) onScroll(top);
    };

    // Initial sync
    setScrollState({ scrollTop: el.scrollTop, clientHeight: el.clientHeight || 640 });

    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', handleScroll);
    };
  }, [containerRef, onScroll, cacheKey]);

  // Measure element node callback (ResizeObserver / ref integration)
  const measureElement = useCallback((index: number, node: HTMLElement | null) => {
    const observer = resizeObserverRef.current;
    const oldNode = nodesMapRef.current.get(index);

    if (oldNode && oldNode !== node && observer) {
      observer.unobserve(oldNode);
      nodesMapRef.current.delete(index);
    }

    if (!node) return;

    node.dataset.virtualIndex = String(index);
    nodesMapRef.current.set(index, node);

    if (observer) {
      observer.observe(node);
    }

    // Synchronous immediate measurement on attach
    const height = node.getBoundingClientRect().height;
    if (height > 0 && Number.isFinite(height)) {
      const currentTree = treeRef.current;
      if (!currentTree) return;

      const currentHeight = currentTree.get(index);
      const delta = height - currentHeight;

      if (Math.abs(delta) >= 0.5) {
        currentTree.set(index, height);
        measuredSetRef.current.add(index);

        const container = containerRef.current;
        if (container) {
          const itemTop = currentTree.getOffset(index);
          if (itemTop + currentHeight < container.scrollTop) {
            container.scrollTop += delta;
          }
        }

        setScrollState(prev => ({ ...prev }));
      } else {
        measuredSetRef.current.add(index);
      }
    }
  }, [containerRef]);

  // Compute offset of any index
  const getOffsetForIndex = useCallback((index: number): number => {
    return treeRef.current ? treeRef.current.getOffset(index) : 0;
  }, []);

  // Compute current height of any index
  const getHeightForIndex = useCallback((index: number): number => {
    return treeRef.current ? treeRef.current.get(index) : 0;
  }, []);

  // Calculate normalized ratio (0..1) for synchronized scrolling
  const getRatioForScrollTop = useCallback((scrollTop: number, clientHeight?: number): number => {
    if (!treeRef.current) return 0;
    const total = treeRef.current.getTotal();
    const effectiveClient = clientHeight ?? scrollState.clientHeight ?? 640;
    const maxScroll = Math.max(0, total - effectiveClient);
    return maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
  }, [scrollState.clientHeight]);

  // Convert ratio (0..1) to concrete scrollTop
  const getScrollTopForRatio = useCallback((ratio: number, clientHeight?: number): number => {
    if (!treeRef.current) return 0;
    const total = treeRef.current.getTotal();
    const effectiveClient = clientHeight ?? scrollState.clientHeight ?? 640;
    const maxScroll = Math.max(0, total - effectiveClient);
    return Math.round(Math.min(1, Math.max(0, ratio)) * maxScroll);
  }, [scrollState.clientHeight]);

  // Two-phase scroll to index
  const scrollToIndex = useCallback((
    index: number,
    options: { align?: 'start' | 'center' | 'end'; offsetMargin?: number } = {}
  ): { targetTop: number; measured: boolean } => {
    const { align = 'start', offsetMargin = 20 } = options;
    const currentTree = treeRef.current;
    if (!currentTree || index < 0 || index >= currentTree.size) {
      return { targetTop: 0, measured: false };
    }

    const itemTop = currentTree.getOffset(index);
    const itemHeight = currentTree.get(index);
    const clientHeight = containerRef.current?.clientHeight || scrollState.clientHeight || 640;
    const total = currentTree.getTotal();
    const maxScroll = Math.max(0, total - clientHeight);

    let target = itemTop - offsetMargin;
    if (align === 'center') {
      target = itemTop - (clientHeight / 2) + (itemHeight / 2);
    } else if (align === 'end') {
      target = itemTop + itemHeight - clientHeight + offsetMargin;
    }

    const clampedTop = Math.max(0, Math.min(maxScroll, Math.round(target)));

    if (containerRef.current) {
      containerRef.current.scrollTop = clampedTop;
    }

    return {
      targetTop: clampedTop,
      measured: measuredSetRef.current.has(index)
    };
  }, [containerRef, scrollState.clientHeight]);

  return {
    virtualItems,
    totalHeight,
    startIndex,
    endIndex,
    measureElement,
    getOffsetForIndex,
    getHeightForIndex,
    getRatioForScrollTop,
    getScrollTopForRatio,
    scrollToIndex
  };
}
