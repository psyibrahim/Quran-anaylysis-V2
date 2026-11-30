import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  cloneStrictHamzaConfig,
  HamzaFormSymbol,
  HamzaNormalizationConfig,
  OrthographicPreset,
  OrthographicRulesConfig,
} from '../../search';
import {
  addSymbolToHamzaGroup,
  createHamzaGroupFromSelection,
  deleteHamzaGroup,
  findSymbolGroupIndex,
  formatEquivalenceGroup,
  formatHamzaSymbolToken,
  getEffectiveHamzaConfig,
  getIndependentHamzaSymbols,
  HAMZA_SYMBOL_META,
  removeSymbolFromHamzaGroup,
  setHamzaAlefPrecedence,
  setHamzaWawBridge,
  setHamzaYaaBridge,
  summarizeHamzaConfig,
} from './hamzaPanelHelpers';

interface OrthographicSettingsPanelProps {
  rules: OrthographicRulesConfig;
  presets: OrthographicPreset[];
  activePresetId: string | null;
  onUpdateRule: <K extends keyof OrthographicRulesConfig>(
    key: K,
    value: OrthographicRulesConfig[K]
  ) => void;
  onApplyPreset: (preset: OrthographicPreset) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onResetDefaults: () => void;
  defaultHamzaOpen?: boolean;
}

type NormalizationRuleKey = Exclude<
  keyof OrthographicRulesConfig,
  'matchScope' | 'hamzaConfig' | 'unifyHamzaSeats'
>;

interface AlefFormSpecimen {
  glyph: string;
  label: string;
}

const ALEF_SPECIMENS: readonly AlefFormSpecimen[] = [
  { glyph: 'ا', label: 'مجردة' },
  { glyph: 'أ', label: 'فوقية' },
  { glyph: 'إ', label: 'تحتية' },
  { glyph: 'آ', label: 'ممدودة' },
  { glyph: 'ٱ', label: 'وصل' },
];

interface RuleCardSpec {
  key: NormalizationRuleKey;
  title: string;
  description: string;
  exampleSummary: string;
}

const NORMALIZATION_RULE_CARDS: readonly RuleCardSpec[] = [
  {
    key: 'unifyAlef',
    title: 'توحيد الألفات',
    description: 'تطابق صور الألف الخمس (المجرّدة والمهموزة والممدودة وألف الوصل) باعتبارها حرفاً واحداً.',
    exampleSummary: 'ا / أ / إ / آ / ٱ',
  },
  {
    key: 'unifyTaaMarbutaAndHaa',
    title: 'توحيد التاء المربوطة والهاء',
    description: 'معاملة التاء المربوطة والهاء المتطرفة بصورة متكافئة عند البحث الإملائي.',
    exampleSummary: 'ة ↔ ه (أمة / أمه)',
  },
  {
    key: 'unifyAlifMaqsuraAndYaa',
    title: 'توحيد الألف المقصورة والياء',
    description: 'توحيد الألف المقصورة غير المنقوطة والياء المتطرفة في الكلمات المتشابهة رسماً.',
    exampleSummary: 'ى ↔ ي (على / علي)',
  },
  {
    key: 'ignoreDiacriticsAndMarks',
    title: 'تجاهل التشكيل وعلامات الضبط',
    description: 'عند تفعيله تُهمل حتى الحركات المكتوبة في الاستعلام وتُطابق الكلمة مجردةً.',
    exampleSummary: 'بِسْمِ ← بسم',
  },
];

function describePresetRules(preset: OrthographicPreset): string {
  const { rules } = preset;
  const parts: string[] = [];
  parts.push(rules.unifyAlef ? 'الألفات موحّدة' : 'الألفات مميّزة');
  if (rules.unifyTaaMarbutaAndHaa) parts.push('ة↔ه');
  if (rules.unifyAlifMaqsuraAndYaa) parts.push('ى↔ي');
  if (rules.ignoreDiacriticsAndMarks) parts.push('بلا تشكيل');
  const hamza = summarizeHamzaConfig(getEffectiveHamzaConfig(rules), { compact: true });
  parts.push(hamza.shortLabel);
  parts.push(rules.matchScope === 'whole_word' ? 'كلمة كاملة' : 'مطابقة جزئية');
  return parts.join(' · ');
}

export const OrthographicSettingsPanel: React.FC<OrthographicSettingsPanelProps> = ({
  rules,
  presets,
  activePresetId,
  onUpdateRule,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onResetDefaults,
  defaultHamzaOpen = true,
}) => {
  const [newPresetName, setNewPresetName] = useState('');
  const [isSaveFormOpen, setIsSaveFormOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [draftSymbols, setDraftSymbols] = useState<HamzaFormSymbol[]>([]);
  const [isHamzaOpen, setIsHamzaOpen] = useState(defaultHamzaOpen);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  const activeHamza = useMemo(() => getEffectiveHamzaConfig(rules), [rules]);
  const hamzaSummary = useMemo(
    () => summarizeHamzaConfig(activeHamza, { compact: false }),
    [activeHamza]
  );
  const independentSymbols = useMemo(
    () => getIndependentHamzaSymbols(activeHamza),
    [activeHamza]
  );

  const emitHamzaUpdate = (nextHamza: HamzaNormalizationConfig) => {
    onUpdateRule('hamzaConfig', nextHamza);
  };

  const handleToggleDraftSymbol = (sym: HamzaFormSymbol) => {
    setDraftSymbols(prev =>
      prev.includes(sym) ? prev.filter(s => s !== sym) : [...prev, sym]
    );
  };

  const handleCreateGroup = () => {
    if (draftSymbols.length < 2) return;
    const nextHamza = createHamzaGroupFromSelection(activeHamza, draftSymbols);
    emitHamzaUpdate(nextHamza);
    setDraftSymbols([]);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSavePreset(trimmed);
    setNewPresetName('');
    setIsSaveFormOpen(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const renderRuleSpecimen = (key: NormalizationRuleKey, checked: boolean) => {
    const activeCellClasses = checked
      ? 'border-[#1A5C5C]/35 dark:border-[#2B7470]/50 bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7]'
      : 'border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7]';

    if (key === 'unifyAlef') {
      return (
        <div
          className="grid grid-cols-5 gap-1.5"
          aria-label="عينات صور الألف الخمس: ا أ إ آ ٱ"
        >
          {ALEF_SPECIMENS.map(item => (
            <div
              key={item.glyph}
              className={`flex flex-col items-center justify-center py-2 px-1 rounded-[4px] border ${activeCellClasses}`}
            >
              <span
                className="font-quran text-2xl leading-[1.6] select-text"
                lang="ar"
              >
                {item.glyph}
              </span>
              <span className="text-[10px] text-[#53605E] dark:text-[#B7C1BC] leading-tight mt-0.5">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      );
    }

    if (key === 'unifyTaaMarbutaAndHaa') {
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-center gap-3">
            <div
              className={`min-w-[60px] py-1.5 px-3 rounded-[4px] border flex items-center justify-center ${activeCellClasses}`}
            >
              <span className="font-quran text-2xl leading-[1.6]" lang="ar">
                ة
              </span>
            </div>
            <span
              className="text-lg font-bold text-[#8C6B37] dark:text-[#C5A16A]"
              aria-hidden="true"
            >
              ↔
            </span>
            <div
              className={`min-w-[60px] py-1.5 px-3 rounded-[4px] border flex items-center justify-center ${activeCellClasses}`}
            >
              <span className="font-quran text-2xl leading-[1.6]" lang="ar">
                ه
              </span>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC]">
            <span>مثال:</span>
            <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
              أمة
            </span>
            <span className="text-[#8C6B37] dark:text-[#C5A16A]">↔</span>
            <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
              أمه
            </span>
          </div>
        </div>
      );
    }

    if (key === 'unifyAlifMaqsuraAndYaa') {
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-center gap-3">
            <div
              className={`min-w-[60px] py-1.5 px-3 rounded-[4px] border flex items-center justify-center ${activeCellClasses}`}
            >
              <span className="font-quran text-2xl leading-[1.6]" lang="ar">
                ى
              </span>
            </div>
            <span
              className="text-lg font-bold text-[#8C6B37] dark:text-[#C5A16A]"
              aria-hidden="true"
            >
              ↔
            </span>
            <div
              className={`min-w-[60px] py-1.5 px-3 rounded-[4px] border flex items-center justify-center ${activeCellClasses}`}
            >
              <span className="font-quran text-2xl leading-[1.6]" lang="ar">
                ي
              </span>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC]">
            <span>مثال:</span>
            <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
              على
            </span>
            <span className="text-[#8C6B37] dark:text-[#C5A16A]">↔</span>
            <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
              علي
            </span>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-center gap-3">
          <div
            className={`py-1.5 px-3 rounded-[4px] border flex items-center justify-center ${activeCellClasses}`}
          >
            <span className="font-quran text-2xl leading-[1.6]" lang="ar">
              عَلِيمٌ
            </span>
          </div>
          <span
            className="text-lg font-bold text-[#8C6B37] dark:text-[#C5A16A]"
            aria-hidden="true"
          >
            ←
          </span>
          <div
            className={`py-1.5 px-3 rounded-[4px] border flex items-center justify-center ${activeCellClasses}`}
          >
            <span className="font-quran text-2xl leading-[1.6]" lang="ar">
              عليم
            </span>
          </div>
        </div>
        <div className="flex items-center justify-center gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC]">
          <span>مثال آخر:</span>
          <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
            بِسْمِ
          </span>
          <span className="text-[#8C6B37] dark:text-[#C5A16A]">←</span>
          <span className="font-quran text-lg text-[#0F1419] dark:text-[#F4F0E7]">
            بسم
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      dir="rtl"
      data-testid="orthographic-settings-panel"
      className="@container p-4 sm:p-5 rounded-[8px] border border-[#B8935F]/50 dark:border-[#C5A16A]/40 bg-[#FAF8F2] dark:bg-[#121C1B] space-y-5 font-sans-arabic shadow-xs"
    >
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1.5 h-5 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
          <div className="space-y-0.5 min-w-0">
            <h4 className="font-bold text-[#0F1419] dark:text-[#F4F0E7] text-sm sm:text-base">
              إعدادات البحث الإملائي
            </h4>
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
              اضبط قواعد تطبيع الحروف، وتكافؤ صور الهمزة السبع، وجسور الرواية ونطاق المطابقة.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setDraftSymbols([]);
            onResetDefaults();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#172322] text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/50 cursor-pointer transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#1A5C5C] dark:text-[#8CC6BF]" />
          <span>الافتراضي (صارم)</span>
        </button>
      </div>

      {/* Section 1: Normalization Rules (4 columns >= ~1100px container / ~1400px viewport) */}
      <section className="space-y-3" aria-labelledby="ortho-rules-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h5
            id="ortho-rules-heading"
            className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]"
          >
            قواعد التطبيع الحرفي والضبط
          </h5>
          <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
            لكل قاعدة عيّنة حرفية مباشرة توضّح أثرها في المطابقة
          </span>
        </div>

        <div
          data-testid="normalization-rules-grid"
          className="grid grid-cols-1 @[600px]:grid-cols-2 @[1100px]:grid-cols-4 gap-3 items-stretch"
        >
          {NORMALIZATION_RULE_CARDS.map(item => {
            const checked = rules[item.key];
            return (
              <label
                key={item.key}
                title={item.exampleSummary}
                className={`flex flex-col justify-between gap-3 p-3.5 rounded-[8px] border cursor-pointer transition-colors select-none min-w-0 ${
                  checked
                    ? 'bg-[#E8F1EF]/55 dark:bg-[#183130]/75 border-[#1A5C5C]/45 dark:border-[#2B7470]/65'
                    : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#B8935F]/60'
                }`}
              >
                {/* Card Top: Checkbox + Title + Explicit Text Status */}
                <div className="flex items-start justify-between gap-2">
                  <span className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e => onUpdateRule(item.key, e.target.checked)}
                      className="mt-1 accent-[#1A5C5C] dark:accent-[#2B7470] w-4 h-4 cursor-pointer shrink-0"
                    />
                    <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-snug">
                      {item.title}
                    </span>
                  </span>
                  <span
                    className={`text-[11px] font-bold shrink-0 ${
                      checked
                        ? 'text-[#1A5C5C] dark:text-[#8CC6BF]'
                        : 'text-[#7B8885] dark:text-[#8B9B96]'
                    }`}
                  >
                    {checked ? 'مفعّل' : 'معطّل'}
                  </span>
                </div>

                {/* Card Middle: Prominent Letterform Specimen Stage */}
                <div
                  className={`p-3 rounded-[6px] border flex flex-col justify-center min-h-[108px] ${
                    checked
                      ? 'bg-[#F1ECE0]/85 dark:bg-[#121C1B] border-[#1A5C5C]/25 dark:border-[#2B7470]/35'
                      : 'bg-[#F1ECE0]/60 dark:bg-[#121C1B] border-[#DED8C9]/80 dark:border-[#33433F]/80'
                  }`}
                >
                  {renderRuleSpecimen(item.key, checked)}
                </div>

                {/* Card Bottom: Clear Explanation */}
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed m-0">
                  {item.description}
                </p>
              </label>
            );
          })}
        </div>

        {/* Match Scope Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
          <div className="space-y-0.5 min-w-0">
            <div className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
              نطاق المطابقة داخل الكلمات
            </div>
            <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
              حدّد ما إذا كانت المطابقة تشمل أجزاء الكلمة أم تقتصر على الكلمة التامة.
            </div>
          </div>

          <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] shrink-0 max-w-full">
            <button
              type="button"
              aria-pressed={rules.matchScope === 'partial'}
              onClick={() => onUpdateRule('matchScope', 'partial')}
              className={`px-3.5 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                rules.matchScope === 'partial'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              جزئية داخل الكلمات
            </button>
            <button
              type="button"
              aria-pressed={rules.matchScope === 'whole_word'}
              onClick={() => onUpdateRule('matchScope', 'whole_word')}
              className={`px-3.5 py-1.5 rounded-[4px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                rules.matchScope === 'whole_word'
                  ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470]'
                  : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
              }`}
            >
              كلمة كاملة فقط
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Hamza Customization & Riwayah Bridges (Open by default — clear horizontal layout) */}
      <section
        aria-labelledby="hamza-section-heading"
        className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            id="hamza-section-heading"
            data-testid="hamza-accordion-toggle"
            aria-expanded={isHamzaOpen}
            onClick={() => setIsHamzaOpen(v => !v)}
            className="flex-1 min-w-0 flex items-center justify-between gap-3 text-right cursor-pointer group"
          >
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7] group-hover:text-[#1A5C5C] dark:group-hover:text-[#8CC6BF] transition-colors">
                تخصيص الهمزة وجسور الرواية
              </span>
              <span className="text-[#B8935F]" aria-hidden="true">
                ·
              </span>
              <span
                data-testid="hamza-active-summary"
                className="text-xs text-[#1A5C5C] dark:text-[#8CC6BF] font-bold leading-snug"
              >
                {hamzaSummary.shortLabel}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-[#53605E] dark:text-[#B7C1BC] shrink-0">
              <span>{isHamzaOpen ? 'طي' : 'عرض'}</span>
              {isHamzaOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {!hamzaSummary.isStrict && (
            <button
              type="button"
              onClick={() => {
                setDraftSymbols([]);
                emitHamzaUpdate(cloneStrictHamzaConfig());
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة الهمزة للصارم</span>
            </button>
          )}
        </div>

        {isHamzaOpen && (
          <div className="px-4 pb-4 pt-3 border-t border-[#DED8C9] dark:border-[#33433F] space-y-4">
            {/* 1. Horizontal Row of the Seven Hamza Symbols */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                  صور الهمزة السبع (اختيار رموز التكافؤ)
                </span>
                <span className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                  انقر على صورتين أو أكثر للجمع في مجموعة تكافؤ واحدة · كل صورة تنتمي لمجموعة واحدة أو تبقى مستقلة
                </span>
              </div>

              <div
                data-testid="hamza-symbols-row"
                className="grid grid-cols-2 @[460px]:grid-cols-4 @[780px]:grid-cols-7 gap-2.5"
              >
                {HAMZA_SYMBOL_META.map(meta => {
                  const groupIdx = findSymbolGroupIndex(activeHamza, meta.symbol);
                  const isSelected = draftSymbols.includes(meta.symbol);
                  const inGroup = groupIdx !== -1;

                  return (
                    <button
                      key={meta.symbol}
                      type="button"
                      title={meta.name}
                      aria-pressed={isSelected}
                      onClick={() => handleToggleDraftSymbol(meta.symbol)}
                      className={`flex flex-col items-center justify-between gap-1.5 px-2 py-3 rounded-[6px] border text-center transition-colors cursor-pointer min-w-0 ${
                        isSelected
                          ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470]'
                          : inGroup
                          ? 'bg-[#F7F2E8] dark:bg-[#262118] border-[#B8935F]/70 dark:border-[#C5A16A]/65 text-[#0F1419] dark:text-[#F4F0E7]'
                          : 'bg-[#FAF8F2] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/60'
                      }`}
                    >
                      <span
                        className="font-quran text-2xl sm:text-[28px] leading-[1.7] min-h-[46px] flex items-center justify-center"
                        lang="ar"
                      >
                        {meta.displayGlyph}
                      </span>
                      <span
                        className={`text-xs font-bold leading-snug ${
                          isSelected
                            ? 'text-[#F4F0E7]'
                            : 'text-[#0F1419] dark:text-[#F4F0E7]'
                        }`}
                      >
                        {meta.name}
                      </span>
                      <span
                        className={`text-[11px] font-bold leading-tight ${
                          isSelected
                            ? 'text-[#F4F0E7]/90'
                            : inGroup
                            ? 'text-[#8C6B37] dark:text-[#C5A16A]'
                            : 'text-[#7B8885] dark:text-[#8B9B96]'
                        }`}
                      >
                        {isSelected
                          ? 'مختار للجمع'
                          : inGroup
                          ? `مجموعة ${groupIdx + 1}`
                          : 'مستقل'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Horizontal Split: Equivalence Groups (Right) + Riwayah Bridges & Proof (Left) */}
            <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-3.5 items-start">
              {/* Equivalence Groups Management */}
              <div className="@[920px]:col-span-7 p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70">
                  <div className="text-xs text-[#53605E] dark:text-[#B7C1BC] min-w-0">
                    {draftSymbols.length === 0 ? (
                      <span>اختر صورتين أو أكثر من الصف أعلاه لتكوين مجموعة تكافؤ.</span>
                    ) : draftSymbols.length === 1 ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span>المختار:</span>
                        <strong className="font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7]">
                          {formatHamzaSymbolToken(draftSymbols[0])}
                        </strong>
                        <span>— اختر صورة ثانية على الأقل.</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 flex-wrap">
                        <span>المجموعة المختارة ({draftSymbols.length}):</span>
                        <strong className="font-quran text-xl text-[#0F1419] dark:text-[#F4F0E7]">
                          {formatEquivalenceGroup(draftSymbols)}
                        </strong>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {draftSymbols.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDraftSymbols([])}
                        className="px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
                      >
                        إلغاء التحديد
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={draftSymbols.length < 2}
                      onClick={handleCreateGroup}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إنشاء مجموعة تكافؤ</span>
                    </button>
                  </div>
                </div>

                {/* Active Equivalence Groups */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#53605E] dark:text-[#B7C1BC]">
                    مجموعات التكافؤ الفعّالة:
                  </div>

                  {activeHamza.equivalenceGroups.length === 0 ? (
                    <div className="p-3 rounded-[6px] border border-[#DED8C9]/80 dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      لا توجد مجموعات تكافؤ — جميع صور الهمزة السبع تُعامل باستقلال تام.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeHamza.equivalenceGroups.map((group, groupIndex) => (
                        <div
                          key={`${groupIndex}-${group.join('')}`}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]"
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                              مجموعة {groupIndex + 1}:
                            </span>
                            {group.map(sym => (
                              <span
                                key={sym}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7]"
                              >
                                <span
                                  className="font-quran text-xl leading-[1.4]"
                                  lang="ar"
                                >
                                  {formatHamzaSymbolToken(sym)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    emitHamzaUpdate(removeSymbolFromHamzaGroup(activeHamza, sym))
                                  }
                                  title={`فصل ${formatHamzaSymbolToken(sym)} من المجموعة`}
                                  aria-label={`فصل ${formatHamzaSymbolToken(sym)} من المجموعة ${groupIndex + 1}`}
                                  className="text-[#7B8885] hover:text-rose-600 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </span>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {independentSymbols.length > 0 && (
                              <select
                                aria-label={`إضافة رمز مستقل إلى المجموعة ${groupIndex + 1}`}
                                value=""
                                onChange={e => {
                                  const val = e.target.value as HamzaFormSymbol;
                                  if (!val) return;
                                  emitHamzaUpdate(
                                    addSymbolToHamzaGroup(activeHamza, val, groupIndex)
                                  );
                                }}
                                className="px-2 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] text-xs text-[#53605E] dark:text-[#B7C1BC] cursor-pointer"
                              >
                                <option value="">+ ضم صورة مستقلة</option>
                                {independentSymbols.map(sym => (
                                  <option key={sym} value={sym}>
                                    {formatHamzaSymbolToken(sym)}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                emitHamzaUpdate(deleteHamzaGroup(activeHamza, groupIndex))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>فك المجموعة</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Independent Waw & Yaa Riwayah Bridges + Non-transitivity Explanation */}
              <div className="@[920px]:col-span-5 p-3.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B] space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    جسور الرواية المستقلة (مطابقة مباشرة فقط)
                  </span>
                  <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                    بلا تعدٍّ عبر المجموعات
                  </span>
                </div>

                <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[920px]:grid-cols-1 gap-2">
                  <label
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-[6px] border cursor-pointer transition-colors select-none ${
                      activeHamza.riwayahBridges.wawBridge
                        ? 'bg-[#E8F1EF]/65 dark:bg-[#183130]/75 border-[#1A5C5C]/45 dark:border-[#2B7470]/65'
                        : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#B8935F]/60'
                    }`}
                  >
                    <span className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={activeHamza.riwayahBridges.wawBridge}
                        onChange={e =>
                          emitHamzaUpdate(setHamzaWawBridge(activeHamza, e.target.checked))
                        }
                        className="mt-1 accent-[#1A5C5C] dark:accent-[#2B7470] w-4 h-4 cursor-pointer shrink-0"
                      />
                      <span className="space-y-0.5 min-w-0">
                        <span className="block font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                          جسر الواو (ؤ ↔ و)
                        </span>
                        <span className="block text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                          تطابق مباشر مثل: المؤمنون / المومنون
                        </span>
                      </span>
                    </span>
                    <span
                      className="font-quran text-2xl leading-[1.4] text-[#0F1419] dark:text-[#F4F0E7] shrink-0 px-2 py-0.5 rounded-[4px] bg-[#F1ECE0]/80 dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F]"
                      lang="ar"
                    >
                      ؤ ↔ و
                    </span>
                  </label>

                  <label
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-[6px] border cursor-pointer transition-colors select-none ${
                      activeHamza.riwayahBridges.yaaBridge
                        ? 'bg-[#E8F1EF]/65 dark:bg-[#183130]/75 border-[#1A5C5C]/45 dark:border-[#2B7470]/65'
                        : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#B8935F]/60'
                    }`}
                  >
                    <span className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={activeHamza.riwayahBridges.yaaBridge}
                        onChange={e =>
                          emitHamzaUpdate(setHamzaYaaBridge(activeHamza, e.target.checked))
                        }
                        className="mt-1 accent-[#1A5C5C] dark:accent-[#2B7470] w-4 h-4 cursor-pointer shrink-0"
                      />
                      <span className="space-y-0.5 min-w-0">
                        <span className="block font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                          جسر الياء (ئ ↔ ي)
                        </span>
                        <span className="block text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                          تطابق مباشر مثل: بئر / بير
                        </span>
                      </span>
                    </span>
                    <span
                      className="font-quran text-2xl leading-[1.4] text-[#0F1419] dark:text-[#F4F0E7] shrink-0 px-2 py-0.5 rounded-[4px] bg-[#F1ECE0]/80 dark:bg-[#121C1B] border border-[#DED8C9]/80 dark:border-[#33433F]"
                      lang="ar"
                    >
                      ئ ↔ ي
                    </span>
                  </label>
                </div>

                {/* Essential Non-transitivity Explanation (Always visible) */}
                <div className="p-2.5 rounded-[6px] bg-[#F1ECE0]/75 dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] text-xs text-[#53605E] dark:text-[#B7C1BC] leading-relaxed">
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                    استقلال الجسور:
                  </strong>{' '}
                  مع المجموعة{' '}
                  <span className="font-mono text-[#0F1419] dark:text-[#F4F0E7]">
                    {'{ء، ؤ}'}
                  </span>{' '}
                  وجسر الواو: ء يطابق ؤ · ؤ يطابق و ·{' '}
                  <strong className="text-[#0F1419] dark:text-[#F4F0E7]">
                    ء لا يطابق و
                  </strong>
                  .
                </div>
              </div>
            </div>

            {/* 3. Genuinely Advanced Setting (Collapsible by default) */}
            <div className="rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B]">
              <button
                type="button"
                aria-expanded={isAdvancedOpen}
                onClick={() => setIsAdvancedOpen(v => !v)}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer text-right"
              >
                <span className="min-w-0">
                  تفاصيل متقدمة: أسبقية أ وإ عند تفعيل «توحيد الألفات» ({hamzaSummary.precedenceText})
                </span>
                {isAdvancedOpen ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {isAdvancedOpen && (
                <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#DED8C9] dark:border-[#33433F] space-y-2.5">
                  <div className="grid grid-cols-1 @[600px]:grid-cols-2 gap-2.5">
                    <label className="flex items-start gap-2.5 p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] cursor-pointer">
                      <input
                        type="radio"
                        name="alefHamzaPrecedence"
                        checked={
                          activeHamza.alefHamzaPrecedence === 'alef_wins_when_unified'
                        }
                        onChange={() =>
                          emitHamzaUpdate(
                            setHamzaAlefPrecedence(activeHamza, 'alef_wins_when_unified')
                          )
                        }
                        className="mt-1 accent-[#1A5C5C] cursor-pointer shrink-0"
                      />
                      <div className="space-y-0.5">
                        <div className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                          أسبقية توحيد الألف (الافتراضي)
                        </div>
                        <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                          تخضع <span className="font-quran text-base">أ</span> و{' '}
                          <span className="font-quran text-base">إ</span> لتوحيد الألف (
                          <span className="font-quran text-base">ا</span>) متى كان مفعّلاً.
                        </div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] cursor-pointer">
                      <input
                        type="radio"
                        name="alefHamzaPrecedence"
                        checked={
                          activeHamza.alefHamzaPrecedence === 'hamza_group_overrides_alef'
                        }
                        onChange={() =>
                          emitHamzaUpdate(
                            setHamzaAlefPrecedence(
                              activeHamza,
                              'hamza_group_overrides_alef'
                            )
                          )
                        }
                        className="mt-1 accent-[#1A5C5C] cursor-pointer shrink-0"
                      />
                      <div className="space-y-0.5">
                        <div className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7]">
                          أسبقية مجموعة الهمزة
                        </div>
                        <div className="text-xs text-[#53605E] dark:text-[#B7C1BC]">
                          تتبع <span className="font-quran text-base">أ</span> و{' '}
                          <span className="font-quran text-base">إ</span> مجموعتها وتبقى{' '}
                          <span className="font-quran text-base">آ</span> و{' '}
                          <span className="font-quran text-base">ٱ</span> خاضعتين لتوحيد الألف.
                        </div>
                      </div>
                    </label>
                  </div>

                  {!rules.unifyAlef && (
                    <div className="text-xs text-[#8C6B37] dark:text-[#C5A16A]">
                      ملاحظة: «توحيد الألفات» معطّل حالياً، لذا تبقى أ وإ مستقلتين عن ا على كل حال.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Presets & Custom Profiles (Horizontal Card Grid) */}
      <section
        aria-labelledby="presets-section-heading"
        className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Bookmark className="w-4 h-4 text-[#8C6B37] dark:text-[#C5A16A] shrink-0" />
            <h5
              id="presets-section-heading"
              className="text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]"
            >
              المعايير الجاهزة والمحفوظة
            </h5>
          </div>

          <button
            type="button"
            aria-expanded={isSaveFormOpen}
            onClick={() => setIsSaveFormOpen(v => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-dashed border-[#B8935F]/70 dark:border-[#C5A16A]/60 text-xs font-bold text-[#8C6B37] dark:text-[#C5A16A] hover:bg-[#B8935F]/15 cursor-pointer transition-colors"
          >
            {savedNotice ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>تم الحفظ</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>حفظ المعيار الحالي كمخصّص</span>
              </>
            )}
          </button>
        </div>

        {isSaveFormOpen && (
          <form
            onSubmit={handleSave}
            className="flex flex-wrap items-center gap-2 p-3 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#121C1B]"
          >
            <input
              type="text"
              value={newPresetName}
              onChange={e => setNewPresetName(e.target.value)}
              placeholder="أدخل اسم المعيار المخصص لحفظ القواعد وإعدادات الهمزة..."
              autoFocus
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-xs text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:border-[#1A5C5C]"
            />
            <button
              type="submit"
              disabled={!newPresetName.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[6px] bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>حفظ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSaveFormOpen(false);
                setNewPresetName('');
              }}
              className="px-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-bold text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
            >
              إلغاء
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 @[600px]:grid-cols-2 @[1100px]:grid-cols-3 gap-2.5">
          {presets.map(preset => {
            const isActive = preset.id === activePresetId;
            const roleNote =
              preset.id === 'builtin_balanced'
                ? 'افتراضي'
                : preset.id === 'builtin_hafs_warsh_compat'
                ? 'قالب اختياري'
                : preset.isBuiltIn
                ? 'قياسي'
                : 'معيار مخصص';

            return (
              <div
                key={preset.id}
                className={`flex items-stretch justify-between rounded-[6px] border transition-colors min-w-0 ${
                  isActive
                    ? 'bg-[#1A5C5C] border-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:border-[#2B7470]'
                    : 'bg-[#FAF8F2] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7] hover:border-[#1A5C5C]/55'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setDraftSymbols([]);
                    onApplyPreset(preset);
                  }}
                  className="flex-1 min-w-0 text-right px-3.5 py-2.5 cursor-pointer flex flex-col justify-between gap-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-xs sm:text-sm leading-snug">
                      {preset.name}
                    </span>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${
                        isActive
                          ? 'text-[#F4F0E7]/90'
                          : 'text-[#8C6B37] dark:text-[#C5A16A]'
                      }`}
                    >
                      {isActive ? `${roleNote} · نشط` : roleNote}
                    </span>
                  </div>
                  <div
                    className={`text-[11px] leading-relaxed ${
                      isActive
                        ? 'text-[#F4F0E7]/85'
                        : 'text-[#53605E] dark:text-[#B7C1BC]'
                    }`}
                  >
                    {describePresetRules(preset)}
                  </div>
                </button>

                {!preset.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    title={`حذف مجموعة "${preset.name}"`}
                    aria-label={`حذف مجموعة "${preset.name}"`}
                    className={`px-2.5 border-r flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                      isActive
                        ? 'border-[#F4F0E7]/20 text-[#F4F0E7]/85 hover:text-white'
                        : 'border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] hover:text-rose-600'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
