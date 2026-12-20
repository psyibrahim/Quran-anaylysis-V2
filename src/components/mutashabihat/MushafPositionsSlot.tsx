import React, { useMemo } from 'react';
import { MutashabihatGroup, PersonalVerseNote } from '../../types/mutashabihat';
import { formatSurahName } from '../../utils/arabic';
import { BookOpen, MapPin, X } from 'lucide-react';
import { ExportMenu } from '../export/ExportMenu';
import {
  buildMutashabihatPositionsExportPayload,
  type ExportMushafMeta,
  type ExportScopeOption,
} from '../../export';

interface MushafPositionsSlotProps {
  group: MutashabihatGroup;
  mushaf?: ExportMushafMeta;
  personalNotesByVerse?: Record<string, PersonalVerseNote[]>;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  onClose: () => void;
}

/**
 * منفذ مواضع المتشابهات في المصحف المرتبط مباشرة بالمجموعة النشطة.
 * مهيأ لاستقبال طريقة العرض الخاصة بالمستخدم دون تزاحم مع مساحة المقارنة.
 */
export const MushafPositionsSlot: React.FC<MushafPositionsSlotProps> = ({
  group,
  mushaf,
  personalNotesByVerse,
  onOpenInReader,
  onClose,
}) => {
  const orderedLocations = useMemo(() => {
    return [...group.occurrences].sort(
      (a, b) => a.surahNumber - b.surahNumber || a.verseNumber - b.verseNumber
    );
  }, [group.occurrences]);

  const uniqueSurahsCount = useMemo(() => {
    return new Set(orderedLocations.map((o) => o.surahNumber)).size;
  }, [orderedLocations]);

  const positionsExportScopes = useMemo<ExportScopeOption[]>(() => [
    {
      scope: 'all',
      label: `مواضع «${group.title}» بتسلسل المصحف`,
      count: orderedLocations.length,
      totalAvailableCount: orderedLocations.length,
      description: 'مرتبة تصاعديًا برقم السورة ورقم الآية مع النص القرآني الحرفي.',
      buildPayload: () =>
        buildMutashabihatPositionsExportPayload({
          group,
          mushaf,
          personalNotesByVerse,
        }),
    },
  ], [group, mushaf, personalNotesByVerse, orderedLocations.length]);

  return (
    <section
      aria-label="مواضع المتشابهات في المصحف"
      className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#F1ECE0]/80 dark:bg-[#142825] border-b border-[#DED8C9] dark:border-[#33433F]">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
          <h3 className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] truncate">
            مواضع «{group.title}» في المصحف
          </h3>
          <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
          <span className="text-xs text-[#53605E] dark:text-[#B7C1BC] tabular-nums shrink-0">
            {orderedLocations.length} مواضع · {uniqueSurahsCount} {uniqueSurahsCount === 1 ? 'سورة' : 'سور'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {orderedLocations.length > 0 && (
            <ExportMenu
              scopes={positionsExportScopes}
              defaultScope="all"
              buttonLabel="تصدير المواضع"
              fileName={`mutashabihat_positions_${group.id}`}
              variant="quiet"
              size="sm"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#DED8C9]/40 dark:hover:bg-[#1D3531] transition-colors cursor-pointer"
            title="إغلاق لوحة المواضع"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3">
        {orderedLocations.length === 0 ? (
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] py-2">
            لا توجد مواضع مضافة في هذه المجموعة بعد.
          </p>
        ) : (
          <div className="divide-y divide-[#E8E2D6] dark:divide-[#23302D] border border-[#DED8C9] dark:border-[#33433F] rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B]">
            {orderedLocations.map((loc, idx) => (
              <div
                key={`${loc.surahNumber}:${loc.verseNumber}:${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 text-[#0F1419] dark:text-[#F4F0E7]">
                  <span className="font-mono tabular-nums text-[#B8935F] dark:text-[#C5A16A] font-bold">
                    {idx + 1}.
                  </span>
                  <span className="font-bold">
                    {formatSurahName(loc.surahName)} · الآية {loc.verseNumber}
                  </span>
                  <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
                  <span className="text-[#53605E] dark:text-[#B7C1BC] tabular-nums">
                    ص {loc.page} · ج {loc.juz} · ح {loc.hizb}
                  </span>
                </div>

                {onOpenInReader && (
                  <button
                    type="button"
                    onClick={() => onOpenInReader(loc.surahNumber, loc.verseNumber)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-medium text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>فتح بالمصحف</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <p className="text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
          مرتبة وفق تسلسل المصحف الشريف؛ هذا المنفذ مرتبط مباشرة بالمجموعة النشطة وجاهز لتطبيق طريقتك الخاصة في عرض المواضع فور تحديدها.
        </p>
      </div>
    </section>
  );
};
