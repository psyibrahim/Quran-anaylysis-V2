import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface HorizontalScrollRibbonProps {
  label: string;
  leadingSlot?: React.ReactNode;
  children: React.ReactNode;
  itemSignature?: string | number;
  dataTestId?: string;
  className?: string;
}

export const HorizontalScrollRibbon: React.FC<HorizontalScrollRibbonProps> = ({
  label,
  leadingSlot,
  children,
  itemSignature,
  dataTestId,
  className = '',
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;

    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const overflowing = maxScroll > 2;
    setHasOverflow(overflowing);

    if (!overflowing) {
      setCanScrollRight(false);
      setCanScrollLeft(false);
      return;
    }

    const isRtl =
      typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(el).direction === 'rtl' ||
          Boolean(el.closest('[dir="rtl"]'))
        : true;

    if (isRtl) {
      const absScroll = Math.abs(el.scrollLeft);
      setCanScrollRight(absScroll > 2);
      setCanScrollLeft(absScroll < maxScroll - 2);
    } else {
      setCanScrollLeft(el.scrollLeft > 2);
      setCanScrollRight(el.scrollLeft < maxScroll - 2);
    }
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = trackRef.current;
    if (!el) return;

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => updateScrollState());
      observer.observe(el);
    }

    const handleResize = () => updateScrollState();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleResize);
    }

    return () => {
      observer?.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, [updateScrollState, itemSignature]);

  const scrollTrack = (direction: 'right' | 'left') => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round((el.clientWidth || 320) * 0.65));
    const delta = direction === 'right' ? step : -step;
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: delta, behavior: 'smooth' });
    } else {
      el.scrollLeft += delta;
    }
    updateScrollState();
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => updateScrollState());
    }
  };

  return (
    <div
      data-testid={dataTestId}
      className={`p-2.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shadow-xs flex items-center gap-1.5 min-w-0 ${className}`}
    >
      <span className="text-[11px] font-bold whitespace-nowrap text-[#53605E] dark:text-[#B7C1BC] ml-1 shrink-0">
        {label}
      </span>

      {hasOverflow && (
        <button
          type="button"
          data-testid={dataTestId ? `${dataTestId}-scroll-right` : undefined}
          onClick={() => scrollTrack('right')}
          disabled={!canScrollRight}
          aria-label="التمرير لليمين"
          title="التمرير لليمين"
          className={`p-1 rounded-[5px] border shrink-0 transition-colors ${
            canScrollRight
              ? 'cursor-pointer border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#1A5C5C] dark:text-[#79A9A0] hover:border-[#1A5C5C]'
              : 'cursor-default opacity-35 border-[#DED8C9]/60 dark:border-[#33433F]/60 bg-[#F7F4EA]/60 dark:bg-[#121C1B]/60 text-[#53605E]'
          }`}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}

      <div
        ref={trackRef}
        onScroll={updateScrollState}
        className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto scrollbar-none scroll-smooth"
      >
        {leadingSlot}
        {children}
      </div>

      {hasOverflow && (
        <button
          type="button"
          data-testid={dataTestId ? `${dataTestId}-scroll-left` : undefined}
          onClick={() => scrollTrack('left')}
          disabled={!canScrollLeft}
          aria-label="التمرير لليسار"
          title="التمرير لليسار"
          className={`p-1 rounded-[5px] border shrink-0 transition-colors ${
            canScrollLeft
              ? 'cursor-pointer border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#1A5C5C] dark:text-[#79A9A0] hover:border-[#1A5C5C]'
              : 'cursor-default opacity-35 border-[#DED8C9]/60 dark:border-[#33433F]/60 bg-[#F7F4EA]/60 dark:bg-[#121C1B]/60 text-[#53605E]'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
