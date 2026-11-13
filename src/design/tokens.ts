export const tokens = {
  colors: {
    light: {
      background: '#F7F4EA',
      surface: '#FBF9F2',
      surfaceElevated: '#FFFFFF',
      surfaceSecondary: '#F1ECE0',
      surfaceHover: '#FAF7EF',
      primaryText: '#0F1419',
      secondaryText: '#53605E',
      mutedText: '#7B8885',
      deepTeal: '#1A5C5C',
      deepTealHover: '#134747',
      deepTealLight: '#E8F1EF',
      gold: '#B8935F',
      goldHover: '#A07E4D',
      goldLight: '#F7F2E8',
      goldText: '#8C6B37',
      border: '#DED8C9',
      mutedBorder: '#E8E2D6',
      success: '#15803D',
      warning: '#B45309',
      error: '#BE123C',
      activeRing: 'rgba(26, 92, 92, 0.25)',
    },
    dark: {
      background: '#101817',
      surface: '#172322',
      surfaceElevated: '#162C29',
      surfaceSecondary: '#142825',
      surfaceInset: '#121C1B',
      surfaceHover: '#1F2E2D',
      primaryText: '#F4F0E7',
      secondaryText: '#B7C1BC',
      mutedText: '#7D8C87',
      deepTeal: '#2B7470',
      deepTealHover: '#358A85',
      deepTealLight: '#183130',
      deepTealMuted: '#79A9A0',
      gold: '#C5A16A',
      goldHover: '#D3B17B',
      goldLight: '#262118',
      goldText: '#C5A16A',
      border: '#33433F',
      mutedBorder: '#23302D',
      success: '#22C55E',
      warning: '#F59E0B',
      error: '#F43F5E',
      activeRing: 'rgba(43, 116, 112, 0.35)',
    },
    header: {
      light: {
        background: '#FAF8F2',
        text: '#0F1419',
        mutedText: '#53605E',
        border: '#DED8C9',
        activeItem: '#EFECE2',
      },
      dark: {
        background: '#0E201E',
        text: '#F4F0E7',
        mutedText: '#A8BCB9',
        border: '#1F3835',
        activeItem: '#142B28',
      },
      background: '#FAF8F2',
      text: '#0F1419',
      mutedText: '#53605E',
      border: '#DED8C9',
      activeItem: '#EFECE2',
    },
    charts: {
      primary: '#1A5C5C',
      primaryLight: '#DCE9E5',
      primaryMid: '#79A9A0',
      primaryDark: '#164B4B',
      accent: '#B8935F',
      gold: '#B8935F',
      goldLight: '#EFE7DA',
      darkPrimary: '#2B7470',
      darkMid: '#4F8D88',
      grid: 'rgba(0, 0, 0, 0.06)',
      gridDark: 'rgba(255, 255, 255, 0.07)',
    },
  },
  typography: {
    uiFont: 'IBM Plex Sans Arabic, Noto Sans Arabic, system-ui, sans-serif',
    quranFont: 'KFGQPC Uthmanic Hafs, Amiri Quran, Scheherazade New, serif',
    quranFontWarsh: 'KFGQPC Warsh, Amiri Quran, Scheherazade New, serif',
    headingFont: 'Amiri, Markazi Text, serif',
    numericFont: 'IBM Plex Mono, ui-monospace, monospace',
  },
  typographyCategories: {
    large: {
      id: 'large',
      label: 'الخط الكبير',
      scaleVar: '--app-font-scale',
      tokens: {
        display: 'var(--font-large-display)',
        h1: 'var(--font-large-h1)',
        h2: 'var(--font-large-h2)',
        h3: 'var(--font-large-h3)',
        bodyLg: 'var(--font-large-body-lg)',
        body: 'var(--font-large-body)',
        quran: 'var(--font-large-quran)',
      },
    },
    small: {
      id: 'small',
      label: 'الخط الصغير',
      scaleVar: '--app-small-font-scale',
      tokens: {
        base: 'var(--font-small-base)',
        label: 'var(--font-small-label)',
        meta: 'var(--font-small-meta)',
        micro: 'var(--font-small-micro)',
      },
    },
  },
  radius: {
    sm: '4px',
    md: '6px',
    lg: '8px',
    xl: '10px',
  },
} as const;

export type TypographyCategory = keyof typeof tokens.typographyCategories;
export type ThemeTokens = typeof tokens.colors.light;

/**
 * تعليمات نظام التصميم المعتمد الموجهة لنماذج الذكاء الاصطناعي وأي خدمات توليدية في التطبيق
 * تضمن هذه التعليمات عدم ابتكار أي سمات لونية موازية أو استخدام ألوان قديمة/افتراضية.
 */
export const AI_DESIGN_SYSTEM_RULES = {
  themeName: 'بصمة السور — الطراز الورقي التراثي الرصين',
  light: {
    background: '#F7F4EA',
    surface: '#FBF9F2',
    surfaceElevated: '#FFFFFF',
    border: '#DED8C9',
    primary: '#1A5C5C',
    gold: '#B8935F',
    textPrimary: '#0F1419',
    textSecondary: '#53605E',
  },
  dark: {
    background: '#101817',
    surface: '#172322',
    surfaceElevated: '#162C29',
    border: '#33433F',
    primary: '#2B7470',
    gold: '#C5A16A',
    textPrimary: '#F4F0E7',
    textSecondary: '#B7C1BC',
  },
  radii: {
    cards: '8px (rounded-[8px])',
    buttonsAndInputs: '6px (rounded-[6px])',
    chips: '4px (rounded-[4px])',
    forbidden: 'rounded-full on static metadata or pills',
  },
  fonts: {
    body: 'IBM Plex Sans Arabic',
    headings: 'Amiri',
    quran: 'KFGQPC Uthmanic Hafs / Amiri Quran',
    numbers: 'IBM Plex Mono (tabular-nums)',
  },
} as const;

export const AI_DESIGN_SYSTEM_PROMPT = `
قاعدة تصميم إلزامية:
هذا التطبيق يعتمد نظام تصميم رصين مستوحى من المخطوطة والورق التراثي، ويُحظر ابتكار ألوان موازية أو استخدام ألوان Tailwind الافتراضية الصاخبة (مثل slate أو indigo أو purple أو cyan).
- الخلفية العامة: #F7F4EA نهاري / #101817 ليلي
- البطاقات والحاويات: #FBF9F2 نهاري / #172322 ليلي (rounded-[8px] مع حدود #DED8C9 نهاري / #33433F ليلي)
- اللون الزمردي التراثي: #1A5C5C نهاري / #2B7470 ليلي
- التذهيب التراثي: #B8935F نهاري / #C5A16A ليلي
- النصوص: #0F1419 أساسي / #53605E ثانوي (نهاري)، #F4F0E7 أساسي / #B7C1BC ثانوي (ليلي)
- يُمنع استخدام كبسولات rounded-full للبيانات الإحصائية واستبدالها بنصوص نظيفة وفواصل تذهيبية دافئة.
`.trim();

export const overlayZIndexTokens = {
  base: 0,
  sticky: 10,
  header: 40,
  dropdown: 50,
  popover: 60,
  tooltip: 70,
  drawerBackdrop: 80,
  drawer: 85,
  modalBackdrop: 100,
  modal: 110,
  modalNestedBackdrop: 120,
  modalNested: 130,
  drawerNestedBackdrop: 135,
  drawerNested: 140,
  toast: 150,
} as const;

export * from './heatmapPalette';

