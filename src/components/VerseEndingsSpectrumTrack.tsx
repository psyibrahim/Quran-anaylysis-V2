import React from 'react';
import {
  getHeatmapStops,
  getHeatmapColorByPercentage,
  getHeatmapColorByRatio,
  GradedHeatmapStop
} from '../design/heatmapPalette';
import { formatSurahName } from '../utils/arabic';
import { X, BarChart3, Layers, Sparkles } from 'lucide-react';

export interface SpectrumLegendBarProps {
  isLight: boolean;
  mode: 'percentage' | 'uniformity';
  tierCounts: Record<number, number>;
  selectedTier: number | null;
  onSelectTier: (tier: number | null) => void;
  title: string;
  subtitle: string;
  unitLabel: string;
}

const PERCENTAGE_DESCRIPTIONS = [
  'انعدام (0٪)',
  'نادر جداً (< 2٪)',
  'محدود (2-5٪)',
  'معتدل (5-8٪)',
  'بارز (8-12٪)',
  'مرتفع (12-16٪)',
  'مهيمن (> 16٪)'
];

const UNIFORMITY_STOPS_META = [
  { level: 0, label: '0٪', desc: 'بلا تجانس' },
  { level: 1, label: '< 17٪', desc: 'شديد التنوع' },
  { level: 2, label: '17-34٪', desc: 'متنوع واسع' },
  { level: 3, label: '34-51٪', desc: 'متوسط التنوع' },
  { level: 4, label: '51-68٪', desc: 'متماسك نسبياً' },
  { level: 5, label: '68-85٪', desc: 'عالي التجانس' },
  { level: 6, label: '≥ 85٪', desc: 'أحادي صريح' }
];

export const Spectrum7LegendBar: React.FC<SpectrumLegendBarProps> = ({
  isLight,
  mode,
  tierCounts,
  selectedTier,
  onSelectTier,
  title,
  subtitle,
  unitLabel
}) => {
  const stops = getHeatmapStops(isLight);

  return (
    <div className="p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2.5">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <span>{title}</span>
          </h4>
          <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5 leading-relaxed">
            {subtitle}
          </p>
        </div>

        {selectedTier !== null && (
          <button
            type="button"
            onClick={() => onSelectTier(null)}
            className="px-2.5 py-1 rounded-[6px] text-xs font-bold border border-[#1A5C5C] bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#1A5C5C]/30 dark:text-[#85C4BE] cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap"
          >
            <X className="w-3 h-3" />
            <span>إلغاء تصفية الفئة</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {stops.map((stop) => {
          const countInTier = tierCounts[stop.level] ?? 0;
          const isSelected = selectedTier === stop.level;
          const label = mode === 'uniformity' ? UNIFORMITY_STOPS_META[stop.level].label : stop.label;
          const desc = mode === 'uniformity' ? UNIFORMITY_STOPS_META[stop.level].desc : PERCENTAGE_DESCRIPTIONS[stop.level];

          return (
            <button
              key={stop.level}
              type="button"
              onClick={() => onSelectTier(isSelected ? null : stop.level)}
              aria-pressed={isSelected}
              style={{
                backgroundColor: stop.bg,
                color: stop.text,
                borderColor: isSelected ? (isLight ? '#0F1419' : '#F4F0E7') : stop.border
              }}
              className={`p-2 rounded-[6px] border text-right transition-transform cursor-pointer flex flex-col justify-between ${
                isSelected ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A] scale-[1.02]' : 'hover:scale-[1.01]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 w-full mb-1">
                <span dir="ltr" className="font-mono tabular-nums font-bold text-[11px] whitespace-nowrap">
                  {label}
                </span>
                <span
                  className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-[4px] font-bold border whitespace-nowrap shrink-0 ${
                    stop.level >= 4
                      ? 'bg-black/20 text-[#F4F0E7] border-white/20'
                      : 'bg-black/5 text-inherit border-black/10'
                  }`}
                >
                  {countInTier} {unitLabel}
                </span>
              </div>
              <div className="text-[10px] font-medium opacity-90 truncate" title={desc}>
                {desc}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export interface CategorySpectrumItem {
  key: string;
  label: string;
  count: number;
  percentage: number;
  exactPercentage: number;
  subLabel?: string;
}

interface CategorySpectrumTrackProps {
  isLight: boolean;
  title: string;
  subtitle: string;
  items: CategorySpectrumItem[];
  activeKey: string | null;
  onSelectCategory: (item: CategorySpectrumItem) => void;
  onOpenVerses: (item: CategorySpectrumItem) => void;
}

export const CategorySpectrumTrack: React.FC<CategorySpectrumTrackProps> = ({
  isLight,
  title,
  subtitle,
  items,
  activeKey,
  onSelectCategory,
  onOpenVerses
}) => {
  const maxCount = Math.max(1, ...items.map(i => i.count));
  const selectedItem = activeKey ? items.find(i => i.key === activeKey) || null : null;

  return (
    <div className="p-3.5 sm:p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <span>{title}</span>
          </h4>
          <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            {subtitle}
          </p>
        </div>

        {activeKey && (
          <button
            type="button"
            onClick={() => {
              if (selectedItem) onSelectCategory(selectedItem);
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-medium text-[#8C6B37] dark:text-[#C5A16A] border border-[#8C6B37]/35 hover:bg-[#8C6B37]/10 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <X className="w-3 h-3" />
            <span>عرض كل الآيات</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#7B8885] dark:text-[#8B9B96]">
          لا توجد فئات مطابقة لمستوى الكثافة المحدد.
        </div>
      ) : (
        <div className="h-44 sm:h-48 pt-4 pb-2 overflow-x-auto border-b border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex items-end gap-2 px-4 sm:px-6 h-full min-w-max">
            {items.map((item) => {
              const stop: GradedHeatmapStop = getHeatmapColorByPercentage(item.percentage, isLight);
              const heightPct = Math.max(18, Math.min(100, Math.round((item.count / maxCount) * 100)));
              const isSelected = activeKey === item.key;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectCategory(item)}
                  aria-pressed={isSelected}
                  title={`الفئة «${item.label}»: ${item.count} آية (${item.percentage}٪) — انقر للتصفية أو الفحص`}
                  className="flex-1 min-w-[46px] max-w-[68px] h-full flex flex-col justify-end items-center cursor-pointer group relative bg-transparent border-0 p-0"
                >
                  <div className="h-10 w-full flex flex-col items-center justify-end mb-1 pointer-events-none">
                    <span
                      className={`font-mono tabular-nums transition-opacity whitespace-nowrap px-2 py-0.5 rounded-[4px] ${
                        isSelected
                          ? 'text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#1A5C5C]/50 opacity-100'
                          : 'text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] opacity-0 group-hover:opacity-100 bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F]'
                      }`}
                    >
                      {item.count} آية
                    </span>
                    <span className="text-[10px] font-mono tabular-nums font-bold text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
                      {item.percentage}%
                    </span>
                  </div>

                  <div className="w-full flex-1 flex items-end justify-center min-h-[40px]">
                    <div
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: stop.bg,
                        borderColor: isSelected ? (isLight ? '#0F1419' : '#F4F0E7') : stop.border
                      }}
                      className={`w-full rounded-t-[4px] border transition-transform flex items-end justify-center pb-1 ${
                        isSelected ? 'ring-2 ring-[#1A5C5C] dark:ring-[#C5A16A]' : 'group-hover:opacity-95'
                      }`}
                    >
                      <span
                        style={{ color: stop.text }}
                        className="text-[10px] font-mono font-bold hidden sm:inline"
                      >
                        م{stop.level}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`font-heading font-bold text-xs mt-1.5 truncate max-w-full transition-colors ${
                      isSelected
                        ? 'text-[#1A5C5C] dark:text-[#C5A16A] font-black'
                        : 'text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#79A9A0]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selectedItem && (
        <div className="p-3 rounded-[6px] border border-[#1A5C5C]/30 dark:border-[#2B7470]/45 bg-[#F7F4EA] dark:bg-[#121C1B] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-[4px] bg-[#1A5C5C] text-[#F4F0E7] font-heading font-bold text-sm shrink-0">
              {selectedItem.label}
            </span>
            <div className="min-w-0">
              <div className="font-bold text-[#0F1419] dark:text-[#F4F0E7] font-mono tabular-nums">
                {selectedItem.count} آية ({selectedItem.percentage}%)
              </div>
              {selectedItem.subLabel && (
                <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] truncate">
                  {selectedItem.subLabel}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenVerses(selectedItem)}
              className="px-3 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] text-[#F4F0E7] text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
            >
              استعراض الشواهد القرآنية ({selectedItem.count})
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export interface VerseFlowSegment {
  verseNumber: number;
  categoryKey: string;
  categoryLabel: string;
  percentage: number;
  lastWord: string;
  isShift: boolean;
}

interface SurahVerseFlowStripProps {
  isLight: boolean;
  surahName: string;
  segments: VerseFlowSegment[];
  activeCategoryKey: string | null;
  onSelectCategoryKey: (key: string | null) => void;
}

export const SurahVerseFlowStrip: React.FC<SurahVerseFlowStripProps> = ({
  isLight,
  surahName,
  segments,
  activeCategoryKey,
  onSelectCategoryKey
}) => {
  const shiftCount = segments.filter(s => s.isShift).length;

  return (
    <div className="p-3.5 sm:p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <span>الخيط الإيقاعي المتسلسل في {formatSurahName(surahName)} (آية 1 ← {segments.length})</span>
          </h4>
          <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            يمثل كل عمود آية متعاقبة بلون كثافة فاصلتها؛ العلامات الذهبية العلوية ترصد مواضع التحول الإيقاعي ({shiftCount} نقطة تحول).
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] shrink-0">
          {segments.length} آية · {shiftCount} تحول
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="h-14 flex items-end gap-[2px] p-1.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] min-w-[280px]">
          {segments.map((seg) => {
            const stop = getHeatmapColorByPercentage(seg.percentage, isLight);
            const isDimmed = activeCategoryKey !== null && activeCategoryKey !== seg.categoryKey;
            const heightPct = Math.max(30, Math.min(100, 32 + stop.level * 11));

            return (
              <button
                key={seg.verseNumber}
                type="button"
                onClick={() => onSelectCategoryKey(activeCategoryKey === seg.categoryKey ? null : seg.categoryKey)}
                title={`الآية ${seg.verseNumber}: ... ${seg.lastWord} · الفئة: ${seg.categoryLabel} (${seg.percentage}%)${seg.isShift ? ' · نقطة تحول' : ''}`}
                className={`flex-1 min-w-[4px] h-full flex flex-col justify-end items-center cursor-pointer bg-transparent border-0 p-0 transition-opacity ${
                  isDimmed ? 'opacity-25 hover:opacity-75' : 'opacity-100'
                }`}
              >
                {seg.isShift && (
                  <span
                    className="w-1.5 h-1.5 rounded-[1px] bg-[#B8935F] dark:bg-[#C5A16A] mb-0.5 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <div
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: stop.bg,
                    borderColor: seg.isShift ? (isLight ? '#8C6B37' : '#C5A16A') : stop.border
                  }}
                  className="w-full rounded-t-[2px] border-t border-x"
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export interface AtlasSpectrumSurah {
  surahNumber: number;
  surahName: string;
  dominantLabel: string;
  dominantPct: number;
  uniformity: number;
  totalVerses: number;
  rhymeType: 'monorhyme' | 'birhyme' | 'multirhyme';
}

interface Atlas114SpectrumStripProps {
  isLight: boolean;
  surahs: AtlasSpectrumSurah[];
  selectedSurahNumber: number;
  onSelectSurah: (surahNumber: number) => void;
}

export const Atlas114SpectrumStrip: React.FC<Atlas114SpectrumStripProps> = ({
  isLight,
  surahs,
  selectedSurahNumber,
  onSelectSurah
}) => {
  const ordered = [...surahs].sort((a, b) => a.surahNumber - b.surahNumber);

  return (
    <div className="p-3.5 sm:p-4 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#79A9A0] shrink-0" />
            <span>طيف التجانس البنيوي عبر الـ 114 سورة (من الفاتحة 1 إلى الناس 114)</span>
          </h4>
          <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
            يعكس ارتفاع ولون كل عمود درجة هيمنة الفاصلة السائدة في السورة؛ انقر على أي سورة للانتقال الفوري إلى مسار آياتها.
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC] shrink-0">
          المعروض: {ordered.length} سورة
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="h-24 flex items-end gap-[2px] p-2 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] min-w-[560px]">
          {ordered.map((s) => {
            const stop = getHeatmapColorByRatio(s.dominantPct / 100, isLight, s.dominantPct <= 0);
            const isActive = s.surahNumber === selectedSurahNumber;
            const heightPct = Math.max(16, Math.min(100, Math.round(s.dominantPct)));

            return (
              <button
                key={s.surahNumber}
                type="button"
                onClick={() => onSelectSurah(s.surahNumber)}
                title={`${s.surahNumber}. ${formatSurahName(s.surahName)} (${s.totalVerses} آية)\n• السائد: ${s.dominantLabel} (${s.dominantPct}%)\n• التجانس: ${s.uniformity}%`}
                className="flex-1 min-w-[4px] h-full flex flex-col justify-end items-center cursor-pointer bg-transparent border-0 p-0 group"
              >
                <div
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: stop.bg,
                    borderColor: isActive ? (isLight ? '#8C6B37' : '#C5A16A') : stop.border
                  }}
                  className={`w-full rounded-t-[2px] border transition-transform ${
                    isActive ? 'ring-2 ring-[#B8935F] dark:ring-[#C5A16A] scale-y-105' : 'group-hover:opacity-85'
                  }`}
                />
              </button>
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96] px-1 pt-1">
          <span>1. الفاتحة</span>
          <span>28. القصص</span>
          <span>57. الحديد</span>
          <span>85. البروج</span>
          <span>114. الناس</span>
        </div>
      </div>
    </div>
  );
};
