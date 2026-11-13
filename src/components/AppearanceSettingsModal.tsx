import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  X, 
  Sliders, 
  Maximize2, 
  RotateCcw, 
  ZoomIn, 
  ZoomOut, 
  Type, 
  Monitor, 
  Check, 
  Sparkles,
  Layers,
  CheckCircle2
} from 'lucide-react';
import { useAppearance, UI_SCALE_PRESETS, FONT_SCALE_PRESETS } from '../context/AppearanceContext';
import { useTheme } from '../context/ThemeContext';

export const AppearanceSettingsModal: React.FC = () => {
  const {
    uiScale,
    fontScale,
    autoMaximize,
    isSettingsModalOpen,
    setIsSettingsModalOpen,
    setUiScale,
    setFontScale,
    setAutoMaximize,
    resetDefaults,
    maximizeWindow,
    zoomIn,
    zoomOut,
  } = useAppearance();

  const { theme } = useTheme();
  const [maximizeFeedback, setMaximizeFeedback] = useState<string | null>(null);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isSettingsModalOpen) {
        setIsSettingsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSettingsModalOpen, setIsSettingsModalOpen]);

  if (!isSettingsModalOpen) return null;

  const handleManualMaximize = () => {
    const ok = maximizeWindow();
    setMaximizeFeedback(ok ? 'تم طلب تكبير النافذة للاستفادة الكاملة من الشاشة' : 'تم استدعاء أمر التكبير');
    setTimeout(() => setMaximizeFeedback(null), 3000);
  };

  const isDefault = uiScale === 100 && fontScale === 100 && autoMaximize;

  if (!isSettingsModalOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div 
      className="fixed inset-0 z-[99999] flex flex-col items-center justify-start p-2.5 sm:p-5 bg-black/60 backdrop-blur-xs font-sans-arabic overflow-y-auto overscroll-contain"
      onClick={() => setIsSettingsModalOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="appearance-settings-title"
    >
      <div 
        className="w-full max-w-2xl max-h-[calc(100vh-2.5rem)] max-h-[calc(100dvh-2.5rem)] my-auto flex flex-col bg-[#FAF8F2] dark:bg-[#112220] rounded-[10px] border border-[#DED8C9] dark:border-[#235251] shadow-2xl overflow-hidden text-right"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#DED8C9] dark:border-[#235251] bg-[#F1ECE0] dark:bg-[#0D1D1C] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-[6px] bg-[#1A5C5C]/10 dark:bg-[#B8935F]/15 border border-[#1A5C5C]/20 dark:border-[#B8935F]/30 text-[#1A5C5C] dark:text-[#C5A16A]">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 id="appearance-settings-title" className="text-base font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                إعدادات المظهر وتكبير الواجهة والخطوط
              </h2>
              <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                تخصيص أبعاد الواجهة وحجم الخطوط لراحة القراءة على شاشات الحواسيب والأجهزة المختلفة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSettingsModalOpen(false)}
            className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#E2DDCF] dark:hover:bg-[#163836] transition-colors cursor-pointer"
            aria-label="إغلاق نافذة الإعدادات"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body (Scrollable) */}
        <div className="p-4 sm:p-6 space-y-6 overflow-y-auto">

          {/* 1. Full UI Scale Section */}
          <div className="p-4 rounded-[8px] bg-[#F7F4EA] dark:bg-[#142A28] border border-[#DED8C9] dark:border-[#235251] space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Monitor className="w-4 h-4 text-[#1A5C5C] dark:text-[#B8935F]" />
                <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                  حجم واجهة الاستخدام بالكامل (UI Scale)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-[4px] bg-[#1A5C5C] text-white dark:bg-[#B8935F] dark:text-[#0B1716]">
                  {uiScale}%
                </span>
              </div>
            </div>

            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              يكبّر أو يُصغّر كافة عناصر الواجهة بنسب متوازنة (القوائم، الأزرار، الأيقونات، البطاقات، الجداول، والمسافات).
            </p>

            {/* UI Scale Presets */}
            <div className="grid grid-cols-5 gap-1.5 pt-1">
              {UI_SCALE_PRESETS.map((preset) => {
                const isSelected = uiScale === preset.value;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setUiScale(preset.value)}
                    className={`py-1.5 px-2 rounded-[5px] text-xs font-medium border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] dark:bg-[#B8935F] dark:text-[#0B1716] dark:border-[#B8935F] font-bold shadow-xs'
                        : 'bg-[#FAF8F2] dark:bg-[#183432] text-[#3A4A47] dark:text-[#C7CEC9] border-[#DED8C9] dark:border-[#2A6361] hover:border-[#1A5C5C]/50 dark:hover:border-[#B8935F]/60 hover:bg-[#EFECE2] dark:hover:bg-[#1C3E3B]'
                    }`}
                  >
                    <span className="block truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Fine-Tuning Slider + Increments */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={zoomOut}
                disabled={uiScale <= 75}
                className="p-1.5 rounded-[5px] bg-[#FAF8F2] dark:bg-[#183432] border border-[#DED8C9] dark:border-[#2A6361] text-[#3A4A47] dark:text-[#C7CEC9] hover:bg-[#EFECE2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                title="تصغير 5%"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <input
                type="range"
                min="75"
                max="150"
                step="5"
                value={uiScale}
                onChange={(e) => setUiScale(Number(e.target.value))}
                className="w-full accent-[#1A5C5C] dark:accent-[#B8935F] cursor-pointer h-2 bg-[#E2DDCF] dark:bg-[#1B3A38] rounded-lg"
                aria-label="شريط تمرير تكبير الواجهة"
              />

              <button
                type="button"
                onClick={zoomIn}
                disabled={uiScale >= 150}
                className="p-1.5 rounded-[5px] bg-[#FAF8F2] dark:bg-[#183432] border border-[#DED8C9] dark:border-[#2A6361] text-[#3A4A47] dark:text-[#C7CEC9] hover:bg-[#EFECE2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                title="تكبير 5%"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 2. Independent Font Scale Section */}
          <div className="p-4 rounded-[8px] bg-[#F7F4EA] dark:bg-[#142A28] border border-[#DED8C9] dark:border-[#235251] space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-[#1A5C5C] dark:text-[#B8935F]" />
                <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                  حجم الخطوط والنصوص (Font Size)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-[4px] bg-[#1A5C5C] text-white dark:bg-[#B8935F] dark:text-[#0B1716]">
                  {fontScale}%
                </span>
              </div>
            </div>

            <p className="text-xs text-[#53605E] dark:text-[#A8BCB9] leading-relaxed">
              يكبّر أو يُصغّر النصوص القرآنية والعناوين وأرقام الإحصاءات بشكل مستقل عن أبعاد باقي عناصر الواجهة.
            </p>

            {/* Font Scale Presets */}
            <div className="grid grid-cols-5 gap-1.5 pt-1">
              {FONT_SCALE_PRESETS.map((preset) => {
                const isSelected = fontScale === preset.value;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setFontScale(preset.value)}
                    className={`py-1.5 px-2 rounded-[5px] text-xs font-medium border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A5C5C] text-white border-[#1A5C5C] dark:bg-[#B8935F] dark:text-[#0B1716] dark:border-[#B8935F] font-bold shadow-xs'
                        : 'bg-[#FAF8F2] dark:bg-[#183432] text-[#3A4A47] dark:text-[#C7CEC9] border-[#DED8C9] dark:border-[#2A6361] hover:border-[#1A5C5C]/50 dark:hover:border-[#B8935F]/60 hover:bg-[#EFECE2] dark:hover:bg-[#1C3E3B]'
                    }`}
                  >
                    <span className="block truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Fine-Tuning Slider + Increments */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFontScale((prev) => Math.max(80, prev - 5))}
                disabled={fontScale <= 80}
                className="p-1.5 rounded-[5px] bg-[#FAF8F2] dark:bg-[#183432] border border-[#DED8C9] dark:border-[#2A6361] text-[#3A4A47] dark:text-[#C7CEC9] hover:bg-[#EFECE2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                title="تصغير الخط 5%"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <input
                type="range"
                min="80"
                max="150"
                step="5"
                value={fontScale}
                onChange={(e) => setFontScale(Number(e.target.value))}
                className="w-full accent-[#1A5C5C] dark:accent-[#B8935F] cursor-pointer h-2 bg-[#E2DDCF] dark:bg-[#1B3A38] rounded-lg"
                aria-label="شريط تمرير تكبير الخطوط"
              />

              <button
                type="button"
                onClick={() => setFontScale((prev) => Math.min(150, prev + 5))}
                disabled={fontScale >= 150}
                className="p-1.5 rounded-[5px] bg-[#FAF8F2] dark:bg-[#183432] border border-[#DED8C9] dark:border-[#2A6361] text-[#3A4A47] dark:text-[#C7CEC9] hover:bg-[#EFECE2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
                title="تكبير الخط 5%"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 3. Live Interactive Preview */}
          <div className="p-4 rounded-[8px] bg-[#F1ECE0] dark:bg-[#0E201E] border border-[#DED8C9] dark:border-[#235251] space-y-3">
            <div className="flex items-center justify-between border-b border-[#DED8C9] dark:border-[#235251] pb-2">
              <span className="text-xs font-bold text-[#1A5C5C] dark:text-[#C5A16A] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                معاينة حية فورية للخط والواجهة
              </span>
              <span className="text-[11px] font-mono text-[#53605E] dark:text-[#A8BCB9]">
                واجهة: {uiScale}% · خط: {fontScale}%
              </span>
            </div>

            {/* Sample Quranic text box */}
            <div className="p-3 bg-[#FAF8F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#235251] rounded-[6px]">
              <p className="font-quran text-right leading-[2.3] text-[#0F1419] dark:text-[#F4F0E7] text-lg sm:text-xl">
                ٱلرَّحْمَٰنُ <span className="text-[#B8935F] font-mono text-sm">۝١</span> عَلَّمَ ٱلْقُرْءَانَ <span className="text-[#B8935F] font-mono text-sm">۝٢</span> خَلَقَ ٱلْإِنسَٰنَ <span className="text-[#B8935F] font-mono text-sm">۝٣</span> عَلَّمَهُ ٱلْبَيَانَ <span className="text-[#B8935F] font-mono text-sm">۝٤</span>
              </p>
            </div>

            {/* Sample Data & Metrics Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-heading font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                  سورة الرحمن
                </span>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 text-[11px] font-bold">
                  مدنية
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono text-[11px] text-[#53605E] dark:text-[#A8BCB9]">
                <span>78 آية</span>
                <span>·</span>
                <span>352 كلمة</span>
                <span>·</span>
                <span>1,585 حرفاً</span>
              </div>
            </div>
          </div>

          {/* 4. Window Auto-Maximize & Fullscreen Options */}
          <div className="p-4 rounded-[8px] bg-[#F7F4EA] dark:bg-[#142A28] border border-[#DED8C9] dark:border-[#235251] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-[#1A5C5C] dark:text-[#B8935F]" />
                <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                  استغلال مساحة الشاشة (Maximized Window)
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#0F1419] dark:text-[#F4F0E7] select-none">
                <input
                  type="checkbox"
                  checked={autoMaximize}
                  onChange={(e) => setAutoMaximize(e.target.checked)}
                  className="mt-0.5 rounded border-[#DED8C9] text-[#1A5C5C] focus:ring-[#1A5C5C] accent-[#1A5C5C] dark:accent-[#B8935F] cursor-pointer"
                />
                <div>
                  <span className="font-bold">فتح التطبيق مكبّراً تلقائياً عند التشغيل</span>
                  <p className="text-[11px] text-[#53605E] dark:text-[#A8BCB9] mt-0.5">
                    يستفيد من كامل أبعاد شاشة الحاسوب تلقائياً مع الإبقاء على شريط مهام النظام وعناصر التحكم القياسية.
                  </p>
                </div>
              </label>

              <div className="pt-1 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleManualMaximize}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#FAF8F2] dark:bg-[#183432] border border-[#DED8C9] dark:border-[#2A6361] text-[#1A5C5C] dark:text-[#C5A16A] hover:border-[#1A5C5C] dark:hover:border-[#B8935F] transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#B8935F]" />
                  <span>تكبير النافذة الآن إلى كامل الشاشة</span>
                </button>

                {maximizeFeedback && (
                  <span className="text-[11px] text-[#1A5C5C] dark:text-[#4FB7B2] flex items-center gap-1 font-medium animate-pulse">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {maximizeFeedback}
                  </span>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[#DED8C9] dark:border-[#235251] bg-[#F1ECE0] dark:bg-[#0D1D1C] shrink-0">
          <button
            type="button"
            onClick={resetDefaults}
            disabled={isDefault}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-medium text-[#53605E] dark:text-[#A8BCB9] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#E2DDCF] dark:hover:bg-[#163836] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            title="استعادة القيم القياسية (100% للواجهة والخط)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط المظهر</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSettingsModalOpen(false)}
            className="flex items-center gap-1.5 px-5 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] hover:bg-[#164B4B] text-white dark:bg-[#2B7470] dark:hover:bg-[#348B86] shadow-sm transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>حفظ وإغلاق</span>
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
};
