import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { maximizeWindowIfElectron, applyUiScaleToEnvironment } from '../utils/electronWindow';

export type AppearancePreset = 'small' | 'medium' | 'large' | 'xlarge' | 'accessible' | 'maximum' | 'ultra' | 'custom';

export interface AppearancePresetDefinition {
  id: AppearancePreset;
  label: string;
  subLabel: string;
  uiScale: number;
  fontScale: number;
  smallFontScale: number;
}

export const MIN_UI_SCALE = 75;
export const MAX_UI_SCALE = 400;
export const MIN_FONT_SCALE = 75;
export const MAX_FONT_SCALE = 400;
export const MIN_SMALL_FONT_SCALE = 75;
export const MAX_SMALL_FONT_SCALE = 400;

export const DEFAULT_UI_SCALE = 120;
export const DEFAULT_FONT_SCALE = 120;
export const DEFAULT_SMALL_FONT_SCALE = 120;

export const UI_SCALE_PRESETS = [
  { id: '85', label: '85٪', value: 85 },
  { id: '100', label: '100٪', value: 100 },
  { id: '120', label: '120٪ (افتراضي)', value: 120 },
  { id: '135', label: '135٪', value: 135 },
  { id: '150', label: '150٪', value: 150 },
];

export const FONT_SCALE_PRESETS = [
  { id: '85', label: '85٪', value: 85 },
  { id: '100', label: '100٪', value: 100 },
  { id: '120', label: '120٪ (افتراضي)', value: 120 },
  { id: '135', label: '135٪', value: 135 },
  { id: '150', label: '150٪', value: 150 },
];

export const SMALL_FONT_SCALE_PRESETS = [
  { id: '85', label: '85٪', value: 85 },
  { id: '100', label: '100٪', value: 100 },
  { id: '120', label: '120٪ (افتراضي)', value: 120 },
  { id: '140', label: '140٪', value: 140 },
  { id: '160', label: '160٪', value: 160 },
];

export const APPEARANCE_PRESETS: AppearancePresetDefinition[] = [
  {
    id: 'small',
    label: 'مضغوط',
    subLabel: '100٪ (شاشات مدمجة ومساحات أصغر)',
    uiScale: 100,
    fontScale: 100,
    smallFontScale: 100,
  },
  {
    id: 'medium',
    label: 'افتراضي متوازن',
    subLabel: '120٪ (الوضع المعياري المتوازن لقراءة مريحة)',
    uiScale: 120,
    fontScale: 120,
    smallFontScale: 120,
  },
  {
    id: 'large',
    label: 'كبير',
    subLabel: '140٪ (قراءة بارزة ووضوح أعلى)',
    uiScale: 140,
    fontScale: 130,
    smallFontScale: 130,
  },
  {
    id: 'xlarge',
    label: 'كبير جداً',
    subLabel: '175٪ (تكبير واسع ومريح للعين)',
    uiScale: 175,
    fontScale: 150,
    smallFontScale: 150,
  },
  {
    id: 'accessible',
    label: 'رؤية فائقة',
    subLabel: '225٪ (مخصص لضعاف البصر وتسهيل الوصول)',
    uiScale: 225,
    fontScale: 180,
    smallFontScale: 180,
  },
  {
    id: 'maximum',
    label: 'تكبير فائق',
    subLabel: '300٪ (تكبير استثنائي 300٪)',
    uiScale: 300,
    fontScale: 220,
    smallFontScale: 220,
  },
  {
    id: 'ultra',
    label: 'أقصى تكبير',
    subLabel: '400٪ (أقصى قدرة تكبير 400٪)',
    uiScale: 400,
    fontScale: 300,
    smallFontScale: 300,
  },
];

interface AppearanceContextType {
  uiScale: number;
  fontScale: number;
  smallFontScale: number;
  preset: AppearancePreset;
  setUiScale: (scale: number, showToast?: boolean) => void;
  setFontScale: (scale: number, showToast?: boolean) => void;
  setSmallFontScale: (scale: number, showToast?: boolean) => void;
  applyPreset: (presetId: AppearancePreset) => void;
  resetDefaults: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  isAppearanceModalOpen: boolean;
  setIsAppearanceModalOpen: (open: boolean) => void;
  openAppearanceSettings: () => void;
  closeAppearanceSettings: () => void;
  zoomToast: string | null;
  showLabNavBars: boolean;
  setShowLabNavBars: (show: boolean) => void;
  toggleLabNavBars: () => void;
}

const AppearanceContext = createContext<AppearanceContextType>({
  uiScale: DEFAULT_UI_SCALE,
  fontScale: DEFAULT_FONT_SCALE,
  smallFontScale: DEFAULT_SMALL_FONT_SCALE,
  preset: 'medium',
  setUiScale: () => {},
  setFontScale: () => {},
  setSmallFontScale: () => {},
  applyPreset: () => {},
  resetDefaults: () => {},
  zoomIn: () => {},
  zoomOut: () => {},
  isAppearanceModalOpen: false,
  setIsAppearanceModalOpen: () => {},
  openAppearanceSettings: () => {},
  closeAppearanceSettings: () => {},
  zoomToast: null,
  showLabNavBars: false,
  setShowLabNavBars: () => {},
  toggleLabNavBars: () => {},
});

const STORAGE_KEY_UI = 'quran_ui_scale';
const STORAGE_KEY_FONT = 'quran_font_scale';
const STORAGE_KEY_SMALL_FONT = 'quran_small_font_scale';
const STORAGE_KEY_PRESET = 'quran_appearance_preset';
const STORAGE_KEY_LAB_NAV_BARS = 'quran_show_lab_nav_bars';

export const AppearanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Read saved settings or fallback to defaults (120% UI, 120% Font, 120% Small Font, 'medium' preset)
  const [uiScale, setUiScaleState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_UI);
        if (saved !== null && saved !== undefined && saved !== '') {
          const val = Number(saved);
          if (!isNaN(val) && val >= MIN_UI_SCALE - 5 && val <= MAX_UI_SCALE + 10) {
            return val;
          }
        }
      } catch {}
    }
    return DEFAULT_UI_SCALE;
  });

  const [fontScale, setFontScaleState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_FONT);
        if (saved !== null && saved !== undefined && saved !== '') {
          const val = Number(saved);
          if (!isNaN(val) && val >= MIN_FONT_SCALE - 5 && val <= MAX_FONT_SCALE + 10) {
            return val;
          }
        }
      } catch {}
    }
    return DEFAULT_FONT_SCALE;
  });

  const [smallFontScale, setSmallFontScaleState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_SMALL_FONT);
        if (saved !== null && saved !== undefined && saved !== '') {
          const val = Number(saved);
          if (!isNaN(val) && val >= MIN_SMALL_FONT_SCALE - 5 && val <= MAX_SMALL_FONT_SCALE + 10) {
            return val;
          }
        }
      } catch {}
    }
    return DEFAULT_SMALL_FONT_SCALE;
  });

  const [preset, setPreset] = useState<AppearancePreset>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_PRESET) as AppearancePreset;
        if (saved && ['small', 'medium', 'large', 'xlarge', 'accessible', 'maximum', 'ultra', 'custom'].includes(saved)) {
          return saved;
        }
      } catch {}
    }
    return 'medium';
  });

  const [isAppearanceModalOpen, setIsAppearanceModalOpen] = useState(false);
  const [showLabNavBars, setShowLabNavBarsState] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem(STORAGE_KEY_LAB_NAV_BARS) === 'true';
      } catch {}
    }
    return false;
  });
  const [zoomToast, setZoomToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scalesRef = useRef({ uiScale, fontScale, smallFontScale });

  const triggerZoomToast = useCallback((msg: string) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    setZoomToast(msg);
    toastTimeoutRef.current = setTimeout(() => {
      toastTimeoutRef.current = null;
      setZoomToast(null);
    }, 1700);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = null;
      }
    };
  }, []);

  // Requirement 1: Automatically maximize window upon startup in Electron desktop environment
  useEffect(() => {
    maximizeWindowIfElectron();
  }, []);

  // Determine matching preset whenever scales change
  const derivePreset = (ui: number, font: number, smallFont: number): AppearancePreset => {
    const matched = APPEARANCE_PRESETS.find(p => 
      p.uiScale === ui && 
      p.fontScale === font && 
      p.smallFontScale === smallFont
    );
    return matched ? matched.id : 'custom';
  };

  // Immediate DOM / Environment application of scaling
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    const fontRatio = fontScale / 100;
    const smallFontRatio = smallFontScale / 100;

    // Apply UI scale via unified environment-aware function:
    // Chromium native zoom (webFrame/webContents) in Electron, CSS zoom in browser
    applyUiScaleToEnvironment(uiScale);

    // Apply Category 1 (Large Font) scale strictly via CSS custom properties (independent from UI scale and viewport)
    root.style.setProperty('--app-font-scale', fontRatio.toString());
    root.style.setProperty('--app-large-font-scale', fontRatio.toString());

    // Apply Category 2 (Small Font) scale strictly via CSS custom property (independent from Large Font and UI scale)
    root.style.setProperty('--app-small-font-scale', smallFontRatio.toString());

    // Save to local storage for offline zero-API persistence
    try {
      localStorage.setItem(STORAGE_KEY_UI, uiScale.toString());
      localStorage.setItem(STORAGE_KEY_FONT, fontScale.toString());
      localStorage.setItem(STORAGE_KEY_SMALL_FONT, smallFontScale.toString());
      localStorage.setItem(STORAGE_KEY_PRESET, preset);
    } catch {}
  }, [uiScale, fontScale, smallFontScale, preset]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_LAB_NAV_BARS, showLabNavBars ? 'true' : 'false');
    } catch {}
  }, [showLabNavBars]);

  const setShowLabNavBars = useCallback((show: boolean) => {
    setShowLabNavBarsState(show);
  }, []);

  const toggleLabNavBars = useCallback(() => {
    setShowLabNavBarsState(prev => !prev);
  }, []);

  const setUiScale = useCallback((scale: number, showToast = false) => {
    const clamped = Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, Math.round(scale / 5) * 5));
    const nextScales = { ...scalesRef.current, uiScale: clamped };
    scalesRef.current = nextScales;
    setUiScaleState(clamped);
    setPreset(derivePreset(nextScales.uiScale, nextScales.fontScale, nextScales.smallFontScale));
    if (showToast) {
      triggerZoomToast(`حجم الواجهة: ${clamped}٪`);
    }
  }, [triggerZoomToast]);

  const setFontScale = useCallback((scale: number, showToast = false) => {
    const clamped = Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, Math.round(scale / 5) * 5));
    const nextScales = { ...scalesRef.current, fontScale: clamped };
    scalesRef.current = nextScales;
    setFontScaleState(clamped);
    setPreset(derivePreset(nextScales.uiScale, nextScales.fontScale, nextScales.smallFontScale));
    if (showToast) {
      triggerZoomToast(`حجم الخط الكبير: ${clamped}٪`);
    }
  }, [triggerZoomToast]);

  const setSmallFontScale = useCallback((scale: number, showToast = false) => {
    const clamped = Math.min(MAX_SMALL_FONT_SCALE, Math.max(MIN_SMALL_FONT_SCALE, Math.round(scale / 5) * 5));
    const nextScales = { ...scalesRef.current, smallFontScale: clamped };
    scalesRef.current = nextScales;
    setSmallFontScaleState(clamped);
    setPreset(derivePreset(nextScales.uiScale, nextScales.fontScale, nextScales.smallFontScale));
    if (showToast) {
      triggerZoomToast(`حجم الخط الصغير: ${clamped}٪`);
    }
  }, [triggerZoomToast]);

  const zoomIn = useCallback(() => {
    const prev = scalesRef.current.uiScale;
    const next = Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, prev + 10));
    const nextScales = { ...scalesRef.current, uiScale: next };
    scalesRef.current = nextScales;
    setUiScaleState(next);
    setPreset(derivePreset(nextScales.uiScale, nextScales.fontScale, nextScales.smallFontScale));
    triggerZoomToast(`تكبير الواجهة: ${next}٪ (Ctrl +)`);
  }, [triggerZoomToast]);

  const zoomOut = useCallback(() => {
    const prev = scalesRef.current.uiScale;
    const next = Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, prev - 10));
    const nextScales = { ...scalesRef.current, uiScale: next };
    scalesRef.current = nextScales;
    setUiScaleState(next);
    setPreset(derivePreset(nextScales.uiScale, nextScales.fontScale, nextScales.smallFontScale));
    triggerZoomToast(`تصغير الواجهة: ${next}٪ (Ctrl -)`);
  }, [triggerZoomToast]);

  const applyPreset = useCallback((presetId: AppearancePreset) => {
    const target = APPEARANCE_PRESETS.find(p => p.id === presetId);
    if (!target) return;
    const nextSmallFontScale = target.smallFontScale ?? target.fontScale;
    scalesRef.current = {
      uiScale: target.uiScale,
      fontScale: target.fontScale,
      smallFontScale: nextSmallFontScale,
    };
    setUiScaleState(target.uiScale);
    setFontScaleState(target.fontScale);
    setSmallFontScaleState(nextSmallFontScale);
    setPreset(target.id);
    triggerZoomToast(`نمط ${target.label}: ${target.uiScale}٪`);
  }, [triggerZoomToast]);

  const resetDefaults = useCallback(() => {
    scalesRef.current = {
      uiScale: DEFAULT_UI_SCALE,
      fontScale: DEFAULT_FONT_SCALE,
      smallFontScale: DEFAULT_SMALL_FONT_SCALE,
    };
    setUiScaleState(DEFAULT_UI_SCALE);
    setFontScaleState(DEFAULT_FONT_SCALE);
    setSmallFontScaleState(DEFAULT_SMALL_FONT_SCALE);
    setPreset('medium');
    setShowLabNavBarsState(false);
    triggerZoomToast('استعادة الحجم الافتراضي: 120٪ (Ctrl 0)');
  }, [triggerZoomToast]);

  // Global Keyboard Shortcuts: Ctrl + Plus, Ctrl + Minus, Ctrl + 0
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Must have Ctrl or Meta (Command on Mac) pressed
      if (!e.ctrlKey && !e.metaKey) return;

      // Zoom In: +, =, Equal, NumpadAdd
      if (e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        zoomIn();
      }
      // Zoom Out: -, _, Minus, NumpadSubtract
      else if (e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        zoomOut();
      }
      // Reset Default: 0, Digit0, Numpad0
      else if (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0') {
        e.preventDefault();
        resetDefaults();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [zoomIn, zoomOut, resetDefaults]);

  const openAppearanceSettings = useCallback(() => {
    setIsAppearanceModalOpen(true);
  }, []);

  const closeAppearanceSettings = useCallback(() => {
    setIsAppearanceModalOpen(false);
  }, []);

  const contextValue = useMemo<AppearanceContextType>(() => ({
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
    setIsAppearanceModalOpen,
    openAppearanceSettings,
    closeAppearanceSettings,
    zoomToast,
    showLabNavBars,
    setShowLabNavBars,
    toggleLabNavBars,
  }), [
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
    openAppearanceSettings,
    closeAppearanceSettings,
    zoomToast,
    showLabNavBars,
    setShowLabNavBars,
    toggleLabNavBars,
  ]);

  return (
    <AppearanceContext.Provider value={contextValue}>
      {children}

      {/* Floating On-Screen Zoom Notification Badge */}
      {zoomToast && (
        <div 
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-overlay-toast pointer-events-none transition-all duration-200 select-none animate-in fade-in slide-from-bottom-4"
          dir="rtl"
        >
          <div className="flex items-center gap-2.5 px-5 py-3 rounded-full bg-[#1A5C5C] text-[#F4F0E7] shadow-2xl border-2 border-[#B8935F]/60 font-sans-arabic font-bold text-sm backdrop-blur-md">
            {zoomToast.includes('تكبير') ? (
              <ZoomIn className="w-5 h-5 text-[#C5A16A] shrink-0" />
            ) : zoomToast.includes('تصغير') ? (
              <ZoomOut className="w-5 h-5 text-[#C5A16A] shrink-0" />
            ) : (
              <RotateCcw className="w-5 h-5 text-[#C5A16A] shrink-0" />
            )}
            <span>{zoomToast}</span>
          </div>
        </div>
      )}
    </AppearanceContext.Provider>
  );
};

export const useAppearance = () => useContext(AppearanceContext);

