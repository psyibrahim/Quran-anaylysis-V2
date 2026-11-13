import React, { useEffect, useMemo, useState } from 'react';
import {
  MutashabihatGroup,
  ColorPaletteItem,
  WordHighlightRange,
  SimilarityCategory,
  SIMILARITY_CATEGORY_LABELS,
} from '../../types/mutashabihat';
import {
  buildAnchoredParallelVisualDiff,
  buildPairVisualDiff,
  VisualDiffRole,
} from '../../utils/mutashabihatDiffVisual';
import { DiffHighlightedQuranText, getDiffRoleVisualStyle } from './DiffHighlightedQuranText';
import { isDarkThemeActive } from '../../search/cssHighlightRegistry';
import { formatSurahName } from '../../utils/arabic';
import { QuranVerseColorWorkbench } from './QuranVerseColorWorkbench';
import { ColorPaletteManager } from './ColorPaletteManager';
import { MushafPositionsSlot } from './MushafPositionsSlot';
import {
  Rows3,
  Columns2,
  GitCompare,
  Palette,
  ZoomIn,
  ZoomOut,
  MapPin,
  PanelRightOpen,
  ArrowUp,
  ArrowDown,
  BookOpen,
  Trash2,
  Copy,
  FileEdit,
  Check,
  X,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';

interface ComparisonStudioCanvasProps {
  group: MutashabihatGroup;
  palette: ColorPaletteItem[];
  selectedColorId: string | null;
  onSelectColor: (id: string) => void;
  onAddColor: (item: { name: string; color: string }) => void;
  onUpdateColor: (colorId: string, patch: { name?: string; color?: string }) => void;
  onDeleteColor: (colorId: string) => void;
  onUpdateGroup: (patch: Partial<MutashabihatGroup>) => void;
  onRemoveOccurrence: (index: number) => void;
  onReorderOccurrences: (fromIndex: number, toIndex: number) => void;
  onUpdateOccurrenceRanges: (index: number, ranges: WordHighlightRange[]) => void;
  onUpdateOccurrenceNote: (index: number, note: string) => void;
  onDuplicateGroup: () => void;
  onDeleteGroup?: () => void;
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  isCollectorOpen: boolean;
  onToggleCollector: () => void;
  isMapOpen: boolean;
  onToggleMap: () => void;
}

const DiffLegendSwatch: React.FC<{ role: VisualDiffRole; dark: boolean }> = ({ role, dark }) => (
  <span
    aria-hidden="true"
    className="inline-block w-4 h-3.5 rounded-[3px] border border-[#DED8C9] dark:border-[#33433F] shrink-0"
    style={getDiffRoleVisualStyle(role, dark)}
  />
);

export const ComparisonStudioCanvas: React.FC<ComparisonStudioCanvasProps> = ({
  group,
  palette,
  selectedColorId,
  onSelectColor,
  onAddColor,
  onUpdateColor,
  onDeleteColor,
  onUpdateGroup,
  onRemoveOccurrence,
  onReorderOccurrences,
  onUpdateOccurrenceRanges,
  onUpdateOccurrenceNote,
  onDuplicateGroup,
  onDeleteGroup,
  onOpenInReader,
  isCollectorOpen,
  onToggleCollector,
  isMapOpen,
  onToggleMap,
}) => {
  // Default: Pure Uthmani text first (no diff, no manual coloring active until toggled)
  const [viewMode, setViewMode] = useState<'parallel' | 'pair'>('parallel');
  const [showDiff, setShowDiff] = useState<boolean>(false);
  const [isColoringMode, setIsColoringMode] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<number>(24);

  // Pairwise selection indices
  const [pairIdxA, setPairIdxA] = useState<number>(0);
  const [pairIdxB, setPairIdxB] = useState<number>(1);

  // Inline title & summary editing
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(false);
  const [draftTitle, setDraftTitle] = useState<string>(group.title);
  const [isEditingSummary, setIsEditingSummary] = useState<boolean>(false);
  const [draftSummary, setDraftSummary] = useState<string>(group.differencesSummary || '');

  // Inline per-occurrence note editing
  const [editingNoteIdx, setEditingNoteIdx] = useState<number | null>(null);
  const [draftOccNote, setDraftOccNote] = useState<string>('');

  const occurrences = group.occurrences;
  const safeIdxA = Math.min(pairIdxA, Math.max(0, occurrences.length - 1));
  const safeIdxB = Math.min(
    pairIdxB === safeIdxA && occurrences.length > 1 ? (safeIdxA + 1) % occurrences.length : pairIdxB,
    Math.max(0, occurrences.length - 1)
  );
  const locA = occurrences[safeIdxA];
  const locB = occurrences[safeIdxB];

  const [isDark, setIsDark] = useState<boolean>(() => isDarkThemeActive());

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(isDarkThemeActive());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  // Anchored parallel diff analysis (Path 2: Verse 1 is the reference for all subsequent verses)
  const parallelVisualDiff = useMemo(() => {
    if (!showDiff || isColoringMode || viewMode !== 'parallel' || occurrences.length < 2) {
      return null;
    }
    return buildAnchoredParallelVisualDiff(occurrences);
  }, [showDiff, isColoringMode, viewMode, occurrences]);

  // Pairwise diff analysis (locA is the reference for locB)
  const pairVisualDiff = useMemo(() => {
    if (!showDiff || isColoringMode || viewMode !== 'pair' || !locA || !locB || safeIdxA === safeIdxB) {
      return null;
    }
    return buildPairVisualDiff(locA, locB);
  }, [showDiff, isColoringMode, viewMode, locA, locB, safeIdxA, safeIdxB]);

  const totalSavedRangesCount = useMemo(() => {
    return occurrences.reduce((acc, o) => acc + (o.ranges?.length || 0), 0);
  }, [occurrences]);

  const handleToggleDiff = () => {
    const next = !showDiff;
    setShowDiff(next);
    if (next) setIsColoringMode(false);
  };

  const handleToggleColoring = () => {
    const next = !isColoringMode;
    setIsColoringMode(next);
    if (next) setShowDiff(false);
  };

  const commitTitle = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== group.title) {
      onUpdateGroup({ title: trimmed });
    }
    setIsEditingTitle(false);
  };

  const commitSummary = () => {
    const trimmed = draftSummary.trim();
    onUpdateGroup({ differencesSummary: trimmed || undefined });
    setIsEditingSummary(false);
  };

  const handleNextPair = () => {
    if (occurrences.length <= 2) return;
    setPairIdxA((prev) => (prev + 1) % occurrences.length);
    setPairIdxB((prev) => (prev + 2) % occurrences.length);
  };

  const handlePrevPair = () => {
    if (occurrences.length <= 2) return;
    setPairIdxA((prev) => (prev - 1 + occurrences.length) % occurrences.length);
    setPairIdxB((prev) => (prev - 1 + occurrences.length) % occurrences.length);
  };

  return (
    <div className="space-y-3 min-w-0">
      {/* 1. Quiet Archival Group Header */}
      <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] px-4 py-3 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            {isEditingTitle ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitTitle();
                    if (e.key === 'Escape') {
                      setDraftTitle(group.title);
                      setIsEditingTitle(false);
                    }
                  }}
                  autoFocus
                  className="flex-1 min-w-0 px-2.5 py-1 rounded-[6px] text-base font-bold font-heading border border-[#1A5C5C] dark:border-[#2B7470] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                />
                <button
                  type="button"
                  onClick={commitTitle}
                  className="p-1.5 rounded-[6px] bg-[#1A5C5C] text-[#F4F0E7] cursor-pointer"
                  title="حفظ العنوان"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] truncate">
                  {group.title}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setDraftTitle(group.title);
                    setIsEditingTitle(true);
                  }}
                  className="p-1 rounded-[6px] text-[#7B8885] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] cursor-pointer shrink-0"
                  title="تعديل عنوان المجموعة"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Unboxed Metadata Line (Zero-Pill) */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC]">
              <select
                aria-label="تصنيف التشابه"
                value={group.category}
                onChange={(e) => onUpdateGroup({ category: e.target.value as SimilarityCategory })}
                className="bg-transparent text-xs font-medium text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] focus:outline-none cursor-pointer"
              >
                {Object.entries(SIMILARITY_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k} className="bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7]">
                    {v}
                  </option>
                ))}
              </select>
              <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{occurrences.length} مواضع</span>
              <span className="text-[#B8935F] dark:text-[#C5A16A]" aria-hidden="true">·</span>
              <span>{group.source === 'user' ? 'مجموعة شخصية' : 'مرجع تراثي'}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraftSummary(group.differencesSummary || '');
                setIsEditingSummary((v) => !v);
              }}
              className="px-2.5 py-1 rounded-[6px] text-xs text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] transition-colors cursor-pointer"
            >
              {group.differencesSummary ? 'تعديل الضابط' : '+ ضابط'}
            </button>
            <button
              type="button"
              onClick={onDuplicateGroup}
              className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] transition-colors cursor-pointer"
              title="نسخ المجموعة"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            {group.source === 'user' && onDeleteGroup && (
              <button
                type="button"
                onClick={onDeleteGroup}
                className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#BE123C] dark:hover:text-[#F43F5E] hover:bg-rose-500/10 transition-colors cursor-pointer"
                title="حذف هذه المجموعة"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scholarly Rule / Note (quiet line) */}
        {isEditingSummary ? (
          <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] flex items-center gap-2">
            <input
              type="text"
              value={draftSummary}
              onChange={(e) => setDraftSummary(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitSummary();
                if (e.key === 'Escape') setIsEditingSummary(false);
              }}
              placeholder="اكتب ضابط التمييز أو الفروق الجوهرية بين هذه المواضع..."
              className="flex-1 px-2.5 py-1.5 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none focus:ring-1 focus:ring-[#1A5C5C]"
            />
            <button
              type="button"
              onClick={commitSummary}
              className="px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] cursor-pointer"
            >
              حفظ
            </button>
          </div>
        ) : group.differencesSummary ? (
          <p className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
            <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">ضابط التمييز: </span>
            {group.differencesSummary}
          </p>
        ) : null}
      </div>

      {/* 2. Slim Comparison Toolbar */}
      <div className="sticky top-1 z-20 bg-[#FBF9F2]/95 dark:bg-[#172322]/95 backdrop-blur-sm rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* View Mode Segmented Control */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#F1ECE0] dark:bg-[#121C1B] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F]">
            <button
              type="button"
              onClick={() => setViewMode('parallel')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'parallel'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-bold'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
              <span>متوازية</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pair')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-xs transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'pair'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] font-bold'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>ثنائية</span>
            </button>
          </div>

          {/* Toggle Diff Highlighting */}
          <button
            type="button"
            onClick={handleToggleDiff}
            disabled={occurrences.length < 2}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 ${
              showDiff
                ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] border-[#1A5C5C]/40 dark:border-[#2B7470] font-bold'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
            title="إبراز أوجه الاختلاف والزيادة بين الآيات"
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>إبراز الفروق</span>
          </button>

          {/* Toggle Manual Coloring */}
          <button
            type="button"
            onClick={handleToggleColoring}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs border transition-colors cursor-pointer whitespace-nowrap ${
              isColoringMode
                ? 'bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border-[#B8935F]/60 font-bold'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
            title="تلوين الكلمات يدوياً وحفظ التلوينات"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>
              تلوين يدوي{totalSavedRangesCount > 0 ? ` (${totalSavedRangesCount})` : ''}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Font Zoom */}
          <div className="flex items-center gap-0.5 bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] p-0.5 rounded-[6px]">
            <button
              type="button"
              onClick={() => setFontSize((p) => Math.max(18, p - 2))}
              className="p-1 text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="تصغير الخط"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums text-[11px] px-1 text-[#0F1419] dark:text-[#F4F0E7]">
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => setFontSize((p) => Math.min(36, p + 2))}
              className="p-1 text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              title="تكبير الخط"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Toggle Mushaf Positions Slot */}
          <button
            type="button"
            onClick={onToggleMap}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs border transition-colors cursor-pointer whitespace-nowrap ${
              isMapOpen
                ? 'bg-[#E8F1EF] dark:bg-[#183130] text-[#1A5C5C] dark:text-[#C5A16A] border-[#1A5C5C]/40 font-bold'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>مواضعها في المصحف</span>
          </button>

          {/* Toggle Collector Sidebar (Desktop) */}
          {!isCollectorOpen && (
            <button
              type="button"
              onClick={onToggleCollector}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134747] dark:bg-[#2B7470] dark:hover:bg-[#358A85] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
              <span>جامع الآيات</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional Manual Palette Bar (Only when Coloring Mode is ON) */}
      {isColoringMode && (
        <ColorPaletteManager
          palette={palette}
          selectedColorId={selectedColorId}
          onSelectColor={onSelectColor}
          onAddColor={onAddColor}
          onUpdateColor={onUpdateColor}
          onDeleteColor={onDeleteColor}
          compact={true}
        />
      )}

      {/* Quiet Diff Key (Only when Show Diff is ON) */}
      {showDiff && !isColoringMode && occurrences.length >= 2 && (
        <div className="px-3 py-2 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">دليل الفروق:</span>
            <span className="inline-flex items-center gap-1.5">
              <DiffLegendSwatch role="shared" dark={isDark} />
              <span>مشترك</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <DiffLegendSwatch role="deleted" dark={isDark} />
              <span>محذوف من المرجعية</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <DiffLegendSwatch role="added" dark={isDark} />
              <span>زائد عن المرجعية</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <DiffLegendSwatch role="substituted" dark={isDark} />
              <span>مستبدل</span>
            </span>
          </div>
          <span className="text-[11px] font-medium text-[#1A5C5C] dark:text-[#C5A16A]">
            الآية المرجعية للاتجاه: {viewMode === 'parallel' ? 'الموضع الأول' : formatSurahName((locA || occurrences[0]).surahName) + ' · الآية ' + (locA || occurrences[0]).verseNumber}
          </span>
        </div>
      )}

      {/* 3. Main Comparison Viewport */}
      {occurrences.length === 0 ? (
        <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-10 text-center space-y-2">
          <h3 className="font-heading font-bold text-base text-[#0F1419] dark:text-[#F4F0E7]">
            مساحة المقارنة جاهزة لجمع الآيات
          </h3>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] max-w-md mx-auto leading-relaxed">
            ابحث في «جامع الآيات» عن اللفظ المشترك، أو اختر السورة والآية مباشرة لإضافة الآيات ومقارنتها هنا.
          </p>
        </div>
      ) : viewMode === 'parallel' ? (
        /* PARALLEL STACKED COMPARISON */
        <div className="space-y-2.5">
          {occurrences.map((loc, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === occurrences.length - 1;
            const diffWords = parallelVisualDiff?.[idx];
            const isReferenceVerse = showDiff && !isColoringMode && occurrences.length >= 2 && idx === 0;

            return (
              <article
                key={`${loc.surahNumber}:${loc.verseNumber}:${idx}`}
                className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-3.5 sm:p-4 space-y-2.5"
              >
                {/* Slim Single-Row Verse Header */}
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E8E2D6] dark:border-[#23302D] text-xs">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="font-mono tabular-nums font-bold text-[#B8935F] dark:text-[#C5A16A]">
                      {idx + 1}.
                    </span>
                    <h3 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      سورة {formatSurahName(loc.surahName)} · الآية {loc.verseNumber}
                    </h3>
                    {isReferenceVerse && (
                      <span
                        data-testid="reference-verse-badge"
                        className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] px-1.5 py-0.5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] border border-[#1A5C5C]/25 dark:border-[#2B7470]"
                      >
                        الآية المرجعية
                      </span>
                    )}
                    <span className="text-[#B8935F] dark:text-[#C5A16A] hidden sm:inline" aria-hidden="true">·</span>
                    <span className="hidden sm:inline text-[#53605E] dark:text-[#B7C1BC] font-mono tabular-nums">
                      ص {loc.page} · ج {loc.juz} · ح {loc.hizb}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isFirst}
                      onClick={() => onReorderOccurrences(idx, idx - 1)}
                      className="p-1 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] disabled:opacity-25 cursor-pointer"
                      title="تقديم للأعلى"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() => onReorderOccurrences(idx, idx + 1)}
                      className="p-1 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] disabled:opacity-25 cursor-pointer"
                      title="تأخير للأسفل"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingNoteIdx === idx) {
                          setEditingNoteIdx(null);
                        } else {
                          setDraftOccNote(loc.notes || '');
                          setEditingNoteIdx(idx);
                        }
                      }}
                      className="px-2 py-1 rounded-[6px] text-[11px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] cursor-pointer"
                      title="إضافة أو تعديل ملاحظة على هذه الآية"
                    >
                      ملاحظة
                    </button>
                    {onOpenInReader && (
                      <button
                        type="button"
                        onClick={() => onOpenInReader(loc.surahNumber, loc.verseNumber)}
                        className="p-1 rounded-[6px] text-[#1A5C5C] dark:text-[#C5A16A] hover:bg-[#E8F1EF] dark:hover:bg-[#183130] cursor-pointer"
                        title="فتح الآية في المصحف"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveOccurrence(idx)}
                      className="p-1 rounded-[6px] text-[#7B8885] hover:text-[#BE123C] dark:hover:text-[#F43F5E] hover:bg-rose-500/10 cursor-pointer"
                      title="إزالة من المقارنة"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Verse Body */}
                {isColoringMode ? (
                  <QuranVerseColorWorkbench
                    textUthmani={loc.textUthmani}
                    ranges={loc.ranges || []}
                    palette={palette}
                    selectedColorId={selectedColorId}
                    onRangesChange={(newRanges) => onUpdateOccurrenceRanges(idx, newRanges)}
                    onSelectColor={onSelectColor}
                    readOnly={false}
                    fontSize={fontSize}
                    compact={true}
                  />
                ) : diffWords ? (
                  <DiffHighlightedQuranText
                    textUthmani={loc.textUthmani}
                    words={diffWords}
                    fontSize={fontSize}
                  />
                ) : (
                  <p
                    className="font-quran text-[#0F1419] dark:text-[#F4F0E7] text-right leading-[2.2] select-text"
                    style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                    dir="rtl"
                  >
                    {loc.textUthmani}
                  </p>
                )}

                {/* Per-occurrence Note (view or inline edit) */}
                {editingNoteIdx === idx ? (
                  <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] flex items-center gap-2">
                    <input
                      type="text"
                      value={draftOccNote}
                      onChange={(e) => setDraftOccNote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onUpdateOccurrenceNote(idx, draftOccNote);
                          setEditingNoteIdx(null);
                        }
                        if (e.key === 'Escape') setEditingNoteIdx(null);
                      }}
                      placeholder="ملاحظة موجزة حول هذا الموضع..."
                      className="flex-1 px-2.5 py-1 rounded-[6px] text-xs border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateOccurrenceNote(idx, draftOccNote);
                        setEditingNoteIdx(null);
                      }}
                      className="px-2.5 py-1 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] cursor-pointer"
                    >
                      حفظ
                    </button>
                  </div>
                ) : loc.notes ? (
                  <p className="pt-1.5 border-t border-[#E8E2D6] dark:border-[#23302D] text-xs text-[#53605E] dark:text-[#B7C1BC]">
                    <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">توجيه: </span>
                    {loc.notes}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        /* PAIRWISE SIDE-BY-SIDE COMPARISON */
        <div className="space-y-3">
          {occurrences.length > 2 && (
            <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[#53605E] dark:text-[#B7C1BC]">أ:</span>
                <select
                  aria-label="الموضع الأول للمقارنة الثنائية"
                  value={safeIdxA}
                  onChange={(e) => setPairIdxA(Number(e.target.value))}
                  className="px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-medium outline-none"
                >
                  {occurrences.map((loc, idx) => (
                    <option key={idx} value={idx}>
                      {idx + 1}. {formatSurahName(loc.surahName)} · {loc.verseNumber}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevPair}
                  className="p-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                  title="الموضعان السابقان"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#7D8C87]">
                  {safeIdxA + 1} / {safeIdxB + 1} من {occurrences.length}
                </span>
                <button
                  type="button"
                  onClick={handleNextPair}
                  className="p-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                  title="الموضعان التاليان"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[#53605E] dark:text-[#B7C1BC]">ب:</span>
                <select
                  aria-label="الموضع الثاني للمقارنة الثنائية"
                  value={safeIdxB}
                  onChange={(e) => setPairIdxB(Number(e.target.value))}
                  className="px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-medium outline-none"
                >
                  {occurrences.map((loc, idx) => (
                    <option key={idx} value={idx}>
                      {idx + 1}. {formatSurahName(loc.surahName)} · {loc.verseNumber}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
            {[
              { loc: locA, idx: safeIdxA, words: pairVisualDiff?.wordsA, isRef: true },
              { loc: locB, idx: safeIdxB, words: pairVisualDiff?.wordsB, isRef: false },
            ].map((entry, cardIdx) =>
              entry.loc ? (
                <article
                  key={`${cardIdx}-${entry.idx}`}
                  className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-4 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E8E2D6] dark:border-[#23302D] text-xs">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                          {formatSurahName(entry.loc.surahName)} · الآية {entry.loc.verseNumber}
                        </span>
                        {entry.isRef && showDiff && !isColoringMode && safeIdxA !== safeIdxB && (
                          <span
                            data-testid="reference-verse-badge"
                            className="text-[11px] font-bold text-[#1A5C5C] dark:text-[#C5A16A] px-1.5 py-0.5 rounded-[4px] bg-[#E8F1EF] dark:bg-[#183130] border border-[#1A5C5C]/25 dark:border-[#2B7470]"
                          >
                            الآية المرجعية
                          </span>
                        )}
                      </div>
                      <span className="text-[#53605E] dark:text-[#B7C1BC] font-mono tabular-nums shrink-0">
                        ص {entry.loc.page} · ج {entry.loc.juz}
                      </span>
                    </div>

                    {isColoringMode ? (
                      <QuranVerseColorWorkbench
                        textUthmani={entry.loc.textUthmani}
                        ranges={entry.loc.ranges || []}
                        palette={palette}
                        selectedColorId={selectedColorId}
                        onRangesChange={(newRanges) => onUpdateOccurrenceRanges(entry.idx, newRanges)}
                        onSelectColor={onSelectColor}
                        readOnly={false}
                        fontSize={fontSize}
                        compact={true}
                      />
                    ) : entry.words ? (
                      <DiffHighlightedQuranText
                        textUthmani={entry.loc.textUthmani}
                        words={entry.words}
                        fontSize={fontSize}
                      />
                    ) : (
                      <p
                        className="font-quran text-[#0F1419] dark:text-[#F4F0E7] text-right leading-[2.2] select-text"
                        style={{ fontSize: `calc(${fontSize}px * var(--app-font-scale, 1.2) / 1.2)` }}
                        dir="rtl"
                      >
                        {entry.loc.textUthmani}
                      </p>
                    )}

                    {entry.loc.notes && (
                      <p className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] text-xs text-[#53605E] dark:text-[#B7C1BC]">
                        <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">توجيه: </span>
                        {entry.loc.notes}
                      </p>
                    )}
                  </div>

                  {onOpenInReader && (
                    <div className="pt-2 border-t border-[#E8E2D6] dark:border-[#23302D] flex justify-end">
                      <button
                        type="button"
                        onClick={() => onOpenInReader(entry.loc.surahNumber, entry.loc.verseNumber)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1A5C5C] dark:text-[#C5A16A] hover:underline cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>فتح بالمصحف</span>
                      </button>
                    </div>
                  )}
                </article>
              ) : null
            )}
          </div>

          {pairVisualDiff && pairVisualDiff.pairDiff.differences.length > 0 && (
            <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-3.5 space-y-2 text-xs">
              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                مواضع الاختلاف بين الآيتين ({pairVisualDiff.pairDiff.differences.length}):
              </span>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[#53605E] dark:text-[#B7C1BC]">
                {pairVisualDiff.pairDiff.differences.map((d, i) => {
                  const isSub = d.type === 'substituted';
                  const isDeletedFromRef = !isSub && Boolean(d.wordA) && !d.wordB;
                  return (
                    <span key={i} className="inline-flex items-center gap-1">
                      <span
                        className={`font-bold ${
                          isSub
                            ? 'text-[#B45309] dark:text-[#F59E0B]'
                            : isDeletedFromRef
                            ? 'text-[#DC2626] dark:text-[#F87171]'
                            : 'text-[#2563EB] dark:text-[#60A5FA]'
                        }`}
                      >
                        {isSub ? '≠' : isDeletedFromRef ? '−' : '+'}
                      </span>
                      {d.wordA && <span className="font-quran text-[#0F1419] dark:text-[#F4F0E7]">{d.wordA}</span>}
                      {d.wordA && d.wordB && <span>مقابل</span>}
                      {d.wordB && <span className="font-quran text-[#0F1419] dark:text-[#F4F0E7]">{d.wordB}</span>}
                      {!isSub && (
                        <span className="text-[10px]">
                          ({isDeletedFromRef ? 'محذوف من المرجعية' : 'زائد عن المرجعية'})
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Docked Mushaf Positions Slot */}
      {isMapOpen && (
        <MushafPositionsSlot
          group={group}
          onOpenInReader={onOpenInReader}
          onClose={onToggleMap}
        />
      )}
    </div>
  );
};
