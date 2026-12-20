import React, { useState } from 'react';
import {
  Palette,
  Eye,
  SlidersHorizontal,
  FileText,
  Lock,
  Unlock,
  Search,
  Download,
  Printer,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Layers,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_LAYER_VISIBILITY,
  LayerVisibilityConfig,
  VerificationStatus,
} from '../utils/mushafVerseDiff';

export type ColoringMode = 'all' | 'shift' | 'lexical' | 'farsh' | 'words' | 'none';
export type WordDiffDepth = 'reading_only' | 'all';
export type AyahFilterMode = 'all' | 'diff_only' | 'words_only' | 'lexical_only' | 'farsh_only';

export interface MushafDifferenceToolbarProps {
  coloringMode: ColoringMode;
  setColoringMode: (mode: ColoringMode) => void;
  wordDiffDepth: WordDiffDepth;
  setWordDiffDepth: (depth: WordDiffDepth) => void;
  showCrossVerseStops: boolean;
  setShowCrossVerseStops: (show: boolean) => void;

  layerVisibility?: LayerVisibilityConfig;
  setLayerVisibility?: React.Dispatch<React.SetStateAction<LayerVisibilityConfig>>;

  ayahFilter: AyahFilterMode;
  setAyahFilter: (filter: AyahFilterMode) => void;
  isRangeActive: boolean;
  setIsRangeActive: (active: boolean) => void;
  rangeStartAyah: number;
  setRangeStartAyah: (start: number) => void;
  rangeEndAyah: number;
  setRangeEndAyah: (end: number) => void;

  divergentCount: number;
  wordDiffCount: number;
  lexicalDiffCount?: number;
  readingDiffCount?: number;
  lexicalDiffAyahsCount?: number;
  farshDiffAyahsCount?: number;
  totalVersesCount: number;

  highlightedAyah: number | null;
  onJumpToAyah: (ayahNum: number) => void;
  onJumpNextDiff: () => void;
  onJumpPrevDiff: () => void;
  divergentAyahNumbers: number[];

  isSyncLocked: boolean;
  setIsSyncLocked: (locked: boolean) => void;
  fontSize: 'normal' | 'large' | 'xlarge';
  setFontSize: (size: 'normal' | 'large' | 'xlarge') => void;
  viewMode: 'simplified' | 'advanced';
  setViewMode: (mode: 'simplified' | 'advanced') => void;

  onOpenGlobalSearch: () => void;
  exportControl?: React.ReactNode;
  onExportCSV?: () => void;
  onPrint?: () => void;
}

export const MushafDifferenceToolbar: React.FC<MushafDifferenceToolbarProps> = ({
  coloringMode,
  setColoringMode,
  wordDiffDepth,
  setWordDiffDepth,
  showCrossVerseStops,
  setShowCrossVerseStops,
  layerVisibility = DEFAULT_LAYER_VISIBILITY,
  setLayerVisibility,
  ayahFilter,
  setAyahFilter,
  isRangeActive,
  setIsRangeActive,
  rangeStartAyah,
  setRangeStartAyah,
  rangeEndAyah,
  setRangeEndAyah,
  divergentCount,
  wordDiffCount,
  totalVersesCount,
  highlightedAyah,
  onJumpNextDiff,
  onJumpPrevDiff,
  divergentAyahNumbers,
  isSyncLocked,
  setIsSyncLocked,
  fontSize,
  setFontSize,
  onOpenGlobalSearch,
  exportControl,
  onExportCSV,
  onPrint,
}) => {
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  const hasCustomLayerVisibility =
    layerVisibility.canonical_qiraah !== DEFAULT_LAYER_VISIBILITY.canonical_qiraah ||
    layerVisibility.lexical_variant !== DEFAULT_LAYER_VISIBILITY.lexical_variant ||
    layerVisibility.insertion_omission !== DEFAULT_LAYER_VISIBILITY.insertion_omission ||
    layerVisibility.rasm_orthography !== DEFAULT_LAYER_VISIBILITY.rasm_orthography ||
    layerVisibility.diacritic_diff !== DEFAULT_LAYER_VISIBILITY.diacritic_diff ||
    layerVisibility.encoding_convention !== DEFAULT_LAYER_VISIBILITY.encoding_convention ||
    layerVisibility.waqf_and_mushaf_symbols !== DEFAULT_LAYER_VISIBILITY.waqf_and_mushaf_symbols ||
    layerVisibility.daggerAlifOnly !== DEFAULT_LAYER_VISIBILITY.daggerAlifOnly ||
    layerVisibility.performanceSilatMeemJam !== DEFAULT_LAYER_VISIBILITY.performanceSilatMeemJam ||
    layerVisibility.performanceMaddBadal !== DEFAULT_LAYER_VISIBILITY.performanceMaddBadal ||
    layerVisibility.performanceTajweedMarks !== DEFAULT_LAYER_VISIBILITY.performanceTajweedMarks ||
    layerVisibility.verificationStatusFilter !== DEFAULT_LAYER_VISIBILITY.verificationStatusFilter;

  const hasActiveAdvancedSettings =
    coloringMode !== 'all' ||
    wordDiffDepth !== 'reading_only' ||
    !showCrossVerseStops ||
    isRangeActive ||
    hasCustomLayerVisibility;

  const handleResetDefaults = () => {
    setColoringMode('all');
    setWordDiffDepth('reading_only');
    setShowCrossVerseStops(true);
    setAyahFilter('all');
    setIsRangeActive(false);
    setRangeStartAyah(1);
    setRangeEndAyah(totalVersesCount);
    setLayerVisibility?.({ ...DEFAULT_LAYER_VISIBILITY });
  };

  const toggleLayer = (key: keyof Omit<LayerVisibilityConfig, 'verificationStatusFilter'>) => {
    if (!setLayerVisibility) return;
    setLayerVisibility(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <div className="bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] rounded-[8px] p-2.5 sm:p-3 shadow-xs space-y-2.5">
      {/* LEVEL 1: PRIMARY CONTROLS BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Ayah Filter Pills + Jump to Diffs */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs font-sans-arabic">
            <button
              type="button"
              onClick={() => setAyahFilter('all')}
              className={`px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer ${
                ayahFilter === 'all'
                  ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
              }`}
            >
              كل الآيات ({totalVersesCount})
            </button>
            <button
              type="button"
              onClick={() => setAyahFilter('diff_only')}
              className={`px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer ${
                ayahFilter === 'diff_only'
                  ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
              }`}
            >
              فوارق الفواصل ({divergentCount})
            </button>
            <button
              type="button"
              onClick={() => setAyahFilter('words_only')}
              className={`px-2.5 py-1 rounded-[4px] font-bold transition-colors cursor-pointer ${
                ayahFilter === 'words_only'
                  ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
              }`}
            >
              فروق الألفاظ ({wordDiffCount})
            </button>
          </div>

          {divergentCount > 0 && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-xs">
              <span className="text-[#8C6B37] dark:text-[#C5A16A] font-bold text-[11px]">
                تنقل الفروق:
              </span>
              <button
                type="button"
                onClick={onJumpPrevDiff}
                className="p-1 rounded hover:bg-[#B8935F]/20 text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                title="الفرق السابق"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono tabular-nums text-[#7B8885]">
                {highlightedAyah && divergentAyahNumbers.includes(highlightedAyah)
                  ? `${divergentAyahNumbers.indexOf(highlightedAyah) + 1}/${divergentCount}`
                  : `—/${divergentCount}`}
              </span>
              <button
                type="button"
                onClick={onJumpNextDiff}
                className="p-1 rounded hover:bg-[#B8935F]/20 text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                title="الفرق التالي"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Sync lock, Font size, Advanced settings toggle, Search modal button */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsSyncLocked(!isSyncLocked)}
            className={`flex items-center gap-1.5 py-1 px-2.5 rounded-[6px] border text-xs font-sans-arabic font-bold transition-colors cursor-pointer ${
              isSyncLocked
                ? 'border-[#1A5C5C]/40 bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A]'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#7B8885]'
            }`}
            title={isSyncLocked ? 'التمرير المتزامن مفعل' : 'التمرير المتزامن معطل'}
          >
            {isSyncLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">تزامن التمرير</span>
          </button>

          <div className="inline-flex p-0.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-xs">
            <button
              type="button"
              onClick={() => setFontSize('normal')}
              className={`px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                fontSize === 'normal'
                  ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC]'
              }`}
              title="خط عادي"
            >
              صغير
            </button>
            <button
              type="button"
              onClick={() => setFontSize('large')}
              className={`px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                fontSize === 'large'
                  ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC]'
              }`}
              title="خط كبير"
            >
              متوسط
            </button>
            <button
              type="button"
              onClick={() => setFontSize('xlarge')}
              className={`px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                fontSize === 'xlarge'
                  ? 'bg-[#1A5C5C] text-white shadow-2xs dark:bg-[#2B7470]'
                  : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC]'
              }`}
              title="خط كبير جداً"
            >
              كبير
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenGlobalSearch}
            className="flex items-center gap-1.5 py-1 px-2.5 rounded-[6px] border border-[#B8935F]/40 bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] text-xs font-bold transition-colors cursor-pointer"
            title="فتح سجل الفروق الشامل لكامل المصحف (114 سورة)"
          >
            <Search className="w-3.5 h-3.5" />
            <span>سجل الفروق (114)</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
            className={`flex items-center gap-1 py-1 px-2.5 rounded-[6px] border text-xs font-bold transition-colors cursor-pointer ${
              isAdvancedOpen || hasActiveAdvancedSettings
                ? 'border-[#1A5C5C] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A]'
                : 'border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC]'
            }`}
            title="خيارات التحليل والطبقات المتقدمة"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>خيارات متقدمة</span>
            {hasActiveAdvancedSettings && <span className="w-1.5 h-1.5 rounded-full bg-[#B8935F]" />}
            {isAdvancedOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* LEVEL 2: EXPANDABLE ADVANCED SETTINGS PANEL */}
      {isAdvancedOpen && (
        <div className="pt-2.5 border-t border-[#DED8C9]/80 dark:border-[#33433F] space-y-3 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Setting 1: Coloring Mode & Verification Filter */}
            <div className="p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/70 dark:border-[#33433F] space-y-2">
              <label className="text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1">
                <Palette className="w-3 h-3 text-[#B8935F]" />
                <span>نمط التلوين والتمييز:</span>
              </label>
              <select
                value={coloringMode}
                onChange={e => setColoringMode(e.target.value as ColoringMode)}
                className="w-full py-1 px-2 text-xs rounded border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
              >
                <option value="all">تلوين شامل (حسب الطبقات المفعلة)</option>
                <option value="shift">فواصل الآيات وزحزحة الترقيم فقط</option>
                <option value="lexical">فروق رسم وحروف الكلمات فقط</option>
                <option value="farsh">فروق القراءة والفرش فقط</option>
                <option value="none">بلا تلوين (النص مجرداً)</option>
              </select>

              {setLayerVisibility && (
                <div className="pt-1 space-y-1">
                  <span className="text-[10px] font-bold text-[#7B8885]">حالة التوثيق العلمي:</span>
                  <select
                    value={layerVisibility.verificationStatusFilter}
                    onChange={e =>
                      setLayerVisibility(prev => ({
                        ...prev,
                        verificationStatusFilter: e.target.value as VerificationStatus | 'all',
                      }))
                    }
                    className="w-full py-1 px-2 text-xs rounded border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
                  >
                    <option value="all">كل الحالات (موثق ومرشح)</option>
                    <option value="verified">الموثق علمياً فقط</option>
                    <option value="candidate">المرشح للمراجعة فقط</option>
                    <option value="unresolved">غير المحسوم فقط</option>
                    <option value="non_substantive">الشكلي / غير الجوهري فقط</option>
                  </select>
                </div>
              )}
            </div>

            {/* Setting 2: Word Diff Depth & Cross-Verse Stops */}
            <div className="p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/70 dark:border-[#33433F] space-y-2">
              <label className="text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1">
                <FileText className="w-3 h-3 text-[#1A5C5C] dark:text-[#C5A16A]" />
                <span>عمق الفحص والفواصل المتداخلة:</span>
              </label>
              <div className="space-y-1.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wordDiffDepth === 'all'}
                    onChange={e => setWordDiffDepth(e.target.checked ? 'all' : 'reading_only')}
                    className="accent-[#1A5C5C] cursor-pointer"
                  />
                  <span>شمول التوافقات الترميزية والرسمية</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCrossVerseStops}
                    onChange={e => setShowCrossVerseStops(e.target.checked)}
                    className="accent-[#1A5C5C] cursor-pointer"
                  />
                  <span>إظهار نقاط الفواصل المتداخلة (۝)</span>
                </label>
                {setLayerVisibility && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.daggerAlifOnly}
                      onChange={() => toggleLayer('daggerAlifOnly')}
                      className="accent-[#1A5C5C] cursor-pointer"
                    />
                    <span>قصر العرض على الألف الخنجرية (ٰ) فقط</span>
                  </label>
                )}
              </div>
            </div>

            {/* Setting 3: Custom Verse Range Filter */}
            <div className="p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/70 dark:border-[#33433F] space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1">
                  <Eye className="w-3 h-3 text-[#B8935F]" />
                  <span>تحديد نطاق آيات مخصص:</span>
                </label>
                <input
                  type="checkbox"
                  checked={isRangeActive}
                  onChange={e => setIsRangeActive(e.target.checked)}
                  className="accent-[#1A5C5C] cursor-pointer"
                />
              </div>
              <div className="flex items-center gap-1.5 pt-0.5">
                <input
                  type="number"
                  min="1"
                  max={totalVersesCount}
                  disabled={!isRangeActive}
                  value={rangeStartAyah}
                  onChange={e => setRangeStartAyah(Number(e.target.value))}
                  className="w-16 py-1 px-1.5 text-xs text-center rounded border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] disabled:opacity-40"
                  placeholder="من"
                />
                <span className="text-xs text-[#7B8885]">إلى</span>
                <input
                  type="number"
                  min="1"
                  max={totalVersesCount}
                  disabled={!isRangeActive}
                  value={rangeEndAyah}
                  onChange={e => setRangeEndAyah(Number(e.target.value))}
                  className="w-16 py-1 px-1.5 text-xs text-center rounded border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] disabled:opacity-40"
                  placeholder="إلى"
                />
              </div>
            </div>
          </div>

          {/* Independent Scientific Layers & Isolated Performance Layer */}
          {setLayerVisibility && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {/* Substantive & Structural Layers */}
              <div className="lg:col-span-2 p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/70 dark:border-[#33433F] space-y-2">
                <div className="text-[11px] font-bold text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#C5A16A]" />
                  <span>طبقات التصنيف المستقلة (دون تكرار إحصائي):</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.canonical_qiraah}
                      onChange={() => toggleLayer('canonical_qiraah')}
                      className="accent-[#9A7234] cursor-pointer"
                    />
                    <span>قراءة موثقة</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.lexical_variant}
                      onChange={() => toggleLayer('lexical_variant')}
                      className="accent-[#A84B4B] cursor-pointer"
                    />
                    <span>اختلاف لفظي</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.insertion_omission}
                      onChange={() => toggleLayer('insertion_omission')}
                      className="accent-[#A84B4B] cursor-pointer"
                    />
                    <span>زيادة / سقوط كلمة</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.rasm_orthography}
                      onChange={() => toggleLayer('rasm_orthography')}
                      className="accent-[#8B3A62] cursor-pointer"
                    />
                    <span>رسم عثماني</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.diacritic_diff}
                      onChange={() => toggleLayer('diacritic_diff')}
                      className="accent-[#1A5C5C] cursor-pointer"
                    />
                    <span>ضبط وحركات</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.encoding_convention}
                      onChange={() => toggleLayer('encoding_convention')}
                      className="accent-[#2E6F7E] cursor-pointer"
                    />
                    <span>توافق ترميزي</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.waqf_and_mushaf_symbols}
                      onChange={() => toggleLayer('waqf_and_mushaf_symbols')}
                      className="accent-[#2E6F7E] cursor-pointer"
                    />
                    <span>علامات الوقف والرموز</span>
                  </label>
                </div>
              </div>

              {/* Isolated Performance Signals Layer (OFF by default) */}
              <div className="p-2.5 rounded-[6px] bg-[#F7F2E8]/70 dark:bg-[#192220] border border-[#B8935F]/35 space-y-2">
                <div className="text-[11px] font-bold text-[#8C6B37] dark:text-[#C5A16A] flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>الأداء الصوتي والنطقي (معطّل افتراضياً):</span>
                </div>
                <div className="space-y-1 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.performanceSilatMeemJam}
                      onChange={() => toggleLayer('performanceSilatMeemJam')}
                      className="accent-[#8C6B37] cursor-pointer"
                    />
                    <span>صلة ميم الجمع (مُۥٓ)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.performanceMaddBadal}
                      onChange={() => toggleLayer('performanceMaddBadal')}
                      className="accent-[#8C6B37] cursor-pointer"
                    />
                    <span>مد البدل وعلامته</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layerVisibility.performanceTajweedMarks}
                      onChange={() => toggleLayer('performanceTajweedMarks')}
                      className="accent-[#8C6B37] cursor-pointer"
                    />
                    <span>رموز التجويد السياقية (ۢ / ۭ)</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Actions Row */}
          <div className="flex items-center justify-between pt-1 text-xs">
            <div className="flex items-center gap-2">
              {exportControl ? (
                exportControl
              ) : (
                <>
                  {onExportCSV && (
                    <button
                      type="button"
                      onClick={onExportCSV}
                      className="flex items-center gap-1 py-1 px-2.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
                      title="تصدير جدول فروق السورة الحالية كملف CSV"
                    >
                      <Download className="w-3 h-3 text-[#1A5C5C]" />
                      <span>تصدير CSV</span>
                    </button>
                  )}

                  {onPrint && (
                    <button
                      type="button"
                      onClick={onPrint}
                      className="flex items-center gap-1 py-1 px-2.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
                      title="طباعة تقرير مقارنة السورة"
                    >
                      <Printer className="w-3 h-3 text-[#B8935F]" />
                      <span>طباعة التقرير</span>
                    </button>
                  )}
                </>
              )}
            </div>

            {hasActiveAdvancedSettings && (
              <button
                type="button"
                onClick={handleResetDefaults}
                className="flex items-center gap-1 py-1 px-2 rounded text-[#A84B4B] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>إعادة ضبط الخيارات</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
