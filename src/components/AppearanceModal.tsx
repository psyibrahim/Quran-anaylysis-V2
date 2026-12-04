import React from 'react';
import {
  X,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Type,
  SlidersHorizontal,
  Check,
  Maximize2,
  Monitor,
  Layers,
  Eye,
  Keyboard,
  PanelTop
} from 'lucide-react';
import { 
  useAppearance, 
  APPEARANCE_PRESETS, 
  MIN_UI_SCALE, 
  MAX_UI_SCALE, 
  MIN_FONT_SCALE, 
  MAX_FONT_SCALE,
  MIN_SMALL_FONT_SCALE,
  MAX_SMALL_FONT_SCALE,
  FONT_SCALE_PRESETS,
  SMALL_FONT_SCALE_PRESETS
} from '../context/AppearanceContext';
import { useTheme } from '../context/ThemeContext';
import { ManuscriptCorner } from './ui/ManuscriptCorner';
import { Modal } from './overlay/Modal';

export const AppearanceModal: React.FC = () => {
  const { 
    uiScale, 
    fontScale, 
    smallFontScale,
    preset, 
    setUiScale, 
    setFontScale, 
    setSmallFontScale,
    applyPreset, 
    resetDefaults, 
    zoomIn,
    zoomOut,
    isAppearanceModalOpen, 
    closeAppearanceSettings,
    showLabNavBars,
    setShowLabNavBars
  } = useAppearance();

  const { theme } = useTheme();
  const isLight = theme === 'light';

  return (
    <Modal
      isOpen={isAppearanceModalOpen}
      onClose={closeAppearanceSettings}
      maxWidth="2xl"
      ariaLabel="إعدادات حجم الواجهة والخطوط وتسهيل القراءة"
      ariaDescribedBy="appearance-settings-title"
    >
      <ManuscriptCorner position="top-right" />
      <ManuscriptCorner position="top-left" />
      <ManuscriptCorner position="bottom-right" />
      <ManuscriptCorner position="bottom-left" />


        {/* Modal Header */}
        <div className="p-3.5 sm:p-5 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[8px] bg-[#1A5C5C]/10 dark:bg-[#1A5C5C]/25 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/20 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5 text-[#1A5C5C] dark:text-[#B8935F]" />
            </div>
            <div>
              <h2 id="appearance-settings-title" className="text-lg font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                إعدادات المظهر وتكبير الواجهة والخطوط
              </h2>
              <p className="text-xs text-[#53605E] dark:text-[#A8BCB9]">
                نظام مركزي موحد من فئتين مستقلتين للخطوط (الخط الكبير والخط الصغير) مع عزل تام عن أبعاد الشاشة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAppearanceSettings}
            className="p-1.5 sm:p-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] dark:hover:text-[#F4F0E7] hover:bg-[#EFECE2] transition-colors cursor-pointer shrink-0"
            title="إغلاق النافذة (Esc)"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Settings Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-5 min-h-0 text-sm">
          
          {/* Section 1: Ready Presets (الأحجام الجاهزة) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#B8935F]" />
                الأحجام الجاهزة (بما فيها مستويات ضعاف البصر)
              </span>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                {preset === 'custom' ? 'وضع مخصص' : 'نمط سريع'}
              </span>
            </div>

            <div className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr))] gap-2">
              {APPEARANCE_PRESETS.map((p) => {
                const isSelected = preset === p.id;
                const isLowVisionPreset = p.id === 'accessible' || p.id === 'maximum' || p.id === 'ultra';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`p-2.5 rounded-[8px] border text-right transition-all cursor-pointer flex flex-col justify-between min-h-[68px] ${
                      isSelected
                        ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470] shadow-xs'
                        : isLight
                          ? 'bg-[#FBF9F2] hover:bg-[#F4F0E4] border-[#DED8C9] text-[#0F1419]'
                          : 'bg-[#162322] hover:bg-[#1D2E2B] border-[#33433F] text-[#F4F0E7]'
                    } ${isLowVisionPreset && !isSelected ? 'ring-1 ring-[#B8935F]/30' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs font-sans-arabic flex items-center gap-1">
                        {p.label}
                        {isLowVisionPreset && (
                          <span className={`text-[9px] px-1 py-0.2 rounded font-mono ${isSelected ? 'bg-white/20 text-white' : 'bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A]'}`}>
                            خاص
                          </span>
                        )}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#B8935F]" />}
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <span className={`text-[10px] font-mono ${isSelected ? 'text-[#E0CFAE]' : 'text-[#7B8885] dark:text-[#8B9B96]'}`}>
                        {p.uiScale}٪
                      </span>
                      <span className={`text-[9px] truncate max-w-[120px] ${isSelected ? 'text-white/80' : 'text-[#53605E] dark:text-[#A8BCB9]'}`}>
                        {p.id === 'accessible' ? 'ضعاف البصر' : p.id === 'maximum' ? 'تكبير فائق' : p.id === 'ultra' ? 'أقصى تكبير' : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: UI Scale Control (حجم الواجهة بالكامل - نطاق موسع حتى 400%) */}
          <div className={`p-4 rounded-[8px] border space-y-3 ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#162322] border-[#33433F]'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-[#1A5C5C] dark:text-[#B8935F]" />
                  <span className="font-bold text-sm font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    1. تكبير وتصغير واجهة التطبيق بالكامل (UI Scale)
                  </span>
                </div>
                <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                  يكبر ويصغر كافة عناصر التطبيق بالتناسب: الواجهة، الأزرار، الأيقونات، القوائم، الحقول، والجداول حتى 400٪.
                </p>
              </div>

              <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setUiScale(uiScale - 10, true)}
                  disabled={uiScale <= MIN_UI_SCALE}
                  className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] disabled:opacity-30 cursor-pointer transition-colors"
                  title="تصغير الواجهة 10٪ (Ctrl -)"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="px-3 py-1 rounded-[6px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/25 font-mono font-bold text-sm min-w-[62px] text-center">
                  {uiScale}٪
                </span>
                <button
                  type="button"
                  onClick={() => setUiScale(uiScale + 10, true)}
                  disabled={uiScale >= MAX_UI_SCALE}
                  className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] disabled:opacity-30 cursor-pointer transition-colors"
                  title="تكبير الواجهة 10٪ (Ctrl +)"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Slider with Wide Range (75% to 400%) */}
            <div className="space-y-1.5">
              <input
                type="range"
                min={MIN_UI_SCALE}
                max={MAX_UI_SCALE}
                step="5"
                value={uiScale}
                onChange={(e) => setUiScale(Number(e.target.value))}
                className="w-full h-2.5 rounded-lg appearance-none cursor-pointer accent-[#1A5C5C] dark:accent-[#B8935F] bg-[#E5DFCE] dark:bg-[#203633]"
              />
              <div className="flex justify-between text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96] px-0.5">
                <span>75٪</span>
                <span>120٪ (افتراضي)</span>
                <span>200٪ (ضعاف البصر)</span>
                <span>300٪ (فائق)</span>
                <span>400٪ (أقصى حد)</span>
              </div>
            </div>
          </div>

          {/* Section 3: Category 1 — Independent Large Font Scale Control */}
          <div className={`p-4 rounded-[8px] border space-y-3 ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#162322] border-[#33433F]'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Type className="w-4 h-4 text-[#B8935F]" />
                  <span className="font-bold text-sm font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    2. الفئة الأولى: الخط الكبير (العناوين، النصوص الأساسية، والقرآن)
                  </span>
                </div>
                <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                  يتحكم بصورة مستقلة في العناوين الرئيسية والفرعية، والنصوص المقروءة، والآيات القرآنية دون التأثير في الخط الصغير أو حجم النافذة.
                </p>
              </div>

              <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setFontScale(fontScale - 10, true)}
                  disabled={fontScale <= MIN_FONT_SCALE}
                  aria-label="تصغير الخط الكبير"
                  className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] disabled:opacity-30 cursor-pointer transition-colors"
                  title="تصغير الخط الكبير 10٪"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span
                  data-testid="large-font-scale-value"
                  className="px-3 py-1 rounded-[6px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 font-mono font-bold text-sm min-w-[62px] text-center"
                >
                  {fontScale}٪
                </span>
                <button
                  type="button"
                  onClick={() => setFontScale(fontScale + 10, true)}
                  disabled={fontScale >= MAX_FONT_SCALE}
                  aria-label="تكبير الخط الكبير"
                  className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] disabled:opacity-30 cursor-pointer transition-colors"
                  title="تكبير الخط الكبير 10٪"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Slider with Wide Range (75% to 400%) */}
            <div className="space-y-1.5">
              <input
                type="range"
                aria-label="التحكم في حجم الخط الكبير"
                min={MIN_FONT_SCALE}
                max={MAX_FONT_SCALE}
                step="5"
                value={fontScale}
                onChange={(e) => setFontScale(Number(e.target.value))}
                className="w-full h-2.5 rounded-lg appearance-none cursor-pointer accent-[#B8935F] bg-[#E5DFCE] dark:bg-[#203633]"
              />
              <div className="flex justify-between text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96] px-0.5">
                <span>75٪ (أدق)</span>
                <span>120٪ (افتراضي)</span>
                <span>200٪ (كبير)</span>
                <span>300٪ (فائق)</span>
                <span>400٪ (أقصى حد)</span>
              </div>
            </div>

            {/* Quick scale shortcuts for large text */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[#DED8C9]/40 dark:border-[#33433F]/40">
              <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] ml-1">خيارات سريعة للخط الكبير:</span>
              {FONT_SCALE_PRESETS.map((p) => {
                const isSelected = fontScale === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setFontScale(p.value, true)}
                    className={`px-2 py-0.5 rounded-[4px] text-[10px] font-mono transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-[#B8935F] text-[#0F1419] border-[#B8935F] font-bold shadow-2xs'
                        : isLight
                          ? 'bg-[#FAF8F2] hover:bg-[#EFECE2] text-[#53605E] border-[#DED8C9]'
                          : 'bg-[#121C1B] hover:bg-[#1E2D2A] text-[#A8BCB9] border-[#33433F]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 4: Category 2 — Independent Small Font Scale Control */}
          <div className={`p-4 rounded-[8px] border space-y-3 ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#162322] border-[#33433F]'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Type className="w-4 h-4 text-[#1A5C5C] dark:text-[#79A9A0]" />
                  <span className="font-bold text-sm font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    3. الفئة الثانية: الخط الصغير (البيانات الوصفية والأرقام والتفاصيل)
                  </span>
                </div>
                <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                  مقياس مستقل للمعلومات الثانوية، الأوصاف المساعدة، البيانات الوصفية، الأرقام والتسميات المساندة في البطاقات والجداول دون التأثير في الخط الكبير.
                </p>
              </div>

              <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setSmallFontScale(smallFontScale - 10, true)}
                  disabled={smallFontScale <= MIN_SMALL_FONT_SCALE}
                  aria-label="تصغير الخط الصغير"
                  className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] disabled:opacity-30 cursor-pointer transition-colors"
                  title="تصغير الخط الصغير 10٪"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span
                  data-testid="small-font-scale-value"
                  className="px-3 py-1 rounded-[6px] bg-[#1A5C5C]/15 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/30 font-mono font-bold text-sm min-w-[62px] text-center"
                >
                  {smallFontScale}٪
                </span>
                <button
                  type="button"
                  onClick={() => setSmallFontScale(smallFontScale + 10, true)}
                  disabled={smallFontScale >= MAX_SMALL_FONT_SCALE}
                  aria-label="تكبير الخط الصغير"
                  className="p-1.5 rounded-[5px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] disabled:opacity-30 cursor-pointer transition-colors"
                  title="تكبير الخط الصغير 10٪"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Slider with Wide Range (75% to 400%) */}
            <div className="space-y-1.5">
              <input
                type="range"
                aria-label="التحكم في حجم الخط الصغير"
                min={MIN_SMALL_FONT_SCALE}
                max={MAX_SMALL_FONT_SCALE}
                step="5"
                value={smallFontScale}
                onChange={(e) => setSmallFontScale(Number(e.target.value))}
                className="w-full h-2.5 rounded-lg appearance-none cursor-pointer accent-[#1A5C5C] dark:accent-[#79A9A0] bg-[#E5DFCE] dark:bg-[#203633]"
              />
              <div className="flex justify-between text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96] px-0.5">
                <span>75٪ (دقيق)</span>
                <span>120٪ (افتراضي)</span>
                <span>150٪ (واضح)</span>
                <span>200٪ (كبير)</span>
                <span>400٪ (أقصى حد)</span>
              </div>
            </div>

            {/* Quick scale shortcuts for small text */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[#DED8C9]/40 dark:border-[#33433F]/40">
              <span className="text-[10px] text-[#53605E] dark:text-[#A8BCB9] ml-1">خيارات سريعة للخط الصغير:</span>
              {SMALL_FONT_SCALE_PRESETS.map((p) => {
                const isSelected = smallFontScale === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setSmallFontScale(p.value, true)}
                    className={`px-2 py-0.5 rounded-[4px] text-[10px] font-mono transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] font-bold shadow-2xs'
                        : isLight
                          ? 'bg-[#FAF8F2] hover:bg-[#EFECE2] text-[#53605E] border-[#DED8C9]'
                          : 'bg-[#121C1B] hover:bg-[#1E2D2A] text-[#A8BCB9] border-[#33433F]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 5: Keyboard Shortcuts Panel (اختصارات لوحة المفاتيح) */}
          <div className="p-3.5 rounded-[8px] border border-[#B8935F]/30 bg-[#B8935F]/10 dark:bg-[#B8935F]/15 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A] shrink-0" />
              <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A] font-sans-arabic">
                اختصارات لوحة المفاتيح السريعة (في أي وقت داخل التطبيق)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-sans-arabic">
              <div className="flex items-center justify-between p-2 rounded-[6px] bg-white/70 dark:bg-black/25 border border-[#DED8C9] dark:border-[#33433F]">
                <span className="text-[11px] text-[#53605E] dark:text-[#A8BCB9]">تكبير الواجهة:</span>
                <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/20">
                  Ctrl + Plus
                </span>
              </div>

              <div className="flex items-center justify-between p-2 rounded-[6px] bg-white/70 dark:bg-black/25 border border-[#DED8C9] dark:border-[#33433F]">
                <span className="text-[11px] text-[#53605E] dark:text-[#A8BCB9]">تصغير الواجهة:</span>
                <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/20">
                  Ctrl + Minus
                </span>
              </div>

              <div className="flex items-center justify-between p-2 rounded-[6px] bg-white/70 dark:bg-black/25 border border-[#DED8C9] dark:border-[#33433F]">
                <span className="text-[11px] text-[#53605E] dark:text-[#A8BCB9]">الحجم الافتراضي:</span>
                <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#C5A16A] border border-[#1A5C5C]/20">
                  Ctrl + 0
                </span>
              </div>
            </div>
          </div>

          {/* Section 6: Live Interactive Preview Card */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#53605E] dark:text-[#A8BCB9]">
              <Eye className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#B8935F]" />
              <span>معاينة حية فورية للتأثير (نص قرآني ونصوص إحصائية صغيرة)</span>
            </div>

            <div className={`p-3.5 rounded-[8px] border transition-all ${
              isLight ? 'bg-[#F7F4EA] border-[#DED8C9]' : 'bg-[#121C1B] border-[#203633]'
            }`}>
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70">
                <span className="font-heading font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                  سورة الفاتحة (فئة الخط الكبير)
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] font-bold">
                  7 آيات · 29 كلمة · 139 حرفاً
                </span>
              </div>

              <p className="font-quran text-lg leading-relaxed text-[#0F1419] dark:text-[#F4F0E7]">
                بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ۝ ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ ۝ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ۝
              </p>

              <div className="flex items-center gap-2 mt-3 pt-2 border-t border-[#DED8C9]/50 dark:border-[#33433F]/50 flex-wrap text-xs">
                <span className="px-2 py-1 rounded-[4px] bg-[#EFECE2] dark:bg-[#162E2B] text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic text-[11px]">
                  الواجهة: <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">{uiScale}٪</strong>
                </span>
                <span className="px-2 py-1 rounded-[4px] bg-[#EFECE2] dark:bg-[#162E2B] text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic text-[11px]">
                  الخط الكبير: <strong className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">{fontScale}٪</strong>
                </span>
                <span className="px-2 py-1 rounded-[4px] bg-[#EFECE2] dark:bg-[#162E2B] text-[#53605E] dark:text-[#A8BCB9] font-sans-arabic text-[11px]">
                  الخط الصغير: <strong className="font-mono text-[#1A5C5C] dark:text-[#79A9A0]">{smallFontScale}٪</strong>
                </span>
                <span className="text-[10px] text-[#2E7D5A] font-bold mr-auto">
                  ✓ تنعكس التغييرات فوراً في جميع الصفحات
                </span>
              </div>
            </div>
          </div>

          {/* Section 7: Optional Top Lab & Sub-Tools Bars Preference */}
          <div className={`p-4 rounded-[8px] border space-y-3 ${
            isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#162322] border-[#33433F]'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <PanelTop className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0" />
                  <span className="font-bold text-sm font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]">
                    4. شريطا المختبرات والأدوات الفرعية أعلى مساحة العمل
                  </span>
                </div>
                <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                  يُخفى الشريطان افتراضياً لتوسيع مساحة العمل والاكتفاء بزر الرئيسية للتبديل بين المختبرات. يمكنك إظهارهما هنا للتنقل المباشر من الشريط العلوي.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={showLabNavBars}
                aria-label="تبديل إظهار شريطي المختبرات والأدوات الفرعية"
                onClick={() => setShowLabNavBars(!showLabNavBars)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[6px] border text-xs font-bold font-sans-arabic transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  showLabNavBars
                    ? 'bg-[#1A5C5C] text-[#F4F0E7] border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470]'
                    : isLight
                      ? 'bg-[#F7F4EA] text-[#53605E] border-[#DED8C9] hover:border-[#1A5C5C]/50 hover:text-[#0F1419]'
                      : 'bg-[#121C1B] text-[#A8BCB9] border-[#33433F] hover:border-[#C5A16A]/50 hover:text-[#F4F0E7]'
                }`}
              >
                <span
                  className={`inline-flex items-center w-8 h-4 rounded-full p-0.5 transition-colors ${
                    showLabNavBars
                      ? 'bg-white/25 justify-end'
                      : 'bg-[#DED8C9] dark:bg-[#2A3B38] justify-start'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full bg-white shadow-2xs" />
                </span>
                <span>{showLabNavBars ? 'مُظهر' : 'مخفي (الافتراضي)'}</span>
              </button>
            </div>
          </div>

          {/* Section 8: Desktop Maximized Notice */}
          <div className="p-3 rounded-[8px] border border-[#1A5C5C]/20 bg-[#1A5C5C]/5 dark:bg-[#1A5C5C]/10 text-xs flex items-start gap-2.5">
            <Maximize2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A] font-sans-arabic">
                التشغيل المكبّر تلقائياً لسطح المكتب (Maximized Window)
              </span>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
                التطبيق مُهيأ ليفتح تلقائياً في وضع التكبير المعتاد (Maximized) مع إبقاء شريط مهام Windows وأزرار التحكم بالنافذة متاحة، وتتكيف كافة العناصر والقوائم تلقائياً مع تغييرات حجم النافذة.
              </p>
            </div>
          </div>

        </div>

        {/* Modal Footer Controls */}
        <div className={`p-3.5 sm:p-5 border-t shrink-0 flex items-center justify-between gap-3 ${
          isLight ? 'bg-[#FBF9F2] border-[#DED8C9]' : 'bg-[#162322] border-[#33433F]'
        }`}>
          {/* Reset Defaults Button */}
          <button
            type="button"
            onClick={resetDefaults}
            className="flex items-center gap-1.5 px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] hover:text-[#0F1419] dark:text-[#A8BCB9] dark:hover:text-[#F4F0E7] text-xs font-bold transition-colors cursor-pointer"
            title="إعادة ضبط حجم الواجهة والخطوط إلى الوضع الافتراضي (120٪) - اختصار Ctrl + 0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#B8935F]" />
            <span>استعادة الافتراضي (Ctrl 0)</span>
          </button>

          {/* Confirm & Close Button */}
          <button
            type="button"
            onClick={closeAppearanceSettings}
            className="flex items-center gap-2 px-5 py-2 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] text-[#F4F0E7] font-bold text-sm shadow-xs transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>تم واعتماد</span>
          </button>
        </div>
    </Modal>
  );
};

