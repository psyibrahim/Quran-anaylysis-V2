import React, { useState } from 'react';
import { ChevronRight, ChevronLeft } from 'lucide-react';

interface PaginationBarProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}) => {
  const [jumpInput, setJumpInput] = useState('');

  if (totalItems === 0 || totalPages <= 1) {
    return null;
  }

  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, totalItems);

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(jumpInput.trim(), 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= totalPages) {
      onPageChange(parsed);
      setJumpInput('');
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#DED8C9] dark:border-[#33433F] text-xs font-sans-arabic">
      <div className="text-[#4D6260] dark:text-[#B7C1BC] font-mono tabular-nums">
        عرض {startItem.toLocaleString()}–{endItem.toLocaleString()} من أصل {totalItems.toLocaleString()}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-[#122B2A] dark:text-[#F4F0E7] hover:bg-[#F5F2E9] dark:hover:bg-[#1E2D2C] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronRight className="w-3.5 h-3.5" />
          <span>السابق</span>
        </button>

        <span className="px-2.5 py-1 font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7] bg-[#F5F2E9] dark:bg-[#121C1B] rounded-[4px] border border-[#DED8C9] dark:border-[#33433F]">
          {page.toLocaleString()} / {totalPages.toLocaleString()}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#172322] text-[#122B2A] dark:text-[#F4F0E7] hover:bg-[#F5F2E9] dark:hover:bg-[#1E2D2C] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <span>التالي</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {totalPages > 3 && (
          <form onSubmit={handleJump} className="inline-flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={totalPages}
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              placeholder="صفحة..."
              aria-label="الانتقال إلى صفحة"
              className="w-16 px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#121C1B] text-[#122B2A] dark:text-[#F4F0E7] font-mono tabular-nums text-xs focus:outline-none focus:border-[#1A5C5C]"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F5F2E9] dark:bg-[#121C1B] text-[#1A5C5C] dark:text-[#79A9A0] font-bold hover:bg-[#ECE7DA] dark:hover:bg-[#1E2D2C] cursor-pointer"
            >
              انتقال
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
