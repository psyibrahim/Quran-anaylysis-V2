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

export type OrthographicSettingsTab = 'normalization' | 'hamza';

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
  onClose?: () => void;
  defaultTab?: OrthographicSettingsTab;
}

type NormalizationRuleKey = Exclude<
  keyof OrthographicRulesConfig,
  'matchScope' | 'hamzaConfig' | 'unifyHamzaSeats'
>;

interface RuleSpec {
  key: NormalizationRuleKey;
  title: string;
  description: string;
  specimen: string;
  specimenLabel: string;
}

const NORMALIZATION_RULES: readonly RuleSpec[] = [
  {
    key: 'unifyAlef',
    title: 'توحيد الألفات',
    description: 'معاملة صور الألف الخمس (المجرّدة والمهموزة والممدودة والوصل) كحرف واحد.',
    specimen: 'ا · أ · إ · آ · ٱ',
    specimenLabel: 'عينات صور الألف الخمس: مجردة، فوقية، تحتية، ممدودة، وصل',
  },
  {
    key: 'unifyTaaMarbutaAndHaa',
    title: 'توحيد التاء المربوطة والهاء',
    description: 'تكافؤ التاء المربوطة والهاء المتطرفة عند البحث (مثل: أمة ↔ أمه).',
    specimen: 'ة ↔ ه',
    specimenLabel: 'تكافؤ التاء المربوطة والهاء: أمة ↔ أمه',
  },
  {
    key: 'unifyAlifMaqsuraAndYaa',
    title: 'توحيد الألف المقصورة والياء',
    description: 'توحيد الألف المقصورة والياء المتطرفة رسماً (مثل: على ↔ علي).',
    specimen: 'ى ↔ ي',
    specimenLabel: 'توحيد الألف المقصورة والياء: على ↔ علي',
  },
  {
    key: 'ignoreDiacriticsAndMarks',
    title: 'تجاهل التشكيل وعلامات الضبط',
    description: 'إهمال الحركات وعلامات الضبط في الاستعلام والنص (مثل: بِسْمِ ← بسم).',
    specimen: 'عَلِيمٌ ← عليم',
    specimenLabel: 'تجاهل التشكيل: عَلِيمٌ ← عليم',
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
  onClose,
  defaultTab = 'normalization',
}) => {
  const [activeTab, setActiveTab] = useState<OrthographicSettingsTab>(defaultTab);
  const [newPresetName, setNewPresetName] = useState('');
  const [isSaveFormOpen, setIsSaveFormOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [draftSymbols, setDraftSymbols] = useState<HamzaFormSymbol[]>([]);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  const activeHamza = useMemo(() => getEffectiveHamzaConfig(rules), [rules]);
  const hamzaSummary = useMemo(
    () => summarizeHamzaConfig(activeHamza, { compact: false }),
    [activeHamza]
  );
  const hamzaCompactSummary = useMemo(
    () => summarizeHamzaConfig(activeHamza, { compact: true }),
    [activeHamza]
  );
  const independentSymbols = useMemo(
    () => getIndependentHamzaSymbols(activeHamza),
    [activeHamza]
  );
  const enabledRulesCount = useMemo(
    () => NORMALIZATION_RULES.filter(rule => rules[rule.key]).length,
    [rules]
  );
  const activePresetName = useMemo(
    () => presets.find(p => p.id === activePresetId)?.name ?? null,
    [presets, activePresetId]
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

  const handleTabKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(prev => (prev === 'normalization' ? 'hamza' : 'normalization'));
    }
  };

  return (
    <div
      dir="rtl"
      data-testid="orthographic-settings-panel"
      className="@container flex flex-col flex-1 min-h-0 bg-[var(--ortho-bg-primary)] font-sans-arabic text-[var(--ortho-text-primary)]"
    >
      {/* Compact Header */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--color-border)] bg-[var(--ortho-bg-secondary)]">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1 h-4 bg-[var(--color-primary)] rounded-xs shrink-0" />
            <h3 className="font-bold text-[var(--ortho-text-primary)] text-xs sm:text-sm leading-tight">
              إعدادات الإملاء
            </h3>
          </div>
          <p className="text-[11px] text-[var(--ortho-text-secondary)] opacity-85 leading-tight truncate max-w-full">
            <span>{activePresetName ? `المعيار: ${activePresetName}` : 'معيار مخصص'}</span>
            <span className="mx-1 text-[var(--color-gold-400)]" aria-hidden="true">
              ·
            </span>
            <span>{rules.matchScope === 'whole_word' ? 'كلمة كاملة' : 'مطابقة جزئية'}</span>
            <span className="mx-1 text-[var(--color-gold-400)]" aria-hidden="true">
              ·
            </span>
            <span>{hamzaCompactSummary.shortLabel}</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftSymbols([]);
              onResetDefaults();
            }}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[5px] border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] text-[11px] font-bold text-[var(--ortho-text-primary)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-primary)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3 text-[var(--color-primary)] dark:text-[#8CC6BF]" />
            <span>الافتراضي (صارم)</span>
          </button>

          {onClose && (
            <button
              type="button"
              data-testid="close-orthographic-settings-btn"
              onClick={onClose}
              aria-label="إغلاق إعدادات الإملاء"
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[5px] border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] text-[11px] font-bold text-[var(--ortho-text-secondary)] hover:bg-[var(--ortho-bg-hover)] hover:text-[var(--ortho-text-primary)] hover:border-[var(--color-gold-400)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق</span>
            </button>
          )}
        </div>
      </header>

      {/* Minimalist Underline Tab Bar */}
      <nav
        role="tablist"
        aria-label="واجهات إعدادات الإملاء"
        onKeyDown={handleTabKeyDown}
        className="shrink-0 grid grid-cols-2 border-b border-[var(--color-border)] bg-[var(--ortho-bg-primary)] px-3.5 gap-2"
      >
        <button
          type="button"
          id="ortho-tab-normalization"
          data-testid="ortho-tab-normalization"
          role="tab"
          aria-selected={activeTab === 'normalization'}
          aria-controls="ortho-panel-normalization"
          onClick={() => setActiveTab('normalization')}
          className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 py-2 px-2 border-b-2 text-right transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]/40 ${
            activeTab === 'normalization'
              ? 'border-[var(--color-primary)] text-[var(--ortho-text-primary)]'
              : 'border-transparent text-[var(--ortho-text-secondary)] opacity-75 hover:opacity-100 hover:text-[var(--ortho-text-primary)]'
          }`}
        >
          <span className="font-bold text-xs">المطابقة والتطبيع</span>
          <span className="text-[10.5px] opacity-80 mono">
            {rules.matchScope === 'whole_word' ? 'كلمة كاملة' : 'جزئي'} · {enabledRulesCount}/4
          </span>
        </button>

        <button
          type="button"
          id="ortho-tab-hamza"
          data-testid="ortho-tab-hamza"
          role="tab"
          aria-selected={activeTab === 'hamza'}
          aria-controls="ortho-panel-hamza"
          onClick={() => setActiveTab('hamza')}
          className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 py-2 px-2 border-b-2 text-right transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]/40 ${
            activeTab === 'hamza'
              ? 'border-[var(--color-primary)] text-[var(--ortho-text-primary)]'
              : 'border-transparent text-[var(--ortho-text-secondary)] opacity-75 hover:opacity-100 hover:text-[var(--ortho-text-primary)]'
          }`}
        >
          <span className="font-bold text-xs">الهمزة وجسور الرواية</span>
          <span className="text-[10.5px] opacity-80 truncate max-w-full">
            {hamzaCompactSummary.shortLabel}
          </span>
        </button>
      </nav>

      {/* Scrollable Body (fits without scrolling at standard desktop sizes) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3 bg-[var(--ortho-bg-primary)]">
        {/* View 1: Matching & Normalization */}
        {activeTab === 'normalization' && (
          <div
            role="tabpanel"
            id="ortho-panel-normalization"
            data-testid="ortho-panel-normalization"
            aria-labelledby="ortho-tab-normalization"
            className="space-y-3"
          >
            {/* 1. Match Scope inside Words */}
            <section aria-labelledby="match-scope-heading" className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4
                  id="match-scope-heading"
                  className="font-bold text-xs text-[var(--ortho-text-primary)]"
                >
                  نطاق المطابقة داخل الكلمات
                </h4>
                <span className="text-[10.5px] text-[var(--ortho-text-secondary)] opacity-75">
                  شمول أجزاء الكلمة المتصلة أم الكلمة التامة المستقلة
                </span>
              </div>

              <div className="grid grid-cols-1 @[480px]:grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={rules.matchScope === 'partial'}
                  onClick={() => onUpdateRule('matchScope', 'partial')}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[5px] border text-right transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40 ${
                    rules.matchScope === 'partial'
                      ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--ortho-text-on-primary)]'
                      : 'bg-[var(--ortho-bg-secondary)]/65 border-[var(--color-border)] text-[var(--ortho-text-primary)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-primary)]/60'
                  }`}
                >
                  <div className="min-w-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span className="font-bold text-xs">جزئية داخل الكلمات</span>
                    <span
                      className={`text-[10.5px] ${
                        rules.matchScope === 'partial'
                          ? 'text-[var(--ortho-text-on-primary)] opacity-85'
                          : 'text-[var(--ortho-text-secondary)] opacity-80'
                      }`}
                    >
                      — تطابق الكلمة أو جزءاً متصلاً داخل كلمة أطول
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold shrink-0 ${
                      rules.matchScope === 'partial'
                        ? 'text-[var(--ortho-text-on-primary)] opacity-95'
                        : 'text-[var(--ortho-text-secondary)] opacity-65'
                    }`}
                  >
                    {rules.matchScope === 'partial' ? 'مفعّل' : 'غير محدد'}
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={rules.matchScope === 'whole_word'}
                  onClick={() => onUpdateRule('matchScope', 'whole_word')}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-[5px] border text-right transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40 ${
                    rules.matchScope === 'whole_word'
                      ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--ortho-text-on-primary)]'
                      : 'bg-[var(--ortho-bg-secondary)]/65 border-[var(--color-border)] text-[var(--ortho-text-primary)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-primary)]/60'
                  }`}
                >
                  <div className="min-w-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span className="font-bold text-xs">كلمة كاملة فقط</span>
                    <span
                      className={`text-[10.5px] ${
                        rules.matchScope === 'whole_word'
                          ? 'text-[var(--ortho-text-on-primary)] opacity-85'
                          : 'text-[var(--ortho-text-secondary)] opacity-80'
                      }`}
                    >
                      — الكلمة التامة المستقلة دون أجزاء الكلمات
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold shrink-0 ${
                      rules.matchScope === 'whole_word'
                        ? 'text-[var(--ortho-text-on-primary)] opacity-95'
                        : 'text-[var(--ortho-text-secondary)] opacity-65'
                    }`}
                  >
                    {rules.matchScope === 'whole_word' ? 'مفعّل' : 'غير محدد'}
                  </span>
                </button>
              </div>
            </section>

            {/* 2. Letter Normalization & Diacritics Rules (Compact 2x2 Grid) */}
            <section aria-labelledby="ortho-rules-heading" className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4
                  id="ortho-rules-heading"
                  className="text-xs font-bold text-[var(--ortho-text-primary)]"
                >
                  قواعد التطبيع الحرفي والضبط
                </h4>
                <span className="text-[10.5px] text-[var(--ortho-text-secondary)] opacity-75">
                  تعمل كل قاعدة باستقلال مع عيّنتها الحرفية المباشرة
                </span>
              </div>

              <div
                data-testid="normalization-rules-grid"
                className="grid grid-cols-1 @[580px]:grid-cols-2 gap-2"
              >
                {NORMALIZATION_RULES.map(item => {
                  const checked = rules[item.key];
                  return (
                    <label
                      key={item.key}
                      title={item.specimenLabel}
                      className={`flex flex-col justify-center gap-1 px-3 py-2 rounded-[5px] border cursor-pointer transition-colors select-none min-w-0 focus-within:ring-2 focus-within:ring-[var(--color-primary)]/35 ${
                        checked
                          ? 'bg-[var(--ortho-bg-selected-soft)] border-[var(--color-primary)]/60 hover:border-[var(--color-primary)]'
                          : 'bg-[var(--ortho-bg-secondary)]/55 border-[var(--color-border)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-gold-400)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={e => onUpdateRule(item.key, e.target.checked)}
                            className="accent-[var(--color-primary)] w-3.5 h-3.5 cursor-pointer shrink-0 focus-visible:outline-none"
                          />
                          <span className="font-bold text-xs text-[var(--ortho-text-primary)] leading-snug truncate">
                            {item.title}
                          </span>
                          <span
                            className={`text-[10px] font-bold shrink-0 ${
                              checked
                                ? 'text-[var(--color-primary)] dark:text-[#8CC6BF]'
                                : 'text-[var(--ortho-text-secondary)] opacity-60'
                            }`}
                          >
                            {checked ? 'مفعّل' : 'معطّل'}
                          </span>
                        </span>

                        <span
                          aria-label={item.specimenLabel}
                          lang="ar"
                          className={`font-quran text-[17px] leading-[1.35] px-2 py-0.5 rounded-[4px] border shrink-0 bg-[var(--ortho-bg-primary)] ${
                            checked
                              ? 'border-[var(--color-primary)]/40 text-[var(--ortho-text-primary)]'
                              : 'border-[var(--color-border)] text-[var(--ortho-text-secondary)]'
                          }`}
                        >
                          {item.specimen}
                        </span>
                      </div>

                      <p className="text-[11px] text-[var(--ortho-text-secondary)] opacity-85 leading-snug m-0 pr-5">
                        {item.description}
                      </p>
                    </label>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* View 2: Hamza & Riwayah Bridges */}
        {activeTab === 'hamza' && (
          <div
            role="tabpanel"
            id="ortho-panel-hamza"
            data-testid="ortho-panel-hamza"
            aria-labelledby="ortho-tab-hamza"
            className="space-y-2.5"
          >
            {/* Compact Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--color-border)]">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                <h4
                  id="hamza-section-heading"
                  className="font-bold text-xs text-[var(--ortho-text-primary)]"
                >
                  تخصيص الهمزة وجسور الرواية
                </h4>
                <span className="text-[var(--color-gold-400)] text-xs" aria-hidden="true">
                  ·
                </span>
                <span
                  data-testid="hamza-active-summary"
                  className="text-[11px] text-[var(--color-primary)] dark:text-[#8CC6BF] font-bold leading-snug"
                >
                  {hamzaSummary.shortLabel}
                </span>
              </div>

              {!hamzaSummary.isStrict && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftSymbols([]);
                    emitHamzaUpdate(cloneStrictHamzaConfig());
                  }}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-[4px] border border-[var(--color-border)] bg-[var(--ortho-bg-secondary)] text-[10.5px] font-bold text-[var(--ortho-text-secondary)] hover:bg-[var(--ortho-bg-hover)] hover:text-[var(--ortho-text-primary)] hover:border-[var(--color-primary)]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 cursor-pointer transition-colors shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>إعادة الهمزة للصارم</span>
                </button>
              )}
            </div>

            {/* Two-Column Academic Workbench */}
            <div className="grid grid-cols-1 @[720px]:grid-cols-12 gap-3.5 items-start">
              {/* Column 1 (Start): 7 Hamza Symbols & Equivalence Groups */}
              <section
                aria-labelledby="hamza-section-heading"
                className="@[720px]:col-span-7 space-y-2 min-w-0"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                  <span className="font-bold text-xs text-[var(--ortho-text-primary)]">
                    صور الهمزة السبع (اختيار رموز التكافؤ)
                  </span>
                  <span className="text-[10.5px] text-[var(--ortho-text-secondary)] opacity-75">
                    انقر صورتين فأكثر للجمع في مجموعة واحدة مستقلة
                  </span>
                </div>

                {/* 7 Hamza Symbols Compact Palette */}
                <div
                  data-testid="hamza-symbols-row"
                  className="grid grid-cols-4 @[480px]:grid-cols-7 gap-1.5"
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
                        className={`flex flex-col items-center justify-between gap-0.5 px-1.5 py-1.5 rounded-[5px] border text-center transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40 ${
                          isSelected
                            ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--ortho-text-on-primary)]'
                            : inGroup
                            ? 'bg-[var(--ortho-bg-gold-soft)] border-[var(--color-gold-400)] text-[var(--ortho-text-primary)] hover:border-[var(--color-primary)]'
                            : 'bg-[var(--ortho-bg-secondary)]/60 border-[var(--color-border)] text-[var(--ortho-text-primary)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-primary)]/60'
                        }`}
                      >
                        <span
                          className="font-quran text-[20px] leading-[1.35] flex items-center justify-center"
                          lang="ar"
                        >
                          {meta.displayGlyph}
                        </span>
                        <span
                          className={`text-[10px] font-bold leading-tight ${
                            isSelected
                              ? 'text-[var(--ortho-text-on-primary)]'
                              : 'text-[var(--ortho-text-primary)]'
                          }`}
                        >
                          {meta.name}
                        </span>
                        <span
                          className={`text-[9.5px] font-bold leading-none ${
                            isSelected
                              ? 'text-[var(--ortho-text-on-primary)] opacity-90'
                              : inGroup
                              ? 'text-[var(--ortho-text-secondary)] dark:text-[#C5A16A]'
                              : 'text-[var(--ortho-text-secondary)] opacity-65'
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

                {/* Inline Group Builder Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] border border-[var(--color-border)] bg-[var(--ortho-bg-secondary)]/60">
                  <div className="text-[11px] text-[var(--ortho-text-secondary)] min-w-0">
                    {draftSymbols.length === 0 ? (
                      <span>اختر صورتين أو أكثر من الصف أعلاه لتكوين مجموعة تكافؤ.</span>
                    ) : draftSymbols.length === 1 ? (
                      <span className="inline-flex items-center gap-1">
                        <span>المختار:</span>
                        <strong className="font-quran text-[17px] text-[var(--ortho-text-primary)]">
                          {formatHamzaSymbolToken(draftSymbols[0])}
                        </strong>
                        <span>— اختر صورة ثانية على الأقل.</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 flex-wrap">
                        <span>المجموعة ({draftSymbols.length}):</span>
                        <strong className="font-quran text-[17px] text-[var(--ortho-text-primary)]">
                          {formatEquivalenceGroup(draftSymbols)}
                        </strong>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {draftSymbols.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDraftSymbols([])}
                        className="h-6 px-2 rounded-[4px] border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] text-[10.5px] font-bold text-[var(--ortho-text-secondary)] hover:bg-[var(--ortho-bg-hover)] hover:text-[var(--ortho-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 cursor-pointer transition-colors"
                      >
                        إلغاء التحديد
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={draftSymbols.length < 2}
                      onClick={handleCreateGroup}
                      className="inline-flex items-center gap-1 h-6 px-2.5 rounded-[4px] border border-transparent bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--ortho-text-on-primary)] font-bold text-[10.5px] disabled:bg-[var(--ortho-bg-disabled)] disabled:text-[var(--ortho-text-secondary)]/55 disabled:border-[var(--color-border)] disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>إنشاء مجموعة تكافؤ</span>
                    </button>
                  </div>
                </div>

                {/* Active Equivalence Groups */}
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-[var(--ortho-text-secondary)]">
                    مجموعات التكافؤ الفعّالة:
                  </div>

                  {activeHamza.equivalenceGroups.length === 0 ? (
                    <div className="px-2.5 py-1.5 rounded-[5px] border border-dashed border-[var(--color-border)] text-[11px] text-[var(--ortho-text-secondary)] opacity-85">
                      لا توجد مجموعات تكافؤ — جميع صور الهمزة السبع تُعامل باستقلال تام.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {activeHamza.equivalenceGroups.map((group, groupIndex) => (
                        <div
                          key={`${groupIndex}-${group.join('')}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] border border-[var(--color-border)] bg-[var(--ortho-bg-secondary)]/65"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-[11px] font-bold text-[var(--ortho-text-primary)] dark:text-[#C5A16A]">
                              مجموعة {groupIndex + 1}:
                            </span>
                            {group.map(sym => (
                              <span
                                key={sym}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] text-[var(--ortho-text-primary)]"
                              >
                                <span className="font-quran text-[17px] leading-[1.25]" lang="ar">
                                  {formatHamzaSymbolToken(sym)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    emitHamzaUpdate(removeSymbolFromHamzaGroup(activeHamza, sym))
                                  }
                                  title={`فصل ${formatHamzaSymbolToken(sym)} من المجموعة`}
                                  aria-label={`فصل ${formatHamzaSymbolToken(sym)} من المجموعة ${groupIndex + 1}`}
                                  className="text-[var(--ortho-text-secondary)] opacity-70 hover:opacity-100 hover:text-[#9F1239] dark:hover:text-[#FDA4AF] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-primary)] rounded-xs cursor-pointer transition-colors"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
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
                                className="h-6 px-1.5 rounded-[4px] border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] text-[11px] text-[var(--ortho-text-secondary)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-primary)]/60 focus-visible:outline-none focus-visible:border-[var(--color-primary)] focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/30 cursor-pointer transition-colors"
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
                              className="inline-flex items-center gap-1 h-6 px-2 rounded-[4px] border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] text-[10.5px] font-bold text-[var(--ortho-text-secondary)] hover:bg-[var(--ortho-bg-hover)] hover:text-[#9F1239] dark:hover:text-[#FDA4AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>فك المجموعة</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Column 2 (End): Independent Riwayah Bridges & Alef Precedence */}
              <div className="@[720px]:col-span-5 space-y-2.5 @[720px]:border-r @[720px]:border-[var(--color-border)] @[720px]:pr-3.5 min-w-0">
                {/* Independent Riwayah Bridges */}
                <section aria-labelledby="riwayah-bridges-heading" className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                    <h4
                      id="riwayah-bridges-heading"
                      className="text-xs font-bold text-[var(--ortho-text-primary)]"
                    >
                      جسور الرواية المستقلة
                    </h4>
                    <span className="text-[10.5px] text-[var(--ortho-text-secondary)] opacity-75">
                      مطابقة مباشرة فقط · بلا تعدٍّ
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] border cursor-pointer transition-colors select-none focus-within:ring-2 focus-within:ring-[var(--color-primary)]/35 ${
                        activeHamza.riwayahBridges.wawBridge
                          ? 'bg-[var(--ortho-bg-selected-soft)] border-[var(--color-primary)]/60 hover:border-[var(--color-primary)]'
                          : 'bg-[var(--ortho-bg-secondary)]/55 border-[var(--color-border)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-gold-400)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={activeHamza.riwayahBridges.wawBridge}
                          onChange={e =>
                            emitHamzaUpdate(setHamzaWawBridge(activeHamza, e.target.checked))
                          }
                          className="accent-[var(--color-primary)] w-3.5 h-3.5 cursor-pointer shrink-0 focus-visible:outline-none"
                        />
                        <span className="min-w-0">
                          <span className="block font-bold text-xs text-[var(--ortho-text-primary)] leading-tight">
                            جسر الواو (ؤ ↔ و)
                          </span>
                          <span className="block text-[10.5px] text-[var(--ortho-text-secondary)] opacity-85 leading-tight">
                            مثل: المؤمنون / المومنون
                          </span>
                        </span>
                      </span>
                      <span
                        className="font-quran text-[17px] leading-[1.3] text-[var(--ortho-text-primary)] shrink-0 px-2 py-0.5 rounded-[4px] bg-[var(--ortho-bg-primary)] border border-[var(--color-border)]"
                        lang="ar"
                      >
                        ؤ ↔ و
                      </span>
                    </label>

                    <label
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[5px] border cursor-pointer transition-colors select-none focus-within:ring-2 focus-within:ring-[var(--color-primary)]/35 ${
                        activeHamza.riwayahBridges.yaaBridge
                          ? 'bg-[var(--ortho-bg-selected-soft)] border-[var(--color-primary)]/60 hover:border-[var(--color-primary)]'
                          : 'bg-[var(--ortho-bg-secondary)]/55 border-[var(--color-border)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-gold-400)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={activeHamza.riwayahBridges.yaaBridge}
                          onChange={e =>
                            emitHamzaUpdate(setHamzaYaaBridge(activeHamza, e.target.checked))
                          }
                          className="accent-[var(--color-primary)] w-3.5 h-3.5 cursor-pointer shrink-0 focus-visible:outline-none"
                        />
                        <span className="min-w-0">
                          <span className="block font-bold text-xs text-[var(--ortho-text-primary)] leading-tight">
                            جسر الياء (ئ ↔ ي)
                          </span>
                          <span className="block text-[10.5px] text-[var(--ortho-text-secondary)] opacity-85 leading-tight">
                            مثل: بئر / بير
                          </span>
                        </span>
                      </span>
                      <span
                        className="font-quran text-[17px] leading-[1.3] text-[var(--ortho-text-primary)] shrink-0 px-2 py-0.5 rounded-[4px] bg-[var(--ortho-bg-primary)] border border-[var(--color-border)]"
                        lang="ar"
                      >
                        ئ ↔ ي
                      </span>
                    </label>
                  </div>

                  <p className="text-[10.5px] text-[var(--ortho-text-secondary)] leading-snug m-0">
                    <strong className="text-[var(--ortho-text-primary)]">استقلال الجسور:</strong>{' '}
                    مستقلان عن مجموعات الهمزة؛ مع{' '}
                    <span className="font-mono text-[var(--ortho-text-primary)]">{'{ء، ؤ}'}</span>{' '}
                    وجسر الواو: ء يطابق ؤ · ؤ يطابق و ·{' '}
                    <strong className="text-[var(--ortho-text-primary)]">ء لا يطابق و</strong>.
                  </p>
                </section>

                {/* Advanced Details: Alef & Hamza Precedence */}
                <section
                  aria-labelledby="alef-precedence-heading"
                  className="border-t border-[var(--color-border)] pt-2"
                >
                  <button
                    type="button"
                    id="alef-precedence-heading"
                    aria-expanded={isAdvancedOpen}
                    onClick={() => setIsAdvancedOpen(v => !v)}
                    className="w-full flex items-center justify-between gap-2 py-1 px-1 rounded-[4px] text-[11px] font-bold text-[var(--ortho-text-primary)] hover:text-[var(--color-primary)] dark:hover:text-[#8CC6BF] hover:bg-[var(--ortho-bg-hover)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 cursor-pointer text-right transition-colors"
                  >
                    <span className="min-w-0 leading-snug">
                      تفاصيل متقدمة: أسبقية أ وإ عند تفعيل «توحيد الألفات» ({hamzaSummary.precedenceText})
                    </span>
                    {isAdvancedOpen ? (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0 text-[var(--ortho-text-secondary)]" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[var(--ortho-text-secondary)]" />
                    )}
                  </button>

                  {isAdvancedOpen && (
                    <div className="pt-1.5 space-y-1.5">
                      <label
                        className={`flex items-start gap-2 px-2.5 py-1.5 rounded-[5px] border cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[var(--color-primary)]/35 ${
                          activeHamza.alefHamzaPrecedence === 'alef_wins_when_unified'
                            ? 'bg-[var(--ortho-bg-selected-soft)] border-[var(--color-primary)]/60'
                            : 'bg-[var(--ortho-bg-secondary)]/55 border-[var(--color-border)] hover:bg-[var(--ortho-bg-hover)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="alefHamzaPrecedence"
                          checked={activeHamza.alefHamzaPrecedence === 'alef_wins_when_unified'}
                          onChange={() =>
                            emitHamzaUpdate(
                              setHamzaAlefPrecedence(activeHamza, 'alef_wins_when_unified')
                            )
                          }
                          className="mt-0.5 accent-[var(--color-primary)] cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-[11px] text-[var(--ortho-text-primary)]">
                            أسبقية توحيد الألف (الافتراضي)
                          </div>
                          <div className="text-[10.5px] text-[var(--ortho-text-secondary)] opacity-85 leading-snug">
                            تخضع <span className="font-quran text-sm">أ</span> و{' '}
                            <span className="font-quran text-sm">إ</span> لتوحيد الألف (
                            <span className="font-quran text-sm">ا</span>) متى كان مفعّلاً.
                          </div>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-2 px-2.5 py-1.5 rounded-[5px] border cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[var(--color-primary)]/35 ${
                          activeHamza.alefHamzaPrecedence === 'hamza_group_overrides_alef'
                            ? 'bg-[var(--ortho-bg-selected-soft)] border-[var(--color-primary)]/60'
                            : 'bg-[var(--ortho-bg-secondary)]/55 border-[var(--color-border)] hover:bg-[var(--ortho-bg-hover)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="alefHamzaPrecedence"
                          checked={
                            activeHamza.alefHamzaPrecedence === 'hamza_group_overrides_alef'
                          }
                          onChange={() =>
                            emitHamzaUpdate(
                              setHamzaAlefPrecedence(activeHamza, 'hamza_group_overrides_alef')
                            )
                          }
                          className="mt-0.5 accent-[var(--color-primary)] cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-[11px] text-[var(--ortho-text-primary)]">
                            أسبقية مجموعة الهمزة
                          </div>
                          <div className="text-[10.5px] text-[var(--ortho-text-secondary)] opacity-85 leading-snug">
                            تتبع <span className="font-quran text-sm">أ</span> و{' '}
                            <span className="font-quran text-sm">إ</span> مجموعتها وتبقى{' '}
                            <span className="font-quran text-sm">آ</span> و{' '}
                            <span className="font-quran text-sm">ٱ</span> لتوحيد الألف.
                          </div>
                        </div>
                      </label>

                      {!rules.unifyAlef && (
                        <div className="text-[10.5px] text-[var(--ortho-text-secondary)] dark:text-[#C5A16A] border-r-2 border-[var(--color-gold-400)] pr-2">
                          ملاحظة: «توحيد الألفات» معطّل حالياً، لذا تبقى أ وإ مستقلتين عن ا.
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}

        {/* Shared Compact Presets & Custom Profiles Strip */}
        <section
          aria-labelledby="presets-section-heading"
          className="border-t border-[var(--color-border)] pt-2.5 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Bookmark className="w-3.5 h-3.5 text-[var(--color-gold-400)] shrink-0" />
              <h4
                id="presets-section-heading"
                className="text-xs font-bold text-[var(--ortho-text-primary)]"
              >
                المعايير الجاهزة والمحفوظة
              </h4>
            </div>

            <button
              type="button"
              aria-expanded={isSaveFormOpen}
              onClick={() => setIsSaveFormOpen(v => !v)}
              className="inline-flex items-center gap-1 h-6 px-2.5 rounded-[5px] border border-dashed border-[var(--color-gold-400)] bg-[var(--ortho-bg-secondary)]/60 text-[11px] font-bold text-[var(--ortho-text-primary)] dark:text-[#C5A16A] hover:bg-[var(--ortho-bg-gold-soft)] hover:border-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 cursor-pointer transition-colors"
            >
              {savedNotice ? (
                <>
                  <Check className="w-3 h-3 text-[var(--color-primary)] dark:text-[#8CC6BF]" />
                  <span>تم الحفظ</span>
                </>
              ) : (
                <>
                  <Plus className="w-3 h-3 text-[var(--color-gold-400)]" />
                  <span>حفظ المعيار الحالي كمخصّص</span>
                </>
              )}
            </button>
          </div>

          {isSaveFormOpen && (
            <form
              onSubmit={handleSave}
              className="flex flex-wrap items-center gap-1.5 p-2 rounded-[5px] border border-[var(--color-border)] bg-[var(--ortho-bg-secondary)]/65"
            >
              <input
                type="text"
                value={newPresetName}
                onChange={e => setNewPresetName(e.target.value)}
                placeholder="اسم المعيار المخصص لحفظ القواعد وإعدادات الهمزة..."
                autoFocus
                className="w-full sm:w-auto sm:flex-1 min-w-0 h-7 px-2.5 rounded-[4px] border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] text-xs text-[var(--ortho-text-primary)] placeholder:text-[var(--ortho-text-secondary)]/55 focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/25"
              />
              <button
                type="submit"
                disabled={!newPresetName.trim()}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[4px] border border-transparent bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--ortho-text-on-primary)] font-bold text-[11px] disabled:bg-[var(--ortho-bg-disabled)] disabled:text-[var(--ortho-text-secondary)]/55 disabled:border-[var(--color-border)] disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/40 cursor-pointer transition-colors"
              >
                <Save className="w-3 h-3" />
                <span>حفظ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSaveFormOpen(false);
                  setNewPresetName('');
                }}
                className="h-7 px-2.5 rounded-[4px] border border-[var(--color-border)] bg-[var(--ortho-bg-primary)] text-[11px] font-bold text-[var(--ortho-text-secondary)] hover:bg-[var(--ortho-bg-hover)] hover:text-[var(--ortho-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]/35 cursor-pointer transition-colors"
              >
                إلغاء
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[720px]:grid-cols-3 gap-1.5">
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
              const summaryText = describePresetRules(preset);

              return (
                <div
                  key={preset.id}
                  className={`flex items-stretch justify-between rounded-[5px] border transition-colors min-w-0 ${
                    isActive
                      ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--ortho-text-on-primary)]'
                      : 'bg-[var(--ortho-bg-secondary)]/55 border-[var(--color-border)] text-[var(--ortho-text-primary)] hover:bg-[var(--ortho-bg-hover)] hover:border-[var(--color-primary)]/60'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isActive}
                    title={`${preset.name} — ${summaryText}`}
                    onClick={() => {
                      setDraftSymbols([]);
                      onApplyPreset(preset);
                    }}
                    className="flex-1 min-w-0 text-right px-2.5 py-1.5 cursor-pointer flex flex-col justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]/45 rounded-[5px]"
                  >
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <span className="font-bold text-xs leading-tight truncate">
                        {preset.name}
                      </span>
                      <span
                        className={`text-[10px] font-bold shrink-0 ${
                          isActive
                            ? 'text-[var(--ortho-text-on-primary)] opacity-95'
                            : 'text-[var(--ortho-text-secondary)] dark:text-[#C5A16A] opacity-85'
                        }`}
                      >
                        {isActive ? `${roleNote} · نشط` : roleNote}
                      </span>
                    </div>
                    <div
                      className={`text-[10.5px] leading-tight truncate ${
                        isActive
                          ? 'text-[var(--ortho-text-on-primary)] opacity-85'
                          : 'text-[var(--ortho-text-secondary)] opacity-80'
                      }`}
                    >
                      {summaryText}
                    </div>
                  </button>

                  {!preset.isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      title={`حذف مجموعة "${preset.name}"`}
                      aria-label={`حذف مجموعة "${preset.name}"`}
                      className={`px-2 border-r flex items-center justify-center cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary)]/45 ${
                        isActive
                          ? 'border-[var(--ortho-text-on-primary)]/25 text-[var(--ortho-text-on-primary)]/85 hover:text-[var(--ortho-text-on-primary)] hover:bg-[var(--color-primary-hover)]'
                          : 'border-[var(--color-border)] text-[var(--ortho-text-secondary)] opacity-75 hover:opacity-100 hover:text-[#9F1239] dark:hover:text-[#FDA4AF] hover:bg-[var(--ortho-bg-primary)]'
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
    </div>
  );
};
