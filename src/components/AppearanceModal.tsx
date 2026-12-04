import React from 'react';
import { X, RotateCcw, ZoomIn, ZoomOut, Check } from 'lucide-react';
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
  SMALL_FONT_SCALE_PRESETS,
} from '../context/AppearanceContext';
import { useTheme } from '../context/ThemeContext';
import { Modal } from './overlay/Modal';
import { UiExperienceMode } from '../utils/uiExperienceMode';

interface AppearanceModalProps {
  uiExperienceMode?: UiExperienceMode;
  onChangeUiExperienceMode?: (mode: UiExperienceMode) => void;
}

export const AppearanceModal: React.FC<AppearanceModalProps> = ({
  uiExperienceMode = 'default',
  onChangeUiExperienceMode,
}) => {
  const isClassicReader = uiExperienceMode === 'classic-reader';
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
    isAppearanceModalOpen,
    closeAppearanceSettings,
    showLabNavBars,
    setShowLabNavBars,
  } = useAppearance();

  const { theme } = useTheme();
  const isLight = theme === 'light';

  const surfaceCard = isLight
    ? 'bg-[#FBF9F2] border-[#DED8C9]'
    : 'bg-[#162322] border-[#33433F]';

  const subtleBtn = isLight
    ? 'bg-[#F7F4EA] border-[#DED8C9] text-[#53605E] hover:text-[#0F1419] hover:bg-[#EFECE2]'
    : 'bg-[#121C1B] border-[#33433F] text-[#A8BCB9] hover:text-[#F4F0E7] hover:bg-[#1B2A27]';

  return (
    <Modal
      isOpen={isAppearanceModalOpen}
      onClose={closeAppearanceSettings}
      maxWidth="xl"
      ariaLabel="إعدادات المظهر وتكبير الواجهة والخطوط"
      ariaDescribedBy="appearance-settings-title"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0 flex items-center justify-between gap-3">
        <h2
          id="appearance-settings-title"
          className="text-base font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7]"
        >
          المظهر والخطوط
        </h2>

        <button
          type="button"
          onClick={closeAppearanceSettings}
          className={`p-1.5 rounded-[6px] border transition-colors cursor-pointer shrink-0 ${subtleBtn}`}
          title="إغلاق (Esc)"
          aria-label="إغلاق"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {/* 1. طريقة العرض (أول عنصر) */}
        {onChangeUiExperienceMode && (
          <div className={`px-3 py-2.5 rounded-[8px] border flex items-center justify-between gap-3 ${surfaceCard}`}>
            <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              طريقة العرض
            </span>

            <div
              role="group"
              aria-label="طريقة العرض"
              className={`inline-flex items-center p-0.5 rounded-[6px] border shrink-0 ${
                isLight
                  ? 'bg-[#F7F4EA] border-[#DED8C9]'
                  : 'bg-[#121C1B] border-[#33433F]'
              }`}
            >
              <button
                type="button"
                data-ui-mode-option="default"
                onClick={() => onChangeUiExperienceMode('default')}
                aria-pressed={!isClassicReader}
                className={`px-3 py-1 rounded-[4px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  !isClassicReader
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                    : isLight
                      ? 'text-[#53605E] hover:text-[#0F1419]'
                      : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
              >
                واجهة
              </button>
              <button
                type="button"
                data-ui-mode-option="classic-reader"
                onClick={() => onChangeUiExperienceMode('classic-reader')}
                aria-pressed={isClassicReader}
                className={`px-3 py-1 rounded-[4px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  isClassicReader
                    ? 'bg-[#1A5C5C] text-white dark:bg-[#2B7470]'
                    : isLight
                      ? 'text-[#53605E] hover:text-[#0F1419]'
                      : 'text-[#A8BCB9] hover:text-[#F4F0E7]'
                }`}
              >
                شرائط
              </button>
            </div>
          </div>
        )}

        {/* 2. إعدادات المظهر */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#53605E] dark:text-[#A8BCB9]">
              الأحجام الجاهزة
            </span>
            {preset === 'custom' && (
              <span className="text-[11px] font-mono text-[#8C6B37] dark:text-[#C5A16A]">
                مخصص
              </span>
            )}
          </div>

          <div className="grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,110px),1fr))] gap-1.5">
            {APPEARANCE_PRESETS.map((p) => {
              const isSelected = preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-2.5 py-2 rounded-[6px] border text-right transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] dark:bg-[#2B7470] dark:border-[#2B7470]'
                      : isLight
                        ? 'bg-[#FBF9F2] hover:bg-[#F1ECE0] border-[#DED8C9] text-[#0F1419]'
                        : 'bg-[#162322] hover:bg-[#1D2E2B] border-[#33433F] text-[#F4F0E7]'
                  }`}
                >
                  <span className="text-[11px] font-bold truncate">{p.label}</span>
                  <span
                    className={`text-[11px] font-mono tabular-nums shrink-0 ${
                      isSelected ? 'text-[#E0CFAE]' : 'text-[#7B8885] dark:text-[#8B9B96]'
                    }`}
                  >
                    {p.uiScale}٪
                  </span>
                </button>
              );
            })}
          </div>

          <div className={`px-3 py-2.5 rounded-[8px] border flex items-center justify-between gap-3 ${surfaceCard}`}>
            <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              أشرطة المختبرات العلوية
            </span>

            <button
              type="button"
              role="switch"
              aria-checked={showLabNavBars}
              aria-label="أشرطة المختبرات العلوية"
              onClick={() => setShowLabNavBars(!showLabNavBars)}
              className="inline-flex items-center gap-2 cursor-pointer shrink-0"
            >
              <span className="text-[11px] font-medium text-[#53605E] dark:text-[#A8BCB9]">
                {showLabNavBars ? 'ظاهر' : 'مخفي'}
              </span>
              <span
                className={`inline-flex items-center w-9 h-5 rounded-full p-0.5 transition-colors ${
                  showLabNavBars
                    ? 'bg-[#1A5C5C] dark:bg-[#2B7470] justify-end'
                    : 'bg-[#DED8C9] dark:bg-[#2A3B38] justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
              </span>
            </button>
          </div>
        </section>

        {/* 3. إعدادات تكبير الواجهة */}
        <section className={`p-3 rounded-[8px] border space-y-2 ${surfaceCard}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
              حجم الواجهة
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setUiScale(uiScale - 10, true)}
                disabled={uiScale <= MIN_UI_SCALE}
                aria-label="تصغير الواجهة"
                title="تصغير 10٪ (Ctrl -)"
                className={`p-1 rounded-[5px] border disabled:opacity-30 cursor-pointer transition-colors ${subtleBtn}`}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="min-w-[52px] text-center font-mono tabular-nums font-bold text-xs text-[#1A5C5C] dark:text-[#C5A16A]">
                {uiScale}٪
              </span>
              <button
                type="button"
                onClick={() => setUiScale(uiScale + 10, true)}
                disabled={uiScale >= MAX_UI_SCALE}
                aria-label="تكبير الواجهة"
                title="تكبير 10٪ (Ctrl +)"
                className={`p-1 rounded-[5px] border disabled:opacity-30 cursor-pointer transition-colors ${subtleBtn}`}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <input
            type="range"
            aria-label="التحكم في حجم الواجهة"
            min={MIN_UI_SCALE}
            max={MAX_UI_SCALE}
            step="5"
            value={uiScale}
            onChange={(e) => setUiScale(Number(e.target.value))}
            className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-[#1A5C5C] dark:accent-[#B8935F] bg-[#E5DFCE] dark:bg-[#203633]"
          />
        </section>

        {/* 4. إعدادات الخطوط */}
        <section
          className={`rounded-[8px] border divide-y ${surfaceCard} ${
            isLight ? 'divide-[#DED8C9]/70' : 'divide-[#33433F]/70'
          }`}
        >
          {/* Large Font */}
          <div className="p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  الخط الكبير
                </span>
                <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                  العناوين والقرآن
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFontScale(fontScale - 10, true)}
                  disabled={fontScale <= MIN_FONT_SCALE}
                  aria-label="تصغير الخط الكبير"
                  className={`p-1 rounded-[5px] border disabled:opacity-30 cursor-pointer transition-colors ${subtleBtn}`}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span
                  data-testid="large-font-scale-value"
                  className="min-w-[52px] text-center font-mono tabular-nums font-bold text-xs text-[#8C6B37] dark:text-[#C5A16A]"
                >
                  {fontScale}٪
                </span>
                <button
                  type="button"
                  onClick={() => setFontScale(fontScale + 10, true)}
                  disabled={fontScale >= MAX_FONT_SCALE}
                  aria-label="تكبير الخط الكبير"
                  className={`p-1 rounded-[5px] border disabled:opacity-30 cursor-pointer transition-colors ${subtleBtn}`}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <input
              type="range"
              aria-label="التحكم في حجم الخط الكبير"
              min={MIN_FONT_SCALE}
              max={MAX_FONT_SCALE}
              step="5"
              value={fontScale}
              onChange={(e) => setFontScale(Number(e.target.value))}
              className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-[#B8935F] bg-[#E5DFCE] dark:bg-[#203633]"
            />

            <div className="flex items-center gap-1 flex-wrap">
              {FONT_SCALE_PRESETS.map((p) => {
                const isSelected = fontScale === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setFontScale(p.value, true)}
                    className={`px-2 py-0.5 rounded-[4px] text-[10px] font-mono tabular-nums border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#B8935F] text-[#0F1419] border-[#B8935F] font-bold'
                        : subtleBtn
                    }`}
                  >
                    {p.value}٪
                  </button>
                );
              })}
            </div>
          </div>

          {/* Small Font */}
          <div className="p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                  الخط الصغير
                </span>
                <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                  التفاصيل والأرقام
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSmallFontScale(smallFontScale - 10, true)}
                  disabled={smallFontScale <= MIN_SMALL_FONT_SCALE}
                  aria-label="تصغير الخط الصغير"
                  className={`p-1 rounded-[5px] border disabled:opacity-30 cursor-pointer transition-colors ${subtleBtn}`}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span
                  data-testid="small-font-scale-value"
                  className="min-w-[52px] text-center font-mono tabular-nums font-bold text-xs text-[#1A5C5C] dark:text-[#79A9A0]"
                >
                  {smallFontScale}٪
                </span>
                <button
                  type="button"
                  onClick={() => setSmallFontScale(smallFontScale + 10, true)}
                  disabled={smallFontScale >= MAX_SMALL_FONT_SCALE}
                  aria-label="تكبير الخط الصغير"
                  className={`p-1 rounded-[5px] border disabled:opacity-30 cursor-pointer transition-colors ${subtleBtn}`}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <input
              type="range"
              aria-label="التحكم في حجم الخط الصغير"
              min={MIN_SMALL_FONT_SCALE}
              max={MAX_SMALL_FONT_SCALE}
              step="5"
              value={smallFontScale}
              onChange={(e) => setSmallFontScale(Number(e.target.value))}
              className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-[#1A5C5C] dark:accent-[#79A9A0] bg-[#E5DFCE] dark:bg-[#203633]"
            />

            <div className="flex items-center gap-1 flex-wrap">
              {SMALL_FONT_SCALE_PRESETS.map((p) => {
                const isSelected = smallFontScale === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setSmallFontScale(p.value, true)}
                    className={`px-2 py-0.5 rounded-[4px] text-[10px] font-mono tabular-nums border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] font-bold'
                        : subtleBtn
                    }`}
                  >
                    {p.value}٪
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Live Preview */}
        <section className="space-y-1.5">
          <span className="text-xs font-bold text-[#53605E] dark:text-[#A8BCB9]">
            معاينة
          </span>
          <div className={`p-3 rounded-[8px] border space-y-1.5 ${surfaceCard}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-heading font-bold text-base text-[#1A5C5C] dark:text-[#C5A16A]">
                سورة الفاتحة
              </span>
              <span className="text-[11px] font-mono text-[#7B8885] dark:text-[#8B9B96]">
                7 آيات · 29 كلمة
              </span>
            </div>
            <p className="font-quran text-lg leading-relaxed text-[#0F1419] dark:text-[#F4F0E7]">
              بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ۝ ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ ۝
            </p>
          </div>
        </section>

        {/* Quiet Shortcuts Line */}
        <div className="flex items-center justify-center gap-3 text-[10px] font-mono text-[#7B8885] dark:text-[#8B9B96] pt-0.5 flex-wrap">
          <span>تكبير: Ctrl +</span>
          <span aria-hidden="true">·</span>
          <span>تصغير: Ctrl -</span>
          <span aria-hidden="true">·</span>
          <span>افتراضي: Ctrl 0</span>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={resetDefaults}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border text-xs font-bold transition-colors cursor-pointer ${subtleBtn}`}
          title="استعادة الافتراضي (Ctrl + 0)"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#B8935F]" />
          <span>استعادة الافتراضي</span>
        </button>

        <button
          type="button"
          onClick={closeAppearanceSettings}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#358A85] text-[#F4F0E7] font-bold text-xs transition-colors cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>تم</span>
        </button>
      </div>
    </Modal>
  );
};
